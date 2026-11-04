import { t as translate } from "../i18n/locale.js";
import { useCallback, useEffect, useState, useRef } from 'react';
import { useSession } from '../context/SessionContext.jsx';
import { HISTORY_UPDATED_EVENT, readHistory } from '../utils/storage.js';
import { normalizeStoredGame } from '../utils/gameHistory.js';
export default function useAccountHistory() {
  const {
    token,
    user
  } = useSession();
  const [state, setState] = useState({
    owner: null,
    games: [],
    error: ''
  });
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    const local = readHistory().map(normalizeStoredGame);
    if (!user?.username || !token) {
      setState({
        owner: user?.id || null,
        games: local,
        error: ''
      });
      return;
    }
    try {
      const r = await fetch('/api/history', {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      if (!r.ok) throw new Error(translate('Không tải được lịch sử tài khoản. Đang hiển thị bản lưu trên máy.'));
      const server = (await r.json()).map(normalizeStoredGame);
      const merged = new Map(local.map(g => [g.id, g]));
      server.forEach(g => merged.set(g.id, g));
      if (request !== sequence.current) return;
      setState({
        owner: user.id,
        games: [...merged.values()].sort((a, b) => new Date(b.date) - new Date(a.date)),
        error: ''
      });
    } catch (e) {
      if (request !== sequence.current) return;
      setState({
        owner: user.id,
        games: local,
        error: e.message
      });
    }
  }, [token, user?.id, user?.username]);
  useEffect(() => {
    let active = true;
    const run = () => active && refresh();
    run();
    window.addEventListener(HISTORY_UPDATED_EVENT, run);
    window.addEventListener('storage', run);
    return () => {
      active = false;
      window.removeEventListener(HISTORY_UPDATED_EVENT, run);
      window.removeEventListener('storage', run);
    };
  }, [refresh]);
  const remove = async id => {
    if (user?.username && token) {
      const r = await fetch(id ? `/api/history/${encodeURIComponent(id)}` : '/api/history', {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      if (!r.ok) throw new Error(translate('Chưa xóa được lịch sử trên máy chủ. Hãy thử lại.'));
    }
  };
  return {
    games: state.owner === (user?.id || null) ? state.games : [],
    error: state.owner === (user?.id || null) ? state.error : '',
    refresh,
    remove,
    setGames: games => setState(s => ({
      ...s,
      games
    }))
  };
}
