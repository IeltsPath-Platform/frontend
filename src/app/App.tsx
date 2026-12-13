import { GameLayout } from '@/features/games/components/GameLayout'
import { GameCatalogPage } from '@/features/games/pages/GameCatalogPage'
import { GameSetupPage } from '@/features/games/pages/GameSetupPage'
import { GameRoomPage } from '@/features/games/pages/GameRoomPage'
import { WordlyPlayPage } from '@/features/games/pages/WordlyPlayPage'
import { GameResultPage } from '@/features/games/pages/GameResultPage'
import { lazy, Suspense, useLayoutEffect, useRef } from 'react'
import { USE_MOCK_ROCKET } from '@/lib/env'
import { BrowserRouter, Navigate, Routes, Route, useLocation, useNavigate, useNavigationType, useParams } from 'react-router-dom'
import { AdminRoutes } from '@/features/admin/AdminRoutes'
import { PointManagementRoutes } from '@/features/point-management/routes'
import { ErrorBoundary } from './ErrorBoundary'
import { NotFoundPage, RouteStatusPage } from './RouteStatusPage'
import { OverviewPage } from '@/features/overview/pages/OverviewPage'
import { PracticeCatalogPage } from '@/features/practice/pages/PracticeCatalogPage'
import { ListeningPracticePage } from '@/features/practice/listening/ListeningPracticePage'
import { WritingWorkspacePage } from '@/features/practice/writing/WritingWorkspacePage'
import { WritingResultPage } from '@/features/practice/writing/WritingResultPage'
import { ExaminerReviewsPage } from '@/features/practice/writing/ExaminerReviewsPage'
import { SubmissionHistoryPage } from '@/features/practice/history/SubmissionHistoryPage'
import { PointHistoryPage } from '@/features/points/PointHistoryPage'
import { GradingJobPage } from '@/features/practice/writing/GradingJobPage'
import { SpeakingReviewPage } from '@/features/practice/speaking/SpeakingReviewPage'
import { SpeakingSubmissionResultPage } from '@/features/practice/speaking/SpeakingSubmissionResultPage'
import { SpeakingWorkspacePage } from '@/features/practice/speaking/SpeakingWorkspacePage'
import { ReadingPracticePage } from '@/features/practice/reading/ReadingPracticePage'
import { ReadingResultPage } from '@/features/practice/reading/ReadingResultPage'
import { ReadingHistoryPage } from '@/features/practice/reading/ReadingHistoryPage'
import { HomePage } from '@/features/home/HomePage'
import { AccountDeletedPage, AccountDeletionPage } from '@/features/profile/pages/AccountDeletionPage'
import { PrivacyPolicyPage } from '@/features/legal/pages/PrivacyPolicyPage'
import { TermsOfUsePage } from '@/features/legal/pages/TermsOfUsePage'
import { ExaminerDetailPage } from '@/features/home/pages/ExaminerDetailPage'
import { ExpertsDirectoryPage } from '@/features/home/pages/ExpertsDirectoryPage'
import { DeckDetailPage } from '@/features/flashcards/pages/DeckDetailPage'
import { DeckEditorPage } from '@/features/flashcards/pages/DeckEditorPage'
import { LearnPage } from '@/features/flashcards/pages/LearnPage'
import { TestPage } from '@/features/flashcards/pages/TestPage'
import { FlashcardStudyPage } from '@/features/flashcards/pages/FlashcardStudyPage'
import { VocabularyPage } from '@/features/vocabulary/pages/VocabularyPage'
import { WordDetailPage } from '@/features/vocabulary/pages/WordDetailPage'
import { VocabularySetPage } from '@/features/vocabulary/pages/VocabularySetPage'
import { SetStudyPage } from '@/features/vocabulary/pages/SetStudyPage'
import { VocabularyMapPage } from '@/features/vocabulary/pages/VocabularyMapPage'
import { VocabularyNotebookPage } from '@/features/vocabulary/pages/VocabularyNotebookPage'
import { NotebookReviewPage } from '@/features/vocabulary/pages/NotebookReviewPage'
import { AuthPage } from '@/features/auth/pages/AuthPage'
import { useAuthSession } from '@/features/auth/authSession'
import { hasAnyRole, signInDestination } from '@/features/auth/staffRoles'
import { SiteFooter } from '@/components/SiteFooter'
import { OwlMascot } from '@/components/OwlMascot'
import { ForgotPasswordPage } from '@/features/auth/pages/ForgotPasswordPage'
import { ResetPasswordPage } from '@/features/auth/pages/ResetPasswordPage'
import { VerifyEmailPage } from '@/features/auth/pages/VerifyEmailPage'
import { AuthProvider } from '@/features/auth/AuthProvider'
import { ToastProvider } from '@/components/toast/ToastProvider'
import { GuestOnly, LearnerOrGuest, RequireAuth, RequireLearner } from '@/features/auth/AuthGuards'
import { LearnLayout } from '@/features/learning-path/components/LearnLayout'
import { NotFoundState } from '@/features/learning-path/components/PageState'
import { CourseListPage } from '@/features/learning-path/pages/CourseListPage'
import { FreePracticePage } from '@/features/learning-path/pages/FreePracticePage'
import { KnowledgeTreePage } from '@/features/learning-path/pages/KnowledgeTreePage'
import { LessonPage } from '@/features/learning-path/pages/LessonPage'
import { MockExamLibraryPage } from '@/features/mock-exam/MockExamLibraryPage'
import { MockExamPage } from '@/features/mock-exam/MockExamPage'
import { MockExamResultPage } from '@/features/mock-exam/MockExamResultPage'
import { PlacementPage } from '@/features/learning-path/pages/PlacementPage'
import { AttemptResultRedirect } from '@/features/learning-path/pages/AttemptResultRedirect'
import { PlacementPastResultPage } from '@/features/learning-path/pages/PlacementPastResultPage'
import { ReviewBasketPage } from '@/features/learning-path/pages/ReviewBasketPage'
import { ReviewPage } from '@/features/learning-path/pages/ReviewPage'
import { DiagnosticProbePage } from '@/features/learning-path/pages/DiagnosticProbePage'
import { TopicPage } from '@/features/learning-path/pages/TopicPage'
import { TopicListPage } from '@/features/learning-path/pages/TopicListPage'
import { TopicTestPage } from '@/features/learning-path/pages/TopicTestPage'
import { TopicTestResultPage } from '@/features/learning-path/pages/TopicTestResultPage'
import { VideoDictationLibraryPage } from '@/features/video-dictation/pages/VideoDictationLibraryPage'
import { VideoDictationPlayerPage } from '@/features/video-dictation/pages/VideoDictationPlayerPage'
import { CommunityPage } from '@/features/community/pages/CommunityPage'
import { BlockedUsersPage } from '@/features/community/pages/BlockedUsersPage'
import { NotificationPreferencesPage } from '@/features/community/pages/NotificationPreferencesPage'
import type { PracticeMode, SkillType } from '@/types/practice'
import './app.css'
import '@/features/practice/practice.css'

const RocketGamePage = lazy(() =>
  import('@/features/games/rocket/pages/RocketGamePage').then((module) => ({ default: module.RocketGamePage })),
)

/** Full-screen game without the site navbar; the mock needs no sign-in so the UI can be reviewed offline. */
function RocketRoute() {
  const page = (
    <ErrorBoundary>
      <Suspense fallback={<div className="min-h-dvh bg-[#04195c]" role="status" aria-label="Đang tải trò chơi" />}>
        <RocketGamePage />
      </Suspense>
    </ErrorBoundary>
  )
  return USE_MOCK_ROCKET ? page : <RequireLearner>{page}</RequireLearner>
}

/**
 * Screens where the learner is taking a test or studying. The floating owl covers the answer bar and
 * navigation there, so it stays hidden; result and review pages keep it.
 */
const TEST_OR_STUDY_SCREENS = [
  /^\/learn\/placement\/?$/,
  /^\/learn\/practice\/[^/]+\/?$/,
  /^\/learn\/lessons\/[^/]+(\/practice)?\/?$/,
  /^\/learn\/reviews\/[^/]+(\/diagnostics\/.+)?\/?$/,
  /^\/learn\/tests\/[^/]+\/?$/,
  /^\/mock-exams\/attempts\/[^/]+\/?$/,
  /^\/practice\/(reading|listening)\/attempts\/[^/]+\/?$/,
  /^\/practice\/(writing|speaking)\/tasks\//,
  /^\/vocabulary\/sets\/[^/]+\/study\/?$/,
  /^\/vocabulary\/notebook\/review\/?$/,
  /^\/flashcards\/decks\/[^/]+\/(learn|test)\/?$/,
  /^\/flashcards\/study\/?$/,
]

function isTakingTestOrStudying(pathname: string) {
  return TEST_OR_STUDY_SCREENS.some((pattern) => pattern.test(pathname))
}

function AppContent() {
  const navigate = useNavigate()
  const { isLoggedIn, roles } = useAuthSession()
  // The admin area has its own frame, so the learner footer stays out of it.
  const { pathname } = useLocation()
  const inAdminArea = ['/admin', '/content-author', '/examiner', '/point-management'].some((base) => pathname === base || pathname.startsWith(`${base}/`))
  const showOwl = !inAdminArea && !isTakingTestOrStudying(pathname) && !(isLoggedIn && !hasAnyRole(roles, ['CUSTOMER']))

  return (
    <>
      <ScrollToTopOnNavigate />
      <Routes>
      <Route path="/" element={<Navigate replace to={isLoggedIn ? signInDestination(roles) : '/home'} />} />
      <Route path="/games/rocket" element={<RocketRoute />} />
      <Route path="/games/rocket/:matchId" element={<RocketRoute />} />
      <Route path="/admin/*" element={<RequireAuth><AdminRoutes /></RequireAuth>} />
      <Route path="/content-author/*" element={<RequireAuth><AdminRoutes area="content-author" /></RequireAuth>} />
      <Route path="/examiner/*" element={<RequireAuth><AdminRoutes area="examiner" /></RequireAuth>} />
      <Route path="/point-management/*" element={<PointManagementRoutes />} />
      <Route path="/games" element={<RequireLearner><GameLayout /></RequireLearner>}>
        <Route index element={<GameCatalogPage />} />
        <Route path="wordly/setup" element={<GameSetupPage />} />
        <Route path="rocket/setup" element={<GameSetupPage gameType="ROCKET" />} />
        <Route path="rooms/:roomId" element={<GameRoomPage />} />
        <Route path="matches/:matchId/play" element={<WordlyPlayPage />} />
        <Route path="matches/:matchId/result" element={<GameResultPage />} />
      </Route>
      <Route path="/home" element={<LearnerOrGuest><HomePage /></LearnerOrGuest>} />
      <Route path="/account/delete" element={<LearnerOrGuest><AccountDeletionPage /></LearnerOrGuest>} />
      <Route path="/account/deleted" element={<LearnerOrGuest><AccountDeletedPage /></LearnerOrGuest>} />
      <Route path="/overview" element={<RequireLearner><OverviewPage /></RequireLearner>} />
      <Route path="/points" element={<RequireLearner><PointHistoryPage /></RequireLearner>} />
      <Route path="/community" element={<RequireLearner><CommunityPage /></RequireLearner>} />
      <Route path="/community/blocked" element={<RequireLearner><BlockedUsersPage /></RequireLearner>} />
      <Route path="/notifications/preferences" element={<RequireAuth><NotificationPreferencesPage /></RequireAuth>} />
      <Route path="/community/posts/:postId" element={<RequireLearner><CommunityPage /></RequireLearner>} />
      <Route path="/community/users/:userId" element={<RequireLearner><CommunityPage /></RequireLearner>} />
      <Route path="/learn" element={<RequireLearner><LearnLayout /></RequireLearner>}>
        <Route index element={<CourseListPage />} />
        <Route path="placement" element={<PlacementPage />} />
        <Route path="placement/results/:attemptId" element={<PlacementPastResultPage />} />
        <Route path="progress" element={<Navigate replace to="/overview?tab=achievements" />} />
        <Route path="review-basket" element={<ReviewBasketPage />} />
        <Route path="courses/:courseId" element={<TopicListPage />} />
        <Route path="courses/:courseId/tree" element={<KnowledgeTreePage />} />
        <Route path="practice/:attemptId" element={<FreePracticePage />} />
        <Route path="topics/:topicId" element={<TopicPage />} />
        <Route path="lessons/:lessonId" element={<LessonPage />} />
        <Route path="lessons/:lessonId/practice" element={<LessonPracticeRedirect />} />
        <Route path="reviews/:reviewId" element={<ReviewPage />} />
        <Route path="reviews/:reviewId/diagnostics/:sessionId/probes/:probeId" element={<DiagnosticProbePage />} />
        <Route path="tests/:attemptId" element={<TopicTestPage />} />
        <Route path="tests/:attemptId/result" element={<TopicTestResultPage />} />
        <Route path="results/:attemptId" element={<AttemptResultRedirect />} />
        <Route path="*" element={<NotFoundState />} />
      </Route>
      <Route
        path="/practice"
        element={<RequireLearner><RouteStatusPage title="Thực hành" /></RequireLearner>}
      />
      <Route
        path="/practice-tests"
        element={
          <RequireLearner>
            <PracticeCatalogRoute onOpenTest={(skill: SkillType, id: string, mode: PracticeMode) => {
              const route = `/practice/${skill}/${id}`
              navigate(`${route}?mode=${mode}`)
            }} />
          </RequireLearner>
        }
      />
      <Route path="/mock-exams" element={<RequireLearner><MockExamLibraryPage /></RequireLearner>} />
      <Route path="/mock-exams/attempts/:attemptId" element={<RequireLearner><MockExamPage /></RequireLearner>} />
      <Route path="/mock-exams/attempts/:attemptId/result" element={<RequireLearner><MockExamResultPage /></RequireLearner>} />
      <Route path="/practice/reading" element={<Navigate replace to="/practice-tests?skill=reading" />} />
      <Route path="/practice/reading/attempts/:attemptId"element={<RequireLearner><ReadingPracticePage /></RequireLearner>} />
      <Route path="/practice/reading/attempts/:attemptId/result" element={<RequireLearner><ReadingResultPage /></RequireLearner>} />
      <Route path="/practice/reading/attempts/:attemptId/review" element={<RequireLearner><ReadingResultPage review /></RequireLearner>} />
      <Route path="/practice/listening/attempts/:attemptId" element={<RequireLearner><ListeningPracticePage /></RequireLearner>} />
      <Route path="/practice/listening/attempts/:attemptId/result" element={<RequireLearner><ReadingResultPage skill="listening" /></RequireLearner>} />
      <Route path="/practice/listening/attempts/:attemptId/review" element={<RequireLearner><ReadingResultPage skill="listening" review /></RequireLearner>} />
      <Route path="/practice/writing/tasks/:packageVersionId/:sectionId" element={<RequireLearner><WritingWorkspacePage /></RequireLearner>} />
      <Route path="/practice/writing/submissions/:submissionId/result" element={<RequireLearner><WritingResultPage /></RequireLearner>} />
      <Route path="/grading-jobs/:jobId" element={<RequireLearner><GradingJobPage /></RequireLearner>} />
      <Route path="/writing-reviews" element={<RequireLearner><ExaminerReviewsPage /></RequireLearner>} />
      <Route path="/practice/listening/:testId" element={<Navigate replace to="/practice-tests?skill=listening" />} />
      <Route path="/practice/writing/:taskId" element={<Navigate replace to="/practice-tests?skill=writing" />} />
      <Route path="/practice/reading/history" element={<RequireLearner><ReadingHistoryPage /></RequireLearner>} />
      <Route path="/practice/reading/:packageId" element={<Navigate replace to="/practice-tests?skill=reading" />} />
      <Route
        path="/practice/test/:testId"
        element={<RequireLearner><Navigate replace to="/practice-tests?skill=reading" /></RequireLearner>}
      />
      <Route
        path="/practice/test"
        element={<RequireLearner><Navigate replace to="/practice-tests?skill=reading" /></RequireLearner>}
      />
      <Route path="/practice/speaking/tasks/:packageVersionId/:sectionId" element={<RequireLearner><SpeakingWorkspacePage /></RequireLearner>} />
      <Route path="/practice/speaking/review/:packageVersionId" element={<RequireLearner><SpeakingReviewPage /></RequireLearner>} />
      <Route path="/practice/speaking/submissions/:submissionId/result" element={<RequireLearner><SpeakingSubmissionResultPage /></RequireLearner>} />
      <Route path="/practice/speaking/:cueId" element={<Navigate replace to="/practice-tests?skill=speaking" />} />
      <Route path="/video-dictation" element={<RequireLearner><VideoDictationLibraryPage /></RequireLearner>} />
      <Route path="/video-dictation/:videoId" element={<RequireLearner><VideoDictationPlayerPage /></RequireLearner>} />
      <Route path="/vocabulary" element={<LearnerOrGuest><VocabularyPage /></LearnerOrGuest>} />
      <Route path="/vocabulary/:id" element={<LearnerOrGuest><WordDetailPage /></LearnerOrGuest>} />
      <Route path="/vocabulary/sets/:id" element={<LearnerOrGuest><VocabularySetPage /></LearnerOrGuest>} />
      <Route path="/vocabulary/sets/:id/study" element={<RequireLearner><SetStudyPage /></RequireLearner>} />
      <Route path="/vocabulary/map" element={<RequireLearner><VocabularyMapPage /></RequireLearner>} />
      <Route path="/vocabulary/notebook" element={<LearnerOrGuest><VocabularyNotebookPage /></LearnerOrGuest>} />
      <Route path="/vocabulary/notebook/review" element={<RequireLearner><NotebookReviewPage /></RequireLearner>} />
      <Route path="/vocabulary/review" element={<Navigate replace to="/vocabulary/notebook/review" />} />
      <Route path="/submission-history" element={<RequireLearner><SubmissionHistoryPage /></RequireLearner>} />
      <Route path="/flashcards" element={<Navigate replace to="/vocabulary/notebook?tab=decks" />} />
      <Route path="/flashcards/decks/new" element={<RequireLearner><DeckEditorPage /></RequireLearner>} />
      <Route path="/flashcards/decks/:deckId" element={<RequireLearner><DeckDetailPage /></RequireLearner>} />
      <Route path="/flashcards/decks/:deckId/edit" element={<RequireLearner><DeckEditorPage /></RequireLearner>} />
      <Route path="/flashcards/decks/:deckId/learn" element={<RequireLearner><LearnPage /></RequireLearner>} />
      <Route path="/flashcards/decks/:deckId/test" element={<RequireLearner><TestPage /></RequireLearner>} />
      <Route path="/flashcards/study" element={<RequireLearner><FlashcardStudyPage /></RequireLearner>} />
      <Route path="/writing-samples" element={<RequireLearner><RouteStatusPage title="Bài mẫu Writing 8.0+" /></RequireLearner>} />
      <Route path="/student-results" element={<RequireLearner><RouteStatusPage title="Kết quả học viên" /></RequireLearner>} />
      <Route path="/login" element={<GuestOnly><HomePage /><AuthPage mode="sign-in" /></GuestOnly>} />
      <Route path="/register" element={<GuestOnly><HomePage /><AuthPage mode="sign-up" /></GuestOnly>} />
      <Route path="/forgot-password" element={<GuestOnly><HomePage /><ForgotPasswordPage /></GuestOnly>} />
      <Route path="/reset-password" element={<GuestOnly><HomePage /><ResetPasswordPage /></GuestOnly>} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/classes/:classCode/join" element={<LearnerOrGuest><RouteStatusPage title="Phòng học trực tuyến" /></LearnerOrGuest>} />
      <Route path="/lessons/:lessonId" element={<LessonRedirect />} />
      <Route path="/mentors" element={<LearnerOrGuest><ExpertsDirectoryPage /></LearnerOrGuest>} />
      <Route path="/mentors/:mentorSlug" element={<LearnerOrGuest><ExaminerDetailPage /></LearnerOrGuest>} />
      <Route path="/terms" element={<TermsOfUsePage />} />
      <Route path="/privacy" element={<PrivacyPolicyPage />} />
      <Route path="/copyright" element={<RouteStatusPage title="Chính sách bản quyền" />} />
      <Route path="*" element={<NotFoundPage />} />
      </Routes>
      {inAdminArea ? null : <SiteFooter />}
      {/* The owl reads hearts, quests and badges, which only a learner has: a staff account is refused them. */}
      {showOwl ? <OwlMascot /> : null}
    </>
  )
}

/**
 * BrowserRouter keeps the window scroll between pages, so a link clicked at the bottom of a long list opened the
 * next page at its bottom too. New pages start at the top; back/forward (POP) keeps the browser's own restoration,
 * and query-only changes (filters, tabs) keep the current position.
 */
function ScrollToTopOnNavigate() {
  const { pathname } = useLocation()
  const navigationType = useNavigationType()
  const previousPathname = useRef(pathname)
  useLayoutEffect(() => {
    const changedPage = previousPathname.current !== pathname
    previousPathname.current = pathname
    if (changedPage && navigationType !== 'POP') window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [pathname, navigationType])
  return null
}

/** Lessons live in the learning area; the old top-level lesson URL forwards there. */
function LessonRedirect() {
  const { lessonId } = useParams()
  return <Navigate to={`/learn/lessons/${lessonId}`} replace />
}

/** The Practice is a part of the lesson page; the old Practice URL forwards there. */
function LessonPracticeRedirect() {
  const { lessonId } = useParams()
  return <Navigate to={`/learn/lessons/${lessonId}?view=practice`} replace />
}

function PracticeCatalogRoute({ onOpenTest }: { onOpenTest: (skill: SkillType, id: string, mode: PracticeMode) => void }) {
  return <PracticeCatalogPage onOpenTest={onOpenTest} />
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <BrowserRouter>
          <AuthProvider>
            <AppContent />
          </AuthProvider>
        </BrowserRouter>
      </ToastProvider>
    </ErrorBoundary>
  )
}
