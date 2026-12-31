import { useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import StudyBoard, { StudyLayout } from '../study/StudyBoard.jsx'
import { Badge, CandidateLines, MoveStrip, Navigator, SourcePanel, Summary } from '../study/ReviewPanels.jsx'
import { explain, levels, prepareGame, Review } from '../study/analysis.js'
import { useScan } from '../study/useScan.js'
import samples from '../study/data/samples.json'
import '../study/analysis.css'

function EngineControls({ engine, cursor, size }) {
  const { level, setLevel, run, cancel, progress, status } = engine
  return (
    <div className="cb-engine">
      <div className="cb-line">
        <b>Stockfish 19 Lite</b>
        <select
          aria-label="Độ sâu tối đa"
          disabled={!!progress}
          value={level}
          onChange={(e) => setLevel(e.target.value)}
        >
          {Object.entries(levels).map(([id, s]) => (
            <option key={id} value={id}>
              {s.label} · {s.depth}
            </option>
          ))}
        </select>
      </div>
      {progress ? (
        <div className="cb-line">
          <progress max={progress.total} value={progress.done} aria-label="Đang chấm ván" />
          <small>
            {progress.done}/{progress.total}
          </small>
          <button onClick={cancel}>Dừng</button>
        </div>
      ) : (
        <div className="cb-actions">
          {size > 1 && (
            <button className="cb-main" onClick={() => run(cursor, true)}>
              Chấm cả ván
            </button>
          )}
          <button className={size === 1 ? 'cb-main' : ''} onClick={() => run(cursor, false)}>
            {cursor ? 'Chấm nước này' : 'Phân tích thế'}
          </button>
        </div>
      )}
      {status && <small role="status">{status}</small>}
    </div>
  )
}

function GameReview({ game }) {
  const { rows, white, black } = game
  const engine = useScan(game)
  const { scans } = engine
  const [cursor, setCursor] = useState(game.cursor)
  const [flipped, setFlipped] = useState(false)
  const [tab, setTab] = useState('move')
  const [line, setLine] = useState(null)
  const [attempt, setAttempt] = useState(null)
  const [after, setAfter] = useState(false)
  const row = rows[cursor]
  const grades = useMemo(() => rows.map((_, i) => Review.grade(rows, scans, i)), [scans, rows])
  const g = grades[cursor]
  const badge = g && Review.classes[g.kind]
  const analysis = scans[cursor]
  const baseIndex = cursor && !after ? cursor - 1 : cursor
  const base = rows[baseIndex]
  const scan = scans[baseIndex]
  const preview = line?.moves[line.ply - 1]
  const before = rows[cursor - 1]
  const fen = attempt ? before.fen : line ? preview?.after || base.fen : row.fen
  const last = attempt ? before.m?.lan : line ? preview?.lan || '' : row.m?.lan
  const marks = attempt?.hint ? [g.best.pv[0]] : line ? [line.moves[line.ply]?.lan] : []
  const evaluation = attempt ? null : line ? line.value : analysis?.lines[0]
  const percentage = evaluation ? Math.max(1, Math.min(99, Review.probs(evaluation.value))) : 50
  function jump(i) {
    setCursor(Math.max(0, Math.min(rows.length - 1, i)))
    setTab('move')
    setAttempt(null)
    setLine(null)
    setAfter(false)
  }
  function retry(i) {
    // Freeze the feedback for this exercise so a deeper scan cannot move the target.
    if (engine.progress) engine.cancel()
    jump(i)
    setFlipped(rows[i].m.color === 'b')
    setAttempt({ hint: false, error: '' })
    window.scrollTo(0, 0)
  }
  function show(index, start = 0) {
    const value = scan.lines[index]
    const moves = Review.replay(base.fen, value.pv)
    if (!moves.length) return
    setAttempt(null)
    setLine({ index, moves, ply: start, value, solved: Boolean(attempt) })
  }
  function play(move) {
    if (move.lan === g.best.pv[0]) {
      show(0, 1)
      return true
    }
    if (move.san.endsWith('#')) {
      setAttempt(null)
      setLine({
        index: -1,
        moves: [move],
        solved: true,
        ply: 1,
        value: { end: 'Chiếu hết', value: move.color === 'w' ? 20000 : -20000 },
      })
      return true
    }
    const equivalent = scan.lines.findIndex(
      (v) =>
        v.pv[0] === move.lan &&
        (v.mate || g.best.mate ? v.mate === g.best.mate : Math.abs(v.value - g.best.value) < 12),
    )
    if (equivalent >= 0) {
      show(equivalent, 1)
      return true
    }
    setAttempt({ ...attempt, error: move.san + ' hợp lệ. Thử tìm lựa chọn ưu tiên của Stockfish.' })
    return false
  }
  function advance(i) {
    if (line) setLine({ ...line, ply: Math.max(0, Math.min(i, line.moves.length)) })
    else jump(i)
  }
  useEffect(() => {
    function key(e) {
      if (e.altKey || e.metaKey || e.ctrlKey || e.target.closest('input,textarea,select,[contenteditable]'))
        return
      if (!attempt && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault()
        advance((line?.ply ?? cursor) + (e.key === 'ArrowLeft' ? -1 : 1))
      }
      if (e.key === 'Escape') jump(cursor)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  return (
    <div className="cb-work">
      <div className="cb-column cb-game">
        <div className="cb-line cb-heading">
          <strong>{flipped ? white : black}</strong>
          <small>{flipped ? 'Trắng' : 'Đen'}</small>
          <button onClick={() => setFlipped((v) => !v)}>Xoay bàn</button>
        </div>
        <div className="cb-evaluated">
          <div
            className="cb-bar"
            title="Đánh giá theo phía Trắng"
            style={{ flexDirection: flipped ? 'column' : 'column-reverse' }}
          >
            <span style={{ height: percentage + '%' }} />
          </div>
          <StudyBoard
            fen={fen}
            last={last}
            flipped={flipped}
            onMove={attempt ? play : null}
            marks={marks}
            badge={!line && !attempt ? badge : null}
            onIllegal={() => setAttempt({ ...attempt, error: 'Nước không hợp lệ. Hãy thử lại.' })}
          />
        </div>
        <div className="cb-line cb-heading">
          <strong>{flipped ? black : white}</strong>
          <small>{flipped ? 'Đen' : 'Trắng'}</small>
          <b>{attempt ? 'Tập lại' : Review.label(evaluation)}</b>
        </div>
        {line ? (
          <Navigator
            cursor={line.ply}
            last={line.moves.length}
            jump={advance}
            label={preview?.san || 'Đầu biến'}
          />
        ) : (
          !attempt && rows.length > 1 && <Navigator cursor={cursor} last={rows.length - 1} jump={advance} />
        )}
        {!attempt && !line && rows.length > 1 && (
          <MoveStrip rows={rows} grades={grades} cursor={cursor} jump={jump} />
        )}
      </div>
      <div className="cb-column">
        <article className="cb-panel cb-report">
          {!attempt && !line && rows.length > 1 && (
            <div className="cb-tabs">
              <button aria-pressed={tab === 'move'} onClick={() => setTab('move')}>
                Nước đi
              </button>
              <button aria-pressed={tab === 'summary'} onClick={() => setTab('summary')}>
                Tổng quan · {grades.filter(Boolean).length}/{rows.length - 1}
              </button>
            </div>
          )}
          {tab === 'summary' ? (
            <Summary game={game} grades={grades} scans={scans} cursor={cursor} jump={jump} retry={retry} />
          ) : attempt ? (
            <div className="cb-message">
              <span className="cb-kicker">Tập lại · {before.turn === 'w' ? 'Trắng' : 'Đen'} đi</span>
              <h2>Tìm nước mạnh nhất</h2>
              <p role="status">{attempt.error || 'Chọn quân rồi chạm ô đến, hoặc kéo quân trên bàn.'}</p>
              <div className="cb-actions">
                <button onClick={() => setAttempt({ ...attempt, hint: !attempt.hint })}>
                  {attempt.hint ? 'Ẩn gợi ý' : 'Gợi ý'}
                </button>
                <button onClick={() => jump(cursor)}>Trở về ván</button>
              </div>
            </div>
          ) : (
            <>
              {line ? (
                <div className="cb-message">
                  <div className="cb-line">
                    <span className="cb-kicker">
                      {line.index === -1 ? 'Chiếu hết' : 'Biến ' + (line.index + 1)} ·{' '}
                      {Review.label(line.value)}
                    </span>
                    <button onClick={() => jump(cursor)}>Trở về ván</button>
                  </div>
                  {line.solved && (
                    <div className="cb-win" role="status">
                      <span>✓</span>Tìm đúng nước!
                    </div>
                  )}
                  <p>Dùng hai nút mũi tên để đi qua từng nước trong biến.</p>
                  <div className="cb-actions">
                    {line.moves.map((m, i) => (
                      <button key={i} aria-pressed={line.ply === i + 1} onClick={() => advance(i + 1)}>
                        {m.san}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="cb-message" key={cursor}>
                  <span className="cb-kicker">{row.terminal?.end || row.op || game.title}</span>
                  <h2>
                    {row.title} {badge && <Badge kind={g.kind} />}
                  </h2>
                  {g ? (
                    <>
                      <h3>{badge[0]}</h3>
                      <p>{explain(g, rows)}</p>
                      <div className="cb-line cb-metric">
                        <strong>
                          {Review.label(g.best)} → {Review.label(g.actual)}
                        </strong>
                        <small>
                          −{g.loss.toFixed(1)} điểm % · Chính xác {g.accuracy.toFixed(1)}%
                        </small>
                      </div>
                      <div className="cb-actions">
                        <button onClick={() => retry(cursor)}>{g.exact ? 'Tập lại' : 'Thử sửa'}</button>
                        <button
                          onClick={() => {
                            setAfter(false)
                            setLine({
                              index: 0,
                              moves: Review.replay(before.fen, g.best.pv),
                              ply: 0,
                              value: g.best,
                            })
                          }}
                        >
                          Xem nước hay
                        </button>
                      </div>
                    </>
                  ) : (
                    <p>
                      {row.terminal
                        ? row.terminal.end
                        : cursor
                          ? 'Chấm nước này để so sánh với lựa chọn của máy.'
                          : row.turn === 'w'
                            ? 'Trắng đi.'
                            : 'Đen đi.'}
                    </p>
                  )}
                </div>
              )}
              {!line && cursor > 0 && g && !row.terminal && (
                <div className="cb-tabs cb-small">
                  <button aria-pressed={!after} onClick={() => setAfter(false)}>
                    Trước nước đi
                  </button>
                  <button aria-pressed={after} onClick={() => setAfter(true)}>
                    Cách đáp
                  </button>
                </div>
              )}
              <CandidateLines base={base} scan={scan} show={show} selected={line?.index} />
            </>
          )}
          {((!attempt && !line) || engine.progress) && !(rows.length === 1 && row.terminal) && (
            <EngineControls engine={engine} cursor={cursor} size={rows.length} />
          )}
        </article>
        <details className="cb-fold">
          <summary>Cách đọc kết quả</summary>
          <p>
            Điểm dương nghiêng về Trắng. M2 là chiếu hết trong hai nước. Điểm đầu và cuối lấy từ hai thế liên
            tiếp, ở độ sâu máy đạt được.
          </p>
          <p>
            Độ chính xác và nhãn là ước tính riêng của ChessBeats. Mức giảm tính theo điểm phần trăm cơ hội
            thắng, ưu tiên so sánh các biến cùng thế. Nước bắt buộc không tính vào điểm trung bình.
          </p>
          <p>Máy tìm tối đa ba biến, có giới hạn thời gian mỗi thế. Kết quả có thể đổi khi tăng độ sâu.</p>
          {Object.entries(Review.classes).map(([k, [name, , , description]]) => (
            <p key={k}>
              <Badge kind={k} /> <b>{name}</b> · {description}
            </p>
          ))}
        </details>
      </div>
    </div>
  )
}

function Analysis({ state }) {
  const [data, setData] = useState(() => {
    try {
      return { game: prepareGame(state?.moves ? state : samples[0]), id: 1 }
    } catch {
      return { id: 0, error: 'Không đọc được ván này. Hãy kiểm tra biên bản.' }
    }
  })
  const [picker, setPicker] = useState(!data.game)
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [data.id])
  function open(input) {
    try {
      setData({ game: prepareGame(input), id: data.id + 1 })
      setPicker(false)
    } catch (err) {
      setData({ ...data, error: err.message })
    }
  }
  return (
    <StudyLayout>
      <header className="cb-header cb-line">
        <h1>Phân tích</h1>
        <small>{data.game?.title}</small>
        <button onClick={() => setPicker(!picker)} aria-expanded={picker}>
          Mở ván ▾
        </button>
      </header>
      {picker && <SourcePanel open={open} close={() => setPicker(false)} error={data.error} />}
      {data.game && <GameReview game={data.game} key={data.id} />}
    </StudyLayout>
  )
}
export default function AnalysisPage() {
  const location = useLocation()
  return <Analysis key={location.key} state={location.state} />
}
