import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import StudyBoard from './StudyBoard.jsx'
import { answerFor, dateLabel, replayLine, schedule, sideOf } from './notebook.js'
import { turnLabel } from './Worksheet.jsx'

function Turn({ card, round, book, leave, advance }) {
  const [flipped, setFlipped] = useState(sideOf(card) === 'b')
  const [hint, setHint] = useState(0)
  const [error, setError] = useState('')
  const [assisted, setAssisted] = useState(false)
  const [solution, setSolution] = useState(null)
  const [step, setStep] = useState(1)
  const current = solution?.moves[step - 1]
  const last = round.index + 1 === round.cards.length
  const first = card.lines[0][0]
  const marks = solution ? [solution.moves[step]?.lan] : hint ? [first.slice(0, hint === 1 ? 2 : 4)] : []
  function markForReview() {
    if (!assisted) book.record(card, false)
    setAssisted(true)
  }
  function play(move) {
    const line = answerFor(card, move)
    if (!line) {
      markForReview()
      setError(move.san + ' hợp lệ. Thử tìm một nước trong đáp án đã lưu.')
      return false
    }
    const saved = book.record(card, !assisted)
    const next = schedule(card, !assisted, book.today)
    setSolution({ moves: replayLine(card.fen, line), saved: saved.ok, next })
    return true
  }
  return (
    <>
      <header className="cb-header cb-line">
        <button onClick={leave}>‹ Sổ ôn</button>
        <span className="cb-kicker">
          Thế {round.index + 1} / {round.cards.length}
        </span>
        <button onClick={() => setFlipped((v) => !v)}>Xoay bàn</button>
      </header>
      <div className="cb-work cb-training">
        <StudyBoard
          fen={current?.after || card.fen}
          last={current?.lan}
          marks={marks}
          flipped={flipped}
          onMove={solution ? null : play}
          onIllegal={() => setError('Nước đi không hợp lệ. Hãy chọn lại.')}
        />
        <div className="cb-column">
          <article className="cb-panel cb-guide">
            <div className="cb-line">
              <b className="cb-kicker">{turnLabel(card)}</b>
              <small>{card.title || 'Tự luyện'}</small>
            </div>
            <progress
              max={round.cards.length}
              value={round.index + Number(!!solution)}
              aria-label="Tiến độ buổi ôn"
            />
            {solution ? (
              <div className="cb-message" role="status">
                <div className="cb-win">
                  <span>✓</span>
                  {solution.moves[0].san} · Chính xác!
                </div>
                {card.played && card.played !== solution.moves[0].lan && (
                  <p>Nước đã đi trong ván gốc là {replayLine(card.fen, [card.played])[0].san}.</p>
                )}
                {solution.saved && (
                  <small>
                    {assisted
                      ? 'Thế này vẫn trong lịch ôn hôm nay.'
                      : 'Lần ôn tới · ' + dateLabel(solution.next.due, book.today)}
                  </small>
                )}
                <button className="cb-main" onClick={() => advance(assisted)}>
                  {last ? 'Xem kết quả' : 'Thế tiếp theo'} →
                </button>
                <div className="cb-actions cb-replay">
                  <button aria-pressed={step === 0} onClick={() => setStep(0)}>
                    Đầu
                  </button>
                  {solution.moves.map((m, i) => (
                    <button key={i} aria-pressed={step === i + 1} onClick={() => setStep(i + 1)}>
                      {m.san}
                    </button>
                  ))}
                </div>
                <small>Chạm từng nước để xem lại biến.</small>
              </div>
            ) : (
              <div className="cb-message">
                <h2>Tìm nước mạnh nhất</h2>
                <p role="status" className={error ? 'cb-warning' : ''}>
                  {error ||
                    (hint
                      ? 'Quan sát phần được đánh dấu trên bàn cờ.'
                      : 'Chọn quân rồi chạm ô đến hoặc kéo quân trên bàn.')}
                </p>
                <div className="cb-actions">
                  <button
                    onClick={() => {
                      markForReview()
                      setError('')
                      setHint((hint + 1) % 3)
                    }}
                  >
                    {hint === 0 ? 'Gợi ý' : hint === 1 ? 'Xem mũi tên' : 'Ẩn gợi ý'}
                  </button>
                  <button
                    onClick={() => {
                      markForReview()
                      advance(true)
                    }}
                  >
                    Để sau
                  </button>
                </div>
              </div>
            )}
            {book.warning && (
              <p className="cb-warning" role="alert">
                {book.warning}
              </p>
            )}
          </article>
          {solution && (
            <Link
              className="cb-back"
              to="/analysis"
              state={{
                start: card.fen,
                moves: card.played ? [card.played] : solution.moves.map((m) => m.lan),
                ply: 1,
                title: 'Sổ ôn',
                autoReview: true,
              }}
            >
              {card.played ? 'Phân tích nước đã đi' : 'Phân tích biến mẫu'} →
            </Link>
          )}
        </div>
      </div>
    </>
  )
}
export default function BookTraining({ cards, book, leave }) {
  const [round, setRound] = useState({ cards, index: 0, retry: [] })
  const { index, retry } = round
  const current = round.cards[index]
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [round])
  function advance(needsReview) {
    setRound({ ...round, index: index + 1, retry: needsReview ? [...retry, current] : retry })
  }
  if (current)
    return <Turn key={index} card={current} book={book} leave={leave} round={round} advance={advance} />
  return (
    <article className="cb-panel cb-guide cb-round-end">
      <div className="cb-win" role="status">
        <span>✓</span>Đã hoàn thành buổi ôn
      </div>
      <h2>
        Tự giải {index - retry.length}/{index} thế
      </h2>
      <progress max={index} value={index - retry.length} aria-label="Số thế tự giải" />
      <p>
        {retry.length
          ? 'Những thế cần gợi ý, đi sai hoặc để sau có thể được luyện lại ngay.'
          : 'Bạn đã tự tìm được tất cả các nước đi. Hẹn gặp lại ở buổi ôn tiếp theo!'}
      </p>
      {book.warning && <p role="alert">{book.warning}</p>}
      <div className="cb-actions">
        {retry.length > 0 && (
          <button
            className="cb-main"
            onClick={() =>
              setRound({ cards: retry.map((c) => schedule(c, false, book.today)), index: 0, retry: [] })
            }
          >
            Ôn lại {retry.length} thế
          </button>
        )}
        <button onClick={leave}>Về Sổ ôn</button>
      </div>
    </article>
  )
}
