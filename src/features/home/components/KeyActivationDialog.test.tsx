import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/toast/ToastProvider'
import { AccessApiError, type AccessClient } from '../accessApi'
import { POINT_PRODUCTS } from '../pricingData'
import { KeyActivationDialog } from './KeyActivationDialog'

function open(activateKey = vi.fn()) {
  render(
    <ToastProvider>
      <MemoryRouter>
        <KeyActivationDialog product={POINT_PRODUCTS[0]} isLoggedIn client={{ activateKey } as unknown as AccessClient}
          onClose={() => undefined} onActivated={() => undefined} returnFocus={() => undefined} />
      </MemoryRouter>
    </ToastProvider>,
  )
  return activateKey
}

const field = () => screen.getByRole('textbox', { name: 'Mã kích hoạt' })
const boxes = () => screen.getAllByTestId('key-box').map((box) => box.textContent).join('')

describe('KeyActivationDialog', () => {
  it('spreads a pasted code over one box per character and sends it with its dashes', async () => {
    const activateKey = open(vi.fn().mockResolvedValue({ productType: 'POINTS', pointsGranted: 50 }))

    await userEvent.click(field())
    await userEvent.paste(' ip-abcd-2345-wxyz ')
    expect(screen.getAllByTestId('key-box')).toHaveLength(12)
    expect(boxes()).toBe('ABCD2345WXYZ')

    await userEvent.click(screen.getByRole('button', { name: 'Kích hoạt' }))
    expect(activateKey).toHaveBeenCalledWith('IP-ABCD-2345-WXYZ', expect.any(String))
    expect(await screen.findByText('+50 Points')).toBeInTheDocument()
  })

  it('takes a typed prefix as the fixed one', async () => {
    open()

    await userEvent.type(field(), 'IPAB')

    expect(boxes()).toBe('AB')
  })

  it('does not send an unfinished code', async () => {
    const activateKey = open()

    await userEvent.type(field(), 'ABCD')
    await userEvent.click(screen.getByRole('button', { name: 'Kích hoạt' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Nhập đủ 12 ký tự của mã.')
    expect(activateKey).not.toHaveBeenCalled()
  })

  it('shows what the server answers as a toast and keeps the code', async () => {
    open(vi.fn().mockRejectedValue(new AccessApiError('Mã kích hoạt đã được sử dụng.', 409)))

    await userEvent.type(field(), 'ABCD2345WXYZ')
    await userEvent.click(screen.getByRole('button', { name: 'Kích hoạt' }))

    expect(await screen.findByText('Mã kích hoạt đã được sử dụng.')).toBeInTheDocument()
    expect(boxes()).toBe('ABCD2345WXYZ')
  })
})
