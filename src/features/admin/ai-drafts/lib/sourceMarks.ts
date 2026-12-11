export type EvidenceRange = readonly [start: number, end: number]

export interface SourcePiece {
  text: string
  /** The questions, by position, whose evidence covers this piece. */
  questions: number[]
  /** The questions whose evidence begins here: their numbers are written in front of the piece. */
  starts: number[]
  /** The name in front of a line of a transcript, such as "Receptionist:". */
  speaker: boolean
}

/** "Receptionist:", "Mr. Baker:" at the start of a line; at most four words, so a sentence with a colon is left alone. */
const SPEAKER = /^[ \t]*(\p{Lu}[\p{L}\p{N}.'’-]*(?: [\p{L}\p{N}.'’-]+){0,3}:)(?=\s)/gmu

/**
 * Cuts the source where an evidence or a speaker name begins or ends, so every piece is drawn one way. Evidence of two
 * questions may overlap: the shared words are then one piece that belongs to both.
 */
export function sourcePieces(source: string, ranges: readonly (EvidenceRange | null)[], transcript: boolean): SourcePiece[] {
  const speakers: EvidenceRange[] = transcript
    ? Array.from(source.matchAll(SPEAKER), (match) => {
      const start = match.index + match[0].length - match[1]!.length
      return [start, start + match[1]!.length] as const
    })
    : []
  const cuts = new Set([0, source.length])
  for (const range of [...ranges, ...speakers]) if (range) { cuts.add(range[0]); cuts.add(range[1]) }
  const points = [...cuts].sort((left, right) => left - right)
  return points.slice(0, -1).map((start, index) => {
    const end = points[index + 1]!
    const covers = (range: EvidenceRange | null) => range !== null && range[0] <= start && end <= range[1]
    return {
      text: source.slice(start, end),
      questions: ranges.flatMap((range, question) => (covers(range) ? [question] : [])),
      starts: ranges.flatMap((range, question) => (range?.[0] === start ? [question] : [])),
      speaker: speakers.some(covers),
    }
  })
}
