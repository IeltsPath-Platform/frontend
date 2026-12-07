import { describe, expect, it } from 'vitest'
import { HttpError } from '@/lib/httpClient'
import { ApiError, toApiError, userMessage } from './apiError'

describe('errors of the lesson writing routes', () => {
  it('reads the code the server sends for each refusal', () => {
    const code = (status: number, serverCode: string) => toApiError(new HttpError(status, 'x', { code: serverCode })).code
    expect(code(409, 'LESSON_HAS_WRITING')).toBe('LESSON_HAS_WRITING')
    expect(code(409, 'REVISION_LIMIT')).toBe('REVISION_LIMIT')
    expect(code(409, 'REVISION_NOT_LATEST')).toBe('REVISION_NOT_LATEST')
    expect(code(402, 'INSUFFICIENT_POINTS')).toBe('INSUFFICIENT_POINTS')
  })

  it('tells the learner what to do about a lesson that is only complete once written', () => {
    expect(userMessage(new ApiError(409, 'LESSON_HAS_WRITING', 'x'))).toBe('Bài này có phần viết. Hãy viết và nộp bài để hoàn thành bài học.')
  })
})
