// 電壓與訊號分級：4 級，數值 ≥ 門檻即屬於該級（由好到壞依序比對）。
// 等級名稱預設用 SIGNAL_LEVELS 的 label，項目有 labels 時改用自己的。
import { validNumber } from './dataQuality.js'
import { isImplausibleVoltage } from './battery.js'

export const SIGNAL_LEVELS = [
  { label: '極佳', color: '#198754' },
  { label: '良好', color: '#5cb85c' },
  { label: '普通', color: '#fd7e14' },
  { label: '差',   color: '#dc3545' },
]

// field：device_info 的欄位名稱。電壓門檻以 3 串鋰電池、單顆 3.9／3.6／3.3 V 換算；訊號門檻為 LTE 常用參考值
export const STAT_TYPES = [
  { field: 'voltage', name: '電壓', icon: 'fa-car-battery', unit: 'V', digits: 2, thresholds: [11.7, 10.8, 9.9],
    labels: ['充足', '良好', '偏低', '過低'],
    fullName: '3 串鋰電池', description: '電池電壓。滿電 12.6 V、標稱 11.1 V（單顆 4.2／3.7 V），單顆約 3.0 V（9.0 V）為放電截止。' },
  { field: 'RSRP',  name: 'RSRP',  icon: 'fa-signal', unit: 'dBm', thresholds: [-80, -90, -100],
    fullName: '參考訊號接收功率', description: '收到的基地台訊號有多強，越接近 0 越強。' },
  { field: 'RSRQ',  name: 'RSRQ',  icon: 'fa-signal', unit: 'dB',  thresholds: [-10, -15, -20],
    fullName: '參考訊號接收品質', description: '訊號品質，會受干擾和基地台忙碌程度影響，越接近 0 越好。' },
  { field: 'RSSI',  name: 'RSSI',  icon: 'fa-signal', unit: 'dBm', thresholds: [-65, -75, -85],
    fullName: '接收訊號強度', description: '整個頻寬收到的總功率，包含雜訊與干擾，越接近 0 越強。' },
  { field: 'RSSNR', name: 'RSSNR', icon: 'fa-signal', unit: 'dB',  thresholds: [20, 13, 0],
    fullName: '訊號雜訊比', description: '訊號比雜訊強多少，數值越大越好。' },
]

/** 依門檻回傳 { label, color }；沒有數值（含 -999）時回傳 null */
export function signalLevel(stat, value) {
  const n = validNumber(value)
  if (n == null) return null
  // 0 之類不合理的電壓不分級，避免看起來像低電壓
  if (stat.field === 'voltage' && isImplausibleVoltage(n)) return { label: '讀值異常', color: '#6c757d' }
  let index = stat.thresholds.findIndex(threshold => n >= threshold)
  if (index === -1) index = SIGNAL_LEVELS.length - 1
  return { label: stat.labels?.[index] ?? SIGNAL_LEVELS[index].label, color: SIGNAL_LEVELS[index].color }
}

/** 各分級的數值區間文字（說明框用），例如 極佳 ≥ -80、良好 -90 ～ -80、差 < -100 */
export function signalRanges(stat) {
  const t = stat.thresholds
  return SIGNAL_LEVELS.map((level, i) => ({
    label: stat.labels?.[i] ?? level.label,
    color: level.color,
    text: i === 0 ? `≥ ${t[0]}` : i < t.length ? `${t[i]} ～ ${t[i - 1]}` : `< ${t[t.length - 1]}`,
  }))
}
