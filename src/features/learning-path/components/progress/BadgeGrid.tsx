import { useEffect, useState, type CSSProperties } from 'react'
import { Share2 } from 'lucide-react'
import { useToast } from '@/components/toast/toastContext'
import { AutoScrollRow } from '@/components/auto-scroll-row/AutoScrollRow'
import { Button } from '@/components/ui/button'
import { communityApi } from '@/features/community/api/communityApi'
import { BadgeMedal } from '@/features/community/components/BadgeMedal'
import { badgeLook, FAMILY_ORDER, FAMILY_TITLES, TIER_NAMES, type BadgeFamily, type BadgeTier } from '@/features/community/lib/badgeTiers'
import { HttpError } from '@/lib/httpClient'
import { celebrateTier, preloadSakuga } from '@/lib/sakuga/sakugaEffects'
import type { Badge } from '~types/learningPath'
import { BadgeShowcase } from './BadgeShowcase'
import './badge-grid.css'

/** Puts an awarded badge on the community feed; the server answers 201 for a new card and 200 when it was shared before. */
function ShareBadgeButton({ code, name, tier }: { code: string; name: string; tier: BadgeTier }) {
  const { toast } = useToast()
  const [state, setState] = useState<'idle' | 'sending' | 'shared'>('idle')
  if (state === 'shared') return <p className="bdg-card__state bdg-card__shared" role="status">Đã chia sẻ</p>
  const share = async (anchor: Element | null) => {
    setState('sending')
    try {
      await communityApi.share({ type: 'BADGE', code })
      // The button gives way to "Đã chia sẻ", so the effect is anchored on the medal, which stays.
      celebrateTier(anchor, tier)
      setState('shared')
    } catch (error) {
      setState('idle')
      const message = error instanceof HttpError && error.message ? error.message : 'Không thể chia sẻ lúc này. Vui lòng thử lại sau.'
      toast({ title: 'Chưa chia sẻ được huy hiệu', description: message, tone: 'error' })
    }
  }
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="bdg-card__share"
      disabled={state === 'sending'}
      aria-label={`Chia sẻ huy hiệu ${name} lên bảng tin`}
      onClick={(event) => void share(event.currentTarget.closest('.bdg-card')?.querySelector('.bdg-medal') ?? null)}
    >
      <Share2 aria-hidden="true" /> Chia sẻ
    </Button>
  )
}

function BadgeCard({ badge, order }: { badge: Badge; order: number }) {
  const look = badgeLook(badge.code)
  const style = { '--bdg-order': order } as CSSProperties
  return (
    <li className={`bdg-card is-tier-${look.tier}${badge.awarded ? ' is-awarded' : ''}`} style={style}>
      {badge.awarded ? (
        <button
          type="button"
          className="bdg-trigger"
          aria-label={`Xem hiệu ứng huy hiệu ${badge.name}`}
          onClick={(event) => celebrateTier(event.currentTarget.querySelector('.bdg-medal'), look.tier)}
        >
          <BadgeMedal code={badge.code} size={76} />
        </button>
      ) : (
        <span className="bdg-trigger is-static"><BadgeMedal code={badge.code} size={76} locked /></span>
      )}
      <span className="bdg-card__tier">{TIER_NAMES[look.tier]}</span>
      <h4 className="bdg-card__name">{badge.name}</h4>
      <p className="bdg-card__desc">{badge.description}</p>
      {badge.awarded && badge.awardedAt ? (
        <p className="bdg-card__state">Đã nhận ngày {new Date(badge.awardedAt).toLocaleDateString('vi-VN')}</p>
      ) : badge.progress ? (
        <label className="bdg-card__meter">
          <span>{Math.min(badge.progress.current, badge.progress.target)}/{badge.progress.target}</span>
          <progress max={badge.progress.target} value={Math.min(badge.progress.current, badge.progress.target)} />
        </label>
      ) : (
        <p className="bdg-card__state">Chưa đạt</p>
      )}
      {badge.awarded ? <ShareBadgeButton code={badge.code} name={badge.name} tier={look.tier} /> : null}
      {badge.rewardPoints > 0 ? <span className="bdg-card__reward">+{badge.rewardPoints} điểm</span> : null}
    </li>
  )
}

/** Badges grouped by what they count, each group from the easiest milestone to the hardest. */
function groupBadges(badges: Badge[]): { family: BadgeFamily; items: Badge[] }[] {
  const byFamily = new Map<BadgeFamily, Badge[]>()
  for (const badge of badges) {
    const family = badgeLook(badge.code).family
    byFamily.set(family, [...(byFamily.get(family) ?? []), badge])
  }
  return FAMILY_ORDER.filter((family) => byFamily.has(family)).map((family) => ({
    family,
    items: [...byFamily.get(family)!].sort((a, b) => {
      const left = badgeLook(a.code)
      const right = badgeLook(b.code)
      return (left.target ?? left.tier) - (right.target ?? right.tier)
    }),
  }))
}

/** Badges the learner holds and the ones still to earn. A badge is awarded once and never taken back. */
export function BadgeGrid({ badges }: { badges: Badge[] }) {
  useEffect(() => preloadSakuga(), [])
  if (badges.length === 0) return <p className="lp-empty">Chưa có huy hiệu nào.</p>
  const held = badges.filter((badge) => badge.awarded)
  const perTier = ([1, 2, 3, 4, 5] as BadgeTier[]).map((tier) => ({ tier, count: held.filter((badge) => badgeLook(badge.code).tier === tier).length }))
  let order = 0
  return (
    <div className="bdg-board">
      {held.length > 0 ? <BadgeShowcase badges={badges} /> : null}
      <div className="bdg-summary">
        <p className="lp-hint" role="status">Bạn đã nhận {held.length}/{badges.length} huy hiệu.</p>
        <ul className="bdg-summary__tiers" aria-label="Số huy hiệu theo bậc">
          {perTier.map(({ tier, count }) => (
            <li key={tier} className={`bdg-chip is-tier-${tier}${count === 0 ? ' is-empty' : ''}`}>{TIER_NAMES[tier]} <b>{count}</b></li>
          ))}
        </ul>
      </div>
      {groupBadges(badges).map((group, index) => (
        <section key={group.family} className="bdg-group" aria-labelledby={`bdg-group-${group.family}`}>
          <h3 id={`bdg-group-${group.family}`} className="bdg-group__title">
            {FAMILY_TITLES[group.family]}
            <span>{group.items.filter((badge) => badge.awarded).length}/{group.items.length}</span>
          </h3>
          <AutoScrollRow label={FAMILY_TITLES[group.family]} itemWidth="clamp(168px, 42vw, 196px)" interval={3000 + index * 450} listClassName="bdg-grid">
            {group.items.map((badge) => <BadgeCard key={badge.code} badge={badge} order={order++} />)}
          </AutoScrollRow>
        </section>
      ))}
    </div>
  )
}
