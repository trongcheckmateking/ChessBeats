import { Chess } from 'chess.js'

export function validStart(fen) {
  const b = new Chess(fen)
  const other = b.turn() === 'w' ? 'b' : 'w'
  const pieces = b.board().flat().filter(Boolean)
  const king = pieces.find((p) => p.type === 'k' && p.color === other)
  if (!king || b.isAttacked(king.square, b.turn())) throw Error('Vua bên vừa đi đang bị chiếu.')
  for (const c of ['w', 'b']) {
    const men = pieces.filter((p) => p.color === c)
    if (men.length > 16 || men.filter((p) => p.type === 'p').length > 8) throw Error('Số quân không hợp lệ.')
    const rank = c === 'w' ? 1 : 8
    const has = (file, type) => b.get(file + rank)?.type === type && b.get(file + rank)?.color === c
    const { k, q } = b.getCastlingRights(c)
    if ((k || q) && (!has('e', 'k') || (k && !has('h', 'r')) || (q && !has('a', 'r'))))
      throw Error('Quyền nhập thành không khớp thế cờ.')
  }
  return b.fen()
}
