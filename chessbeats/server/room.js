// A Room is the server-authoritative state of one game + one shared listening session + chat.
// Clients only send *intents* (move, play, pause...). The server validates and broadcasts the result.
import crypto from 'node:crypto'
import fs from 'node:fs'
import { Chess } from 'chess.js'

const ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no 0/O/1/I to avoid confusion
export const MAX_TRACKS = 10
export const MAX_MEMBERS = 12

export function makeRoomId() {
  let id = ''
  for (let i = 0; i < 6; i += 1) id += ID_ALPHABET[crypto.randomInt(ID_ALPHABET.length)]
  return id
}

export class Room {
  constructor({ id, host, minutes = 10, increment = 0, color = 'random', isPublic = true }) {
    this.id = id
    this.createdAt = Date.now()
    this.hostId = host.id
    this.settings = {
      minutes: clamp(minutes, 1, 60),
      increment: clamp(increment, 0, 30),
      isPublic: Boolean(isPublic),
    }
    this.members = new Map() // userId -> { id, name, sockets:Set, online, role }
    this.seats = { w: null, b: null } // userId or null
    this.pendingHostColor = color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : color === 'b' ? 'b' : 'w'
    this.chat = []
    this.music = { tracks: [], currentId: null, playing: false, position: 0, updatedAt: Date.now(), version: 0 }
    this.rematchVotes = new Set()
    this.timers = { flag: null, abandon: new Map() }
    this.resetGame()
  }

  // ---------- members ----------
  addMember(user, socketId) {
    let member = this.members.get(user.id)
    const isNew = !member
    if (!member) {
      member = { id: user.id, name: user.name, sockets: new Set(), online: true, role: 'spectator', joinedAt: Date.now() }
      this.members.set(user.id, member)
      this.assignSeat(member)
    }
    member.name = user.name
    member.sockets.add(socketId)
    member.online = true
    member.offlineSince = null
    member.reconnectDeadline = null
    clearTimeout(this.timers.abandon.get(user.id))
    this.timers.abandon.delete(user.id)
    return { member, isNew }
  }

  assignSeat(member) {
    if (this.seats.w === member.id || this.seats.b === member.id) return
    const hostPref = this.pendingHostColor
    const other = hostPref === 'w' ? 'b' : 'w'
    let seat = null
    if (member.id === this.hostId) seat = hostPref
    else if (!this.seats[other]) seat = other
    else if (!this.seats[hostPref]) seat = hostPref
    if (seat && !this.seats[seat]) {
      this.seats[seat] = member.id
      member.role = seat
    }
    if (this.seats.w && this.seats.b && this.status === 'waiting') this.status = 'ready'
  }

  roleOf(userId) {
    if (this.seats.w === userId) return 'w'
    if (this.seats.b === userId) return 'b'
    return 'spectator'
  }

  detachSocket(userId, socketId) {
    const member = this.members.get(userId)
    if (!member) return null
    member.sockets.delete(socketId)
    if (member.sockets.size === 0) member.online = false
    return member
  }

  removeMember(userId) {
    const color = this.roleOf(userId)
    if (color !== 'spectator') this.seats[color] = null
    this.members.delete(userId)
    if (this.status === 'ready' && !(this.seats.w && this.seats.b)) this.status = 'waiting'
  }

  get onlineCount() {
    let n = 0
    for (const m of this.members.values()) if (m.online) n += 1
    return n
  }

  // ---------- game ----------
  resetGame() {
    this.gameId = crypto.randomUUID()
    this.recovering = false
    this.recoveryDeadline = null
    this.game = new Chess()
    // Lưu SAN và đếm thế cờ bằng Map để không dựng lại lịch sử mỗi nước.
    this.sans = []
    this.seen = new Map([[positionKey(this.game.fen()), 1]])
    this.status = this.seats?.w && this.seats?.b ? 'ready' : 'waiting' // waiting | ready | playing | finished
    const ms = this.settings.minutes * 60 * 1000
    this.clock = { w: ms, b: ms, turnStartedAt: null }
    this.result = null // { result: '1-0', reason: 'checkmate', winner: 'w' | 'b' | null }
    this.drawOffer = null // 'w' | 'b' | null
    this.lastMove = null
    clearTimeout(this.timers?.flag)
  }

  get ply() {
    return this.sans.length
  }

  // The clock only starts after White's first move (like most chess sites).
  get clockRunning() {
    return this.status === 'playing' && !this.recovering && this.ply >= 1
  }

  snapshotClock(now = Date.now()) {
    const turn = this.game.turn()
    const c = { w: this.clock.w, b: this.clock.b }
    if (this.clockRunning) c[turn] = Math.max(0, c[turn] - (now - this.clock.turnStartedAt))
    return { ...c, running: this.clockRunning ? turn : null, serverNow: now }
  }

  tryMove(userId, { from, to, promotion }, onFlag) {
    if (this.status !== 'ready' && this.status !== 'playing') return { error: 'Ván cờ chưa ở trạng thái đang chơi.' }
    if (this.recovering) return { error: 'Đang chờ hai người chơi quay lại sau khi máy chủ khởi động.' }
    const color = this.roleOf(userId)
    if (color === 'spectator') return { error: 'Khán giả không được đi quân.' }
    if (this.game.turn() !== color) return { error: 'Chưa đến lượt của bạn.' }
    if (typeof from !== 'string' || typeof to !== 'string') return { error: 'Dữ liệu nước đi không hợp lệ.' }

    const now = Date.now()
    const remaining = this.snapshotClock(now)[color]
    if (this.clockRunning) {
      if (remaining <= 0) {
        this.finish(color === 'w' ? '0-1' : '1-0', 'timeout')
        return { error: 'Bạn đã hết thời gian.', over: true }
      }
    }

    let move
    try {
      move = this.game.move({ from, to, promotion: promotion || undefined })
    } catch {
      return { error: 'Nước đi không hợp lệ.' }
    }

    this.sans.push(move.san)
    const key = positionKey(this.game.fen())
    this.seen.set(key, (this.seen.get(key) || 0) + 1)
    // Commit elapsed time only after a legal move. Rejected moves leave the
    // turn's timestamp and stored balance unchanged, so time is never deducted twice.
    this.clock[color] = remaining + this.settings.increment * 1000
    if (this.ply === 1) this.status = 'playing'
    this.clock.turnStartedAt = now
    this.drawOffer = null
    this.lastMove = { from: move.from, to: move.to }
    this.scheduleFlag(onFlag)

    const over = this.checkNaturalEnd(key)
    return { move, over }
  }

  checkNaturalEnd(key) {
    const g = this.game
    if (g.moves().length === 0) { // one move generation answers both "checkmate?" and "stalemate?"
      return g.inCheck() ? this.finish(g.turn() === 'w' ? '0-1' : '1-0', 'checkmate') : this.finish('1/2-1/2', 'stalemate')
    }
    if (g.isInsufficientMaterial()) return this.finish('1/2-1/2', 'insufficient material')
    if ((this.seen.get(key) || 0) >= 3) return this.finish('1/2-1/2', 'threefold repetition')
    if (Number(g.fen().split(' ')[4]) >= 100) return this.finish('1/2-1/2', 'fifty-move rule')
    return false
  }

  scheduleFlag(onFlag) {
    clearTimeout(this.timers.flag)
    if (!this.clockRunning) return
    const turn = this.game.turn()
    const remaining = this.clock[turn]
    this.timers.flag = setTimeout(() => {
      if (this.status !== 'playing' || this.game.turn() !== turn) return
      this.finish(turn === 'w' ? '0-1' : '1-0', 'timeout')
      onFlag?.()
    }, remaining + 30)
  }

  finish(result, reason) {
    if (this.status === 'finished') return true
    // Capture the running clock before changing status (snapshotClock stops
    // subtracting elapsed time once the game is finished).
    const finalClock = this.snapshotClock()
    this.clock.w = finalClock.w
    this.clock.b = finalClock.b
    this.clock.turnStartedAt = null
    clearTimeout(this.timers.flag)
    this.status = 'finished'
    this.recovering = false
    this.recoveryDeadline = null
    clearTimeout(this.timers.recovery)
    const winner = result === '1-0' ? 'w' : result === '0-1' ? 'b' : null
    this.result = { result, reason, winner }
    this.drawOffer = null
    this.rematchVotes.clear()
    return true
  }

  resign(userId) {
    const color = this.roleOf(userId)
    if (color === 'spectator' || this.status === 'finished' || this.status === 'waiting') return false
    return this.finish(color === 'w' ? '0-1' : '1-0', 'resignation')
  }

  offerDraw(userId) {
    const color = this.roleOf(userId)
    if (color === 'spectator' || this.status !== 'playing' || this.drawOffer) return false
    this.drawOffer = color
    return true
  }

  respondDraw(userId, accept) {
    const color = this.roleOf(userId)
    if (color === 'spectator' || !this.drawOffer || this.drawOffer === color) return null
    if (accept) {
      this.finish('1/2-1/2', 'agreement')
      return 'accepted'
    }
    this.drawOffer = null
    return 'declined'
  }

  voteRematch(userId) {
    if (this.status !== 'finished' || this.roleOf(userId) === 'spectator') return false
    this.rematchVotes.add(userId)
    if (this.rematchVotes.size >= 2) {
      const { w, b } = this.seats
      this.seats = { w: b, b: w } // swap colors
      for (const m of this.members.values()) m.role = this.roleOf(m.id)
      this.rematchVotes.clear()
      this.resetGame()
      return 'started'
    }
    return 'waiting'
  }

  // ---------- music (shared listening) ----------
  musicPosition(now = Date.now()) {
    const m = this.music
    return m.playing ? m.position + (now - m.updatedAt) / 1000 : m.position
  }

  setMusic(patch) {
    const now = Date.now()
    const m = this.music
    const position = patch.position ?? this.musicPosition(now)
    Object.assign(m, patch, { position: Math.max(0, position), updatedAt: now })
    m.version += 1
  }

  currentTrackIndex() {
    return this.music.tracks.findIndex((t) => t.id === this.music.currentId)
  }

  // ---------- serialisation ----------
  chatMessage({ user, text, system = false }) {
    const msg = { id: crypto.randomUUID(), ts: Date.now(), system, userId: user?.id || null, name: user?.name || 'System', text }
    this.chat.push(msg)
    if (this.chat.length > 100) this.chat.shift()
    return msg
  }

  publicMembers() {
    return [...this.members.values()].map((m) => ({
      id: m.id, name: m.name, online: m.online, role: this.roleOf(m.id), reconnectDeadline: m.reconnectDeadline || null,
    }))
  }

  musicPublic(now = Date.now()) {
    const m = this.music
    return {
      tracks: m.tracks.map(({ filePath, ...t }) => t),
      currentId: m.currentId,
      playing: m.playing,
      position: m.position,
      updatedAt: m.updatedAt,
      version: m.version,
      serverNow: now,
    }
  }

  snapshot() {
    const now = Date.now()
    return {
      id: this.id,
      hostId: this.hostId,
      gameId: this.gameId,
      recovering: this.recovering,
      recoveryDeadline: this.recoveryDeadline,
      settings: this.settings,
      status: this.status,
      members: this.publicMembers(),
      seats: {
        w: this.seats.w ? { id: this.seats.w, name: this.members.get(this.seats.w)?.name } : null,
        b: this.seats.b ? { id: this.seats.b, name: this.members.get(this.seats.b)?.name } : null,
      },
      fen: this.game.fen(),
      moves: this.sans,
      lastMove: this.lastMove,
      turn: this.game.turn(),
      inCheck: this.game.inCheck(),
      clock: this.snapshotClock(now),
      result: this.result,
      drawOffer: this.drawOffer,
      rematchVotes: [...this.rematchVotes],
      chat: this.chat,
      music: this.musicPublic(now),
    }
  }

  exportState() {
    const clock = this.snapshotClock()
    return { schema:1, id:this.id, gameId:this.gameId, createdAt:this.createdAt, hostId:this.hostId, settings:this.settings, pendingHostColor:this.pendingHostColor,
      members:this.publicMembers(), seats:this.seats, sans:this.sans, status:this.status, clock:{w:clock.w,b:clock.b},
      result:this.result, lastMove:this.lastMove, chat:this.chat, drawOffer:this.drawOffer, seen:[...this.seen],
      music:{...this.music,position:this.musicPosition(),updatedAt:Date.now()}, savedAt:Date.now() }
  }

  static restore(state) {
    const room=new Room({id:state.id,host:{id:state.hostId},...state.settings,color:state.pendingHostColor})
    room.createdAt=state.createdAt; room.gameId=state.gameId; room.pendingHostColor=state.pendingHostColor
    room.seats=state.seats; room.members=new Map(state.members.map(m=>[m.id,{...m,online:false,sockets:new Set(),reconnectDeadline:null}]))
    room.game=new Chess(); state.sans.forEach(san=>room.game.move(san)); room.sans=state.sans
    room.seen=new Map(state.seen); room.status=state.status; room.result=state.result; room.lastMove=state.lastMove
    room.clock={...state.clock,turnStartedAt:null}; room.chat=state.chat; room.drawOffer=null
    const tracks=state.music.tracks.filter(t=>fs.existsSync(t.filePath))
    room.music={...state.music,tracks,playing:false,updatedAt:Date.now(),version:state.music.version+1}
    if(!tracks.some(t=>t.id===room.music.currentId)) {room.music.currentId=tracks[0]?.id || null; room.music.position=0}
    if(room.status==='playing') {room.recovering=true; room.recoveryDeadline=Date.now()+60_000}
    return room
  }

  lobbyEntry() {
    const host = this.members.get(this.hostId)
    return {
      id: this.id,
      host: host?.name || '?',
      minutes: this.settings.minutes,
      increment: this.settings.increment,
      players: Number(Boolean(this.seats.w)) + Number(Boolean(this.seats.b)),
      watching: this.members.size,
      createdAt: this.createdAt,
    }
  }
}

// Position identity for repetition: placement + side to move + castling + en-passant (not the move counters).
function positionKey(fen) {
  return fen.split(' ').slice(0, 4).join(' ')
}

function clamp(value, min, max) {
  const n = Number(value)
  if (!Number.isFinite(n)) return min
  return Math.min(max, Math.max(min, Math.round(n)))
}
