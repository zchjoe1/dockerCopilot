import {
  Play,
  Square,
  RotateCw,
  ArrowUpCircle,
  Pencil,
  ScrollText,
  Cpu,
  MemoryStick,
  Clock,
  Network,
  Loader2,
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

interface ContainerCardProps {
  container: ContainerInfo
  iconUrls: string[]
  busyAction: string | null
  activeTask?: TaskProgress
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

export function ContainerCard({
  container,
  iconUrls,
  busyAction,
  activeTask,
  onStart,
  onStop,
  onRestart,
  onOpenUpdate,
  onOpenRename,
  onOpenLogs,
  onOpenIconUpload,
}: ContainerCardProps) {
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
    <article className="ios-card flex flex-col justify-between gap-4 rounded-[20px] p-4 transition-all duration-200 hover:border-[var(--ios-fill-strong)] sm:p-5">
      {/* Top: Avatar + Title + Status + Update Badge */}
      <div className="space-y-3">
        <div className="flex items-start gap-3">
          {onOpenIconUpload ? (
            <button
              type="button"
              onClick={() => onOpenIconUpload(container)}
              title="点击自定义图标"
              className="group relative shrink-0 rounded-[14px] transition active:scale-95 focus:outline-none focus:ring-2 focus:ring-[var(--ios-accent)]/40"
            >
              <ContainerAvatar name={container.name} iconUrls={iconUrls} />
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-[14px] bg-black/45 text-[10px] font-medium text-white opacity-0 transition group-hover:opacity-100">
                换图
              </span>
            </button>
          ) : (
            <ContainerAvatar name={container.name} iconUrls={iconUrls} />
          )}

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3
                title={container.name}
                className="truncate text-[15px] font-semibold tracking-tight text-[var(--ios-fg)]"
              >
                {container.name}
              </h3>
              {container.haveUpdate && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--ios-orange)]/15 px-2 py-0.5 text-[11px] font-semibold text-[var(--ios-orange)]">
                  <ArrowUpCircle className="h-3 w-3" />
                  可更新
                </span>
              )}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px]">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${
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

              <span
                title={`创建时间：${container.createTime}`}
                className="inline-flex min-w-0 items-center gap-1 truncate text-[12px] text-[var(--ios-fg-tertiary)]"
              >
                <Clock className="h-3 w-3 shrink-0" />
                <span className="truncate">{container.runningTime || container.createTime}</span>
              </span>

              {portSummary.all.length > 0 && (
                <span
                  title={`端口：${portSummary.all.join(', ')}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[var(--ios-fill)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--ios-fg-secondary)]"
                >
                  <Network className="h-3 w-3 opacity-70" />
                  {portSummary.primary}
                  {portSummary.extraCount > 0 ? ` +${portSummary.extraCount}` : ''}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Image Info Pill */}
        <div
          title={imageText}
          className="flex items-center justify-between gap-2 rounded-xl bg-[var(--ios-fill)] px-3 py-2 font-mono text-[12px]"
        >
          <span className="min-w-0 truncate text-[var(--ios-fg-secondary)]">
            {repo || imageText}
          </span>
          {tag && (
            <span className="shrink-0 rounded-md bg-[var(--ios-card)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ios-fg)]">
              :{tag}
            </span>
          )}
        </div>

        {/* Live Telemetry (CPU & Memory) */}
        {hasStats && (
          <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-[var(--ios-fill)]/70 p-3">
            {/* CPU */}
            <div className="space-y-1.5">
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
                  className={`h-full rounded-full transition-all duration-500 ${getBarColor(cpuBarWidth)}`}
                  style={{ width: `${Math.max(cpuBarWidth, cpuPct > 0 ? 3 : 0)}%` }}
                />
              </div>
            </div>

            {/* Memory */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-1 text-[11px]">
                <span className="inline-flex shrink-0 items-center gap-1 text-[var(--ios-fg-tertiary)]">
                  <MemoryStick className="h-3 w-3" />
                  内存
                </span>
                <span
                  title={
                    hasMemLimit
                      ? `${formatBytes(container.memUsed)} / ${formatBytes(container.memLimit)} (${memPct.toFixed(1)}%)`
                      : formatBytes(container.memUsed)
                  }
                  className="truncate font-semibold text-[var(--ios-fg)] tabular-nums"
                >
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
                  className={`h-full rounded-full transition-all duration-500 ${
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

        {/* Active Update Progress Strip */}
        {activeTask && !activeTask.isDone && (
          <div className="rounded-xl border border-[var(--ios-accent)]/30 bg-[var(--ios-accent)]/10 p-3">
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ios-accent)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {activeTask.message || '正在更新…'}
              </span>
              <span className="font-semibold text-[var(--ios-accent)] tabular-nums">
                {activeTask.percentage}%
              </span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--ios-accent)]/20">
              <div
                className="h-full rounded-full bg-[var(--ios-accent)] transition-all duration-300"
                style={{ width: `${Math.min(Math.max(activeTask.percentage, 5), 100)}%` }}
              />
            </div>
            {activeTask.detailMsg && activeTask.detailMsg !== activeTask.message && (
              <p className="mt-1.5 truncate font-mono text-[11px] text-[var(--ios-fg-secondary)]">
                {activeTask.detailMsg}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Bottom: Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--ios-border)] pt-3">
        <div className="flex items-center gap-1.5">
          {isRunning ? (
            <>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onRestart(container)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ios-fill)] px-3 py-1.5 text-[12px] font-medium text-[var(--ios-fg)] transition hover:bg-[var(--ios-fill-strong)] active:scale-95 disabled:opacity-50"
              >
                {busyAction === 'restart' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RotateCw className="h-3.5 w-3.5" />
                )}
                重启
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onStop(container)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ios-red)]/12 px-3 py-1.5 text-[12px] font-medium text-[var(--ios-red)] transition hover:bg-[var(--ios-red)]/20 active:scale-95 disabled:opacity-50"
              >
                {busyAction === 'stop' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Square className="h-3 w-3 fill-current" />
                )}
                停止
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onStart(container)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ios-green)]/15 px-3 py-1.5 text-[12px] font-semibold text-[var(--ios-green)] transition hover:bg-[var(--ios-green)]/25 active:scale-95 disabled:opacity-50"
            >
              {busyAction === 'start' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" />
              )}
              启动
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onOpenLogs(container)}
            title="查看容器日志"
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--ios-fill)] text-[var(--ios-fg-secondary)] transition hover:bg-[var(--ios-fill-strong)] hover:text-[var(--ios-fg)] active:scale-95 disabled:opacity-50"
          >
            <ScrollText className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={() => onOpenRename(container)}
            title="重命名容器"
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--ios-fill)] text-[var(--ios-fg-secondary)] transition hover:bg-[var(--ios-fill-strong)] hover:text-[var(--ios-fg)] active:scale-95 disabled:opacity-50"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={() => onOpenUpdate(container)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-semibold transition active:scale-95 disabled:opacity-50 ${
              container.haveUpdate
                ? 'bg-[var(--ios-accent)] text-white shadow-sm hover:brightness-110'
                : 'bg-[var(--ios-fill)] text-[var(--ios-fg)] hover:bg-[var(--ios-fill-strong)]'
            }`}
          >
            {isUpdating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ArrowUpCircle className="h-3.5 w-3.5" />
            )}
            更新
          </button>
        </div>
      </div>
    </article>
  )
}
