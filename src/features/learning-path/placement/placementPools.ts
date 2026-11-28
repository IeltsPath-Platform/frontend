import type { PlacementPool } from '~types/learningPath'

export const PLACEMENT_POOLS: readonly { pool: PlacementPool; label: string; ceiling: number; description: string }[] = [
  { pool: 'BAND_0_3', label: 'Band 0–3', ceiling: 3, description: 'Dành cho người mới bắt đầu hoặc đang xây nền tảng.' },
  { pool: 'BAND_3_5', label: 'Band 3–5', ceiling: 5, description: 'Dành cho người đã có nền tảng cơ bản.' },
  { pool: 'BAND_5_9', label: 'Band 5–9', ceiling: 9, description: 'Dành cho người đã quen với các dạng bài IELTS.' },
]

export function placementPoolLabel(pool: PlacementPool | null) {
  return PLACEMENT_POOLS.find((item) => item.pool === pool)?.label ?? 'Chưa xác định'
}

export function placementPoolCeiling(pool: PlacementPool | null) {
  return PLACEMENT_POOLS.find((item) => item.pool === pool)?.ceiling ?? null
}

/**
 * The next easier pool when the overall band is below where this pool starts (the easier pool's ceiling): a harder
 * exam has few easy questions, so it measures a weak learner less precisely. Null for the easiest pool.
 */
export function easierPlacementPool(pool: PlacementPool | null, overallBand: number | null) {
  const index = PLACEMENT_POOLS.findIndex((item) => item.pool === pool)
  if (index <= 0 || overallBand === null) return null
  const easier = PLACEMENT_POOLS[index - 1]
  return overallBand < easier.ceiling ? easier : null
}
