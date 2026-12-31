import SaveReview from './SaveReview.jsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Review, parseNotation, searchOpenings, annotatedPgn } from './analysis.js'
import { downloadText } from './progress.js'
import samples from './data/samples.json'

export function SourcePanel({ open, close, error }) {
  const [text, setText] = useState('')
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState('')
  const [tab, setTab] = useState('import')
  const matches = useMemo(() => searchOpenings(search), [search])
  function submit(value) {
    try {
      setNotice('')
      open(parseNotation(value))
    } catch {
      setNotice('Không đọc được ván. Kiểm tra ký hiệu PGN hoặc chuỗi FEN và lượt đi.')
    }
  }
  async function load(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      if (file.size > 100000) throw Error()
      const value = await file.text()
      setText(value)
      submit(value)
    } catch {
      setNotice('Chọn một ván PGN dưới 100 KB.')
    }
  }
  return (
    <article className="cb-panel cb-source">
      <div className="cb-line">
        <div className="cb-tabs">
          <button aria-pressed={tab === 'import'} onClick={() => setTab('import')}>
            PGN / FEN
          </button>
          <button aria-pressed={tab === 'book'} onClick={() => setTab('book')}>
            Khai cuộc
          </button>
        </div>
        <button onClick={close}>Đóng</button>
      </div>
      {tab === 'import' ? (
        <>
          <textarea
            rows={3}
            value={text}
            maxLength={100000}
            onChange={(e) => setText(e.target.value)}
            aria-label="Dán PGN hoặc FEN"
            placeholder="Dán một ván PGN hoặc thế cờ FEN…"
          />
          <div className="cb-actions">
            <button className="cb-main" onClick={() => submit(text)}>
              Mở trên bàn
            </button>
            <label>
              Chọn tệp <input type="file" accept=".pgn,.fen,.txt" onChange={load} />
            </label>
            <Link to="/history">Lịch sử ván</Link>
          </div>
          <div className="cb-actions">
            <b>Ván mẫu</b>
            {samples.map((s) => (
              <button key={s.title} onClick={() => open(s)}>
                {s.title}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <input
            type="search"
            value={search}
            placeholder="Tìm trong 3.865 biến theo tên hoặc mã ECO"
            aria-label="Tìm khai cuộc"
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="cb-book">
            {matches.map(([eco, name, line]) => (
              <button
                key={line + name}
                onClick={() => open({ title: eco + ' · ' + name, moves: line.split(' '), ply: 1 })}
              >
                {eco} · {name}
              </button>
            ))}
            {!matches.length && <p>Thử tên tiếng Anh như Sicilian hoặc mã ECO như B20.</p>}
          </div>
        </>
      )}
      {(error || notice) && (
        <p role="alert" className="cb-warning">
          {notice || error}
        </p>
      )}
    </article>
  )
}
export function Badge({ kind }) {
  const [label, glyph, color] = Review.classes[kind]
  return (
    <span className="cb-dot" style={{ background: color }} aria-label={label} title={label}>
      {glyph}
    </span>
  )
}
export function ScoreSheet({ rows, grades, cursor, jump }) {
  const active = useRef(null)
  useEffect(() => {
    const item = active.current
    if (!item) return
    const list = item.closest('.cb-sheet')
    list.scrollTop = item.offsetTop - (list.clientHeight - item.offsetHeight) / 2
  }, [cursor])
  const pairs = []
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i]
    if (pairs.at(-1)?.num !== row.num) pairs.push({ num: row.num })
    pairs.at(-1)[row.m.color] = i
  }
  return (
    <>
      <div className="cb-sheet-label">
        <span>#</span>
        <span>Trắng</span>
        <span>Đen</span>
      </div>
      <div className="cb-sheet" aria-label="Biên bản ván đấu">
        {pairs.map((pair) => (
          <div key={pair.num}>
            <small>{pair.num}</small>
            {['w', 'b'].map((side) => {
              const i = pair[side],
                g = grades[i]
              return i ? (
                <button
                  key={i}
                  aria-pressed={i === cursor}
                  ref={i === cursor ? active : null}
                  onClick={() => jump(i)}
                >
                  {rows[i].m.san}
                  {g && <Badge kind={g.kind} />}
                </button>
              ) : (
                <span key={side} />
              )
            })}
          </div>
        ))}
      </div>
    </>
  )
}
export function Navigator({ cursor, last, jump, label }) {
  return (
    <div className="cb-nav">
      <button onClick={() => jump(0)} disabled={!cursor} aria-label="Về đầu">
        «
      </button>
      <button onClick={() => jump(cursor - 1)} disabled={!cursor} aria-label="Nước trước">
        ‹
      </button>
      <b>{label || cursor + ' / ' + last}</b>
      <button onClick={() => jump(cursor + 1)} disabled={cursor >= last} aria-label="Nước sau">
        ›
      </button>
      <button onClick={() => jump(last)} disabled={cursor >= last} aria-label="Về cuối">
        »
      </button>
    </div>
  )
}

function Chart({ scans, cursor, jump }) {
  const x = (i) => (1000 * i) / Math.max(1, scans.length - 1)
  const y = (r) => 198 - Review.probs(r.lines[0].value) * 1.96
  const path = scans.map((r, i) => (r ? (scans[i - 1] ? 'L' : 'M') + x(i) + ' ' + y(r) : '')).join(' ')
  return (
    <svg
      className="cb-chart"
      viewBox="0 0 1000 200"
      preserveAspectRatio="none"
      role="img"
      aria-label="Đồ thị đánh giá, phần trên nghiêng về Trắng"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        jump(Math.round(((e.clientX - r.left) / r.width) * (scans.length - 1)))
      }}
    >
      <path
        d="M0 100 H1000"
        stroke="currentColor"
        strokeOpacity=".35"
        strokeDasharray="8 8"
        strokeWidth="3"
      />
      <path d={path} fill="none" stroke="currentColor" strokeWidth="5" strokeLinejoin="round" />
      <line x1={x(cursor)} x2={x(cursor)} y1="0" y2="200" stroke="#e69d2e" strokeWidth="6" />
    </svg>
  )
}
export function Summary({ game, grades, scans, cursor, jump, retry, side, setSide, practice, book }) {
  const stats = ['w', 'b'].map((c) => Review.stats(grades, c))

  const errors = grades
    .filter((g) => g && (!side || g.move.color === side) && Review.errors.includes(g.kind))
    .sort((a, b) => b.loss - a.loss)
  const n = grades.filter(Boolean).length
  return (
    <>
      <div className="cb-stats">
        {stats.map((s, i) => (
          <div key={i}>
            <small>
              {i ? 'Đen' : 'Trắng'}
              {i ? game.black !== 'Đen' && ' · ' + game.black : game.white !== 'Trắng' && ' · ' + game.white}
            </small>
            <strong>
              {s.accuracy}
              {s.accuracy !== '—' ? '%' : ''}
            </strong>
            <small>Độ chính xác · {s.count} lượt</small>
          </div>
        ))}
      </div>
      <Chart scans={scans} cursor={cursor} jump={jump} />
      <small>Trên đường giữa là lợi thế Trắng. Chạm đồ thị để xem lại.</small>
      <div className="cb-line">
        <h3>Ôn lỗi · {errors.length}</h3>
        <select aria-label="Bên cần ôn" value={side} onChange={(e) => setSide(e.target.value)}>
          <option value="">Hai bên</option>
          <option value="w">Trắng</option>
          <option value="b">Đen</option>
        </select>
      </div>
      {errors.length > 0 ? (
        <div className="cb-actions cb-bulk">
          <button className="cb-main" onClick={() => practice(errors.map((g) => g.i))}>
            Luyện {errors.length} lỗi →
          </button>
          <SaveReview
            key={side}
            book={book}
            rows={game.rows}
            grades={grades}
            scans={scans}
            indices={errors.map((g) => g.i)}
            bulk
          />
        </div>
      ) : (
        <p>{n ? 'Chưa có lỗi trong các lượt đã chấm.' : 'Hãy chấm ván để tìm nước cần ôn.'}</p>
      )}
      <div className="cb-errors">
        {errors.map((g) => (
          <button key={g.i} onClick={() => retry(g.i)}>
            <Badge kind={g.kind} />
            {game.rows[g.i].title}
            <small>−{g.loss.toFixed(1)} đpt · Thử lại →</small>
          </button>
        ))}
      </div>
      <details className="cb-fold">
        <summary>Phân loại {n} lượt đã chấm</summary>
        {Object.entries(Review.classes).map(([kind, [label]]) => (
          <div className="cb-line cb-breakdown" key={kind}>
            <b>{stats[0].counts[kind] || 0}</b>
            <span>
              <Badge kind={kind} /> {label}
            </span>
            <b>{stats[1].counts[kind] || 0}</b>
          </div>
        ))}
      </details>
      {!!n && (
        <button
          onClick={() =>
            downloadText(annotatedPgn(game, grades), 'ChessBeats-phan-tich.pgn', 'application/x-chess-pgn')
          }
        >
          Tải PGN có chú thích
        </button>
      )}
    </>
  )
}
export function CandidateLines({ base, scan, show, selected }) {
  const lines = useMemo(() => scan?.lines.map((line) => Review.replay(base.fen, line.pv)) || [], [base, scan])
  if (!lines[0]?.length) return null
  return (
    <div className="cb-variations">
      <div className="cb-line">
        <b>Biến đề xuất</b>
        <small>Độ sâu {scan.depth}</small>
      </div>
      {lines.map((moves, i) => (
        <button key={i} aria-pressed={selected === i} onClick={() => show(i)}>
          <b>{Review.label(scan.lines[i])}</b>
          <span>{moves.map((m) => m.san).join(' ')}</span>
        </button>
      ))}
    </div>
  )
}
