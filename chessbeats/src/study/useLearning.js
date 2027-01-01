import { useEffect, useState } from 'react'
import { blank, mergeProgress, readProgress, recordAttempt } from './progress.js'
import { studyKey, saveActivity, recordDay } from './activity.js'

function read(key) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? readProgress(JSON.parse(raw)) : blank()
  } catch {
    return blank()
  }
}
export function useLearning(userId) {
  const key = studyKey(userId)
  const [progress, setProgress] = useState(() => read(key))
  const [warning, setWarning] = useState('')
  useEffect(() => {
    function sync(e) {
      if (!e.key || e.key === key) setProgress(read(key))
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key])
  function update(data) {
    setProgress(data)
    try {
      localStorage.setItem(key, JSON.stringify({ version: 1, data }))
      setWarning('')
    } catch {
      setWarning('Trình duyệt chặn lưu tiến độ. Hãy tải tệp tiến độ trước khi đóng trang.')
    }
  }
  function record(mode, id, ok) {
    // Re-read just before a move so a lesson completed in another tab is retained.
    const latest = warning ? progress : read(key)
    update(recordAttempt(latest, mode, id, ok))
    if (ok && !saveActivity(userId, (prev) => recordDay(prev, mode + ':' + id))) {
      setWarning('Trình duyệt chưa lưu được lịch luyện tập.')
    }
  }
  return {
    progress,
    warning,
    record,
    importData: (data) => update(mergeProgress(warning ? progress : read(key), data)),
  }
}
