// 設備總覽的資料整理：把三個 API 的回應合成以機台編號為鍵的物件（純計算，畫面在 HomePage、DeviceCard）
import { parseApiTime } from '../assets/TaiwanTime.js'
import { errorFlags, mergeFlags } from '../constants/errorCodes.js'
import { connectionStatus } from '../constants/connection.js'
import { lowBatteryAlert } from '../constants/battery.js'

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
 * 沒有列的機台不在結果裡（這一小時沒有任何紀錄，不等於沒有錯誤）。
 */
export function warningsByDevice(rows) {
  const lists = {}
  for (const row of rows) (lists[row.device] ??= []).push(errorFlags(row))
  return Object.fromEntries(Object.entries(lists).map(([device, flagLists]) => [device, mergeFlags(flagLists)]))
}

/**
 * 總覽的機台清單，依編號排序：有機台資訊，或近一小時有警告紀錄的機台。
 * 每個元素是一張卡片要的全部資料：{ device, info, last3, warnings, status, lowBattery }
 */
export function buildDevices({ info, last3, warnings }, now) {
  const names = [...new Set([...Object.keys(info), ...Object.keys(warnings)])]
  return names.sort((a, b) => a.localeCompare(b)).map(device => {
    const status = connectionStatus(info[device], now)
    return {
      device,
      info: info[device],
      last3: last3[device] ?? [],
      warnings: warnings[device],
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

/** 過濾：名稱或韌體版本包含 text、連線狀態的開關有開；onlyLowBattery 時只留電池快用完的 */
export function filterDevices(devices, { text, status, onlyLowBattery }) {
  return devices.filter(item => {
    if (!`${item.device}(${item.info?.firmware_version ?? ''})`.includes(text)) return false
    if (onlyLowBattery && !item.lowBattery) return false
    return status[item.status.key]
  })
}
