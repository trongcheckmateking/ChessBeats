import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'

const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'chessbeats-email-auth-'))
const port = Number(process.env.TEST_AUTH_PORT || 3471)
const smtpPort = port + 1
const base = `http://127.0.0.1:${port}`
let child
let rawMessages = []
let checks = 0
const smtp = net.createServer((socket) => {
  socket.write('220 local-test ESMTP\r\n')
  let buffer = ''
  let message = ''
  let inData = false
  socket.on('data', (chunk) => {
    buffer += chunk.toString()
    let end
    while ((end = buffer.indexOf('\r\n')) >= 0) {
      const line = buffer.slice(0, end)
      buffer = buffer.slice(end + 2)
      if (inData) {
        if (line === '.') { rawMessages.push(message); message = ''; inData = false; socket.write('250 queued\r\n') }
        else message += `${line}\r\n`
      } else if (/^EHLO|^HELO/i.test(line)) socket.write('250 local-test\r\n')
      else if (/^MAIL|^RCPT|^RSET/i.test(line)) socket.write('250 OK\r\n')
      else if (/^DATA/i.test(line)) { inData = true; socket.write('354 End with dot\r\n') }
      else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n')
      else socket.write('250 OK\r\n')
    }
  })
})
const check = (condition, label) => { assert.ok(condition, label); checks++; console.log('ok', label) }
const json = async (route, method, body) => {
  const response = await fetch(`${base}${route}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  return { status: response.status, data: await response.json() }
}
const authenticatedJson = async (route, method, body, token) => {
  const response = await fetch(`${base}${route}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  })
  return { status: response.status, data: await response.json() }
}
function emailCode(raw) {
  const [headers, ...bodyParts] = raw.split(/\r?\n\r?\n/)
  const body = bodyParts.join('\n')
  if (/Content-Transfer-Encoding:\s*base64/i.test(headers)) {
    return Buffer.from(body.replace(/\s/g, ''), 'base64').toString('utf8').match(/là:?\s*(\d{6})/i)?.[1]
  }
  const quotedPrintable = body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
  const decoded = Buffer.from(quotedPrintable, 'latin1').toString('utf8')
  return decoded.match(/(?:là|la):?\s*(\d{6})/i)?.[1]
    || decoded.match(/\b(\d{6})\b/)?.[1]
}

try {
  await new Promise((resolve) => smtp.listen(smtpPort, '127.0.0.1', resolve))
  let log = ''
  child = spawn(process.execPath, ['server/index.js'], {
    env: {
      ...process.env, PORT: String(port), NODE_ENV: 'production', EMAIL_VERIFICATION_REQUIRED: 'true',
      DATA_DIR: dataDir, LOGIN_RATE_MAX: '1000', EMAIL_VERIFY_RATE_MAX: '1000', SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtpPort),
      SMTP_SECURE: 'false', MAIL_FROM: 'noreply@example.test',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  child.stdout.on('data', (chunk) => { log += chunk.toString() })
  child.stderr.on('data', (chunk) => { log += chunk.toString() })
  let ready = false
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(`${base}/api/stats`)).ok) { ready = true; break } } catch {}
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  assert.ok(ready, `server did not start: ${log}`)

  const credentials = { username: 'emailuser', password: 'chessbeats-pass-12', name: 'Email User', email: 'emailuser@example.test' }
  const registration = await json('/api/register', 'POST', credentials)
  check(registration.status === 202 && registration.data.verificationRequired, 'registration sends email OTP and does not issue a session early')
  check(Boolean(registration.data.challengeId) && rawMessages.length === 1, 'server stores challenge and delivers OTP through SMTP')
  const code = emailCode(rawMessages.at(-1))
  check(Boolean(code), 'test SMTP can read the emailed six-digit code')
  const challenge = registration.data.challengeId
  check((await json('/api/login', 'POST', { username: credentials.username, password: credentials.password })).status === 401, 'unverified account cannot log in')
  const wrongCode = code === '000000' ? '000001' : '000000'
  check((await json('/api/email/verify', 'POST', { challengeId: challenge, code: wrongCode })).status === 400, 'wrong OTP is rejected')
  check((await json('/api/email/resend', 'POST', { challengeId: challenge })).status === 400, 'resend cooldown is enforced')
  const verified = await json('/api/email/verify', 'POST', { challengeId: challenge, code })
  check(verified.status === 200 && verified.data.user.emailVerified && verified.data.token, 'valid OTP verifies email and issues a signed session')
  check((await json('/api/email/verify', 'POST', { challengeId: challenge, code })).status === 400, 'OTP is single-use')
  const login = await json('/api/login', 'POST', { username: credentials.email, password: credentials.password })
  check(login.status === 200 && login.data.user.emailVerified, 'verified account can log in by email and password')
  const replacementEmail = 'emailuser-new@example.test'
  const changed = await authenticatedJson('/api/account/email', 'PUT', { email: replacementEmail, password: credentials.password }, login.data.token)
  check(changed.status === 202 && rawMessages.length === 2, 'changing account email sends another verification code')
  const changedCode = emailCode(rawMessages.at(-1))
  const verifyChanged = await json('/api/email/verify', 'POST', { challengeId: changed.data.challengeId, code: changedCode })
  check(verifyChanged.status === 200 && verifyChanged.data.user.email === replacementEmail, 'verified account email update is completed only after OTP')
  check((await json('/api/login', 'POST', { username: replacementEmail, password: credentials.password })).status === 200, 'updated verified email can be used to log in')
  const limited = await json('/api/register', 'POST', { username: 'limited', password: credentials.password, name: 'Limited', email: 'limited@example.test' })
  const limitedCode = emailCode(rawMessages.at(-1))
  const limitedWrongCode = limitedCode === '000000' ? '000001' : '000000'
  const wrongAttempts = await Promise.all(Array.from({ length: 5 }, () => json('/api/email/verify', 'POST', { challengeId: limited.data.challengeId, code: limitedWrongCode })))
  check(wrongAttempts.every((attempt) => attempt.status === 400), 'all invalid OTP attempts are rejected')
  check((await json('/api/email/verify', 'POST', { challengeId: limited.data.challengeId, code: limitedCode })).status === 400, 'OTP cannot verify after five failed attempts')
  const missing = await json('/api/register', 'POST', { username: 'noemail', password: 'chessbeats-pass-12', name: 'No Email' })
  check(missing.status === 400, 'production registration requires an email address')
  console.log(`${checks} email-auth checks passed`)
} finally {
  if (child && child.exitCode === null) {
    const exited = new Promise((resolve) => child.once('exit', resolve))
    child.kill('SIGTERM')
    await exited
  }
  await new Promise((resolve) => smtp.close(resolve))
  await fs.rm(dataDir, { recursive: true, force: true })
}
