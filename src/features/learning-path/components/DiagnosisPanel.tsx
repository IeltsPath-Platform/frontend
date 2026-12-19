import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Loader2, SearchCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useConfirmDialog } from '@/lib/useConfirmDialog'
import type { ReviewDetail } from '~types/learningPath'
import { learningApi, toApiError } from '../api'
import { userMessage } from '../api/apiError'
import { reviewPath } from '../lib/masteryGuide'
import { reportApiError } from '../lib/reviewGate'
import { useApiResource } from '../lib/useApiResource'
import { ApiErrorState } from './PageState'
import { PrerequisiteTrace } from './PrerequisiteTrace'

/**
 * The probes a review opened on its prerequisites. The learner answers them, or skips the rest once at least one is
 * answered; the review gives no set until the diagnosis is concluded. When the review was skipped because no unseen
 * set was left, the probes stay open as an optional check and nothing is shown once the diagnosis has concluded.
 */
export function DiagnosisPanel({ review, onChanged, rootSkipped = false }: {
  review: ReviewDetail
  onChanged: () => void
  rootSkipped?: boolean
}) {
  const sessionId = review.diagnosticSessionId ?? ''
  const diagnosis = useApiResource(`diagnostic:${sessionId}`, () => learningApi.getDiagnostic(sessionId))
  const { confirm, confirmDialog } = useConfirmDialog()
  const [skipping, setSkipping] = useState(false)
  const [skipError, setSkipError] = useState<string | null>(null)

  if (diagnosis.status === 'loading') {
    return (
      <p className="lp-hint" role="status">
        <Loader2 aria-hidden="true" className="lp-spin" size={16} /> Đang tải bài kiểm tra kiến thức nền…
      </p>
    )
  }
  if (diagnosis.status === 'error' && diagnosis.error) {
    return <ApiErrorState error={diagnosis.error} onRetry={diagnosis.reload} />
  }
  if (!diagnosis.data) return null
  const data = diagnosis.data
  if (rootSkipped && data.status !== 'PROBING') return null
  const canSkip = data.probes.some((probe) => probe.status === 'ANSWERED')
  const hasOpenProbe = data.probes.some((probe) => probe.status === 'OPEN')

  async function skip() {
    const sure = await confirm({
      title: 'Bỏ qua phần kiểm tra còn lại?',
      message: 'Các bài kiểm tra chưa làm sẽ được đóng. Hệ thống dựa vào những bài bạn đã làm để chọn kiến thức cần ôn trước.',
      confirmLabel: 'Bỏ qua',
    })
    if (!sure) return
    setSkipping(true)
    setSkipError(null)
    try {
      await learningApi.skipDiagnostic(sessionId)
      diagnosis.reload()
      onChanged()
    } catch (reason) {
      const error = toApiError(reason)
      reportApiError(error)
      setSkipError(userMessage(error))
      // A closed or concluded diagnosis changed under the learner: show the review as it is now.
      if (error.code === 'NOT_FOUND' || error.code === 'PROBE_CLOSED') onChanged()
    } finally {
      setSkipping(false)
    }
  }

  return (
    <section aria-labelledby="lp-diagnosis-title" className="lp-diagnosis">
      <h2 id="lp-diagnosis-title"><SearchCheck aria-hidden="true" size={20} />Kiểm tra kiến thức nền</h2>
      {rootSkipped ? (
        <p>
          Bài ôn này đã được bỏ qua vì chưa có bộ câu hỏi mới. Bạn vẫn có thể làm các bài kiểm tra ngắn dưới đây để tìm ra
          kiến thức nền còn hổng.
        </p>
      ) : (
        <p>
          Bạn chưa đạt bài ôn này hai lần, nên hệ thống lùi dần về những kiến thức cần biết trước để tìm chỗ hổng. Bài kiểm
          tra nào chưa đạt thì lùi thêm một bước, đạt thì dừng; bài ôn sẽ tiếp tục sau đó.
        </p>
      )}
      <PrerequisiteTrace probes={data.probes} review={review} sessionId={sessionId} />
      {hasOpenProbe ? (
        <div className="lp-diagnosis__actions">
          <Button className="lp-btn lp-btn--quiet" disabled={!canSkip || skipping} onClick={() => void skip()} type="button">
            {skipping ? <Loader2 aria-hidden="true" className="lp-spin" size={15} /> : null}
            Bỏ qua kiểm tra
          </Button>
          {canSkip ? null : <span className="lp-diagnosis__note">Làm ít nhất một bài để có thể bỏ qua.</span>}
        </div>
      ) : (
        <div className="lp-diagnosis__actions">
          <Button className="lp-btn lp-btn--accent" onClick={onChanged} type="button">Xem kết quả kiểm tra</Button>
        </div>
      )}
      {skipError ? <p className="lp-error" role="alert">{skipError}</p> : null}
      {confirmDialog}
    </section>
  )
}

/**
 * A review that waits for the reviews of the base points the diagnosis found weak. The trace stays on screen with the
 * weak points marked, so the learner sees why they are sent there first.
 */
export function WaitingPanel({ review }: { review: ReviewDetail }) {
  const waitingOn = review.waitingOnReviewIds ?? []
  const sessionId = review.diagnosticSessionId ?? ''
  const diagnosis = useApiResource(`diagnostic:${sessionId}`, async () =>
    sessionId ? learningApi.getDiagnostic(sessionId) : null)
  const gaps = diagnosis.data?.conclusion ?? []
  const probes = diagnosis.data?.probes ?? []
  const gapIds = gaps.map((point) => point.knowledgePointId)
  // The server does not say which review belongs to which point, so the button goes on the point only when one is left.
  const gapReviewId = waitingOn.length === 1 && gapIds.length === 1
    && probes.some((probe) => probe.knowledgePoint.knowledgePointId === gapIds[0]) ? waitingOn[0] : null

  return (
    <section aria-labelledby="lp-waiting-title" className="lp-diagnosis">
      <h2 id="lp-waiting-title">Cần ôn trước</h2>
      {gaps.length > 0 ? (
        <p>
          Đã tìm ra điểm yếu: <strong className="lp-diagnosis__gap">{gaps.map((point) => point.name).join(', ')}</strong>.
          Ôn xong điểm này thì bài ôn “{review.knowledgePoint.title}” sẽ mở lại.
        </p>
      ) : (
        <p>Bài ôn này đang chờ bạn ôn xong kiến thức nền. Làm các bài ôn dưới đây trước, rồi quay lại đây.</p>
      )}
      {probes.length > 0 ? (
        <PrerequisiteTrace gapIds={gapIds} gapReviewId={gapReviewId} probes={probes} review={review} sessionId={sessionId} />
      ) : null}
      {diagnosis.status === 'loading' ? (
        <p className="lp-hint" role="status">
          <Loader2 aria-hidden="true" className="lp-spin" size={16} /> Đang tải kết quả kiểm tra…
        </p>
      ) : gapReviewId ? null : (
        <ul className="lp-diagnosis__probes">
          {waitingOn.map((id, index) => (
            <li className="lp-diagnosis__probe" key={id}>
              <p className="lp-diagnosis__name">Bài ôn kiến thức nền {waitingOn.length > 1 ? index + 1 : ''}</p>
              <Button asChild className="lp-btn lp-btn--accent">
                <Link to={reviewPath(id)}>Làm bài ôn<ArrowRight aria-hidden="true" size={15} /></Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
