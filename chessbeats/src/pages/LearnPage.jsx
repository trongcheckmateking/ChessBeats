import Icon from '../components/ActionIcon.jsx'
import { useLearning } from '../study/useLearning.js'
import { labels, tiers, studyKey } from '../study/activity.js'
import puzzles from '../study/data/puzzles.json' with { type: 'json' }
import PuzzlePreview, { PreviewPieces } from '../study/PuzzlePreview.jsx'
import Notebook from '../study/Notebook.jsx'
import { useNotebook } from '../study/useNotebook.js'
import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ChessPiece } from '../components/ClassicPieces.jsx'
import { useSession } from '../context/SessionContext.jsx'
import { StudyLayout } from '../study/StudyBoard.jsx'
import { readProgress, downloadText } from '../study/progress.js'
import Exercise from '../study/Exercise.jsx'
import lessons from '../study/data/lessons.json'
import course from '../study/data/course.json'
import themes from '../study/data/themes.json'
import { lessonUrl, exerciseUrl, selectPuzzles, numbers, normalized } from '../study/training.js'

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
      update(data)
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
function Finder({ name, query, onChange, children }) {
  return (
    <div className="cb-finder">
      <div className="cb-search-box">
        <Icon name="search" size={19} />
        <input
          type="search"
          maxLength={90}
          aria-label={name}
          placeholder={name}
          value={query}
          onChange={(e) => onChange(e.target.value)}
        />
        {query && (
          <button aria-label="Xóa tìm kiếm" onClick={() => onChange('')}>
            <Icon name="close" size={17} />
          </button>
        )}
      </div>
      {children}
    </div>
  )
}
function CourseMap({ progress }) {
  const [query, setQuery] = useState('')
  const filtered = lessons.filter((l) =>
    normalized(course.names[Math.floor((l.i - 1) / 6)] + ' ' + l.title + ' bài ' + l.i).includes(
      normalized(query),
    ),
  )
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
      <Finder name="Tìm bài học hoặc chương" query={query} onChange={setQuery}>
        <small role="status">
          {filtered.length ? filtered.length + ' bài học' : 'Không tìm thấy bài học nào.'}
        </small>
      </Finder>
      <div className="cb-units">
        {course.names.map((name, i) => {
          const unit = lessons.slice(i * 6, i * 6 + 6)
          const visible = unit.filter((l) => filtered.includes(l))
          if (!visible.length) return null
          return (
            <article key={name} className="cb-panel">
              <div className="cb-line">
                <ChessPiece code={['wP', 'wN', 'wB', 'wR', 'wQ', 'wK'][i]} size={37} />
                <h3>{name}</h3>
                <small>{unit.filter((l) => progress.lessons[l.i]).length} / 6</small>
              </div>
              <div className="cb-unit-progress" aria-hidden="true">
                {unit.map((l) => (
                  <i key={l.i} className={progress.lessons[l.i] ? 'is-done' : ''} />
                ))}
              </div>
              {visible.map((l) => (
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
function PuzzleMap({ progress, level, changeLevel }) {
  const [query, setQuery] = useState('')
  const wrong = selectPuzzles('wrong', progress, level)
  const available = selectPuzzles('', progress, level)
  const solved = available.filter((i) => progress.done[i]).length
  const next = available.find((i) => !progress.done[i]) || available[0]
  const [selected, setSelected] = useState(null)
  const number = selected ?? next
  const selectedLevel = available.includes(number) ? level : ''
  const visible = Object.entries(themes)
    .filter(([, [name]]) => normalized(name).includes(normalized(query)))
    .map(([key, [name]]) => ({ key, name, ids: selectPuzzles(key, progress, level) }))
    .filter(({ ids }) => ids.length)
  return (
    <>
      <div className="cb-feature">
        <div>
          <span className="cb-kicker">
            {solved} / {level ? available.length : '1.200'} thế · {labels[level] || 'Lichess'}
          </span>
          <h2>{wrong.length ? 'Ôn lại ' + wrong.length + ' thế chưa vững' : 'Tìm nước đi quyết định'}</h2>
          <progress value={solved} max={available.length} aria-label="Thế đã giải" />
        </div>
        <Link
          className="cb-main"
          to={wrong.length ? exerciseUrl(wrong[0], 'wrong', level) : exerciseUrl(next, '', level)}
        >
          {wrong.length ? 'Ôn lỗi' : 'Giải tiếp'} →
        </Link>
      </div>
      <Finder name="Tìm chủ đề" query={query} onChange={setQuery}>
        <select
          value={level}
          aria-label="Độ khó thế cờ"
          onChange={(e) => {
            setSelected(null)
            changeLevel(e.target.value)
          }}
        >
          <option value="">Mọi cấp độ</option>
          {tiers.map((t) => (
            <option key={t} value={t}>
              {labels[t]}
            </option>
          ))}
        </select>
      </Finder>
      <div className="cb-line cb-number">
        <h3 role="status">{visible.length} chủ đề</h3>
        <label>
          Thế số{' '}
          <input
            type="number"
            min="1"
            max="1200"
            value={number}
            onChange={(e) => setSelected(Number(e.target.value) || '')}
          />
        </label>
        {numbers.includes(number) && <Link to={exerciseUrl(number, '', selectedLevel)}>Mở thế →</Link>}
      </div>
      <PreviewPieces />
      <div className="cb-units cb-puzzle-list">
        {!visible.length && (
          <div role="status">Chưa có chủ đề phù hợp. Hãy thử từ khóa khác hoặc chọn mọi cấp độ.</div>
        )}
        {visible.map(({ key, name, ids }) => {
          const pending = ids.filter((id) => !progress.done[id])
          const id = pending[0] || ids[0]
          const puzzle = puzzles[id - 1]
          return (
            <Link className="cb-panel cb-theme" key={key} to={exerciseUrl(id, key, level)}>
              <PuzzlePreview fen={puzzle.f} />
              <section>
                <h3>{name}</h3>
                <small>
                  {ids.length - pending.length}/{ids.length} thế <span>·</span> {puzzle.r} Elo
                </small>
                <progress value={ids.length - pending.length} max={ids.length} aria-label={name} />
              </section>
              <Icon name="arrow" size={17} />
            </Link>
          )
        })}
      </div>
    </>
  )
}

function Learn({ mode, userId }) {
  const book = useNotebook(userId)
  const due = book.cards.filter((c) => c.due <= book.today).length
  const { id: value } = useParams()
  const id = Number(value)
  const [params, setParams] = useSearchParams()
  const level = tiers.includes(params.get('level')) ? params.get('level') : ''
  const group = params.get('group') || ''
  const [attempt, setAttempt] = useState(0)
  const { progress, warning, record, importData } = useLearning(userId)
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
          key={[mode, id, group, level, attempt].join('/')}
          mode={mode}
          id={id}
          group={group}
          level={level}
          progress={progress}
          record={(ok) => record(mode, id, ok)}
          reset={() => setAttempt((n) => n + 1)}
        />
      ) : (
        <>
          {header}
          {value && <p role="alert">Không tìm thấy bài số này. Hãy chọn lại trong danh sách.</p>}
          {mode === 'lesson' ? (
            <CourseMap progress={progress} />
          ) : (
            <PuzzleMap
              progress={progress}
              level={level}
              changeLevel={(v) => setParams(v ? { level: v } : {}, { replace: true })}
            />
          )}
          <ProgressTools progress={progress} update={importData} />
        </>
      )}
    </StudyLayout>
  )
}

export default function LearnPage({ mode = 'lesson' }) {
  const { user } = useSession()
  const key = studyKey(user?.id)
  return <Learn key={key} userId={user?.id} mode={mode} />
}
