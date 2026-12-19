import { Link } from 'react-router-dom'
import { ArrowRight, Check, CornerDownRight, Flag, Minus, Search, TriangleAlert, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { DiagnosticProbeSummary, ReviewDetail } from '~types/learningPath'
import { diagnosticProbePath, reviewPath } from '../lib/masteryGuide'

type Outcome = 'open' | 'passed' | 'failed' | 'unknown'

const OUTCOME_ICON = { open: Search, passed: Check, failed: X, unknown: Minus }

function outcomeOf(probe: DiagnosticProbeSummary): Outcome {
  if (probe.status === 'OPEN') return 'open'
  if (probe.status !== 'ANSWERED') return 'unknown'
  return probe.result === 'PASSED' ? 'passed' : 'failed'
}

function statusText(probe: DiagnosticProbeSummary): string {
  switch (probe.status) {
    case 'OPEN':
      return 'Chưa làm'
    case 'NO_SET':
      return 'Chưa có câu hỏi cho điểm này'
    case 'SKIPPED':
      return 'Đã bỏ qua'
    case 'ANSWERED': {
      const score = probe.total === null ? '' : ` (${probe.correct ?? 0}/${probe.total} câu)`
      return `${probe.result === 'PASSED' ? 'Đạt' : 'Chưa đạt'}${score}`
    }
  }
}

/**
 * The way back from the point under review to its prerequisites: each probe hangs under the point it is a prerequisite
 * of, so the learner sees where the trace started, how far it went and why. `gapIds` are the weak points a concluded
 * diagnosis found; `gapReviewId` is the review of that point, given only when there is a single one.
 */
export function PrerequisiteTrace({ review, sessionId, probes, gapIds = [], gapReviewId = null }: {
  review: ReviewDetail
  sessionId: string
  probes: DiagnosticProbeSummary[]
  gapIds?: string[]
  gapReviewId?: string | null
}) {
  const parentOf = (probe: DiagnosticProbeSummary) => probes.find((other) =>
    other.knowledgePoint.knowledgePointId === probe.parentKnowledgePointId && other.depth < probe.depth) ?? null

  /** `parent` is null for the point under review, which also takes a probe whose own parent is not listed. */
  function branch(parent: DiagnosticProbeSummary | null) {
    const children = probes.filter((probe) => parentOf(probe) === parent)
    if (children.length === 0) return null
    const parentName = parent ? parent.knowledgePoint.name : review.knowledgePoint.title
    return (
      <ol className="lp-trace__branch">
        {children.map((probe) => {
          const outcome = outcomeOf(probe)
          const isGap = gapIds.includes(probe.knowledgePoint.knowledgePointId)
          const Icon = isGap ? TriangleAlert : OUTCOME_ICON[outcome]
          const goesFurther = probes.some((other) => parentOf(other) === probe)
          return (
            <li className="lp-trace__step" key={probe.probeId}>
              <div className={`lp-trace__node is-${outcome}${isGap ? ' is-gap' : ''}`}>
                <span aria-hidden="true" className="lp-trace__mark"><Icon size={16} /></span>
                <div className="lp-trace__body">
                  <p className="lp-trace__from">
                    <CornerDownRight aria-hidden="true" size={14} />
                    <span>Lùi {probe.depth} bước · cần biết trước “{parentName}”</span>
                  </p>
                  <p className="lp-diagnosis__name">
                    {probe.knowledgePoint.name}{' '}
                    {isGap ? <span className="lp-trace__gap">Điểm yếu cần ôn trước</span> : null}
                  </p>
                  <p className="lp-diagnosis__meta">
                    <span className="lp-brow__code">{probe.knowledgePoint.code}</span>
                    <span className="lp-trace__status">{statusText(probe)}</span>
                    {outcome === 'failed' && goesFurther && !isGap ? <span>Lùi tiếp một bước</span> : null}
                    {outcome === 'passed' ? <span>Nền này vững, dừng ở đây</span> : null}
                  </p>
                </div>
                {outcome === 'open' ? (
                  <Button asChild className="lp-btn lp-btn--accent">
                    <Link to={diagnosticProbePath(review.reviewId, sessionId, probe.probeId)}>
                      Làm bài<ArrowRight aria-hidden="true" size={15} />
                    </Link>
                  </Button>
                ) : null}
                {isGap && gapReviewId ? (
                  <Button asChild className="lp-btn lp-btn--accent">
                    <Link to={reviewPath(gapReviewId)}>Làm bài ôn<ArrowRight aria-hidden="true" size={15} /></Link>
                  </Button>
                ) : null}
              </div>
              {branch(probe)}
            </li>
          )
        })}
      </ol>
    )
  }

  return (
    <div className="lp-trace">
      <div className="lp-trace__node is-root">
        <span aria-hidden="true" className="lp-trace__mark"><Flag size={16} /></span>
        <div className="lp-trace__body">
          <p className="lp-trace__from">Bắt đầu từ đây · điểm bạn đang ôn</p>
          <p className="lp-diagnosis__name">{review.knowledgePoint.title}</p>
          {review.failedSets > 0 ? (
            <p className="lp-diagnosis__meta"><span className="lp-trace__status">Chưa đạt {review.failedSets} bộ</span></p>
          ) : null}
        </div>
      </div>
      {branch(null)}
    </div>
  )
}
