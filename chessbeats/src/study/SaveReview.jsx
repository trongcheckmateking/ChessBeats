import { useState } from 'react'
import { Link } from 'react-router-dom'
import { fromAnalysis, positionId } from './notebook.js'

export default function SaveReview({ book, rows, scans, grades, indices, bulk = false }) {
  const [error, setError] = useState('')
  const saved = new Set(book.cards.map((c) => positionId(c.fen)))
  const missing = indices.filter((i) => !saved.has(positionId(rows[Math.max(0, i - 1)].fen)))
  function save() {
    try {
      const items = missing.map((i) => {
        const before = Math.max(0, i - 1)
        return fromAnalysis(rows[before], scans[before], grades[i])
      })
      book.add(items)
      setError('')
    } catch {
      setError('Chưa có biến hợp lệ để lưu. Hãy chấm lại thế này.')
    }
  }
  const icon = (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill={missing.length ? 'none' : 'currentColor'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1Z" />
    </svg>
  )
  return (
    <div className="cb-save">
      {missing.length ? (
        <button onClick={save} title={bulk ? 'Lưu các lỗi đang lọc' : 'Lưu thế trước nước đi để tự luyện'}>
          {icon}
          {bulk ? 'Lưu ' + missing.length + ' lỗi' : 'Lưu vào Sổ ôn'}
        </button>
      ) : (
        <Link className="cb-saved" to="/learn/review">
          {icon}Đã lưu · Mở Sổ ôn →
        </Link>
      )}
      {error && <small role="alert">{error}</small>}
    </div>
  )
}
