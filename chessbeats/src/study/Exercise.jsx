import { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import StudyBoard from './StudyBoard.jsx'
import { lessonUrl, exerciseUrl, selectPuzzles, makePositions, color, shuffle } from './training.js'
import lessons from './data/lessons.json'
import paths from './data/path.json'
import frames from './data/frames.json'
import course from './data/course.json'
import puzzles from './data/puzzles.json' with { type: 'json' }
import themes from './data/themes.json'
import notes from './data/notes.json'

export default function Exercise({ mode, id, group, level, progress, record, reset }) {
  const lesson = mode === 'lesson'
  const back = lesson ? '/learn' : '/learn/puzzles' + (level ? '?level=' + level : '')
  const item = (lesson ? lessons : puzzles)[id - 1]
  const prompt = lesson && paths[id - 1]
  const rows = useMemo(() => makePositions(item), [item])
  const [answers] = useState(() => (lesson ? shuffle(item.choices) : []))
  const [pool] = useState(() => (lesson ? [] : selectPuzzles(group, progress, level)))
  const [flipped, setFlipped] = useState(rows[0].turn === 'b')
  const [step, setStep] = useState(lesson ? 'pick' : 'move')
  const [ply, setPly] = useState(0)
  const [hint, setHint] = useState(0)
  const [error, setError] = useState('')
  const [alternative, setAlternative] = useState(null)
  const [newWin] = useState(!progress[lesson ? 'lessons' : 'done'][id])
  const done = step === 'done',
    picking = step === 'pick',
    quiz = step === 'quiz'
  const answer = step === 'feedback',
    reply = step === 'reply'
  const row = alternative || rows[ply]
  const frame = lesson && frames[id - 1][ply]
  const player = color(rows[0].turn)
  const title = lesson ? item.title : themes[item.t][0]
  const next = lesson
    ? id + 1
    : [...pool.filter((n) => n > id), ...pool.filter((n) => n < id)].find(
        (n) => !progress.done[n] || group === 'wrong',
      )
  const nextUrl = lesson ? next <= 36 && lessonUrl(next) : next && exerciseUrl(next, group, level)
  const theme = lesson ? '' : themes[item.t][1]
  const goal = picking
    ? prompt.question
    : quiz
      ? item.q
      : lesson
        ? prompt.goals[ply / 2]
        : 'Tìm nước mạnh nhất.'
  const marks =
    done || quiz
      ? []
      : hint && picking
        ? [prompt.target]
        : hint && step === 'move'
          ? [item.m[ply].slice(0, hint === 1 ? 2 : 4)]
          : (answer || reply) && lesson
            ? frame[1]
            : []
  useEffect(() => {
    if (!lesson && reply) {
      const timer = setTimeout(() => {
        setPly((p) => p + 1)
        setStep('move')
      }, 520)
      return () => clearTimeout(timer)
    }
  }, [lesson, reply])
  function go(to) {
    setHint(0)
    setError('')
    setStep(to)
  }
  function fail(msg) {
    setError(msg)
    if (!lesson) record(false)
    return false
  }
  function finish() {
    go('done')
    record(true)
  }
  function play(move) {
    const differentMate = !lesson && move.san.endsWith('#') && move.lan !== item.m[ply]
    if (differentMate) setAlternative({ fen: move.after, last: move.lan, san: move.san })
    else if (move.lan !== item.m[ply])
      return fail(
        move.san + ' hợp lệ. ' + (lesson ? 'Thử lại theo mục tiêu của bước này.' : 'Hãy tìm nước mạnh hơn.'),
      )
    setPly((p) => p + 1)
    if (lesson) go('feedback')
    else if (ply + 1 === item.m.length || differentMate) finish()
    else go('reply')
    return true
  }
  function advance() {
    if (ply === item.m.length) return go('quiz')
    if (ply % 2 === 0) go('move')
    else {
      setPly((p) => p + 1)
      go('reply')
    }
  }
  const linked = lesson && course.ids[id - 1]
  const max = lesson ? item.m.length + 2 : item.m.length
  return (
    <>
      <header className="cb-line cb-header">
        <Link className="cb-back" to={back}>
          ‹ {lesson ? 'Lộ trình' : 'Giải thế'}
        </Link>
        <span className="cb-kicker">
          {lesson ? 'Bài ' + id + ' / 36' : 'Thế ' + id + ' · ' + item.r + ' Elo'}
        </span>
        <button onClick={() => setFlipped((v) => !v)}>Xoay bàn</button>
      </header>
      <div className="cb-work">
        <StudyBoard
          fen={quiz ? prompt.fen : row.fen}
          last={quiz ? prompt.last : row.last}
          flipped={flipped}
          marks={marks}
          onPick={
            picking
              ? (sq) => (sq === prompt.target ? go('feedback') : fail('Chưa đúng ô. Quan sát lại nhé.'))
              : null
          }
          onMove={step === 'move' ? play : null}
          onIllegal={() => setError('Nước đi không hợp lệ. Chọn lại quân nhé.')}
        />
        <div className="cb-column">
          <article className="cb-panel cb-guide">
            {lesson && (
              <span className="cb-kicker cb-unit-name">{course.names[Math.floor((id - 1) / 6)]}</span>
            )}
            <h2>{title}</h2>
            <progress
              aria-label="Tiến độ"
              value={done ? max : picking ? 0 : ply + Number(lesson)}
              max={max}
            />
            <div aria-live="polite" className="cb-message" key={step + ply}>
              {done ? (
                <>
                  <div className="cb-win">
                    <span>✓</span>
                    {lesson ? 'Hoàn thành bài học' : 'Giải chính xác'}
                    {newWin && (lesson ? ' · +20 XP' : ' · +5 XP')}
                  </div>
                  <p>{lesson ? item.why : notes[id] || theme}</p>
                  <strong>
                    {alternative
                      ? alternative.san
                      : rows
                          .slice(1)
                          .map((v) => v.san)
                          .join(' ')}
                  </strong>
                </>
              ) : answer || reply ? (
                <>
                  <h3>
                    {reply
                      ? color(row.turn === 'w' ? 'b' : 'w') + ' đáp ' + row.san
                      : ply
                        ? 'Chính xác · ' + row.san
                        : 'Đúng ô rồi!'}
                  </h3>
                  <p>{lesson ? (ply ? frame[0] : prompt.why) : 'Đối thủ đang đáp lại…'}</p>
                </>
              ) : (
                <>
                  <span className="cb-kicker">
                    {picking
                      ? 'Quan sát'
                      : quiz
                        ? 'Câu hỏi cuối bài'
                        : lesson
                          ? player + ' đi · Bước ' + (ply / 2 + 1) + ' / ' + prompt.goals.length
                          : player + ' đi · Bước ' + (ply / 2 + 1) + ' / ' + Math.ceil(item.m.length / 2)}
                  </span>
                  <h3>{goal}</h3>
                  {quiz && (
                    <div className="cb-answers">
                      {answers.map((a) => (
                        <button
                          key={a}
                          onClick={() =>
                            a === item.choices[0] ? finish() : fail('Thử lại nhé. ' + prompt.cue)
                          }
                        >
                          {a}
                        </button>
                      ))}
                    </div>
                  )}
                  {error && <p className="cb-warning">{error}</p>}
                  {!!hint && <p>{quiz ? prompt.cue : lesson ? frame[0] : theme}</p>}
                </>
              )}
            </div>
            <div className="cb-actions">
              {done ? (
                <>
                  <Link className="cb-main" to={nextUrl || back}>
                    {nextUrl ? (lesson ? 'Bài tiếp theo' : 'Thế tiếp theo') : 'Hoàn tất'} →
                  </Link>
                  {linked && <Link to={exerciseUrl(linked)}>Thế áp dụng</Link>}
                  <button onClick={reset}>Làm lại</button>
                  <Link
                    to="/analysis"
                    state={{
                      start: item.f,
                      moves: alternative ? [...item.m.slice(0, ply - 1), alternative.last] : item.m,
                      title,
                      ply: 1,
                      autoReview: true,
                    }}
                  >
                    Phân tích sâu
                  </Link>
                </>
              ) : reply || answer ? (
                lesson && (
                  <button className="cb-main" onClick={advance}>
                    {ply === item.m.length ? 'Kiểm tra' : 'Tiếp tục'} →
                  </button>
                )
              ) : (
                <>
                  <button onClick={() => setHint(hint >= (quiz || picking ? 1 : 2) ? 0 : hint + 1)}>
                    {hint === 1 && step === 'move' ? 'Xem mũi tên' : hint ? 'Ẩn gợi ý' : 'Gợi ý'}
                  </button>
                  {!picking && <button onClick={reset}>Làm lại</button>}
                </>
              )}
            </div>
          </article>
          {lesson ? (
            <details className="cb-fold">
              <summary>Ghi chú giảng dạy</summary>
              {['core', 'why', 'drill', 'err', 'home'].map((k, i) => (
                <p key={k}>
                  <b>{['Kiến thức', 'Giải thích', 'Thực hành', 'Lỗi hay gặp', 'Bài về nhà'][i]}</b>
                  <br />
                  {item[k]}
                </p>
              ))}
            </details>
          ) : (
            <small>
              Thế cờ từ{' '}
              <a href={'https://lichess.org/training/' + item.id} target="_blank" rel="noreferrer">
                Lichess · {item.id}
              </a>
            </small>
          )}
        </div>
      </div>
    </>
  )
}
