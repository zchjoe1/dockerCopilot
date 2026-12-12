import React from 'react'
import { useContainers } from './data'
import { Ico } from './icons'

const LEVEL = (t) => /error|fail|fatal|错误|异常/i.test(t) ? 'e' : /warn|警告|slow|timeout/i.test(t) ? 'w' : 'i'
const LEVEL_TEXT = { i: '信息', w: '警告', e: '错误' }

// 日志页：接真 SSE GET /api/container/logs?name=&tail=&follow=1（任务 B 新增）。
export function LogsPage({ initial }) {
  const { items } = useContainers()
  const [name, setName] = React.useState(initial?.name || '')
  const [tail, setTail] = React.useState(100)
  const [q, setQ] = React.useState('')
  const [autoScroll, setAutoScroll] = React.useState(true)
  const [paused, setPaused] = React.useState(false)
  const [lines, setLines] = React.useState([])
  const [live, setLive] = React.useState(false)
  const boxRef = React.useRef(null)

  React.useEffect(() => {
    if (!name && items.length) setName(items[0].name)
  }, [items, name])

  React.useEffect(() => {
    if (!name || paused) { setLive(false); return }
    const es = new EventSource(`/api/container/logs?name=${encodeURIComponent(name)}&tail=${tail}&follow=1`)
    es.onopen = () => setLive(true)
    es.addEventListener('log', (e) => {
      try {
        const d = JSON.parse(e.data)
        setLines((prev) => {
          const next = [...prev, { ts: (d.ts || d.time || '').slice(11, 19) || d.at || '', level: LEVEL(d.text || ''), text: d.text || '' }]
          return next.length > 400 ? next.slice(next.length - 400) : next
        })
      } catch { /* 坏帧忽略 */ }
    })
    es.onerror = () => setLive(false)
    return () => es.close()
  }, [name, tail, paused])

  React.useEffect(() => {
    if (autoScroll && boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight
  }, [lines.length, autoScroll])

  const shown = lines.filter((l) => !q || `${l.level} ${l.text}`.toLowerCase().includes(q.toLowerCase()))
  const copy = () => navigator.clipboard?.writeText(shown.map((l) => `${l.ts} ${LEVEL_TEXT[l.level]} ${l.text}`).join('\n'))
  const download = () => {
    const blob = new Blob([shown.map((l) => `${l.ts} ${l.text}`).join('\n')], { type: 'text/plain;charset=utf-8' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${name || 'logs'}.txt`; a.click()
  }

  return (
    <>
      <div className="top"><h1>容器日志</h1><span className="live"><i />{live ? 'Live' : '连接中'}</span><span className="sp" />
        <span className="chip">最近 {tail} 行 ⌄</span>
        <button className="btn green" id="toggle" onClick={() => setPaused((v) => !v)}>{paused ? '继续' : '暂停'}</button>
      </div>
      <div className="toolrow">
        <span className="chip"><select value={name} onChange={(e) => setName(e.target.value)} aria-label="选择容器" style={{ border: 0, background: 'transparent', outline: 0, cursor: 'pointer' }}>
          <option value="">选择容器</option>
          {items.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
        </select> ⌄</span>
        <span className="search"><IcoSearch /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索日志…" aria-label="搜索日志" style={{ border: 0, outline: 0, background: 'transparent' }} /></span>
        <span className="autoscroll"><span className="sw-v3" onClick={() => setAutoScroll((v) => !v)}><i style={autoScroll ? {} : { left: 2, right: 'auto' }} /></span>自动滚动</span>
        <span className="sp" /><button className="btn" onClick={copy}>复制</button><button className="btn" onClick={download}>下载</button>
      </div>
      <div className="logwin">
        <div className="lb"><i />{paused ? '已暂停 · 保留已接收内容' : live ? `实时连接 · docker logs -f ${name}` : '正在连接…'}<span style={{ marginLeft: 'auto' }}>已接收 {lines.length} 行</span></div>
        <div className="logrows" ref={boxRef}>
          {shown.length === 0 ? (
            <div className="log-empty">
              <Ico.logs style={{ width: 18, height: 18 }} />
              <div className="le-title">{q ? '没有匹配的日志' : '暂无日志输出'}</div>
              <div className="le-hint">{q ? '换个关键词再搜索' : '日志会随容器输出实时出现在这里'}</div>
            </div>
          ) : shown.map((l, i) => (
            <div className="lg" key={i}><span className="t">{l.ts}</span><span className={`lv ${l.level}`}>{LEVEL_TEXT[l.level]}</span><span className="m">{l.text}</span></div>
          ))}
        </div>
      </div>
    </>
  )
}

function IcoSearch() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 12, height: 12 }}><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
}
