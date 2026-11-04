import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { ReplayCache } from '../src/utils/replayCache.js'
import { buildReplayPositions } from '../src/utils/gameHistory.js'
import { searchMove } from '../src/utils/moveSearch.js'
import { createMoveWorker } from './helpers/browser-worker.mjs'

const line = ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7']

test('incremental replay matches full replay, including castling, undo and a new branch', () => {
  const cache = new ReplayCache()
  for (let length = 0; length <= line.length; length++) {
    assert.deepEqual(cache.update(line.slice(0, length)), buildReplayPositions(line.slice(0, length)))
  }
  const old = cache.update(line)
  const branch = [...line.slice(0, 4), 'Bc4']
  assert.deepEqual(cache.update(branch), buildReplayPositions(branch))
  assert.equal(old.length, 11, 'previous render snapshots remain unchanged')
  assert.deepEqual(cache.update([]), buildReplayPositions([]))
})

test('replay cache handles en passant, invalid SAN and corrected input', () => {
  const cache = new ReplayCache()
  const ep = ['e4', 'a6', 'e5', 'd5', 'exd6']
  assert.deepEqual(cache.update(ep), buildReplayPositions(ep))
  assert.deepEqual(cache.update([...ep, 'invalid']), buildReplayPositions(ep))
  const corrected = [...ep, 'cxd6']
  assert.deepEqual(cache.update(corrected), buildReplayPositions(corrected))
  assert.strictEqual(cache.update(corrected), cache.update([...corrected]))
})

test('real move-search worker returns a legal move and leaves the input position unchanged', async () => {
  const game = new Chess()
  const fen = game.fen()
  const move = await searchMove(fen, 'hard', { workerFactory: createMoveWorker })
  assert.ok(game.moves({ verbose: true }).some(m => m.from === move.from && m.to === move.to))
  assert.equal(game.fen(), fen)
})

test('cancelled search terminates its worker and rejects stale results', async () => {
  let fake
  let terminated = false
  const controller = new AbortController()
  const promise = searchMove(new Chess().fen(), 'hard', {
    signal: controller.signal,
    workerFactory: () => (fake = { postMessage() {}, terminate() { terminated = true } }),
  })
  controller.abort()
  fake.onmessage({ data: { move: { from: 'e2', to: 'e4' } } })
  await assert.rejects(promise, { name: 'AbortError' })
  assert.equal(terminated, true)
})

test('worker startup failure and already-aborted requests settle without hanging', async () => {
  await assert.rejects(searchMove(new Chess().fen(), 'hard', { workerFactory: () => { throw new Error('Unavailable') } }), /Unavailable/)
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(searchMove(new Chess().fen(), 'hard', { signal: controller.signal }), { name: 'AbortError' })
})
