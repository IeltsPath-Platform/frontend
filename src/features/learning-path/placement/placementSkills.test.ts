import { describe, expect, it } from 'vitest'
import { writingMinWords } from './placementSkills'

describe('writingMinWords', () => {
  it('uses the length the exam states', () => {
    expect(writingMinWords(['Spend about 20 minutes. Write at least 80 words.', null], false)).toBe(80)
    expect(writingMinWords([null, 'Summarise the table. Write At Least 100 words.'], true)).toBe(100)
  })

  it('falls back to the IELTS minimum of the task', () => {
    expect(writingMinWords(['Spend about 20 minutes on this task.', undefined], true)).toBe(150)
    expect(writingMinWords([null], false)).toBe(250)
  })
})
