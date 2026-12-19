import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useToast } from '@/components/toast/toastContext'
import { learningApi, toApiError } from '../api'
import { reportApiError } from './reviewGate'

export function useStartCourseTest(courseId: string, onChanged?: () => void) {
  const navigate = useNavigate()
  const { toast } = useToast()
  const [starting, setStarting] = useState(false)
  const inFlight = useRef(false)

  async function startTest() {
    if (inFlight.current) return
    inFlight.current = true
    setStarting(true)
    try {
      const assignment = await learningApi.createCourseTestAssignment(courseId)
      const attempt = await learningApi.createAttempt({
        packageVersionId: assignment.packageVersionId,
        attemptType: 'COURSE_TEST',
        mode: 'STANDARD',
        channel: 'WEB',
        expiresAt: null,
      })
      navigate(`/learn/tests/${attempt.id}?course=${courseId}`)
    } catch (reason) {
      const error = toApiError(reason)
      reportApiError(error)
      if (error.code === 'TEST_LOCKED') {
        toast({ title: 'Bài thi cuối khóa chưa mở. Hoàn thành mọi chặng trong khóa trước.', tone: 'error' })
        onChanged?.()
      } else if (error.code === 'TEST_UNAVAILABLE') {
        toast({ title: 'Chưa có đề thi cuối cho khóa này. Hãy quay lại sau.', tone: 'error' })
      } else if (error.code === 'COURSE_TEST_PENDING') {
        toast({ title: error.message, tone: 'error' })
      } else {
        toast({ title: `${error.message} Hãy thử lại.`, tone: 'error' })
      }
      inFlight.current = false
      setStarting(false)
    }
  }

  return { starting, startTest }
}
