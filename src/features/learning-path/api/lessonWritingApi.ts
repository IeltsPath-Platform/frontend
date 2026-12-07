import { awaitWritingGrade, type WritingGradeState } from '@/features/practice/writing/awaitWritingGrade'
import { WRITING_REQUEST_TIMEOUT_MS } from '@/lib/env'
import { apiRequest } from '@/lib/httpClient'
import type { EssayGrade } from '~types/learningPath'
import { toApiError } from './apiError'
import { mapEssayGrade, type EssayGradeDto } from './learningAdapters'

const LEARNING = '/api/learning'

/** A graded essay can be rewritten and sent again at most this many times. */
export const MAX_ESSAY_REVISIONS = 3

type WireGrade = EssayGradeDto & WritingGradeState

interface EssayInput {
  requestId: string
  essayText: string
}

/** The essay chain of one lesson essay: who can still be revised, and how many revisions are left. */
export interface EssayHistory {
  canRevise: boolean
  /** The version a revision continues from; null when none can be revised. */
  reviseFromSubmissionId: string | null
  revisionsLeft: number
}

interface EssayHistoryDto {
  versions?: Array<{ submissionId: string }>
  canRevise?: boolean
  reviseFromSubmissionId?: string | null
}

async function learningRequest<T>(path: string, options: Parameters<typeof apiRequest>[1] = {}): Promise<T> {
  try {
    return await apiRequest<T>(`${LEARNING}${path}`, { ...options, auth: true })
  } catch (error) {
    throw toApiError(error)
  }
}

function readSubmission(submissionId: string): Promise<WireGrade> {
  return learningRequest<WireGrade>(`/writing-submissions/${encodeURIComponent(submissionId)}`)
}

/** Waits for a submission the server grades in the background; rejects with an `ApiError` the sending screens explain. */
async function gradeOf(sent: WireGrade): Promise<EssayGrade> {
  try {
    return mapEssayGrade(await awaitWritingGrade(sent, readSubmission))
  } catch (error) {
    throw toApiError(error)
  }
}

/** Sends the essay of a lesson writing block to the AI and waits for its grade. Costs points unless the learner has Premium. */
export async function submitLessonEssay(lessonId: string, blockId: string, input: EssayInput): Promise<EssayGrade> {
  const sent = await learningRequest<WireGrade>(
    `/lessons/${encodeURIComponent(lessonId)}/essays/${encodeURIComponent(blockId)}/submissions`,
    { method: 'POST', body: { requestId: input.requestId, essayText: input.essayText }, timeoutMs: WRITING_REQUEST_TIMEOUT_MS },
  )
  return gradeOf(sent)
}

/** Rewrites a graded essay and sends it again; graded, charged and limited like a first essay. */
export async function reviseLessonEssay(submissionId: string, input: EssayInput): Promise<EssayGrade> {
  const sent = await learningRequest<WireGrade>(
    `/writing-submissions/${encodeURIComponent(submissionId)}/revisions`,
    { method: 'POST', body: { requestId: input.requestId, essayText: input.essayText }, timeoutMs: WRITING_REQUEST_TIMEOUT_MS },
  )
  return gradeOf(sent)
}

/**
 * Sends the essay of a lesson writing block to the examiner the learner chose instead of the AI; a short answer goes the
 * same way and is judged against its checklist. The same `requestId` continues the same essay.
 */
export async function submitLessonEssayToExaminer(
  lessonId: string,
  blockId: string,
  input: EssayInput & { examinerId: string },
): Promise<{ submissionId: string; status: string }> {
  const sent = await learningRequest<{ submissionId: string; status: string }>(
    `/lessons/${encodeURIComponent(lessonId)}/essays/${encodeURIComponent(blockId)}/examiner-submissions`,
    { method: 'POST', body: { requestId: input.requestId, essayText: input.essayText, examinerId: input.examinerId } },
  )
  return { submissionId: sent.submissionId, status: sent.status }
}

/** A stored submission: its text and, once graded, its result. A submission still being graded is waited for. */
export async function getLessonEssay(submissionId: string): Promise<EssayGrade> {
  const stored = await readSubmission(submissionId)
  if (stored.status === 'AWAITING_EXAMINER') return mapEssayGrade(stored)
  return gradeOf(stored)
}

/** Which version of an essay can be revised next and how many revisions are left. */
export async function getLessonEssayHistory(submissionId: string): Promise<EssayHistory> {
  const dto = await learningRequest<EssayHistoryDto>(`/writing-submissions/${encodeURIComponent(submissionId)}/history`)
  const used = Math.max(0, (dto.versions?.length ?? 1) - 1)
  const revisionsLeft = Math.max(0, MAX_ESSAY_REVISIONS - used)
  const reviseFromSubmissionId = dto.reviseFromSubmissionId ?? null
  return {
    canRevise: dto.canRevise === true && revisionsLeft > 0 && reviseFromSubmissionId !== null,
    reviseFromSubmissionId,
    revisionsLeft,
  }
}
