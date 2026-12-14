import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { PrivacyPolicyPage } from './PrivacyPolicyPage'

vi.mock('@/components/SiteNavbar', () => ({
  SiteNavbar: () => <header data-testid="site-navbar" />,
}))

function renderPage() {
  return render(
    <MemoryRouter>
      <PrivacyPolicyPage />
    </MemoryRouter>,
  )
}

describe('PrivacyPolicyPage', () => {
  it('shows the policy with the operator and a way to reach them', () => {
    renderPage()

    expect(screen.getByRole('heading', { level: 1, name: 'Chính sách bảo mật' })).toBeInTheDocument()
    expect(screen.getByText(/mã số thuế\s+0110883975/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'theenglishspace01@gmail.com' })).toHaveAttribute(
      'href',
      'mailto:theenglishspace01@gmail.com',
    )
  })

  it('names who receives learner work and how long it is kept', () => {
    renderPage()

    expect(screen.getByText(/Microsoft Azure Speech/)).toBeInTheDocument()
    expect(screen.getByText(/Bản ghi âm Speaking: tự động xóa sau 90 ngày/)).toBeInTheDocument()
    expect(screen.getByText(/xóa sau 365 ngày/)).toBeInTheDocument()
  })

  it('links to the account deletion page', () => {
    renderPage()

    expect(screen.getByRole('link', { name: 'Xóa tài khoản' })).toHaveAttribute('href', '/account/delete')
  })
})
