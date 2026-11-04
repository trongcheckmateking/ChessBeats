import { t as translate } from "../i18n/locale.js";
import { memo, useEffect, useRef, useState } from 'react';
import { Box, Button, Stack, TextField, Typography } from '@mui/material';
function ChatPanel({
  chat,
  typing,
  meId,
  onSend,
  onTyping
}) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef(null);
  const typists = Object.entries(typing).filter(([id]) => id !== meId).map(([, name]) => name);
  useEffect(() => {
    endRef.current?.scrollIntoView({
      block: 'end'
    });
  }, [chat.length]);
  async function submit(e) {
    e.preventDefault();
    const value = text.trim();
    if (!value || sending) return;
    setSending(true);
    const res = await onSend(value);
    if (res.ok) setText('');
    setError(res.ok ? '' : res.error);
    setSending(false);
  }
  return <Box className="chat-panel">
      <Box className="chat-list">
        {translate(chat.map(m => <Box key={m.id} className={`chat-msg ${m.system ? 'system' : ''} ${m.userId === meId ? 'mine' : ''}`}>
            {translate(m.system ? <Typography variant="caption" color="text.secondary">{m.text}</Typography> : <>
                <Typography variant="caption" className="chat-author">{m.name || translate('Bạn')}</Typography>
                {/* React hiển thị tin nhắn dưới dạng văn bản, không chèn HTML. */}
                <Typography className="chat-bubble">{m.text}</Typography>
              </>)}
          </Box>))}
        <div ref={endRef} />
      </Box>
      <Box className="chat-typing">
        {translate(typists.length > 0 && <Typography variant="caption" color="text.secondary">{translate(typists.join(', '))}{' '}{translate("đang gõ…")}</Typography>)}
        {translate(error && <Typography variant="caption" color="warning.main">{translate(error)}</Typography>)}
      </Box>
      <form onSubmit={submit}>
        <Stack direction="row" spacing={1} sx={{
          p: 1.5,
          pt: 0
        }}>
          <TextField size="small" fullWidth placeholder={translate("Nhắn tin cho cả phòng…")} value={text} autoComplete="off" slotProps={{
            htmlInput: {
              maxLength: 300,
              'aria-label': translate('Tin nhắn chat')
            }
          }} onChange={e => {
            setText(e.target.value);
            onTyping();
          }} />
          <Button type="submit" variant="contained" disabled={!text.trim() || sending}>{translate(sending ? translate('Đang gửi…') : translate('Gửi'))}</Button>
        </Stack>
      </form>
    </Box>;
}

export default memo(ChatPanel);
