import { Link } from 'react-router-dom'
import { memo, useEffect, useRef, useState } from 'react'
import { Alert, Box, Button, Card, CardContent, Chip, LinearProgress, Stack, Typography } from '@mui/material'
import { Chess } from 'chess.js'
import { classifyMoveQuality, StockfishClient, uciLineToSan, uciScoreToCentipawns } from '../utils/stockfish.js'

import { MOVE_BADGES } from '../utils/moveBadge.js'
import { t, useLanguage } from '../i18n/locale.js'

const DEPTH = 10
const MAX_PLIES = 100
const moveUci = (move) => `${move.from}${move.to}${move.promotion || ''}`

function GameAnalysis({ sanMoves, reviewPlayers, result, onRowsChange, activePly, onSelectPly, initialRows = [] }) {
  useLanguage()
  const callbacks = useRef({ onRowsChange, onSelectPly })
  callbacks.current = { onRowsChange, onSelectPly }
  const engineRef = useRef(null)
  const cancelledRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [rows, setRows] = useState(initialRows)
  const [error, setError] = useState('')

  useEffect(() => () => {
    const engine = engineRef.current
    engineRef.current = null
    cancelledRef.current = true
    engine?.terminate()
  }, [])

  async function runAnalysis() {
    if (busy || !sanMoves.length || sanMoves.length > MAX_PLIES) return
    engineRef.current?.terminate()
    const engine = new StockfishClient()
    engineRef.current = engine
    cancelledRef.current = false
    setBusy(true)
    setProgress(0)
    setRows([])
    callbacks.current.onRowsChange?.([])
    setError('')

    try {
      const replay = new Chess()
      const fens = [replay.fen()]
      const moves = []
      for (const san of sanMoves) {
        const move = replay.move(san)
        moves.push({ ...move, uci: moveUci(move) })
        fens.push(replay.fen())
      }

      let before = await engine.analyze(fens[0], { depth: DEPTH })
      if (cancelledRef.current || engineRef.current !== engine || before.cancelled) return
      const completed = []
      for (let index = 0; index < moves.length; index += 1) {
        if (cancelledRef.current) break
        const after = await engine.analyze(fens[index + 1], { depth: DEPTH })
        if (after.cancelled || cancelledRef.current || engineRef.current !== engine) break
        const beforeScore = uciScoreToCentipawns(before.info?.score)
        const afterScore = uciScoreToCentipawns(after.info?.score)
        const loss = beforeScore === null || afterScore === null ? null : Math.max(0, Math.round(beforeScore + afterScore))
        const exactBest = before.bestMove === moves[index].uci
        const terminal = index === moves.length - 1 && result !== '*'
          && (moves[index].san.includes('#') || after.bestMove === '(none)')
        const label = terminal && moves[index].san.includes('#')
          ? { title: 'Nước chiếu hết', color: 'success' }
          : classifyMoveQuality(loss ?? Infinity, exactBest)
        const bestSan = before.bestMove && before.bestMove !== '(none)'
          ? uciLineToSan(fens[index], before.bestMove, 1)[0] || before.bestMove
          : null
        completed.push({
          ply: index + 1,
          to: moves[index].to,
          fen: fens[index + 1],
          color: moves[index].color,
          played: moves[index].san,
          best: bestSan,
          loss,
          label,
        })
        const nextRows = [...completed]
        setRows(nextRows)
        callbacks.current.onRowsChange?.(nextRows)
        setProgress(Math.round(((index + 1) / moves.length) * 100))
        before = after
      }
    } catch (reason) {
      if (engineRef.current === engine) setError(reason.message || 'Không thể phân tích ván cờ.')
    } finally {
      engine.terminate()
      if (engineRef.current === engine) {
        engineRef.current = null
        setBusy(false)
      }
    }
  }

  function stopAnalysis() {
    cancelledRef.current = true
    engineRef.current?.cancel()
  }

  if (!sanMoves.length) return null
  return <Card variant="outlined" sx={{ borderRadius: 2, bgcolor: 'background.default' }}>
    <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
      <Stack direction="row" spacing={1} justifyContent="space-between" alignItems="center">
        <Box>
          <Typography variant="subtitle2" fontWeight={800}>Phân tích sau ván</Typography>
          <Typography variant="caption" color="text.secondary">Stockfish · độ sâu {DEPTH} · chạy trên thiết bị</Typography>
        </Box>
        <Button size="small" variant={busy ? 'outlined' : 'contained'} onClick={busy ? stopAnalysis : runAnalysis} disabled={!busy && sanMoves.length > MAX_PLIES}>
          {busy ? 'Dừng' : rows.length ? 'Phân tích lại' : 'Phân tích ván'}
        </Button>
      </Stack>
      {reviewPlayers && <Button sx={{ mt: 1 }} size="small" fullWidth variant="outlined" component={Link} to="/analysis" state={{ ...reviewPlayers, moves: sanMoves, ply: activePly, result }}>{t('Phân tích sâu')}</Button>}
      {busy && <Box sx={{ mt: 1 }}><LinearProgress variant="determinate" value={progress} /><Typography variant="caption" color="text.secondary">Đang xem {rows.length}/{sanMoves.length} nước · {progress}%</Typography></Box>}
      {error && <Alert severity="warning" sx={{ mt: 1 }}>{error}</Alert>}
      {sanMoves.length > MAX_PLIES && <Alert severity="info" sx={{ mt: 1 }}>Ván dài hơn {MAX_PLIES} lượt. Chọn Phân tích sâu để xem toàn bộ ván.</Alert>}
      <Typography variant="caption" display="block" sx={{ mt: 1 }}>{t("Bấm một nước hoặc dùng nút lùi/tiến để xem ký hiệu trên quân vừa đi.")}</Typography>
      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.75 }}>
        {Object.entries(MOVE_BADGES).map(([title, badge]) => <Chip key={title} size="small" label={`${badge.symbol} ${t(title)}`} sx={{ color: badge.color, fontWeight: 700 }} />)}
      </Box>
      {rows.length > 0 && <>
        <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
          {['w', 'b'].map((color) => {
            const side = rows.filter((row) => row.color === color)
            const best = side.filter((row) => row.label.title === 'Nước tốt nhất').length
            const mistakes = side.filter((row) => ['Sai lầm', 'Sai lầm lớn'].includes(row.label.title)).length
            return <Chip key={color} size="small" color={mistakes ? 'warning' : 'default'} label={`${color === 'w' ? 'Trắng' : 'Đen'}: ${best} nước tốt nhất · ${mistakes} sai lầm`} />
          })}
        </Stack>
        <Box sx={{ mt: 1, maxHeight: 280, overflow: 'auto', display: 'grid', gap: 0.6 }}>
          {rows.map((row) => <Box component="button" type="button" className="analysis-move-row" key={row.ply} onClick={() => callbacks.current.onSelectPly?.(row.ply)} aria-pressed={activePly === row.ply} aria-label={`${row.played}: ${t(row.label.title)}`} sx={{ display: 'grid', gridTemplateColumns: '42px minmax(35px, 1fr) minmax(88px, auto) minmax(70px, auto)', gap: 0.6, alignItems: 'center', px: 0.8, py: 0.5, borderRadius: 1, bgcolor: activePly === row.ply ? 'action.selected' : 'action.hover' }}>
            <Typography variant="caption" color="text.secondary">{Math.ceil(row.ply / 2)}{row.color === 'w' ? '.' : '…'}</Typography>
            <Typography variant="body2" fontWeight={800}>{row.played}</Typography>
            <Typography variant="caption" color="text.secondary">{row.best && row.best !== row.played ? `Nên đi ${row.best}` : row.loss !== null ? `−${(row.loss / 100).toFixed(2)}` : ''}</Typography>
            <Chip size="small" color={row.label.color} label={`${MOVE_BADGES[row.label.title]?.symbol || "–"} ${t(row.label.title)}`} />
          </Box>)}
        </Box>
      </>}
      <Typography variant="caption" display="block" color="text.secondary" sx={{ mt: 0.75 }}>
        Nhãn dựa trên mức thay đổi đánh giá của engine ở độ sâu giới hạn; đây là gợi ý học tập, không phải phán xét người chơi.
      </Typography>
    </CardContent>
  </Card>
}

export default memo(GameAnalysis)
