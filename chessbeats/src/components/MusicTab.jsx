import UiIcon from './UiIcon.jsx'
import { t as translate } from "../i18n/locale.js";
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Box, Button, Divider, IconButton, LinearProgress, Slider, Stack, Typography, ToggleButton, ToggleButtonGroup } from '@mui/material';
import AudioVisualizer from './AudioVisualizer.jsx';
import { uploadTrack } from '../lib/api.js';
import { formatTime, parseLrc } from '../utils/lrc.js';

export default function MusicTab({
  roomId,
  token,
  meId,
  hostId,
  music,
  audio,
  actions,
  privateListening,
  onModeChange
}) {
  const [library, setLibrary] = useState([]);
  const [libraryError, setLibraryError] = useState('');
  useEffect(() => {
    let active = true;
    fetch('/api/music-library').then(r => {
      if (!r.ok) throw new Error();
      return r.json();
    }).then(tracks => active && setLibrary(tracks)).catch(() => active && setLibraryError(translate('Không tải được kho nhạc.')));
    return () => {
      active = false;
    };
  }, []);
  const [audioFile, setAudioFile] = useState(null);
  const [lyricsFile, setLyricsFile] = useState(null);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const lyricRefs = useRef([]);
  const tracks = music?.tracks || [];
  const track = tracks.find(t => t.id === music?.currentId) || null;
  const synced = useMemo(() => parseLrc(track?.lyrics || ''), [track?.lyrics]);
  const plain = track?.lyrics && !synced.length ? track.lyrics : '';
  const {
    currentTime,
    duration
  } = audio;
  const active = useMemo(() => {
    let a = -1;
    for (let i = 0; i < synced.length; i += 1) {
      if (synced[i].time <= currentTime + 0.08) a = i;
      else break;
    }
    return a;
  }, [synced, currentTime]);

  useEffect(() => {
    const el = lyricRefs.current[active];
    const box = el?.parentElement;
    if (el && box) box.scrollTo({
      top: el.offsetTop - box.clientHeight / 2 + el.clientHeight / 2,
      behavior: 'smooth'
    });
  }, [active]);

  async function upload() {
    if (!audioFile) return;
    setError('');
    setProgress(0);
    try {
      await uploadTrack({
        roomId,
        token,
        audio: audioFile,
        lyrics: lyricsFile,
        onProgress: setProgress
      });
      setAudioFile(null);
      setLyricsFile(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setProgress(null);
    }
  }
  const safeActions = Object.fromEntries(Object.entries(actions).map(([key, fn]) => [key, async (...args) => {
    const r = await fn(...args);
    if (!r.ok) setError(r.error);
    return r;
  }]));
  function seekFromClick(e) {
    if (!duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    safeActions.seek(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * duration);
  }
  return <Box className="music-tab">
      <ToggleButtonGroup exclusive fullWidth size="small" value={privateListening ? 'private' : 'shared'} onChange={(_, v) => v && onModeChange(v === 'private')} sx={{ mb: 1.2 }}>
        <ToggleButton value="shared">{translate("Nghe chung")}</ToggleButton>
        <ToggleButton value="private">{translate("Nghe riêng")}</ToggleButton>
      </ToggleButtonGroup>
      {translate(privateListening ? <PrivateMusic library={library} roomTracks={tracks} roomId={roomId} /> : <>
      {translate(audio.audioError && <Alert severity="error" sx={{ mb: 1 }}>{translate(audio.audioError)}</Alert>)}
      {translate(audio.blocked && <Alert severity="info" sx={{ mb: 1.2 }} action={<Button color="inherit" size="small" onClick={audio.enable}>{translate("Bật âm thanh")}</Button>}>{translate("Trình duyệt cần một cú nhấp trước khi phát nhạc dùng chung.")}</Alert>)}

      <Stack direction="row" spacing={1.2} alignItems="center">
        <Box className="album-art" aria-hidden="true" sx={{ width: 52, height: 52, flex: '0 0 52px' }}><span>♪</span></Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="caption" color="text.secondary">{translate("Đang nghe cùng nhau")}</Typography>
          <Typography variant="subtitle1" fontWeight={800} className="song-title" title={translate(track?.title || '')}>{translate(track?.title || translate('Chưa phát bài nào'))}</Typography>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
            {translate(track ? translate(`${track.artist} · do ${track.uploadedBy} thêm`) : translate('Tải một bài hát – cả phòng nghe đồng bộ.'))}
          </Typography>
        </Box>
      </Stack>

      <AudioVisualizer analyserRef={audio.analyserRef} playing={Boolean(music?.playing)} />

      <Box className="music-progress" onClick={seekFromClick} role="button" tabIndex={0} aria-label={translate("Tua (đồng bộ cho mọi người)")} sx={{ mt: 1 }}>
        <LinearProgress variant="determinate" value={duration ? Math.min(100, currentTime / duration * 100) : 0} sx={{ height: 6, borderRadius: 10 }} />
      </Box>
      <Stack direction="row" justifyContent="space-between" sx={{ mt: 0.4 }}>
        <Typography variant="caption" color="text.secondary">{translate(formatTime(currentTime))}</Typography>
        <Typography variant="caption" color="text.secondary">{translate(formatTime(duration))}</Typography>
      </Stack>
      {translate(track && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.2 }}>
          {translate(audio.blocked ? translate('Chưa đồng bộ: hãy bật âm thanh.') : audio.driftMs === null ? translate('Đang tải âm thanh…') : translate(`Lệch vị trí phát so với phòng: ${Math.abs(audio.driftMs)} ms`))}
        </Typography>)}

      <Stack direction="row" justifyContent="center" alignItems="center" spacing={1} sx={{ my: 0.5 }}>
        <IconButton size="small" onClick={() => safeActions.step('prev')} disabled={!tracks.length} aria-label={translate("Bài trước")}><UiIcon name="⏮" size={20} /></IconButton>
        <IconButton className="main-play-button" sx={{ width: 44, height: 44 }} onClick={() => music.playing ? safeActions.pause() : safeActions.play()} disabled={!track} aria-label={translate(music?.playing ? translate('Tạm dừng') : translate('Phát'))}>
          <UiIcon name={music?.playing ? '⏸' : '▶'} size={20} />
        </IconButton>
        <IconButton size="small" onClick={() => safeActions.step('next')} disabled={!tracks.length} aria-label={translate("Bài kế tiếp")}><UiIcon name="⏭" size={20} /></IconButton>
      </Stack>

      <Stack direction="row" spacing={1.2} alignItems="center" sx={{ px: 0.5 }}>
        <Typography variant="caption" color="text.secondary">{translate("Âm lượng (chỉ máy bạn)")}</Typography>
        <Slider size="small" min={0} max={1} step={0.01} value={audio.volume} onChange={(_, v) => audio.setVolume(v)} aria-label={translate("Âm lượng trên máy bạn")} />
      </Stack>

      <Divider sx={{ my: 1.2 }} />
      <Typography variant="subtitle2">{translate("Kho nhạc có sẵn")}</Typography>
      <Typography variant="caption" color="text.secondary">{translate("Chọn bài để phát cho cả phòng. Ai cũng có thể điều khiển.")}</Typography>
      {translate(libraryError && <Alert severity="warning">{translate(libraryError)}</Alert>)}
      <Stack spacing={0.5} sx={{ my: 0.8 }}>
        {translate(library.map(t => <Button key={t.id} variant="outlined" size="small" sx={{ py: 0.5, fontSize: '0.78rem' }} onClick={async () => {
          const r = await actions.addLibrary(t.id);
          if (!r.ok) setError(r.error);
        }}>{translate(t.title)} · {translate(t.mood)}</Button>))}
      </Stack>

      <Stack spacing={0.8}>
        <Stack direction="row" spacing={0.8}>
          <Button component="label" variant="outlined" size="small" fullWidth sx={{ fontSize: '0.76rem' }}>
            {translate(audioFile ? audioFile.name.slice(0, 22) : translate('+ Bài hát (≤25 MB)'))}
            <input hidden type="file" accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac,.aac,.opus" onChange={e => setAudioFile(e.target.files?.[0] || null)} />
          </Button>
          <Button component="label" variant="outlined" size="small" fullWidth sx={{ fontSize: '0.76rem' }}>
            {translate(lyricsFile ? lyricsFile.name.slice(0, 22) : translate('+ Lời (.lrc/.txt)'))}
            <input hidden type="file" accept=".lrc,.txt,text/plain" onChange={e => setLyricsFile(e.target.files?.[0] || null)} />
          </Button>
        </Stack>
        <Button variant="contained" size="small" onClick={upload} disabled={!audioFile || progress !== null}>
          {translate(progress !== null ? translate(`Đang tải ${Math.round(progress * 100)}%`) : translate('Tải lên phòng'))}
        </Button>
        {translate(progress !== null && <LinearProgress variant="determinate" value={progress * 100} />)}
        {translate(error && <Alert severity="error">{translate(error)}</Alert>)}
      </Stack>

      <Typography variant="subtitle2" sx={{ mt: 1.5, mb: 0.5 }}>{translate("Lời bài hát")}</Typography>
      <Box className="lyrics-window" sx={{ maxHeight: 150, minHeight: 110 }}>
        {translate(!track && <Typography color="text.secondary" variant="body2">{translate("Chọn một bài để xem lời.")}</Typography>)}
        {translate(track && !synced.length && !plain && <Typography color="text.secondary" variant="body2">{translate("Bài này chưa có lời.")}</Typography>)}
        {translate(synced.map((line, i) => <Typography ref={n => {
          lyricRefs.current[i] = n;
        }} key={`${line.time}-${i}`} className={`lyric-line ${i === active ? 'active' : ''}`} onClick={() => safeActions.seek(line.time)}>{line.text}</Typography>))}
        {translate(plain && <Typography component="div" className="plain-lyrics">{translate(plain)}</Typography>)}
      </Box>

      {translate(!!tracks.length && <>
          <Typography variant="subtitle2" sx={{ mt: 1.5, mb: 0.5 }}>{translate("Danh sách phát chung (")}{translate(tracks.length)}/10)</Typography>
          <Box className="playlist-list" sx={{ maxHeight: 160 }}>
            {translate(tracks.map((t, i) => <Stack key={t.id} direction="row" alignItems="center">
                <Button className={`playlist-item ${t.id === music.currentId ? 'active' : ''}`} onClick={() => safeActions.select(t.id)} sx={{ flex: 1 }}>
                  <span className="playlist-number">{translate(t.id === music.currentId && music.playing ? '♪' : i + 1)}</span>
                  <span className="playlist-text"><strong>{translate(t.title)}</strong><small>{translate(t.artist)}</small></span>
                </Button>
                {translate((t.uploadedById === meId || hostId === meId) && <IconButton size="small" aria-label={translate(`Xóa ${t.title}`)} onClick={() => safeActions.remove(t.id)}>✕</IconButton>)}
              </Stack>))}
          </Box>
        </>)}
      </>)}
    </Box>;
}

function PrivateMusic({
  library,
  roomTracks,
  roomId
}) {
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');
  const available = [...library, ...roomTracks.filter(t => !t.builtin).map(t => ({
    ...t,
    url: `/media/${roomId}/${t.id}`
  }))];
  const current = available.find(t => t.id === selected);
  return <Stack spacing={1.2}>
    <Alert severity="info" sx={{ py: 0.5 }}>{translate("Chỉ bạn nghe và điều khiển. Phát, dừng hoặc đổi bài không ảnh hưởng phòng.")}</Alert>
    <Typography variant="subtitle1" fontWeight={800}>{translate(current?.title || translate('Chọn bài nghe riêng'))}</Typography>
    <audio key={current?.id || 'empty'} controls autoPlay src={current?.url} className="private-audio-player" onError={() => setError(translate('Không phát được bài này. Hãy chọn bài khác.'))} onEnded={() => {
      const i = available.findIndex(t => t.id === selected);
      setSelected(available[(i + 1) % available.length]?.id || null);
    }} />
    {translate(error && <Alert severity="warning">{translate(error)}</Alert>)}
    <Stack spacing={0.6}>
      {translate(available.map(t => <Button key={t.id} size="small" variant={selected === t.id ? 'contained' : 'outlined'} onClick={() => {
        setError('');
        setSelected(t.id);
      }}>{translate(t.title)}</Button>))}
    </Stack>
  </Stack>;
}
