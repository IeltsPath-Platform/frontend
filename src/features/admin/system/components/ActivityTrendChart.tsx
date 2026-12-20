import { useState, type PointerEvent } from 'react'
import { formatCount } from '../../overview/lib/overviewLabels'
import type { DailyActivity } from '../types'

const METRICS = [
  { key: 'dau', label: 'Theo ngày' },
  { key: 'wau', label: '7 ngày' },
  { key: 'mau', label: '30 ngày' },
] as const

const shortDay = (day: string) => day.split('-').slice(1).reverse().join('/')

/** The smallest 2, 4, 6, 8 or 10 × 10ⁿ at or above `value`, so the half-way line is a whole number too. */
function axisTop(value: number) {
  const unit = 10 ** Math.floor(Math.log10(Math.max(1, value)))
  return ([2, 4, 6, 8].find((step) => step * unit >= value) ?? 10) * unit
}

/** Learners active over time, one measure at a time: the three differ too much in size to share one scale. */
export function ActivityTrendChart({ rows }: { rows: readonly DailyActivity[] }) {
  const [metric, setMetric] = useState<(typeof METRICS)[number]['key']>('dau')
  const [hovered, setHovered] = useState<number | null>(null)
  const top = axisTop(Math.max(...rows.map((row) => row[metric])))
  const x = (index: number) => (rows.length === 1 ? 50 : (index / (rows.length - 1)) * 100)
  const y = (value: number) => 100 - (value / top) * 100
  const line = rows.map((row, index) => `${x(index)},${y(row[metric])}`).join(' ')
  const labelEvery = Math.max(1, Math.ceil((rows.length - 1) / 5))
  const marked = hovered !== null && hovered < rows.length ? hovered : rows.length - 1
  const row = rows[marked]

  function track(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const ratio = (event.clientX - box.left) / Math.max(1, box.width)
    setHovered(Math.min(rows.length - 1, Math.max(0, Math.round(ratio * (rows.length - 1)))))
  }

  return (
    <div className="sov-trend">
      <div aria-label="Khoảng tính học viên hoạt động" className="sov-tabs" role="group">
        {METRICS.map(({ key, label }) => (
          <button aria-pressed={metric === key} key={key} onClick={() => setMetric(key)} type="button">{label}</button>
        ))}
      </div>
      <div aria-hidden="true" className="sov-plot">
        {[top, top / 2, 0].map((tick) => (
          <span className="sov-plot__grid" key={tick} style={{ top: `${y(tick)}%` }}><small>{formatCount(tick)}</small></span>
        ))}
        <div className="sov-plot__area" onPointerLeave={() => setHovered(null)} onPointerMove={track}>
          {/* A new key per measure replays the left-to-right reveal. */}
          <svg key={metric} preserveAspectRatio="none" viewBox="0 0 100 100">
            <defs>
              <linearGradient id="sov-trend-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--adm-accent)" stopOpacity=".28" />
                <stop offset="1" stopColor="var(--adm-accent)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <polygon fill="url(#sov-trend-fill)" points={`${x(0)},100 ${line} ${x(rows.length - 1)},100`} />
            <polyline points={line} vectorEffect="non-scaling-stroke" />
          </svg>
          {hovered !== null ? <span className="sov-plot__hair" style={{ left: `${x(marked)}%` }} /> : null}
          <span className="sov-plot__dot" key={`dot-${metric}`} style={{ left: `${x(marked)}%`, top: `${y(row[metric])}%` }} />
          {hovered !== null ? (
            <div className={`sov-tip${x(marked) > 60 ? ' is-left' : ''}`} style={{ left: `${x(marked)}%` }}>
              <small>{shortDay(row.day)}</small>
              {METRICS.map(({ key, label }) => <span key={key}><strong>{formatCount(row[key])}</strong> {label.toLowerCase()}</span>)}
            </div>
          ) : null}
        </div>
        <div className="sov-plot__days">
          {rows.map((item, index) => ((rows.length - 1 - index) % labelEvery === 0
            ? <small key={item.day} style={{ left: `${x(index)}%` }}>{shortDay(item.day)}</small> : null))}
        </div>
      </div>
      <table className="adm-sr-only">
        <caption>Học viên hoạt động theo ngày</caption>
        <thead><tr><th>Ngày</th>{METRICS.map(({ key, label }) => <th key={key}>{label}</th>)}</tr></thead>
        <tbody>{rows.map((item) => <tr key={item.day}><td>{item.day}</td>{METRICS.map(({ key }) => <td key={key}>{item[key]}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}
