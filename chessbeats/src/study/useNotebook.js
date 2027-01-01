import { recordDay, saveActivity } from './activity.js'
import { useEffect, useRef, useState } from 'react'
import { addCards, bookKey, day, positionId, readBook, schedule } from './notebook.js'

const unavailable = 'Không thể lưu Sổ ôn. Kiểm tra dung lượng và quyền lưu dữ liệu của trình duyệt.'
function snapshot(key, previous) {
  const raw = localStorage.getItem(key)
  if (previous?.key === key && previous.raw === raw) return previous
  return { key, raw, cards: readBook(raw) }
}
// The owning page is keyed by account. Check storage again before writing,
// so that a different tab's edits aren't replaced by an older rendered list.
export function useNotebook(userId) {
  const key = bookKey(userId)
  const [today, setToday] = useState(day)
  const [warning, setWarning] = useState('')
  const [book, setBook] = useState(() => {
    try {
      return snapshot(key)
    } catch {
      return { key, cards: [], unavailable: true }
    }
  })
  const current = useRef(book)
  useEffect(() => {
    function refresh(e) {
      setToday(day())
      if (e?.key && e.key !== key) return
      try {
        current.current = snapshot(key, current.current)
        setBook(current.current)
        setWarning('')
      } catch {
        setWarning(unavailable)
      }
    }
    window.addEventListener('storage', refresh)
    window.addEventListener('focus', refresh)
    const timer = setInterval(() => setToday(day()), 60000)
    return () => {
      clearInterval(timer)
      window.removeEventListener('storage', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [key])
  function write(edit) {
    try {
      const latest = snapshot(key, current.current)
      const cards = edit(latest.cards)
      const raw = JSON.stringify(cards)
      localStorage.setItem(key, raw)
      current.current = { key, cards, raw }
      setBook(current.current)
      setToday(day())
      setWarning('')
      return { ok: true, count: cards.length - latest.cards.length }
    } catch (e) {
      setWarning(e.message?.startsWith('Sổ chứa') ? e.message : unavailable)
      return { ok: false }
    }
  }
  function record(card, clean) {
    const id = positionId(card.fen)
    const result = write((list) =>
      list.map((c) => (positionId(c.fen) === id ? schedule(c, clean, day()) : c)),
    )
    if (clean && result.ok) saveActivity(userId, (prev) => recordDay(prev, 'review'))
    return result
  }
  return {
    cards: book.cards,
    today,
    warning: warning || (book.unavailable ? unavailable : ''),
    record,
    add: (items) => write((list) => addCards(list, items, day())),
    remove: (card) => write((list) => list.filter((c) => positionId(c.fen) !== positionId(card.fen))),
  }
}
