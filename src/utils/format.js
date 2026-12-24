// 表格、圖表、CSV 共用的數值換算
import { validNumber } from '../constants/dataQuality.js'

/** 表格用：沒有資料（null、-999）顯示 '-'；digits 有給時固定小數位數 */
export function formatNumber(value, digits) {
  const n = validNumber(value)
  if (n == null) return '-'
  return digits == null ? String(n) : n.toFixed(digits)
}

/**
 * 儀器平面與垂直線的夾角（度，兩位小數）；roll、pitch 的單位是度，任一個沒有資料（null、-999）時回傳 null。
 * 先算法線與垂直線的夾角 α（平面的傾斜角），平面本身與垂直線的夾角是 90 − α。
 */
export function planeToVertical(rollDeg, pitchDeg) {
  const roll = validNumber(rollDeg)
  const pitch = validNumber(pitchDeg)
  if (roll == null || pitch == null) return null
  const cosAlpha = Math.cos(pitch * (Math.PI / 180)) * Math.cos(roll * (Math.PI / 180))
  const alphaDeg = Math.acos(cosAlpha) * (180 / Math.PI)
  return Number((90 - alphaDeg).toFixed(2))
}
