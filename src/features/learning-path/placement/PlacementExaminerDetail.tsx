import { useMemo } from 'react'
import { ExaminerReviewDetail } from '@/features/practice/writing/ExaminerResult'
import { humanReviewSchema, type HumanReview } from '@/features/practice/writing/examinerApi'
import { errorTypesByCode, getApprovedErrorTypes } from '@/features/practice/writing/examinerReviewsApi'
import { SpeakingTakeaways } from '@/features/practice/speaking/SpeakingExaminerResult'
import { RecordingAnswer } from '@/features/practice/speaking/MyRecordings'
import { speakingDetailSchema, type SpeakingDetail } from '@/features/practice/speaking/speakingNotes'
import type { PlacementReportEssay, PlacementResult } from '~types/learningPath'
import { useApiResource } from '../lib/useApiResource'
import { speakingModelAnswerUrl, speakingRecordingUrl, type SpeakingResultKind } from './placementSpeakingAudio'

type Marks = NonNullable<PlacementReportEssay['examiner']>

/** The approved error types; a code still in review is not shown to the learner, as on the practice result. */
function useApprovedErrorTypes() {
  const catalogue = useApiResource('approved-error-types:placement', () => getApprovedErrorTypes().catch(() => []))
  return useMemo(() => errorTypesByCode(catalogue.data), [catalogue.data])
}

/** The examiner's review of a placement essay in the practice result's look: the essay with its marked errors, then the comments. */
export function PlacementExaminerWriting({ essay, marks }: { essay: PlacementReportEssay; marks: Marks }) {
  const types = useApprovedErrorTypes()
  const review = useMemo<HumanReview>(() => {
    const annotations = humanReviewSchema.shape.annotations.safeParse(marks.annotations)
    const approved = (code: string | null | undefined) => (code && types.has(code) ? code : null)
    return {
      reviewSubmissionId: '00000000-0000-0000-0000-000000000000',
      status: 'DONE',
      band: essay.band,
      criteria: (essay.feedback?.criteria ?? []).map((item) => ({ criterion: item.code, band: item.band ?? 0, comment: item.comment })),
      errorCodes: (marks.errorCodes ?? []).filter((code) => types.has(code)),
      feedback: essay.feedback?.summary ?? null,
      annotations: (annotations.success ? annotations.data ?? [] : []).map((item) => ({ ...item, errorCode: approved(item.errorCode) })),
    }
  }, [essay, marks, types])
  return (
    <div className="wr-page wr-embedded"><div className="wr-main">
      <ExaminerReviewDetail essay={marks.essayText ?? ''} items={[]} review={review} types={types} />
    </div></div>
  )
}

/**
 * Every recorded answer, in order: the learner's recording to hear again, the notes pinned to its moments (pressing one plays
 * from there), the comment on the answer and the examiner's recorded model answer, as on the practice result. An older result
 * without the list of recordings shows the answers the examiner commented on.
 */
function SpeakingAnswers({ attemptId, resultKind, detail, prompts }: { attemptId: string; resultKind: SpeakingResultKind; detail: SpeakingDetail; prompts: readonly string[] }) {
  const notes = detail.notes ?? []
  const questions = detail.questions ?? []
  const indexes = prompts.length > 0 ? prompts.map((_, index) => index)
    : [...new Set([...notes.map((note) => note.recordingIndex),
      ...questions.filter((item) => item.comment?.trim() || item.modelAnswerAudio).map((item) => item.recordingIndex)])]
      .sort((a, b) => a - b)
  if (indexes.length === 0) return null
  return (
    <section className="pl-sx-notes" aria-label="Bài nói của bạn và ghi chú của giáo viên">
      <h4 className="pl-report-label">Bài nói của bạn</h4>
      <p className="pl-report-summary">Các chấm màu trên thanh bản ghi là chỗ giáo viên góp ý: bấm vào để nghe lại đúng đoạn đó.</p>
      <ol className="sx-answers">
        {indexes.map((index) => {
          const question = questions.find((item) => item.recordingIndex === index)
          return (
            <RecordingAnswer
              comment={question?.comment?.trim()}
              durationMs={null}
              fetchModelAnswerUrl={question?.modelAnswerAudio ? () => speakingModelAnswerUrl(resultKind, attemptId, index) : undefined}
              fetchRecordingUrl={() => speakingRecordingUrl(resultKind, attemptId, index)}
              key={index}
              label={`Câu ${index + 1}`}
              notes={notes.filter((note) => note.recordingIndex === index)}
              question={prompts[index]?.trim() || null} />
          )
        })}
      </ol>
    </section>
  )
}

/**
 * What the examiner added to the Speaking bands: the summary (strengths, what to fix first, the way to the next band) and each
 * answer with its recording and notes. Without the structured summary, the general comment is shown as written.
 */
export function PlacementExaminerSpeaking({ attemptId, resultKind = 'placement-result', feedback }: { attemptId?: string; resultKind?: SpeakingResultKind; feedback: NonNullable<PlacementResult['speakingFeedback']> }) {
  const parsed = speakingDetailSchema.safeParse(feedback.examiner?.speakingDetail)
  const detail = parsed.success ? parsed.data : null
  const summary = detail?.summary ?? null
  const hasSummary = Boolean(summary?.strengths || summary?.nextBand || summary?.fixFirst?.some((text) => text.trim()))
  return (
    <>
      {hasSummary && summary ? <SpeakingTakeaways summary={summary} />
        : feedback.summary ? <><h4 className="pl-report-label">Nhận xét từ bài nói</h4><p className="pl-report-summary">{feedback.summary}</p></> : null}
      {attemptId && (detail || feedback.examiner?.questions?.length)
        ? <SpeakingAnswers attemptId={attemptId} resultKind={resultKind} detail={detail ?? {}} prompts={feedback.examiner?.questions ?? []} /> : null}
    </>
  )
}
