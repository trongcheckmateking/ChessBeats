import { performance } from 'node:perf_hooks'
import { Chess } from 'chess.js'
import { ReplayCache } from '../src/utils/replayCache.js'
import { buildReplayPositions } from '../src/utils/gameHistory.js'
import { pickBestMove } from '../src/utils/chessAi.js'
import { searchMove } from '../src/utils/moveSearch.js'
import { createMoveWorker } from './helpers/browser-worker.mjs'

const sans = Array.from({ length: 20 }, () => ['Nf3', 'Nf6', 'Ng1', 'Ng8']).flat()
function timeReplay(cached) {
  const cache = new ReplayCache()
  const start = performance.now()
  for (let length = 1; length <= sans.length; length++) {
    if (cached) cache.update(sans.slice(0, length))
    else buildReplayPositions(sans.slice(0, length))
  }
  return performance.now() - start
}
// Khởi động JIT trước khi đo. Đây là benchmark Node, không phải FPS trình duyệt.
timeReplay(false)
timeReplay(true)
const fullReplayMs = timeReplay(false)
const cachedReplayMs = timeReplay(true)
const fen = new Chess().fen()
let ticks = 0
const timer = setInterval(() => ticks++, 5)
let start = performance.now()
pickBestMove(fen, 'hard')
const synchronous = { durationMs: +(performance.now() - start).toFixed(2), timerTicks: ticks }
ticks = 0
start = performance.now()
await searchMove(fen, 'hard', { workerFactory: createMoveWorker })
const worker = { durationMs: +(performance.now() - start).toFixed(2), timerTicks: ticks }
clearInterval(timer)
console.log(JSON.stringify({ plies: sans.length, fullReplayMs: +fullReplayMs.toFixed(2), cachedReplayMs: +cachedReplayMs.toFixed(2), synchronous, worker, note: 'Node localhost; worker duration includes startup. Not browser FPS or Internet latency.' }, null, 2))
