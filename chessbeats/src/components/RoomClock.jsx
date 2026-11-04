import { memo, useEffect, useState } from 'react'
import { formatClock } from '../utils/clock.js'

function useTick(active) {
  const [, tick] = useState(0)
  useEffect(() => {
    if (!active) return undefined
    const timer = setInterval(() => tick(n => n + 1), 200)
    return () => clearInterval(timer)
  }, [active])
}

// Chỉ đồng hồ render theo nhịp; cả phòng không cần render lại.
export const RoomClock = memo(function RoomClock({ clock, color, serverNow }) {
  const active = clock?.running === color
  useTick(active)
  const remaining = Math.max(0, (clock?.[color] || 0) - (active ? serverNow() - clock.serverNow : 0))
  return <div className={`clock ${active ? 'active' : ''} ${active && remaining < 20000 ? 'low' : ''}`}>{formatClock(remaining)}</div>
})

export function ReconnectCountdown({ deadline, serverNow }) {
  useTick(Boolean(deadline))
  return Math.max(0, Math.ceil(((deadline || 0) - serverNow()) / 1000))
}
