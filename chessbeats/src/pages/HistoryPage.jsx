import { Link } from 'react-router-dom'
import UiIcon from '../components/UiIcon.jsx'
import { t as translate } from "../i18n/locale.js";
import useAccountHistory from '../hooks/useAccountHistory.js';
import { classicPieces, ChessPiece } from '../components/ClassicPieces.jsx';
import { useEffect, useMemo, useState } from 'react';
import { Chessboard } from 'react-chessboard';
import { Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Snackbar, Stack, TextField, Typography } from '@mui/material';
import { copyText } from '../utils/clipboard.js';
import { buildReplayPositions, formatMoveText, outcomeForPlayer } from '../utils/gameHistory.js';
import { clearStoredHistory, writeHistory } from '../utils/storage.js';
import { BOARD_THEMES, detectOpening, readBoardTheme } from '../utils/openings.js';
import { evalToWhitePercent, evaluateBoard } from '../utils/chessAi.js';

const LAST_MOVE = 'rgba(246, 246, 105, 0.72)';

function resultLabel(game) {
  const outcome = outcomeForPlayer(game);
  if (outcome === 'win') return translate('Bạn thắng');
  if (outcome === 'loss') return translate('Bạn thua');
  if (outcome === 'draw') return translate('Hòa');
  return 'Snapshot';
}
function formatGameDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return translate('Không rõ thời gian');
  return date.toLocaleString('vi-VN');
}
function formatClock(seconds) {
  if (!Number.isFinite(Number(seconds))) return null;
  const safe = Math.max(0, Number(seconds));
  const minutes = Math.floor(safe / 60).toString().padStart(2, '0');
  const rest = Math.floor(safe % 60).toString().padStart(2, '0');
  return `${minutes}:${rest}`;
}
const filters = [['all', translate('Tất cả')], ['completed', translate('Đã kết thúc')], ['wins', translate('Thắng')], ['losses', 'Thua'], ['draws', translate('Hòa')], ['snapshots', 'Snapshot']];

export default function HistoryPage() {
  const {
    games,
    setGames,
    error: historyError,
    remove: removeServerHistory
  } = useAccountHistory();
  const [filter, setFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [replayGame, setReplayGame] = useState(null);
  const [replayPly, setReplayPly] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [toast, setToast] = useState({
    message: '',
    severity: 'success'
  });
  const [confirmDelete, setConfirmDelete] = useState(null);
  const boardTheme = BOARD_THEMES[readBoardTheme()] || BOARD_THEMES.classic;

  const filteredGames = useMemo(() => {
    let list = games;
    if (filter === 'completed') list = list.filter(game => game.result !== '*');
    else if (filter === 'wins') list = list.filter(game => outcomeForPlayer(game) === 'win');
    else if (filter === 'losses') list = list.filter(game => outcomeForPlayer(game) === 'loss');
    else if (filter === 'draws') list = list.filter(game => outcomeForPlayer(game) === 'draw');
    else if (filter === 'snapshots') list = list.filter(game => game.result === '*');
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(game => {
        const op = detectOpening(game.sanMoves);
        return (
          String(game.white || '').toLowerCase().includes(q) ||
          String(game.black || '').toLowerCase().includes(q) ||
          String(game.mode || '').toLowerCase().includes(q) ||
          String(game.termination || '').toLowerCase().includes(q) ||
          String(op?.name || '').toLowerCase().includes(q)
        );
      });
    }
    return list;
  }, [filter, games, searchQuery]);

  const replayPositions = useMemo(() => replayGame ? buildReplayPositions(replayGame.sanMoves) : [], [replayGame]);
  const currentReplay = replayPositions[replayPly] || replayPositions[0];
  const replayEvalPercent = useMemo(() => currentReplay?.fen ? evalToWhitePercent(evaluateBoard(currentReplay.fen)) : 50, [currentReplay?.fen]);
  const replayOpening = useMemo(() => replayGame ? detectOpening(replayGame.sanMoves) : null, [replayGame]);

  useEffect(() => {
    if (!autoPlay || !replayGame) return undefined;
    if (replayPly >= replayPositions.length - 1) {
      setAutoPlay(false);
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setReplayPly(ply => Math.min(ply + 1, replayPositions.length - 1));
    }, 850);
    return () => window.clearTimeout(timer);
  }, [autoPlay, replayGame, replayPly, replayPositions.length]);

  // Keyboard navigation inside Replay Dialog
  useEffect(() => {
    if (!replayGame) return undefined;
    const onKey = e => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setAutoPlay(false);
        setReplayPly(p => Math.max(0, p - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setAutoPlay(false);
        setReplayPly(p => Math.min(replayPositions.length - 1, p + 1));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setAutoPlay(false);
        setReplayPly(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setAutoPlay(false);
        setReplayPly(Math.max(0, replayPositions.length - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [replayGame, replayPositions.length]);

  async function performDelete() {
    if (!confirmDelete) return;
    try {
      await removeServerHistory(confirmDelete.type === 'all' ? null : confirmDelete.id);
    } catch (e) {
      setToast({
        message: e.message,
        severity: 'error'
      });
      setConfirmDelete(null);
      return;
    }
    if (confirmDelete.type === 'all') {
      clearStoredHistory();
      setGames([]);
      setReplayGame(null);
      setToast({
        message: translate('Đã xóa toàn bộ lịch sử.'),
        severity: 'success'
      });
    } else {
      const next = games.filter(game => game.id !== confirmDelete.id);
      writeHistory(next);
      setGames(next);
      if (replayGame?.id === confirmDelete.id) setReplayGame(null);
      setToast({
        message: translate('Đã xóa ván khỏi History.'),
        severity: 'success'
      });
    }
    setConfirmDelete(null);
  }
  function openReplay(game) {
    setReplayGame(game);
    setReplayPly(0);
    setAutoPlay(false);
  }
  async function handleCopy(label, text) {
    try {
      await copyText(text);
      setToast({
        message: translate(`${label} đã được sao chép.`),
        severity: 'success'
      });
    } catch {
      setToast({
        message: translate('Không thể sao chép trên trình duyệt này.'),
        severity: 'error'
      });
    }
  }
  function downloadPgn(game) {
    try {
      const blob = new Blob([game.pgn], {
        type: 'application/x-chess-pgn;charset=utf-8'
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const parsedDate = new Date(game.date);
      const safeDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
      const stamp = safeDate.toISOString().replaceAll(':', '-').replaceAll('.', '-');
      link.href = url;
      link.download = `chessbeats-${stamp}.pgn`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      setToast({
        message: translate('Đã tạo file PGN.'),
        severity: 'success'
      });
    } catch {
      setToast({
        message: translate('Không thể tạo file PGN.'),
        severity: 'error'
      });
    }
  }
  const replaySquareStyles = currentReplay?.lastMove ? {
    [currentReplay.lastMove.from]: {
      backgroundColor: LAST_MOVE
    },
    [currentReplay.lastMove.to]: {
      backgroundColor: LAST_MOVE
    }
  } : {};
  return <Stack spacing={3}>
      {translate(historyError && <Alert severity="warning">{translate(historyError)}</Alert>)}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ sm: 'center' }}>
        <div>
          <Typography variant="h4">History</Typography>
          <Typography color="text.secondary">
            Replay từng nước, lọc kết quả, sao chép PGN hoặc tải ván cờ về máy.
          </Typography>
        </div>
        <Button color="error" variant="outlined" onClick={() => setConfirmDelete({ type: 'all' })} disabled={!games.length}>{translate("Xóa toàn bộ")}</Button>
      </Stack>

      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }} justifyContent="space-between">
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {translate(filters.map(([value, label]) => <Chip key={value} label={translate(label)} clickable color={filter === value ? 'primary' : 'default'} variant={filter === value ? 'filled' : 'outlined'} onClick={() => setFilter(value)} />))}
        </Stack>
        {games.length > 0 && (
          <TextField
            size="small"
            placeholder={translate(" Tìm kiếm người chơi hoặc kết quả…")}
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            sx={{ minWidth: { xs: '100%', md: 260 } }}
          />
        )}
      </Stack>

      {translate(games.length === 0 ? <Card>
          <CardContent>
            <Typography color="text.secondary">{translate("Chưa có ván nào được lưu. Ván kết thúc sẽ tự động xuất hiện tại đây.")}</Typography>
          </CardContent>
        </Card> : filteredGames.length === 0 ? <Alert severity="info">{translate("Không có ván nào trong bộ lọc này.")}</Alert> : filteredGames.map(game => {
      const whiteClock = formatClock(game.whiteTime);
      const blackClock = formatClock(game.blackTime);
      const opening = detectOpening(game.sanMoves);
      return <Card key={game.id} className="history-game-card">
            <CardContent>
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }} justifyContent="space-between">
                <Box>
                  <Typography variant="h6">{translate(formatGameDate(game.date))}</Typography>
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 0.8 }}>
                    <Chip size="small" label={translate(game.mode)} />
                    <Chip size="small" label={translate(`${game.result} · ${resultLabel(game)}`)} color={game.result === '*' ? 'default' : 'primary'} />
                    <Chip size="small" variant="outlined" label={translate(`${Math.ceil(game.moves / 2)} lượt`)} />
                    {opening && <Chip size="small" variant="outlined" color="success" label={`${opening.code} · ${opening.name}`} />}
                  </Stack>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    {translate(game.termination)}
                  </Typography>
                </Box>

                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  <Button variant="contained" onClick={() => openReplay(game)}>{translate("Xem lại")}</Button>
                  {!!game.sanMoves.length && <Button component={Link} to="/analysis" state={{ moves: game.sanMoves, white: game.white, black: game.black, result: game.result }} variant="outlined">{translate('Phân tích sâu')}</Button>}
                  <Button variant="outlined" onClick={() => handleCopy('PGN', game.pgn)}>Copy PGN</Button>
                  <Button variant="outlined" onClick={() => handleCopy(translate('Lịch sử nước đi'), formatMoveText(game.sanMoves, game.result))}>Copy moves</Button>
                  <Button variant="outlined" onClick={() => downloadPgn(game)}>{translate("Tải .PGN")}</Button>
                  <Button color="error" onClick={() => setConfirmDelete({ type: 'one', id: game.id })}>{translate("Xóa")}</Button>
                </Stack>
              </Stack>

              <Divider sx={{ my: 2 }} />

              <Box className="history-scoreboard">
                <Box className="history-player-row">
                  <ChessPiece code="wP" size={22} />
                  <strong>{translate(game.white)}</strong>
                  <span className="history-result-score">
                    {translate(game.result === '1-0' ? '1' : game.result === '1/2-1/2' ? '½' : game.result === '*' ? '–' : '0')}
                  </span>
                </Box>
                <Box className="history-player-row">
                  <ChessPiece code="bP" size={22} />
                  <strong>{translate(game.black)}</strong>
                  <span className="history-result-score">
                    {translate(game.result === '0-1' ? '1' : game.result === '1/2-1/2' ? '½' : game.result === '*' ? '–' : '0')}
                  </span>
                </Box>
              </Box>

              {translate((whiteClock || blackClock) && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                {translate("Đồng hồ lúc lưu: White")}{' '}{translate(whiteClock || '—')} · Black {translate(blackClock || '—')}
              </Typography>)}

              <Box className="history-moves-preview" sx={{ mt: 2 }}>
                {translate(game.sanMoves.length === 0 ? <Typography color="text.secondary" variant="body2" sx={{ p: 1.5 }}>{translate("Ván này kết thúc trước khi có nước đi.")}</Typography> : Array.from({
                  length: Math.ceil(game.sanMoves.length / 2)
                }).map((_, index) => <Box className="history-move-row" key={index}>
                      <span>{translate(index + 1)}.</span>
                      <strong>{translate(game.sanMoves[index * 2] || '')}</strong>
                      <strong>{translate(game.sanMoves[index * 2 + 1] || '')}</strong>
                    </Box>))}
              </Box>
            </CardContent>
          </Card>;
    }))}

      <Dialog open={Boolean(replayGame)} onClose={() => {
        setReplayGame(null);
        setAutoPlay(false);
      }} maxWidth="lg" fullWidth>
        {translate(replayGame && <>
            <DialogTitle>
              <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
                <span>Replay · {translate(replayGame.white)} vs {translate(replayGame.black)}</span>
                {replayOpening && <span className="opening-pill">{replayOpening.code} · {replayOpening.name}</span>}
              </Stack>
            </DialogTitle>
            <DialogContent>
              <Box className="replay-layout">
                <Box>
                  <Box className="eval-bar-strip" title="Evaluation Bar" sx={{ maxWidth: 660, mx: 'auto', mb: 1 }}>
                    <Box className="eval-bar-white" style={{ width: `${replayEvalPercent}%` }} />
                  </Box>
                  <Box className="replay-board-shell">
                    <Chessboard options={{
                      pieces: classicPieces,
                      position: currentReplay?.fen,
                      animationDurationInMs: 180,
                      squareStyles: replaySquareStyles,
                      darkSquareStyle: { backgroundColor: boardTheme.dark },
                      lightSquareStyle: { backgroundColor: boardTheme.light },
                      boardStyle: { borderRadius: '6px', overflow: 'hidden' }
                    }} />
                  </Box>

                  <Stack direction="row" spacing={1} justifyContent="center" sx={{ mt: 2 }}>
                    <Button variant="outlined" onClick={() => {
                      setReplayPly(0);
                      setAutoPlay(false);
                    }} disabled={replayPly === 0} aria-label={translate("Về đầu ván")}><UiIcon name="⏮" /></Button>
                    <Button variant="outlined" onClick={() => {
                      setReplayPly(ply => Math.max(0, ply - 1));
                      setAutoPlay(false);
                    }} disabled={replayPly === 0} aria-label={translate("Nước trước")}><UiIcon name="◀" /></Button>
                    <Button variant="contained" onClick={() => setAutoPlay(value => !value)} disabled={replayPositions.length <= 1}>
                      {translate(autoPlay ? translate('Dừng') : translate('Tự chạy'))}
                    </Button>
                    <Button variant="outlined" onClick={() => {
                      setReplayPly(ply => Math.min(replayPositions.length - 1, ply + 1));
                      setAutoPlay(false);
                    }} disabled={replayPly >= replayPositions.length - 1} aria-label={translate("Nước tiếp")}><UiIcon name="▶" /></Button>
                    <Button variant="outlined" onClick={() => {
                      setReplayPly(replayPositions.length - 1);
                      setAutoPlay(false);
                    }} disabled={replayPly >= replayPositions.length - 1} aria-label={translate("Về cuối ván")}><UiIcon name="⏭" /></Button>
                  </Stack>

                  <Typography textAlign="center" color="text.secondary" variant="body2" sx={{ mt: 1 }}>
                    {translate(replayPly === 0 ? translate('Vị trí bắt đầu') : translate(`Nước ${Math.ceil(replayPly / 2)}${replayPly % 2 === 1 ? ' của White' : ' của Black'} · ${currentReplay?.san || ''}`))}
                  </Typography>
                </Box>

                <Card variant="outlined" className="replay-moves-card">
                  <CardContent sx={{ p: 0 }}>
                    <Box sx={{ px: 2, py: 1.5 }}>
                      <Typography fontWeight={800}>{translate("Lịch sử nước đi")}</Typography>
                      <Typography variant="caption" color="text.secondary">{translate("Bấm vào một nước để nhảy tới vị trí đó.")}</Typography>
                    </Box>
                    <Divider />
                    <Box className="replay-move-list">
                      {translate(replayGame.sanMoves.length === 0 ? <Typography color="text.secondary" variant="body2" sx={{ p: 2 }}>{translate("Không có nước đi để replay.")}</Typography> : Array.from({
                        length: Math.ceil(replayGame.sanMoves.length / 2)
                      }).map((_, index) => {
                        const whitePly = index * 2 + 1;
                        const blackPly = index * 2 + 2;
                        return <Box className="replay-move-row" key={index}>
                            <span>{translate(index + 1)}.</span>
                            <button type="button" className={replayPly === whitePly ? 'active' : ''} onClick={() => {
                              setReplayPly(whitePly);
                              setAutoPlay(false);
                            }}>
                              {translate(replayGame.sanMoves[index * 2] || '')}
                            </button>
                            <button type="button" className={replayPly === blackPly ? 'active' : ''} disabled={!replayGame.sanMoves[index * 2 + 1]} onClick={() => {
                              setReplayPly(blackPly);
                              setAutoPlay(false);
                            }}>
                              {translate(replayGame.sanMoves[index * 2 + 1] || '')}
                            </button>
                          </Box>;
                      }))}
                    </Box>
                    <Divider />
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ p: 1.5 }}>
                      {!!replayGame.sanMoves.length && <Button size="small" component={Link} to="/analysis" state={{ moves: replayGame.sanMoves, white: replayGame.white, black: replayGame.black, result: replayGame.result, ply: replayPly }} variant="contained">{translate('Phân tích sâu')}</Button>}
                      <Button size="small" variant="outlined" onClick={() => handleCopy('PGN', replayGame.pgn)}>Copy PGN</Button>
                      <Button size="small" variant="outlined" onClick={() => downloadPgn(replayGame)}>{translate("Tải .PGN")}</Button>
                    </Stack>
                  </CardContent>
                </Card>
              </Box>
            </DialogContent>
          </>)}
      </Dialog>

      <Dialog open={Boolean(confirmDelete)} onClose={() => setConfirmDelete(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{translate(confirmDelete?.type === 'all' ? translate('Xóa toàn bộ History?') : translate('Xóa ván này?'))}</DialogTitle>
        <DialogContent>
          <Typography color="text.secondary">
            {translate(confirmDelete?.type === 'all' ? translate('Tất cả các ván đã lưu trên trình duyệt sẽ bị xóa. Thao tác này không thể hoàn tác.') : translate('Ván đã chọn sẽ bị xóa khỏi lịch sử trên trình duyệt.'))}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDelete(null)}>{translate("Hủy")}</Button>
          <Button color="error" variant="contained" onClick={performDelete}>{translate("Xóa")}</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={Boolean(toast.message)} autoHideDuration={2600} onClose={() => setToast({ message: '', severity: 'success' })}>
        <Alert severity={toast.severity} variant="filled" onClose={() => setToast({ message: '', severity: 'success' })}>
          {translate(toast.message)}
        </Alert>
      </Snackbar>
    </Stack>;
}
