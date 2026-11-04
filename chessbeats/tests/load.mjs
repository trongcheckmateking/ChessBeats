// Load / latency test: N concurrent games, each played by two bot sockets.
// Measures how long a move takes to travel  bot A -> server -> bot B  (same machine, so clocks are comparable).
// Start the server with relaxed limits first:
//   LOGIN_RATE_MAX=100000 MAX_SOCKETS_PER_IP=100000 node server/index.js
//   node test/load.mjs 100        # 100 games = 200 WebSocket clients
import { io } from 'socket.io-client'
import { Chess } from 'chess.js'
import { monitorEventLoopDelay } from 'node:perf_hooks'
const loop = monitorEventLoopDelay({ resolution: 10 }); loop.enable()

const BASE = process.env.BASE || 'http://localhost:3001'
const GAMES = Number(process.argv[2] || 50)
const PLIES = Number(process.argv[3] || 40)
const emit = (s, ev, p) => new Promise((r) => s.emit(ev, p, r))
const login = async (name) => (await fetch(`${BASE}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) })).json()
const connect = (token) => new Promise((res, rej) => { const s = io(BASE, { auth: { token }, transports: ['websocket'], forceNew: true }); s.on('connect', () => res(s)); s.on('connect_error', rej) })
const pct = (arr, p) => arr[Math.min(arr.length - 1, Math.floor(arr.length * p))]

const latencies = []
const ackMs = []
let moves = 0
const t0 = Date.now()
const sockets = []

async function playGame(i) {
  const [a, b] = await Promise.all([login(`bot${i}a`), login(`bot${i}b`)])
  const [sa, sb] = await Promise.all([connect(a.token), connect(b.token)])
  sockets.push(sa, sb)
  const { roomId } = await emit(sa, 'room:create', { minutes: 60, color: 'w', isPublic: false })
  await emit(sa, 'room:join', { roomId }); await emit(sb, 'room:join', { roomId })
  const chess = new Chess()
  const sent = new Map()
  const bySocket = { w: sa, b: sb }
  for (const s of [sa, sb]) s.on('game:move', (m) => { const t = sent.get(m.ply); if (t && s === bySocket[m.turn]) { latencies.push(performance.now() - t); sent.delete(m.ply) } })
  for (let ply = 1; ply <= PLIES && !chess.isGameOver(); ply += 1) {
    const color = chess.turn()
    const mv = chess.moves({ verbose: true })[Math.floor(Math.random() * chess.moves().length)]
    const tSend = performance.now()
    sent.set(ply, tSend)
    const res = await emit(bySocket[color], 'game:move', { from: mv.from, to: mv.to, promotion: mv.promotion })
    ackMs.push(performance.now() - tSend)
    if (!res.ok) throw new Error(res.error)
    chess.move(mv); moves += 1
    await new Promise((r) => setTimeout(r, 20 + Math.random() * 60)) // human-ish pacing
  }
}

console.log(`Starting ${GAMES} concurrent games (${GAMES * 2} sockets), ${PLIES} plies each...`)
await Promise.all(Array.from({ length: GAMES }, (_, i) => playGame(i)))
const elapsed = (Date.now() - t0) / 1000
const stats = await (await fetch(`${BASE}/api/stats`)).json()
latencies.sort((x, y) => x - y)
ackMs.sort((x, y) => x - y)
console.error('ack p50/p95 ms', pct(ackMs, 0.5).toFixed(1), pct(ackMs, 0.95).toFixed(1), '| bot event-loop delay mean/p99 ms', (loop.mean / 1e6).toFixed(1), (loop.percentile(99) / 1e6).toFixed(1))
const out = {
  games: GAMES, sockets: GAMES * 2, plies: PLIES, moves, elapsedSec: +elapsed.toFixed(1),
  movesPerSec: +(moves / elapsed).toFixed(1), delivered: latencies.length,
  latencyMs: { min: +latencies[0].toFixed(2), p50: +pct(latencies, 0.5).toFixed(2), p95: +pct(latencies, 0.95).toFixed(2), p99: +pct(latencies, 0.99).toFixed(2), max: +latencies.at(-1).toFixed(2) },
  server: { connections: stats.connections, rooms: stats.rooms, memoryMB: stats.memoryMB, messagesIn: stats.messagesIn },
}
console.log(JSON.stringify(out, null, 2))
sockets.forEach((s) => s.disconnect())
process.exit(0)
