import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AiReferenceNote } from './AiReferenceNote'

describe('AiReferenceNote', () => {
  it('says the result is a reference only, with no advice or button when the learner has no way to a teacher', () => {
    render(<AiReferenceNote />)
    const note = screen.getByRole('note')
    expect(note).toHaveTextContent('Kết quả do AI chấm, chỉ mang tính tham khảo. AI có thể chấm lệch so với giám khảo IELTS.')
    expect(note).not.toHaveTextContent('giáo viên')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('adds the sentence about this result, the way to a teacher and the action that leads there', async () => {
    const onClick = vi.fn()
    render(<AiReferenceNote detail="Bản ghi âm khó nghe." advice="Hãy chọn giáo viên chấm." action={{ label: 'Xem gói Premium', onClick }} />)
    expect(screen.getByRole('note')).toHaveTextContent('giám khảo IELTS. Bản ghi âm khó nghe. Hãy chọn giáo viên chấm.')
    await userEvent.click(screen.getByRole('button', { name: 'Xem gói Premium' }))
    expect(onClick).toHaveBeenCalledOnce()
  })
})
