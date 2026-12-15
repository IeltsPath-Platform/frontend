import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { useCursorList } from '../../lib/useCursorList'
import { useAdminResource } from '../../lib/useAdminResource'
import { InfiniteCount, InfiniteSentinel } from '../../components/InfiniteSentinel'
import { AdminError } from '../../components/AdminState'
import { adminVocabularyApi } from '../adminVocabularyApi'

/** `emptyLabel` is what shows with no topic: "Mọi chủ đề" for a filter, "Chưa chọn chủ đề" inside a form. */
export function TopicSearchPicker({ value, onChange, emptyLabel = 'Mọi chủ đề' }: { value: string; onChange: (id: string) => void; emptyLabel?: string }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const panelId = useId()
  const topics = useCursorList(`topic-picker:${q}`, (cursor, signal) => adminVocabularyApi.topics({ q }, cursor, signal))
  const selected = useAdminResource(`selected-topic:${value}`, (signal) => value ? adminVocabularyApi.topicsByIds([value], signal) : Promise.resolve([]))
  const chosen = topics.items.find((row) => row.id === value) ?? selected.data?.[0]
  const label = chosen?.nameVi || chosen?.name || (value ? 'Đang tải…' : emptyLabel)

  const close = () => {
    setOpen(false)
    setQ('')
  }

  const choose = (id: string) => {
    onChange(id)
    close()
    trigger.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    searchInput.current?.focus()
    const outside = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) close()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        close()
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('mousedown', outside)
    // Capture on window: it runs before the dialog's own Esc handler, so Esc closes only this list, not the whole form.
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('mousedown', outside)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open])

  return (
    <div
      className="adm-topic-picker"
      ref={root}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close()
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="adm-select adm-topic-picker__trigger"
        aria-label={`Chủ đề: ${label}`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <span className="adm-topic-picker__value">{label}</span>
        <ChevronDown className="adm-topic-picker__chevron" aria-hidden="true" size={16} />
      </button>
      {open ? (
        <div className="adm-topic-picker__panel" id={panelId}>
          <input
            ref={searchInput}
            className="adm-input adm-topic-picker__search"
            aria-label="Tìm chủ đề từ vựng"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.preventDefault()
            }}
            placeholder="Mã hoặc tên chủ đề"
          />
          {topics.status === 'error' ? <AdminError message={topics.error ?? 'Không tải được chủ đề.'} onRetry={topics.reload} /> : null}
          <button className="adm-topic-picker__clear" type="button" onClick={() => choose('')}>
            Bỏ chọn chủ đề
          </button>
          {topics.status === 'loading' ? <p className="adm-topic-picker__status" role="status">Đang tải chủ đề…</p> : null}
          {selected.status === 'error' ? <AdminError message={selected.error ?? 'Không tải được chủ đề đã chọn.'} onRetry={selected.reload} /> : null}
          <div className="adm-topic-picker__list" role="group" aria-label="Chọn chủ đề từ vựng">
            {topics.items.map((row) => (
              <button
                className="adm-topic-picker__option"
                key={row.id}
                type="button"
                aria-pressed={row.id === value}
                onClick={() => choose(row.id)}
              >
                <span className="adm-topic-picker__option-label">{row.nameVi || row.name}</span>
                {row.id === value ? <Check aria-hidden="true" size={16} /> : null}
              </button>
            ))}
            <InfiniteCount items={topics.items.length} total={topics.total} noun="chủ đề" />
            <InfiniteSentinel
              hasMore={topics.hasMore}
              loadingMore={topics.loadingMore}
              moreError={topics.moreError}
              itemCount={topics.items.length}
              onReachEnd={topics.loadMore}
              onRetry={topics.retryMore}
              resetKey={q}
              noun="chủ đề"
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}
