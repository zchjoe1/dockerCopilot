import React from 'react'
import { useSettings } from '../vesper/data'
import apiClient from '../api/client'
import { ConfirmDialog } from './Confirm'
import { KpiStrip } from './Shell'

export function SettingsPage() {
  const { data, refetch } = useSettings()
  const [form, setForm] = React.useState(null)
  const [confirm, setConfirm] = React.useState(null)
  const [msg, setMsg] = React.useState('')
  React.useEffect(() => { if (data && !form) setForm({ ...data }) }, [data, form])
  const f = form || data || {}
  const set = (k, v) => setForm((cur) => ({ ...(cur || f), [k]: v }))

  const save = () => setConfirm({
    title: '保存并应用设置？', message: '检测周期变更会立即重挂定时任务；清理规则在下一轮更新生效。',
    confirmText: '确认保存', danger: false,
    run: async () => {
      try {
        const r = await apiClient.put('/api/settings', { checkOnly: f.checkOnly || '', checkCron: f.checkCron || '', checkCronOthers: f.checkCronOthers || '', cleanOldImage: !!f.cleanOldImage })
        setMsg(r.data?.code === 200 ? '设置已保存并生效' : (r.data?.msg || '保存失败'))
        if (r.data?.code === 200) { setForm(null); refetch() }
      } catch (e) { setMsg(`保存失败：${e.message}`) }
    },
  })

  const kpis = [
    { label: '快档周期', value: <span style={{ fontSize: 18 }}>{f.effectiveCron || f.checkCron || '—'}</span>, sub: '生效中' },
    { label: '慢档周期', value: <span style={{ fontSize: 18 }}>{f.effectiveOthersCron || f.checkCronOthers || '—'}</span>, sub: '生效中' },
    { label: '清理旧镜像', value: <span className="status-pill sp-ok"><i className="d" />{f.cleanOldImage ? '开启' : '关闭'}</span>, sub: '更新后自动清理' },
    { label: '设置文件', value: <span style={{ fontSize: 14 }}>settings.json</span>, sub: f.settingsFile || '/data/settings.json' },
  ]
  return (
    <>
      <KpiStrip items={kpis} />
      {msg ? <div className="surface-panel" style={{ padding: 12, fontSize: 12, color: 'var(--text-secondary)' }}>{msg}</div> : null}
      <div className="set-grid">
        <div className="surface-panel"><div className="panel-head"><span className="panel-title">更新检测</span><span className="panel-meta">决定多久检查镜像新摘要</span></div>
          <div className="frow"><div className="k">优先检测名单<small>checkOnly：名单内走快档，其余走慢档</small></div><div className="v"><input className="inp mono" value={f.checkOnly || ''} onChange={(e) => set('checkOnly', e.target.value)} aria-label="优先检测名单" /></div></div>
          <div className="frow"><div className="k">快档 cron<small>checkCron：5 段表达式</small></div><div className="v"><input className="inp mono" value={f.checkCron || ''} onChange={(e) => set('checkCron', e.target.value)} aria-label="快档 cron" /><div className="eff">✓ 当前生效：{f.effectiveCron || '—'}</div></div></div>
          <div className="frow"><div className="k">慢档 cron<small>checkCronOthers：可填 off 关闭</small></div><div className="v"><input className="inp mono" value={f.checkCronOthers || ''} onChange={(e) => set('checkCronOthers', e.target.value)} aria-label="慢档 cron" /><div className="eff">✓ 当前生效：{f.effectiveOthersCron || '—'}</div></div></div>
        </div>
        <div className="surface-panel"><div className="panel-head"><span className="panel-title">清理规则</span><span className="panel-meta">影响更新后的自动行为</span></div>
          <div className="frow"><div className="k">清理旧镜像<small>cleanOldImage：更新后删除旧镜像</small></div><div className="v"><label style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'var(--text-secondary)' }}><input type="checkbox" checked={!!f.cleanOldImage} onChange={(e) => set('cleanOldImage', e.target.checked)} aria-label="清理旧镜像" />开启</label></div></div>
        </div>
        <div className="surface-panel"><div className="panel-head"><span className="panel-title">访问密钥</span><span className="panel-meta">只读，不在本页修改</span></div>
          <div className="frow"><div className="k">secretKey<small>仅用于登录鉴权（POST /api/auth）</small></div><div className="v"><span className="inp masked">••••••••</span><span style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 12 }}>请在登录或环境变量中修改，本页只读</span></div></div>
        </div>
      </div>
      <ConfirmDialog title={confirm?.title} message={confirm?.message} danger={confirm?.danger} confirmText={confirm?.confirmText} onCancel={() => setConfirm(null)} onConfirm={() => { confirm?.run?.(); setConfirm(null) }} />
    </>
  )
}
