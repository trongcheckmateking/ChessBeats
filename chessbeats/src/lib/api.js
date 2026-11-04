const KEY = 'chessbeats_session'

export function loadSession() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null')
  } catch {
    return null
  }
}
export function saveSession(session) {
  if (session) localStorage.setItem(KEY, JSON.stringify(session))
  else localStorage.removeItem(KEY)
}

export async function apiLogin(credentials) {
  const res = await fetch(credentials.register ? '/api/register' : '/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Login failed')
  return data // { token, user } or { verificationRequired, challengeId }
}

async function postJson(path, body) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Không thể xử lý yêu cầu.')
  return data
}

export const verifyEmailOtp = (challengeId, code) => postJson('/api/email/verify', { challengeId, code })
export const resendEmailOtp = (challengeId) => postJson('/api/email/resend', { challengeId })

// Upload with progress (fetch cannot report upload progress, XHR can).
export function uploadTrack({ roomId, token, audio, lyrics, onProgress }) {
  return new Promise((resolve, reject) => {
    const form = new FormData()
    form.append('audio', audio)
    if (lyrics) form.append('lyrics', lyrics)
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `/api/rooms/${roomId}/tracks`)
    xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total)
    xhr.onload = () => {
      let data = {}
      try { data = JSON.parse(xhr.responseText) } catch { /* ignore */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data)
      else reject(new Error(data.error || `Upload failed (${xhr.status})`))
    }
    xhr.onerror = () => reject(new Error('Network error during upload'))
    xhr.send(form)
  })
}
