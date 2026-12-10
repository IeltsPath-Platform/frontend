import { useEffect, useState } from 'react'
import { AlarmClock } from 'lucide-react'

const VISIBLE_MS = 9_000

interface ExamNoticeProps {
  message: string
  /** Stays until replaced, e.g. the time-up message while the skill is being handed in. */
  persistent?: boolean
  urgent?: boolean
}

/** A line over the exam screen, such as the ten and five minute warnings. It goes away by itself after a few seconds. */
export function ExamNotice({ message, persistent = false, urgent = false }: ExamNoticeProps) {
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    if (persistent) return
    const timer = window.setTimeout(() => setVisible(false), VISIBLE_MS)
    return () => window.clearTimeout(timer)
  }, [persistent])
  if (!visible) return null
  return (
    <p className="mock-notice" data-urgent={urgent} role="alert">
      <AlarmClock aria-hidden="true" size={18} />{message}
    </p>
  )
}
