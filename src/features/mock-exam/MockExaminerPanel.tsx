import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { toApiError } from '@/features/learning-path/api/apiError'
import { useApiResource } from '@/features/learning-path/lib/useApiResource'
import { ExaminerPickDialog } from '@/features/practice/writing/ExaminerPickDialog'
import { getMyGradingJobs, type MyGradingJob } from '@/features/practice/writing/gradingJobApi'
import { LateExaminerNotice } from '@/features/practice/writing/LateExaminerNotice'
import { askMockExaminer, cancelMockExaminer, getMockExaminer, type MockExaminerOption, type MockExaminerSkill } from './mockExamApi'

const SKILL_LABEL: Record<MockExaminerSkill, string> = { WRITING: 'Writing', SPEAKING: 'Speaking' }

const BLOCKED_TEXT = {
  NOT_GRADED: 'Chưa nhờ được: phần này không có bài làm được chấm tự động.',
  EXPIRED: 'Đã hết thời hạn nhờ giáo viên cho lượt thi này.',
  TOO_SHORT: 'Chưa nhờ được: bài viết quá ngắn.',
} as const

const taskLabel = (task: string | null) => (task === 'TASK_1' ? 'Task 1' : task === 'TASK_2' ? 'Task 2' : 'Cả phần thi')

/** Asking an examiner to grade Writing or Speaking again, and where each request stands. */
export function MockExaminerPanel({ attemptId, onResultChanged }: { attemptId: string; onResultChanged?: () => void }) {
  const overview = useApiResource(`mock-examiner:${attemptId}`, () => getMockExaminer(attemptId))
  const [choosing, setChoosing] = useState<MockExaminerOption | null>(null)
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const previous = useRef({ attemptId, statuses: new Map<string, string>() })
  const notifyResultChanged = useEffectEvent(() => onResultChanged?.())
  const pending = overview.data?.skills.some((option) => option.status === 'PENDING' || option.refundPending) ?? false

  useEffect(() => {
    if (!pending) return
    const timer = window.setInterval(overview.reload, 15_000)
    return () => window.clearInterval(timer)
  }, [pending, overview.reload])

  useEffect(() => {
    if (!overview.data) return
    const before = previous.current.attemptId === attemptId ? previous.current.statuses : new Map<string, string>()
    if (overview.data.skills.some((option) => (option.status === 'DONE' && before.get(option.skill) !== 'DONE')
      || (option.status === 'CANCELLED' && before.get(option.skill) === 'PENDING'))) notifyResultChanged()
    previous.current = { attemptId, statuses: new Map(overview.data.skills.map((option) => [option.skill, option.status])) }
  }, [attemptId, overview.data])

  if (overview.status === 'error') {
    return (
      <section className="mock-examiner">
        <p className="mock-card__note">Chưa tải được phần nhờ giáo viên chấm.</p>
        <Button onClick={overview.reload} type="button" variant="outline">Thử lại</Button>
      </section>
    )
  }
  if (!overview.data) return null
  const { premium, requestableUntil, skills } = overview.data
  const until = requestableUntil ? new Date(requestableUntil).toLocaleDateString('vi-VN') : null

  async function send(option: MockExaminerOption, examinerId: string) {
    setBusy(true)
    setError('')
    try {
      await askMockExaminer(attemptId, option.skill, examinerId)
      setChoosing(null)
      overview.reload()
    } catch (reason) {
      setError(toApiError(reason).message)
    } finally {
      setBusy(false)
    }
  }

  function close() {
    setChoosing(null)
    setError('')
    setConsent(false)
  }

  return (
    <section aria-labelledby="mock-examiner-title" className="mock-examiner">
      <h2 id="mock-examiner-title">Nhờ giáo viên chấm</h2>
      <p className="mock-card__note">
        Điểm giáo viên thay điểm chấm tự động, cao hơn hay thấp hơn, và band tổng được tính lại. Mỗi bài viết dùng 1 lượt
        chấm của gói Premium, phần Speaking dùng 1 lượt.{until ? ` Nhờ được đến ngày ${until}.` : ''}
      </p>
      <ul className="mock-list">
        {skills.map((option) => (
          <li className="mock-card" key={option.skill}>
            <h3>{SKILL_LABEL[option.skill]}</h3>
            <SkillState attemptId={attemptId} onAsk={() => { close(); setChoosing(option) }} onChanged={overview.reload} option={option} premium={premium} />
          </li>
        ))}
      </ul>
      {choosing ? (
        <ExaminerPickDialog
          busy={busy}
          consent={choosing.skill === 'SPEAKING'
            ? { label: 'Tôi đồng ý để giáo viên nghe các bản ghi âm của tôi.', checked: consent, onChange: setConsent }
            : undefined}
          credits={choosing.credits}
          error={error}
          note={`Gửi giáo viên chấm dùng ${choosing.credits} lượt chấm trong ngày của gói Premium, không trừ point.`}
          onBack={close}
          onClose={close}
          onSend={(examinerId) => void send(choosing, examinerId)}
        />
      ) : null}
    </section>
  )
}

function SkillState({ attemptId, option, premium, onAsk, onChanged }: {
  attemptId: string
  option: MockExaminerOption
  premium: boolean
  onAsk: () => void
  onChanged: () => void
}) {
  if (option.status === 'NONE' && !option.systemSent) {
    if (option.blocked) return <p className="mock-card__note">{BLOCKED_TEXT[option.blocked]}</p>
    if (!premium) return <p className="mock-card__note">Nhờ giáo viên chấm chỉ dành cho tài khoản Premium.</p>
    return <Button aria-label={`Nhờ giáo viên chấm ${SKILL_LABEL[option.skill]}`} onClick={onAsk} type="button">Nhờ giáo viên chấm · {option.credits} lượt</Button>
  }
  if (option.status === 'CANCELLED') return <p className="mock-card__note">{option.refundPending
    ? 'Yêu cầu đã hủy. Lượt chấm đang được hoàn lại, bạn không cần gửi lại yêu cầu.'
    : 'Yêu cầu đã hủy, lượt chấm được hoàn lại. Điểm chấm tự động được giữ.'}</p>
  return (
    <div className="mock-examiner__reviews">
      {option.systemSent ? <p className="mock-card__note">Hệ thống đã gửi phần này cho giáo viên, bạn không mất lượt chấm.</p> : null}
      <p className="mock-card__note" role="status">{option.status === 'DONE' ? 'Giáo viên đã chấm.' : 'Đang chờ giáo viên chấm.'}</p>
      {option.refundPending ? <p className="mock-card__note">Lượt chấm của phần đã hủy đang được hoàn lại.</p> : null}
      {option.reviews.filter((review) => review.band !== null).map((review) => (
        <p key={review.jobId}><strong>{taskLabel(review.task)}: {review.band!.toFixed(1)}</strong>{review.feedback ? ` · ${review.feedback}` : ''}</p>
      ))}
      {!option.systemSent && option.reviews.some((review) => review.overdue)
        ? <Late attemptId={attemptId} onChanged={onChanged} option={option} />
        : null}
    </div>
  )
}

/** The choices for a late examiner are the same as for any other request; only cancelling goes to the mock exam. */
function Late({ attemptId, option, onChanged }: { attemptId: string; option: MockExaminerOption; onChanged: () => void }) {
  const jobs = useApiResource(`mock-examiner-jobs:${attemptId}:${option.skill}`, () => getMyGradingJobs())
  const late = (jobs.data ?? []).filter((job: MyGradingJob) => option.reviews.some((review) => review.overdue && review.jobId === job.id))
  return (
    <>
      {late.map((job) => (
        <LateExaminerNotice
          job={job}
          key={job.id}
          onCancelRequest={() => cancelMockExaminer(attemptId, option.skill)}
          onChanged={() => { jobs.reload(); onChanged() }}
        />
      ))}
    </>
  )
}
