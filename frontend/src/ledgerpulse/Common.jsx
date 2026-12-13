import React from 'react'

// 克制的空态：蓝底图标块 + 标题 + 引导 + 主动作（照 v2-02 备份空态）。
export function EmptyState({ icon, title, hint, action }) {
  return (
    <div className="empty-hero">
      <span className="ic">{icon}</span>
      <h3>{title}</h3>
      {hint ? <p>{hint}</p> : null}
      {action ? <div className="acts">{action}</div> : null}
    </div>
  )
}

export function CopyChip({ id, label = '复制' }) {
  const [ok, setOk] = React.useState(false)
  return (
    <span className="copy-chip">
      <span className="mono sub">{id}</span>
      <button className="row-btn" aria-label={ok ? '已复制' : label}
        onClick={() => navigator.clipboard?.writeText(id).then(() => { setOk(true); setTimeout(() => setOk(false), 1500) })}>
        {ok ? '✓' : <span aria-hidden>⧉</span>}
      </button>
    </span>
  )
}
