import { useId } from 'react'

// Original, rounded SVG silhouettes. The shapes follow classic Staunton
// proportions while using ChessBeats' own paths, colours and detailing.
const pieceShapes = {
 P: <><path d="M41 39c0 8-2 14-8 20-7 7-12 14-12 21 0 4 3 7 8 7h42c5 0 8-3 8-7 0-7-5-14-12-21-6-6-8-12-8-20-5 4-13 4-18 0Z"/><circle cx="50" cy="23" r="12.5"/><path d="M26 77c11 6 37 6 48 0 3 2 5 5 5 8 0 4-3 6-7 6H28c-4 0-7-2-7-6 0-3 2-6 5-8Z"/><path d="M19 88c16 5 46 5 62 0 3 1 5 3 5 5 0 3-3 5-7 5H21c-4 0-7-2-7-5 0-2 2-4 5-5Z"/></>,
 R: <><path d="M30 29h40l-3 48H33Z"/><path className="piece-detail" d="M31 41h38M32 53h36M33 65h34M45 30v11m12 0v12M44 53v12m13 0v11"/><path d="M22 12h12v9h10v-9h12v9h10v-9h12l-2 19H24Z"/><path d="M28 73h44v7H28Z"/><path d="M22 80h56l3 8H19Z"/></>,
 N: <><path d="M29 86c0-17 10-28 24-39-11 5-16-4-25 5l-9-7 1-15 16-10 18-8 6-10 5 16c18 12 20 38 16 68Z"/><path className="piece-detail" d="M66 28c10 15 5 39 2 53M23 39l10-3M38 53c9 1 19-3 25-14"/><path d="m37 25 7-3-3 6Z" fill="currentColor" stroke="none"/></>,
 B: <><path d="M43 59c0 15-7 19-21 19-9 0-14 5-14 10h28c7 0 12-4 14-9 2 5 7 9 14 9h28c0-5-5-10-14-10-14 0-21-4-21-19Z"/><path d="M50 15C27 27 19 41 25 52c5 9 15 12 25 12s20-3 25-12c6-11-2-25-25-37Z"/><circle cx="50" cy="10" r="5"/><path d="M47 32h6v6h6v6h-6v8h-6v-8h-6v-6h6Z"/><path d="M35 63h30l3 9H32Z"/></>,
 Q: <><path d="m12 36 22 13-1-35 17 32 17-32-1 35 22-13-13 47H25Z"/><circle cx="12" cy="34" r="5"/><circle cx="33" cy="12" r="5"/><circle cx="67" cy="12" r="5"/><circle cx="88" cy="34" r="5"/><path d="M27 72q23-11 46 0l5 17q-28-9-56 0Z"/><path d="m42 80 8-5 8 5-8 5Z"/></>,
 K: <><path d="M46 8h8v8h7v7h-7v12h-8V23h-7v-7h7Z"/><path d="M40 35q10-10 20 0l-10 27Z"/><path d="M50 73C40 59 20 56 18 41c-3-22 19-29 28-11l4 11 4-11c9-18 31-11 28 11-2 15-22 18-32 32Z"/><path d="M27 72q23-12 46 0l4 17q-27-8-54 0Z"/><path d="m42 80 8-5 8 5-8 5Z"/></>
}

export const classicPieces = Object.fromEntries(
  ['w', 'b'].flatMap(color => Object.keys(pieceShapes).map(type => [
    `${color}${type}`,
    (props = {}) => {
      const id = useId().replace(/:/g, '')
      const light = color === 'w'
      return <svg viewBox="0 0 100 100" width="100%" height="100%" style={props.svgStyle} aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={`piece-fill-${id}`} x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stopColor={light ? '#ffffff' : '#555959'} />
            <stop offset="100%" stopColor={light ? '#b9c4c9' : '#101414'} />
          </linearGradient>

        </defs>
        <g data-side={color} className="chess-piece-art" fill={`url(#piece-fill-${id})`} stroke={light ? '#303b40' : '#0b1012'} color={light ? '#303b40' : '#818989'} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
          {pieceShapes[type]}
        </g>
      </svg>
    }
  ]))
)

export function ChessPiece({ code = 'wP', size = 28, ...props }) {
 const Piece = classicPieces[code] || classicPieces.wP
 return <span className="piece-inline" style={{width:size,height:size,display:'inline-flex',verticalAlign:'middle',flexShrink:0}} {...props}><Piece /></span>
}
