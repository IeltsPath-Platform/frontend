import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { API_BASE_URL } from '@/lib/env'
import { clearAccessToken, setAccessToken } from '@/lib/httpClient'
import { AI_DRAFT_STATUSES, QUESTION_DRAFT_TYPES, aiDraftSchema, questionDraftSchema, type AiDraft, type AiDraftQuery, type QuestionGenerationRequest } from '../types'
import { approveQuestionDraft, deleteQuestionDraftItem, fetchAiDraft, fetchAiDrafts, fetchOpenLessonQuestionDraft, patchQuestionDraftItem, rejectAiDraft, requestQuestionDraft } from './aiDraftApi'

const id = '00000000-0000-4000-8000-000000000001'
const base = `${API_BASE_URL}/api/content/admin/ai-drafts`
const draft: AiDraft = {
  id, kind: 'QUESTIONS', status: 'QUEUED',
  request: { nested: { instruction: 'Tạo bản nháp', count: 2, enabled: true, choices: [null, 'a'] } },
  result: null, errorCode: null, model: null, promptVersion: null,
  createdAt: '2026-10-23T01:02:03.123456789Z', finishedAt: null, reviewedAt: null, reviewNote: null,
}
const fetchMock = vi.fn<typeof fetch>()
const generationRequest: QuestionGenerationRequest = { knowledgePointId: id, questionType: 'MULTIPLE_CHOICE', count: 2, instructions: 'Tập trung vào suy luận.' }
const questionItem = {
  itemId: '00000000-0000-4000-8000-000000000002',
  stem: 'Which statement follows?', difficulty: 'MEDIUM', explanation: 'The passage supports A.',
  options: [{ optionKey: 'A', content: 'First answer', sortOrder: 0 }, { optionKey: 'B', content: 'Second answer', sortOrder: 1 }],
  answerSpec: { type: 'CHOICE', correct: 'A', distractors: { B: 'PARAPHRASE_TRAP' } },
}
const questionDraft = { ...draft, request: generationRequest }
const readyQuestionDraft = { ...questionDraft, status: 'READY', result: { revision: 0, items: [questionItem, { ...questionItem, itemId: '00000000-0000-4000-8000-000000000003' }], rejected: [{ index: 2, reason: 'BAD_STEM' }] } }

function json(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } })
}

describe('AI draft API', () => {
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
    setAccessToken('test-access-token')
  })

  afterEach(() => {
    clearAccessToken()
    vi.unstubAllGlobals()
  })

  it('lists the returned array with all optional filters and auth', async () => {
    fetchMock.mockResolvedValue(json([draft]))
    await expect(fetchAiDrafts({ kind: 'QUESTIONS', status: 'QUEUED', page: 0, size: 20 })).resolves.toEqual([draft])
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith(`${base}?kind=QUESTIONS&status=QUEUED&page=0&size=20`, expect.objectContaining({
      method: 'GET', credentials: 'include', headers: expect.objectContaining({ Authorization: 'Bearer test-access-token' }),
    }))
  })

  it('omits unset filters and relies on the server pagination defaults', async () => {
    fetchMock.mockResolvedValue(json([]))
    await expect(fetchAiDrafts()).resolves.toEqual([])
    expect(fetchMock.mock.calls[0]![0]).toBe(base)
  })

  it('supports course filters and the maximum page size', async () => {
    fetchMock.mockResolvedValue(json([]))
    await fetchAiDrafts({ kind: 'COURSE', status: 'READY', page: 3, size: 100 })
    expect(fetchMock.mock.calls[0]![0]).toBe(`${base}?kind=COURSE&status=READY&page=3&size=100`)
  })

  it('sends repeatable kinds and skips rows with unknown kinds or statuses', async () => {
    fetchMock.mockResolvedValue(json([draft, { ...draft, id: '00000000-0000-4000-8000-000000000004', kind: 'UNKNOWN' }, { ...draft, id: '00000000-0000-4000-8000-000000000005', status: 'UNKNOWN' }]))
    await expect(fetchAiDrafts({ kind: ['QUESTIONS', 'SECTION_QUESTIONS'] })).resolves.toEqual([draft])
    expect(fetchMock.mock.calls[0]![0]).toBe(`${base}?kind=QUESTIONS&kind=SECTION_QUESTIONS`)
  })

  it('reads the request as the server stores it, with null for what was not chosen', async () => {
    const stored = { ...generationRequest, difficulty: 'MEDIUM', lessonId: id, blockId: null, sourceAssetId: null, source: null }
    fetchMock.mockImplementation(async () => json({ ...draft, request: stored }, 202))
    await expect(requestQuestionDraft({ ...generationRequest, lessonId: id })).resolves.toMatchObject({ id, request: { lessonId: id, blockId: null } })
    await expect(fetchOpenLessonQuestionDraft(id)).resolves.toMatchObject({ id, status: 'QUEUED' })
  })

  it('fetches a detail with generic result JSON preserved', async () => {
    const ready = { ...draft, status: 'READY', result: { items: [{ content: 'Bản nháp', tags: ['a'] }], score: 1 }, model: 'configured-model', promptVersion: 'v1', finishedAt: draft.createdAt }
    fetchMock.mockResolvedValue(json(ready))
    await expect(fetchAiDraft(id)).resolves.toEqual(ready)
    expect(fetchMock).toHaveBeenCalledWith(`${base}/${id}`, expect.objectContaining({ method: 'GET', credentials: 'include' }))
  })

  it('forwards cancellation through the HTTP client', async () => {
    fetchMock.mockResolvedValue(json(draft))
    const controller = new AbortController()
    await fetchAiDraft(id, controller.signal)
    const requestSignal = fetchMock.mock.calls[0]![1]!.signal!
    expect(requestSignal.aborted).toBe(false)
    controller.abort()
    expect(requestSignal.aborted).toBe(true)
  })

  it('rejects with the exact note body and validates the returned draft', async () => {
    const note = '  Cần biên tập lại.  '
    const rejected = { ...draft, status: 'REJECTED', reviewNote: note, reviewedAt: draft.createdAt }
    fetchMock.mockResolvedValue(json(rejected))
    await expect(rejectAiDraft(id, { note })).resolves.toEqual(rejected)
    expect(fetchMock).toHaveBeenCalledWith(`${base}/${id}/reject`, expect.objectContaining({
      method: 'POST', credentials: 'include', body: JSON.stringify({ note }),
      headers: expect.objectContaining({ Authorization: 'Bearer test-access-token', 'Content-Type': 'application/json' }),
    }))
  })

  it.each(['', 'a'.repeat(1000)])('accepts a note within the server length limit', async (note) => {
    fetchMock.mockResolvedValue(json({ ...draft, status: 'REJECTED', reviewNote: note }))
    await expect(rejectAiDraft(id, { note })).resolves.toMatchObject({ reviewNote: note })
  })

  it('rejects an oversized note before sending a request', async () => {
    await expect(rejectAiDraft(id, { note: 'a'.repeat(1001) })).rejects.toThrow()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    { query: { page: -1 } }, { query: { page: 1.5 } },
    { query: { size: 0 } }, { query: { size: 101 } },
    { query: { kind: 'UNKNOWN' } }, { query: { status: 'UNKNOWN' } },
  ])('rejects invalid filters before sending a request: $query', async ({ query }) => {
    await expect(fetchAiDrafts(query as AiDraftQuery)).rejects.toThrow()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('validates detail and reject IDs before using them in a URL', async () => {
    await expect(fetchAiDraft('../other')).rejects.toThrow()
    await expect(rejectAiDraft('invalid', { note: '' })).rejects.toThrow()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([400, 403, 404, 429])('preserves status %s and backend details', async (status) => {
    const body = { message: 'Không thể xử lý bản nháp.', details: { code: status === 429 ? 'AI_QUOTA_EXCEEDED' : 'INVALID_CONTENT_STATE' } }
    fetchMock.mockResolvedValue(json(body, status))
    await expect(rejectAiDraft(id, { note: '' })).rejects.toMatchObject({ status, message: body.message, body })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('rejects a page envelope where the contract requires an array', async () => {
    fetchMock.mockResolvedValue(json({ content: [draft], totalElements: 1 }))
    await expect(fetchAiDrafts()).rejects.toThrow()
  })

  it.each([
    { field: 'request', value: null }, { field: 'request', value: [] },
    { field: 'result', value: 'not an object' }, { field: 'result', value: [] },
    { field: 'id', value: 'invalid' }, { field: 'status', value: 'UNKNOWN' },
    { field: 'createdAt', value: 'yesterday' },
  ])('rejects a malformed $field in a successful detail response', async ({ field, value }) => {
    fetchMock.mockResolvedValue(json({ ...draft, [field]: value }))
    await expect(fetchAiDraft(id)).rejects.toThrow()
  })

  it('skips unknown list entries and validates the reject response', async () => {
    fetchMock.mockResolvedValueOnce(json([{ ...draft, kind: 'UNKNOWN' }]))
    await expect(fetchAiDrafts()).resolves.toEqual([])
    fetchMock.mockResolvedValueOnce(json(null))
    await expect(rejectAiDraft(id, { note: '' })).rejects.toThrow()
  })

  it.each(AI_DRAFT_STATUSES)('accepts %s with the nullable metadata from the DTO', (status) => {
    expect(aiDraftSchema.parse({ ...draft, status })).toEqual({ ...draft, status })
  })

  it('requests questions with authenticated POST and accepts the queued 202 response', async () => {
    fetchMock.mockResolvedValue(json(questionDraft, 202))
    await expect(requestQuestionDraft(generationRequest)).resolves.toEqual(questionDraft)
    expect(fetchMock).toHaveBeenCalledWith(`${base}/questions`, expect.objectContaining({
      method: 'POST', credentials: 'include', body: JSON.stringify(generationRequest),
      headers: expect.objectContaining({ Authorization: 'Bearer test-access-token', 'Content-Type': 'application/json' }),
    }))
  })

  it.each(QUESTION_DRAFT_TYPES)('supports the contracted question type %s', async (questionType) => {
    const request = { ...generationRequest, questionType }
    fetchMock.mockResolvedValue(json({ ...questionDraft, request }, 202))
    await expect(requestQuestionDraft(request)).resolves.toMatchObject({ request })
  })

  it.each([
    { patch: { knowledgePointId: 'invalid' } }, { patch: { minWords: 0 } }, { patch: { format: 'ESSAY' } },
    { patch: { questionType: 'SPEAKING' } }, { patch: { count: 0 } }, { patch: { count: 21 } },
    { patch: { count: 1.5 } }, { patch: { lessonId: 'invalid' } }, { patch: { instructions: 'a'.repeat(501) } },
  ])('validates generation input before sending a request: $patch', async ({ patch }) => {
    await expect(requestQuestionDraft({ ...generationRequest, ...patch } as QuestionGenerationRequest)).rejects.toThrow()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('accepts the configured default maximum and optional instructions', async () => {
    const request = { knowledgePointId: id, questionType: 'SHORT_ANSWER', count: 20 } as const
    fetchMock.mockResolvedValue(json({ ...questionDraft, request }, 202))
    await expect(requestQuestionDraft(request)).resolves.toMatchObject({ request })
  })

  it('approves selected stable item ids at the shown revision', async () => {
    const approved = { ...readyQuestionDraft, status: 'APPROVED', reviewedAt: draft.createdAt }
    fetchMock.mockResolvedValue(json(approved))
    await expect(approveQuestionDraft(id, { itemIds: [questionItem.itemId], revision: 0 })).resolves.toEqual(approved)
    expect(fetchMock).toHaveBeenCalledWith(`${base}/${id}/approve`, expect.objectContaining({
      method: 'POST', credentials: 'include', body: JSON.stringify({ itemIds: [questionItem.itemId], revision: 0 }),
      headers: expect.objectContaining({ Authorization: 'Bearer test-access-token' }),
    }))
  })

  it.each([{ itemIds: [] , revision: 0 }, { itemIds: ['bad'], revision: 0 }, { itemIds: [questionItem.itemId, questionItem.itemId], revision: 0 }, { itemIds: [questionItem.itemId], revision: -1 }])('validates approval ids before sending a request', async (body) => {
    await expect(approveQuestionDraft(id, body)).rejects.toThrow()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects an invalid approval ID before sending a request', async () => {
    await expect(approveQuestionDraft('../invalid', { itemIds: [questionItem.itemId], revision: 0 })).rejects.toThrow()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([400, 404, 429])('preserves generation error %s including quota details', async (status) => {
    const body = { message: 'Không tạo được bản nháp.', details: { code: status === 429 ? 'AI_QUOTA_EXCEEDED' : 'INVALID_CONTENT_STATE' } }
    fetchMock.mockResolvedValue(json(body, status))
    await expect(requestQuestionDraft(generationRequest)).rejects.toMatchObject({ status, body })
  })

  it('preserves approval failure so selected items can be retried', async () => {
    const body = { message: 'Bản nháp không còn sẵn sàng.' }
    fetchMock.mockResolvedValue(json(body, 400))
    await expect(approveQuestionDraft(id, { itemIds: [questionItem.itemId], revision: 0 })).rejects.toMatchObject({ status: 400, body })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('validates generation and approval responses as question drafts', async () => {
    fetchMock.mockResolvedValueOnce(json({ ...questionDraft, kind: 'COURSE' }, 202))
    await expect(requestQuestionDraft(generationRequest)).rejects.toThrow()
    fetchMock.mockResolvedValueOnce(json({ ...readyQuestionDraft, result: { items: [{ ...questionItem, answerSpec: { type: 'CHOICE', correct: ['A'] } }], rejected: [] } }))
    await expect(approveQuestionDraft(id, { itemIds: [questionItem.itemId], revision: 0 })).rejects.toThrow()
  })

  it('accepts the published FILL answer shape and future rejection reason codes', () => {
    const item = { ...questionItem, options: [], answerSpec: { type: 'FILL', accepted: ['critics', 'reviewers'], maxWords: 2 } }
    const response = { ...readyQuestionDraft, result: { revision: 0, items: [item], rejected: [{ index: 1, reason: 'FUTURE_REASON' }] } }
    expect(questionDraftSchema.parse(response)).toEqual(response)
  })

  it('accepts CHOICE without optional distractor tags and rejects a malformed distractor map', () => {
    const response = { ...readyQuestionDraft, result: { revision: 0, items: [{ ...questionItem, answerSpec: { type: 'CHOICE', correct: 'A' } }], rejected: [] } }
    expect(questionDraftSchema.parse(response)).toEqual(response)
    expect(questionDraftSchema.safeParse({ ...response, result: { items: [{ ...questionItem, answerSpec: { type: 'CHOICE', correct: 'A', distractors: { B: ['TRAP'] } } }], rejected: [] } }).success).toBe(false)
  })

  it('patches only supplied fields and preserves the returned authoritative items', async () => {
    const response = { ...readyQuestionDraft, result: { ...readyQuestionDraft.result, items: [{ ...questionItem, stem: 'Edited stem' }] } }
    fetchMock.mockResolvedValue(json(response))
    const patch = { stem: 'Edited stem', options: [{ optionKey: 'A', content: 'First' }, { optionKey: 'B', content: 'Second' }], correct: 'B', distractors: {} }
    await expect(patchQuestionDraftItem(id, questionItem.itemId, 0, patch)).resolves.toEqual(response)
    expect(fetchMock).toHaveBeenCalledWith(`${base}/${id}/items/${questionItem.itemId}?revision=0`, expect.objectContaining({
      method: 'PATCH', credentials: 'include', body: JSON.stringify(patch), headers: expect.objectContaining({ Authorization: 'Bearer test-access-token' }),
    }))
  })

  it('deletes an item and parses the returned reindexed list including an empty result', async () => {
    const response = { ...readyQuestionDraft, result: { revision: 1, items: [], rejected: readyQuestionDraft.result.rejected } }
    fetchMock.mockResolvedValue(json(response))
    await expect(deleteQuestionDraftItem(id, questionItem.itemId, 0)).resolves.toEqual(response)
    expect(fetchMock).toHaveBeenCalledWith(`${base}/${id}/items/${questionItem.itemId}?revision=0`, expect.objectContaining({ method: 'DELETE', credentials: 'include', body: undefined }))
  })

  it('accepts nullable omitted instruction metadata from the backend', async () => {
    fetchMock.mockResolvedValue(json({ ...questionDraft, request: { ...generationRequest, instructions: null } }, 202))
    await expect(requestQuestionDraft({ ...generationRequest, instructions: null })).resolves.toMatchObject({ request: { instructions: null } })
  })

  it.each([
    () => patchQuestionDraftItem('invalid', questionItem.itemId, 0, {}), () => patchQuestionDraftItem(id, 'bad', 0, {}),
    () => deleteQuestionDraftItem(id, 'bad', 0),
    () => patchQuestionDraftItem(id, questionItem.itemId, 0, { stem: 'a'.repeat(4001) }),
    () => patchQuestionDraftItem(id, questionItem.itemId, 0, { explanation: 'a'.repeat(4001) }),
    () => patchQuestionDraftItem(id, questionItem.itemId, 0, { options: Array.from({ length: 7 }, () => ({ optionKey: 'A', content: 'Answer' })) }),
    () => patchQuestionDraftItem(id, questionItem.itemId, 0, { accepted: Array.from({ length: 21 }, () => 'Answer') }),
    () => patchQuestionDraftItem(id, questionItem.itemId, 0, { accepted: ['a'.repeat(501)] }),
  ])('validates item address and patch limits before fetching', async (action) => {
    await expect(action()).rejects.toThrow()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each(['patch', 'delete'] as const)('validates the successful item %s response', async (action) => {
    fetchMock.mockResolvedValue(json({ unexpected: true }))
    await expect(action === 'patch' ? patchQuestionDraftItem(id, questionItem.itemId, 0, {}) : deleteQuestionDraftItem(id, questionItem.itemId, 0)).rejects.toThrow()
  })

  it.each([400, 404, 422])('preserves item edit %s errors and reason details', async (status) => {
    const body = { message: 'Invalid item', details: { code: 'INVALID_DRAFT_ITEM', reason: 'DUPLICATE_STEM' } }
    fetchMock.mockResolvedValue(json(body, status))
    await expect(patchQuestionDraftItem(id, questionItem.itemId, 0, { stem: 'Duplicate' })).rejects.toMatchObject({ status, body })
  })
})
