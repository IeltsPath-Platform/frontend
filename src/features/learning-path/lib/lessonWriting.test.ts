import { describe, expect, it } from 'vitest'
import type { EssayBlockData, EssayChecklistResult } from '~types/learningPath'
import {
  canSendWriting,
  checklistRows,
  gradingCostLabel,
  highlightSegments,
  isWritingDone,
  masteryWarning,
  needsMasteryWarning,
  splitEssayParts,
  wordCheck,
  wordRangeLabel,
  writingBlockState,
} from './lessonWriting'

function block(latest: EssayBlockData['latest']): EssayBlockData {
  return {
    id: 'b1', sortOrder: 1, type: 'ESSAY', questionVersionId: 'q1', prompt: 'Prompt', task: 'SHORT', format: 'PARAGRAPH',
    minWords: 30, maxWords: 60, passBand: null, checklist: [], images: [], sampleAnswer: null, latest,
  }
}

const latest = (status: string): EssayBlockData['latest'] => ({ id: 's1', status, overallBand: null, passed: null })

describe('state of a writing block', () => {
  it('names what the learner sees: not written, grading, graded, with an examiner', () => {
    expect(writingBlockState(null)).toBe('NOT_WRITTEN')
    expect(writingBlockState(latest('GRADING'))).toBe('GRADING')
    expect(writingBlockState(latest('PAYMENT_PENDING'))).toBe('GRADING')
    expect(writingBlockState(latest('GRADED'))).toBe('GRADED')
    expect(writingBlockState(latest('AWAITING_EXAMINER'))).toBe('AWAITING_EXAMINER')
  })

  it('leaves a failed grading as not written, so the learner writes again', () => {
    expect(writingBlockState(latest('FAILED'))).toBe('NOT_WRITTEN')
  })

  it('counts a graded essay and one at an examiner as done, and nothing else', () => {
    expect(isWritingDone(block(latest('GRADED')))).toBe(true)
    expect(isWritingDone(block(latest('AWAITING_EXAMINER')))).toBe(true)
    expect(isWritingDone(block(latest('GRADING')))).toBe(false)
    expect(isWritingDone(block(latest('FAILED')))).toBe(false)
    expect(isWritingDone(block(null))).toBe(false)
    expect(isWritingDone(block({ id: 's1', status: 'AWAITING_EXAMINER', overallBand: null, passed: null,
      examinerFallbackAvailable: true }))).toBe(false)
  })
})

describe('word range', () => {
  it('checks a count against the range of the prompt', () => {
    expect(wordCheck(29, 30, 60)).toBe('short')
    expect(wordCheck(30, 30, 60)).toBe('ok')
    expect(wordCheck(60, 30, 60)).toBe('ok')
    expect(wordCheck(61, 30, 60)).toBe('long')
    expect(wordCheck(500, null, null)).toBe('ok')
  })

  it('words the range the way the prompt gives it', () => {
    expect(wordRangeLabel(30, 60)).toBe('Từ 30 đến 60 từ')
    expect(wordRangeLabel(150, null)).toBe('Tối thiểu 150 từ')
    expect(wordRangeLabel(null, 60)).toBe('Tối đa 60 từ')
    expect(wordRangeLabel(null, null)).toBe('')
  })

  it('sends a short answer only inside its range and a whole essay once there is some text', () => {
    const short = { task: 'SHORT' as const, minWords: 3, maxWords: 8 }
    expect(canSendWriting(short, '', 0)).toBe(false)
    expect(canSendWriting(short, 'one two', 2)).toBe(false)
    expect(canSendWriting(short, 'one two three', 3)).toBe(true)
    expect(canSendWriting(short, 'a b c d e f g h i', 9)).toBe(false)
    const essay = { task: 'TASK_2' as const, minWords: 250, maxWords: null }
    expect(canSendWriting(essay, '   ', 0)).toBe(false)
    expect(canSendWriting(essay, 'short text', 2)).toBe(true)
  })
})

describe('cost and the warning before a submission that does not count', () => {
  it('shows Miễn phí for Premium and the points otherwise, and nothing while the price is unknown', () => {
    expect(gradingCostLabel(3, true)).toBe('Miễn phí')
    expect(gradingCostLabel(null, true)).toBe('Miễn phí')
    expect(gradingCostLabel(3, false)).toBe('3 điểm')
    expect(gradingCostLabel(null, false)).toBeNull()
  })

  it('warns for a revision and for an essay the server says does not count, but not for a first essay', () => {
    expect(needsMasteryWarning({ revision: true, countsForMastery: true })).toBe(true)
    expect(needsMasteryWarning({ revision: false, countsForMastery: false })).toBe(true)
    expect(needsMasteryWarning({ revision: false, countsForMastery: true })).toBe(false)
    expect(needsMasteryWarning({ revision: false, countsForMastery: undefined })).toBe(false)
    expect(needsMasteryWarning({ revision: false, countsForMastery: null })).toBe(false)
  })

  it('names the cost, and leaves it out for Premium', () => {
    expect(masteryWarning(3, false)).toBe('Bài này mất 3 điểm và không tính vào mastery — chỉ để luyện và nhận nhận xét.')
    expect(masteryWarning(3, true)).toBe('Bài này không tính vào mastery — chỉ để luyện và nhận nhận xét.')
    expect(masteryWarning(null, false)).toContain('không tính vào mastery')
  })
})

describe('checklist rows', () => {
  const result = (over: Partial<EssayChecklistResult>): EssayChecklistResult => ({
    code: 'C1', criterion: null, judgment: 'PASS', excerpt: null, reason: null, fix: null, knowledgePointId: null, ...over,
  })

  it('takes the wording of an item from the grade, then from the prompt, then from its code', () => {
    const rows = checklistRows(
      [result({ code: 'C1', criterion: 'Từ grade' }), result({ code: 'C2' }), result({ code: 'C9' })],
      [{ code: 'C1', criterion: 'Từ đề' }, { code: 'C2', criterion: 'Từ đề 2' }],
    )
    expect(rows.map((row) => row.text)).toEqual(['Từ grade', 'Từ đề 2', 'C9'])
  })

  it('has no rows for a grade without a checklist', () => {
    expect(checklistRows(undefined, [])).toEqual([])
  })
})

describe('highlightSegments', () => {
  it('marks each quoted excerpt where it stands in the text', () => {
    const segments = highlightSegments('There is many trees in the city.', [
      { excerpt: 'There is many trees', tone: 'fail' },
      { excerpt: 'the city', tone: 'pass' },
    ])
    expect(segments).toEqual([
      { text: 'There is many trees', tone: 'fail' },
      { text: ' in ', tone: null },
      { text: 'the city', tone: 'pass' },
      { text: '.', tone: null },
    ])
  })

  it('leaves a quotation that is not in the text, or empty, unmarked', () => {
    expect(highlightSegments('Hello world', [{ excerpt: 'missing', tone: 'fail' }, { excerpt: null, tone: 'pass' }, { excerpt: '  ', tone: 'pass' }]))
      .toEqual([{ text: 'Hello world', tone: null }])
  })

  it('does not mark a quotation that overlaps an earlier one twice', () => {
    const segments = highlightSegments('abcdef', [{ excerpt: 'abcd', tone: 'fail' }, { excerpt: 'cdef', tone: 'pass' }])
    expect(segments).toEqual([{ text: 'abcd', tone: 'fail' }, { text: 'ef', tone: null }])
  })

  it('gives an empty text no segment', () => {
    expect(highlightSegments('', [])).toEqual([])
  })
})

describe('splitEssayParts', () => {
  it('puts an essay back into the parts it is written in, keeping extra paragraphs in the last', () => {
    expect(splitEssayParts('One\n\nTwo\n\nThree\n\nFour\n\nFive', 4)).toEqual(['One', 'Two', 'Three', 'Four\n\nFive'])
    expect(splitEssayParts('Only one', 4)).toEqual(['Only one', '', '', ''])
    expect(splitEssayParts('A\n\nB', 1)).toEqual(['A\n\nB'])
  })
})
