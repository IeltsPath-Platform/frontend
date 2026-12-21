import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { SiteNavbar } from '@/components/SiteNavbar'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { accessApi } from '@/features/auth/api/accessApi'
import { reloadSessionPoints } from '@/features/auth/authSession'
import { toApiError } from '@/features/learning-path/api/apiError'
import { LearnTrail } from '@/features/learning-path/components/LearnTrail'
import { ApiErrorState, EmptyState, PageSkeleton } from '@/features/learning-path/components/PageState'
import { useApiResource } from '@/features/learning-path/lib/useApiResource'
import {
  POINT_HISTORY_PAGE_SIZE, pointEntryLabel, pointEntryNote, pointHistoryApi, pointTypeOptions,
  type PointDirection, type PointEntry, type PointHistoryFilter,
} from './pointHistoryApi'
import '@/features/learning-path/learning-path.css'
import '@/features/practice/writing/writing-result.css'
import '@/features/practice/writing/writing-examiner.css'
import '@/features/practice/history/submission-history.css'
import './point-history.css'

const number = new Intl.NumberFormat('vi-VN')
const time = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' })

const DIRECTIONS: ReadonlyArray<{ key: PointDirection; label: string }> = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'IN', label: 'Cộng vào' },
  { key: 'OUT', label: 'Trừ đi' },
]
const NO_FILTER: PointHistoryFilter = { direction: 'ALL', type: 'ALL' }

function Entry({ entry }: { entry: PointEntry }) {
  const note = pointEntryNote(entry)
  const gained = entry.delta > 0
  return (
    <li className="ph-row">
      <div className="ph-what">
        <strong>{pointEntryLabel(entry)}</strong>
        {note ? <span>{note}</span> : null}
        <time dateTime={entry.createdAt}>{time.format(new Date(entry.createdAt))}</time>
      </div>
      <div className="ph-amount">
        <strong className={gained ? 'is-gain' : 'is-spend'}>{gained ? '+' : '−'}{number.format(Math.abs(entry.delta))}</strong>
        <span>Còn {number.format(entry.balanceAfter)}</span>
      </div>
    </li>
  )
}

function Balance() {
  const wallet = useApiResource('points:balance', () => accessApi.getMyPoints())
  // The header shows the balance read at sign-in; opening the history brings it in line with the one shown here.
  useEffect(() => { void reloadSessionPoints() }, [])
  if (!wallet.data) return null
  return <p className="ph-balance">Số dư hiện tại <strong>{number.format(wallet.data.balance)} point</strong></p>
}

function Filters({ filter, onChange }: { filter: PointHistoryFilter; onChange: (filter: PointHistoryFilter) => void }) {
  function pickDirection(direction: PointDirection) {
    // A kind that cannot move the balance that way would only ever show an empty list, so it is dropped.
    const keeps = pointTypeOptions(direction).some((option) => option.value === filter.type)
    onChange({ direction, type: keeps ? filter.type : 'ALL' })
  }

  return (
    <div className="ph-filters">
      <div className="ph-directions" role="group" aria-label="Lọc theo chiều biến động">
        {DIRECTIONS.map((item) => (
          <button aria-pressed={filter.direction === item.key} className="sh-filter" key={item.key} onClick={() => pickDirection(item.key)} type="button">{item.label}</button>
        ))}
      </div>
      <Select onValueChange={(type) => onChange({ ...filter, type })} value={filter.type}>
        <SelectTrigger aria-label="Loại giao dịch" className="ph-type"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="ALL">Mọi loại giao dịch</SelectItem>
          {pointTypeOptions(filter.direction).map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}

function Entries({ filter, onClearFilter }: { filter: PointHistoryFilter; onClearFilter: () => void }) {
  const navigate = useNavigate()
  const filtered = filter.direction !== 'ALL' || filter.type !== 'ALL'
  const first = useApiResource(`points:history:${filter.direction}:${filter.type}`, () => pointHistoryApi.list(0, filter))
  const [older, setOlder] = useState<{ entries: PointEntry[]; pages: number; done: boolean }>({ entries: [], pages: 1, done: false })
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState('')

  if (first.status === 'loading') return <PageSkeleton label="Đang tải lịch sử point…" variant="list" />
  if (first.status === 'error' && first.error) return <ApiErrorState error={first.error} onRetry={first.reload} />
  if (!first.data) return null

  // A movement made while paging shifts the pages by one line, so a line already shown is not listed twice.
  const entries = [...new Map([...first.data, ...older.entries].map((entry) => [entry.id, entry])).values()]
  const hasMore = !older.done && first.data.length === POINT_HISTORY_PAGE_SIZE

  async function loadMore() {
    setLoadingMore(true)
    setMoreError('')
    try {
      const page = await pointHistoryApi.list(older.pages * POINT_HISTORY_PAGE_SIZE, filter)
      setOlder({ entries: [...older.entries, ...page], pages: older.pages + 1, done: page.length < POINT_HISTORY_PAGE_SIZE })
    } catch (cause) {
      setMoreError(toApiError(cause).message)
    } finally {
      setLoadingMore(false)
    }
  }

  if (entries.length === 0) {
    return filtered ? (
      <EmptyState title="Không có giao dịch nào khớp bộ lọc" description="Thử chọn loại giao dịch khác."
        actionLabel="Bỏ lọc" onAction={onClearFilter} />
    ) : (
      <EmptyState title="Bạn chưa có giao dịch point nào" description="Point được cộng hoặc trừ sẽ hiện ở đây."
        actionLabel="Về trang chủ" onAction={() => navigate('/home')} />
    )
  }

  return (
    <section aria-label="Các lần point thay đổi">
      <ol className="ph-rows">{entries.map((entry) => <Entry entry={entry} key={entry.id} />)}</ol>
      {hasMore ? (
        <div className="wl-more">
          <button className="wl-more__btn" disabled={loadingMore} onClick={() => { void loadMore() }} type="button">
            {loadingMore ? 'Đang tải…' : 'Xem thêm giao dịch cũ hơn'}
          </button>
          {moreError ? <span role="alert">{moreError}</span> : null}
        </div>
      ) : null}
    </section>
  )
}

function History() {
  const [filter, setFilter] = useState(NO_FILTER)
  return (
    <>
      <Balance />
      <Filters filter={filter} onChange={setFilter} />
      {/* A new filter starts again from the first page. */}
      <Entries filter={filter} key={`${filter.direction}:${filter.type}`} onClearFilter={() => setFilter(NO_FILTER)} />
    </>
  )
}

/** Every change of the learner's point wallet, newest first. */
export function PointHistoryPage() {
  return (
    <div className="wr-page wl-page lp-root">
      <SiteNavbar />
      <main className="wr-main wl-main">
        <LearnTrail items={[{ label: 'Lịch sử point' }]} />
        <h1 className="wl-title">Lịch sử point</h1>
        <History />
      </main>
    </div>
  )
}
