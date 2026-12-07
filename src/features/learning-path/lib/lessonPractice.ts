import type { LessonSummary } from '~types/learningPath'

/** Whether the lesson has Practice the learner must pass; such a lesson completes when that Practice passes. */
export function hasRequiredPractice(lesson: Pick<LessonSummary, 'practiceStatus' | 'practicePassReason'>): boolean {
  return lesson.practiceStatus != null && lesson.practicePassReason !== 'NO_PRACTICE'
}

/**
 * Whether the lesson page offers its Practice tab. A Writing lesson is practised by writing inside the lesson, so its
 * Practice appears only when the lesson really has sets; every other skill keeps it while Practice is required.
 */
export function showsPracticeTab(input: {
  skill: string | null | undefined
  hasPracticeSets: boolean
  requiresPractice: boolean | null
  /** The learner is on the Practice tab already. */
  active: boolean
}): boolean {
  if (input.active || input.hasPracticeSets) return true
  return input.skill?.toUpperCase() !== 'WRITING' && input.requiresPractice === true
}

export function lessonPath(lessonId: string): string {
  return `/learn/lessons/${lessonId}`
}

/** The Practice is a part of the lesson page, like its summary and documents. */
export function lessonPracticePath(lessonId: string): string {
  return `/learn/lessons/${lessonId}?view=practice`
}
