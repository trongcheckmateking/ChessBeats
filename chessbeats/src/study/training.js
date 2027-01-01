import { tierOf, tiers } from './activity.js'
import { Chess } from 'chess.js'
import puzzles from './data/puzzles.json' with { type: 'json' }

export const color = (c) => (c === 'w' ? 'Trắng' : 'Đen')
export const exerciseUrl = (id, filter, level) => {
  const q = new URLSearchParams()
  if (filter) q.set('group', filter)
  if (tiers.includes(level)) q.set('level', level)
  return '/learn/puzzles/' + id + (q.size ? '?' + q.toString() : '')
}
export const lessonUrl = (id) => '/learn/lesson/' + id
export const numbers = puzzles.map((_, i) => i + 1)
export const selectPuzzles = (group, progress, level) =>
  numbers.filter(
    (i) =>
      (!tiers.includes(level) || tierOf(puzzles[i - 1].r) === level) &&
      (!group || (group === 'wrong' ? progress.wrong[i] : puzzles[i - 1].t === group)),
  )
// Interleave themes instead of spending several weeks on one block of puzzles.
function rotation(tier) {
  const bins = new Map()
  for (const id of numbers) {
    const p = puzzles[id - 1]
    if (tierOf(p.r) !== tier) continue
    if (!bins.has(p.t)) bins.set(p.t, [])
    bins.get(p.t).push(id)
  }
  const result = []
  const longest = Math.max(...Array.from(bins.values(), (bin) => bin.length))
  for (let n = 0; n < longest; n++) for (const bin of bins.values()) if (bin[n]) result.push(bin[n])
  return result
}
const byTier = Object.fromEntries(tiers.map((t) => [t, rotation(t)]))
export function dailyPuzzle(today, tier) {
  const pool = byTier[tiers.includes(tier) ? tier : 'easy']
  return pool[((today % pool.length) + pool.length) % pool.length]
}
export const normalized = (value) =>
  value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('đ', 'd')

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
