import { describe, expect, it } from 'vitest'
import type { WritingCorrection } from './writingApi'
import { certaintyOf, correctedEssay, errorNames, markEssay, segmentAt } from './writingResultModel'

const ESSAY = 'The chart shows sales. Sales rose to 40 in 2020. Sales fell to 10 in 2021. I think this is sad.'
const FELL = 'Sales fell to 10 in 2021.'

function correction(excerpt: string, suggestion: string, extra: Partial<WritingCorrection> = {}): WritingCorrection {
  return { excerpt, suggestion, category: 'GRAMMAR', ...extra }
}

describe('certaintyOf', () => {
  it('treats a correction without a certainty as an error, and reads a suggestion as one', () => {
    expect(certaintyOf(correction('a', 'b'))).toBe('ERROR')
    expect(certaintyOf(correction('a', 'b', { certainty: 'ERROR' }))).toBe('ERROR')
    expect(certaintyOf(correction('a', 'b', { certainty: 'SUGGESTION' }))).toBe('SUGGESTION')
  })
})

describe('markEssay', () => {
  const drawn = (segments: ReturnType<typeof markEssay>) => segments.filter((segment) => segment.sentence || segment.words)
  const covered = (segments: ReturnType<typeof markEssay>) => segments.map((segment) => [segment.text, segment.sentence?.number, segment.words?.number])

  it('cuts the essay at the range the server sent', () => {
    const segments = markEssay(ESSAY, [correction(FELL, 'Sales fell to 15 in 2021.', { start: 49, end: 74 })])

    expect(segments.map((segment) => segment.text).join('')).toBe(ESSAY)
    expect(drawn(segments)).toHaveLength(1)
    expect(drawn(segments)[0]).toMatchObject({ text: FELL, start: 49 })
  })

  it('marks the occurrence the server named when the same words appear twice', () => {
    const essay = 'It is good. It is good.'
    const segments = markEssay(essay, [correction('It is good.', 'It is fine.', { start: 12, end: 23 })])

    expect(covered(segments)).toEqual([['It is good. ', undefined, undefined], ['It is good.', 1, undefined]])
  })

  it('falls back to the first occurrence for a grade stored without a range, and for one that no longer reads as the excerpt', () => {
    expect(drawn(markEssay(ESSAY, [correction(FELL, 'x')]))[0]).toMatchObject({ text: FELL, start: 49 })
    expect(drawn(markEssay(ESSAY, [correction(FELL, 'x', { start: 0, end: 25 })]))[0]).toMatchObject({ text: FELL, start: 49 })
  })

  it('keeps the mistakes inside a sentence that is wrong as a whole: the sentence in one layer, the words in the other', () => {
    const essay = 'So car and bus is more popular than before.'
    const segments = markEssay(essay, [correction(essay, 'a', { category: 'TASK' }), correction('car and bus is', 'b'), correction('more popular than before', 'c', { category: 'VOCABULARY' })])

    expect(covered(segments)).toEqual([
      ['So ', 1, undefined], ['car and bus is', 1, 2], [' ', 1, undefined], ['more popular than before', 1, 3], ['.', 1, undefined],
    ])
    expect(segments.map((segment) => segment.ends.map((mark) => mark.number))).toEqual([[], [2], [], [3], [1]])
  })

  it('gives every mistake a number in the text when two share the same words or only partly overlap', () => {
    const same = markEssay('Now two year is long', [correction('two year is', 'a'), correction('two year is', 'b')])
    expect(same.flatMap((segment) => segment.ends.map((mark) => mark.number))).toEqual([1, 2])

    const partly = markEssay('Bus also go up 17', [correction('Bus also go up', 'a'), correction('go up 17', 'b')])
    expect(partly.map((segment) => segment.text)).toEqual(['Bus also ', 'go up', ' 17'])
    expect(partly.flatMap((segment) => segment.ends.map((mark) => mark.number))).toEqual([1, 2])
  })

  it('looks for words without a range from the mistake before them, not from the top of the essay', () => {
    const essay = 'I like car. People like car and bus.'
    const segments = markEssay(essay, [correction('People like car and bus.', 'a'), correction('car', 'b')])

    expect(drawn(segments).find((segment) => segment.words)?.start).toBe(24)
  })

  it('leaves out a correction whose excerpt is not in the essay, and keeps the essay whole', () => {
    const segments = markEssay(ESSAY, [correction('not written here', 'x'), correction('', 'y')])

    expect(segments).toEqual([{ text: ESSAY, start: 0, ends: [] }])
  })

  it('returns no segments for an empty essay', () => {
    expect(markEssay('', [correction('a', 'b')])).toEqual([])
  })
})

describe('correctedEssay', () => {
  it('puts each suggestion in place of the words it replaces and marks what changed', () => {
    const segments = correctedEssay(ESSAY, [correction(FELL, 'Sales fell to 15 in 2021.', { start: 49, end: 74 })])

    expect(segments.map((segment) => segment.text).join('')).toBe(ESSAY.replace(FELL, 'Sales fell to 15 in 2021.'))
    expect(segments.filter((segment) => segment.changed).map((segment) => segment.text)).toEqual(['Sales fell to 15 in 2021.'])
  })

  it('keeps the words the grader says to take out, marked as removed, instead of dropping them silently', () => {
    const segments = correctedEssay(ESSAY, [correction('I think this is sad.', '', { start: 75, end: 95 })])

    expect(segments.at(-1)).toEqual({ text: 'I think this is sad.', changed: true, removed: true })
    expect(segments.map((segment) => segment.text).join('')).toBe(ESSAY)
  })

  it('leaves the essay as it is when no correction can be placed', () => {
    expect(correctedEssay(ESSAY, [correction('not written here', 'x')])).toEqual([{ text: ESSAY, changed: false }])
  })
})

describe('segmentAt', () => {
  it('finds the segment that holds an excerpt, and none for text the essay lacks', () => {
    const segments = markEssay(ESSAY, [correction(FELL, 'x', { start: 49, end: 74 })])

    expect(segmentAt(segments, ESSAY, 'Sales rose')?.start).toBe(0)
    expect(segmentAt(segments, ESSAY, 'fell to 10')?.start).toBe(49)
    expect(segmentAt(segments, ESSAY, 'absent')).toBeNull()
    expect(segmentAt(segments, ESSAY, '')).toBeNull()
  })
})

describe('errorNames', () => {
  it('reads names from the groups and the corrections of the result', () => {
    const names = errorNames(
      [correction('a', 'b', { errorCode: 'TENSE', errorName: 'Thì' }), correction('c', 'd', { errorCode: 'NO_NAME' })],
      [{ errorCode: 'ARTICLE', errorName: 'Mạo từ', count: 1, severity: 2 }, { errorCode: 'BARE', count: 1, severity: 1 }],
    )

    expect(names.get('TENSE')).toBe('Thì')
    expect(names.get('ARTICLE')).toBe('Mạo từ')
    expect(names.has('NO_NAME')).toBe(false)
    expect(names.has('BARE')).toBe(false)
  })
})
