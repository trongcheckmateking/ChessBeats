import { useBoardLook } from './BoardLooks.jsx'
import { memo, useLayoutEffect, useMemo, useRef } from 'react'
import { Chessboard } from 'react-chessboard'

import MoveQualityBadge from './MoveQualityBadge.jsx'

const BoardView = memo(Chessboard)

// Giữ cấu hình bàn cờ ổn định; callback vẫn đọc quyền đi quân mới nhất.
export default function SmoothChessboard({ options, reviewMove }) {
  const latest = useRef(options)
  useLayoutEffect(() => {
    latest.current = options
  })
  const handlers = useMemo(
    () => ({
      onPieceDrop: (event) => latest.current.onPieceDrop?.(event) ?? false,
      onSquareClick: (event) => latest.current.onSquareClick?.(event),
      canDragPiece: (event) => latest.current.canDragPiece?.(event) ?? true,
    }),
    [],
  )
  const { pieces, position, boardOrientation, squareStyles, notation } = options
  const {
    theme: { dark, light },
    tone,
  } = useBoardLook()
  const stableOptions = useMemo(
    () => ({
      pieces,
      position,
      boardOrientation,
      squareStyles,
      ...handlers,
      ...notation,
      animationDurationInMs:
        typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
          ? 0
          : 140,
      dragActivationDistance: 3,
      allowAutoScroll: false,
      darkSquareStyle: { backgroundColor: dark },
      lightSquareStyle: { backgroundColor: light },
      boardStyle: { borderRadius: '8px', overflow: 'hidden' },
      dropSquareStyle: { boxShadow: 'inset 0 0 1px 5px rgba(40,90,35,.7)' },
    }),
    [pieces, position, boardOrientation, squareStyles, handlers, notation, dark, light],
  )
  return (
    <div className="annotated-board" data-pieces={tone}>
      <BoardView options={stableOptions} />
      <MoveQualityBadge move={reviewMove} fen={position} orientation={boardOrientation} />
    </div>
  )
}
