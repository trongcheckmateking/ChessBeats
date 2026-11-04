import { t as translate } from "../i18n/locale.js";
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alert, Box, Button, Card, CardContent, Stack, TextField, Typography, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { useSession } from '../context/SessionContext.jsx';
import { resendEmailOtp, verifyEmailOtp } from '../lib/api.js';
export default function LoginCard({
  subtitle, initialMode
}) {
  const {
    login,
    completeLogin
  } = useSession();
  const [params] = useSearchParams();
  const [mode, setMode] = useState(() => initialMode || (params.get('forgot') === '1' ? 'forgot' : 'login'));
  const [retrySeconds, setRetrySeconds] = useState(0);
  useEffect(() => {
    if (!retrySeconds) return;
    const timer = setTimeout(() => setRetrySeconds(value => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [retrySeconds]);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    if (busy || (mode === 'forgot' && retrySeconds > 0)) return;
    setError('');
    setMessage('');
    if (mode === 'forgot') {
      setBusy(true);
      try {
        const r = await fetch('/api/password/forgot', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            email
          })
        });
        const data = await r.json();
        if (r.status === 429) setRetrySeconds(Number(r.headers.get('Retry-After')) || 60);
        if (!r.ok) throw new Error(data.error);
        setMessage(data.message);
        setRetrySeconds(data.retryAfterSeconds || 60);
      } catch (e) {
        setError(e.message);
      } finally {
        setBusy(false);
      }
      ;
      return;
    }
    if (mode === 'verify') {
      setBusy(true);
      try {
        const session = await verifyEmailOtp(challengeId, code.trim());
        completeLogin(session);
      } catch (e) {
        setError(e.message);
      } finally {
        setBusy(false);
      }
      return;
    }
    if (mode === 'register' && password !== confirm) return setError(translate('Hai mật khẩu không khớp.'));
    setBusy(true);
    try {
      const result = await login({
        username,
        password,
        email,
        name: name || username,
        register: mode === 'register'
      });
      if (result.verificationRequired) {
        setChallengeId(result.challengeId);
        setMode('verify');
        setMessage(`${translate('Đã gửi mã xác minh tới')} ${result.email}.`);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return <Card sx={{
    maxWidth: 440,
    mx: 'auto',
    mt: 4
  }}><CardContent>
    <form onSubmit={submit}><Stack spacing={2}>
      <Box><Typography variant="h5">{translate(mode === 'register' ? translate('Tạo tài khoản ChessBeats') : mode === 'forgot' ? translate('Khôi phục mật khẩu') : mode === 'verify' ? translate('Xác minh email') : translate('Chào mừng trở lại'))}</Typography><Typography variant="body2" color="text.secondary">{translate(subtitle || (mode === 'verify' ? translate('Nhập mã 6 số đã gửi tới email để hoàn tất đăng ký.') : translate('Đăng nhập để chơi cờ, trò chuyện và nghe nhạc cùng bạn bè.')))}</Typography></Box>
      {translate(mode !== 'verify' && <ToggleButtonGroup exclusive fullWidth size="small" value={mode} onChange={(_, v) => {
            if (v) {
              setMode(v);
              setError('');
              setMessage('');
              setPassword('');
              setConfirm('');
            }
          }}><ToggleButton value="login">{translate("\u0110\u0103ng nh\u1EADp")}</ToggleButton><ToggleButton value="register">{translate("\u0110\u0103ng k\xFD")}</ToggleButton></ToggleButtonGroup>)}
      {translate(mode !== 'forgot' && mode !== 'verify' && <TextField required label={translate("Tên đăng nhập hoặc email")} value={username} onChange={e => setUsername(e.target.value)} autoComplete="username" slotProps={{
            htmlInput: {
              minLength: 3,
              maxLength: mode === 'register' ? 24 : 254
            }
          }} />)}
      {translate(mode === 'register' && <TextField label={translate("Biệt danh hiển thị")} value={name} onChange={e => setName(e.target.value)} slotProps={{
            htmlInput: {
              maxLength: 20
            }
          }} />)}
      {translate((mode === 'register' || mode === 'forgot') && <TextField required type="email" label={translate("Email khôi phục")} value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" />)}
      {translate(mode !== 'forgot' && mode !== 'verify' && <TextField required type="password" label={translate("Mật khẩu")} value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} helperText={translate(mode === 'register' ? translate('Ít nhất 8 ký tự') : '')} slotProps={{
            htmlInput: {
              maxLength: 128,
              minLength: mode === 'register' ? 8 : 1
            }
          }} />)}
      {translate(mode === 'register' && <TextField required type="password" label={translate("Nhập lại mật khẩu")} value={confirm} onChange={e => setConfirm(e.target.value)} autoComplete="new-password" />)}
      {translate(mode === 'verify' && <TextField required label={translate("Mã xác minh 6 số")} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} autoComplete="one-time-code" inputMode="numeric" slotProps={{ htmlInput: { maxLength: 6, pattern: '[0-9]{6}' } }} />)}
      {mode === 'forgot' && <Typography variant="body2" color="text.secondary">{translate('Kiểm tra Hộp thư đến và Thư rác. Liên kết có hiệu lực 30 phút. Không cần nhập mật khẩu email.')}</Typography>}
      {mode === 'forgot' && retrySeconds > 0 && <Typography role="status" variant="body2">{translate('Có thể gửi lại sau')} {retrySeconds} {translate('giây.')}</Typography>}
      {translate(message && <Alert severity="success">{translate(message)}</Alert>)}
      {translate(error && <Alert severity="error">{translate(error)}</Alert>)}
      <Button type="submit" variant="contained" size="large" disabled={busy || (mode === 'forgot' && retrySeconds > 0)}>{translate(busy ? translate('Đang xử lý…') : mode === 'register' ? translate('Tạo tài khoản') : mode === 'forgot' ? translate('Gửi liên kết khôi phục') : mode === 'verify' ? translate('Xác minh và đăng nhập') : translate('Đăng nhập'))}</Button>
      {translate(mode === 'verify' && <Button size="small" disabled={busy} onClick={async () => {
        setError(''); setBusy(true);
        try { await resendEmailOtp(challengeId); setMessage(translate('Đã gửi mã mới. Mã cũ không còn hiệu lực.')); }
        catch (e) { setError(e.message); }
        finally { setBusy(false); }
      }}>{translate('Gửi lại mã')}</Button>)}
      {translate(mode !== 'verify' && <Button size="small" onClick={() => {
            setMode(mode === 'forgot' ? 'login' : 'forgot');
            setError('');
            setMessage('');
          }}>{translate(mode === 'forgot' ? translate('Quay lại đăng nhập') : translate('Quên mật khẩu?'))}</Button>)}
    </Stack></form>
  </CardContent></Card>;
}
