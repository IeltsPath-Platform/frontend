import { AiReferenceNote } from '@/components/AiReferenceNote'
import { ReportAiResult } from '@/features/ai-result-report/ReportAiResult'
import type { EssayChecklistItem, EssayGrade } from '~types/learningPath'
import { checklistRows, highlightSegments, JUDGMENT_VIEW } from '../lib/lessonWriting'

/**
 * The result of a short answer: each thing it was checked for with its verdict, the learner's own words with the
 * quoted parts marked, and the answer rewritten. There is no band. An item the grader could not assess is neutral:
 * it is neither a pass nor a fail.
 */
export function ShortWritingChecklistResult({ grade, checklist, essayText }: {
  grade: EssayGrade
  /** The items of the prompt, which give the wording of an item the grade does not repeat. */
  checklist: readonly EssayChecklistItem[]
  /** What the learner wrote, so the quoted parts can be marked in it. */
  essayText: string
}) {
  const rows = checklistRows(grade.checklist, checklist)
  const passed = grade.passed === true
  const segments = highlightSegments(
    essayText,
    rows.flatMap((row) => (row.judgment === 'NOT_ASSESSED' ? [] : [{ excerpt: row.excerpt, tone: row.judgment === 'PASS' ? 'pass' as const : 'fail' as const }])),
  )
  const rewrite = grade.rewrite?.trim() ?? ''

  return (
    <section className={`lp-essay-result lp-short-result${passed ? ' is-passed' : ''}`} aria-label="Kết quả chấm bài viết ngắn">
      <div className="lp-short-result__summary">
        <p className="lp-short-result__verdict" role="status">
          {passed
            ? 'Đạt: mọi mục bắt buộc đều đạt.'
            : rows.some((row) => row.required !== false && row.judgment === 'FAIL')
              ? 'Chưa đạt, còn mục cần sửa'
              : 'Chưa đạt: có mục chưa đủ cơ sở để đánh giá. Hãy viết rõ hơn rồi nộp lại.'}
        </p>
        <span className="lp-short-result__score">{rows.filter((row) => row.judgment === 'PASS').length}/{rows.length} mục đạt</span>
      </div>
      {grade.countsForMastery === false ? (
        <p className="lp-short-result__practice" role="note">Lần chấm này chỉ để luyện và nhận nhận xét, không tính vào mastery.</p>
      ) : null}

      <ul className="lp-short-result__items" aria-label="Kết quả theo từng mục kiểm tra">
        {rows.map((row) => {
          const view = JUDGMENT_VIEW[row.judgment]
          return (
            <li className={`lp-short-item is-${view.tone}`} key={row.code}>
              <span aria-hidden="true" className="lp-short-item__mark"><view.icon size={14} strokeWidth={3} /></span>
              <div className="lp-short-item__body">
                <div className="lp-short-item__head">
                  <p className="lp-short-item__criterion">{row.text}</p>
                  <p className="lp-short-item__verdict">{row.required === false ? `${view.label} · Mục phụ` : view.label}</p>
                </div>
                {row.excerpt ? <q className="lp-short-item__excerpt">{row.excerpt}</q> : null}
                {row.reason ? <p className="lp-short-item__reason">{row.reason}</p> : null}
                {row.fix ? <p className="lp-short-item__fix"><strong>Gợi ý:</strong> {row.fix}</p> : null}
              </div>
            </li>
          )
        })}
      </ul>

      <section className="lp-short-result__answer" aria-label="Bài viết của bạn">
        <h4>Bài viết của bạn</h4>
        <p className="lp-short-result__text">
          {segments.map((segment, index) => (segment.tone
            ? <mark className={`is-${segment.tone}`} key={index}>{segment.text}</mark>
            : <span key={index}>{segment.text}</span>))}
        </p>
      </section>

      {rewrite ? (
        <section className="lp-short-result__rewrite" aria-label="Bản viết lại gợi ý">
          <h4>Bản viết lại gợi ý</h4>
          <p>{rewrite}</p>
        </section>
      ) : null}

      <footer className="lp-short-result__foot">
        <AiReferenceNote compact />
        <ReportAiResult quiet subjectType="WRITING_SUBMISSION" subjectId={grade.submissionId} />
      </footer>
    </section>
  )
}
