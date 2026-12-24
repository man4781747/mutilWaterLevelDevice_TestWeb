// 歷史查詢的資料整理：筆數上限提示與 CSV（純計算）
import { formatTaiwanDateTime } from '../assets/TaiwanTime.js'
import { validNumber } from '../constants/dataQuality.js'
import { planeToVertical } from './format.js'

/** 筆數選「全部」時送的值；API 最多回 API_MAX_ROWS 筆（specs/cloud-api.md） */
export const ALL_ROWS = 99999999
export const API_MAX_ROWS = 100000

/** 警告歷史 API 最多回這麼多筆，而且不保證是最新的 */
export const WARNING_MAX_ROWS = 2000

/** 回傳筆數達到上限時的提示（API 回的是最新的 N 筆）；沒達到時是空字串 */
export function historyLimitNotice(count, maxLimit) {
  const limit = Math.min(maxLimit, API_MAX_ROWS)
  if (count < limit) return ''
  return `已達上限 ${limit} 筆，只顯示最新的 ${limit} 筆，請縮小日期範圍`
}

export function warningLimitNotice(count) {
  if (count < WARNING_MAX_ROWS) return ''
  return `錯誤碼紀錄已達上限 ${WARNING_MAX_ROWS} 筆，圖上可能不完整，請縮小日期範圍`
}

const number = field => row => validNumber(row[field])

const CSV_COLUMNS = [
  ['device', row => row.device],
  ['data_time (UTC+8)', row => formatTaiwanDateTime(row.data_time)],
  ['time_untrusted', row => row.time_untrusted],
  ['voltage (V)', number('voltage')],
  ['temperature (degC)', number('temperature')],
  ['acceleration_x (g)', number('acceleration_x')],
  ['acceleration_y (g)', number('acceleration_y')],
  ['acceleration_z (g)', number('acceleration_z')],
  ['roll (deg)', number('roll')],
  ['pitch (deg)', number('pitch')],
  ['plane_to_vertical (deg)', row => planeToVertical(row.roll, row.pitch)],
  ['distance_pressure (mm)', number('distance_pressure')],
  ['distance_sound (mm)', number('distance_sound')],
  ['distance_radar (mm)', number('distance_radar')],
  ['speed_radar (mm/s)', number('speed_radar')],
  ['turbidity_ntu (NTU)', number('turbidity_ntu')],
  ['turbidity_mg_l (mg/L)', number('turbidity_mg_l')],
  ['created (UTC+8)', row => formatTaiwanDateTime(row.created)],
]

/** 沒有資料留空白；文字開頭是公式字元時前面加單引號，避免試算表當公式執行（數值與單獨的「-」不加） */
function csvCell(value) {
  if (value == null) return ''
  if (typeof value === 'number') return String(value)
  const text = value !== '-' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

/** 歷史資料 → CSV；列的順序與表格相同，數值是 API 的原值（不四捨五入），null 與 -999 留空白；開頭的 BOM 讓 Excel 認得 UTF-8 */
export function buildCsv(rows) {
  const lines = [CSV_COLUMNS.map(([title]) => title), ...rows.map(row => CSV_COLUMNS.map(([, value]) => csvCell(value(row))))]
  return '\uFEFF' + lines.map(cells => cells.join(',') + '\r\n').join('')
}
