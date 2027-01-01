import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTheme } from '@mui/material/styles'
import { Chess } from 'chess.js'
import Icon, { Emblem } from '../components/ActionIcon.jsx'
import KnightArt from '../components/KnightArt.jsx'
import { useSession } from '../context/SessionContext.jsx'
import { useLanguage } from '../i18n/locale.js'
import { getGameOutcome, outcomeForPlayer } from '../utils/gameHistory.js'
import { readActiveGame } from '../utils/storage.js'
import useAccountHistory from '../hooks/useAccountHistory.js'
import { useLearning } from '../study/useLearning.js'
import { useNotebook } from '../study/useNotebook.js'
import {
  activityEvent,
  activityKey,
  goals,
  readLocalActivity,
  saveActivity,
  weekly,
} from '../study/activity.js'
import { dailyPuzzle, exerciseUrl, lessonUrl, selectPuzzles } from '../study/training.js'
import lessons from '../study/data/lessons.json'
import DailyPuzzle from '../study/DailyPuzzle.jsx'
import './home.css'

function ongoing() {
  const game = readActiveGame()
  if (!game?.sanMoves?.length) return false
  try {
    const chess = new Chess()
    for (const san of game.sanMoves) chess.move(san)
    return getGameOutcome(chess, game.manualOutcome, game.whiteTime, game.blackTime).result === '*'
  } catch {
    return false
  }
}
function QuickPlay({ tr }) {
  const [resume] = useState(ongoing)
  return (
    <div className="home-quick">
      <Link className="quick-online" to="/online">
        <KnightArt />
        <span>
          <Icon name="world" size={18} />
          ChessBeats
        </span>
        <strong>
          {tr('Chơi trực tuyến', 'Play online')} <Icon name="next" size={24} />
        </strong>
      </Link>
      <div className="quick-offline">
        {resume ? (
          <Link to="/play">
            <Icon name="play" />
            {tr('Tiếp tục ván đấu', 'Resume game')} <Icon name="next" />
          </Link>
        ) : (
          <>
            <Link to="/play" state={{ opponent: 'easy' }}>
              <Icon name="bot" />
              {tr('Chơi với máy', 'Computer')}
            </Link>
            <Link to="/play" state={{ opponent: 'human' }}>
              <Icon name="people" />
              {tr('Hai người', 'Two players')}
            </Link>
          </>
        )}
      </div>
    </div>
  )
}
function Tracker({ activity, change, today, tr }) {
  const { days, total, streak } = weekly(activity, today)
  const [show, setShow] = useState(false)
  const target = activity.goal
  return (
    <article className="home-module home-track">
      <div className="home-caption">
        <h2>{tr('Nhịp luyện tập', 'Training rhythm')}</h2>
        <span className="daily-flame">
          <Icon name="fire" size={18} />
          {streak} {tr('ngày', streak === 1 ? 'day' : 'days')}
        </span>
      </div>
      <div className="training-week">
        {days.map(({ date, count }) => {
          const d = new Date(date * 86400000)
          const dow = d.getUTCDay()
          const name = d.toLocaleDateString(tr('vi-VN', 'en-US'), {
            day: 'numeric',
            month: 'numeric',
            timeZone: 'UTC',
          })
          return (
            <div
              key={date}
              className={count ? 'trained' : ''}
              aria-current={date === today ? 'date' : undefined}
              title={name + ' · ' + count + ' ' + tr('lượt', 'tasks')}
              aria-label={name + ' · ' + count + ' ' + tr('lượt', 'tasks')}
            >
              <span>
                {
                  tr(['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'], ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'])[
                    dow
                  ]
                }
              </span>
              <b>{count ? <Icon name="check" size={17} /> : d.getUTCDate()}</b>
            </div>
          )
        })}
      </div>
      <button className="home-goal" aria-expanded={show} onClick={() => setShow((v) => !v)}>
        <span>
          <Icon name="goal" size={17} />
          {tr('Mục tiêu hôm nay', 'Daily goal')}
        </span>
        <b>
          {total}/{target} {tr('lượt', 'tasks')} <Icon name="down" size={16} />
        </b>
      </button>
      <progress
        max={target}
        value={Math.min(target, total)}
        aria-label={tr('Tiến độ hôm nay', 'Daily progress')}
      />
      {show && (
        <div className="goal-editor">
          <div>
            {goals.map((n) => (
              <button
                key={n}
                aria-pressed={n === target}
                onClick={() => {
                  change({ goal: n })
                  setShow(false)
                }}
              >
                {n} {tr('lượt', n === 1 ? 'task' : 'tasks')}
              </button>
            ))}
          </div>
          <small>
            {tr(
              'Mỗi bài học và thế giải đúng tính một lần mỗi ngày. Tự giải đúng trong Sổ ôn tính thêm tối đa một lượt. Luyện mỗi ngày để giữ chuỗi.',
              'Each lesson and puzzle counts once per day. Solve independently in your notebook for one more task. Practice every day to maintain your streak.',
            )}
          </small>
        </div>
      )}
    </article>
  )
}
function Shortcut({ icon, title, desc, to, state, tint }) {
  return (
    <Link className="home-shortcut" to={to} state={state}>
      <i className={tint}>
        <Icon name={icon} size={21} />
      </i>
      <div>
        <b>{title}</b>
        <small>{desc}</small>
      </div>
      <Icon name="arrow" size={17} />
    </Link>
  )
}
function Launchpad({ user, english }) {
  const tr = (vi, en) => (english ? en : vi)
  const { progress, record, warning } = useLearning(user?.id)
  const { cards, today } = useNotebook(user?.id)
  const { games } = useAccountHistory()
  const [activity, setActivity] = useState(() => readLocalActivity(user?.id, today))
  const [error, setError] = useState(false)
  useEffect(() => {
    function sync(e) {
      if (!e?.key || e.key === activityKey(user?.id)) setActivity(readLocalActivity(user?.id, today))
    }
    sync()
    window.addEventListener(activityEvent, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(activityEvent, sync)
      window.removeEventListener('storage', sync)
    }
  }, [user?.id, today])
  function change(values) {
    setActivity((prev) => ({ ...prev, ...values }))
    setError(!saveActivity(user?.id, (prev) => ({ ...prev, ...values }), today))
  }
  const puzzleId = dailyPuzzle(today, activity.tier)
  const solved = !!activity.days[today]?.includes('puzzle:' + puzzleId)
  const learned = Object.keys(progress.lessons).length
  const puzzles = Object.keys(progress.done).length
  const xp = learned * 20 + puzzles * 5
  const lesson = lessons.find((l) => !progress.lessons[l.i])
  const later = cards.filter((c) => c.due <= today).length
  const mistakes = selectPuzzles('wrong', progress)
  const recent = games.find((g) => g.result !== '*' && g.sanMoves?.length)
  const completed = games.filter((g) => g.result !== '*')
  const wins = completed.filter((g) => outcomeForPlayer(g) === 'win').length
  const draws = completed.filter((g) => outcomeForPlayer(g) === 'draw').length
  const winRate = completed.length ? Math.round((wins / completed.length) * 100) : 0
  const date = new Date(today * 86400000).toLocaleDateString(tr('vi-VN', 'en-GB'), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
  const currentTheme = useTheme().palette.mode
  return (
    <section className={'cb-study cb-home cb-' + currentTheme}>
      <header className="home-top">
        <div className="home-identity">
          <Emblem size={31} />
          <b>
            Chess<span>Beats</span>
          </b>
        </div>
        <div className="home-date">{date}</div>
        <Link to="/learn" className="home-xp" aria-label={xp + ' XP'}>
          <Icon name="bolt" size={17} />
          {xp} XP
        </Link>
        {user && (
          <Link className="home-avatar" to="/account" aria-label={user.name}>
            {user.name?.slice(0, 1).toUpperCase()}
          </Link>
        )}
      </header>
      {(warning || error) && (
        <p className="cb-warning" role="alert">
          {warning || tr('Tùy chọn chỉ áp dụng cho lần mở này.', 'Preferences could not be saved.')}
        </p>
      )}
      <div className="home-columns">
        <DailyPuzzle
          id={puzzleId}
          key={today + '-' + puzzleId}
          tier={activity.tier}
          changeTier={(tier) => change({ tier })}
          record={record}
          completed={solved}
          already={!!progress.done[puzzleId]}
          english={english}
        />
        <aside className="home-side">
          <QuickPlay tr={tr} />
          <Tracker activity={activity} change={change} today={today} tr={tr} />
          <section className="home-module home-training">
            <div className="home-caption">
              <h2>{tr('Góc học tập', 'Study room')}</h2>
              <Link to="/learn">
                {learned}/36 {tr('bài', 'lessons')}
              </Link>
            </div>
            <Shortcut
              icon="learn"
              tint="violet"
              to={lesson ? lessonUrl(lesson.i) : '/learn'}
              title={lesson ? tr('Học tiếp', 'Continue learning') : tr('Xem lại bài học', 'Review lessons')}
              desc={
                lesson
                  ? tr('Bài ' + lesson.i + ' · ' + lesson.title, 'Lesson ' + lesson.i + ' · ' + lesson.title)
                  : tr('Đã hoàn thành lộ trình', 'Course completed')
              }
            />
            <Shortcut
              icon="puzzle"
              tint="gold"
              to={mistakes.length ? exerciseUrl(mistakes[0], 'wrong') : '/learn/puzzles'}
              title={tr('Giải thế cờ', 'Puzzles')}
              desc={
                mistakes.length
                  ? mistakes.length + tr(' thế cần sửa', ' puzzles to retry')
                  : puzzles + tr(' / 1.200 thế đã giải', ' / 1,200 puzzles solved')
              }
            />
            <Shortcut
              icon="bookmark"
              tint="blue"
              to="/learn/review"
              title={tr('Sổ ôn', 'Notebook')}
              desc={
                later
                  ? later + tr(' thế đến hạn', ' due today')
                  : tr('Luyện lại và nhận bài tập', 'Review and import assignments')
              }
            />
          </section>
          {recent && (
            <Link
              className="home-module home-last"
              to="/analysis"
              state={{
                moves: recent.sanMoves,
                white: recent.white,
                black: recent.black,
                result: recent.result,
                autoReview: true,
              }}
            >
              <Icon name="review" size={22} />
              <div>
                <b>{tr('Phân tích ván gần nhất', 'Review last game')}</b>
                <small>
                  {recent.white} · {recent.black} · {recent.result}
                </small>
              </div>
              <Icon name="arrow" size={18} />
            </Link>
          )}
        </aside>
      </div>
      {!!completed.length && (
        <Link className="home-results" to="/dashboard">
          <Icon name="stats" />
          <strong>
            {completed.length} {tr('ván', 'games')}
          </strong>
          <span>
            {wins} {tr('thắng', 'wins')} · {draws} {tr('hòa', 'draws')} · {winRate}%{' '}
            {tr('tỉ lệ thắng', 'win rate')}
          </span>
          <Icon name="arrow" size={17} />
        </Link>
      )}
    </section>
  )
}
export default function HomePage() {
  const { user } = useSession()
  const english = useLanguage() === 'en'
  return <Launchpad key={user?.id ?? 'guest'} user={user} english={english} />
}
