import { t as translate } from "../i18n/locale.js";
import { useEffect, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Grid, Stack, Typography } from '@mui/material';
import { emitAck, useSession } from '../context/SessionContext.jsx';
const N = 60;
function stats(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const sum = samples.reduce((a, b) => a + b, 0);
  return {
    avg: sum / samples.length,
    p95: sorted[Math.floor(sorted.length * 0.95) - 1] ?? sorted.at(-1),
    min: sorted[0],
    max: sorted.at(-1),
    total: sum
  };
}
export default function LabPage() {
  const {
    socket,
    status
  } = useSession();
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [live, setLive] = useState(null);

  // Server pushes metrics once per second - a live example of server push (no polling).
  useEffect(() => {
    if (!socket || status !== 'online') return undefined;
    const onStats = s => setLive(s);
    socket.on('stats:update', onStats);
    emitAck(socket, 'stats:join').then(r => r.ok && setLive(r.stats));
    return () => {
      socket.off('stats:update', onStats);
      if (socket.connected) socket.emit('stats:leave', {}, () => {});
    };
  }, [socket, status]);
  async function run() {
    setRunning(true);
    setResult(null);

    // 1) HTTP request/response, one after another (what polling does).
    performance.clearResourceTimings();
    const http = [];
    for (let i = 0; i < N; i += 1) {
      const t = performance.now();
      // eslint-disable-next-line no-await-in-loop
      await (await fetch(`/api/echo?n=${i}`, {
        cache: 'no-store'
      })).json();
      http.push(performance.now() - t);
    }
    const entries = performance.getEntriesByType('resource').filter(e => e.name.includes('/api/echo'));
    const httpBytes = entries.reduce((s, e) => s + (e.transferSize || 0), 0);

    // 2) WebSocket messages over the already-open connection.
    const ws = [];
    let wsBytes = 0;
    for (let i = 0; i < N; i += 1) {
      const t = performance.now();
      // eslint-disable-next-line no-await-in-loop
      await emitAck(socket, 'lab:echo', {
        n: i
      });
      ws.push(performance.now() - t);
      wsBytes += JSON.stringify({
        n: i
      }).length + JSON.stringify({
        ok: true,
        t: Date.now(),
        n: i
      }).length + 8; // + ~8 B framing
    }
    setResult({
      http: stats(http),
      ws: stats(ws),
      httpBytes,
      wsBytes
    });
    setRunning(false);
  }
  const max = result ? Math.max(result.http.avg, result.ws.avg) : 1;
  const bar = (label, value, color) => <Box sx={{ mb: 1.5 }}>
      <Stack direction="row" justifyContent="space-between"><Typography variant="body2">{translate(label)}</Typography><Typography variant="body2" fontWeight={800}>{translate(value)}</Typography></Stack>
      <Box className="lab-bar"><Box className="lab-bar-fill" sx={{
        width: `${Math.max(3, parseFloat(value) / max * 100)}%`,
        background: color
      }} /></Box>
    </Box>;
  return <Box sx={{ maxWidth: 1000, mx: 'auto' }}>
      <Stack spacing={1} sx={{ mb: 3 }}>
        <Typography variant="h4">{translate("Phòng thí nghiệm giao thức")}</Typography>
        <Typography color="text.secondary">{translate("Gửi")}{' '}{translate(N)} thông điệp nhỏ tới máy chủ hai lần – một lần bằng các yêu cầu HTTP riêng lẻ (kiểu polling) và một lần qua WebSocket bền vững – rồi so sánh chi phí.
          Dùng làm bằng chứng trực tiếp cho phần so sánh HTTP và WebSocket của báo cáo.
        </Typography>
      </Stack>
      {translate(live && <Card sx={{ mb: 3 }}><CardContent>
          <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.5 }}>
            <Typography variant="h6">{translate("Số liệu máy chủ trực tiếp")}</Typography><span className="presence-dot on" /><Typography variant="caption" color="text.secondary">{translate("được máy chủ đẩy mỗi giây qua WebSocket")}</Typography>
          </Stack>
          <Grid container spacing={2}>
            {translate([[translate('Kết nối'), live.connections], [translate('Phòng'), live.rooms], [translate('Ván đang chơi'), live.gamesInProgress], [translate('Phòng đang nghe nhạc'), live.listening], [translate('Thông điệp/giây'), live.msgPerSec], [translate('Tổng thông điệp'), live.messagesIn], [translate('Nước đã đi'), live.movesPlayed], [translate('RAM máy chủ'), `${live.memoryMB} MB`]].map(([label, value]) => <Grid size={{ xs: 6, sm: 3 }} key={label}><Box className="stat-tile"><Typography variant="h5" fontWeight={900}>{translate(value)}</Typography><Typography variant="caption" color="text.secondary">{translate(label)}</Typography></Box></Grid>))}
          </Grid>
          <Sparkline values={live.history} />
        </CardContent></Card>)}
      <Button variant="contained" size="large" onClick={run} disabled={running || status !== 'online'}>{translate(running ? translate('Đang đo…') : translate(`Chạy phép đo (${N} + ${N} thông điệp)`))}</Button>

      {translate(result && <Grid container spacing={2.5} sx={{ mt: 1 }}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Card><CardContent>
              <Typography variant="h6" sx={{ mb: 2 }}>{translate("Độ trễ khứ hồi trung bình")}</Typography>
              {translate(bar(translate('HTTP yêu cầu – phản hồi'), `${result.http.avg.toFixed(1)} ms`, '#b58863'))}
              {translate(bar('Thông điệp WebSocket', `${result.ws.avg.toFixed(1)} ms`, '#81b64c'))}
              <Typography variant="body2" color="text.secondary">
                p95: HTTP {translate(result.http.p95.toFixed(1))} ms · WS {translate(result.ws.p95.toFixed(1))}{' '}{translate("ms. Tổng cho")}{' '}{translate(N)}{' '}{translate("thông điệp: HTTP")}{' '}{translate(result.http.total.toFixed(0))} ms · WS {translate(result.ws.total.toFixed(0))} ms.
              </Typography>
            </CardContent></Card>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <Card><CardContent>
              <Typography variant="h6" sx={{ mb: 2 }}>{translate("Số byte truyền (")}{translate(N)}{' '}{translate("thông điệp)")}</Typography>
              {translate(bar(translate('HTTP (tiêu đề + thân)'), result.httpBytes ? `${(result.httpBytes / 1024).toFixed(1)} KB` : 'n/a', '#b58863'))}
              {translate(bar(translate('WebSocket (tải + đóng khung, ước lượng)'), `${(result.wsBytes / 1024).toFixed(1)} KB`, '#81b64c'))}
              <Typography variant="body2" color="text.secondary">
                Mỗi yêu cầu HTTP lặp lại tiêu đề và cookie; WebSocket chỉ trả chi phí đó một lần lúc bắt tay. Lưu ý: với HTTP máy chủ cũng không thể <i>{translate("đẩy")}</i> – để thấy nước đi mới client phải hỏi liên tục, nên trung bình nước đi bị trễ nửa chu kỳ hỏi (500 ms với 1 yêu cầu/giây). Với WebSocket, nước đi đến ngay khi máy chủ gửi.
              </Typography>
            </CardContent></Card>
          </Grid>
          <Grid size={12}><Alert severity="info">{translate("Trên localhost khoảng cách độ trễ nhỏ; hãy triển khai lên máy chủ ở xa (hoặc giả lập mạng chậm trong DevTools) để thấy rõ sự khác biệt.")}</Alert></Grid>
        </Grid>)}
    </Box>;
}
function Sparkline({
  values = []
}) {
  const w = 600;
  const h = 56;
  const max = Math.max(5, ...values);
  const pts = values.map((v, i) => `${i / Math.max(1, values.length - 1) * w},${h - v / max * (h - 6) - 3}`).join(' ');
  return <Box sx={{ mt: 2 }}>
      <Typography variant="caption" color="text.secondary">{translate("Thông điệp mỗi giây (")}{translate(values.length)}{' '}{translate("giây gần nhất)")}</Typography>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="56" preserveAspectRatio="none" role="img" aria-label={translate("Thông điệp mỗi giây")}>
        <polyline points={pts} fill="none" stroke="#81b64c" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
      </svg>
    </Box>;
}
