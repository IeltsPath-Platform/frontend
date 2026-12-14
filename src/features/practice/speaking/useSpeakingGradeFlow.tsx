import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { KeyActivationDialog } from '@/features/home/components/KeyActivationDialog'
import { POINT_PRODUCTS } from '@/features/home/pricingData'
import { HttpError } from '@/lib/httpClient'
import { isEntitlementUnavailable, isPremiumRequired } from '../lib/premiumErrors'
import { useToast } from '@/components/toast/toastContext'
import { PremiumUpgradeDialog } from '../components/PremiumUpgradeDialog'
import { GradeConfirmDialog, NotEnoughPointsDialog } from '../writing/WritingParts'
import type { GradeDialogCopy } from '../writing/WritingParts'
import { ExaminerPickDialog } from '../writing/ExaminerPickDialog'
import { GradeMethodDialog } from '../writing/GradeMethodDialog'
import { gradeOptions, hasActivePremium } from '../writing/gradeOptions'
import { examinerSubmitMessage } from '../writing/useExaminerSubmission'
import { useWritingWallet } from '../writing/useWritingWallet'
import type { GradingAccess } from '../writing/useWritingWallet'
import { formatDuration } from '../lib/time'
import { sendSpeakingSubmission } from './sendSpeakingSubmission'
import type { RecordingToSend, SendProgress } from './sendSpeakingSubmission'
import { SpeakingSendDialog } from './SpeakingSendDialog'
import { getSpeakingTerms } from './speakingPracticeApi'
import type { SpeakingGradingMode, SpeakingSubmission, SpeakingTerms } from './speakingPracticeApi'
import { clearSession } from './speakingSession'
import '../writing/writing-workspace.css'
import '../writing/writing-examiner.css'

export const CONSENT_LABEL = 'Tôi đồng ý gửi bản ghi giọng nói của mình tới dịch vụ nhận dạng giọng nói và mô hình AI để chấm bài.'
export const EXAMINER_CONSENT_LABEL = 'Tôi đồng ý để giáo viên tôi chọn nghe bản ghi giọng nói của mình để chấm bài.'
const AI_UNAVAILABLE = 'Chấm Speaking bằng AI hiện chưa khả dụng.'
const EXAMINER_NOTE = 'Gửi giáo viên chấm dùng 1 lượt chấm của gói Premium, không trừ point. Giáo viên có tối đa 48 giờ để chấm; bài được khóa sau khi gửi.'
const BUSY_PROGRESS = 'Đang gửi bài…'
const DISABLED = 'Chấm Speaking bằng AI hiện chưa được bật. Vui lòng thử lại sau.'

const CONFIRM_COPY: GradeDialogCopy = {
  description: 'AI chấm theo 4 tiêu chí IELTS Speaking (Fluency, Lexical, Grammar, Pronunciation) và trả về band, lỗi cần sửa và gợi ý cải thiện.',
  backLabel: 'Quay lại xem lại bài',
  note: 'Point chỉ bị trừ khi AI chấm xong. Nếu AI gặp lỗi, point không bị trừ.',
}

const PREMIUM_CONFIRM_COPY: GradeDialogCopy = { ...CONFIRM_COPY, note: 'Giữ trang này mở cho đến khi bài được nhận.' }

/** The words of the choice between a teacher and the AI, for a spoken answer. */
const METHOD_COPY = {
  description: 'Bài nói của bạn có thể được giáo viên hoặc AI chấm. Bạn chọn cách nào cũng được.',
  teacher: 'Giáo viên IELTS nghe bản ghi, chấm 4 tiêu chí (Fluency, Lexical, Grammar, Pronunciation) và nhận xét chi tiết. Giáo viên có tối đa 48 giờ để chấm.',
  ai: 'AI chấm theo 4 tiêu chí IELTS Speaking, trả band, lỗi cần sửa và gợi ý cải thiện.',
}

type Popup = 'terms' | 'method' | 'examiner' | 'confirm' | 'short' | 'sent' | null

/** What to tell the learner when sending fails. */
function failureMessage(cause: unknown): ReactNode {
  if (cause instanceof HttpError) {
    if (cause.code === 'SPEAKING_SUBMISSION_IN_PROGRESS') {
      const waiting = (cause.body as { submissionId?: string } | null)?.submissionId
      const message = 'Bạn đang có một bài Speaking chờ chấm. Hãy đợi bài đó xong trước khi gửi bài mới.'
      if (!waiting) return message
      // The other answer may be waiting on the learner (unpaid, or to be sent again), so there is a way to it.
      return <>{message} <Link to={`/practice/speaking/submissions/${encodeURIComponent(waiting)}/result`}>Mở bài đang chờ</Link></>
    }
    if (cause.isNetworkError) return 'Mất kết nối khi gửi bài. Bản ghi của bạn vẫn còn, hãy bấm gửi lại.'
    return cause.message
  }
  return cause instanceof Error ? cause.message : 'Không gửi được bài. Bản ghi của bạn vẫn còn, hãy thử lại.'
}

/**
 * What "Tiếp tục" does on the Speaking review. A free practice answer is graded by a teacher (Premium with a credit left) or
 * by the AI, and the learner chooses in a popup that says why a way is closed. A teacher goes through the pick of the
 * examiner and a consent that they will hear the recording. With the AI, a learner with enough points gets the confirm popup
 * with the cost and what will be left, one who is short gets the key activation, and a Premium learner gets the confirm
 * popup with no points on it. A lesson's practice answer (`attemptId`) has the same choice. Confirming sends the answers while the popup stays up: the
 * server opens the submission (and checks the points), each answer is converted to WAV and stored, and the submission is
 * completed. The popup then says the work was received, and going on leads to the grading. A failed send brings the confirm
 * popup back with the reason and can be repeated: it keeps the same request id, so the server continues the same
 * submission.
 */
export function useSpeakingGradeFlow({ context, packageVersionId, partSectionIds, recordings, seconds, attemptId, onSent }: {
  /** First line of the popups, such as the test and the parts. */
  context: string
  /** The practice test being answered; leave out for the answer of a lesson's practice set (`attemptId`). */
  packageVersionId?: string
  partSectionIds?: string[]
  /** The answers to send, one per question. */
  recordings: RecordingToSend[]
  seconds: number
  /** The lesson's practice attempt the answer belongs to: its grade then counts toward mastery. */
  attemptId?: string
  /** With it, the page follows the submission itself and this gets the submission id; without it, see `viewingId`. */
  onSent?: (submissionId: string) => void
}): { start: () => void; checking: boolean; dialogs: ReactNode; viewingId: string | null; retryAnswer: () => void } {
  const [popup, setPopup] = useState<Popup>(null)
  /** The submission the server took, until the learner goes on from the popup that says so. */
  const [sent, setSent] = useState<SpeakingSubmission | null>(null)
  /** Set when the learner goes on: the page then shows the result in place instead of leaving for another page. */
  const [viewingId, setViewingId] = useState<string | null>(null)
  const [premiumRequired, setPremiumRequired] = useState(false)
  const { toast } = useToast()
  const [checking, setChecking] = useState(false)
  const [activationOpen, setActivationOpen] = useState(false)
  const [access, setAccess] = useState<GradingAccess>({ balance: null, subscription: undefined })
  const [terms, setTerms] = useState<SpeakingTerms | null>(null)
  const [consent, setConsent] = useState(false)
  const [sending, setSending] = useState(false)
  const [progress, setProgress] = useState<SendProgress | null>(null)
  const [error, setError] = useState<ReactNode>('')
  /** Who grades the answer being sent; the request id belongs to one of them, so it is not reused for the other. */
  const [way, setWay] = useState<SpeakingGradingMode>('AI')
  const requestId = useRef<{ id: string; way: SpeakingGradingMode; blobs: Blob[] } | null>(null)
  const termsRequest = useRef<AbortController | null>(null)
  const wallet = useWritingWallet()
  const premium = hasActivePremium(access.subscription)

  useEffect(() => () => termsRequest.current?.abort(), [])

  function start() {
    if (checking) return
    const controller = new AbortController()
    termsRequest.current = controller
    setChecking(true)
    setTerms(null)
    setPopup('terms')
    void Promise.all([wallet.checkAccess(), getSpeakingTerms(controller.signal).catch((): null => null)]).then(([found, loaded]) => {
      if (controller.signal.aborted) return
      setAccess(found)
      setTerms(loaded)
      setConsent(false)
      setError('')
      // An answer, free or of a lesson's practice set, is graded by the AI (points) or by a teacher (Premium): the learner
      // chooses. A teacher's grade of a lesson's answer counts toward mastery as the AI's does.
      setPopup('method')
    }).finally(() => { if (!controller.signal.aborted) setChecking(false) })
  }

  function chooseAi() {
    if (!terms || terms.enabled === false) return
    setWay('AI')
    setConsent(false)
    setError('')
    const affordable = premium || access.balance === null || access.balance >= terms.pointCost
    setPopup(affordable ? 'confirm' : 'short')
  }

  function chooseExaminer() {
    setWay('EXAMINER')
    setConsent(false)
    setError('')
    setPopup('examiner')
  }

  function send(examinerId?: string) {
    const examiner = way === 'EXAMINER'
    if (sending || !terms || (!examiner && terms.enabled === false) || !consent || recordings.length === 0) return
    if (examiner && !examinerId) return
    // A request id stands for the recordings it first sent: what is already stored under it is not stored again, so an
    // answer recorded anew needs a new one.
    const blobs = recordings.map((item) => item.recording.blob)
    const kept = requestId.current
    if (!kept || kept.way !== way || kept.blobs.length !== blobs.length || kept.blobs.some((blob, index) => blob !== blobs[index])) {
      requestId.current = { id: crypto.randomUUID(), way, blobs }
    }
    setSending(true)
    setError('')
    setProgress(null)
    void sendSpeakingSubmission({
      requestId: requestId.current!.id,
      gradingMode: way,
      examinerId,
      packageVersionId,
      partSectionIds,
      attemptId,
      recordings,
      maxRecordingBytes: terms.maxRecordingBytes,
      onProgress: setProgress,
    }).then((submission) => {
      requestId.current = null
      if (packageVersionId) clearSession(packageVersionId)
      setSent(submission)
      setPopup('sent')
    }).catch((cause: unknown) => {
      if (examiner) {
        // No credit left, a full examiner and the like: the pick popup comes back with the reason, nothing is lost.
        if (isPremiumRequired(cause)) { setPremiumRequired(true); return }
        if (isEntitlementUnavailable(cause)) { toast({ title: cause.message, tone: 'error' }); return }
        setError(examinerSubmitMessage(cause))
        return
      }
      if (cause instanceof HttpError && cause.status === 402) {
        // The balance changed since it was read: show the figure the server judged by.
        void wallet.check().then((balance) => setAccess((current) => ({ ...current, balance })))
        setPopup('short')
        return
      }
      if (isPremiumRequired(cause)) {
        setPremiumRequired(true)
        return
      }
      if (isEntitlementUnavailable(cause)) {
        toast({ title: cause.message, tone: 'error' })
        return
      }
      setError(failureMessage(cause))
    }).finally(() => setSending(false))
  }

  function followGrading() {
    if (!sent) return
    setPopup(null)
    setSent(null)
    if (onSent) onSent(sent.id)
    else setViewingId(sent.id)
  }

  const progressNote = progress
    ? `Đang gửi bản ghi ${Math.min(progress.done + 1, progress.total)}/${progress.total}…` : BUSY_PROGRESS

  // What the learner may choose: a teacher needs Premium with a credit left, the AI needs the grading switched on and points
  // (none for Premium). Without the terms nothing can be sent, because the largest recording is not known.
  const methodOptions = !terms
    ? gradeOptions({ balance: null, cost: 0, subscription: undefined, teacherPending: false })
    : gradeOptions({ balance: access.balance, cost: premium ? 0 : terms.pointCost, subscription: access.subscription })
  const unreadable = 'Chưa tải được thông tin chấm bài. Hãy thử lại sau.'
  if (!terms) {
    methodOptions.teacher = { enabled: false, credits: null, reason: unreadable }
    methodOptions.ai = { ...methodOptions.ai, enabled: false, reason: unreadable }
  } else if (terms.enabled === false) {
    methodOptions.ai = { ...methodOptions.ai, enabled: false, reason: AI_UNAVAILABLE }
  }

  const dialogs = (
    <>
      {popup === 'terms' && (
        <Dialog open onOpenChange={(opened) => {
          if (!opened) { termsRequest.current?.abort(); setChecking(false); setPopup(null) }
        }}>
          <DialogContent className="ww-dialog">
            <DialogTitle className="ww-dialog-title">Chấm bài bằng AI</DialogTitle>
            <DialogDescription>{context}</DialogDescription>
            <p role={checking ? 'status' : 'alert'}>
              {checking ? 'Đang kiểm tra tài khoản…' : terms ? DISABLED : 'Chưa tải được điều khoản chấm. Hãy thử lại.'}
            </p>
            <button type="button" className="ww-secondary" disabled={checking} onClick={start}>Thử lại</button>
          </DialogContent>
        </Dialog>
      )}
      {popup === 'method' && (
        <GradeMethodDialog
          options={methodOptions}
          context={context}
          copy={METHOD_COPY}
          onClose={() => setPopup(null)}
          onTeacher={chooseExaminer}
          onAi={chooseAi}
        />
      )}
      {popup === 'examiner' && terms && !sending && (
        <ExaminerPickDialog
          busy={false}
          // The teacher's way only ever sets words here; the link to a waiting answer belongs to the AI's popup.
          error={typeof error === 'string' ? error : 'Bạn đang có một bài Speaking chờ chấm. Hãy đợi bài đó xong trước khi gửi bài mới.'}
          consent={{ label: EXAMINER_CONSENT_LABEL, checked: consent, onChange: setConsent }}
          note={EXAMINER_NOTE}
          onSend={(examinerId) => send(examinerId)}
          onBack={() => { setError(''); setPopup('method') }}
          onClose={() => { setError(''); setPopup(null) }}
        />
      )}
      {popup === 'confirm' && terms && !sending && (
        <GradeConfirmDialog
          busy={false}
          error={error}
          canGrade={recordings.length > 0 && terms.enabled !== false}
          copy={premium ? PREMIUM_CONFIRM_COPY : CONFIRM_COPY}
          free={premium}
          consent={{ label: CONSENT_LABEL, checked: consent, onChange: setConsent }}
          onGrade={() => send()}
          onClose={() => { setError(''); setPopup(null) }}
          figures={{
            cost: terms.pointCost,
            balance: access.balance ?? wallet.balance,
            context,
            benefits: ['Band từng tiêu chí và band tổng (điểm ước lượng để luyện tập)', 'Lỗi cần sửa, kèm gợi ý cải thiện', 'Bài luyện tiếp theo cho điểm yếu của bạn'],
            checks: [{ text: `${recordings.length} bản ghi · tổng ${formatDuration(seconds)}`, ok: true }],
          }}
        />
      )}
      {(((popup === 'confirm' || popup === 'examiner') && sending) || popup === 'sent') && (
        <SpeakingSendDialog context={context} progress={progressNote} sent={sent} byExaminer={way === 'EXAMINER'} onContinue={followGrading} />
      )}
      {popup === 'short' && terms && (
        <NotEnoughPointsDialog
          cost={terms.pointCost}
          balance={access.balance ?? wallet.balance}
          copy={{ backLabel: 'Quay lại xem lại bài', kept: 'các bản ghi của bạn vẫn được giữ nguyên' }}
          onClose={() => setPopup(null)}
          onActivate={() => { setPopup(null); setActivationOpen(true) }}
        />
      )}
      <KeyActivationDialog
        product={activationOpen ? POINT_PRODUCTS[0] : null}
        isLoggedIn={wallet.isLoggedIn}
        client={wallet.client}
        onClose={() => setActivationOpen(false)}
        onActivated={(result) => {
          wallet.onActivated(result)
          if (result.newBalance !== null) setAccess((current) => ({ ...current, balance: result.newBalance }))
        }}
        returnFocus={() => undefined}
      />
      <PremiumUpgradeDialog open={premiumRequired} onClose={() => setPremiumRequired(false)} />
    </>
  )

  return { start, checking, dialogs, viewingId, retryAnswer: () => setViewingId(null) }
}
