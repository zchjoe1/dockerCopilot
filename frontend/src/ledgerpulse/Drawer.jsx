import React from 'react'
import { Ico } from './Icons'
import { CopyChip } from './Common'
import { STATUS_CLASS, STATUS_TEXT, statusOf, fmtBytes } from '../vesper/data'
import { ConfirmDialog } from './Confirm'
import './drawer.css'

// LedgerPulse 风格详情抽屉：右滑白抽屉 + 字段行 + 事件时间线 + 底部容器动作。
export function Drawer({ container, onClose, onAction, onLogs }) {
  const [confirm, setConfirm] = React.useState(null)
  if (!container) return null
  const st = statusOf(container)
  const running = container.status === 'running'
  const name = container.name || 'container'
  const image = container.usingImage || container.createImage || '—'
  const events = Array.isArray(container.events) ? container.events : []

  const act = (key) => {
    if (key === 'stop') setConfirm({ title: `停止容器 ${name}？`, message: '容器内进程会收到停止信号，服务短暂中断。此操作需要二次确认。', confirmText: '确认停止', run: () => onAction?.('stop', container) })
    else if (key === 'restart') setConfirm({ title: `重启容器 ${name}？`, message: '容器将先停止再启动，服务短暂中断。此操作需要二次确认。', confirmText: '确认重启', danger: false, run: () => onAction?.('restart', container) })
    else onAction?.(key, container)
  }

  return (
    <>
      <div className="lp-scrim" onClick={onClose} />
      <aside className="lp-drawer" role="dialog" aria-label={`容器 ${name}`}>
        <div className="lp-dh"><span className="lp-dh-t"><Ico.containers />容器详情</span><button className="row-btn" onClick={() => navigator.clipboard?.writeText(name)}>⧉ 复制名</button><span style={{ marginLeft: 'auto' }} /><button className="row-btn" onClick={onClose}>关闭 ×</button></div>
        <div className="lp-db">
          <div className="lp-co"><span className="lp-ava">{name.slice(0, 1).toUpperCase()}</span><div><div className="lp-nm">{name}</div><div className="lp-sub mono">{image}</div></div></div>
          <div className="lp-money"><span className="lp-v">{fmtBytes(container.memUsed)}</span><span className={`status-pill ${STATUS_CLASS[st] === 'g' ? 'sp-ok' : STATUS_CLASS[st] === 'r' ? 'sp-due' : 'sp-trial'}`}><i className="d" />{STATUS_TEXT[st].replace(/^[✓⊗]\s*/, '')}</span></div>
          <dl className="lp-facts">
            <dt>容器 ID</dt><dd><CopyChip id={container.id || '—'} /></dd>
            {container.imageDigest ? <><dt>镜像摘要</dt><dd><CopyChip id={container.imageDigest} /></dd></> : null}
            {container.startedAt ? <><dt>启动时间</dt><dd className="mono">{container.startedAt.replace('T', ' ').slice(0, 19)}</dd></> : null}
            {container.restartPolicy ? <><dt>重启策略</dt><dd className="mono">{container.restartPolicy}</dd></> : null}
            <dt>CPU / 内存</dt><dd className="mono">{typeof container.cpuPercent === 'number' ? `${container.cpuPercent.toFixed(1)}%` : '—'} · {fmtBytes(container.memUsed)}</dd>
          </dl>
          {events.length ? <div className="lp-sec"><div className="lp-sec-h">事件时间线<span>UTC</span></div><div className="lp-tl">{events.map((e, i) => (
            <div className="lp-ev" key={i}><span className="lp-ic">✓</span><div>{e.title}<small>{e.detail}</small></div><time>{e.time}</time></div>
          ))}</div></div> : null}
        </div>
        <div className="lp-df">
          <button className="btn-primary" onClick={() => onLogs?.(container)}>查看日志</button>
          <button className="btn" onClick={() => act('rename')}>重命名</button>
          <button className="btn" onClick={() => act('restart')}>重启</button>
          <button className="btn" onClick={() => act('update')}>拉取更新</button>
          <button className="btn" onClick={() => act('backup')}>备份配置</button>
          {running ? <button className="btn" style={{ color: 'var(--status-due-fg)' }} onClick={() => act('stop')}>停止</button> : <button className="btn-primary" onClick={() => act('start')}>启动</button>}
        </div>
      </aside>
      <ConfirmDialog title={confirm?.title} message={confirm?.message} danger={confirm?.danger} confirmText={confirm?.confirmText}
        onCancel={() => setConfirm(null)} onConfirm={() => { confirm?.run?.(); setConfirm(null) }} />
    </>
  )
}
