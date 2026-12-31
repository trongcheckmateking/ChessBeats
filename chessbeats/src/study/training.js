import { Chess } from 'chess.js'
import puzzles from './data/puzzles.json' with { type: 'json' }

export const color = (c) => (c === 'w' ? 'Trắng' : 'Đen')
export const exerciseUrl = (id, filter) =>
  '/learn/puzzles/' + id + (filter ? '?group=' + encodeURIComponent(filter) : '')
export const lessonUrl = (id) => '/learn/lesson/' + id
export const numbers = puzzles.map((_, i) => i + 1)
export const selectPuzzles = (group, progress) =>
  numbers.filter((i) => !group || (group === 'wrong' ? progress.wrong[i] : puzzles[i - 1].t === group))
export function makePositions(item) {
  const b = new Chess(item.f)
  const rows = [{ fen: b.fen(), last: item.l, turn: b.turn() }]
  for (const m of item.m) {
    const move = b.move(m)
    rows.push({ fen: b.fen(), last: move.lan, turn: b.turn(), san: move.san })
  }
  return rows
}
export function shuffle(values) {
  const a = values.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
