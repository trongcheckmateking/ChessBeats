import { Chess } from 'chess.js'
import { validStart } from './position.js'

export const MAX_CARDS = 150
export const PACK_SIZE = 12
const intervals = [1, 3, 7, 14, 30]
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/
const format = 'ChessBeats/worksheet/1'
export const bookKey = (id) => 'chessbeats:notebook:1:' + (id == null ? 'guest' : 'user-' + id)

// Count calendar days in the student's timezone, including across daylight-saving changes.
export function day(date = new Date()) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
}
export function dateLabel(d, today) {
  if (d <= today) return 'Đến hạn'
  if (d === today + 1) return 'Ngày mai'
  return new Date(d * 86400000).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'UTC',
  })
}
// The move number is irrelevant. Keep castling, en passant and the half-move clock.
export const positionId = (fen) => fen.split(' ').slice(0, 5).join(' ')
export const sideOf = (card) => card.fen.split(' ')[1]
export const eligible = (candidate, best) =>
  candidate.mate || best.mate ? candidate.mate === best.mate : Math.abs(candidate.value - best.value) < 12
export const answerFor = (card, move) =>
  card.lines.find((line) => line[0] === move.lan) || (move.san.endsWith('#') ? [move.lan] : null)

function check(ok) {
  if (!ok) throw Error('Dữ liệu thế cờ không hợp lệ.')
}
function legal(fen, line) {
  check(Array.isArray(line) && line.length && line.length <= 5)
  const board = new Chess(fen)
  for (const u of line) {
    check(typeof u === 'string' && UCI.test(u) && !board.isGameOver())
    const move = board.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
    check(move.lan === u)
  }
  return line
}
export function replayLine(fen, line) {
  const b = new Chess(fen)
  return line.map((u) => b.move(u))
}
function position(input) {
  check(typeof input?.fen === 'string' && input.fen.length < 130)
  const fen = validStart(input.fen)
  check(Array.isArray(input.lines) && input.lines.length && input.lines.length <= 3)
  const lines = input.lines.map((line) => legal(fen, line))
  check(new Set(lines.map((line) => line[0])).size === lines.length)
  return { fen, lines }
}
export function fromAnalysis(row, scan, grade) {
  if (!scan || scan.end || !scan.lines[0]?.pv?.length) throw Error('Hãy phân tích thế này trước.')
  const lines = []
  for (const choice of scan.lines) {
    if (!eligible(choice, scan.lines[0])) continue
    // An engine PV can extend beyond a draw claim. Keep its legal prefix only.
    const board = new Chess(row.fen),
      moves = []
    for (const u of choice.pv.slice(0, 5)) {
      if (board.isGameOver()) break
      try {
        moves.push(board.move(u).lan)
      } catch {
        break
      }
    }
    if (!moves.length && choice === scan.lines[0]) throw Error('Không có nước hợp lệ để luyện.')
    if (moves.length && !lines.some((p) => p[0] === moves[0])) lines.push(moves)
  }
  const played = grade?.move?.lan || ''
  return { ...position({ fen: row.fen, lines }), played, depth: scan.depth }
}
const cleanTitle = (s) =>
  typeof s === 'string'
    ? s
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .trim()
        .slice(0, 60)
    : ''
export function createPack(cards, title) {
  check(cards.length > 0 && cards.length <= PACK_SIZE)
  return JSON.stringify({
    format,
    title: cleanTitle(title) || 'Bài tập cờ vua',
    positions: cards.map(({ fen, lines }) => ({ fen, lines })),
  })
}
export function readPack(raw) {
  check(typeof raw === 'string' && raw.length <= 64000)
  const data = JSON.parse(raw)
  check(
    data?.format === format &&
      Array.isArray(data.positions) &&
      data.positions.length > 0 &&
      data.positions.length <= PACK_SIZE,
  )
  const title = cleanTitle(data.title) || 'Bài tập cờ vua'
  const cards = data.positions.map((p) => ({ ...position(p), title }))
  check(new Set(cards.map((c) => positionId(c.fen))).size === cards.length)
  return { title, cards }
}
export function addCards(existing, positions, today) {
  const known = new Set(existing.map((c) => positionId(c.fen)))
  const fresh = []
  for (const p of positions) {
    const id = positionId(p.fen)
    if (known.has(id)) continue
    known.add(id)
    fresh.push({ ...p, stage: 0, due: today })
  }
  if (known.size > MAX_CARDS)
    throw Error('Sổ chứa tối đa ' + MAX_CARDS + ' thế. Hãy bỏ bớt thế trước khi lưu.')
  return [...fresh, ...existing]
}
export function schedule(card, independent, today) {
  if (!independent) return { ...card, stage: 0, due: today }
  if (card.due > today) return card
  const stage = Math.min(card.stage + 1, intervals.length)
  return { ...card, stage, due: today + intervals[stage - 1] }
}
export function readBook(raw) {
  if (!raw) return []
  const cards = JSON.parse(raw)
  check(Array.isArray(cards) && cards.length <= MAX_CARDS)
  return cards.map((c) => {
    const base = position(c)
    check(
      Number.isInteger(c.stage) &&
        c.stage >= 0 &&
        c.stage <= intervals.length &&
        Number.isInteger(c.due) &&
        Math.abs(c.due) < 1000000,
    )
    const played = c.played ? legal(base.fen, [c.played])[0] : ''
    return {
      ...base,
      played,
      stage: c.stage,
      due: c.due,
      title: cleanTitle(c.title),
      depth: Number.isInteger(c.depth) ? c.depth : 0,
    }
  })
}
