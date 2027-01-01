import { day } from './notebook.js'
export const activityKey = (id) => 'chessbeats:activity:1:' + (id == null ? 'guest' : 'user-' + id)
export const studyKey = (id) => 'chessbeats:study:1:' + (id || 'guest')
export const goals = [1, 3, 5]
export const tiers = ['easy', 'medium', 'hard']
export const tierOf = (rating) => (rating < 1000 ? 'easy' : rating < 1600 ? 'medium' : 'hard')
export const labels = { easy: 'Cơ bản', medium: 'Trung cấp', hard: 'Nâng cao' }
export const activityEvent = 'chessbeats-activity'
export const emptyActivity = () => ({ goal: 1, tier: 'easy', days: {} })
export function readActivity(input, today = day()) {
  const out = emptyActivity()
  if (goals.includes(input?.goal)) out.goal = input.goal
  if (tiers.includes(input?.tier)) out.tier = input.tier
  // Keep the item IDs for today only. Older days only need their totals.
  for (const [key, value] of Object.entries(input?.days || {})) {
    const date = Number(key)
    if (!Number.isInteger(date) || date > today || date <= today - 366) continue
    const ids = Array.isArray(value)
      ? [
          ...new Set(
            value.filter(
              (v) => typeof v === 'string' && /^(?:lesson:[1-9]\d?|puzzle:[1-9]\d{0,3}|review)$/.test(v),
            ),
          ),
        ]
      : []
    if (date === today) {
      if (ids.length) out.days[date] = ids
    } else {
      const total = ids.length || (Number.isInteger(value) && value > 0 && value <= 1237 ? value : 0)
      if (total) out.days[date] = total
    }
  }
  return out
}
export function recordDay(input, token, today = day()) {
  const value = readActivity(input, today)
  const entries = value.days[today] || []
  if (!entries.includes(token)) value.days[today] = [...entries, token]
  return value
}
export function weekly(input, today = day()) {
  const activity = readActivity(input, today)
  const count = (d) => (Array.isArray(activity.days[d]) ? activity.days[d].length : activity.days[d] || 0)
  const days = Array.from({ length: 7 }, (_, i) => ({ date: today + i - 6, count: count(today + i - 6) }))
  let streak = 0
  for (let d = today - Number(!count(today)); count(d); d--) streak++
  return { days, streak, total: count(today) }
}
export function readLocalActivity(userId, today = day()) {
  try {
    return readActivity(JSON.parse(localStorage.getItem(activityKey(userId))), today)
  } catch {
    return emptyActivity()
  }
}
export function saveActivity(userId, change, today = day()) {
  const next = change(readLocalActivity(userId, today))
  try {
    localStorage.setItem(activityKey(userId), JSON.stringify(next))
    window.dispatchEvent(new Event(activityEvent))
    return true
  } catch {
    return false
  }
}
