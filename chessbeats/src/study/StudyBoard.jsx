import { useState, useMemo } from 'react'
import { useTheme } from '@mui/material/styles'
import { Chess } from 'chess.js'
import SmoothChessboard from '../components/SmoothChessboard.jsx'
import { ChessPiece, classicPieces } from '../components/ClassicPieces.jsx'
import { useLanguage } from '../i18n/locale.js'
import './study.css'

const coordinate = { fontSize: 'clamp(9px, 2.7cqw, 14px)', fontWeight: 740, lineHeight: 1 }
const notation = {
  darkSquareNotationStyle: { color: '#fffde9', textShadow: '0 1px 2px #31532a' },
  lightSquareNotationStyle: { color: '#47662b', textShadow: '0 1px 1px #fffef0' },
  alphaNotationStyle: { ...coordinate, bottom: 1, right: 2 },
  numericNotationStyle: { ...coordinate, top: 2, left: 2 },
}
export function StudyLayout({ children }) {
  const mode = useTheme().palette.mode
  const en = useLanguage() === 'en'
  return (
    <section className={'cb-study cb-' + mode} lang="vi">
      {en && <small lang="en">Lessons and move explanations are in Vietnamese.</small>}
      {children}
    </section>
  )
}

function center(square, flipped) {
  const x = square.charCodeAt(0) - 97,
    y = 8 - Number(square[1])
  return [flipped ? 7 - x : x, flipped ? 7 - y : y].map((v) => 100 * v + 50)
}

function Mark({ tag, flipped }) {
  if (tag.includes('-'))
    return (
      <polygon
        points={tag
          .split('-')
          .map((sq) => center(sq, flipped).join(','))
          .join(' ')}
        fill="#ffa52142"
        stroke="#ffae25"
        strokeWidth="8"
      />
    )
  const [x, y] = center(tag.slice(0, 2), flipped)
  if (tag.length === 2) return <circle cx={x} cy={y} r="42" fill="none" stroke="#ffb129" strokeWidth="9" />
  const [u, v] = center(tag.slice(2, 4), flipped)
  const len = Math.hypot(u - x, v - y),
    deg = (Math.atan2(v - y, u - x) * 180) / Math.PI
  return (
    <g transform={`translate(${x} ${y}) rotate(${deg})`}>
      <path
        d={`M12 -9 H ${len - 45} v-17 L ${len - 5} 0 L ${len - 45} 26 V9 H12 Z`}
        fill="#ffad21"
        stroke="#71410966"
        strokeWidth="2"
      />
    </g>
  )
}

// Quiz diagrams can show a single piece. Only interactive positions use the rules engine.
export default function StudyBoard({
  fen,
  flipped,
  last = '',
  marks = [],
  onMove,
  onPick,
  onIllegal,
  badge,
}) {
  const [selection, setSelection] = useState(null)
  const selected = selection?.fen === fen && onMove ? selection.from : ''
  const promote = selected && selection.to
  const playable = Boolean(onMove)
  const chess = useMemo(() => (playable ? new Chess(fen) : null), [fen, playable])
  const styles = useMemo(() => {
    const out = {}
    if (last) for (const s of [last.slice(0, 2), last.slice(2, 4)]) out[s] = { backgroundColor: '#dfda68' }
    if (selected) {
      out[selected] = { backgroundColor: '#ffc955' }
      for (const m of chess.moves({ square: selected, verbose: true }))
        out[m.to] = {
          backgroundImage: m.captured
            ? 'radial-gradient(circle,transparent 53%,#1b361f66 54%)'
            : 'radial-gradient(circle,#1b361f66 19%,transparent 21%)',
        }
    }
    return out
  }, [last, selected, chess])
  function play(from, to, promotion) {
    setSelection(null)
    if (!from || !to || !chess || from === to) return false
    const m = chess
      .moves({ square: from, verbose: true })
      .find((v) => v.to === to && (!promotion || v.promotion === promotion))
    if (!m) {
      onIllegal?.()
      return false
    }
    if (m.promotion && !promotion) {
      setSelection({ fen, from, to })
      return false
    }
    return onMove(m) !== false
  }
  function click(square) {
    if (onPick) return onPick(square)
    if (!chess) return
    if (selected === square) return setSelection(null)
    if (chess.get(square)?.color === chess.turn()) return setSelection({ fen, from: square })
    if (selected) play(selected, square)
  }
  const point = badge && last ? center(last.slice(2, 4), flipped) : null
  return (
    <div className="cb-board">
      <SmoothChessboard
        options={{
          notation,
          pieces: classicPieces,
          position: fen,
          squareStyles: styles,
          boardOrientation: flipped ? 'black' : 'white',
          darkSquareStyle: { backgroundColor: '#729451' },
          lightSquareStyle: { backgroundColor: '#f1efd5' },
          onSquareClick: ({ square }) => click(square),
          canDragPiece: ({ square }) => !!chess && chess.get(square)?.color === chess.turn(),
          onPieceDrop: ({ sourceSquare, targetSquare }) => play(sourceSquare, targetSquare),
        }}
      />
      <svg aria-hidden="true" className="cb-marks" viewBox="0 0 800 800">
        {marks.filter(Boolean).map((tag, i) => (
          <Mark key={tag + i} tag={tag} flipped={flipped} />
        ))}
      </svg>
      {point && (
        <strong
          className="cb-badge"
          aria-label={badge[0]}
          key={fen}
          style={{ left: (point[0] + 32) / 8 + '%', top: (point[1] - 32) / 8 + '%', background: badge[2] }}
        >
          {badge[1]}
        </strong>
      )}
      {promote && (
        <div className="cb-promote" role="group" aria-label="Chọn quân phong cấp">
          {['q', 'r', 'b', 'n'].map((code, i) => (
            <button
              key={code}
              aria-label={['Phong hậu', 'Phong xe', 'Phong tượng', 'Phong mã'][i]}
              onClick={() => play(selected, promote, code)}
            >
              <ChessPiece code={chess.turn() + code.toUpperCase()} size={42} />
            </button>
          ))}
          <button onClick={() => setSelection(null)}>Hủy</button>
        </div>
      )}
    </div>
  )
}
