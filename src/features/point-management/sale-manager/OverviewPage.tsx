import { Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useDebouncedAdminSearch } from '@/features/admin/adminSearch'
import { AdminPage } from '@/features/admin/pages/AdminPage'
import { pointSearch } from '../api/pointApi'
import { monthOf } from '../data/selectors'
import type { CountsDto, SaleDto } from '../data/types'
import { CursorListState } from '../shared/CursorListState'
import { formatNumber } from '../shared/format'
import { MANAGER_BASE } from '../shared/point-menu'
import { StackedBarChart } from '../shared/StackedBarChart'
import { usePeriod } from '../shared/usePeriod'
import { usePointCursor } from '../shared/usePointCursor'
import { BatchTable } from './BatchTable'

/** Every state a key can be in, so the columns add up to the keys made. */
const PRODUCT_SERIES = ['Chưa cấp cho học viên', 'Đã cấp, chờ kích hoạt', 'Đã kích hoạt', 'Thu hồi', 'Hết hạn'] as const

function chartRows(rows: readonly CountsDto[]) {
  return rows.map((row) => ({
    id: row.key,
    label: row.label,
    group: '',
    values: [row.byState.READY, row.byState.ISSUED, row.byState.ACTIVATED, row.byState.REVOKED, row.byState.EXPIRED],
  }))
}

function SaleProgress({ sale }: { sale: SaleDto }) {
  const percent = sale.held > 0 ? Math.round(sale.issued / sale.held * 100) : 0
  return (
    <li className="pm-sale">
      <strong>{sale.displayName}{sale.active ? '' : ' (đang khóa)'}</strong>
      <small>Được giao {formatNumber(sale.held)} · Đã cấp {formatNumber(sale.issued)} · Kích hoạt {formatNumber(sale.activated)}</small>
      <div aria-label={`Đã cấp ${percent}% số key được giao`} aria-valuemax={100} aria-valuemin={0} aria-valuenow={percent} className="pm-bar" role="progressbar">
        <span style={{ width: `${percent}%` }} />
      </div>
    </li>
  )
}

export function OverviewPage() {
  const { period, setPeriod, options } = usePeriod()
  const month = monthOf(period)
  const q = useDebouncedAdminSearch()
  const key = `${month}:${q}`
  const products = usePointCursor(`overview-products:${key}`, (cursor, signal) => pointSearch.counts('manager', 'products', { month, q }, cursor, signal), { getId: (row) => row.key })
  const recent = usePointCursor(`overview-recent:${key}`, (cursor, signal) => pointSearch.batches({ month, q }, cursor, signal), { getId: (row) => row.code })
  const sales = usePointCursor(`overview-sales:${q}`, (cursor, signal) => pointSearch.sales({ q }, cursor, signal))

  return (
    <AdminPage
      actions={<Link className="adm-btn adm-btn--primary" to={`${MANAGER_BASE}/batches?create=1`}><Plus aria-hidden="true" size={16} /> Đợt key mới</Link>}
      plain
      title="Tổng quan kho key"
    >
      <section aria-label="Bộ lọc" className="adm-block">
        <div className="adm-filters pm-filters--alone">
          <label className="adm-field">
            <span>Thời gian tạo đợt</span>
            <select className="adm-select" onChange={(event) => setPeriod(event.target.value)} value={period}>
              {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
        </div>
      </section>

      <div className="pm-split">
        <section aria-label="Key theo sản phẩm" className="adm-block">
          <header className="pm-head"><h2>Key theo sản phẩm</h2></header>
          <CursorListState label="Đang tải sản phẩm" list={products} noun="sản phẩm" quiet resetKey={key}>
            {(rows) => <StackedBarChart rowHeading="Sản phẩm" rows={chartRows(rows)} series={PRODUCT_SERIES} title="Key theo sản phẩm" />}
          </CursorListState>
        </section>

        <section aria-label="Theo nhân viên sale" className="adm-block">
          <header className="pm-head"><h2>Theo nhân viên sale</h2></header>
          <CursorListState label="Đang tải nhân viên sale" list={sales} noun="nhân viên" quiet resetKey={q}>
            {(rows) => <ul className="pm-sales">{rows.map((sale) => <SaleProgress key={sale.id} sale={sale} />)}</ul>}
          </CursorListState>
        </section>
      </div>

      {/* Last on the page: the list grows as it is scrolled. */}
      <section aria-label="Đợt key" className="adm-block">
        <header className="pm-head"><h2>Đợt key</h2><Link to={`${MANAGER_BASE}/batches`}>Xem tất cả đợt</Link></header>
        <CursorListState label="Đang tải đợt key" list={recent} noun="đợt key" resetKey={key}>
          {(rows) => <BatchTable batches={rows} />}
        </CursorListState>
      </section>
    </AdminPage>
  )
}
