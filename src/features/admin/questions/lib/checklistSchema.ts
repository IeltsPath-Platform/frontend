import { z } from 'zod'
import { requiredText } from '@/lib/validation/fields'
import { MAX_CHECKLIST_CRITERION_CHARS, MAX_CHECKLIST_KNOWLEDGE_POINTS, type ChecklistItemState } from './versionForm'

/*
 * The checklist rules of a short writing answer for a form using `useFormErrors`, shared by the manual question form and
 * the review of an AI draft. The fields are named `c<i>_criterion`, `c<i>_kp` and `c<i>_required`; the message about the
 * whole list sits on `checklist`.
 */

export function checklistFields(count: number): Record<string, z.ZodType> {
  const fields: Record<string, z.ZodType> = { checklist: z.unknown().optional() }
  for (let i = 0; i < count; i += 1) {
    fields[`c${i}_criterion`] = requiredText(`Tiêu chí mục ${i + 1}`, MAX_CHECKLIST_CRITERION_CHARS)
    fields[`c${i}_kp`] = z.string().min(1, `Chọn KP cho mục ${i + 1}.`)
    fields[`c${i}_required`] = z.unknown()
  }
  return fields
}

export function checklistValues(items: readonly ChecklistItemState[]): Record<string, unknown> {
  return Object.fromEntries(items.flatMap((item, index) => [
    [`c${index}_kp`, item.knowledgePointCode], [`c${index}_criterion`, item.criterion], [`c${index}_required`, item.required !== false],
  ]))
}

/** `knowledgePointCodes` is null while the points an item may use are not known yet. */
export function refineChecklist(values: Record<string, unknown>, count: number, knowledgePointCodes: readonly string[] | null, ctx: z.RefinementCtx) {
  if (count === 0) ctx.addIssue({ code: 'custom', path: ['checklist'], message: 'Checklist cần ít nhất một mục.' })
  const kps = new Set<string>()
  const withRequiredItem = new Set<string>()
  for (let i = 0; i < count; i += 1) {
    const kp = String(values[`c${i}_kp`] ?? '').trim()
    if (kp === '') continue
    kps.add(kp)
    if (values[`c${i}_required`] !== false) withRequiredItem.add(kp)
    if (knowledgePointCodes && !knowledgePointCodes.includes(kp)) ctx.addIssue({ code: 'custom', path: [`c${i}_kp`], message: `KP của mục ${i + 1} không thuộc câu hỏi.` })
  }
  if (kps.size > MAX_CHECKLIST_KNOWLEDGE_POINTS) ctx.addIssue({ code: 'custom', path: ['checklist'], message: `Checklist chỉ gắn tối đa ${MAX_CHECKLIST_KNOWLEDGE_POINTS} KP khác nhau.` })
  if ([...kps].some((kp) => !withRequiredItem.has(kp))) ctx.addIssue({ code: 'custom', path: ['checklist'], message: 'Mỗi KP trong checklist cần ít nhất một mục bắt buộc.' })
}
