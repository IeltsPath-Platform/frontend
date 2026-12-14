import { describe, expect, it, vi } from 'vitest'
import { HttpError } from '@/lib/httpClient'
import { toApiError } from './apiError'
import { createHttpLearningApi } from './httpLearningApi'

const request = vi.hoisted(() => vi.fn())
vi.mock('@/lib/httpClient', async (original) => ({ ...await original<typeof import('@/lib/httpClient')>(), apiRequest: request }))

describe('pending examiner errors', () => {
  it.each(['RESULT_PENDING_EXAMINER', 'COURSE_TEST_PENDING'])('preserves %s and its server message from details', async (code) => {
    const error = new HttpError(code === 'COURSE_TEST_PENDING' ? 409 : 404, 'Request failed', {
      message: 'Bài đang chờ giáo viên chấm.', details: { code },
    })
    expect(toApiError(error)).toMatchObject({ code, message: 'Bài đang chờ giáo viên chấm.' })
    request.mockRejectedValue(error)
    await expect(createHttpLearningApi().getAttemptResult('attempt')).rejects.toMatchObject({ code, message: 'Bài đang chờ giáo viên chấm.' })
  })
})
