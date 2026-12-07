export const VIETNAM_ZONE = 'Asia/Ho_Chi_Minh'

/** The calendar day in Vietnam, as YYYY-MM-DD. The statistics count days in that zone. */
export function vietnamDay(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: VIETNAM_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

/** The last `days` Vietnam days, today included. */
export function lastDays(days: number): { from: string; to: string } {
  const now = new Date()
  return { from: vietnamDay(new Date(now.getTime() - (days - 1) * 86_400_000)), to: vietnamDay(now) }
}
