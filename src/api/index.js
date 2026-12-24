// 所有 API 呼叫（介面見 meta repo specs/cloud-api.md）。回應的格式不對時丟出錯誤，不能當成「沒有資料」。
import { taiwanDayRange } from '../assets/TaiwanTime.js'
import { fetchJson } from './fetchJson.js'

/** 歷史資料可能很大（最多 10 萬筆），等久一點 */
const HISTORY_TIMEOUT_MS = 120 * 1000

async function fetchList(path, fetchImpl, timeoutMs) {
  const json = await fetchJson(path, fetchImpl, timeoutMs)
  if (!Array.isArray(json)) throw new Error('伺服器回應的格式不正確')
  return json
}

export const getDeviceInfo = fetchImpl => fetchList('/api/device_info', fetchImpl)
export const getLast3Data = fetchImpl => fetchList('/api/last3data', fetchImpl)
export const getWarningsInOneHour = fetchImpl => fetchList('/api/device_waring_in_onehour', fetchImpl)

/**
 * 歷史資料，新的在前。start、end 是台灣日期 YYYY-MM-DD（含頭尾兩天）。
 * 查詢失敗時 API 回 HTTP 200 加 { result: 'fail', data: 訊息 }，這裡轉成錯誤。
 */
export async function getHistory({ device, start, end, maxNum }, fetchImpl, timeoutMs = HISTORY_TIMEOUT_MS, signal) {
  const range = taiwanDayRange(start, end)
  const json = await fetchJson('/api/data?machine_id=' + encodeURIComponent(device) + '&maxLimit=' + maxNum
    + '&startDate=' + encodeURIComponent(range.start) + '&endDate=' + encodeURIComponent(range.end) + '&reverse=true',
  fetchImpl, timeoutMs, signal)
  if (json?.result !== 'success') {
    throw new Error(typeof json?.data === 'string' && json.data ? json.data : '伺服器沒有回傳成功')
  }
  if (!Array.isArray(json.data?.data)) throw new Error('伺服器回應的格式不正確')
  return json.data.data
}

/** 單台的錯誤碼紀錄，最多 2000 筆、沒有排序 */
export function getWarningHistory({ device, start, end }, fetchImpl) {
  const range = taiwanDayRange(start, end)
  return fetchList('/api/device_warning/' + encodeURIComponent(device) + '?start_time=' + encodeURIComponent(range.start)
    + '&end_time=' + encodeURIComponent(range.end), fetchImpl, HISTORY_TIMEOUT_MS)
}
