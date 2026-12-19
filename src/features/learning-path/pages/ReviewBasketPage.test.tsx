import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/toast/ToastProvider'
import type { BasketOptionalItem, BasketReason, ErrorPattern, ReviewBasket } from '~types/learningPath'
import { learningApi } from '../api'
import { ReviewBasketPage } from './ReviewBasketPage'

vi.mock('../api', async () => ({
  ...await import('../api/apiError'),
  learningApi: { getReviewBasket: vi.fn(), startBasketReview: vi.fn(), getErrorPatterns: vi.fn() },
}))

function item(name: string, reason: BasketReason, patch: Partial<BasketOptionalItem> = {}): BasketOptionalItem {
  return {
    knowledgePointId: `kp-${name}`, code: name.toUpperCase(), name, skill: 'READING', tier: 'PRIORITY', mastery: 0.3,
    dueAt: null, reason, hasUnrevealedSet: true, reviewId: null, ...patch,
  }
}

function renderBasket(basket: Partial<ReviewBasket>) {
  vi.mocked(learningApi.getReviewBasket).mockResolvedValue({ required: [], consolidate: [], due: [], weak: [], ...basket })
  return render(
    <ToastProvider>
      <MemoryRouter><ReviewBasketPage /></MemoryRouter>
    </ToastProvider>,
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('ResizeObserver', class { observe() {}; disconnect() {}; unobserve() {} })
})

describe('ReviewBasketPage reasons', () => {
  it('says why an unblocked or decayed point is in the basket, but not what the weak heading already says', async () => {
    renderBasket({
      weak: [
        item('passive', 'PRIORITY', { tier: 'PRIORITY', mastery: 0.47 }),
        item('tense', 'UNBLOCKED', { reviewId: 'rev-1', tier: 'INSUFFICIENT' }),
      ],
      due: [item('articles', 'DECAYED', { tier: 'INSUFFICIENT' })],
    })

    const weak = await screen.findByRole('region', { name: /Cần ưu tiên/ })
    expect(within(weak).queryByText('Còn yếu')).not.toBeInTheDocument()
    // The heading names the PRIORITY tier, so only the other point keeps a tier chip.
    expect(within(weak).getAllByText('Chưa đủ dữ liệu')).toHaveLength(1)
    expect(within(weak).getByText('Bài ôn chưa đạt')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: /Đến hạn ôn/ })).getByText('Lâu chưa ôn')).toBeInTheDocument()
  })

  it('adds no reason chip for a point whose tier already says it', async () => {
    renderBasket({ consolidate: [item('lexis', 'CONSOLIDATE', { tier: 'CONSOLIDATE', mastery: 0.7 })] })

    const section = await screen.findByRole('region', { name: /Nên củng cố/ })
    expect(within(section).queryByText('Còn yếu')).not.toBeInTheDocument()
    expect(within(section).queryByText('Lâu chưa ôn')).not.toBeInTheDocument()
  })

  it('resumes an unblocked review instead of starting a new one', async () => {
    renderBasket({ weak: [item('tense', 'UNBLOCKED', { reviewId: 'rev-1' })] })

    expect(await screen.findByRole('link', { name: /Tiếp tục ôn/ })).toHaveAttribute('href', '/learn/reviews/rev-1')
  })

  it('cannot start a weak point that has no unseen set', async () => {
    renderBasket({ weak: [item('passive', 'PRIORITY', { hasUnrevealedSet: false })] })

    expect(await screen.findByRole('button', { name: 'Bắt đầu ôn' })).toBeDisabled()
    expect(screen.getByText('Chưa có bộ đề mới')).toBeInTheDocument()
  })
})

describe('ReviewBasketPage required reviews', () => {
  const required = { reviewId: 'rev-1', knowledgePointId: 'kp-1', code: 'DR', name: 'Ý chính', lessonId: null, skill: 'READING' }

  it('shows how well the learner holds a required point, like the other groups do', async () => {
    renderBasket({ required: [{ ...required, tier: 'PRIORITY', mastery: 0.25 }] })

    const section = await screen.findByRole('region', { name: /Bắt buộc/ })
    expect(within(section).getByRole('img', { name: /Mức thành thạo 25%/ })).toBeInTheDocument()
    expect(within(section).getByText('Cần làm trước')).toBeInTheDocument()
  })

  it('keeps the percentage but not the tier chip when a required point has too little data', async () => {
    renderBasket({ required: [{ ...required, tier: 'INSUFFICIENT', mastery: 0.25 }] })

    const section = await screen.findByRole('region', { name: /Bắt buộc/ })
    expect(within(section).getByRole('img', { name: /25%/ })).toBeInTheDocument()
    expect(within(section).queryByText('Chưa đủ dữ liệu')).not.toBeInTheDocument()
  })

  it('shows no percentage for a required point without any evidence', async () => {
    renderBasket({ required: [{ ...required, tier: null, mastery: null }] })

    const section = await screen.findByRole('region', { name: /Bắt buộc/ })
    expect(within(section).queryByRole('img')).not.toBeInTheDocument()
    expect(within(section).getByRole('link', { name: /Làm bài ôn/ })).toBeInTheDocument()
  })
})

function pattern(code: string, patch: Partial<ErrorPattern> = {}): ErrorPattern {
  return {
    errorCode: code, errorName: `Lỗi ${code}`, fixHint: 'Tìm câu nêu ý chung.', skills: ['READING'],
    trapKnowledgePointId: `trap-${code}`, parentKnowledgePointId: `kp-${code}`, timesMade: 4,
    lastMadeAt: '2026-12-18T14:54:39Z', tier: 'PRIORITY', mastery: 0.19, fixed: false, ...patch,
  }
}

function renderErrors(patterns: ErrorPattern[], basket: Partial<ReviewBasket> = {}) {
  vi.mocked(learningApi.getReviewBasket).mockResolvedValue({ required: [], consolidate: [], due: [], weak: [], ...basket })
  vi.mocked(learningApi.getErrorPatterns).mockResolvedValue(patterns)
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/review-basket?tab=errors']}><ReviewBasketPage /></MemoryRouter>
    </ToastProvider>,
  )
}

describe('ReviewBasketPage error codes tab', () => {
  it('groups mistakes by the tier of their own point and counts how often each was made', async () => {
    renderErrors([
      pattern('DETAIL_AS_MAIN_IDEA'),
      pattern('TFNG_FALSE_AS_NG', { tier: 'INSUFFICIENT', mastery: 0, timesMade: 2 }),
      pattern('KEYWORD_MATCH_ONLY', { tier: 'MAINTAIN', mastery: 0.9, fixed: true }),
    ])

    const priority = await screen.findByRole('region', { name: /Cần ưu tiên/ })
    expect(within(priority).getByText('Lỗi DETAIL_AS_MAIN_IDEA')).toBeInTheDocument()
    expect(within(priority).getByText('Mắc 4 lần')).toBeInTheDocument()
    expect(within(priority).getByRole('button', { name: 'Ôn lỗi này' })).toBeEnabled()
    expect(within(screen.getByRole('region', { name: /Đang theo dõi/ })).getByText('Mắc 2 lần')).toBeInTheDocument()
    const fixed = screen.getByRole('region', { name: /Đã khắc phục/ })
    expect(within(fixed).getByText('Lỗi KEYWORD_MATCH_ONLY')).toBeInTheDocument()
    expect(within(fixed).queryByRole('button')).not.toBeInTheDocument()
  })

  it('resumes the review already open on the mistake\'s point, a required one first', async () => {
    renderErrors([pattern('DETAIL_AS_MAIN_IDEA')], {
      required: [{ reviewId: 'rev-9', knowledgePointId: 'kp-DETAIL_AS_MAIN_IDEA', code: 'DR', name: 'Ý chính', lessonId: null, skill: 'READING', tier: null, mastery: null }],
    })

    const priority = await screen.findByRole('region', { name: /Cần ưu tiên/ })
    expect(within(priority).getByRole('link', { name: /Làm bài ôn/ })).toHaveAttribute('href', expect.stringContaining('rev-9'))
    expect(within(priority).queryByRole('button', { name: 'Ôn lỗi này' })).not.toBeInTheDocument()
  })

  it('says nothing was recorded yet when the learner has made no counted mistake', async () => {
    renderErrors([])
    expect(await screen.findByText('Chưa ghi nhận lỗi nào')).toBeInTheDocument()
  })
})
