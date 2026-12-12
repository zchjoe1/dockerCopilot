import React from 'react'
import { useSettings, useProgress } from './data'
import apiClient from '../api/client'
import { ConfirmDialog } from './Confirm'

// 设置页：照 v3-settings.html。checkOnly / checkCron / checkCronOthers / cleanOldImage；secretKey 只读。
export function SettingsPage() {
  const { data, refetch } = useSettings()
  const [form, setForm] = React.useState(null)
  const [confirm, setConfirm] = React.useState(null)
  const [msg, setMsg] = React.useState('')

  React.useEffect(() => { if (data && !form) setForm({ ...data }) }, [data, form])
  const f = form || data || {}
  const set = (k, v) => setForm((cur) => ({ ...(cur || f), [k]: v }))

  const save = () => setConfirm({
    title: '保存并应用设置？',
    message: '检测周期变更会立即重挂定时任务；清理规则在下一轮更新生效。',
    confirmText: '确认保存', danger: false,
    run: async () => {
      try {
        const r = await apiClient.put('/api/settings', {
          checkOnly: f.checkOnly || '', checkCron: f.checkCron || '',
          checkCronOthers: f.checkCronOthers || '', cleanOldImage: !!f.cleanOldImage,
        })
        const code = r.data?.code
        setMsg(code === 200 ? '设置已保存并生效' : (r.data?.msg || '保存失败'))
        if (code === 200) { setForm(null); refetch() }
      } catch (e) { setMsg(`保存失败：${e.message}`) }
    },
  })

  return (
    <>
      <div className="top"><h1>设置</h1><span className="sp" />
        <button className="btn" onClick={() => { setForm(null); setMsg('') }}>放弃更改</button>
        <button className="btn green" id="save" onClick={save}>保存设置</button>
      </div>
      {msg ? <div className="card"><div className="cb" style={{ padding: 8, fontSize: 12, color: 'var(--muted)' }}>{msg}</div></div> : null}
      <div className="set-grid">
        <div className="card"><div className="ch"><span className="t">更新检测</span><span className="d">决定多久检查一次镜像新摘要</span></div>
          <div className="cb">
            <div className="frow"><div className="k">优先检测名单<small>checkOnly：名单内走快档，其余走慢档</small></div><div className="v"><input className="inp" value={f.checkOnly || ''} onChange={(e) => set('checkOnly', e.target.value)} aria-label="优先检测名单" /></div></div>
            <div className="frow"><div className="k">快档周期<small>checkCron：5 段 cron 表达式</small></div><div className="v"><input className="inp mono-inp" value={f.checkCron || ''} onChange={(e) => set('checkCron', e.target.value)} aria-label="快档周期" /><div className="eff">✓ 生效值：{f.effectiveCron || '—'}</div></div></div>
            <div className="frow"><div className="k">慢档周期<small>checkCronOthers：可填 off 关闭</small></div><div className="v"><input className="inp mono-inp" value={f.checkCronOthers || ''} onChange={(e) => set('checkCronOthers', e.target.value)} aria-label="慢档周期" /><div className="eff">✓ 生效值：{f.effectiveOthersCron || '—'}</div></div></div>
          </div>
        </div>
        <div className="card"><div className="ch"><span className="t">清理与名单</span><span className="d">影响更新后的自动清理行为</span></div>
          <div className="cb">
            <div className="frow"><div className="k">清理旧镜像<small>cleanOldImage：更新后删除旧镜像</small></div><div className="v"><label className="rowline"><input type="checkbox" checked={!!f.cleanOldImage} onChange={(e) => set('cleanOldImage', e.target.checked)} aria-label="清理旧镜像" /> 开启</label></div></div>
            <div className="frow"><div className="k">设置文件<small>settingsFile：落盘位置</small></div><div className="v"><span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{f.settingsFile || '/data/settings.json'}</span></div></div>
          </div>
        </div>
        <div className="card"><div className="ch"><span className="t">访问密钥</span><span className="d">不显示明文，本页只读</span></div>
          <div className="cb"><div className="frow"><div className="k">secretKey<small>登录口令，仅环境变量/设置文件</small></div><div className="v"><span className="inp masked">••••••••</span><span style={{ fontSize: 11, color: 'var(--muted)' }}>仅在登录 / 环境变量修改，本页只读</span></div></div></div>
        </div>
      </div>
      <div className="tblfoot"><span>周期变更由 PUT /api/settings 动态重挂定时任务，无需重启容器；cron 无效会当场报错</span></div>
      <ConfirmDialog title={confirm?.title} message={confirm?.message} confirmText={confirm?.confirmText} danger={confirm?.danger}
        onCancel={() => setConfirm(null)} onConfirm={() => { confirm?.run?.(); setConfirm(null) }} />
    </>
  )
}
