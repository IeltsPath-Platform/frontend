export const skillLabels: Record<string, string> = { LISTENING: 'Listening', READING: 'Reading', WRITING: 'Writing', SPEAKING: 'Speaking', OVERALL: 'Overall' }
export const percentLabel = (value: number | null) => value === null ? '—' : `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(value)}%`

/** An instant in the learner's own time zone, e.g. day "08/12", date "08/12/2026", time "10:36". */
export function localMoment(instant: string) {
  const at = new Date(instant)
  const two = (value: number) => String(value).padStart(2, '0')
  const day = `${two(at.getDate())}/${two(at.getMonth() + 1)}`
  return { day, date: `${day}/${at.getFullYear()}`, time: `${two(at.getHours())}:${two(at.getMinutes())}` }
}
