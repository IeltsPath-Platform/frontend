const WORD = /[\p{L}\p{N}]+/gu

interface Word { text: string; start: number; end: number }

/** The words of a text with their positions, folded the way the server folds them: no accents, no letter case. */
function wordsOf(text: string): Word[] {
  return Array.from(text.matchAll(WORD), (match) => ({
    text: match[0].normalize('NFD').replace(/\p{M}+/gu, '').normalize('NFKC').toLowerCase(),
    start: match.index,
    end: match.index + match[0].length,
  }))
}

/**
 * Where the evidence quote sits in its source, as the start and end of the characters to mark, or null when it is not
 * there. Words are compared, so spacing, punctuation and letter case between the quote and the source do not matter.
 */
export function findEvidenceRange(source: string, evidence: string | null | undefined): readonly [number, number] | null {
  if (!evidence) return null
  const wanted = wordsOf(evidence)
  if (wanted.length === 0) return null
  const found = wordsOf(source)
  for (let first = 0; first + wanted.length <= found.length; first += 1) {
    if (wanted.every((word, offset) => found[first + offset]!.text === word.text)) {
      return [found[first]!.start, found[first + wanted.length - 1]!.end]
    }
  }
  return null
}
