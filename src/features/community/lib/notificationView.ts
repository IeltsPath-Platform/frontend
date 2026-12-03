import type { Notification } from '../api/communityApi'

export const GRADING_OVERDUE = 'assessment.grading-overdue.v1'
export const GRADING_CANCELLED = 'assessment.grading-cancelled.v1'
export const GRADING_DUE_SOON = 'assessment.grading-due-soon.v1'
export const GRADING_REQUESTED = 'assessment.grading-requested.v1'
export const GRADING_COMPLETED = 'assessment.grading-completed.v1'
export const SUBSCRIPTION_GRANTED = 'access.subscription-granted.v1'
export const SUBSCRIPTION_EXPIRY_NOTICE = 'access.subscription-expiry-notice.v1'
export const RESULT_READY = 'assessment.result-ready.v1'
export const VOCABULARY_REVIEW_DUE = 'library.vocabulary-review-due.v1'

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
export function describeNotification(item: Pick<Notification, 'eventType' | 'postId' | 'actorId' | 'gradingJobId'>): { text: string; to: string } {
  if (item.eventType === SUBSCRIPTION_GRANTED) {
    return { text: 'Bạn đã được nâng cấp Premium. Xem các quyền lợi học tập của gói.', to: '/overview' }
  }
  if (item.eventType === SUBSCRIPTION_EXPIRY_NOTICE) {
    return { text: 'Gói Premium của bạn sắp hết hạn hoặc đã hết hạn. Xem thông tin gói.', to: '/overview' }
  }
  if (item.eventType === RESULT_READY) {
    return { text: 'Kết quả bài thi của bạn đã sẵn sàng. Xem chi tiết kết quả.', to: '/overview?tab=detailed-stats' }
  }
  if (item.eventType === VOCABULARY_REVIEW_DUE) {
    return { text: 'Bạn có từ vựng đến hạn ôn tập. Ôn ngay để nhớ lâu hơn.', to: '/vocabulary/notebook/review' }
  }
  if (item.eventType === GRADING_OVERDUE && item.gradingJobId) {
    return { text: 'Giáo viên chưa chấm bài của bạn. Bạn có thể chờ tiếp hoặc đổi giáo viên', to: `/grading-jobs/${item.gradingJobId}` }
  }
  if (item.eventType === GRADING_CANCELLED && item.gradingJobId) {
    return { text: 'Yêu cầu chấm bài đã tự hủy vì giáo viên không chấm kịp. Lượt chấm đã được hoàn lại cho bạn', to: `/grading-jobs/${item.gradingJobId}` }
  }
  if (item.eventType === GRADING_COMPLETED) {
    return { text: 'Giáo viên đã chấm xong bài của bạn. Xem nhận xét và các lỗi cần sửa', to: EXAMINER_REVIEWS_PATH }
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
