import { z } from 'zod'

const counts = z.record(z.string(), z.number())

const coverageCellSchema = z.object({
  skill: z.string(),
  cefrLevel: z.string(),
  activeKnowledgePoints: z.number(),
  withoutPublishedQuestion: z.number(),
  withOnePublishedQuestion: z.number(),
})

/*
 * `GET /api/content/admin/overview`: counts that belong to content-service
 * (shape recorded in `backend/plans/261022-1200-rd-admin-area/phase-04`). Every field is optional so a count the
 * server does not send yet shows as unknown instead of breaking the page.
 */
export const contentOverviewSchema = z.object({
  knowledgePoints: z
    .object({
      total: z.number().nullish(),
      byStatus: counts.nullish(),
      bySkill: counts.nullish(),
      byCefr: counts.nullish(),
    })
    .nullish(),
  activeKnowledgePointsWithoutPublishedQuestion: z.number().nullish(),
  draftQuestionVersions: z.number().nullish(),
  lessons: counts.nullish(),
  /** Active knowledge points by skill and CEFR level, with how many lack a published question or have exactly one. */
  coverage: z.array(coverageCellSchema).nullish(),
  /** Question versions and packages by status. */
  questionVersions: counts.nullish(),
  packages: counts.nullish(),
  /** Draft question versions nobody touched for `staleDraftAfterDays` days. */
  staleDraftQuestionVersions: z.number().nullish(),
  staleDraftAfterDays: z.number().nullish(),
})

export type ContentOverview = z.infer<typeof contentOverviewSchema>
export type CoverageCell = z.infer<typeof coverageCellSchema>
