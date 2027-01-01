import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { PaletteButton } from '../components/BoardLooks.jsx'
import Icon from '../components/ActionIcon.jsx'
import StudyBoard from './StudyBoard.jsx'
import { makePositions } from './training.js'
import { labels, tiers } from './activity.js'
import puzzles from './data/puzzles.json' with { type: 'json' }
import themes from './data/themes.json'

export default function DailyPuzzle({ id, tier, changeTier, record, completed, already, english }) {
  const item = puzzles[id - 1]
  const rows = useMemo(() => makePositions(item), [item])
  const [ply, setPly] = useState(completed ? item.m.length : 0)
  const [flipped, setFlipped] = useState(rows[0].turn === 'b')
  const [hint, setHint] = useState(0)
  const [feedback, setFeedback] = useState('')
  const [alternative, setAlternative] = useState(null)
  const [earned, setEarned] = useState(false)
  const tr = (vi, en) => (english ? en : vi)
  const solved = !!alternative || ply === item.m.length
  const replying = !solved && ply % 2 === 1
  const row = alternative || rows[ply]
  const line = alternative ? [...item.m.slice(0, ply - 1), alternative.last] : item.m
  const label = rows[0].turn === 'w' ? tr('Trắng đi', 'White to move') : tr('Đen đi', 'Black to move')
  useEffect(() => {
    if (!replying) return
    const timer = setTimeout(() => setPly((n) => n + 1), 630)
    return () => clearTimeout(timer)
  }, [replying, ply])
  function play(move) {
    const mate = move.san.endsWith('#')
    if (move.lan !== item.m[ply] && !mate) {
      setFeedback(move.san + tr(' hợp lệ. Thử nước khác nhé.', ' is legal. Try another move.'))
      record('puzzle', id, false)
      return false
    }
    if (move.lan !== item.m[ply]) setAlternative({ fen: move.after, last: move.lan, san: move.san })
    setPly(ply + 1)
    setHint(0)
    setFeedback('')
    if (mate || ply + 1 === item.m.length) {
      setEarned(!already)
      record('puzzle', id, true)
    }
    return true
  }
  function restart() {
    setPly(0)
    setHint(0)
    setFeedback('')
    setAlternative(null)
    setEarned(false)
  }
  return (
    <section className="cb-daily" data-puzzle-id={id}>
      <div className="daily-title">
        <h1>{tr('Thế cờ hôm nay', 'Daily puzzle')}</h1>
        <select
          value={tier}
          onChange={(e) => changeTier(e.target.value)}
          aria-label={tr('Độ khó hôm nay', 'Daily difficulty')}
        >
          {tiers.map((v, i) => (
            <option value={v} key={v}>
              {english ? ['Beginner', 'Intermediate', 'Advanced'][i] : labels[v]}
            </option>
          ))}
        </select>
      </div>
      <div className="daily-bar">
        <strong>
          <i className={'turn-mark ' + rows[0].turn} />
          {label}
        </strong>
        <span>{item.r} Elo</span>
        <div className="daily-bar-tools">
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            aria-label={tr('Xoay bàn', 'Flip board')}
            title={tr('Xoay bàn', 'Flip board')}
          >
            <Icon name="flip" size={19} />
          </button>
          <PaletteButton />
        </div>
      </div>
      <div className={'daily-position' + (solved ? ' done' : '')}>
        <StudyBoard
          fen={row.fen}
          flipped={flipped}
          last={row.last}
          marks={hint && !solved && !replying ? [item.m[ply].slice(0, hint === 1 ? 2 : 4)] : []}
          onMove={solved || replying ? null : play}
          onIllegal={() => setFeedback(tr('Nước không hợp lệ. Hãy chọn lại.', 'Illegal move. Try again.'))}
        />
        {solved && earned && (
          <div className="win-sparks" aria-hidden="true">
            {Array.from({ length: 16 }, (_, i) => (
              <i key={i} style={{ '--index': i }} />
            ))}
          </div>
        )}
      </div>
      {solved ? (
        <div className="daily-answer" role="status">
          <div className="daily-result">
            <span>
              <Icon name="check" size={19} />
            </span>
            <div>
              <strong>
                {tr('Đã giải đúng', 'Solved')}
                {earned ? ' · +5 XP' : ''}
              </strong>
              <small>
                {rows
                  .slice(1, ply)
                  .map((r) => r.san)
                  .concat(row.san)
                  .join('  ')}
              </small>
            </div>
          </div>
          <div className="daily-after">
            <Link
              to="/analysis"
              state={{ start: item.f, moves: line, title: themes[item.t][0], autoReview: true, ply: 1 }}
            >
              {tr('Phân tích', 'Analyze')} <Icon name="next" size={17} />
            </Link>
            <button aria-label={tr('Làm lại', 'Retry')} title={tr('Làm lại', 'Retry')} onClick={restart}>
              <Icon name="history" size={18} />
            </button>
          </div>
        </div>
      ) : (
        <div className="daily-answer">
          <div role="status" className={feedback ? 'daily-error' : ''}>
            <strong>
              {feedback ||
                (replying
                  ? tr('Chính xác! Đối thủ đang đáp…', 'Correct! Waiting for the reply…')
                  : hint
                    ? tr('Quan sát ô được đánh dấu.', 'Look at the marked square.')
                    : tr('Tìm nước mạnh nhất', 'Find the best move'))}
            </strong>
            <small>
              {tr('Bước ', 'Step ')}
              {Math.floor(ply / 2) + 1}/{Math.ceil(item.m.length / 2)} · {tr('Thế ', 'Puzzle ')}#{id}
            </small>
          </div>
          <button
            className="daily-hint"
            disabled={replying}
            onClick={() => {
              setHint((hint + 1) % 3)
              setFeedback('')
            }}
          >
            <Icon name="bulb" size={18} />
            {hint === 0 ? tr('Gợi ý', 'Hint') : hint === 1 ? tr('Mũi tên', 'Arrow') : tr('Ẩn', 'Hide')}
          </button>
        </div>
      )}
      <a
        className="daily-credit"
        href={'https://lichess.org/training/' + item.id}
        target="_blank"
        rel="noreferrer"
      >
        Lichess · {item.id} ↗
      </a>
    </section>
  )
}
