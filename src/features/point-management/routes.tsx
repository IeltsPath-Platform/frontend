import { Navigate, Route, Routes } from 'react-router-dom'
import { RequireAuth, RequireRole } from '@/features/auth/AuthGuards'
import { useAuthSession } from '@/features/auth/authSession'
import { signInDestination } from '@/features/auth/staffRoles'
import { AdjustPointsPage } from './sale-manager/AdjustPointsPage'
import { BatchCreatedPage } from './sale-manager/BatchCreatedPage'
import { BatchDetailPage } from './sale-manager/BatchDetailPage'
import { BatchListPage } from './sale-manager/BatchListPage'
import { CreateBatchPage } from './sale-manager/CreateBatchPage'
import { IssueDirectPage } from './sale-manager/IssueDirectPage'
import { OverviewPage } from './sale-manager/OverviewPage'
import { IssuedKeysPage } from './sale/IssuedKeysPage'
import { IssuePage } from './sale/IssuePage'
import { PointLayout } from './shared/PointLayout'
import { MANAGER_BASE, SALE_BASE } from './shared/point-menu'

/** The address with no screen: the user goes to the page their own role starts on. */
function OwnStartPage() {
  const session = useAuthSession()
  return <Navigate replace to={signInDestination(session.roles)} />
}

/** The key screens: the sales manager's area and the sale's area; a user of another role reads that the page is not theirs. */
export function PointManagementRoutes() {
  return (
    <RequireAuth>
      <Routes>
        <Route
          element={<RequireRole roles={['STAFF_MANAGER']}><PointLayout area="manager" /></RequireRole>}
          path="sale-manager"
        >
          <Route element={<Navigate replace to={`${MANAGER_BASE}/overview`} />} index />
          <Route element={<OverviewPage />} path="overview" />
          <Route element={<BatchListPage />} path="batches" />
          <Route element={<CreateBatchPage />} path="batches/new" />
          <Route element={<BatchDetailPage />} path="batches/:code" />
          <Route element={<BatchCreatedPage />} path="batches/:code/created" />
          <Route element={<IssueDirectPage />} path="issue" />
          <Route element={<AdjustPointsPage />} path="points" />
        </Route>
        <Route
          element={<RequireRole roles={['SALES_STAFF']}><PointLayout area="sale" /></RequireRole>}
          path="sale"
        >
          <Route element={<Navigate replace to={`${SALE_BASE}/issue`} />} index />
          <Route element={<IssuePage />} path="issue" />
          <Route element={<IssuedKeysPage />} path="issued" />
          <Route element={<Navigate replace to={`${SALE_BASE}/issue`} />} path="my-keys" />
        </Route>
        <Route element={<OwnStartPage />} path="*" />
      </Routes>
    </RequireAuth>
  )
}
