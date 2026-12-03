import { describe, expect, it } from 'vitest'
import { feedPathForScope } from './feedNavigation'

describe('feedPathForScope', () => {
  it('keeps all as the default route', () => {
    expect(feedPathForScope('ALL')).toBe('/community')
  })

  it('encodes following scope in the URL', () => {
    expect(feedPathForScope('FOLLOWING')).toBe('/community?tab=following')
  })
})
