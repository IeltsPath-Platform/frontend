import { describe, expect, it } from 'vitest'
import { signInDestination } from './staffRoles'

describe('signInDestination', () => {
  it('prioritizes the administrator workspace for multiple roles', () => {
    expect(signInDestination(['CONTENT_AUTHOR', 'ADMIN'], '/community')).toBe('/admin')
  })

  it('sends content authors to their workspace', () => {
    expect(signInDestination(['CONTENT_AUTHOR'], '/overview')).toBe('/content-author')
  })

  it('sends examiners directly to their workspace, even when sign-in started on a learner page', () => {
    expect(signInDestination(['EXAMINER'])).toBe('/examiner')
    expect(signInDestination(['EXAMINER'], '/community')).toBe('/examiner')
    expect(signInDestination(['CONTENT_AUTHOR', 'EXAMINER'])).toBe('/content-author')
  })

  it('returns staff to the page they asked for inside an area they work in', () => {
    expect(signInDestination(['EXAMINER'], '/examiner/grading/writing')).toBe('/examiner/grading/writing')
    expect(signInDestination(['ADMIN'], '/admin/users')).toBe('/admin/users')
    expect(signInDestination(['CONTENT_AUTHOR', 'EXAMINER'], '/examiner/grading/writing')).toBe('/examiner/grading/writing')
    expect(signInDestination(['STAFF_MANAGER'], '/point-management/sale-manager/batches')).toBe('/point-management/sale-manager/batches')
    expect(signInDestination(['SALES_STAFF'], '/point-management/sale/issued')).toBe('/point-management/sale/issued')
  })

  it('sends staff to their own workspace when the page belongs to another role', () => {
    expect(signInDestination(['EXAMINER'], '/admin/users')).toBe('/examiner')
    expect(signInDestination(['ADMIN'], '/examiner/grading/writing')).toBe('/admin')
    expect(signInDestination(['SALES_STAFF'], '/point-management/sale-manager/batches')).toBe('/point-management/sale/issue')
    expect(signInDestination(['EXAMINER'], '/examiners')).toBe('/examiner')
  })

  it('preserves learner destinations and the default overview', () => {
    expect(signInDestination(['CUSTOMER'], '/community')).toBe('/community')
    expect(signInDestination(['CUSTOMER'])).toBe('/overview')
    expect(signInDestination(undefined)).toBe('/overview')
  })
})
