/** Roles that may open a staff workspace. */
export const STAFF_ROLES = ['ADMIN', 'CONTENT_AUTHOR', 'EXAMINER'] as const
export type StaffRole = (typeof STAFF_ROLES)[number]
export type StaffArea = 'admin' | 'content-author' | 'examiner'

export function hasAnyRole(roles: readonly string[] | undefined, allowed: readonly string[]): boolean {
  return Boolean(roles?.some((role) => allowed.includes(role)))
}

/** The area each staff role works in; mirrors the role checks on the routes. */
const STAFF_AREAS = [
  { role: 'ADMIN', base: '/admin' },
  { role: 'CONTENT_AUTHOR', base: '/content-author' },
  { role: 'EXAMINER', base: '/examiner' },
  { role: 'STAFF_MANAGER', base: '/point-management/sale-manager' },
  { role: 'SALES_STAFF', base: '/point-management/sale' },
] as const

function isInOwnStaffArea(roles: readonly string[] | undefined, path: string): boolean {
  return STAFF_AREAS.some(({ role, base }) => hasAnyRole(roles, [role]) && (path === base || path.startsWith(`${base}/`)))
}

/**
 * Staff return to the page they asked for when it is in an area they work in (a link in an email, for example).
 * Otherwise they enter their own workspace, even when sign-in started on a learner page.
 */
export function signInDestination(roles: readonly string[] | undefined, from?: string): string {
  if (from && isInOwnStaffArea(roles, from)) return from
  if (hasAnyRole(roles, ['ADMIN'])) return '/admin'
  // Straight to each workspace's own overview: its root renders that page, and sign-in already navigates twice in a row.
  if (hasAnyRole(roles, ['CONTENT_AUTHOR'])) return '/content-author'
  if (hasAnyRole(roles, ['EXAMINER'])) return '/examiner'
  if (hasAnyRole(roles, ['STAFF_MANAGER'])) return '/point-management/sale-manager/overview'
  if (hasAnyRole(roles, ['SALES_STAFF'])) return '/point-management/sale/issue'
  return from || '/overview'
}
