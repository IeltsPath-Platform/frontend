import type { PracticeAttemptView, PracticeEssay, ReviewDetail, ReviewSubmissionResult } from '~types/learningPath'
import { userMessage, type ApiError } from '../api/apiError'

/** Failed prompts after which a blocking Writing review becomes optional (and an optional one is skipped). */
export const WRITING_REVIEW_FAILURE_LIMIT = 2

/** A review raised by a weak criterion of an essay is practised by writing one short prompt, not by multiple choice. */
export function isWritingReview(review: Pick<ReviewDetail, 'triggerKind'>): boolean {
  return review.triggerKind === 'WRITING_CRITERION'
}

/** The one short prompt of a Writing review attempt; null when the attempt has no short prompt to write. */
export function shortPromptOf(attempt: PracticeAttemptView | null | undefined): PracticeEssay | null {
  return attempt?.essays.find((essay) => essay.short === true) ?? null
}

export type WritingOutcomeKind = 'DONE' | 'RETRY' | 'NOW_OPTIONAL' | 'SKIPPED'

export interface WritingOutcome {
  kind: WritingOutcomeKind
  title: string
  text: string
}

/**
 * What the server's decision on the first graded essay means for the learner. `wasBlocking` is whether the review held
 * the learning path before this prompt; a pending review that stopped blocking has run out of prompts or failed too many.
 */
export function writingReviewOutcome(result: Pick<ReviewSubmissionResult, 'status' | 'blocking' | 'failedSets'>, wasBlocking: boolean): WritingOutcome {
  const failedTwice = result.failedSets >= WRITING_REVIEW_FAILURE_LIMIT
  const reason = failedTwice
    ? `Bạn chưa đạt ở ${WRITING_REVIEW_FAILURE_LIMIT} đề.`
    : 'Hiện chưa còn đề ôn mới cho điểm kiến thức này.'

  if (result.status === 'DONE') {
    return {
      kind: 'DONE',
      title: 'Đạt, bài ôn đã hoàn thành',
      text: wasBlocking
        ? 'Bài viết đầu tiên của đề này đạt yêu cầu. Lộ trình đã mở lại, bạn có thể học tiếp.'
        : 'Bài viết đầu tiên của đề này đạt yêu cầu. Điểm kiến thức này đã được củng cố.',
    }
  }
  if (result.status === 'SKIPPED' || result.status === 'CANCELLED') {
    return {
      kind: 'SKIPPED',
      title: 'Đã bỏ qua bài ôn',
      text: `${reason} Bài ôn tự chọn này được bỏ qua để bạn học tiếp.`,
    }
  }
  if (wasBlocking && result.blocking === false) {
    return {
      kind: 'NOW_OPTIONAL',
      title: 'Bài ôn chuyển sang tự chọn',
      text: `${reason} Bài ôn không còn chặn lộ trình nhưng vẫn nằm trong giỏ ôn để bạn quay lại khi sẵn sàng.`,
    }
  }
  return {
    kind: 'RETRY',
    title: 'Chưa đạt, hãy thử một đề mới',
    text: 'Bài viết đầu tiên của đề này chưa đạt. Bạn sẽ đọc lại phần nhắc kèm câu chưa đạt của mình rồi viết một đề khác.',
  }
}

/** What went wrong with sending the essay of a review prompt, and what the learner can do. Nothing is charged on these. */
export function writingReviewEssayMessage(error: ApiError): string {
  switch (error.code) {
    case 'INSUFFICIENT_POINTS':
      return 'Bạn chưa đủ điểm để chấm bài viết này. Chưa có điểm nào bị trừ. Hãy nạp thêm điểm hoặc nâng cấp Premium rồi nộp lại; bài viết của bạn vẫn còn đây.'
    case 'GRADING_UNAVAILABLE':
      return 'Hệ thống chấm bài đang bận. Bài viết của bạn vẫn còn đây và chưa bị trừ điểm, hãy thử lại sau ít phút.'
    case 'DAILY_LIMIT_REACHED':
      return 'Bạn đã dùng hết lượt chấm bài viết hôm nay. Hãy quay lại vào ngày mai.'
    case 'REVIEW_SET_CLOSED':
      return 'Đề ôn này đã đóng. Hãy tải lại trang để xem trạng thái mới.'
    default:
      return userMessage(error)
  }
}

/** What went wrong with handing the graded essay in to decide the review. */
export function writingReviewDecisionMessage(error: ApiError): string {
  switch (error.code) {
    case 'REVIEW_SET_CLOSED':
      return 'Đề ôn này đã được chốt hoặc đã đóng. Hãy tải lại trang để xem trạng thái mới.'
    case 'REVIEW_REQUIRED':
      return 'Bạn cần đọc phần nhắc lại trước khi viết. Hãy tải lại trang để xem trạng thái mới.'
    case 'VALIDATION_FAILED':
      return 'Bài viết chưa được chấm xong nên chưa chốt được kết quả. Hãy đợi kết quả chấm rồi thử lại.'
    default:
      return userMessage(error)
  }
}
