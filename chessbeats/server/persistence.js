import { db } from './accounts.js'
import { buildCanonicalPgn } from '../src/utils/gameHistory.js'

// Repositories for persisted room snapshots and finished games. The game
// payload remains JSON because PGN/SAN history is naturally a variable-length
// document; player ownership and per-user hiding stay relational/indexable.
db.exec(`
  CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    state TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS games (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS game_players (
    game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    color TEXT NOT NULL CHECK (color IN ('w', 'b')),
    hidden INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1)),
    PRIMARY KEY (game_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS game_players_user_history
    ON game_players(user_id, hidden, game_id);
`)

const roomUpsert = db.prepare('INSERT OR REPLACE INTO rooms (id, state) VALUES (?, ?)')
const roomDelete = db.prepare('DELETE FROM rooms WHERE id = ?')
const roomStates = db.prepare('SELECT state FROM rooms')
const gameInsert = db.prepare('INSERT OR IGNORE INTO games (id, data) VALUES (?, ?)')
const userExists = db.prepare('SELECT id FROM users WHERE id = ?')
const playerInsert = db.prepare('INSERT OR IGNORE INTO game_players (game_id, user_id, color) VALUES (?, ?, ?)')
const gameHistory = db.prepare(`
  SELECT games.data, game_players.color
  FROM games
  JOIN game_players ON games.id = game_players.game_id
  WHERE game_players.user_id = ? AND game_players.hidden = 0
  ORDER BY games.rowid DESC
  LIMIT 500
`)

export function saveRoom(room) {
  roomUpsert.run(room.id, JSON.stringify(room.exportState()))
}

// Gom checkpoint đồng hồ thành một transaction thay vì commit từng phòng.
export function checkpointRooms(rooms) {
  db.exec('BEGIN IMMEDIATE')
  try {
    for (const room of rooms) saveRoom(room)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function removeRoom(id) {
  roomDelete.run(id)
}

export function loadRoomStates() {
  return roomStates.all().map((row) => JSON.parse(row.state))
}

export function recordGame(room) {
  if (!room.result) return

  const date = new Date().toISOString()
  const mode = `Online ${room.settings.minutes}+${room.settings.increment}`
  const timeControl = `${room.settings.minutes * 60}+${room.settings.increment}`
  const white = room.members.get(room.seats.w)?.name || 'Trắng'
  const black = room.members.get(room.seats.b)?.name || 'Đen'
  const data = {
    id: room.gameId,
    sessionId: room.gameId,
    date,
    mode,
    timeControl,
    white,
    black,
    result: room.result.result,
    termination: room.result.reason,
    moves: room.ply,
    sanMoves: room.sans,
    serverStored: true,
  }
  data.pgn = buildCanonicalPgn(data)

  db.exec('BEGIN IMMEDIATE')
  try {
    gameInsert.run(data.id, JSON.stringify(data))
    for (const color of ['w', 'b']) {
      const userId = room.seats[color]
      if (userId && userExists.get(userId)) playerInsert.run(data.id, userId, color)
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function accountHistory(userId) {
  return gameHistory.all(userId).map((row) => ({
    ...JSON.parse(row.data),
    playerColor: row.color,
  }))
}

export function hideHistory(userId, id) {
  if (id) {
    db.prepare('UPDATE game_players SET hidden = 1 WHERE user_id = ? AND game_id = ?').run(userId, id)
    return
  }
  db.prepare('UPDATE game_players SET hidden = 1 WHERE user_id = ?').run(userId)
}
