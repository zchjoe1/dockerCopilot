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
  formatBytesCompact,
  formatCpu,
  formatReadableRuntime,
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

function getCpuBarColor(pct: number): string {
  if (pct >= 85) return 'bg-[var(--ios-red)]'
  if (pct >= 60) return 'bg-[var(--ios-orange)]'
  return 'bg-[var(--ios-accent)]'
}

function getMemBarColor(pct: number): string {
  if (pct >= 85) return 'bg-[var(--ios-red)]'
  if (pct >= 65) return 'bg-[var(--ios-orange)]'
  return 'bg-[var(--ios-green)]'
}

// 从拉取进度详情（如 "进度Pulling fs layer: 45.2MB/100MB"）提取紧凑的下载大小。
function extractDownloadSize(detailMsg?: string): string | undefined {
  if (!detailMsg) return undefined
  const m = detailMsg.match(/(\d+(?:\.\d+)?)\s*([KMGT]?i?B)\s*\/\s*(\d+(?:\.\d+)?)\s*([KMGT]?i?B)/i)
  if (!m) return undefined
  const [, current, currentUnit, total, totalUnit] = m
  return currentUnit.toLowerCase() === totalUnit.toLowerCase()
    ? `${current}/${total}${totalUnit}`
    : `${current}${currentUnit}/${total}${totalUnit}`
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
  const runtimeLabel = formatReadableRuntime(container.runningTime, container.status)
  const hasStats = container.cpuPercent != null || container.memUsed != null
  const isUpdating = Boolean(activeTask && !activeTask.isDone)
  const disabled = Boolean(busyAction) || isUpdating
  const updatePct = Math.min(Math.max(Math.round(activeTask?.percentage ?? 0), 0), 100)
  const updateRingRadius = 5.5
  const updateRingCircumference = 2 * Math.PI * updateRingRadius
  const updateTitle = [activeTask?.message, activeTask?.detailMsg].filter(Boolean).join(' · ') || undefined
  const downloadSize = isUpdating ? extractDownloadSize(activeTask?.detailMsg) : undefined

  const cpuPct = container.cpuPercent ?? 0
  const cpuBarWidth = Math.min(Math.max(cpuPct, 0), 100)
  const hasMemLimit = (container.memLimit ?? 0) > 0
  const memPct = hasMemLimit ? Math.min(Math.max(container.memPercent ?? 0, 0), 100) : 0

  return (
    <article className="ios-card dc-card-lift flex flex-col justify-between gap-3 rounded-[22px] p-4 transition-all duration-200 hover:border-[var(--ios-fill-strong)] hover:shadow-[var(--ios-card-shadow-hover)] sm:rounded-[24px]">
      {/* Top: Left Icon + Name & Meta + Right Status Capsule */}
      <div className="space-y-2">
        <div className="flex items-start gap-3">
          {onOpenIconUpload ? (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onOpenIconUpload(container)}
              title="点击自定义图标"
              aria-label={`自定义 ${container.name} 图标`}
              className="group relative shrink-0 rounded-[14px] transition active:scale-95 focus:outline-none focus:ring-2 focus:ring-[var(--ios-accent)]/40 disabled:opacity-60"
            >
              <ContainerAvatar name={container.name} iconUrls={iconUrls} size="md" />
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-[14px] bg-black/45 text-[10px] font-medium text-white opacity-0 transition group-hover:opacity-100">
                换图
              </span>
            </button>
          ) : (
            <ContainerAvatar name={container.name} iconUrls={iconUrls} size="md" />
          )}

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h3
                title={container.name}
                className="min-w-0 truncate text-[15px] leading-snug font-semibold tracking-tight text-[var(--ios-fg)]"
              >
                {container.name}
              </h3>

              {/* Status Capsule */}
              <span
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] leading-tight font-semibold ring-1 ring-inset ${
                  statusMeta.tone === 'running'
                    ? 'bg-[var(--ios-green)]/14 text-[var(--ios-green)] ring-[var(--ios-green)]/20'
                    : statusMeta.tone === 'warning'
                      ? 'bg-[var(--ios-orange)]/14 text-[var(--ios-orange)] ring-[var(--ios-orange)]/20'
                      : 'bg-[var(--ios-fill)] text-[var(--ios-fg-secondary)] ring-[var(--ios-border)]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    statusMeta.tone === 'running'
                      ? 'dc-dot-live bg-[var(--ios-green)]'
                      : statusMeta.tone === 'warning'
                        ? 'bg-[var(--ios-orange)]'
                        : 'bg-[var(--ios-fg-tertiary)]'
                  }`}
                />
                {statusMeta.label}
              </span>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px]">
              {container.haveUpdate && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--ios-orange)]/14 px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ios-orange)]">
                  <ArrowUpCircle className="h-3 w-3" />
                  可更新
                </span>
              )}

              <span
                title={
                  container.runningTime
                    ? `${container.runningTime} · 创建于 ${container.createTime}`
                    : `创建时间：${container.createTime}`
                }
                className="inline-flex min-w-0 items-center gap-1 truncate text-[var(--ios-fg-tertiary)]"
              >
                <Clock className="h-3 w-3 shrink-0 opacity-80" />
                <span className="truncate">{runtimeLabel}</span>
              </span>

              {portSummary.all.length > 0 && (
                <span
                  title={`端口：${portSummary.all.join(', ')}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[var(--ios-fill)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--ios-fg-secondary)]"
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
          className="flex items-center justify-between gap-2 rounded-[13px] bg-[var(--ios-fill)]/80 px-3 py-1.5 font-mono text-[11.5px] sm:text-[12px]"
        >
          <span className="min-w-0 truncate text-[var(--ios-fg-secondary)]">
            {repo || imageText}
          </span>
          {(downloadSize || tag) && (
            <span className="shrink-0 rounded-md bg-[var(--ios-card)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--ios-fg)] shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              {downloadSize || `:${tag}`}
            </span>
          )}
        </div>

        {/* Live Telemetry: CPU & Memory Thin Progress Bars */}
        {hasStats && (
          <div className="grid grid-cols-2 gap-3 rounded-[14px] bg-[var(--ios-fill)]/65 px-3 py-2">
            {/* CPU */}
            <div className="min-w-0 space-y-1">
              <div className="flex items-center justify-between gap-1 text-[11px] leading-none">
                <span className="inline-flex shrink-0 items-center gap-1 text-[var(--ios-fg-tertiary)]">
                  <Cpu className="h-3 w-3 text-[var(--ios-accent)]" />
                  CPU
                </span>
                <span className="truncate font-semibold text-[var(--ios-fg)] tabular-nums">
                  {formatCpu(container.cpuPercent)}
                </span>
              </div>
              <div className="h-[5px] overflow-hidden rounded-full bg-[var(--ios-fill-strong)]/80">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${getCpuBarColor(cpuBarWidth)}`}
                  style={{ width: `${Math.max(cpuBarWidth, cpuPct > 0 ? 4 : 0)}%` }}
                />
              </div>
            </div>

            {/* Memory */}
            <div className="min-w-0 space-y-1">
              <div className="flex items-center justify-between gap-1 text-[11px] leading-none">
                <span className="inline-flex shrink-0 items-center gap-1 text-[var(--ios-fg-tertiary)]">
                  <MemoryStick className="h-3 w-3 text-[var(--ios-green)]" />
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
                  {formatBytesCompact(container.memUsed)}
                  {hasMemLimit && (
                    <span className="font-normal text-[var(--ios-fg-tertiary)]">
                      /{formatBytesCompact(container.memLimit)}
                    </span>
                  )}
                </span>
              </div>
              <div className="h-[5px] overflow-hidden rounded-full bg-[var(--ios-fill-strong)]/80">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    hasMemLimit ? getMemBarColor(memPct) : 'bg-[var(--ios-green)]/75'
                  }`}
                  style={{
                    width: hasMemLimit
                      ? `${Math.max(memPct, memPct > 0 ? 4 : 0)}%`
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

      </div>

      {/* Bottom: Neatly Aligned Single-Row Action Bar */}
      <div className="flex flex-nowrap items-center justify-between gap-1 border-t border-[var(--ios-border)] pt-2.5 sm:gap-1.5">
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          {isRunning ? (
            <>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onRestart(container)}
                className="group inline-flex h-[36px] items-center justify-center gap-1 rounded-[11px] bg-[var(--ios-fill)] px-2.5 text-[12px] leading-none font-medium whitespace-nowrap text-[var(--ios-fg)] transition hover:bg-[var(--ios-fill-strong)] active:scale-95 disabled:opacity-50 sm:h-[34px] sm:gap-1.5 sm:px-3"
              >
                {busyAction === 'restart' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RotateCw className="h-3.5 w-3.5 transition-transform duration-300 group-hover:rotate-90" />
                )}
                重启
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onStop(container)}
                className="inline-flex h-[36px] items-center justify-center gap-1 rounded-[11px] bg-[var(--ios-red)]/12 px-2.5 text-[12px] leading-none font-medium whitespace-nowrap text-[var(--ios-red)] transition hover:bg-[var(--ios-red)]/20 active:scale-95 disabled:opacity-50 sm:h-[34px] sm:gap-1.5 sm:px-3"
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
              className="inline-flex h-[36px] items-center justify-center gap-1.5 rounded-[11px] bg-[var(--ios-green)]/15 px-3.5 text-[12px] leading-none font-semibold whitespace-nowrap text-[var(--ios-green)] transition hover:bg-[var(--ios-green)]/25 active:scale-95 disabled:opacity-50 sm:h-[34px]"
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

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onOpenLogs(container)}
            title="查看容器日志"
            aria-label={`查看 ${container.name} 日志`}
            className="inline-flex h-[36px] w-[34px] items-center justify-center rounded-[11px] bg-[var(--ios-fill)] text-[var(--ios-fg-secondary)] transition hover:bg-[var(--ios-fill-strong)] hover:text-[var(--ios-fg)] active:scale-95 disabled:opacity-50 sm:h-[34px]"
          >
            <ScrollText className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={() => onOpenRename(container)}
            title="重命名容器"
            aria-label={`重命名 ${container.name}`}
            className="inline-flex h-[36px] w-[34px] items-center justify-center rounded-[11px] bg-[var(--ios-fill)] text-[var(--ios-fg-secondary)] transition hover:bg-[var(--ios-fill-strong)] hover:text-[var(--ios-fg)] active:scale-95 disabled:opacity-50 sm:h-[34px]"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={() => onOpenUpdate(container)}
            title={isUpdating ? updateTitle : undefined}
            className={`group inline-flex h-[36px] items-center justify-center gap-1 rounded-[11px] px-2.5 text-[12px] leading-none font-semibold whitespace-nowrap transition active:scale-95 disabled:opacity-50 sm:h-[34px] sm:gap-1.5 sm:px-3 ${
              container.haveUpdate
                ? 'bg-[var(--ios-accent)] text-white shadow-sm hover:brightness-110'
                : 'bg-[var(--ios-fill)] text-[var(--ios-fg)] hover:bg-[var(--ios-fill-strong)]'
            }`}
          >
            {isUpdating ? (
              <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                <circle
                  cx="7"
                  cy="7"
                  r={updateRingRadius}
                  stroke="currentColor"
                  strokeOpacity="0.25"
                  strokeWidth="2"
                />
                <circle
                  cx="7"
                  cy="7"
                  r={updateRingRadius}
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeDasharray={`${(updateRingCircumference * updatePct) / 100} ${updateRingCircumference}`}
                  transform="rotate(-90 7 7)"
                />
              </svg>
            ) : (
              <ArrowUpCircle className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-y-0.5" />
            )}
            {isUpdating ? `${updatePct}%` : '更新'}
          </button>
        </div>
      </div>
    </article>
  )
}
