import { useNavigate, useParams } from 'react-router-dom'
import { HISTORY_LABEL, HISTORY_PATH } from '../lib/resultOrigin'
import { LearnTrail } from '../components/LearnTrail'
import { NotFoundState } from '../components/PageState'
import { PlacementResultView } from '../placement/PlacementResultView'
import '../placement/placement.css'

/** The report of one earlier placement test, opened from the submission history. */
export function PlacementPastResultPage() {
  const { attemptId } = useParams()
  const navigate = useNavigate()
  if (!attemptId) return <NotFoundState />
  return (
    <>
      <LearnTrail items={[{ label: HISTORY_LABEL, to: `${HISTORY_PATH}?tab=placement` }, { label: 'Kết quả thi đầu vào' }]} />
      <PlacementResultView attemptId={attemptId} key={attemptId} onRetake={() => navigate('/learn/placement')} past />
    </>
  )
}
