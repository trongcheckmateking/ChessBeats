import { t as translate } from "../i18n/locale.js";
import { useState } from 'react';
import { Alert, Button, Card, CardContent, Stack, TextField, Typography } from '@mui/material';
import { useSession } from '../context/SessionContext.jsx';
import LoginCard from '../components/LoginCard.jsx';
export default function AccountPage() {
  const {
    user,
    token,
    completeLogin
  } = useSession();
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [error, setError] = useState(''),
    [done, setDone] = useState(false),
    [busy, setBusy] = useState(false),
    [challengeId, setChallengeId] = useState(''),
    [code, setCode] = useState('');
  if (!user) return <LoginCard />;
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setDone(false);
    try {
      if (challengeId) {
        const verify = await fetch('/api/email/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ challengeId, code })
        });
        const session = await verify.json();
        if (!verify.ok) throw new Error(session.error);
        completeLogin(session);
        setChallengeId('');
        setCode('');
        setDone(true);
        setPassword('');
        return;
      }
      const r = await fetch('/api/account/email', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          email,
          password
        })
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      if (data.verificationRequired) {
        setChallengeId(data.challengeId);
        setDone(false);
      } else setDone(true);
      setPassword('');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return <Card sx={{
    maxWidth: 480,
    mx: 'auto'
  }}><CardContent sx={{ p: 3 }}><form onSubmit={submit}><Stack spacing={2}>
 <Typography variant="h5">{translate("Tài khoản")} · {translate(user.username || user.name)}</Typography><Typography color="text.secondary">{translate("Bổ sung hoặc đổi email khôi phục. Dùng địa chỉ email bạn đang sở hữu.")}</Typography>
 {!challengeId && <><TextField type="email" label={translate("Email khôi phục")} required value={email} onChange={e => setEmail(e.target.value)} /><TextField type="password" label={translate("Mật khẩu hiện tại")} required value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" /></>}
 {challengeId && <><Typography variant="body2" color="text.secondary">{translate('Nhập mã xác minh vừa gửi tới email mới.')}</Typography><TextField label={translate('Mã xác minh 6 số')} required value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" /></>}
 {translate(error && <Alert severity="error">{translate(error)}</Alert>)}{translate(done && <Alert severity="success">{translate("Email đã được xác minh và lưu.")}</Alert>)}<Button type="submit" variant="contained" size="large" disabled={busy}>{translate(busy ? translate('Đang lưu…') : challengeId ? translate('Xác minh email') : translate('Lưu email'))}</Button>
 </Stack></form></CardContent></Card>;
}
