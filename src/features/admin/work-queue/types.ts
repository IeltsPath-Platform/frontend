import { z } from 'zod'

/** The queue of the staff area: the examiners'. */
export type WorkQueueName = 'EXAMINER'

/** What the examiner queue shows: the reports learners filed against an AI result. */
export const EXAMINER_WORK_KINDS = ['AI_RESULT_REPORT'] as const
export const WORK_KINDS = EXAMINER_WORK_KINDS
export const WORK_KINDS_BY_QUEUE: Record<WorkQueueName, readonly WorkKind[]> = {
  EXAMINER: EXAMINER_WORK_KINDS,
}
export const WORK_STATUSES = ['OPEN', 'IN_PROGRESS', 'DONE'] as const
export type WorkKind = (typeof WORK_KINDS)[number]
export type WorkStatus = (typeof WORK_STATUSES)[number]

/** What a work item is about: the reported result of a report, with the deadline for an examiner's answer. */
export const workSubjectSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('AI_RESULT_REPORT'),
    id: z.string(),
    subjectType: z.string().nullish(),
    reason: z.string().nullish(),
    /** Null on items made before reports had a deadline. */
    dueAt: z.string().nullish(),
  }),
])

export const workItemSchema = z.object({
  id: z.string(),
  queue: z.string(),
  kind: z.string(),
  subjectRef: z.string().nullish(),
  /** JSON text with the numbers behind the item. */
  detail: z.string().nullish(),
  status: z.enum(WORK_STATUSES),
  assigneeId: z.string().nullish(),
  action: z.string().nullish(),
  result: z.string().nullish(),
  note: z.string().nullish(),
  createdAt: z.string().nullish(),
  updatedAt: z.string().nullish(),
  subject: workSubjectSchema.nullish(),
})

export type WorkItem = z.infer<typeof workItemSchema>
export type WorkSubject = z.infer<typeof workSubjectSchema>

export interface WorkUpdate {
  status?: WorkStatus
  action?: string
  result?: string
  note?: string
}
