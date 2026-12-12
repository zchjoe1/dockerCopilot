import React from 'react'
import { Ico, Brand } from './icons'

// 七页路由：概览/容器/日志/镜像/备份/Compose/设置
export const PAGES = [
  { id: 'overview', label: '概览', group: 'WORKSPACE', icon: Ico.Overview },
  { id: 'containers', label: '容器', group: 'WORKSPACE', icon: Ico.containers },
  { id: 'logs', label: '日志', group: 'WORKSPACE', icon: Ico.logs },
  { id: 'images', label: '镜像', group: 'WORKSPACE', icon: Ico.image },
  { id: 'backups', label: '备份', group: 'WORKSPACE', icon: Ico.backup },
  { id: 'compose', label: 'Compose', group: 'DEVELOPERS', icon: Ico.compose },
  { id: 'settings', label: '设置', group: 'DEVELOPERS', icon: Ico.settings },
]

export function Topbar({ page, onCommand }) {
  const label = PAGES.find((p) => p.id === page)?.label ?? page
  return (
    <div className="topbar-strip">
      <span className="gicon"><Ico.grid /></span>
      <span className="seg on">{label}</span>
      <span className="seg">production</span>
      <span className="sp" />
      <button className="qsearch" onClick={onCommand} type="button">
        <Ico.search />搜索… ⌘K
      </button>
      <span className="avatar">D</span>
    </div>
  )
}

export function Sidebar({ page, onNav }) {
  const group = (name) => PAGES.filter((p) => p.group === name)
  return (
    <aside className="side">
      <div className="brand"><Brand /></div>
      <div className="ws"><span className="av">D</span>本机 docker<span className="cv">⌄</span></div>
      {['WORKSPACE', 'DEVELOPERS'].map((g) => (
        <div className="navgrp" key={g}>
          <div className="gt">{g}</div>
          {group(g).map((p) => {
            const Icon = p.icon
            return (
              <a key={p.id} className={page === p.id ? 'on' : ''}
                 onClick={() => onNav(p.id)} role="button" tabIndex={0}
                 onKeyDown={(e) => e.key === 'Enter' && onNav(p.id)}>
                <Icon />{p.label}
              </a>
            )
          })}
        </div>
      ))}
      <div className="bottom">
        <div className="ln">? 快捷键</div>
        <div className="ln"><i /> 服务正常</div>
        <div className="usr"><span className="av">D</span><div>Docker<small>管理员</small></div></div>
      </div>
    </aside>
  )
}

export function Shell({ page, onNav, onCommand, children }) {
  return (
    <>
      <Topbar page={page} onCommand={onCommand} />
      <div className="app" style={{ marginTop: 0 }}>
        <Sidebar page={page} onNav={onNav} />
        <main className="main">{children}</main>
      </div>
    </>
  )
}
