import { describe, expect, it } from 'vitest'
import { describeNotification } from './notificationView'

const base = { postId: null, actorId: '20000000-0000-4000-8000-000000000001', gradingJobId: null }
const job = '50000000-0000-4000-8000-000000000001'

describe('describeNotification', () => {
  it('tells the learner the examiner is late and leads to the job, where they wait or change examiner', () => {
    expect(describeNotification({ ...base, eventType: 'assessment.grading-overdue.v1', gradingJobId: job }))
      .toEqual({ text: 'Giáo viên chưa chấm bài của bạn. Bạn có thể chờ tiếp hoặc đổi giáo viên', to: `/grading-jobs/${job}` })
  })

  it('tells the learner the request was cancelled by itself and the credit is back, leading to the job', () => {
    expect(describeNotification({ ...base, eventType: 'assessment.grading-cancelled.v1', gradingJobId: job }))
      .toEqual({ text: 'Yêu cầu chấm bài đã tự hủy vì giáo viên không chấm kịp. Lượt chấm đã được hoàn lại cho bạn', to: `/grading-jobs/${job}` })
  })

  it('reminds the examiner that a job will be late soon and leads to the queue, without naming the learner', () => {
    const view = describeNotification({ ...base, eventType: 'assessment.grading-due-soon.v1', gradingJobId: job })
    // The notice knows the job, not its skill: the examiner's screen finds the queue of Writing or Speaking.
    expect(view.to).toBe(`/examiner/grading/job/${job}`)
    expect(view.text).toContain('sắp quá hạn')
  })

  it('tells the learner the examiner finished and leads to the list of graded essays, where each opens to the comments', () => {
    expect(describeNotification({ ...base, eventType: 'assessment.grading-completed.v1', gradingJobId: job }))
      .toEqual({ text: 'Giáo viên đã chấm xong bài của bạn. Xem nhận xét và các lỗi cần sửa', to: '/writing-reviews' })
  })

  it('tells the examiner a learner chose them and leads to the queue, without naming the learner', () => {
    expect(describeNotification({ ...base, eventType: 'assessment.grading-requested.v1', gradingJobId: job }))
      .toEqual({ text: 'Có bài mới chờ bạn chấm (hạn 48 giờ)', to: `/examiner/grading/job/${job}` })
  })

  it('falls back to the Writing queue when a notice of the examiner has no job', () => {
    expect(describeNotification({ ...base, eventType: 'assessment.grading-requested.v1', gradingJobId: null }).to).toBe('/examiner/grading/writing')
  })

  it('keeps the community notifications as they were', () => {
    expect(describeNotification({ ...base, eventType: 'community.user-followed.v1' }))
      .toEqual({ text: 'Một học viên đã theo dõi bạn', to: `/community/users/${base.actorId}` })
    expect(describeNotification({ ...base, eventType: 'community.post-reacted.v1', postId: 'p1' }))
      .toEqual({ text: 'Bài viết của bạn nhận được cảm xúc', to: '/community/posts/p1' })
    expect(describeNotification({ ...base, eventType: 'community.comment-created.v1', postId: 'p1' }).text)
      .toBe('Có bình luận mới trên bài viết')
  })

  it('describes a granted Premium plan and links to the overview', () => {
    expect(describeNotification({ ...base, eventType: 'access.subscription-granted.v1' }))
      .toEqual({ text: 'Bạn đã được nâng cấp Premium. Xem các quyền lợi học tập của gói.', to: '/overview' })
  })

  it('describes an expiring Premium plan and links to the overview', () => {
    expect(describeNotification({ ...base, eventType: 'access.subscription-expiry-notice.v1' }))
      .toEqual({ text: 'Gói Premium của bạn sắp hết hạn hoặc đã hết hạn. Xem thông tin gói.', to: '/overview' })
  })

  it('describes a ready placement or mock result and links to detailed results', () => {
    expect(describeNotification({ ...base, eventType: 'assessment.result-ready.v1' }))
      .toEqual({ text: 'Kết quả bài thi của bạn đã sẵn sàng. Xem chi tiết kết quả.', to: '/overview?tab=detailed-stats' })
  })

  it('reminds the learner that saved words are due and leads straight to the review', () => {
    expect(describeNotification({ ...base, eventType: 'library.vocabulary-review-due.v1' }))
      .toEqual({ text: 'Bạn có từ vựng đến hạn ôn tập. Ôn ngay để nhớ lâu hơn.', to: '/vocabulary/notebook/review' })
  })

  it('uses a neutral message and safe destination for unknown non-community event types', () => {
    expect(describeNotification({ ...base, eventType: 'future.notice.v1' }))
      .toEqual({ text: 'Bạn có thông báo mới.', to: '/overview' })
  })

  it('does not send a late-examiner notice without a job to a broken link', () => {
    expect(describeNotification({ ...base, eventType: 'assessment.grading-overdue.v1' }).to).toBe('/overview')
  })
})
