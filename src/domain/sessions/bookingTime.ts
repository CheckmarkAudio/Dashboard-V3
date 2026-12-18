// Add `delta` minutes to an "HH:mm" string and clamp to the day.
export function shiftClock(value: string, deltaMin: number): string {
  const [h = 0, m = 0] = value.split(':').map((n) => Number(n) || 0)
  let total = h * 60 + m + deltaMin
  if (total < 0) total = 0
  if (total > 23 * 60 + 45) total = 23 * 60 + 45
  const nh = Math.floor(total / 60)
  const nm = total % 60
  return `${nh.toString().padStart(2, '0')}:${nm.toString().padStart(2, '0')}`
}

// Difference in minutes between two "HH:mm" strings.
export function clockDiff(start: string, end: string): number {
  const [sh = 0, sm = 0] = start.split(':').map((n) => Number(n) || 0)
  const [eh = 0, em = 0] = end.split(':').map((n) => Number(n) || 0)
  return eh * 60 + em - (sh * 60 + sm)
}
