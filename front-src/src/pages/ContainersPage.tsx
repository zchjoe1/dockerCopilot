import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Search,
  RefreshCw,
  ArrowUpCircle,
  Box,
  Activity,
  PowerOff,
  X,
  Cpu,
  MemoryStick,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ArrowUpDown,
} from 'lucide-react'
import {
  getTaskProgress,
  listContainers,
  obtainIcons,
  renameContainer,
  restartContainer,
  startContainer,
  stopContainer,
  updateContainer,
  uploadIcon,
  type ContainerInfo,
  type TaskProgress,
} from '@/api'
import { useToast } from '@/contexts/ToastContext'
import { formatBytes, formatBytesCompact, formatCpu } from '@/utils/format'
import { resolveContainerIcons } from '@/utils/containerIcons'
import { ContainerCard } from '@/components/containers/ContainerCard'
import { ContainerMobileRow } from '@/components/containers/ContainerMobileRow'
import { ContainerActionSheet } from '@/components/containers/ContainerActionSheet'
import { UpdateContainerModal } from '@/components/containers/UpdateContainerModal'
import { RenameContainerModal } from '@/components/containers/RenameContainerModal'
import { UploadIconModal } from '@/components/containers/UploadIconModal'

type FilterKey = 'all' | 'running' | 'stopped' | 'updatable'
type SortKey = 'update_first' | 'name' | 'status' | 'cpu' | 'mem'

interface TrackedTask {
  containerId: string
  containerName: string
  taskId: string
  progress: TaskProgress
}

interface ContainersPageProps {
  onSummaryChange: (summary: {
    totalContainers: number
    runningContainers: number
    updatableContainers: number
  }) => void
  onOpenContainerLogs: (containerName: string) => void
  requestedFilter?: {
    filter: FilterKey
    seq: number
  } | null
}

const POLL_INTERVAL_MS = 10_000
const TASK_POLL_MS = 900
const ICONS_CACHE_KEY = 'docker_copilot_image_logos'

function readCachedIcons(): Record<string, string> {
  try {
    const raw = localStorage.getItem(ICONS_CACHE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {}
  } catch {
    return {}
  }
}

export function ContainersPage({
  onSummaryChange,
  onOpenContainerLogs,
  requestedFilter,
}: ContainersPageProps) {
  const toast = useToast()

  const [containers, setContainers] = useState<ContainerInfo[]>([])
  const [icons, setIcons] = useState<Record<string, string>>(readCachedIcons)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [autoRefresh, setAutoRefresh] = useState(true)

  const [filter, setFilter] = useState<FilterKey>('all')
  const [query, setQuery] = useState('')
  const [sortBy, setSortBy] = useState<SortKey>('update_first')

  useEffect(() => {
    if (requestedFilter) {
      setFilter(requestedFilter.filter)
    }
  }, [requestedFilter])

  const [busyMap, setBusyMap] = useState<Record<string, string>>({})
  const [sheetTargetId, setSheetTargetId] = useState<string | null>(null)
  const [updateTarget, setUpdateTarget] = useState<ContainerInfo | null>(null)
  const [renameTarget, setRenameTarget] = useState<ContainerInfo | null>(null)
  const [iconTarget, setIconTarget] = useState<ContainerInfo | null>(null)
  const [modalSubmitting, setModalSubmitting] = useState(false)

  const [tasks, setTasks] = useState<Record<string, TrackedTask>>({})
  const tasksRef = useRef(tasks)
  tasksRef.current = tasks

  const fetchContainers = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true)
      try {
        const list = await listContainers()
        setContainers(list)
        setError(null)
        setLastUpdated(new Date())
      } catch (err) {
        const msg = err instanceof Error ? err.message : '读取容器列表失败'
        setError(msg)
        if (!silent) toast.error(msg)
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [toast],
  )

  useEffect(() => {
    void fetchContainers(false)
    obtainIcons()
      .then((latest) => {
        setIcons(latest)
        try {
          localStorage.setItem(ICONS_CACHE_KEY, JSON.stringify(latest))
        } catch {
          // ignore storage quota errors
        }
      })
      .catch(() => {})
  }, [fetchContainers])

  // 10s background polling (pauses when tab is hidden)
  useEffect(() => {
    if (!autoRefresh) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchContainers(true)
      }
    }, POLL_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [autoRefresh, fetchContainers])

  // Summary metrics
  const stats = useMemo(() => {
    let running = 0
    let stopped = 0
    let updatable = 0
    let totalCpu = 0
    let totalMem = 0
    let hasTelemetry = false

    for (const c of containers) {
      if (c.status.toLowerCase() === 'running') running++
      else stopped++
      if (c.haveUpdate) updatable++
      if (c.cpuPercent != null) {
        totalCpu += c.cpuPercent
        hasTelemetry = true
      }
      if (c.memUsed != null) {
        totalMem += c.memUsed
        hasTelemetry = true
      }
    }

    return {
      total: containers.length,
      running,
      stopped,
      updatable,
      totalCpu,
      totalMem,
      hasTelemetry,
    }
  }, [containers])

  useEffect(() => {
    onSummaryChange({
      totalContainers: stats.total,
      runningContainers: stats.running,
      updatableContainers: stats.updatable,
    })
  }, [onSummaryChange, stats.total, stats.running, stats.updatable])

  // Poll active update tasks
  const activeTaskIds = useMemo(
    () =>
      Object.values(tasks)
        .filter((t) => !t.progress.isDone)
        .map((t) => t.taskId),
    [tasks],
  )

  useEffect(() => {
    if (activeTaskIds.length === 0) return

    const poll = async () => {
      const current = Object.values(tasksRef.current).filter((t) => !t.progress.isDone)
      if (current.length === 0) return

      let anyFinished = false
      for (const item of current) {
        try {
          const prog = await getTaskProgress(item.taskId)
          setTasks((prev) => {
            const existing = prev[item.taskId]
            if (!existing) return prev
            return {
              ...prev,
              [item.taskId]: { ...existing, progress: prog },
            }
          })
          if (prog.isDone) {
            anyFinished = true
            const failed = prog.message.includes('失败')
            if (failed) {
              toast.error(`${item.containerName}：${prog.message}`)
            } else {
              toast.success(`${item.containerName}：${prog.message || '更新完成'}`)
            }
          }
        } catch {
          // ignore transient poll error
        }
      }

      if (anyFinished) {
        void fetchContainers(true)
      }
    }

    const timer = window.setInterval(() => {
      void poll()
    }, TASK_POLL_MS)
    return () => window.clearInterval(timer)
  }, [activeTaskIds.length, fetchContainers, toast])

  // Filtered & sorted list
  const visibleContainers = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = containers.filter((c) => {
      const isRunning = c.status.toLowerCase() === 'running'
      if (filter === 'running' && !isRunning) return false
      if (filter === 'stopped' && isRunning) return false
      if (filter === 'updatable' && !c.haveUpdate) return false

      if (!q) return true
      return (
        c.name.toLowerCase().includes(q) ||
        (c.usingImage || '').toLowerCase().includes(q) ||
        (c.createImage || '').toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q)
      )
    })

    const sorted = [...filtered]
    sorted.sort((a, b) => {
      if (sortBy === 'update_first') {
        if (a.haveUpdate !== b.haveUpdate) return a.haveUpdate ? -1 : 1
        const aRun = a.status.toLowerCase() === 'running' ? 0 : 1
        const bRun = b.status.toLowerCase() === 'running' ? 0 : 1
        if (aRun !== bRun) return aRun - bRun
        return a.name.localeCompare(b.name)
      }
      if (sortBy === 'status') {
        const aRun = a.status.toLowerCase() === 'running' ? 0 : 1
        const bRun = b.status.toLowerCase() === 'running' ? 0 : 1
        if (aRun !== bRun) return aRun - bRun
        return a.name.localeCompare(b.name)
      }
      if (sortBy === 'cpu') {
        return (b.cpuPercent ?? -1) - (a.cpuPercent ?? -1) || a.name.localeCompare(b.name)
      }
      if (sortBy === 'mem') {
        return (b.memUsed ?? -1) - (a.memUsed ?? -1) || a.name.localeCompare(b.name)
      }
      return a.name.localeCompare(b.name)
    })

    return sorted
  }, [containers, filter, query, sortBy])

  const taskByContainer = useMemo(() => {
    const map: Record<string, TaskProgress> = {}
    for (const t of Object.values(tasks)) {
      if (!t.progress.isDone) {
        map[t.containerId] = t.progress
      }
    }
    return map
  }, [tasks])

  const runAction = async (
    c: ContainerInfo,
    action: 'start' | 'stop' | 'restart',
    fn: (id: string) => Promise<void>,
    okText: string,
  ) => {
    setBusyMap((prev) => ({ ...prev, [c.id]: action }))
    try {
      await fn(c.id)
      toast.success(`${c.name} ${okText}`)
      await fetchContainers(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `${c.name} 操作失败`)
    } finally {
      setBusyMap((prev) => {
        const next = { ...prev }
        delete next[c.id]
        return next
      })
    }
  }

  const handleSubmitUpdate = async (
    c: ContainerInfo,
    payload: { containerName: string; imageNameAndTag: string },
  ) => {
    setModalSubmitting(true)
    try {
      const res = await updateContainer(c.id, payload)
      const taskId = res?.taskID
      if (taskId) {
        setTasks((prev) => ({
          ...prev,
          [taskId]: {
            containerId: c.id,
            containerName: payload.containerName,
            taskId,
            progress: {
              taskID: taskId,
              percentage: 5,
              message: '已提交更新任务…',
              name: payload.containerName,
              detailMsg: `目标镜像：${payload.imageNameAndTag}`,
              isDone: false,
            },
          },
        }))
        toast.info(`开始更新 ${payload.containerName}`)
      } else {
        toast.success(`已提交 ${payload.containerName} 更新`)
      }
      setUpdateTarget(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '发起更新失败')
    } finally {
      setModalSubmitting(false)
    }
  }

  const handleSubmitRename = async (c: ContainerInfo, newName: string) => {
    setModalSubmitting(true)
    try {
      await renameContainer(c.id, newName)
      toast.success(`已重命名为 ${newName}`)
      setRenameTarget(null)
      await fetchContainers(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '重命名失败')
    } finally {
      setModalSubmitting(false)
    }
  }

  const handleSubmitIcon = async (imageName: string, file: File) => {
    setModalSubmitting(true)
    try {
      await uploadIcon(imageName, file)
      const latest = await obtainIcons()
      setIcons(latest)
      try {
        localStorage.setItem(ICONS_CACHE_KEY, JSON.stringify(latest))
      } catch {
        // ignore storage quota errors
      }
      toast.success('图标已更新')
      setIconTarget(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '上传图标失败')
    } finally {
      setModalSubmitting(false)
    }
  }

  const dismissTask = (taskId: string) => {
    setTasks((prev) => {
      const next = { ...prev }
      delete next[taskId]
      return next
    })
  }

  const taskList = Object.values(tasks)
  const sheetTarget = useMemo(
    () => (sheetTargetId ? containers.find((c) => c.id === sheetTargetId) ?? null : null),
    [containers, sheetTargetId],
  )

  return (
    <div className="space-y-3 sm:space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 sm:items-end sm:gap-3">
        <div className="min-w-0">
          <h1 className="hidden text-[28px] font-bold tracking-tight text-[var(--ios-fg)] lg:block">
            容器
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--ios-fg-tertiary)] lg:mt-1 lg:text-[13px]">
            <span className="hidden sm:inline">管理运行态、实时资源与镜像更新</span>
            {stats.hasTelemetry ? (
              <span className="inline-flex items-center gap-2 rounded-full bg-[var(--ios-fill)] px-2.5 py-1 text-[11.5px] text-[var(--ios-fg-secondary)] tabular-nums sm:gap-2.5 sm:py-0.5 sm:text-[12px]">
                <span className="inline-flex items-center gap-1">
                  <Cpu className="h-3 w-3 text-[var(--ios-accent)]" />
                  {formatCpu(stats.totalCpu)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MemoryStick className="h-3 w-3 text-[var(--ios-green)]" />
                  <span className="sm:hidden">{formatBytesCompact(stats.totalMem)}</span>
                  <span className="hidden sm:inline">{formatBytes(stats.totalMem)}</span>
                </span>
              </span>
            ) : (
              <span className="sm:hidden">运行态与更新概览</span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium transition active:scale-95 sm:px-3 sm:py-1.5 sm:text-[12px] ${
              autoRefresh
                ? 'bg-[var(--ios-green)]/12 text-[var(--ios-green)]'
                : 'bg-[var(--ios-fill)] text-[var(--ios-fg-secondary)]'
            }`}
            title="切换 10 秒自动轮询"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                autoRefresh ? 'animate-pulse bg-[var(--ios-green)]' : 'bg-[var(--ios-fg-tertiary)]'
              }`}
            />
            {autoRefresh ? '10s' : '已暂停'}
            <span className="hidden sm:inline">{autoRefresh ? ' 实时' : '轮询'}</span>
          </button>

          <button
            type="button"
            onClick={() => void fetchContainers(false)}
            disabled={refreshing}
            className="ios-card inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium text-[var(--ios-fg)] transition hover:border-[var(--ios-fill-strong)] active:scale-95 disabled:opacity-60 sm:px-3.5 sm:py-1.5 sm:text-[13px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            刷新
          </button>
        </div>
      </div>

      {/* KPI Widget Strip (compact 4-col filter strip on mobile, full cards on sm+) */}
      <section className="grid grid-cols-4 gap-1.5 sm:gap-3" aria-label="容器概览">
        {[
          {
            key: 'all' as FilterKey,
            label: '全部容器',
            shortLabel: '全部',
            value: stats.total,
            icon: Box,
            accent: 'text-[var(--ios-accent)] bg-[var(--ios-accent)]/14',
            numTone: 'text-[var(--ios-fg)]',
          },
          {
            key: 'running' as FilterKey,
            label: '运行中',
            shortLabel: '运行中',
            value: stats.running,
            icon: Activity,
            accent: 'text-[var(--ios-green)] bg-[var(--ios-green)]/14',
            numTone: 'text-[var(--ios-green)] sm:text-[var(--ios-fg)]',
          },
          {
            key: 'stopped' as FilterKey,
            label: '已停止',
            shortLabel: '已停止',
            value: stats.stopped,
            icon: PowerOff,
            accent: 'text-[var(--ios-fg-secondary)] bg-[var(--ios-fill)]',
            numTone: 'text-[var(--ios-fg-secondary)] sm:text-[var(--ios-fg)]',
          },
          {
            key: 'updatable' as FilterKey,
            label: '可更新',
            shortLabel: '可更新',
            value: stats.updatable,
            icon: ArrowUpCircle,
            accent:
              stats.updatable > 0
                ? 'text-[var(--ios-orange)] bg-[var(--ios-orange)]/16'
                : 'text-[var(--ios-fg-secondary)] bg-[var(--ios-fill)]',
            numTone:
              stats.updatable > 0
                ? 'text-[var(--ios-orange)] sm:text-[var(--ios-fg)]'
                : 'text-[var(--ios-fg-secondary)] sm:text-[var(--ios-fg)]',
          },
        ].map((card) => {
          const Icon = card.icon
          const selected = filter === card.key
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setFilter(card.key)}
              className={`ios-card flex flex-col items-center justify-center rounded-[14px] px-1.5 py-2 text-center transition-all active:scale-[0.97] sm:flex-row sm:items-center sm:justify-between sm:rounded-[18px] sm:p-4 sm:text-left ${
                selected
                  ? 'ring-2 ring-[var(--ios-accent)]'
                  : 'hover:border-[var(--ios-fill-strong)]'
              }`}
            >
              <div className="min-w-0">
                <div className="truncate text-[10.5px] font-medium text-[var(--ios-fg-tertiary)] sm:text-[12px]">
                  <span className="sm:hidden">{card.shortLabel}</span>
                  <span className="hidden sm:inline">{card.label}</span>
                </div>
                <div
                  className={`mt-0.5 text-[18px] leading-none font-bold tracking-tight tabular-nums sm:mt-1 sm:text-[24px] ${card.numTone}`}
                >
                  {loading ? '—' : card.value}
                </div>
              </div>
              <div
                className={`hidden h-10 w-10 shrink-0 items-center justify-center rounded-2xl sm:flex ${card.accent}`}
              >
                <Icon className="h-5 w-5" />
              </div>
            </button>
          )
        })}
      </section>

      {/* Active / Recent Update Tasks Banner */}
      {taskList.length > 0 && (
        <section className="space-y-2.5" aria-label="更新任务进度">
          {taskList.map((item) => {
            const done = item.progress.isDone
            const failed = done && item.progress.message.includes('失败')
            return (
              <div
                key={item.taskId}
                className="ios-card flex flex-col gap-2 rounded-[18px] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2 text-[13px] font-semibold">
                    {!done ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--ios-accent)]" />
                    ) : failed ? (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--ios-red)]" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--ios-green)]" />
                    )}
                    <span className="truncate">{item.containerName}</span>
                    <span className="text-[12px] font-normal text-[var(--ios-fg-secondary)]">
                      {item.progress.message}
                    </span>
                    <span className="ml-auto font-mono text-[12px] text-[var(--ios-accent)] tabular-nums sm:ml-2">
                      {item.progress.percentage}%
                    </span>
                  </div>

                  <div className="h-1.5 overflow-hidden rounded-full bg-[var(--ios-fill)]">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        failed
                          ? 'bg-[var(--ios-red)]'
                          : done
                            ? 'bg-[var(--ios-green)]'
                            : 'bg-[var(--ios-accent)]'
                      }`}
                      style={{ width: `${Math.min(Math.max(item.progress.percentage, 5), 100)}%` }}
                    />
                  </div>

                  {item.progress.detailMsg && (
                    <p className="truncate font-mono text-[11px] text-[var(--ios-fg-tertiary)]">
                      {item.progress.detailMsg}
                    </p>
                  )}
                </div>

                {done && (
                  <button
                    type="button"
                    onClick={() => dismissTask(item.taskId)}
                    className="self-end rounded-xl bg-[var(--ios-fill)] px-3 py-1.5 text-[12px] font-medium text-[var(--ios-fg-secondary)] transition hover:bg-[var(--ios-fill-strong)] hover:text-[var(--ios-fg)] sm:self-center"
                  >
                    收起
                  </button>
                )}
              </div>
            )
          })}
        </section>
      )}

      {/* Search + Segmented Filter + Sort Toolbar */}
      <section className="flex flex-col gap-2 sm:gap-3 md:flex-row md:items-center md:justify-between">
        {/* iOS Segmented Control (hidden on mobile where the 4-col KPI bar already switches filters) */}
        <div className="hidden grid-cols-4 gap-1 rounded-xl bg-[var(--ios-fill)] p-1 sm:inline-grid sm:w-auto">
          {(
            [
              { key: 'all', label: '全部' },
              { key: 'running', label: '运行中' },
              { key: 'stopped', label: '已停止' },
              { key: 'updatable', label: `可更新${stats.updatable > 0 ? ` (${stats.updatable})` : ''}` },
            ] as { key: FilterKey; label: string }[]
          ).map((seg) => (
            <button
              key={seg.key}
              type="button"
              onClick={() => setFilter(seg.key)}
              className={`rounded-lg px-3 py-1.5 text-[12px] font-medium whitespace-nowrap transition-all ${
                filter === seg.key
                  ? 'bg-[var(--ios-card)] text-[var(--ios-fg)] shadow-sm'
                  : 'text-[var(--ios-fg-secondary)] hover:text-[var(--ios-fg)]'
              }`}
            >
              {seg.label}
            </button>
          ))}
        </div>

        {/* Search & Sort */}
        <div className="flex flex-1 items-center gap-1.5 sm:gap-2 md:max-w-lg md:justify-end">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ios-fg-tertiary)] sm:left-3 sm:h-4 sm:w-4" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索容器名或镜像…"
              className="w-full rounded-xl border border-[var(--ios-border)] bg-[var(--ios-card)] py-1.5 pr-7 pl-8 text-[12.5px] text-[var(--ios-fg)] outline-none transition placeholder:text-[var(--ios-fg-tertiary)] focus:border-[var(--ios-accent)] focus:ring-2 focus:ring-[var(--ios-accent)]/20 sm:py-2 sm:pr-8 sm:pl-9 sm:text-[13px]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="清空搜索"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-0.5 text-[var(--ios-fg-tertiary)] hover:bg-[var(--ios-fill)] hover:text-[var(--ios-fg)] sm:right-2.5"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="relative shrink-0">
            <ArrowUpDown className="pointer-events-none absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ios-fg-tertiary)] sm:left-2.5" />
            <select
              aria-label="排序方式"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="appearance-none rounded-xl border border-[var(--ios-border)] bg-[var(--ios-card)] py-1.5 pr-5 pl-7 text-[12px] font-medium text-[var(--ios-fg)] outline-none transition focus:border-[var(--ios-accent)] sm:py-2 sm:pr-7 sm:pl-8"
            >
              <option value="update_first">有更新优先</option>
              <option value="name">名称 A-Z</option>
              <option value="status">运行状态</option>
              <option value="cpu">CPU 占用</option>
              <option value="mem">内存占用</option>
            </select>
          </div>
        </div>
      </section>

      {/* Error State */}
      {error && !loading && containers.length === 0 && (
        <div className="ios-card flex flex-col items-center justify-center gap-3 rounded-[22px] px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--ios-red)]/14 text-[var(--ios-red)]">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-[15px] font-semibold">无法加载容器列表</h2>
            <p className="mt-1 text-[13px] text-[var(--ios-fg-tertiary)]">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => void fetchContainers(false)}
            className="mt-1 rounded-xl bg-[var(--ios-accent)] px-4 py-2 text-[13px] font-semibold text-white transition hover:brightness-110 active:scale-95"
          >
            重新加载
          </button>
        </div>
      )}

      {/* Loading Skeletons */}
      {loading && (
        <>
          <div className="ios-card divide-y divide-[var(--ios-separator)] overflow-hidden rounded-[18px] md:hidden">
            {Array.from({ length: 7 }).map((_, idx) => (
              <div key={idx} className="flex animate-pulse items-center gap-2.5 px-3 py-2.5">
                <div className="h-9 w-9 shrink-0 rounded-[11px] bg-[var(--ios-fill)]" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3.5 w-2/5 rounded bg-[var(--ios-fill)]" />
                  <div className="h-2.5 w-3/5 rounded bg-[var(--ios-fill)]" />
                </div>
                <div className="h-6 w-11 rounded-full bg-[var(--ios-fill)]" />
              </div>
            ))}
          </div>

          <div className="hidden grid-cols-1 gap-4 md:grid md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="ios-card h-[214px] animate-pulse rounded-[20px] p-5"
              >
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-[14px] bg-[var(--ios-fill)]" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-2/5 rounded-md bg-[var(--ios-fill)]" />
                    <div className="h-3 w-3/5 rounded-md bg-[var(--ios-fill)]" />
                  </div>
                </div>
                <div className="mt-4 h-9 rounded-xl bg-[var(--ios-fill)]" />
                <div className="mt-3 h-12 rounded-xl bg-[var(--ios-fill)]/70" />
              </div>
            ))}
          </div>
        </>
      )}

      {/* Empty Search/Filter Result */}
      {!loading && !error && visibleContainers.length === 0 && (
        <div className="ios-card flex flex-col items-center justify-center gap-2.5 rounded-[22px] px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--ios-fill)] text-[var(--ios-fg-tertiary)]">
            <Box className="h-6 w-6" />
          </div>
          <h2 className="text-[15px] font-semibold">
            {containers.length === 0 ? '暂无容器' : '没有匹配的容器'}
          </h2>
          <p className="text-[13px] text-[var(--ios-fg-tertiary)]">
            {containers.length === 0
              ? '当前 Docker 实例中尚未发现任何容器'
              : '尝试切换筛选条件或清空搜索关键词'}
          </p>
          {(filter !== 'all' || query) && (
            <button
              type="button"
              onClick={() => {
                setFilter('all')
                setQuery('')
              }}
              className="mt-1 rounded-xl bg-[var(--ios-fill)] px-4 py-1.5 text-[13px] font-medium text-[var(--ios-fg)] transition hover:bg-[var(--ios-fill-strong)]"
            >
              重置筛选
            </button>
          )}
        </div>
      )}

      {/* Container List: Mobile Compact iOS Inset Grouped List (< md) + Desktop Cards Grid (>= md) */}
      {!loading && visibleContainers.length > 0 && (
        <>
          <section
            aria-label="容器列表"
            className="ios-card divide-y divide-[var(--ios-separator)] overflow-hidden rounded-[18px] md:hidden"
          >
            {visibleContainers.map((c) => (
              <ContainerMobileRow
                key={c.id}
                container={c}
                iconUrls={resolveContainerIcons(c, icons)}
                busyAction={busyMap[c.id] ?? null}
                activeTask={taskByContainer[c.id]}
                onOpenSheet={(item) => setSheetTargetId(item.id)}
                onStart={(item) => void runAction(item, 'start', startContainer, '已启动')}
                onOpenUpdate={setUpdateTarget}
              />
            ))}
          </section>

          <section
            aria-label="容器卡片列表"
            className="hidden grid-cols-1 gap-4 md:grid md:grid-cols-2 xl:grid-cols-3"
          >
            {visibleContainers.map((c) => (
              <ContainerCard
                key={c.id}
                container={c}
                iconUrls={resolveContainerIcons(c, icons)}
                busyAction={busyMap[c.id] ?? null}
                activeTask={taskByContainer[c.id]}
                onStart={(item) => void runAction(item, 'start', startContainer, '已启动')}
                onStop={(item) => void runAction(item, 'stop', stopContainer, '已停止')}
                onRestart={(item) => void runAction(item, 'restart', restartContainer, '已重启')}
                onOpenUpdate={setUpdateTarget}
                onOpenRename={setRenameTarget}
                onOpenLogs={(item) => onOpenContainerLogs(item.name)}
                onOpenIconUpload={setIconTarget}
              />
            ))}
          </section>
        </>
      )}

      {/* Subtle Footer Timestamp */}
      {lastUpdated && !loading && (
        <div className="pt-0.5 text-right text-[11px] text-[var(--ios-fg-tertiary)] tabular-nums">
          显示 {visibleContainers.length} / {containers.length} 个容器 · 上次刷新{' '}
          {lastUpdated.toLocaleTimeString('zh-CN', { hour12: false })}
        </div>
      )}

      {/* Mobile iOS Action Sheet */}
      <ContainerActionSheet
        container={sheetTarget}
        iconUrls={sheetTarget ? resolveContainerIcons(sheetTarget, icons) : []}
        busyAction={sheetTarget ? busyMap[sheetTarget.id] ?? null : null}
        activeTask={sheetTarget ? taskByContainer[sheetTarget.id] : undefined}
        onClose={() => setSheetTargetId(null)}
        onStart={(item) => void runAction(item, 'start', startContainer, '已启动')}
        onStop={(item) => void runAction(item, 'stop', stopContainer, '已停止')}
        onRestart={(item) => void runAction(item, 'restart', restartContainer, '已重启')}
        onOpenUpdate={setUpdateTarget}
        onOpenRename={setRenameTarget}
        onOpenLogs={(item) => onOpenContainerLogs(item.name)}
        onOpenIconUpload={setIconTarget}
      />

      {/* Modals */}
      <UpdateContainerModal
        container={updateTarget}
        submitting={modalSubmitting}
        onClose={() => !modalSubmitting && setUpdateTarget(null)}
        onSubmit={(c, payload) => void handleSubmitUpdate(c, payload)}
      />

      <RenameContainerModal
        container={renameTarget}
        submitting={modalSubmitting}
        onClose={() => !modalSubmitting && setRenameTarget(null)}
        onSubmit={(c, newName) => void handleSubmitRename(c, newName)}
      />

      <UploadIconModal
        container={iconTarget}
        currentIconUrls={iconTarget ? resolveContainerIcons(iconTarget, icons) : []}
        submitting={modalSubmitting}
        onClose={() => !modalSubmitting && setIconTarget(null)}
        onSubmit={(imageName, file) => void handleSubmitIcon(imageName, file)}
      />
    </div>
  )
}
