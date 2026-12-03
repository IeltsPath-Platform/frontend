import type { HistoryRow } from '@/features/practice/history/submissionHistoryView'
import { dateText } from '@/features/practice/writing/examinerReviewsView'
import {
  AI_RESULT_REASON_LABEL,
  AI_RESULT_SUBJECT_KIND_LABEL,
  AI_RESULT_SUBJECT_LABEL,
  aiResultReportOutcome,
  type MyAiResultReport,
} from './aiResultReportApi'
import { resultPathOf } from './aiResultReportPaths'

/**
 * A line of the learner's list of reports: what the report is about, why it was sent, where it stands (in the words of
 * the result screen), the points returned and the examiner's note, with a link to the result when the list knows where it opens.
 */
export function aiResultReportRow(report: MyAiResultReport): HistoryRow {
  const outcome = aiResultReportOutcome(report)
  const refunded = report.status === 'ACCEPTED' ? report.refundedPoints ?? 0 : 0
  const href = resultPathOf(report)
  const resolutionNote = report.resolutionNote?.trim()
  return {
    key: `ai-result-report:${report.id}`,
    tone: report.status === 'PENDING' ? 'wait' : 'done',
    mark: null,
    meta: `Báo cáo kết quả AI · ${AI_RESULT_SUBJECT_KIND_LABEL[report.subjectType]}`,
    title: report.promptPreview?.trim() || AI_RESULT_SUBJECT_LABEL[report.subjectType],
    facts: [
      `Gửi ${dateText(report.createdAt)}`,
      `Lý do: ${AI_RESULT_REASON_LABEL[report.reason]}`,
      ...(outcome.due ? [outcome.due] : []),
      ...(refunded > 0 ? [`Đã hoàn ${refunded} point`] : []),
      ...(outcome.effect ? [outcome.effect] : []),
      ...(resolutionNote ? [`Giám khảo: ${resolutionNote}`] : []),
      ...(report.resolvedAt ? [`Xử lý ${dateText(report.resolvedAt)}`] : []),
    ],
    status: outcome.headline,
    href,
    openLabel: 'Xem kết quả',
  }
}
