import { z } from 'zod'
import { apiRequest } from '@/lib/httpClient'
import { humanReviewSchema } from '../writing/examinerApi'
import type { HumanReview } from '../writing/examinerApi'

/** What AI grading of a Speaking submission costs and the largest file the server accepts for one question. */
export interface SpeakingTerms {
  enabled?: boolean
  pointCost: number
  maxRecordingBytes: number
  retentionDays: number
}

export type SpeakingSubmissionStatus =
  | 'UPLOADING' | 'QUEUED' | 'ANALYZING' | 'GRADING' | 'PAYMENT_PENDING' | 'GRADED'
  | 'FAILED_RETRYABLE' | 'NEEDS_EXAMINER' | 'ABANDONED' | 'AWAITING_EXAMINER'

/** Who grades an answer: the AI right away, or the examiner the learner chooses (Premium). */
export type SpeakingGradingMode = 'AI' | 'EXAMINER'

export interface SpeakingSubmissionRecording {
  questionVersionId: string
  sectionId: string
  partNo: number
  questionNo: number
  uploaded: boolean
  durationMs: number | null
  /** The question as it was asked; null when the submission predates the text being kept. */
  question?: string | null
}

export interface SpeakingSubmission {
  examinerFallbackAvailable?: boolean
  id: string
  packageVersionId: string
  scope: 'FULL' | 'PART'
  status: SpeakingSubmissionStatus
  pointCost: number
  failureCode: string | null
  createdAt: string
  recordings: SpeakingSubmissionRecording[]
  result?: Record<string, unknown> | null
}

const BASE = '/api/learning/speaking-practice'
/** A recording of a couple of minutes over a slow line needs longer than the usual request time. */
const UPLOAD_TIMEOUT_MS = 120_000

export function getSpeakingTerms(signal?: AbortSignal) {
  return apiRequest<SpeakingTerms>(`${BASE}/terms`, { auth: true, signal })
}

/**
 * Opens the submission; for the AI the server checks the points (402 when short) and that no other submission is waiting
 * (409). With `gradingMode` EXAMINER it needs Premium (403 PREMIUM_REQUIRED) and costs no points.
 */
export function createSpeakingSubmission(input: {
  requestId: string; packageVersionId: string; partSectionIds: string[]; consent: boolean; gradingMode?: SpeakingGradingMode
}) {
  return apiRequest<SpeakingSubmission>(`${BASE}/submissions`, { method: 'POST', auth: true, body: input })
}

/**
 * Opens the recorded answer of a lesson's practice attempt. Same checks as above, and the submission keeps the lesson and
 * the attempt: its grade reaches mastery when the attempt is submitted. 409 when the attempt already has a graded answer
 * (SPEAKING_ALREADY_GRADED) or an examiner still has it (EXAMINER_REVIEW_PENDING). With `gradingMode` EXAMINER (Premium, no
 * points) the examiner the learner picks afterwards grades it, and that grade counts the same way.
 */
export function createLessonSpeakingSubmission(attemptId: string, input: {
  requestId: string; consent: boolean; gradingMode?: SpeakingGradingMode
}) {
  return apiRequest<SpeakingSubmission>(`/api/learning/practice-attempts/${attemptId}/speaking-submissions`, {
    method: 'POST', auth: true, body: input,
  })
}

export function uploadSpeakingRecording(submissionId: string, questionVersionId: string, wav: Blob, durationMs: number) {
  const form = new FormData()
  form.append('file', wav, 'answer.wav')
  form.append('durationMs', String(Math.max(0, Math.round(durationMs))))
  return apiRequest<SpeakingSubmission>(`${BASE}/submissions/${submissionId}/recordings/${questionVersionId}`, {
    method: 'PUT', auth: true, body: form, timeoutMs: UPLOAD_TIMEOUT_MS,
  })
}

export function completeSpeakingSubmission(submissionId: string) {
  return apiRequest<SpeakingSubmission>(`${BASE}/submissions/${submissionId}/complete`, { method: 'POST', auth: true })
}

/**
 * Releases the grade of a graded submission and takes its points. The server does this in the learner's own request
 * (402 when the balance has fallen short since the check; safe to repeat), so the result page calls it by itself.
 */
export function settleSpeakingSubmission(submissionId: string) {
  return apiRequest<SpeakingSubmission>(`${BASE}/submissions/${submissionId}/settle`, { method: 'POST', auth: true })
}

export function getSpeakingSubmission(submissionId: string, signal?: AbortSignal) {
  return apiRequest<SpeakingSubmission>(`${BASE}/submissions/${submissionId}`, { auth: true, signal })
}

/**
 * Hands an examiner submission whose recordings are all stored to the examiner the learner chose, spending one examiner
 * credit. 402 when no credit is left, 409 EXAMINER_UNAVAILABLE when that examiner cannot take it (send again with another).
 * Repeating it never spends a second credit.
 */
export function sendSpeakingToExaminer(submissionId: string, examinerId: string) {
  return apiRequest<SpeakingSubmission>(`${BASE}/submissions/${submissionId}/send-to-examiner`, {
    method: 'POST', auth: true, body: { examinerId },
  })
}

/** The examiner's review of an answer sent to them: PENDING until they finish, the four criteria once DONE. */
export async function getSpeakingHumanReview(submissionId: string, signal?: AbortSignal): Promise<HumanReview> {
  return humanReviewSchema.parse(await apiRequest<unknown>(
    `${BASE}/submissions/${z.guid().parse(submissionId)}/human-review`, { auth: true, signal }))
}

/** A short-lived address to hear the examiner's recorded model answer for one question (by position) of a finished review; 404 when there is none. */
export async function getModelAnswerUrl(submissionId: string, index: number, signal?: AbortSignal) {
  return z.object({ url: z.string().min(1), expiresInSeconds: z.number() }).parse(await apiRequest<unknown>(
    `${BASE}/submissions/${z.guid().parse(submissionId)}/human-review/model-answers/${z.int().nonnegative().parse(index)}/url`, { auth: true, signal }))
}

/** A short-lived address to listen again to the learner's own recording of one question (404 when there is none). */
export async function getSpeakingRecordingUrl(submissionId: string, questionVersionId: string, signal?: AbortSignal) {
  return z.object({ url: z.string().min(1), expiresInSeconds: z.number() }).parse(await apiRequest<unknown>(
    `${BASE}/submissions/${z.guid().parse(submissionId)}/recordings/${z.guid().parse(questionVersionId)}/url`, { auth: true, signal }))
}
