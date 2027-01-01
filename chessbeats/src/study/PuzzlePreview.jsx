import { memo } from 'react'
import { classicPieces } from '../components/ClassicPieces.jsx'
import { useBoardLook } from '../components/BoardLooks.jsx'

// Share the twelve drawings across the list, without mounting thirty draggable boards.
export const PreviewPieces = memo(function PreviewPieces() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        {Object.entries(classicPieces).map(([code, Piece]) => (
          <symbol id={'cb-preview-' + code} key={code} viewBox="0 0 100 100">
            <Piece />
          </symbol>
        ))}
      </defs>
    </svg>
  )
})

const PuzzlePreview = memo(function PuzzlePreview({ fen }) {
  const { theme, tone } = useBoardLook()
  const [position, turn] = fen.split(' ')
  const squares = Array.from(
    position.replaceAll('/', '').replace(/[1-8]/g, (digit) => ' '.repeat(Number(digit))),
  )
  if (turn === 'b') squares.reverse()
  return (
    <svg
      className="puzzle-preview"
      data-pieces={tone}
      viewBox="0 0 800 800"
      aria-hidden="true"
      style={{
        background:
          'conic-gradient(' +
          theme.dark +
          ' 25%,' +
          theme.light +
          ' 0 50%,' +
          theme.dark +
          ' 0 75%,' +
          theme.light +
          ' 0) 0 0/25% 25%',
      }}
    >
      {squares.map((ch, i) => {
        if (ch === ' ') return null
        const name = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase()
        return (
          <use
            key={i}
            href={'#cb-preview-' + name}
            x={100 * (i % 8)}
            y={100 * Math.floor(i / 8)}
            width={100}
            height={100}
          />
        )
      })}
    </svg>
  )
})
export default PuzzlePreview
