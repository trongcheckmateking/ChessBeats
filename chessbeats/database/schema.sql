-- ChessBeats SQLite schema (fresh database).
-- The application also creates/upgrades these tables automatically on startup.
-- No test accounts are seeded; register through the application.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  salt TEXT NOT NULL,
  hash TEXT NOT NULL,
  email TEXT,
  auth_version INTEGER NOT NULL DEFAULT 0,
  email_verified_at INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email
  ON users(email) WHERE email IS NOT NULL;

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

CREATE TABLE IF NOT EXISTS email_verifications (
  id_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_sent_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS email_verifications_user
  ON email_verifications(user_id);

CREATE TABLE IF NOT EXISTS password_resets (
  hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires INTEGER NOT NULL,
  email TEXT,
  auth_version INTEGER,
  delivered INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS password_resets_user
  ON password_resets(user_id);

CREATE TABLE IF NOT EXISTS password_reset_requests (
  email_hash TEXT PRIMARY KEY,
  last_sent INTEGER NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);
