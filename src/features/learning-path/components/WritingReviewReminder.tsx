import { BookOpenCheck, Loader2, PencilLine, Quote } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { FailedSentence } from '~types/learningPath'
import { LessonSummary } from './resources/LessonSummary'
import '../review-writing.css'

interface WritingReviewReminderProps {
  /** Markdown of the lesson theory of the point; empty when the learner's lessons do not teach it. */
  theory: string[]
  /** The learner's own words that failed the point; null when the grade quoted none. */
  failedSentence: FailedSentence | null
  /** Moves the review on to the short prompt. */
  onContinue: () => void
  busy: boolean
  error: string | null
}

/**
 * The first step of a Writing review: the theory of the point and the learner's own failed sentence with why it failed
 * and how to fix it. The learner moves on to the prompt when they say they remember; nothing opens by itself.
 */
export function WritingReviewReminder({ theory, failedSentence, onContinue, busy, error }: WritingReviewReminderProps) {
  const hasTheory = theory.length > 0
  return (
    <section className="lp-wr-reminder" aria-labelledby="lp-wr-reminder-title">
      <h2 id="lp-wr-reminder-title"><BookOpenCheck aria-hidden="true" size={20} />Nhắc lại trước khi viết</h2>

      {failedSentence ? (
        <section className="lp-wr-failed" aria-label="Câu chưa đạt của bạn">
          <h3><Quote aria-hidden="true" size={16} />Câu chưa đạt của bạn</h3>
          <q className="lp-wr-failed__excerpt">{failedSentence.excerpt}</q>
          {failedSentence.reason ? <p className="lp-wr-failed__reason"><strong>Vì sao chưa đạt:</strong> {failedSentence.reason}</p> : null}
          {failedSentence.fix ? <p className="lp-wr-failed__fix"><strong>Gợi ý sửa:</strong> {failedSentence.fix}</p> : null}
        </section>
      ) : null}

      {hasTheory ? (
        <section className="lp-theory" aria-label="Lý thuyết cần nhớ">
          <LessonSummary markdown={theory.join('\n\n')} />
        </section>
      ) : null}

      {!hasTheory && !failedSentence ? (
        <p className="lp-hint" role="note">Hãy sẵn sàng viết một đề ngắn mới về điểm kiến thức này.</p>
      ) : null}

      <div className="lp-complete-bar">
        <p>Khi đã nhớ, bạn sẽ viết một đề ngắn mới. Mỗi lần chấm AI mất điểm (Premium miễn phí).</p>
        <Button className="lp-btn lp-btn--accent lp-btn--cta" disabled={busy} onClick={onContinue} type="button">
          {busy ? <Loader2 aria-hidden="true" className="lp-spin" size={16} /> : <PencilLine aria-hidden="true" size={16} />}
          Đã nhớ, viết bài mới
        </Button>
        {error ? <p className="lp-error" role="alert">{error}</p> : null}
      </div>
    </section>
  )
}
