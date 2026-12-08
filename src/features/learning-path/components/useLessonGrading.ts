import { useCallback, useEffect, useState } from 'react'
import { isActivePremium } from '@/features/home/accessApi'
import { useWritingWallet, type GradingAccess } from '@/features/practice/writing/useWritingWallet'
import { getGradingTerms, type GradingTerms } from '@/features/practice/writing/writingApi'

export interface LessonGrading {
  /** What the server charges and requires for a grading; null until it answers (or when it cannot). */
  terms: GradingTerms | null
  access: GradingAccess
  /** Points one grading costs, before Premium; null while unknown. */
  cost: number | null
  /** An active Premium learner is graded for free. */
  premium: boolean
  /** Reads the balance and the subscription again, such as when the learner is about to pay. */
  refresh: () => Promise<GradingAccess>
  /** For topping up points without leaving the lesson. */
  wallet: ReturnType<typeof useWritingWallet>
}

/**
 * What a grading of a lesson essay costs this learner. Read when the block opens, so "Sửa bài" can show its price, and
 * again before the learner pays. An unreadable value leaves the price out: the server still decides when the essay is sent.
 */
export function useLessonGrading(): LessonGrading {
  const wallet = useWritingWallet()
  const { checkAccess } = wallet
  const [terms, setTerms] = useState<GradingTerms | null>(null)
  const [access, setAccess] = useState<GradingAccess>({ balance: null, subscription: undefined })

  const refresh = useCallback(async () => {
    const found = await checkAccess()
    setAccess(found)
    return found
  }, [checkAccess])

  useEffect(() => {
    const controller = new AbortController()
    getGradingTerms(controller.signal)
      .then((found) => { if (!controller.signal.aborted) setTerms(found) })
      .catch(() => undefined)
    checkAccess()
      .then((found) => { if (!controller.signal.aborted) setAccess(found) })
      .catch(() => undefined)
    return () => controller.abort()
  }, [checkAccess])

  return {
    terms,
    access,
    cost: terms?.pointCost ?? null,
    premium: isActivePremium(access.subscription ?? null),
    refresh,
    wallet,
  }
}
