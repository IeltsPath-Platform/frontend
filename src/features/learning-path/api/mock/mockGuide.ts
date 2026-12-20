import type { BasketOptionalItem, ReviewBasket, ReviewRef, Suggestion } from '~types/learningPath'
import { MOCK_ERROR_HINTS } from '@/mocks/learning-path/contentTypes'
import { MOCK_TREE_POINTS } from './mockTree'

const DAY_MS = 86_400_000

type TreePoint = (typeof MOCK_TREE_POINTS)[number]

/** The weakest repeated mistake of a point, when one is at PRIORITY; such a point gets an error-pattern review. */
const weakestTrap = (point: TreePoint) =>
  point.errorTraps?.filter((trap) => trap.tier === 'PRIORITY').sort((a, b) => a.mastery - b.mastery)[0]

/** Weak points of the fixed tree, and one point that opens up next, so the strip shows every reason offline. */
export function mockSuggestions(): Suggestion[] {
  const weak = MOCK_TREE_POINTS.filter((point) => point.tier === 'CONSOLIDATE' || point.tier === 'PRIORITY')
  const items: Suggestion[] = weak.slice(0, 3).map((point, index) => ({
    type: 'PRACTICE_SET',
    id: `mock-set-${point.code}`,
    title: `Bộ luyện: ${point.name}`,
    knowledgePointId: point.knowledgePointId,
    knowledgePointCode: point.code,
    reason: index === 2 ? 'DUE' : 'CONSOLIDATE',
    band: 5.5,
    skill: point.skill,
    action: { kind: 'BASKET_REVIEW', knowledgePointId: point.knowledgePointId },
  }))
  const next = MOCK_TREE_POINTS.find((point) => point.tier === null)
  if (next) {
    items.push({
      type: 'LESSON',
      id: `mock-lesson-${next.code}`,
      title: next.name,
      knowledgePointId: next.knowledgePointId,
      knowledgePointCode: next.code,
      reason: 'NEXT_IN_TREE',
      band: 6,
      skill: next.skill,
      action: { kind: 'COURSE_LIST' },
    })
  }
  return items
}

/** The mock's pending reviews are the required ones; weak and firm points of the tree fill the optional lists. */
export function mockReviewBasket(pending: ReviewRef[], now: Date): ReviewBasket {
  const optional = (point: (typeof MOCK_TREE_POINTS)[number], reason: 'CONSOLIDATE' | 'DUE', dueInDays: number): BasketOptionalItem => ({
    knowledgePointId: point.knowledgePointId,
    code: point.code,
    name: point.name,
    skill: point.skill,
    tier: point.tier ?? 'INSUFFICIENT',
    mastery: point.mastery ?? 0,
    dueAt: new Date(now.getTime() + dueInDays * DAY_MS).toISOString(),
    reason,
    hasUnrevealedSet: point.practiceAvailable,
    reviewId: null,
  })
  const pointOf = (code: string) => MOCK_TREE_POINTS.find((point) => point.code === code)
  return {
    required: pending.map((review) => ({
      reviewId: review.reviewId,
      knowledgePointId: review.knowledgePointCode,
      code: review.knowledgePointCode,
      name: review.knowledgePointTitle,
      lessonId: review.lessonId ?? null,
      skill: 'READING',
      tier: pointOf(review.knowledgePointCode)?.tier ?? null,
      mastery: pointOf(review.knowledgePointCode)?.mastery ?? null,
    })),
    // A point with a repeated mistake sits in "weak" with its error-pattern review, never twice in the basket.
    consolidate: MOCK_TREE_POINTS.filter((point) => (point.tier === 'CONSOLIDATE' || point.tier === 'PRIORITY') && !weakestTrap(point))
      .map((point) => optional(point, 'CONSOLIDATE', 1)),
    due: MOCK_TREE_POINTS.filter((point) => point.tier === 'MAINTAIN' && !weakestTrap(point))
      .map((point) => optional(point, 'DUE', -2)),
    weak: MOCK_TREE_POINTS.filter((point) => weakestTrap(point))
      .map((point) => ({
        ...optional(point, 'CONSOLIDATE', 1),
        reason: 'ERROR_PATTERN' as const,
        hasUnrevealedSet: true,
        errorTrap: MOCK_ERROR_HINTS[weakestTrap(point)!.code],
      })),
  }
}
