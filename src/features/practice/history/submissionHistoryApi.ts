import { z } from 'zod'
import { apiRequest } from '@/lib/httpClient'

export const HISTORY_PAGE_SIZE = 10

/**
 * One submission of the learner, as Learning lists it (contract `submission-history-v1`). `kind` is PRACTICE, WRITING,
 * SPEAKING, TOPIC_TEST, COURSE_TEST or PRACTICE_TEST; a field that does not apply to the kind is null. A kind this version does
 * not know still parses, and the view shows it as a plain line.
 */
export const submissionHistoryItemSchema = z.object({
  kind: z.string(),
  id: z.guid(),
  submittedAt: z.string(),
  skill: z.string().nullish(),
  task: z.string().nullish(),
  promptPreview: z.string().nullish(),
  band: z.number().nullish(),
  percent: z.number().nullish(),
  awaitingExaminer: z.boolean().optional(),
  correctCount: z.number().int().nullish(),
  totalCount: z.number().int().nullish(),
  passed: z.boolean().nullish(),
  status: z.string().nullish(),
  lessonId: z.guid().nullish(),
  topicId: z.guid().nullish(),
  courseId: z.guid().nullish(),
  attemptId: z.guid().nullish(),
  packageVersionId: z.guid().nullish(),
  revisionNo: z.number().int().nullish(),
  /** SPEAKING free practice only: the parts of the test that were recorded, ascending. */
  partNos: z.array(z.number().int()).nullish(),
  /** KP_PRACTICE only: the point practised; its code and name are missing when the catalog did not answer. */
  knowledgePointId: z.guid().nullish(),
  knowledgePointCode: z.string().nullish(),
  knowledgePointName: z.string().nullish(),
})
export type SubmissionHistoryItem = z.infer<typeof submissionHistoryItemSchema>

const pageSchema = z.object({
  items: z.array(submissionHistoryItemSchema),
  page: z.number().int().nonnegative(),
  size: z.number().int().positive(),
  hasNext: z.boolean(),
})
export type SubmissionHistoryPage = z.infer<typeof pageSchema>

/**
 * What was submitted inside a course (`COURSE`), the free practice Writing or Speaking of the practice bank (`FREE`), or the free
 * practice sets on one knowledge point (`KNOWLEDGE`).
 */
export type HistoryScope = 'COURSE' | 'FREE' | 'KNOWLEDGE'

export async function listSubmissionHistory(
  scope: HistoryScope, skill: 'WRITING' | 'SPEAKING' | null, page: number, size: number = HISTORY_PAGE_SIZE, signal?: AbortSignal,
) {
  const query = new URLSearchParams({ scope, page: String(page), size: String(size) })
  if (skill) query.set('skill', skill)
  return pageSchema.parse(await apiRequest<unknown>(`/api/learning/submission-history?${query}`, { auth: true, signal }))
}

/** One page of the submitted placement tests, as Assessment lists them (contract `placement-retake-v1`). */
const placementHistoryPageSchema = z.object({
  items: z.array(z.object({
    attemptId: z.guid(),
    pool: z.enum(['BAND_0_3', 'BAND_3_5', 'BAND_5_9']).nullish(),
    submittedAt: z.string(),
    graded: z.boolean(),
    overallBand: z.number().nullish(),
    partial: z.boolean(),
  })),
  hasNext: z.boolean(),
})
export type PlacementHistoryItem = z.infer<typeof placementHistoryPageSchema>['items'][number]

export async function listPlacementHistory(page: number, size: number = HISTORY_PAGE_SIZE, signal?: AbortSignal) {
  const query = new URLSearchParams({ page: String(page), size: String(size) })
  return placementHistoryPageSchema.parse(
    await apiRequest<unknown>(`/api/assessments/attempts/placement/history?${query}`, { auth: true, signal }),
  )
}

/** The learner's mock exams, in the shape of the placement list. */
export async function listMockHistory(page: number, size: number = HISTORY_PAGE_SIZE, signal?: AbortSignal) {
  const query = new URLSearchParams({ page: String(page), size: String(size) })
  return placementHistoryPageSchema.parse(
    await apiRequest<unknown>(`/api/assessments/attempts/mock/history?${query}`, { auth: true, signal }),
  )
}

/** The free practice of one knowledge point since an essay: how many sets, and the latest of them. */
export const practiceSinceSchema = z.object({
  knowledgePointId: z.guid(),
  attempts: z.number().int().nonnegative(),
  lastAttemptId: z.guid(),
  lastSubmittedAt: z.string(),
  lastCorrectCount: z.number().int().nullish(),
  lastTotalCount: z.number().int().nullish(),
  lastPassed: z.boolean().nullish(),
})
export type PracticeSince = z.infer<typeof practiceSinceSchema>

/** At most this many points are asked about at once (the service refuses more). */
export const MAX_PRACTICE_POINTS = 20

/** What the learner practised on `knowledgePointIds` since essay `submissionId`; a point not practised since is absent. */
export async function getPracticeSinceEssay(submissionId: string, knowledgePointIds: readonly string[], signal?: AbortSignal) {
  const ids = [...new Set(knowledgePointIds)].slice(0, MAX_PRACTICE_POINTS)
  if (ids.length === 0) return []
  const query = new URLSearchParams({ submissionId, knowledgePointIds: ids.join(',') })
  return z.array(practiceSinceSchema).parse(
    await apiRequest<unknown>(`/api/learning/submission-history/practice-since-essay?${query}`, { auth: true, signal }),
  )
}
