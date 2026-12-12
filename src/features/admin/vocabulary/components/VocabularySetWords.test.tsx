import { fireEvent, render, screen, waitFor } from '@/test/render'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cursorPage } from '@/test/cursor-fixtures'
import { VocabularySetWords } from './VocabularySetWords'

const { search } = vi.hoisted(() => ({
  search: {
    words: vi.fn(),
    items: vi.fn(),
    addSetItem: vi.fn(),
    removeSetItem: vi.fn(),
    reorderVisible: vi.fn(),
  },
}))

vi.mock('../adminVocabularyApi', () => ({ adminVocabularyApi: search }))

describe('VocabularySetWords membership', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    search.words.mockResolvedValue(cursorPage([{ id: 'w1', lemma: 'climate', senses: [{ id: 's1', vietnameseMeaning: 'khí hậu' }] }]))
    search.items.mockResolvedValue(cursorPage([{ id: 'w2', lemma: 'habitat', senses: [{ id: 's2', vietnameseMeaning: 'môi trường sống' }] }]))
    search.addSetItem.mockResolvedValue(undefined)
    search.removeSetItem.mockResolvedValue(undefined)
  })

  it('adds one meaning without rewriting the other members of the set', async () => {
    const changed = vi.fn()
    render(<VocabularySetWords setId="set-1" onMembershipChanged={changed} />)
    await screen.findByText('climate')

    fireEvent.change(screen.getByLabelText('Tìm từ để thêm vào bộ'), { target: { value: 'habitat' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tìm từ' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Thêm habitat vào bộ' }))

    await waitFor(() => expect(search.addSetItem).toHaveBeenCalledWith('set-1', 's2'))
    expect(changed).toHaveBeenCalled()
  })

  it('removes only the chosen meaning', async () => {
    render(<VocabularySetWords setId="set-1" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Xóa climate (khí hậu) khỏi bộ' }))

    await waitFor(() => expect(search.removeSetItem).toHaveBeenCalledWith('set-1', 's1'))
    expect(search.addSetItem).not.toHaveBeenCalled()
  })

  it('offers nothing that can overwrite the set when its words fail to load', async () => {
    search.words.mockRejectedValue(new Error('Không tải được từ trong bộ.'))
    render(<VocabularySetWords setId="set-1" />)

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Lưu danh sách/ })).toBeNull()
  })
})
