import DeepReviewLink from '../components/DeepReviewLink.jsx'
import UiIcon from '../components/UiIcon.jsx'
import ReactionIcon from '../components/ReactionIcon.jsx'
import { t as translate } from "../i18n/locale.js";
import { classicPieces, ChessPiece } from '../components/ClassicPieces.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import SmoothChessboard from '../components/SmoothChessboard.jsx';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Alert, Badge, Box, Button, Card, CardContent, Chip, Dialog, DialogContent, DialogTitle, Divider, Grid, Stack, Tab, Tabs, Typography } from '@mui/material';
import PawnMark from '../components/PawnMark.jsx';
import ChatPanel from '../components/ChatPanel.jsx';
import MusicTab from '../components/MusicTab.jsx';
import EventInspector from '../components/EventInspector.jsx';
import GameAnalysis from '../components/GameAnalysis.jsx';
import useMoveReview from '../hooks/useMoveReview.js';
import useReplayPositions from '../hooks/useReplayPositions.js';
import { RoomClock, ReconnectCountdown } from '../components/RoomClock.jsx';
import LoginCard from '../components/LoginCard.jsx';
import ConnectionChip from '../components/ConnectionChip.jsx';
import { useSession } from '../context/SessionContext.jsx';
import useRoom from '../hooks/useRoom.js';
import useSyncedAudio from '../hooks/useSyncedAudio.js';
import { buildCanonicalPgn } from '../utils/gameHistory.js';
import { REASON_LABELS } from '../utils/clock.js';
import { materialFromFen } from '../utils/material.js';
import { isMuted, playSfx, setMuted } from '../utils/sfx.js';
import { makeId, readHistory, writeHistory } from '../utils/storage.js';
import { BOARD_THEMES, detectOpening, readBoardTheme, writeBoardTheme } from '../utils/openings.js';
import { evalToWhitePercent, evaluateBoard } from '../utils/chessAi.js';

const LAST_MOVE = 'rgba(246, 246, 105, 0.72)';
const SELECTED = 'rgba(255, 213, 0, 0.62)';
const REACTIONS = ['👏', '🔥', '😮', '😂', '❤️', '🎵', '🤝', '😭'];

export default function RoomPage() {
  const {
    roomId = ''
  } = useParams();
  const {
    user
  } = useSession();
  if (!user) return <LoginCard subtitle={translate(`Chọn biệt danh để vào phòng ${roomId.toUpperCase()}.`)} />;
  return <Room roomId={roomId.toUpperCase()} />;
}

function Room({
  roomId
}) {
  const navigate = useNavigate();
  const {
    user,
    token,
    serverNow,
    latency
  } = useSession();
  const [tab, setTab] = useState(0);
  const {
    room,
    you,
    error,
    typing,
    reactions,
    connected,
    actions,
    unread,
    gameOverEvent
  } = useRoom(roomId, tab === 1);
  const [privateListening, setPrivateListening] = useState(false);
  const [selected, setSelected] = useState(null);
  const [promotion, setPromotion] = useState(null);
  const [reviewPly, setReviewPly] = useState(null);
  const [toast, setToast] = useState('');
  const [showOver, setShowOver] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sfxOff, setSfxOff] = useState(isMuted());
  const [boardThemeKey, setBoardThemeKey] = useState(() => readBoardTheme());
  const savedKey = useRef('');
  const prevPly = useRef(null);

  useEffect(() => {
    document.title = translate(`Phòng ${roomId} · ChessBeats`);
    return () => {
      document.title = 'ChessBeats';
    };
  }, [roomId]);

  const audio = useSyncedAudio({
    roomId,
    music: room?.music,
    serverNow,
    onEnded: actions.music.ended,
    enabled: !privateListening
  });

  const moves = room?.moves || [];
  const movesKey = moves.join('|');
  const analysisKey = `${room?.gameId || roomId}:${movesKey}`;
  const { analysisRows, onRowsChange } = useMoveReview(analysisKey);
  useEffect(() => { setReviewPly(null); }, [room?.gameId]);
  const positions = useReplayPositions(moves); // eslint-disable-line react-hooks/exhaustive-deps
  const reviewing = reviewPly !== null && reviewPly < moves.length;
  const shown = reviewing ? positions[Math.min(reviewPly, positions.length - 1)] : null;
  const displayFen = shown?.fen || room?.fen || 'start';
  const displayLast = reviewing ? shown?.lastMove : room?.lastMove || null;
  const myColor = you?.role === 'w' || you?.role === 'b' ? you.role : null;
  const orientation = myColor === 'b' ? 'black' : 'white';
  const finished = room?.status === 'finished' || Boolean(gameOverEvent?.result);
  const result = room?.result || gameOverEvent?.result;
  const myTurn = Boolean(connected && !room?.recovering && myColor && room && room.turn === myColor && (room.status === 'ready' || room.status === 'playing'));

  const boardTheme = BOARD_THEMES[boardThemeKey] || BOARD_THEMES.classic;
  const opening = useMemo(() => detectOpening(moves), [movesKey]);
  const evalPercent = useMemo(() => evalToWhitePercent(evaluateBoard(displayFen)), [displayFen]);

  const material = useMemo(() => materialFromFen(room?.fen || new Chess().fen()), [room?.fen]);

  useEffect(() => {
    if (!room) return;
    if (prevPly.current !== null && moves.length === prevPly.current + 1) {
      const san = moves[moves.length - 1] || '';
      playSfx(san.includes('#') ? 'end' : san.includes('+') ? 'check' : san.includes('x') ? 'capture' : 'move');
    }
    prevPly.current = moves.length;
  }, [moves.length, Boolean(room)]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!finished || !result) return;
    setShowOver(true);
    setTab(0);
    const key = room.gameId || `${roomId}:${moves.length}:${result.result}`;
    if (savedKey.current === key || !myColor || moves.length === 0) return;
    savedKey.current = key;
    const date = new Date().toISOString();
    const white = room.seats.w?.name || translate('Trắng');
    const black = room.seats.b?.name || translate('Đen');
    const mode = `Online ${room.settings.minutes}+${room.settings.increment}`;
    const timeControl = `${room.settings.minutes * 60}+${room.settings.increment}`;
    const termination = REASON_LABELS[result.reason] || result.reason;
    const entry = {
      id: room.gameId || makeId('game'),
      sessionId: room.gameId || makeId('online'),
      date,
      mode,
      timeControl,
      white,
      black,
      playerColor: myColor,
      result: result.result,
      termination,
      moves: moves.length,
      sanMoves: [...moves],
      pgn: buildCanonicalPgn({
        date,
        mode,
        timeControl,
        white,
        black,
        result: result.result,
        termination,
        sanMoves: moves
      })
    };
    writeHistory([entry, ...readHistory()]);
  }, [finished, result]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (room?.status === 'ready' || room?.status === 'playing' && moves.length <= 1) setShowOver(false);
  }, [room?.status, moves.length]);

  const legal = useMemo(() => {
    if (!selected || !room || reviewing) return [];
    try {
      return new Chess(room.fen).moves({
        square: selected,
        verbose: true
      });
    } catch {
      return [];
    }
  }, [selected, room?.fen, reviewing]); // eslint-disable-line react-hooks/exhaustive-deps

  const squareStyles = useMemo(() => {
    const styles = {};
    if (displayLast) {
      styles[displayLast.from] = { backgroundColor: LAST_MOVE };
      styles[displayLast.to] = { backgroundColor: LAST_MOVE };
    }
    if (selected && !reviewing) styles[selected] = { backgroundColor: SELECTED };
    if (!reviewing && room) {
      const g = new Chess(room.fen);
      legal.forEach(m => {
        styles[m.to] = {
          ...(styles[m.to] || {}),
          backgroundImage: g.get(m.to)
            ? 'radial-gradient(circle, transparent 58%, rgba(32,32,32,.28) 60%, rgba(32,32,32,.28) 74%, transparent 76%)'
            : 'radial-gradient(circle, rgba(32,32,32,.30) 0 16%, transparent 18%)'
        };
      });
    }
    return styles;
  }, [displayLast, selected, legal, reviewing, room?.fen]); // eslint-disable-line react-hooks/exhaustive-deps

  async function sendMove(from, to, promo) {
    const res = await actions.move(from, to, promo);
    if (!res.ok) setToast(res.error);
    setSelected(null);
    return res.ok;
  }
  function requestMove(from, to) {
    if (!myTurn || reviewing || !from || !to || from === to) return false;
    const g = new Chess(room.fen);
    const piece = g.get(from);
    if (!piece || piece.color !== myColor) return false;
    const candidates = g.moves({
      square: from,
      verbose: true
    }).filter(m => m.to === to);
    if (!candidates.length) return false;
    if (candidates.some(m => m.promotion)) {
      setPromotion({ from, to });
      return false;
    }
    sendMove(from, to);
    return true;
  }
  function onSquareClick({ square }) {
    if (!myTurn || reviewing) return;
    const g = new Chess(room.fen);
    const piece = g.get(square);
    if (!selected) {
      if (piece?.color === myColor) setSelected(square);
      return;
    }
    if (square === selected) {
      setSelected(null);
      return;
    }
    if (piece?.color === myColor) {
      setSelected(square);
      return;
    }
    requestMove(selected, square);
  }
  function leave() {
    const inGame = myColor && room?.status === 'playing';
    if (inGame && !window.confirm(translate('Rời phòng không có nghĩa là xin thua: đồng hồ của bạn vẫn chạy và bạn sẽ bị xử thua nếu ngoại tuyến quá 60 giây. Vẫn rời phòng?'))) return;
    navigate('/online');
  }
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/room/${roomId}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setToast(translate('Không sao chép được – hãy gửi mã phòng cho bạn bè.'));
    }
  }
  if (error) {
    return <Stack spacing={2} alignItems="flex-start" sx={{ maxWidth: 520 }}>
        <Alert severity="error" sx={{ width: '100%' }}>{translate(error)}</Alert>
        <Button component={Link} to="/online" variant="contained">{translate("Về sảnh")}</Button>
      </Stack>;
  }
  if (!room) return <Typography color="text.secondary">{translate("Đang vào phòng")}{' '}{translate(roomId)}…</Typography>;
  const opponent = room.members.find(m => m.role !== 'spectator' && m.id !== user.id);
  const topColor = orientation === 'white' ? 'b' : 'w';
  const bottomColor = topColor === 'w' ? 'b' : 'w';
  const seatName = c => room.seats[c]?.name;
  const isOnline = c => room.members.find(m => m.id === room.seats[c]?.id)?.online;
  const colorName = c => c === 'w' ? translate('Trắng') : translate('Đen');
  const waiting = room.status === 'waiting';
  const winnerColor = result?.winner;
  const iWon = winnerColor && winnerColor === myColor;
  const drawOfferedToMe = room.drawOffer && myColor && room.drawOffer !== myColor;
  const status = reviewing
    ? translate(`Review · nước ${reviewPly}/${moves.length}`)
    : waiting
      ? translate('Đang chờ đối thủ…')
      : finished
        ? `${result?.result} · ${REASON_LABELS[result?.reason] || result?.reason}`
        : room.inCheck
          ? translate(`${colorName(room.turn)} đang bị chiếu`)
          : translate(`Đến lượt ${colorName(room.turn)}`);

  const playerRow = (color, position) => <Box className={`player-row ${position}`}>
      <Box className={`player-avatar ${color === 'w' ? 'white pawn-avatar-light' : 'pawn-avatar-dark'}`}><PawnMark size={30} /></Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" spacing={0.8} alignItems="center">
          <Typography fontWeight={800} noWrap>{translate(seatName(color) || colorName(color))}</Typography>
          {translate(seatName(color) && <span className={`presence-dot ${isOnline(color) ? 'on' : 'off'}`} title={translate(isOnline(color) ? translate('trực tuyến') : translate('mất kết nối'))} />)}
          {translate(room.seats[color]?.id === user.id && <Chip size="small" label={translate("bạn")} />)}
        </Stack>
        <Stack direction="row" spacing={1} alignItems="center">
          <Typography variant="caption" color="text.secondary">
            {translate(seatName(color) ? translate(`Quân ${colorName(color)}`) : translate('Ghế trống'))}{translate(room.drawOffer === color ? translate(' · đề nghị hòa') : '')}
          </Typography>
          <Box className="captured-row" aria-label={translate("Quân đã ăn")}>
            {translate(material[color].pieces.map((g, i) => <ChessPiece key={i} code={g} size={18} />))}
            {translate(material[color].lead > 0 && <b>+{translate(material[color].lead)}</b>)}
          </Box>
        </Stack>
      </Box>
      <RoomClock clock={room.clock} color={color} serverNow={serverNow} />
    </Box>;

  const jump = ply => setReviewPly(ply >= moves.length ? null : Math.max(0, ply));
  const activePly = reviewing ? reviewPly : moves.length;
  const musicTrack = room.music.tracks.find(t => t.id === room.music.currentId);

  return <Box className="play-page-v3">
      <audio ref={audio.audioRef} preload="auto" {...audio.handlers} />

      {translate(!connected && <Alert severity="warning" sx={{ mb: 2 }}>{translate("Mất kết nối với máy chủ. Đang kết nối lại; thao tác sẽ khả dụng khi lấy lại trạng thái phòng.")}</Alert>)}
      {translate(room.recovering && <Alert severity="info" sx={{ mb: 2 }}>{translate("Máy chủ vừa khởi động lại. Đồng hồ đang tạm dừng; chờ hai người chơi trở lại trong")}{' '}<ReconnectCountdown deadline={room.recoveryDeadline} serverNow={serverNow} />{' '}{translate("giây.")}</Alert>)}
      {translate(!room.recovering && room.status === 'playing' && opponent && !opponent.online && opponent.reconnectDeadline && <Alert severity="warning" sx={{ mb: 2 }}>{opponent.name}{' '}{translate("mất kết nối. Còn")}{' '}<ReconnectCountdown deadline={opponent.reconnectDeadline} serverNow={serverNow} />{' '}{translate("giây để quay lại; đồng hồ ván vẫn chạy.")}</Alert>)}

      <Grid container spacing={{ xs: 2, lg: 2.5 }} alignItems="flex-start">
        <Grid size={{ xs: 12, lg: 8 }}>
          <Box className="game-area">
            <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between" flexWrap="wrap" useFlexGap sx={{ mb: 0.5 }}>
              <Box>
                {opening && <span className="opening-pill">{opening.code} · {opening.name}</span>}
              </Box>
              <Stack direction="row" spacing={0.7} alignItems="center">
                {Object.values(BOARD_THEMES).map(t => (
                  <button
                    key={t.id}
                    type="button"
                    title={t.label}
                    aria-label={t.label}
                    className={`theme-swatch-btn ${boardThemeKey === t.id ? 'active' : ''}`}
                    style={{ background: `linear-gradient(135deg, ${t.light} 50%, ${t.dark} 50%)` }}
                    onClick={() => {
                      setBoardThemeKey(t.id);
                      writeBoardTheme(t.id);
                    }}
                  />
                ))}
              </Stack>
            </Stack>

            <Box className="play-board-stage">
              {translate(playerRow(topColor, 'top-player'))}
              <Box className="eval-bar-strip" title="Evaluation Bar">
                <Box className="eval-bar-white" style={{ width: `${evalPercent}%` }} />
              </Box>
              <Box className={`board-shell ${reviewing ? 'board-reviewing' : ''}`}>
                <SmoothChessboard reviewMove={finished ? analysisRows[activePly - 1] : null} options={{
                  pieces: classicPieces,
                  position: displayFen,
                  onPieceDrop: ({ sourceSquare, targetSquare }) => targetSquare ? requestMove(sourceSquare, targetSquare) : false,
                  onSquareClick,
                  canDragPiece: ({ piece }) => myTurn && !reviewing && piece.pieceType?.[0] === myColor,
                  boardOrientation: orientation,
                  animationDurationInMs: 160,
                  squareStyles,
                  darkSquareStyle: { backgroundColor: boardTheme.dark },
                  lightSquareStyle: { backgroundColor: boardTheme.light },
                  boardStyle: { borderRadius: '8px', overflow: 'hidden' },
                  dropSquareStyle: { boxShadow: 'inset 0 0 1px 5px rgba(40,90,35,.7)' }
                }} />
                {translate(waiting && <Box className="board-overlay">
                    <Typography variant="h6">{translate("Đang chờ đối thủ")}</Typography>
                    <Typography variant="body2" sx={{ opacity: 0.88 }}>{translate("Gửi mã")}{' '}<b>{translate(roomId)}</b>{' '}{translate("hoặc liên kết mời cho bạn bè.")}</Typography>
                  </Box>)}
                <Box className="reaction-layer" aria-hidden="true">
                  {translate(reactions.map(r => <span key={r.id} className="float-reaction" style={{ left: `${r.x}%` }}>
                    <ReactionIcon emoji={r.emoji} size={38} />
                    <small>{r.name}</small>
                  </span>))}
                </Box>
                {translate(reviewing && <Box className="review-board-badge">{translate("Review mode · nước")}{' '}{translate(reviewPly)}/{translate(moves.length)}</Box>)}
              </Box>
              {translate(playerRow(bottomColor, 'bottom-player'))}
            </Box>
            {translate(toast && <Alert severity="warning" sx={{ mt: 1.5 }} onClose={() => setToast('')}>{translate(toast)}</Alert>)}
          </Box>
        </Grid>

        <Grid size={{ xs: 12, lg: 4 }}>
          <Card className="live-moves-panel">
            <CardContent sx={{ p: 0 }}>
              <Box className="play-panel-top-actions room-top-actions">
                <Button variant="contained" onClick={copyLink}>{translate(copied ? translate('Đã chép liên kết ✓') : translate('Chép liên kết mời'))}</Button>
                <Button variant="outlined" onClick={leave}>{translate("Rời phòng")}</Button>
              </Box>
              <Divider />
              <Box className="room-status-row">
                <span className="room-code" title={translate("Mã phòng")}>{translate(roomId)}</span>
                <Chip size="small" label={translate(`${room.settings.minutes}+${room.settings.increment}`)} />
                <ConnectionChip />
                <Chip size="small" label={translate(status)} color={room.inCheck && !reviewing && !finished ? 'warning' : finished ? 'success' : 'default'} sx={{ maxWidth: '100%' }} />
              </Box>
              {translate(!connected && <Typography variant="caption" color="warning.main" sx={{ px: 2, pb: 1, display: 'block' }}>{translate("Mất kết nối – đang tự động kết nối lại…")}</Typography>)}
              <Divider />
              <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="fullWidth" className="room-tabs">
                <Tab label={translate("Nước đi")} />
                <Tab aria-label="Chat" label={<Badge badgeContent={unread} color="error" max={99}>Chat</Badge>} />
                <Tab label={translate("Nhạc")} />
                <Tab label={translate("Phòng")} />
                <Tab label={translate("Sự kiện")} />
              </Tabs>
              <Divider />

              {translate(musicTrack && !privateListening && tab !== 2 && <Box className="mini-player">
                  <span>♪</span>
                  <Typography noWrap sx={{ flex: 1 }} variant="body2">{translate(musicTrack.title)}</Typography>
                  <Button size="small" onClick={() => room.music.playing ? actions.music.pause() : actions.music.play()}>{translate(room.music.playing ? translate('Tạm dừng') : translate('Phát'))}</Button>
                  {translate(audio.blocked && <Button size="small" variant="contained" onClick={audio.enable}>{translate("Bật âm thanh")}</Button>)}
                </Box>)}

              <Box className="room-tab-body">
                {translate(tab === 0 && <>
                    <Box className="live-move-list">
                      {translate(moves.length === 0 ? <Box className="empty-moves-state">
                          <PawnMark size={48} className="empty-pawn" />
                          <Typography fontWeight={800}>{translate("Chưa có nước đi")}</Typography>
                          <Typography variant="body2" color="text.secondary" textAlign="center">{translate("Kéo quân hoặc click quân → click ô đích. Nước đi của cả hai bên sẽ hiện ở đây.")}</Typography>
                        </Box> : Array.from({
                          length: Math.ceil(moves.length / 2)
                        }).map((_, i) => <Box className="live-move-row" key={i}>
                          <span className="move-number">{translate(i + 1)}.</span>
                          {translate([i * 2, i * 2 + 1].map(idx => <button key={idx} type="button" disabled={!moves[idx]} className={`live-move-button ${activePly === idx + 1 ? 'active' : ''}`} onClick={() => jump(idx + 1)}>
                              {translate(moves[idx] || '')}
                            </button>))}
                        </Box>))}
                    </Box>
                    {finished && <><Divider /><Box sx={{ p: 1.2 }}><GameAnalysis key={analysisKey} sanMoves={moves} reviewPlayers={{ white: seatName('w'), black: seatName('b') }} result={result?.result} onRowsChange={onRowsChange} activePly={activePly} onSelectPly={jump} initialRows={analysisRows} /></Box></>}
                    <Divider />
                    <Box className="review-controls">
                      <Stack direction="row" spacing={0.8} justifyContent="center">
                        <Button className="review-arrow" variant="text" onClick={() => jump(0)} disabled={!moves.length} aria-label={translate("Về đầu ván")}><UiIcon name="⏮" /></Button>
                        <Button className="review-arrow" variant="text" onClick={() => jump(activePly - 1)} disabled={!moves.length || activePly === 0} aria-label={translate("Nước trước")}><UiIcon name="◀" /></Button>
                        <Button className="review-arrow" variant="text" onClick={() => jump(reviewPly + 1)} disabled={!reviewing} aria-label={translate("Nước tiếp")}><UiIcon name="▶" /></Button>
                        <Button className="review-arrow" variant="text" onClick={() => setReviewPly(null)} disabled={!reviewing} aria-label={translate("Về cuối ván")}><UiIcon name="⏭" /></Button>
                      </Stack>
                      {translate(reviewing && <Button fullWidth variant="contained" onClick={() => setReviewPly(null)} sx={{ mt: 1 }}>{translate("Quay lại ván hiện tại")}</Button>)}
                    </Box>
                  </>)}
                {translate(tab === 1 && <ChatPanel chat={room.chat} typing={typing} meId={user.id} onSend={actions.chat} onTyping={actions.typing} />)}
                {<Box sx={{ display: tab === 2 ? 'block' : 'none' }}><MusicTab privateListening={privateListening} onModeChange={setPrivateListening} roomId={roomId} token={token} meId={user.id} hostId={room.hostId} music={room.music} audio={audio} actions={actions.music} /></Box>}
                {translate(tab === 3 && <Box sx={{ p: 1.5 }}>
                    {translate(room.members.map(m => <Stack key={m.id} direction="row" spacing={1} alignItems="center" sx={{ py: 0.7 }}>
                        <span className={`presence-dot ${m.online ? 'on' : 'off'}`} />
                        <Typography sx={{ flex: 1 }}>{m.name}{translate(m.id === user.id ? translate(' (bạn)') : '')}</Typography>
                        <Chip size="small" variant="outlined" label={translate(m.role === 'w' ? translate('Trắng') : m.role === 'b' ? translate('Đen') : translate('Khán giả'))} />
                        {translate(m.id === room.hostId && <Chip size="small" color="primary" label={translate("Chủ phòng")} />)}
                      </Stack>))}
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
                      {translate("Trạng thái hiện diện được máy chủ đẩy ngay khi có người vào hoặc mất kết nối. Độ trễ tới máy chủ:")}{' '}{translate(latency ?? '–')} ms.
                    </Typography>
                  </Box>)}
                {translate(tab === 4 && <EventInspector />)}
              </Box>

              <Divider />
              <Box className="game-controls-footer">
                <Typography variant="caption" color="text.secondary" className="game-controls-label">
                  {translate(myColor ? translate('Điều khiển ván đấu') : translate('Bạn đang xem với tư cách khán giả'))}
                </Typography>
                {translate(myColor && drawOfferedToMe && !finished ? <Box className="game-controls-grid">
                    <Chip color="info" label={translate("Đối thủ đề nghị hòa")} sx={{ gridColumn: 'span 1' }} />
                    <Button variant="contained" onClick={() => actions.respondDraw(true).then(r => !r.ok && setToast(r.error))}>{translate("Đồng ý")}</Button>
                    <Button variant="outlined" onClick={() => actions.respondDraw(false).then(r => !r.ok && setToast(r.error))}>{translate("Từ chối")}</Button>
                  </Box> : myColor ? <Box className="game-controls-grid">
                    <Button variant="outlined" onClick={() => actions.offerDraw().then(r => !r.ok && setToast(r.error))} disabled={finished || waiting || Boolean(room.drawOffer) || room.status !== 'playing'}>{translate("Hòa")}</Button>
                    <Button variant="outlined" color="warning" onClick={() => actions.resign().then(r => !r.ok && setToast(r.error))} disabled={finished || waiting}>{translate("Xin thua")}</Button>
                    <Button variant="outlined" onClick={() => actions.rematch().then(r => !r.ok && setToast(r.error))} disabled={!finished || room.rematchVotes?.includes(user.id)}>
                      {translate(room.rematchVotes?.includes(user.id) ? translate('Đang chờ…') : translate('Tái đấu'))}
                    </Button>
                  </Box> : null)}
                <Stack direction="row" spacing={0.5} alignItems="center" flexWrap="wrap" useFlexGap className="reaction-bar">
                  {translate(REACTIONS.map(e => <button key={e} type="button" className="reaction-btn" aria-label={translate(`Gửi biểu cảm ${e}`)} onClick={() => {
                    playSfx('react');
                    actions.react(e);
                  }}><ReactionIcon emoji={e} size={18} /></button>))}
                  <Box sx={{ flex: 1 }} />
                  <Button size="small" startIcon={<UiIcon name={sfxOff ? '🔇' : '🔊'} size={15} />} onClick={() => {
                    setMuted(!sfxOff);
                    setSfxOff(!sfxOff);
                  }}>{translate(sfxOff ? translate('Tắt tiếng') : translate('Âm thanh'))}</Button>
                </Stack>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Dialog open={Boolean(promotion)} onClose={() => setPromotion(null)}>
        <DialogTitle>{translate("Chọn quân phong cấp")}</DialogTitle>
        <DialogContent>
          <Stack direction="row" spacing={1}>
            {translate(['q', 'r', 'b', 'n'].map(p => <Button key={p} className="promotion-button" onClick={() => {
              const pr = promotion;
              setPromotion(null);
              sendMove(pr.from, pr.to, p);
            }}>
                <ChessPiece code={(myColor || 'w') + p.toUpperCase()} size={52} />
              </Button>))}
          </Stack>
        </DialogContent>
      </Dialog>

      <Dialog open={showOver && finished} onClose={() => setShowOver(false)} maxWidth="xs" fullWidth slotProps={{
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
          <Box className={`game-over-icon ${winnerColor ? 'win' : 'draw'}`}>{winnerColor ? <ChessPiece code={winnerColor + 'Q'} size={68} /> : '½'}</Box>
          <Typography variant="overline" color="text.secondary">GAME OVER</Typography>
          <Typography variant="h4" sx={{ mt: 0.5 }}>
            {translate(myColor ? winnerColor ? iWon ? translate('Bạn thắng!') : translate('Bạn thua') : translate('Ván cờ hòa') : winnerColor ? translate(`${colorName(winnerColor)} thắng`) : translate('Ván cờ hòa'))}
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>{translate(REASON_LABELS[result?.reason] || result?.reason)}</Typography>
          <Chip label={translate(result?.result)} color="primary" sx={{ mt: 2, fontWeight: 900 }} />
          <DeepReviewLink moves={moves} white={seatName('w')} black={seatName('b')} result={result?.result} variant="contained" fullWidth sx={{ mt: 2.5 }} />
          <Stack direction="row" spacing={1} justifyContent="center" sx={{ mt: 1.5 }}>
            {translate(myColor && <Button variant="outlined" onClick={() => actions.rematch().then(r => !r.ok && setToast(r.error))} disabled={room.rematchVotes?.includes(user.id)}>{translate("Tái đấu")}</Button>)}
            <Button component={Link} to="/history" variant="outlined">{translate('History')}</Button>
          </Stack>
          <Button size="small" color="inherit" onClick={() => {
            setShowOver(false);
            setReviewPly(Math.max(0, moves.length - 1));
          }} sx={{ mt: 1.5 }}>{translate("Xem lại các nước đi")}</Button>
        </DialogContent>
      </Dialog>
    </Box>;
}
