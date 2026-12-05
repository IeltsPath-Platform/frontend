import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuthSession } from './authSession'
import { hasAnyRole, signInDestination } from './staffRoles'

export function RequireAuth({ children }: { children: ReactNode }) {
  const session = useAuthSession()
  const location = useLocation()

  if (!session.isLoggedIn) {
    return <Navigate replace state={{ from: location }} to="/login" />
  }

  return children
}

/** A signed-in account whose role is not CUSTOMER: staff, who belong in their own workspace and never in a learner page. */
function isStaffSession(roles: readonly string[]): boolean {
  return roles.length > 0 && !hasAnyRole(roles, ['CUSTOMER'])
}

/**
 * The learner area: only accounts holding CUSTOMER stay. Staff (examiner, content author, admin, sales) are sent to
 * their own workspace instead of seeing learner screens whose API calls the backend would refuse.
 */
export function RequireLearner({ children }: { children: ReactNode }) {
  const session = useAuthSession()
  const location = useLocation()

  if (!session.isLoggedIn) {
    return <Navigate replace state={{ from: location }} to="/login" />
  }
  if (isStaffSession(session.roles)) {
    return <Navigate replace to={signInDestination(session.roles)} />
  }

  return children
}

/**
 * Pages a visitor may open without signing in (home, dictionary, examiner directory): guests and learners stay, any staff
 * account is sent to its own workspace.
 */
export function LearnerOrGuest({ children }: { children: ReactNode }) {
  const session = useAuthSession()
  if (session.isLoggedIn && isStaffSession(session.roles)) {
    return <Navigate replace to={signInDestination(session.roles)} />
  }
  return children
}

/**
 * Renders `children` only when the signed-in user holds one of `roles`. Anyone else sees `fallback`, so a missing role
 * is explained instead of silently redirecting. Mount it inside `RequireAuth`.
 */
export function RequireRole({
  roles,
  children,
  fallback = <p role="alert">Bạn không có quyền truy cập trang này.</p>,
}: {
  roles: readonly string[]
  children: ReactNode
  fallback?: ReactNode
}) {
  const session = useAuthSession()
  return hasAnyRole(session.roles, roles) ? children : fallback
}

export function GuestOnly({ children }: { children: ReactNode }) {
  const session = useAuthSession()
  const location = useLocation()
  if (session.isLoggedIn) {
    const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname
    return <Navigate replace to={signInDestination(session.roles, from)} />
  }
  return children
}
