import { useState } from 'react'
import { CancelRequestDialog } from './CancelRequestDialog'
import { ChangeExaminerDialog } from './ChangeExaminerDialog'
import { cancelRequest, cancelRequestMessage, changeExaminer, changeExaminerMessage, formatJobMoment, keepWaiting } from './gradingJobApi'
import type { MyGradingJob } from './gradingJobApi'
import './writing-examiner.css'

/**
 * What the learner can do once the chosen examiner is late (48 hours): keep waiting for the same examiner, or ask for
 * another one, at most twice per submission and without spending another credit. When no change is left, the learner may
 * also cancel the request and take the credit back. Nothing shows while the examiner still has time. Keeping the wait is
 * kept on the server (so it holds on any device, and tells the server the learner answered: otherwise the request is
 * cancelled for them 48 hours after the late notice). {@code onChanged} runs after the examiner was replaced, the request
 * cancelled or the wait kept.
 */
export function LateExaminerNotice(props: {
  job: MyGradingJob
  examinerName?: string | null
  onChanged: () => void
  /** Cancels a request that Learning does not hold, such as one about a mock exam; defaults to Learning's route. */
  onCancelRequest?: () => Promise<unknown>
}) {
  // A new examiner means a new deadline, so what was chosen before no longer applies: start the state afresh.
  return props.job.state === 'OVERDUE' ? <LateNotice key={`${props.job.id}:${props.job.requestedAt ?? ''}`} {...props} /> : null
}

function LateNotice({ job, examinerName, onChanged, onCancelRequest }: {
  job: MyGradingJob
  examinerName?: string | null
  onChanged: () => void
  onCancelRequest?: () => Promise<unknown>
}) {
  const kept = job.keptWaiting
  const [choosing, setChoosing] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const who = examinerName ?? 'giáo viên hiện tại'
  const cancelAt = formatJobMoment(job.cancelAt)
  const reviewId = job.reviewSubmissionId ?? null

  async function cancel() {
    if (!reviewId) return
    setBusy(true)
    setError('')
    try {
      await (onCancelRequest ? onCancelRequest() : cancelRequest(reviewId))
      setCancelling(false)
      onChanged()
    } catch (cause) {
      setError(cancelRequestMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  async function keep() {
    setBusy(true)
    setError('')
    try {
      await keepWaiting(job.id)
      onChanged()
    } catch {
      setError('Chưa lưu được lựa chọn của bạn. Hãy thử lại.')
    } finally {
      setBusy(false)
    }
  }

  async function change(examinerId: string) {
    setBusy(true)
    setError('')
    try {
      await changeExaminer(job.id, examinerId)
      setChoosing(false)
      onChanged()
    } catch (cause) {
      setError(changeExaminerMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="we-late" aria-label="Giáo viên chưa chấm bài">
      <h2>Giáo viên chưa chấm xong trong 48 giờ</h2>
      {kept
        ? <p>Bạn đang tiếp tục chờ {who}. Kết quả sẽ hiện ở trang này khi giáo viên chấm xong.</p>
        : <p>Bạn có thể tiếp tục chờ {who}, hoặc đổi sang một giáo viên khác. Đổi giáo viên không mất thêm lượt chấm.</p>}
      {cancelAt && (
        <p className="ww-muted">
          Nếu bạn không đổi giáo viên, không chọn tiếp tục chờ và cũng không hủy yêu cầu, đến {cancelAt} yêu cầu sẽ tự hủy khỏi hàng đợi của giáo viên và bạn được cộng lại một lượt bù, dùng đến hết gói Premium.
        </p>
      )}
      {/* Once the learner chose to keep waiting, neither "keep waiting" nor "change teacher" is offered again. */}
      {(!kept || !job.canChoose || (job.canCancel && reviewId)) && (
        <div className="wr-actions">
          {!kept && (
            <button type="button" className="wr-secondary" disabled={busy} onClick={() => void keep()}>
              Tiếp tục chờ {who}
            </button>
          )}
          {job.canChoose
            ? !kept && <button type="button" className="wr-primary" onClick={() => setChoosing(true)}>Yêu cầu đổi giáo viên</button>
            : (
              <p className="ww-muted">
                Bạn đã dùng hết {2 - job.changesLeft} lần đổi giáo viên cho bài này.
                {job.canCancel && reviewId ? ' Nếu không muốn chờ nữa, bạn có thể hủy yêu cầu để được cộng lại một lượt bù.' : ' Hãy tiếp tục chờ.'}
              </p>
            )}
          {job.canCancel && reviewId && (
            <button type="button" className="wr-primary" onClick={() => { setError(''); setCancelling(true) }}>Hủy yêu cầu</button>
          )}
        </div>
      )}
      {!kept && job.canChoose && <p className="ww-muted">Còn {job.changesLeft} lần đổi cho bài này.</p>}
      {error && !choosing && !cancelling && <p className="adm-alert" role="alert">{error}</p>}
      {cancelling && (
        <CancelRequestDialog busy={busy} error={error} onCancel={() => void cancel()} onClose={() => { setCancelling(false); setError('') }} />
      )}
      {choosing && (
        <ChangeExaminerDialog
          currentExaminerId={job.examinerId ?? null}
          changesLeft={job.changesLeft}
          busy={busy}
          error={error}
          onChange={(examinerId) => void change(examinerId)}
          onClose={() => { setChoosing(false); setError('') }}
        />
      )}
    </section>
  )
}
