import type { ReactNode } from 'react'

export type TallyTone = 'danger' | 'warn' | 'accent' | 'primary'

/** One count in the basket's header that jumps to its group. */
export function TallyLink({ count, label, href, tone }: { count: number; label: string; href: string; tone: TallyTone }) {
  return (
    <a className={`lp-tally lp-tally--${tone}${count === 0 ? ' is-empty' : ''}`} href={href}>
      <b>{count}</b>
      <span>{label}</span>
    </a>
  )
}

/** A titled group of basket rows; `emptyText` stands in for the list when the group has none. */
export function BasketSection({ id, title, hint, count, emptyText, children }: {
  id: string
  title: string
  hint: string
  count: number
  emptyText: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={`${id}-title`} className="lp-bsec" id={id}>
      <header className="lp-bsec__head">
        <h2 id={`${id}-title`}>
          {title}
          <span className="lp-bsec__count">{count}</span>
        </h2>
        <p>{hint}</p>
      </header>
      {count === 0 ? <p className="lp-bsec__empty">{emptyText}</p> : <ul className="lp-bsec__rows">{children}</ul>}
    </section>
  )
}
