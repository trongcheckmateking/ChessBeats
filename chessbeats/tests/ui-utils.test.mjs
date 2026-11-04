import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { BOARD_THEMES, detectOpening } from '../src/utils/openings.js'
import { evalToWhitePercent, evaluateBoard, pickBestMove } from '../src/utils/chessAi.js'

test('board themes have unique stable IDs and usable square colors', () => {
  const themes = Object.values(BOARD_THEMES)
  assert.ok(themes.length >= 3)
  assert.equal(new Set(themes.map(theme => theme.id)).size, themes.length)
  for (const theme of themes) {
    assert.match(theme.light, /^#[0-9a-f]{6}$/i)
    assert.match(theme.dark, /^#[0-9a-f]{6}$/i)
  }
})

test('opening detector picks the longest matching SAN line and ignores check suffixes', () => {
  assert.deepEqual(detectOpening(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5+']), { code: 'C60', name: 'Ruy Lopez' })
  assert.deepEqual(detectOpening(['d4', 'd5', 'c4']), { code: 'D06', name: "Queen's Gambit" })
  assert.deepEqual(detectOpening(['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6']), { code: 'B90', name: 'Sicilian Defense: Najdorf Variation' })
  assert.deepEqual(detectOpening(['e4', 'e6', 'd4', 'd5', 'e5', 'c5']), { code: 'C02', name: 'French Defense: Advance Variation' })
  assert.equal(detectOpening(['e4']), null)
  assert.equal(detectOpening(['e4', 'a6']), null)
})

test('evaluation is side-independent and maps advantage into white bar', () => {
  const start = new Chess().fen()
  assert.equal(evaluateBoard(start), 0)
  assert.equal(evalToWhitePercent(0), 50)
  assert.ok(evalToWhitePercent(900) > 75)
  assert.ok(evalToWhitePercent(-900) < 25)
  assert.ok(evaluateBoard('invalid') === 0)
})

test('all bot levels return legal chess.js moves and terminal positions return null', () => {
  const start = new Chess()
  for (const level of ['easy', 'medium', 'hard']) {
    const move = pickBestMove(start.fen(), level)
    assert.ok(move?.from && move?.to)
    const testGame = new Chess(start.fen())
    assert.doesNotThrow(() => testGame.move({ from: move.from, to: move.to, promotion: move.promotion }))
  }
  assert.equal(pickBestMove('not a fen', 'hard'), null)
  assert.equal(pickBestMove('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1', 'hard'), null)
})
