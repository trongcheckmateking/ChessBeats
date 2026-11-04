import { Chess } from 'chess.js'

const VALUE = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 20_000 }

function evaluatePosition(game) {
  if (game.isCheckmate()) return game.turn() === 'w' ? -100_000 : 100_000
  if (game.isDraw()) return 0
  let score = 0
  const board = game.board()
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const piece = board[row][col]
      if (!piece) continue
      const sign = piece.color === 'w' ? 1 : -1
      const progress = piece.color === 'w' ? 6 - row : row - 1
      const centerDistance = Math.abs(3.5 - row) + Math.abs(3.5 - col)
      const centerBonus = piece.type === 'n' || piece.type === 'b' ? (7 - centerDistance) * 5 : 0
      const pawnBonus = piece.type === 'p' ? Math.max(0, progress) * 5 : 0
      score += sign * (VALUE[piece.type] + centerBonus + pawnBonus)
    }
  }
  return score
}

export function evaluateBoard(fen) {
  try {
    return evaluatePosition(new Chess(fen))
  } catch {
    return 0
  }
}

export function evalToWhitePercent(score) {
  const safe = Number.isFinite(Number(score)) ? Number(score) : 0
  return Math.max(2, Math.min(98, 50 + 48 * (2 / (1 + Math.exp(-safe / 500)) - 1)))
}

function search(game, depth, alpha, beta) {
  if (depth <= 0 || game.isGameOver()) return evaluatePosition(game)
  const maximizing = game.turn() === 'w'
  const moves = game.moves({ verbose: true })
  // Prefer captures/checks in deeper searches so the small browser search sees tactics sooner.
  moves.sort((a, b) => moveOrder(b) - moveOrder(a))
  let best = maximizing ? -Infinity : Infinity
  for (const move of moves) {
    game.move(move)
    const score = search(game, depth - 1, alpha, beta)
    game.undo()
    if (maximizing) {
      best = Math.max(best, score)
      alpha = Math.max(alpha, best)
    } else {
      best = Math.min(best, score)
      beta = Math.min(beta, best)
    }
    if (beta <= alpha) break
  }
  return best
}

function moveOrder(move) {
  const capture = move.captured ? VALUE[move.captured] - VALUE[move.piece] / 10 : 0
  return capture + (move.promotion ? VALUE[move.promotion] : 0) + (move.san.includes('+') || move.san.includes('#') ? 40 : 0)
}

export function pickBestMove(fen, difficulty = 'medium') {
  let game
  try {
    game = new Chess(fen)
  } catch {
    return null
  }
  const moves = game.moves({ verbose: true })
  if (!moves.length) return null
  if (difficulty === 'easy') return moves[Math.floor(Math.random() * moves.length)]
  const depth = difficulty === 'hard' ? 2 : 1
  let bestScore = game.turn() === 'w' ? -Infinity : Infinity
  let best = []
  for (const move of moves) {
    game.move(move)
    const score = search(game, depth - 1, -Infinity, Infinity)
    game.undo()
    const better = game.turn() === 'w' ? score > bestScore : score < bestScore
    if (better) {
      bestScore = score
      best = [move]
    } else if (score === bestScore) best.push(move)
  }
  return best[Math.floor(Math.random() * best.length)] || null
}
