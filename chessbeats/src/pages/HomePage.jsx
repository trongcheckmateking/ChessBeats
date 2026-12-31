import UiIcon from '../components/UiIcon.jsx'
import { t as translate } from "../i18n/locale.js";
import { useEffect, useMemo, useState } from 'react';
import { Box, Button, Card, CardContent, Chip, Grid, Stack, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import PawnMark from '../components/PawnMark.jsx';
import StatCard from '../components/StatCard.jsx';
import { normalizeStoredGame, outcomeForPlayer } from '../utils/gameHistory.js';
import { HISTORY_UPDATED_EVENT, readHistory } from '../utils/storage.js';

const features = [
  ['⚡', translate('Chơi online'), 'Tạo phòng hoặc ghép trận nhanh: hai người chơi cờ thời gian thực qua WebSocket, kèm chat và nghe nhạc đồng bộ.', '/online'],
  ['pawn', 'Play Chess', 'Bàn cờ tương tác với AI Bot 3 cấp độ hoặc 2 người, nhận diện khai cuộc ECO, thanh đánh giá thế cờ và gợi ý nước đi.', '/play'],
  ['♪', 'Music & Lyrics', 'Nghe nhạc local hoặc nạp kho nhạc mẫu, visualizer sóng âm và lời .LRC/.TXT chạy đồng bộ karaoke.', '/music'],
  ['▥', 'Dashboard', 'Theo dõi số ván, thắng/thua/hòa, tỷ lệ thắng theo màu quân và hoạt động gần đây.', '/dashboard'],
  ['book', 'Học cờ', '36 bài học từng bước và 1.200 thế cờ theo chủ đề.', '/learn'],
  ['chart', 'Phân tích', 'Chấm ván bằng Stockfish, xem biến hay và tập sửa sai.', '/analysis'],
  ['↺', 'History', 'Replay từng nước bằng phím mũi tên, lọc kết quả, sao chép PGN và tải file ván đấu.', '/history'],
  ['⇄', translate('Phòng thí nghiệm'), 'Đo trực tiếp HTTP so với WebSocket và xem số liệu máy chủ được đẩy mỗi giây.', '/lab']
];

export default function HomePage() {
  const [games, setGames] = useState(() => readHistory().map(normalizeStoredGame));
  useEffect(() => {
    const refresh = () => setGames(readHistory().map(normalizeStoredGame));
    window.addEventListener(HISTORY_UPDATED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(HISTORY_UPDATED_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  const stats = useMemo(() => {
    const completed = games.filter(game => game.result !== '*');
    const wins = completed.filter(game => outcomeForPlayer(game) === 'win').length;
    const draws = completed.filter(game => outcomeForPlayer(game) === 'draw').length;
    const winRate = completed.length ? Math.round(wins / completed.length * 100) : 0;
    return {
      completed: completed.length,
      wins,
      draws,
      winRate
    };
  }, [games]);
  return <Box>
      <Box className="home-hero-card">
        <Stack spacing={2.2} alignItems="flex-start" sx={{ maxWidth: 860 }}>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Chip label="React 19 + Material UI" color="primary" size="small" />
            <Chip label="Chess + Synchronized Music" variant="outlined" size="small" />
            <Chip label="WebSocket · Socket.IO + SQLite" variant="outlined" size="small" />
          </Stack>
          <Typography variant="h3">Play Chess and Feel the Music</Typography>
          <Typography variant="h6" color="text.secondary" fontWeight={400} sx={{ lineHeight: 1.55 }}>
            ChessBeats là không gian kết hợp cờ vua và âm nhạc thời gian thực: đấu trực tuyến với bạn bè qua WebSocket, nghe chung một bài nhạc đồng bộ từng mili-giây, hoặc luyện tập với AI Bot và kho nhạc LRC.
          </Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ pt: 0.5 }}>
            <Button component={Link} to="/online" variant="contained" size="large" startIcon={<UiIcon name="⚡" size={18} />}>{translate("Chơi online")}</Button>
            <Button component={Link} to="/play" variant="outlined" size="large" startIcon={<PawnMark size={20} />}>{translate("Luyện tập")}</Button>
            <Button component={Link} to="/music" variant="text" size="large" startIcon={<UiIcon name="♪" size={18} />}>Mở Music</Button>
          </Stack>
        </Stack>
      </Box>

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 6, md: 3 }}><StatCard label="Completed" value={stats.completed} helper={translate("Ván đã kết thúc")} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><StatCard label="Wins" value={stats.wins} helper={translate("Cả ván luyện tập và ván online")} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><StatCard label="Draws" value={stats.draws} helper={translate("Số ván hòa")} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><StatCard label="Win rate" value={`${stats.winRate}%`} helper={translate("Cập nhật từ History")} /></Grid>
      </Grid>

      <Grid container spacing={2}>
        {translate(features.map(([icon, title, description, to]) => <Grid size={{ xs: 12, sm: 6, lg: 4 }} key={title}>
            <Card component={Link} to={to} className="home-feature-card" sx={{
              height: '100%',
              textDecoration: 'none',
              color: 'inherit'
            }}>
              <CardContent sx={{ p: 2.5 }}>
                <Box className="home-icon-badge">
                  {translate(icon === 'pawn' ? <PawnMark size={30} className="home-pawn-mark" /> : <UiIcon name={icon} size={26} />)}
                </Box>
                <Typography variant="h6" sx={{ mb: 0.6 }}>{translate(title)}</Typography>
                <Typography color="text.secondary" variant="body2" sx={{ lineHeight: 1.6 }}>{translate(description)}</Typography>
                <Typography className="home-feature-link" variant="body2" sx={{ mt: 2, fontWeight: 800 }}>
                  Mở trang →
                </Typography>
              </CardContent>
            </Card>
          </Grid>))}
      </Grid>
    </Box>;
}
