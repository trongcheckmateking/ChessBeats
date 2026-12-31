import Notebook from '../study/Notebook.jsx'
import { useNotebook } from '../study/useNotebook.js'
import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ChessPiece } from '../components/ClassicPieces.jsx'
import { useSession } from '../context/SessionContext.jsx'
import { StudyLayout } from '../study/StudyBoard.jsx'
import { blank, readProgress, mergeProgress, recordAttempt, downloadText } from '../study/progress.js'
import Exercise from '../study/Exercise.jsx'
import lessons from '../study/data/lessons.json'
import course from '../study/data/course.json'
import themes from '../study/data/themes.json'
import { lessonUrl, exerciseUrl, selectPuzzles, numbers } from '../study/training.js'

const count = (v) => Object.keys(v).length
function ProgressTools({ progress, update }) {
  const [message, setMessage] = useState('')
  async function load(event) {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    try {
      if (file.size > 2_000_000) throw Error()
      const data = readProgress(JSON.parse(await file.text()))
      update(mergeProgress(progress, data))
      setMessage(`Đã gộp ${count(data.lessons)} bài học và ${count(data.done)} thế cờ từ tệp.`)
    } catch {
      setMessage('Không đọc được tiến độ. Hãy chọn tệp JSON MyChess v7 hoặc ChessBeats dưới 2 MB.')
    }
  }
  return (
    <details className="cb-fold">
      <summary>Tiến độ trên thiết bị · Nhập từ MyChess</summary>
      <p>Nhập các bài đã học và thế đã giải vào hồ sơ hiện tại. Tệp được đọc ngay trong trình duyệt.</p>
      <div className="cb-actions">
        <button
          onClick={() =>
            downloadText(
              JSON.stringify({ version: 1, data: progress }),
              'ChessBeats-tien-do.json',
              'application/json',
            )
          }
        >
          Tải tiến độ
        </button>
        <label>
          Nhập tệp JSON <input type="file" accept=".json" onChange={load} />
        </label>
      </div>
      <span role="status">{message}</span>
    </details>
  )
}
function CourseMap({ progress }) {
  const next = lessons.find((l) => !progress.lessons[l.i])
  const n = count(progress.lessons)
  return (
    <>
      <div className="cb-feature">
        <div>
          <span className="cb-kicker">
            {n} / 36 bài · {next ? 'Học tiếp' : 'Đã hoàn tất lộ trình'}
          </span>
          <h2>{next ? next.i + '. ' + next.title : 'Thử sức với thế cờ thực chiến'}</h2>
          <progress value={n} max={36} aria-label="Bài đã học" />
        </div>
        <Link className="cb-main" to={next ? lessonUrl(next.i) : '/learn/puzzles'}>
          {!n ? 'Bắt đầu' : next ? 'Tiếp tục' : 'Giải thế'} →
        </Link>
      </div>
      <div className="cb-units">
        {course.names.map((name, i) => {
          const unit = lessons.slice(i * 6, i * 6 + 6)
          return (
            <article key={name} className="cb-panel">
              <div className="cb-line">
                <ChessPiece code={['wP', 'wN', 'wB', 'wR', 'wQ', 'wK'][i]} size={37} />
                <h3>{name}</h3>
                <small>{unit.filter((l) => progress.lessons[l.i]).length} / 6</small>
              </div>
              {unit.map((l) => (
                <Link
                  className="cb-lesson"
                  key={l.i}
                  to={lessonUrl(l.i)}
                  aria-current={l === next ? 'step' : undefined}
                >
                  <span className={progress.lessons[l.i] ? 'cb-done' : ''}>
                    {progress.lessons[l.i] ? '✓' : l.i}
                  </span>
                  <span>{l.title}</span>
                  <span aria-hidden="true">›</span>
                </Link>
              ))}
              <div className="cb-line cb-exam">
                <small>Thử sức cuối chương</small>
                {course.exams[i].map((id, k) => (
                  <Link key={id} to={exerciseUrl(id)}>
                    {progress.done[id] ? '✓ ' : ''}Thế {k + 1}
                  </Link>
                ))}
              </div>
            </article>
          )
        })}
      </div>
    </>
  )
}
function PuzzleMap({ progress }) {
  const wrong = selectPuzzles('wrong', progress)
  const next = numbers.find((i) => !progress.done[i]) || 1
  const [number, setNumber] = useState(next)
  return (
    <>
      <div className="cb-feature">
        <div>
          <span className="cb-kicker">{count(progress.done)} / 1.200 thế · Lichess</span>
          <h2>{wrong.length ? 'Ôn lại ' + wrong.length + ' thế chưa vững' : 'Tìm nước đi quyết định'}</h2>
          <progress value={count(progress.done)} max="1200" aria-label="Thế đã giải" />
        </div>
        <Link className="cb-main" to={wrong.length ? exerciseUrl(wrong[0], 'wrong') : exerciseUrl(next)}>
          {wrong.length ? 'Ôn lỗi' : 'Giải tiếp'} →
        </Link>
      </div>
      <div className="cb-line cb-number">
        <h3>30 chủ đề</h3>
        <label>
          Thế số{' '}
          <input
            type="number"
            min="1"
            max="1200"
            value={number}
            onChange={(e) => setNumber(Number(e.target.value) || '')}
          />
        </label>
        {numbers.includes(number) && <Link to={exerciseUrl(number)}>Mở thế →</Link>}
      </div>
      <div className="cb-units">
        {Object.entries(themes).map(([key, [name]]) => {
          const ids = selectPuzzles(key, progress)
          const pending = ids.filter((id) => !progress.done[id])
          return (
            <Link className="cb-panel cb-theme" key={key} to={exerciseUrl(pending[0] || ids[0], key)}>
              <div className="cb-line">
                <h3>{name}</h3>
                <small>
                  {ids.length - pending.length}/{ids.length}
                </small>
              </div>
              <progress value={ids.length - pending.length} max={ids.length} aria-label={name} />
            </Link>
          )
        })}
      </div>
    </>
  )
}

function Learn({ mode, storageKey, userId }) {
  const book = useNotebook(userId)
  const due = book.cards.filter((c) => c.due <= book.today).length
  const { id: value } = useParams()
  const id = Number(value)
  const [params] = useSearchParams()
  const group = params.get('group') || ''
  const [attempt, setAttempt] = useState(0)
  const [warning, setWarning] = useState('')
  const [progress, setProgress] = useState(() => {
    try {
      return readProgress(JSON.parse(localStorage.getItem(storageKey)))
    } catch {
      return blank()
    }
  })
  function update(data) {
    setProgress(data)
    try {
      localStorage.setItem(storageKey, JSON.stringify({ version: 1, data }))
    } catch {
      setWarning('Trình duyệt chặn lưu tiến độ. Hãy tải tệp tiến độ trước khi đóng trang.')
    }
  }
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [value, mode, attempt])
  const header = (
    <header className="cb-header cb-line cb-learning-nav">
      <h1>Học cờ</h1>
      <span className="cb-kicker">{count(progress.lessons) * 20 + count(progress.done) * 5} XP</span>
      <nav className="cb-tabs">
        <Link to="/learn" aria-current={mode === 'lesson' ? 'page' : undefined}>
          Lộ trình
        </Link>
        <Link to="/learn/puzzles" aria-current={mode === 'puzzle' ? 'page' : undefined}>
          Giải thế
        </Link>
        <Link to="/learn/review" aria-current={mode === 'review' ? 'page' : undefined}>
          Sổ ôn{!!due && <span className="cb-due-count">{due}</span>}
        </Link>
      </nav>
    </header>
  )
  const exercise = Number.isInteger(id) && id > 0 && id <= (mode === 'lesson' ? lessons : numbers).length
  return (
    <StudyLayout>
      {warning && <p role="alert">{warning}</p>}
      {mode === 'review' ? (
        <Notebook book={book} header={header} />
      ) : exercise ? (
        <Exercise
          key={[mode, id, group, attempt].join('/')}
          mode={mode}
          id={id}
          group={group}
          progress={progress}
          record={(ok) => update(recordAttempt(progress, mode, id, ok))}
          reset={() => setAttempt((n) => n + 1)}
        />
      ) : (
        <>
          {header}
          {value && <p role="alert">Không tìm thấy bài số này. Hãy chọn lại trong danh sách.</p>}
          {mode === 'lesson' ? <CourseMap progress={progress} /> : <PuzzleMap progress={progress} />}
          <ProgressTools progress={progress} update={update} />
        </>
      )}
    </StudyLayout>
  )
}

export default function LearnPage({ mode = 'lesson' }) {
  const { user } = useSession()
  const key = 'chessbeats:study:1:' + (user?.id || 'guest')
  return <Learn key={key} userId={user?.id} mode={mode} storageKey={key} />
}
