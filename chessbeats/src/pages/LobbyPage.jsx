import { t as translate } from "../i18n/locale.js";
import { useEffect, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Chip, Divider, FormControlLabel, Grid, Stack, Switch, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { Link, useNavigate } from 'react-router-dom';
import LoginCard from '../components/LoginCard.jsx';
import ConnectionChip from '../components/ConnectionChip.jsx';
import { emitAck, useSession } from '../context/SessionContext.jsx';

export default function LobbyPage() {
  const {
    user,
    socket,
    status,
    logout
  } = useSession();
  const navigate = useNavigate();
  const [rooms, setRooms] = useState([]);
  const [minutes, setMinutes] = useState(10);
  const [increment, setIncrement] = useState(0);
  const [color, setColor] = useState('random');
  const [isPublic, setIsPublic] = useState(true);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = translate('Sảnh trực tuyến · ChessBeats');
  }, []);
  const [searching, setSearching] = useState(null);

  useEffect(() => {
    if (!socket || status !== 'online') return undefined;
    const onUpdate = list => setRooms(list);
    socket.on('lobby:update', onUpdate);
    emitAck(socket, 'lobby:join').then(res => res.ok && setRooms(res.rooms));
    return () => {
      socket.off('lobby:update', onUpdate);
      if (socket.connected) socket.emit('lobby:leave', {}, () => {});
    };
  }, [socket, status]);

  useEffect(() => {
    if (!socket) return undefined;
    const onMatched = ({ roomId }) => {
      setSearching(null);
      navigate(`/room/${roomId}`);
    };
    socket.on('queue:matched', onMatched);
    return () => {
      socket.off('queue:matched', onMatched);
      if (socket.connected) socket.emit('queue:leave', {}, () => {});
    };
  }, [socket, navigate]);

  if (!user) return <LoginCard />;

  async function quickMatch(m) {
    setError('');
    const res = await emitAck(socket, 'queue:join', { minutes: m });
    if (!res.ok) return setError(res.error);
    if (!res.matched) setSearching(m);
  }
  async function cancelSearch() {
    setSearching(null);
    await emitAck(socket, 'queue:leave');
  }
  async function create() {
    setBusy(true);
    setError('');
    const res = await emitAck(socket, 'room:create', {
      minutes,
      increment,
      color,
      isPublic
    });
    setBusy(false);
    if (res.ok) navigate(`/room/${res.roomId}`);
    else setError(res.error);
  }
  function join(e) {
    e.preventDefault();
    const id = code.trim().toUpperCase();
    if (id.length === 6) navigate(`/room/${id}`);
  }

  return <Box sx={{ maxWidth: 1100, mx: 'auto' }}>
      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 3 }}>
        <Typography variant="h4">{translate("Sảnh trực tuyến")}</Typography>
        <ConnectionChip />
        <Box sx={{ flex: 1 }} />
        <Typography color="text.secondary">{translate("Bạn là")}{' '}<b>{user.name}</b></Typography>
        <Button size="small" variant="outlined" component={Link} to="/account">{translate("Tài khoản")}</Button>
        <Button size="small" color="inherit" onClick={logout}>{translate("Đăng xuất")}</Button>
      </Stack>

      <Card sx={{ mb: 2.5 }} className="quick-match-card">
        <CardContent>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
            <Box sx={{ flex: 1 }}>
              <Typography variant="h6">{translate("⚡ Ghép trận nhanh")}</Typography>
              <Typography variant="body2" color="text.secondary">
                {translate(searching ? translate(`Đang tìm đối thủ (${searching} phút)… máy chủ sẽ đẩy bạn vào phòng ngay khi có người khác tham gia.`) : translate('Được ghép với người kế tiếp bấm nút – không cần mã phòng. Mở thêm một cửa sổ để thử.'))}
              </Typography>
            </Box>
            {translate(searching ? <Stack direction="row" spacing={1.5} alignItems="center"><span className="search-pulse" /><Button variant="outlined" onClick={cancelSearch}>{translate("Hủy")}</Button></Stack> : <Stack direction="row" spacing={1}>
                {translate([3, 5, 10].map(m => <Button key={m} variant="contained" onClick={() => quickMatch(m)} disabled={status !== 'online'}>{translate(m)}{' '}{translate("phút")}</Button>))}
              </Stack>)}
          </Stack>
        </CardContent>
      </Card>

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Stack spacing={2}>
                <Typography variant="h6">{translate("Tạo phòng")}</Typography>
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>{translate("Số phút mỗi bên")}</Typography>
                  <ToggleButtonGroup exclusive size="small" value={minutes} onChange={(_, v) => v && setMinutes(v)}>
                    {translate([3, 5, 10, 15].map(m => <ToggleButton key={m} value={m} sx={{ px: 2 }}>{translate(m)}</ToggleButton>))}
                  </ToggleButtonGroup>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>{translate("Cộng thêm mỗi nước (giây)")}</Typography>
                  <ToggleButtonGroup exclusive size="small" value={increment} onChange={(_, v) => v !== null && setIncrement(v)}>
                    {translate([0, 2, 5].map(m => <ToggleButton key={m} value={m} sx={{ px: 2 }}>+{translate(m)}</ToggleButton>))}
                  </ToggleButtonGroup>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>{translate("Màu quân của bạn")}</Typography>
                  <ToggleButtonGroup exclusive size="small" value={color} onChange={(_, v) => v && setColor(v)}>
                    <ToggleButton value="random" sx={{ px: 2 }}>{translate("Ngẫu nhiên")}</ToggleButton>
                    <ToggleButton value="w" sx={{ px: 2 }}>{translate("Trắng")}</ToggleButton>
                    <ToggleButton value="b" sx={{ px: 2 }}>{translate("Đen")}</ToggleButton>
                  </ToggleButtonGroup>
                </Box>
                <FormControlLabel control={<Switch checked={isPublic} onChange={e => setIsPublic(e.target.checked)} />} label={translate("Hiện trong sảnh công khai")} />
                {translate(error && <Alert severity="error">{translate(error)}</Alert>)}
                <Button variant="contained" size="large" onClick={create} disabled={busy || status !== 'online'}>{translate("Tạo phòng")}</Button>
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, md: 6 }}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Stack spacing={2}>
                <Typography variant="h6">{translate("Vào bằng mã phòng")}</Typography>
                <form onSubmit={join}>
                  <Stack direction="row" spacing={1}>
                    <TextField size="small" fullWidth placeholder={translate("Ví dụ: K7M2QX")} value={code} onChange={e => setCode(e.target.value.toUpperCase())} slotProps={{
                      htmlInput: {
                        maxLength: 6,
                        'aria-label': translate('Mã phòng')
                      }
                    }} />
                    <Button type="submit" variant="outlined" disabled={code.trim().length !== 6}>{translate("Vào")}</Button>
                  </Stack>
                </form>
                <Divider />
                <Stack direction="row" alignItems="center" spacing={1}>
                  <Typography variant="h6">{translate("Phòng đang mở")}</Typography>
                  <Chip size="small" label={translate("trực tiếp")} color="success" variant="outlined" />
                </Stack>
                {translate(rooms.length === 0 && <Typography color="text.secondary" variant="body2">{translate("Hiện chưa có phòng công khai. Hãy tạo một phòng và mở trang này ở tab thứ hai để thấy nó xuất hiện ngay.")}</Typography>)}
                <Stack spacing={1}>
                  {translate(rooms.map(r => <Stack key={r.id} direction="row" alignItems="center" spacing={1.5} className="lobby-row">
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography fontWeight={800} noWrap>{translate("Phòng của")}{' '}{translate(r.host)} <span className="room-code">{translate(r.id)}</span></Typography>
                        <Typography variant="caption" color="text.secondary">{translate(r.minutes)}+{translate(r.increment)} · {translate(r.players)}{translate("/2 người chơi ·")}{' '}{translate(r.watching)}{' '}{translate("trong phòng")}</Typography>
                      </Box>
                      <Button size="small" variant="contained" onClick={() => navigate(`/room/${r.id}`)}>{translate(r.players < 2 ? translate('Vào chơi') : translate('Xem'))}</Button>
                    </Stack>))}
                </Stack>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>;
}
