import { BookOpenCheck, Loader2, PencilLine, Quote } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { FailedEssay, FailedSentence } from '~types/learningPath'
import { learningApi } from '../api'
import { mapEssayGrade } from '../api/learningAdapters'
import { useApiResource } from '../lib/useApiResource'
import { LoadingState } from './PageState'
import { LessonSummary } from './resources/LessonSummary'
import { ShortWritingChecklistResult } from './ShortWritingChecklistResult'
import '../review-writing.css'

interface WritingReviewReminderProps {
  /** Markdown of the lesson theory of the point; empty when the learner's lessons do not teach it. */
  theory: string[]
  /** The learner's own words that failed the point; null when the grade quoted none. */
  failedSentence: FailedSentence | null
  /** The whole failed short answer, shown in place of the single sentence once it is read. */
  failedEssay?: FailedEssay | null
  /** Moves the review on to the short prompt. */
  onContinue: () => void
  busy: boolean
  error: string | null
}

/**
 * The first step of a Writing review: the learner's failed answer (the whole of it, or else the one sentence the grade
 * quoted) and the theory of the point. The learner moves on to the prompt when they say they remember; nothing opens by itself.
 */
export function WritingReviewReminder({ theory, failedSentence, failedEssay = null, onContinue, busy, error }: WritingReviewReminderProps) {
  const hasTheory = theory.length > 0
  const submissionId = failedEssay?.submissionId ?? null
  const stored = useApiResource(`review-failed-essay:${submissionId ?? 'none'}`, async () =>
    (submissionId ? learningApi.getWritingSubmission(submissionId) : null))
  const grade = failedEssay && stored.status === 'success' && stored.data?.status === 'GRADED' ? mapEssayGrade(stored.data) : null
  const loading = failedEssay !== null && stored.status === 'loading'
  return (
    <section className="lp-wr-reminder" aria-labelledby="lp-wr-reminder-title">
      <h2 id="lp-wr-reminder-title"><BookOpenCheck aria-hidden="true" size={20} />Nhắc lại trước khi viết</h2>

      {loading ? <LoadingState label="Đang tải bài viết trước của bạn…" /> : null}

      {failedEssay && grade ? (
        <section className="lp-short" aria-label="Bài chưa đạt của bạn">
          <header className="lp-short__head"><h3>Bài chưa đạt của bạn</h3></header>
          <p className="lp-essay__prompt">{failedEssay.prompt}</p>
          <ShortWritingChecklistResult grade={grade} checklist={failedEssay.checklist} essayText={grade.essayText ?? ''} />
        </section>
      ) : failedSentence && !loading ? (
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

      {!hasTheory && !failedSentence && !failedEssay ? (
        <p className="lp-hint" role="note">Hãy sẵn sàng viết một đề ngắn mới về điểm kiến thức này.</p>
      ) : null}

      <footer className="lp-wr-reminder__foot">
        <p>Khi đã nhớ, bạn sẽ viết một đề ngắn mới. Mỗi lần chấm AI mất điểm (Premium miễn phí).</p>
        <Button className="lp-btn lp-btn--accent lp-btn--cta" disabled={busy} onClick={onContinue} type="button">
          {busy ? <Loader2 aria-hidden="true" className="lp-spin" size={16} /> : <PencilLine aria-hidden="true" size={16} />}
          Đã nhớ, viết bài mới
        </Button>
        {error ? <p className="lp-error" role="alert">{error}</p> : null}
      </footer>
    </section>
  )
}
