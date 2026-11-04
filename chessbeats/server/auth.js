// Guest authentication with JSON Web Tokens (JWT).
// A token proves "who" a WebSocket connection belongs to, so sockets cannot spoof identities.
import crypto from 'node:crypto'
import jwt from 'jsonwebtoken'
import fs from 'node:fs'
import path from 'node:path'
import { DATA_DIR, accountById } from './accounts.js'

const secretPath = path.join(DATA_DIR, 'jwt-secret')
if (!process.env.JWT_SECRET && !fs.existsSync(secretPath)) fs.writeFileSync(secretPath, crypto.randomBytes(32).toString('hex'), { mode: 0o600 })
const SECRET = process.env.JWT_SECRET || fs.readFileSync(secretPath, 'utf8')

export function cleanName(raw) {
  return String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .trim()
    .slice(0, 20)
}

export function signToken({ id, name, username }) {
  return jwt.sign({ sub: id, name, ...(username ? { username, v: accountById(id)?.auth_version || 0 } : {}) }, SECRET, { expiresIn: '7d' })
}

export function verifyToken(token) {
  try {
    const payload = jwt.verify(String(token || ''), SECRET)
    if (process.env.NODE_ENV === 'production' && process.env.ALLOW_GUEST_LOGIN !== 'true' && !payload.username) return null
    if (payload.username) { const account=accountById(payload.sub); if(!account || (payload.v || 0)!==account.auth_version) return null }
    return { id: payload.sub, name: payload.name, ...(payload.username ? { username: payload.username } : {}) }
  } catch {
    return null
  }
}

export function newUserId() {
  return crypto.randomUUID()
}
