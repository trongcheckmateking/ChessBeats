import { DatabaseSync } from 'node:sqlite'
import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import fs from 'node:fs'
import path from 'node:path'

const hashPassword = promisify(scrypt)
const PASSWORD_BYTES = 64
const DUMMY_SALT = 'not-a-user-salt'

export const DATA_DIR = path.resolve(process.env.DATA_DIR || 'server/data')
fs.mkdirSync(DATA_DIR, { recursive: true })

export const db = new DatabaseSync(path.join(DATA_DIR, 'accounts.sqlite'))
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    salt TEXT NOT NULL,
    hash TEXT NOT NULL
  );
`)

const userColumns = new Set(db.prepare('PRAGMA table_info(users)').all().map(({ name }) => name))
if (!userColumns.has('email')) db.exec('ALTER TABLE users ADD COLUMN email TEXT')
if (!userColumns.has('auth_version')) db.exec('ALTER TABLE users ADD COLUMN auth_version INTEGER NOT NULL DEFAULT 0')
if (!userColumns.has('email_verified_at')) db.exec('ALTER TABLE users ADD COLUMN email_verified_at INTEGER')
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users(email) WHERE email IS NOT NULL')

const findAccountById = db.prepare(`
  SELECT id, username, name, email, email_verified_at, auth_version
  FROM users WHERE id = ?
`)
const findAccountForLogin = db.prepare('SELECT * FROM users WHERE username = ? OR email = ?')
const insertAccount = db.prepare(`
  INSERT INTO users (id, username, name, salt, hash, email)
  VALUES (?, ?, ?, ?, ?, ?)
`)
const updatePassword = db.prepare(`
  UPDATE users SET salt = ?, hash = ?, auth_version = auth_version + 1 WHERE id = ?
`)

export const accountById = (id) => findAccountById.get(id)

export function normalizeEmail(raw) {
  if (!raw) return null
  if (typeof raw !== 'string' || raw.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.trim())) {
    throw new Error('Email không hợp lệ.')
  }
  return raw.trim().toLowerCase()
}

function normalizeUsername(raw) {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : ''
}

function publicUser(row) {
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    email: row.email || null,
    emailVerified: Boolean(row.email_verified_at),
  }
}

export async function registerAccount({ username, password, name, email }) {
  const normalizedUsername = normalizeUsername(username)
  if (!/^[a-z0-9_]{3,24}$/.test(normalizedUsername)) {
    throw new Error('Tên đăng nhập: 3–24 ký tự chữ, số hoặc dấu _.')
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    throw new Error('Mật khẩu phải dài 8–128 ký tự.')
  }

  const displayName = typeof name === 'string'
    ? name.trim().replace(/[<>\u0000-\u001f]/g, '').slice(0, 20)
    : normalizedUsername
  if (displayName.length < 2) throw new Error('Biệt danh phải có ít nhất 2 ký tự.')

  const normalizedEmail = normalizeEmail(email)
  const salt = randomBytes(16).toString('hex')
  const passwordHash = (await hashPassword(password, salt, PASSWORD_BYTES)).toString('hex')
  const account = { id: randomUUID(), username: normalizedUsername, name: displayName, email: normalizedEmail }

  try {
    insertAccount.run(account.id, account.username, account.name, salt, passwordHash, account.email)
  } catch (error) {
    if (String(error.message).includes('UNIQUE')) {
      throw new Error('Tên đăng nhập hoặc email đã được sử dụng.')
    }
    throw error
  }
  return account
}

export async function loginAccount({ username, password }) {
  if (typeof password !== 'string' || password.length > 128) return null
  const identifier = normalizeUsername(username)
  const account = findAccountForLogin.get(identifier, identifier)
  const actualHash = await hashPassword(password, account?.salt || DUMMY_SALT, PASSWORD_BYTES)

  if (!account || !timingSafeEqual(actualHash, Buffer.from(account.hash, 'hex'))) return null
  if (emailVerificationRequired() && account.email && !account.email_verified_at) return null
  return publicUser(account)
}

export function emailVerificationRequired() {
  if (process.env.EMAIL_VERIFICATION_REQUIRED === 'false') return false
  return process.env.EMAIL_VERIFICATION_REQUIRED === 'true' || process.env.NODE_ENV === 'production'
}

export async function preparePasswordHash(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    throw new Error('Mật khẩu phải dài 8–128 ký tự.')
  }
  const salt = randomBytes(16).toString('hex')
  const hash = (await hashPassword(password, salt, PASSWORD_BYTES)).toString('hex')
  return { salt, hash }
}

export async function changePassword(userId, password) {
  const { salt, hash } = await preparePasswordHash(password)
  updatePassword.run(salt, hash, userId)
}
