import type { ComponentType, ReactNode } from 'react'
import { SiteNavbar } from '@/components/SiteNavbar'

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-9">
      <h2 className="text-xl font-bold">{title}</h2>
      <div className="mt-3 space-y-3 text-[var(--classroom-text-muted)]">{children}</div>
    </section>
  )
}

export function LegalBullets({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-2 pl-5">
      {items.map((item, index) => <li key={index}>{item}</li>)}
    </ul>
  )
}

const CONTACT_EMAIL = 'theenglishspace01@gmail.com'
const CONTACT_PHONE = '0888.861.786'

/** Operator address and the ways to reach it, as printed in the site footer. */
export function LegalContact() {
  return (
    <p>
      CÔNG TY CỔ PHẦN GD&amp;ĐT The Space, Tòa nhà Hoà Phát, 257 Giải Phóng, Bạch Mai, Hà Nội.
      <br />
      Email:{' '}
      <a className="font-semibold text-[var(--classroom-primary)] underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      <br />
      Điện thoại: {CONTACT_PHONE}
    </p>
  )
}

/** Shared frame of the public legal pages: navbar, card, title and the date of the last update. */
export function LegalDocument({ id, title, updated, icon: Icon, intro, children }: {
  id: string
  title: string
  updated: string
  icon: ComponentType<{ 'aria-hidden'?: boolean | 'true' | 'false'; size?: number }>
  intro: ReactNode
  children: ReactNode
}) {
  return (
    <>
      <SiteNavbar />
      <main className="flex min-h-dvh justify-center bg-[var(--classroom-canvas)] px-6 py-24 text-[var(--classroom-text)]">
        <article
          className="flex w-full max-w-3xl flex-col rounded-3xl border border-[var(--classroom-border)] bg-white p-8 shadow-[var(--classroom-shadow)]"
          aria-labelledby={id}
        >
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[var(--classroom-soft)] text-[var(--classroom-primary)]">
            <Icon aria-hidden="true" size={26} />
          </span>
          <p className="mt-5 text-sm font-bold uppercase tracking-[0.12em] text-[var(--classroom-primary)]">IeltsPath</p>
          <h1 id={id} className="mt-2 text-3xl font-extrabold">{title}</h1>
          <p className="mt-3 text-sm text-[var(--classroom-text-muted)]">Cập nhật lần cuối: {updated}</p>
          <p className="mt-4 text-[var(--classroom-text-muted)]">{intro}</p>
          {children}
        </article>
      </main>
    </>
  )
}
