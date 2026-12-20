import { categoryOf, fixId } from './writingFixes'
import { certaintyOf, type EssayMark, type EssaySegment } from './writingResultModel'

const toneOf = (mark: EssayMark) => categoryOf(mark.correction.category).tone

/**
 * The learner's essay with its mistakes drawn in two layers: a sentence that is wrong as a whole is underlined, the words that
 * are wrong in it are highlighted, each in the colour of its category. Picking a stretch opens the mistake of its words, or of
 * its sentence where no words are marked; the number after each mistake opens that one, also where several overlap.
 */
export function MarkedEssay({ segments, activeNumber, focus, onPick }: {
  segments: readonly EssaySegment[]
  activeNumber?: number
  /** A passage quoted elsewhere on the page that the learner asked to see. */
  focus: { start: number; end: number } | null
  onPick: (number: number) => void
}) {
  // The stretches of the picked mistake: one can be cut into several by the mistakes inside it.
  const active = segments.flatMap((segment) => segment.ends).find((mark) => mark.number === activeNumber)
  const within = (segment: EssaySegment, range: { start: number; end: number } | null | undefined) =>
    !!range && segment.start < range.end && segment.start + segment.text.length > range.start

  return segments.map((segment) => {
    const { sentence, words } = segment
    const picked = words ?? sentence
    const state = within(segment, active) ? ' is-active' : within(segment, focus) ? ' is-focus' : ''
    const id = `wr-seg-${segment.start}`
    if (!picked) return <span className={state.trim() || undefined} id={id} key={segment.start}>{segment.text}</span>
    const classes = [
      'wr-hl',
      sentence && `is-sentence wr-hl--${toneOf(sentence)}`,
      words && `wr-hl--fill-${toneOf(words)}`,
      certaintyOf(picked.correction) === 'SUGGESTION' && 'is-suggestion',
    ].filter(Boolean).join(' ')
    return (
      <mark className={classes + state} id={id} key={segment.start} onClick={() => onPick(picked.number)} title="Bấm để xem giải thích lỗi này">
        {segment.text}
        {segment.ends.map((mark) => (
          <button
            aria-controls={fixId(mark.number)} aria-label={`Xem lỗi ${mark.number}`} className={`wr-hl__no${mark.number === activeNumber ? ' is-picked' : ''}`}
            key={mark.number} onClick={(event) => { event.stopPropagation(); onPick(mark.number) }} type="button"
          >
            {mark.number}
          </button>
        ))}
      </mark>
    )
  })
}
