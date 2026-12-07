import { describe, expect, it } from 'vitest'
import type { PracticeAttemptView, PracticeEssay } from '~types/learningPath'
import { ApiError } from '../api/apiError'
import {
  isWritingReview,
  shortPromptOf,
  writingReviewDecisionMessage,
  writingReviewEssayMessage,
  writingReviewOutcome,
} from './writingReview'

const essay = (overrides: Partial<PracticeEssay>): PracticeEssay => ({
  id: 'q-1', number: 1, prompt: 'Prompt', task: null, minWords: null, passBand: null, latest: null, ...overrides,
})

const attempt = (essays: PracticeEssay[]): PracticeAttemptView => ({
  attemptId: 'attempt-1', packageId: 'package-1', packageVersionId: 'version-1', passage: null, audio: null, questions: [], essays,
})

describe('isWritingReview', () => {
  it('is true only for a review raised by a weak criterion of an essay', () => {
    expect(isWritingReview({ triggerKind: 'WRITING_CRITERION' })).toBe(true)
    expect(isWritingReview({ triggerKind: 'SPEAKING_CRITERION' })).toBe(false)
    expect(isWritingReview({ triggerKind: null })).toBe(false)
    expect(isWritingReview({})).toBe(false)
  })
})

describe('shortPromptOf', () => {
  it('finds the short prompt of the attempt', () => {
    const short = essay({ id: 'q-short', short: true })
    expect(shortPromptOf(attempt([essay({ id: 'q-essay', task: 'TASK_2' }), short]))).toBe(short)
  })

  it('is null when there is no attempt or no short prompt in it', () => {
    expect(shortPromptOf(null)).toBeNull()
    expect(shortPromptOf(undefined)).toBeNull()
    expect(shortPromptOf(attempt([essay({ task: 'TASK_1' })]))).toBeNull()
  })
})

describe('writingReviewOutcome', () => {
  it('finishes the review on a pass, and says the path is open again only for a blocking review', () => {
    const blocking = writingReviewOutcome({ status: 'DONE', blocking: true, failedSets: 0 }, true)
    expect(blocking.kind).toBe('DONE')
    expect(blocking.text).toContain('Lộ trình đã mở lại')
    expect(writingReviewOutcome({ status: 'DONE', blocking: false, failedSets: 0 }, false).text).not.toContain('Lộ trình')
  })

  it('sends a first failed prompt back to the reminder with a new prompt', () => {
    expect(writingReviewOutcome({ status: 'PENDING', blocking: true, failedSets: 1 }, true).kind).toBe('RETRY')
    expect(writingReviewOutcome({ status: 'PENDING', blocking: false, failedSets: 1 }, false).kind).toBe('RETRY')
  })

  it('makes a blocking review optional after two failed prompts and says why', () => {
    const outcome = writingReviewOutcome({ status: 'PENDING', blocking: false, failedSets: 2 }, true)
    expect(outcome.kind).toBe('NOW_OPTIONAL')
    expect(outcome.text).toContain('chưa đạt ở 2 đề')
  })

  it('makes a blocking review optional when no prompt is left', () => {
    const outcome = writingReviewOutcome({ status: 'PENDING', blocking: false, failedSets: 1 }, true)
    expect(outcome.kind).toBe('NOW_OPTIONAL')
    expect(outcome.text).toContain('chưa còn đề ôn mới')
  })

  it('skips an optional review that failed twice or ran out of prompts', () => {
    const failed = writingReviewOutcome({ status: 'SKIPPED', blocking: false, failedSets: 2 }, false)
    expect(failed.kind).toBe('SKIPPED')
    expect(failed.text).toContain('chưa đạt ở 2 đề')
    expect(writingReviewOutcome({ status: 'SKIPPED', blocking: false, failedSets: 0 }, false).text).toContain('chưa còn đề ôn mới')
  })
})

describe('writing review messages', () => {
  it('explains the grading failures without a charge', () => {
    expect(writingReviewEssayMessage(new ApiError(402, 'INSUFFICIENT_POINTS', 'x'))).toContain('Chưa có điểm nào bị trừ')
    expect(writingReviewEssayMessage(new ApiError(503, 'GRADING_UNAVAILABLE', 'x'))).toContain('chưa bị trừ điểm')
    expect(writingReviewEssayMessage(new ApiError(429, 'DAILY_LIMIT_REACHED', 'x'))).toContain('ngày mai')
  })

  it('tells the learner to reload when the prompt was closed', () => {
    expect(writingReviewEssayMessage(new ApiError(409, 'REVIEW_SET_CLOSED', 'x'))).toContain('tải lại trang')
    expect(writingReviewDecisionMessage(new ApiError(409, 'REVIEW_SET_CLOSED', 'x'))).toContain('tải lại trang')
  })

  it('says an essay that is not graded yet cannot decide the review', () => {
    expect(writingReviewDecisionMessage(new ApiError(409, 'VALIDATION_FAILED', 'ESSAY_NOT_GRADED'))).toContain('chưa được chấm xong')
  })

  it('asks for the reminder first when the theory step was skipped', () => {
    expect(writingReviewDecisionMessage(new ApiError(409, 'REVIEW_REQUIRED', 'THEORY_REQUIRED'))).toContain('phần nhắc lại')
  })
})
