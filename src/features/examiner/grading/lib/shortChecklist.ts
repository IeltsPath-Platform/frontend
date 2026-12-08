import { usedCodes } from './annotations'
import {
  draftPayloadSchema, judgmentSchema, shortCompletionSchema,
  type Annotation, type ChecklistItem, type Draft, type DraftPayload, type Judgment, type ShortCompletion,
} from '../types'

/** What the examiner decided per item, by item code; an item not judged yet is null. */
export type Judgments = Readonly<Record<string, Judgment | null>>

export const JUDGMENT_CHOICES: ReadonlyArray<{ value: Judgment; label: string }> = [
  { value: 'PASS', label: 'Đạt' },
  { value: 'FAIL', label: 'Chưa đạt' },
]

export const SHORT_BLIND_NOTE = 'Bạn không thấy tên học viên. Chấm Đạt hoặc Chưa đạt cho từng mục, ghi lỗi trực tiếp trên bài viết.'
export const NO_CHECKLIST_NOTE = 'Bài viết ngắn này không có danh sách kiểm tra nên chưa chấm được. Hãy báo quản trị viên.'

export function emptyJudgments(items: readonly ChecklistItem[]): Judgments {
  return Object.fromEntries(items.map((item): [string, Judgment | null] => [item.code, null]))
}

export function judgedCount(items: readonly ChecklistItem[], judgments: Judgments): number {
  return items.filter((item) => judgments[item.code] != null).length
}

/** Every item must be judged before the review can be completed. */
export function allJudged(items: readonly ChecklistItem[], judgments: Judgments): boolean {
  return items.length > 0 && judgedCount(items, judgments) === items.length
}

/** The saved judgments that still fit the items of the job; anything else (an unknown code, a value that is not PASS or FAIL) is dropped. */
export function restoreJudgments(items: readonly ChecklistItem[], saved: DraftPayload['checklist']): Judgments {
  const restored: Record<string, Judgment | null> = { ...emptyJudgments(items) }
  for (const entry of saved ?? []) {
    const judgment = judgmentSchema.safeParse(entry.judgment)
    if (judgment.success && entry.code in restored) restored[entry.code] = judgment.data
  }
  return restored
}

export interface ShortDraft { judgments: Judgments; feedback: string; annotations: Annotation[] }

/** What the examiner had filled in when the draft was saved. Marked errors that no longer fit the essay are dropped. */
export function restoreShortDraft(draft: Draft | null, items: readonly ChecklistItem[], essay: string): ShortDraft {
  const parsed = draftPayloadSchema.safeParse(draft?.payload)
  if (!parsed.success) return { judgments: emptyJudgments(items), feedback: '', annotations: [] }
  return {
    judgments: restoreJudgments(items, parsed.data.checklist),
    feedback: parsed.data.feedback ?? '',
    annotations: (parsed.data.annotations ?? []).filter((item) => essay.slice(item.start, item.end) === item.excerpt),
  }
}

/** The draft body of a short review: the checklist in the order of the items, an item not judged yet as null. */
export function shortDraftPayload(items: readonly ChecklistItem[], judgments: Judgments, feedback: string, annotations: readonly Annotation[]) {
  return {
    checklist: items.map((item) => ({ code: item.code, judgment: judgments[item.code] ?? null })),
    feedback,
    annotations,
    errorCodes: usedCodes(annotations),
  }
}

export type ShortBodyResult = { ok: true; body: ShortCompletion } | { ok: false; message: string }

/** The body of the completion, or the reason it cannot be sent yet. Nothing here asks for a band: a short review has none. */
export function shortCompletionBody(items: readonly ChecklistItem[], judgments: Judgments, feedback: string, annotations: readonly Annotation[]): ShortBodyResult {
  const missing = items.length - judgedCount(items, judgments)
  if (items.length === 0 || missing > 0) {
    return { ok: false, message: `Còn ${missing} mục chưa chấm. Hãy chọn Đạt hoặc Chưa đạt cho mọi mục.` }
  }
  const comment = feedback.trim()
  const parsed = shortCompletionSchema.safeParse({
    checklist: items.map((item) => ({ code: item.code, judgment: judgments[item.code] })),
    errorCodes: usedCodes(annotations),
    annotations,
    // Left out, not empty, when nothing was written: the comment is optional.
    ...(comment === '' ? {} : { feedback: comment }),
  })
  return parsed.success ? { ok: true, body: parsed.data } : { ok: false, message: 'Nhận xét hoặc lỗi đã ghi nhận chưa hợp lệ.' }
}
