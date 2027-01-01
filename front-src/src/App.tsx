import { useCallback, useEffect, useRef, useState } from 'react'
import { ensureAuthToken, getLocalVersion } from '@/api'
import { ThemeProvider } from '@/contexts/ThemeContext'
import { ToastProvider, useToast } from '@/contexts/ToastContext'
import { useAppRouter, type PageId } from '@/navigation/routes'
import { AppShell, type ShellSummary } from '@/components/AppShell'
import { ContainersPage } from '@/pages/ContainersPage'
import { ImagesPage } from '@/pages/ImagesPage'
import { BackupsPage } from '@/pages/BackupsPage'
import { ComposePage } from '@/pages/ComposePage'
import { LogsPage } from '@/pages/LogsPage'
import { SettingsPage } from '@/pages/SettingsPage'

function AppContent() {
  const { page, search, navigate } = useAppRouter()
  const toast = useToast()
  const [summary, setSummary] = useState<ShellSummary>({})
  const [filterRequest, setFilterRequest] = useState<{
    filter: 'all' | 'running' | 'stopped' | 'updatable'
    seq: number
  } | null>(null)

  // Track visited pages for lazy-mount keep-alive (切页不丢状态)
  const [visitedPages, setVisitedPages] = useState<Record<PageId, boolean>>(() => ({
    containers: page === 'containers',
    images: page === 'images',
    backups: page === 'backups',
    compose: page === 'compose',
    logs: page === 'logs',
    settings: page === 'settings',
  }))

  // Track explicit log navigation requests so switching back via nav tab preserves selection
  const [logRequest, setLogRequest] = useState<{
    container: string | null
    seq: number
  }>(() => ({
    container: page === 'logs' ? new URLSearchParams(search).get('container') : null,
    seq: 0,
  }))

  // Save and restore window scroll position per page (including browser back/forward)
  const scrollMapRef = useRef<Partial<Record<PageId, number>>>({})
  const prevPageRef = useRef<PageId>(page)

  useEffect(() => {
    setVisitedPages((prev) => (prev[page] ? prev : { ...prev, [page]: true }))
  }, [page])

  useEffect(() => {
    if (prevPageRef.current !== page) {
      const targetY = scrollMapRef.current[page] ?? 0
      prevPageRef.current = page
      requestAnimationFrame(() => {
        window.scrollTo({ top: targetY, behavior: 'instant' as ScrollBehavior })
      })
    }
  }, [page])

  useEffect(() => {
    const onScroll = () => {
      scrollMapRef.current[prevPageRef.current] = window.scrollY
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Sync URL ?container=... on browser back/forward
  useEffect(() => {
    if (page === 'logs') {
      const target = new URLSearchParams(search).get('container')
      if (target) {
        setLogRequest((prev) =>
          prev.container === target ? prev : { container: target, seq: prev.seq + 1 },
        )
      }
    }
  }, [page, search])

  useEffect(() => {
    void ensureAuthToken()
    getLocalVersion()
      .then((v) => {
        if (v?.version) {
          setSummary((prev) => ({ ...prev, backendVersion: v.version }))
        }
      })
      .catch(() => {})
  }, [])

  const handleNavigate = useCallback(
    (next: PageId, params?: Record<string, string>) => {
      if (next === page && !params) {
        window.scrollTo({ top: 0, behavior: 'smooth' })
        return
      }
      scrollMapRef.current[page] = window.scrollY
      navigate(next, params)
    },
    [navigate, page],
  )

  const handleContainerSummary = useCallback(
    (next: {
      totalContainers: number
      runningContainers: number
      updatableContainers: number
    }) => {
      setSummary((prev) => {
        if (
          prev.totalContainers === next.totalContainers &&
          prev.runningContainers === next.runningContainers &&
          prev.updatableContainers === next.updatableContainers
        ) {
          return prev
        }
        return { ...prev, ...next }
      })
    },
    [],
  )

  const handleVersionLoaded = useCallback((version: string) => {
    setSummary((prev) =>
      prev.backendVersion === version ? prev : { ...prev, backendVersion: version },
    )
  }, [])

  const handleOpenLogs = useCallback(
    (containerName: string) => {
      setLogRequest((prev) => ({ container: containerName, seq: prev.seq + 1 }))
      handleNavigate('logs', { container: containerName })
    },
    [handleNavigate],
  )

  const handleLogContainerSelect = useCallback((containerName: string) => {
    const url = containerName
      ? `/manager/logs?${new URLSearchParams({ container: containerName }).toString()}`
      : '/manager/logs'
    if (window.location.pathname + window.location.search !== url) {
      window.history.replaceState(null, '', url)
    }
  }, [])

  const handleShowUpdates = useCallback(() => {
    const updatable = summary.updatableContainers ?? 0
    if (updatable > 0) {
      if (page !== 'containers') {
        handleNavigate('containers')
      }
      setFilterRequest((prev) => ({ filter: 'updatable', seq: (prev?.seq ?? 0) + 1 }))
    } else {
      toast.info('当前所有容器均为最新镜像')
    }
  }, [handleNavigate, page, summary.updatableContainers, toast])

  return (
    <AppShell
      currentPage={page}
      onNavigate={(next) => handleNavigate(next)}
      onShowUpdates={handleShowUpdates}
      summary={summary}
    >
      {visitedPages.containers && (
        <div
          className={page === 'containers' ? 'dc-page-enter' : 'hidden'}
          aria-hidden={page !== 'containers'}
        >
          <ContainersPage
            isActive={page === 'containers'}
            onSummaryChange={handleContainerSummary}
            onOpenContainerLogs={handleOpenLogs}
            requestedFilter={filterRequest}
          />
        </div>
      )}

      {visitedPages.images && (
        <div
          className={page === 'images' ? 'dc-page-enter' : 'hidden'}
          aria-hidden={page !== 'images'}
        >
          <ImagesPage isActive={page === 'images'} />
        </div>
      )}

      {visitedPages.backups && (
        <div
          className={page === 'backups' ? 'dc-page-enter' : 'hidden'}
          aria-hidden={page !== 'backups'}
        >
          <BackupsPage isActive={page === 'backups'} />
        </div>
      )}

      {visitedPages.compose && (
        <div
          className={page === 'compose' ? 'dc-page-enter' : 'hidden'}
          aria-hidden={page !== 'compose'}
        >
          <ComposePage isActive={page === 'compose'} />
        </div>
      )}

      {visitedPages.logs && (
        <div
          className={page === 'logs' ? 'dc-page-enter' : 'hidden'}
          aria-hidden={page !== 'logs'}
        >
          <LogsPage
            isActive={page === 'logs'}
            initialContainer={logRequest.container}
            requestSeq={logRequest.seq}
            onSelectContainer={handleLogContainerSelect}
          />
        </div>
      )}

      {visitedPages.settings && (
        <div
          className={page === 'settings' ? 'dc-page-enter' : 'hidden'}
          aria-hidden={page !== 'settings'}
        >
          <SettingsPage
            isActive={page === 'settings'}
            onVersionLoaded={handleVersionLoaded}
          />
        </div>
      )}
    </AppShell>
  )
}

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AppContent />
      </ToastProvider>
    </ThemeProvider>
  )
}

export default App
