import React from 'react'
import { useCompose } from './data'
import apiClient from '../api/client'
import { ConfirmDialog } from './Confirm'
import { Ico } from './icons'

// Compose 页：照 v3-compose.html。项目列表 + yaml 读写 + 一键生效 + 查看配置。
export function ComposePage() {
  const { data, isLoading, refetch } = useCompose()
  const projects = data?.projects || []
  const [selected, setSelected] = React.useState('')
  const [content, setContent] = React.useState('')
  const [out, setOut] = React.useState('')
  const [confirm, setConfirm] = React.useState(null)
  const [msg, setMsg] = React.useState('')

  const pick = async (name) => {
    setSelected(name); setMsg('')
    try {
      const r = await apiClient.get('/api/compose/file', { params: { name } })
      setContent(r.data?.data?.content || '')
    } catch (e) { setMsg(`读取失败：${e.message}`) }
  }

  React.useEffect(() => {
    if (!selected && projects.length) pick(projects[0].name)
  }, [projects, selected])

  const save = async () => {
    try {
      const r = await apiClient.put('/api/compose/file', { name: selected, content })
      setMsg(r.data?.code === 200 ? `已保存（备份 ${r.data.data?.backup || ''}）` : (r.data?.msg || '保存失败'))
    } catch (e) { setMsg(`保存失败：${e.message}`) }
  }

  const apply = (action) => {
    setConfirm({
      title: `对 ${selected} 执行「一键生效」？`,
      message: '将运行 docker compose up -d，可能重建容器、短暂中断服务。此操作需要二次确认。',
      confirmText: '确认生效', danger: false,
      run: async () => {
        try {
          const r = await apiClient.post('/api/compose/apply', { name: selected, action })
          setOut(r.data?.data?.output || r.data?.msg || '')
          setMsg(r.data?.code === 200 ? '生效完成' : '生效失败')
        } catch (e) { setMsg(`生效失败：${e.message}`) }
      },
    })
  }

  const viewConfig = async () => {
    try {
      const r = await apiClient.post('/api/compose/apply', { name: selected, action: 'config' })
      setOut(r.data?.data?.output || r.data?.msg || '')
    } catch (e) { setMsg(`查看配置失败：${e.message}`) }
  }

  return (
    <>
      <div className="top"><h1>Compose 项目</h1><span className="live"><i />Live</span><span className="sp" />
        <button className="btn" onClick={viewConfig}>查看配置</button>
        <button className="btn green" id="apply" onClick={() => apply('up')}>一键生效</button>
      </div>
      {msg ? <div className="card"><div className="cb" style={{ padding: 8, fontSize: 12, color: 'var(--muted)' }}>{msg}</div></div> : null}
      <div className="cmp-grid">
        <div className="card"><div className="ch"><span className="t">项目列表</span><span className="d">{projects.length} 个 · {data?.root || ''}</span></div>
          <div className="cb"><div className="proj-list">
            {isLoading ? <div style={{ color: 'var(--muted)' }}>加载中…</div> : projects.length === 0 ? <div style={{ color: 'var(--muted)' }}>无 Compose 项目</div> : projects.map((p) => (
              <div key={p.name} className={`proj${selected === p.name ? ' on' : ''}`} onClick={() => pick(p.name)} role="button">
                <div className="nm"><i style={p.name === selected ? {} : { background: 'var(--a)' }} />{p.name}</div>
                <div className="meta">{p.dir} · {p.configFile}</div>
              </div>
            ))}
          </div></div>
        </div>
        <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="card"><div className="ch"><span className="t">compose.yaml · {selected || '—'}</span><span className="d">可编辑 · 保存会先备份原文件</span><span className="acts"><button className="btn ghost" onClick={viewConfig}>校验配置</button></span></div>
            <div className="cb"><textarea className="codearea" value={content} onChange={(e) => setContent(e.target.value)} aria-label="compose.yaml" spellCheck={false} /></div>
            <div style={{ padding: '0 14px 14px', display: 'flex', gap: 8 }}>
              <button className="btn green" onClick={save}>保存配置</button>
              <button className="btn" onClick={() => pick(selected)}>放弃更改</button>
            </div>
          </div>
          <div className="card"><div className="ch"><span className="t">生效输出</span><span className="d">最近一次 · up -d / config</span></div>
            <div className="cb"><div className="outbox">{out || '$ 等待执行 docker compose …'}</div></div>
          </div>
        </div>
      </div>
      <div className="tblfoot"><span>配置读写走 /api/compose/file（GET 读 / PUT 存，保存前自动备份）；生效走 /api/compose/apply；down/重建需二次确认</span></div>
      <ConfirmDialog title={confirm?.title} message={confirm?.message} confirmText={confirm?.confirmText} danger={confirm?.danger}
        onCancel={() => setConfirm(null)} onConfirm={() => { confirm?.run?.(); setConfirm(null) }} />
    </>
  )
}
