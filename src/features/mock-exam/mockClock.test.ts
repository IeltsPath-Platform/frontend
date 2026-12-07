import { describe, expect, it } from 'vitest'
import { secondsLeft, warningFor, warningText } from './mockClock'

describe('secondsLeft', () => {
  const deadline = Date.parse('2026-12-01T10:00:00Z')
  const serverNow = Date.parse('2026-12-01T09:00:00Z')

  it('counts down from the server time, adding only what the browser measured since', () => {
    expect(secondsLeft(deadline, serverNow, 1_000, 1_000)).toBe(3600)
    expect(secondsLeft(deadline, serverNow, 1_000, 61_000)).toBe(3540)
  })

  it('ignores how far the browser clock is from the server', () => {
    // The browser thinks it is years later, but only the elapsed time matters.
    const receivedAt = Date.parse('2030-01-01T00:00:00Z')
    expect(secondsLeft(deadline, serverNow, receivedAt, receivedAt + 30_000)).toBe(3570)
  })

  it('rounds a started second up and never goes below zero', () => {
    expect(secondsLeft(deadline, deadline - 1_500, 0, 0)).toBe(2)
    expect(secondsLeft(deadline, deadline + 5_000, 0, 0)).toBe(0)
  })
})

describe('warningFor', () => {
  it('stays quiet until ten minutes are left', () => {
    expect(warningFor(601)).toBeNull()
    expect(warningFor(600)).toBe('ten')
    expect(warningFor(301)).toBe('ten')
  })

  it('turns urgent at five minutes and is over at zero', () => {
    expect(warningFor(300)).toBe('five')
    expect(warningFor(1)).toBe('five')
    expect(warningFor(0)).toBe('over')
  })

  it('words the two warnings and nothing else', () => {
    expect(warningText('ten')).toMatch(/10 phút/)
    expect(warningText('five')).toMatch(/5 phút/)
    expect(warningText(null)).toBeNull()
    expect(warningText('over')).toBeNull()
  })
})
