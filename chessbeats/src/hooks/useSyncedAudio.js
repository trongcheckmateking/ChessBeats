import { t as translate } from "../i18n/locale.js";
import { useCallback, useEffect, useRef, useState } from 'react';

// Keeps a local <audio> element in sync with the room's shared playback state.
// The server stores {position, playing, updatedAt}; every client derives the *same* playhead:
//   target = position + (serverNow - updatedAt) / 1000      (while playing)
export default function useSyncedAudio({
  roomId,
  music,
  serverNow,
  onEnded,
  enabled = true
}) {
  const audioRef = useRef(null);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const musicRef = useRef(music);
  musicRef.current = music;
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [blocked, setBlocked] = useState(false); // browsers block autoplay until a user gesture
  const [audioError, setAudioError] = useState('');
  const [driftMs, setDriftMs] = useState(null);
  const [volume, setVolumeState] = useState(() => Number(localStorage.getItem('chessbeats_volume') ?? 0.8));
  const [muted, setMuted] = useState(false);
  const analyserRef = useRef(null);

  // Web Audio analyser for the visualizer. Created on the first user gesture so that the
  // AudioContext is allowed to run (and the element keeps playing normally before that).
  useEffect(() => {
    const init = () => {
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
      } catch {/* visualizer is optional */}
    };
    window.addEventListener('pointerdown', init, {
      once: true
    });
    window.addEventListener('keydown', init, {
      once: true
    });
    return () => {
      window.removeEventListener('pointerdown', init);
      window.removeEventListener('keydown', init);
    };
  }, []);
  const trackId = music?.currentId || null;
  const target = useCallback(() => {
    const m = musicRef.current;
    if (!m) return 0;
    return m.playing ? m.position + (serverNow() - m.updatedAt) / 1000 : m.position;
  }, [serverNow]);
  const apply = useCallback((hard = false) => {
    const audio = audioRef.current;
    const m = musicRef.current;
    if (!audio || !m?.currentId) return;
    if (!enabledRef.current) {
      audio.pause();
      return;
    }
    const want = target();
    const drift = Math.abs(audio.currentTime - want);
    if (audio.readyState >= 1 && (hard || drift > 0.6)) {
      audio.currentTime = Math.max(0, Math.min(want, Number.isFinite(audio.duration) ? audio.duration : want));
    }
    if (m.playing && audio.paused) {
      audio.play().then(() => {
        setBlocked(false);
        setAudioError('');
      }).catch(err => {
        if (err?.name === 'NotAllowedError') setBlocked(true);else if (err?.name !== 'AbortError') setAudioError(translate('Không phát được âm thanh. Hãy thử bài khác hoặc bật âm thanh lại.'));
      });
    } else if (!m.playing && !audio.paused) {
      audio.pause();
    }
  }, [target]);

  // Track changed -> load the new source.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!trackId) {
      audio.removeAttribute('src');
      audio.load();
      setCurrentTime(0);
      setDuration(0);
      return;
    }
    setAudioError('');
    audio.src = `/media/${roomId}/${trackId}`;
    setDriftMs(null);
    setCurrentTime(0);
    setDuration(0);
  }, [roomId, trackId]);

  // Any new server state (play / pause / seek / select) -> re-sync immediately.
  useEffect(() => {
    apply(true);
  }, [music?.version, music?.playing, music?.position, music?.updatedAt, trackId, enabled, apply]);

  // Periodic drift correction while playing.
  useEffect(() => {
    const timer = setInterval(() => {
      if (musicRef.current?.playing) apply(false);
    }, 2000);
    return () => clearInterval(timer);
  }, [apply]);
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume;
    audio.muted = muted;
  }, [volume, muted]);
  const handlers = {
    onError: () => setAudioError(translate('Không tải được bài hát. Hãy kiểm tra kết nối hoặc chọn bài khác.')),
    onTimeUpdate: e => {
      const el = e.currentTarget;
      setCurrentTime(el.currentTime);
      const want = Math.max(0, Math.min(target(), Number.isFinite(el.duration) ? el.duration : target()));
      setDriftMs(el.readyState >= 1 ? Math.round((el.currentTime - want) * 1000) : null);
    },
    onLoadedMetadata: e => {
      setDuration(e.currentTarget.duration || 0);
      apply(true);
    },
    onCanPlay: () => apply(false),
    onEnded: () => {
      const m = musicRef.current;
      if (enabledRef.current && m?.currentId) onEnded?.(m.currentId, m.version);
    }
  };
  const enable = useCallback(() => {
    setBlocked(false);
    apply(true);
  }, [apply]);
  const setVolume = v => {
    setVolumeState(v);
    localStorage.setItem('chessbeats_volume', String(v));
  };
  return {
    audioRef,
    analyserRef,
    handlers,
    currentTime,
    duration,
    blocked,
    audioError,
    driftMs,
    enable,
    volume,
    setVolume,
    muted,
    setMuted
  };
}
