import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { ErrorPattern, ReviewBasket } from '~types/learningPath'
import { learningApi } from '../api'
import { skillLabel } from '../lib/courseMeta'
import { reviewPath } from '../lib/masteryGuide'
import { useApiResource } from '../lib/useApiResource'
import { BasketSection, TallyLink } from './BasketSection'
import { MasteryRing } from './guide/MasteryRing'
import { ApiErrorState } from './PageState'

/** The review already open on a point, required first, so a row resumes it instead of starting another. */
function openReview(basket: ReviewBasket | null, knowledgePointId: string | null) {
  if (!basket || !knowledgePointId) return null
  const required = basket.required.find((item) => item.knowledgePointId === knowledgePointId)
  if (required) return { reviewId: required.reviewId, required: true }
  const optional = [...basket.weak, ...basket.consolidate, ...basket.due]
    .find((item) => item.knowledgePointId === knowledgePointId && item.reviewId !== null)
  return optional ? { reviewId: optional.reviewId as string, required: false } : null
}

/**
 * The kinds of mistake the learner keeps making in Reading and Listening, grouped like the points in the basket: by the
 * tier of the mistake's own point. A mistake is reviewed through its point's review, which serves the trap sets.
 */
export function ErrorPatternBasket({ basket, busyId, onStart }: {
  basket: ReviewBasket | null
  busyId: string | null
  onStart: (knowledgePointId: string) => Promise<unknown>
}) {
  const patterns = useApiResource('error-patterns', () => learningApi.getErrorPatterns())
  const items = patterns.data ?? []
  const open = items.filter((item) => !item.fixed)
  const priority = open.filter((item) => item.tier === 'PRIORITY')
  const consolidate = open.filter((item) => item.tier === 'CONSOLIDATE')
  // Too few answers to grade yet (or graded firm but not yet marked fixed): still counted, still worth watching.
  const watching = open.filter((item) => item.tier !== 'PRIORITY' && item.tier !== 'CONSOLIDATE')
  const fixed = items.filter((item) => item.fixed)

  if (patterns.status === 'loading') {
    return <div aria-busy="true" aria-label="Đang tải mã lỗi" className="lp-basket__skeleton"><span className="lp-skeleton-box" /><span className="lp-skeleton-box" /></div>
  }
  if (patterns.status === 'error' && patterns.error) return <ApiErrorState error={patterns.error} onRetry={patterns.reload} />
  if (items.length === 0) {
    return (
      <section className="lp-basket__clear" role="status">
        <CheckCircle2 aria-hidden="true" size={28} />
        <h2>Chưa ghi nhận lỗi nào</h2>
        <p>Khi bạn chọn phải một đáp án bẫy trong Reading hoặc Listening, kiểu lỗi đó sẽ được ghi lại ở đây để bạn theo dõi và ôn riêng.</p>
      </section>
    )
  }

  const row = (item: ErrorPattern) => (
    <ErrorPatternRow basket={basket} busyId={busyId} item={item} key={item.errorCode} onStart={onStart} />
  )

  return (
    <>
      <nav aria-label="Các nhóm mã lỗi" className="lp-basket__tally">
        <TallyLink count={priority.length} href="#lp-errors-priority" label="Cần ưu tiên" tone="danger" />
        <TallyLink count={consolidate.length} href="#lp-errors-consolidate" label="Nên củng cố" tone="warn" />
        <TallyLink count={watching.length} href="#lp-errors-watching" label="Đang theo dõi" tone="accent" />
        <TallyLink count={fixed.length} href="#lp-errors-fixed" label="Đã khắc phục" tone="primary" />
      </nav>
      <BasketSection count={priority.length} emptyText="Không có lỗi nào cần ưu tiên." hint="Bạn vẫn hay chọn phải bẫy này: ôn ngay để không lặp lại." id="lp-errors-priority" title="Cần ưu tiên">
        {priority.map(row)}
      </BasketSection>
      <BasketSection count={consolidate.length} emptyText="Chưa có lỗi nào cần củng cố." hint="Bạn đã tránh được bẫy này nhiều hơn, ôn thêm một bộ để chắc chắn." id="lp-errors-consolidate" title="Nên củng cố">
        {consolidate.map(row)}
      </BasketSection>
      <BasketSection count={watching.length} emptyText="Không có lỗi nào đang theo dõi." hint="Đã mắc nhưng chưa đủ dữ liệu để kết luận: cần làm thêm ở ít nhất 2 ngày khác nhau." id="lp-errors-watching" title="Đang theo dõi">
        {watching.map(row)}
      </BasketSection>
      <BasketSection count={fixed.length} emptyText="Chưa có lỗi nào được khắc phục." hint="Bạn đã tránh được bẫy này ổn định." id="lp-errors-fixed" title="Đã khắc phục">
        {fixed.map(row)}
      </BasketSection>
    </>
  )
}

function ErrorPatternRow({ item, basket, busyId, onStart }: {
  item: ErrorPattern
  basket: ReviewBasket | null
  busyId: string | null
  onStart: (knowledgePointId: string) => Promise<unknown>
}) {
  const skills = item.skills.map((skill) => skillLabel(skill) ?? skill)
  const review = openReview(basket, item.parentKnowledgePointId)
  const pointId = item.parentKnowledgePointId
  const busy = pointId !== null && busyId === pointId
  const last = new Date(item.lastMadeAt).toLocaleDateString('vi-VN')

  return (
    <li className="lp-brow">
      <MasteryRing mastery={item.mastery ?? 0} skill={item.skills[0] ?? null} tier={item.tier ?? 'INSUFFICIENT'} />
      <div className="lp-brow__main">
        <p className="lp-brow__name">{item.errorName}</p>
        <p className="lp-brow__meta">
          <span className="lp-brow__code">{item.errorCode}</span>
          {skills.map((skill) => <span key={skill}>{skill}</span>)}
          <span>Mắc {item.timesMade} lần</span>
        </p>
        {item.fixHint ? <p className="lp-brow__trap">{item.fixHint}</p> : null}
      </div>
      <span className="lp-brow__due">Gần nhất {last}</span>
      {review ? (
        <Button asChild className={`lp-btn lp-brow__action${review.required ? ' lp-btn--accent' : ''}`}>
          <Link to={reviewPath(review.reviewId)}>
            {review.required ? 'Làm bài ôn' : 'Tiếp tục ôn'}
            <ArrowRight aria-hidden="true" size={15} />
          </Link>
        </Button>
      ) : item.fixed || pointId === null ? <span /> : (
        <Button
          aria-busy={busy}
          className="lp-btn lp-brow__action"
          disabled={busyId !== null}
          onClick={() => void onStart(pointId)}
          type="button"
        >
          {busy ? <Loader2 aria-hidden="true" className="lp-spin" size={15} /> : null}
          {busy ? 'Đang mở…' : 'Ôn lỗi này'}
        </Button>
      )}
    </li>
  )
}
