import { useMemo, useRef, useState } from 'react'
import type { QuestionDraftItem, ReviewDraft } from '../types'
import { QuestionDraftItemEditor } from './QuestionDraftItemEditor'
import { QuestionDraftItems } from './QuestionDraftItems'
import { ReviewQuestion } from './ReviewQuestion'
import { ReviewSource } from './ReviewSource'
import { REJECTED_REASON_LABEL } from '../lib/aiDraftLabels'
import { findEvidenceRange } from '../lib/evidenceRange'
import { useApprovedErrorTypes } from '../../error-types/lib/useApprovedErrorTypes'
import '../drafts.css'

function sourceOf(draft: ReviewDraft): { text: string; transcript: boolean } | null {
  const source = draft.request.source
  if (!source || typeof source !== 'object') return null
  return {
    text: 'text' in source && typeof source.text === 'string' ? source.text : '',
    transcript: 'type' in source && source.type === 'TRANSCRIPT',
  }
}

/** Scrolls only the box of the source, never the page, and only when the evidence is out of its sight. */
function showEvidence(box: HTMLElement | null, question: number) {
  const mark = box?.querySelector(`[data-questions~="${question}"]`)
  if (!box || !mark) return
  const area = box.getBoundingClientRect()
  const words = mark.getBoundingClientRect()
  if (words.top < area.top || words.bottom > area.bottom) box.scrollTop += words.top - area.top - area.height / 3
}

/**
 * The review of AI questions: the source, marked with where each answer comes from, beside the questions to keep. The
 * question being checked is the one last clicked or focused; its evidence is highlighted in the source.
 */
export function DraftReview({ draft, busy, targetLabel = 'phần', alternativeApprove, onEdit, onRemove, onApprove, onReject }: {
  draft: ReviewDraft; busy: boolean
  /** What the chosen questions are added to, as the approve button names it. */
  targetLabel?: string
  /** A second way to add the chosen questions, offered only when the first one cannot work. */
  alternativeApprove?: { label: string; run: (itemIds: string[]) => Promise<void> } | null
  onEdit: (itemId: string, body: Record<string, unknown>) => Promise<boolean>
  onRemove: (itemId: string) => Promise<boolean>
  onApprove: (itemIds: string[], acceptSourceChange: boolean) => Promise<void>
  onReject: () => Promise<void>
}) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set())
  const [editing, setEditing] = useState<string | null>(null)
  const [acceptSourceChange, setAcceptSourceChange] = useState(false)
  const [activeId, setActiveId] = useState<string | null>(null)
  const sourceBox = useRef<HTMLDivElement | null>(null)
  const cards = useRef(new Map<string, HTMLElement>())
  const items: QuestionDraftItem[] = useMemo(() => draft.result?.items ?? [], [draft.result])
  const rejected = draft.result?.rejected ?? []
  const requested = draft.result?.requested
  const selectedIds = items.filter((item) => selected.has(item.itemId)).map((item) => item.itemId)
  const source = sourceOf(draft)
  const sourceText = source?.text ?? ''
  const ranges = useMemo(() => items.map((item) => findEvidenceRange(sourceText, item.evidence)), [items, sourceText])
  const active = Math.max(0, items.findIndex((item) => item.itemId === activeId))
  const locked = draft.sectionState !== 'OK'
  const errorTypes = useApprovedErrorTypes()
  const errorNames = useMemo(() => new Map(errorTypes.map((type) => [type.code, type.name])), [errorTypes])

  function check(index: number) {
    if (index === active && activeId !== null) return
    setActiveId(items[index]!.itemId)
    showEvidence(sourceBox.current, index)
  }
  function pickFromSource(index: number) {
    const id = items[index]!.itemId
    setActiveId(id)
    cards.current.get(id)?.scrollIntoView?.({ block: 'nearest' })
  }
  function select(ids: readonly string[], chosen: boolean) {
    setSelected((current) => {
      const next = new Set(current)
      for (const id of ids) { if (chosen) next.add(id); else next.delete(id) }
      return next
    })
  }

  return <div className="rv">
    {draft.sourceChanged ? <label className="rv-notice"><input type="checkbox" checked={acceptSourceChange} onChange={(event) => setAcceptSourceChange(event.target.checked)} /> Nguồn đã thay đổi. Tôi đã đối chiếu câu hỏi với nguồn hiện tại.</label> : null}
    {locked ? <p className="adm-alert adm-alert--error" role="alert">Nơi sẽ thêm câu hỏi hoặc nguồn của câu hỏi đã thay đổi. Chỉ có thể từ chối lượt này.</p> : null}
    <div className={source ? 'rv-columns' : 'rv-columns rv-columns--single'}>
      {source ? <ReviewSource active={active} boxRef={sourceBox} onPick={pickFromSource} ranges={ranges} text={source.text} transcript={source.transcript} /> : null}
      <section aria-label="Câu hỏi được tạo" className="rv-questions">
        <header className="rv-questions__head">
          <h3 className="rv-title">Câu hỏi <span className="adm-badge">{requested === undefined || requested === items.length ? items.length : `${items.length}/${requested}`}</span></h3>
          {items.length ? <label className="rv-all">
            <input checked={selectedIds.length === items.length} disabled={busy || locked} onChange={(event) => select(items.map((item) => item.itemId), event.target.checked)}
              ref={(box) => { if (box) box.indeterminate = selectedIds.length > 0 && selectedIds.length < items.length }} type="checkbox" />
            Chọn tất cả
          </label> : null}
        </header>
        {rejected.length ? <details className="rv-rejected">
          <summary>{rejected.length} câu bị loại vì không đạt kiểm tra</summary>
          <ul>{rejected.map((entry, index) => <li key={`${entry.index}-${index}`}>{REJECTED_REASON_LABEL[entry.reason.split(':')[0]!] ?? 'Câu hỏi chưa đạt kiểm tra'}</li>)}</ul>
        </details> : null}
        {!items.length ? <p className="adm-muted">Không còn câu nào để duyệt.</p> : null}
        {items.map((item, index) => <article
          aria-label={`Câu ${index + 1}`}
          className={`rv-item${source && index === active ? ' is-active' : ''}${selected.has(item.itemId) ? ' is-selected' : ''}`}
          key={item.itemId}
          onClick={() => check(index)}
          onFocus={() => check(index)}
          ref={(card) => { if (card) cards.current.set(item.itemId, card); else cards.current.delete(item.itemId) }}
        >
          {editing === item.itemId
            ? <QuestionDraftItemEditor disabled={busy} index={index} item={item} onCancel={() => setEditing(null)} onSave={async (patch) => { const saved = await onEdit(item.itemId, patch as Record<string, unknown>); if (saved) setEditing(null); return saved }} />
            : <ReviewQuestion
              disabled={busy}
              errorNames={errorNames}
              evidenceMissing={sourceText !== '' && ranges[index] === null}
              item={item}
              locked={locked}
              number={index + 1}
              onEdit={() => setEditing(item.itemId)}
              onPoint={(knowledgePointId) => void onEdit(item.itemId, { knowledgePointId })}
              onRemove={() => void onRemove(item.itemId)}
              onSelect={(chosen) => select([item.itemId], chosen)}
              pointOptions={draft.knowledgePointOptions ?? []}
              selected={selected.has(item.itemId)}
            />}
        </article>)}
      </section>
    </div>
    <div className="adm-form-footer rv-footer">
      <button className="adm-btn adm-btn--danger" type="button" disabled={busy} onClick={() => void onReject()}>Từ chối lượt này</button>
      <button className="adm-btn adm-btn--primary" type="button" disabled={busy || locked || !selectedIds.length || (draft.sourceChanged && !acceptSourceChange)} onClick={() => void onApprove(selectedIds, acceptSourceChange)}>{selectedIds.length ? `Thêm ${selectedIds.length} câu vào ${targetLabel}` : `Thêm vào ${targetLabel}`}</button>
      {alternativeApprove ? <button className="adm-btn" type="button" disabled={busy || locked || !selectedIds.length} onClick={() => void alternativeApprove.run(selectedIds)}>{alternativeApprove.label}</button> : null}
    </div>
  </div>
}

/** The same selectable review surface for lesson and bank question drafts. */
export function QuestionDraftReview({ items, selected, disabled, onChange, actions }: {
  items: QuestionDraftItem[]
  selected: string[]
  disabled: boolean
  onChange: (ids: string[]) => void
  actions?: { onView: (index: number) => void; onEdit: (index: number) => void; onRemove: (index: number) => void }
}) {
  return <QuestionDraftItems actions={actions} disabled={disabled} items={items} onChange={onChange} selected={selected} />
}
