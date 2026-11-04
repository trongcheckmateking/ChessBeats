import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import net from 'node:net'
import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'chessbeats-reset-'))
process.env.DATA_DIR = temp
process.env.EMAIL_VERIFICATION_REQUIRED = 'false'
let failDelivery = false, mails = [], count = 0, db
const smtp = net.createServer(socket => {
  socket.write('220 local-test ESMTP\r\n')
  let buffer = '', body = '', inData = false
  socket.on('data', chunk => {
    buffer += chunk.toString()
    let end
    while ((end = buffer.indexOf('\r\n')) >= 0) {
      const line = buffer.slice(0, end); buffer = buffer.slice(end + 2)
      if (inData) {
        if (line === '.') {
          if (!failDelivery) mails.push(body)
          socket.write(failDelivery ? '550 test delivery rejected\r\n' : '250 queued\r\n')
          body = ''; inData = false
        } else body += line + '\r\n'
      } else if (/^EHLO|^HELO/i.test(line)) socket.write('250 local-test\r\n')
      else if (/^DATA/i.test(line)) { inData = true; socket.write('354 send data\r\n') }
      else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n')
      else socket.write('250 OK\r\n')
    }
  })
})
const check = (value, label) => { assert.ok(value, label); count++; console.log('ok', label) }
const digest = value => createHash('sha256').update(value).digest('hex')
const tokenIn = raw => raw.replace(/=\r\n/g, '').replace(/=3D/g, '=').match(/token=([a-f0-9]{64})/)?.[1]
try {
  // Mô phỏng schema bản cũ để kiểm tra cập nhật không mất dữ liệu.
  const old = new DatabaseSync(path.join(temp, 'accounts.sqlite'))
  old.exec('CREATE TABLE password_resets (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires INTEGER NOT NULL)')
  old.close()
  await new Promise(resolve => smtp.listen(0, '127.0.0.1', resolve))
  Object.assign(process.env, {SMTP_HOST:'127.0.0.1',SMTP_PORT:String(smtp.address().port),SMTP_SECURE:'false',SMTP_USER:'',SMTP_PASS:'',MAIL_FROM:'ChessBeats <test@example.test>',PUBLIC_URL:'http://localhost:5173'})
  const accounts = await import('../server/accounts.js'); db = accounts.db
  const reset = await import('../server/passwordReset.js')
  const { signToken, verifyToken } = await import('../server/auth.js')
  const user = await accounts.registerAccount({username:'alice',name:'Alice',email:'alice@example.test',password:'old-password-123'})
  const session = signToken(user)
  check(db.prepare('PRAGMA table_info(password_resets)').all().some(c => c.name === 'delivered'), 'legacy schema upgraded')
  check(reset.mailReady(), 'local SMTP and public URL configured')
  const validUrl = process.env.PUBLIC_URL
  for (const url of ['javascript:alert(1)','http://evil.example','https://example.com/subpath','https://name:password@example.com']) {
    process.env.PUBLIC_URL = url; check(!reset.mailReady(), 'unsafe public URL rejected')
  }
  process.env.PUBLIC_URL = validUrl
  await assert.rejects(reset.requestPasswordReset('not-an-email'), /Email/); count++
  await reset.requestPasswordReset('unknown@example.test')
  check(mails.length === 0, 'unknown email sends no message')
  await reset.requestPasswordReset('Alice@Example.test')
  let token = tokenIn(mails.at(-1))
  check(Boolean(token), 'SMTP captured a real reset link')
  const row = db.prepare('SELECT * FROM password_resets WHERE hash=?').get(digest(token))
  check(row && row.hash !== token && row.expires > Date.now() + 29*60_000, 'token stored hashed with 30-minute lifetime')
  check(reset.validatePasswordReset(token).ok && reset.validatePasswordReset(token).ok, 'checking link does not consume it')
  await Promise.all([reset.requestPasswordReset('alice@example.test'),reset.requestPasswordReset('ALICE@example.test')])
  check(mails.length === 1, 'cooldown prevents duplicate and concurrent mail sends')
  const release = () => db.prepare('UPDATE password_reset_requests SET last_sent=?').run(Date.now()-61_000)
  release(); failDelivery = true
  await reset.requestPasswordReset('alice@example.test')
  check(reset.validatePasswordReset(token).ok, 'SMTP failure preserves old valid link')
  check(db.prepare('SELECT count(*) n FROM password_resets').get().n === 1, 'failed message token removed')
  release(); failDelivery = false
  await reset.requestPasswordReset('alice@example.test')
  assert.throws(() => reset.validatePasswordReset(token)); count++
  token = tokenIn(mails.at(-1))
  check(reset.validatePasswordReset(token).ok, 'successful resend replaces old link')
  await assert.rejects(reset.resetPassword(token, 'short'), /8–128/); count++
  check(reset.validatePasswordReset(token).ok, 'invalid password does not consume link')
  const race = await Promise.allSettled([reset.resetPassword(token,'new-password-123'),reset.resetPassword(token,'new-password-123')])
  check(race.filter(r => r.status === 'fulfilled').length === 1, 'concurrent reset has exactly one winner')
  check(!await accounts.loginAccount({username:'alice',password:'old-password-123'}), 'old password rejected')
  check(Boolean(await accounts.loginAccount({username:'alice',password:'new-password-123'})), 'new password accepted')
  check(!verifyToken(session), 'old JWT session invalidated')
  assert.throws(() => reset.validatePasswordReset(token)); count++
  const freshToken = async () => {
    db.prepare('DELETE FROM password_reset_requests').run()
    await reset.requestPasswordReset('alice@example.test')
    return tokenIn(mails.at(-1))
  }
  token = await freshToken()
  db.prepare('UPDATE password_resets SET expires=?').run(Date.now()-1)
  await assert.rejects(reset.resetPassword(token,'expired-pass-123')); count++
  token = await freshToken()
  db.prepare('UPDATE users SET email=? WHERE id=?').run('new@example.test',user.id)
  assert.throws(() => reset.validatePasswordReset(token)); count++
  db.prepare('UPDATE users SET email=? WHERE id=?').run('alice@example.test',user.id)
  token = await freshToken()
  await accounts.changePassword(user.id,'changed-elsewhere-123')
  await assert.rejects(reset.resetPassword(token,'stale-password-123')); count++
  db.prepare('DELETE FROM password_reset_requests').run()
  const before = mails.length
  for (let i=0;i<6;i++) { release(); await reset.requestPasswordReset('alice@example.test') }
  check(mails.length-before === 5, 'hourly limit caps email delivery at five')
  check(db.prepare('SELECT username FROM users WHERE id=?').get(user.id).username === 'alice', 'existing account preserved')
  console.log(`${count} password reset checks passed`)
} finally {
  db?.close()
  await new Promise(resolve => smtp.close(resolve))
  await fs.rm(temp, {recursive:true,force:true})
}
