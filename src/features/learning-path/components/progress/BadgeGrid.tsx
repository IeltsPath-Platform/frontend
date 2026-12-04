import { useState } from 'react'
import { Award, Lock, Share2 } from 'lucide-react'
import { useToast } from '@/components/toast/toastContext'
import { Button } from '@/components/ui/button'
import { communityApi } from '@/features/community/api/communityApi'
import { HttpError } from '@/lib/httpClient'
import { celebrate } from '@/lib/sakuga/sakugaEffects'
import type { Badge } from '~types/learningPath'

/** Puts an awarded badge on the community feed; the server answers 201 for a new card and 200 when it was shared before. */
function ShareBadgeButton({ code, name }: { code: string; name: string }) {
  const { toast } = useToast()
  const [state, setState] = useState<'idle' | 'sending' | 'shared'>('idle')
  if (state === 'shared') return <p className="lp-badge__state lp-badge__shared" role="status">Đã chia sẻ</p>
  const share = async (anchor: Element | null) => {
    setState('sending')
    try {
      await communityApi.share({ type: 'BADGE', code })
      // The button gives way to "Đã chia sẻ", so the effect is anchored on the badge card that stays.
      celebrate(anchor, 'SHARE')
      setState('shared')
    } catch (error) {
      setState('idle')
      const message = error instanceof HttpError && error.message ? error.message : 'Không thể chia sẻ lúc này. Vui lòng thử lại sau.'
      toast({ title: 'Chưa chia sẻ được huy hiệu', description: message, tone: 'error' })
    }
  }
  return (
    <Button type="button" variant="outline" size="sm" className="lp-badge__share" disabled={state === 'sending'} aria-label={`Chia sẻ huy hiệu ${name} lên bảng tin`} onClick={(event) => void share(event.currentTarget.parentElement)}>
      <Share2 aria-hidden="true" /> Chia sẻ lên bảng tin
    </Button>
  )
}

/** Badges the learner holds and the ones still to earn. A badge is awarded once and never taken back. */
export function BadgeGrid({ badges }: { badges: Badge[] }) {
  if (badges.length === 0) return <p className="lp-empty">Chưa có huy hiệu nào.</p>
  const held = badges.filter((badge) => badge.awarded).length
  return (
    <>
      <p className="lp-hint" role="status">Bạn đã nhận {held}/{badges.length} huy hiệu.</p>
      <ul className="lp-badges">
        {badges.map((badge) => (
          <li className={`lp-badge${badge.awarded ? ' is-awarded' : ''}`} key={badge.code}>
            <span aria-hidden="true" className="lp-badge__icon">
              {badge.awarded ? <Award size={22} /> : <Lock size={20} />}
            </span>
            <div className="lp-badge__body">
              <h3 className="lp-badge__name">{badge.name}</h3>
              <p className="lp-badge__desc">{badge.description}</p>
              {badge.awarded && badge.awardedAt ? (
                <p className="lp-badge__state">Đã nhận ngày {new Date(badge.awardedAt).toLocaleDateString('vi-VN')}</p>
              ) : badge.progress ? (
                <label className="lp-badge__meter">
                  <span>{Math.min(badge.progress.current, badge.progress.target)}/{badge.progress.target}</span>
                  <progress max={badge.progress.target} value={Math.min(badge.progress.current, badge.progress.target)} />
                </label>
              ) : (
                <p className="lp-badge__state">Chưa đạt</p>
              )}
              {badge.awarded ? <ShareBadgeButton code={badge.code} name={badge.name} /> : null}
            </div>
            {badge.rewardPoints > 0 ? <span className="lp-badge__reward">+{badge.rewardPoints} điểm</span> : null}
          </li>
        ))}
      </ul>
    </>
  )
}
