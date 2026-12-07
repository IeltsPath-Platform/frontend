import type { CSSProperties } from 'react'
import type { MasteryTier } from '~types/learningPath'
import { masteryPercentOf } from '../../lib/masteryGuide'
import { hasNoWritingData, pointTierMeta } from '../../lib/treeMeta'

/**
 * A point's mastery as a ring, tinted by its tier; the number sits in the middle and is read out in full. A Writing point
 * with no data yet shows a dash and asks for a piece of writing instead of a 0%.
 */
export function MasteryRing({ mastery, tier, skill = null }: { mastery: number; tier: MasteryTier; skill?: string | null }) {
  const noData = hasNoWritingData({ skill, tier })
  const percent = noData ? 0 : masteryPercentOf(mastery)
  const meta = pointTierMeta({ skill, tier })
  return (
    <span
      aria-label={noData ? meta.label : `Mức thành thạo ${percent}%, ${meta.label}`}
      className={`lp-ring lp-ring--${meta.chip}`}
      role="img"
      style={{ '--ring': `${percent}%` } as CSSProperties}
    >
      <b aria-hidden="true">{noData ? '–' : percent}</b>
    </span>
  )
}
