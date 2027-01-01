import { apiGet, apiPutJson } from './client'

export interface SettingsView {
  checkOnly: string
  checkCron: string
  checkCronOthers: string
  cleanOldImage: boolean
  effectiveOnly: string
  effectiveCron: string
  effectiveOthersCron: string
  settingsFile: string
}

export interface SettingsUpdatePayload {
  checkOnly: string
  checkCron: string
  checkCronOthers: string
  cleanOldImage: boolean
}

export async function getSettings(signal?: AbortSignal): Promise<SettingsView> {
  return apiGet<SettingsView>('/api/settings', signal)
}

export async function saveSettings(payload: SettingsUpdatePayload): Promise<SettingsView> {
  return apiPutJson<SettingsView>('/api/settings', payload)
}
