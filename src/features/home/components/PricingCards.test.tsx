import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Subscription } from '../accessApi'
import { PricingCards } from './PricingCards'

function subscription(bonus: number): Subscription {
  return {
    id: 's', userId: 'u', planId: 'p', planCode: 'PREMIUM', planName: 'Premium', status: 'ACTIVE',
    startsAt: '2026-12-01T00:00:00Z', endsAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    humanGradingCreditsTotal: 4, humanGradingCreditsUsed: 1, remainingCredits: 3 + bonus,
    humanGradingBonusCredits: bonus, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z',
  }
}

function renderCards(bonus: number) {
  return render(
    <PricingCards isLoggedIn accessStatus="ready" subscription={subscription(bonus)}
      onRetryAccess={() => {}} onActivate={() => {}} />,
  )
}

describe('the credits shown for the current Premium package', () => {
  it('says how many of them are bonus credits', () => {
    renderCards(2)

    expect(screen.getByText(/5 lượt chấm giáo viên còn lại hôm nay \(gồm 2 lượt bù\)/)).toBeInTheDocument()
  })

  it('says nothing about bonus credits when there are none', () => {
    renderCards(0)

    expect(screen.getByText(/3 lượt chấm giáo viên còn lại hôm nay/)).not.toHaveTextContent('lượt bù')
  })
})
