import { useEffect, useRef, useState } from 'react'
import { useLiveReload } from '../../lib/useLiveReload'
import { listMyOpenGradingJobs } from '../api/examinerGradingApi'

export type GradingSkill = 'WRITING' | 'SPEAKING'

/**
 * How many jobs of one skill the examiner has open (waiting or being graded), for the badge on their "Chấm Writing" and
 * "Chấm Speaking" menu items: the same number the queue page shows under "Tất cả". Read on mount, when a notification is
 * pushed, when the tab shows again and every minute; null while unknown or when it cannot be read, so the menu shows no
 * number rather than a wrong one.
 */
export function useOpenGradingJobCount(skill: GradingSkill, enabled: boolean): number | null {
  const [count, setCount] = useState<number | null>(null)
  const controller = useRef<AbortController | null>(null)

  const load = () => {
    if (!enabled) return
    controller.current?.abort()
    const current = new AbortController()
    controller.current = current
    listMyOpenGradingJobs(current.signal)
      .then(({ entries }) => setCount(entries.filter((entry) => entry.skill === skill).length))
      .catch(() => {
        if (!current.signal.aborted) setCount(null)
      })
  }

  useEffect(() => {
    load()
    return () => controller.current?.abort()
    // `load` only closes over `skill` and `enabled`, which are the dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skill, enabled])
  useLiveReload(load)
  return enabled ? count : null
}
