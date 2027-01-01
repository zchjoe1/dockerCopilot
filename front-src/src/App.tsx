import { useCallback, useEffect, useMemo, useState } from 'react'
import { ensureAuthToken, getLocalVersion } from '@/api'
import { ThemeProvider } from '@/contexts/ThemeContext'
import { ToastProvider, useToast } from '@/contexts/ToastContext'
import { useAppRouter } from '@/navigation/routes'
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
      navigate('logs', { container: containerName })
    },
    [navigate],
  )

  const handleLogContainerSelect = useCallback((containerName: string) => {
    const url = containerName
      ? `/manager/logs?${new URLSearchParams({ container: containerName }).toString()}`
      : '/manager/logs'
    if (window.location.pathname + window.location.search !== url) {
      window.history.replaceState(null, '', url)
    }
  }, [])

  const logTargetContainer = useMemo(
    () => (page === 'logs' ? new URLSearchParams(search).get('container') : null),
    [page, search],
  )

  const handleShowUpdates = useCallback(() => {
    const updatable = summary.updatableContainers ?? 0
    if (updatable > 0) {
      if (page !== 'containers') {
        navigate('containers')
      }
      setFilterRequest((prev) => ({ filter: 'updatable', seq: (prev?.seq ?? 0) + 1 }))
    } else {
      toast.info('当前所有容器均为最新镜像')
    }
  }, [navigate, page, summary.updatableContainers, toast])

  return (
    <AppShell
      currentPage={page}
      onNavigate={(next) => navigate(next)}
      onShowUpdates={handleShowUpdates}
      summary={summary}
    >
      {page === 'containers' && (
        <ContainersPage
          onSummaryChange={handleContainerSummary}
          onOpenContainerLogs={handleOpenLogs}
          requestedFilter={filterRequest}
        />
      )}
      {page === 'images' && <ImagesPage />}
      {page === 'backups' && <BackupsPage />}
      {page === 'compose' && <ComposePage />}
      {page === 'logs' && (
        <LogsPage
          initialContainer={logTargetContainer}
          onSelectContainer={handleLogContainerSelect}
        />
      )}
      {page === 'settings' && <SettingsPage onVersionLoaded={handleVersionLoaded} />}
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
