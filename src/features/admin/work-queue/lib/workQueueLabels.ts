import { AI_RESULT_REASON_LABEL, AI_RESULT_SUBJECT_LABEL, type AiResultReason, type AiResultSubjectType } from '@/features/ai-result-report/aiResultReportApi'
import type { WorkItem, WorkKind } from '../types'

export const KIND_LABEL: Record<WorkKind, string> = {
  CONTENT_GAP: 'KP thiếu bài luyện',
  QUESTION_TOO_EASY: 'Câu quá dễ',
  QUESTION_TOO_HARD: 'Câu quá khó',
  EDGE_SUSPECT: 'Quan hệ tiên quyết đáng ngờ',
  AI_RESULT_REPORT: 'Báo cáo kết quả AI',
}

export const KIND_HELP: Record<WorkKind, string> = {
  CONTENT_GAP: 'Học viên làm hết bộ luyện của KP này mà chưa đạt; bài ôn bị bỏ qua.',
  QUESTION_TOO_EASY: 'Tỉ lệ đúng cao hơn mức của nhãn độ khó.',
  QUESTION_TOO_HARD: 'Tỉ lệ đúng thấp hơn mức của nhãn độ khó.',
  EDGE_SUSPECT: 'Dò ngược ít khi tìm ra lỗi ở KP tiên quyết này.',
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
const pct = (ratio: number) => `${Math.round(ratio * 100)}%`

function parseDetail(detail: string | null | undefined): Record<string, unknown> {
  if (!detail) return {}
  try {
    const value: unknown = JSON.parse(detail)
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

const pointName = (end: { code?: string | null; name?: string | null; id: string }) => end.name || end.code || shortId(end.id)

/** The kind of result a report is about, when the item's detail names it. */
function reportedSubject(item: WorkItem): string | null {
  const type = parseDetail(item.detail).subjectType
  return typeof type === 'string' ? AI_RESULT_SUBJECT_LABEL[type as AiResultSubjectType] ?? null : null
}

/** The thing the item is about: a knowledge point, the start of a question, the two ends of an edge, or a reported AI result. */
export function subjectText(item: WorkItem): string {
  if (item.kind === 'AI_RESULT_REPORT') return reportedSubject(item) ?? KIND_LABEL.AI_RESULT_REPORT
  const subject = item.subject
  if (!subject) return `${NO_SUBJECT} (${shortId(item.subjectRef)})`
  switch (subject.type) {
    case 'KNOWLEDGE_POINT':
      return subject.name || subject.code || `${NO_SUBJECT} (${shortId(subject.id)})`
    case 'QUESTION':
      return subject.stemPreview || `${NO_SUBJECT} (${shortId(subject.questionId)})`
    case 'EDGE':
      return `${pointName(subject.from)} → ${pointName(subject.to)}`
    case 'AI_RESULT_REPORT':
      return KIND_LABEL.AI_RESULT_REPORT
  }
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

/** The numbers behind the item as a sentence, for example "Đúng 97% trên 120 lượt". */
export function detailText(item: WorkItem): string {
  const detail = parseDetail(item.detail)
  const number = (key: string) => (typeof detail[key] === 'number' ? (detail[key] as number) : null)
  switch (item.kind) {
    case 'CONTENT_GAP': {
      const occurrences = item.subject?.type === 'KNOWLEDGE_POINT' ? item.subject.occurrences : null
      return occurrences ? `Hết bài ôn ${occurrences} lần` : 'Hết bài ôn chưa xem'
    }
    case 'QUESTION_TOO_EASY':
    case 'QUESTION_TOO_HARD': {
      const rate = number('correctRate')
      const attempts = number('attempts')
      const tag = typeof detail.difficulty === 'string' ? ` · nhãn ${detail.difficulty}` : ''
      return rate === null || attempts === null ? 'Chưa có số liệu' : `Đúng ${pct(rate)} trên ${attempts} lượt${tag}`
    }
    case 'EDGE_SUSPECT': {
      const probes = number('probes')
      const pass = number('passRate')
      const root = number('rootRate')
      if (probes === null || pass === null || root === null) return 'Chưa có số liệu'
      return `${probes} lượt dò, KP nền đạt ${pct(pass)}, là gốc lỗi ${pct(root)}`
    }
    case 'AI_RESULT_REPORT': {
      const reason = detail.reason
      return typeof reason === 'string' ? AI_RESULT_REASON_LABEL[reason as AiResultReason] ?? '' : ''
    }
    default:
      return ''
  }
}

export interface WorkLink { label: string; to: string }

/** Where the author goes to deal with the item. */
export function workLinks(item: WorkItem): WorkLink[] {
  const subject = item.subject
  switch (item.kind) {
    case 'CONTENT_GAP': {
      const links: WorkLink[] = [{ label: 'Tạo gói luyện', to: '/content-author/packages?create=PRACTICE_SET' }]
      return links
    }
    case 'QUESTION_TOO_EASY':
    case 'QUESTION_TOO_HARD': {
      const question = subject?.type === 'QUESTION' ? subject.questionId : null
      return question ? [{ label: 'Mở câu hỏi', to: `/content-author/questions/${question}` }] : []
    }
    case 'EDGE_SUSPECT': {
      const from = subject?.type === 'EDGE' ? subject.from.id : null
      return from ? [{ label: 'Xem trên cây tri thức', to: `/content-author/knowledge-graph?kp=${from}` }] : []
    }
    default:
      return []
  }
}
