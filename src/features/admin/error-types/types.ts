import { z } from 'zod'

export const ERROR_CATEGORIES = ['GRAMMAR', 'VOCABULARY', 'COHERENCE', 'TASK', 'READING_STRATEGY', 'LISTENING_STRATEGY', 'SPELLING_NUMBER', 'PRONUNCIATION'] as const
export const errorTypeSchema = z.object({
  id: z.string(), code: z.string(), name: z.string(), category: z.enum(ERROR_CATEGORIES), severity: z.number().int().min(1).max(3),
  knowledgePointId: z.string().nullable(), knowledgePointName: z.string().nullish(), knowledgePointCode: z.string().nullish(), fixHint: z.string(), status: z.enum(['ACTIVE', 'INACTIVE']), reviewStatus: z.enum(['DRAFT', 'APPROVED']),
})
export type ErrorType = z.infer<typeof errorTypeSchema>
export type ErrorCategory = (typeof ERROR_CATEGORIES)[number]
/** `code` is left out when the server generates it from the name. */
export type ErrorTypeCreate = Pick<ErrorType, 'name' | 'category' | 'severity' | 'knowledgePointId' | 'fixHint'> & Partial<Pick<ErrorType, 'code'>>
export type ErrorTypeUpdate = Omit<ErrorTypeCreate, 'code'> & Partial<Pick<ErrorType, 'status' | 'reviewStatus'>>
