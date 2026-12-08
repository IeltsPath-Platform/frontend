import { describe, expect, it } from 'vitest'
import { mapReviewDetail, mapReviewSubmission, type PracticeAttemptViewDto, type ReviewDetailDto } from './learningAdapters'

const base: ReviewDetailDto = {
  reviewId: 'review-1', reviewStatus: 'PENDING', lessonId: 'lesson-1', theory: ['Dùng *There are* với danh từ số nhiều.'],
  set: null, stage: 'THEORY', failedSets: 0, maxFailedSets: 2, blocking: true, triggerKind: 'WRITING_CRITERION',
}

const shortAttempt: PracticeAttemptViewDto = {
  attemptId: 'attempt-1', packageId: 'package-1', packageVersionId: 'version-1', questions: [],
  sections: [{
    essays: [{
      questionVersionId: 'q-short', sortOrder: 1, stem: 'Rewrite with "There are".', task: 'SHORT', minWords: 3, maxWords: 12,
      format: 'REWRITE', sampleAnswer: 'There are many trees.', images: [{ mediaUrl: 'https://img/chart.png', altText: 'Biểu đồ' }],
      checklist: [{ code: 'C1', criterion: 'Dùng đúng There are' }],
    }],
  }],
}

describe('mapReviewDetail for a Writing review', () => {
  it('keeps the failed sentence of the reminder and has no attempt yet', () => {
    const review = mapReviewDetail({
      ...base,
      writing: { failedSentence: { excerpt: ' There is many trees ', reason: 'Sai hòa hợp chủ vị.', fix: 'There are many trees' } },
    }, '')

    expect(review.stage).toBe('THEORY')
    expect(review.triggerKind).toBe('WRITING_CRITERION')
    expect(review.writing).toEqual({
      attempt: null,
      failedSentence: { excerpt: 'There is many trees', reason: 'Sai hòa hợp chủ vị.', fix: 'There are many trees' },
    })
  })

  it('leaves out reason and fix the grade did not give, and drops a sentence without an excerpt', () => {
    const partial = mapReviewDetail({ ...base, writing: { failedSentence: { excerpt: 'I has a pen' } } }, '')
    expect(partial.writing?.failedSentence).toEqual({ excerpt: 'I has a pen', reason: null, fix: null })

    expect(mapReviewDetail({ ...base, writing: { failedSentence: { excerpt: '  ' } } }, '').writing?.failedSentence).toBeNull()
    expect(mapReviewDetail({ ...base, writing: {} }, '').writing).toEqual({ attempt: null, failedSentence: null })
  })

  it('maps the short prompt of the attempt with its word limit, format and checklist', () => {
    const review = mapReviewDetail({
      ...base,
      stage: 'PRACTICE',
      set: { reviewSetId: 'set-1', packageId: 'package-1', packageVersionId: 'version-1', questions: [] },
      writing: { attempt: shortAttempt },
    }, '')

    expect(review.set?.setId).toBe('set-1')
    expect(review.set?.questions).toEqual([])
    const essay = review.writing?.attempt?.essays[0]
    expect(essay).toMatchObject({
      id: 'q-short', short: true, format: 'REWRITE', minWords: 3, maxWords: 12, task: null,
      checklist: [{ code: 'C1', criterion: 'Dùng đúng There are' }],
      images: [{ mediaUrl: 'https://img/chart.png', altText: 'Biểu đồ' }],
      sampleAnswer: 'There are many trees.',
    })
  })

  it('has no writing part for a multiple-choice review', () => {
    expect(mapReviewDetail({ ...base, triggerKind: 'PRACTICE' }, '')).not.toHaveProperty('writing')
  })

  it('does not mark a whole essay as a short prompt', () => {
    const attempt: PracticeAttemptViewDto = {
      ...shortAttempt,
      sections: [{ essays: [{ questionVersionId: 'q-essay', sortOrder: 1, stem: 'Discuss.', task: 'TASK_2', minWords: 250 }] }],
    }
    const review = mapReviewDetail({ ...base, writing: { attempt } }, '')
    expect(review.writing?.attempt?.essays[0]).not.toHaveProperty('short')
    expect(review.writing?.attempt?.essays[0].task).toBe('TASK_2')
  })
})

describe('mapReviewSubmission for a Writing review', () => {
  it('keeps whether the first essay passed beside the review status and the failed prompts', () => {
    const result = mapReviewSubmission(
      { reviewStatus: 'PENDING', stage: 'THEORY', failedSets: 2, blocking: false, setPassed: false, results: [] },
      '',
      'lesson-1',
    )

    expect(result).toMatchObject({ status: 'PENDING', stage: 'THEORY', failedSets: 2, blocking: false, setPassed: false, passed: false })
  })

  it('treats a done review as passed and leaves setPassed out of a multiple-choice answer', () => {
    expect(mapReviewSubmission({ reviewStatus: 'DONE', setPassed: true, results: [] }, '', null)).toMatchObject({ passed: true, setPassed: true })
    expect(mapReviewSubmission({ reviewStatus: 'DONE', results: [] }, '', null)).not.toHaveProperty('setPassed')
  })
})
