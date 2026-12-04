import { z } from 'zod'
import { dateTimeText } from '@/features/practice/writing/examinerReviewsView'
import { HttpError, apiRequest } from '@/lib/httpClient'

/**
 * What a report is about: the id is the writing or speaking submission, the attempt item of an assessment essay, or the
 * placement attempt for the Speaking part of a placement test.
 */
export const AI_RESULT_SUBJECT_TYPES = ['WRITING_SUBMISSION', 'SPEAKING_SUBMISSION', 'ASSESSMENT_ESSAY', 'PLACEMENT_SPEAKING'] as const
export const AI_RESULT_REASONS = ['OFFENSIVE', 'WRONG_SCORE', 'WRONG_FEEDBACK', 'OTHER'] as const
export const AI_RESULT_STATUSES = ['PENDING', 'ACCEPTED', 'DISMISSED'] as const
export const AI_RESULT_DECISIONS = ['ACCEPT', 'DISMISS'] as const
/** What the examiner found wrong when accepting: the score, or only the feedback (then the score stands). */
export const AI_RESULT_FAULTS = ['SCORE', 'FEEDBACK'] as const

/** Longest note the server takes, from the learner and from the examiner. */
export const AI_RESULT_NOTE_MAX = 1000

export type AiResultSubjectType = (typeof AI_RESULT_SUBJECT_TYPES)[number]
export type AiResultReason = (typeof AI_RESULT_REASONS)[number]
export type AiResultStatus = (typeof AI_RESULT_STATUSES)[number]
export type AiResultDecision = (typeof AI_RESULT_DECISIONS)[number]
export type AiResultFault = (typeof AI_RESULT_FAULTS)[number]

export interface AiResultSubject {
  subjectType: AiResultSubjectType
  subjectId: string
}

export const AI_RESULT_REASON_LABEL: Record<AiResultReason, string> = {
  OFFENSIVE: 'Nội dung không phù hợp',
  WRONG_SCORE: 'Điểm chưa đúng',
  WRONG_FEEDBACK: 'Nhận xét chưa đúng',
  OTHER: 'Khác',
}

export const AI_RESULT_STATUS_LABEL: Record<AiResultStatus, string> = {
  PENDING: 'Chờ xử lý',
  ACCEPTED: 'Đã ghi nhận',
  DISMISSED: 'Không chấp nhận',
}

/** The two conclusions an examiner picks from when accepting a report. */
export const AI_RESULT_FAULT_LABEL: Record<AiResultFault, string> = {
  SCORE: 'Điểm AI chấm sai',
  FEEDBACK: 'Chỉ nhận xét sai hoặc không phù hợp, điểm đúng',
}

/** The kind of work a report is about, in a word. */
export const AI_RESULT_SUBJECT_KIND_LABEL: Record<AiResultSubjectType, string> = {
  WRITING_SUBMISSION: 'Writing',
  SPEAKING_SUBMISSION: 'Speaking',
  ASSESSMENT_ESSAY: 'Bài thi',
  PLACEMENT_SPEAKING: 'Speaking đầu vào',
}

export const AI_RESULT_SUBJECT_LABEL: Record<AiResultSubjectType, string> = {
  WRITING_SUBMISSION: 'Bài Writing',
  SPEAKING_SUBMISSION: 'Bài Speaking',
  ASSESSMENT_ESSAY: 'Bài luận trong bài thi',
  PLACEMENT_SPEAKING: 'Bài Speaking trong thi đầu vào',
}

/** The report as the learner and the examiner both see it. */
export const aiResultReportSchema = z.object({
  id: z.string(),
  subjectType: z.enum(AI_RESULT_SUBJECT_TYPES),
  subjectId: z.string(),
  reason: z.enum(AI_RESULT_REASONS),
  note: z.string().nullish(),
  status: z.enum(AI_RESULT_STATUSES),
  /** What the examiner found wrong; null unless the report was accepted. */
  fault: z.enum(AI_RESULT_FAULTS).nullish(),
  /** The examiner's note to the learner; null while the report is pending. */
  resolutionNote: z.string().nullish(),
  /** Points queued for refund when the report was accepted; 0 when nothing was charged or on dismiss. */
  refundedPoints: z.number().nullish(),
  createdAt: z.string(),
  /** When an examiner is expected to have answered; absent while the server sets no deadline. */
  dueAt: z.string().nullish(),
  resolvedAt: z.string().nullish(),
})
export type AiResultReport = z.infer<typeof aiResultReportSchema>

/** The `details.code` of an error response (the stable code the screen reacts to), else the top-level `code`. */
export function errorCodeOf(error: unknown): string | null {
  if (!(error instanceof HttpError)) return null
  const details = (error.body as { details?: { code?: unknown } | null } | null)?.details
  return typeof details?.code === 'string' ? details.code : error.code
}

/** The learner's report of one result, or null when there is none (404). */
export async function getAiResultReport(subject: AiResultSubject, signal?: AbortSignal): Promise<AiResultReport | null> {
  const params = new URLSearchParams({ subjectType: subject.subjectType, subjectId: subject.subjectId })
  try {
    return aiResultReportSchema.parse(await apiRequest<unknown>(`/api/learning/ai-result-reports?${params}`, { auth: true, signal }))
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) return null
    throw error
  }
}

/** Reports a result. One report per result: a second one is refused with 409 `AI_RESULT_ALREADY_REPORTED`. */
export async function submitAiResultReport(input: AiResultSubject & { reason: AiResultReason; note: string }): Promise<AiResultReport> {
  const note = input.note.trim()
  const body = { subjectType: input.subjectType, subjectId: input.subjectId, reason: input.reason, ...(note ? { note } : {}) }
  return aiResultReportSchema.parse(await apiRequest<unknown>('/api/learning/ai-result-reports', { method: 'POST', auth: true, body }))
}

/** How long after grading a result can still be reported. The server decides; the screen only hides what it already knows is late. */
export const AI_RESULT_MAX_AGE_DAYS = 30

/**
 * Whether a result graded (or, where only that is at hand, sent) at `gradedAt` is past the reporting window. A missing or
 * unreadable date is never "too old": the server then has the last word.
 */
export function isTooOldToReport(gradedAt: string | null | undefined, now: number = Date.now()): boolean {
  if (!gradedAt) return false
  const time = Date.parse(gradedAt)
  return Number.isFinite(time) && now - time > AI_RESULT_MAX_AGE_DAYS * 24 * 60 * 60 * 1000
}

/** What an accepted report says, by what the examiner found wrong: the headline, and what it means for the result. */
const ACCEPTED_BY_FAULT: Record<AiResultFault, { headline: string; effect: string }> = {
  SCORE: { headline: 'Đã ghi nhận: AI chấm sai điểm', effect: 'Kết quả bài này không còn được tính vào tiến độ học.' },
  FEEDBACK: { headline: 'Đã ghi nhận: nhận xét của AI chưa phù hợp', effect: 'Điểm của bài vẫn giữ nguyên.' },
}

/**
 * How a report reads to the learner, on the result screen and in the list alike: where it stands, and for an accepted one
 * what it means for the result. An accepted report that names no fault is told by its status alone. A report still waiting
 * says when the examiner is due to answer, but only when the server sent a date.
 */
export function aiResultReportOutcome(
  report: Pick<AiResultReport, 'status' | 'fault' | 'dueAt'>,
): { headline: string; effect: string | null; due: string | null } {
  const accepted = report.status === 'ACCEPTED' && report.fault ? ACCEPTED_BY_FAULT[report.fault] : null
  const dueAt = report.status === 'PENDING' ? dateTimeText(report.dueAt) : ''
  return {
    headline: accepted?.headline ?? AI_RESULT_STATUS_LABEL[report.status],
    effect: accepted?.effect ?? null,
    due: dueAt ? `Giám khảo sẽ phản hồi trước ${dueAt}` : null,
  }
}

/** A report of the learner's own list: the report, the question or test it is about, and (for a test essay) its attempt. */
export const myAiResultReportSchema = aiResultReportSchema.extend({
  /** At most 160 characters of the question or the test title, as the submission history shows it. */
  promptPreview: z.string().nullish(),
  /** The attempt of a test essay, when the list carries it: it is what opens the result of a test. */
  attemptId: z.string().nullish(),
})
export type MyAiResultReport = z.infer<typeof myAiResultReportSchema>

const myAiResultReportPageSchema = z.object({
  items: z.array(myAiResultReportSchema),
  page: z.number(),
  size: z.number(),
  hasNext: z.boolean(),
})
export type MyAiResultReportPage = z.infer<typeof myAiResultReportPageSchema>

export const MY_AI_RESULT_REPORTS_PAGE_SIZE = 20

/** The learner's own reports, newest first. */
export async function listMyAiResultReports(page: number, signal?: AbortSignal): Promise<MyAiResultReportPage> {
  const params = new URLSearchParams({ page: String(page), size: String(MY_AI_RESULT_REPORTS_PAGE_SIZE) })
  return myAiResultReportPageSchema.parse(await apiRequest<unknown>(`/api/learning/ai-result-reports/mine?${params}`, { auth: true, signal }))
}
