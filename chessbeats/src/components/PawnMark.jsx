import { ChessPiece } from './ClassicPieces.jsx'
export default function PawnMark({size=28,className='',title='ChessBeats pawn'}) {
 return <ChessPiece code="wP" size={size} className={`piece-inline ${className}`} role="img" aria-label={title}/>
}
