// 低電壓警示（BACKLOG B-17）：用 device_info 的最新電壓判斷電池快用完的機台。
// 舊韌體沒有 BatteryLow 位元，所以在網頁用電壓值判斷；門檻只在這裡設定。
//
// 侷限：複合式的電壓讀值還沒有校正，每台可能有固定偏差。預設 9.2 V 是依一台舊韌體機台
// 兩次都在讀到約 8.88 V 後停止上傳訂的，不代表其他機台也在同一個讀值用完；
// 有更多實際資料後再調整，或用 LOW_VOLTAGE_BY_DEVICE 個別設定。
import { validNumber } from './dataQuality.js'

/** 預設門檻（V）：最新電壓「低於」這個值就警示 */
export const LOW_VOLTAGE_DEFAULT = 9.2

/** 依機台覆寫門檻（V），沒列的用預設值。例如 { 'MA-0012': 9.5 } */
export const LOW_VOLTAGE_BY_DEVICE = {}

// 低於這個值（單顆 2 V 以下）的 3 串鋰電池不可能讓機台正常上傳，
// 例如 0：當成讀值異常或沒有接電池，不當成低電壓
export const MIN_PLAUSIBLE_VOLTAGE = 6

export function lowVoltageThreshold(device, overrides = LOW_VOLTAGE_BY_DEVICE) {
  return Object.hasOwn(overrides, device) ? overrides[device] : LOW_VOLTAGE_DEFAULT
}

/** 有讀值但低得不合理（例如 0）；沒有資料（null、-999）不算，回傳 false */
export function isImplausibleVoltage(value) {
  const voltage = validNumber(value)
  return voltage != null && voltage < MIN_PLAUSIBLE_VOLTAGE
}

/**
 * 電池快用完的警示；不用警示（電壓正常、沒有資料、讀值不合理）時回傳 null。
 * connection：HomePage 的 connectionStatus() 結果 { key, ago }；ago 是空字串表示不知道最新連線時間。
 * 回傳 { stopped, voltage, threshold, title, detail }；stopped＝最後一次回報就偏低，而且已經太久沒連線。
 */
export function lowBatteryAlert(device, value, connection, overrides) {
  const voltage = validNumber(value)
  if (voltage == null || isImplausibleVoltage(voltage)) return null
  const threshold = lowVoltageThreshold(device, overrides)
  if (voltage >= threshold) return null
  const alert = { stopped: connection.key === 'offline', voltage, threshold }
  if (alert.stopped) {
    return { ...alert, title: '電池可能已用完', detail: `最後一次回報 ${voltage} V，之後停止上傳（${connection.ago}）` }
  }
  const detail = !connection.ago ? `最新電壓 ${voltage} V`
    : connection.key === 'stale' ? `最新電壓 ${voltage} V，稍久沒連線（${connection.ago}）`
    : `最新電壓 ${voltage} V，仍在上傳（${connection.ago}）`
  return { ...alert, title: '電池快用完', detail }
}
