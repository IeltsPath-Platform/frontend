import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Loader2, ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { BasketOptionalItem, BasketReason, BasketRequiredItem } from '~types/learningPath'
import { learningApi } from '../api'
import { BasketSection, TallyLink } from '../components/BasketSection'
import { ErrorPatternBasket } from '../components/ErrorPatternBasket'
import { MasteryRing } from '../components/guide/MasteryRing'
import { LearnTrail } from '../components/LearnTrail'
import { ApiErrorState } from '../components/PageState'
import { skillLabel } from '../lib/courseMeta'
import { dueLabel, reviewPath } from '../lib/masteryGuide'
import { pointTierMeta } from '../lib/treeMeta'
import { useApiResource } from '../lib/useApiResource'
import { useStartBasketReview } from '../lib/useStartBasketReview'

/** Reviews the learner owes first, then the points worth reviewing now: weak ones, and ones whose review is due. */
export function ReviewBasketPage() {
  const basket = useApiResource('review-basket', () => learningApi.getReviewBasket())
  const { busyId, start } = useStartBasketReview()
  // The due labels are counted from the moment the page opened, so they do not shift while the learner reads.
  const [now] = useState(() => new Date())
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'errors' ? 'errors' : 'points'

  const data = basket.data
  const total = data ? data.required.length + data.consolidate.length + data.due.length + data.weak.length : 0

  return (
    <div className="lp-page lp-basket">
      <LearnTrail items={[{ label: 'Khóa học', to: '/learn' }, { label: 'Giỏ ôn tập' }]} />

      <header className="lp-basket__head">
        <p className="lp-eyebrow">Ôn tập</p>
        <h1>Giỏ ôn tập</h1>
        <p className="lp-basket__lead">
          Những điểm kiến thức nên nhắc lại ngay bây giờ. Bài ôn bắt buộc đứng đầu vì nó mở khóa bài học tiếp theo; phần
          còn lại là tùy bạn. Tab Mã lỗi cho biết bạn hay mắc bẫy nào và ôn riêng từng lỗi.
        </p>
      </header>

      <Tabs onValueChange={(value) => setParams(value === 'errors' ? { tab: 'errors' } : {}, { replace: true })} value={tab}>
        <TabsList aria-label="Nội dung giỏ ôn" className="lp-basket__tabs">
          <TabsTrigger value="points">Điểm kiến thức</TabsTrigger>
              <TabsTrigger value="errors">Mã lỗi</TabsTrigger>
            </TabsList>
            <TabsContent className="lp-basket__panel" value="points">
          {data && total > 0 ? (
            <nav aria-label="Các nhóm trong giỏ ôn" className="lp-basket__tally">
              <TallyLink count={data.required.length} href="#lp-basket-required" label="Bắt buộc" tone="danger" />
              <TallyLink count={data.weak.length} href="#lp-basket-weak" label="Cần ưu tiên" tone="warn" />
              <TallyLink count={data.consolidate.length} href="#lp-basket-consolidate" label="Nên củng cố" tone="accent" />
              <TallyLink count={data.due.length} href="#lp-basket-due" label="Đến hạn ôn" tone="primary" />
            </nav>
          ) : null}

          {basket.status === 'loading' ? <BasketSkeleton /> : null}
          {basket.status === 'error' && basket.error ? <ApiErrorState error={basket.error} onRetry={basket.reload} /> : null}

          {data && total === 0 ? (
            <section className="lp-basket__clear" role="status">
              <CheckCircle2 aria-hidden="true" size={28} />
              <h2>Giỏ ôn đang trống</h2>
              <p>Chưa có điểm nào cần củng cố hay đến hạn ôn. Làm thêm bài học và luyện tập, hệ thống sẽ cập nhật ở đây.</p>
              <Button asChild className="lp-btn"><Link to="/learn">Về lộ trình</Link></Button>
            </section>
          ) : null}

          {data && total > 0 ? (
            <>
              <BasketSection
                count={data.required.length}
                emptyText="Không có bài ôn bắt buộc nào. Bạn đang đi đúng nhịp."
                hint="Hoàn thành các bài này để mở lại những bài học đang bị khóa."
                id="lp-basket-required"
                title="Bắt buộc"
              >
                {data.required.map((item) => <RequiredRow item={item} key={item.reviewId} />)}
              </BasketSection>

              {data.weak.length > 0 ? (
                <BasketSection
                  count={data.weak.length}
                  emptyText=""
                  hint="Điểm còn yếu: hệ thống đã gợi ý sẵn một bài ôn cho bạn, làm khi bạn sẵn sàng."
                  id="lp-basket-weak"
                  title="Cần ưu tiên"
                >
                  {data.weak.map((item) => (
                    <OptionalRow busyId={busyId} groupTier="PRIORITY" item={item} key={item.knowledgePointId} now={now} onStart={start} />
                  ))}
                </BasketSection>
              ) : null}

              <BasketSection
                count={data.consolidate.length}
                emptyText="Chưa có điểm nào cần củng cố thêm."
                hint="Điểm bạn đang làm dở dang: luyện thêm một bộ sẽ chắc hơn."
                id="lp-basket-consolidate"
                title="Nên củng cố"
              >
                {data.consolidate.map((item) => (
                  <OptionalRow busyId={busyId} item={item} key={item.knowledgePointId} now={now} onStart={start} />
                ))}
              </BasketSection>

              <BasketSection
                count={data.due.length}
                emptyText="Chưa có điểm nào đến hạn ôn."
                hint="Đã đến lúc nhắc lại để bạn không quên."
                id="lp-basket-due"
                title="Đến hạn ôn"
              >
                {data.due.map((item) => (
                  <OptionalRow busyId={busyId} item={item} key={item.knowledgePointId} now={now} onStart={start} />
                ))}
              </BasketSection>
            </>
          ) : null}
        </TabsContent>
        <TabsContent className="lp-basket__panel" value="errors">
          <ErrorPatternBasket basket={data ?? null} busyId={busyId} onStart={start} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function RequiredRow({ item }: { item: BasketRequiredItem }) {
  const skill = skillLabel(item.skill)
  // The review is required because the gap is already found, so "not enough data" beside it would read as a contradiction.
  const tier = item.tier !== null && item.tier !== 'INSUFFICIENT' && item.mastery !== null ? pointTierMeta(item) : null
  return (
    <li className="lp-brow lp-brow--required">
      {item.tier !== null && item.mastery !== null
        ? <MasteryRing mastery={item.mastery} skill={item.skill} tier={item.tier} />
        : <span aria-hidden="true" className="lp-brow__badge"><ShieldAlert size={22} /></span>}
      <div className="lp-brow__main">
        <p className="lp-brow__name">{item.name}</p>
        <p className="lp-brow__meta">
          <span className="lp-brow__code">{item.code}</span>
          {skill ? <span>{skill}</span> : null}
          {tier ? <span className={`lp-chip lp-chip--${tier.chip}`}>{tier.label}</span> : null}
        </p>
      </div>
      <span className="lp-brow__due is-urgent">Cần làm trước</span>
      <Button asChild className="lp-btn lp-btn--accent lp-brow__action">
        <Link to={reviewPath(item.reviewId)}>
          Làm bài ôn
          <ArrowRight aria-hidden="true" size={15} />
        </Link>
      </Button>
    </li>
  )
}

/** Why a point is in the basket, when the tier alone does not say it: a weak point's reason is its tier, so it gets no chip. */
function reasonLabel(reason: BasketReason): string | null {
  switch (reason) {
    case 'UNBLOCKED':
      return 'Bài ôn chưa đạt'
    case 'DECAYED':
      return 'Lâu chưa ôn'
    default:
      return null
  }
}

function OptionalRow({ item, now, busyId, onStart, groupTier }: {
  item: BasketOptionalItem
  /** The tier the section's title already names: its chip would only repeat the heading. */
  groupTier?: BasketOptionalItem['tier']
  now: Date
  busyId: string | null
  onStart: (knowledgePointId: string) => Promise<unknown>
}) {
  const tier = pointTierMeta(item)
  const skill = skillLabel(item.skill)
  const due = dueLabel(item.dueAt, now)
  const busy = busyId === item.knowledgePointId
  const resumable = item.reviewId !== null
  const reason = reasonLabel(item.reason)

  return (
    <li className="lp-brow">
      <MasteryRing mastery={item.mastery} skill={item.skill} tier={item.tier} />
      <div className="lp-brow__main">
        <p className="lp-brow__name">{item.name}</p>
        <p className="lp-brow__meta">
          <span className="lp-brow__code">{item.code}</span>
          {skill ? <span>{skill}</span> : null}
          {item.tier === groupTier ? null : <span className={`lp-chip lp-chip--${tier.chip}`}>{tier.label}</span>}
          {reason ? <span className="lp-chip lp-chip--accent">{reason}</span> : null}
        </p>
        {item.errorTrap ? <p className="lp-brow__trap">Lỗi hay gặp: {item.errorTrap.name}</p> : null}
      </div>
      {due ? <span className={`lp-brow__due${due.urgent ? ' is-urgent' : ''}`}>{due.text}</span> : <span />}
      {resumable ? (
        <Button asChild className="lp-btn lp-brow__action">
          <Link to={reviewPath(item.reviewId as string)}>
            Tiếp tục ôn
            <ArrowRight aria-hidden="true" size={15} />
          </Link>
        </Button>
      ) : (
        <div className="lp-brow__action-wrap">
          <Button
            aria-busy={busy}
            className="lp-btn lp-brow__action"
            disabled={!item.hasUnrevealedSet || busyId !== null}
            onClick={() => void onStart(item.knowledgePointId)}
            type="button"
          >
            {busy ? <Loader2 aria-hidden="true" className="lp-spin" size={15} /> : null}
            {busy ? 'Đang mở…' : 'Bắt đầu ôn'}
          </Button>
          {item.hasUnrevealedSet ? null : <span className="lp-brow__note">Chưa có bộ đề mới</span>}
        </div>
      )}
    </li>
  )
}

function BasketSkeleton() {
  return (
    <div aria-busy="true" aria-label="Đang tải giỏ ôn tập" className="lp-basket__skeleton">
      <span className="lp-skeleton-box" />
      <span className="lp-skeleton-box" />
      <span className="lp-skeleton-box" />
    </div>
  )
}
