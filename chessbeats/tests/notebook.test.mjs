import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import {
  day,
  bookKey,
  sideOf,
  createPack,
  readPack,
  readBook,
  fromAnalysis,
  addCards,
  answerFor,
  schedule,
  positionId,
  MAX_CARDS,
} from '../src/study/notebook.js'
import { prepareGame, Review, START } from '../src/study/analysis.js'
import samples from '../src/study/data/samples.json' with { type: 'json' }

const sample = prepareGame(samples[1])
const saved = fromAnalysis(sample.rows[5], sample.scans[5], Review.grade(sample.rows, sample.scans, 6))
const now = day(new Date(2026, 11, 31, 23, 58))
const stored = addCards([], [saved], now)
test('save the position before a mistake and accept its correction, not the played move', () => {
  assert.equal(sideOf(saved), 'b')
  const chess = new Chess(saved.fen)
  const move = chess.move('Nf6')
  assert.equal(saved.played, move.lan)
  assert.equal(answerFor(saved, move), null)
  chess.undo()
  assert.equal(answerFor(saved, chess.move('g6'))[0], 'g7g6')
  assert.throws(() => fromAnalysis(sample.rows.at(-1), sample.scans.at(-1)))
  assert.equal(addCards(stored, [{ ...saved, fen: saved.fen.replace(/ 3$/, ' 25') }], now).length, 1)
  assert.notEqual(positionId(START), positionId(START.replace('KQkq', '-')))
})
test('each level advances once when due, a hint or miss returns the card to today', () => {
  let card = stored[0]
  assert.equal(day(new Date(2027, 0, 1, 0, 1)), now + 1)
  let next = now
  for (const gap of [1, 3, 7, 14, 30, 30]) {
    card = schedule(card, true, next)
    assert.equal(card.due, next + gap)
    assert.equal(schedule(card, true, next), card)
    next += gap
  }
  assert.equal(card.stage, 5)
  const reset = schedule(card, false, next - 3)
  assert.equal(reset.stage, 0)
  assert.equal(reset.due, next - 3)
})
test('export only exercises, then validate every move and keep prior progress on reimport', () => {
  const title = 'Phòng thủ f7'
  const existing = [{ ...stored[0], stage: 2, due: now + 3 }]
  const raw = createPack([{ ...existing[0], white: 'Personal', note: 'private memo' }], title)
  assert.deepEqual(Object.keys(JSON.parse(raw).positions[0]).sort(), ['fen', 'lines'])
  assert.doesNotMatch(raw, /Personal|private memo|played|stage|due/)
  const data = readPack(raw)
  assert.equal(data.title, title)
  assert.equal(data.cards.length, 1)
  assert.deepEqual(addCards(existing, data.cards, now), existing)
  const loaded = readBook(JSON.stringify(existing))
  assert.equal(loaded[0].due, now + 3)
  assert.equal(loaded[0].played, saved.played)
  assert.notEqual(bookKey(), bookKey('guest'))
  assert.notEqual(bookKey(1), bookKey(2))
})
test('reject damaged, duplicate, oversized and illegal assignments before storing anything', () => {
  const source = JSON.parse(createPack(stored, 'Test'))
  for (const invalid of [
    null,
    {},
    { ...source, format: 'v2' },
    { ...source, positions: [] },
    { ...source, positions: Array(13).fill(saved) },
    { ...source, positions: [saved, saved] },
    ...[
      { fen: 'broken', lines: [['e2e4']] },
      { fen: START, lines: [['e2e4', 'd7d4']] },
      { fen: START, lines: [['e2e4q']] },
      { fen: START, lines: [['e2e4', 'e7e5', 'e1e2', 'e8e7', 'e2e1', 'e7e8']] },
      { fen: START, lines: [['e2e4'], ['e2e4']] },
    ].map((row) => ({ ...source, positions: [saved, row] })),
  ]) {
    assert.throws(() => readPack(JSON.stringify(invalid)))
  }
  assert.throws(() => readPack(' '.repeat(64001)))
  assert.throws(() => readBook(JSON.stringify([{ ...stored[0], stage: 12 }])))
  const full = Array.from({ length: MAX_CARDS }, (_, i) => ({ fen: START.replace(' 0 1', ' ' + i + ' 1') }))
  assert.throws(() => addCards(full, [saved], now))
  assert.equal(full.length, MAX_CARDS)
})
test('other near-equal variations count, a winning mate never matches an opposite mate', () => {
  const card = fromAnalysis(
    { fen: START },
    {
      depth: 14,
      lines: [
        { mate: 0, pv: ['e2e4'], value: 31 },
        { mate: 0, pv: ['g1f3'], value: 20 },
        { mate: 0, pv: ['d2d4'], value: 19 },
      ],
    },
  )
  assert.equal(card.lines.length, 2)
  const mate = fromAnalysis(
    { fen: START },
    {
      depth: 14,
      lines: [
        { mate: 1, pv: ['e2e4'], value: 19999 },
        { mate: -1, pv: ['d2d4'], value: -19999 },
      ],
    },
  )
  assert.equal(mate.lines.length, 1)
  const b = new Chess()
  for (const m of ['f3', 'e5', 'g4']) b.move(m)
  assert.deepEqual(answerFor(card, b.move('Qh4#')), ['d8h4'])
})
