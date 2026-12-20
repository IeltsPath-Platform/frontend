import { useEffect, useState } from 'react'
import { ArrowRight, ChevronDown, Trash2 } from 'lucide-react'
import type { WritingCorrection, WritingErrorGroup } from './writingApi'
import { buildFixes, countFixes, fixId, groupByKind, groupFixes, kindKey, type ActiveFix, type FixItem, type FixKind } from './writingFixes'

function Fix({ item, active }: { item: FixItem; active: boolean }) {
  return (
    <li className={`wr-fix${item.suggestionOnly ? ' is-suggestion' : ''}${item.long ? ' is-long' : ''}${active ? ' is-active' : ''}`} id={fixId(item.number)} tabIndex={-1}>
      <span className="wr-fix__no" aria-label={`${item.suggestionOnly ? 'Gợi ý' : 'Lỗi'} ${item.number}`}>{item.number}</span>
      <div>
        <p className="wr-fix__diff">
          <del>{item.excerpt}</del>
          <span>
            <ArrowRight aria-label="sửa thành" size={14} />
            {item.suggestion
              ? <ins>{item.suggestion}</ins>
              : <ins className="is-removed"><Trash2 aria-hidden="true" size={13} />Bỏ đoạn này</ins>}
          </span>
        </p>
        {item.reason ? <p className="wr-fix__why">{item.reason}</p> : null}
      </div>
    </li>
  )
}

/** One kind of mistake: closed it shows its name, how often and the wrong words; open, the rule once and every place. */
function Kind({ kind, open, activeNumber, onToggle }: { kind: FixKind; open: boolean; activeNumber?: number; onToggle: () => void }) {
  return (
    <details className={`wr-kind wr-kind--${kind.tone}`} open={open}>
      {/* The list decides what is open, since picking a mark in the essay opens the kind it belongs to. */}
      <summary onClick={(event) => { event.preventDefault(); onToggle() }}>
        <span className="wr-kind__name">{kind.name}</span>
        <span className="wr-kind__label">{kind.suggestionOnly ? 'Gợi ý' : kind.label} · {kind.items.length} chỗ</span>
        <ChevronDown aria-hidden="true" className="wr-chevron" size={18} />
        <span className="wr-kind__peek">{kind.items.map((item) => `“${item.excerpt}”`).join(', ')}</span>
      </summary>
      <div className="wr-kind__body">
        {kind.suggestionOnly ? <p className="wr-kind__rule">Câu vẫn đúng; đây chỉ là cách diễn đạt hay hơn.</p> : null}
        {kind.rule ? <p className="wr-kind__rule"><b>Quy tắc:</b> {kind.rule}</p> : null}
        {kind.example ? <p className="wr-kind__rule">Ví dụ tương tự: “{kind.example.wrong}” → “{kind.example.right}”</p> : null}
        <ol>{kind.items.map((item) => <Fix active={activeNumber === item.number} item={item} key={item.key} />)}</ol>
      </div>
    </details>
  )
}

/** A list this short is read at a glance, so every kind is open. */
const SHORT_LIST = 6

const prefersReducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * The mistakes of the essay by kind, the most frequent first: what was written, what it should be and why, under one rule per
 * kind. Only the first kind is open in a long list. The buttons narrow the list to one category. When the learner picks a
 * mark in the essay ({@code active}) its kind opens and the list scrolls to its line, which stays highlighted until another
 * mark is picked. Each line keeps its number in the essay.
 */
export function WritingFixList({ corrections, errorGroups = [], active = null }: {
  corrections: readonly WritingCorrection[]
  /** The error kinds of the whole essay: their rule and a similar example. */
  errorGroups?: readonly WritingErrorGroup[]
  active?: ActiveFix | null
}) {
  const items = buildFixes(corrections, errorGroups)
  const groups = groupFixes(items)
  const { errors, suggestions } = countFixes(items)
  const [filter, setFilter] = useState<string | null>(null)
  const [seenTick, setSeenTick] = useState(0)
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => {
    const kinds = groupByKind(items)
    return new Set((items.length <= SHORT_LIST ? kinds : kinds.slice(0, 1)).map((kind) => kind.key))
  })

  // A line that is filtered out or folded cannot be scrolled to: picking its mark shows it first, in the same render.
  if (active && active.tick !== seenTick) {
    setSeenTick(active.tick)
    const target = items.find((item) => item.number === active.number)
    if (filter !== null && target && target.label !== filter) setFilter(null)
    if (target && !opened.has(kindKey(target))) setOpened(new Set(opened).add(kindKey(target)))
  }

  const activeTick = active?.tick
  const activeNumber = active?.number
  useEffect(() => {
    if (activeTick === undefined || activeNumber === undefined) return
    const card = document.getElementById(fixId(activeNumber))
    card?.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    card?.focus({ preventScroll: true })
  }, [activeTick, activeNumber])

  const shown = filter ? items.filter((item) => item.label === filter) : items
  const toggle = (key: string) => setOpened((current) => {
    const next = new Set(current)
    if (!next.delete(key)) next.add(key)
    return next
  })

  return (
    <section className="wr-fixlist" aria-label="Các lỗi cần sửa">
      <header className="wr-fixlist__head">
        <h3>Các lỗi cần sửa</h3>
        <p className="wr-muted">{errors} lỗi{suggestions > 0 ? ` · ${suggestions} gợi ý diễn đạt` : ''}</p>
      </header>

      <div className="wr-fixlist__filters" role="group" aria-label="Lọc lỗi theo loại">
        <button aria-pressed={filter === null} className="wr-fixlist__filter" onClick={() => setFilter(null)} type="button">
          Tất cả <span>{items.length}</span>
        </button>
        {groups.map((group) => (
          <button
            aria-pressed={filter === group.label} className="wr-fixlist__filter" key={group.label}
            onClick={() => setFilter(filter === group.label ? null : group.label)} type="button"
          >
            {group.label} <span>{group.count}</span>
          </button>
        ))}
      </div>

      <div>{groupByKind(shown).map((kind) => (
        <Kind activeNumber={activeNumber} key={kind.key} kind={kind} onToggle={() => toggle(kind.key)} open={opened.has(kind.key)} />
      ))}</div>
    </section>
  )
}
