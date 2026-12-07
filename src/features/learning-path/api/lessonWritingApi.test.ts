import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest, HttpError } from '@/lib/httpClient'
import { isApiError } from './apiError'
import {
  getLessonEssay,
  getLessonEssayHistory,
  reviseLessonEssay,
  submitLessonEssay,
  submitLessonEssayToExaminer,
} from './lessonWritingApi'

vi.mock('@/lib/httpClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/httpClient')>()),
  apiRequest: vi.fn(),
}))

const request = vi.mocked(apiRequest)

const SHORT_GRADE = {
  submissionId: 'sub-1', status: 'GRADED', passed: false, wordCount: 6, criteria: [], overallBand: null, countsForMastery: false,
  checklist: [{ code: 'C1', judgment: 'FAIL', excerpt: 'many tree', reason: 'Sai số nhiều.', fix: 'many trees', knowledgePointId: 'kp-1' }],
  rewrite: 'There are many trees.',
}

beforeEach(() => { request.mockReset() })

describe('sending a lesson essay', () => {
  it('posts the essay of the block and maps the short result: checklist, rewrite, no band, counts for mastery', async () => {
    request.mockResolvedValueOnce(SHORT_GRADE)
    const grade = await submitLessonEssay('lesson-1', 'block-1', { requestId: 'req-1', essayText: 'many tree' })

    expect(request).toHaveBeenCalledWith('/api/learning/lessons/lesson-1/essays/block-1/submissions', expect.objectContaining({
      method: 'POST', auth: true, body: { requestId: 'req-1', essayText: 'many tree' },
    }))
    expect(grade.overallBand).toBeNull()
    expect(grade.countsForMastery).toBe(false)
    expect(grade.rewrite).toBe('There are many trees.')
    expect(grade.checklist).toEqual([
      { code: 'C1', criterion: null, judgment: 'FAIL', excerpt: 'many tree', reason: 'Sai số nhiều.', fix: 'many trees', knowledgePointId: 'kp-1' },
    ])
  })

  it('returns a grade the server already has without reading it again', async () => {
    request.mockResolvedValueOnce(SHORT_GRADE)
    const grade = await submitLessonEssay('lesson-1', 'block-1', { requestId: 'req-1', essayText: 'x' })
    expect(grade.status).toBe('GRADED')
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('turns a refusal for lack of points into the error the screen explains', async () => {
    request.mockRejectedValueOnce(new HttpError(402, 'No points', { code: 'INSUFFICIENT_POINTS', detail: 'No points' }, 'INSUFFICIENT_POINTS'))
    const failure = await submitLessonEssay('lesson-1', 'block-1', { requestId: 'req-1', essayText: 'x' }).catch((reason: unknown) => reason)
    expect(isApiError(failure)).toBe(true)
    expect(failure).toMatchObject({ status: 402, code: 'INSUFFICIENT_POINTS' })
  })

  it('turns an essay the server could not pay for after grading into the same points error', async () => {
    request.mockResolvedValueOnce({ submissionId: 'sub-1', status: 'PAYMENT_PENDING', code: 'INSUFFICIENT_POINTS' })
    const failure = await submitLessonEssay('lesson-1', 'block-1', { requestId: 'req-1', essayText: 'x' }).catch((reason: unknown) => reason)
    expect(failure).toMatchObject({ status: 402, code: 'INSUFFICIENT_POINTS' })
  })
})

describe('revising a lesson essay', () => {
  it('posts to the revisions of the submission it continues', async () => {
    request.mockResolvedValueOnce({ ...SHORT_GRADE, submissionId: 'sub-2' })
    const grade = await reviseLessonEssay('sub-1', { requestId: 'req-2', essayText: 'many trees' })

    expect(request).toHaveBeenCalledWith('/api/learning/writing-submissions/sub-1/revisions', expect.objectContaining({
      method: 'POST', auth: true, body: { requestId: 'req-2', essayText: 'many trees' },
    }))
    expect(grade.submissionId).toBe('sub-2')
  })

  it('counts three revisions after the first essay, and none left once they are used', async () => {
    request.mockResolvedValueOnce({
      versions: [{ submissionId: 'a' }, { submissionId: 'b' }], canRevise: true, reviseFromSubmissionId: 'b',
    })
    await expect(getLessonEssayHistory('a')).resolves.toEqual({ canRevise: true, reviseFromSubmissionId: 'b', revisionsLeft: 2 })

    request.mockResolvedValueOnce({
      versions: [{ submissionId: 'a' }, { submissionId: 'b' }, { submissionId: 'c' }, { submissionId: 'd' }], canRevise: true, reviseFromSubmissionId: 'd',
    })
    await expect(getLessonEssayHistory('a')).resolves.toEqual({ canRevise: false, reviseFromSubmissionId: 'd', revisionsLeft: 0 })
    expect(request).toHaveBeenCalledWith('/api/learning/writing-submissions/a/history', expect.objectContaining({ auth: true }))
  })

  it('cannot revise when the server says a revision is already in progress', async () => {
    request.mockResolvedValueOnce({ versions: [{ submissionId: 'a' }], canRevise: false, reviseFromSubmissionId: 'a' })
    await expect(getLessonEssayHistory('a')).resolves.toEqual({ canRevise: false, reviseFromSubmissionId: 'a', revisionsLeft: 3 })
  })
})

describe('sending a lesson essay to an examiner', () => {
  it('posts the essay and the chosen examiner to the examiner route of the block', async () => {
    request.mockResolvedValueOnce({ submissionId: 'sub-9', status: 'AWAITING_EXAMINER' })
    const sent = await submitLessonEssayToExaminer('lesson-1', 'block-1', { requestId: 'req-3', essayText: 'My essay', examinerId: 'examiner-1' })

    expect(request).toHaveBeenCalledWith('/api/learning/lessons/lesson-1/essays/block-1/examiner-submissions', expect.objectContaining({
      method: 'POST', auth: true, body: { requestId: 'req-3', essayText: 'My essay', examinerId: 'examiner-1' },
    }))
    expect(sent).toEqual({ submissionId: 'sub-9', status: 'AWAITING_EXAMINER' })
  })

  it('says a short answer cannot go to an examiner', async () => {
    request.mockRejectedValueOnce(new HttpError(409, 'No', { code: 'EXAMINER_NOT_AVAILABLE_FOR_SHORT', detail: 'No' }, 'EXAMINER_NOT_AVAILABLE_FOR_SHORT'))
    const failure = await submitLessonEssayToExaminer('lesson-1', 'block-1', { requestId: 'r', essayText: 'x', examinerId: 'e' }).catch((reason: unknown) => reason)
    expect(failure).toMatchObject({ status: 409, code: 'EXAMINER_NOT_AVAILABLE_FOR_SHORT' })
  })
})

describe('reading a stored lesson essay', () => {
  it('returns the text and the grade of a graded submission', async () => {
    request.mockResolvedValueOnce({ ...SHORT_GRADE, essayText: 'many tree' })
    const grade = await getLessonEssay('sub-1')
    expect(grade.essayText).toBe('many tree')
    expect(grade.status).toBe('GRADED')
  })

  it('returns an essay at an examiner as it is, without waiting for a grade', async () => {
    request.mockResolvedValueOnce({ submissionId: 'sub-7', status: 'AWAITING_EXAMINER', essayText: 'Sent' })
    const grade = await getLessonEssay('sub-7')
    expect(grade.status).toBe('AWAITING_EXAMINER')
    expect(request).toHaveBeenCalledTimes(1)
  })
})
