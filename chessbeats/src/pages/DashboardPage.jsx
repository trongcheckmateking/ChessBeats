import { t as translate } from "../i18n/locale.js";
import useAccountHistory from '../hooks/useAccountHistory.js';
import { useMemo } from 'react';
import { Alert, Box, Card, CardContent, Chip, Divider, Grid, LinearProgress, Stack, Typography } from '@mui/material';
import StatCard from '../components/StatCard.jsx';
import { outcomeForPlayer } from '../utils/gameHistory.js';
import { detectOpening } from '../utils/openings.js';

function formatGameDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return translate('Không rõ thời gian');
  return date.toLocaleString('vi-VN');
}
function resultLabel(game) {
  const outcome = outcomeForPlayer(game);
  if (outcome === 'win') return translate('Thắng');
  if (outcome === 'loss') return 'Thua';
  if (outcome === 'draw') return translate('Hòa');
  return 'Snapshot';
}
export default function DashboardPage() {
  const {
    games,
    error: historyError
  } = useAccountHistory();
  const stats = useMemo(() => {
    const completed = games.filter(game => game.result !== '*');
    const wins = completed.filter(game => outcomeForPlayer(game) === 'win').length;
    const losses = completed.filter(game => outcomeForPlayer(game) === 'loss').length;
    const draws = completed.filter(game => outcomeForPlayer(game) === 'draw').length;
    const plies = games.reduce((sum, game) => sum + (Number(game.moves) || 0), 0);
    const fullMoves = games.reduce((sum, game) => sum + Math.ceil((Number(game.moves) || 0) / 2), 0);
    const winRate = completed.length ? Math.round(wins / completed.length * 100) : 0;
    const decisive = wins + losses;
    const decisiveWinRate = decisive ? Math.round(wins / decisive * 100) : 0;
    return {
      completed,
      wins,
      losses,
      draws,
      plies,
      fullMoves,
      winRate,
      decisiveWinRate
    };
  }, [games]);
  const latest = games[0] || null;
  const latestOpening = useMemo(() => latest ? detectOpening(latest.sanMoves) : null, [latest]);
  const recent = games.slice(0, 5);
  return <Stack spacing={3}>
      {translate(historyError && <Alert severity="warning">{translate(historyError)}</Alert>)}
      <div>
        <Typography variant="h4">Dashboard</Typography>
        <Typography color="text.secondary">{translate("Số liệu từ lịch sử tài khoản trên máy chủ và các ván luyện tập lưu trên thiết bị này.")}</Typography>
      </div>

      <Grid container spacing={2}>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Games" value={games.length} helper={translate(`${stats.completed.length} ván đã kết thúc`)} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Wins" value={stats.wins} helper={translate(`${stats.winRate}% trên số ván hoàn tất`)} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Losses" value={stats.losses} helper={translate(`${stats.draws} ván hòa`)} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Moves" value={stats.fullMoves} helper={`${stats.plies} half-moves (plies)`} />
        </Grid>
      </Grid>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={2}>
                <Box>
                  <Typography variant="h6" fontWeight={850}>{translate("Hiệu suất")}</Typography>
                  <Typography variant="body2" color="text.secondary">{translate("Tính trên các ván đã kết thúc.")}</Typography>
                </Box>
                <Chip label={translate(`${stats.completed.length} completed`)} size="small" color="primary" variant="outlined" />
              </Stack>
              <Divider sx={{ my: 2 }} />
              <Box className="dashboard-result-grid">
                <Box><strong>{translate(stats.wins)}</strong><span>{translate("Thắng")}</span></Box>
                <Box><strong>{translate(stats.losses)}</strong><span>Thua</span></Box>
                <Box><strong>{translate(stats.draws)}</strong><span>{translate("Hòa")}</span></Box>
                <Box><strong>{translate(stats.winRate)}%</strong><span>Win rate</span></Box>
              </Box>

              <Stack spacing={1} sx={{ mt: 2.5 }}>
                <Stack direction="row" justifyContent="space-between">
                  <Typography variant="body2" color="text.secondary">{translate("Tỷ lệ thắng tổng")}</Typography>
                  <Typography variant="body2" fontWeight={800}>{translate(stats.winRate)}%</Typography>
                </Stack>
                <LinearProgress variant="determinate" value={stats.winRate} sx={{ height: 8, borderRadius: 20 }} />
                <Stack direction="row" justifyContent="space-between" sx={{ pt: 0.6 }}>
                  <Typography variant="body2" color="text.secondary">{translate("Tỷ lệ thắng khi ván có kết quả thắng/thua")}</Typography>
                  <Typography variant="body2" fontWeight={800}>{translate(stats.decisiveWinRate)}%</Typography>
                </Stack>
                <LinearProgress variant="determinate" value={stats.decisiveWinRate} sx={{ height: 8, borderRadius: 20 }} />
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, lg: 5 }}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="h6" fontWeight={850}>{translate("Ván gần nhất")}</Typography>
              {translate(!latest ? <Typography color="text.secondary" sx={{ mt: 2 }}>{translate("Chưa có dữ liệu. Hãy chơi một ván để dashboard cập nhật.")}</Typography> : <Stack spacing={1.2} sx={{ mt: 2 }}>
                  <Typography fontWeight={800}>{translate(latest.white)} vs {translate(latest.black)}</Typography>
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    <Chip size="small" label={translate(`${latest.result} · ${resultLabel(latest)}`)} color={latest.result === '*' ? 'default' : 'primary'} />
                    <Chip size="small" variant="outlined" label={translate(`${Math.ceil(latest.moves / 2)} lượt`)} />
                    <Chip size="small" variant="outlined" label={translate(latest.mode)} />
                    {latestOpening && <Chip size="small" variant="outlined" color="success" label={`${latestOpening.code} · ${latestOpening.name}`} />}
                  </Stack>
                  <Typography variant="body2" color="text.secondary">{translate(latest.termination)}</Typography>
                  <Typography variant="body2" color="text.secondary">{translate(formatGameDate(latest.date))}</Typography>
                </Stack>)}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Card>
        <CardContent>
          <Typography variant="h6" fontWeight={850}>{translate("Hoạt động gần đây")}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{translate("Năm bản ghi mới nhất trong lịch sử.")}</Typography>
          {translate(!recent.length ? <Typography color="text.secondary">{translate("Chưa có hoạt động.")}</Typography> : <Stack divider={<Divider flexItem />}>
              {translate(recent.map(game => {
                const op = detectOpening(game.sanMoves);
                return <Stack key={game.id} direction={{ xs: 'column', sm: 'row' }} spacing={1} justifyContent="space-between" sx={{ py: 1.2 }}>
                  <Box>
                    <Typography fontWeight={800}>{translate(game.white)} vs {translate(game.black)}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {translate(formatGameDate(game.date))} · {translate(game.termination)}{op ? ` · ${op.code} ${op.name}` : ''}
                    </Typography>
                  </Box>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Chip size="small" label={translate(resultLabel(game))} color={game.result === '*' ? 'default' : 'primary'} />
                    <Typography variant="body2" color="text.secondary">{translate(Math.ceil(game.moves / 2))}{' '}{translate("lượt")}</Typography>
                  </Stack>
                </Stack>;
              }))}
            </Stack>)}
        </CardContent>
      </Card>
    </Stack>;
}
