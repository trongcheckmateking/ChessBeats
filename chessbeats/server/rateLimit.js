// Two small rate limiters used to protect the server.

// 1) Token bucket per WebSocket connection: allows short bursts, limits sustained flooding.
export class TokenBucket {
  constructor(capacity, refillPerSecond) {
    this.capacity = capacity
    this.tokens = capacity
    this.refill = refillPerSecond
    this.last = Date.now()
  }

  take(cost = 1) {
    const now = Date.now()
    this.tokens = Math.min(this.capacity, this.tokens + ((now - this.last) / 1000) * this.refill)
    this.last = now
    if (this.tokens < cost) return false
    this.tokens -= cost
    return true
  }
}

// 2) Fixed-window limiter per IP for the HTTP endpoints (login, upload).
export function httpLimiter({ windowMs, max }) {
  const hits = new Map()
  setInterval(() => {
    const now = Date.now()
    for (const [key, entry] of hits) if (entry.reset < now) hits.delete(key)
  }, windowMs).unref()

  return (req, res, next) => {
    const key = req.ip
    const now = Date.now()
    let entry = hits.get(key)
    if (!entry || entry.reset < now) {
      entry = { count: 0, reset: now + windowMs }
      hits.set(key, entry)
    }
    entry.count += 1
    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.reset - now) / 1000)))
      return res.status(429).json({ error: 'Quá nhiều yêu cầu, vui lòng thử lại sau.' })
    }
    next()
  }
}
