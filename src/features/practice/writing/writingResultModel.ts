import type { WritingCorrection, WritingErrorGroup } from './writingApi'

/** A mistake where it sits in the essay. `number` is its place in the list of mistakes, from 1. */
export interface EssayMark {
  number: number
  correction: WritingCorrection
  start: number
  end: number
  /** A mistake of a whole sentence is underlined, one of a few words is highlighted, so both show on the same words. */
  layer: 'sentence' | 'words'
}

/** A stretch of the essay no mark begins or ends inside: `start` is its offset in the essay. */
export interface EssaySegment {
  text: string
  start: number
  /** The whole-sentence mistake and the mistake in the words that cover it; of several, the shortest. */
  sentence?: EssayMark
  words?: EssayMark
  /** The marks whose last words these are: their numbers follow the stretch. */
  ends: EssayMark[]
}

/**
 * A stretch of the corrected essay: `changed` is true where a suggestion replaced the learner's words. `removed` is true where
 * the grader only says to take them out; the text is then the learner's, so it can be shown struck through.
 */
export interface CorrectedSegment {
  text: string
  changed: boolean
  removed?: boolean
}

interface Placed {
  correction: WritingCorrection
  start: number
  end: number
}

/** A correction without a `certainty` is an ERROR; only the second prompt template can say SUGGESTION. */
export function certaintyOf(correction: Pick<WritingCorrection, 'certainty'>): 'ERROR' | 'SUGGESTION' {
  return correction.certainty === 'SUGGESTION' ? 'SUGGESTION' : 'ERROR'
}

/**
 * Where each correction is applied in the corrected essay. The range the server sent is used while it still reads as the excerpt; a grade
 * stored without a range falls back to the first occurrence. Of two corrections that overlap, the one that starts first is
 * placed and the other is left out (it still shows in the list of corrections).
 */
function place(essay: string, corrections: WritingCorrection[]): Placed[] {
  const found: Placed[] = []
  for (const correction of corrections) {
    if (!correction.excerpt) continue
    const { start, end } = correction
    if (start != null && end != null && essay.slice(start, end) === correction.excerpt) {
      found.push({ correction, start, end })
      continue
    }
    const at = essay.indexOf(correction.excerpt)
    if (at >= 0) found.push({ correction, start: at, end: at + correction.excerpt.length })
  }
  found.sort((a, b) => a.start - b.start)
  const placed: Placed[] = []
  let cursor = 0
  for (const item of found) {
    if (item.start < cursor) continue
    placed.push(item)
    cursor = item.end
  }
  return placed
}

/**
 * Every correction that is in the essay, also where they overlap. One the server gave no range (a second mistake in the same
 * words has none) is looked for from where the one before it starts, since the grader lists them in the order of the essay.
 */
function locate(essay: string, corrections: WritingCorrection[]): EssayMark[] {
  const found: Omit<EssayMark, 'layer'>[] = []
  let from = 0
  corrections.forEach((correction, index) => {
    const { excerpt, start, end } = correction
    if (!excerpt) return
    let at = start != null && end != null && essay.slice(start, end) === excerpt ? start : essay.indexOf(excerpt, from)
    if (at < 0) at = essay.indexOf(excerpt)
    if (at < 0) return
    from = at
    found.push({ number: index + 1, correction, start: at, end: at + excerpt.length })
  })
  const length = (mark: { start: number; end: number }) => mark.end - mark.start
  return found.map((mark) => {
    const holdsAnother = found.some((other) => other.start >= mark.start && other.end <= mark.end && length(other) < length(mark))
    return { ...mark, layer: holdsAnother || /[.!?]$/.test(mark.correction.excerpt.trim()) ? 'sentence' : 'words' }
  })
}

/** The essay cut wherever a mark begins or ends, each stretch with the marks over it. */
export function markEssay(essay: string, corrections: WritingCorrection[]): EssaySegment[] {
  const marks = locate(essay, corrections)
  const cuts = [...new Set([0, essay.length, ...marks.flatMap((mark) => [mark.start, mark.end])])].sort((a, b) => a - b)
  return cuts.slice(0, -1).map((start, index) => {
    const end = cuts[index + 1]!
    const over = marks.filter((mark) => mark.start <= start && mark.end >= end)
      .sort((a, b) => (a.end - a.start) - (b.end - b.start) || a.number - b.number)
    return {
      text: essay.slice(start, end),
      start,
      sentence: over.find((mark) => mark.layer === 'sentence'),
      words: over.find((mark) => mark.layer === 'words'),
      ends: marks.filter((mark) => mark.end === end)
        .sort((a, b) => Number(a.layer === 'sentence') - Number(b.layer === 'sentence') || a.number - b.number),
    }
  })
}

/** The essay with each placed suggestion in place of the words it replaces; nothing is written that the grader did not say. */
export function correctedEssay(essay: string, corrections: WritingCorrection[]): CorrectedSegment[] {
  const segments: CorrectedSegment[] = []
  let cursor = 0
  for (const { correction, start, end } of place(essay, corrections)) {
    if (start > cursor) segments.push({ text: essay.slice(cursor, start), changed: false })
    segments.push(correction.suggestion.trim()
      ? { text: correction.suggestion, changed: true }
      : { text: essay.slice(start, end), changed: true, removed: true })
    cursor = end
  }
  if (cursor < essay.length) segments.push({ text: essay.slice(cursor), changed: false })
  return segments
}

/** The segment that holds the first occurrence of `excerpt`, to scroll to; null when the essay does not contain it. */
export function segmentAt(segments: EssaySegment[], essay: string, excerpt: string): EssaySegment | null {
  const at = excerpt ? essay.indexOf(excerpt) : -1
  if (at < 0) return null
  return segments.find((segment) => at >= segment.start && at < segment.start + segment.text.length) ?? null
}

/** Display names for error codes, from what this result already carries. A code with no name is left to the caller. */
export function errorNames(corrections: WritingCorrection[], groups: WritingErrorGroup[]): Map<string, string> {
  const names = new Map<string, string>()
  for (const group of groups) if (group.errorName) names.set(group.errorCode, group.errorName)
  for (const correction of corrections) if (correction.errorCode && correction.errorName) names.set(correction.errorCode, correction.errorName)
  return names
}
