import { describe, expect, it } from 'vitest'
import { describeShare } from './shareCardContent'

describe('describeShare', () => {
  it('writes the streak sentence from the value on the card', () => {
    expect(describeShare({ code: 'STREAK_30', value: 30 })).toMatchObject({ text: 'Đã đạt chuỗi 30 ngày học liên tiếp!', big: '30' })
  })

  it('covers every badge code the backend can share', () => {
    const codes = ['STREAK_3', 'STREAK_7', 'STREAK_365', 'KP_MAINTAIN_5', 'KP_MAINTAIN_200', 'LEVEL_5', 'LEVEL_50', 'QUESTS_10', 'QUESTS_300', 'FIRST_TOPIC_TEST', 'COURSE_PASSED']
    for (const code of codes) expect(describeShare({ code, value: null }).tone).not.toBe('generic')
  })

  it('takes the number from the code when the card carries no value', () => {
    expect(describeShare({ code: 'LEVEL_20', value: null })).toMatchObject({ text: 'Đã đạt cấp độ 20!', big: '20' })
  })

  it('falls back to a generic card for an unknown code or a missing share', () => {
    expect(describeShare({ code: 'SOMETHING_NEW', value: 5 }).text).toBe('Đạt thành tích mới!')
    expect(describeShare(null).text).toBe('Đạt thành tích mới!')
  })
})
