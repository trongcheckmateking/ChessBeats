export const blank = () => ({ lessons: {}, done: {}, wrong: {} })
const limits = { lessons: 36, done: 1200, wrong: 1200 }
// The v7 backup may include profile fields. Only numeric completion IDs are portable.
export function readProgress(payload) {
  const { version, data } = payload || {}
  if (
    version !== 1 ||
    !data ||
    !['lessons', 'done'].every((k) => data[k] && typeof data[k] === 'object' && !Array.isArray(data[k]))
  )
    throw Error('Tệp tiến độ không hợp lệ.')
  const next = blank()
  for (const key of Object.keys(next))
    for (let i = 1; i <= limits[key]; i++) if (data[key]?.[i]) next[key][i] = true
  return next
}
export function mergeProgress(current, imported) {
  const next = blank()
  for (const key of Object.keys(next)) next[key] = { ...current[key], ...imported[key] }
  return next
}
export function recordAttempt(current, mode, id, ok) {
  const key = mode === 'lesson' ? 'lessons' : 'done'
  const next = { ...current, wrong: { ...current.wrong } }
  if (ok) next[key] = { ...current[key], [id]: true }
  if (mode === 'puzzle') {
    if (ok) delete next.wrong[id]
    else next.wrong[id] = true
  }
  return next
}
export function downloadText(text, filename, type) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
