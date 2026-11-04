// Ký hiệu riêng của ChessBeats; nhãn lấy từ kết quả Stockfish đã tính.
export const MOVE_BADGES = {
  'Nước tốt nhất': { symbol: '★', color: '#527f27' },
  'Nước hay': { symbol: '!', color: '#287b71' },
  'Ổn': { symbol: '✓', color: '#466eaa' },
  'Chưa chính xác': { symbol: '?!', color: '#a16a08' },
  'Sai lầm': { symbol: '?', color: '#bc591c' },
  'Sai lầm lớn': { symbol: '??', color: '#bb3746' },
  'Nước chiếu hết': { symbol: '#', color: '#6950a1' },
}

export function getMoveBadge(row, fen, orientation = 'white') {
  if (!row || row.fen !== fen || !/^[a-h][1-8]$/.test(row.to)) return null
  const badge = MOVE_BADGES[row.label?.title]
  if (!badge) return null
  const file = row.to.charCodeAt(0) - 97
  const rank = Number(row.to[1]) - 1
  const black = orientation === 'black'
  return { ...badge, title: row.label.title, column: black ? 7 - file : file, row: black ? rank : 7 - rank }
}
