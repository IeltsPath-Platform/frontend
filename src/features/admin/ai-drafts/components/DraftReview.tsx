import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Pencil, Trash2 } from 'lucide-react'
import type { QuestionDraftItem, ReviewDraft } from '../types'
import { QuestionDraftItemEditor } from './QuestionDraftItemEditor'
import { QuestionDraftItems } from './QuestionDraftItems'
import { REJECTED_REASON_LABEL } from '../lib/aiDraftLabels'
import { findEvidenceRange } from '../lib/evidenceRange'
import '../drafts.css'

function sourceText(draft: ReviewDraft) {
  const source = draft.request.source
  if (source && typeof source === 'object' && 'text' in source && typeof source.text === 'string') return source.text
  return ''
}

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
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [editing, setEditing] = useState<string | null>(null)
  const [acceptSourceChange, setAcceptSourceChange] = useState(false)
  const [viewingId, setViewingId] = useState<string | null>(null)
  const mark = useRef<HTMLElement | null>(null)
  const items: QuestionDraftItem[] = draft.result?.items ?? []
  const rejected = draft.result?.rejected ?? []
  const selectedItems = items.filter((item) => selected.has(item.itemId))
  const source = sourceText(draft)
  const hasSource = typeof draft.request.source === 'object' && draft.request.source !== null
  const pointOptions = draft.knowledgePointOptions ?? []
  const viewing = items.find((item) => item.itemId === viewingId)
  const range = useMemo(() => findEvidenceRange(source, viewing?.evidence), [source, viewing?.evidence])
  useEffect(() => { mark.current?.scrollIntoView?.({ block: 'nearest' }) }, [range])
  return <div className="adm-section-ai-review">
    <div className="adm-section-ai-review__summary"><strong>{draft.result?.requested === undefined ? `Dùng được ${items.length}` : `Yêu cầu ${draft.result.requested}, dùng được ${items.length}`}</strong>
      {rejected.length ? <ul>{rejected.map((entry, index) => <li key={`${entry.index}-${index}`}>Câu {entry.index + 1}: {REJECTED_REASON_LABEL[entry.reason.split(':')[0]!] ?? 'Câu hỏi chưa đạt kiểm tra'}</li>)}</ul> : null}
    </div>
    {draft.sourceChanged ? <label className="adm-section-ai-review__warning"><input type="checkbox" checked={acceptSourceChange} onChange={(event) => setAcceptSourceChange(event.target.checked)} /> Nguồn đã thay đổi. Tôi đã đối chiếu câu hỏi với nguồn hiện tại.</label> : null}
    {draft.sectionState !== 'OK' ? <p className="adm-alert adm-alert--error" role="alert">Nơi sẽ thêm câu hỏi hoặc nguồn của câu hỏi đã thay đổi. Chỉ có thể từ chối lượt này.</p> : null}
    <div className={`adm-section-ai-review__columns${hasSource ? '' : ' adm-section-ai-review__columns--single'}`}>
      {hasSource ? <section className="adm-section-ai-review__source" aria-label="Nguồn dùng để tạo câu hỏi"><h3>Nguồn</h3><pre>{!source ? 'Nguồn không còn khả dụng.' : range ? <>{source.slice(0, range[0])}<mark className="adm-section-ai-review__mark" ref={mark}>{source.slice(range[0], range[1])}</mark>{source.slice(range[1])}</> : source}</pre></section> : null}
      <section className="adm-section-ai-review__items" aria-label="Câu hỏi được tạo"><h3>Câu hỏi</h3>
        {!items.length ? <p className="adm-muted">Không còn câu nào để duyệt.</p> : null}
        {items.map((item, index) => <article className="adm-section-ai-review__item" key={item.itemId}>
          {editing === item.itemId ? <QuestionDraftItemEditor item={item} index={index} disabled={busy} onCancel={() => setEditing(null)} onSave={async (patch) => { const saved = await onEdit(item.itemId, patch as Record<string, unknown>); if (saved) setEditing(null); return saved }} /> : <>
            <label className="adm-section-ai-review__pick"><input type="checkbox" checked={selected.has(item.itemId)} disabled={busy || draft.sectionState !== 'OK'} onChange={(event) => setSelected((current) => { const next = new Set(current); if (event.target.checked) next.add(item.itemId); else next.delete(item.itemId); return next })} /> Chọn câu {index + 1}</label>
            <button className="adm-section-ai-review__stem" type="button" aria-pressed={viewingId === item.itemId} onClick={() => setViewingId(item.itemId)}>{item.stem}</button>
            {item.options.map((option) => <p className="adm-muted" key={option.optionKey}>{option.optionKey}. {option.content}{item.answerSpec.type === 'CHOICE' && item.answerSpec.correct === option.optionKey ? ' ✓' : ''}</p>)}
            {item.answerSpec.type === 'FILL' ? <p>Đáp án: {item.answerSpec.accepted.join(' · ')}</p> : null}
            {item.evidence ? <p className="adm-section-ai-review__evidence">“{item.evidence}”</p> : null}
            <p className="adm-muted">{item.explanation}</p>
            {pointOptions.length ? <label className="adm-section-ai-review__point"><span>Điểm kiến thức</span><select className="adm-select" value={item.knowledgePointId ?? ''} disabled={busy || draft.sectionState !== 'OK'} onChange={(event) => void onEdit(item.itemId, { knowledgePointId: event.target.value || null })}><option value="">Không gắn</option>{pointOptions.map((point) => <option key={point.id} value={point.id}>{point.name}</option>)}</select></label> : null}
            <div className="adm-package-actions"><button className="adm-btn adm-btn--small" type="button" disabled={busy} onClick={() => setEditing(item.itemId)}><Pencil size={14} aria-hidden="true" /> Sửa</button><button className="adm-btn adm-btn--small adm-btn--danger" type="button" disabled={busy} aria-label={`Bỏ câu ${index + 1}`} onClick={() => void onRemove(item.itemId)}><Trash2 size={14} aria-hidden="true" /> Bỏ</button></div>
          </>}
        </article>)}
      </section>
    </div>
    <div className="adm-form-footer">
      <button className="adm-btn adm-btn--danger" type="button" disabled={busy} onClick={() => void onReject()}>Từ chối lượt này</button>
      <button className="adm-btn adm-btn--primary" type="button" disabled={busy || draft.sectionState !== 'OK' || !selectedItems.length || (draft.sourceChanged && !acceptSourceChange)} onClick={() => void onApprove(selectedItems.map((item) => item.itemId), acceptSourceChange)}><Check size={16} aria-hidden="true" /> Thêm {selectedItems.length} câu vào {targetLabel}</button>
      {alternativeApprove ? <button className="adm-btn" type="button" disabled={busy || draft.sectionState !== 'OK' || !selectedItems.length} onClick={() => void alternativeApprove.run(selectedItems.map((item) => item.itemId))}>{alternativeApprove.label}</button> : null}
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
