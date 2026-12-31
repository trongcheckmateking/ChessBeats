// Each engine line is signed from White's point of view.
// The same parser and classifier are used for the browser, demo and regression tests.
export function makeReview(Chess, start, openings) {
  const side = (c) => (c === 'w' ? 1 : -1)
  const pvValue = (mate, cp) => (mate ? Math.sign(mate) * (20000 - Math.min(999, Math.abs(mate))) : cp)
  const probs = (cp) => 100 / (1 + Math.exp(-0.00368208 * cp))
  const label = (line) => {
    if (!line) return '…'
    if (line.end) return line.value ? (line.value > 0 ? '1–0' : '0–1') : '½–½'
    const v = line.mate || line.value
    return (
      (v > 0 ? '+' : v < 0 ? '−' : '') +
      (line.mate ? 'M' + Math.abs(line.mate) : (Math.abs(v) / 100).toFixed(2))
    )
  }
  function packet(line, turn) {
    if (line.includes('bound')) return
    const hit = line.match(/^info depth (\d+).*?multipv (\d+) score (cp|mate) (-?\d+).*? pv (.+)/)
    if (!hit) return
    const raw = Number(hit[4]) * side(turn),
      mate = hit[3] === 'mate' ? raw : 0,
      pv = hit[5].trim().split(/\s+/).slice(0, 14)
    if (!pv.every((m) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m))) return
    return { depth: +hit[1], rank: +hit[2], row: { value: pvValue(mate, raw), mate, pv } }
  }
  function collect(turn, count) {
    let snapshot = null,
      group = [],
      latest = null,
      d = 0
    return (line) => {
      if (line.startsWith('bestmove')) {
        let u = line.split(' ')[1]
        if (snapshot?.lines[0]?.pv[0] === u) return snapshot
        if (latest?.row.pv[0] === u) return { depth: latest.depth, lines: [latest.row] }
        return null
      }
      const z = packet(line, turn)
      if (!z) return
      if (z.rank === 1) {
        group = []
        d = z.depth
        latest = z
      }
      if (z.depth === d && z.rank === group.length + 1) group.push(z.row)
      if (group.length === count) snapshot = { depth: d, lines: group.slice() }
    }
  }
  const end = (b) =>
    b.isCheckmate()
      ? 'Chiếu hết'
      : b.isStalemate()
        ? 'Hòa bí'
        : b.isInsufficientMaterial()
          ? 'Thiếu lực lượng'
          : b.isThreefoldRepetition()
            ? 'Lặp thế ba lần'
            : b.isDrawByFiftyMoves()
              ? 'Quy tắc 50 nước'
              : ''
  const book = new Map(),
    prefixes = new Set()
  for (const v of openings) {
    book.set(v[2], v[0] + ' · ' + v[1])
    const line = v[2].split(' ')
    for (let j = 1; j <= line.length; j++) prefixes.add(line.slice(0, j).join(' '))
  }
  function positions(f, moves) {
    const b = new Chess(f),
      data = [],
      normal = f === start
    let op = '',
      path = '',
      m = null,
      num = 0
    for (let i = 0; i <= moves.length; i++) {
      if (i) {
        num = b.moveNumber()
        m = b.move(moves[i - 1])
        if (normal && i <= 50) path += (i > 1 ? ' ' : '') + m.lan
        op = book.get(path) || op
      }
      let ending = end(b)
      if (i < moves.length && ['Lặp thế ba lần', 'Quy tắc 50 nước'].includes(ending)) ending = ''
      const terminal = ending
        ? {
            depth: 0,
            end: ending,
            lines: [{ end: ending, value: b.isCheckmate() ? -20000 * side(b.turn()) : 0, mate: 0, pv: [] }],
          }
        : null
      data.push({
        fen: b.fen(),
        turn: b.turn(),
        m,
        num,
        title: m ? num + (m.color === 'b' ? '… ' : '. ') + m.san : 'Thế ban đầu',
        op,
        book: normal && i <= 50 && prefixes.has(path),
        count: b.moves().length,
        terminal,
      })
    }
    return data
  }
  function replay(f, pv, limit = 12) {
    let b = new Chess(f),
      list = []
    for (const u of pv.slice(0, limit)) {
      try {
        list.push(b.move(u))
      } catch {
        break
      }
    }
    return list
  }
  const weight = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
  function sacrifice(pos, after, move, line) {
    // A voluntary sacrifice must be accepted in the engine's own principal variation.
    // Exclude routine trades, pawn offers, forced moves, immediate equal recaptures.
    if (!line || pos.count <= 1 || move.promotion || !['n', 'b', 'r', 'q'].includes(move.piece)) return false
    const lost = weight[move.piece] - (weight[move.captured] || 0)
    if (lost < 2) return false
    const [take, back] = replay(after.fen, line.pv.slice(1), 2)
    if (!take || take.to !== move.to || take.captured !== move.piece) return false
    if (back?.captured && lost - weight[back.captured] < 2) return false
    if (move.captured && pos.m?.to === move.to && pos.m?.captured) return false
    return true
  }
  const classes = {
    brilliant: ['Thiên tài', '!!', '#16a99f', 'Thí quân có cơ sở, được kiểm tra bằng biến chính của máy.'],
    great: ['Xuất sắc', '!', '#368bd7', 'Tìm ra nước nổi bật, hơn rõ lựa chọn thứ hai.'],
    best: ['Tốt nhất', '★', '#7da641', 'Lựa chọn đầu tiên của máy, hoặc chiếu hết ngay.'],
    excellent: ['Rất tốt', '✓', '#5d9673', 'Gần ngang nước mạnh nhất.'],
    good: ['Tốt', '✓', '#759772', 'Giữ phần lớn lợi thế của thế cờ.'],
    book: ['Khai cuộc', '▤', '#ad855b', 'Trùng đường khai cuộc trong dữ liệu Lichess.'],
    forced: ['Bắt buộc', '□', '#888b97', 'Chỉ có một nước hợp lệ.'],
    inaccuracy: ['Chưa chính xác', '?!', '#dda127', 'Đánh mất một phần lợi thế.'],
    mistake: ['Sai lầm', '?', '#e77e35', 'Khiến thế cờ xấu đi rõ rệt.'],
    miss: ['Bỏ lỡ', '×', '#c85b73', 'Bỏ qua cơ hội thắng hoặc đòn chiếu hết.'],
    blunder: [
      'Sai lầm nghiêm trọng',
      '??',
      '#cf4540',
      'Đánh mất lợi thế lớn hoặc cho đối thủ đòn quyết định.',
    ],
  }
  const errors = ['blunder', 'miss', 'mistake', 'inaccuracy']
  function grade(rows, scan, i) {
    if (!i || !scan[i - 1] || !scan[i]) return null
    const a = rows[i - 1],
      b = rows[i],
      move = b.m,
      x = scan[i - 1],
      y = scan[i]
    const [best, next] = x.lines,
      actual = y.lines[0],
      sign = side(move.color)
    const played = x.lines.find((l) => l.pv[0] === move.lan) || x.played
    const exact = best.pv[0] === move.lan
    const compare = actual.end ? actual : played || actual
    const before = probs(sign * best.value),
      after = probs(sign * compare.value)
    const loss = exact ? 0 : Math.max(0, before - after)
    const gap = next ? Math.max(0, before - probs(sign * next.value)) : 0
    const mateNow = actual.end === 'Chiếu hết',
      winningMate = sign * best.mate > 0
    const missedMate = winningMate && !mateNow && sign * compare.mate <= 0 && after < 95
    const walkIntoMate = !exact && !best.mate && sign * compare.mate < 0
    const opportunity =
      i > 1 && scan[i - 2] && before >= 72 && probs(sign * scan[i - 2].lines[0].value) < 56 && after <= 57
    const sacrificeOk =
      exact &&
      !!next &&
      (x.depth >= 11 || winningMate) &&
      before >= 48 &&
      (gap >= 5 || (winningMate && !next.mate)) &&
      (!next.mate || next.mate * sign < 0) &&
      sacrifice(a, b, move, best)
    let kind
    if (a.count === 1) kind = 'forced'
    else if (mateNow) kind = 'best'
    else if (sacrificeOk) kind = 'brilliant'
    else if (exact && gap >= 10 && before >= 35 && x.depth >= 8 && !b.book) kind = 'great'
    else if ((walkIntoMate && before >= 18) || (loss >= 20 && after < 35)) kind = 'blunder'
    else if (missedMate || opportunity) kind = 'miss'
    else if (loss >= 20) kind = 'blunder'
    else if (loss >= 10) kind = 'mistake'
    else if (loss >= 5) kind = 'inaccuracy'
    else if (b.book) kind = 'book'
    else if (exact) kind = 'best'
    else if (loss < 2) kind = 'excellent'
    else kind = 'good'
    const accuracy = Math.max(0, Math.min(100, 100 * Math.exp(-0.047 * loss)))
    return {
      kind,
      i,
      move,
      best,
      next,
      actual,
      exact,
      compare,
      played,
      loss,
      gap,
      accuracy,
      missedMate,
      walkIntoMate,
      depth: x.depth,
      afterDepth: y.depth,
      before,
      after,
    }
  }
  function stats(grades, c) {
    const arr = grades.filter((g) => g && g.move.color === c),
      counts = {}
    let sum = 0,
      n = 0,
      weight = 0
    for (const g of arr) {
      counts[g.kind] = (counts[g.kind] || 0) + 1
      if (g.kind === 'forced') continue
      const w = 1 + Math.min(0.75, g.loss / 40)
      sum += g.accuracy * w
      weight += w
      n++
    }
    return {
      counts,
      count: arr.length,
      accuracy: n ? (sum / weight).toFixed(1) : '—',
      errors: errors.reduce((v, k) => v + (counts[k] || 0), 0),
    }
  }
  return { collect, packet, label, probs, positions, replay, grade, stats, classes, errors, side, sacrifice }
}
