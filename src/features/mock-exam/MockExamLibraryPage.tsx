import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Crown, Loader2, Lock, Timer } from 'lucide-react'
import examCover from '@/assets/owl/hero-desk.webp'
import { SiteNavbar } from '@/components/SiteNavbar'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toApiError } from '@/features/learning-path/api/apiError'
import { LearnTrail } from '@/features/learning-path/components/LearnTrail'
import { ApiErrorState, EmptyState, PageSkeleton } from '@/features/learning-path/components/PageState'
import { useApiResource } from '@/features/learning-path/lib/useApiResource'
import { getMockAllowance, getMockExamCatalog, startMockExam, type MockAllowance, type MockExam, type MockExamCatalog } from './mockExamApi'
import '@/features/learning-path/learning-path.css'
import './mock-exam.css'
import { examQuarterLabel } from './examQuarter'
import { MockQuarterSidebar, type MockExamKind } from './MockQuarterSidebar'

/** The mock exams a learner can sit: the whole test in one go, with the rules and the cost said before it starts. */
export function MockExamLibraryPage() {
  return (
    <div className="lp-root">
      <SiteNavbar />
      <main className="mock-page">
        <LearnTrail items={[{ label: 'Thi thử IELTS' }]} />
        <header>
          <h1>Thi thử IELTS</h1>
          <p className="mock-page__lead">
            Làm một đề đủ 4 kỹ năng như thi thật trên máy: Listening, Reading, Writing rồi Speaking, mỗi kỹ năng có đồng hồ riêng.
          </p>
        </header>
        <Library />
      </main>
    </div>
  )
}

function Library() {
  const catalog = useApiResource('mock-catalog', () => getMockExamCatalog())
  if (catalog.status === 'loading') return <PageSkeleton label="Đang tải danh sách đề thi thử…" variant="list" />
  if (catalog.status === 'error' && catalog.error) return <ApiErrorState error={catalog.error} onRetry={catalog.reload} />
  if (!catalog.data) return null
  return <Exams catalog={catalog.data} />
}

/** "Còn 2/3 lượt" while a slot is free, otherwise when the next one opens. Nothing when the count could not be read. */
function allowanceText(allowance: MockAllowance) {
  if (allowance.left > 0) return `Hôm nay bạn còn ${allowance.left}/${allowance.limit} lượt thi thử trong 24 giờ.`
  const when = allowance.nextAt ? new Date(allowance.nextAt) : null
  if (!when || Number.isNaN(when.getTime())) return 'Bạn đã dùng hết lượt thi thử trong 24 giờ qua.'
  const at = when.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })
  return `Bạn đã dùng hết lượt thi thử trong 24 giờ qua. Lượt tiếp theo mở lại lúc ${at}.`
}

function Exams({ catalog }: { catalog: MockExamCatalog }) {
  const navigate = useNavigate()
  const allowance = useApiResource('mock-allowance', () => getMockAllowance())
  const [chosen, setChosen] = useState<MockExam | null>(null)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // null shows every exam; an empty string the ones without a quarter.
  const [quarter, setQuarter] = useState<string | null>(null)
  const [kind, setKind] = useState<MockExamKind>('all')
  // The same request key is kept until the start is settled, so a retry after a dropped connection never pays twice.
  const requestKey = useRef<{ exam: string; key: string } | null>(null)

  async function start(exam: MockExam) {
    if (starting) return
    if (requestKey.current?.exam !== exam.packageVersionId) {
      requestKey.current = { exam: exam.packageVersionId, key: crypto.randomUUID() }
    }
    setStarting(true)
    setError(null)
    try {
      const started = await startMockExam(exam.packageVersionId, requestKey.current.key)
      requestKey.current = null
      void navigate(`/mock-exams/attempts/${started.attemptId}`)
    } catch (reason) {
      const failure = toApiError(reason)
      // A refusal is final: the next try is a new request. A network or server fault keeps the key.
      if (failure.status >= 400 && failure.status < 500) requestKey.current = null
      setError(failure.message)
      setStarting(false)
    }
  }

  if (catalog.exams.length === 0) {
    return <EmptyState title="Chưa có đề thi thử" description="Các đề thi thử sẽ xuất hiện ở đây khi được xuất bản." />
  }

  const examQuarters = catalog.exams.map((exam) => exam.examQuarter ?? '')
  const filterable = examQuarters.some(Boolean) || catalog.exams.some((exam) => exam.premiumOnly)
  const shown = catalog.exams.filter((exam) => (quarter === null || (exam.examQuarter ?? '') === quarter)
    && (kind === 'all' || exam.premiumOnly === (kind === 'premium')))

  return (
    <>
      <ul className="mock-rules" aria-label="Quy định thi thử">
        <li>Đồng hồ chạy theo máy chủ: tải lại trang hay mất mạng cũng không làm đồng hồ dừng.</li>
        <li>Mỗi kỹ năng có thời gian riêng. Hết giờ hoặc khi bạn bấm nộp, kỹ năng đó khóa và bạn không quay lại được.</li>
        <li>Writing và Speaking được chấm tự động sau khi nộp; kết quả đủ 4 kỹ năng hiện trên trang kết quả.</li>
        <li>Nếu hệ thống không chấm tự động được, bài được chuyển cho giáo viên chấm và phí không hoàn. Phí chỉ hoàn khi bài không thể chấm được (ví dụ mất bản ghi âm).</li>
      </ul>
      <p className="mock-fee">
        <Timer aria-hidden="true" size={18} />
        {catalog.premium ? 'Tài khoản Premium: thi thử miễn phí, tối đa 3 lượt trong 24 giờ.' : `Mỗi lượt thi thử tốn ${catalog.pointCost} điểm, tối đa 1 lượt trong 24 giờ.`}
      </p>
      {allowance.data ? <p className="mock-allowance">{allowanceText(allowance.data)}</p> : null}
      <div className={filterable ? 'mock-browse' : undefined}>
        {filterable ? (
          <MockQuarterSidebar
            examQuarters={examQuarters} kind={kind} onSelect={setQuarter} onSelectKind={setKind}
            premiumFlags={catalog.exams.map((exam) => exam.premiumOnly)} selected={quarter}
          />
        ) : null}
        {shown.length === 0 ? <EmptyState title="Chưa có đề phù hợp" description="Thử chọn quý hoặc loại đề khác." /> : null}
        <ul className="mock-grid">
          {shown.map((exam) => {
            const locked = exam.premiumOnly && !catalog.premium
            return (
              <li className="mock-tile" key={exam.packageId}>
                <div className="mock-tile__cover">
                  <img alt="" loading="lazy" src={examCover} />
                  {exam.premiumOnly ? <span className="mock-card__tag"><Crown aria-hidden="true" size={12} /> Premium</span> : null}
                </div>
                <h2>{exam.title}</h2>
                {exam.examQuarter ? <span className="mock-tile__quarter">{examQuarterLabel(exam.examQuarter)}</span> : null}
                <p className="mock-card__note">
                  {locked ? 'Đề này chỉ dành cho tài khoản Premium.' : '4 kỹ năng · khoảng 2 giờ 45 phút'}
                </p>
                {locked
                  ? <Button aria-label="Cần Premium" disabled type="button" variant="outline"><Lock aria-hidden="true" size={15} />Cần Premium</Button>
                  : <Button disabled={starting} onClick={() => { setError(null); setChosen(exam) }} type="button">Bắt đầu</Button>}
              </li>
            )
          })}
        </ul>
      </div>

      <Dialog onOpenChange={(open) => { if (!open && !starting) setChosen(null) }} open={chosen !== null}>
        <DialogContent className="lp-tokens">
          <DialogHeader>
            <DialogTitle>Bắt đầu thi thử?</DialogTitle>
            <DialogDescription>
              Đồng hồ bắt đầu chạy ngay khi bạn vào bài và không dừng lại.
              {catalog.premium ? '' : ` Bạn sẽ bị trừ ${catalog.pointCost} điểm.`}
            </DialogDescription>
          </DialogHeader>
          {error ? <p className="mock-error" role="alert">{error}</p> : null}
          <div className="pl-confirm__actions">
            <Button disabled={starting} onClick={() => setChosen(null)} type="button" variant="outline">Để sau</Button>
            <Button disabled={starting} onClick={() => { if (chosen) void start(chosen) }} type="button">
              {starting ? <Loader2 aria-hidden="true" className="lp-spin" /> : null}Vào thi
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
