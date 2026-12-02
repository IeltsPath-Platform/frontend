import { useCallback, useEffect, useState } from 'react'
import { HttpError } from '@/lib/httpClient'
import {
  errorCodeOf,
  getAiResultReport,
  submitAiResultReport,
  type AiResultReason,
  type AiResultReport,
  type AiResultSubject,
} from './aiResultReportApi'

export interface AiResultReportState {
  /** `loading` until the first read of the report ends; a failed read is `error` and the learner may still report. */
  status: 'loading' | 'ready' | 'error'
  /** The learner's report of this result, or null when there is none. */
  report: AiResultReport | null
  /** The report was filed in this visit, so the screen confirms the sending. */
  justSent: boolean
  /**
   * Files the report. A result that was already reported (409 `AI_RESULT_ALREADY_REPORTED`) is read again instead, so the
   * screen shows the report that exists. Any other failure is thrown for the caller to show.
   */
  submit: (input: { reason: AiResultReason; note: string }) => Promise<void>
}

interface Settled { key: string; report: AiResultReport | null; failed: boolean }

/** The report a learner filed against one AI result: read when the result is shown, and filed from the same place. */
export function useAiResultReport({ subjectType, subjectId }: AiResultSubject): AiResultReportState {
  const key = `${subjectType}:${subjectId}`
  const [version, setVersion] = useState(0)
  const [settled, setSettled] = useState<Settled | null>(null)
  const [filed, setFiled] = useState<{ key: string; report: AiResultReport } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    getAiResultReport({ subjectType, subjectId }, controller.signal).then(
      (report) => { if (!controller.signal.aborted) setSettled({ key, report, failed: false }) },
      () => { if (!controller.signal.aborted) setSettled({ key, report: null, failed: true }) },
    )
    return () => controller.abort()
  }, [key, subjectType, subjectId, version])

  const submit = useCallback(async (input: { reason: AiResultReason; note: string }) => {
    try {
      const report = await submitAiResultReport({ subjectType, subjectId, ...input })
      setFiled({ key, report })
    } catch (error) {
      if (error instanceof HttpError && error.status === 409 && errorCodeOf(error) === 'AI_RESULT_ALREADY_REPORTED') {
        setSettled(null)
        setVersion((current) => current + 1)
        return
      }
      throw error
    }
  }, [key, subjectType, subjectId])

  const mine = filed?.key === key ? filed.report : null
  if (mine) return { status: 'ready', report: mine, justSent: true, submit }
  if (settled?.key !== key) return { status: 'loading', report: null, justSent: false, submit }
  return { status: settled.failed ? 'error' : 'ready', report: settled.report, justSent: false, submit }
}
