import { SubmissionHistoryPage } from '../history/SubmissionHistoryPage'

/**
 * The old address of the list of essays sent to a teacher (`/writing-reviews`), which notices still link to. Those essays are now
 * listed with the rest of the free practice, so it opens the Writing list of the page "Lịch sử nộp bài".
 */
export function ExaminerReviewsPage() {
  return <SubmissionHistoryPage defaultSkill="writing" defaultTab="practice" />
}
