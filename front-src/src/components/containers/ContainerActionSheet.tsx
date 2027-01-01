import { useEffect } from 'react'
import {
  Play,
  Square,
  RotateCw,
  ArrowUpCircle,
  Pencil,
  ScrollText,
  ImagePlus,
  Cpu,
  MemoryStick,
  Clock,
  Network,
  Loader2,
  X,
} from 'lucide-react'
import type { ContainerInfo, TaskProgress } from '@/api'
import {
  formatBytes,
  formatCpu,
  parseImageRef,
  summarizeContainerPorts,
  translateContainerStatus,
} from '@/utils/format'
import { ContainerAvatar } from './ContainerAvatar'

interface ContainerActionSheetProps {
  container: ContainerInfo | null
  iconUrls: string[]
  busyAction: string | null
  activeTask?: TaskProgress
  onClose: () => void
  onStart: (c: ContainerInfo) => void
  onStop: (c: ContainerInfo) => void
  onRestart: (c: ContainerInfo) => void
  onOpenUpdate: (c: ContainerInfo) => void
  onOpenRename: (c: ContainerInfo) => void
  onOpenLogs: (c: ContainerInfo) => void
  onOpenIconUpload?: (c: ContainerInfo) => void
}

function getBarColor(pct: number): string {
  if (pct >= 85) return 'bg-[var(--ios-red)]'
  if (pct >= 60) return 'bg-[var(--ios-orange)]'
  return 'bg-[var(--ios-accent)]'
}

export function ContainerActionSheet({
  container,
  iconUrls,
  busyAction,
  activeTask,
  onClose,
  onStart,
  onStop,
  onRestart,
  onOpenUpdate,
  onOpenRename,
  onOpenLogs,
  onOpenIconUpload,
}: ContainerActionSheetProps) {
  useEffect(() => {
    if (!container) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [container, onClose])

  if (!container) return null

  const isRunning = container.status.toLowerCase() === 'running'
  const statusMeta = translateContainerStatus(container.status)
  const imageText = container.createImage || container.usingImage || 'unknown'
  const { repo, tag } = parseImageRef(imageText)
  const portSummary = summarizeContainerPorts(container.ports, container.networkMode)
  const hasStats = container.cpuPercent != null || container.memUsed != null
  const isUpdating = Boolean(activeTask && !activeTask.isDone)
  const disabled = Boolean(busyAction) || isUpdating

  const cpuPct = container.cpuPercent ?? 0
  const cpuBarWidth = Math.min(Math.max(cpuPct, 0), 100)
  const hasMemLimit = (container.memLimit ?? 0) > 0
  const memPct = hasMemLimit ? Math.min(Math.max(container.memPercent ?? 0, 0), 100) : 0

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 px-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${container.name} 操作面板`}
    >
      <div
        className="w-full max-w-[440px] space-y-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ios-sheet max-h-[82dvh] overflow-y-auto rounded-[26px] p-4 text-[var(--ios-fg)]">
          {/* Drag Handle */}
          <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-[var(--ios-fill-strong)]" />

          {/* Header */}
          <div className="flex items-start gap-3">
            <ContainerAvatar name={container.name} iconUrls={iconUrls} size="md" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h2 className="truncate text-[16px] font-semibold tracking-tight">
                  {container.name}
                </h2>
                {container.haveUpdate && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[var(--ios-orange)]/15 px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ios-orange)]">
                    <ArrowUpCircle className="h-3 w-3" />
                    可更新
                  </span>
                )}
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px]">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    statusMeta.tone === 'running'
                      ? 'bg-[var(--ios-green)]/15 text-[var(--ios-green)]'
                      : statusMeta.tone === 'warning'
                        ? 'bg-[var(--ios-orange)]/15 text-[var(--ios-orange)]'
                        : 'bg-[var(--ios-fill)] text-[var(--ios-fg-secondary)]'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      statusMeta.tone === 'running'
                        ? 'bg-[var(--ios-green)]'
                        : statusMeta.tone === 'warning'
                          ? 'bg-[var(--ios-orange)]'
                          : 'bg-[var(--ios-fg-tertiary)]'
                    }`}
                  />
                  {statusMeta.label}
                </span>

                <span className="inline-flex min-w-0 items-center gap-1 truncate text-[var(--ios-fg-tertiary)]">
                  <Clock className="h-3 w-3 shrink-0" />
                  <span className="truncate">{container.runningTime || container.createTime}</span>
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="关闭面板"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--ios-fill)] text-[var(--ios-fg-secondary)] transition active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Details Card */}
          <div className="mt-3.5 space-y-2.5 rounded-2xl bg-[var(--ios-fill)]/75 p-3">
            {/* Image */}
            <div className="flex items-center justify-between gap-2 font-mono text-[11.5px]">
              <span className="min-w-0 truncate text-[var(--ios-fg-secondary)]">
                {repo || imageText}
              </span>
              {tag && (
                <span className="shrink-0 rounded-md bg-[var(--ios-card)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--ios-fg)]">
                  :{tag}
                </span>
              )}
            </div>

            {/* Ports */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1 text-[var(--ios-fg-tertiary)]">
                <Network className="h-3 w-3" />
                端口
              </span>
              {portSummary.all.length > 0 ? (
                portSummary.all.map((p) => (
                  <span
                    key={p}
                    className="rounded-md bg-[var(--ios-card)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--ios-fg)]"
                  >
                    {p}
                  </span>
                ))
              ) : (
                <span className="text-[var(--ios-fg-tertiary)]">{portSummary.primary}</span>
              )}
            </div>

            {/* Telemetry */}
            {hasStats && (
              <div className="grid grid-cols-2 gap-2.5 border-t border-[var(--ios-separator)] pt-2.5">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="inline-flex items-center gap-1 text-[var(--ios-fg-tertiary)]">
                      <Cpu className="h-3 w-3" />
                      CPU
                    </span>
                    <span className="font-semibold text-[var(--ios-fg)] tabular-nums">
                      {formatCpu(container.cpuPercent)}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-[var(--ios-fill-strong)]">
                    <div
                      className={`h-full rounded-full ${getBarColor(cpuBarWidth)}`}
                      style={{ width: `${Math.max(cpuBarWidth, cpuPct > 0 ? 3 : 0)}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1 text-[11px]">
                    <span className="inline-flex shrink-0 items-center gap-1 text-[var(--ios-fg-tertiary)]">
                      <MemoryStick className="h-3 w-3" />
                      内存
                    </span>
                    <span className="truncate font-semibold text-[var(--ios-fg)] tabular-nums">
                      {formatBytes(container.memUsed)}
                      {hasMemLimit && (
                        <span className="font-normal text-[var(--ios-fg-tertiary)]">
                          /{formatBytes(container.memLimit)}
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-[var(--ios-fill-strong)]">
                    <div
                      className={`h-full rounded-full ${
                        hasMemLimit ? getBarColor(memPct) : 'bg-[var(--ios-green)]/80'
                      }`}
                      style={{
                        width: hasMemLimit
                          ? `${Math.max(memPct, memPct > 0 ? 3 : 0)}%`
                          : container.memUsed
                            ? '100%'
                            : '0%',
                        opacity: hasMemLimit ? 1 : 0.45,
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Update Task Progress */}
            {isUpdating && activeTask && (
              <div className="border-t border-[var(--ios-separator)] pt-2.5">
                <div className="flex items-center justify-between gap-2 text-[11.5px] text-[var(--ios-accent)]">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {activeTask.message || '正在更新…'}
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {activeTask.percentage}%
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--ios-accent)]/20">
                  <div
                    className="h-full rounded-full bg-[var(--ios-accent)] transition-all duration-300"
                    style={{ width: `${Math.min(Math.max(activeTask.percentage, 5), 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Primary Lifecycle Actions */}
          <div className="mt-3.5 grid grid-cols-3 gap-2">
            {isRunning ? (
              <>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onClose()
                    onRestart(container)
                  }}
                  className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-[var(--ios-fill)] py-2.5 text-[12px] font-medium text-[var(--ios-fg)] transition active:scale-95 disabled:opacity-50"
                >
                  {busyAction === 'restart' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RotateCw className="h-4 w-4" />
                  )}
                  重启
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onClose()
                    onStop(container)
                  }}
                  className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-[var(--ios-red)]/12 py-2.5 text-[12px] font-medium text-[var(--ios-red)] transition active:scale-95 disabled:opacity-50"
                >
                  {busyAction === 'stop' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Square className="h-3.5 w-3.5 fill-current" />
                  )}
                  停止
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  onClose()
                  onStart(container)
                }}
                className="col-span-2 flex items-center justify-center gap-1.5 rounded-2xl bg-[var(--ios-green)]/15 py-3 text-[13px] font-semibold text-[var(--ios-green)] transition active:scale-95 disabled:opacity-50"
              >
                {busyAction === 'start' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4 fill-current" />
                )}
                启动容器
              </button>
            )}

            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                onClose()
                onOpenUpdate(container)
              }}
              className={`flex flex-col items-center justify-center gap-1 rounded-2xl py-2.5 text-[12px] font-semibold transition active:scale-95 disabled:opacity-50 ${
                container.haveUpdate
                  ? 'bg-[var(--ios-accent)] text-white shadow-sm'
                  : 'bg-[var(--ios-fill)] text-[var(--ios-fg)]'
              }`}
            >
              {isUpdating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUpCircle className="h-4 w-4" />
              )}
              更新镜像
            </button>
          </div>

          {/* Secondary Grouped Actions */}
          <div className="mt-3 divide-y divide-[var(--ios-separator)] overflow-hidden rounded-2xl bg-[var(--ios-card)]/70">
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                onClose()
                onOpenLogs(container)
              }}
              className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left text-[13.5px] font-medium text-[var(--ios-fg)] transition active:bg-[var(--ios-fill)] disabled:opacity-50"
            >
              <ScrollText className="h-4 w-4 text-[var(--ios-accent)]" />
              查看实时日志
            </button>

            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                onClose()
                onOpenRename(container)
              }}
              className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left text-[13.5px] font-medium text-[var(--ios-fg)] transition active:bg-[var(--ios-fill)] disabled:opacity-50"
            >
              <Pencil className="h-4 w-4 text-[var(--ios-fg-secondary)]" />
              重命名容器
            </button>

            {onOpenIconUpload && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  onClose()
                  onOpenIconUpload(container)
                }}
                className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left text-[13.5px] font-medium text-[var(--ios-fg)] transition active:bg-[var(--ios-fill)] disabled:opacity-50"
              >
                <ImagePlus className="h-4 w-4 text-[var(--ios-fg-secondary)]" />
                自定义容器图标
              </button>
            )}
          </div>
        </div>

        {/* iOS Cancel Pill */}
        <button
          type="button"
          onClick={onClose}
          className="ios-sheet w-full rounded-[20px] py-3 text-[15px] font-semibold text-[var(--ios-accent)] transition active:scale-[0.98]"
        >
          取消
        </button>
      </div>
    </div>
  )
}
