import { z } from 'zod'

export const AI_DRAFT_KINDS = ['QUESTIONS', 'COURSE', 'PRACTICE_SET', 'SECTION_QUESTIONS'] as const
export const AI_DRAFT_STATUSES = ['QUEUED', 'GENERATING', 'READY', 'FAILED', 'APPROVED', 'REJECTED', 'EXPIRED'] as const

export const aiDraftKindSchema = z.enum(AI_DRAFT_KINDS)
export const aiDraftStatusSchema = z.enum(AI_DRAFT_STATUSES)
const jsonObjectSchema = z.record(z.string(), z.json())

export const aiDraftSchema = z.object({
  id: z.guid(),
  kind: aiDraftKindSchema,
  status: aiDraftStatusSchema,
  request: jsonObjectSchema,
  result: jsonObjectSchema.nullable(),
  errorCode: z.string().nullable(),
  model: z.string().nullable(),
  promptVersion: z.string().nullable(),
  createdAt: z.iso.datetime(),
  finishedAt: z.iso.datetime().nullable(),
  reviewedAt: z.iso.datetime().nullable(),
  reviewNote: z.string().nullable(),
  origin: z.object({ type: z.string(), title: z.string().nullable().optional(), knowledgePointName: z.string().nullable().optional(), lessonId: z.guid().nullable().optional(),
    packageId: z.guid().nullable().optional(), versionId: z.guid().nullable().optional(), sectionId: z.guid().nullable().optional(),
    topicId: z.guid().nullable().optional(), exists: z.boolean() }).nullable().optional(),
  itemCount: z.number().int().nonnegative().optional(),
})

export const aiDraftListEntrySchema = aiDraftSchema
export const aiDraftListSchema = z.array(aiDraftListEntrySchema)
export const aiDraftQuerySchema = z.object({
  q: z.string().optional(),
  kind: z.union([aiDraftKindSchema, z.array(aiDraftKindSchema)]).optional(),
  status: aiDraftStatusSchema.optional(),
  page: z.number().int().nonnegative().optional(),
  size: z.number().int().min(1).max(100).optional(),
})
export const rejectAiDraftRequestSchema = z.object({ note: z.string().max(1000) })

export type AiDraftKind = z.infer<typeof aiDraftKindSchema>
export type AiDraftStatus = z.infer<typeof aiDraftStatusSchema> | (string & {})
export type AiDraft = z.infer<typeof aiDraftSchema>
export type AiDraftListEntry = z.infer<typeof aiDraftListEntrySchema>
export type AiDraftQuery = z.infer<typeof aiDraftQuerySchema>
export type RejectAiDraftRequest = z.infer<typeof rejectAiDraftRequestSchema>

export const QUESTION_DRAFT_TYPES = ['MULTIPLE_CHOICE', 'TRUE_FALSE_NOT_GIVEN', 'FILL_IN_BLANK', 'SHORT_ANSWER'] as const
export type QuestionDraftType = (typeof QUESTION_DRAFT_TYPES)[number]
export const QUESTION_DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'] as const
export const QUESTION_DRAFT_MAX_ITEMS = 20
export const QUESTION_DRAFT_REJECTION_REASONS = [
  'NOT_AN_OBJECT', 'BAD_STEM', 'NO_EXPLANATION', 'BAD_OPTIONS', 'CORRECT_NOT_AN_OPTION',
  'DISTRACTOR_NOT_A_WRONG_OPTION', 'UNKNOWN_ERROR_CODE', 'NO_ACCEPTED_ANSWER', 'DUPLICATE_STEM',
] as const

export const SECTION_QUESTION_REJECTION_REASONS = [
  'BAD_TFNG_OPTIONS', 'DUPLICATE_OPTIONS', 'ANSWER_TOO_LONG', 'ANSWER_NOT_IN_SOURCE', 'ANSWER_IN_STEM',
  'BAD_BLANK', 'COPIED_FROM_SOURCE', 'DUPLICATE_IN_SECTION', 'DUPLICATE_IN_DRAFT', 'DUPLICATE_ANSWER',
  'EVIDENCE_NOT_IN_SOURCE', 'BAD_OPTION_COUNT',
] as const

export const questionGenerationRequestSchema = z.object({
  knowledgePointId: z.guid(),
  questionType: z.enum(QUESTION_DRAFT_TYPES),
  count: z.number().int().min(1).max(QUESTION_DRAFT_MAX_ITEMS),
  instructions: z.string().max(500).nullable().optional(),
  // The server answers with the stored request, in which a place that was not given is null.
  lessonId: z.guid().nullish(),
  blockId: z.guid().nullish(),
  /** The passage or transcript of the lesson the questions are written from; the server keeps its text in `source`. */
  sourceAssetId: z.guid().nullish(),
  source: z.object({ type: z.string(), text: z.string().optional() }).nullish(),
})

const nonblankText = z.string().refine((value) => value.trim().length > 0)
const questionDraftAnswerSpecSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('CHOICE'), correct: nonblankText, distractors: z.record(z.string(), z.string()).optional() }),
  z.object({ type: z.literal('FILL'), accepted: z.array(nonblankText).min(1), maxWords: z.number().int().positive().optional() }),
])

export const questionDraftItemSchema = z.object({
  itemId: z.guid(),
  stem: nonblankText.max(4000),
  options: z.array(z.object({ optionKey: nonblankText, content: nonblankText, sortOrder: z.number().int().nonnegative() })),
  answerSpec: questionDraftAnswerSpecSchema,
  explanation: nonblankText,
  difficulty: z.enum(QUESTION_DIFFICULTIES),
  /** The words of the source that prove the answer; a draft made before the quote existed has none. */
  evidence: z.string().nullable().optional(),
  /** The knowledge point the question is linked to once approved; the AI suggests it and the author may change or clear it. */
  knowledgePointId: z.guid().nullish(),
})

export const questionDraftSchema = aiDraftSchema.extend({
  kind: z.literal('QUESTIONS'),
  request: questionGenerationRequestSchema,
  result: z.object({
    revision: z.number().int().nonnegative(),
    items: z.array(questionDraftItemSchema),
    rejected: z.array(z.object({ index: z.number().int().nonnegative(), reason: z.string() })),
  }).nullable(),
})

/** Question types a model-written practice set may use, and how many questions and knowledge points one request takes. */
export const PRACTICE_SET_QUESTION_TYPES = ['MULTIPLE_CHOICE', 'TRUE_FALSE_NOT_GIVEN'] as const
export const PRACTICE_SET_MIN_QUESTIONS = 3
export const PRACTICE_SET_MAX_QUESTIONS = 10
export const PRACTICE_SET_MAX_POINTS = 5

/** Words of the lesson the passage should use, and the most one request takes. */
export const PRACTICE_SET_MAX_VOCABULARY = 30

export const practiceSetGenerationRequestSchema = z.object({
  knowledgePointIds: z.array(z.guid()).min(1).max(PRACTICE_SET_MAX_POINTS),
  lessonTitle: z.string().max(255).nullable().optional(),
  vocabulary: z.array(z.string().trim().min(1).max(100)).max(PRACTICE_SET_MAX_VOCABULARY).optional(),
  questionType: z.enum(PRACTICE_SET_QUESTION_TYPES),
  count: z.number().int().min(PRACTICE_SET_MIN_QUESTIONS).max(PRACTICE_SET_MAX_QUESTIONS),
  difficulty: z.enum(QUESTION_DIFFICULTIES),
  instructions: z.string().max(500).nullable().optional(),
})

export const practiceSetDraftSchema = aiDraftSchema.extend({
  kind: z.literal('PRACTICE_SET'),
  result: z.object({
    title: z.string(), instructions: z.string(), passage: nonblankText,
    questionType: z.enum(PRACTICE_SET_QUESTION_TYPES), knowledgePointIds: z.array(z.guid()),
    // The points each question tests; a set written before the model named them has none.
    items: z.array(questionDraftItemSchema.extend({ knowledgePointIds: z.array(z.guid()).optional() })),
    rejected: z.array(z.object({ index: z.number().int().nonnegative(), reason: z.string() })),
  }).nullable(),
})

export type PracticeSetGenerationRequest = z.infer<typeof practiceSetGenerationRequestSchema>
export type PracticeSetDraft = z.infer<typeof practiceSetDraftSchema>

export const approveQuestionDraftRequestSchema = z.object({
  itemIds: z.array(z.guid()).min(1)
    .refine((ids) => new Set(ids).size === ids.length, { message: 'Mỗi câu hỏi chỉ được chọn một lần.' }),
  revision: z.number().int().nonnegative(),
  createNewBlock: z.boolean().optional(),
})

/** Where the review of a draft stands: the place its questions are going to, and the source they were written from. */
export const REVIEW_STATES = ['OK', 'MISSING', 'VERSION_NOT_DRAFT', 'SKILL_CHANGED'] as const

/** A question draft of a lesson with the state of its lesson and source; a changed source makes it MISSING. */
export const lessonQuestionDraftSchema = questionDraftSchema.extend({
  result: z.object({
    requested: z.number().int().nonnegative().optional(),
    revision: z.number().int().nonnegative(),
    items: z.array(questionDraftItemSchema),
    rejected: z.array(z.object({ index: z.number().int().nonnegative(), reason: z.string() })),
  }).nullable(),
  sourceChanged: z.boolean(),
  sectionState: z.enum(REVIEW_STATES),
})
export type LessonQuestionDraft = z.infer<typeof lessonQuestionDraftSchema>

/** What the review of questions written from a source needs of a draft, whether it is for a test section or a lesson. */
export interface ReviewDraft {
  request: Record<string, unknown>
  result: {
    requested?: number
    revision: number
    items: QuestionDraftItem[]
    rejected: { index: number; reason: string }[]
  } | null
  sourceChanged: boolean
  sectionState: (typeof REVIEW_STATES)[number]
  knowledgePointOptions?: { id: string; code: string; name: string }[]
}

export const lessonQuestionSourcesSchema = z.object({
  sources: z.array(z.object({
    assetId: z.guid(), blockId: z.guid(), sortOrder: z.number().int(), type: z.enum(['PASSAGE', 'TRANSCRIPT']),
    words: z.number().int().nonnegative(), excerpt: z.string(),
    /** The points of the lesson the author tied this source to. */
    knowledgePointIds: z.array(z.guid()).default([]),
  })),
  points: z.array(z.object({ knowledgePointId: z.guid(), sourceType: z.enum(['PASSAGE', 'TRANSCRIPT']).nullable() })),
})
export type LessonQuestionSources = z.infer<typeof lessonQuestionSourcesSchema>

export type QuestionGenerationRequest = z.infer<typeof questionGenerationRequestSchema>
export type QuestionDraftItem = z.infer<typeof questionDraftItemSchema>
export type QuestionDraft = z.infer<typeof questionDraftSchema>
export type ApproveQuestionDraftRequest = z.infer<typeof approveQuestionDraftRequestSchema>

export const questionDraftItemPatchSchema = z.object({
  stem: z.string().max(4000).nullable().optional(), explanation: z.string().max(4000).nullable().optional(),
  options: z.array(z.object({ optionKey: z.string().max(100), content: z.string().max(4000) })).max(6).nullable().optional(),
  correct: z.string().max(100).nullable().optional(),
  distractors: z.record(z.string().max(100), z.string().max(100)).nullable().optional(),
  accepted: z.array(z.string().max(500)).max(20).nullable().optional(),
})
export type QuestionDraftItemPatch = z.infer<typeof questionDraftItemPatchSchema>

export const sectionQuestionRequestSchema = z.object({
  packageId: z.guid(), versionId: z.guid(), sectionId: z.guid(),
  questionType: z.enum(QUESTION_DRAFT_TYPES), count: z.number().int().min(1, 'Số câu phải từ 1 đến 10.').max(10, 'Số câu phải từ 1 đến 10.'),
  instructions: z.string().max(500).nullable().optional(),
})
export const sectionQuestionItemSchema = questionDraftItemSchema.extend({ itemId: z.guid() })
export const sectionQuestionDraftSchema = aiDraftSchema.extend({
  kind: z.literal('SECTION_QUESTIONS'),
  result: z.object({
    requested: z.number().int(), revision: z.number().int(),
    items: z.array(sectionQuestionItemSchema),
    rejected: z.array(z.object({ index: z.number().int(), reason: z.string() })),
    approved: z.array(z.object({ itemId: z.guid(), questionId: z.guid(), questionVersionId: z.guid(), sectionQuestionId: z.guid() })).optional(),
  }).nullable(),
}).passthrough()
export const knowledgePointOptionSchema = z.object({ id: z.guid(), code: z.string(), name: z.string() })
export const sectionQuestionDetailSchema = sectionQuestionDraftSchema.extend({
  sourceChanged: z.boolean(), sectionState: z.enum(REVIEW_STATES),
  /** The knowledge points a question of this section may be linked to. */
  knowledgePointOptions: z.array(knowledgePointOptionSchema).default([]),
})
export const aiAllowanceSchema = z.object({ limit: z.number().int(), used: z.number().int(), remaining: z.number().int() })
export const sectionQuestionApproveSchema = z.object({ itemIds: z.array(z.guid()).min(1), revision: z.number().int(), acceptSourceChange: z.boolean() })
export type SectionQuestionDraftRequest = z.infer<typeof sectionQuestionRequestSchema>
export type SectionQuestionDraft = z.infer<typeof sectionQuestionDraftSchema>
export type SectionQuestionItem = z.infer<typeof sectionQuestionItemSchema>
export type SectionQuestionDetail = z.infer<typeof sectionQuestionDetailSchema>
