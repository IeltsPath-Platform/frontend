import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openPracticeTab, readPracticeOrigin } from './practiceTab'

const state = (pointName: string) => ({ freePractice: { pointName, pointCode: 'TA', backTo: '/learn/placement/results/a1', backLabel: 'Kết quả bài viết' } })

describe('opening a practice set in a tab of its own', () => {
  beforeEach(() => { localStorage.clear() })
  afterEach(() => { vi.restoreAllMocks() })

  it('opens the set and leaves its name and the way back for the new tab', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue({ opener: window } as unknown as Window)

    expect(openPracticeTab('/learn/practice/p1', state('Từ nối'))).toBe(true)

    expect(open).toHaveBeenCalledExactlyOnceWith('/learn/practice/p1', '_blank')
    expect(readPracticeOrigin('p1')).toEqual(state('Từ nối').freePractice)
    expect(readPracticeOrigin('p2')).toBeUndefined()
  })

  it('says when the browser blocked the tab', () => {
    vi.spyOn(window, 'open').mockReturnValue(null)

    expect(openPracticeTab('/learn/practice/p1', state('Từ nối'))).toBe(false)
  })

  it('keeps only the latest sets', () => {
    vi.spyOn(window, 'open').mockReturnValue({} as Window)

    for (let index = 0; index < 25; index += 1) openPracticeTab(`/learn/practice/p${index}`, state(`Bộ ${index}`))

    expect(readPracticeOrigin('p24')?.pointName).toBe('Bộ 24')
    expect(readPracticeOrigin('p0')).toBeUndefined()
  })
})
