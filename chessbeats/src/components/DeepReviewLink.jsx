import { Button } from '@mui/material'
import { Link } from 'react-router-dom'
import { t } from '../i18n/locale.js'
import UiIcon from './UiIcon.jsx'

export default function DeepReviewLink({ moves, white, black, result, ply, variant = 'outlined', ...props }) {
  if (!moves?.length) return null
  return (
    <Button
      component={Link}
      to="/analysis"
      state={{ moves, white, black, result, ply, autoReview: true }}
      startIcon={<UiIcon name="chart" size={18} />}
      variant={variant}
      {...props}
    >
      {t('Phân tích sâu')}
    </Button>
  )
}
