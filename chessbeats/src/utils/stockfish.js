import { Chess } from 'chess.js'

const ENGINE_FILE = 'stockfish-19-lite-single.js'

export function parseStockfishInfo(line) {
  if (!String(line).startsWith('info ')) return null
  const depth = Number(line.match(/\bdepth (\d+)/)?.[1] || 0)
  const cp = line.match(/\bscore cp (-?\d+)/)
  const mate = line.match(/\bscore mate (-?\d+)/)
  const pv = line.match(/\bpv (.+)$/)?.[1]?.trim().split(/\s+/) || []
  return { depth, score: cp ? { type: 'cp', value: Number(cp[1]) } : mate ? { type: 'mate', value: Number(mate[1]) } : null, pv }
}

export function uciLineToSan(fen, line, limit = 8) {
  const chess = new Chess(fen)
  const san = []
  for (const uci of String(line || '').trim().split(/\s+/).slice(0, limit)) {
    const match = uci.match(/^([a-h][1-8])([a-h][1-8])([qrbn])?$/)
    if (!match) break
    try {
      const move = chess.move({ from: match[1], to: match[2], ...(match[3] ? { promotion: match[3] } : {}) })
      san.push(move.san)
    } catch {
      break
    }
  }
  return san
}

// UCI scores are relative to the side to move at the analyzed position.
export function uciScoreToCentipawns(score) {
  if (!score) return null
  if (score.type === 'cp') return score.value
  if (score.type !== 'mate') return null
  if (score.value === 0) return -100_000
  return score.value > 0 ? 100_000 - score.value * 100 : -100_000 + Math.abs(score.value) * 100
}

export function classifyMoveQuality(loss, exactBest = false) {
  if (exactBest) return { title: 'Nước tốt nhất', color: 'success' }
  if (!Number.isFinite(loss)) return { title: 'Chưa đánh giá', color: 'default' }
  if (loss <= 20) return { title: 'Nước hay', color: 'success' }
  if (loss <= 60) return { title: 'Ổn', color: 'primary' }
  if (loss <= 120) return { title: 'Chưa chính xác', color: 'warning' }
  if (loss <= 250) return { title: 'Sai lầm', color: 'warning' }
  return { title: 'Sai lầm lớn', color: 'error' }
}

// Thin UCI client. The engine runs off the UI thread and is loaded only after
// a learner asks for analysis. Inject WorkerCtor to test protocol handling.
export class StockfishClient {
  constructor({ WorkerCtor = globalThis.Worker, baseUrl = import.meta.env?.BASE_URL || '/' } = {}) {
    this.WorkerCtor = WorkerCtor
    this.baseUrl = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
    this.worker = null
    this.startPromise = null
    this.waiters = new Map()
    this.active = null
  }

  start() {
    if (this.startPromise) return this.startPromise
    if (!this.WorkerCtor) return Promise.reject(new Error('Web Worker không được trình duyệt hỗ trợ.'))
    this.startPromise = (async () => {
      this.worker = new this.WorkerCtor(`${this.baseUrl}engine/${ENGINE_FILE}`)
      this.worker.onmessage = (event) => this.onLine(String(event.data || ''))
      this.worker.onerror = () => this.fail(new Error('Stockfish không thể khởi động trong trình duyệt này.'))
      await this.sendAndWait('uci', 'uciok')
      await this.sendAndWait('isready', 'readyok')
    })().catch((error) => {
      this.terminate()
      throw error
    })
    return this.startPromise
  }

  sendAndWait(command, expected, timeoutMs = 15_000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiters.delete(expected)
        reject(new Error(`Stockfish không phản hồi ${expected}.`))
      }, timeoutMs)
      this.waiters.set(expected, { resolve: () => { clearTimeout(timer); resolve() }, reject: error => { clearTimeout(timer); reject(error) } })
      this.worker.postMessage(command)
    })
  }

  async analyze(fen, { depth = 13, onInfo, onLineRaw, multiPv = 1, moveTime = 0 } = {}) {
    if (!Number.isInteger(multiPv) || multiPv < 1 || multiPv > 3) throw new Error('Chỉ hỗ trợ từ 1 đến 3 biến.')
    if (!Number.isInteger(moveTime) || moveTime < 0 || moveTime > 30_000) throw new Error('Thời gian tìm kiếm không hợp lệ.')
    if (!Number.isInteger(depth) || depth < 1 || depth > 20) throw new Error('Độ sâu phân tích phải từ 1 đến 20.')
    const validFen = new Chess(fen).fen()
    await this.start()
    if (this.active) throw new Error('Một lượt phân tích khác đang chạy.')
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.fail(new Error('Stockfish chạy quá thời gian giới hạn.'))
      }, 45_000)
      this.active = { resolve, reject, timer, onInfo, onLineRaw, cancelled: false, info: null }
      this.worker.postMessage(`setoption name MultiPV value ${multiPv}`)
      this.worker.postMessage(`position fen ${validFen}`)
      this.worker.postMessage(`go depth ${depth}${moveTime ? ` movetime ${moveTime}` : ''}`)
    })
  }

  onLine(line) {
    const waiter = this.waiters.get(line)
    if (waiter) {
      this.waiters.delete(line)
      waiter.resolve()
      return
    }
    const info = parseStockfishInfo(line)
    if (info && this.active) {
      this.active.onLineRaw?.(line)
      if (!/\bmultipv [23]\b/.test(line)) this.active.info = info
      try { this.active.onInfo?.(info) } catch { /* UI callbacks do not control the engine */ }
    }
    const best = line.match(/^bestmove (\S+)/)
    if (best && this.active) {
      const active = this.active
      this.active = null
      clearTimeout(active.timer)
      active.resolve(active.cancelled ? { cancelled: true } : { bestMove: best[1], info: active.info })
    }
  }

  cancel() {
    if (!this.active) return
    this.active.cancelled = true
    this.worker?.postMessage('stop')
  }

  fail(error) {
    for (const waiter of this.waiters.values()) waiter.reject(error)
    this.waiters.clear()
    if (this.active) {
      clearTimeout(this.active.timer)
      this.active.reject(error)
      this.active = null
    }
  }

  terminate() {
    this.cancel()
    this.fail(new Error('Stockfish worker đã được dừng.'))
    this.worker?.terminate()
    this.worker = null
    this.startPromise = null
  }
}
