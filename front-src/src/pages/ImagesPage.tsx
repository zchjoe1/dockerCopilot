import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  Layers,
  RefreshCw,
  Search,
  Trash2,
  Tag,
  CheckCircle2,
  CircleDashed,
  HardDrive,
  X,
  ArrowUpDown,
  ChevronDown,
  AlertTriangle,
  Copy,
  Loader2,
  Sparkles,
  Clock,
} from 'lucide-react'
import { listImages, removeImage, tagImage, type ImageInfo } from '@/api'
import { useToast } from '@/contexts/ToastContext'
import { Modal } from '@/components/Modal'
import { ConfirmModal } from '@/components/ConfirmModal'
import { formatApproxSizeMB, parseImageSizeMB, shortImageId } from '@/utils/format'
import { copyTextToClipboard, isDesktopPointer } from '@/utils/clipboard'

type ImageFilter = 'all' | 'used' | 'unused' | 'dangling'
type ImageSort = 'created_desc' | 'size_desc' | 'name_asc' | 'unused_first'

interface ImagesPageProps {
  isActive?: boolean
}

function isDangling(img: ImageInfo): boolean {
  const n = (img.name || '').toLowerCase()
  const t = (img.tag || '').toLowerCase()
  return !n || n === 'none' || n === '<none>' || !t || t === 'none' || t === '<none>'
}

function formatImageRef(img: ImageInfo): string {
  if (isDangling(img)) return shortImageId(img.id)
  return `${img.name}:${img.tag}`
}

export function ImagesPage({ isActive = true }: ImagesPageProps) {
  const toast = useToast()

  const [images, setImages] = useState<ImageInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const wasActiveRef = useRef(isActive)
  const lastFetchedAtRef = useRef(0)

  const [filter, setFilter] = useState<ImageFilter>('all')
  const [query, setQuery] = useState('')
  const [sortBy, setSortBy] = useState<ImageSort>('created_desc')

  // Tag modal state
  const [tagTarget, setTagTarget] = useState<ImageInfo | null>(null)
  const [tagSource, setTagSource] = useState('')
  const [tagDest, setTagDest] = useState('')
  const [tagSubmitting, setTagSubmitting] = useState(false)
  const tagDestInputRef = useRef<HTMLInputElement | null>(null)

  // Delete single modal state
  const [deleteTarget, setDeleteTarget] = useState<ImageInfo | null>(null)
  const [forceDelete, setForceDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  // Prune unused modal state
  const [pruneOpen, setPruneOpen] = useState(false)
  const [pruning, setPruning] = useState(false)

  const fetchImages = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true)
      try {
        const list = await listImages()
        setImages(list)
        setError(null)
        lastFetchedAtRef.current = Date.now()
      } catch (err) {
        const msg = err instanceof Error ? err.message : '读取镜像列表失败'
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
    void fetchImages(false)
  }, [fetchImages])

  useEffect(() => {
    const justBecameActive = isActive && !wasActiveRef.current
    wasActiveRef.current = isActive
    if (justBecameActive && Date.now() - lastFetchedAtRef.current > 15_000) {
      void fetchImages(true)
    }
  }, [isActive, fetchImages])

  const stats = useMemo(() => {
    let used = 0
    let unused = 0
    let dangling = 0
    let totalMB = 0
    let unusedMB = 0

    for (const img of images) {
      const mb = parseImageSizeMB(img.size)
      totalMB += mb
      if (img.inUsed) used++
      else {
        unused++
        unusedMB += mb
      }
      if (isDangling(img)) dangling++
    }
    return {
      total: images.length,
      used,
      unused,
      dangling,
      totalMB,
      unusedMB,
    }
  }, [images])

  const visibleImages = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = images.filter((img) => {
      if (filter === 'used' && !img.inUsed) return false
      if (filter === 'unused' && img.inUsed) return false
      if (filter === 'dangling' && !isDangling(img)) return false
      if (!q) return true
      return (
        (img.name || '').toLowerCase().includes(q) ||
        (img.tag || '').toLowerCase().includes(q) ||
        (img.id || '').toLowerCase().includes(q)
      )
    })

    const sorted = [...filtered]
    sorted.sort((a, b) => {
      if (sortBy === 'size_desc') {
        return parseImageSizeMB(b.size) - parseImageSizeMB(a.size) || a.name.localeCompare(b.name)
      }
      if (sortBy === 'name_asc') {
        return (a.name || '').localeCompare(b.name || '') || (a.tag || '').localeCompare(b.tag || '')
      }
      if (sortBy === 'unused_first') {
        if (a.inUsed !== b.inUsed) return a.inUsed ? 1 : -1
        return (b.createTime || '').localeCompare(a.createTime || '')
      }
      return (b.createTime || '').localeCompare(a.createTime || '')
    })
    return sorted
  }, [images, filter, query, sortBy])

  const openTagModal = (img: ImageInfo) => {
    const dangling = isDangling(img)
    const src = dangling ? img.id : `${img.name}:${img.tag}`
    const suggested = dangling
      ? ''
      : img.tag === 'latest'
        ? `${img.name}:backup`
        : `${img.name}:latest`
    setTagTarget(img)
    setTagSource(src)
    setTagDest(suggested)
    if (isDesktopPointer()) {
      requestAnimationFrame(() => tagDestInputRef.current?.focus())
    }
  }

  const handleTagSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const src = tagSource.trim()
    const dst = tagDest.trim()
    if (!src || !dst) return
    setTagSubmitting(true)
    try {
      await tagImage(src, dst)
      toast.success(`已打标签：${dst}`)
      setTagTarget(null)
      await fetchImages(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '打标签失败')
    } finally {
      setTagSubmitting(false)
    }
  }

  const openDeleteModal = (img: ImageInfo) => {
    setDeleteTarget(img)
    setForceDelete(false)
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await removeImage(deleteTarget.id, forceDelete)
      toast.success(`已删除镜像 ${formatImageRef(deleteTarget)}`)
      setDeleteTarget(null)
      await fetchImages(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除镜像失败')
    } finally {
      setDeleting(false)
    }
  }

  const handlePruneUnused = async () => {
    const targets = images.filter((img) => !img.inUsed)
    if (targets.length === 0) {
      setPruneOpen(false)
      return
    }
    setPruning(true)
    let okCount = 0
    let failCount = 0
    for (const img of targets) {
      try {
        await removeImage(img.id, false)
        okCount++
      } catch {
        failCount++
      }
    }
    setPruning(false)
    setPruneOpen(false)
    if (failCount === 0) {
      toast.success(`已清理 ${okCount} 个未使用镜像`)
    } else if (okCount > 0) {
      toast.info(`已清理 ${okCount} 个镜像，${failCount} 个因引用或依赖跳过`)
    } else {
      toast.error(`未能清理未使用镜像（${failCount} 个被引用或受限）`)
    }
    await fetchImages(true)
  }

  const copyText = async (text: string, label: string) => {
    const ok = await copyTextToClipboard(text)
    if (ok) {
      toast.success(`已复制${label}`)
    } else {
      toast.error('复制失败，请手动选中复制')
    }
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:items-end sm:gap-3">
        <div className="min-w-0">
          <h1 className="hidden text-[28px] font-bold tracking-tight text-[var(--ios-fg)] lg:block">
            镜像
          </h1>
          <p className="text-[12.5px] text-[var(--ios-fg-tertiary)] lg:mt-1 lg:text-[13px]">
            管理本地 Docker 镜像、清理未使用空间与就地重打标签
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {stats.unused > 0 && (
            <button
              type="button"
              onClick={() => setPruneOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--ios-orange)]/15 px-3 py-1.5 text-[12px] font-medium text-[var(--ios-orange)] transition hover:bg-[var(--ios-orange)]/25 active:scale-95 sm:px-3.5 sm:text-[13px]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              清理未使用 ({stats.unused})
            </button>
          )}
          <button
            type="button"
            onClick={() => void fetchImages(false)}
            disabled={refreshing}
            className="ios-card inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium text-[var(--ios-fg)] transition hover:border-[var(--ios-fill-strong)] active:scale-95 disabled:opacity-60 sm:px-3.5 sm:text-[13px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            刷新
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="镜像统计">
        {[
          {
            key: 'all' as ImageFilter,
            label: '全部镜像',
            value: loading ? '—' : String(stats.total),
            icon: Layers,
            accent: 'text-[var(--ios-accent)] bg-[var(--ios-accent)]/14',
            clickable: true,
          },
          {
            key: 'used' as ImageFilter,
            label: '使用中',
            value: loading ? '—' : String(stats.used),
            icon: CheckCircle2,
            accent: 'text-[var(--ios-green)] bg-[var(--ios-green)]/14',
            clickable: true,
          },
          {
            key: 'unused' as ImageFilter,
            label: '未使用',
            value: loading ? '—' : String(stats.unused),
            sub: stats.unused > 0 ? `可释放约 ${formatApproxSizeMB(stats.unusedMB)}` : undefined,
            icon: CircleDashed,
            accent:
              stats.unused > 0
                ? 'text-[var(--ios-orange)] bg-[var(--ios-orange)]/15'
                : 'text-[var(--ios-fg-secondary)] bg-[var(--ios-fill)]',
            clickable: true,
          },
          {
            key: 'dangling' as ImageFilter,
            label: '总占用估算',
            value: loading ? '—' : formatApproxSizeMB(stats.totalMB),
            sub: stats.dangling > 0 ? `${stats.dangling} 个无标签` : '无悬空镜像',
            icon: HardDrive,
            accent: 'text-[#AF52DE] bg-[#AF52DE]/14 dark:text-[#BF5AF2]',
            clickable: stats.dangling > 0,
          },
        ].map((card) => {
          const Icon = card.icon
          const selected = card.clickable && filter === card.key
          const Comp = card.clickable ? 'button' : 'div'
          return (
            <Comp
              key={card.label}
              {...(card.clickable ? { type: 'button' as const, onClick: () => setFilter(card.key) } : {})}
              className={`ios-card flex items-center justify-between rounded-[18px] p-4 text-left transition-all ${
                card.clickable ? 'active:scale-[0.98]' : ''
              } ${selected ? 'ring-2 ring-[var(--ios-accent)]' : 'hover:border-[var(--ios-fill-strong)]'}`}
            >
              <div className="min-w-0">
                <div className="text-[12px] font-medium text-[var(--ios-fg-tertiary)]">
                  {card.label}
                </div>
                <div className="mt-1 truncate text-[22px] leading-none font-bold tracking-tight text-[var(--ios-fg)] tabular-nums sm:text-[24px]">
                  {card.value}
                </div>
                {card.sub && (
                  <div className="mt-1 truncate text-[11px] text-[var(--ios-fg-tertiary)]">
                    {card.sub}
                  </div>
                )}
              </div>
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${card.accent}`}>
                <Icon className="h-5 w-5" />
              </div>
            </Comp>
          )
        })}
      </section>

      {/* Toolbar */}
      <section className="flex flex-col gap-2.5 sm:gap-3 md:flex-row md:items-center md:justify-between">
        <div className="grid w-full grid-cols-4 gap-1 rounded-xl bg-[var(--ios-fill)] p-1 sm:inline-grid sm:w-auto">
          {(
            [
              { key: 'all', label: '全部' },
              { key: 'used', label: '使用中' },
              { key: 'unused', label: '未使用' },
              { key: 'dangling', label: `无标签${stats.dangling > 0 ? ` (${stats.dangling})` : ''}` },
            ] as { key: ImageFilter; label: string }[]
          ).map((seg) => (
            <button
              key={seg.key}
              type="button"
              onClick={() => setFilter(seg.key)}
              className={`min-w-0 truncate rounded-lg px-1.5 py-1.5 text-[11.5px] font-medium transition-all sm:px-3 sm:text-[12px] ${
                filter === seg.key
                  ? 'bg-[var(--ios-card)] text-[var(--ios-fg)] shadow-sm'
                  : 'text-[var(--ios-fg-secondary)] hover:text-[var(--ios-fg)]'
              }`}
            >
              {seg.label}
            </button>
          ))}
        </div>

        <div className="flex flex-1 items-center gap-2 md:max-w-lg md:justify-end">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--ios-fg-tertiary)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索镜像名、标签或 ID…"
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

          <div className="relative shrink-0">
            <ArrowUpDown className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ios-fg-tertiary)]" />
            <select
              aria-label="排序方式"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as ImageSort)}
              className="appearance-none rounded-xl border border-[var(--ios-border)] bg-[var(--ios-card)] py-2 pr-7.5 pl-8 text-[12px] font-medium text-[var(--ios-fg)] outline-none transition focus:border-[var(--ios-accent)]"
            >
              <option value="created_desc">最新构建</option>
              <option value="size_desc">体积大优先</option>
              <option value="unused_first">未使用优先</option>
              <option value="name_asc">名称 A-Z</option>
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ios-fg-tertiary)]" />
          </div>
        </div>
      </section>

      {/* Error State */}
      {error && !loading && images.length === 0 && (
        <div className="ios-card flex flex-col items-center justify-center gap-3 rounded-[22px] px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--ios-red)]/14 text-[var(--ios-red)]">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-[15px] font-semibold">无法加载镜像列表</h2>
            <p className="mt-1 text-[13px] text-[var(--ios-fg-tertiary)]">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => void fetchImages(false)}
            className="mt-1 rounded-xl bg-[var(--ios-accent)] px-4 py-2 text-[13px] font-semibold text-white transition hover:brightness-110 active:scale-95"
          >
            重新加载
          </button>
        </div>
      )}

      {/* Loading Skeletons */}
      {loading && (
        <div className="ios-card divide-y divide-[var(--ios-separator)] overflow-hidden rounded-[22px]">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="flex animate-pulse items-center justify-between gap-4 p-4 sm:px-5">
              <div className="flex-1 space-y-2">
                <div className="h-4 w-2/5 rounded-md bg-[var(--ios-fill)]" />
                <div className="h-3 w-1/3 rounded-md bg-[var(--ios-fill)]" />
              </div>
              <div className="h-8 w-28 rounded-xl bg-[var(--ios-fill)]" />
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && visibleImages.length === 0 && (
        <div className="ios-card flex flex-col items-center justify-center gap-2.5 rounded-[22px] px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--ios-fill)] text-[var(--ios-fg-tertiary)]">
            <Layers className="h-6 w-6" />
          </div>
          <h2 className="text-[15px] font-semibold">
            {images.length === 0 ? '暂无本地镜像' : '没有匹配的镜像'}
          </h2>
          <p className="text-[13px] text-[var(--ios-fg-tertiary)]">
            {images.length === 0 ? '当前 Docker 实例中还没有本地镜像' : '请尝试调整筛选条件或搜索关键词'}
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

      {/* Image List (iOS Inset Grouped List) */}
      {!loading && visibleImages.length > 0 && (
        <section
          aria-label="镜像列表"
          className="ios-card divide-y divide-[var(--ios-separator)] overflow-hidden rounded-[22px]"
        >
          {visibleImages.map((img, index) => {
            const dangling = isDangling(img)
            const sid = shortImageId(img.id)
            return (
              <div
                key={`${img.id}-${img.name}-${img.tag}-${index}`}
                className="flex flex-col gap-3 p-4 transition-colors hover:bg-[var(--ios-fill)]/35 sm:flex-row sm:items-center sm:justify-between sm:px-5"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      title={img.name}
                      className={`max-w-full break-all font-mono text-[13.5px] font-semibold sm:text-[14px] ${
                        dangling ? 'text-[var(--ios-fg-tertiary)] italic' : 'text-[var(--ios-fg)]'
                      }`}
                    >
                      {dangling ? '<none>' : img.name}
                    </span>

                    <span className="shrink-0 rounded-md bg-[var(--ios-fill)] px-2 py-0.5 font-mono text-[11.5px] font-medium text-[var(--ios-fg-secondary)]">
                      :{dangling ? 'none' : img.tag}
                    </span>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        img.inUsed
                          ? 'bg-[var(--ios-green)]/15 text-[var(--ios-green)]'
                          : 'bg-[var(--ios-fill)] text-[var(--ios-fg-secondary)]'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          img.inUsed ? 'bg-[var(--ios-green)]' : 'bg-[var(--ios-fg-tertiary)]'
                        }`}
                      />
                      {img.inUsed ? '使用中' : '未使用'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[12px] text-[var(--ios-fg-tertiary)]">
                    <button
                      type="button"
                      onClick={() => void copyText(sid, '镜像 ID')}
                      title={`点击复制短 ID (${img.id})`}
                      className="inline-flex items-center gap-1 font-mono transition hover:text-[var(--ios-fg)]"
                    >
                      <span>{sid}</span>
                      <Copy className="h-3 w-3 opacity-60" />
                    </button>

                    <span className="inline-flex items-center gap-1 font-medium text-[var(--ios-fg-secondary)] tabular-nums">
                      <HardDrive className="h-3 w-3 text-[var(--ios-fg-tertiary)]" />
                      {img.size || '—'}
                    </span>

                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="h-3 w-3" />
                      {img.createTime || '—'}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => openTagModal(img)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-[var(--ios-fill)] px-3 py-1.5 text-[12px] font-medium text-[var(--ios-fg)] transition hover:bg-[var(--ios-fill-strong)] active:scale-95"
                  >
                    <Tag className="h-3.5 w-3.5 text-[var(--ios-accent)]" />
                    打标签
                  </button>

                  <button
                    type="button"
                    onClick={() => openDeleteModal(img)}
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

      {!loading && images.length > 0 && (
        <div className="pt-1 text-right text-[11px] text-[var(--ios-fg-tertiary)] tabular-nums">
          显示 {visibleImages.length} / {images.length} 个镜像
        </div>
      )}

      {/* Tag Image Modal */}
      <Modal
        open={Boolean(tagTarget)}
        title="镜像打标签"
        subtitle={tagTarget ? `镜像 ID：${shortImageId(tagTarget.id)}` : undefined}
        onClose={() => !tagSubmitting && setTagTarget(null)}
        footer={
          <>
            <button
              type="button"
              disabled={tagSubmitting}
              onClick={() => setTagTarget(null)}
              className="rounded-xl bg-[var(--ios-fill)] px-4 py-2 text-[13px] font-medium text-[var(--ios-fg)] transition hover:bg-[var(--ios-fill-strong)] disabled:opacity-50"
            >
              取消
            </button>
            <button
              type="submit"
              form="dc-tag-image-form"
              disabled={tagSubmitting || !tagSource.trim() || !tagDest.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ios-accent)] px-4 py-2 text-[13px] font-semibold text-white transition hover:brightness-110 active:scale-95 disabled:opacity-50"
            >
              {tagSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Tag className="h-3.5 w-3.5" />
              )}
              确认打标签
            </button>
          </>
        }
      >
        <form id="dc-tag-image-form" onSubmit={handleTagSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="dc-tag-source"
              className="block text-[12px] font-medium text-[var(--ios-fg-secondary)]"
            >
              源镜像（名称:标签 或 ID）
            </label>
            <input
              id="dc-tag-source"
              type="text"
              value={tagSource}
              onChange={(e) => setTagSource(e.target.value)}
              className="w-full rounded-xl border border-[var(--ios-border)] bg-[var(--ios-fill)] px-3.5 py-2.5 font-mono text-[13px] text-[var(--ios-fg)] outline-none transition focus:border-[var(--ios-accent)] focus:ring-2 focus:ring-[var(--ios-accent)]/25"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="dc-tag-dest"
              className="block text-[12px] font-medium text-[var(--ios-fg-secondary)]"
            >
              目标标签
            </label>
            <input
              ref={tagDestInputRef}
              id="dc-tag-dest"
              type="text"
              value={tagDest}
              onChange={(e) => setTagDest(e.target.value)}
              placeholder="例如 zchjoe/dockercopilot:latest"
              className="w-full rounded-xl border border-[var(--ios-border)] bg-[var(--ios-fill)] px-3.5 py-2.5 font-mono text-[13px] text-[var(--ios-fg)] outline-none transition focus:border-[var(--ios-accent)] focus:ring-2 focus:ring-[var(--ios-accent)]/25"
              required
            />
          </div>

          <p className="rounded-xl bg-[var(--ios-fill)]/80 px-3.5 py-2.5 text-[12px] leading-relaxed text-[var(--ios-fg-secondary)]">
            就地为本地镜像创建新标签别名，不会触发网络拉取，也不占用额外镜像层空间。
          </p>
        </form>
      </Modal>

      {/* Delete Single Image Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        title="删除镜像"
        subtitle={deleteTarget ? formatImageRef(deleteTarget) : undefined}
        onClose={() => !deleting && setDeleteTarget(null)}
        footer={
          <>
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="rounded-xl bg-[var(--ios-fill)] px-4 py-2 text-[13px] font-medium text-[var(--ios-fg)] transition hover:bg-[var(--ios-fill-strong)] disabled:opacity-50"
            >
              取消
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ios-red)] px-4 py-2 text-[13px] font-semibold text-white transition hover:brightness-110 active:scale-95 disabled:opacity-50"
            >
              {deleting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              确认删除
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--ios-red)]/14 text-[var(--ios-red)]">
              <AlertTriangle className="h-4.5 w-4.5" />
            </div>
            <div className="text-[13px] leading-relaxed text-[var(--ios-fg-secondary)]">
              确认删除本地镜像{' '}
              <code className="rounded bg-[var(--ios-fill)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--ios-fg)]">
                {deleteTarget ? formatImageRef(deleteTarget) : ''}
              </code>{' '}
              吗？
              {deleteTarget?.inUsed && (
                <span className="mt-1 block font-medium text-[var(--ios-orange)]">
                  该镜像当前正被容器使用，常规删除可能会失败。
                </span>
              )}
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-[var(--ios-fill)]/75 px-3.5 py-2.5 text-[12.5px]">
            <div>
              <div className="font-medium text-[var(--ios-fg)]">强制删除（force）</div>
              <div className="text-[11px] text-[var(--ios-fg-tertiary)]">
                即使存在多标签引用或已停止容器关联也尝试移除
              </div>
            </div>
            <input
              type="checkbox"
              checked={forceDelete}
              onChange={(e) => setForceDelete(e.target.checked)}
              className="h-4 w-4 accent-[var(--ios-red)]"
            />
          </label>
        </div>
      </Modal>

      {/* Prune Unused Confirm Modal */}
      <ConfirmModal
        open={pruneOpen}
        title="清理未使用镜像"
        subtitle={`共 ${stats.unused} 个镜像 · 预计释放约 ${formatApproxSizeMB(stats.unusedMB)}`}
        description="将依次尝试删除全部状态为「未使用」的本地镜像（非强制模式）。被其他标签或容器依赖的镜像会自动跳过。"
        confirmText="开始清理"
        tone="warning"
        loading={pruning}
        onConfirm={() => void handlePruneUnused()}
        onClose={() => setPruneOpen(false)}
      />
    </div>
  )
}
