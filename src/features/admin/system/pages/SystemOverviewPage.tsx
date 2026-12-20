import { useState } from 'react'
import { MailWarning, RefreshCw, Server, UserCheck, Users } from 'lucide-react'
import { useAdminResource } from '../../lib/useAdminResource'
import { DonutChart, type Slice } from '../../overview/components/OverviewCharts'
import { formatCount } from '../../overview/lib/overviewLabels'
import { fetchUserStats } from '../../users/api/userAdminApi'
import { USER_ROLE_LABEL, USER_STATUS_LABEL } from '../../users/lib/userLabels'
import { STAFF_ROLES, USER_STATUSES, type UserStats, type UserStatus } from '../../users/types'
import { DEAD_LETTER_SERVICES, searchDeadLetterQueues } from '../api/deadLetterApi'
import { fetchActivityStats, fetchServiceSnapshot } from '../api/systemAdminApi'
import { ActivityTrendChart } from '../components/ActivityTrendChart'
import { KpiTile, MeterList, Panel, Sparkline, type MeterRow } from '../components/OverviewParts'
import { fastestResponseMs, SERVICE_STATUS_LABEL, serviceLabel } from '../lib/serviceLabels'
import { lastDays } from '../lib/vietnamDay'
import type { ServiceSnapshot } from '../types'
import '../../overview/overview.css'
import '../system-overview.css'

const STATUS_COLOR: Record<UserStatus, string> = {
  ACTIVE: '#2f5fe0',
  PENDING_VERIFY: '#e08a12',
  LOCKED: '#c42d2d',
  INACTIVE: '#7b88a3',
  DELETED: '#b9c2d3',
}

function statusSlices(stats: UserStats): Slice[] {
  return USER_STATUSES
    .map((status) => ({ key: status, label: USER_STATUS_LABEL[status], value: stats.byStatus[status] ?? 0, color: STATUS_COLOR[status] }))
    .filter((slice) => slice.value > 0)
}

/** Services that are not running come first, then the slowest. */
function serviceRows(snapshot: ServiceSnapshot): MeterRow[] {
  return snapshot.services
    .map((service) => {
      const running = service.status === 'UP'
      const value = running ? fastestResponseMs(service) : null
      return { key: service.serviceId, label: serviceLabel(service.serviceId), value, alert: !running,
        text: !running ? SERVICE_STATUS_LABEL[service.status] : value === null ? '—' : `${value} ms` }
    })
    .sort((a, b) => Number(b.alert) - Number(a.alert) || (b.value ?? 0) - (a.value ?? 0))
}

/** Failed messages per service. A service that could not be read stays in the list, so a gap never looks like zero. */
function failedRows(counts: Record<string, number | null>): MeterRow[] {
  return DEAD_LETTER_SERVICES
    .filter(({ key }) => key in counts && counts[key] !== 0)
    .map(({ key, name }) => ({ key, label: name, value: counts[key], alert: true,
      text: counts[key] === null ? 'Không đọc được' : `${formatCount(counts[key])} tin` }))
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
}

export function SystemOverviewPage() {
  const [range] = useState(() => lastDays(30))
  const services = useAdminResource('system-overview|services', (signal) => fetchServiceSnapshot(signal))
  const users = useAdminResource('system-overview|users', (signal) => fetchUserStats(signal))
  const activity = useAdminResource(`system-overview|activity|${range.from}|${range.to}`, (signal) => fetchActivityStats(range, signal))
  const failed = useAdminResource('system-overview|dead-letters', async (signal) =>
    (await searchDeadLetterQueues('', '', false, 'MESSAGES_DESC', null, signal)).messageCounts)
  const resources = [services, users, activity, failed]

  const running = services.data?.services.filter((service) => service.status === 'UP').length ?? null
  const stopped = services.data && running !== null ? services.data.services.length - running : 0
  const daily = activity.data?.daily ?? []
  const today = daily.at(-1)
  const dayBefore = daily.at(-2)
  const failedCounts = failed.data ? Object.values(failed.data) : null
  const unread = failedCounts?.filter((value) => value === null).length ?? 0
  // With every service unreadable there is no total to show, and zero would claim that nothing failed.
  const failedTotal = failedCounts && (unread === 0 || unread < failedCounts.length)
    ? failedCounts.reduce<number>((total, value) => total + (value ?? 0), 0) : null
  const failedDetail = unread ? `${unread} dịch vụ không đọc được` : failedTotal ? 'Cần xử lý' : 'Không có tin lỗi'

  return (
    <>
      <header className="sov-head">
        <h1>Tổng quan hệ thống</h1>
        <button
          className="adm-btn"
          disabled={resources.some((resource) => resource.status === 'loading')}
          onClick={() => resources.forEach((resource) => (resource.status === 'error' ? resource.reload() : resource.refresh()))}
          type="button"
        >
          <RefreshCw aria-hidden="true" size={16} /> Làm mới
        </button>
      </header>
      <div className="sov-kpis">
        <KpiTile
          alert={stopped > 0}
          detail={services.data ? stopped ? `${stopped} dịch vụ cần kiểm tra` : 'Tất cả đang hoạt động' : undefined}
          icon={Server}
          label="Dịch vụ hoạt động"
          of={services.data?.services.length}
          to="/admin/services"
          value={running}
        />
        <KpiTile
          detail={users.data ? `${formatCount(users.data.byStatus.LOCKED ?? 0)} bị khóa` : undefined}
          icon={Users}
          label="Tài khoản"
          to="/admin/users"
          value={users.data?.total ?? null}
        />
        <KpiTile
          detail={dayBefore ? `Hôm trước: ${formatCount(dayBefore.dau)}` : undefined}
          icon={UserCheck}
          label="Học viên hoạt động hôm nay"
          to="/admin/activity"
          value={today?.dau ?? null}
        >
          <Sparkline values={daily.slice(-10).map((row) => row.dau)} />
        </KpiTile>
        <KpiTile
          alert={Boolean(failedTotal) || unread > 0}
          detail={failedCounts ? failedDetail : undefined}
          icon={MailWarning}
          label="Tin lỗi tồn đọng"
          to="/admin/dead-letters"
          value={failedTotal}
        />
      </div>
      <div className="sov-panels">
        <Panel area="trend" empty={(stats) => stats.daily.length === 0} link={{ to: '/admin/activity', label: 'Xem thống kê học viên' }} resource={activity} title="Học viên hoạt động">
          {(stats) => <ActivityTrendChart rows={stats.daily} />}
        </Panel>
        <Panel area="status" empty={(stats) => stats.total === 0} link={{ to: '/admin/users', label: 'Quản lý người dùng' }} resource={users} title="Trạng thái tài khoản">
          {(stats) => <DonutChart centerLabel="tài khoản" centerValue={formatCount(stats.total)} slices={statusSlices(stats)} summary="Tài khoản theo trạng thái" />}
        </Panel>
        <Panel area="services" empty={(snapshot) => snapshot.services.length === 0} link={{ to: '/admin/services', label: 'Xem tất cả dịch vụ' }} resource={services} title="Thời gian phản hồi dịch vụ">
          {(snapshot) => <MeterList rows={serviceRows(snapshot)} />}
        </Panel>
        <Panel area="staff" empty={(stats) => stats.total === 0} link={{ to: '/admin/users', label: 'Quản lý tài khoản đội ngũ' }} resource={users} title="Đội ngũ vận hành">
          {(stats) => <MeterList rows={STAFF_ROLES.map((role) => ({ key: role, label: USER_ROLE_LABEL[role], value: stats.byRole[role] ?? 0, text: formatCount(stats.byRole[role] ?? 0) }))} />}
        </Panel>
        <Panel area="failed" empty={(counts) => failedRows(counts).length === 0} emptyTitle="Không có tin lỗi" link={{ to: '/admin/dead-letters', label: 'Xem hàng đợi lỗi' }} resource={failed} title="Tin lỗi theo dịch vụ">
          {(counts) => <MeterList rows={failedRows(counts)} />}
        </Panel>
      </div>
    </>
  )
}
