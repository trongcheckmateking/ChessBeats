import test from 'node:test'
import assert from 'node:assert/strict'
import { classifyMoveQuality, parseStockfishInfo, StockfishClient, uciLineToSan, uciScoreToCentipawns } from '../src/utils/stockfish.js'

class FakeWorker {
  constructor(url) { this.url = url; this.messages = []; FakeWorker.last = this }
  postMessage(command) {
    this.messages.push(command)
    queueMicrotask(() => {
      if (command === 'uci') this.onmessage?.({ data: 'uciok' })
      if (command === 'isready') this.onmessage?.({ data: 'readyok' })
      if (command.startsWith('go depth')) {
        this.onmessage?.({ data: 'info depth 12 score cp 34 pv e2e4 e7e5 g1f3' })
        this.onmessage?.({ data: 'bestmove e2e4' })
      }
      if (command === 'stop') this.onmessage?.({ data: 'bestmove e2e4' })
    })
  }
  terminate() { this.terminated = true }
}

test('parses UCI centipawn, mate and principal variation fields', () => {
  assert.deepEqual(parseStockfishInfo('info depth 18 score cp -42 nodes 100 pv e2e4 e7e5'), {
    depth: 18, score: { type: 'cp', value: -42 }, pv: ['e2e4', 'e7e5'],
  })
  assert.deepEqual(parseStockfishInfo('info depth 10 score mate -3 pv h2h1q'), {
    depth: 10, score: { type: 'mate', value: -3 }, pv: ['h2h1q'],
  })
  assert.equal(parseStockfishInfo('bestmove e2e4'), null)
})

test('converts engine scores and assigns conservative move-quality labels', () => {
  assert.equal(uciScoreToCentipawns({ type: 'cp', value: 37 }), 37)
  assert.equal(uciScoreToCentipawns({ type: 'mate', value: 2 }), 99_800)
  assert.equal(uciScoreToCentipawns({ type: 'mate', value: -2 }), -99_800)
  assert.equal(classifyMoveQuality(10, false).title, 'Nước hay')
  assert.equal(classifyMoveQuality(80, false).title, 'Chưa chính xác')
  assert.equal(classifyMoveQuality(170, false).title, 'Sai lầm')
  assert.equal(classifyMoveQuality(300, false).title, 'Sai lầm lớn')
  assert.equal(classifyMoveQuality(400, true).title, 'Nước tốt nhất')
})

test('converts a UCI line to legal SAN moves from the supplied position', () => {
  assert.deepEqual(uciLineToSan('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'e2e4 e7e5 g1f3'), ['e4', 'e5', 'Nf3'])
  assert.deepEqual(uciLineToSan('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'e2e5 e7e5'), [])
})

test('performs UCI handshake and returns best move plus deepest info', async () => {
  const engine = new StockfishClient({ WorkerCtor: FakeWorker, baseUrl: '/app/' })
  const infos = []
  const result = await engine.analyze('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', { depth: 12, onInfo: value => infos.push(value) })
  assert.equal(result.bestMove, 'e2e4')
  assert.equal(result.info.depth, 12)
  assert.equal(infos.length, 1)
  assert.equal(FakeWorker.last.url, '/app/engine/stockfish-19-lite-single.js')
  assert.deepEqual(FakeWorker.last.messages.slice(0, 2), ['uci', 'isready'])
  assert.ok(FakeWorker.last.messages.includes('position fen rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'))
  engine.terminate()
})

test('rejects invalid depth and invalid FEN without starting the engine', async () => {
  FakeWorker.last = undefined
  const engine = new StockfishClient({ WorkerCtor: FakeWorker })
  await assert.rejects(engine.analyze('bad fen', { depth: 13 }), /Invalid FEN/)
  await assert.rejects(engine.analyze('bad fen', { depth: 21 }), /Độ sâu/)
  assert.equal(FakeWorker.last, undefined)
})
