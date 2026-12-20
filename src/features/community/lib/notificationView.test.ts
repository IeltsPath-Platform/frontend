import { describe, expect, it } from 'vitest'
import { describeNotification, isAiResultReportResolved } from './notificationView'

const base = { postId: null, actorId: '20000000-0000-4000-8000-000000000001', gradingJobId: null }
const job = '50000000-0000-4000-8000-000000000001'

describe('describeNotification', () => {
  it('tells the learner the examiner is late and leads to the job, where they wait or change examiner', () => {
    expect(describeNotification({ ...base, eventType: 'assessment.grading-overdue.v1', gradingJobId: job }))
      .toEqual({ text: 'Giáo viên chưa chấm bài của bạn. Bạn có thể chờ tiếp hoặc đổi giáo viên', to: `/grading-jobs/${job}` })
  })

  it('tells the learner the request was cancelled by itself and the credit is back, leading to the job', () => {
    expect(describeNotification({ ...base, eventType: 'assessment.grading-cancelled.v1', gradingJobId: job }))
      .toEqual({ text: 'Yêu cầu chấm bài đã tự hủy vì chưa có giáo viên chấm xong. Point (nếu có) đã được hoàn lại; lượt giáo viên chấm (nếu đã dùng) được cộng lại thành lượt bù.', to: `/grading-jobs/${job}` })
  })

  it('reminds the examiner that a job will be late soon and leads to the queue, without naming the learner', () => {
    const view = describeNotification({ ...base, eventType: 'assessment.grading-due-soon.v1', gradingJobId: job })
    // The notice knows the job, not its skill: the examiner's screen finds the queue of Writing or Speaking.
    expect(view.to).toBe(`/examiner/grading/job/${job}`)
    expect(view.text).toContain('sắp quá hạn')
  })

  it('tells the learner the examiner finished and leads to the job page, which opens what was graded', () => {
    const text = 'Giáo viên đã chấm xong bài của bạn. Xem nhận xét và các lỗi cần sửa'
    expect(describeNotification({ ...base, eventType: 'assessment.grading-completed.v1', gradingJobId: job }))
      .toEqual({ text, to: `/grading-jobs/${job}?from=notice` })
    expect(describeNotification({ ...base, eventType: 'assessment.grading-completed.v1', gradingJobId: null }))
      .toEqual({ text, to: '/writing-reviews' })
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

  it('links a ready placement or mock result to its own report', () => {
    expect(describeNotification({ ...base, eventType: 'assessment.result-ready.v1', data: { subjectType: 'PLACEMENT', attemptId: 'a1' } }).to)
      .toBe('/learn/placement/results/a1')
    expect(describeNotification({ ...base, eventType: 'assessment.result-ready.v1', data: { subjectType: 'MOCK', attemptId: 'a2' } }))
      .toEqual({ text: 'Kết quả bài thi thử của bạn đã có. Xem chi tiết kết quả.', to: '/mock-exams/attempts/a2/result' })
  })

  it('tells the learner that an examiner has part of the placement test, without promising a band', () => {
    const body = 'AI chưa chấm được một phần bài test đầu vào “Đề A” nên phần đó đã được chuyển cho giáo viên. Bạn sẽ được báo khi có đủ kết quả.'
    expect(describeNotification({
      ...base, eventType: 'assessment.result-awaiting-examiner.v1', body, data: { subjectType: 'PLACEMENT', attemptId: 'a1' },
    })).toEqual({ text: body, to: '/learn/placement/results/a1' })
  })

  it('names the test and band the notice carries', () => {
    expect(describeNotification({
      ...base, eventType: 'assessment.result-ready.v1', body: 'Kết quả bài thi thử “IELTS Mock Test 3” đã có: band 6.0.',
      data: { subjectType: 'MOCK', attemptId: 'a2' },
    })).toEqual({ text: 'Kết quả bài thi thử “IELTS Mock Test 3” đã có: band 6.0. Xem chi tiết kết quả.', to: '/mock-exams/attempts/a2/result' })
    expect(describeNotification({
      ...base, eventType: 'assessment.result-ready.v1', body: 'Kết quả bài test đầu vào “Đề A” đã đủ 4 kỹ năng: band 5.5.',
      data: { subjectType: 'PLACEMENT', attemptId: 'a1' },
    }).text).toBe('Kết quả bài test đầu vào “Đề A” đã đủ 4 kỹ năng: band 5.5. Xem band và khóa học gợi ý.')
  })

  it('opens the mock list of the submission history for a result notice stored without its test', () => {
    expect(describeNotification({ ...base, eventType: 'assessment.result-ready.v1' }))
      .toEqual({ text: 'Kết quả một bài thi thử của bạn đã có. Xem trong lịch sử thi thử.', to: '/submission-history?tab=mock' })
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

describe('describeNotification for the answer to a report of an AI result', () => {
  const TITLE = 'Giáo viên đã phản hồi báo cáo kết quả AI'
  const writing = 'a1000000-0000-4000-8000-000000000001'
  const speaking = 'a2000000-0000-4000-8000-000000000002'
  const item = 'a3000000-0000-4000-8000-000000000003'
  const attempt = 'a4000000-0000-4000-8000-000000000004'
  const MY_REPORTS = '/submission-history?tab=ai-reports'
  const answer = (overrides: Record<string, unknown> = {}) => ({
    ...base, eventType: 'AI_RESULT_REPORT_RESOLVED', title: TITLE, body: 'AI chấm sai điểm, đã hoàn 3 point.',
    data: { subjectType: 'WRITING_SUBMISSION', subjectId: writing }, ...overrides,
  })

  it('says what the notification itself says: its title and its body', () => {
    expect(describeNotification(answer()).text).toBe(`${TITLE}. AI chấm sai điểm, đã hoàn 3 point.`)
    expect(describeNotification(answer({ body: 'Nhận xét của AI chưa phù hợp, đã hoàn 2 point.' })).text)
      .toBe(`${TITLE}. Nhận xét của AI chưa phù hợp, đã hoàn 2 point.`)
    expect(describeNotification(answer({ body: 'Kết quả AI được giữ nguyên.' })).text).toBe(`${TITLE}. Kết quả AI được giữ nguyên.`)
  })

  it('says it in its own words when the notification carries no text', () => {
    expect(describeNotification(answer({ title: null, body: undefined })).text).toBe('Giáo viên đã phản hồi báo cáo kết quả AI của bạn.')
    expect(describeNotification(answer({ title: '  ', body: '  ' })).text).toBe('Giáo viên đã phản hồi báo cáo kết quả AI của bạn.')
  })

  it('opens a Writing submission by its id', () => {
    expect(describeNotification(answer()).to).toBe(`/practice/writing/submissions/${writing}/result`)
  })

  it('opens a Speaking submission by its id', () => {
    expect(describeNotification(answer({ data: { subjectType: 'SPEAKING_SUBMISSION', subjectId: speaking } })).to)
      .toBe(`/practice/speaking/submissions/${speaking}/result`)
  })

  it('opens the result of a test by its attempt, which tells a placement test from any other', () => {
    expect(describeNotification(answer({ data: { subjectType: 'ASSESSMENT_ESSAY', subjectId: item, attemptId: attempt } })).to)
      .toBe(`/learn/results/${attempt}`)
  })

  it('reads the subject from the fields beside the text when the notification has no data object', () => {
    expect(describeNotification(answer({ data: null, subjectType: 'SPEAKING_SUBMISSION', subjectId: speaking })).to)
      .toBe(`/practice/speaking/submissions/${speaking}/result`)
    expect(describeNotification(answer({ data: undefined, subjectType: 'ASSESSMENT_ESSAY', subjectId: item, attemptId: attempt })).to)
      .toBe(`/learn/results/${attempt}`)
  })

  it('falls back to the learner list of reports when the result cannot be told', () => {
    // A test essay without its attempt, an unknown kind of result, a missing id, and no data at all.
    expect(describeNotification(answer({ data: { subjectType: 'ASSESSMENT_ESSAY', subjectId: item } })).to).toBe(MY_REPORTS)
    expect(describeNotification(answer({ data: { subjectType: 'MOCK_TEST', subjectId: item } })).to).toBe(MY_REPORTS)
    expect(describeNotification(answer({ data: { subjectType: 'WRITING_SUBMISSION' } })).to).toBe(MY_REPORTS)
    expect(describeNotification(answer({ data: { subjectType: 'WRITING_SUBMISSION', subjectId: '   ' } })).to).toBe(MY_REPORTS)
    expect(describeNotification(answer({ data: null })).to).toBe(MY_REPORTS)
    expect(describeNotification(answer({ data: { subjectType: 42, subjectId: { id: writing } } })).to).toBe(MY_REPORTS)
  })

  it('does not put an id it cannot trust into the address as it is', () => {
    expect(describeNotification(answer({ data: { subjectType: 'WRITING_SUBMISSION', subjectId: 'a/b?c' } })).to)
      .toBe('/practice/writing/submissions/a%2Fb%3Fc/result')
  })

  it('knows the type by its words, whichever way the server spells it', () => {
    for (const name of ['AI_RESULT_REPORT_RESOLVED', 'ai-result-report-resolved', 'learning.ai-result-report-resolved.v1', 'AiResultReportResolved.v1']) {
      expect(isAiResultReportResolved(name)).toBe(true)
      expect(describeNotification(answer({ eventType: name })).to).toBe(`/practice/writing/submissions/${writing}/result`)
    }
    expect(isAiResultReportResolved('assessment.result-ready.v1')).toBe(false)
    expect(isAiResultReportResolved('community.post-commented.v1')).toBe(false)
    expect(isAiResultReportResolved('AI_RESULT_REPORT_CREATED')).toBe(false)
  })

  it('leaves every other notification as it was, even one that carries the same data', () => {
    expect(describeNotification({ ...base, eventType: 'assessment.result-ready.v1', data: { subjectType: 'WRITING_SUBMISSION', subjectId: writing } }))
      .toEqual({ text: 'Kết quả một bài thi thử của bạn đã có. Xem trong lịch sử thi thử.', to: '/submission-history?tab=mock' })
  })
})
