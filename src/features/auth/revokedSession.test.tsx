import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionsSection } from '@/features/profile/components/SessionsSection'
import { getAccessToken, setAccessToken } from '@/lib/httpClient'
import { RequireLearner } from './AuthGuards'
import { AuthProvider } from './AuthProvider'
import { clearAuthSession } from './authSession'

afterEach(() => {
  clearAuthSession()
  vi.unstubAllGlobals()
})

it('sends a signed-in learner to login when opening the profile after session revocation', async () => {
  const fetchMock = vi.fn<typeof fetch>(async (input) => {
    switch (new URL(String(input)).pathname) {
      case '/api/users/me':
        return Response.json({ id: 'learner', fullName: 'Học viên', email: 'learner@example.test', roles: [{ name: 'CUSTOMER' }] })
      case '/api/access/me/points': return Response.json({ balance: 0 })
      case '/api/access/me/subscription': return Response.json(null)
      case '/api/users/me/profile': return Response.json({ userId: 'learner', displayName: 'Học viên' })
      case '/api/users/me/sessions': return Response.json({ code: 'SESSION_REVOKED' }, { status: 401 })
      case '/auth/refresh': return Response.json({ message: 'Phiên đăng nhập đã hết hạn.' }, { status: 401 })
      default: throw new Error(`Unexpected request: ${input}`)
    }
  })
  vi.stubGlobal('fetch', fetchMock)
  setAccessToken('learner-access-token')
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={['/learn']}>
      <AuthProvider>
        <Routes>
          <Route path="/learn" element={<RequireLearner><Link to="/overview?tab=profile">Hồ sơ</Link></RequireLearner>} />
          <Route path="/overview" element={<RequireLearner><SessionsSection onShowToast={vi.fn()} /></RequireLearner>} />
          <Route path="/login" element={<h1>Đăng nhập</h1>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )

  await user.click(await screen.findByRole('link', { name: 'Hồ sơ' }))

  expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument()
  expect(getAccessToken()).toBeNull()
  expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/api/users/me/sessions'),
    expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer learner-access-token' }) }))
})
