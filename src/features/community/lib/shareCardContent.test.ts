import { describe, expect, it } from 'vitest'
import { describeShare } from './shareCardContent'

describe('describeShare', () => {
  it('writes the streak sentence from the value on the card', () => {
    expect(describeShare({ code: 'STREAK_30', value: 30 })).toMatchObject({ text: 'Đã đạt chuỗi 30 ngày học liên tiếp!', big: '30' })
  })

  it('covers every badge code the backend can share', () => {
    const codes = ['STREAK_7', 'STREAK_30', 'STREAK_100', 'KP_MAINTAIN_10', 'KP_MAINTAIN_50', 'LEVEL_10', 'QUESTS_30', 'FIRST_TOPIC_TEST', 'COURSE_PASSED']
    for (const code of codes) expect(describeShare({ code, value: null }).tone).not.toBe('generic')
  })

  it('falls back to a generic card for an unknown code or a missing share', () => {
    expect(describeShare({ code: 'SOMETHING_NEW', value: 5 }).text).toBe('Đạt thành tích mới!')
    expect(describeShare(null).text).toBe('Đạt thành tích mới!')
  })
})
