import React from 'react'
import { Ico } from './icons'
import { fmtBytes, fmtDuration, STATUS_CLASS, STATUS_TEXT, statusOf } from './data'
import { ConfirmDialog } from './Confirm'

function Field({ k, v }) {
  if (v === undefined || v === null || v === '') return null
  return <><dt>{k}</dt><dd>{v}</dd></>
}

// 容器详情抽屉：照 v4 v3-drawer.html 结构。后端没有的字段（digest/时间线/payload）留空不渲染。
export function Drawer({ container, onClose, onAction, onLogs }) {
  const [confirm, setConfirm] = React.useState(null)
  if (!container) return null
  const st = statusOf(container)
  const running = container.status === 'running'
  const name = container.name || 'container'
  const image = container.usingImage || container.createImage || '—'
  const tag = image.includes(':') ? image.slice(image.lastIndexOf(':') + 1) : 'latest'
  const shortId = (container.id || '').slice(0, 12)
  const mem = fmtBytes(container.memUsed)
  const cpu = typeof container.cpuPercent === 'number' ? `${container.cpuPercent.toFixed(1)}%` : '—'
  // 后端若已拼装 detail，就显示 digest / 重启策略 / 事件时间线；没有则不画，绝不填假值。
  const digest = container.imageDigest || container.digest
  const events = Array.isArray(container.events) ? container.events : []

  const act = (key) => {
    if (key === 'stop') {
      setConfirm({ title: `停止容器 ${name}？`, message: '容器内进程会收到停止信号，服务将短暂中断。此操作需要二次确认。', confirmText: '确认停止', run: () => onAction?.('stop', container) })
    } else if (key === 'restart') {
      setConfirm({ title: `重启容器 ${name}？`, message: '容器将先停止再启动，服务短暂中断。此操作需要二次确认。', confirmText: '确认重启', danger: false, run: () => onAction?.('restart', container) })
    } else if (key === 'remove') {
      setConfirm({ title: `删除容器 ${name}？`, message: '删除不可恢复，请先备份配置。此操作需要二次确认。', confirmText: '确认删除', run: () => onAction?.('remove', container) })
    } else {
      onAction?.(key, container)
    }
  }

  return (
    <>
      <div className="drawer" role="dialog" aria-label={`容器 ${name}`}>
        <div className="dh">
          <span className="tt"><Ico.containers style={{ width: 13, height: 13 }} />容器 {name}</span>
          <button className="icon" title="复制容器名" onClick={() => navigator.clipboard?.writeText(name)}>⧉</button>
          <span className="sp" />
          <button className="icon" title="查看日志" onClick={() => onLogs?.(container)}>↓</button>
          <button className="icon" title="关闭" onClick={onClose}>×</button>
        </div>
        <div className="db">
          <div className="co">
            <span className="lg">{name.slice(0, 1).toUpperCase()}</span>
            <div><div className="nm">{name}</div><div className="sub">{image} · {tag}</div></div>
          </div>
          <div>
            <div className="money"><span className="v">{mem}</span><span className={`badge ${STATUS_CLASS[st]}`}>{STATUS_TEXT[st]}</span></div>
            <div className="meta" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>
              {container.createdTime ? <span>创建 {container.createdTime}</span> : null}
              {container.runningTime ? <span>已运行 {container.runningTime}</span> : null}
              <Field k="" v={container.restartPolicy ? `策略 ${container.restartPolicy}` : null} />
              {shortId ? <span>ID {shortId}</span> : null}
            </div>
          </div>
          {st === 'update' ? (
            <div className="warnbox"><Ico.warn /><div>镜像有新摘要，当前落后 1 个版本<small>拉取并重建会短暂中断服务，建议先备份配置。</small></div></div>
          ) : null}
          <div className="dsec">
            <div className="h">用量明细<span className="right">CPU {cpu} · 内存 {mem}</span></div>
            <table className="dtbl"><thead><tr><th>项目</th><th>用量</th><th className="r">配额</th><th className="r">占用</th></tr></thead><tbody>
              <tr><td>CPU</td><td>{cpu}</td><td className="r">—</td><td className="r">{cpu}</td></tr>
              <tr><td>内存</td><td>{mem}</td><td className="r">{fmtBytes(container.memLimit)}</td><td className="r">{typeof container.memPercent === 'number' ? `${container.memPercent}%` : '—'}</td></tr>
            </tbody></table>
          </div>
          {events.length ? (
            <div className="dsec"><div className="h">容器事件时间线<span className="right">UTC</span></div>
              <div className="tl">{events.map((e, i) => (
                <div className="ev" key={i}><span className={`ic ${e.level || ''}`}>{e.icon || '✓'}</span><div className="body">{e.title}<small>{e.detail}</small></div><span className="time">{e.time}</span></div>
              ))}</div>
            </div>
          ) : null}
          {digest ? (
            <div className="dsec"><div className="h">镜像摘要<span className="right">sha256</span></div><div className="codebox">{digest}</div></div>
          ) : null}
        </div>
        <div className="df-v3">
          <button className="btn green" onClick={() => onLogs?.(container)}>查看日志</button>
          <button className="btn" onClick={() => act('restart')}>重启</button>
          <button className="btn" onClick={() => act('rename')}>✎ 重命名</button>
          <button className="btn" onClick={() => act('update')}>↓ 拉取更新</button>
          <button className="btn" onClick={() => act('backup')}>▣ 备份配置</button>
          {running ? <button className="btn danger" onClick={() => act('stop')}>停止</button> : <button className="btn green" onClick={() => act('start')}>启动</button>}
        </div>
      </div>
      <ConfirmDialog title={confirm?.title} message={confirm?.message} danger={confirm?.danger}
        confirmText={confirm?.confirmText}
        onCancel={() => setConfirm(null)}
        onConfirm={() => { confirm?.run?.(); setConfirm(null) }} />
    </>
  )
}
