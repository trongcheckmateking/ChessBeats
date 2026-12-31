import { useNotebook } from '../study/useNotebook.js'
import { eligible } from '../study/notebook.js'
import SaveReview from '../study/SaveReview.jsx'
import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import { useSession } from '../context/SessionContext.jsx'
import StudyBoard, { StudyLayout } from '../study/StudyBoard.jsx'
import { Badge, CandidateLines, ScoreSheet, Navigator, SourcePanel, Summary } from '../study/ReviewPanels.jsx'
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
              {engine.resume ? 'Tiếp tục chấm' : engine.full ? 'Chấm lại ván' : 'Chấm cả ván'}
            </button>
          )}
          <button className={size === 1 ? 'cb-main' : ''} onClick={() => run(cursor, false)}>
            {cursor ? 'Chấm nước này' : 'Phân tích thế'}
          </button>
        </div>
      )}
      {engine.storageWarning && (
        <small>Không lưu được kết quả trong thẻ này. Bạn có thể tải PGN ở Tổng quan.</small>
      )}
      {status && <small role="status">{status}</small>}
    </div>
  )
}

function GameReview({ game, userId }) {
  const { rows, white, black } = game
  const engine = useScan(game, userId)
  const book = useNotebook(userId)
  const { scans } = engine
  const [cursor, setCursor] = useState(game.cursor)
  const [flipped, setFlipped] = useState(false)
  const [tab, setTab] = useState('move')
  const [line, setLine] = useState(null)
  const [attempt, setAttempt] = useState(null)
  const [after, setAfter] = useState(false)
  const [side, setSide] = useState('')
  const [drill, setDrill] = useState(null)
  const lastError = drill && drill.index + 1 === drill.plies.length
  useEffect(() => {
    if (!window.matchMedia?.('(min-width:960px)').matches && window.scrollY > 36) window.scrollTo(0, 0)
  }, [cursor, Boolean(line), attempt !== null])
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
    setDrill(null)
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
  function practice(plies, index = 0) {
    retry(plies[index])
    setDrill({ plies, index, origin: drill?.origin ?? cursor, orientation: drill?.orientation ?? flipped })
  }
  function leavePractice() {
    jump(drill?.origin ?? cursor)
    if (drill) {
      setTab('summary')
      setFlipped(drill.orientation)
    }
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
    const equivalent = scan.lines.findIndex((v) => v.pv[0] === move.lan && eligible(v, g.best))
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
      if (e.key === 'Escape') leavePractice()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  return (
    <div className="cb-work cb-review">
      <div className="cb-column cb-game">
        <div className="cb-players">
          <span title={white}>
            <i aria-label="Trắng" />
            {white}
          </span>
          <span title={black}>
            <i aria-label="Đen" />
            {black}
          </span>
          <b title="Điểm cho Trắng">{attempt ? 'Tập lại' : Review.label(evaluation)}</b>
          <button aria-label="Xoay bàn" title="Xoay bàn" onClick={() => setFlipped((v) => !v)}>
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m16 3 4 4-4 4M4 7h16M8 13l-4 4 4 4M4 17h16" />
            </svg>
          </button>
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
      </div>
      <div className="cb-column">
        <article className="cb-panel cb-report">
          {!attempt && !line && rows.length > 1 && (
            <div className="cb-tabs">
              <button aria-pressed={tab === 'move'} onClick={() => setTab('move')}>
                Nước đi
              </button>
              <button aria-pressed={tab === 'sheet'} onClick={() => setTab('sheet')}>
                Biên bản
              </button>
              <button aria-pressed={tab === 'summary'} onClick={() => setTab('summary')}>
                Tổng quan
              </button>
            </div>
          )}
          {tab === 'sheet' ? (
            <ScoreSheet rows={rows} grades={grades} cursor={cursor} jump={jump} />
          ) : tab === 'summary' ? (
            <Summary
              game={game}
              grades={grades}
              scans={scans}
              cursor={cursor}
              jump={jump}
              retry={retry}
              side={side}
              setSide={setSide}
              practice={practice}
              book={book}
            />
          ) : attempt ? (
            <div className="cb-message">
              <span className="cb-kicker">
                {drill ? `Ôn lỗi ${drill.index + 1}/${drill.plies.length}` : 'Tập lại'} ·{' '}
                {before.turn === 'w' ? 'Trắng' : 'Đen'} đi
              </span>
              <h2>Tìm nước mạnh nhất</h2>
              <p role="status">{attempt.error || 'Chọn quân rồi chạm ô đến, hoặc kéo quân trên bàn.'}</p>
              <div className="cb-actions">
                <button onClick={() => setAttempt({ ...attempt, hint: !attempt.hint })}>
                  {attempt.hint ? 'Ẩn gợi ý' : 'Gợi ý'}
                </button>
                <button onClick={leavePractice}>{drill ? 'Dừng ôn' : 'Trở về ván'}</button>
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
                    <button onClick={leavePractice}>{drill ? 'Về tổng quan' : 'Trở về ván'}</button>
                  </div>
                  {(line.solved || drill) && (
                    <div className="cb-line cb-drill">
                      <div className="cb-win" role="status">
                        <span>✓</span>
                        {lastError
                          ? `Đã sửa đủ ${drill.plies.length} lỗi!`
                          : drill
                            ? `Đã sửa ${drill.index + 1}/${drill.plies.length} lỗi`
                            : 'Tìm đúng nước!'}
                      </div>
                      {drill && !lastError && (
                        <button className="cb-main" onClick={() => practice(drill.plies, drill.index + 1)}>
                          Lỗi tiếp theo →
                        </button>
                      )}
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
                <div className="cb-message cb-verdict" key={cursor} aria-live="polite">
                  <div className="cb-title">
                    <h2>{row.title}</h2>
                    {badge && (
                      <>
                        <Badge kind={g.kind} />
                        <b>{badge[0]}</b>
                      </>
                    )}
                  </div>
                  {g ? (
                    <>
                      <p>{explain(g, rows)}</p>
                      <div className="cb-line cb-metric">
                        <strong>
                          {Review.label(g.best)} → {Review.label(g.actual)}
                        </strong>
                        <small>
                          {g.loss >= 0.05 ? 'Giảm ' + g.loss.toFixed(1) + ' điểm % · ' : ''}Chính xác{' '}
                          {g.accuracy.toFixed(1)}%
                        </small>
                      </div>
                      <div className="cb-actions">
                        <button className="cb-retry" onClick={() => retry(cursor)}>
                          {g.exact ? 'Tập lại' : 'Thử sửa'}
                        </button>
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
              {!line && (g || (!cursor && analysis && !analysis.end)) && (
                <SaveReview
                  key={cursor}
                  rows={rows}
                  grades={grades}
                  scans={scans}
                  book={book}
                  indices={[cursor]}
                />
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
          {book.warning && (
            <p className="cb-warning" role="alert">
              {book.warning}
            </p>
          )}
          {!attempt && !line && tab === 'move' && row.op && <small className="cb-opening">{row.op}</small>}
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
  const { user } = useSession()
  const navigation = useNavigationType()
  const [data, setData] = useState(() => {
    try {
      return {
        game: prepareGame(
          state?.moves
            ? { ...state, autoReview: state.autoReview && navigation === 'PUSH' }
            : samples[state?.demo === 'f7' ? 1 : 0],
        ),
        id: 1,
      }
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
        <small title={data.game?.title}>{data.game?.title}</small>
        <button onClick={() => setPicker(!picker)} aria-expanded={picker}>
          Mở ván ▾
        </button>
      </header>
      {picker && <SourcePanel open={open} close={() => setPicker(false)} error={data.error} />}
      {data.game && (
        <GameReview game={data.game} userId={user?.id} key={data.id + '-' + (user?.id ?? 'guest')} />
      )}
    </StudyLayout>
  )
}
export default function AnalysisPage() {
  const location = useLocation()
  return <Analysis key={location.key} state={location.state} />
}
