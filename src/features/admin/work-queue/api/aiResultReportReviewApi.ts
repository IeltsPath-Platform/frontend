import { z } from 'zod'
import { apiRequest } from '@/lib/httpClient'
import { AI_RESULT_FAULTS, aiResultReportSchema, type AiResultDecision, type AiResultFault } from '@/features/ai-result-report/aiResultReportApi'
import { announceAiReportsChanged } from '../lib/openReportCount'

const BASE = '/api/learning/admin/ai-result-reports'

/**
 * A report as the examiner reviews it: the report itself, who filed it, what the learner wrote or said, and the AI
 * result as it was stored. `result` is read by `readAiResult`; it is not a fixed shape.
 */
export const aiResultReportDetailSchema = aiResultReportSchema.extend({
  learnerId: z.string().nullish(),
  /** The question or the test title the result answers. */
  question: z.string().nullish(),
  /** The essay or the transcript of the reported result. */
  text: z.string().nullish(),
  overallBand: z.number().nullish(),
  result: z.unknown().optional(),
})
export type AiResultReportDetail = z.infer<typeof aiResultReportDetailSchema>

export async function fetchAiResultReport(id: string, signal?: AbortSignal): Promise<AiResultReportDetail> {
  return aiResultReportDetailSchema.parse(await apiRequest<unknown>(`${BASE}/${z.guid().parse(id)}`, { auth: true, signal }))
}

/** An acceptance says what was wrong (`fault`); a dismissal has none and sends none. */
export type AiResultResolution =
  | { decision: Extract<AiResultDecision, 'ACCEPT'>; fault: AiResultFault; note: string }
  | { decision: Extract<AiResultDecision, 'DISMISS'>; note: string }

/** Accepts or dismisses the report. The note is shown to the learner. */
export async function resolveAiResultReport(id: string, input: AiResultResolution) {
  const note = input.note.trim()
  const body = input.decision === 'ACCEPT'
    ? { decision: 'ACCEPT', fault: z.enum(AI_RESULT_FAULTS).parse(input.fault), note }
    : { decision: 'DISMISS', note }
  const decided = aiResultReportSchema.parse(await apiRequest<unknown>(`${BASE}/${z.guid().parse(id)}/resolution`, { method: 'POST', auth: true, body }))
  announceAiReportsChanged()
  return decided
}

export interface ReadResultCriterion { code: string; band: number | null; comment: string | null }
export type ChecklistJudgment = 'PASS' | 'FAIL' | 'NOT_ASSESSED'
/** One checklist item of a short writing result: whether the answer met it, the words that show it, and why. */
export interface ReadChecklistItem { code: string; judgment: ChecklistJudgment; excerpt: string | null; reason: string | null }
export interface ReadResult { band: number | null; summary: string | null; criteria: ReadResultCriterion[]; checklist: ReadChecklistItem[] }

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null
const asNumber = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null)
const asText = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null)
const asList = (value: unknown): string[] => (Array.isArray(value) ? value.map(asText).filter((item): item is string => item !== null) : [])

function parseJson(text: string): unknown {
  try { return JSON.parse(text) } catch { return null }
}

/** What an AI grade says about one criterion, as one text: its comment, else its strengths and what to improve. */
function criterionComment(criterion: Record<string, unknown>): string | null {
  const direct = asText(criterion.comment) ?? asText(criterion.feedback)
  if (direct) return direct
  const parts = [...asList(criterion.strengths), ...asList(criterion.improvements)]
  return parts.length ? parts.join('\n') : null
}

/**
 * The band, the overall feedback and the criteria of an AI result as the examiner reads them. The result is stored as
 * the grader produced it (Writing and Speaking keep their own shapes), so only what both share is read; null when the
 * stored value has none of it.
 */
export function readAiResult(value: unknown): ReadResult | null {
  const root = asRecord(typeof value === 'string' ? parseJson(value) : value)
  if (!root) return null
  const criteria = (Array.isArray(root.criteria) ? root.criteria : []).flatMap((entry): ReadResultCriterion[] => {
    const item = asRecord(entry)
    const code = item ? asText(item.code) ?? asText(item.name) : null
    return item && code ? [{ code, band: asNumber(item.band), comment: criterionComment(item) }] : []
  })
  const checklist = (Array.isArray(root.checklist) ? root.checklist : []).flatMap((entry): ReadChecklistItem[] => {
    const item = asRecord(entry)
    const code = item ? asText(item.code) : null
    if (!item || !code) return []
    const raw = item.judgment
    const judgment: ChecklistJudgment = raw === 'PASS' || raw === 'FAIL' ? raw : 'NOT_ASSESSED'
    return [{ code, judgment, excerpt: asText(item.excerpt), reason: asText(item.reason) }]
  })
  const result: ReadResult = {
    band: asNumber(root.overallBand) ?? asNumber(root.band),
    summary: asText(root.summary) ?? asText(root.feedback),
    criteria,
    checklist,
  }
  return result.band === null && result.summary === null && criteria.length === 0 && checklist.length === 0 ? null : result
}
