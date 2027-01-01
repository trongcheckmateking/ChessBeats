import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Review,
  START,
  levels,
  parseNotation,
  prepareGame,
  searchOpenings,
  scanOrder,
  explain,
  annotatedPgn,
} from '../src/study/analysis.js'
import { cacheKey, hasScan, packScan, readScan } from '../src/study/scanCache.js'
import { blank, mergeProgress, readProgress, recordAttempt } from '../src/study/progress.js'
import { makePositions, selectPuzzles, dailyPuzzle, exerciseUrl, normalized } from '../src/study/training.js'
import { activityKey, readActivity, recordDay, tierOf, tiers, weekly } from '../src/study/activity.js'
import lessons from '../src/study/data/lessons.json' with { type: 'json' }
import frames from '../src/study/data/frames.json' with { type: 'json' }
import course from '../src/study/data/course.json' with { type: 'json' }
import paths from '../src/study/data/path.json' with { type: 'json' }
import puzzles from '../src/study/data/puzzles.json' with { type: 'json' }
import themes from '../src/study/data/themes.json' with { type: 'json' }
import samples from '../src/study/data/samples.json' with { type: 'json' }

test('all lesson diagrams, prompts, student moves and chapter links stay aligned', () => {
  assert.equal(lessons.length, 36)
  assert.equal(course.names.length, 6)
  lessons.forEach((l, i) => {
    assert.equal(i + 1, l.i)
    const game = prepareGame({ start: l.f, moves: l.m })
    assert.match(paths[i].target, /^[a-h][1-8]$/)
    assert.equal(paths[i].goals.length, Math.ceil(l.m.length / 2))
    assert.equal(game.rows.length, frames[i].length)
    assert.ok(frames[i].every(([text, marks]) => text && Array.isArray(marks)))
    assert.ok(l.choices.length >= 2 && l.choices.every(Boolean))
    assert.equal(l.choices.length, new Set(l.choices).size)
    if (course.ids[i]) assert.ok(puzzles[course.ids[i] - 1])
  })
  assert.ok(course.exams.flat().every((n) => puzzles[n - 1]))
  assert.ok(lessons[33].m.includes('c7c8r'))
})

test('all Lichess solutions replay, finish on student moves and cover 30 themes', () => {
  assert.equal(puzzles.length, 1200)
  assert.equal(new Set(puzzles.map((p) => p.id)).size, puzzles.length)
  assert.equal(Object.keys(themes).length, 30)
  for (const p of puzzles) {
    assert.ok(themes[p.t])
    assert.equal(p.m.length % 2, 1)
    assert.deepEqual(
      makePositions(p)
        .slice(1)
        .map((r) => r.last),
      p.m,
    )
  }
  for (const t of Object.keys(themes)) assert.equal(selectPuzzles(t, blank()).length, 40)
})

test('MyChess profile imports only valid IDs, merges progress and clears solved retries', () => {
  const prior = recordAttempt(blank(), 'lesson', 1, true)
  const imported = readProgress({
    version: 1,
    data: {
      name: 'private',
      lessons: { 2: true, 777: true },
      done: { 9: { next: 'later' }, 0: true },
      wrong: { 10: true },
    },
  })
  const merged = mergeProgress(prior, imported)
  assert.deepEqual(merged, { lessons: { 1: true, 2: true }, done: { 9: true }, wrong: { 10: true } })
  assert.equal(recordAttempt(merged, 'puzzle', 10, true).wrong[10], undefined)
  assert.deepEqual(selectPuzzles('wrong', merged), [10])
  assert.throws(() => readProgress({ version: 1, data: {} }))
  assert.throws(() => readProgress({ version: 2, data: blank() }))
})

test('PGN and FEN imports support black to move, promotions and invalid starts', () => {
  const fen = '8/8/8/8/8/6k1/4p3/K7 b - - 0 34'
  const text = '[SetUp "1"]\n[FEN "' + fen + '"]\n\n34... e1=R+ *'
  const pgn = parseNotation(text)
  assert.equal(pgn.start, fen)
  assert.equal(prepareGame(pgn).rows[1].title, '34… e1=R+')
  assert.equal(prepareGame(parseNotation(fen)).rows.length, 1)
  assert.equal(parseNotation('1. e4 e5 2. Nf3').moves[2], 'g1f3')
  assert.throws(() => parseNotation('1. e5'))
  assert.throws(() => parseNotation('8/8/8/8/8/8/4k3/4K3 w - - 0 1'))
  assert.throws(() => parseNotation('8/8/8/8/8/8/8/8 w - - 0 1'))
  assert.throws(() => prepareGame({ moves: Array(601).fill('e4') }))
  assert.ok(searchOpenings('B20').length)
  assert.equal(Review.positions(START, ['e4', 'e5', 'Nf3'])[3].book, true)
})

test('Opera sacrifice and f7 blunder use verified lines and can be retried from previous FEN', () => {
  for (const [i, s] of samples.entries()) {
    const { rows, scans, cursor } = prepareGame(s)
    const grades = rows.map((_, j) => Review.grade(rows, scans, j))
    const g = grades[cursor]
    assert.equal(g.kind, i ? 'blunder' : 'brilliant')
    assert.equal(g.best.pv[0], i ? 'g7g6' : 'b3b8')
    assert.match(explain(g, rows), i ? /Qxf7#/ : /Rd8#/)
    assert.equal(Review.replay(rows[cursor - 1].fen, g.best.pv, 1)[0].san, i ? 'g6' : 'Qb8+')
    assert.equal(Review.stats(grades, 'w').count, Math.ceil(s.moves.length / 2))
    assert.equal(Review.grade(rows, [], cursor), null)
    assert.equal(scans.at(-1).end, 'Chiếu hết')
    assert.deepEqual(scanOrder(rows, cursor, false), [cursor - 1, cursor])
    assert.equal(scanOrder(rows, cursor, true).length, rows.length - 1)
    assert.equal(scanOrder(rows, rows.length - 1, false).length, 1)
  }
})

test('annotated PGN round-trips both sample games with comments and preserves custom starts', () => {
  for (const game of samples) {
    const data = prepareGame(game)
    const grades = data.rows.map((_, i) => Review.grade(data.rows, data.scans, i))
    const pgn = annotatedPgn(data, grades)
    assert.match(pgn, /Biến đề xuất/)
    assert.deepEqual(parseNotation(pgn).moves, game.moves)
  }
  const data = prepareGame({ start: lessons[33].f, moves: lessons[33].m, white: 'A"]\n[test' })
  const parsed = parseNotation(annotatedPgn(data, []))
  assert.equal(parsed.start, lessons[33].f)
  assert.deepEqual(parsed.moves, lessons[33].m)
})

test('MultiPV ignores bounds and incomplete depths and normalizes black scores', () => {
  const feed = Review.collect('b', 2)
  feed('info depth 10 multipv 1 score cp 52 pv e7e5')
  feed('info depth 10 multipv 2 score cp 29 pv c7c5')
  feed('info depth 11 multipv 1 score cp 62 lowerbound pv e7e5')
  feed('info depth 11 multipv 1 score cp 65 pv e7e5')
  const res = feed('bestmove e7e5')
  assert.equal(res.depth, 10)
  assert.deepEqual(
    res.lines.map((l) => l.value),
    [-52, -29],
  )
  assert.equal(Review.label(res.lines[0]), '−0.52')
  assert.equal(Review.collect('w', 3)('bestmove e2e4'), null)
})

test('a saved partial review is scoped to the viewer, opening position and moves, without player names', () => {
  const game = prepareGame({ moves: ['e4', 'e5'], white: 'Test Player', autoReview: true })
  assert.equal(game.autoReview, true)
  const scan = { level: 'normal', depth: 13, lines: [{ value: 28, mate: 0, pv: ['e2e4', 'e7e5'] }] }
  const raw = packScan(game, 'normal', [scan, null, null])
  assert.notEqual(cacheKey('test-id'), cacheKey())
  assert.ok(!raw.includes('Test Player'))
  assert.deepEqual(readScan(raw, prepareGame({ moves: ['e2e4', 'e7e5'] }), levels), {
    scans: [scan, null, null],
    level: 'normal',
  })
  assert.equal(readScan(raw, prepareGame({ moves: ['e4', 'c5'] }), levels), null)
  const start = START.replace('KQkq', '-')
  assert.equal(readScan(raw, prepareGame({ start, moves: ['e4', 'e5'] }), levels), null)
  assert.equal(readScan(raw, { ...game, demo: true }, levels), null)
  assert.ok(hasScan(scan, 'normal'))
  assert.ok(!hasScan(scan, 'deep'))
  assert.ok(!hasScan(null, 'normal'))
})

test('review recovery ignores invalid entries and gets terminal positions from the board', () => {
  const game = prepareGame({ moves: ['f3', 'e5', 'g4', 'Qh4#'] })
  const scan = { level: 'fast', depth: 10, lines: [{ value: 26, mate: 0, pv: ['e2e4'] }] }
  const bad = { ...scan, lines: [{ value: 0, mate: 0, pv: ['zzzz'] }] }
  const raw = packScan(game, 'fast', [scan, bad, null, null, scan])
  assert.equal(readScan('not json', game, levels), null)
  assert.equal(readScan(raw.replaceAll('fast', 'unknown'), game, levels), null)
  const { scans } = readScan(raw, game, levels)
  assert.deepEqual(scans.slice(0, 4), [scan, null, null, null])
  assert.equal(scans[4].end, 'Chiếu hết')
  assert.ok(hasScan(scans[4], 'expert'))
})

test('daily goals count each exercise and one clean review per local day', () => {
  let state = readActivity({ goal: 3, tier: 'hard', days: { 614: 4, 998: 2, 1001: 2 } }, 1000)
  assert.deepEqual(state.days, { 998: 2 })
  for (const token of ['lesson:1', 'lesson:1', 'puzzle:1', 'review', 'review'])
    state = recordDay(state, token, 1000)
  assert.equal(weekly(state, 1000).total, 3)
  assert.equal(weekly(state, 1000).streak, 1)
  assert.deepEqual(
    weekly(state, 1000).days.map((d) => d.count),
    [0, 0, 0, 0, 2, 0, 3],
  )
  state = recordDay(state, 'lesson:1', 1001)
  assert.deepEqual(state.days[1000], 3)
  assert.equal(weekly(state, 1002).streak, 2)
  assert.equal(weekly(state, 1003).streak, 0)
  assert.equal(state.tier, 'hard')
  assert.equal(state.goal, 3)
  assert.notEqual(activityKey(1), activityKey())
  assert.deepEqual(readActivity({ goal: 66, tier: '__proto__', days: { 1000: ['bad'], 999: -2 } }, 1000), {
    goal: 1,
    tier: 'easy',
    days: {},
  })
})
test('daily rotation covers each legal puzzle once per tier, without repeats before wrapping', () => {
  const seen = new Set()
  for (const [i, tier] of tiers.entries()) {
    const ids = selectPuzzles('', blank(), tier)
    assert.equal(ids.length, [132, 549, 519][i])
    for (let day = 0; day < ids.length; day++) {
      const id = dailyPuzzle(day, tier)
      assert.equal(tierOf(puzzles[id - 1].r), tier)
      assert.equal(dailyPuzzle(day + ids.length, tier), id)
      assert.ok(!seen.has(id))
      seen.add(id)
    }
  }
  assert.equal(seen.size, 1200)
  assert.equal(dailyPuzzle(-33, 'other'), dailyPuzzle(-33, 'easy'))
})
test('topic, rating and retry filters agree with links and Vietnamese search', () => {
  const progress = recordAttempt(blank(), 'puzzle', 1, false)
  assert.deepEqual(selectPuzzles('wrong', progress, 'medium'), [1])
  assert.deepEqual(selectPuzzles('wrong', progress, 'easy'), [])
  assert.ok(selectPuzzles('mateIn1', progress, 'medium').includes(1))
  assert.equal(exerciseUrl(1, 'mateIn1', 'medium'), '/learn/puzzles/1?group=mateIn1&level=medium')
  assert.equal(exerciseUrl(1, '', 'bad'), '/learn/puzzles/1')
  assert.equal(normalized('  ĐÒN đôi '), 'don doi')
  assert.equal(normalized('THẾ CỜ'), 'the co')
})
