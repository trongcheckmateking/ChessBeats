const START = { p: 8, n: 2, b: 2, r: 2, q: 1 }
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 }

// Which pieces has each side captured, and who is ahead in material? (derived from the FEN alone)
export function materialFromFen(fen) {
  const placement = (fen === 'start' ? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR' : fen).split(' ')[0]
  const have = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } }
  for (const ch of placement) {
    const lower = ch.toLowerCase()
    if (START[lower] !== undefined && /[a-z]/i.test(ch)) have[ch === lower ? 'b' : 'w'][lower] += 1
  }
  const result = { w: { pieces: [], score: 0 }, b: { pieces: [], score: 0 } }
  for (const owner of ['w', 'b']) {
    const taker = owner === 'w' ? 'b' : 'w'
    for (const type of ['q', 'r', 'b', 'n', 'p']) {
      const missing = Math.max(0, START[type] - have[owner][type])
      for (let i = 0; i < missing; i += 1) result[taker].pieces.push(owner + type.toUpperCase())
      result[taker].score += missing * VALUE[type]
    }
  }
  const diff = result.w.score - result.b.score
  return { w: { ...result.w, lead: Math.max(0, diff) }, b: { ...result.b, lead: Math.max(0, -diff) } }
}
