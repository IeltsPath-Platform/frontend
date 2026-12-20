import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, type LucideIcon } from 'lucide-react'
import { AdminEmpty, AdminError, AdminLoading } from '../../components/AdminState'
import type { AdminResource } from '../../lib/useAdminResource'
import { formatCount } from '../../overview/lib/overviewLabels'
import { useCountUp } from '../lib/useCountUp'

/** One headline number; it shows a dash until its data arrives or when the data could not be read. */
export function KpiTile({ icon: Icon, label, value, of, detail, alert = false, to, children }: {
  icon: LucideIcon
  label: string
  value: number | null
  of?: number
  detail?: string
  alert?: boolean
  to: string
  children?: ReactNode
}) {
  const shown = useCountUp(value ?? 0)
  return (
    <Link className={alert ? 'sov-kpi is-alert' : 'sov-kpi'} to={to}>
      <span className="sov-kpi__label"><span aria-hidden="true" className="sov-kpi__icon"><Icon size={18} /></span>{label}</span>
      <strong className="sov-kpi__value">{value === null ? '—' : formatCount(shown)}{value !== null && of !== undefined ? <small>/{of}</small> : null}</strong>
      <span className="sov-kpi__detail">{detail}</span>
      {children}
    </Link>
  )
}

/** The shape of the last days behind a headline number; the trend chart below carries the figures. */
export function Sparkline({ values }: { values: readonly number[] }) {
  if (values.length < 2) return null
  const max = Math.max(1, ...values)
  return (
    <span aria-hidden="true" className="sov-spark">
      {values.map((value, index) => <i key={index} style={{ height: `${Math.max(6, (value / max) * 100)}%`, animationDelay: `${index * 35}ms` }} />)}
    </span>
  )
}

export function Panel<T>({ title, area, resource, empty, emptyTitle = 'Chưa có dữ liệu', link, children }: {
  title: string
  area: string
  resource: AdminResource<T>
  empty: (data: T) => boolean
  emptyTitle?: string
  link: { to: string; label: string }
  children: (data: T) => ReactNode
}) {
  const { data } = resource
  return (
    <section aria-label={title} className={`sov-panel sov-panel--${area}`}>
      <header>
        <h2>{title}</h2>
        <Link aria-label={link.label} className="sov-panel__more" title={link.label} to={link.to}><ArrowRight aria-hidden="true" size={18} /></Link>
      </header>
      {resource.status === 'loading' ? <AdminLoading label="Đang tải…" /> : null}
      {resource.status === 'error' ? <AdminError message={resource.error ?? 'Không tải được dữ liệu.'} onRetry={resource.reload} /> : null}
      {data !== null ? empty(data) ? <AdminEmpty title={emptyTitle} /> : children(data) : null}
    </section>
  )
}

export interface MeterRow { key: string; label: string; value: number | null; text: string; alert?: boolean }

/** Horizontal bars on one scale, each with its figure written out; a row without a value shows only its text. */
export function MeterList({ rows }: { rows: readonly MeterRow[] }) {
  const max = Math.max(1, ...rows.map((row) => row.value ?? 0))
  return (
    <ul className="sov-meters">
      {rows.map((row, index) => (
        <li className={row.alert ? 'is-alert' : undefined} key={row.key}>
          <span className="sov-meters__label">{row.label}</span>
          <strong>{row.text}</strong>
          <span aria-hidden="true" className="sov-meters__track">
            <i style={{ width: `${((row.value ?? 0) / max) * 100}%`, animationDelay: `${index * 50}ms` }} />
          </span>
        </li>
      ))}
    </ul>
  )
}
