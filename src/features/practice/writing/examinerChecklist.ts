import { z } from 'zod'
import { checklistRows, type ChecklistRow } from '@/features/learning-path/lib/lessonWriting'
import type { EssayChecklistItem } from '~types/learningPath'
import type { ChecklistMark } from './examinerApi'
import type { WritingResultContext } from './writingText'

/**
 * The examiner's verdict on each item of a short answer, in the shape the AI's checklist result is shown in. The server names an
 * item by its code, so its wording comes from the review when given, else from the prompt's items, else the code stands in.
 * An examiner gives no quotation, reason or fix: those parts stay empty.
 */
export function examinerChecklistRows(marks: readonly ChecklistMark[] | null | undefined, spec: readonly EssayChecklistItem[]): ChecklistRow[] {
  return checklistRows(
    (marks ?? []).map((mark) => ({
      code: mark.code, criterion: mark.criterion ?? null, judgment: mark.judgment, excerpt: null, reason: null, fix: null, knowledgePointId: null,
      ...(mark.required === false ? { required: false } : {}),
    })),
    spec,
  )
}

const contextChecklistSchema = z.array(z.object({ code: z.string(), criterion: z.string() }))

/** The prompt's items the sending page kept for this answer. What was stored in the browser is not trusted: anything unreadable gives no items. */
export function checklistOfContext(context: Pick<WritingResultContext, 'checklist'> | null): EssayChecklistItem[] {
  const parsed = contextChecklistSchema.safeParse(context?.checklist ?? [])
  return parsed.success ? parsed.data : []
}

/** A short answer passes when the examiner judged every required item as done. */
export const allItemsPassed = (rows: readonly Pick<ChecklistRow, 'judgment' | 'required'>[]): boolean => {
  const required = rows.filter((row) => row.required !== false)
  return required.length > 0 && required.every((row) => row.judgment === 'PASS')
}
