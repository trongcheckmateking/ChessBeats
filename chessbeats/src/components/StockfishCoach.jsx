import { useEffect, useRef, useState } from 'react'
import { Alert, Box, Button, Card, CardContent, Chip, Stack, Typography } from '@mui/material'
import { StockfishClient, uciLineToSan } from '../utils/stockfish.js'

function formatScore(score, turn) {
  if (!score) return '—'
  const whitePerspective = turn === 'b' ? -1 : 1
  if (score.type === 'mate') {
    const moves = score.value * whitePerspective
    return `M${Math.abs(moves)} ${moves > 0 ? 'Trắng' : 'Đen'}`
  }
  const pawns = score.value * whitePerspective / 100
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`
}

export default function StockfishCoach({ fen, disabled = false }) {
  const engineRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [info, setInfo] = useState(null)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    setInfo(null)
    setResult(null)
    setBusy(false)
    engineRef.current?.terminate()
    engineRef.current = null
    return () => {
      engineRef.current?.terminate()
      engineRef.current = null
    }
  }, [fen])

  async function analyze() {
    engineRef.current?.terminate()
    const engine = new StockfishClient()
    engineRef.current = engine
    setBusy(true)
    setError('')
    setInfo(null)
    setResult(null)
    try {
      const best = await engine.analyze(fen, { depth: 13, onInfo: setInfo })
      if (best.cancelled) return
      const san = uciLineToSan(fen, best.bestMove, 1)[0]
      setResult({ move: san || best.bestMove, pv: uciLineToSan(fen, best.info?.pv, 8), score: best.info?.score })
    } catch (reason) {
      if (engineRef.current === engine) setError(reason.message || 'Không thể chạy Stockfish.')
    } finally {
      engine.terminate()
      if (engineRef.current === engine) {
        engineRef.current = null
        setBusy(false)
      }
    }
  }

  const turn = fen.split(' ')[1]
  const current = info || result
  return <Card variant="outlined" sx={{ borderRadius: 2, bgcolor: 'background.default' }}>
    <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
      <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between">
        <Box>
          <Typography variant="subtitle2" fontWeight={800}>Stockfish · Học nước đi</Typography>
          <Typography variant="caption" color="text.secondary">Phân tích trên thiết bị · độ sâu 13</Typography>
        </Box>
        <Button size="small" variant="contained" onClick={analyze} disabled={disabled || busy}>
          {busy ? 'Đang phân tích…' : 'Phân tích'}
        </Button>
      </Stack>
      {error && <Alert severity="warning" sx={{ mt: 1 }}>{error}</Alert>}
      {current && <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 1.25 }}>
        {result && <Chip size="small" color="primary" label={`Nước tốt: ${result.move}`} />}
        <Chip size="small" variant="outlined" label={`Đánh giá Trắng: ${formatScore(current.score, turn)}`} />
        <Chip size="small" variant="outlined" label={`Độ sâu ${current.depth || 0}`} />
      </Stack>}
      {result?.pv?.length > 0 && <Typography variant="body2" sx={{ mt: 1 }}>
        <b>Biến chính:</b> {result.pv.join(' ')}
      </Typography>}
      <Typography variant="caption" display="block" color="text.secondary" sx={{ mt: 0.75 }}>
        Điểm số là ước lượng của engine; biến chính cho biết một chuỗi nước có thể xảy ra, không phải giải thích chiến lược bằng ngôn ngữ tự nhiên.
      </Typography>
    </CardContent>
  </Card>
}
