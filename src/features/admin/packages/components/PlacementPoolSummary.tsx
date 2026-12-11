import { useAdminResource } from '../../lib/useAdminResource'
import { AdminError, AdminLoading } from '../../components/AdminState'
import { packageSummary } from '../api/packageApi'
import { PLACEMENT_POOLS } from '@/features/learning-path/placement/placementPools'

/** Published placement tests in each band pool. */
export function PlacementPoolSummary() {
  const resource = useAdminResource('placement-pool-published-counts', (signal) =>
    packageSummary({ type: 'PLACEMENT_TEST', status: 'PUBLISHED' }, signal))
  if (resource.status === 'loading') return <AdminLoading label="Đang tải số đề đã xuất bản theo kho…" />
  if (resource.status === 'error') return <AdminError message={resource.error!} onRetry={resource.reload} />

  const counts = resource.data?.placementPool ?? {}

  return (
    <section className="adm-placement-summary" aria-labelledby="adm-placement-summary-title">
      <h2 id="adm-placement-summary-title">Đề đầu vào đã xuất bản</h2>
      <div className="adm-placement-summary__pools">
        {PLACEMENT_POOLS.map(({ pool, label }) => {
          const count = counts[pool] ?? 0
          return (
            <article className="adm-placement-summary__pool" data-needs-more={count < 2} key={pool}>
              <h3>{label}</h3>
              <p><strong>{count}</strong> đề đã xuất bản</p>
              {count === 0 ? <p className="adm-placement-summary__warning">Chưa có đề, học viên không chọn được kho này</p>
                : count < 2 ? <p className="adm-placement-summary__warning">Cần thêm đề: lượt thi lại sẽ lặp đề</p> : null}
            </article>
          )
        })}
      </div>
    </section>
  )
}
