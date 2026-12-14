import { AdminModal } from '../../components/AdminLayer'
import { LessonAiReview } from './LessonAiReview'

/** The review of a lesson's AI questions in place, on top of the lesson editor. */
export function LessonAiReviewModal({ draftId, onClose, onComplete }: { draftId: string; onClose: () => void; onComplete: () => void }) {
  return <AdminModal onClose={onClose} size="wide" stacked top title="Duyệt câu hỏi AI">
    {() => <LessonAiReview draftId={draftId} onComplete={onComplete} />}
  </AdminModal>
}
