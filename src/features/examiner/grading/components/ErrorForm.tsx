import { useId, useState, type FormEvent } from 'react'
import { z } from 'zod'
import { AdminField } from '@/features/admin/components/AdminField'
import { requiredChoice, requiredText } from '@/lib/validation/fields'
import { useFormErrors } from '@/lib/validation/useFormErrors'
import type { ErrorType } from '@/features/admin/error-types/types'
import { ErrorCatalogPicker } from './ErrorCatalogPicker'
import { buildAnnotation, EXCERPT_MAX, SUGGESTION_MAX, type Range } from '../lib/annotations'
import type { Annotation } from '../types'

const errorFormSchema = z.object({
  excerpt: requiredText('Đoạn có lỗi', EXCERPT_MAX),
  code: requiredChoice('loại lỗi'),
  suggestion: requiredText('Gợi ý sửa', SUGGESTION_MAX),
})

/**
 * Marks one error: the quoted text (taken from the selection, or typed or pasted), what kind of error it is, and the
 * examiner's own correction. The kind of error is chosen from the error-type catalogue, never typed.
 */
export function ErrorForm({ essay, annotations, errorTypes, selection, onAdd }: {
  essay: string
  annotations: readonly Annotation[]
  errorTypes: readonly ErrorType[]
  selection: Range | null
  onAdd: (annotation: Annotation, type: ErrorType) => void
}) {
  const selected = selection ? essay.slice(selection.start, selection.end) : ''
  const [excerpt, setExcerpt] = useState(selected)
  const [code, setCode] = useState('')
  const [picked, setPicked] = useState<ErrorType | null>(null)
  const [suggestion, setSuggestion] = useState('')
  /** What the essay says against the quoted text (not found, already marked); it belongs under the excerpt. */
  const [excerptProblem, setExcerptProblem] = useState<string | null>(null)
  const form = useFormErrors(errorFormSchema, { excerpt, code, suggestion })
  const codeErrorId = useId()

  const chosen = picked ?? errorTypes.find((type) => type.code === code)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!form.validate()) return
    if (!chosen) return
    const useSelection = selection !== null && excerpt === selected
    const result = buildAnnotation(essay, annotations, { excerpt, start: useSelection ? selection.start : null, errorCode: code, suggestion })
    if (!result.ok) { setExcerptProblem(result.message); return }
    onAdd(result.annotation, chosen)
    setExcerpt('')
    setSuggestion('')
    setExcerptProblem(null)
    form.reset()
  }

  return (
    <form aria-label="Ghi nhận lỗi" className="adm-eg-error-form" noValidate onSubmit={submit}>
      <AdminField label="Đoạn có lỗi (bôi đen trong bài, hoặc dán vào đây)" {...form.field('excerpt')} error={form.field('excerpt').error ?? excerptProblem ?? undefined}>
        <input className="adm-input" maxLength={EXCERPT_MAX} onChange={(event) => { setExcerpt(event.target.value); setExcerptProblem(null) }} value={excerpt} />
      </AdminField>
      <fieldset className={`eg-errors__group adm-field${form.field('code').error ? ' is-invalid' : ''}`}
        aria-invalid={form.field('code').error ? true : undefined} aria-required={form.field('code').required}
        aria-describedby={form.field('code').error ? codeErrorId : undefined} tabIndex={-1} onBlur={form.field('code').onTouch}>
        <legend>Loại lỗi{form.field('code').required ? <span aria-hidden="true" className="adm-required" /> : null}</legend>
        <ErrorCatalogPicker skill="WRITING" selected={code ? [code] : []} onChoose={(type) => { setCode(type.code); setPicked(type) }} />
        {chosen ? <p className="adm-muted">Đã chọn: {chosen.name} · {chosen.code}</p> : null}
        {form.field('code').error ? <p className="adm-field__error" id={codeErrorId} role="alert">{form.field('code').error}</p> : null}
      </fieldset>
      {chosen?.fixHint ? <p className="adm-muted">{chosen.fixHint}</p> : null}
      <AdminField label="Gợi ý sửa" {...form.field('suggestion')}>
        <input className="adm-input" maxLength={SUGGESTION_MAX} onChange={(event) => setSuggestion(event.target.value)} value={suggestion} />
      </AdminField>
      <button className="adm-btn adm-btn--primary" type="submit">Thêm lỗi</button>
    </form>
  )
}
