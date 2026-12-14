import { z } from 'zod'
import { cursorPageSchema, cursorSearchParams } from '../../lib/cursorPage'
import { apiRequest } from '@/lib/httpClient'
import { qualitySchema, queueEntrySchema, queuePageSchema, reviewEssaySchema, reviewSchema, type ReviewBody } from '../types'

const QA = '/api/assessments/qa-reviews'
const PAGE_SIZE = 20

function pageQuery(page: number, query: string) {
  return new URLSearchParams({ page: String(z.int().nonnegative().parse(page)), size: String(PAGE_SIZE), ...(query ? { q: query } : {}) })
}

export const REVIEW_PAGE_SIZE = PAGE_SIZE

export async function listReviewQueue(page = 0, signal?: AbortSignal, query = '') {
  return queuePageSchema.parse(await apiRequest<unknown>(`${QA}/queue?${pageQuery(page, query)}`, { auth: true, signal }))
}

/** The essays the caller claimed and has not reviewed yet. */
export async function listMyReviews(page = 0, signal?: AbortSignal, query = '') {
  return queuePageSchema.parse(await apiRequest<unknown>(`${QA}/mine?${pageQuery(page, query)}`, { auth: true, signal }))
}

export async function claimReview(jobId: string) {
  return queueEntrySchema.parse(await apiRequest<unknown>(`${QA}/${z.guid().parse(jobId)}/claim`, { auth: true, method: 'POST' }))
}

export async function getReviewEssay(jobId: string, signal?: AbortSignal) {
  return reviewEssaySchema.parse(await apiRequest<unknown>(`${QA}/${z.guid().parse(jobId)}/essay`, { auth: true, signal }))
}

export async function submitReview(body: ReviewBody) {
  await apiRequest<unknown>(QA, { auth: true, method: 'POST', body: reviewSchema.parse(body) })
}

export async function listExaminerQuality(signal?: AbortSignal) {
  return z.array(qualitySchema).parse(await apiRequest<unknown>('/api/assessments/admin/examiner-quality', { auth: true, signal }))
}

export async function searchReviews(mine: boolean, filter: { q: string; task: string; source: string; deadline: string }, cursor: string | null, signal: AbortSignal) {
  return cursorPageSchema(queueEntrySchema).parse(await apiRequest<unknown>(
    `${QA}/${mine ? 'mine' : 'queue'}/search?${cursorSearchParams(filter, cursor)}`, { auth: true, signal }))
}

export async function searchExaminerQuality(q: string, sort: string, cursor: string | null, signal: AbortSignal) {
  return cursorPageSchema(qualitySchema).parse(await apiRequest<unknown>(
    `/api/assessments/admin/examiner-quality/search?${cursorSearchParams({ q, sort }, cursor)}`, { auth: true, signal }))
}
