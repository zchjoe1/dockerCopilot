import { useCallback, useEffect, useState } from 'react'

export type PageId = 'containers' | 'images' | 'backups' | 'compose' | 'logs' | 'settings'

export interface RouteMeta {
  id: PageId
  label: string
  shortLabel: string
  path: string
  description: string
}

export const ROUTES: RouteMeta[] = [
  {
    id: 'containers',
    label: '容器',
    shortLabel: '容器',
    path: '/manager',
    description: '实时监控容器状态、资源占用与镜像更新',
  },
  {
    id: 'images',
    label: '镜像',
    shortLabel: '镜像',
    path: '/manager/images',
    description: '查看本地镜像、清理无用镜像与重打标签',
  },
  {
    id: 'backups',
    label: '备份',
    shortLabel: '备份',
    path: '/manager/backups',
    description: '容器配置快照、恢复与 Compose 导出',
  },
  {
    id: 'compose',
    label: 'Compose',
    shortLabel: 'Compose',
    path: '/manager/compose',
    description: '在线编辑飞牛 Compose 项目并一键编排生效',
  },
  {
    id: 'logs',
    label: '日志',
    shortLabel: '日志',
    path: '/manager/logs',
    description: '实时 SSE 容器日志流与关键词检索',
  },
  {
    id: 'settings',
    label: '设置',
    shortLabel: '设置',
    path: '/manager/settings',
    description: '两档更新检测策略、旧镜像清理与版本信息',
  },
]

export function parsePageFromPathname(pathname: string): PageId {
  const clean = pathname.replace(/\/+$/, '') || '/manager'
  if (clean === '/' || clean === '/manager' || clean === '/manager/containers') return 'containers'
  if (clean === '/manager/images') return 'images'
  if (clean === '/manager/backups') return 'backups'
  if (clean === '/manager/compose') return 'compose'
  if (clean === '/manager/logs') return 'logs'
  if (clean === '/manager/settings' || clean === '/manager/about') return 'settings'
  return 'containers'
}

export function getRouteMeta(id: PageId): RouteMeta {
  return ROUTES.find((r) => r.id === id) ?? ROUTES[0]
}

export function useAppRouter() {
  const [state, setState] = useState<{ page: PageId; search: string }>(() => ({
    page: parsePageFromPathname(window.location.pathname),
    search: window.location.search,
  }))

  useEffect(() => {
    const onPopState = () => {
      setState({
        page: parsePageFromPathname(window.location.pathname),
        search: window.location.search,
      })
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const navigate = useCallback((page: PageId, params?: Record<string, string>) => {
    const meta = getRouteMeta(page)
    let search = ''
    if (params && Object.keys(params).length > 0) {
      const qs = new URLSearchParams(params).toString()
      if (qs) search = `?${qs}`
    }
    const nextUrl = `${meta.path}${search}`
    if (window.location.pathname + window.location.search !== nextUrl) {
      window.history.pushState(null, '', nextUrl)
    }
    setState({ page, search })
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [])

  return {
    page: state.page,
    search: state.search,
    meta: getRouteMeta(state.page),
    navigate,
  }
}
