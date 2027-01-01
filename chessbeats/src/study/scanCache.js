// Keep one game per viewer in this tab. No names or imported PGN comments.
const version = 'sf19-lite-1'
function gameId(rows) {
  return [rows[0].fen, ...rows.slice(1).map((row) => row.m.lan)].join('|')
}
export function cacheKey(userId) {
  return 'chessbeats:review:' + version + ':' + (userId == null ? 'guest' : 'user-' + userId)
}
export function hasScan(scan, level) {
  return scan?.level === level || Boolean(scan?.end)
}
function validScan(scan, levels) {
  return (
    Object.hasOwn(levels, scan?.level) &&
    !scan.end &&
    Number.isInteger(scan.depth) &&
    scan.depth > 0 &&
    scan.depth <= 20 &&
    Array.isArray(scan.lines) &&
    scan.lines.length > 0 &&
    scan.lines.length <= 3 &&
    scan.lines.every(
      (l) =>
        Number.isFinite(l?.value) &&
        Number.isInteger(l.mate) &&
        Array.isArray(l.pv) &&
        l.pv.length > 0 &&
        l.pv.length <= 14 &&
        l.pv.every((m) => typeof m === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m)),
    )
  )
}
export function readScan(raw, game, levels) {
  if (!raw || game.demo) return null
  try {
    const data = JSON.parse(raw)
    if (
      !Object.hasOwn(levels, data.level) ||
      data.gameId !== gameId(game.rows) ||
      !Array.isArray(data.scans) ||
      data.scans.length !== game.rows.length
    )
      return null
    const scans = game.scans.map(
      (initial, i) => initial || (validScan(data.scans[i], levels) ? data.scans[i] : null),
    )
    return scans.some((r) => r?.level) ? { level: data.level, scans } : null
  } catch {
    return null
  }
}
export function packScan(game, level, scans) {
  return JSON.stringify({ gameId: gameId(game.rows), level, scans: scans.map((r) => (r?.level ? r : null)) })
}
