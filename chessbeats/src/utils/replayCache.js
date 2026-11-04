import { Chess } from 'chess.js'

// Giữ các thế cờ đã tính; khi đi tiếp chỉ dựng phần lịch sử mới.
export class ReplayCache {
  constructor() {
    this.sans = []
    this.positions = [{ fen: new Chess().fen(), san: null, lastMove: null }]
  }

  update(sans = []) {
    let common = 0
    while (common < this.sans.length && common < sans.length && this.sans[common] === sans[common]) common++
    if (common === this.sans.length && common === sans.length) return this.positions

    const positions = this.positions.slice(0, common + 1)
    const accepted = this.sans.slice(0, common)
    const replay = new Chess(positions.at(-1).fen)
    for (let i = common; i < sans.length; i++) {
      try {
        const move = replay.move(sans[i])
        positions.push({ fen: replay.fen(), san: move.san, lastMove: { from: move.from, to: move.to } })
        accepted.push(sans[i])
      } catch {
        break
      }
    }
    this.sans = accepted
    this.positions = positions
    return positions
  }
}
