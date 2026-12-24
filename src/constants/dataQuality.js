// 資料品質的判斷：沒有資料（null、-999）與「時間不可信」（specs/cloud-api.md）
// - 數值欄位沒有資料時是 null（v3 起遮罩標示無效、v4 起旗標無效）或 -999（舊的沒有資料），一律當成沒有資料，不能當 0。
// - time_untrusted：true＝韌體標記這筆時間不可信（例如 RTC 未校時）、false＝可信、null／沒有這欄＝舊版韌體沒有回報。
//   只有 true 要標示；null、false 都不標。

// DB 數值欄位沒有資料時存 -999（specs/db-schema.md）
export const MISSING_VALUE = -999

// 機台卡片的數值沒有資料時顯示的文字
export const NO_DATA_TEXT = '無資料'

export const TIME_UNTRUSTED_LABEL = '時間不可信'
export const TIME_UNTRUSTED_TITLE = '機台回報這筆資料採樣時的時間不可信（例如時鐘未校正），資料時間可能不正確'

// 壓力欄位（distance_pressure）的名稱與說明：不能寫成水位、水深或測距，API 分不出儀器有沒有設定校正參數。
// 說明要直接看得到，不能只放在 title（手機沒有滑鼠停留）
export const PRESSURE_NAME = '壓力式讀值'
export const PRESSURE_NOTE = '沒有設定校正參數時不是水位'
export const PRESSURE_HINT = `${PRESSURE_NAME}：${PRESSURE_NOTE}`

/** 轉成數字；null、undefined、空字串、非數字、-999 都回傳 null */
export function validNumber(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  if (Number.isNaN(n) || n === MISSING_VALUE) return null
  return n
}

/** 有壓力讀值才需要顯示 PRESSURE_HINT */
export function hasPressure(rows) {
  return rows.some(row => validNumber(row.distance_pressure) != null)
}

/** 只有 time_untrusted 嚴格等於 true 才算時間不可信（null、false、沒有這欄都不算） */
export function isTimeUntrusted(row) {
  return row?.time_untrusted === true
}

/**
 * 圖表用：把一條序列的 x（API 時間）、y、時間不可信旗標整理成 ECharts 的點。
 * - points：[時間毫秒, 數值]，依時間排序；x 不能解析或 y 沒有資料（null、NaN）的點不放（不畫成 0）。
 * - untrustedPoints：points 裡旗標為 true 的點（另外畫空心點標示）。
 * parseTime：API 時間字串 → Date（傳入 TaiwanTime.js 的 parseApiTime）。
 */
export function seriesPoints(xs, ys, flags, parseTime) {
  const points = []
  const untrustedPoints = []
  if (!xs || !ys) return { points, untrustedPoints }
  for (let i = 0; i < xs.length; i++) {
    const rx = xs[i]
    const ry = ys[i]
    if (rx == null || ry == null || Number.isNaN(Number(ry))) continue
    const t = parseTime(rx).getTime()
    if (Number.isNaN(t)) continue
    const point = [t, Number(ry)]
    points.push(point)
    if (flags?.[i] === true) untrustedPoints.push(point)
  }
  points.sort((a, b) => a[0] - b[0])
  untrustedPoints.sort((a, b) => a[0] - b[0])
  return { points, untrustedPoints }
}
