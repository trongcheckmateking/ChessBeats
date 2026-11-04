import { pickBestMove } from '../utils/chessAi.js'

self.onmessage = ({ data }) => {
  try {
    const move = pickBestMove(data.fen, data.difficulty)
    self.postMessage({ move: move ? { from: move.from, to: move.to, promotion: move.promotion, san: move.san } : null })
  } catch {
    self.postMessage({ error: 'Không thể tính nước đi. Hãy thử lại.' })
  }
}
