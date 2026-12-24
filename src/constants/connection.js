// 機台的連線狀態：依最新連線時間（device_info.updated_at）距今多久判斷，總覽的過濾、卡片顏色、低電壓警示共用。
import { parseApiTime } from '../assets/TaiwanTime.js'

/** 超過 30 分鐘沒連線為灰色卡片，超過 3 小時為深色卡片（可能已斷線） */
export const STALE_THRESHOLD_MS = 30 * 60 * 1000
export const OFFLINE_THRESHOLD_MS = 3 * 60 * 60 * 1000

/** 總覽的快速過濾開關；key 對應 connectionStatus() 的 key，color 是 Bootstrap 顏色名稱 */
export const STATUS_FILTER_OPTIONS = [
  { key: 'online',  label: '連線中',     color: 'success' },
  { key: 'stale',   label: '稍久沒連線', color: 'secondary' },
  { key: 'offline', label: '可能已斷線', color: 'danger' },
]

/** 毫秒轉成「幾分鐘前／幾小時前／幾天前」 */
export function formatAgo(elapsedMs) {
  const minutes = Math.floor(elapsedMs / 60000)
  if (minutes < 60) return `${Math.max(minutes, 0)} 分鐘前`
  if (minutes < 1440) return `${Math.floor(minutes / 60)} 小時前`
  return `${Math.floor(minutes / 1440)} 天前`
}

/**
 * base：/api/device_info 的一筆；沒有這筆或時間無法解析時當成 online、label 與 ago 是空字串（不知道最新連線時間）。
 * now：現在的毫秒數，由頁面每分鐘更新，不用重新整理也會變色。
 */
export function connectionStatus(base, now) {
  const updated = base ? parseApiTime(base.updated_at).getTime() : NaN
  if (Number.isNaN(updated)) return { key: 'online', label: '', ago: '' }
  const elapsed = now - updated
  const ago = formatAgo(elapsed)
  if (elapsed > OFFLINE_THRESHOLD_MS) return { key: 'offline', label: '可能已斷線', ago }
  if (elapsed > STALE_THRESHOLD_MS) return { key: 'stale', label: '稍久沒連線', ago }
  return { key: 'online', label: '', ago }
}
