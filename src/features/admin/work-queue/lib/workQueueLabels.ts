import { AI_RESULT_REASON_LABEL, AI_RESULT_SUBJECT_LABEL, type AiResultReason, type AiResultSubjectType } from '@/features/ai-result-report/aiResultReportApi'
import type { WorkItem, WorkKind } from '../types'

export const KIND_LABEL: Record<WorkKind, string> = {
  AI_RESULT_REPORT: 'Báo cáo kết quả AI',
}

export const KIND_HELP: Record<WorkKind, string> = {
  AI_RESULT_REPORT: 'Học viên báo kết quả chấm của AI chưa đúng.',
}

export const STATUS_LABEL = { OPEN: 'Mới', IN_PROGRESS: 'Đang làm', DONE: 'Đã xong' } as const

/** What a finished item is called: a report is decided ("Đã xử lý"), any other work is done. */
export function doneLabel(kind: string) {
  return kind === 'AI_RESULT_REPORT' ? 'Đã xử lý' : STATUS_LABEL.DONE
}

/** Where an item stands, in the words of its kind. */
export function statusLabel(item: Pick<WorkItem, 'kind' | 'status'>) {
  return item.status === 'DONE' ? doneLabel(item.kind) : STATUS_LABEL[item.status]
}

export const NO_SUBJECT = 'Không tải được tên'

export function kindLabel(kind: string) {
  return KIND_LABEL[kind as WorkKind] ?? kind
}

const shortId = (id: string | null | undefined) => (id ? id.slice(0, 8) : '—')

function parseDetail(detail: string | null | undefined): Record<string, unknown> {
  if (!detail) return {}
  try {
    const value: unknown = JSON.parse(detail)
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/** The kind of result a report is about, when the item's detail names it. */
function reportedSubject(item: WorkItem): string | null {
  const type = parseDetail(item.detail).subjectType
  return typeof type === 'string' ? AI_RESULT_SUBJECT_LABEL[type as AiResultSubjectType] ?? null : null
}

/** The thing the item is about: the kind of AI result a report is about. */
export function subjectText(item: WorkItem): string {
  if (item.kind === 'AI_RESULT_REPORT') return reportedSubject(item) ?? KIND_LABEL.AI_RESULT_REPORT
  const subject = item.subject
  if (!subject) return `${NO_SUBJECT} (${shortId(item.subjectRef)})`
  return KIND_LABEL.AI_RESULT_REPORT
}

const HOUR = 60 * 60 * 1000

export interface DeadlineTag { label: string; tone: 'adm-badge--danger' | 'adm-badge--warn' }

/**
 * How close an open report is to the deadline for an examiner's answer: "Quá hạn" once it has passed, "Còn X giờ" in
 * the last 24 hours, nothing before that, for a decided report, or when the item carries no deadline.
 */
export function deadlineTag(item: WorkItem, now: number = Date.now()): DeadlineTag | null {
  if (item.kind !== 'AI_RESULT_REPORT' || item.status === 'DONE') return null
  const fromSubject = item.subject?.type === 'AI_RESULT_REPORT' ? item.subject.dueAt : null
  const fromDetail = parseDetail(item.detail).dueAt
  const due = Date.parse(fromSubject ?? (typeof fromDetail === 'string' ? fromDetail : ''))
  if (Number.isNaN(due)) return null
  if (due <= now) return { label: 'Quá hạn', tone: 'adm-badge--danger' }
  const hours = Math.ceil((due - now) / HOUR)
  return hours <= 24 ? { label: `Còn ${hours} giờ`, tone: 'adm-badge--warn' } : null
}

/** The reason of a report as a short phrase. */
export function detailText(item: WorkItem): string {
  const reason = parseDetail(item.detail).reason
  return item.kind === 'AI_RESULT_REPORT' && typeof reason === 'string' ? AI_RESULT_REASON_LABEL[reason as AiResultReason] ?? '' : ''
}
