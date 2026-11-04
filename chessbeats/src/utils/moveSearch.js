// Tìm nước trên worker để bot không chặn thao tác kéo quân và âm thanh.
export function searchMove(fen, difficulty, { signal, workerFactory = () => new Worker(new URL('../workers/chessAi.worker.js', import.meta.url), { type: 'module' }) } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Đã hủy tìm nước.', 'AbortError'))
    let worker
    let timer
    let settled = false
    const finish = (error, move) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
      worker?.terminate()
      if (error) reject(error)
      else resolve(move)
    }
    const abort = () => finish(new DOMException('Đã hủy tìm nước.', 'AbortError'))
    try {
      worker = workerFactory()
      signal?.addEventListener('abort', abort, { once: true })
      worker.onmessage = ({ data }) => finish(data.error ? new Error(data.error) : null, data.move)
      worker.onerror = () => finish(new Error('Không tải được bộ tính nước đi. Hãy tải lại trang.'))
      timer = setTimeout(() => finish(new Error('Tìm nước quá lâu. Hãy thử lại.')), 15000)
      worker.postMessage({ fen, difficulty })
    } catch (error) {
      finish(error)
    }
  })
}
