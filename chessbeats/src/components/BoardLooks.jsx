import { createContext, useContext, useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogTitle, IconButton } from '@mui/material'
import { BOARD_THEMES, readBoardTheme, writeBoardTheme } from '../utils/openings.js'
import { useLanguage } from '../i18n/locale.js'
import { ChessPiece } from './ClassicPieces.jsx'
import ActionIcon from './ActionIcon.jsx'
import './board-looks.css'

const localKey = 'chessbeats-board-pieces'
const tones = ['classic', 'ink', 'amber']
const names = {
  classic: 'Xanh lá',
  wood: 'Gỗ ấm',
  ocean: 'Biển xanh',
  plum: 'Tím nhạt',
  mint: 'Ngọc bích',
  slate: 'Đá xám',
}
const Context = createContext({ theme: BOARD_THEMES.classic, tone: 'classic', show: () => {} })
export const useBoardLook = () => useContext(Context)
function storedPieces() {
  try {
    const key = localStorage.getItem(localKey)
    if (tones.includes(key)) return key
  } catch {}
  return 'classic'
}
export function BoardLooks({ children }) {
  const [id, setId] = useState(readBoardTheme)
  const [tone, setTone] = useState(storedPieces)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState(false)
  const en = useLanguage() === 'en'
  const theme = BOARD_THEMES[id]
  useEffect(() => {
    function sync(e) {
      if (e.key === 'chessbeats-board-theme' || !e.key) setId(readBoardTheme())
      if (e.key === localKey || !e.key) setTone(storedPieces())
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  function change(next, skin) {
    setId(next)
    setTone(skin)
    const ok = writeBoardTheme(next)
    try {
      localStorage.setItem(localKey, skin)
      setError(!ok)
    } catch {
      setError(true)
    }
  }
  return (
    <Context.Provider value={{ theme, tone, show: () => setOpen(true) }}>
      {children}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        fullWidth
        maxWidth="xs"
        aria-labelledby="cb-board-options"
        className="board-looks-dialog"
      >
        <DialogTitle
          component="div"
          id="cb-board-options"
          sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', pb: 1 }}
        >
          {en ? 'Board & pieces' : 'Bàn cờ và quân cờ'}
          <IconButton aria-label={en ? 'Close' : 'Đóng'} onClick={() => setOpen(false)}>
            <ActionIcon name="close" />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          <div className="look-preview" data-pieces={tone} aria-hidden="true">
            {['bR', 'bN', 'bB', 'bQ', 'bK', 'bP', 'wP', 'wK', 'wQ', 'wB', 'wN', 'wR'].map((code, i) => (
              <span
                key={code}
                style={{ backgroundColor: (i + Math.floor(i / 6)) % 2 ? theme.dark : theme.light }}
              >
                <ChessPiece code={code} size="95%" />
              </span>
            ))}
          </div>
          <h3>{en ? 'Board colour' : 'Màu bàn cờ'}</h3>
          <div className="look-options">
            {Object.values(BOARD_THEMES).map((t) => (
              <button key={t.id} onClick={() => change(t.id, tone)} aria-pressed={t.id === id}>
                <i style={{ background: 'linear-gradient(135deg,' + t.light + ' 50%,' + t.dark + ' 50%)' }} />
                {en ? t.label : names[t.id]}
              </button>
            ))}
          </div>
          <h3>{en ? 'Pieces' : 'Màu quân'}</h3>
          <div className="look-options">
            {tones.map((v, i) => (
              <button key={v} onClick={() => change(id, v)} data-pieces={v} aria-pressed={v === tone}>
                <ChessPiece code="wN" size={32} />
                {(en ? ['Classic', 'Ink', 'Amber'] : ['Cổ điển', 'Tương phản', 'Hổ phách'])[i]}
              </button>
            ))}
          </div>
          <p role="status">
            {error
              ? en
                ? 'Only for this visit. Storage is unavailable.'
                : 'Trình duyệt không cho lưu. Chỉ áp dụng trong lần mở này.'
              : en
                ? 'Applied to play, lessons, replay and analysis.'
                : 'Áp dụng khi chơi, học, xem lại và phân tích.'}
          </p>
        </DialogContent>
      </Dialog>
    </Context.Provider>
  )
}
export function PaletteButton() {
  const { show } = useBoardLook()
  const en = useLanguage() === 'en'
  const label = en ? 'Customize board' : 'Tùy chỉnh bàn cờ'
  return (
    <button aria-label={label} title={label} type="button" className="look-open" onClick={show}>
      <ActionIcon name="palette" size={21} />
    </button>
  )
}
