import { z } from 'zod'
import { HttpError, apiRequest } from '@/lib/httpClient'

/** Where a learner's job stands: waiting for the chosen examiner, late (48 hours), finished or closed (human-review-v1). */
export const jobStateSchema = z.enum(['AWAITING_CHOICE', 'IN_POOL', 'WAITING', 'OVERDUE', 'COMPLETED', 'CANCELLED', 'CLOSED'])
export type JobState = z.infer<typeof jobStateSchema>

export const myGradingJobSchema = z.object({
  id: z.guid(),
  /** The review id Learning holds for a Practice or Lesson essay; absent for exam attempts. */
  reviewSubmissionId: z.guid().nullish(),
  skill: z.string().nullish(),
  source: z.string().nullish(),
  state: jobStateSchema,
  examinerId: z.guid().nullish(),
  systemSent: z.boolean().optional(),
  claimedAt: z.string().nullish(),
  requestedAt: z.string().nullish(),
  deadline: z.string().nullish(),
  canChoose: z.boolean(),
  /** True for an open fallback pool review, or a late chosen review whose examiner can no longer be changed. */
  canCancel: z.boolean().default(false),
  /** How many more times the learner may replace the examiner; starts at 2. */
  changesLeft: z.number().int().nonnegative(),
  createdAt: z.string(),
  /** The examiner's band and when they finished; only there once the job is COMPLETED. */
  band: z.number().nullish(),
  completedAt: z.string().nullish(),
  /** When an open Mentor review is closed by the system if nobody grades it; absent for an exam attempt and once closed. */
  cancelAt: z.string().nullish(),
  /** True when the system closed the review because nobody graded it, as opposed to the learner giving it up. */
  autoCancelled: z.boolean().default(false),
  /** True once the learner, told the examiner is late, chose to keep waiting: the request is then not closed for lack of an answer. */
  keptWaiting: z.boolean().default(false),
})
export type MyGradingJob = z.infer<typeof myGradingJobSchema>

/** A moment of a job (its deadline, when it is closed) as the learner reads it; null when there is none or it is not a date. */
export function formatJobMoment(iso: string | null | undefined) {
  const date = iso ? new Date(iso) : null
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleString('vi-VN') : null
}

export async function getMyGradingJobs(signal?: AbortSignal) {
  return z.array(myGradingJobSchema).parse(await apiRequest<unknown>('/api/assessments/grading-jobs/mine', { auth: true, signal }))
}

/** The learner's job for a Practice or Lesson essay, found by the review id; null when there is none. */
export async function findJobOfReview(reviewSubmissionId: string, signal?: AbortSignal) {
  return (await getMyGradingJobs(signal)).find((job) => job.reviewSubmissionId === reviewSubmissionId) ?? null
}

/** Tells the server the learner keeps waiting for the late examiner, so the request is not cancelled for lack of an answer. */
export async function keepWaiting(jobId: string) {
  return myGradingJobSchema.parse(await apiRequest<unknown>(`/api/assessments/grading-jobs/${z.guid().parse(jobId)}/keep-waiting`, {
    auth: true, method: 'POST',
  }))
}

/** Replaces the examiner of a late job. The learner keeps the Premium credit already spent: nothing more is charged. */
export async function changeExaminer(jobId: string, examinerId: string) {
  return myGradingJobSchema.parse(await apiRequest<unknown>(`/api/assessments/grading-jobs/${z.guid().parse(jobId)}/examiner`, {
    auth: true, method: 'POST', body: { examinerId },
  }))
}

/**
 * Gives up an eligible request. Learning refunds points for a fallback send, or a credit for a late chosen review.
 * Repeating it after a failure finishes what was left.
 */
export function cancelRequest(reviewSubmissionId: string) {
  return apiRequest<unknown>(`/api/learning/examiner-reviews/${z.guid().parse(reviewSubmissionId)}/cancel`, { auth: true, method: 'POST' })
}

/** What to tell the learner when cancelling did not work. */
export function cancelRequestMessage(cause: unknown) {
  if (!(cause instanceof HttpError)) return 'Chưa hủy được yêu cầu. Hãy thử lại.'
  if (cause.code === 'REVIEW_CANCEL_NOT_ALLOWED') return 'Chưa hủy được: bài chưa quá hạn hoặc bạn vẫn còn lần đổi giáo viên.'
  if (cause.status === 409) return 'Giáo viên vừa chấm xong bài này nên không hủy được. Hãy tải lại trang để xem kết quả.'
  if (cause.status === 503) return 'Chưa hoàn được lượt chấm. Bài đã hủy, hãy bấm hủy lại để nhận lại lượt.'
  return cause.message
}

const CHANGE_REFUSED: Record<string, string> = {
  NOT_OVERDUE: 'Chưa quá 48 giờ nên chưa đổi được giáo viên.',
  LIMIT_REACHED: 'Bạn đã dùng hết 2 lần đổi giáo viên cho bài này.',
  SAME_EXAMINER: 'Hãy chọn một giáo viên khác với giáo viên hiện tại.',
}

/** What to tell the learner when replacing the examiner did not work. */
export function changeExaminerMessage(cause: unknown) {
  if (!(cause instanceof HttpError)) return 'Chưa đổi được giáo viên. Hãy thử lại.'
  if (cause.code === 'EXAMINER_UNAVAILABLE') return 'Giáo viên này vừa đủ bài hôm nay, đang tắt nhận bài hoặc tạm chưa nhận bài mới. Hãy chọn giáo viên khác.'
  if (cause.code === 'EXAMINER_CHANGE_NOT_ALLOWED') {
    const reason = (cause.body as { details?: { reason?: string } } | null)?.details?.reason ?? ''
    return CHANGE_REFUSED[reason] ?? cause.message
  }
  if (cause.status === 409) return 'Bài này đã được chấm xong, không đổi giáo viên được nữa.'
  return cause.message
}
