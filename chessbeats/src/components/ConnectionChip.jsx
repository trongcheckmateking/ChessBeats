import { t as translate } from "../i18n/locale.js";
import { Chip, Tooltip } from '@mui/material';
import { useSession } from '../context/SessionContext.jsx';
export default function ConnectionChip() {
  const {
    status,
    latency,
    transport,
    reconnectCount
  } = useSession();
  const transportLabel = transport === 'websocket' ? 'WebSocket' : transport === 'polling' ? 'HTTP polling' : translate('Trực tuyến');
  const map = {
    online: ['success', `${transportLabel} · ${latency ?? '–'} ms`],
    connecting: ['warning', translate('Đang kết nối lại…')],
    error: ['error', translate('Kết nối bị từ chối')],
    offline: ['default', translate('Chưa kết nối')]
  };
  const [color, label] = map[status] || map.offline;
  return <Tooltip title={translate(`Độ trễ là thời gian khứ hồi tới máy chủ. Đã kết nối lại thành công ${reconnectCount} lần trong phiên này.`)}>
      <Chip size="small" color={color} variant="outlined" label={translate(label)} />
    </Tooltip>;
}
