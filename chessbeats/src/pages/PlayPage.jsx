import DeepReviewLink from '../components/DeepReviewLink.jsx'
import UiIcon from '../components/UiIcon.jsx'
import { t as translate, useLanguage } from "../i18n/locale.js";
import { classicPieces, ChessPiece } from '../components/ClassicPieces.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import SmoothChessboard from '../components/SmoothChessboard.jsx';
import { Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Grid, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { Link, useLocation, useNavigationType } from 'react-router-dom';
import PawnMark from '../components/PawnMark.jsx';
import { copyText } from '../utils/clipboard.js';
import { DEFAULT_MODE, DEFAULT_TIME_CONTROL, buildCanonicalPgn, formatMoveText, getGameOutcome } from '../utils/gameHistory.js';
import { makeId, readActiveGame, readHistory, writeActiveGame, writeHistory } from '../utils/storage.js';
import { materialFromFen } from '../utils/material.js';
import { isMuted, playSfx, setMuted } from '../utils/sfx.js';
import { PaletteButton } from '../components/BoardLooks.jsx'
import { detectOpening } from '../utils/openings.js';
import { evalToWhitePercent, evaluateBoard } from '../utils/chessAi.js';
import StockfishCoach from '../components/StockfishCoach.jsx';
import GameAnalysis from '../components/GameAnalysis.jsx';
import useMoveReview from '../hooks/useMoveReview.js';
import useReplayPositions from '../hooks/useReplayPositions.js';
import { searchMove } from '../utils/moveSearch.js';

const START_SECONDS = 10 * 60;
const LAST_MOVE = 'rgba(246, 246, 105, 0.72)';
const SELECTED = 'rgba(255, 213, 0, 0.62)';
const HINT_STYLE = 'rgba(56, 189, 248, 0.58)';

function formatTime(seconds) {
  const safe = Math.max(0, Number(seconds) || 0);
  const minutes = Math.floor(safe / 60).toString().padStart(2, '0');
  const rest = Math.floor(safe % 60).toString().padStart(2, '0');
  return `${minutes}:${rest}`;
}
function hydrateGame(snapshot) {
  const game = new Chess();
  const moves = Array.isArray(snapshot?.sanMoves) ? snapshot.sanMoves : [];
  for (const san of moves) {
    try {
      game.move(san);
    } catch {
      game.reset();
      break;
    }
  }
  return game;
}
function getLastMove(game) {
  const verbose = game.history({
    verbose: true
  });
  const move = verbose.at(-1);
  return move ? {
    from: move.from,
    to: move.to
  } : null;
}
export default function PlayPage() {
  const initialSnapshotRef = useRef(undefined);
  const english = useLanguage() === 'en'
  const tr = (vi, en) => english ? en : vi
  const location = useLocation()
  const navigation = useNavigationType()
  if (initialSnapshotRef.current === undefined) {
    const saved = readActiveGame()
    const mode = navigation === 'PUSH' ? location.state?.opponent : null
    const active = saved?.sanMoves?.length && getGameOutcome(hydrateGame(saved), saved.manualOutcome, saved.whiteTime, saved.blackTime).result === '*'
    initialSnapshotRef.current = !active && ['human', 'easy', 'medium', 'hard'].includes(mode) ? { opponentMode: mode } : saved
  }
  const initialSnapshot = initialSnapshotRef.current;
  const gameRef = useRef(null);
  if (!gameRef.current) gameRef.current = hydrateGame(initialSnapshot);
  const game = gameRef.current;
  const [fen, setFen] = useState(game.fen());
  const [selectedSquare, setSelectedSquare] = useState(null);
  const [legalMoves, setLegalMoves] = useState([]);
  const [lastMove, setLastMove] = useState(() => getLastMove(game));
  const [hintMove, setHintMove] = useState(null);
  const [orientation, setOrientation] = useState(initialSnapshot?.orientation === 'black' ? 'black' : 'white');
  const [opponentMode, setOpponentMode] = useState(initialSnapshot?.opponentMode || 'human'); // 'human' | 'easy' | 'medium' | 'hard'
  const [sfxOff, setSfxOff] = useState(() => isMuted());
  const [whiteTime, setWhiteTime] = useState(() => Number.isFinite(initialSnapshot?.whiteTime) ? initialSnapshot.whiteTime : START_SECONDS);
  const [blackTime, setBlackTime] = useState(() => Number.isFinite(initialSnapshot?.blackTime) ? initialSnapshot.blackTime : START_SECONDS);
  const [started, setStarted] = useState(() => Boolean(initialSnapshot?.started || game.history().length));
  const [manualOutcome, setManualOutcome] = useState(initialSnapshot?.manualOutcome || null);
  const [promotion, setPromotion] = useState(null);
  const [message, setMessage] = useState(initialSnapshot?.sanMoves?.length ? translate('Đã khôi phục ván đang chơi trong phiên này.') : '');
  const [showGameOver, setShowGameOver] = useState(false);
  const [reviewPly, setReviewPly] = useState(null);
  const [sessionId, setSessionId] = useState(initialSnapshot?.sessionId || makeId('session'));
  const [savedEntryId, setSavedEntryId] = useState(initialSnapshot?.savedEntryId || null);
  const [savedFingerprint, setSavedFingerprint] = useState(initialSnapshot?.savedFingerprint || '');
  const [confirmNewGame, setConfirmNewGame] = useState(false);
  const [confirmFinishAction, setConfirmFinishAction] = useState(null);
  const hintRequest = useRef(null);
  const [hintBusy, setHintBusy] = useState(false);

  const history = useMemo(() => game.history(), [game, fen]);
  const historyKey = history.join('|');
  const reviewPositions = useReplayPositions(history);
  const analysisKey = `${sessionId}:${history.join('|')}`;
  const { analysisRows, onRowsChange } = useMoveReview(analysisKey);
  const isReviewing = reviewPly !== null;
  const safeReviewPly = isReviewing ? Math.min(reviewPly, reviewPositions.length - 1) : null;
  const reviewPosition = isReviewing ? reviewPositions[safeReviewPly] : null;
  const displayFen = reviewPosition?.fen || fen;
  const displayLastMove = isReviewing ? reviewPosition?.lastMove : lastMove;
  const activePly = isReviewing ? safeReviewPly : history.length;
  const outcome = useMemo(() => getGameOutcome(game, manualOutcome, whiteTime, blackTime), [game, fen, manualOutcome, whiteTime === 0, blackTime === 0]);
  const isFinished = outcome.result !== '*';
  const currentFingerprint = `${outcome.result}|${historyKey}`;
  const isCurrentSaved = Boolean(savedEntryId) && savedFingerprint === currentFingerprint;

  const material = useMemo(() => materialFromFen(displayFen), [displayFen]);
  const evalPercent = useMemo(() => evalToWhitePercent(evaluateBoard(displayFen)), [displayFen]);
  const opening = useMemo(() => detectOpening(history), [historyKey]);

  const blackLabel = opponentMode === 'human'
    ? translate('Người chơi 2')
    : opponentMode === 'easy'
      ? translate('Máy (Dễ)')
      : opponentMode === 'medium'
        ? translate('Máy (Vừa)')
        : translate('Máy (Khó)');

  useEffect(() => {
    if (!started || isFinished || isReviewing) return undefined;
    const timer = window.setInterval(() => {
      if (game.turn() === 'w') setWhiteTime(time => Math.max(0, time - 1));
      else setBlackTime(time => Math.max(0, time - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [started, fen, isFinished, isReviewing, game]);

  useEffect(() => {
    writeActiveGame({
      sessionId,
      savedEntryId,
      savedFingerprint,
      sanMoves: history,
      whiteTime,
      blackTime,
      started,
      manualOutcome,
      orientation,
      opponentMode
    });
  }, [sessionId, savedEntryId, savedFingerprint, historyKey, whiteTime, blackTime, started, manualOutcome, orientation, opponentMode]);

  useEffect(() => {
    if (isFinished) {
      playSfx('end');
      setShowGameOver(true);
    }
  }, [isFinished]);

  // Hủy kết quả cũ khi đổi thế cờ, hoàn tác hoặc rời màn hình.
  useEffect(() => {
    hintRequest.current?.abort();
    setHintBusy(false);
    return () => hintRequest.current?.abort();
  }, [fen, isReviewing, isFinished, opponentMode]);

  useEffect(() => {
    if (opponentMode === 'human' || isFinished || isReviewing || game.turn() !== 'b') return undefined;
    const controller = new AbortController();
    const requestedFen = fen;
    searchMove(requestedFen, opponentMode, { signal: controller.signal }).then(move => {
      if (!controller.signal.aborted && move && game.fen() === requestedFen) {
        commitMove(move.from, move.to, move.promotion || 'q');
      }
    }).catch(error => {
      if (error.name !== 'AbortError') setMessage(error.message);
    });
    return () => controller.abort();
  }, [fen, opponentMode, isFinished, isReviewing]);

  const squareStyles = useMemo(() => {
    const styles = {};
    if (displayLastMove) {
      styles[displayLastMove.from] = { backgroundColor: LAST_MOVE };
      styles[displayLastMove.to] = { backgroundColor: LAST_MOVE };
    }
    if (!isReviewing && hintMove) {
      styles[hintMove.from] = { backgroundColor: HINT_STYLE };
      styles[hintMove.to] = { backgroundColor: HINT_STYLE };
    }
    if (!isReviewing && selectedSquare) {
      styles[selectedSquare] = { backgroundColor: SELECTED };
    }
    if (!isReviewing) {
      legalMoves.forEach(move => {
        const hasPiece = Boolean(game.get(move.to));
        styles[move.to] = {
          ...(styles[move.to] || {}),
          backgroundImage: hasPiece
            ? 'radial-gradient(circle, transparent 58%, rgba(32,32,32,.28) 60%, rgba(32,32,32,.28) 74%, transparent 76%)'
            : 'radial-gradient(circle, rgba(32,32,32,.30) 0 16%, transparent 18%)'
        };
      });
    }
    return styles;
  }, [displayLastMove, game, hintMove, isReviewing, legalMoves, selectedSquare]);

  function refreshSelection(square = null) {
    setSelectedSquare(square);
    if (!square) {
      setLegalMoves([]);
      return;
    }
    try {
      setLegalMoves(game.moves({
        square,
        verbose: true
      }));
    } catch {
      setLegalMoves([]);
    }
  }
  function returnToLive() {
    setReviewPly(null);
    refreshSelection(null);
  }
  function jumpToPly(ply) {
    if (!history.length) return;
    const next = Math.max(0, Math.min(history.length, ply));
    setReviewPly(next);
    refreshSelection(null);
  }
  function previousReviewMove() {
    if (!history.length) return;
    if (!isReviewing) jumpToPly(Math.max(0, history.length - 1));
    else jumpToPly(safeReviewPly - 1);
  }
  function nextReviewMove() {
    if (!isReviewing) return;
    jumpToPly(safeReviewPly + 1);
  }
  function commitMove(from, to, promotionPiece = 'q') {
    if (isReviewing || isFinished) return false;
    try {
      const move = game.move({
        from,
        to,
        promotion: promotionPiece
      });
      const san = move.san || '';
      playSfx(san.includes('#') ? 'end' : san.includes('+') ? 'check' : san.includes('x') ? 'capture' : 'move');
      setFen(game.fen());
      setLastMove({
        from: move.from,
        to: move.to
      });
      setHintMove(null);
      refreshSelection(null);
      setStarted(true);
      setSavedFingerprint('');
      setMessage('');
      return true;
    } catch {
      setMessage(translate('Nước đi không hợp lệ.'));
      return false;
    }
  }
  function requestMove(from, to) {
    if (isFinished || isReviewing || !from || !to || (opponentMode !== 'human' && game.turn() === 'b')) return false;
    const piece = game.get(from);
    if (!piece || piece.color !== game.turn()) return false;
    const isPromotion = piece.type === 'p' && (to.endsWith('8') || to.endsWith('1'));
    if (isPromotion) {
      const valid = game.moves({
        square: from,
        verbose: true
      }).some(move => move.to === to);
      if (!valid) return false;
      setPromotion({
        from,
        to,
        color: piece.color
      });
      return false;
    }
    return commitMove(from, to);
  }
  function handlePieceDrop({
    sourceSquare,
    targetSquare
  }) {
    if (!targetSquare) return false;
    return requestMove(sourceSquare, targetSquare);
  }
  function handleSquareClick({
    square
  }) {
    if (isFinished || isReviewing) return;
    const piece = game.get(square);
    if (!selectedSquare) {
      if (piece?.color === game.turn()) refreshSelection(square);
      return;
    }
    if (square === selectedSquare) {
      refreshSelection(null);
      return;
    }
    if (piece?.color === game.turn()) {
      refreshSelection(square);
      return;
    }
    requestMove(selectedSquare, square);
  }
  function resetGame() {
    game.reset();
    const nextSessionId = makeId('session');
    setFen(game.fen());
    setLastMove(null);
    setHintMove(null);
    refreshSelection(null);
    setWhiteTime(START_SECONDS);
    setBlackTime(START_SECONDS);
    setStarted(false);
    setManualOutcome(null);
    setMessage('');
    setPromotion(null);
    setShowGameOver(false);
    setReviewPly(null);
    setSessionId(nextSessionId);
    setSavedEntryId(null);
    setSavedFingerprint('');
    setConfirmNewGame(false);
    setConfirmFinishAction(null);
  }
  function requestNewGame() {
    if (history.length && !isFinished) setConfirmNewGame(true);
    else resetGame();
  }
  function undoMove() {
    if (!history.length) {
      if (manualOutcome) {
        setManualOutcome(null);
        setShowGameOver(false);
        setSavedFingerprint('');
        setMessage(translate('Đã hủy kết quả vừa chọn. Ván cờ có thể tiếp tục.'));
      } else {
        setMessage(translate('Chưa có nước đi nào để hoàn tác.'));
      }
      return;
    }
    returnToLive();
    setManualOutcome(null);
    setShowGameOver(false);
    setHintMove(null);

    if (whiteTime <= 0) setWhiteTime(5);
    if (blackTime <= 0) setBlackTime(5);
    game.undo();
    if (opponentMode !== 'human' && game.turn() === 'b' && game.history().length > 0) {
      game.undo();
    }
    setFen(game.fen());
    setLastMove(getLastMove(game));
    setStarted(game.history().length > 0);
    setSavedFingerprint('');
    setMessage(translate('Đã hoàn tác nước đi gần nhất.'));
  }
  async function showHint() {
    if (isFinished || isReviewing || hintBusy) return;
    hintRequest.current?.abort();
    const controller = new AbortController();
    hintRequest.current = controller;
    const requestedFen = fen;
    setHintBusy(true);
    try {
      const best = await searchMove(requestedFen, 'hard', { signal: controller.signal });
      if (!controller.signal.aborted && best && game.fen() === requestedFen) {
        setHintMove({ from: best.from, to: best.to });
        setMessage(`${translate('Gợi ý')}: ${best.san} (${best.from} → ${best.to})`);
      }
    } catch (error) {
      if (error.name !== 'AbortError') setMessage(error.message);
    } finally {
      if (hintRequest.current === controller && !controller.signal.aborted) setHintBusy(false);
    }
  }
  function requestResign() {
    if (isFinished) {
      setMessage(tr('Ván đã kết thúc. Chọn Ván mới để chơi tiếp.', 'Game over. Select New game to play again.'));
      return;
    }
    setConfirmFinishAction('resign');
  }
  function requestDraw() {
    if (isFinished) {
      setMessage(tr('Ván đã kết thúc. Chọn Ván mới để chơi tiếp.', 'Game over. Select New game to play again.'));
      return;
    }
    setConfirmFinishAction('draw');
  }
  function applyFinishAction() {
    if (confirmFinishAction === 'resign') {
      setManualOutcome({
        result: game.turn() === 'w' ? '0-1' : '1-0',
        winner: game.turn() === 'w' ? 'Black' : 'White',
        reason: `${game.turn() === 'w' ? 'White' : 'Black'} xin thua`,
        type: 'resign'
      });
    } else if (confirmFinishAction === 'draw') {
      setManualOutcome({
        result: '1/2-1/2',
        winner: null,
        reason: translate('Hai bên đồng ý hòa'),
        type: 'agreement'
      });
    }
    setConfirmFinishAction(null);
    returnToLive();
  }
  function saveGame(options = {}) {
    const silent = options?.silent === true;
    const wasCurrentSaved = isCurrentSaved;
    if (!history.length && !isFinished) {
      if (!silent) setMessage(translate('Hãy đi ít nhất một nước trước khi lưu snapshot.'));
      return false;
    }
    const games = readHistory();
    const savedAt = new Date().toISOString();
    const entryId = savedEntryId || games.find(item => item.sessionId === sessionId)?.id || makeId('game');
    const blackName = opponentMode === 'human' ? 'Guest' : `AI (${opponentMode})`;
    const entry = {
      id: entryId,
      sessionId,
      date: savedAt,
      mode: DEFAULT_MODE,
      timeControl: DEFAULT_TIME_CONTROL,
      white: 'You',
      black: blackName,
      result: outcome.result,
      termination: outcome.reason || translate('Snapshot đang chơi'),
      moves: history.length,
      sanMoves: [...history],
      whiteTime,
      blackTime,
      pgn: buildCanonicalPgn({
        date: savedAt,
        mode: DEFAULT_MODE,
        timeControl: DEFAULT_TIME_CONTROL,
        white: 'You',
        black: blackName,
        result: outcome.result,
        termination: outcome.reason || translate('Snapshot đang chơi'),
        sanMoves: history
      })
    };
    const next = [entry, ...games.filter(item => item.sessionId !== sessionId && item.id !== entryId)];
    writeHistory(next);
    setSavedEntryId(entryId);
    setSavedFingerprint(currentFingerprint);
    if (!silent) setMessage(wasCurrentSaved ? translate('Bản lưu hiện tại đã được cập nhật.') : isFinished ? translate('Đã lưu kết quả cuối vào History.') : translate('Đã lưu snapshot hiện tại vào History.'));
    return true;
  }
  useEffect(() => {
    if (!isFinished || isCurrentSaved) return;
    const saved = saveGame({
      silent: true
    });
    if (saved) setMessage(translate('Ván đấu đã kết thúc và được tự động lưu vào History.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFinished, currentFingerprint, isCurrentSaved]);

  function buildCurrentPgn() {
    return buildCanonicalPgn({
      date: new Date().toISOString(),
      mode: DEFAULT_MODE,
      timeControl: DEFAULT_TIME_CONTROL,
      white: 'You',
      black: opponentMode === 'human' ? 'Guest' : `AI (${opponentMode})`,
      result: outcome.result,
      termination: outcome.reason || translate('Snapshot đang chơi'),
      sanMoves: history
    });
  }
  async function copyCurrentPgn() {
    if (!history.length && !isFinished) return;
    try {
      await copyText(buildCurrentPgn());
      setMessage(translate('Đã sao chép PGN của ván hiện tại.'));
    } catch {
      setMessage(translate('Không thể sao chép PGN trên trình duyệt này.'));
    }
  }
  async function copyCurrentMoves() {
    if (!history.length && !isFinished) return;
    try {
      await copyText(formatMoveText(history, outcome.result));
      setMessage(translate('Đã sao chép lịch sử nước đi.'));
    } catch {
      setMessage(translate('Không thể sao chép lịch sử nước đi trên trình duyệt này.'));
    }
  }
  const sideName = color => color === 'w' ? tr('Trắng', 'White') : tr('Đen', 'Black')
  const activeSide = sideName(game.turn())
  const winner = sideName(outcome.result === '1-0' ? 'w' : 'b')
  const resultTitle = outcome.winner ? winner + tr(' thắng!', ' wins!') : tr('Ván cờ hòa', 'Draw')
  const resultReason = String(translate(outcome.reason) || '').replace('White', sideName('w')).replace('Black', sideName('b'))
  const status = isReviewing
    ? tr('Xem lại · ', 'Review · ') + (safeReviewPly === 0 ? tr('Ban đầu', 'Start') : reviewPosition?.san)
    : isFinished ? resultTitle
    : activeSide + (game.isCheck() ? tr(' bị chiếu', ' in check') : tr(' đi', ' to move'))
  const seat = (color, position) => {
    const white = color === 'w'
    const label = white ? (opponentMode === 'human' ? tr('Người chơi 1', 'Player 1') : tr('Bạn', 'You')) : blackLabel
    const running = game.turn() === color && started && !isFinished && !isReviewing
    return (
      <Box className={'player-row ' + position} data-color={color}>
        <Box className={'player-avatar ' + (white ? 'white' : '')}>
          <ChessPiece code={color + 'P'} size={29} />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack className="local-seat-name" direction="row" alignItems="center" sx={{ columnGap: 1 }}>
            <Typography fontWeight={800}>{sideName(color)}</Typography>
            <Typography variant="caption" color="text.secondary">{label}</Typography>
          </Stack>
          <Box className="captured-row" aria-label={translate('Quân đã ăn')}>
            {material[color].pieces.map((g, i) => <ChessPiece key={i} code={g} size={18} />)}
            {material[color].lead > 0 && <b>+{material[color].lead}</b>}
          </Box>
        </Box>
        <Box className={'clock' + (running ? ' active' : '')}>{formatTime(white ? whiteTime : blackTime)}</Box>
      </Box>
    )
  }

  const boardOptions = {
    pieces: classicPieces,
    position: displayFen,
    onPieceDrop: handlePieceDrop,
    onSquareClick: handleSquareClick,
    canDragPiece: ({ piece }) => !isReviewing && !isFinished && (opponentMode === 'human' || game.turn() === 'w') && piece.pieceType?.[0] === game.turn(),
    boardOrientation: orientation,
    animationDurationInMs: 160,
    squareStyles,
    boardStyle: {
      borderRadius: '8px',
      overflow: 'hidden'
    },
    dropSquareStyle: {
      boxShadow: 'inset 0 0 1px 5px rgba(40,90,35,.7)'
    }
  };

  return <Box className="play-page-v3">
      <Grid container spacing={{ xs: 2, lg: 2.5 }} alignItems="flex-start">
        <Grid size={{ xs: 12, lg: 8 }}>
          <Box className="game-area">
            <div className="local-game-tools">
              <ToggleButtonGroup size="small" exclusive value={opponentMode}
                onChange={(_, v) => v && setOpponentMode(v)} aria-label={tr('Chế độ chơi', 'Opponent mode')}>
                <ToggleButton value="human">{translate('2 người')}</ToggleButton>
                <ToggleButton value="easy">{tr('Máy dễ', 'Easy AI')}</ToggleButton>
                <ToggleButton value="medium">{tr('Máy vừa', 'Mid AI')}</ToggleButton>
                <ToggleButton value="hard">{tr('Máy khó', 'Hard AI')}</ToggleButton>
              </ToggleButtonGroup>
              <div className="local-opening">
                {opening && <span className="opening-pill" title={opening.name}>{opening.code} · {opening.name}</span>}
              </div>
              <PaletteButton />
            </div>

            <Box className="play-board-stage">
              {seat(orientation === 'white' ? 'b' : 'w', 'top-player')}

              <Box className="eval-bar-strip" title="Evaluation Bar">
                <Box className="eval-bar-white" style={{ width: `${evalPercent}%` }} />
              </Box>

              <Box className={`board-shell ${isReviewing ? 'board-reviewing' : ''}`}>
                <SmoothChessboard options={boardOptions} reviewMove={isFinished ? analysisRows[activePly - 1] : null} />
                {translate(isReviewing && <Box className="review-board-badge">{tr('Xem lại · nước', 'Review · ply')}{' '}{translate(safeReviewPly)}/{translate(history.length)}
                  </Box>)}
              </Box>

              {seat(orientation === 'white' ? 'w' : 'b', 'bottom-player')}
            </Box>

            {translate(message && <Alert severity="info" sx={{ mt: 1.5 }} onClose={() => setMessage('')}>{translate(message)}</Alert>)}
          </Box>
        </Grid>

        <Grid size={{ xs: 12, lg: 4 }}>
          <Card className="live-moves-panel">
            <CardContent sx={{ p: 0 }}>
              <Box className="play-panel-top-actions">
                <Button fullWidth size="large" variant="contained" onClick={requestNewGame}>
                  {tr('Ván mới', 'New game')}
                </Button>
                <Stack direction="row" spacing={1}>
                  <Button fullWidth variant="outlined" onClick={() => setOrientation(value => value === 'white' ? 'black' : 'white')}>
                    {tr('Xoay bàn', 'Flip board')}
                  </Button>
                  <Button fullWidth variant="outlined" onClick={showHint} disabled={isFinished || isReviewing || hintBusy} startIcon={<UiIcon name="💡" size={17} />}>
                    {hintBusy ? translate("Đang phân tích…") : translate("Gợi ý")}
                  </Button>
                </Stack>
              </Box>

              <Divider />

              {opening && <Box sx={{ px: 2, pb: 1, display: 'none', '@media(max-width:670px)': { display: 'block' } }}>
                <span className="opening-pill">{opening.code} · {opening.name}</span>
              </Box>}
              <Box className="live-moves-header">
                <Box>
                  <Typography variant="h6" fontWeight={850}>{translate("Nước đi")}</Typography>
                  <Typography variant="caption" color="text.secondary">{translate("Bấm một nước để xem lại vị trí.")}</Typography>
                </Box>
                <Chip size="small" label={translate(status)} color={game.isCheck() && !isReviewing && !isFinished ? 'warning' : isReviewing ? 'primary' : isFinished ? 'success' : 'default'} />
              </Box>

              <Divider />

              <Box className="live-move-list">
                {translate(history.length === 0 ? <Box className="empty-moves-state">
                    <PawnMark size={48} className="empty-pawn" />
                    <Typography fontWeight={800}>{translate("Chưa có nước đi")}</Typography>
                    <Typography variant="body2" color="text.secondary" textAlign="center">{translate("Kéo quân hoặc click quân → click ô đích. Các nước sẽ xuất hiện tại đây.")}</Typography>
                  </Box> : Array.from({
                    length: Math.ceil(history.length / 2)
                  }).map((_, index) => {
                    const whitePly = index * 2 + 1;
                    const blackPly = index * 2 + 2;
                    return <Box className="live-move-row" key={index}>
                        <span className="move-number">{translate(index + 1)}.</span>
                        <button type="button" className={`live-move-button ${activePly === whitePly ? 'active' : ''}`} onClick={() => jumpToPly(whitePly)}>
                          {translate(history[index * 2] || '')}
                        </button>
                        <button type="button" className={`live-move-button ${activePly === blackPly ? 'active' : ''}`} disabled={!history[index * 2 + 1]} onClick={() => jumpToPly(blackPly)}>
                          {translate(history[index * 2 + 1] || '')}
                        </button>
                      </Box>;
                  }))}
              </Box>

              <Divider />

              {isFinished && <Box sx={{ p: 1.2 }}><GameAnalysis key={analysisKey} sanMoves={history} reviewPlayers={{ white: translate('Bạn'), black: blackLabel }} result={outcome.result} onRowsChange={onRowsChange} activePly={activePly} onSelectPly={jumpToPly} /></Box>}
              {isFinished && <Divider />}

              <Box sx={{ p: 1.2 }}>
                <StockfishCoach fen={displayFen} disabled={isFinished && !isReviewing} />
              </Box>

              <Divider />

              <Box className="review-controls">
                <Stack direction="row" spacing={0.8} justifyContent="center">
                  <Button className="review-arrow" variant="text" onClick={() => jumpToPly(0)} disabled={!history.length} aria-label={translate("Về đầu ván")}><UiIcon name="⏮" /></Button>
                  <Button className="review-arrow" variant="text" onClick={previousReviewMove} disabled={!history.length || activePly === 0} aria-label={translate("Nước trước")}><UiIcon name="◀" /></Button>
                  <Button className="review-arrow" variant="text" onClick={nextReviewMove} disabled={!isReviewing || safeReviewPly >= history.length} aria-label={translate("Nước tiếp")}><UiIcon name="▶" /></Button>
                  <Button className="review-arrow" variant="text" onClick={() => jumpToPly(history.length)} disabled={!history.length} aria-label={translate("Về cuối ván")}><UiIcon name="⏭" /></Button>
                </Stack>

                {translate(isReviewing ? <Button fullWidth variant="contained" onClick={returnToLive} sx={{ mt: 1 }}>{translate("Quay lại ván hiện tại")}</Button> : <Button fullWidth variant="outlined" onClick={() => jumpToPly(Math.max(0, history.length - 1))} disabled={!history.length} sx={{ mt: 1 }}>{translate("Xem lại các nước")}</Button>)}
              </Box>

              <Divider />

              <Box className="game-controls-footer">
                <Typography variant="caption" color="text.secondary" className="game-controls-label">{translate("Điều khiển ván đấu")}</Typography>
                <Box className="game-controls-grid">
                  <Button variant="outlined" onClick={undoMove}>{tr('Đi lại', 'Undo')}</Button>
                  <Button variant="outlined" onClick={requestDraw}>{tr('Hòa', 'Draw')}</Button>
                  <Button variant="outlined" color="warning" onClick={requestResign}>{tr('Xin thua', 'Resign')}</Button>
                </Box>
              </Box>

              <Divider />

              <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap alignItems="center" sx={{ p: 1.2 }}>
                <Button size="small" variant="text" onClick={copyCurrentMoves} disabled={!history.length && !isFinished}>{tr('Sao chép nước đi', 'Copy moves')}</Button>
                <Button size="small" variant="text" onClick={copyCurrentPgn} disabled={!history.length && !isFinished}>{tr('Sao chép PGN', 'Copy PGN')}</Button>
                <Button component={Link} to="/history" size="small" variant="text">{tr('Lịch sử', 'History')}</Button>
                <Button component={Link} to="/music" size="small" variant="text">{tr('Nhạc', 'Music')}</Button>
                <Button size="small" variant="text" startIcon={<UiIcon name={sfxOff ? '🔇' : '🔊'} size={15} />} onClick={() => {
                  setMuted(!sfxOff);
                  setSfxOff(!sfxOff);
                }} sx={{ ml: 'auto' }}>
                  {translate(sfxOff ? translate('Tắt tiếng') : translate('Âm thanh'))}
                </Button>
                {translate(outcome.result !== '*' && <Chip size="small" label={translate(outcome.result)} color="success" />)}
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Dialog open={Boolean(confirmFinishAction)} onClose={() => setConfirmFinishAction(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{translate(confirmFinishAction === 'resign' ? translate('Xác nhận xin thua?') : translate('Xác nhận hòa?'))}</DialogTitle>
        <DialogContent>
          <Typography color="text.secondary">
            {translate(confirmFinishAction === 'resign' ? activeSide + tr(' sẽ xin thua và ván đấu kết thúc.', ' will resign and end the game.') : translate('Ván đấu sẽ được kết thúc với kết quả hòa 1/2-1/2.'))}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmFinishAction(null)}>{translate("Hủy")}</Button>
          <Button variant="contained" color={confirmFinishAction === 'resign' ? 'warning' : 'primary'} onClick={applyFinishAction}>
            {translate(confirmFinishAction === 'resign' ? tr('Xin thua', 'Resign') : tr('Đồng ý hòa', 'Accept draw'))}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(promotion)} onClose={() => setPromotion(null)}>
        <DialogTitle>{translate("Chọn quân phong cấp")}</DialogTitle>
        <DialogContent>
          <Stack direction="row" spacing={1}>
            {translate(['q', 'r', 'b', 'n'].map(piece => <Button key={piece} className="promotion-button" onClick={() => {
              if (promotion) commitMove(promotion.from, promotion.to, piece);
              setPromotion(null);
            }}>
                {promotion && <ChessPiece code={promotion.color + piece.toUpperCase()} size={52} />}
              </Button>))}
          </Stack>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmNewGame} onClose={() => setConfirmNewGame(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{translate("Bắt đầu ván mới?")}</DialogTitle>
        <DialogContent>
          <Typography color="text.secondary">{translate("Ván hiện tại chưa kết thúc. Nếu tạo ván mới, ván đang chơi dở sẽ bị bỏ và không được thêm vào History.")}</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmNewGame(false)}>{translate("Hủy")}</Button>
          <Button variant="contained" color="warning" onClick={resetGame}>{translate("Tạo ván mới")}</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={showGameOver && isFinished} onClose={() => setShowGameOver(false)} maxWidth="xs" fullWidth slotProps={{
        paper: {
          className: 'game-over-dialog'
        }
      }}>
        <Box className="game-over-celebration" aria-hidden="true">
          {translate(Array.from({ length: 18 }).map((_, index) => <span key={index} style={{ '--i': index }} />))}
        </Box>
        <DialogContent sx={{
          position: 'relative',
          textAlign: 'center',
          px: 3,
          py: 4
        }}>
          <Box className={`game-over-icon ${outcome.winner ? 'win' : 'draw'}`}>
            {outcome.winner ? <ChessPiece code={outcome.winner[0].toLowerCase() + 'Q'} size={68} /> : '½'}
          </Box>
          <Typography variant="overline" color="text.secondary">{tr('Kết thúc ván đấu', 'GAME OVER')}</Typography>
          <Typography variant="h4" sx={{ mt: 0.5 }}>
            {resultTitle}
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>{resultReason}</Typography>
          <Chip label={translate(outcome.result)} color="primary" sx={{ mt: 2, fontWeight: 900 }} />

          <DeepReviewLink moves={history} white={translate('Bạn')} black={blackLabel} result={outcome.result} variant="contained" fullWidth sx={{ mt: 2.5 }} />
          <Stack direction="row" spacing={1} justifyContent="center" sx={{ mt: 1.5 }}>
            <Button variant="outlined" onClick={resetGame}>{translate("Chơi ván mới")}</Button>
            <Button component={Link} to="/history" variant="outlined">{translate('History')}</Button>
          </Stack>
          <Button size="small" color="inherit" onClick={() => {
            setShowGameOver(false);
            if (history.length) jumpToPly(history.length);
          }} sx={{ mt: 1.5 }}>{translate("Xem lại các nước đi")}</Button>
        </DialogContent>
      </Dialog>
    </Box>;
}
