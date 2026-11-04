import { Box, Chip, Stack, Typography } from '@mui/material'
import MusicPanel from '../components/MusicPanel.jsx'

export default function MusicPage() {
  return (
    <Box className="music-page">
      <Stack spacing={1} sx={{ mb: 2.5 }}>
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
          <Typography variant="h4">Music</Typography>
          <Chip size="small" label="Local player + Lyrics" color="primary" variant="outlined" />
        </Stack>
        <Typography color="text.secondary">
          Chọn nhạc từ máy, xem tên bài hát, playlist và lời .LRC/.TXT trong một trang riêng để không làm chật bàn cờ.
        </Typography>
      </Stack>

      <Box className="music-page-shell">
        <MusicPanel />
      </Box>
    </Box>
  )
}
