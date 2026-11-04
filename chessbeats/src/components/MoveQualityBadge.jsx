import { memo } from 'react'
import { getMoveBadge } from '../utils/moveBadge.js'
import { t, useLanguage } from '../i18n/locale.js'

export default memo(function MoveQualityBadge({ move, fen, orientation }) {
  useLanguage()
  const badge = getMoveBadge(move, fen, orientation)
  if (!badge) return null
  return <span className="move-quality-cell" style={{ left: `${badge.column * 12.5}%`, top: `${badge.row * 12.5}%` }}>
    <span className="move-quality-badge" role="img" aria-label={`${move.played}: ${t(badge.title)}`} title={`${move.played}: ${t(badge.title)}`} style={{ backgroundColor: badge.color }} data-quality={badge.title} data-square={move.to}>
      {badge.symbol}
    </span>
  </span>
})
