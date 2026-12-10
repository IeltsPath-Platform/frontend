import { useState } from 'react'
import { BookOpen, ChevronDown } from 'lucide-react'
import { VocabularyLookup } from '@/features/practice/writing/VocabularyLookup'

/**
 * The vocabulary lookup of a lesson's writing, a card of the side column under the lesson's contents. On a narrow screen
 * that column sits above the writing, so the card starts closed there.
 */
export function LessonLookupCard() {
  const [open, setOpen] = useState(() => window.matchMedia?.('(min-width: 1025px)').matches ?? true)
  return (
    <section className="lp-res-lookup" aria-label="Tra từ vựng">
      <button aria-expanded={open} className="lp-res-lookup__head" onClick={() => setOpen((value) => !value)} type="button">
        <BookOpen aria-hidden="true" size={16} />
        <span>Tra từ vựng</span>
        <ChevronDown aria-hidden="true" size={16} />
      </button>
      <div className="lp-res-lookup__body" hidden={!open}>
        <VocabularyLookup />
      </div>
    </section>
  )
}
