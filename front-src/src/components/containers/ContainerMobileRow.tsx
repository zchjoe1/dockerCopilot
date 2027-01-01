import {
  Play,
  ArrowUpCircle,
  Loader2,
  ChevronRight,
  Cpu,
  MemoryStick,
  Network,
} from 'lucide-react'
import type { ContainerInfo, TaskProgress } from '@/api'
import {
  formatBytesCompact,
  formatCompactRuntime,
  formatCpu,
  parseImageRef,
  summarizeContainerPorts,
  translateContainerStatus,
} from '@/utils/format'
import { ContainerAvatar } from './ContainerAvatar'

interface ContainerMobileRowProps {
  container: ContainerInfo
  iconUrls: string[]
  busyAction: string | null
  activeTask?: TaskProgress
  onOpenSheet: (c: ContainerInfo) => void
  onStart: (c: ContainerInfo) => void
  onOpenUpdate: (c: ContainerInfo) => void
}

export function ContainerMobileRow({
  container,
  iconUrls,
  busyAction,
  activeTask,
  onOpenSheet,
  onStart,
  onOpenUpdate,
}: ContainerMobileRowProps) {
  const isRunning = container.status.toLowerCase() === 'running'
  const statusMeta = translateContainerStatus(container.status)
  const imageText = container.createImage || container.usingImage || 'unknown'
  const { shortName, tag } = parseImageRef(imageText)
  const hasStats = isRunning && (container.cpuPercent != null || container.memUsed != null)
  const isUpdating = Boolean(activeTask && !activeTask.isDone)
  const disabled = Boolean(busyAction) || isUpdating

  const runtimeLabel = formatCompactRuntime(container.runningTime, container.status)
  const portSummary = summarizeContainerPorts(container.ports, container.networkMode)
  const showPortPill = portSummary.all.length > 0

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpenSheet(container)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpenSheet(container)
        }
      }}
      className="flex cursor-pointer flex-col gap-1.5 px-3 py-2.5 transition-colors active:bg-[var(--ios-fill)]/70"
    >
      <div className="flex items-center gap-2.5">
        {/* Compact Avatar with live status indicator dot */}
        <div className="relative shrink-0">
          <ContainerAvatar name={container.name} iconUrls={iconUrls} size="sm" />
          <span
            title={statusMeta.label}
            className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--ios-card)] ${
              statusMeta.tone === 'running'
                ? 'bg-[var(--ios-green)]'
                : statusMeta.tone === 'warning'
                  ? 'bg-[var(--ios-orange)]'
                  : 'bg-[var(--ios-fg-tertiary)]'
            }`}
          />
        </div>

        {/* Center: Name + Update Badge + Compact Meta Line */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h3 className="truncate text-[14px] leading-snug font-semibold tracking-tight text-[var(--ios-fg)]">
              {container.name}
            </h3>
            {container.haveUpdate && !isUpdating && (
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[var(--ios-orange)]/15 px-1.5 py-[1px] text-[10px] font-semibold text-[var(--ios-orange)]">
                <ArrowUpCircle className="h-2.5 w-2.5" />
                更新
              </span>
            )}
          </div>

          <div className="mt-0.5 flex items-center gap-1.5 overflow-hidden text-[11px] leading-tight text-[var(--ios-fg-tertiary)] tabular-nums">
            <span
              className={`shrink-0 ${
                statusMeta.tone === 'running'
                  ? 'text-[var(--ios-green)]'
                  : statusMeta.tone === 'warning'
                    ? 'text-[var(--ios-orange)]'
                    : 'text-[var(--ios-fg-tertiary)]'
              }`}
            >
              {runtimeLabel}
            </span>

            {showPortPill && (
              <>
                <span className="opacity-45">·</span>
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[var(--ios-fill)] px-1 py-[1px] font-mono text-[10px] text-[var(--ios-fg-secondary)]">
                  <Network className="h-2.5 w-2.5 opacity-70" />
                  {portSummary.primary}
                  {portSummary.extraCount > 0 ? `+${portSummary.extraCount}` : ''}
                </span>
              </>
            )}

            {hasStats ? (
              <>
                <span className="opacity-45">·</span>
                <span className="inline-flex shrink-0 items-center gap-0.5 text-[var(--ios-fg-secondary)]">
                  <Cpu className="h-2.5 w-2.5 text-[var(--ios-accent)]" />
                  {formatCpu(container.cpuPercent)}
                </span>
                <span className="inline-flex min-w-0 items-center gap-0.5 truncate text-[var(--ios-fg-secondary)]">
                  <MemoryStick className="h-2.5 w-2.5 shrink-0 text-[var(--ios-green)]" />
                  <span className="truncate">{formatBytesCompact(container.memUsed)}</span>
                </span>
              </>
            ) : (
              <>
                <span className="opacity-45">·</span>
                <span className="min-w-0 truncate font-mono text-[10.5px] text-[var(--ios-fg-tertiary)]">
                  {shortName || imageText}
                  {tag ? `:${tag}` : ''}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Right: Single Contextual Quick Action + Chevron */}
        <div className="flex shrink-0 items-center gap-1">
          {isUpdating ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--ios-accent)]/14 px-2 py-1 text-[11px] font-semibold text-[var(--ios-accent)] tabular-nums">
              <Loader2 className="h-3 w-3 animate-spin" />
              {activeTask?.percentage ?? 0}%
            </span>
          ) : busyAction ? (
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--ios-fill)] text-[var(--ios-accent)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            </span>
          ) : container.haveUpdate ? (
            <button
              type="button"
              disabled={disabled}
              onClick={(e) => {
                e.stopPropagation()
                onOpenUpdate(container)
              }}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--ios-accent)] px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs transition active:scale-95 disabled:opacity-50"
            >
              更新
            </button>
          ) : !isRunning ? (
            <button
              type="button"
              disabled={disabled}
              onClick={(e) => {
                e.stopPropagation()
                onStart(container)
              }}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--ios-green)]/16 px-2.5 py-1 text-[11px] font-semibold text-[var(--ios-green)] transition active:scale-95 disabled:opacity-50"
            >
              <Play className="h-2.5 w-2.5 fill-current" />
              启动
            </button>
          ) : null}

          <ChevronRight className="h-4 w-4 text-[var(--ios-fg-tertiary)]/75" />
        </div>
      </div>

      {/* Inline Slim Update Progress Strip */}
      {isUpdating && activeTask && (
        <div className="pl-[46px]">
          <div className="flex items-center justify-between gap-2 text-[10.5px] text-[var(--ios-accent)]">
            <span className="truncate font-medium">{activeTask.message || '正在更新…'}</span>
            <span className="shrink-0 font-mono tabular-nums">{activeTask.percentage}%</span>
          </div>
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-[var(--ios-accent)]/20">
            <div
              className="h-full rounded-full bg-[var(--ios-accent)] transition-all duration-300"
              style={{ width: `${Math.min(Math.max(activeTask.percentage, 5), 100)}%` }}
            />
          </div>
        </div>
      )}
    </div>
  )
}
