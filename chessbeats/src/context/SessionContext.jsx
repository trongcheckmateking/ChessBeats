import { t as translate } from "../i18n/locale.js";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { apiLogin, loadSession, saveSession } from '../lib/api.js';
const SessionContext = createContext(null);
export const useSession = () => useContext(SessionContext);
const LOG_LIMIT = 150;
const HIDDEN_EVENTS = new Set(['time:sync', 'chat:typing', 'lab:echo']);
export function SessionProvider({
  children
}) {
  const [session, setSession] = useState(() => loadSession()); // { token, user }
  const [status, setStatus] = useState('offline'); // offline | connecting | online | error
  const [latency, setLatency] = useState(null);
  const [transport, setTransport] = useState(null);
  const [reconnectCount, setReconnectCount] = useState(0);
  const [socket, setSocket] = useState(null);
  const [log, setLog] = useState([]);
  const offsetRef = useRef(0); // serverTime - clientTime (ms)
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const pushLog = useCallback((dir, event, args) => {
    if (HIDDEN_EVENTS.has(event)) return;
    let size = 0;
    let preview = '';
    try {
      const json = JSON.stringify(args.length <= 1 ? args[0] : args);
      size = json ? new Blob([json]).size : 0;
      preview = json && json.length > 140 ? `${json.slice(0, 140)}…` : json || '';
    } catch {/* ignore */}
    setLog(current => [{
      id: `${Date.now()}-${Math.random()}`,
      ts: Date.now(),
      dir,
      event,
      size,
      preview
    }, ...current].slice(0, LOG_LIMIT));
  }, []);

  // Estimate the server clock offset (NTP-like: pick the sample with the smallest round trip).
  const syncClock = useCallback(async s => {
    let best = null;
    for (let i = 0; i < 4; i += 1) {
      const t0 = performance.now();
      const clientSend = Date.now();
      // eslint-disable-next-line no-await-in-loop
      const serverTime = await new Promise(resolve => {
        const timer = setTimeout(() => resolve(null), 2000);
        s.emit('time:sync', null, value => {
          clearTimeout(timer);
          resolve(value);
        });
      });
      if (serverTime == null) continue;
      const rtt = performance.now() - t0;
      if (!best || rtt < best.rtt) best = {
        rtt,
        offset: serverTime + rtt / 2 - (clientSend + rtt)
      };
    }
    if (best) {
      offsetRef.current = best.offset;
      setLatency(Math.round(best.rtt));
    }
  }, []);
  useEffect(() => {
    if (!session?.token) {
      setSocket(null);
      setStatus('offline');
      setTransport(null);
      setLatency(null);
      setReconnectCount(0);
      return undefined;
    }
    setStatus('connecting');
    setReconnectCount(0);
    let hasConnected = false;
    const s = io({
      auth: cb => cb({
        token: sessionRef.current?.token
      }),
      transports: ['websocket', 'polling']
    });
    setSocket(s);
    s.on('connect', () => {
      if (hasConnected) setReconnectCount(n => n + 1);
      hasConnected = true;
      setStatus('online');
      setTransport(s.io.engine.transport.name);
      s.io.engine.on('upgrade', next => setTransport(next.name));
      syncClock(s);
    });
    s.on('disconnect', reason => {
      setTransport(null);
      setLatency(null);
      if (reason === 'io server disconnect') {
        saveSession(null);
        setSession(null);
        setStatus('offline');
      } else setStatus('connecting');
    });
    s.on('connect_error', async err => {
      if (err.message === 'unauthorized') {
        saveSession(null);
        setSession(null);
        setStatus('offline');
      } else setStatus(err.message === 'too many tabs' ? 'error' : 'connecting');
    });
    s.onAny((event, ...args) => pushLog('in', event, args));
    s.onAnyOutgoing((event, ...args) => pushLog('out', event, args.filter(a => typeof a !== 'function')));
    const timer = setInterval(() => s.connected && syncClock(s), 10_000);
    return () => {
      clearInterval(timer);
      s.removeAllListeners();
      s.disconnect();
    };
    // Re-create the socket only when the identity (user id) changes, not for every token refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user?.id]);
  const login = useCallback(async credentials => {
    const next = await apiLogin(credentials);
    if (next.token) {
      saveSession(next);
      setSession(next);
    }
    return next;
  }, []);
  const completeLogin = useCallback(next => {
    saveSession(next);
    setSession(next);
    return next;
  }, []);
  useEffect(() => {
    window.dispatchEvent(new Event('chessbeats-history-updated'));
  }, [session?.user?.id]);
  const logout = useCallback(() => {
    saveSession(null);
    setSession(null);
  }, []);
  const serverNow = useCallback(() => Date.now() + offsetRef.current, []);
  const value = useMemo(() => ({
    user: session?.user || null,
    token: session?.token || null,
    socket,
    status,
    latency,
    transport,
    reconnectCount,
    log,
    clearLog: () => setLog([]),
    login,
    completeLogin,
    logout,
    serverNow
  }), [session, socket, status, latency, transport, reconnectCount, log, login, completeLogin, logout, serverNow]);
  return <SessionContext.Provider value={value}>{translate(children)}</SessionContext.Provider>;
}

// Promise wrapper around socket.emit with acknowledgement + timeout.
export function emitAck(socket, event, payload, timeoutMs = 5000) {
  return new Promise(resolve => {
    if (!socket?.connected) return resolve({
      ok: false,
      error: translate('Chưa kết nối với máy chủ.')
    });
    const timer = setTimeout(() => resolve({
      ok: false,
      error: translate('Máy chủ chưa xác nhận thao tác. Kiểm tra trạng thái trước khi thử lại.')
    }), timeoutMs);
    socket.emit(event, payload, res => {
      clearTimeout(timer);
      resolve(res || {
        ok: false,
        error: translate('Không có phản hồi từ máy chủ.')
      });
    });
  });
}
