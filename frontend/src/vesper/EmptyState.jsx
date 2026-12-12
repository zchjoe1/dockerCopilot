import React from 'react'

// 克制的 Vesper 空态：图标 + 标题 + 一句引导 + 主动作（无花哨装饰）。
export function EmptyState({ icon, title, hint, action, children }) {
  return (
    <div className="empty-state" role="status">
      <span className="es-ico">{icon}</span>
      <div className="es-title">{title}</div>
      {hint ? <div className="es-hint">{hint}</div> : null}
      {action ? <div className="es-act">{action}</div> : null}
      {children}
    </div>
  )
}
