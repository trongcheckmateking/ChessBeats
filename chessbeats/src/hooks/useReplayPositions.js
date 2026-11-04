import { useMemo, useRef } from 'react'
import { ReplayCache } from '../utils/replayCache.js'

export default function useReplayPositions(sans) {
  const cache = useRef(null)
  if (!cache.current) cache.current = new ReplayCache()
  const key = sans.join('|')
  return useMemo(() => cache.current.update(sans), [key])
}
