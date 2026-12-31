import { useEffect, useRef, useState } from 'react'
import { StockfishClient } from '../utils/stockfish.js'
import { inspectPosition, levels, scanOrder } from './analysis.js'

export function useScan(game) {
  const worker = useRef(null)
  const [scans, setScans] = useState(game.scans)
  const [level, setLevel] = useState('normal')
  const [progress, setProgress] = useState(null)
  const [status, setStatus] = useState('')
  function stop() {
    const active = worker.current
    worker.current = null
    active?.terminate()
  }
  useEffect(() => stop, [])
  function cancel() {
    stop()
    setProgress(null)
    setStatus('Đã dừng. Các thế đã chấm vẫn xem lại được.')
  }
  async function run(ply, all) {
    if (worker.current) return
    const engine = new StockfishClient()
    const queue = scanOrder(game.rows, ply, all)
    const settings = levels[level]
    worker.current = engine
    setStatus('')
    setProgress({ done: 0, total: queue.length })
    try {
      for (const [index, i] of queue.entries()) {
        const result = await inspectPosition(engine, game.rows[i], settings)
        if (worker.current !== engine) return
        setScans((old) => {
          const next = old.slice()
          next[i] = result
          return next
        })
        setProgress({ done: index + 1, total: queue.length })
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
  return { scans, progress, status, level, setLevel, run, cancel }
}
