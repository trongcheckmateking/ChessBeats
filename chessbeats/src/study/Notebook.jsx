import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { createPack, dateLabel, positionId, readPack, sideOf, PACK_SIZE } from './notebook.js'
import { downloadText } from './progress.js'
import BookTraining from './BookTraining.jsx'
import { Diagram, turnLabel, Worksheet } from './Worksheet.jsx'
import './notebook.css'

const defaultName = 'Tìm nước đi mạnh nhất'
const sample = { demo: 'f7' }
export default function Notebook({ book, header }) {
  const { cards, today } = book
  const [round, setRound] = useState(null)
  const [picking, setPicking] = useState(false)
  const [selected, setSelected] = useState([])
  const [title, setTitle] = useState(defaultName)
  const [answers, setAnswers] = useState(false)
  const [message, setMessage] = useState('')
  const [received, setReceived] = useState(null)
  const [confirm, setConfirm] = useState('')
  const [filter, setFilter] = useState('')
  const [limit, setLimit] = useState(8)
  const due = cards.filter((c) => c.due <= today).sort((a, b) => a.due - b.due)
  const list = filter === 'due' ? due : cards.filter((c) => !filter || sideOf(c) === filter)
  const chosen = cards.filter((c) => selected.includes(positionId(c.fen)))
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [round, picking])
  function toggle(card) {
    const id = positionId(card.fen)
    setSelected(selected.includes(id) ? selected.filter((k) => k !== id) : [...selected, id])
  }
  function choose(on) {
    setPicking(on)
    setAnswers(false)
    setSelected([])
    setConfirm('')
    setFilter('')
    setMessage('')
  }
  async function load(event) {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    setReceived(null)
    try {
      if (file.size > 64000) throw Error()
      const pack = readPack(await file.text())
      const result = book.add(pack.cards)
      if (!result.ok) return
      setFilter('')
      setReceived(pack)
      setMessage(
        'Đã thêm ' +
          result.count +
          ' thế mới. ' +
          (result.count < pack.cards.length ? 'Thế trùng giữ nguyên lịch ôn.' : ''),
      )
    } catch {
      setMessage(
        'Không đọc được bài tập. Hãy chọn tệp JSON bài tập ChessBeats hợp lệ, tối đa 12 thế và 64 KB.',
      )
    }
  }
  if (round) return <BookTraining cards={round} book={book} leave={() => setRound(null)} />
  return (
    <>
      {header}
      <div className="cb-book-home">
        {book.warning && (
          <p role="alert" className="cb-warning">
            {book.warning}
          </p>
        )}
        {picking ? (
          <section className="cb-panel cb-maker">
            <div className="cb-line">
              <h2>Giao bài</h2>
              <button onClick={() => choose(false)}>Đóng</button>
            </div>
            <label>
              Tên phiếu
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={60}
                placeholder={defaultName}
              />
            </label>
            <small>
              Chọn tối đa {PACK_SIZE} thế bên dưới. Tệp bài tập chứa lời giải để học viên luyện trong
              ChessBeats.
            </small>
            <label className="cb-answers-toggle">
              <input type="checkbox" checked={answers} onChange={(e) => setAnswers(e.target.checked)} />
              In kèm trang đáp án
            </label>
            <div className="cb-actions">
              <button
                disabled={!chosen.length}
                className="cb-main"
                onClick={() =>
                  downloadText(
                    createPack(chosen, title.trim() || defaultName),
                    'ChessBeats-bai-tap.json',
                    'application/json',
                  )
                }
              >
                Tải bài tập
              </button>
              <button disabled={!chosen.length} onClick={() => window.print()}>
                In phiếu
              </button>
              <b className="cb-kicker" role="status">
                {chosen.length}/{PACK_SIZE} thế
              </b>
            </div>
            <Worksheet answers={answers} cards={chosen} title={title.trim() || defaultName} />
          </section>
        ) : (
          <>
            {cards.length ? (
              <section className="cb-feature cb-today">
                <div>
                  <span className="cb-kicker">Hôm nay · {cards.length} thế đã lưu</span>
                  <h2>{due.length ? due.length + ' thế cần ôn' : 'Đã ôn xong hôm nay'}</h2>
                  <small>
                    {due.length
                      ? 'Tự tìm nước đi trước khi xem gợi ý.'
                      : 'Lần tới · ' + dateLabel(Math.min(...cards.map((c) => c.due)), today)}
                  </small>
                </div>
                <button className="cb-main" onClick={() => setRound(due.length ? due : cards)}>
                  {due.length ? 'Ôn ngay' : 'Luyện thêm'} →
                </button>
              </section>
            ) : (
              <section className="cb-feature cb-today">
                <div>
                  <span className="cb-kicker">Từ ván đấu đến bài tập</span>
                  <h2>Lưu thế cờ để luyện lại</h2>
                  <small>
                    Trong Phân tích, chọn một nước đã chấm rồi bấm “Lưu vào Sổ ôn”. Cũng có thể nhập bài tập
                    giáo viên gửi.
                  </small>
                </div>
                <Link className="cb-main" state={sample} to="/analysis">
                  Thử ván mẫu →
                </Link>
              </section>
            )}
            <div className="cb-line cb-book-tools">
              <label className="cb-upload">
                Nhập bài tập
                <input
                  type="file"
                  aria-label="Nhập bài tập"
                  accept=".json,application/json"
                  onChange={load}
                />
              </label>
              {!!cards.length && <button onClick={() => choose(true)}>Giao bài</button>}
              <Link to="/analysis">Phân tích →</Link>
            </div>
            {message && (
              <div className="cb-panel cb-received" role="status">
                {received && <h3>{received.title}</h3>}
                <span>{message}</span>
                {received && (
                  <button
                    onClick={() =>
                      setRound(
                        received.cards.map((c) => ({
                          stage: 0,
                          due: today,
                          ...cards.find((x) => positionId(x.fen) === positionId(c.fen)),
                          ...c,
                          played: '',
                        })),
                      )
                    }
                  >
                    Làm bài vừa nhập →
                  </button>
                )}
              </div>
            )}
          </>
        )}
        {!!cards.length && (
          <>
            <div className="cb-line cb-book-filter">
              <h3>{picking ? 'Chọn thế' : 'Thế đã lưu'}</h3>
              <select
                aria-label="Lọc thế đã lưu"
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value)
                  setLimit(8)
                  setConfirm('')
                }}
              >
                <option value="">Tất cả</option>
                <option value="due">Đến hạn</option>
                <option value="w">Trắng đi</option>
                <option value="b">Đen đi</option>
              </select>
            </div>
            {!list.length && <small>Không có thế nào trong nhóm này.</small>}
            <div className="cb-saved-grid">
              {list.slice(0, limit).map((card) => {
                const id = positionId(card.fen)
                const checked = selected.includes(id)
                const num = cards.indexOf(card) + 1
                const label = 'Thế ' + num + ' · ' + turnLabel(card)
                if (confirm === id)
                  return (
                    <div className="cb-panel cb-actions cb-forget" key={id}>
                      <b>Bỏ thế {num} và lịch ôn?</b>
                      <button onClick={() => setConfirm('')}>Hủy</button>
                      <button
                        onClick={() => {
                          if (book.remove(card).ok) {
                            setConfirm('')
                            setReceived(null)
                            setMessage('')
                          }
                        }}
                      >
                        Bỏ thế
                      </button>
                    </div>
                  )
                return (
                  <article key={id} className={'cb-saved-row' + (checked ? ' is-chosen' : '')}>
                    <button
                      aria-label={(picking ? 'Chọn ' : 'Luyện ') + label}
                      aria-pressed={picking ? checked : undefined}
                      disabled={picking && !checked && selected.length >= PACK_SIZE}
                      onClick={() => (picking ? toggle(card) : setRound([card]))}
                    >
                      <Diagram card={card} />
                      <span className="cb-card-text">
                        <strong>{label}</strong>
                        <small>{card.title || 'Stockfish · Độ sâu ' + card.depth}</small>
                        <span className={card.due <= today ? 'cb-ready' : ''}>
                          {dateLabel(card.due, today)} · Mức {card.stage}/5
                        </span>
                      </span>
                      {picking && <i aria-hidden="true">{checked ? '✓' : ''}</i>}
                    </button>
                    {!picking && (
                      <button
                        className="cb-remove"
                        title={'Bỏ thế ' + num}
                        aria-label={'Bỏ thế ' + num}
                        onClick={() => setConfirm(id)}
                      >
                        <svg
                          viewBox="0 0 24 24"
                          width="18"
                          height="18"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          fill="none"
                          aria-hidden="true"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15m-9 4v7m4-7v7" />
                        </svg>
                      </button>
                    )}
                  </article>
                )
              })}
            </div>
            {list.length > limit && <button onClick={() => setLimit((n) => n + 8)}>Xem thêm</button>}
          </>
        )}
        <details className="cb-fold">
          <summary>Lịch ôn và cách giao bài</summary>
          <p>
            Tự tìm đúng nước khi đến hạn để hẹn lại sau 1, 3, 7, 14 rồi 30 ngày. Luyện đúng sớm hơn không đổi
            lịch. Khi đi sai, dùng gợi ý hoặc chọn Để sau, thế đó trở về mức 0 để luyện lại hôm nay.
          </p>
          <p>
            Sổ lưu tối đa 150 thế trên trình duyệt này theo từng hồ sơ. Chọn Giao bài để tải tệp JSON hoặc in
            phiếu. Tệp chỉ gồm tên phiếu, các thế cờ và biến đáp án. Học viên mở Học cờ → Sổ ôn → Nhập bài
            tập.
          </p>
          <p>
            Các biến từ tệp được kiểm tra tính hợp lệ của nước đi. Để kiểm tra độ mạnh, mở phân tích Stockfish
            sau khi giải.
          </p>
        </details>
      </div>
    </>
  )
}
