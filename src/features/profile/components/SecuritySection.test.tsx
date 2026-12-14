import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PASSWORD_LENGTH_PLACEHOLDER } from '@/features/auth/lib/passwordRules'
import { SecuritySection } from './SecuritySection'

function typeNewPassword(value: string) {
  render(
    <SecuritySection
      hasPassword
      oauthIdentities={[]}
      onChangePassword={vi.fn()}
      onSetInitialPassword={vi.fn()}
      onShowToast={vi.fn()}
      onUnlinkOAuth={vi.fn()}
    />,
  )
  fireEvent.change(screen.getByPlaceholderText(PASSWORD_LENGTH_PLACEHOLDER), { target: { value } })
  return screen.getByText(/Độ mạnh:/)
}

describe('SecuritySection password strength', () => {
  it.each(['abc', 'abcdefg', 'Ab1!'])('rates the refused password %s as the weakest', (value) => {
    expect(typeNewPassword(value)).toHaveTextContent('Độ mạnh: Rất yếu')
  })

  it.each([
    ['abcdefgh', 'Rất yếu'],
    ['abcdefghij', 'Yếu'],
    ['Abcdefgh1!', 'Mạnh'],
  ])('rates %s as %s', (value, label) => {
    expect(typeNewPassword(value)).toHaveTextContent(`Độ mạnh: ${label}`)
  })
})
