import { ChessPiece } from './ClassicPieces.jsx'
const paths = {
 book:'M2 4q4-2 9 1v15q-5-3-9-1Zm20 0q-4-2-9 1v15q5-3 9-1Z',
 chart:'M2 3h2v16h18v2H2Zm3 11 5-6 4 3 4-5h-3V4h7v7h-2V7l-6 7-4-3-4 5Z',
 more:'M5 10a2 2 0 1 1 0 4 2 2 0 1 1 0-4Zm7 0a2 2 0 1 1 0 4 2 2 0 1 1 0-4Zm7 0a2 2 0 1 1 0 4 2 2 0 1 1 0-4Z',
 '⌂':'M3 11 12 3l9 8v10h-6v-7H9v7H3Z',
 '⚡':'m13 2-9 12h7l-1 8 10-13h-7Z',
 '♪':'M10 4v12a3 3 0 1 1-2-3V5l12-3v12a3 3 0 1 1-2-3V5Z',
 '⇄':'M3 7h15l-4-4 3-1 6 7-6 6-3-1 4-4H3Zm18 10H6l4-4-3-1-6 7 6 4 3-1-4-3h15Z',
 '▥':'M3 13h4v8H3Zm7-6h4v14h-4Zm7-5h4v19h-4Z',
 '↺':'M5 5 2 2v9h9L7 7a7 7 0 1 1-1 9l-3 1A10 10 0 1 0 5 5Zm6 2h3v6l4 2-2 2-5-3Z',
 '⚙':'m9 2 6 0 1 4 3 1 3 4-3 3 0 4-4 1-3 3-3-3-4-1 0-4-3-3 3-4 3-1Zm3 6a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
 '↪':'M3 3h9v3H6v12h6v3H3Zm11 3 7 6-7 6v-4H8v-4h6Z',
 '⇥':'M18 3h3v18h-3ZM9 5l7 7-7 7v-5H2v-4h7Z',
 '☀':'M10 1h4v4h-4Zm0 18h4v4h-4ZM1 10h4v4H1Zm18 0h4v4h-4ZM4 3l3 3-2 2-3-3Zm13 14 3 3 2-2-3-3ZM3 20l3-3 2 2-3 3ZM17 6l3-3 2 2-3 3ZM12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z',
 '☾':'M16 2A10 10 0 1 0 22 16 9 9 0 0 1 16 2Z',
 '◀':'M18 3 2 12l16 9Z',
 '▶':'M6 3v18l16-9Z',
 '⏸':'M5 3h5v18H5Zm9 0h5v18h-5Z',
 '⏮':'M3 3h3v18H3Zm18 0L7 12l14 9Z',
 '⏭':'M18 3h3v18h-3ZM3 3v18l14-9Z',
 '🔊':'M3 9h4l5-4v14l-5-4H3V9Zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4Zm-2.5-8.5v2.1a7 7 0 0 1 0 12.8v2.1a9 9 0 0 0 0-17Z',
 '🔇':'M3 9h4l5-4v14l-5-4H3V9Zm13.6 3 2.7 2.7-1.4 1.4L15.2 13.4l-2.7 2.7-1.4-1.4 2.7-2.7-2.7-2.7 1.4-1.4 2.7 2.7 2.7-2.7 1.4 1.4-2.7 2.7Z',
 '💡':'M12 2a7 7 0 0 0-4 12.7V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.3A7 7 0 0 0 12 2Zm-3 18h6v2H9v-2Z',
 '🤖':'M11 2h2v3h5a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5V2Zm-2 8a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm6 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm-6 5h6v2H9v-2Z'
}
export default function UiIcon({name,size=24}) {
 if(name==='♙'||name==='pawn') return <ChessPiece size={size} />
 return <svg className="ui-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={paths[name] || paths['⚙']} fill="currentColor" fillRule="evenodd" stroke="currentColor" strokeWidth=".3" strokeLinejoin="round"/></svg>
}
