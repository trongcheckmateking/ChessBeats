import { Chess } from 'chess.js'
import { makeReview } from './review.js'
import openings from './data/openings.json' with { type: 'json' }

export const START = new Chess().fen()
export const Review = makeReview(Chess, START, openings)
export const levels = {
  fast: { label: 'Nhanh', depth: 10, moveTime: 500 },
  normal: { label: 'Kỹ', depth: 14, moveTime: 1800 },
  deep: { label: 'Sâu', depth: 18, moveTime: 6500 },
  expert: { label: 'Tối đa', depth: 20, moveTime: 16000 },
}

export function searchOpenings(text) {
  const needle = text.trim().toLowerCase()
  return openings.filter(([code, name]) => (code + ' ' + name).toLowerCase().includes(needle)).slice(0, 15)
}

function validStart(fen) {
  const b = new Chess(fen)
  const other = b.turn() === 'w' ? 'b' : 'w'
  const pieces = b.board().flat().filter(Boolean)
  const king = pieces.find((p) => p.type === 'k' && p.color === other)
  if (!king || b.isAttacked(king.square, b.turn())) throw Error('Vua bên vừa đi đang bị chiếu.')
  for (const c of ['w', 'b']) {
    const men = pieces.filter((p) => p.color === c)
    if (men.length > 16 || men.filter((p) => p.type === 'p').length > 8) throw Error('Số quân không hợp lệ.')
    const rank = c === 'w' ? 1 : 8
    const has = (file, type) => b.get(file + rank)?.type === type && b.get(file + rank)?.color === c
    const { k, q } = b.getCastlingRights(c)
    if ((k || q) && (!has('e', 'k') || (k && !has('h', 'r')) || (q && !has('a', 'r'))))
      throw Error('Quyền nhập thành không khớp thế cờ.')
  }
  return b.fen()
}
export function parseNotation(value) {
  const text = value.trim()
  if (!text || text.length > 100000) throw Error('Dán một ván PGN hoặc thế FEN dưới 100.000 ký tự.')
  if (/^[rnbqkp1-8/]+\s+[bw]\s/i.test(text))
    return { start: validStart(text), moves: [], title: 'Thế cờ FEN' }
  const b = new Chess()
  b.loadPgn(text)
  const moves = b.history({ verbose: true })
  if (!moves.length) throw Error('Không có nước đi trong PGN.')
  const h = b.getHeaders()
  const name = (v) => (v && v !== '?' ? v.slice(0, 70) : '')
  return {
    start: validStart(moves[0].before),
    moves: moves.map((m) => m.lan),
    white: name(h.White),
    black: name(h.Black),
    result: h.Result,
    title: 'Ván nhập từ PGN',
  }
}
export function prepareGame(input) {
  const { moves, start = START, white, black, title, ply, idx, scan, result } = input
  if (!Array.isArray(moves) || moves.length > 600) throw Error('Mỗi ván tối đa 600 lượt đi.')
  const rows = Review.positions(validStart(start), moves)
  const initial = Number.isInteger(ply) ? ply : (idx ?? moves.length)
  const cursor = Math.min(Math.max(0, initial), moves.length)
  const scans = rows.map((r, i) => r.terminal || scan?.[i] || null)
  return {
    rows,
    cursor,
    scans,
    white: white || 'Trắng',
    black: black || 'Đen',
    title: title || 'Ván ChessBeats',
    result,
    demo: Boolean(scan),
    autoReview: input.autoReview === true,
  }
}

export async function inspectPosition(engine, row, level) {
  if (row.terminal) return row.terminal
  const multiPv = Math.min(3, row.count)
  const feed = Review.collect(row.turn, multiPv)
  const { bestMove, cancelled } = await engine.analyze(row.fen, {
    depth: level.depth,
    moveTime: level.moveTime,
    multiPv,
    onLineRaw: feed,
  })
  if (cancelled) throw Error('Đã dừng phân tích.')
  const scan = feed('bestmove ' + bestMove)
  if (!scan || !Review.replay(row.fen, scan.lines[0].pv, 1).length)
    throw Error('Chưa đủ dữ liệu. Thử lại ở chế độ Kỹ.')
  return scan
}
export function scanOrder(rows, ply, all) {
  const priority = ply ? [ply - 1, ply] : [0]
  const order = all ? [...new Set([...priority, ...rows.keys()])] : priority
  return order.filter((i) => !rows[i].terminal)
}
export function explain(g, rows) {
  if (!g) return ''
  const best = Review.replay(rows[g.i - 1].fen, g.best.pv, 3)
  const reply = Review.replay(rows[g.i].fen, g.actual.pv, 1)[0]
  const suggestion = best[0]?.san
  if (g.kind === 'brilliant')
    return `Sau ${g.move.san}, nếu đối thủ nhận quân bằng ${best[1]?.san}, ${best[2] ? 'hãy tiếp tục ' + best[2].san + '.' : 'bên thí quân vẫn giữ thế tốt.'}`
  if (g.walkIntoMate && reply)
    return `${g.move.san} cho phép ${reply.san}. ${suggestion} tránh được đòn chiếu hết mà máy tìm thấy.`
  if (g.missedMate)
    return `${suggestion} dẫn đến chiếu hết sau ${Math.abs(g.best.mate)} nước. Thử tính lại từ trước ${g.move.san}.`
  if (Review.errors.includes(g.kind))
    return `Thử ${suggestion} thay cho ${g.move.san}.${reply ? ' Đối thủ có thể đáp ' + reply.san + ' sau nước đã chơi.' : ''}`
  if (g.kind === 'great')
    return `${suggestion} hơn lựa chọn thứ hai khoảng ${g.gap.toFixed(1)} điểm phần trăm theo đánh giá của máy.`
  if (g.actual.end) return g.actual.end + '.'
  return Review.classes[g.kind][3]
}

// Export only legal main-line moves. Explanations travel in PGN comments for the next class.
export function annotatedPgn(game, grades) {
  const { white, black, rows, result } = game
  const b = new Chess(rows[0].fen)
  const name = (s) =>
    String(s)
      .replace(/["\\\r\n\[\]{}]/g, ' ')
      .slice(0, 70)
  b.setHeader('White', name(white))
  b.setHeader('Black', name(black))
  b.setHeader('Event', 'ChessBeats')
  for (let i = 1; i < rows.length; i++) {
    b.move(rows[i].m.lan)
    const g = grades[i]
    if (!g) continue
    const [title, glyph] = Review.classes[g.kind]
    const pv = Review.replay(rows[i - 1].fen, g.best.pv, 5)
      .map((m) => m.san)
      .join(' ')
    b.setComment(`${title} ${glyph}. ${explain(g, rows)} Biến đề xuất từ thế trước · ${pv}.`)
  }
  const final = b.isCheckmate() ? (b.turn() === 'w' ? '0-1' : '1-0') : b.isDraw() ? '1/2-1/2' : '*'
  b.setHeader('Result', ['1-0', '0-1', '1/2-1/2'].includes(result) ? result : final)
  return b.pgn({ maxWidth: 88 })
}
