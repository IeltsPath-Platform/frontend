import { MY_AI_RESULT_REPORTS_PATH, resultPathOf, type ReportedResult } from '@/features/ai-result-report/aiResultReportPaths'
import type { Notification } from '../api/communityApi'

export const GRADING_OVERDUE = 'assessment.grading-overdue.v1'
export const GRADING_CANCELLED = 'assessment.grading-cancelled.v1'
export const GRADING_DUE_SOON = 'assessment.grading-due-soon.v1'
export const GRADING_REQUESTED = 'assessment.grading-requested.v1'
export const GRADING_COMPLETED = 'assessment.grading-completed.v1'
export const SUBSCRIPTION_GRANTED = 'access.subscription-granted.v1'
export const SUBSCRIPTION_EXPIRY_NOTICE = 'access.subscription-expiry-notice.v1'
export const RESULT_READY = 'assessment.result-ready.v1'
export const RESULT_AWAITING_EXAMINER = 'assessment.result-awaiting-examiner.v1'
export const VOCABULARY_REVIEW_DUE = 'library.vocabulary-review-due.v1'

/**
 * Whether a notification tells the learner that an examiner answered their report of an AI result. The type is matched by its
 * words, not its spelling (`AI_RESULT_REPORT_RESOLVED`, or a service-prefixed and versioned name of the same event such as
 * `learning.ai-result-report-resolved.v1`).
 */
export function isAiResultReportResolved(eventType: string): boolean {
  return eventType.replace(/[^A-Za-z]/g, '').toUpperCase().includes('AIRESULTREPORTRESOLVED')
}

const AI_RESULT_REPORT_RESOLVED_TEXT = 'Giáo viên đã phản hồi báo cáo kết quả AI của bạn.'

type ReportNotificationData = Partial<Pick<Notification, 'title' | 'body' | 'data' | 'subjectType' | 'subjectId' | 'attemptId'>>

/** The result an answered report is about, read from the notification's data (or the same fields beside it). */
function reportedResultOf(item: ReportNotificationData): ReportedResult | null {
  const read = (key: 'subjectType' | 'subjectId' | 'attemptId') => {
    const value = item.data?.[key] ?? item[key]
    return typeof value === 'string' && value.trim() ? value.trim() : null
  }
  const subjectType = read('subjectType')
  const subjectId = read('subjectId')
  return subjectType && subjectId ? { subjectType, subjectId, attemptId: read('attemptId') } : null
}

/** What the examiner's answer says (the notification's own title and body), and the result it opens, or the learner's list of reports. */
function describeReportAnswer(item: ReportNotificationData): { text: string; to: string } {
  const text = [item.title, item.body].map((part) => part?.trim()).filter(Boolean).join('. ')
  const target = reportedResultOf(item)
  return { text: text || AI_RESULT_REPORT_RESOLVED_TEXT, to: (target && resultPathOf(target)) ?? MY_AI_RESULT_REPORTS_PATH }
}

/** The learner's list of essays an examiner graded, where each one opens to the comments and the marked errors. */
export const EXAMINER_REVIEWS_PATH = '/writing-reviews'

/**
 * Where an examiner's notice about a job leads. The notice knows the job but not its skill, so the address names the job and the
 * examiner's screen finds the queue it belongs to (Writing or Speaking). Without a job id the Writing queue is the fallback.
 */
const examinerQueue = (gradingJobId: string | null | undefined) => (gradingJobId ? `/examiner/grading/job/${gradingJobId}` : '/examiner/grading/writing')

const COMMUNITY_TEXT: Record<string, string> = {
  'community.user-followed.v1': 'Một học viên đã theo dõi bạn',
  'community.post-reacted.v1': 'Bài viết của bạn nhận được cảm xúc',
  'community.comment-mentioned.v1': 'Bạn được nhắc trong một bình luận',
  'community.comment-replied.v1': 'Có phản hồi mới trong cuộc trò chuyện',
  'community.comment-created.v1': 'Có bình luận mới trên bài viết',
}

/**
 * What a notification says and where it leads. The learner is told when the examiner they chose is late and can open the
 * job to wait or change examiner, and when the examiner finished, to read the comments; the examiner is told when a learner chose them and when a job will be late soon, and opens
 * their queue. Anything
 * else is a community notification (a post or a person).
 */
export function describeNotification(
  item: Pick<Notification, 'eventType' | 'postId' | 'actorId' | 'gradingJobId'> & ReportNotificationData,
): { text: string; to: string } {
  if (isAiResultReportResolved(item.eventType)) return describeReportAnswer(item)
  if (item.eventType === SUBSCRIPTION_GRANTED) {
    return { text: 'Bạn đã được nâng cấp Premium. Xem các quyền lợi học tập của gói.', to: '/overview' }
  }
  if (item.eventType === SUBSCRIPTION_EXPIRY_NOTICE) {
    return { text: 'Gói Premium của bạn sắp hết hạn hoặc đã hết hạn. Xem thông tin gói.', to: '/overview' }
  }
  if (item.eventType === RESULT_AWAITING_EXAMINER) {
    const attemptId = item.data?.attemptId ?? item.attemptId
    return {
      text: item.body?.trim() || 'Một phần bài test đầu vào đã được chuyển cho giáo viên chấm. Bạn sẽ được báo khi có đủ kết quả.',
      to: attemptId ? `/learn/placement/results/${attemptId}` : '/learn/placement',
    }
  }
  if (item.eventType === RESULT_READY) {
    const kind = item.data?.subjectType ?? item.subjectType
    const attemptId = item.data?.attemptId ?? item.attemptId
    // A placement test is announced once every skill is graded; it and a mock exam each open their own report.
    // A newer notice names its test and band in its body; an older one only knows the kind of test, or nothing.
    const named = item.body?.trim()
    if (kind === 'PLACEMENT' && attemptId) {
      return {
        text: named ? `${named} Xem band và khóa học gợi ý.` : 'Kết quả bài test đầu vào của bạn đã đủ 4 kỹ năng. Xem band và khóa học gợi ý.',
        to: `/learn/placement/results/${attemptId}`,
      }
    }
    if (kind === 'MOCK' && attemptId) {
      return {
        text: named ? `${named} Xem chi tiết kết quả.` : 'Kết quả bài thi thử của bạn đã có. Xem chi tiết kết quả.',
        to: `/mock-exams/attempts/${attemptId}/result`,
      }
    }
    // A notice stored before it carried its test: the mock list of the submission history.
    return { text: 'Kết quả một bài thi thử của bạn đã có. Xem trong lịch sử thi thử.', to: '/submission-history?tab=mock' }
  }
  if (item.eventType === VOCABULARY_REVIEW_DUE) {
    return { text: 'Bạn có từ vựng đến hạn ôn tập. Ôn ngay để nhớ lâu hơn.', to: '/vocabulary/notebook/review' }
  }
  if (item.eventType === GRADING_OVERDUE && item.gradingJobId) {
    return { text: 'Giáo viên chưa chấm bài của bạn. Bạn có thể chờ tiếp hoặc đổi giáo viên', to: `/grading-jobs/${item.gradingJobId}` }
  }
  if (item.eventType === GRADING_CANCELLED && item.gradingJobId) {
    return { text: 'Yêu cầu chấm bài đã tự hủy vì chưa có giáo viên chấm xong. Point (nếu có) đã được hoàn lại; lượt giáo viên chấm (nếu đã dùng) được cộng lại thành lượt bù.', to: `/grading-jobs/${item.gradingJobId}` }
  }
  if (item.eventType === GRADING_COMPLETED) {
    // The job page knows what was graded and sends the learner to that result or history list.
    return {
      text: 'Giáo viên đã chấm xong bài của bạn. Xem nhận xét và các lỗi cần sửa',
      to: item.gradingJobId ? `/grading-jobs/${item.gradingJobId}?from=notice` : EXAMINER_REVIEWS_PATH,
    }
  }
  if (item.eventType === GRADING_REQUESTED) {
    return { text: 'Có bài mới chờ bạn chấm (hạn 48 giờ)', to: examinerQueue(item.gradingJobId) }
  }
  if (item.eventType === GRADING_DUE_SOON) {
    return { text: 'Có bài sắp quá hạn chấm (còn khoảng 12 giờ). Hãy ưu tiên chấm', to: examinerQueue(item.gradingJobId) }
  }
  if (item.eventType.startsWith('community.')) {
    return {
      text: COMMUNITY_TEXT[item.eventType] ?? 'Có hoạt động mới trong cộng đồng',
      to: item.postId ? `/community/posts/${item.postId}` : `/community/users/${item.actorId}`,
    }
  }
  return { text: 'Bạn có thông báo mới.', to: '/overview' }
}
