import { fireEvent, render, screen, within } from '@/test/render'
import { describe, expect, it, vi } from 'vitest'
import { KnowledgePointSelect } from './KnowledgePointSelect'

const points = [
  { id: 'detail', code: 'READING_DETAIL', name: 'Tìm thông tin cụ thể' },
  { id: 'forms', code: 'WORD_FORMS', name: 'Word forms' },
]

describe('KnowledgePointSelect', () => {
  it('picks a point in a popup, found by name without Vietnamese marks', async () => {
    const onChange = vi.fn()
    render(<KnowledgePointSelect description="Câu 1" onChange={onChange} points={points} value={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Điểm kiến thức: Không gắn' }))
    const popup = await screen.findByRole('dialog', { name: 'Chọn điểm kiến thức' })
    fireEvent.change(within(popup).getByLabelText('Tìm điểm kiến thức'), { target: { value: 'thong tin' } })
    expect(within(popup).queryByRole('button', { name: /Word forms/ })).not.toBeInTheDocument()
    fireEvent.click(within(popup).getByRole('button', { name: /Tìm thông tin cụ thể/ }))
    expect(onChange).toHaveBeenCalledWith('detail')
    expect(screen.queryByRole('dialog', { name: 'Chọn điểm kiến thức' })).not.toBeInTheDocument()
  })

  it('removes the point, and changes nothing when the current one is picked again', async () => {
    const onChange = vi.fn()
    render(<KnowledgePointSelect description="Câu 1" onChange={onChange} points={points} value="forms" />)
    const open = () => fireEvent.click(screen.getByRole('button', { name: 'Điểm kiến thức: Word forms' }))
    open()
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Word forms/ }))
    expect(onChange).not.toHaveBeenCalled()
    open()
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Không gắn' }))
    expect(onChange).toHaveBeenCalledWith(null)
  })
})
