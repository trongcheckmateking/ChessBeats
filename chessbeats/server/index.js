// ChessBeats server: Express (REST + static files) + Socket.IO (WebSocket real-time layer).
import http from 'node:http'
import path from 'node:path'
import fs from 'node:fs'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import express from 'express'
import cors from 'cors'
import multer from 'multer'
import { Server } from 'socket.io'
import { cleanName, newUserId, signToken, verifyToken } from './auth.js'
import { TokenBucket, httpLimiter } from './rateLimit.js'
import { MAX_MEMBERS, MAX_TRACKS, Room, makeRoomId } from './room.js'
import { requestPasswordReset, resetPassword, validatePasswordReset } from './passwordReset.js'
import { registerAccount, loginAccount, db, normalizeEmail, emailVerificationRequired } from './accounts.js'
import { confirmEmailVerification, emailDeliveryReady, requestEmailVerification, resendEmailVerification } from './emailVerification.js'
import { saveRoom, checkpointRooms, removeRoom, loadRoomStates, recordGame, accountHistory, hideHistory } from './persistence.js'
import { catalog, publicCatalog } from './catalog.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT || 3001)
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, 'uploads'))
const DIST_DIR = path.join(__dirname, '..', 'dist')
const ABANDON_MS = 60_000
const EMPTY_ROOM_TTL_MS = 10 * 60_000
const MAX_AUDIO_BYTES = 25 * 1024 * 1024
const MAX_SOCKETS_PER_USER = 6
const MAX_SOCKETS_PER_IP = Number(process.env.MAX_SOCKETS_PER_IP || 30)
const AUDIO_EXT = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.webm', '.opus'])

fs.mkdirSync(UPLOAD_DIR, { recursive: true })

const rooms = new Map()
for(const state of loadRoomStates()) {
 try { const room=Room.restore(state); rooms.set(room.id,room) } catch(e) { console.error('Cannot restore room',state.id,e.message) }
}
const startedAt = Date.now()
const counters = { messagesIn: 0, messagesOut: 0, movesPlayed: 0, window: [] } // window: msg/s samples
const queues = new Map() // minutes -> [{ socketId, user }]
const app = express()
app.set('trust proxy', 1)
app.use(cors())
app.use(express.json({ limit: '10kb' }))
// Basic security headers (one of the countermeasures discussed in the report).
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff')
  res.set('Referrer-Policy', 'no-referrer')
  res.set('X-Frame-Options', 'SAMEORIGIN')
  next()
})

const server = http.createServer(app)
const io = new Server(server, {
  cors: { origin: true },
  maxHttpBufferSize: 64 * 1024, // reject huge WebSocket frames
  pingInterval: 10_000,
  pingTimeout: 8_000,
})

// ---------------------------------------------------------------- REST
const loginLimiter = httpLimiter({ windowMs: 60_000, max: Number(process.env.LOGIN_RATE_MAX || 30) })
const registerLimiter = httpLimiter({ windowMs: 60_000, max: Number(process.env.REGISTER_RATE_MAX || 5) })
const uploadLimiter = httpLimiter({ windowMs: 60_000, max: 12 })

function authHttp(req, res, next) {
  const header = req.get('authorization') || ''
  const user = verifyToken(header.replace(/^Bearer\s+/i, ''))
  if (!user) return res.status(401).json({ error: 'Chưa đăng nhập hoặc token không hợp lệ.' })
  req.user = user
  next()
}

const resetLimiter = httpLimiter({windowMs:60_000,max:5})
const resetCheckLimiter = httpLimiter({windowMs:60_000,max:30})
app.use('/api/password', (req,res,next)=>{res.set('Cache-Control','no-store');next()})
app.post('/api/password/check',resetCheckLimiter,(req,res)=>{
 try {res.json(validatePasswordReset(req.body?.token))}
 catch(e){res.status(400).json({error:e.message})}
})
const emailVerificationLimiter = httpLimiter({ windowMs: 60_000, max: Number(process.env.EMAIL_VERIFY_RATE_MAX || 5) })
app.post('/api/password/forgot',resetLimiter,async(req,res)=>{
 try {await requestPasswordReset(req.body?.email);res.json({ok:true,message:'Nếu email đã được đăng ký, bạn sẽ nhận được liên kết đặt lại mật khẩu.',retryAfterSeconds:60})}
 catch(e){res.status(e.message==='Email không hợp lệ.'?400:503).json({error:e.message})}
})
app.post('/api/password/reset',resetLimiter,async(req,res)=>{
 try {const userId=await resetPassword(req.body?.token,req.body?.password);for(const socket of io.sockets.sockets.values()) if(socket.data.user?.id===userId) socket.disconnect(true);res.json({ok:true})}
 catch(e){res.status(400).json({error:e.message})}
})
app.post('/api/email/verify', emailVerificationLimiter, (req, res) => {
 try {
   const user = confirmEmailVerification(req.body?.challengeId, req.body?.code)
   res.json({ user, token: signToken(user) })
 } catch (e) { res.status(400).json({ error: e.message }) }
})
app.post('/api/email/resend', emailVerificationLimiter, async (req, res) => {
 try { res.json(await resendEmailVerification(req.body?.challengeId)) }
 catch (e) { res.status(400).json({ error: e.message }) }
})
app.put('/api/account/email',authHttp,resetLimiter,async(req,res)=>{
 try {
   const row=db.prepare('SELECT username FROM users WHERE id=?').get(req.user.id)
   const user=row && await loginAccount({username:row.username,password:req.body?.password})
   if(!user) return res.status(401).json({error:'Mật khẩu hiện tại không đúng.'})
   const email=normalizeEmail(req.body?.email);if(!email)throw new Error('Hãy nhập email.')
   const previous = db.prepare('SELECT email,email_verified_at FROM users WHERE id=?').get(user.id)
   db.prepare('UPDATE users SET email=?,email_verified_at=NULL WHERE id=?').run(email,user.id)
   if (emailVerificationRequired()) {
     try {
       const verification = await requestEmailVerification(user.id)
       db.prepare('DELETE FROM password_resets WHERE user_id=?').run(user.id)
       return res.status(202).json(verification)
     } catch (error) {
       db.prepare('UPDATE users SET email=?,email_verified_at=? WHERE id=?').run(previous.email, previous.email_verified_at, user.id)
       throw error
     }
   }
   db.prepare('DELETE FROM password_resets WHERE user_id=?').run(user.id)
   res.json({ok:true})
 } catch (error) {
   const message = String(error?.message || '')
   const deliveryError = message.includes('Email xác minh') || message.includes('Không gửi được email')
   res.status(deliveryError ? 503 : 400).json({ error: message || 'Email không hợp lệ hoặc đã được sử dụng.' })
 }
})
app.post('/api/register', registerLimiter, async (req, res) => {
  if (emailVerificationRequired() && !emailDeliveryReady()) return res.status(503).json({ error: 'Email xác minh chưa được cấu hình. Hãy kiểm tra SMTP trong .env.' })
  try {
    const user = await registerAccount(req.body || {})
    if (emailVerificationRequired()) {
      if (!user.email) {
        db.prepare('DELETE FROM users WHERE id=?').run(user.id)
        return res.status(400).json({ error: 'Hãy nhập email để xác minh tài khoản.' })
      }
      try {
        const verification = await requestEmailVerification(user.id)
        return res.status(202).json({ ...verification, message: 'Mã xác minh đã được gửi tới email của bạn.' })
      } catch (error) {
        db.prepare('DELETE FROM users WHERE id=?').run(user.id)
        return res.status(503).json({ error: error.message })
      }
    }
    res.status(201).json({ token: signToken(user), user })
  } catch (e) { res.status(400).json({ error: e.message }) }
})
app.post('/api/login', loginLimiter, async (req, res) => {
  if (req.body?.username !== undefined) {
    try {
      const user = await loginAccount(req.body)
      if (!user) return res.status(401).json({ error: 'Tên đăng nhập hoặc mật khẩu không đúng.' })
      return res.json({ token: signToken(user), user })
    } catch { return res.status(500).json({ error: 'Không thể đăng nhập lúc này.' }) }
  }
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_GUEST_LOGIN !== 'true') return res.status(403).json({ error: 'Hãy đăng nhập bằng tài khoản.' })
  const name = cleanName(req.body?.name)
  if (name.length < 2) return res.status(400).json({ error: 'Biệt danh phải dài 2–20 ký tự.' })
  // Re-use the identity of a still-valid token so a player keeps their seat across logins.
  const previous = verifyToken((req.get('authorization') || '').replace(/^Bearer\s+/i, ''))
  const user = { id: previous?.id || newUserId(), name }
  res.json({ token: signToken(user), user })
})

app.get('/api/history', authHttp, (req,res)=>res.json(accountHistory(req.user.id)))
app.delete('/api/history/:gameId', authHttp, (req,res)=>{hideHistory(req.user.id,req.params.gameId);res.json({ok:true})})
app.delete('/api/history', authHttp, (req,res)=>{hideHistory(req.user.id);res.json({ok:true})})
app.get('/api/rooms', (req, res) => res.json(lobbyList()))
app.get('/api/music-library', (req, res) => res.json(publicCatalog()))
app.get('/library/:filename', (req, res) => {
  const track = catalog.find((t) => `${t.id}.wav` === req.params.filename)
  if (!track) return res.status(404).end()
  res.sendFile(track.filePath)
})
app.get('/api/stats', (req, res) => res.json(currentStats()))

// Used by the "Lab" page to compare HTTP request/response with WebSocket messaging.
app.get('/api/echo', (req, res) => res.json({ t: Date.now(), n: Number(req.query.n) || 0 }))

// ------- audio upload (multipart). The file is stored on disk and streamed back with HTTP Range support.
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const dir = path.join(UPLOAD_DIR, req.params.roomId.replace(/[^A-Z0-9]/gi, ''))
      fs.mkdirSync(dir, { recursive: true })
      cb(null, dir)
    },
    filename: (req, file, cb) => cb(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: MAX_AUDIO_BYTES, files: 2 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    if (file.fieldname === 'audio') return cb(null, AUDIO_EXT.has(ext) && file.mimetype.startsWith('audio/') || AUDIO_EXT.has(ext) && file.mimetype === 'video/webm')
    if (file.fieldname === 'lyrics') return cb(null, ['.lrc', '.txt'].includes(ext))
    cb(null, false)
  },
})

app.post(
  '/api/rooms/:roomId/tracks',
  uploadLimiter,
  authHttp,
  (req, res, next) => {
    const room = rooms.get(req.params.roomId)
    if (!room) return res.status(404).json({ error: 'Không tìm thấy phòng.' })
    if (!room.members.has(req.user.id)) return res.status(403).json({ error: 'Hãy vào phòng trước.' })
    if (room.music.tracks.length >= MAX_TRACKS) return res.status(400).json({ error: `Danh sách phát đã đầy (${MAX_TRACKS} bài).` })
    req.room = room
    next()
  },
  upload.fields([{ name: 'audio', maxCount: 1 }, { name: 'lyrics', maxCount: 1 }]),
  (req, res) => {
    const audio = req.files?.audio?.[0]
    if (!audio) return res.status(400).json({ error: 'Hãy gửi tệp âm thanh (mp3, wav, ogg, m4a, flac…) tối đa 25 MB.' })
    const lyricsFile = req.files?.lyrics?.[0]
    let lyrics = ''
    if (lyricsFile) {
      lyrics = fs.readFileSync(lyricsFile.path, 'utf8').slice(0, 100_000)
      fs.unlink(lyricsFile.path, () => {})
    }
    const base = path.basename(Buffer.from(audio.originalname, 'latin1').toString('utf8'), path.extname(audio.originalname))
    const parts = base.split(' - ')
    const artist = parts.length > 1 ? parts.shift().trim() : req.user.name
    const track = {
      id: crypto.randomUUID(),
      title: cleanName(parts.join(' - ') || base).slice(0, 80) || 'Untitled',
      artist: cleanName(artist) || 'Unknown',
      lyrics,
      size: audio.size,
      uploadedBy: req.user.name,
      uploadedById: req.user.id,
      filePath: audio.path,
    }
    const room = req.room
    room.music.tracks.push(track)
    if (!room.music.currentId) room.setMusic({ currentId: track.id, playing: false, position: 0 })
    else room.music.version += 1
    systemMessage(room, `${req.user.name} đã thêm “${track.title}” vào danh sách phát chung.`)
    io.to(channel(room)).emit('music:state', room.musicPublic())
    saveRoom(room)
    res.json({ ok: true, trackId: track.id })
  },
)

app.get('/media/:roomId/:trackId', (req, res) => {
  const room = rooms.get(req.params.roomId)
  const track = room?.music.tracks.find((t) => t.id === req.params.trackId)
  if (!track) return res.status(404).end()
  res.sendFile(track.filePath) // express handles Range requests => seeking works
})

// Multer errors (file too large...) -> JSON
app.use((err, req, res, next) => {
  if (err) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Tệp quá lớn (tối đa 25 MB).' : err.message })
  next()
})

if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR))
  app.get(/^\/(?!api|media|socket\.io).*/, (req, res) => res.sendFile(path.join(DIST_DIR, 'index.html')))
}

// ---------------------------------------------------------------- helpers
const REASONS = { server_restart: 'kết thúc sau khi máy chủ khởi động lại', checkmate: 'chiếu bí', stalemate: 'hết nước đi', 'insufficient material': 'không đủ quân', 'threefold repetition': 'lặp thế cờ ba lần', 'fifty-move rule': 'luật 50 nước', timeout: 'hết giờ', resignation: 'xin thua', agreement: 'thỏa thuận hòa', abandoned: 'bỏ cuộc' }
const channel = (room) => `room:${room.id}`
function lobbyList() {
  return [...rooms.values()]
    .filter((r) => r.settings.isPublic && r.status !== 'finished' && r.onlineCount > 0)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 30)
    .map((r) => r.lobbyEntry())
}
function currentStats() {
  const all = [...rooms.values()]
  const w = counters.window
  return {
    uptimeSec: Math.round((Date.now() - startedAt) / 1000),
    connections: io.engine.clientsCount,
    rooms: all.length,
    gamesInProgress: all.filter((r) => r.status === 'playing').length,
    listening: all.filter((r) => r.music.playing).length,
    queueWaiting: [...queues.values()].reduce((n, q) => n + q.length, 0),
    messagesIn: counters.messagesIn,
    movesPlayed: counters.movesPlayed,
    msgPerSec: w.length ? w[w.length - 1] : 0,
    history: w.slice(-30),
    memoryMB: Math.round(process.memoryUsage().rss / 1048576),
  }
}
let lastCount = 0
setInterval(() => {
  counters.window.push(counters.messagesIn - lastCount)
  lastCount = counters.messagesIn
  if (counters.window.length > 60) counters.window.shift()
  io.to('stats').emit('stats:update', currentStats())
}, 1000).unref()

function broadcastLobby() {
  io.to('lobby').emit('lobby:update', lobbyList())
}
function systemMessage(room, text) {
  const msg = room.chatMessage({ text, system: true })
  io.to(channel(room)).emit('chat:message', msg)
}
function broadcastPresence(room) {
  io.to(channel(room)).emit('room:presence', { members: room.publicMembers(), seats: room.snapshot().seats, status: room.status, recovering: room.recovering, recoveryDeadline: room.recoveryDeadline })
}
function announceGameOver(room) {
  recordGame(room)
  saveRoom(room)
  io.to(channel(room)).emit('game:over', { gameId: room.gameId, result: room.result, clock: room.snapshotClock(), moves: room.sans })
  const labels = { '1-0': 'Trắng thắng', '0-1': 'Đen thắng', '1/2-1/2': 'Hòa' }
  systemMessage(room, `Ván cờ kết thúc: ${labels[room.result.result]} (${REASONS[room.result.reason] || room.result.reason}).`)
  broadcastLobby()
}
function deleteRoom(room) {
  clearTimeout(room.timers.flag)
  for (const t of room.timers.abandon.values()) clearTimeout(t)
  fs.rm(path.join(UPLOAD_DIR, room.id), { recursive: true, force: true }, () => {})
  rooms.delete(room.id)
  removeRoom(room.id)
  clearTimeout(room.timers.recovery)
  broadcastLobby()
}

// Called when a user no longer has any socket attached to a room (tab closed / connection lost).
function onMemberOffline(room, userId) {
  const member = room.members.get(userId)
  if (!member || member.online) return
  const color = room.roleOf(userId)
  member.offlineSince = Date.now()
  member.reconnectDeadline = color !== 'spectator' && room.status === 'playing' && !room.recovering ? Date.now() + ABANDON_MS : null
  broadcastPresence(room)
  if (color !== 'spectator' && room.status === 'playing' && !room.recovering) {
    systemMessage(room, `${member.name} bị mất kết nối, có ${ABANDON_MS / 1000} giây để quay lại.`)
    clearTimeout(room.timers.abandon.get(userId))
    room.timers.abandon.set(
      userId,
      setTimeout(() => {
        const m = room.members.get(userId)
        if (m && !m.online && room.status === 'playing') {
          room.finish(color === 'w' ? '0-1' : '1-0', 'abandoned')
          announceGameOver(room)
        }
      }, ABANDON_MS),
    )
  }
  saveRoom(room)
  broadcastLobby()
}

// A restarted server pauses active games until both players return.
for (const room of rooms.values()) {
  if (!room.recovering) continue
  room.timers.recovery = setTimeout(() => {
    if (!room.recovering || room.status !== 'playing') return
    const w=room.members.get(room.seats.w)?.online, b=room.members.get(room.seats.b)?.online
    room.finish(w && !b ? '1-0' : b && !w ? '0-1' : '1/2-1/2', 'server_restart')
    room.recovering=false; room.recoveryDeadline=null
    announceGameOver(room)
  }, ABANDON_MS)
}
setInterval(() => {
  const active = [...rooms.values()].filter(room => room.clockRunning || room.music.playing)
  if (active.length) checkpointRooms(active)
}, 1000).unref()

setInterval(() => {
  const now = Date.now()
  for (const room of rooms.values()) {
    if (room.onlineCount === 0 && !room.emptySince) room.emptySince = now
    if (room.onlineCount > 0) room.emptySince = null
    if (room.emptySince && now - room.emptySince > EMPTY_ROOM_TTL_MS) deleteRoom(room)
  }
}, 30_000).unref()

// ---------------------------------------------------------------- Socket.IO
// Các sự kiện chỉ hiển thị tạm thời không cần ghi snapshot vào SQLite.
const TRANSIENT_EVENTS = new Set(['lab:echo', 'stats:join', 'stats:leave', 'lobby:join', 'lobby:leave', 'chat:typing', 'room:react'])
const socketsPerIp = new Map()
const socketsPerUser = new Map()

// Middleware: runs once per connection, before the 'connection' event.
io.use((socket, next) => {
  const user = verifyToken(socket.handshake.auth?.token)
  if (!user) return next(new Error('unauthorized'))
  const ip = socket.handshake.address
  if ((socketsPerIp.get(ip) || 0) >= MAX_SOCKETS_PER_IP) return next(new Error('too many connections'))
  if ((socketsPerUser.get(user.id) || 0) >= MAX_SOCKETS_PER_USER) return next(new Error('too many tabs'))
  socket.data.user = user
  socket.data.ip = ip
  next()
})

io.on('connection', (socket) => {
  const { user, ip } = socket.data
  socketsPerIp.set(ip, (socketsPerIp.get(ip) || 0) + 1)
  socketsPerUser.set(user.id, (socketsPerUser.get(user.id) || 0) + 1)

  const bucket = new TokenBucket(40, 15) // burst of 40 events, then 15/s
  const chatBucket = new TokenBucket(5, 0.8) // chat: burst of 5, then ~1 message / 1.25 s
  const labBucket = new TokenBucket(200, 100) // benchmark page needs a higher ceiling
  let currentRoomId = null
  const currentRoom = () => rooms.get(currentRoomId)

  // Every handler goes through `handle`: rate limiting + error isolation + ack safety.
  function handle(event, fn, { cost = 1, limiter = bucket } = {}) {
    socket.on(event, (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {}
      counters.messagesIn += 1
      if (!limiter.take(cost)) return reply({ ok: false, error: 'Bạn thao tác quá nhanh, vui lòng chậm lại.' })
      try {
        fn(payload && typeof payload === 'object' ? payload : {}, reply)
        const room = currentRoom()
        if (room && !TRANSIENT_EVENTS.has(event)) saveRoom(room)
      } catch (err) {
        console.error(`[socket:${event}]`, err)
        reply({ ok: false, error: 'Lỗi máy chủ.' })
      }
    })
  }

  function requireRoom(reply) {
    const room = currentRoom()
    if (!room || !room.members.has(user.id)) {
      reply({ ok: false, error: 'Bạn chưa ở trong phòng nào.' })
      return null
    }
    return room
  }

  // ---- time sync & latency (used for synchronised clocks and music)
  socket.on('time:sync', (_payload, ack) => typeof ack === 'function' && ack(Date.now()))

  // ---- benchmark helper for the Lab page
  handle('lab:echo', (p, reply) => reply({ ok: true, t: Date.now(), n: Number(p.n) || 0 }), { limiter: labBucket })

  // ---- live server metrics (Lab page)
  handle('stats:join', (_p, reply) => { socket.join('stats'); reply({ ok: true, stats: currentStats() }) })
  handle('stats:leave', (_p, reply) => { socket.leave('stats'); reply({ ok: true }) })

  // ---- quick match: the server pairs two waiting players with the same time control
  function leaveQueue() {
    for (const [key, list] of queues) {
      const next = list.filter((e) => e.socketId !== socket.id)
      if (next.length) queues.set(key, next); else queues.delete(key)
    }
  }
  handle('queue:join', (p, reply) => {
    leaveQueue()
    const minutes = [3, 5, 10].includes(Number(p.minutes)) ? Number(p.minutes) : 5
    const list = queues.get(minutes) || []
    const partner = list.find((e) => e.user.id !== user.id && io.sockets.sockets.get(e.socketId)?.connected)
    if (partner) {
      queues.set(minutes, list.filter((e) => e !== partner))
      let id = makeRoomId()
      while (rooms.has(id)) id = makeRoomId()
      const matchedRoom = new Room({ id, host: partner.user, minutes, increment: 0, color: 'random', isPublic: false })
      rooms.set(id, matchedRoom); saveRoom(matchedRoom)
      io.to(partner.socketId).emit('queue:matched', { roomId: id })
      socket.emit('queue:matched', { roomId: id })
      return reply({ ok: true, matched: true, roomId: id })
    }
    queues.set(minutes, [...list, { socketId: socket.id, user }])
    reply({ ok: true, matched: false })
  })
  handle('queue:leave', (_p, reply) => { leaveQueue(); reply({ ok: true }) })
  const leaveQueueOnClose = () => leaveQueue()

  // ---- emoji reactions (ephemeral: nothing is stored)
  const REACTIONS = new Set(['👏', '🔥', '😮', '😂', '❤️', '🎵', '🤝', '😭'])
  const reactBucket = new TokenBucket(6, 2)
  handle('room:react', (p, reply) => {
    const room = requireRoom(reply)
    if (!room) return
    if (!REACTIONS.has(p.emoji)) return reply({ ok: false, error: 'Biểu cảm không được hỗ trợ.' })
    io.to(channel(room)).emit('room:react', { id: crypto.randomUUID(), emoji: p.emoji, name: user.name, userId: user.id })
    reply({ ok: true })
  }, { limiter: reactBucket })

  // ---- lobby
  handle('lobby:join', (_p, reply) => {
    socket.join('lobby')
    reply({ ok: true, rooms: lobbyList() })
  })
  handle('lobby:leave', (_p, reply) => {
    socket.leave('lobby')
    reply({ ok: true })
  })

  // ---- rooms
  handle('room:create', (p, reply) => {
    if ([...rooms.values()].filter((r) => r.hostId === user.id).length >= 3) {
      return reply({ ok: false, error: 'Bạn đang là chủ của 3 phòng.' })
    }
    let id = makeRoomId()
    while (rooms.has(id)) id = makeRoomId()
    const room = new Room({ id, host: user, minutes: p.minutes, increment: p.increment, color: p.color, isPublic: p.isPublic !== false })
    rooms.set(id, room)
    saveRoom(room)
    reply({ ok: true, roomId: id })
  })

  handle('room:join', (p, reply) => {
    const roomId = String(p.roomId || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
    const room = rooms.get(roomId)
    if (!room) return reply({ ok: false, error: 'Không tìm thấy phòng.' })
    if (!room.members.has(user.id) && room.members.size >= MAX_MEMBERS) return reply({ ok: false, error: 'Phòng đã đầy.' })

    if (currentRoomId && currentRoomId !== roomId) detach()
    currentRoomId = roomId
    socket.join(channel(room))
    const { member, isNew } = room.addMember(user, socket.id)
    if(room.recovering && room.members.get(room.seats.w)?.online && room.members.get(room.seats.b)?.online) {
      clearTimeout(room.timers.recovery)
      room.recovering=false; room.recoveryDeadline=null; room.clock.turnStartedAt=Date.now()
      room.scheduleFlag(()=>announceGameOver(room))
      systemMessage(room,'Hai người chơi đã trở lại. Ván cờ tiếp tục từ trạng thái đã lưu.')
      io.to(channel(room)).emit('room:state',room.snapshot())
    }
    if (isNew) {
      const role = room.roleOf(user.id)
      systemMessage(room, `${user.name} đã vào phòng (${role === 'w' ? 'quân Trắng' : role === 'b' ? 'quân Đen' : 'khán giả'}).`)
    } else {
      systemMessage(room, `${user.name} đã trực tuyến trở lại.`)
    }
    broadcastPresence(room)
    broadcastLobby()
    reply({ ok: true, you: { id: user.id, role: room.roleOf(user.id), name: member.name }, state: room.snapshot() })
  })

  function detach() {
    const room = currentRoom()
    if (!room) return
    socket.leave(channel(room))
    room.detachSocket(user.id, socket.id)
    onMemberOffline(room, user.id)
    currentRoomId = null
  }
  handle('room:leave', (_p, reply) => {
    const room = currentRoom()
    if (room && room.status !== 'playing') {
      // Not mid-game: free the seat immediately.
      socket.leave(channel(room))
      room.detachSocket(user.id, socket.id)
      if (!room.members.get(user.id)?.online) {
        room.removeMember(user.id)
        systemMessage(room, `${user.name} đã rời phòng.`)
        broadcastPresence(room)
        broadcastLobby()
      }
      currentRoomId = null
    } else detach()
    reply({ ok: true })
  })

  // ---- game
  handle('game:move', (p, reply) => {
    const room = requireRoom(reply)
    if (!room) return
    const res = room.tryMove(user.id, p, () => announceGameOver(room))
    if (res.error) {
      if (res.over) announceGameOver(room)
      return reply({ ok: false, error: res.error })
    }
    const { move } = res
    counters.movesPlayed += 1
    io.to(channel(room)).emit('game:move', {
      ply: room.ply,
      san: move.san,
      from: move.from,
      to: move.to,
      fen: room.game.fen(),
      turn: room.game.turn(),
      inCheck: room.game.inCheck(),
      clock: room.snapshotClock(),
      status: room.status,
    })
    if (room.status === 'finished') announceGameOver(room)
    reply({ ok: true })
  })

  handle('game:resign', (_p, reply) => {
    const room = requireRoom(reply)
    if (!room) return
    if (!room.resign(user.id)) return reply({ ok: false, error: 'Hiện chưa thể xin thua.' })
    announceGameOver(room)
    reply({ ok: true })
  })

  handle('game:draw-offer', (_p, reply) => {
    const room = requireRoom(reply)
    if (!room) return
    if (!room.offerDraw(user.id)) return reply({ ok: false, error: 'Hiện chưa thể đề nghị hòa.' })
    io.to(channel(room)).emit('game:draw-offer', { by: room.drawOffer })
    reply({ ok: true })
  })

  handle('game:draw-respond', (p, reply) => {
    const room = requireRoom(reply)
    if (!room) return
    const outcome = room.respondDraw(user.id, Boolean(p.accept))
    if (!outcome) return reply({ ok: false, error: 'Không có đề nghị hòa để trả lời.' })
    if (outcome === 'accepted') announceGameOver(room)
    else io.to(channel(room)).emit('game:draw-offer', { by: null })
    reply({ ok: true })
  })

  handle('game:rematch', (_p, reply) => {
    const room = requireRoom(reply)
    if (!room) return
    const outcome = room.voteRematch(user.id)
    if (!outcome) return reply({ ok: false, error: 'Chưa thể tái đấu.' })
    if (outcome === 'started') {
      systemMessage(room, 'Tái đấu bắt đầu – hai bên đổi màu quân.')
      io.to(channel(room)).emit('room:state', room.snapshot())
      broadcastLobby()
    } else io.to(channel(room)).emit('game:rematch-votes', { votes: [...room.rematchVotes] })
    reply({ ok: true })
  })

  // ---- chat
  handle(
    'chat:send',
    (p, reply) => {
      const room = requireRoom(reply)
      if (!room) return
      const text = String(p.text ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 300)
      if (!text) return reply({ ok: false, error: 'Tin nhắn trống.' })
      io.to(channel(room)).emit('chat:message', room.chatMessage({ user, text }))
      reply({ ok: true })
    },
    { limiter: chatBucket },
  )

  handle('chat:typing', (_p, reply) => {
    const room = requireRoom(reply)
    if (!room) return
    socket.to(channel(room)).emit('chat:typing', { userId: user.id, name: user.name })
    reply({ ok: true })
  })

  // ---- shared music: clients send intents, the server owns the playback state.
  function musicIntent(event, fn) {
    handle(event, (p, reply) => {
      const room = requireRoom(reply)
      if (!room) return
      const m = room.music
      const result = fn(room, m, p)
      if (result === false) return reply({ ok: false, error: 'Lệnh phát nhạc không hợp lệ.' })
      if (result?.note) systemMessage(room, result.note)
      io.to(channel(room)).emit('music:state', room.musicPublic())
      reply({ ok: true })
    })
  }
  const trackTitle = (m, id) => m.tracks.find((t) => t.id === id)?.title || 'track'

  musicIntent('music:add-library', (room, m, p) => {
    const source = catalog.find((t) => t.id === p.trackId)
    if (!source) return false
    const id = `library-${source.id}`
    if (!m.tracks.some((t) => t.id === id)) {
      if (m.tracks.length >= MAX_TRACKS) return false
      m.tracks.push({ ...source, id, builtin: true, lyrics: '', uploadedBy: user.name, uploadedById: user.id })
    }
    room.setMusic({ currentId: id, playing: true, position: 0 })
    return { note: `${user.name} đã chọn “${source.title}” từ kho nhạc.` }
  })

  musicIntent('music:play', (room, m) => {
    if (!m.currentId) return false
    room.setMusic({ playing: true })
  })
  musicIntent('music:pause', (room, m) => {
    if (!m.currentId) return false
    room.setMusic({ playing: false, position: room.musicPosition() })
  })
  musicIntent('music:seek', (room, m, p) => {
    const position = Number(p.position)
    if (!m.currentId || !Number.isFinite(position) || position < 0 || position > 60 * 60 * 6) return false
    room.setMusic({ position })
  })
  musicIntent('music:select', (room, m, p) => {
    if (!m.tracks.some((t) => t.id === p.trackId)) return false
    room.setMusic({ currentId: p.trackId, playing: true, position: 0 })
    return { note: `${user.name} đang phát “${trackTitle(m, p.trackId)}”.` }
  })
  musicIntent('music:step', (room, m, p) => {
    if (!m.tracks.length) return false
    const dir = p.direction === 'prev' ? -1 : 1
    const i = room.currentTrackIndex()
    const next = m.tracks[(i + dir + m.tracks.length) % m.tracks.length]
    room.setMusic({ currentId: next.id, playing: true, position: 0 })
  })
  musicIntent('music:ended', (room, m, p) => {
    // Every client reports "ended"; only the first report for the current track/version counts.
    if (p.trackId !== m.currentId || p.version !== m.version || !m.playing) return false
    const i = room.currentTrackIndex()
    const next = m.tracks[(i + 1) % m.tracks.length]
    if (next.id === m.currentId) room.setMusic({ playing: false, position: 0 })
    else room.setMusic({ currentId: next.id, playing: true, position: 0 })
  })
  musicIntent('music:remove', (room, m, p) => {
    const track = m.tracks.find((t) => t.id === p.trackId)
    if (!track || (track.uploadedById !== user.id && room.hostId !== user.id)) return false
    const wasCurrent = m.currentId === track.id
    m.tracks = m.tracks.filter((t) => t.id !== track.id)
    if (!track.builtin) fs.unlink(track.filePath, () => {})
    if (wasCurrent) room.setMusic({ currentId: m.tracks[0]?.id || null, playing: false, position: 0 })
    else m.version += 1
    return { note: `${user.name} đã xóa “${track.title}”.` }
  })

  // ---- disconnect
  socket.on('disconnect', () => {
    leaveQueueOnClose()
    socketsPerIp.set(ip, Math.max(0, (socketsPerIp.get(ip) || 1) - 1))
    socketsPerUser.set(user.id, Math.max(0, (socketsPerUser.get(user.id) || 1) - 1))
    const room = currentRoom()
    if (room) {
      room.detachSocket(user.id, socket.id)
      onMemberOffline(room, user.id)
    }
  })
})

function checkpoint() { for(const room of rooms.values()) saveRoom(room) }
process.on('SIGTERM',()=>{checkpoint();process.exit(0)})
process.on('SIGINT',()=>{checkpoint();process.exit(0)})
server.listen(PORT, () => console.log(`ChessBeats server listening on http://localhost:${PORT}`))

export { server, io, rooms }
