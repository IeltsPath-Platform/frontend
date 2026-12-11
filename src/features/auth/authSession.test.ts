import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getMyPointsMock, getMySubscriptionMock, meMock, getProfileMock, tryRestoreSessionMock } = vi.hoisted(() => ({
  getMyPointsMock: vi.fn(),
  getMySubscriptionMock: vi.fn(),
  meMock: vi.fn(),
  getProfileMock: vi.fn(),
  tryRestoreSessionMock: vi.fn(),
}))

vi.mock('./api/accessApi', () => ({
  accessApi: { getMyPoints: getMyPointsMock, getMySubscription: getMySubscriptionMock },
}))

vi.mock('./api/authApi', () => ({
  authApi: { me: meMock, logout: vi.fn() },
}))

vi.mock('@/features/profile/api/profileApi', () => ({
  profileApi: { getProfile: getProfileMock },
}))

vi.mock('@/lib/httpClient', () => ({
  clearAccessToken: vi.fn(),
  setAccessToken: vi.fn(),
  tryRestoreSession: tryRestoreSessionMock,
}))

import { act, renderHook } from '@testing-library/react'
import { clearAuthSession, hydrateAuthSession, reloadSessionPoints, useAuthSession } from './authSession'

function watchTier() {
  const { result } = renderHook(() => useAuthSession())
  return () => result.current.tier
}

describe('authSession points hydration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    clearAuthSession()
    tryRestoreSessionMock.mockResolvedValue(true)
    getProfileMock.mockResolvedValue({ avatarReference: null })
    getMyPointsMock.mockResolvedValue({ userId: 'u-1', balance: 120, totalCredited: 120, totalDebited: 0 })
    getMySubscriptionMock.mockResolvedValue(null)
  })

  it('skips fetching points for staff accounts without CUSTOMER role', async () => {
    meMock.mockResolvedValue({
      id: 'admin-1',
      email: 'admin@example.com',
      fullName: 'Admin',
      roles: [{ id: 'r-1', name: 'ADMIN' }],
      hasPassword: true,
    })

    await hydrateAuthSession()
    await reloadSessionPoints()

    expect(getMyPointsMock).not.toHaveBeenCalled()
  })

  it('fetches points for learner accounts holding CUSTOMER role', async () => {
    meMock.mockResolvedValue({
      id: 'learner-1',
      email: 'learner@example.com',
      fullName: 'Learner',
      roles: [{ id: 'r-2', name: 'CUSTOMER' }],
      hasPassword: true,
    })

    await hydrateAuthSession()

    expect(getMyPointsMock).toHaveBeenCalledTimes(1)
  })

  const learner = {
    id: 'learner-1',
    email: 'learner@example.com',
    fullName: 'Learner',
    roles: [{ id: 'r-2', name: 'CUSTOMER' }],
    hasPassword: true,
  }

  it('marks a learner with an active subscription as PREMIUM', async () => {
    meMock.mockResolvedValue(learner)
    getMySubscriptionMock.mockResolvedValue({ status: 'ACTIVE', endsAt: new Date(Date.now() + 86_400_000).toISOString() })

    const tier = watchTier()

    await act(async () => { await hydrateAuthSession() })

    expect(tier()).toBe('PREMIUM')
  })

  it('keeps a learner without a subscription, or past its end, as FREE', async () => {
    meMock.mockResolvedValue(learner)
    const tier = watchTier()
    await act(async () => { await hydrateAuthSession() })
    expect(tier()).toBe('FREE')

    getMySubscriptionMock.mockResolvedValue({ status: 'ACTIVE', endsAt: new Date(Date.now() - 1000).toISOString() })
    await act(async () => { await reloadSessionPoints() })
    expect(tier()).toBe('FREE')
  })

  it('does not read a subscription for staff accounts', async () => {
    meMock.mockResolvedValue({ ...learner, roles: [{ id: 'r-1', name: 'ADMIN' }] })

    await hydrateAuthSession()

    expect(getMySubscriptionMock).not.toHaveBeenCalled()
  })
})
