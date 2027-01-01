import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpCircle, Check, ShieldAlert } from 'lucide-react'
import type { ContainerInfo } from '@/api'
import { Modal } from '@/components/Modal'
import { ContainerAvatar } from '@/components/containers/ContainerAvatar'
import { resolveContainerIcons } from '@/utils/containerIcons'

export function isSelfCopilotContainer(c: ContainerInfo): boolean {
  const hay = `${c.name} ${c.createImage} ${c.usingImage}`.toLowerCase()
  return hay.includes('dockercopilot')
}

export function sortForBatchUpdate(list: ContainerInfo[]): ContainerInfo[] {
  return [...list].sort((a, b) => {
    const aSelf = isSelfCopilotContainer(a) ? 1 : 0
    const bSelf = isSelfCopilotContainer(b) ? 1 : 0
    if (aSelf !== bSelf) return aSelf - bSelf
    const aRun = a.status.toLowerCase() === 'running' ? 0 : 1
    const bRun = b.status.toLowerCase() === 'running' ? 0 : 1
    if (aRun !== bRun) return aRun - bRun
    return a.name.localeCompare(b.name)
  })
}

interface BatchUpdateModalProps {
  open: boolean
  containers: ContainerInfo[]
  icons: Record<string, string>
  onClose: () => void
  onStartBatch: (selected: ContainerInfo[]) => void
}

export function BatchUpdateModal({
  open,
  containers,
  icons,
  onClose,
  onStartBatch,
}: BatchUpdateModalProps) {
  const ordered = useMemo(() => sortForBatchUpdate(containers), [containers])
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const wasOpenRef = useRef(false)

  // 仅在弹窗刚打开时默认全选；后台 10s 轮询刷新时保留用户手动勾选状态
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setSelectedIds(new Set(ordered.map((c) => c.id)))
    } else if (open) {
      const validIds = new Set(ordered.map((c) => c.id))
      setSelectedIds((prev) => {
        let changed = false
        const next = new Set<string>()
        for (const id of prev) {
          if (validIds.has(id)) next.add(id)
          else changed = true
        }
        return changed ? next : prev
      })
    }
    wasOpenRef.current = open
  }, [open, ordered])

  const selectedContainers = useMemo(
    () => ordered.filter((c) => selectedIds.has(c.id)),
    [ordered, selectedIds],
  )

  const allSelected = ordered.length > 0 && selectedIds.size === ordered.length
  const hasSelfSelected = useMemo(
    () => selectedContainers.some(isSelfCopilotContainer),
    [selectedContainers],
  )

  const toggleOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleAll = () => {
    if (allSelected) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(ordered.map((c) => c.id)))
    }
  }

  const handleConfirm = () => {
    if (selectedContainers.length === 0) return
    onStartBatch(selectedContainers)
  }

  return (
    <Modal
      open={open}
      size="lg"
      title="批量更新容器"
      subtitle={`共发现 ${ordered.length} 个可更新容器，将按顺序依次拉取并重建`}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[var(--ios-fill)] px-4 py-2 text-[13px] font-medium text-[var(--ios-fg)] transition hover:bg-[var(--ios-fill-strong)] active:scale-95"
          >
            取消
          </button>
          <button
            type="button"
            disabled={selectedContainers.length === 0}
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ios-accent)] px-4 py-2 text-[13px] font-semibold text-white shadow-sm transition hover:brightness-110 active:scale-95 disabled:opacity-45"
          >
            <ArrowUpCircle className="h-4 w-4" />
            {allSelected
              ? `更新全部 (${selectedContainers.length})`
              : `更新已选 (${selectedContainers.length})`}
          </button>
        </>
      }
    >
      <div className="space-y-3.5">
        {/* Select-all header */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={toggleAll}
            className="inline-flex items-center gap-2 rounded-lg px-1 py-0.5 text-[12.5px] font-medium text-[var(--ios-fg)] transition hover:text-[var(--ios-accent)]"
          >
            <span
              className={`flex h-4.5 w-4.5 items-center justify-center rounded-md border transition ${
                allSelected
                  ? 'border-[var(--ios-accent)] bg-[var(--ios-accent)] text-white'
                  : 'border-[var(--ios-border)] bg-[var(--ios-fill)] text-transparent'
              }`}
            >
              <Check className="h-3 w-3 stroke-[3]" />
            </span>
            {allSelected ? '取消全选' : '全选全部'}
          </button>

          <span className="text-[12px] text-[var(--ios-fg-tertiary)] tabular-nums">
            已选 {selectedContainers.length} / {ordered.length} 个
          </span>
        </div>

        {/* Selectable container list */}
        <div className="max-h-[320px] divide-y divide-[var(--ios-separator)] overflow-y-auto rounded-[16px] border border-[var(--ios-border)] bg-[var(--ios-card-elevated)]/60">
          {ordered.map((c) => {
            const checked = selectedIds.has(c.id)
            const isSelf = isSelfCopilotContainer(c)
            const isRunning = c.status.toLowerCase() === 'running'
            const targetImg = c.createImage || c.usingImage || 'unknown'
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => toggleOne(c.id)}
                className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors ${
                  checked ? 'bg-[var(--ios-accent)]/[0.05]' : 'opacity-65 hover:opacity-100'
                } hover:bg-[var(--ios-fill)]/55`}
              >
                <span
                  className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition ${
                    checked
                      ? 'border-[var(--ios-accent)] bg-[var(--ios-accent)] text-white'
                      : 'border-[var(--ios-border)] bg-[var(--ios-card)] text-transparent'
                  }`}
                >
                  <Check className="h-3 w-3 stroke-[3]" />
                </span>

                <ContainerAvatar
                  name={c.name}
                  iconUrls={resolveContainerIcons(c, icons)}
                  size="sm"
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[13.5px] font-semibold text-[var(--ios-fg)]">
                      {c.name}
                    </span>
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        isRunning ? 'bg-[var(--ios-green)]' : 'bg-[var(--ios-fg-tertiary)]'
                      }`}
                      title={isRunning ? '运行中' : '已停止'}
                    />
                    {isSelf && (
                      <span className="shrink-0 rounded-full bg-[var(--ios-orange)]/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--ios-orange)]">
                        自身服务 · 排最后
                      </span>
                    )}
                  </div>
                  <div
                    title={targetImg}
                    className="mt-0.5 truncate font-mono text-[11.5px] text-[var(--ios-fg-tertiary)]"
                  >
                    {targetImg}
                  </div>
                </div>
              </button>
            )
          })}
        </div>

        {/* Sequential & Self-update hint */}
        <div className="rounded-xl bg-[var(--ios-fill)]/75 px-3.5 py-2.5 text-[12px] leading-relaxed text-[var(--ios-fg-secondary)]">
          <p>
            容器将按队列<strong className="font-semibold text-[var(--ios-fg)]">逐个顺序更新</strong>
            ，避免同时拉取镜像占用过多带宽与磁盘 I/O；更新期间切换其他页面不会中断队列，且随时可中止后续任务。
          </p>
          {hasSelfSelected && (
            <p className="mt-1.5 flex items-start gap-1.5 text-[var(--ios-orange)]">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                已勾选 Docker Copilot 自身容器，系统已自动将其排在队列最后，更新完成后页面可能会短暂断连重启。
              </span>
            </p>
          )}
        </div>
      </div>
    </Modal>
  )
}
