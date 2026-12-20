import { useState, type ReactNode } from 'react'
import { ChevronDown, CircleCheck, CircleX, Info } from 'lucide-react'
import { AiReferenceNote } from '@/components/AiReferenceNote'
import { ReportAiResult } from '@/features/ai-result-report/ReportAiResult'
import { SpeakingResultDetail } from '@/features/practice/speaking/SpeakingSubmissionResultPage'
import type { SpeakingResultView } from '@/features/practice/speaking/speakingResultView'
import type { WritingSubmission } from '@/features/practice/writing/writingApi'
import { WritingResultDetail } from '@/features/practice/writing/WritingResultPage'
import type { PlacementResult, PlacementReportEssay, PlacementReportQuestion, PlacementSkill } from '~types/learningPath'
import { CRITERION_NAMES, SPEAKING_REVIEW } from './placementReport'
import { SKILL_META } from './placementSkills'
import { PlacementExaminerSpeaking, PlacementExaminerWriting } from './PlacementExaminerDetail'

/** A collapsible skill block: icon, name and band pill in the header. */
function ReportPanel({ skill, title, band, children }: { skill: PlacementSkill; title: string; band: number | null; children: ReactNode }) {
  const Icon = SKILL_META[skill].icon
  return (
    <details className="pl-report-panel" open>
      <summary>
        <Icon aria-hidden="true" className="pl-report-panel__icon" size={20} />
        <span className="pl-report-panel__name">{title}</span>
        <span className="pl-report-pill">{band !== null ? band.toFixed(1) : 'Chưa chấm'}</span>
        <ChevronDown aria-hidden="true" className="pl-report-panel__chevron" size={18} />
      </summary>
      <div className="pl-report-panel__body">{children}</div>
    </details>
  )
}

/** {@code noSpeech}: the recordings hold no voice, which the learner can only fix by checking the microphone. */
export function NotGradedReport({ skill, pendingExaminer = false, noSpeech = false }: { skill: PlacementSkill; pendingExaminer?: boolean; noSpeech?: boolean }) {
  const reason = pendingExaminer ? 'Đang chờ giáo viên chấm.'
    : noSpeech ? 'Chưa chấm. Không nghe thấy giọng nói trong bản ghi của bạn, hãy kiểm tra micro và làm lại bài test.'
      : 'Chưa chấm. Kỹ năng này chưa có band trong kết quả.'
  return <p className="pl-report-not-graded"><Info aria-hidden="true" size={16} />{SKILL_META[skill].label}: {reason}</p>
}

/** One part of a Listening / Reading test as the report shows it; question numbers restart in every part. */
export interface ReportPart {
  name: string
  questions: PlacementReportQuestion[]
}

/** Listening / Reading: every question with the learner's answer and the expected one, numbered across the parts. */
export function ObjectiveReport({ skill, band, parts }: { skill: PlacementSkill; band: number | null; parts: ReportPart[] }) {
  const all = parts.flatMap((part) => part.questions)
  const correct = all.filter((question) => question.correct).length
  return (
    <ReportPanel band={band} skill={skill} title={SKILL_META[skill].label}>
      <p className="pl-report-summary">
        Bạn trả lời đúng <strong>{correct}/{all.length}</strong> câu.
        {all.length - correct > 0 ? ` Xem lại ${all.length - correct} câu sai bên dưới cùng đáp án đúng.` : ' Rất tốt!'}
      </p>
      {parts.map((part, partIndex) => {
        const start = parts.slice(0, partIndex).reduce((total, earlier) => total + earlier.questions.length, 0)
        return (
          <div key={partIndex}>
            {parts.length > 1 ? <h4 className="pl-report-label">{part.name}</h4> : null}
            <div className="pl-report-table-wrap">
              <table className="pl-report-table pl-report-table--answers">
                <thead>
                  <tr><th scope="col">Câu</th><th scope="col">Câu hỏi</th><th scope="col">Bạn trả lời</th><th scope="col">Đáp án</th><th scope="col"><span className="sr-only">Kết quả</span></th></tr>
                </thead>
                <tbody>
                  {part.questions.map((question, index) => (
                    <tr data-correct={question.correct} key={index}>
                      <td className="pl-report-num">{start + index + 1}</td>
                      <td>
                        {question.prompt}
                        {question.explanation && !question.correct ? <small className="pl-report-explain">{question.explanation}</small> : null}
                      </td>
                      <td className="pl-report-answer">{question.learnerAnswer ?? <em>Bỏ trống</em>}</td>
                      <td className="pl-report-answer">{question.correctAnswer ?? '–'}</td>
                      <td className="pl-report-mark">
                        {question.correct
                          ? <CircleCheck aria-label="Đúng" className="pl-report-mark--ok" size={20} />
                          : <CircleX aria-label="Sai" className="pl-report-mark--bad" size={20} />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      })}
    </ReportPanel>
  )
}

export interface ReportTask {
  title: string
  essay: PlacementReportEssay
  /** The full result as Writing practice shows it, when Learning graded the essay. */
  detail?: WritingSubmission
  /** The attempt item of that graded essay: what a learner reports when the AI result is wrong. */
  reportItemId?: string
  /** When the test was completed: the essay was graded after it, so a report past the window is known to be late. */
  gradedAt?: string | null
}

/** Writing: the skill's band in the header, then each task with its own band and the examiner's feedback. */
export function WritingReport({ band, tasks, partial = false, pendingExaminer = false }: { band: number | null; tasks: ReportTask[]; partial?: boolean; pendingExaminer?: boolean }) {
  // A detailed result is long and marks up its essay, so only one task is on screen at a time.
  const [open, setOpen] = useState(0)
  // An essay the examiner marked up is as long as a detailed AI result.
  const detailed = tasks.some((task) => task.detail || examinerMarks(task.essay))
  const shown = detailed && tasks.length > 1 ? tasks.slice(open, open + 1) : tasks
  return (
    <ReportPanel band={band} skill="WRITING" title="Writing">
      {pendingExaminer ? <NotGradedReport pendingExaminer skill="WRITING" /> : null}
      {detailed && tasks.length > 1 ? (
        <div className="pl-report-tasks" role="group" aria-label="Chọn task">
          {tasks.map((task, index) => (
            <button aria-pressed={index === open} className="pl-report-tasks__tab" key={task.title} onClick={() => setOpen(index)} type="button">
              {task.title}{task.essay.band !== null ? ` · ${task.essay.band.toFixed(1)}` : ''}
            </button>
          ))}
        </div>
      ) : null}
      {shown.map(({ title, essay, detail, reportItemId, gradedAt }) => (
        <section key={title}>
          {/* The detailed result opens with the band, so it is not said twice in a row. */}
          <h4 className="pl-report-label">{title}{essay.band !== null && !(detail && essay.gradedBy !== 'EXAMINER') ? <span className="pl-report-band">{essay.band.toFixed(1)}</span> : null}</h4>
          {examinerMarks(essay) ? <PlacementExaminerWriting essay={essay} marks={examinerMarks(essay)!} />
            : detail && essay.gradedBy !== 'EXAMINER' ? (
            <div className="wr-page wr-embedded"><div className="wr-main">
              <WritingResultDetail
                gradedAt={gradedAt}
                reportSubject={reportItemId ? { subjectType: 'ASSESSMENT_ESSAY', subjectId: reportItemId } : undefined}
                submission={detail}
              />
            </div></div>
          ) : <EssayBody essay={essay} partial={partial} pendingExaminer={pendingExaminer} />}
        </section>
      ))}
    </ReportPanel>
  )
}

/** The examiner's marks of an essay they graded, when the essay text came with them. */
function examinerMarks(essay: PlacementReportEssay) {
  return essay.gradedBy === 'EXAMINER' && essay.examiner?.essayText ? essay.examiner : null
}

/** `partial` is the result's flag: a submitted essay without a band then failed to grade, it is not still being graded. */
function EssayBody({ essay, partial, pendingExaminer }: { essay: PlacementReportEssay; partial: boolean; pendingExaminer: boolean }) {
  const feedback = essay.feedback
  return (
    <>
      {!essay.submitted ? (
        <p className="pl-report-summary">Bạn đã nộp phần này mà chưa viết bài nên phần này được tính 0 điểm.</p>
      ) : essay.band === null ? (
        <p className="pl-report-summary">{pendingExaminer ? 'Bài viết đang chờ giáo viên chấm.' : partial
          ? 'Hệ thống chưa chấm được bài viết này nên bài không được tính vào band.'
          : 'Bài viết đang được chấm, nhận xét sẽ có trong ít phút nữa.'}</p>
      ) : !feedback ? (
        <p className="pl-report-summary">Bài viết đã có band nhưng chưa có nhận xét chi tiết (hệ thống chấm tự động chưa trả nhận xét cho bài này).</p>
      ) : (
        <>
          {feedback.summary ? (
            <>
              <h4 className="pl-report-label">Nhận xét chung</h4>
              <p className="pl-report-summary">{feedback.summary}</p>
            </>
          ) : null}
          <div className="pl-report-table-wrap">
            <table className="pl-report-table">
              <thead><tr><th scope="col">Tiêu chí</th><th scope="col">Nhận xét chi tiết</th></tr></thead>
              <tbody>
                {feedback.criteria.map((criterion) => (
                  <tr key={criterion.code}>
                    <th scope="row">
                      {criterion.code === 'taskResponse' && essay.task === 'TASK_1' ? CRITERION_NAMES.TA : CRITERION_NAMES[criterion.code] ?? criterion.code}
                      {criterion.band !== null ? <span className="pl-report-band">{criterion.band.toFixed(1)}</span> : null}
                    </th>
                    <td className="pl-report-comment">{criterion.comment ?? 'Không có nhận xét cho tiêu chí này.'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {feedback.focus.length > 0 ? <StudyList items={feedback.focus} /> : null}
        </>
      )}
      {essay.submitted && essay.band !== null && essay.gradedBy !== 'EXAMINER' ? <AiReferenceNote compact /> : null}
    </>
  )
}

/** Speaking: the same detail as a practice result when Learning kept it, else the comments or general guidance. */
export function SpeakingReport({ attemptId, resultKind, band, feedback, detail, reportAttemptId, gradedAt, pendingExaminer = false }: { attemptId?: string; resultKind?: 'placement-result' | 'mock-result'; band: number | null; detail?: SpeakingResultView | null; reportAttemptId?: string; gradedAt?: string | null; pendingExaminer?: boolean; feedback?: PlacementResult['speakingFeedback'] }) {
  return (
    <ReportPanel band={band} skill="SPEAKING" title="Speaking">
      {pendingExaminer ? <NotGradedReport pendingExaminer skill="SPEAKING" /> : detail && feedback?.gradedBy !== 'EXAMINER' ? (
        <>
          <div className="sres-page sres-embedded"><div className="sres-main"><SpeakingResultDetail teacherChoice={false} view={detail} /></div></div>
          {reportAttemptId ? <div className="sres-report"><ReportAiResult gradedAt={gradedAt} subjectId={reportAttemptId} subjectType="PLACEMENT_SPEAKING" /></div> : null}
        </>
      ) : feedback ? (
        <>
          {feedback.gradedBy === 'EXAMINER' ? <PlacementExaminerSpeaking attemptId={attemptId} feedback={feedback} resultKind={resultKind} />
            : feedback.summary ? <><h4 className="pl-report-label">Nhận xét từ bài nói</h4><p className="pl-report-summary">{feedback.summary}</p></> : null}
          <div className="pl-report-table-wrap">
            <table className="pl-report-table">
              <thead><tr><th scope="col">Tiêu chí</th><th scope="col">Band</th><th scope="col">Nhận xét</th></tr></thead>
              <tbody>{feedback.criteria.map((criterion) => <tr key={criterion.code}>
                <th scope="row">{criterion.code === 'FC' ? 'Fluency & Coherence' : criterion.code === 'LR' ? 'Lexical Resource' : criterion.code === 'GRA' ? 'Grammatical Range & Accuracy' : criterion.code === 'PR' ? 'Pronunciation' : criterion.code}</th>
                <td>{criterion.band?.toFixed(1) ?? '–'}</td>
                <td className="pl-report-comment">{criterion.comment ?? 'Chưa có nhận xét cho tiêu chí này.'}</td>
              </tr>)}</tbody>
            </table>
          </div>
          {band !== null && feedback.gradedBy !== 'EXAMINER' ? <AiReferenceNote compact /> : null}
        </>
      ) : (
        <>
          <p className="pl-report-notice"><Info aria-hidden="true" size={16} />
            Hệ thống chưa chấm bản ghi Speaking. Band hiện là band tạm và nhận xét dưới đây là hướng dẫn chung theo từng tiêu chí, chưa dựa trên bài nói của bạn.
          </p>
          <div className="pl-report-table-wrap">
            <table className="pl-report-table">
              <thead><tr><th scope="col">Tiêu chí</th><th scope="col">Lưu ý</th><th scope="col">Nên luyện</th></tr></thead>
              <tbody>{SPEAKING_REVIEW.map((row) => <tr key={row.criterion}>
                <th scope="row">{row.criterion}</th><td className="pl-report-comment">{row.comment}</td><td className="pl-report-comment">{row.study}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </>
      )}
    </ReportPanel>
  )
}

function StudyList({ items }: { items: string[] }) {
  return (
    <div className="pl-report-study">
      <h4 className="pl-report-label">Kiến thức cần học</h4>
      <ul>
        {items.map((item) => {
          const [head, ...rest] = item.split(':')
          return <li key={item}>{rest.length ? <><strong>{head}:</strong>{rest.join(':')}</> : item}</li>
        })}
      </ul>
    </div>
  )
}
