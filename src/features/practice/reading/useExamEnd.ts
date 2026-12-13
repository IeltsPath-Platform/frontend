import { useEffect, useRef, useState } from 'react'
import type { AnswerMap } from '~types/learningPath'
import type { SaveState } from '@/features/learning-path/lib/useAttemptAnswers'

const SUBMIT_RETRY_MS = 5000
const SAVE_RETRY_MS = 10_000

/**
 * Hands a timed attempt in when its clock reaches zero. `submitFailed` asks for another try a few seconds later, so a
 * dropped connection at the last second does not leave the attempt open.
 */
export function useSubmitWhenTimeUp(timeUp: boolean, submit: () => void) {
  const [failures, setFailures] = useState(0)
  const latest = useRef(submit)
  useEffect(() => { latest.current = submit })
  useEffect(() => {
    if (!timeUp) return undefined
    const id = window.setTimeout(() => latest.current(), failures === 0 ? 0 : SUBMIT_RETRY_MS)
    return () => window.clearTimeout(id)
  }, [timeUp, failures])
  return { submitFailed: () => setFailures((current) => current + 1) }
}

/** Saves again, on its own, the answers that did not reach the server; returns how many are still waiting. */
export function useUnsavedRetry(answers: {
  answers: AnswerMap
  saveStates: Record<string, SaveState>
  saveAnswer: (itemId: string, value: string) => Promise<boolean>
}, active: boolean) {
  const failed = Object.keys(answers.saveStates).filter((id) => answers.saveStates[id] === 'error')
  const latest = useRef<() => void>(() => undefined)
  useEffect(() => {
    latest.current = () => failed.forEach((id) => void answers.saveAnswer(id, answers.answers[id] ?? ''))
  })
  useEffect(() => {
    if (!active || failed.length === 0) return undefined
    const id = window.setTimeout(() => latest.current(), SAVE_RETRY_MS)
    return () => window.clearTimeout(id)
  }, [active, failed.length])
  return failed.length
}
