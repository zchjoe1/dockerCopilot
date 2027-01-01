import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Archive,
  RefreshCw,
  FileJson,
  FileCode2,
  RotateCcw,
  Trash2,
  Plus,
  Search,
  X,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Clock,
  Layers,
} from 'lucide-react'
import {
  backupToCompose,
  createBackup,
  deleteBackup,
  getTaskProgress,
  listBackups,
  restoreBackup,
  type TaskProgress,
} from '@/api'
import { useToast } from '@/contexts/ToastContext'
import { ConfirmModal } from '@/components/ConfirmModal'

type BackupFilter = 'all' | 'json' | 'yaml'

interface ParsedBackup {
  filename: string
  kind: 'json' | 'yaml' | 'other'
  timeLabel: string | null
}

interface TrackedRestore {
  filename: string
  taskId: string
  progress: TaskProgress
}

function parseBackupItem(filename: string): ParsedBackup {
  const lower = filename.toLowerCase()
  const kind: ParsedBackup['kind'] = lower.endsWith('.json')
    ? 'json'
    : lower.endsWith('.yaml') || lower.endsWith('.yml')
      ? 'yaml'
      : 'other'

  // 匹配 backup-2026-11-10-15-04-05.json 或 2026-11-10
  const fullTs = /(\d{4})-(\d{2})-(\d{2})[-_ ](\d{2})-(\d{2})-(\d{2})/.exec(filename)
  if (fullTs) {
    return {
      filename,
      kind,
      timeLabel: `${fullTs[1]}-${fullTs[2]}-${fullTs[3]} ${fullTs[4]}:${fullTs[5]}:${fullTs[6]}`,
    }
  }
  const dateOnly = /(\d{4})-(\d{2})-(\d{2})/.exec(filename)
  return {
    filename,
    kind,
    timeLabel: dateOnly ? `${dateOnly[1]}-${dateOnly[2]}-${dateOnly[3]}` : null,
  }
}

interface BackupsPageProps {
  isActive?: boolean
}

export function BackupsPage({ isActive = true }: BackupsPageProps) {
  const toast = useToast()

  const [files, setFiles] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const wasActiveRef = useRef(isActive)
  const lastFetchedAtRef = useRef(0)

  const [filter, setFilter] = useState<BackupFilter>('all')
  const [query, setQuery] = useState('')

  const [creatingJson, setCreatingJson] = useState(false)
  const [creatingCompose, setCreatingCompose] = useState(false)

  const [restoreTarget, setRestoreTarget] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null)
  const [modalBusy, setModalBusy] = useState(false)

  const [restoreTasks, setRestoreTasks] = useState<Record<string, TrackedRestore>>({})
  const tasksRef = useRef(restoreTasks)
  tasksRef.current = restoreTasks

  const fetchBackups = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true)
      try {
        const list = await listBackups()
        setFiles(list)
        setError(null)
        lastFetchedAtRef.current = Date.now()
      } catch (err) {
        const msg = err instanceof Error ? err.message : '读取备份列表失败'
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
    void fetchBackups(false)
  }, [fetchBackups])

  useEffect(() => {
    const justBecameActive = isActive && !wasActiveRef.current
    wasActiveRef.current = isActive
    if (justBecameActive && Date.now() - lastFetchedAtRef.current > 15_000) {
      void fetchBackups(true)
    }
  }, [isActive, fetchBackups])

  // Poll active restore tasks
  const activeTaskCount = useMemo(
    () => Object.values(restoreTasks).filter((t) => !t.progress.isDone).length,
    [restoreTasks],
  )

  useEffect(() => {
    if (activeTaskCount === 0) return

    const poll = async () => {
      const active = Object.values(tasksRef.current).filter((t) => !t.progress.isDone)
      if (active.length === 0) return
      for (const item of active) {
        try {
          const prog = await getTaskProgress(item.taskId)
          setRestoreTasks((prev) => {
            const cur = prev[item.taskId]
            if (!cur) return prev
            return { ...prev, [item.taskId]: { ...cur, progress: prog } }
          })
          if (prog.isDone) {
            if (prog.message.includes('失败')) {
              toast.error(`恢复 ${item.filename}：${prog.message}`)
            } else {
              toast.success(`恢复 ${item.filename}：${prog.message || '完成'}`)
            }
          }
        } catch {
          // ignore transient error
        }
      }
    }

    const timer = window.setInterval(() => {
      void poll()
    }, 900)
    return () => window.clearInterval(timer)
  }, [activeTaskCount, toast])

  const parsedList = useMemo(() => {
    return files
      .map(parseBackupItem)
      .sort((a, b) => b.filename.localeCompare(a.filename))
  }, [files])

  const stats = useMemo(() => {
    let json = 0
    let yaml = 0
    for (const item of parsedList) {
      if (item.kind === 'json') json++
      else if (item.kind === 'yaml') yaml++
    }
    return { total: parsedList.length, json, yaml }
  }, [parsedList])

  const visibleList = useMemo(() => {
    const q = query.trim().toLowerCase()
    return parsedList.filter((item) => {
      if (filter === 'json' && item.kind !== 'json') return false
      if (filter === 'yaml' && item.kind !== 'yaml') return false
      if (!q) return true
      return (
        item.filename.toLowerCase().includes(q) ||
        (item.timeLabel || '').toLowerCase().includes(q)
      )
    })
  }, [parsedList, filter, query])

  const handleCreateBackup = async () => {
    setCreatingJson(true)
    try {
      await createBackup()
      toast.success('已创建容器配置快照 (.json)')
      await fetchBackups(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '创建配置备份失败')
    } finally {
      setCreatingJson(false)
    }
  }

  const handleExportCompose = async () => {
    setCreatingCompose(true)
    try {
      await backupToCompose()
      toast.success('已导出 Compose 备份 (.yaml)')
      await fetchBackups(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导出 Compose 失败')
    } finally {
      setCreatingCompose(false)
    }
  }

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return
    setModalBusy(true)
    try {
      const res = await restoreBackup(restoreTarget)
      const taskId = res?.taskID
      if (taskId) {
        setRestoreTasks((prev) => ({
          ...prev,
          [taskId]: {
            filename: restoreTarget,
            taskId,
            progress: {
              taskID: taskId,
              percentage: 5,
              message: '已提交恢复任务…',
              name: restoreTarget,
              detailMsg: '正在读取配置并拉取所需镜像',
              isDone: false,
            },
          },
        }))
        toast.info(`已开始恢复：${restoreTarget}`)
      } else {
        toast.success(`已触发恢复：${restoreTarget}`)
      }
      setRestoreTarget(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '发起恢复失败')
    } finally {
      setModalBusy(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setModalBusy(true)
    try {
      await deleteBackup(deleteTarget)
      toast.success(`已删除备份：${deleteTarget}`)
      setDeleteTarget(null)
      await fetchBackups(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除备份失败')
    } finally {
      setModalBusy(false)
    }
  }

  const dismissTask = (taskId: string) => {
    setRestoreTasks((prev) => {
      const next = { ...prev }
      delete next[taskId]
      return next
    })
  }

  const taskList = Object.values(restoreTasks)

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:items-end sm:gap-3">
        <div className="min-w-0">
          <h1 className="hidden text-[28px] font-bold tracking-tight text-[var(--ios-fg)] lg:block">
            备份
          </h1>
          <p className="text-[12.5px] text-[var(--ios-fg-tertiary)] lg:mt-1 lg:text-[13px]">
            容器配置快照备份、一键恢复重建与 Compose 导出
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={creatingJson}
            onClick={() => void handleCreateBackup()}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-[var(--ios-accent)] px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-sm transition hover:brightness-110 active:scale-95 disabled:opacity-60 sm:px-4 sm:text-[13px]"
          >
            {creatingJson ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            创建配置快照
          </button>

          <button
            type="button"
            disabled={creatingCompose}
            onClick={() => void handleExportCompose()}
            className="ios-card inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium text-[var(--ios-fg)] transition hover:border-[var(--ios-fill-strong)] active:scale-95 disabled:opacity-60 sm:px-3.5 sm:text-[13px]"
          >
            {creatingCompose ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileCode2 className="h-3.5 w-3.5 text-[var(--ios-green)]" />
            )}
            导出 Compose
          </button>

          <button
            type="button"
            onClick={() => void fetchBackups(false)}
            disabled={refreshing}
            className="ios-card inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium text-[var(--ios-fg)] transition hover:border-[var(--ios-fill-strong)] active:scale-95 disabled:opacity-60 sm:px-3.5 sm:text-[13px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            刷新
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-3 gap-2 sm:gap-3" aria-label="备份统计">
        {[
          {
            key: 'all' as BackupFilter,
            label: '全部备份',
            shortLabel: '全部',
            value: stats.total,
            icon: Archive,
            accent: 'text-[var(--ios-accent)] bg-[var(--ios-accent)]/14',
          },
          {
            key: 'json' as BackupFilter,
            label: '配置快照 (.json)',
            shortLabel: '快照 .json',
            value: stats.json,
            icon: FileJson,
            accent: 'text-[var(--ios-green)] bg-[var(--ios-green)]/14',
          },
          {
            key: 'yaml' as BackupFilter,
            label: 'Compose 导出 (.yaml)',
            shortLabel: 'Compose',
            value: stats.yaml,
            icon: Layers,
            accent: 'text-[var(--ios-orange)] bg-[var(--ios-orange)]/15',
          },
        ].map((card) => {
          const Icon = card.icon
          const selected = filter === card.key
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setFilter(card.key)}
              className={`ios-card flex items-center justify-between rounded-[16px] p-3 text-left transition-all active:scale-[0.98] sm:rounded-[18px] sm:p-4 ${
                selected ? 'ring-2 ring-[var(--ios-accent)]' : 'hover:border-[var(--ios-fill-strong)]'
              }`}
            >
              <div className="min-w-0">
                <div className="truncate text-[11px] font-medium text-[var(--ios-fg-tertiary)] sm:text-[12px]">
                  <span className="sm:hidden">{card.shortLabel}</span>
                  <span className="hidden sm:inline">{card.label}</span>
                </div>
                <div className="mt-1 text-[20px] leading-none font-bold tracking-tight text-[var(--ios-fg)] tabular-nums sm:text-[24px]">
                  {loading ? '—' : card.value}
                </div>
              </div>
              <div className={`hidden h-10 w-10 shrink-0 items-center justify-center rounded-2xl sm:flex ${card.accent}`}>
                <Icon className="h-5 w-5" />
              </div>
            </button>
          )
        })}
      </section>

      {/* Active Restore Tasks */}
      {taskList.length > 0 && (
        <section className="space-y-2.5" aria-label="恢复任务进度">
          {taskList.map((item) => {
            const done = item.progress.isDone
            const failed = done && item.progress.message.includes('失败')
            return (
              <div key={item.taskId} className="dc-fade-up ios-card space-y-2.5 rounded-[18px] p-4">
                <div className="flex flex-wrap items-center gap-2 text-[13px] font-semibold">
                  {!done ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--ios-accent)]" />
                  ) : failed ? (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--ios-red)]" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--ios-green)]" />
                  )}
                  <span className="min-w-0 break-all font-mono">{item.filename}</span>
                  <span className="font-normal text-[var(--ios-fg-secondary)]">
                    {item.progress.message}
                  </span>
                  <span className="ml-auto font-mono text-[12px] text-[var(--ios-accent)] tabular-nums">
                    {item.progress.percentage}%
                  </span>
                  {done && (
                    <button
                      type="button"
                      onClick={() => dismissTask(item.taskId)}
                      className="rounded-lg bg-[var(--ios-fill)] px-2.5 py-1 text-[11px] font-medium text-[var(--ios-fg-secondary)] hover:bg-[var(--ios-fill-strong)] hover:text-[var(--ios-fg)]"
                    >
                      收起
                    </button>
                  )}
                </div>

                <div className="h-1.5 overflow-hidden rounded-full bg-[var(--ios-fill)]">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      failed
                        ? 'bg-[var(--ios-red)]'
                        : done
                          ? 'bg-[var(--ios-green)]'
                          : 'dc-progress-active bg-[var(--ios-accent)]'
                    }`}
                    style={{ width: `${Math.min(Math.max(item.progress.percentage, 5), 100)}%` }}
                  />
                </div>

                {item.progress.detailMsg && (
                  <pre className="max-h-40 overflow-auto rounded-xl bg-[var(--ios-fill)]/75 p-3 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-[var(--ios-fg-secondary)]">
                    {item.progress.detailMsg}
                  </pre>
                )}
              </div>
            )
          })}
        </section>
      )}

      {/* Toolbar */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-grid grid-cols-3 gap-1 rounded-xl bg-[var(--ios-fill)] p-1 sm:w-auto">
          {(
            [
              { key: 'all', label: '全部' },
              { key: 'json', label: '配置快照' },
              { key: 'yaml', label: 'Compose' },
            ] as { key: BackupFilter; label: string }[]
          ).map((seg) => (
            <button
              key={seg.key}
              type="button"
              onClick={() => setFilter(seg.key)}
              className={`rounded-lg px-3.5 py-1.5 text-[12px] font-medium whitespace-nowrap transition-all ${
                filter === seg.key
                  ? 'bg-[var(--ios-card)] text-[var(--ios-fg)] shadow-sm'
                  : 'text-[var(--ios-fg-secondary)] hover:text-[var(--ios-fg)]'
              }`}
            >
              {seg.label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--ios-fg-tertiary)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索备份文件名…"
            className="w-full rounded-xl border border-[var(--ios-border)] bg-[var(--ios-card)] py-2 pr-8 pl-9 text-[13px] text-[var(--ios-fg)] outline-none transition placeholder:text-[var(--ios-fg-tertiary)] focus:border-[var(--ios-accent)] focus:ring-2 focus:ring-[var(--ios-accent)]/20"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="清空搜索"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-0.5 text-[var(--ios-fg-tertiary)] hover:bg-[var(--ios-fill)] hover:text-[var(--ios-fg)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </section>

      {/* Error State */}
      {error && !loading && files.length === 0 && (
        <div className="ios-card flex flex-col items-center justify-center gap-3 rounded-[22px] px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--ios-red)]/14 text-[var(--ios-red)]">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-[15px] font-semibold">无法加载备份列表</h2>
            <p className="mt-1 text-[13px] text-[var(--ios-fg-tertiary)]">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => void fetchBackups(false)}
            className="mt-1 rounded-xl bg-[var(--ios-accent)] px-4 py-2 text-[13px] font-semibold text-white transition hover:brightness-110 active:scale-95"
          >
            重新加载
          </button>
        </div>
      )}

      {/* Loading Skeletons */}
      {loading && (
        <div className="ios-card divide-y divide-[var(--ios-separator)] overflow-hidden rounded-[22px]">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="flex animate-pulse items-center justify-between gap-4 p-4 sm:px-5">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-[var(--ios-fill)]" />
                <div className="space-y-2">
                  <div className="h-4 w-56 rounded-md bg-[var(--ios-fill)]" />
                  <div className="h-3 w-32 rounded-md bg-[var(--ios-fill)]" />
                </div>
              </div>
              <div className="h-8 w-28 rounded-xl bg-[var(--ios-fill)]" />
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && visibleList.length === 0 && (
        <div className="ios-card flex flex-col items-center justify-center gap-2.5 rounded-[22px] px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--ios-fill)] text-[var(--ios-fg-tertiary)]">
            <Archive className="h-6 w-6" />
          </div>
          <h2 className="text-[15px] font-semibold">
            {files.length === 0 ? '暂无备份文件' : '没有匹配的备份'}
          </h2>
          <p className="text-[13px] text-[var(--ios-fg-tertiary)]">
            {files.length === 0
              ? '点击右上角「创建配置快照」或「导出 Compose」即可生成备份'
              : '尝试切换筛选标签或清空搜索关键词'}
          </p>
        </div>
      )}

      {/* Backup File List */}
      {!loading && visibleList.length > 0 && (
        <section
          aria-label="备份文件清单"
          className="ios-card divide-y divide-[var(--ios-separator)] overflow-hidden rounded-[22px]"
        >
          {visibleList.map((item) => {
            const isJson = item.kind === 'json'
            return (
              <div
                key={item.filename}
                className="flex flex-col gap-3 p-4 transition-colors hover:bg-[var(--ios-fill)]/35 sm:flex-row sm:items-center sm:justify-between sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                      isJson
                        ? 'bg-[var(--ios-green)]/14 text-[var(--ios-green)]'
                        : 'bg-[var(--ios-orange)]/15 text-[var(--ios-orange)]'
                    }`}
                  >
                    {isJson ? <FileJson className="h-5 w-5" /> : <FileCode2 className="h-5 w-5" />}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="max-w-full break-all font-mono text-[13.5px] font-semibold text-[var(--ios-fg)]">
                        {item.filename}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          isJson
                            ? 'bg-[var(--ios-green)]/14 text-[var(--ios-green)]'
                            : 'bg-[var(--ios-orange)]/15 text-[var(--ios-orange)]'
                        }`}
                      >
                        {isJson ? '可恢复快照' : 'Compose 导出'}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--ios-fg-tertiary)]">
                      {item.timeLabel && (
                        <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
                          <Clock className="h-3 w-3" />
                          {item.timeLabel}
                        </span>
                      )}
                      <span>
                        {isJson
                          ? '包含容器完整运行配置（环境变量、卷挂载与网络）'
                          : '仅作 docker-compose 参考导出，不支持一键恢复'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                  {isJson && (
                    <button
                      type="button"
                      onClick={() => setRestoreTarget(item.filename)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-[var(--ios-accent)]/14 px-3 py-1.5 text-[12px] font-semibold text-[var(--ios-accent)] transition hover:bg-[var(--ios-accent)]/22 active:scale-95"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      恢复
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item.filename)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-[var(--ios-red)]/12 px-3 py-1.5 text-[12px] font-medium text-[var(--ios-red)] transition hover:bg-[var(--ios-red)]/20 active:scale-95"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    删除
                  </button>
                </div>
              </div>
            )
          })}
        </section>
      )}

      {/* Info Footer */}
      <div className="rounded-2xl bg-[var(--ios-fill)]/70 px-4 py-3 text-[12px] leading-relaxed text-[var(--ios-fg-secondary)]">
        备份文件默认保存在容器内 <code className="font-mono text-[var(--ios-fg)]">/data/backups</code>（或{' '}
        <code className="font-mono text-[var(--ios-fg)]">BACKUP_DIR</code>）。快照文件包含容器环境变量，已在服务端收紧至{' '}
        <code className="font-mono text-[var(--ios-fg)]">0600</code> 权限保存。
      </div>

      {/* Confirm Restore Modal */}
      <ConfirmModal
        open={Boolean(restoreTarget)}
        title="从快照恢复容器"
        subtitle={restoreTarget ?? undefined}
        description={
          <>
            将读取快照 <code className="font-mono text-[var(--ios-fg)]">{restoreTarget}</code>，依次拉取镜像并按备份配置创建及启动容器。
            <span className="mt-1.5 block text-[12px] text-[var(--ios-fg-tertiary)]">
              若同名容器已存在，该项会在恢复结果中报错跳过，其余容器不受影响。
            </span>
          </>
        }
        confirmText="开始恢复"
        tone="primary"
        loading={modalBusy}
        onConfirm={() => void handleConfirmRestore()}
        onClose={() => setRestoreTarget(null)}
      />

      {/* Confirm Delete Modal */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="删除备份文件"
        subtitle={deleteTarget ?? undefined}
        description={
          <>
            确认永久删除备份文件{' '}
            <code className="font-mono text-[var(--ios-fg)]">{deleteTarget}</code> 吗？删除后无法撤销。
          </>
        }
        confirmText="确认删除"
        tone="danger"
        loading={modalBusy}
        onConfirm={() => void handleConfirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  )
}
