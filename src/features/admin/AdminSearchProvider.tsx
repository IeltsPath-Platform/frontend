import { useMemo, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { AdminSearchContext } from './adminSearch'

/** Holds the topbar query; it starts empty again on every page so one page's filter never leaks into the next. */
export function AdminSearchProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const [state, setState] = useState({ pathname, query: '', submittedQuery: '', submission: 0 })
  if (state.pathname !== pathname) setState({ pathname, query: '', submittedQuery: '', submission: 0 })
  const query = state.pathname === pathname ? state.query : ''
  const value = useMemo(() => ({
    query,
    submittedQuery: state.submittedQuery,
    submission: state.submission,
    setQuery: (next: string) => setState((previous) => ({ ...previous, pathname, query: next })),
    submitQuery: () => setState((previous) => ({ ...previous, submittedQuery: previous.query.trim(), submission: previous.submission + 1 })),
  }), [pathname, query, state.submittedQuery, state.submission])
  return <AdminSearchContext.Provider value={value}>{children}</AdminSearchContext.Provider>
}
