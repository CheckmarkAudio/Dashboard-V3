import { useEffect, useState } from 'react'
import { taskToday } from '../lib/taskDates'

// Refresh on the minute boundary and on wake. All clients follow the
// studio's calendar, including on daylight-saving transition days.
export function useTaskToday() {
  const [today, setToday] = useState(() => taskToday())
  useEffect(() => {
    let timer: number
    const refresh = () => {
      window.clearTimeout(timer)
      setToday(taskToday())
      timer = window.setTimeout(refresh, 60_000 - (Date.now() % 60_000))
    }
    refresh()
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return today
}
