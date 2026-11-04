import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { emitAck, useSession } from '../context/SessionContext.jsx'

// Single source of truth for one room on the client. The server owns the state;
// this hook mirrors it and exposes "intent" functions (move, chat, music...).
export default function useRoom(roomId, chatVisible = false) {
  const { socket, status, user } = useSession()
  const visibleRef = useRef(chatVisible)
  visibleRef.current = chatVisible
  const [unread, setUnread] = useState(0)
  useEffect(() => {
    const markRead=()=>{if(visibleRef.current && document.visibilityState==='visible') setUnread(0)}
    markRead(); document.addEventListener('visibilitychange',markRead)
    return ()=>document.removeEventListener('visibilitychange',markRead)
  }, [chatVisible])
  const [room, setRoom] = useState(null)
  const [gameOverEvent, setGameOverEvent] = useState(null)
  const [you, setYou] = useState(null)
  const [error, setError] = useState('')
  const [typing, setTyping] = useState({})
  const [reactions, setReactions] = useState([])
  const typingTimers = useRef({})
  const lastTypingSent = useRef(0)

  useEffect(() => {
    if (!socket) return undefined
    let cancelled = false
    const reactionTimers = new Set()

    const join = async () => {
      const res = await emitAck(socket, 'room:join', { roomId })
      if (cancelled) return
      if (!res.ok) { setError(res.error); return }
      setError('')
      setYou(res.you)
      setRoom(res.state)
      setGameOverEvent(res.state.status === 'finished' ? res.state.result : null)
    }

    const patch = (fn) => setRoom((cur) => (cur ? fn(cur) : cur))

    const handlers = {
      'room:state': (state) => { setRoom(state); setGameOverEvent(state.status === 'finished' ? state.result : null); setYou((y) => (y ? { ...y, role: roleIn(state, user?.id) } : y)) },
      'room:presence': ({ members, seats, status: st, recovering, recoveryDeadline }) => {
        patch((cur) => ({ ...cur, members, seats, recovering, recoveryDeadline, status: cur.status === 'waiting' || cur.status === 'ready' ? st : cur.status }))
        setYou((y) => (y ? { ...y, role: members.find((m) => m.id === user?.id)?.role || y.role } : y))
      },
      'game:move': (m) => patch((cur) => ({
        ...cur,
        moves: [...cur.moves.slice(0, m.ply - 1), m.san],
        fen: m.fen, turn: m.turn, inCheck: m.inCheck, clock: m.clock, status: m.status,
        lastMove: { from: m.from, to: m.to }, drawOffer: null,
      })),
      'game:over': (event) => { setGameOverEvent(event); patch((cur) => ({ ...cur, status: 'finished', result: event.result, clock: event.clock, drawOffer: null })) },
      'game:draw-offer': ({ by }) => patch((cur) => ({ ...cur, drawOffer: by })),
      'game:rematch-votes': ({ votes }) => patch((cur) => ({ ...cur, rematchVotes: votes })),
      'chat:message': (msg) => {
        if(!msg.system && msg.userId!==user?.id && (!visibleRef.current || document.visibilityState!=='visible')) setUnread(n=>n+1)
        patch((cur) => ({ ...cur, chat: cur.chat.some(m=>m.id===msg.id) ? cur.chat : [...cur.chat, msg].slice(-200) }))
      },
      'chat:typing': ({ userId, name }) => {
        setTyping((t) => ({ ...t, [userId]: name }))
        clearTimeout(typingTimers.current[userId])
        typingTimers.current[userId] = setTimeout(() => setTyping((t) => { const n = { ...t }; delete n[userId]; return n }), 2500)
      },
      'music:state': (music) => patch((cur) => ({ ...cur, music })),
      'room:react': (r) => {
        const item = { ...r, x: 8 + Math.random() * 78 }
        setReactions((list) => [...list.slice(-12), item])
        const timer = setTimeout(() => {
          reactionTimers.delete(timer)
          setReactions(list => list.filter(x => x.id !== item.id))
        }, 2800)
        reactionTimers.add(timer)
      },
    }
    Object.entries(handlers).forEach(([ev, fn]) => socket.on(ev, fn))
    socket.on('connect', join) // re-join automatically after a network drop
    if (socket.connected) join()

    return () => {
      cancelled = true
      Object.values(typingTimers.current).forEach(clearTimeout)
      typingTimers.current = {}
      reactionTimers.forEach(clearTimeout)
      Object.entries(handlers).forEach(([ev, fn]) => socket.off(ev, fn))
      socket.off('connect', join)
      if (socket.connected) socket.emit('room:leave', {}, () => {})
    }
  }, [socket, roomId, user?.id])

  const send = useCallback((event, payload) => emitAck(socket, event, payload), [socket])

  const actions = useMemo(() => ({
    move: (from, to, promotion) => send('game:move', { from, to, promotion }),
    resign: () => send('game:resign'),
    offerDraw: () => send('game:draw-offer'),
    respondDraw: (accept) => send('game:draw-respond', { accept }),
    rematch: () => send('game:rematch'),
    chat: (text) => send('chat:send', { text }),
    react: (emoji) => send('room:react', { emoji }),
    typing: () => {
      const now = Date.now()
      if (now - lastTypingSent.current > 1500) { lastTypingSent.current = now; socket?.emit('chat:typing', {}) }
    },
    music: {
      addLibrary: (trackId) => send('music:add-library', { trackId }),
      play: () => send('music:play'),
      pause: () => send('music:pause'),
      seek: (position) => send('music:seek', { position }),
      select: (trackId) => send('music:select', { trackId }),
      step: (direction) => send('music:step', { direction }),
      ended: (trackId, version) => send('music:ended', { trackId, version }),
      remove: (trackId) => send('music:remove', { trackId }),
    },
  }), [send, socket])

  return { room, you, error, typing, reactions, unread, gameOverEvent, connected: status === 'online', actions }
}

function roleIn(state, userId) {
  if (state.seats.w?.id === userId) return 'w'
  if (state.seats.b?.id === userId) return 'b'
  return 'spectator'
}
