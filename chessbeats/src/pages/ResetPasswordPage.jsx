import { t as translate } from '../i18n/locale.js';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Alert, Button, Card, CardContent, Stack, TextField, Typography } from '@mui/material';
import { useSession } from '../context/SessionContext.jsx';

export default function ResetPasswordPage() {
  const [params, setParams] = useSearchParams();
  const token = params.get('token');
  const { logout } = useSession();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('checking');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (done) return;
    if (!token) { setStatus('invalid'); return; }
    const controller = new AbortController();
    setStatus('checking');
    setError('');
    // Kiểm tra link trước khi cho nhập mật khẩu; GET mở email không tiêu thụ token.
    fetch('/api/password/check', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }), signal: controller.signal,
    }).then(async response => {
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (response.ok) setStatus('valid');
      else if (response.status === 400) setStatus('invalid');
      else { setStatus('error'); setError(data.error || 'Không kiểm tra được liên kết. Hãy thử lại.'); }
    }).catch(error => {
      if (error.name !== 'AbortError' && !controller.signal.aborted) {
        setStatus('error'); setError('Không kiểm tra được liên kết. Hãy thử lại.');
      }
    });
    return () => controller.abort();
  }, [token, attempt, done]);

  async function submit(event) {
    event.preventDefault();
    if (busy || status !== 'valid') return;
    setError('');
    if (password !== confirm) return setError('Hai mật khẩu không khớp.');
    if (password.length < 8 || password.length > 128) return setError('Mật khẩu phải dài 8–128 ký tự.');
    setBusy(true);
    try {
      const response = await fetch('/api/password/reset', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (data.error?.startsWith('Liên kết')) setStatus('invalid');
        throw new Error(data.error || 'Lỗi máy chủ.');
      }
      setDone(true);
      setPassword(''); setConfirm('');
      logout();
      setParams({}, { replace: true });
    } catch (error) { setError(error instanceof TypeError ? 'Không kết nối được máy chủ. Hãy thử lại.' : error.message); }
    finally { setBusy(false); }
  }

  return <Card sx={{ maxWidth: 440, mx: 'auto', mt: 4 }}><CardContent><Stack spacing={2}>
    <Typography variant="h5">{translate('Đặt lại mật khẩu')}</Typography>
    {done ? <>
      <Alert severity="success">{translate('Mật khẩu đã đổi. Hãy đăng nhập lại trên các thiết bị.')}</Alert>
      <Button component={Link} to="/online" variant="contained">{translate('Đăng nhập')}</Button>
    </> : <>
      {status === 'checking' && <Alert severity="info">{translate('Đang kiểm tra liên kết…')}</Alert>}
      {status === 'invalid' && <>
        <Alert severity="warning">{translate(token ? 'Liên kết không hợp lệ, đã hết hạn hoặc đã được sử dụng.' : 'Hãy mở liên kết trong email khôi phục.')}</Alert>
        <Button component={Link} to="/forgot-password">{translate('Yêu cầu liên kết mới')}</Button>
      </>}
      {status === 'error' && <>
        <Alert severity="error">{translate(error)}</Alert>
        <Button onClick={() => setAttempt(value => value + 1)}>{translate('Thử lại')}</Button>
      </>}
      {status === 'valid' && <form onSubmit={submit}><Stack spacing={2}>
        <Typography color="text.secondary">{translate('Nhập mật khẩu mới từ 8 đến 128 ký tự. Liên kết chỉ dùng một lần.')}</Typography>
        <TextField label={translate('Mật khẩu mới')} type="password" required disabled={busy} value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" slotProps={{ htmlInput: { minLength: 8, maxLength: 128 } }} />
        <TextField label={translate('Nhập lại mật khẩu')} type="password" required disabled={busy} value={confirm} onChange={e => setConfirm(e.target.value)} autoComplete="new-password" slotProps={{ htmlInput: { minLength: 8, maxLength: 128 } }} />
        {error && <Alert severity="error">{translate(error)}</Alert>}
        <Button type="submit" variant="contained" disabled={busy}>{translate(busy ? 'Đang lưu…' : 'Đổi mật khẩu')}</Button>
      </Stack></form>}
    </>}
  </Stack></CardContent></Card>;
}
