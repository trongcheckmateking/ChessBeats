import { createHmac, createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import nodemailer from 'nodemailer'
import { accountById, DATA_DIR, db } from './accounts.js'

db.exec(`
  CREATE TABLE IF NOT EXISTS email_verifications (
    id_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    last_sent_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS email_verifications_user ON email_verifications(user_id);
`)

const OTP_SECRET_FILE = path.join(DATA_DIR, 'email-otp-secret')
if (!process.env.EMAIL_OTP_SECRET && !fs.existsSync(OTP_SECRET_FILE)) {
  fs.writeFileSync(OTP_SECRET_FILE, randomBytes(32).toString('hex'), { mode: 0o600 })
}
const OTP_SECRET = process.env.EMAIL_OTP_SECRET || fs.readFileSync(OTP_SECRET_FILE, 'utf8')
const CODE_TTL_MS = 10 * 60_000
const RESEND_WAIT_MS = 60_000
const MAX_ATTEMPTS = 5
const hashId = (id) => createHash('sha256').update(id).digest('hex')
const hashCode = (id, code) => createHmac('sha256', OTP_SECRET).update(`${id}:${code}`).digest('hex')

export function emailDeliveryReady() {
  return Boolean(process.env.SMTP_HOST && process.env.MAIL_FROM)
}

function transporter() {
  if (!emailDeliveryReady()) throw new Error('Email xác minh chưa được cấu hình. Hãy liên hệ người quản lý web.')
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    connectionTimeout: 10_000,
    socketTimeout: 15_000,
  })
}

async function sendCode({ account, code }) {
  const mailer = transporter()
  try {
    await mailer.sendMail({
      from: process.env.MAIL_FROM,
      to: account.email,
      subject: 'Mã xác minh ChessBeats',
      text: `Mã xác minh tài khoản ChessBeats của bạn là: ${code}\nMã có hiệu lực trong 10 phút. Không chia sẻ mã này với người khác.`,
    })
  } catch (error) {
    console.error('Email verification delivery failed:', error.code || 'mail error')
    throw new Error('Không gửi được email xác minh. Kiểm tra cấu hình SMTP rồi thử lại.')
  } finally {
    mailer.close()
  }
}

export async function requestEmailVerification(userId) {
  const account = accountById(userId)
  if (!account?.email) throw new Error('Hãy thêm email để xác minh tài khoản.')
  if (account.email_verified_at) return { alreadyVerified: true, email: account.email }
  const now = Date.now()
  const current = db.prepare('SELECT last_sent_at FROM email_verifications WHERE user_id = ?').get(userId)
  if (current && now - current.last_sent_at < RESEND_WAIT_MS) {
    throw new Error('Vui lòng đợi 60 giây trước khi gửi mã mới.')
  }

  const challengeId = randomBytes(24).toString('hex')
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  db.prepare('DELETE FROM email_verifications WHERE user_id = ? OR expires_at < ?').run(userId, now)
  db.prepare(`INSERT INTO email_verifications (id_hash, user_id, code_hash, expires_at, attempts, last_sent_at)
    VALUES (?, ?, ?, ?, 0, ?)`)
    .run(hashId(challengeId), userId, hashCode(challengeId, code), now + CODE_TTL_MS, now)
  try {
    await sendCode({ account, code })
  } catch (error) {
    db.prepare('DELETE FROM email_verifications WHERE id_hash = ?').run(hashId(challengeId))
    throw error
  }
  return { verificationRequired: true, challengeId, email: account.email, expiresInSeconds: CODE_TTL_MS / 1000 }
}

export async function resendEmailVerification(challengeId) {
  if (typeof challengeId !== 'string' || !/^[a-f0-9]{48}$/.test(challengeId)) throw new Error('Yêu cầu xác minh không hợp lệ.')
  const idHash = hashId(challengeId)
  const record = db.prepare('SELECT * FROM email_verifications WHERE id_hash = ?').get(idHash)
  if (!record || record.expires_at < Date.now()) throw new Error('Yêu cầu xác minh đã hết hạn. Hãy đăng ký lại.')
  const now = Date.now()
  if (now - record.last_sent_at < RESEND_WAIT_MS) throw new Error('Vui lòng đợi 60 giây trước khi gửi mã mới.')
  const account = accountById(record.user_id)
  if (!account?.email || account.email_verified_at) throw new Error('Tài khoản không cần xác minh email.')
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  db.prepare('UPDATE email_verifications SET last_sent_at = ? WHERE id_hash = ?').run(now, idHash)
  try {
    await sendCode({ account, code })
    const updated = db.prepare('UPDATE email_verifications SET code_hash = ?, attempts = 0, expires_at = ? WHERE id_hash = ?')
      .run(hashCode(challengeId, code), now + CODE_TTL_MS, idHash)
    if (!updated.changes) throw new Error('Yêu cầu xác minh đã hết hạn. Hãy đăng ký lại.')
  } catch (error) {
    db.prepare('UPDATE email_verifications SET last_sent_at = ? WHERE id_hash = ? AND last_sent_at = ?')
      .run(record.last_sent_at, idHash, now)
    throw error
  }
  return { ok: true, expiresInSeconds: CODE_TTL_MS / 1000 }
}

export function confirmEmailVerification(challengeId, rawCode) {
  if (typeof challengeId !== 'string' || !/^[a-f0-9]{48}$/.test(challengeId) || typeof rawCode !== 'string' || !/^\d{6}$/.test(rawCode)) {
    throw new Error('Mã xác minh không hợp lệ hoặc đã hết hạn.')
  }
  const idHash = hashId(challengeId)
  const record = db.prepare('SELECT * FROM email_verifications WHERE id_hash = ?').get(idHash)
  if (!record || record.expires_at < Date.now() || record.attempts >= MAX_ATTEMPTS) {
    db.prepare('DELETE FROM email_verifications WHERE id_hash = ?').run(idHash)
    throw new Error('Mã xác minh không hợp lệ hoặc đã hết hạn.')
  }
  const actual = Buffer.from(hashCode(challengeId, rawCode), 'hex')
  const expected = Buffer.from(record.code_hash, 'hex')
  if (!timingSafeEqual(actual, expected)) {
    db.prepare('UPDATE email_verifications SET attempts = attempts + 1 WHERE id_hash = ?').run(idHash)
    throw new Error('Mã xác minh không đúng.')
  }

  db.exec('BEGIN IMMEDIATE')
  try {
    const claim = db.prepare('DELETE FROM email_verifications WHERE id_hash = ?').run(idHash)
    if (!claim.changes) throw new Error('Mã xác minh đã được sử dụng.')
    db.prepare('UPDATE users SET email_verified_at = ? WHERE id = ? AND email_verified_at IS NULL').run(Date.now(), record.user_id)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
  const user = accountById(record.user_id)
  if (!user?.email_verified_at) throw new Error('Không thể xác minh email tài khoản này.')
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email || null,
    emailVerified: true,
  }
}
