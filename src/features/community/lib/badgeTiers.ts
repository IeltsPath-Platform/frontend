import type { CommunityIconName } from '../components/CommunityIcon'

/**
 * How a badge looks: its family (what it counts), the number it asks for, and its tier from 1 (bronze) to 5 (legend).
 * The server sends only the badge code; the look is decided here so a new milestone in a known family (STREAK_500)
 * already gets the right art without a client release.
 */
export type BadgeFamily = 'STREAK' | 'KP_MAINTAIN' | 'LEVEL' | 'QUESTS' | 'MILESTONE'
export type BadgeTier = 1 | 2 | 3 | 4 | 5

export interface BadgeLook {
  family: BadgeFamily
  /** The count the badge asks for, or null for a one-off milestone. */
  target: number | null
  tier: BadgeTier
  motif: CommunityIconName
}

export const TIER_NAMES: Record<BadgeTier, string> = { 1: 'Đồng', 2: 'Bạc', 3: 'Vàng', 4: 'Bạch kim', 5: 'Huyền thoại' }

export const FAMILY_TITLES: Record<BadgeFamily, string> = {
  STREAK: 'Chuỗi ngày học',
  KP_MAINTAIN: 'Kiến thức vững',
  LEVEL: 'Cấp độ',
  QUESTS: 'Nhiệm vụ ngày',
  MILESTONE: 'Cột mốc',
}

/** Display order of the families on the achievements page. */
export const FAMILY_ORDER: BadgeFamily[] = ['STREAK', 'LEVEL', 'KP_MAINTAIN', 'QUESTS', 'MILESTONE']

/** The smallest target of each tier, per counted family: a 30-day streak is silver, a 365-day streak a legend. */
const TIER_FROM: Record<Exclude<BadgeFamily, 'MILESTONE'>, number[]> = {
  STREAK: [3, 14, 60, 200, 365],
  KP_MAINTAIN: [5, 25, 50, 100, 200],
  LEVEL: [5, 10, 20, 30, 50],
  QUESTS: [10, 30, 100, 300],
}

const MOTIF: Record<BadgeFamily, CommunityIconName> = {
  STREAK: 'flame',
  KP_MAINTAIN: 'target',
  LEVEL: 'star',
  QUESTS: 'check',
  MILESTONE: 'trophy',
}

const MILESTONES: Record<string, { tier: BadgeTier; motif: CommunityIconName }> = {
  FIRST_TOPIC_TEST: { tier: 1, motif: 'paper' },
  COURSE_PASSED: { tier: 3, motif: 'cap' },
}

/** Every streak milestone, in order; the streak panel uses them to name the next one. */
export const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100, 200, 365]

const COUNTED = /^(STREAK|KP_MAINTAIN|LEVEL|QUESTS)_(\d+)$/

export function badgeLook(code: string): BadgeLook {
  const counted = COUNTED.exec(code)
  if (counted) {
    const family = counted[1] as Exclude<BadgeFamily, 'MILESTONE'>
    const target = Number(counted[2])
    const reached = TIER_FROM[family].filter((from) => target >= from).length
    return { family, target, tier: Math.min(5, Math.max(1, reached)) as BadgeTier, motif: MOTIF[family] }
  }
  const milestone = MILESTONES[code]
  return { family: 'MILESTONE', target: null, tier: milestone?.tier ?? 1, motif: milestone?.motif ?? MOTIF.MILESTONE }
}

/** Tier of the longest streak badge held, or 0 when the learner holds none; the streak panel dresses up by it. */
export function streakTier(heldCodes: readonly string[]): 0 | BadgeTier {
  let best: 0 | BadgeTier = 0
  for (const code of heldCodes) {
    const look = badgeLook(code)
    if (look.family === 'STREAK' && look.tier > best) best = look.tier
  }
  return best
}
