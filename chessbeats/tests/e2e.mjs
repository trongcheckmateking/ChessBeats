// End-to-end smoke test: starts nothing itself, talks to a running server (default http://localhost:3001).
// Run: npm run dev:server   (terminal 1)   then   npm run test:e2e   (terminal 2)
import { io } from 'socket.io-client'

const BASE = process.env.BASE || 'http://localhost:3001'
let passed = 0
function ok(cond, label) {
  if (!cond) { console.error(`  FAIL  ${label}`); process.exitCode = 1 } else { passed += 1; console.log(`  ok    ${label}`) }
}
const login = async (name) => (await fetch(`${BASE}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) })).json()
const connect = (token) => new Promise((resolve, reject) => {
  const s = io(BASE, { auth: { token }, transports: ['websocket'] })
  s.on('connect', () => resolve(s))
  s.on('connect_error', reject)
})
const emit = (s, ev, p) => new Promise((r) => s.emit(ev, p, r))
const once = (s, ev, ms = 3000) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error(`timeout ${ev}`)), ms); s.once(ev, (d) => { clearTimeout(t); res(d) }) })

console.log('Auth')
const a = await login('Alice')
const b = await login('Bob')
ok(a.token && b.token && a.user.id !== b.user.id, 'login returns distinct JWT identities')
let rejected = false
try { await connect('garbage') } catch (e) { rejected = e.message === 'unauthorized' }
ok(rejected, 'socket with bad token is rejected')

const sa = await connect(a.token)
const sb = await connect(b.token)

console.log('Rooms')
const created = await emit(sa, 'room:create', { minutes: 5, increment: 0, color: 'w', isPublic: true })
ok(created.ok && /^[A-Z0-9]{6}$/.test(created.roomId), 'create room returns a 6-char code')
const roomId = created.roomId
const joinA = await emit(sa, 'room:join', { roomId })
ok(joinA.ok && joinA.you.role === 'w', 'host gets White')
const joinB = await emit(sb, 'room:join', { roomId: roomId.toLowerCase() })
ok(joinB.ok && joinB.you.role === 'b', 'second player gets Black (code is case-insensitive)')
const lobby = await (await fetch(`${BASE}/api/rooms`)).json()
ok(lobby.some((r) => r.id === roomId), 'room is visible in the lobby REST list')

console.log('Game (fool\'s mate)')
const wrongTurn = await emit(sb, 'game:move', { from: 'e7', to: 'e5' })
ok(!wrongTurn.ok, 'Black cannot move first')
const illegal = await emit(sa, 'game:move', { from: 'e2', to: 'e5' })
ok(!illegal.ok, 'illegal move rejected')
const moveEvt = once(sb, 'game:move')
ok((await emit(sa, 'game:move', { from: 'f2', to: 'f3' })).ok, 'White f3 accepted')
const m1 = await moveEvt
ok(m1.san === 'f3' && m1.turn === 'b', 'opponent receives the move in real time')
await emit(sb, 'game:move', { from: 'e7', to: 'e5' })
await emit(sa, 'game:move', { from: 'g2', to: 'g4' })
const over = once(sa, 'game:over')
await emit(sb, 'game:move', { from: 'd8', to: 'h4' })
const o = await over
ok(o.result.result === '0-1' && o.result.reason === 'checkmate', 'checkmate detected by the server')

console.log('Rematch')
const rm = once(sa, 'room:state')
await emit(sa, 'game:rematch'); await emit(sb, 'game:rematch')
const st = await rm
ok(st.status === 'ready' && st.seats.w.name === 'Bob', 'rematch swaps colors')

console.log('Chat')
const chatEvt = once(sb, 'chat:message')
await emit(sa, 'chat:send', { text: '  hello <b>world</b>  ' })
const c = await chatEvt
ok(c.text === 'hello <b>world</b>' && c.name === 'Alice', 'chat broadcast (text kept raw; React escapes it on render)')
let limited = 0
for (let i = 0; i < 20; i += 1) { const r = await emit(sa, 'chat:send', { text: `spam ${i}` }); if (!r.ok) limited += 1 }
ok(limited > 0, 'chat flood is rate-limited')

console.log('Draw offer')
await emit(sb, 'game:move', { from: 'e2', to: 'e4' }) // Bob is White now
const offer = once(sa, 'game:draw-offer')
await emit(sb, 'game:draw-offer')
ok((await offer).by === 'w', 'draw offer reaches opponent')
const overDraw = once(sb, 'game:over')
await emit(sa, 'game:draw-respond', { accept: true })
ok((await overDraw).result.reason === 'agreement', 'draw accepted ends the game')

console.log('Shared music')
const form = new FormData()
form.append('audio', new Blob([new Uint8Array(2048)], { type: 'audio/mpeg' }), 'Test Artist - Test Song.mp3')
form.append('lyrics', new Blob(['[00:01.00]Hello\n[00:03.00]World'], { type: 'text/plain' }), 'x.lrc')
const stateEvt = once(sb, 'music:state')
const up = await (await fetch(`${BASE}/api/rooms/${roomId}/tracks`, { method: 'POST', headers: { Authorization: `Bearer ${a.token}` }, body: form })).json()
ok(up.ok, 'audio + lyrics upload accepted')
const ms = await stateEvt
ok(ms.tracks.length === 1 && ms.tracks[0].title === 'Test Song' && ms.tracks[0].lyrics.includes('Hello') && !ms.tracks[0].filePath, 'track metadata broadcast, server path hidden')
const bad = new FormData(); bad.append('audio', new Blob(['x'], { type: 'text/plain' }), 'evil.exe')
const badRes = await fetch(`${BASE}/api/rooms/${roomId}/tracks`, { method: 'POST', headers: { Authorization: `Bearer ${a.token}` }, body: bad })
ok(badRes.status === 400, 'non-audio upload rejected')
const noAuth = await fetch(`${BASE}/api/rooms/${roomId}/tracks`, { method: 'POST', body: form })
ok(noAuth.status === 401, 'upload without JWT rejected')
const playEvt = once(sb, 'music:state')
await emit(sa, 'music:play')
const p1 = await playEvt
ok(p1.playing === true, 'play is broadcast to the other listener')
await new Promise((r) => setTimeout(r, 1200))
const seekEvt = once(sb, 'music:state')
await emit(sa, 'music:seek', { position: 42 })
const p2 = await seekEvt
ok(Math.abs(p2.position - 42) < 0.01, 'seek is broadcast')
const media = await fetch(`${BASE}/media/${roomId}/${ms.tracks[0].id}`, { headers: { Range: 'bytes=0-99' } })
ok(media.status === 206, 'media is served with HTTP Range (seeking works)')
ok((await emit(sa, 'music:seek', { position: -5 })).ok === false, 'invalid seek rejected')

console.log('Reactions, quick match, live stats')
const reactEvt = once(sb, 'room:react')
await emit(sa, 'room:react', { emoji: '🔥' })
ok((await reactEvt).emoji === '🔥', 'emoji reaction is broadcast to the room')
ok((await emit(sa, 'room:react', { emoji: '<script>' })).ok === false, 'unknown reaction rejected')
const q1 = once(sa, 'queue:matched'); const q2 = once(sb, 'queue:matched')
ok((await emit(sa, 'queue:join', { minutes: 3 })).matched === false, 'first player waits in the quick-match queue')
const qr = await emit(sb, 'queue:join', { minutes: 3 })
const [m1q, m2q] = await Promise.all([q1, q2])
ok(qr.matched && m1q.roomId === m2q.roomId && m1q.roomId === qr.roomId, 'second player is paired and both receive the same room')
const statsRes = await emit(sa, 'stats:join')
ok(statsRes.ok && statsRes.stats.connections >= 2 && statsRes.stats.rooms >= 2, 'live server stats are available')
const stats2 = await (await fetch(`${BASE}/api/stats`)).json()
ok(stats2.messagesIn > 10, 'REST /api/stats reports processed messages')

console.log('Time sync')
const t0 = Date.now(); const serverNow = await new Promise((r) => sa.emit('time:sync', null, r))
ok(Math.abs(serverNow - t0) < 2000, 'time:sync returns server clock')

console.log('Reconnect')
sb.disconnect()
const sb2 = await connect(b.token)
const re = await emit(sb2, 'room:join', { roomId })
ok(re.ok && re.you.role === 'w' && re.state.moves.length === 1, 'reconnected player regains seat and sees current state')

sa.disconnect(); sb2.disconnect()
console.log(`\n${passed} checks passed${process.exitCode ? ' (with failures)' : ''}`)
process.exit(process.exitCode || 0)
