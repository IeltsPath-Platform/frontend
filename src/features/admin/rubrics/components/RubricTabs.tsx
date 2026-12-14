import type { KeyboardEvent } from 'react'

export interface RubricTab {
  id: string
  label: string
  /** A short remark after the label, such as how many required bands are written. */
  note?: string
  invalid?: boolean
}

/** The parts of the editor as tabs, so only one of them is on screen. */
export function RubricTabs({ tabs, active, idPrefix, onSelect }: {
  tabs: readonly RubricTab[]; active: string; idPrefix: string; onSelect: (id: string) => void
}) {
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const at = tabs.findIndex((tab) => tab.id === active)
    const next = (at + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length
    onSelect(tabs[next]!.id)
    event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus()
  }
  return <div aria-label="Phần của rubric" className="rbe-tabs" onKeyDown={onKeyDown} role="tablist">
    {tabs.map((tab) => <button aria-controls={`${idPrefix}-panel`} aria-selected={tab.id === active}
      className={`rbe-tab${tab.invalid ? ' is-invalid' : ''}`} id={`${idPrefix}-${tab.id}`} key={tab.id}
      onClick={() => onSelect(tab.id)} role="tab" tabIndex={tab.id === active ? 0 : -1} type="button">
      {tab.label}
      {tab.note ? <small>{tab.note}</small> : null}
      {tab.invalid ? <span className="adm-sr-only">, có lỗi</span> : null}
    </button>)}
  </div>
}
