export function parseLrc(text = '') {
  const lines = []
  const timestamp = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g
  text.split(/\r?\n/).forEach((rawLine) => {
    const lyric = rawLine.replace(timestamp, '').trim()
    for (const match of rawLine.matchAll(timestamp)) {
      const time = Number(match[1]) * 60 + Number(match[2]) + Number(`0.${match[3] || 0}`)
      lines.push({ time, text: lyric || '♪' })
    }
  })
  return lines.sort((a, b) => a.time - b.time)
}

export function formatTime(value) {
  if (!Number.isFinite(value) || value < 0) return '0:00'
  const minutes = Math.floor(value / 60)
  const seconds = Math.floor(value % 60).toString().padStart(2, '0')
  return `${minutes}:${seconds}`
}
