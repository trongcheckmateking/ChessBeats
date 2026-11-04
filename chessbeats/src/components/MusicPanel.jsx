import UiIcon from './UiIcon.jsx'
import AudioVisualizer from './AudioVisualizer.jsx'
import { t as translate } from "../i18n/locale.js";
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Divider, IconButton, LinearProgress, Slider, Stack, Typography } from '@mui/material';

function stripExtension(name) {
  return name.replace(/\.[^/.]+$/, '');
}
function parseTrackName(filename) {
  const base = stripExtension(filename);
  const parts = base.split(' - ');
  if (parts.length >= 2) {
    return {
      artist: parts.shift().trim(),
      title: parts.join(' - ').trim()
    };
  }
  return {
    artist: 'Local music',
    title: base
  };
}
function parseLrc(text) {
  const lines = [];
  const timestamp = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  String(text || '').split(/\r?\n/).forEach(rawLine => {
    const lyric = rawLine.replace(timestamp, '').trim();
    const stamps = [...rawLine.matchAll(timestamp)];
    stamps.forEach(match => {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fraction = Number(`0.${match[3] || 0}`);
      lines.push({
        time: minutes * 60 + seconds + fraction,
        text: lyric || '♪'
      });
    });
  });
  return lines.sort((a, b) => a.time - b.time);
}
function formatTime(value) {
  if (!Number.isFinite(value)) return '0:00';
  const minutes = Math.floor(Math.max(0, value) / 60);
  const seconds = Math.floor(Math.max(0, value) % 60).toString().padStart(2, '0');
  return `${minutes}:${seconds}`;
}
function makeTrackId(file) {
  return `${file.name}-${file.size}-${file.lastModified}`;
}

const DEMO_LRC = `[00:00.00]♪ ChessBeats Studio Instrumental ♪
[00:04.00]Mở màn bằng nước tốt e4 trung tâm
[00:08.00]Nhịp điệu 72 BPM hòa cùng tiếng đồng hồ
[00:12.00]Triển khai Mã và Tượng giữ thế chủ động
[00:16.00]Nhập thành an toàn, kết nối Xe trên cột mở
[00:20.00]Từng giai điệu đồng bộ qua WebSocket thời gian thực
[00:24.00]Đòn phối hợp chiến thuật giữa bàn cờ
[00:28.00]Chiếu hết đẹp mắt khi bản nhạc khép lại ♪`;

const BUILTIN_DEMO_TRACKS = [
  { id: 'demo-quiet-gambit', title: 'Quiet Gambit', artist: 'ChessBeats Originals · 72 BPM', url: '/library/quiet-gambit.wav', isBuiltin: true },
  { id: 'demo-night-knight', title: 'Night Knight', artist: 'ChessBeats Originals · 80 BPM', url: '/library/night-knight.wav', isBuiltin: true },
  { id: 'demo-soft-rook', title: 'Soft Rook', artist: 'ChessBeats Originals · 64 BPM', url: '/library/soft-rook.wav', isBuiltin: true },
  { id: 'demo-morning-pawn', title: 'Morning Pawn', artist: 'ChessBeats Originals · 88 BPM', url: '/library/morning-pawn.wav', isBuiltin: true },
];

export default function MusicPanel() {
  const audioRef = useRef(null);
  const analyserRef = useRef(null);
  const lyricRefs = useRef([]);
  const tracksRef = useRef([]);
  const [tracks, setTracks] = useState([]);
  const [trackIndex, setTrackIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [plainLyrics, setPlainLyrics] = useState('');
  const [syncedLyrics, setSyncedLyrics] = useState([]);
  const [musicMessage, setMusicMessage] = useState('');
  const track = tracks[trackIndex] || null;

  const activeLyricIndex = useMemo(() => {
    if (!syncedLyrics.length) return -1;
    let active = -1;
    for (let index = 0; index < syncedLyrics.length; index += 1) {
      if (syncedLyrics[index].time <= currentTime + 0.08) active = index;
      else break;
    }
    return active;
  }, [currentTime, syncedLyrics]);

  useEffect(() => {
    tracksRef.current = tracks;
  }, [tracks]);
  useEffect(() => () => {
    tracksRef.current.forEach(item => {
      if (!item.isBuiltin) URL.revokeObjectURL(item.url);
    });
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) audio.volume = volume;
  }, [volume]);

  function ensureAnalyser() {
    const el = audioRef.current;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!el || !AC || analyserRef.current) return;
    try {
      const ctx = new AC();
      const source = ctx.createMediaElementSource(el);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.8;
      source.connect(analyser);
      analyser.connect(ctx.destination);
      analyserRef.current = analyser;
      if (ctx.state === 'suspended') ctx.resume();
    } catch {
      // visualizer is optional
    }
  }

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying && track) {
      ensureAnalyser();
      audio.play().catch(() => {
        setIsPlaying(false);
        setMusicMessage(translate('Trình duyệt không thể phát file này. Hãy thử MP3/WAV/FLAC khác.'));
      });
    } else {
      audio.pause();
    }
  }, [isPlaying, track]);

  useEffect(() => {
    setCurrentTime(0);
    setDuration(0);
    setPlainLyrics(track?.plainLyrics || '');
    setSyncedLyrics(track?.syncedLyrics || []);
    lyricRefs.current = [];
    if (track) setMusicMessage('');
  }, [track]);

  useEffect(() => {
    const el = lyricRefs.current[activeLyricIndex];
    const box = el?.parentElement;
    if (el && box) {
      box.scrollTo({
        top: el.offsetTop - box.clientHeight / 2 + el.clientHeight / 2,
        behavior: 'smooth'
      });
    }
  }, [activeLyricIndex]);

  function addTracks(event) {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    const existingIds = new Set(tracks.map(item => item.id));
    const accepted = [];
    let duplicates = 0;
    files.forEach(file => {
      const id = makeTrackId(file);
      if (existingIds.has(id)) {
        duplicates += 1;
        return;
      }
      existingIds.add(id);
      const info = parseTrackName(file.name);
      accepted.push({
        id,
        fileName: file.name,
        title: info.title || stripExtension(file.name),
        artist: info.artist || 'Local music',
        url: URL.createObjectURL(file),
        plainLyrics: '',
        syncedLyrics: []
      });
    });
    if (accepted.length) {
      setTracks(current => [...current, ...accepted]);
      if (!track) setTrackIndex(0);
    }
    if (duplicates) setMusicMessage(translate(`Đã bỏ qua ${duplicates} file trùng trong playlist.`));
    event.target.value = '';
  }

  function loadDemoTracks() {
    const parsedDemo = parseLrc(DEMO_LRC);
    const existingIds = new Set(tracks.map(item => item.id));
    const toAdd = BUILTIN_DEMO_TRACKS.filter(t => !existingIds.has(t.id)).map(t => ({
      ...t,
      plainLyrics: '',
      syncedLyrics: parsedDemo
    }));
    if (toAdd.length) {
      setTracks(current => [...current, ...toAdd]);
      if (!track) setTrackIndex(0);
      setMusicMessage(translate('Đã nạp 4 bài nhạc mẫu kèm lời đồng bộ!'));
    } else {
      setMusicMessage(translate('Đã nạp 4 bài nhạc mẫu kèm lời đồng bộ!'));
    }
  }

  async function addLyrics(event) {
    const file = event.target.files?.[0];
    if (!file || !track) return;
    try {
      const text = await file.text();
      const lrc = parseLrc(text);
      const updatedTrack = {
        ...track,
        plainLyrics: lrc.length ? '' : text,
        syncedLyrics: lrc
      };
      setTracks(current => current.map((item, index) => index === trackIndex ? updatedTrack : item));
      setPlainLyrics(updatedTrack.plainLyrics);
      setSyncedLyrics(updatedTrack.syncedLyrics);
      setMusicMessage(lrc.length ? translate(`Đã nạp ${lrc.length} dòng lời đồng bộ.`) : translate('Đã nạp lời bài hát dạng văn bản.'));
    } catch {
      setMusicMessage(translate('Không thể đọc file lời bài hát này.'));
    } finally {
      event.target.value = '';
    }
  }
  function previousTrack() {
    if (!tracks.length) return;
    setTrackIndex(current => (current - 1 + tracks.length) % tracks.length);
    setIsPlaying(true);
  }
  function nextTrack() {
    if (!tracks.length) return;
    setTrackIndex(current => (current + 1) % tracks.length);
    setIsPlaying(true);
  }
  function detachAudioSource() {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }
  function removeTrack(index) {
    const removed = tracks[index];
    if (!removed) return;
    const removingCurrent = index === trackIndex;
    if (removingCurrent) detachAudioSource();
    const next = tracks.filter((_, itemIndex) => itemIndex !== index);
    if (!next.length) {
      setTracks([]);
      setTrackIndex(0);
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      setPlainLyrics('');
      setSyncedLyrics([]);
    } else {
      setTracks(next);
      if (index < trackIndex) setTrackIndex(trackIndex - 1);
      else if (removingCurrent) {
        setTrackIndex(Math.min(trackIndex, next.length - 1));
        setIsPlaying(false);
      }
    }
    if (!removed.isBuiltin) window.setTimeout(() => URL.revokeObjectURL(removed.url), 0);
  }
  function clearPlaylist() {
    const urls = tracks.filter(item => !item.isBuiltin).map(item => item.url);
    detachAudioSource();
    setTracks([]);
    setTrackIndex(0);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setPlainLyrics('');
    setSyncedLyrics([]);
    setMusicMessage(translate('Đã xóa playlist khỏi phiên hiện tại.'));
    window.setTimeout(() => urls.forEach(url => URL.revokeObjectURL(url)), 0);
  }
  function seek(event) {
    if (!audioRef.current || !duration) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    audioRef.current.currentTime = ratio * duration;
    setCurrentTime(audioRef.current.currentTime);
  }
  function handleProgressKeyDown(event) {
    if (!audioRef.current || !duration) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const delta = event.key === 'ArrowRight' ? 5 : -5;
    audioRef.current.currentTime = Math.max(0, Math.min(duration, audioRef.current.currentTime + delta));
    setCurrentTime(audioRef.current.currentTime);
  }
  return <Card className="music-card">
      <CardContent sx={{ p: { xs: 2, md: 3 } }}>
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Box className="album-art" aria-hidden="true"><span>♪</span></Box>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography variant="overline" color="text.secondary">NOW PLAYING</Typography>
            <Typography variant="h6" className="song-title" title={translate(track?.title || '')}>
              {translate(track?.title || translate('Chưa chọn bài hát'))}
            </Typography>
            <Typography variant="body2" color="text.secondary" noWrap>
              {translate(track?.artist || translate('Thêm nhạc từ máy để bắt đầu'))}
            </Typography>
          </Box>
        </Stack>

        <AudioVisualizer analyserRef={analyserRef} playing={isPlaying} />

        <audio ref={audioRef} src={track?.url || undefined} preload="metadata" onTimeUpdate={event => setCurrentTime(event.currentTarget.currentTime)} onLoadedMetadata={event => setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)} onEnded={nextTrack} onError={() => {
          setIsPlaying(false);
          if (track) setMusicMessage(translate('Không thể đọc file audio này trên trình duyệt. FLAC có thể phụ thuộc trình duyệt.'));
        }} />

        <Box className="music-progress" onClick={seek} onKeyDown={handleProgressKeyDown} role="slider" tabIndex={0} aria-label={translate("Tua bài hát")} aria-valuemin={0} aria-valuemax={Math.round(duration || 0)} aria-valuenow={Math.round(currentTime || 0)} aria-valuetext={`${formatTime(currentTime)} / ${formatTime(duration)}`}>
          <LinearProgress variant="determinate" value={duration ? Math.min(100, currentTime / duration * 100) : 0} sx={{ height: 6, borderRadius: 10 }} />
        </Box>
        <Stack direction="row" justifyContent="space-between" sx={{ mt: 0.5 }}>
          <Typography variant="caption" color="text.secondary">{translate(formatTime(currentTime))}</Typography>
          <Typography variant="caption" color="text.secondary">{translate(formatTime(duration))}</Typography>
        </Stack>

        <Stack direction="row" justifyContent="center" alignItems="center" spacing={1.5} sx={{ my: 1 }}>
          <IconButton onClick={previousTrack} disabled={!tracks.length} aria-label={translate("Bài trước")}><UiIcon name="⏮" /></IconButton>
          <IconButton className="main-play-button" onClick={() => setIsPlaying(value => !value)} disabled={!track} aria-label={translate(isPlaying ? translate('Tạm dừng') : translate('Phát'))}>
            <UiIcon name={isPlaying ? '⏸' : '▶'} />
          </IconButton>
          <IconButton onClick={nextTrack} disabled={!tracks.length} aria-label={translate("Bài tiếp")}><UiIcon name="⏭" /></IconButton>
        </Stack>

        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ maxWidth: 320, mx: 'auto', mb: 2 }}>
          <UiIcon name="🔊" size={18} />
          <Slider size="small" min={0} max={1} step={0.01} value={volume} onChange={(_, v) => setVolume(v)} aria-label={translate("Âm lượng trên máy bạn")} />
        </Stack>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          <Button component="label" variant="contained" fullWidth>{translate("+ Thêm nhạc")}<input hidden multiple type="file" accept="audio/mpeg,audio/wav,audio/flac,audio/x-flac,.mp3,.wav,.flac" onChange={addTracks} />
          </Button>
          <Button component="label" variant="outlined" fullWidth disabled={!track}>{translate("+ Thêm lời (.lrc/.txt)")}<input hidden type="file" accept=".lrc,.txt,text/plain" onChange={addLyrics} />
          </Button>
          <Button variant="outlined" color="secondary" fullWidth onClick={loadDemoTracks}>
            {translate("Nạp kho nhạc mẫu")}
          </Button>
        </Stack>

        {translate(musicMessage && <Alert severity="info" sx={{ mt: 1.5 }} onClose={() => setMusicMessage('')}>{translate(musicMessage)}</Alert>)}

        <Divider sx={{ my: 2 }} />

        <Typography variant="subtitle2" sx={{ mb: 1 }}>{translate("Lời bài hát")}</Typography>
        <Box className="lyrics-window">
          {translate(!track && <Typography color="text.secondary" variant="body2">{translate("Chọn một bài hát. Sau đó có thể thêm file .LRC để lời chạy theo thời gian hoặc .TXT để hiện lời tĩnh.")}</Typography>)}

          {translate(track && !syncedLyrics.length && !plainLyrics && <Typography color="text.secondary" variant="body2">{translate("Bài này chưa có lời. Nhấn “Thêm lời” và chọn file .LRC/.TXT tương ứng.")}</Typography>)}

          {translate(!!syncedLyrics.length && syncedLyrics.map((line, index) => <Typography ref={node => {
            lyricRefs.current[index] = node;
          }} key={`${line.time}-${index}`} className={`lyric-line ${index === activeLyricIndex ? 'active' : ''}`} onClick={() => {
            if (audioRef.current) {
              audioRef.current.currentTime = line.time;
              setCurrentTime(line.time);
            }
          }}>
              {line.text}
            </Typography>))}

          {translate(!!plainLyrics && <Typography component="div" className="plain-lyrics">{translate(plainLyrics)}</Typography>)}
        </Box>

        {translate(!!tracks.length && <>
            <Divider sx={{ my: 2 }} />
            <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1} sx={{ mb: 1 }}>
              <Typography variant="subtitle2">{translate("Danh sách phát (")}{translate(tracks.length)})</Typography>
              <Button size="small" color="inherit" onClick={clearPlaylist}>{translate("Xóa playlist")}</Button>
            </Stack>
            <Box className="playlist-list">
              {translate(tracks.map((item, index) => <Box className="playlist-row" key={item.id}>
                  <Button className={`playlist-item ${index === trackIndex ? 'active' : ''}`} onClick={() => {
                    if (index === trackIndex) setIsPlaying(value => !value);
                    else {
                      setTrackIndex(index);
                      setIsPlaying(true);
                    }
                  }}>
                    <span className="playlist-number">{translate(index === trackIndex && isPlaying ? '♪' : index + 1)}</span>
                    <span className="playlist-text">
                      <strong>{translate(item.title)}</strong>
                      <small>{translate(item.artist)}</small>
                    </span>
                  </Button>
                  <IconButton size="small" aria-label={translate(`Xóa ${item.title}`)} onClick={() => removeTrack(index)}>×</IconButton>
                </Box>))}
            </Box>
          </>)}
      </CardContent>
    </Card>;
}
