import { createContext, useContext } from 'react'

/**
 * A countdown the exam screens follow in place of their own count-up clock. Only a mock exam provides it: its time is
 * set by the server per skill. Without a provider (the placement test) the screens keep counting up.
 */
export interface ExamClock {
  /** Name of the exam shown in the header, e.g. "Thi thử IELTS". */
  title: string
  remainingSeconds: number
}

export const ExamClockContext = createContext<ExamClock | null>(null)

export const useExamClock = () => useContext(ExamClockContext)

export type ClockWarning = 'ten' | 'five' | 'over' | null

/** Minutes before the end at which the clock turns amber and then red. */
export const WARNING_MINUTES = [10, 5] as const

export function warningFor(remainingSeconds: number): ClockWarning {
  if (remainingSeconds <= 0) return 'over'
  if (remainingSeconds <= WARNING_MINUTES[1] * 60) return 'five'
  if (remainingSeconds <= WARNING_MINUTES[0] * 60) return 'ten'
  return null
}
