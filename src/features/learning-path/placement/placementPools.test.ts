import { describe, expect, it } from 'vitest'
import { easierPlacementPool } from './placementPools'

describe('easierPlacementPool', () => {
  it('offers the next easier pool when the band is below where the pool starts', () => {
    expect(easierPlacementPool('BAND_3_5', 2.5)?.pool).toBe('BAND_0_3')
    expect(easierPlacementPool('BAND_5_9', 4.5)?.pool).toBe('BAND_3_5')
  })

  it('offers nothing inside the pool, on the easiest pool or without a band', () => {
    expect(easierPlacementPool('BAND_3_5', 3)).toBeNull()
    expect(easierPlacementPool('BAND_5_9', 5)).toBeNull()
    expect(easierPlacementPool('BAND_0_3', 0.5)).toBeNull()
    expect(easierPlacementPool('BAND_3_5', null)).toBeNull()
    expect(easierPlacementPool(null, 1)).toBeNull()
  })
})
