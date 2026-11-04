export const HISTORY_KEY = 'chessbeats_history'
export const HISTORY_UPDATED_EVENT = 'chessbeats-history-updated'
export const ACTIVE_GAME_KEY = 'chessbeats_active_game_v8'
export const THEME_KEY = 'chessbeats_theme'
export const MAX_HISTORY_ITEMS = 100

function getLocalStorage() {
  try {
    return globalThis.localStorage || null
  } catch {
    return null
  }
}

function getSessionStorage() {
  try {
    return globalThis.sessionStorage || null
  } catch {
    return null
  }
}

function historyKey() {
  try { const session=JSON.parse(getLocalStorage()?.getItem('chessbeats_session') || 'null'); return session?.user?.id ? `${HISTORY_KEY}:${session.user.id}` : HISTORY_KEY } catch {return HISTORY_KEY}
}

export function readHistory() {
  try {
    const storage = getLocalStorage()
    if (!storage) return []
    const parsed = JSON.parse(storage.getItem(historyKey()) || '[]')
    return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item === 'object') : []
  } catch {
    return []
  }
}

export function writeHistory(games) {
  const safeGames = (Array.isArray(games) ? games : [])
    .filter((item) => item && typeof item === 'object')
    .slice(0, MAX_HISTORY_ITEMS)

  try {
    getLocalStorage()?.setItem(historyKey(), JSON.stringify(safeGames))
  } catch {
    // The app remains usable even when storage is unavailable or full.
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(HISTORY_UPDATED_EVENT))
  }
  return safeGames
}

export function clearStoredHistory() {
  try {
    getLocalStorage()?.removeItem(historyKey())
  } catch {
    // Ignore unavailable storage.
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(HISTORY_UPDATED_EVENT))
  }
}

export function readTheme(defaultValue = 'dark') {
  try {
    return getLocalStorage()?.getItem(THEME_KEY) || defaultValue
  } catch {
    return defaultValue
  }
}

export function writeTheme(value) {
  try {
    getLocalStorage()?.setItem(THEME_KEY, value)
  } catch {
    // Theme still works for the current render even if persistence fails.
  }
}

export function readActiveGame() {
  try {
    const storage = getSessionStorage()
    if (!storage) return null
    const parsed = JSON.parse(storage.getItem(ACTIVE_GAME_KEY) || 'null')
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

export function writeActiveGame(snapshot) {
  try {
    const storage = getSessionStorage()
    if (!storage) return
    if (!snapshot) storage.removeItem(ACTIVE_GAME_KEY)
    else storage.setItem(ACTIVE_GAME_KEY, JSON.stringify(snapshot))
  } catch {
    // Active-game persistence is a convenience feature only.
  }
}

export function clearActiveGame() {
  writeActiveGame(null)
}

export function makeId(prefix = 'item') {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}
