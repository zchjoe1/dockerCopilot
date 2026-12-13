import React from 'react'
import { useContainers } from '../vesper/data'
import { Ico } from './Icons'
import { KpiStrip } from './Shell'

const LEVEL = (t) => /error|fail|fatal|错误|异常/i.test(t) ? 'e' : /warn|警告|slow|timeout/i.test(t) ? 'w' : 'i'
const LEVEL_TEXT = { i: '信息', w: '警告', e: '错误' }

export function LogsPage({ initial }) {
  const { items } = useContainers()
  const [name, setName] = React.useState(initial?.name || '')
  const [tail, setTail] = React.useState(100)
  const [q, setQ] = React.useState('')
  const [levelFilter, setLevelFilter] = React.useState('all')
  const [autoScroll, setAutoScroll] = React.useState(true)
  const [paused, setPaused] = React.useState(false)
  const [lines, setLines] = React.useState([])
  const [live, setLive] = React.useState(false)
  const boxRef = React.useRef(null)

  // 默认不选「自己」（dockercopilot-vesper / dc-console 启动后无日志输出，看着像看不了）。
  // 优先挑一个运行中、名字不含自身标记的容器，一打开就能滚真日志。
  React.useEffect(() => {
    if (name || !items.length) return
    const isSelf = (c) => /dockercopilot-vesper|dc-console/i.test(c.name || '')
    const pick = items.find((c) => c.status === 'running' && !isSelf(c)) || items.find((c) => !isSelf(c)) || items[0]
    setName(pick.name)
  }, [items, name])
  React.useEffect(() => {
    if (!name || paused) { setLive(false); return }
    // 后端真实 SSE 路由：单数 /api/container/logs，name 走 query（dockercopilot.go:572）。
    // 之前误用复数 /api/containers/{name}/logs（404）导致 onopen 不触发、永远「正在连接」。
    const es = new EventSource(`/api/container/logs?name=${encodeURIComponent(name)}&tail=${tail}&follow=1`)
    es.onopen = () => setLive(true)
    es.addEventListener('log', (e) => {
      // 收到首帧即视为已连接（不依赖 onopen，某些代理下 onopen 不触发但帧正常到达）。
      setLive(true)
      try {
        const d = JSON.parse(e.data)
        setLines((prev) => {
          const next = [...prev, { ts: (d.ts || '').slice(11, 19) || '', level: LEVEL(d.text || ''), text: d.text || '' }]
          return next.length > 400 ? next.slice(-400) : next
        })
      } catch {}
    })
    es.onerror = () => setLive(false)
    return () => es.close()
  }, [name, tail, paused])
  React.useEffect(() => { if (autoScroll && boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight }, [lines.length, autoScroll])

  const shown = lines.filter((l) => (levelFilter === 'all' || l.level === levelFilter) && (!q || `${l.level} ${l.text}`.toLowerCase().includes(q.toLowerCase())))
  const errs = lines.filter((l) => l.level === 'e').length
  const warns = lines.filter((l) => l.level === 'w').length
  const copy = () => navigator.clipboard?.writeText(shown.map((l) => `${l.ts} ${l.text}`).join('\n'))
  const download = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([shown.map((l) => `${l.ts} ${l.text}`).join('\n')], { type: 'text/plain;charset=utf-8' }))
    a.download = `${name || 'logs'}.txt`; a.click()
  }

  const kpis = [
    { label: '当前容器', value: <span style={{ fontSize: 22 }}>{name || '—'}</span>, sub: items.find((c) => c.name === name)?.usingImage || '' },
    { label: '接收行数', value: String(lines.length), delta: live ? '实时' : '未连接', sub: `tail ${tail} · 可下载` },
    { label: '错误 / 警告', value: `${errs} / ${warns}`, delta: '需关注', warn: errs + warns > 0, sub: '本会话累计' },
    { label: '连接状态', value: <span className={`status-pill ${live ? 'sp-ok' : 'sp-trial'}`}><i className="d" />{live ? '实时连接' : paused ? '已暂停' : '连接中'}</span>, sub: 'docker logs -f' },
  ]
  return (
    <>
      <KpiStrip items={kpis} />
      <div className="logbar">
        <select className="control-select" value={name} onChange={(e) => setName(e.target.value)} aria-label="选择容器"><option value="">选择容器</option>{[...items].sort((a, b) => (/dockercopilot-vesper|dc-console/i.test(a.name || '') ? 1 : 0) - (/dockercopilot-vesper|dc-console/i.test(b.name || '') ? 1 : 0)).map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}</select>
        <select className="control-select" value={tail} onChange={(e) => setTail(Number(e.target.value))} aria-label="行数"><option value={100}>最近 100 行</option><option value={500}>最近 500 行</option></select>
        <div className="search-wrap"><Ico.search /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索日志…" aria-label="搜索日志" style={{ border: 0, outline: 0, background: 'transparent', width: '100%', color: 'var(--text-primary)' }} /></div>
        <div className="filter-pills">{[[ 'all','全部'],['i','信息'],['w','警告'],['e','错误']].map(([id,label])=><button key={id} className={`filter-pill${levelFilter===id?' is-active':''}`} onClick={()=>setLevelFilter(id)}>{label}</button>)}</div>
        <span className="auto"><span className="log-sw" onClick={() => setAutoScroll((v) => !v)}><i style={autoScroll ? {} : { left: 2, right: 'auto' }} /></span>自动滚动</span>
        <button className="btn sm" onClick={copy}>复制</button><button className="btn sm" onClick={download}>下载</button>
        <button className="btn sm" onClick={() => setPaused((v) => !v)}>{paused ? '继续' : '暂停'}</button>
      </div>
      <div className="logwin">
        <div className="lb"><i />{paused ? '已暂停 · 保留已接收内容' : live ? `实时连接 · docker logs -f ${name}` : '正在连接…'}<span style={{ marginLeft: 'auto' }}>已接收 {lines.length} 行</span></div>
        {shown.length === 0 ? (
          <div className="empty-log"><Ico.logs style={{ width: 32, height: 32 }} /><b>{q ? '没有匹配的日志' : '暂无日志'}</b><span>{q ? '换个关键词再搜索' : '该容器启动后还没有输出，有新日志时会实时出现在这里。'}</span></div>
        ) : (
          <div className="logrows" ref={boxRef}>{shown.map((l, i) => (
            <div className="lg" key={i}><span className="t">{l.ts}</span><span className={`lv ${l.level}`}>{LEVEL_TEXT[l.level]}</span><span className="m">{l.text}</span></div>
          ))}</div>
        )}
      </div>
    </>
  )
}
