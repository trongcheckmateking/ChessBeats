import { t as translate } from "../i18n/locale.js";
import { Chess } from 'chess.js';
export const DEFAULT_MODE = 'Rapid 10 min';
export const DEFAULT_TIME_CONTROL = '600';
export function getGameOutcome(game, manualOutcome = null, whiteTime = Infinity, blackTime = Infinity) {
  if (!game || typeof game !== 'object') {
    return {
      result: '*',
      winner: null,
      reason: '',
      type: 'playing'
    };
  }
  if (Number(whiteTime) <= 0) {
    return {
      result: '0-1',
      winner: 'Black',
      reason: translate('White hết thời gian'),
      type: 'timeout'
    };
  }
  if (Number(blackTime) <= 0) {
    return {
      result: '1-0',
      winner: 'White',
      reason: translate('Black hết thời gian'),
      type: 'timeout'
    };
  }
  if (manualOutcome) return manualOutcome;
  if (game.isCheckmate?.()) {
    const winner = game.turn() === 'w' ? 'Black' : 'White';
    return {
      result: winner === 'White' ? '1-0' : '0-1',
      winner,
      reason: translate('Chiếu bí'),
      type: 'checkmate'
    };
  }
  if (game.isStalemate?.()) {
    return {
      result: '1/2-1/2',
      winner: null,
      reason: translate('Hết nước đi hợp lệ (stalemate)'),
      type: 'stalemate'
    };
  }
  if (game.isThreefoldRepetition?.()) {
    return {
      result: '1/2-1/2',
      winner: null,
      reason: translate('Lặp lại thế cờ ba lần'),
      type: 'repetition'
    };
  }
  if (game.isInsufficientMaterial?.()) {
    return {
      result: '1/2-1/2',
      winner: null,
      reason: translate('Không đủ quân để chiếu bí'),
      type: 'material'
    };
  }
  if (game.isDraw?.()) {
    return {
      result: '1/2-1/2',
      winner: null,
      reason: translate('Ván cờ hòa theo luật'),
      type: 'draw'
    };
  }
  return {
    result: '*',
    winner: null,
    reason: '',
    type: 'playing'
  };
}

// Kết quả của một ván theo góc nhìn của người đã lưu ván: ván offline luôn là quân Trắng,
// ván online có thể là quân Đen (trường playerColor).
export function outcomeForPlayer(game = {}) {
  const color = game.playerColor === 'b' ? 'b' : 'w';
  if (game.result === '1/2-1/2') return 'draw';
  if (game.result === '1-0') return color === 'w' ? 'win' : 'loss';
  if (game.result === '0-1') return color === 'b' ? 'win' : 'loss';
  return 'open';
}
export function formatPgnDate(value) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return '????.??.??';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}.${month}.${day}`;
}
function safeHeaderValue(value) {
  return String(value ?? '').replaceAll('\\', '/').replaceAll('"', "'").replace(/[\r\n]+/g, ' ').trim();
}
export function formatMoveText(sanMoves = [], result = '*') {
  const safeMoves = Array.isArray(sanMoves) ? sanMoves.filter(Boolean) : [];
  const rows = [];
  for (let index = 0; index < safeMoves.length; index += 2) {
    const number = index / 2 + 1;
    const white = safeMoves[index] || '';
    const black = safeMoves[index + 1] || '';
    rows.push(`${number}. ${white}${black ? ` ${black}` : ''}`);
  }
  const moveText = rows.join(' ');
  return `${moveText}${moveText ? ' ' : ''}${result || '*'}`.trim();
}
export function buildCanonicalPgn({
  date,
  mode = DEFAULT_MODE,
  result = '*',
  white = 'You',
  black = 'Guest',
  sanMoves = [],
  termination = '',
  timeControl = DEFAULT_TIME_CONTROL
} = {}) {
  const safeResult = ['1-0', '0-1', '1/2-1/2', '*'].includes(result) ? result : '*';
  const headers = ['[Event "ChessBeats Game"]', '[Site "ChessBeats Local"]', `[Date "${formatPgnDate(date)}"]`, '[Round "-"]', `[White "${safeHeaderValue(white) || 'You'}"]`, `[Black "${safeHeaderValue(black) || 'Guest'}"]`, `[Result "${safeResult}"]`, `[TimeControl "${safeHeaderValue(timeControl) || DEFAULT_TIME_CONTROL}"]`, `[Mode "${safeHeaderValue(mode) || DEFAULT_MODE}"]`];
  if (termination) headers.push(`[Termination "${safeHeaderValue(termination)}"]`);
  return `${headers.join('\n')}\n\n${formatMoveText(sanMoves, safeResult)}`;
}
export function extractSanMoves(storedGame = {}) {
  if (Array.isArray(storedGame.sanMoves)) return storedGame.sanMoves.filter(Boolean);
  if (!storedGame.pgn) return [];
  try {
    const parser = new Chess();
    parser.loadPgn(storedGame.pgn);
    return parser.history();
  } catch {
    return [];
  }
}
export function normalizeStoredGame(storedGame = {}) {
  const sanMoves = extractSanMoves(storedGame);
  const result = ['1-0', '0-1', '1/2-1/2', '*'].includes(storedGame.result) ? storedGame.result : '*';
  const date = storedGame.date || new Date().toISOString();
  const white = storedGame.white || 'You';
  const black = storedGame.black || 'Guest';
  const mode = storedGame.mode || DEFAULT_MODE;
  const termination = storedGame.termination || (result === '*' ? 'Snapshot' : 'Completed game');
  const moves = Number.isFinite(Number(storedGame.moves)) ? Math.max(sanMoves.length, Number(storedGame.moves)) : sanMoves.length;
  return {
    ...storedGame,
    playerColor: storedGame.playerColor === 'b' ? 'b' : 'w',
    id: storedGame.id || `${date}-${Math.random().toString(36).slice(2)}`,
    date,
    white,
    black,
    mode,
    result,
    termination,
    sanMoves,
    moves,
    pgn: buildCanonicalPgn({
      date,
      mode,
      result,
      white,
      black,
      sanMoves,
      termination,
      timeControl: storedGame.timeControl || DEFAULT_TIME_CONTROL
    })
  };
}
export function buildReplayPositions(sanMoves = []) {
  const replay = new Chess();
  const positions = [{
    fen: replay.fen(),
    lastMove: null,
    san: null
  }];
  for (const san of Array.isArray(sanMoves) ? sanMoves : []) {
    try {
      const move = replay.move(san);
      positions.push({
        fen: replay.fen(),
        lastMove: {
          from: move.from,
          to: move.to
        },
        san: move.san
      });
    } catch {
      break;
    }
  }
  return positions;
}
