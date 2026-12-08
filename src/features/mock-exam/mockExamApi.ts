import { mapAttemptStructure } from '@/features/learning-path/api/learningAdapters'
import { parseAttemptStructure, type TestSection } from '@/features/learning-path/lib/attemptSnapshot'
import { apiRequest } from '@/lib/httpClient'
import type { AssessmentAttempt, AttemptItemResponse, PlacementResult } from '~types/learningPath'

export interface MockExam {
  packageId: string
  packageVersionId: string
  code: string
  title: string
  /** Only a Premium learner may start it. */
  premiumOnly: boolean
  /** `2026-Q4`, chosen by the content author; absent when the exam has none. */
  examQuarter?: string | null
}

export interface MockExamCatalog {
  premium: boolean
  /** Points this learner pays to start; 0 for a Premium learner. */
  pointCost: number
  exams: MockExam[]
}

export interface MockAllowance {
  limit: number
  used: number
  left: number
  /** When a slot comes back (ISO time); null while one is free. */
  nextAt: string | null
}

/** What the learner has left of the 24-hour limit. */
export function getMockAllowance(signal?: AbortSignal) {
  return apiRequest<MockAllowance>('/api/assessments/mock-exams/allowance', { auth: true, signal })
}

export interface MockExamStart {
  attemptId: string
  /** True when the exam was already open: nothing was charged and the learner is taken back to it. */
  alreadyOpen: boolean
  pointsCharged: number
}

export function getMockExamCatalog(signal?: AbortSignal) {
  return apiRequest<MockExamCatalog>('/api/learning/mock-exams', { auth: true, signal })
}

/** Repeating the call with the same key never charges twice and returns the same exam. */
export function startMockExam(packageVersionId: string, idempotencyKey: string) {
  return apiRequest<MockExamStart>('/api/learning/mock-exams/starts', {
    method: 'POST', auth: true,
    headers: { 'Idempotency-Key': idempotencyKey },
    body: { packageVersionId },
  })
}

export interface MockExamState {
  sections: TestSection[]
  /** Server time at the moment of reading and the browser's own clock then: their difference corrects every countdown. */
  serverNow: number
  receivedAt: number
}

/** The exam as the server sees it now. Reading also locks any skill whose time ran out. */
export async function loadMockExamState(attemptId: string, signal?: AbortSignal): Promise<MockExamState> {
  const raw = await apiRequest<Parameters<typeof mapAttemptStructure>[0]>(
    `/api/assessments/attempts/${encodeURIComponent(attemptId)}/structure`, { auth: true, signal })
  const received = Date.now()
  const structure = mapAttemptStructure(raw)
  const parsed = structure.serverNow ? Date.parse(structure.serverNow) : NaN
  return { sections: parseAttemptStructure(structure), serverNow: Number.isFinite(parsed) ? parsed : received, receivedAt: received }
}

export function getMockAttempt(attemptId: string, signal?: AbortSignal) {
  return apiRequest<AssessmentAttempt>(`/api/assessments/attempts/${encodeURIComponent(attemptId)}`, { auth: true, signal })
}

export function getMockAttemptResponses(attemptId: string, signal?: AbortSignal) {
  return apiRequest<AttemptItemResponse[]>(`/api/assessments/attempts/${encodeURIComponent(attemptId)}/responses`, { auth: true, signal })
}

export type MockExaminerSkill = 'WRITING' | 'SPEAKING'

export interface MockExaminerReview {
  jobId: string
  /** TASK_1 or TASK_2 for a Writing essay; null for Speaking. */
  task: string | null
  status: string
  band: number | null
  feedback: string | null
  examinerId: string | null
  overdue: boolean
}

export interface MockExaminerOption {
  skill: MockExaminerSkill
  status: 'NONE' | 'PENDING' | 'DONE' | 'CANCELLED'
  /** Premium examiner credits a request takes: one per essay, one for Speaking. */
  credits: number
  /** Why the skill cannot be asked for; null when it can, or already was. */
  blocked: 'NOT_GRADED' | 'EXPIRED' | 'TOO_SHORT' | null
  cancellable: boolean
  systemSent?: boolean
  /** A cancelled review's credit is still being returned; absent on older servers. */
  refundPending?: boolean
  reviews: MockExaminerReview[]
}

export interface MockExaminerOverview {
  premium: boolean
  requestableUntil: string | null
  skills: MockExaminerOption[]
}

const examinerPath = (attemptId: string) => `/api/assessments/attempts/${encodeURIComponent(attemptId)}/mock-examiner`

export function getMockExaminer(attemptId: string, signal?: AbortSignal) {
  return apiRequest<MockExaminerOverview>(examinerPath(attemptId), { auth: true, signal })
}

/** Asking again for the same skill never spends a second credit. */
export function askMockExaminer(attemptId: string, skill: MockExaminerSkill, examinerId: string) {
  return apiRequest<MockExaminerOverview>(`${examinerPath(attemptId)}/${skill}`, { auth: true, method: 'POST', body: { examinerId } })
}

export function cancelMockExaminer(attemptId: string, skill: MockExaminerSkill) {
  return apiRequest<MockExaminerOverview>(`${examinerPath(attemptId)}/${skill}/cancel`, { auth: true, method: 'POST' })
}

/** The graded exam; a 404 means grading has not completed yet. */
export function getMockResult(attemptId: string, signal?: AbortSignal) {
  return apiRequest<PlacementResult>(`/api/assessments/attempts/${encodeURIComponent(attemptId)}/mock-result`, { auth: true, signal })
}
