import type { ReviewRef } from '~types/learningPath'
import { learningApi } from '../api'
import { useApiResource } from './useApiResource'

/** A review reference only carries the id of its point; the review basket lists the name of every pending one. */
async function loadReviewNames(): Promise<Map<string, string>> {
  try {
    const basket = await learningApi.getReviewBasket()
    const items = [basket.required, basket.weak, basket.consolidate, basket.due]
      .flatMap((group): Array<{ reviewId: string | null; name: string }> => group ?? [])
    return new Map(items.flatMap((item) => (item.reviewId ? [[item.reviewId, item.name] as const] : [])))
  } catch {
    // The generic title still tells the learner to review, so a failed basket is not worth an error.
    return new Map()
  }
}

function withNames(reviews: ReviewRef[], names: Map<string, string>): ReviewRef[] {
  return reviews.map((review) => {
    const name = names.get(review.reviewId)
    return name ? { ...review, knowledgePointTitle: name } : review
  })
}

export async function nameReviews(reviews: ReviewRef[]): Promise<ReviewRef[]> {
  return reviews.length === 0 ? reviews : withNames(reviews, await loadReviewNames())
}

/** The same references, titled with the knowledge point they ask the learner to review. */
export function useNamedReviews(reviews: ReviewRef[]): ReviewRef[] {
  const key = reviews.map((review) => review.reviewId).join(',')
  const names = useApiResource(`review-names:${key}`, async () => (key ? loadReviewNames() : new Map<string, string>()))
  return names.data ? withNames(reviews, names.data) : reviews
}
