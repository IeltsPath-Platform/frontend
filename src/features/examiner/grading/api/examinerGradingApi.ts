import { z } from 'zod'
import { cursorPageSchema, cursorSearchParams } from '@/features/admin/lib/cursorPage'
import { apiRequest } from '@/lib/httpClient'
import { errorTypeSchema, type ErrorType } from '@/features/admin/error-types/types'
import {
  completedItemSchema, completedPageSchema, completionSchema, draftSchema, gradedReviewSchema, gradingEntrySchema, gradingEssaySchema, gradingPageSchema,
  gradingSpeakingSchema, recordingUrlSchema, shortCompletionSchema,
  type Completion, type ShortCompletion,
} from '../types'

const JOBS = '/api/assessments/grading-jobs'
const UPLOAD_TIMEOUT_MS = 120_000
export const GRADING_PAGE_SIZE = 20
const MAX_LIST_SIZE = 100

/** Jobs a learner chose this examiner for: waiting (`QUEUED`) or taken and being graded (`PROCESSING`). */
export type QueueStatus = 'QUEUED' | 'PROCESSING'

export async function listMyGradingJobs(status: QueueStatus, page = 0, signal?: AbortSignal, size = GRADING_PAGE_SIZE, search = '') {
  const query = new URLSearchParams({ mode: 'HUMAN', status, page: String(z.int().nonnegative().parse(page)), size: String(z.int().positive().max(MAX_LIST_SIZE).parse(size)) })
  if (search) query.set('q', search)
  return gradingPageSchema.parse(await apiRequest<unknown>(`${JOBS}?${query}`, { auth: true, signal }))
}

/** A bounded dashboard sample, globally ordered by the server across both open states. */
export async function listMyOpenGradingJobs(signal?: AbortSignal, q = '') {
  const params = cursorSearchParams({ q, mode: 'HUMAN', status: 'QUEUED,PROCESSING', sort: 'ATTENTION_FIRST' }, null, 50)
  const page = cursorPageSchema(gradingEntrySchema).parse(await apiRequest<unknown>(`${JOBS}/search?${params}`, { auth: true, signal }))
  return { entries: page.content, truncated: page.hasMore, totalElements: page.totalElements }
}

const COMPLETED = '/api/assessments/examiners/me/completed'

/** What this examiner finished, newest first. */
export async function listMyCompletedReviews(page = 0, signal?: AbortSignal, size = GRADING_PAGE_SIZE, search = '') {
  const query = new URLSearchParams({ page: String(z.int().nonnegative().parse(page)), size: String(z.int().positive().max(MAX_LIST_SIZE).parse(size)) })
  if (search) query.set('q', search)
  return completedPageSchema.parse(await apiRequest<unknown>(`${COMPLETED}?${query}`, { auth: true, signal }))
}

/** One finished job to read again: the grade, the marked errors and the essay. Only the examiner who graded it may read it. */
export async function getMyGradedReview(jobId: string, signal?: AbortSignal) {
  return gradedReviewSchema.parse(await apiRequest<unknown>(`${COMPLETED}/${z.guid().parse(jobId)}`, { auth: true, signal }))
}

/** Taking the job again by the same examiner is harmless; anyone else is refused with 409. */
export async function claimGradingJob(jobId: string) {
  return gradingEntrySchema.parse(await apiRequest<unknown>(`${JOBS}/${z.guid().parse(jobId)}/claim`, { auth: true, method: 'POST' }))
}

export async function getGradingEssay(jobId: string, signal?: AbortSignal) {
  return gradingEssaySchema.parse(await apiRequest<unknown>(`${JOBS}/${z.guid().parse(jobId)}/essay`, { auth: true, signal }))
}

/** The saved draft, or null when none was saved (204). */
export async function getGradingDraft(jobId: string, signal?: AbortSignal) {
  const body = await apiRequest<unknown>(`${JOBS}/${z.guid().parse(jobId)}/human-review/draft`, { auth: true, signal })
  return body == null ? null : draftSchema.parse(body)
}

export async function saveGradingDraft(jobId: string, payload: Record<string, unknown>) {
  await apiRequest<unknown>(`${JOBS}/${z.guid().parse(jobId)}/human-review/draft`, { auth: true, method: 'PUT', body: payload })
}

export async function completeGrading(jobId: string, body: Completion) {
  await apiRequest<unknown>(`${JOBS}/${z.guid().parse(jobId)}/human-review`, { auth: true, method: 'POST', body: completionSchema.parse(body) })
}

/** Completes a short writing review: the judgment of every checklist item instead of a band and criteria. */
export async function completeShortGrading(jobId: string, body: ShortCompletion) {
  await apiRequest<unknown>(`${JOBS}/${z.guid().parse(jobId)}/human-review`, { auth: true, method: 'POST', body: shortCompletionSchema.parse(body) })
}

/** Reviewed or not, active codes of the current skill may be marked by an examiner. */
export async function searchActiveErrorTypes(skill: 'WRITING' | 'SPEAKING', filter: { q: string; category: string }, cursor: string | null, signal?: AbortSignal) {
  const params = cursorSearchParams({ ...filter, skill, active: true, sort: 'code' }, cursor)
  return cursorPageSchema(errorTypeSchema).parse(await apiRequest<unknown>(`/api/content/admin/error-types/search?${params}`, { auth: true, signal }))
}

/** Only selected draft codes are resolved; the catalog itself is never enumerated. */
export async function lookupActiveErrorTypes(skill: 'WRITING' | 'SPEAKING', selected: readonly string[], signal?: AbortSignal): Promise<ErrorType[]> {
  const codes = [...new Set(selected)]
  const rows: ErrorType[] = []
  for (let at = 0; at < codes.length; at += 50) {
    const params = cursorSearchParams({ skill, active: true, codes: codes.slice(at, at + 50).join(','), sort: 'code' }, null, 50)
    const page = cursorPageSchema(errorTypeSchema).parse(await apiRequest<unknown>(`/api/content/admin/error-types/search?${params}`, { auth: true, signal }))
    rows.push(...page.content)
  }
  return rows
}

/** What the examiner of a Speaking job reads: the questions answered. Taking the job comes first, as for an essay. */
export async function getGradingSpeaking(jobId: string, signal?: AbortSignal) {
  return gradingSpeakingSchema.parse(await apiRequest<unknown>(`${JOBS}/${z.guid().parse(jobId)}/essay`, { auth: true, signal }))
}

/** An address to listen to one answer; valid for a few minutes, so it is asked for when the examiner presses play. */
export async function getRecordingUrl(jobId: string, index: number, signal?: AbortSignal) {
  return recordingUrlSchema.parse(await apiRequest<unknown>(
    `${JOBS}/${z.guid().parse(jobId)}/recordings/${z.int().nonnegative().parse(index)}/url`, { auth: true, signal }))
}

const modelAnswerSchema = z.object({ mediaReference: z.string().min(1) })

/** Stores one take of the examiner's model answer for a question; the key it returns goes into that question of the review. */
export async function uploadModelAnswer(jobId: string, take: Blob, signal?: AbortSignal) {
  const form = new FormData()
  form.append('file', take, 'model-answer')
  const stored = modelAnswerSchema.parse(await apiRequest<unknown>(`${JOBS}/${z.guid().parse(jobId)}/model-answers`, {
    auth: true, method: 'POST', body: form, timeoutMs: UPLOAD_TIMEOUT_MS, signal,
  }))
  return stored.mediaReference
}

/** An address to play back a model answer the examiner recorded earlier (after a reload, from the saved draft). */
export async function getModelAnswerUrl(jobId: string, key: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ key })
  return recordingUrlSchema.parse(await apiRequest<unknown>(`${JOBS}/${z.guid().parse(jobId)}/model-answer-url?${query}`, { auth: true, signal }))
}

export interface GradingSearchFilters {
  q: string; skill: 'WRITING' | 'SPEAKING'; source: string; sort?: string; workState?: string; deadline?: string; from?: string; to?: string
}

export async function searchGradingJobs(filter: GradingSearchFilters, cursor: string | null, signal: AbortSignal) {
  const params = cursorSearchParams({ ...filter, status: 'QUEUED,PROCESSING', mode: 'HUMAN' }, cursor)
  return cursorPageSchema(gradingEntrySchema).and(z.object({ counts: z.record(z.string(), z.number()) }))
    .parse(await apiRequest<unknown>(`${JOBS}/search?${params}`, { auth: true, signal }))
}

export async function searchCompletedReviews(filter: GradingSearchFilters, cursor: string | null, signal: AbortSignal) {
  const params = cursorSearchParams({ q: filter.q, skill: filter.skill, source: filter.source, from: filter.from, to: filter.to, sort: 'COMPLETED_DESC' }, cursor)
  return cursorPageSchema(completedItemSchema).parse(await apiRequest<unknown>(`${COMPLETED}/search?${params}`, { auth: true, signal }))
}
