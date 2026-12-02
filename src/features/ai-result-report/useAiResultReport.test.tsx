import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpError, clearAccessToken, setAccessToken } from '@/lib/httpClient'
import { errorCodeOf } from './aiResultReportApi'
import { useAiResultReport } from './useAiResultReport'

const FIRST = '5b0f6c1e-2222-4a2b-9c3d-000000000001'
const SECOND = '5b0f6c1e-2222-4a2b-9c3d-000000000002'
const view = (subjectId: string, overrides: Record<string, unknown> = {}) => ({
  id: '9d3f0a52-3333-4b6c-8d1e-000000000002', subjectType: 'SPEAKING_SUBMISSION', subjectId, reason: 'WRONG_SCORE', note: null,
  status: 'PENDING', resolutionNote: null, refundedPoints: 0, createdAt: '2026-12-02T01:00:00Z', resolvedAt: null, ...overrides,
})

const fetchMock = vi.fn<typeof fetch>()
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const subjectOf = (input: RequestInfo | URL) => new URL(String(input)).searchParams.get('subjectId')

describe('useAiResultReport', () => {
  beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); setAccessToken('test-access-token') })
  afterEach(() => { clearAccessToken(); vi.unstubAllGlobals() })

  it('is loading, then ready with no report when the server answers 404', async () => {
    fetchMock.mockResolvedValue(json({ message: 'Chưa có báo cáo.' }, 404))
    const { result } = renderHook(() => useAiResultReport({ subjectType: 'SPEAKING_SUBMISSION', subjectId: FIRST }))

    expect(result.current.status).toBe('loading')
    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(result.current.report).toBeNull()
    expect(result.current.justSent).toBe(false)
  })

  it('is in error, with no report, when the read fails for another reason', async () => {
    fetchMock.mockResolvedValue(json({ message: 'Lỗi máy chủ.' }, 500))
    const { result } = renderHook(() => useAiResultReport({ subjectType: 'SPEAKING_SUBMISSION', subjectId: FIRST }))

    await waitFor(() => expect(result.current.status).toBe('error'))
    expect(result.current.report).toBeNull()
  })

  it('keeps the report it filed and marks it as just sent', async () => {
    fetchMock.mockImplementation(async (_input, options = {}) => options.method === 'POST' ? json(view(FIRST), 201) : json({ message: 'Chưa có.' }, 404))
    const { result } = renderHook(() => useAiResultReport({ subjectType: 'SPEAKING_SUBMISSION', subjectId: FIRST }))
    await waitFor(() => expect(result.current.status).toBe('ready'))

    await act(() => result.current.submit({ reason: 'WRONG_SCORE', note: '' }))

    expect(result.current.report?.status).toBe('PENDING')
    expect(result.current.justSent).toBe(true)
  })

  it('throws any other refusal for the caller to show and keeps the state', async () => {
    fetchMock.mockImplementation(async (_input, options = {}) => options.method === 'POST'
      ? json({ message: 'Bài này chưa được AI chấm xong.', details: { code: 'AI_RESULT_NOT_REPORTABLE' } }, 409)
      : json({ message: 'Chưa có.' }, 404))
    const { result } = renderHook(() => useAiResultReport({ subjectType: 'SPEAKING_SUBMISSION', subjectId: FIRST }))
    await waitFor(() => expect(result.current.status).toBe('ready'))

    const refusal = await act(async () => result.current.submit({ reason: 'WRONG_SCORE', note: '' }).catch((error: unknown) => error))

    expect(refusal).toBeInstanceOf(HttpError)
    expect(errorCodeOf(refusal)).toBe('AI_RESULT_NOT_REPORTABLE')
    expect((refusal as HttpError).message).toBe('Bài này chưa được AI chấm xong.')
    expect(result.current.report).toBeNull()
    expect(result.current.justSent).toBe(false)
  })

  it('reads the report of the new result when the subject changes', async () => {
    fetchMock.mockImplementation(async (input) => subjectOf(input) === SECOND
      ? json(view(SECOND, { status: 'DISMISSED', resolutionNote: 'Đúng band.' }))
      : json({ message: 'Chưa có.' }, 404))
    const { result, rerender } = renderHook(({ id }) => useAiResultReport({ subjectType: 'SPEAKING_SUBMISSION', subjectId: id }), { initialProps: { id: FIRST } })
    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(result.current.report).toBeNull()

    rerender({ id: SECOND })

    expect(result.current.status).toBe('loading')
    await waitFor(() => expect(result.current.report?.status).toBe('DISMISSED'))
  })
})
