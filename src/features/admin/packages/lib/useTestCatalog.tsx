import { useMemo, useState } from 'react'
import { useAdminConfirm } from '../../lib/useAdminConfirm'
import { useAdminErrorToast } from '../../lib/useAdminError'
import { useAdminResource } from '../../lib/useAdminResource'
import { archivePackage, listAllPackages, restorePackage } from '../api/packageApi'
import { packageError } from './packageLabels'
import type { PackageListItem } from '../types'

/** The copy of the hide confirmation: a practice test leaves the library, a placement test leaves the placement choice. */
export interface HideCopy {
  title: string
  confirmLabel: string
  message: (pkg: PackageListItem) => string
}

/**
 * The shared state of a screen that manages one test type: the tests and hiding or restoring one (with a confirmation
 * before hiding).
 */
export function useTestCatalog(type: 'PRACTICE_TEST' | 'PLACEMENT_TEST' | 'MOCK_TEST', hide: HideCopy) {
  const tests = useAdminResource(`test-catalog:${type}`, (signal) => listAllPackages({ type }, signal))
  const rows = useMemo(() => tests.data ?? [], [tests.data])
  const [busy, setBusy] = useState(false)
  const fail = useAdminErrorToast()
  const { confirm, confirmDialog } = useAdminConfirm()

  async function toggleVisibility(pkg: PackageListItem) {
    if (busy) return
    const restoring = pkg.status === 'ARCHIVED'
    if (!restoring && !(await confirm({ title: hide.title, message: hide.message(pkg), confirmLabel: hide.confirmLabel, tone: 'danger' }))) return
    setBusy(true)
    try {
      if (restoring) await restorePackage(pkg.id)
      else await archivePackage(pkg.id)
      tests.reload()
    } catch (reason) {
      fail(packageError(reason))
    } finally {
      setBusy(false)
    }
  }

  return { tests, rows, busy, toggleVisibility, confirmDialog }
}
