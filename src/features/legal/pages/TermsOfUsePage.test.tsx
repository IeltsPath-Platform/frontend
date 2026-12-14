import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { TermsOfUsePage } from './TermsOfUsePage'

vi.mock('@/components/SiteNavbar', () => ({
  SiteNavbar: () => <header data-testid="site-navbar" />,
}))

function renderPage() {
  return render(
    <MemoryRouter>
      <TermsOfUsePage />
    </MemoryRouter>,
  )
}

describe('TermsOfUsePage', () => {
  it('shows the terms with the operator and a way to reach them', () => {
    renderPage()

    expect(screen.getByRole('heading', { level: 1, name: 'Điều khoản sử dụng' })).toBeInTheDocument()
    expect(screen.getByText(/mã số\s+thuế 0110883975/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'theenglishspace01@gmail.com' })).toHaveAttribute(
      'href',
      'mailto:theenglishspace01@gmail.com',
    )
  })

  it('states the daily teacher grading allowance per package and that it resets each day', () => {
    renderPage()

    expect(screen.getByText(/30 ngày có 4 lượt giáo viên chấm mỗi ngày.*90 ngày có 8 lượt mỗi ngày/)).toBeInTheDocument()
    expect(screen.getByText(/00:00 mỗi ngày bạn có lại đủ lượt, lượt chưa dùng không cộng dồn/)).toBeInTheDocument()
  })

  it('says a credit of an earlier day becomes a bonus credit and that the daily allowance is spent first', () => {
    renderPage()

    expect(screen.getByText(/lượt đã dùng từ ngày trước trở thành một lượt bù.*hết hạn cùng gói/)).toBeInTheDocument()
    expect(screen.getByText(/hạn mức của ngày được dùng trước, lượt bù chỉ được dùng khi đã hết lượt trong ngày/)).toBeInTheDocument()
  })

  it('explains the grading window and that scores are practice results', () => {
    renderPage()

    expect(screen.getByText(/Giáo viên có tối đa 48 giờ để chấm/)).toBeInTheDocument()
    expect(screen.getByText(/không phải kết quả thi IELTS chính thức/)).toBeInTheDocument()
  })

  it('links to the privacy policy', () => {
    renderPage()

    expect(screen.getByRole('link', { name: 'Chính sách bảo mật' })).toHaveAttribute('href', '/privacy')
  })
})
