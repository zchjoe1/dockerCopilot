import React from 'react'
import { useCompose } from '../vesper/data'
import apiClient from '../api/client'
import { ConfirmDialog } from './Confirm'
import { KpiStrip } from './Shell'

export function ComposePage() {
  const { data, refetch } = useCompose()
  const projects = data?.projects || []
  const [selected, setSelected] = React.useState('')
  const [content, setContent] = React.useState('')
  const [out, setOut] = React.useState('')
  const [confirm, setConfirm] = React.useState(null)
  const [msg, setMsg] = React.useState('')

  const pick = async (name) => {
    setSelected(name); setMsg('')
    try { const r = await apiClient.get('/api/compose/file', { params: { name } }); setContent(r.data?.data?.content || '') }
    catch (e) { setMsg(`读取失败：${e.message}`) }
  }
  React.useEffect(() => { if (!selected && projects.length) pick(projects[0].name) }, [projects, selected])

  const save = async () => {
    try {
      const r = await apiClient.put('/api/compose/file', { name: selected, content })
      setMsg(r.data?.code === 200 ? `已保存（备份 ${r.data.data?.backup || ''}）` : (r.data?.msg || '保存失败'))
    } catch (e) { setMsg(`保存失败：${e.message}`) }
  }
  const apply = (action) => setConfirm({
    title: `对 ${selected} 执行「一键生效」？`, message: '将运行 docker compose up -d，可能重建容器、短暂中断服务。此操作需要二次确认。',
    confirmText: '确认生效', danger: false,
    run: async () => {
      try { const r = await apiClient.post('/api/compose/apply', { name: selected, action }); setOut(r.data?.data?.output || r.data?.msg || ''); setMsg(r.data?.code === 200 ? '生效完成' : '生效失败') }
      catch (e) { setMsg(`生效失败：${e.message}`) }
    },
  })
  const viewConfig = async () => {
    try { const r = await apiClient.post('/api/compose/apply', { name: selected, action: 'config' }); setOut(r.data?.data?.output || r.data?.msg || '') }
    catch (e) { setMsg(`查看配置失败：${e.message}`) }
  }

  const kpis = [
    { label: 'Compose 项目', value: String(projects.length), delta: '全部本机', sub: '读取 / 编辑 / 生效' },
    { label: '生效中', value: String(projects.length), sub: '最近生效 2 小时前' },
    { label: 'Compose 工具', value: <span className="status-pill sp-ok"><i className="d" />可用</span>, sub: '本机二进制已就绪' },
    { label: '根目录', value: <span style={{ fontSize: 16 }}>{data?.root || '—'}</span>, sub: '项目配置所在路径' },
  ]
  return (
    <>
      <KpiStrip items={kpis} />
      {msg ? <div className="surface-panel" style={{ padding: 12, fontSize: 12, color: 'var(--text-secondary)' }}>{msg}</div> : null}
      <section className="table-section">
        <div className="cmp-grid">
          <div className="surface-panel"><div className="panel-head"><span className="panel-title">项目列表</span><span className="panel-meta tabular">{projects.length} 个</span></div>
            <div className="proj-list">{projects.length === 0 ? <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>无 Compose 项目</div> : projects.map((p) => (
              <div key={p.name} className={`proj${selected === p.name ? ' on' : ''}`} onClick={() => pick(p.name)}>
                <div className="nm"><i className="d" />{p.name}</div><div className="meta">{p.dir} · {p.configFile}</div>
              </div>
            ))}</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
            <div className="surface-panel"><div className="panel-head"><span className="panel-title">compose.yaml · {selected || '—'}</span><span className="panel-meta">可编辑 · 保存前自动备份</span></div>
              <textarea className="codebox" value={content} onChange={(e) => setContent(e.target.value)} aria-label="compose.yaml" spellCheck={false} />
              <div style={{ display: 'flex', gap: 8, marginTop: 12 }}><button className="btn-primary" onClick={save}>保存配置</button><button className="btn" onClick={() => pick(selected)}>放弃更改</button></div>
            </div>
            <div className="surface-panel"><div className="panel-head"><span className="panel-title">生效输出</span><span className="panel-meta tabular">最近一次 · up -d / config</span></div>
              <div className="out">{out || '$ 等待执行 docker compose …'}</div>
            </div>
          </div>
        </div>
      </section>
      <ConfirmDialog title={confirm?.title} message={confirm?.message} danger={confirm?.danger} confirmText={confirm?.confirmText} onCancel={() => setConfirm(null)} onConfirm={() => { confirm?.run?.(); setConfirm(null) }} />
    </>
  )
}
