import { t as translate } from "../i18n/locale.js";
import { Card, CardContent, Typography } from '@mui/material';
export default function StatCard({
  label,
  value,
  helper
}) {
  return <Card className="stat-card" sx={{
    height: '100%'
  }}>
      <CardContent>
        <Typography variant="h4" className="stat-card-value">{translate(value)}</Typography>
        <Typography fontWeight={800}>{translate(label)}</Typography>
        {translate(helper && <Typography variant="body2" color="text.secondary" sx={{
        mt: 0.5
      }}>
            {translate(helper)}
          </Typography>)}
      </CardContent>
    </Card>;
}
