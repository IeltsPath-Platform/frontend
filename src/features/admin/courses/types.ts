import { z } from 'zod'

export const CONTENT_STATUSES = ['ACTIVE', 'INACTIVE'] as const
export const TOPIC_SKILLS = ['LISTENING', 'READING', 'WRITING', 'SPEAKING'] as const
export type TopicSkill = typeof TOPIC_SKILLS[number]
export const courseSchema = z.object({
  id: z.string(), code: z.string(), name: z.string(), bandLevel: z.number().min(0).max(9),
  coverImageUrl: z.string().nullable(), bannerImageUrl: z.string().nullable().optional(), description: z.string().nullable(),
  skillUnlockPoints: z.partialRecord(z.enum(TOPIC_SKILLS), z.number().int().positive()).optional(),
  comboUnlockPoints: z.number().int().positive().nullable().optional(),
  free: z.boolean().optional(),
  topicCount: z.number().optional(),
  status: z.enum(CONTENT_STATUSES), createdAt: z.string(), updatedAt: z.string(),
})
export const topicSchema = z.object({
  hasChildren: z.boolean().optional(),
  id: z.string(), parentTopicId: z.string().nullable(), code: z.string(), name: z.string(),
  description: z.string().nullable(),
  sortOrder: z.number().int(), status: z.enum(CONTENT_STATUSES),
  bandMin: z.number().nullable(), bandMax: z.number().nullable(), skill: z.enum(TOPIC_SKILLS).nullable(),
  courseId: z.string().nullable(), createdAt: z.string(), updatedAt: z.string(),
})
export type Course = z.infer<typeof courseSchema>
/** status left out creates the course active; an author still building one creates it inactive. */
export type CourseCreate = Omit<Pick<Course, 'code' | 'name' | 'bandLevel' | 'coverImageUrl' | 'bannerImageUrl' | 'description' | 'free' | 'skillUnlockPoints' | 'comboUnlockPoints'>, 'code'> & { code?: string; status?: Course['status'] }
export type CourseUpdate = Pick<Course, 'name' | 'bandLevel' | 'status' | 'coverImageUrl' | 'bannerImageUrl' | 'description' | 'skillUnlockPoints' | 'comboUnlockPoints' | 'free'>
export type TopicCreate = Omit<Pick<z.infer<typeof topicSchema>, 'code' | 'name' | 'description' | 'parentTopicId' | 'sortOrder' | 'bandMin' | 'bandMax' | 'skill' | 'courseId'>, 'code'> & { code?: string }
export type TopicUpdate = Omit<TopicCreate, 'code'> & { status: Course['status'] }
export const SKILL_LABEL = { LISTENING: 'Nghe', READING: 'Đọc', WRITING: 'Viết', SPEAKING: 'Nói' }
export function validBand(value: string) {
  const number = Number(value)
  return value.trim() !== '' && Number.isFinite(number) && number >= 0 && number <= 9 && Number.isInteger(number * 2)
}
