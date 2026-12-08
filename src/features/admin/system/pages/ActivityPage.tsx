import { useState, type CSSProperties, type ReactNode } from 'react'
import { CalendarDays, CalendarRange, Repeat, UserCheck } from 'lucide-react'
import { AdminEmpty, AdminError, AdminLoading } from '../../components/AdminState'
import { useAdminResource } from '../../lib/useAdminResource'
import { AdminPage } from '../../pages/AdminPage'
import { fetchActivityStats } from '../api/systemAdminApi'
import { HttpError } from '@/lib/httpClient'
import { activityErrorText } from '../lib/activityErrors'
import { lastDays, VIETNAM_ZONE } from '../lib/vietnamDay'
import type { DateRange, DailyActivity, Retention } from '../types'
import '../system.css'
import '../activity.css'

const PRESETS = [7, 30, 90] as const

function shortDay(day: string) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })
}

function fullDay(day: string) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
}

function StatCard({ icon, label, value, note, tone }: { icon: ReactNode; label: string; value: ReactNode; note: string; tone: string }) {
  return (
    <article className={`adm-card act-stat act-stat--${tone}`}>
      <span aria-hidden="true" className="act-stat__icon">{icon}</span>
      <div className="act-stat__text">
        <span className="act-stat__label">{label}</span>
        <strong className="act-stat__value">{value}</strong>
        <small>{note}</small>
      </div>
    </article>
  )
}

function DailyChart({ rows }: { rows: DailyActivity[] }) {
  const width = 760
  const height = 230
  const left = 36
  const right = 12
  const top = 14
  const bottom = 34
  const plotWidth = width - left - right
  const plotHeight = height - top - bottom
  const maximum = Math.max(1, ...rows.map((row) => row.dau))
  const average = rows.length ? rows.reduce((sum, row) => sum + row.dau, 0) / rows.length : 0
  const step = rows.length ? plotWidth / rows.length : plotWidth
  const barWidth = Math.max(3, Math.min(24, step * 0.62))
  // Labels are counted back from the last day so the newest day always has one and two labels never meet.
  const labelEvery = Math.max(1, Math.ceil(rows.length / 8))
  const ticks = [...new Set([0, Math.ceil(maximum / 2), maximum])]
  const yOf = (value: number) => top + plotHeight - (value / maximum) * plotHeight
  const averageY = yOf(average)

  return (
    <div className="sys-chart-wrap">
      <svg aria-labelledby="activity-chart-title activity-chart-description" className="sys-chart act-chart" role="img" viewBox={`0 0 ${width} ${height}`}>
        <title id="activity-chart-title">Người học hoạt động theo ngày</title>
        <desc id="activity-chart-description">Biểu đồ cột DAU theo ngày trong khoảng đã chọn.</desc>
        <defs>
          <linearGradient id="act-bar-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#2f5fe0" />
            <stop offset="100%" stopColor="#0a359c" />
          </linearGradient>
        </defs>
        {ticks.map((tick) => (
          <g key={tick}>
            <line className="sys-chart__grid" x1={left} x2={width - right} y1={yOf(tick)} y2={yOf(tick)} />
            <text className="sys-chart__axis" textAnchor="end" x={left - 8} y={yOf(tick) + 4}>{tick}</text>
          </g>
        ))}
        {rows.map((row, index) => {
          const barHeight = (row.dau / maximum) * plotHeight
          const x = left + index * step + (step - barWidth) / 2
          const showLabel = (rows.length - 1 - index) % labelEvery === 0
          return (
            <g className="act-chart__day" key={row.day}>
              <rect className="act-chart__hit" height={plotHeight} width={step} x={left + index * step} y={top} />
              {row.dau > 0 ? (
                <rect className="act-chart__bar" fill="url(#act-bar-fill)" height={Math.max(3, barHeight)} rx={Math.min(6, barWidth / 2)} style={{ animationDelay: `${Math.min(index * 18, 600)}ms` } as CSSProperties} width={barWidth} x={x} y={yOf(row.dau)}>
                  <title>{`${fullDay(row.day)}: ${row.dau} người học`}</title>
                </rect>
              ) : <rect className="act-chart__zero" height={2} rx={1} width={barWidth} x={x} y={top + plotHeight - 2}><title>{`${fullDay(row.day)}: không có người học`}</title></rect>}
              {showLabel ? <text className="sys-chart__axis" textAnchor="middle" x={x + barWidth / 2} y={height - 10}>{shortDay(row.day)}</text> : null}
            </g>
          )
        })}
        {average > 0 ? (
          <g className="act-chart__average">
            <line x1={left} x2={width - right} y1={averageY} y2={averageY} />
            <text textAnchor="end" x={width - right} y={averageY - 6}>{`Trung bình ${average.toFixed(1)}`}</text>
          </g>
        ) : null}
      </svg>
      <table className="adm-sr-only"><caption>DAU theo ngày</caption><thead><tr><th>Ngày</th><th>DAU</th></tr></thead><tbody>{rows.map((row) => <tr key={row.day}><td>{row.day}</td><td>{row.dau}</td></tr>)}</tbody></table>
    </div>
  )
}

function ChartSummary({ rows }: { rows: DailyActivity[] }) {
  const peak = rows.reduce((best, row) => (row.dau > best.dau ? row : best), rows[0])
  const activeDays = rows.filter((row) => row.dau > 0).length
  const average = rows.reduce((sum, row) => sum + row.dau, 0) / rows.length
  return (
    <ul aria-label="Tóm tắt khoảng đã chọn" className="act-summary">
      <li><span>Cao nhất</span><b>{`${peak.dau} người · ${shortDay(peak.day)}`}</b></li>
      <li><span>Trung bình</span><b>{`${average.toFixed(1)} người/ngày`}</b></li>
      <li><span>Ngày có hoạt động</span><b>{`${activeDays}/${rows.length} ngày`}</b></li>
    </ul>
  )
}

function RetentionCell({ value }: { value: number | null }) {
  if (value === null) return <td><span className="act-ret act-ret--na" title="Cohort chưa đi hết số tuần này">Chưa đủ dữ liệu</span></td>
  const share = Math.round(value * 100)
  return <td><span className={`act-ret${share >= 55 ? ' act-ret--strong' : ''}`} style={{ '--act-share': `${Math.max(share, 6)}%` } as CSSProperties}>{share}%</span></td>
}

function weekLabel(weekStart: string) {
  const start = new Date(weekStart)
  const end = new Date(start.getTime() + 6 * 86_400_000)
  const format = (date: Date) => date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', timeZone: VIETNAM_ZONE })
  return `${format(start)} – ${format(end)}`
}

function RetentionTable({ rows }: { rows: Retention[] }) {
  if (rows.length === 0) return <AdminEmpty title="Chưa có dữ liệu cohort" />
  return (
    <div className="adm-table-wrap act-retention">
      <table className="adm-table">
        <caption className="adm-sr-only">Retention theo cohort tuần, tuần bắt đầu tính theo giờ Việt Nam</caption>
        <thead><tr><th className="adm-stt" scope="col">STT</th><th scope="col">Tuần bắt đầu</th><th scope="col">Cỡ cohort</th><th scope="col">Tuần 1</th><th scope="col">Tuần 2</th><th scope="col">Tuần 4</th><th scope="col">Tuần 8</th></tr></thead>
        <tbody>{rows.map((row, index) => (
          <tr key={row.weekStart}>
            <td className="adm-stt">{index + 1}</td>
            <th scope="row">{weekLabel(row.weekStart)}</th>
            <td><span className="act-cohort">{row.size} người</span></td>
            <RetentionCell value={row.week1} />
            <RetentionCell value={row.week2} />
            <RetentionCell value={row.week4} />
            <RetentionCell value={row.week8} />
          </tr>
        ))}</tbody>
      </table>
    </div>
  )
}

export function ActivityPage() {
  const [draft, setDraft] = useState<DateRange>(() => lastDays(30))
  const [range, setRange] = useState<DateRange>(draft)
  const resource = useAdminResource(`activity|${range.from}|${range.to}`, async (signal) => {
    try {
      return await fetchActivityStats(range, signal)
    } catch (reason) {
      const message = activityErrorText(reason)
      if (reason instanceof HttpError) throw new HttpError(reason.status, message, reason.body, reason.code)
      throw new Error(message)
    }
  })
  const applyRange = (next: DateRange) => { setDraft(next); setRange(next) }
  const daily = resource.data?.daily ?? []
  const latest = daily.at(-1)
  const stickiness = latest && latest.mau > 0 ? `${Math.round((latest.dau / latest.mau) * 100)}%` : '—'

  return (
    <AdminPage subtitle="Ngày tính theo giờ Việt Nam; hoạt động là có trả lời câu hỏi, không phải đăng nhập." title="Thống kê học viên">
      <div className="act">
        <div className="act-toolbar">
          <div aria-label="Khoảng thời gian nhanh" className="act-presets" role="group">
            {PRESETS.map((days) => {
              const preset = lastDays(days)
              const active = preset.from === range.from && preset.to === range.to
              return <button aria-pressed={active} className={`act-preset${active ? ' is-active' : ''}`} key={days} onClick={() => applyRange(preset)} type="button">{days} ngày</button>
            })}
          </div>
          <form className="act-range" onSubmit={(event) => { event.preventDefault(); setRange(draft) }}>
            <label className="adm-field"><span>Từ ngày</span><input className="adm-input" onChange={(event) => setDraft((current) => ({ ...current, from: event.target.value }))} type="date" value={draft.from} /></label>
            <label className="adm-field"><span>Đến ngày</span><input className="adm-input" onChange={(event) => setDraft((current) => ({ ...current, to: event.target.value }))} type="date" value={draft.to} /></label>
            <button className="adm-btn adm-btn--primary" type="submit">Áp dụng</button>
          </form>
        </div>
        {resource.status === 'loading' ? <AdminLoading label="Đang tải thống kê hoạt động…" /> : null}
        {resource.status === 'error' ? <AdminError message={resource.error ?? 'Không tải được thống kê hoạt động.'} onRetry={resource.reload} /> : null}
        {resource.status === 'success' && resource.data ? (
          daily.length === 0 ? <AdminEmpty title="Chưa có dữ liệu hoạt động" /> : (
            <>
              <section aria-label="Hoạt động ngày gần nhất" className="act-stats">
                <StatCard icon={<UserCheck size={22} />} label="Hoạt động trong ngày (DAU)" note={latest ? `Ngày ${fullDay(latest.day)}` : ''} tone="day" value={latest?.dau ?? 0} />
                <StatCard icon={<CalendarDays size={22} />} label="Trong 7 ngày (WAU)" note="Tính đến ngày cuối của khoảng" tone="week" value={latest?.wau ?? 0} />
                <StatCard icon={<CalendarRange size={22} />} label="Trong 30 ngày (MAU)" note="Tính đến ngày cuối của khoảng" tone="month" value={latest?.mau ?? 0} />
                <StatCard icon={<Repeat size={22} />} label="Độ gắn bó (DAU/MAU)" note="Tỷ lệ người học tháng có học trong ngày" tone="stick" value={stickiness} />
              </section>
              <section aria-label="Biểu đồ DAU" className="adm-card act-panel">
                <div className="act-panel__head">
                  <div><h2>Người học hoạt động theo ngày</h2><p>{`Từ ${fullDay(daily[0].day)} đến ${fullDay(daily[daily.length - 1].day)}`}</p></div>
                  <ChartSummary rows={daily} />
                </div>
                <DailyChart rows={daily} />
              </section>
              <section aria-label="Retention theo cohort" className="adm-card act-panel">
                <div className="act-panel__head">
                  <div><h2>Retention theo cohort tuần</h2><p>Tỷ lệ người học bắt đầu trong tuần đó còn quay lại học sau 1, 2, 4 và 8 tuần.</p></div>
                </div>
                <RetentionTable rows={resource.data.retention} />
              </section>
            </>
          )
        ) : null}
      </div>
    </AdminPage>
  )
}
