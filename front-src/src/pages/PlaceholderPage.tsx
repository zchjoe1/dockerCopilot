import {
  Layers,
  Archive,
  FileCode2,
  ScrollText,
  Settings,
  ArrowLeft,
  CheckCircle2,
} from 'lucide-react'
import type { PageId } from '@/navigation/routes'

interface PlaceholderSpec {
  title: string
  subtitle: string
  icon: typeof Layers
  accentClass: string
  plannedFeatures: string[]
  wiredEndpoints: string[]
}

const SPECS: Record<Exclude<PageId, 'containers'>, PlaceholderSpec> = {
  images: {
    title: '镜像',
    subtitle: '管理本地 Docker 镜像、清理悬空镜像与就地重打标签',
    icon: Layers,
    accentClass: 'bg-[#5E5CE6]/15 text-[#5E5CE6] dark:text-[#7D7AFF]',
    plannedFeatures: [
      '镜像列表、占用体积与「使用中 / 未使用」状态筛选',
      '删除单镜像 / 强制删除未引用镜像',
      '本地镜像就地打标签（Tag）',
    ],
    wiredEndpoints: ['GET /api/images', 'DELETE /api/image/:id', 'POST /api/image/tag'],
  },
  backups: {
    title: '备份',
    subtitle: '容器配置快照备份、一键恢复与导出 Compose',
    icon: Archive,
    accentClass: 'bg-[#30D158]/15 text-[var(--ios-green)]',
    plannedFeatures: [
      '查看现有容器配置备份清单',
      '一键创建全量备份或导出为 docker-compose',
      '从指定备份恢复或删除历史备份文件',
    ],
    wiredEndpoints: [
      'GET /api/container/listBackups',
      'GET /api/container/backup',
      'GET /api/container/backup2compose',
      'POST /api/container/backups/restore',
      'DELETE /api/container/backups',
    ],
  },
  compose: {
    title: 'Compose',
    subtitle: '在线浏览与编辑飞牛 Compose 项目并一键编排生效',
    icon: FileCode2,
    accentClass: 'bg-[#0A84FF]/15 text-[var(--ios-accent)]',
    plannedFeatures: [
      '扫描 Compose 根目录下的全部项目与配置文件',
      '在线 YAML 编辑器（保存前自动备份）',
      '一键执行 up / pull / restart / down / config 并展示实时输出',
    ],
    wiredEndpoints: [
      'GET /api/compose',
      'GET /api/compose/file',
      'PUT /api/compose/file',
      'POST /api/compose/apply',
    ],
  },
  logs: {
    title: '日志',
    subtitle: '基于 SSE 的容器实时日志流、尾部行数切换与关键词高亮检索',
    icon: ScrollText,
    accentClass: 'bg-[#FF9F0A]/15 text-[var(--ios-orange)]',
    plannedFeatures: [
      '选择任意运行中或已停止容器查看日志',
      '支持实时跟随（Follow）与自定义 Tail 行数',
      '日志关键词筛选、自动滚动开关与一键清屏/复制',
    ],
    wiredEndpoints: ['GET /api/logs/containers', 'GET /api/logs/stream (SSE)'],
  },
  settings: {
    title: '设置',
    subtitle: '配置两档镜像更新检测策略、旧镜像自动清理与程序版本信息',
    icon: Settings,
    accentClass: 'bg-[#BF5AF2]/15 text-[#AF52DE] dark:text-[#BF5AF2]',
    plannedFeatures: [
      '优先检测白名单与快捷镜像选择器',
      '快档 / 慢档 5 段 Cron 周期配置与预设按钮',
      '更新后自动清理旧镜像开关、当前生效摘要及版本检测',
    ],
    wiredEndpoints: [
      'GET /api/settings',
      'PUT /api/settings',
      'GET /api/version?type=local|remote',
      'PUT /api/program',
    ],
  },
}

interface PlaceholderPageProps {
  page: Exclude<PageId, 'containers'>
  search: string
  onBackToContainers: () => void
}

export function PlaceholderPage({ page, search, onBackToContainers }: PlaceholderPageProps) {
  const spec = SPECS[page]
  const Icon = spec.icon
  const selectedContainer =
    page === 'logs' ? new URLSearchParams(search).get('container') : null

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-[var(--ios-fg)] sm:text-[28px]">
            {spec.title}
          </h1>
          <p className="mt-1 text-[13px] text-[var(--ios-fg-tertiary)]">{spec.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={onBackToContainers}
          className="ios-card inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium text-[var(--ios-fg)] transition hover:border-[var(--ios-fill-strong)] active:scale-95"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          返回容器
        </button>
      </div>

      {/* Main Placeholder Card */}
      <section className="ios-card rounded-[22px] p-6 sm:p-8">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <div
            className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-[18px] ${spec.accentClass}`}
          >
            <Icon className="h-7 w-7" />
          </div>
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2">
              <h2 className="text-[18px] font-semibold tracking-tight text-[var(--ios-fg)]">
                {spec.title}页面建设中
              </h2>
              <span className="rounded-full bg-[var(--ios-fill)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ios-fg-secondary)]">
                占位可达
              </span>
            </div>
            <p className="text-[13px] leading-relaxed text-[var(--ios-fg-secondary)]">
              路由与后端 API 客户端已完成接入，界面将在下一阶段迭代补齐。
            </p>
            {selectedContainer && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-[var(--ios-accent)]/12 px-2.5 py-1 font-mono text-[12px] text-[var(--ios-accent)]">
                已从容器页带入目标容器：{selectedContainer}
              </p>
            )}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-2xl bg-[var(--ios-fill)]/70 p-4">
            <div className="text-[12px] font-semibold tracking-wide text-[var(--ios-fg-secondary)]">
              规划功能
            </div>
            <ul className="mt-3 space-y-2 text-[13px] text-[var(--ios-fg)]">
              {spec.plannedFeatures.map((feat) => (
                <li key={feat} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ios-accent)]" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl bg-[var(--ios-fill)]/70 p-4">
            <div className="text-[12px] font-semibold tracking-wide text-[var(--ios-fg-secondary)]">
              已就绪 API 封装
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {spec.wiredEndpoints.map((ep) => (
                <code
                  key={ep}
                  className="rounded-lg bg-[var(--ios-card)] px-2.5 py-1 font-mono text-[11.5px] text-[var(--ios-fg-secondary)]"
                >
                  {ep}
                </code>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
