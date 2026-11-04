import { useCallback, useState } from 'react'

// Kết quả gắn với cả mã ván và lịch sử, tránh hiện nhãn của ván trước.
export default function useMoveReview(gameKey) {
  const [analysis, setAnalysis] = useState(null)
  const onRowsChange = useCallback(rows => setAnalysis({ key: gameKey, rows }), [gameKey])
  return { analysisRows: analysis?.key === gameKey ? analysis.rows : [], onRowsChange }
}
