import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { useAdminConfirm } from '../../lib/useAdminConfirm'
import { useAdminErrorToast } from '../../lib/useAdminError'
import { useAdminResource } from '../../lib/useAdminResource'
import { archivePackage, packageSummary, restorePackage } from '../api/packageApi'
import { packageError } from './packageLabels'
import { packageListItemSchema, type PackageListItem } from '../types'
import { useContentList } from '../../course-drafts/lib/useContentList'
import type { ContentFilters } from '../../course-drafts/api/contentSearchApi'

/** The copy of the hide confirmation: a practice test leaves the library, a placement test leaves the placement choice. */
export interface HideCopy {
  title: string
  confirmLabel: string
  message: (pkg: PackageListItem) => string
}

/**
 * The shared state of a test catalog: its list, editor drawer and hiding or restoring a test.
 */
export function useTestCatalog(type: 'PRACTICE_TEST' | 'PLACEMENT_TEST' | 'MOCK_TEST', hide: HideCopy, filters: ContentFilters = {}) {
  const [search, setSearch] = useSearchParams()
  const query = { ...filters, type }
  const list = useContentList('packages', packageListItemSchema, query)
  const summary = useAdminResource('package-summary:' + JSON.stringify(query), (signal) => packageSummary(query, signal))
  const tests = { ...list, reload: () => { list.reload(); summary.reload() } }
  const rows = list.items
  const [busy, setBusy] = useState(false)
  const fail = useAdminErrorToast()
  const { confirm, confirmDialog } = useAdminConfirm()
  const editingId = z.guid().safeParse(search.get('package')).data

  function openEditor(packageId: string) {
    setSearch((previous) => {
      const next = new URLSearchParams(previous)
      next.set('package', packageId)
      next.delete('version')
      return next
    })
  }

  function closeEditor() {
    tests.reload()
    setSearch((previous) => {
      const next = new URLSearchParams(previous)
      next.delete('package')
      next.delete('version')
      return next
    })
  }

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

  return { tests, summary, rows, busy, toggleVisibility, confirmDialog, editingId, openEditor, closeEditor }
}
