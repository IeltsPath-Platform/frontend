import { useNavigate, useParams } from 'react-router-dom'
import { learningApi } from '../api'
import { HISTORY_LABEL, HISTORY_PATH } from '../lib/resultOrigin'
import { LearnTrail } from '../components/LearnTrail'
import { NotFoundState } from '../components/PageState'
import { useApiResource } from '../lib/useApiResource'
import { PlacementResultView } from '../placement/PlacementResultView'
import '../placement/placement.css'

/**
 * The report of one placement test, opened from the submission history. The newest test is still the learner's current
 * band, so its report keeps the suggested courses; an older one leaves them out.
 */
export function PlacementPastResultPage() {
  const { attemptId } = useParams()
  const navigate = useNavigate()
  // Wrapped because useApiResource treats null data as still loading, and the learner may have no current test.
  const current = useApiResource('placement-current', async () => ({ attempt: await learningApi.getCurrentPlacementAttempt() }))
  if (!attemptId) return <NotFoundState />
  // The placement page frame carries the report's colours (band pills, task bands), as on the live result.
  return (
    <div className="lp-page pl-page">
      <LearnTrail items={[{ label: HISTORY_LABEL, to: `${HISTORY_PATH}?tab=placement` }, { label: 'Kết quả thi đầu vào' }]} />
      <PlacementResultView attemptId={attemptId} key={attemptId} onRetake={() => navigate('/learn/placement')}
        past={current.data?.attempt?.id !== attemptId} />
    </div>
  )
}
