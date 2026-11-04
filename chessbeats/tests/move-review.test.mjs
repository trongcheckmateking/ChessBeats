import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { getMoveBadge, MOVE_BADGES } from '../src/utils/moveBadge.js'
import { classifyMoveQuality } from '../src/utils/stockfish.js'
import { ReplayCache } from '../src/utils/replayCache.js'

const record = (to, fen = 'position') => ({ to, fen, played: 'move', label: classifyMoveQuality(300) })

test('badges follow all 64 squares in both orientations and remain inside the board', () => {
  for (const file of 'abcdefgh') for (let rank = 1; rank <= 8; rank++) {
    const square = `${file}${rank}`
    const white = getMoveBadge(record(square), 'position', 'white')
    const black = getMoveBadge(record(square), 'position', 'black')
    assert.equal(white.column + black.column, 7)
    assert.equal(white.row + black.row, 7)
    assert.equal(white.column, file.charCodeAt(0) - 97)
    assert.equal(white.row, 8 - rank)
  }
})

test('unanalysed moves, initial position and stale results never get a quality badge', () => {
  assert.equal(getMoveBadge(null, 'position'), null)
  assert.equal(getMoveBadge(record('e4'), 'another-game'), null)
  assert.equal(getMoveBadge(record('a9'), 'position'), null)
  assert.equal(getMoveBadge({ ...record('e4'), label: classifyMoveQuality(Infinity) }, 'position'), null)
  for (const loss of [0, 30, 80, 170, 300]) {
    const label = classifyMoveQuality(loss)
    assert.ok(MOVE_BADGES[label.title]?.symbol)
  }
  assert.equal(MOVE_BADGES[classifyMoveQuality(0, true).title].symbol, '★')
})

test('review navigation selects the destination of the played move, including castling and captures', () => {
  const sans = ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6', 'O-O']
  const positions = new ReplayCache().update(sans)
  const rows = positions.slice(1).map((position, i) => ({ ...record(position.lastMove.to, position.fen), ply: i + 1 }))
  for (const ply of [0, 1, 7, 9, 8, 0, 9]) {
    const badge = getMoveBadge(rows[ply - 1], positions[ply].fen)
    assert.equal(Boolean(badge), ply > 0)
    if (ply === 9) assert.equal(rows[ply - 1].to, 'g1')
  }
})

test('promotion and en passant badges attach to the destination occupied by the moved piece', () => {
  for (const [fen, move, destination, type] of [
    ['7k/P7/8/8/8/8/8/7K w - - 0 1', { from: 'a7', to: 'a8', promotion: 'q' }, 'a8', 'q'],
    ['7k/8/8/3pP3/8/8/8/7K w - d6 0 2', { from: 'e5', to: 'd6' }, 'd6', 'p'],
  ]) {
    const chess = new Chess(fen)
    const played = chess.move(move)
    assert.equal(chess.get(destination).type, type)
    assert.ok(getMoveBadge(record(played.to, chess.fen()), chess.fen()))
  }
})
