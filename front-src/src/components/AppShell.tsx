import type { ReactNode } from 'react'
import {
  Box,
  Layers,
  Archive,
  FileCode2,
  ScrollText,
  Settings,
  Moon,
  Sun,
  Monitor,
  Bell,
} from 'lucide-react'
import { ROUTES, type PageId } from '@/navigation/routes'
import { useTheme, type ThemeMode } from '@/contexts/ThemeContext'

const NAV_ICONS: Record<PageId, typeof Box> = {
  containers: Box,
  images: Layers,
  backups: Archive,
  compose: FileCode2,
  logs: ScrollText,
  settings: Settings,
}

export interface ShellSummary {
  totalContainers?: number
  runningContainers?: number
  updatableContainers?: number
  backendVersion?: string
}

interface AppShellProps {
  currentPage: PageId
  onNavigate: (page: PageId) => void
  onShowUpdates?: () => void
  summary?: ShellSummary
  children: ReactNode
}

const THEME_OPTIONS: { mode: ThemeMode; label: string; icon: typeof Moon }[] = [
  { mode: 'dark', label: '深色', icon: Moon },
  { mode: 'light', label: '浅色', icon: Sun },
  { mode: 'system', label: '自动', icon: Monitor },
]

export function AppShell({
  currentPage,
  onNavigate,
  onShowUpdates,
  summary,
  children,
}: AppShellProps) {
  const { mode, setMode, cycleMode } = useTheme()
  const activeRoute = ROUTES.find((r) => r.id === currentPage) ?? ROUTES[0]
  const updatable = summary?.updatableContainers ?? 0
  const hostLabel =
    typeof window !== 'undefined' && window.location.host
      ? window.location.host
      : '本地实例'

  return (
    <div className="min-h-full bg-[var(--ios-bg)] text-[var(--ios-fg)] transition-colors duration-200">
      {/* Desktop Sidebar */}
      <aside className="ios-chrome fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r-[0.5px] border-[var(--ios-separator)] lg:flex">
        {/* Brand */}
        <div className="flex items-center gap-3 px-5 pt-6 pb-5">
          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-[var(--ios-border)] bg-[var(--ios-card)] shadow-sm">
            <img src="/logo.png" alt="Docker Copilot" className="h-full w-full object-cover" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-[15px] font-semibold tracking-tight text-[var(--ios-fg)]">
              Docker Copilot
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--ios-fg-tertiary)]">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--ios-green)]" />
              <span className="truncate font-mono">
                {summary?.backendVersion ? `v${summary.backendVersion.replace(/^v/, '')}` : '本地实例'}
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-1" aria-label="主导航">
          {ROUTES.map((route) => {
            const Icon = NAV_ICONS[route.id]
            const active = route.id === currentPage
            return (
              <button
                key={route.id}
                type="button"
                onClick={() => onNavigate(route.id)}
                className={`group flex w-full items-center gap-3 rounded-[13px] px-3 py-2.5 text-left text-[14px] font-semibold tracking-[-0.01em] transition-all active:scale-[0.98] ${
                  active
                    ? 'bg-[var(--ios-accent)]/14 text-[var(--ios-accent)] shadow-[inset_0_0_0_0.5px_color-mix(in_srgb,var(--ios-accent)_22%,transparent)]'
                    : 'text-[var(--ios-fg-secondary)] hover:bg-[var(--ios-fill)] hover:text-[var(--ios-fg)]'
                }`}
              >
                <Icon
                  className={`h-[18px] w-[18px] shrink-0 transition-transform duration-200 ${
                    active
                      ? 'scale-105 text-[var(--ios-accent)]'
                      : 'text-[var(--ios-fg-tertiary)] group-hover:scale-105 group-hover:text-[var(--ios-fg)]'
                  }`}
                />
                <span className="flex-1 truncate">{route.label}</span>

                {route.id === 'containers' && summary?.totalContainers != null && (
                  <span className="flex items-center gap-1.5">
                    {updatable > 0 && (
                      <span
                        title={`${updatable} 个容器可更新`}
                        className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                          active
                            ? 'bg-[var(--ios-orange)]/20 text-[var(--ios-orange)]'
                            : 'bg-[var(--ios-orange)]/15 text-[var(--ios-orange)]'
                        }`}
                      >
                        ↑{updatable}
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                        active
                          ? 'bg-[var(--ios-accent)]/16 text-[var(--ios-accent)]'
                          : 'bg-[var(--ios-fill)] text-[var(--ios-fg-secondary)]'
                      }`}
                    >
                      {summary.runningContainers ?? 0}/{summary.totalContainers}
                    </span>
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {/* Bottom Theme Segmented Control */}
        <div className="border-t border-[var(--ios-border)] p-3.5">
          <div className="mb-2 px-1 text-[11px] font-medium tracking-wide text-[var(--ios-fg-tertiary)]">
            外观主题
          </div>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--ios-fill)] p-1">
            {THEME_OPTIONS.map((opt) => {
              const Icon = opt.icon
              const selected = mode === opt.mode
              return (
                <button
                  key={opt.mode}
                  type="button"
                  onClick={() => setMode(opt.mode)}
                  className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[12px] font-medium transition-all ${
                    selected
                      ? 'bg-[var(--ios-card)] text-[var(--ios-fg)] shadow-sm'
                      : 'text-[var(--ios-fg-secondary)] hover:text-[var(--ios-fg)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{opt.label}</span>
                </button>
              )
            })}
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="ios-chrome sticky top-0 z-30 flex items-center justify-between gap-2 px-3.5 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[11px] border border-[var(--ios-accent)]/25 bg-[var(--ios-accent)]/14 shadow-xs">
            <img
              src="/logo.png"
              alt="Docker Copilot"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <div className="truncate text-[17px] leading-tight font-bold tracking-tight text-[var(--ios-fg)]">
              {currentPage === 'containers' ? 'Docker 面板' : activeRoute.label}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] leading-tight text-[var(--ios-fg-tertiary)]">
              <span className="truncate">
                {currentPage === 'containers' ? `已连接 · ${hostLabel}` : `Docker 面板 · 已连接`}
              </span>
              <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--ios-green)]" />
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={cycleMode}
            aria-label="切换深浅主题"
            className="flex h-9 items-center gap-1.5 rounded-full border border-[var(--ios-border)] bg-[var(--ios-card)]/90 px-3 text-[12px] font-medium text-[var(--ios-fg)] shadow-xs transition active:scale-95"
          >
            {mode === 'dark' && <Moon className="h-3.5 w-3.5 text-[var(--ios-accent)]" />}
            {mode === 'light' && <Sun className="h-3.5 w-3.5 text-[var(--ios-orange)]" />}
            {mode === 'system' && (
              <Monitor className="h-3.5 w-3.5 text-[var(--ios-fg-secondary)]" />
            )}
            <span>{mode === 'dark' ? '深色' : mode === 'light' ? '浅色' : '自动'}</span>
          </button>

          <button
            type="button"
            onClick={() => onShowUpdates?.()}
            aria-label={updatable > 0 ? `查看 ${updatable} 个可更新容器` : '镜像更新通知'}
            title={updatable > 0 ? `${updatable} 个容器可更新` : '当前无待更新容器'}
            className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[var(--ios-border)] bg-[var(--ios-card)]/90 text-[var(--ios-fg-secondary)] shadow-xs transition hover:text-[var(--ios-fg)] active:scale-95"
          >
            <Bell className="h-[17px] w-[17px]" />
            {updatable > 0 && (
              <span className="absolute top-1.5 right-1.5 h-2 w-2 animate-pulse rounded-full bg-[var(--ios-red)] ring-2 ring-[var(--ios-card)]" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="min-h-screen pb-[calc(6.25rem+env(safe-area-inset-bottom))] lg:pb-10 lg:pl-64">
        <div className="mx-auto w-full max-w-[1380px] px-3 pt-1.5 sm:px-6 sm:pt-5 lg:px-8 lg:pt-7">
          {children}
        </div>
      </main>

      {/* Mobile Bottom iOS Floating Frosted Glass 6-Tab Bar */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.625rem,env(safe-area-inset-bottom))] lg:hidden">
        <nav
          aria-label="底部导航"
          className="ios-floating-tabbar pointer-events-auto mx-auto grid max-w-[460px] grid-cols-6 gap-0.5 rounded-[32px] p-1.5"
        >
          {ROUTES.map((route) => {
            const Icon = NAV_ICONS[route.id]
            const active = route.id === currentPage
            return (
              <button
                key={route.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(route.id)}
                className={`relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-[26px] px-0.5 py-1.5 transition-all duration-300 active:scale-[0.93] ${
                  active
                    ? 'bg-black/[0.07] text-[var(--ios-accent)] shadow-[inset_0_0.5px_0_rgba(255,255,255,0.5)] dark:bg-white/[0.14]'
                    : 'text-[var(--ios-fg-secondary)] hover:text-[var(--ios-fg)]'
                }`}
              >
                <div className="relative flex items-center justify-center">
                  <Icon
                    className={`h-[19px] w-[19px] transition-transform duration-200 ${
                      active ? 'scale-110' : 'scale-100'
                    }`}
                    strokeWidth={active ? 2.25 : 1.75}
                  />
                  {route.id === 'containers' && updatable > 0 && (
                    <span className="absolute -top-1 -right-2 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[var(--ios-orange)] px-1 text-[9px] leading-none font-bold text-white tabular-nums shadow-xs">
                      {updatable > 99 ? '99+' : updatable}
                    </span>
                  )}
                </div>
                <span className="max-w-full truncate text-[10px] leading-none font-semibold tracking-[-0.01em]">
                  {route.shortLabel}
                </span>
              </button>
            )
          })}
        </nav>
      </div>
    </div>
  )
}
