import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import {
  buildCanonicalPgn,
  buildReplayPositions,
  formatMoveText,
  getGameOutcome,
  normalizeStoredGame,
} from '../src/utils/gameHistory.js'

test('fresh game is still playing', () => {
  const game = new Chess()
  assert.equal(getGameOutcome(game, null, 600, 600).result, '*')
  assert.equal(game.isCheck(), false)
})

test('fools mate is detected as black checkmate win', () => {
  const game = new Chess()
  ;['f3', 'e5', 'g4', 'Qh4#'].forEach((move) => game.move(move))
  const outcome = getGameOutcome(game, null, 590, 590)
  assert.equal(game.isCheckmate(), true)
  assert.equal(outcome.result, '0-1')
  assert.equal(outcome.winner, 'Black')
  assert.equal(outcome.type, 'checkmate')
})

test('timeouts map to correct result', () => {
  const game = new Chess()
  assert.equal(getGameOutcome(game, null, 0, 500).result, '0-1')
  assert.equal(getGameOutcome(game, null, 500, 0).result, '1-0')
})

test('manual draw is preserved', () => {
  const game = new Chess()
  const manual = { result: '1/2-1/2', winner: null, reason: 'Hai bên đồng ý hòa', type: 'agreement' }
  assert.deepEqual(getGameOutcome(game, manual, 500, 500), manual)
})

test('stalemate is detected as draw', () => {
  const game = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')
  assert.equal(game.isStalemate(), true)
  assert.equal(getGameOutcome(game, null, 500, 500).result, '1/2-1/2')
})

test('insufficient material is detected as draw', () => {
  const game = new Chess('8/8/8/8/8/8/2k5/K7 w - - 0 1')
  assert.equal(game.isInsufficientMaterial(), true)
  assert.equal(getGameOutcome(game, null, 500, 500).result, '1/2-1/2')
})

test('PGN and move text contain canonical result', () => {
  const moves = ['e4', 'e5', 'Nf3', 'Nc6']
  const text = formatMoveText(moves, '1-0')
  assert.equal(text, '1. e4 e5 2. Nf3 Nc6 1-0')
  const pgn = buildCanonicalPgn({ date: '2026-08-14T00:00:00.000Z', result: '1-0', sanMoves: moves, termination: 'Test' })
  assert.match(pgn, /\[Result "1-0"\]/)
  assert.match(pgn, /1\. e4 e5 2\. Nf3 Nc6 1-0/)
})

test('replay positions contain start plus every valid ply', () => {
  const positions = buildReplayPositions(['e4', 'e5', 'Nf3'])
  assert.equal(positions.length, 4)
  assert.equal(positions.at(-1).san, 'Nf3')
})

test('legacy stored game is normalized safely', () => {
  const game = normalizeStoredGame({ result: '1-0', sanMoves: ['e4', 'e5'], date: '2026-08-14T00:00:00.000Z' })
  assert.equal(game.result, '1-0')
  assert.equal(game.moves, 2)
  assert.ok(game.id)
  assert.match(game.pgn, /\[Result "1-0"\]/)
})
