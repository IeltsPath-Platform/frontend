import { describe, expect, it, vi } from 'vitest'
import { HttpError } from '@/lib/httpClient'
import { awaitWritingGrade, stillGrading, type WritingGradeState } from './awaitWritingGrade'

const noWait = () => Promise.resolve()
const state = (status: string, extra: Partial<WritingGradeState> = {}): WritingGradeState => ({ submissionId: 's-1', status, ...extra })

describe('awaitWritingGrade', () => {
  it('reads the essay until it is graded and paid for', async () => {
    const read = vi.fn()
      .mockResolvedValueOnce(state('GRADING'))
      .mockResolvedValueOnce(state('PAYMENT_PENDING'))
      .mockResolvedValueOnce(state('GRADED', { code: null }))

    const graded = await awaitWritingGrade(state('GRADING'), read, noWait)

    expect(graded.status).toBe('GRADED')
    expect(read).toHaveBeenCalledTimes(3)
    expect(read).toHaveBeenCalledWith('s-1')
  })

  it('returns an essay already graded without reading it again', async () => {
    const read = vi.fn()
    expect((await awaitWritingGrade(state('GRADED'), read, noWait)).status).toBe('GRADED')
    expect(read).not.toHaveBeenCalled()
  })

  it.each([
    [state('FAILED', { failureCode: 'DAILY_LIMIT_REACHED' }), 429, 'DAILY_LIMIT_REACHED'],
    [state('FAILED', { failureCode: 'INVALID_GRADE' }), 503, 'GRADING_UNAVAILABLE'],
    [state('PAYMENT_PENDING', { code: 'INSUFFICIENT_POINTS' }), 402, 'INSUFFICIENT_POINTS'],
    [state('PAYMENT_PENDING', { code: 'PAYMENT_UNAVAILABLE' }), 503, 'PAYMENT_UNAVAILABLE'],
  ])('turns an essay that could not be graded or paid for into the error the screens explain', async (ended, status, code) => {
    const error = await awaitWritingGrade(state('GRADING'), () => Promise.resolve(ended), noWait).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(HttpError)
    expect((error as HttpError).status).toBe(status)
    expect((error as HttpError).code).toBe(code)
    expect(((error as HttpError).body as { code: string }).code).toBe(code)
  })

  it('stops waiting after a few minutes and points to the history', async () => {
    const error = await awaitWritingGrade(state('GRADING'), () => Promise.resolve(state('GRADING')), noWait)
      .catch((caught: unknown) => caught)

    expect((error as HttpError).code).toBe('GRADING_SLOW')
  })

  it('treats a grade waiting for its first debit as still in progress, and a failed debit as finished', () => {
    expect(stillGrading(state('PAYMENT_PENDING'))).toBe(true)
    expect(stillGrading(state('PAYMENT_PENDING', { code: 'INSUFFICIENT_POINTS' }))).toBe(false)
    expect(stillGrading(state('AWAITING_EXAMINER'))).toBe(false)
  })
})
