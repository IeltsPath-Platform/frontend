import { fireEvent, render, screen, waitFor } from '@/test/render'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LessonEditor } from '../types'
import { LessonAudioModal } from './LessonAudioModal'

const { addLessonAudio, uploadAudio, readAudioSeconds } = vi.hoisted(() => ({ addLessonAudio: vi.fn(), uploadAudio: vi.fn(), readAudioSeconds: vi.fn() }))
vi.mock('../api/lessonApi', () => ({ addLessonAudio }))
vi.mock('../../packages/api/packageApi', () => ({ uploadAudio }))
vi.mock('../lib/audioDuration', () => ({ readAudioSeconds }))
vi.mock('../lib/useLessonPoints', () => ({ useLessonPoints: (lesson: LessonEditor) => lesson.knowledgePointIds.map((id) => ({ id, label: `Điểm ${id}` })) }))

const mp3 = new File(['sound'], 'names.mp3', { type: 'audio/mpeg' })

function open(knowledgePointIds = ['kp1', 'kp2']) {
  const onSaved = vi.fn()
  const lesson: LessonEditor = {
    id: 'l1', topicId: 't1', code: 'L1', title: 'Names', summary: '', summaryMarkdown: '', sortOrder: 1, status: 'DRAFT',
    estimatedMinutes: null, knowledgePointIds, knowledgePoints: [], blocks: [],
  }
  const view = render(<LessonAudioModal lesson={lesson} onClose={vi.fn()} onSaved={onSaved} />)
  return { onSaved, view }
}
const choose = (file: File) => fireEvent.change(screen.getByLabelText('Tệp âm thanh'), { target: { files: [file] } })
const type = (text: string) => fireEvent.change(screen.getByLabelText('Transcript'), { target: { value: text } })
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Thêm đoạn nghe' }))

describe('LessonAudioModal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    uploadAudio.mockResolvedValue({ mediaReference: 'content-audio/a/b.mp3' })
    addLessonAudio.mockResolvedValue(undefined)
    readAudioSeconds.mockResolvedValue(61)
  })

  it('uploads the file and adds it with its length, transcript and ticked points', async () => {
    const { onSaved } = open()
    choose(mp3)
    type('My name is Lan.')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Điểm kp2' }))
    save()
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(uploadAudio).toHaveBeenCalledWith(mp3)
    expect(addLessonAudio).toHaveBeenCalledWith('l1', { mediaReference: 'content-audio/a/b.mp3', durationSeconds: 61, transcript: 'My name is Lan.', knowledgePointIds: ['kp2'] })
  })

  it('ticks the only point of the lesson, and none when there are several', () => {
    const { unmount } = open(['kp1']).view
    expect(screen.getByRole('checkbox', { name: 'Điểm kp1' })).toBeChecked()
    unmount()
    open()
    for (const box of screen.getAllByRole('checkbox')) expect(box).not.toBeChecked()
  })

  it('asks for both the file and the transcript', () => {
    open()
    save()
    expect(screen.getByText('Chọn tệp âm thanh.')).toBeInTheDocument()
    expect(screen.getByText('Nhập transcript của đoạn nghe.')).toBeInTheDocument()
    expect(uploadAudio).not.toHaveBeenCalled()
  })

  it('says under the field that a file cannot be used, before uploading it', async () => {
    open()
    choose(new File(['x'], 'notes.pdf', { type: 'application/pdf' }))
    expect(screen.getByText('Tệp này không dùng được. Chọn tệp mp3, wav hoặc ogg.')).toBeInTheDocument()

    readAudioSeconds.mockResolvedValue(null)
    choose(mp3)
    type('Text')
    save()
    expect(await screen.findByText('Không phát được tệp này. Chọn tệp khác.')).toBeInTheDocument()
    expect(uploadAudio).not.toHaveBeenCalled()
  })

  it('does not upload the same file again when only adding it failed', async () => {
    addLessonAudio.mockRejectedValueOnce(new Error('down'))
    const { onSaved } = open()
    choose(mp3)
    type('Text')
    save()
    await waitFor(() => expect(addLessonAudio).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Thêm đoạn nghe' })).toBeEnabled())
    save()
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(uploadAudio).toHaveBeenCalledTimes(1)
  })
})
