import { useState } from 'react'
import { ERROR_CATEGORY_LABEL } from '@/features/admin/error-types/lib/errorTypeLabels'
import type { ErrorType } from '@/features/admin/error-types/types'
import type { Range } from '../lib/annotations'
import type { Annotation, GradingEssay } from '../types'
import { AnnotatedEssay } from './AnnotatedEssay'
import { ErrorForm } from './ErrorForm'
import { PromptCard } from './PromptCard'

/**
 * The left side of every Writing grading screen: the prompt, the learner's essay to select errors in, the form that marks one
 * and the list of marked errors. The marked errors belong to the caller, which sends them with the review.
 */
export function EssayMarkingPane({ essay, errorTypes, annotations, onChange }: {
  essay: GradingEssay
  errorTypes: readonly ErrorType[]
  annotations: readonly Annotation[]
  onChange: (annotations: Annotation[]) => void
}) {
  const [selection, setSelection] = useState<Range | null>(null)
  const [pickedTypes, setPickedTypes] = useState<ErrorType[]>([])
  const typeOf = (code: string) => pickedTypes.find((type) => type.code === code) ?? errorTypes.find((type) => type.code === code)

  return (
    <>
      <PromptCard images={essay.images} prompt={essay.prompt} />
      <section className="adm-card">
        <h2>Bài làm của học viên</h2>
        <p className="adm-muted">Bôi đen đoạn có lỗi rồi điền form bên dưới. Chỉ đọc: bạn không sửa được nội dung bài làm.</p>
        <AnnotatedEssay annotations={annotations} essay={essay.essay} onSelect={setSelection} />
      </section>
      <section className="adm-card">
        <h2>Lỗi đã ghi nhận ({annotations.length})</h2>
        <ErrorForm
          annotations={annotations}
          errorTypes={errorTypes}
          essay={essay.essay}
          key={selection ? `${selection.start}-${selection.end}` : 'manual'}
          onAdd={(annotation, type) => {
            setPickedTypes((current) => [...current.filter((item) => item.code !== type.code), type])
            onChange([...annotations, annotation]); setSelection(null); window.getSelection()?.removeAllRanges()
          }}
          selection={selection} />
        {annotations.length === 0 ? <p className="adm-muted">Chưa ghi nhận lỗi nào.</p> : (
          <ol className="adm-eg-errors">
            {annotations.map((item, index) => {
              const type = typeOf(item.errorCode)
              return (
                <li key={`${item.start}-${item.end}`}>
                  <span className="adm-eg-errors__n">{index + 1}</span>
                  <span className="adm-badge" title={type ? ERROR_CATEGORY_LABEL[type.category] : undefined}>{type?.name ?? item.errorCode}</span>
                  <span className="adm-eg-errors__text"><s>{item.excerpt}</s> → <strong>{item.suggestion}</strong></span>
                  <button aria-label={`Xóa lỗi ${index + 1}`} className="adm-btn adm-btn--small" onClick={() => onChange(annotations.filter((_, at) => at !== index))} type="button">Xóa</button>
                </li>
              )
            })}
          </ol>
        )}
      </section>
    </>
  )
}
