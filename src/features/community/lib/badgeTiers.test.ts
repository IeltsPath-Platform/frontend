import { describe, expect, it } from 'vitest'
import { badgeLook, streakTier } from './badgeTiers'

describe('badge tiers', () => {
  it('ranks counted badges by their target within the family', () => {
    expect(badgeLook('STREAK_3')).toMatchObject({ family: 'STREAK', target: 3, tier: 1, motif: 'flame' })
    expect(badgeLook('STREAK_14').tier).toBe(2)
    expect(badgeLook('STREAK_60').tier).toBe(3)
    expect(badgeLook('STREAK_200').tier).toBe(4)
    expect(badgeLook('STREAK_365').tier).toBe(5)
    expect(badgeLook('LEVEL_50')).toMatchObject({ family: 'LEVEL', tier: 5 })
  })

  it('gives one-off milestones a fixed tier and unknown codes the lowest one', () => {
    expect(badgeLook('COURSE_PASSED')).toMatchObject({ family: 'MILESTONE', tier: 3, target: null })
    expect(badgeLook('SOMETHING_NEW')).toMatchObject({ family: 'MILESTONE', tier: 1 })
  })

  it('lights the streak flame at the highest streak badge held', () => {
    expect(streakTier([])).toBe(0)
    expect(streakTier(['LEVEL_50', 'STREAK_7'])).toBe(1)
    expect(streakTier(['STREAK_3', 'STREAK_200'])).toBe(4)
  })
})
