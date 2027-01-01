import { useCallback, useEffect, useState } from 'react'
import { ensureAuthToken, getLocalVersion } from '@/api'
import { ThemeProvider } from '@/contexts/ThemeContext'
import { ToastProvider } from '@/contexts/ToastContext'
import { useAppRouter } from '@/navigation/routes'
import { AppShell, type ShellSummary } from '@/components/AppShell'
import { ContainersPage } from '@/pages/ContainersPage'
import { PlaceholderPage } from '@/pages/PlaceholderPage'

function AppContent() {
  const { page, search, navigate } = useAppRouter()
  const [summary, setSummary] = useState<ShellSummary>({})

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

  const handleOpenLogs = useCallback(
    (containerName: string) => {
      navigate('logs', { container: containerName })
    },
    [navigate],
  )

  return (
    <AppShell currentPage={page} onNavigate={(next) => navigate(next)} summary={summary}>
      {page === 'containers' ? (
        <ContainersPage
          onSummaryChange={handleContainerSummary}
          onOpenContainerLogs={handleOpenLogs}
        />
      ) : (
        <PlaceholderPage
          page={page}
          search={search}
          onBackToContainers={() => navigate('containers')}
        />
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
