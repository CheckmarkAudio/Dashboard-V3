import { localDateKey } from '../dates.ts'

/** Monday-first 6x7 (or 5x7) grid of local day keys covering the month. */
export function monthGridDays(monthStart: Date): { key: string; day: number; inMonth: boolean }[] {
  const first = new Date(monthStart.getFullYear(), monthStart.getMonth(), 1, 12)
  const lead = (first.getDay() + 6) % 7
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const rows = Math.ceil((lead + daysInMonth) / 7)
  const out: { key: string; day: number; inMonth: boolean }[] = []
  for (let i = 0; i < rows * 7; i++) {
    const d = new Date(first.getFullYear(), first.getMonth(), 1 - lead + i, 12)
    out.push({ key: localDateKey(d), day: d.getDate(), inMonth: d.getMonth() === first.getMonth() })
  }
  return out
}
