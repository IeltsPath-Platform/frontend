import { useState } from 'react'
import { CalendarDays, ChevronDown } from 'lucide-react'

export type MockExamKind = 'all' | 'standard' | 'premium'

const KINDS: { value: MockExamKind; label: string }[] = [
  { value: 'all', label: 'Mọi loại đề' },
  { value: 'standard', label: 'Đề thường' },
  { value: 'premium', label: 'Đề Premium' },
]

interface MockQuarterSidebarProps {
  /** The quarter of each exam in the list (`2026-Q4`), empty for an exam without one. */
  examQuarters: readonly string[]
  /** null shows every exam; an empty string the ones without a quarter. */
  selected: string | null
  onSelect: (quarter: string | null) => void
  /** Whether each exam in the list is Premium-only. */
  premiumFlags: readonly boolean[]
  kind: MockExamKind
  onSelectKind: (kind: MockExamKind) => void
}

/**
 * The filter column of the mock exam list, looking like the one of free practice. Quarters are grouped by year and only the
 * newest year starts open, so the column stays short however many quarters pile up.
 */
export function MockQuarterSidebar({ examQuarters, selected, onSelect, premiumFlags, kind, onSelectKind }: MockQuarterSidebarProps) {
  const quarters = [...new Set(examQuarters.filter(Boolean))].sort().reverse()
  const years = [...new Set(quarters.map((value) => value.slice(0, 4)))]
  // Years the learner opened or folded by hand; the others keep the default.
  const [toggled, setToggled] = useState<Record<string, boolean>>({})
  const count = (value: string) => examQuarters.filter((quarter) => quarter === value).length
  const premiumCount = premiumFlags.filter(Boolean).length
  const kindCount: Record<MockExamKind, number> = { all: premiumFlags.length, standard: premiumFlags.length - premiumCount, premium: premiumCount }

  function option(value: string | null, label: string, total: number) {
    return (
      <label className="sidebar-part-option" key={label}>
        <input checked={selected === value} name="mock-quarter" onChange={() => onSelect(value)} type="radio" />
        <span>{label} ({total})</span>
      </label>
    )
  }

  return (
    <aside aria-label="Lọc đề thi thử" className="practice-white-sidebar mock-sidebar">
      {quarters.length > 0 ? (
        <div aria-label="Lọc theo quý" role="group">
          <h2 className="sidebar-section-label">Thời gian ra đề</h2>
          {option(null, 'Tất cả đề', examQuarters.length)}
          <ul className="sidebar-skill-list">
            {years.map((year, index) => {
              const open = toggled[year] ?? index === 0
              const panelId = `mock-year-${year}`
              return (
                <li className={`sidebar-skill-item${open ? ' is-open' : ''}`} key={year}>
                  <button
                    aria-controls={panelId}
                    aria-expanded={open}
                    className="sidebar-skill-link"
                    onClick={() => setToggled((current) => ({ ...current, [year]: !open }))}
                    type="button"
                  >
                    <CalendarDays aria-hidden="true" className="sidebar-skill-icon" size={18} />
                    <span>Năm {year}</span>
                    <ChevronDown aria-hidden="true" className="sidebar-skill-indicator sidebar-skill-chevron" size={16} />
                  </button>
                  <div aria-label={`Quý của năm ${year}`} className="sidebar-skill-panel" id={panelId} role="group">
                    <div className="sidebar-skill-panel__inner">
                      <div className="sidebar-part-options">
                        {quarters.filter((value) => value.startsWith(year))
                          .map((value) => option(value, `Quý ${value.slice(-1)}`, count(value)))}
                      </div>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
          {count('') > 0 ? option('', 'Khác', count('')) : null}
        </div>
      ) : null}
      {premiumCount > 0 ? (
        <div aria-label="Lọc theo loại đề" className={quarters.length > 0 ? 'sidebar-resources-block' : undefined} role="group">
          <h2 className="sidebar-section-label">Loại đề</h2>
          {KINDS.map((item) => (
            <label className="sidebar-part-option" key={item.value}>
              <input checked={kind === item.value} name="mock-kind" onChange={() => onSelectKind(item.value)} type="radio" />
              <span>{item.label} ({kindCount[item.value]})</span>
            </label>
          ))}
        </div>
      ) : null}
    </aside>
  )
}
