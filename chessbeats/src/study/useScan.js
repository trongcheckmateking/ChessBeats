import { useEffect, useRef, useState } from 'react'
import { StockfishClient } from '../utils/stockfish.js'
import { inspectPosition, levels, scanOrder } from './analysis.js'
import { cacheKey, hasScan, readScan, packScan } from './scanCache.js'

export function useScan(game, userId) {
  const key = cacheKey(userId)
  const [saved] = useState(() => {
    try {
      return readScan(sessionStorage.getItem(key), game, levels)
    } catch {
      return null
    }
  })
  const worker = useRef(null)
  const [scans, setScans] = useState(saved?.scans || game.scans)
  const [level, setLevel] = useState(saved?.level || 'normal')
  const [progress, setProgress] = useState(null)
  const [status, setStatus] = useState(saved ? 'Đã mở lại kết quả chấm trong thẻ này.' : '')
  const [storageWarning, setStorageWarning] = useState(false)
  const available = scans.filter((r) => !r?.end && hasScan(r, level)).length
  const full = scans.every((r) => hasScan(r, level))
  const resume = available > 0 && !full
  function stop() {
    const active = worker.current
    worker.current = null
    active?.terminate()
  }
  useEffect(() => {
    // Only a deliberate link starts analysis. Refreshing does not restart a stopped job.
    if (game.autoReview && !game.demo && !full) run(game.cursor, true)
    return stop
  }, [game])
  function cancel() {
    stop()
    setProgress(null)
    setStatus('Đã dừng. Có thể tiếp tục từ các thế còn lại.')
  }
  async function run(ply, all) {
    if (worker.current) return
    const engine = new StockfishClient()
    const queue = scanOrder(game.rows, ply, all).filter((i) => !all || !resume || !hasScan(scans[i], level))
    const settings = levels[level]
    worker.current = engine
    setStatus('')
    const offset = all && resume ? available : 0
    const total = queue.length + offset
    setProgress({ done: offset, total })
    let snapshot = scans
    try {
      for (const [index, i] of queue.entries()) {
        const result = await inspectPosition(engine, game.rows[i], settings)
        if (worker.current !== engine) return
        snapshot = snapshot.slice()
        snapshot[i] = { ...result, level }
        setScans(snapshot)
        if (!game.demo) {
          try {
            sessionStorage.setItem(key, packScan(game, level, snapshot))
          } catch {
            setStorageWarning(true)
          }
        }
        setProgress({ done: index + 1 + offset, total })
      }
      setStatus(all ? 'Đã chấm xong toàn bộ ván.' : 'Đã phân tích xong vị trí đã chọn.')
    } catch (err) {
      if (worker.current === engine) setStatus(err.message)
    } finally {
      if (worker.current === engine) {
        stop()
        setProgress(null)
      }
    }
  }
  return { scans, progress, status, level, setLevel, run, cancel, resume, full, storageWarning }
}
