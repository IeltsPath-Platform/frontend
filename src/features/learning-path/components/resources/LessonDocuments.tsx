import { Download, FileText } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { MouseEvent } from 'react'
import type { LessonDocumentItem, LessonSlideItem } from '~types/lesson'
import { StatusArt } from '@/components/StatusArt'

/** An uploaded file's link is signed for 15 minutes; past this age a click reloads the list instead of opening it. */
export const DOCUMENT_LINK_MAX_AGE_MS = 10 * 60 * 1000

const NO_SLIDES: readonly LessonSlideItem[] = []

export function LessonDocuments({ documents, slides = NO_SLIDES, onRefresh }: {
  documents: readonly LessonDocumentItem[]
  /** The lesson's slide files, offered for download ahead of the other documents. */
  slides?: readonly LessonSlideItem[]
  /** Fetches the lesson's resources again, which signs fresh links. */
  onRefresh?: () => void
}) {
  const loadedAt = useRef(0)
  useEffect(() => { loadedAt.current = Date.now() }, [documents, slides])

  const files = [...slides, ...documents]
  if (files.length === 0) return <StatusArt compact kind="empty" title="Bài học này chưa có tài liệu." />

  function openOrRefresh(event: MouseEvent) {
    if (!onRefresh || Date.now() - loadedAt.current <= DOCUMENT_LINK_MAX_AGE_MS) return
    event.preventDefault()
    onRefresh()
  }

  return (
    <ul className="lp-res-docs">
      {files.map((doc) => (
        <li key={doc.id}>
          <a className="lp-res-doc" href={doc.url} target="_blank" rel="noopener noreferrer" onClick={openOrRefresh}>
            <FileText aria-hidden="true" size={18} />
            <span>{doc.title}</span>
            <span className="lp-res-doc__action"><Download aria-hidden="true" size={15} />Tải về</span>
          </a>
        </li>
      ))}
    </ul>
  )
}
