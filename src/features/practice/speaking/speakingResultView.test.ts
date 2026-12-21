import { describe, expect, it } from 'vitest'
import { averageBand, bandComment, groupErrors, learnerIpa, parseSpeakingResult, soleWeakestCriterion, summaryLine, weakestCriteria, weakestCriterion, withoutCodes } from './speakingResultView'

describe('parseSpeakingResult', () => {
  it('reads a partly filled or wrongly typed result without throwing', () => {
    const view = parseSpeakingResult({
      overallBand: 'six', criteria: [{ code: 'FC', band: 6 }, { band: 5 }, { code: 'LR', band: '5' }],
      errors: [{ excerpt: '' }, { code: 'SPK_X', excerpt: 'hello', partNo: 2 }], weakWords: 'none',
    })

    expect(view.overallBand).toBeNull()
    expect(view.criteria.map((item) => [item.code, item.band])).toEqual([['FC', 6], ['LR', null]])
    expect(view.errors).toEqual([{ name: 'SPK_X', partNo: 2, excerpt: 'hello', suggestion: '' }])
    expect(view.weakWords).toEqual([])
    expect(view.label).toBe('Điểm ước lượng để luyện tập')
  })

  it('drops an error code written inside the feedback and keeps the sentence', () => {
    const view = parseSpeakingResult({
      criteria: [{
        code: 'LR', band: 5, comment: 'Đoạn một.\n\nSPK_L1_TRANSLATION - dịch từng chữ.',
        strengths: ['Có collocation tốt'],
        weaknesses: ['SPK_REPAIR_FAILURE — khi không tìm được từ, thí sinh bỏ lửng', 'Thiếu đuôi số nhiều (SPK_PLURAL_ENDING) ở 2 chỗ', 'Không có mã'],
      }],
      summary: 'SPK_WORD_FORM: sai dạng từ ở 3 chỗ',
    })

    expect(view.criteria[0].weaknesses).toEqual(['Khi không tìm được từ, thí sinh bỏ lửng', 'Thiếu đuôi số nhiều ở 2 chỗ', 'Không có mã'])
    expect(view.criteria[0].comment).toBe('Đoạn một.\n\nDịch từng chữ.')
    expect(view.summary).toBe('Sai dạng từ ở 3 chỗ')
    expect(withoutCodes('Không có mã nào')).toBe('Không có mã nào')
  })

  it('knows speech that was not English from the reason of a band limit, not from its wording', () => {
    const limit = (reason: string) => ({ reason, cap: 2, message: 'Bài nói có đoạn không phải tiếng Anh nên band bị giới hạn.' })

    expect(parseSpeakingResult({ bandLimits: [limit('TOO_SHORT'), limit('NOT_ENGLISH')] }).notEnglish).toBe(true)
    expect(parseSpeakingResult({ bandLimits: [limit('TOO_SHORT'), limit('OFF_TOPIC')] }).notEnglish).toBe(false)
    expect(parseSpeakingResult({ bandLimits: [] }).notEnglish).toBe(false)
    expect(parseSpeakingResult({}).notEnglish).toBe(false)
  })

  it.each([[7, 1], [8, 2], [11, 1], [12, 2], [13, 3]])('shows part %i of an exam as Speaking part %i', (stored, part) => {
    const view = parseSpeakingResult({
      partNotes: [{ partNo: stored, note: 'Ngắn' }], errors: [{ code: 'SPK_X', excerpt: 'hello', partNo: stored }],
      transcripts: [{ partNo: stored, questionNo: 2, transcript: 'x' }],
    })

    expect(view.partNotes[0].partNo).toBe(part)
    expect(view.errors[0].partNo).toBe(part)
    expect(view.transcripts[0]).toMatchObject({ partNo: part, questionNo: 1 })
  })

  it('keeps the part and question numbers of a result already numbered within Speaking', () => {
    const view = parseSpeakingResult({ transcripts: [{ partNo: 3, questionNo: 2, transcript: 'x' }] })
    expect(view.transcripts[0]).toMatchObject({ partNo: 3, questionNo: 2 })
  })

  it('tolerates a missing result altogether', () => {
    expect(parseSpeakingResult(null).criteria).toEqual([])
    expect(parseSpeakingResult(undefined).transcripts).toEqual([])
  })
})

describe('weakestCriterion and averageBand', () => {
  const criteria = parseSpeakingResult({ criteria: [{ code: 'FC', band: 6 }, { code: 'LR', band: 4.5 }, { code: 'GRA', band: 5 }] }).criteria

  it('finds the lowest band', () => expect(weakestCriterion(criteria)?.code).toBe('LR'))
  it('has no weakest one with a single graded criterion', () => expect(weakestCriterion(criteria.slice(0, 1))).toBeNull())
  const of = (...bands: number[]) => parseSpeakingResult({
    criteria: bands.map((band, index) => ({ code: ['FC', 'LR', 'GRA', 'PR'][index], band })),
  }).criteria

  it('calls a criterion the weakest only when no other shares its band', () => {
    expect(soleWeakestCriterion(of(5, 4, 5, 7))?.code).toBe('LR')
    expect(soleWeakestCriterion(of(5, 6, 5, 7))).toBeNull()
  })
  it('finds every criterion that shares the lowest band, not just the first', () => {
    expect(weakestCriteria(of(5, 5, 5, 7)).map((item) => item.code)).toEqual(['FC', 'LR', 'GRA'])
    expect(weakestCriteria(of(5, 6, 5, 7)).map((item) => item.code)).toEqual(['FC', 'GRA'])
  })
  it('marks none when every criterion has the same band, so nothing is picked by position', () => {
    expect(weakestCriteria(of(6, 6, 6, 6))).toEqual([])
    expect(weakestCriterion(of(6, 6, 6, 6))).toBeNull()
  })
  it('still opens on the first of the weakest ones', () => expect(weakestCriterion(of(6, 5, 5, 7))?.code).toBe('LR'))

  it('rounds the mean to the nearest half band, so 5.17 is 5', () => expect(averageBand(criteria)).toBe(5))
  it('rounds below a quarter down: 5.125 is 5, never 5.1', () => expect(averageBand(of(5, 5, 5, 5.5))).toBe(5))
  it('rounds a quarter up to the next half band', () => expect(averageBand(of(5, 5, 5, 6))).toBe(5.5))
  it('rounds three quarters up to the next whole band', () => expect(averageBand(of(5, 6, 6, 6))).toBe(6))
  it('has no average without bands', () => expect(averageBand([])).toBeNull())
})

describe('groupErrors', () => {
  const error = (name: string, excerpt: string, partNo: number | null = 1) => ({ name, partNo, excerpt, suggestion: `fix ${excerpt}` })

  it('puts every place of one kind of mistake under one name, keeping the order they first appear', () => {
    const groups = groupErrors([
      error('Sai thì', 'I go yesterday'), error('Mạo từ', 'I have dog'), error('Sai thì', 'she visit last year', 2),
    ])

    expect(groups.map((group) => group.name)).toEqual(['Sai thì', 'Mạo từ'])
    expect(groups[0].items.map((item) => item.excerpt)).toEqual(['I go yesterday', 'she visit last year'])
    expect(groups[0].items[1].partNo).toBe(2)
  })

  it('has no group without errors', () => expect(groupErrors([])).toEqual([]))
})

describe('bandComment', () => {
  it('speaks differently to a high and a low band', () => {
    expect(bandComment(8)).not.toBe(bandComment(4))
  })
})

describe('summaryLine', () => {
  it('keeps the first sentence only', () => expect(summaryLine('Câu còn ngắn. Từ nối cơ bản.')).toBe('Câu còn ngắn.'))
  it('cuts a long sentence at a word and adds an ellipsis', () => {
    const line = summaryLine(`${'chữ '.repeat(60)}hết.`, 40)
    expect(line.endsWith('…')).toBe(true)
    expect(line.length).toBeLessThanOrEqual(41)
  })
  it('is empty for an empty comment', () => expect(summaryLine('')).toBe(''))
})

describe('learnerIpa', () => {
  it('writes the sounds as a learner dictionary does', () => {
    expect(['ɹ', 'ɚ', 'ɝ', 'ɡ'].map(learnerIpa)).toEqual(['r', 'ər', 'ɜr', 'g'])
    expect(['æ', 'ŋ', 'θ', 'tʃ'].map(learnerIpa)).toEqual(['æ', 'ŋ', 'θ', 'tʃ'])
  })

  it('applies to a result stored with the strict letters, in the words, the weak sounds and what was heard instead', () => {
    const view = parseSpeakingResult({
      pronunciation: { weakSounds: [{ symbol: 'ɹ', count: 2, accuracy: 23, heardAs: 'w', words: ['angry'], tip: '' }] },
      transcripts: [{ partNo: 1, questionNo: 1, words: [{ text: 'angry', accuracy: 20, errorType: null, sounds: [{ symbol: 'ɹ', accuracy: 23, heardAs: 'ɡ' }] }] }],
    })

    expect(view.weakSounds[0]!.symbol).toBe('r')
    expect(view.transcripts[0]!.words[0]!.sounds[0]).toEqual({ symbol: 'r', accuracy: 23, heardAs: 'g' })
  })
})
