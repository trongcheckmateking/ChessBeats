import { randomBytes, createHash } from 'node:crypto'
import nodemailer from 'nodemailer'
import { db, normalizeEmail, preparePasswordHash } from './accounts.js'

const TOKEN_TTL_MS = 30 * 60_000
const RESEND_WAIT_MS = 60_000
const HOUR_MS = 60 * 60_000
const INVALID_LINK = 'Liên kết không hợp lệ, đã hết hạn hoặc đã được sử dụng.'
const digest = (value) => createHash('sha256').update(value).digest('hex')

db.exec('CREATE TABLE IF NOT EXISTS password_resets (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires INTEGER NOT NULL)')
// Nâng schema ngay trên database cũ, không xóa tài khoản hoặc lịch sử.
const columns = new Set(db.prepare('PRAGMA table_info(password_resets)').all().map(row => row.name))
for (const [name, type] of [['email', 'TEXT'], ['auth_version', 'INTEGER'], ['delivered', 'INTEGER NOT NULL DEFAULT 0']]) {
  if (!columns.has(name)) db.exec(`ALTER TABLE password_resets ADD COLUMN ${name} ${type}`)
}
db.exec(`
  CREATE INDEX IF NOT EXISTS password_resets_user ON password_resets(user_id);
  CREATE TABLE IF NOT EXISTS password_reset_requests (
    email_hash TEXT PRIMARY KEY, last_sent INTEGER NOT NULL,
    window_start INTEGER NOT NULL, count INTEGER NOT NULL
  );
`)

export function resetPublicUrl() {
  let url
  try { url = new URL(process.env.PUBLIC_URL) } catch {
    throw new Error('Hãy cấu hình PUBLIC_URL đúng địa chỉ web trước khi gửi email.')
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error('PUBLIC_URL cần là địa chỉ HTTPS, hoặc HTTP localhost khi chạy thử.')
  }
  return new URL('/reset-password', url)
}

export function mailReady() {
  try { resetPublicUrl(); return Boolean(process.env.SMTP_HOST && process.env.MAIL_FROM) } catch { return false }
}

export function createResetMailer() {
  if (!process.env.SMTP_HOST || !process.env.MAIL_FROM) {
    throw new Error('Email khôi phục chưa được cấu hình. Hãy liên hệ người quản lý web.')
  }
  const local = ['localhost', '127.0.0.1', '::1'].includes(process.env.SMTP_HOST)
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    requireTLS: !local && process.env.SMTP_SECURE !== 'true',
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000,
  })
}

function reserveRequest(email, now) {
  const key = digest(email)
  db.exec('BEGIN IMMEDIATE')
  try {
    db.prepare('DELETE FROM password_reset_requests WHERE last_sent < ?').run(now - HOUR_MS)
    const current = db.prepare('SELECT * FROM password_reset_requests WHERE email_hash=?').get(key)
    const sameWindow = current && now - current.window_start < HOUR_MS
    if (current && (now - current.last_sent < RESEND_WAIT_MS || (sameWindow && current.count >= 5))) {
      db.exec('COMMIT')
      return false
    }
    db.prepare('INSERT OR REPLACE INTO password_reset_requests VALUES (?,?,?,?)')
      .run(key, now, sameWindow ? current.window_start : now, sameWindow ? current.count + 1 : 1)
    db.exec('COMMIT')
    return true
  } catch (error) { db.exec('ROLLBACK'); throw error }
}

export async function requestPasswordReset(rawEmail) {
  const url = resetPublicUrl()
  const mailer = createResetMailer()
  let email
  try { email = normalizeEmail(rawEmail) } catch { throw new Error('Email không hợp lệ.') }
  if (!email) throw new Error('Email không hợp lệ.')
  const now = Date.now()
  // Cùng phản hồi cho email lạ, gửi thành công và yêu cầu đang chờ để tránh dò tài khoản.
  if (!reserveRequest(email, now)) return
  db.prepare('DELETE FROM password_resets WHERE expires <= ?').run(now)
  const account = db.prepare('SELECT id,email,auth_version FROM users WHERE email=?').get(email)
  if (!account) return
  const token = randomBytes(32).toString('hex'), hash = digest(token)
  db.prepare('INSERT INTO password_resets(hash,user_id,expires,email,auth_version,delivered) VALUES (?,?,?,?,?,0)')
    .run(hash, account.id, now + TOKEN_TTL_MS, email, account.auth_version)
  url.searchParams.set('token', token)
  try {
    await mailer.sendMail({
      from: process.env.MAIL_FROM, to: email, subject: 'Đặt lại mật khẩu ChessBeats',
      text: `Bạn đã yêu cầu đặt lại mật khẩu ChessBeats.\nMở liên kết sau trong vòng 30 phút:\n${url}\n\nLiên kết chỉ dùng một lần. Nếu không yêu cầu, hãy bỏ qua email này. Mật khẩu hiện tại vẫn giữ nguyên.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;line-height:1.6"><h2>ChessBeats · Đặt lại mật khẩu</h2><p>Bạn vừa yêu cầu khôi phục tài khoản.</p><p><a href="${url}" style="background:#658b39;color:white;padding:12px 20px;border-radius:8px;display:inline-block;text-decoration:none">Đặt lại mật khẩu</a></p><p>Liên kết có hiệu lực <strong>30 phút</strong> và chỉ dùng một lần. Nếu không yêu cầu, bạn có thể bỏ qua thư này; mật khẩu không thay đổi.</p></div>`,
    })
    // Chỉ thay link cũ sau khi SMTP nhận thư mới; email gửi lỗi không làm mất link còn dùng được.
    db.exec('BEGIN IMMEDIATE')
    try {
      const current = db.prepare('SELECT email,auth_version FROM users WHERE id=?').get(account.id)
      if (current?.email === email && current.auth_version === account.auth_version) {
        db.prepare('UPDATE password_resets SET delivered=1 WHERE hash=?').run(hash)
        db.prepare('DELETE FROM password_resets WHERE user_id=? AND hash<>?').run(account.id, hash)
      } else db.prepare('DELETE FROM password_resets WHERE hash=?').run(hash)
      db.exec('COMMIT')
    } catch (error) { db.exec('ROLLBACK'); throw error }
  } catch (error) {
    db.prepare('DELETE FROM password_resets WHERE hash=?').run(hash)
    // Không ghi địa chỉ email, nội dung thư hay token vào log.
    console.error('Password reset delivery failed:', error.code || 'mail error')
  } finally { mailer.close() }
}

function findValidReset(token) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw new Error(INVALID_LINK)
  const record = db.prepare(`SELECT r.* FROM password_resets r JOIN users u ON u.id=r.user_id
    WHERE r.hash=? AND r.expires>? AND r.delivered=1 AND r.email=u.email AND r.auth_version=u.auth_version`)
    .get(digest(token), Date.now())
  if (!record) throw new Error(INVALID_LINK)
  return record
}

export function validatePasswordReset(token) {
  findValidReset(token)
  return { ok: true }
}

export async function resetPassword(token, password) {
  findValidReset(token)
  const { salt, hash } = await preparePasswordHash(password)
  // Sau bước băm bất đồng bộ, kiểm tra lại rồi đổi mật khẩu và thu hồi token trong cùng transaction.
  db.exec('BEGIN IMMEDIATE')
  try {
    const record = findValidReset(token)
    db.prepare('UPDATE users SET salt=?,hash=?,auth_version=auth_version+1 WHERE id=?').run(salt, hash, record.user_id)
    db.prepare('DELETE FROM password_resets WHERE user_id=?').run(record.user_id)
    db.exec('COMMIT')
    return record.user_id
  } catch (error) { db.exec('ROLLBACK'); throw error }
}
