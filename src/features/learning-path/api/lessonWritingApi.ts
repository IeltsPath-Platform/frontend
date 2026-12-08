import { awaitWritingGrade, type WritingGradeState } from '@/features/practice/writing/awaitWritingGrade'
import { WRITING_REQUEST_TIMEOUT_MS } from '@/lib/env'
import { apiRequest, HttpError } from '@/lib/httpClient'
import type { EssayGrade } from '~types/learningPath'
import { ApiError, toApiError } from './apiError'
import { mapEssayGrade, type EssayGradeDto } from './learningAdapters'

const LEARNING = '/api/learning'

/** A graded essay can be rewritten and sent again at most this many times. */
export const MAX_ESSAY_REVISIONS = 3

type WireGrade = EssayGradeDto & WritingGradeState

/** Reading a graded, unpaid essay makes the server try the debit again; it never takes the points twice. */
const PAYMENT_RETRIES = 2
const PAYMENT_RETRY_MS = 3_000

/** The essay is graded but its points are not confirmed: the learner reads it again instead of sending a new one. */
export class UnpaidEssayError extends ApiError {
  readonly submissionId: string
  readonly noPoints: boolean

  constructor(submissionId: string, noPoints: boolean) {
    super(noPoints ? 402 : 503, noPoints ? 'INSUFFICIENT_POINTS' : 'SERVER_ERROR',
      noPoints ? 'Bạn không đủ điểm để nhận kết quả chấm bài.' : 'Bài đã chấm xong, đang chờ xác nhận điểm.')
    this.submissionId = submissionId
    this.noPoints = noPoints
  }
}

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

const pause = (ms: number) => new Promise<void>((resolve) => { window.setTimeout(resolve, ms) })

/** Waits for a submission the server grades in the background; rejects with an `ApiError` the sending screens explain. */
async function gradeOf(sent: WireGrade): Promise<EssayGrade> {
  let last = sent
  const read = async (submissionId: string) => (last = await readSubmission(submissionId))
  try {
    return mapEssayGrade(await awaitWritingGrade(sent, read))
  } catch (error) {
    if (last.status !== 'PAYMENT_PENDING') throw toApiError(error)
  }
  for (let attempt = 0; attempt < PAYMENT_RETRIES && last.code !== 'INSUFFICIENT_POINTS'; attempt += 1) {
    await pause(PAYMENT_RETRY_MS)
    const next = await read(last.submissionId).catch(() => null)
    if (next?.status === 'GRADED') return mapEssayGrade(next)
  }
  throw new UnpaidEssayError(last.submissionId, last.code === 'INSUFFICIENT_POINTS')
}

/**
 * Sends an essay for AI grading. A refusal that names a graded, unpaid essay (this one sent again, or an earlier one on the
 * same prompt) is followed up on that essay, so the learner ends with its result or with the waiting notice.
 */
async function sendForGrade(path: string, input: EssayInput): Promise<EssayGrade> {
  let sent: WireGrade
  try {
    sent = await apiRequest<WireGrade>(`${LEARNING}${path}`, {
      method: 'POST', auth: true, body: { requestId: input.requestId, essayText: input.essayText },
      timeoutMs: WRITING_REQUEST_TIMEOUT_MS,
    })
  } catch (error) {
    const body = error instanceof HttpError ? (error.body ?? {}) as { code?: string; submissionId?: string } : {}
    const unpaid = body.code === 'ESSAY_PAYMENT_PENDING' || body.code === 'PAYMENT_UNAVAILABLE'
      || body.code === 'INSUFFICIENT_POINTS'
    if (!unpaid || !body.submissionId) throw toApiError(error)
    return gradeOf(await readSubmission(body.submissionId))
  }
  return gradeOf(sent)
}

/** Sends the essay of a lesson writing block to the AI and waits for its grade. Costs points unless the learner has Premium. */
export async function submitLessonEssay(lessonId: string, blockId: string, input: EssayInput): Promise<EssayGrade> {
  return sendForGrade(`/lessons/${encodeURIComponent(lessonId)}/essays/${encodeURIComponent(blockId)}/submissions`, input)
}

/** Rewrites a graded essay and sends it again; graded, charged and limited like a first essay. */
export async function reviseLessonEssay(submissionId: string, input: EssayInput): Promise<EssayGrade> {
  return sendForGrade(`/writing-submissions/${encodeURIComponent(submissionId)}/revisions`, input)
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
