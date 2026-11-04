import { t as translate } from "../i18n/locale.js";
import { Box, Button, Stack, Typography } from '@mui/material';
import { useSession } from '../context/SessionContext.jsx';

// Live view of every WebSocket event that crosses the wire. Great for the demo video and the report:
// it makes "persistent connection + events + server push" visible.
export default function EventInspector() {
  const {
    log,
    clearLog,
    latency,
    status
  } = useSession();
  const inbound = log.filter(l => l.dir === 'in').length;
  const bytes = log.reduce((sum, l) => sum + l.size, 0);
  return <Box className="inspector">
      <Stack direction="row" spacing={2} alignItems="center" sx={{ p: 1.5 }}>
        <Typography variant="caption" color="text.secondary">{translate("Giao vận: WebSocket ·")}{' '}{translate(status)}{' '}{translate("· Độ trễ")}{' '}{translate(latency ?? '–')} ms</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto' }}>{translate(log.length)}{' '}{translate("sự kiện ·")}{' '}{translate(inbound)}{' '}{translate("nhận ·")}{' '}{translate((bytes / 1024).toFixed(1))} KB</Typography>
        <Button size="small" onClick={clearLog}>{translate("Xóa")}</Button>
      </Stack>
      <Box className="inspector-list">
        {translate(log.length === 0 && <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>{translate("Sự kiện hiện ở đây khi được gửi (↑) và nhận (↓).")}</Typography>)}
        {translate(log.map(l => <Box key={l.id} className={`inspector-row ${l.dir}`} title={translate(l.preview)}>
            <span className="dir">{translate(l.dir === 'in' ? '↓' : '↑')}</span>
            <span className="ev">{translate(l.event)}</span>
            <span className="size">{translate(l.size)} B</span>
            <span className="time">{translate(new Date(l.ts).toLocaleTimeString([], { hour12: false }))}</span>
            <span className="pre">{translate(l.preview)}</span>
          </Box>))}
      </Box>
    </Box>;
}
