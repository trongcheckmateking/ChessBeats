import test from 'node:test'
import assert from 'node:assert/strict'
import { Room } from '../server/room.js'

function fixture(t, increment = 0) {
  let now = 100_000
  t.mock.method(Date, 'now', () => now)
  const room = new Room({ id: 'TEST01', host: { id: 'alice' }, minutes: 5, increment, color: 'w' })
  room.addMember({ id: 'alice', name: 'Alice' }, 'socket-a')
  room.addMember({ id: 'bob', name: 'Bob' }, 'socket-b')
  t.after(() => {
    clearTimeout(room.timers.flag)
    for (const timer of room.timers.abandon.values()) clearTimeout(timer)
  })
  return { room, advance: (ms) => { now += ms } }
}

test('invalid moves never debit elapsed time twice', (t) => {
  const { room, advance } = fixture(t)
  room.tryMove('alice', { from: 'e2', to: 'e4' })
  advance(1000)
  const fen = room.game.fen()
  for (let i = 0; i < 3; i += 1) {
    assert.ok(room.tryMove('bob', { from: 'e7', to: 'e4' }).error)
    assert.equal(room.clock.b, 300_000)
    assert.equal(room.snapshotClock().b, 299_000)
    assert.equal(room.game.fen(), fen)
  }
  advance(1000)
  assert.ok(room.tryMove('bob', { from: 'e7', to: 'e5' }).move)
  assert.equal(room.clock.b, 298_000)
})

test('increment applies to the first move and subsequent legal moves', (t) => {
  const { room, advance } = fixture(t, 2)
  room.tryMove('alice', { from: 'e2', to: 'e4' })
  assert.equal(room.clock.w, 302_000)
  advance(1500)
  room.tryMove('bob', { from: 'e7', to: 'e5' })
  assert.equal(room.clock.b, 300_500)
})

test('resignation freezes the actual remaining clock', (t) => {
  const { room, advance } = fixture(t)
  room.tryMove('alice', { from: 'e2', to: 'e4' })
  advance(1234)
  assert.equal(room.resign('bob'), true)
  assert.equal(room.snapshotClock().b, 298_766)
  advance(10_000)
  assert.equal(room.snapshotClock().b, 298_766)
  assert.equal(room.snapshotClock().running, null)
})

test('agreed draw freezes both clocks', (t) => {
  const { room, advance } = fixture(t)
  room.tryMove('alice', { from: 'e2', to: 'e4' })
  advance(2000)
  assert.equal(room.offerDraw('alice'), true)
  assert.equal(room.respondDraw('bob', true), 'accepted')
  assert.equal(room.clock.b, 298_000)
  assert.equal(room.clock.w, 300_000)
  assert.equal(room.result.result, '1/2-1/2')
})

test('expired clock rejects a move and remains zero', (t) => {
  const { room, advance } = fixture(t)
  room.tryMove('alice', { from: 'e2', to: 'e4' })
  advance(300_100)
  const result = room.tryMove('bob', { from: 'e7', to: 'e5' })
  assert.equal(result.over, true)
  assert.equal(room.result.reason, 'timeout')
  assert.equal(room.clock.b, 0)
  assert.equal(room.ply, 1)
})

test('spectators and wrong-turn players cannot change the game clock', (t) => {
  const { room, advance } = fixture(t)
  room.addMember({ id: 'viewer', name: 'Viewer' }, 'socket-c')
  room.tryMove('alice', { from: 'e2', to: 'e4' })
  advance(500)
  assert.ok(room.tryMove('alice', { from: 'd2', to: 'd4' }).error)
  assert.ok(room.tryMove('viewer', { from: 'e7', to: 'e5' }).error)
  assert.equal(room.clock.b, 300_000)
  assert.equal(room.snapshotClock().b, 299_500)
})

test('reconnecting restores the player seat and running clock snapshot', (t) => {
  const { room, advance } = fixture(t)
  room.tryMove('alice', { from: 'e2', to: 'e4' })
  room.detachSocket('bob', 'socket-b')
  advance(2000)
  room.addMember({ id: 'bob', name: 'Bob' }, 'socket-new')
  const state = room.snapshot()
  assert.equal(state.seats.b.id, 'bob')
  assert.equal(state.members.length, 2)
  assert.equal(state.clock.b, 298_000)
  assert.deepEqual(state.moves, ['e4'])
})
