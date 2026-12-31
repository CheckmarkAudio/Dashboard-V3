import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
import { useMemo } from 'react'
import { sessionTypeColor } from '../../lib/calendar/sessionColors'
import { monthGridDays } from '../../lib/calendar/monthGrid'
import './PhoneMonthCalendar.css'

export interface MonthBooking {
  id: string
  client: string
  date: string
  startTime: string
  type: string
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const MAX_CHIPS = 2

interface Props {
  monthStart: Date
  today: string
  selectedDate: string
  bookings: MonthBooking[]
  loading?: boolean
  onSelectDate: (key: string) => void
  onMonthChange: (delta: number) => void
  onToday: () => void
}

/**
 * Phone-only month view: seven equal columns that always fit the screen, every day a clearly bordered box,
 * compact colour-coded chips (max 2) and a +N overflow. Tapping a box selects the day (agenda renders below).
 */
export default function PhoneMonthCalendar({ monthStart, today, selectedDate, bookings, loading, onSelectDate, onMonthChange, onToday }: Props) {
  const days = useMemo(() => monthGridDays(monthStart), [monthStart])
  const byDate = useMemo(() => {
    const map = new Map<string, MonthBooking[]>()
    for (const b of bookings) {
      const list = map.get(b.date) ?? []
      list.push(b)
      map.set(b.date, list)
    }
    for (const list of map.values()) list.sort((a, b) => Number(a.type==='google')-Number(b.type==='google') || a.startTime.localeCompare(b.startTime))
    return map
  }, [bookings])
  const title = monthStart.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })

  return (
    <section className="pmc" aria-label={`Calendar, ${title}`}>
      <div className="pmc-head">
        <button type="button" className="pmc-nav focus-ring" aria-label="Previous month" onClick={() => onMonthChange(-1)}><ChevronLeft size={20} aria-hidden="true" /></button>
        <h2 className="pmc-title">{title}{loading && <Loader2 size={13} className="animate-spin" aria-label="Loading" />}</h2>
        <button type="button" className="pmc-today focus-ring" onClick={onToday}>Today</button>
        <button type="button" className="pmc-nav focus-ring" aria-label="Next month" onClick={() => onMonthChange(1)}><ChevronRight size={20} aria-hidden="true" /></button>
      </div>
      <div className="pmc-grid" role="grid">
        {WEEKDAYS.map((d, i) => <div key={i} className="pmc-dow" role="columnheader">{d}</div>)}
        {days.map((d) => {
          const list = byDate.get(d.key) ?? []
          const shown = list.slice(0, list.length > MAX_CHIPS ? MAX_CHIPS - 1 : MAX_CHIPS)
          const extra = list.length - shown.length
          const label = new Date(`${d.key}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
          return (
            <button
              key={d.key}
              type="button"
              role="gridcell"
              className="pmc-cell focus-ring"
              data-today={d.key === today || undefined}
              data-selected={d.key === selectedDate || undefined}
              data-out={!d.inMonth || undefined}
              aria-label={`${label}${list.length ? `, ${list.length} booking${list.length === 1 ? '' : 's'}` : ''}`}
              aria-pressed={d.key === selectedDate}
              onClick={() => onSelectDate(d.key)}
            >
              <span className="pmc-num">{d.day}</span>
              {shown.map((b) => {
                if(b.type==='google') return <span key={b.id} className="pmc-chip" style={{background:'rgba(112,151,211,.14)',border:'1px dashed #7795b9'}}>Busy</span>
                const color = sessionTypeColor(b.type)
                return <span key={b.id} className={`pmc-chip ${color.bg} ${color.border}`}><i className={color.accent} />{b.client}</span>
              })}
              {extra > 0 && <span className="pmc-more">+{extra}</span>}
            </button>
          )
        })}
      </div>
    </section>
  )
}
