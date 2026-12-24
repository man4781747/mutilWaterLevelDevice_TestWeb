// 設備總覽的資料整理：把三個 API 的回應合成以機台編號為鍵的物件（純計算，畫面在 HomePage、DeviceCard）
import { parseApiTime } from '../assets/TaiwanTime.js'
import { errorFlags, mergeFlags } from '../constants/errorCodes.js'
import { connectionStatus, STATUS_FILTER_OPTIONS } from '../constants/connection.js'
import { lowBatteryAlert } from '../constants/battery.js'
import { errorChoiceName, matchesErrorChoices } from './errorFilter.js'

/** /api/device_info → { 機台: 一筆 } */
export function infoByDevice(rows) {
  return Object.fromEntries(rows.map(row => [row.device, row]))
}

/** /api/last3data（所有機台混在一起、沒有排序）→ { 機台: 新的在前 } */
export function last3ByDevice(rows) {
  const result = {}
  for (const row of rows) (result[row.device] ??= []).push(row)
  for (const list of Object.values(result)) {
    list.sort((a, b) => parseApiTime(b.data_time) - parseApiTime(a.data_time))
  }
  return result
}

/**
 * /api/device_waring_in_onehour → { 機台: 錯誤項目 }。
 * 同一台一小時內同時有舊布局與 v3 的列時，API 回兩個元素（specs/cloud-api.md），合併顯示。
 * 沒有列的機台不在結果裡：可能沒有錯誤，也可能這一小時沒有上傳（見 recentUploads()）。
 */
export function warningsByDevice(rows) {
  const lists = {}
  for (const row of rows) (lists[row.device] ??= []).push(errorFlags(row))
  return Object.fromEntries(Object.entries(lists).map(([device, flagLists]) => [device, mergeFlags(flagLists)]))
}

/** 多久以內有上傳才能確定沒有錯誤：錯誤 API 涵蓋 1 小時，兩個 API 讀取的時間有先後，留 5 分鐘餘裕 */
export const RECENT_UPLOAD_MS = 55 * 60 * 1000

/**
 * 最近有上傳的機台編號。錯誤 API 不列出沒有錯誤的機台，所以「不在結果裡」要搭配這份清單才能判斷是沒有錯誤還是不知道。
 * at：讀取錯誤資料時的伺服器時間。時間在未來、不能解析、沒有韌體版本的都不算。
 */
export function recentUploads(info, at) {
  return Object.keys(info).filter(device => {
    if (!info[device].firmware_version) return false
    const age = at - parseApiTime(info[device].updated_at).getTime()
    return age > -1000 && age <= RECENT_UPLOAD_MS // Date 標頭只到秒，剛上傳的會差不到 1 秒
  })
}

/** 1 小時內錯誤的狀態：'any' 有錯誤、'none' 確定沒有、'unknown' 沒有上傳或無法確認 */
function errorStatusOf(warnings, uploadedRecently) {
  if (warnings) return warnings.length ? 'any' : 'unknown'
  return uploadedRecently ? 'none' : 'unknown'
}

/**
 * 總覽的機台清單，依編號排序：有機台資訊，或近一小時有警告紀錄的機台。
 * 每個元素是一張卡片要的全部資料：{ device, info, last3, warnings, errorStatus, status, lowBattery }。
 * recent：讀取錯誤資料時最近有上傳的機台（recentUploads()）
 */
export function buildDevices({ info, last3, warnings, recent = [] }, now) {
  const names = [...new Set([...Object.keys(info), ...Object.keys(warnings)])]
  return names.sort((a, b) => a.localeCompare(b)).map(device => {
    const status = connectionStatus(info[device], now)
    return {
      device,
      info: info[device],
      last3: last3[device] ?? [],
      warnings: warnings[device],
      errorStatus: errorStatusOf(warnings[device], recent.includes(device)),
      status,
      lowBattery: lowBatteryAlert(device, info[device]?.voltage, status),
    }
  })
}

/** 各連線狀態的機台數（過濾按鈕上的數字） */
export function countStatus(devices) {
  const counts = { online: 0, stale: 0, offline: 0 }
  for (const { status } of devices) counts[status.key]++
  return counts
}

/**
 * 目前有作用的過濾條件 [{ label, test }]，要全部成立才顯示。
 * filter：text（名稱或韌體版本包含這段文字）、status（各連線狀態的開關）、onlyLowBattery、
 * errors（選到的錯誤選項，見 errorFilter.js；空陣列＝不過濾）。
 */
function filterConditions({ text, status, onlyLowBattery, errors = [] }) {
  const conditions = []
  if (text) {
    conditions.push({ label: `名稱或版本包含「${text}」`, test: item => `${item.device}(${item.info?.firmware_version ?? ''})`.includes(text) })
  }
  const shown = STATUS_FILTER_OPTIONS.filter(option => status[option.key])
  if (shown.length < STATUS_FILTER_OPTIONS.length) {
    conditions.push({ label: shown.length ? `連線狀態是${shown.map(option => option.label).join('或')}` : '連線狀態全部關閉', test: item => status[item.status.key] })
  }
  if (onlyLowBattery) conditions.push({ label: '電池快用完', test: item => !!item.lowBattery })
  if (errors.length) {
    conditions.push({ label: `1 小時內錯誤選${errors.map(id => `「${errorChoiceName(id)}」`).join('或')}`, test: item => matchesErrorChoices(item, errors) })
  }
  return conditions
}

export function filterDevices(devices, filter) {
  const conditions = filterConditions(filter)
  return devices.filter(item => conditions.every(({ test }) => test(item)))
}

/** 每個有作用的條件單獨符合幾台 [{ label, count }]；過濾後沒有機台時用來說明是哪個條件造成的 */
export function explainFilter(devices, filter) {
  return filterConditions(filter).map(({ label, test }) => ({ label, count: devices.filter(test).length }))
}
