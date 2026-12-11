import { Link } from 'react-router-dom'
import { useDebouncedAdminSearch } from '@/features/admin/adminSearch'
import { pointSearch } from '../api/pointApi'
import { monthOf } from '../data/selectors'
import { formatNumber } from '../shared/format'
import { PeriodFilter } from '../shared/PeriodFilter'
import { MANAGER_BASE } from '../shared/point-menu'
import { StackedBarChart } from '../shared/StackedBarChart'
import { usePeriod } from '../shared/usePeriod'
import { usePointCursor } from '../shared/usePointCursor'
import { CursorListState } from '../shared/CursorListState'
import type { CountsDto } from '../data/types'
import { BatchTable } from './BatchTable'
const MANAGER_CHART_SERIES = ['Sẵn sàng', 'Đã cấp, chờ kích hoạt', 'Đã kích hoạt', 'Thu hồi', 'Hết hạn'] as const

export function OverviewPage() {
  const { period, setPeriod, options } = usePeriod()
  const month = monthOf(period)
  const q = useDebouncedAdminSearch()
  const key = `${month}:${q}`
  const batches = usePointCursor(`overview-batches:${key}`, (cursor, signal) => pointSearch.counts('manager', 'batches', { month, q }, cursor, signal), { getId: (row) => row.key })
  const products = usePointCursor(`overview-products:${key}`, (cursor, signal) => pointSearch.counts('manager', 'products', { month, q }, cursor, signal), { getId: (row) => row.key })
  const recent = usePointCursor(`overview-recent:${key}`, (cursor, signal) => pointSearch.batches({ month, q }, cursor, signal), { getId: (row) => row.code })
  const sales = usePointCursor(`overview-sales:${q}`, (cursor, signal) => pointSearch.sales({ q }, cursor, signal))
  const chart = (rows: CountsDto[]) => rows.map((row) => ({ id: row.key, label: row.label, caption: row.key, group: '', values: [row.byState.READY, row.byState.ISSUED, row.byState.ACTIVATED, row.byState.REVOKED, row.byState.EXPIRED] }))
  return <>
    <section className="adm-titlebar"><div><h1>Tổng quan kho key</h1><p>Theo dõi key đã tạo, đã cấp và đã kích hoạt.</p></div><Link className="adm-btn adm-btn--primary" to={`${MANAGER_BASE}/batches/new`}>+ Tạo đợt key mới</Link></section>
    <PeriodFilter onChange={setPeriod} options={options} value={period} />
    <section className="adm-card"><div className="pm-card-head"><h2>Đợt key</h2><Link className="pm-link" to={`${MANAGER_BASE}/batches`}>Xem tất cả đợt →</Link></div><CursorListState list={recent} resetKey={key} label="Đang tải đợt key" noun="đợt">{(rows) => <BatchTable batches={rows} />}</CursorListState></section>
    <section className="adm-card"><CursorListState list={batches} resetKey={key} label="Đang tải các đợt key" noun="đợt">{(rows) => <StackedBarChart expandedTable rows={chart(rows)} series={MANAGER_CHART_SERIES} title="Key theo từng đợt" />}</CursorListState></section>
    <section className="adm-card"><CursorListState list={products} resetKey={key} label="Đang tải sản phẩm" noun="sản phẩm">{(rows) => <StackedBarChart expandedTable rows={chart(rows)} series={MANAGER_CHART_SERIES} title="Key theo sản phẩm" />}</CursorListState></section>
    <section aria-label="Theo nhân viên sale" className="adm-card"><h2>Theo nhân viên sale</h2><CursorListState list={sales} resetKey={q} label="Đang tải nhân viên sale" noun="nhân viên">{(rows) => <ul className="pm-sales">{rows.map((sale) => { const percent = sale.held > 0 ? Math.round(sale.issued / sale.held * 100) : 0; return <li className="pm-sale" key={sale.id}><strong>{sale.displayName}{sale.active ? '' : ' (đang khóa)'}</strong><small>Được giao {formatNumber(sale.held)} · Đã cấp {formatNumber(sale.issued)} · Kích hoạt {formatNumber(sale.activated)}</small><div className="pm-bar" role="progressbar" aria-label={`Đã cấp ${percent}% số key được giao`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{ width: `${percent}%` }} /></div></li> })}</ul>}</CursorListState></section>
  </>
}
