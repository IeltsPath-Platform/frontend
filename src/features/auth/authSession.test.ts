import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getMyPointsMock, meMock, getProfileMock, tryRestoreSessionMock } = vi.hoisted(() => ({
  getMyPointsMock: vi.fn(),
  meMock: vi.fn(),
  getProfileMock: vi.fn(),
  tryRestoreSessionMock: vi.fn(),
}))

vi.mock('./api/accessApi', () => ({
  accessApi: { getMyPoints: getMyPointsMock },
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

import { clearAuthSession, hydrateAuthSession, reloadSessionPoints } from './authSession'

describe('authSession points hydration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    clearAuthSession()
    tryRestoreSessionMock.mockResolvedValue(true)
    getProfileMock.mockResolvedValue({ avatarReference: null })
    getMyPointsMock.mockResolvedValue({ userId: 'u-1', balance: 120, totalCredited: 120, totalDebited: 0 })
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
})
