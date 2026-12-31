import { memo } from 'react'
import { createPortal } from 'react-dom'
import { ChessPiece } from '../components/ClassicPieces.jsx'
import { sideOf, replayLine } from './notebook.js'

export const turnLabel = (c) => (sideOf(c) === 'w' ? 'Trắng đi' : 'Đen đi')
export const Diagram = memo(function Diagram({ card, coordinates = false }) {
  const cells = []
  for (const ch of card.fen.split(' ')[0].replaceAll('/', '')) {
    if (Number(ch)) cells.push(...Array(Number(ch)).fill(''))
    else cells.push((ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase())
  }
  const black = sideOf(card) === 'b'
  if (black) cells.reverse()
  return (
    <div className="cb-mini" aria-hidden="true">
      {cells.map((code, i) => (
        <div className={(i + Math.floor(i / 8)) % 2 ? 'cb-dark-square' : ''} key={i}>
          {code && <ChessPiece code={code} size="100%" />}
          {coordinates && i % 8 === 0 && <b>{black ? Math.floor(i / 8) + 1 : 8 - Math.floor(i / 8)}</b>}
          {coordinates && i >= 56 && <i>{'abcdefgh'[black ? 7 - (i % 8) : i % 8]}</i>}
        </div>
      ))}
    </div>
  )
})

export function Worksheet({ cards, title, answers }) {
  if (typeof document === 'undefined' || !cards.length) return null
  const sheets = Array.from({ length: Math.ceil(cards.length / 6) }, (_, i) => cards.slice(6 * i, 6 * i + 6))
  return createPortal(
    <div className="cb-printout" aria-hidden="true">
      <style media="print">
        {
          '@page {size:A4 portrait;margin:12mm} body:has(> .cb-printout) > :not(.cb-printout){display:none!important}'
        }
      </style>
      {sheets.map((group, i) => (
        <section key={i}>
          <header>
            <strong>ChessBeats</strong>
            <span>
              Phiếu bài tập · {i + 1}/{sheets.length}
            </span>
          </header>
          <h1>{title}</h1>
          <div className="cb-print-name">
            Họ và tên ___________________________________ &nbsp; Lớp __________ &nbsp; Ngày ______________
          </div>
          <p className="cb-print-instruction">
            Ghi nước đi đầu tiên dưới mỗi bàn cờ. Bên đến lượt đi ở phía dưới.
          </p>
          <div className="cb-print-grid">
            {group.map((card, j) => (
              <article key={card.fen}>
                <h3>
                  {i * 6 + j + 1}. {turnLabel(card)}
                </h3>
                <Diagram card={card} coordinates />
                <div>Nước đi ________________________</div>
              </article>
            ))}
          </div>
        </section>
      ))}
      {answers && (
        <section>
          <header>
            <strong>ChessBeats</strong>
            <span>Đáp án dành cho giáo viên</span>
          </header>
          <h1>{title}</h1>
          <p>
            Học viên cần tìm nước đi đầu tiên. Các nước sau minh họa một cách tiếp diễn. Chấp nhận cả nước
            chiếu hết ngay.
          </p>
          {cards.map((card, i) => {
            const moves = card.lines.map((line) => replayLine(card.fen, line).map((m) => m.san))
            return (
              <div className="cb-key-row" key={card.fen}>
                <strong>
                  {i + 1}. {turnLabel(card)}
                </strong>
                <span>
                  <b>{moves.map((line) => line[0]).join(' hoặc ')}</b>
                  {moves[0].length > 1 && '  ·  Biến mẫu   ' + moves[0].join(' ')}
                </span>
              </div>
            )
          })}
          <aside>
            <strong>Gợi ý chữa bài trên lớp</strong>
            <p>
              Để học viên chỉ ra mối đe dọa trước khi đi. Sau đó, yêu cầu một bạn tìm nước đáp mạnh nhất và
              một bạn khác giải thích cách tiếp tục.
            </p>
            <p>
              <b>Ký hiệu</b> · K vua, Q hậu, R xe, B tượng, N mã. Dấu × hoặc x là bắt quân, + là chiếu, # là
              chiếu hết.
            </p>
          </aside>
        </section>
      )}
    </div>,
    document.body,
  )
}
