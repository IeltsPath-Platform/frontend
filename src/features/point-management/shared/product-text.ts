import type { Product } from '../data/types'

/** What one key of this product gives the student, without a leading verb: "100 AI Points". */
export function productGrant(product: Product): string {
  if (product.kind === 'POINTS') return `${product.points ?? 0} AI Points`
  return `${product.premiumDays ?? 0} ngày Premium + ${product.humanGradingCredits ?? 0} lượt chấm bài với giáo viên mỗi ngày`
}
