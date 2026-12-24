// 歷史圖表的計算：把 API 的列整理成每張圖的點、斷線區間、X 範圍（純計算，畫圖在 components/HistoryCharts.vue）
import { parseApiTime } from '../assets/TaiwanTime.js'
import { isTimeUntrusted, PRESSURE_NAME, seriesPoints, validNumber } from '../constants/dataQuality.js'
import { errorFlags } from '../constants/errorCodes.js'
import { planeToVertical } from './format.js'

/** 相鄰兩筆資料超過 30 分鐘視為斷線 */
export const GAP_THRESHOLD_MS = 30 * 60 * 1000

/** 上傳時差（秒）：伺服器寫入時間 − 資料時間（資料時間捨去到整分） */
export function uploadDelaySec(row) {
  const dataTime = parseApiTime(row.data_time)
  dataTime.setSeconds(0, 0)
  return (parseApiTime(row.created).getTime() - dataTime.getTime()) / 1000
}

const field = name => row => validNumber(row[name])

// 每張圖的設定；value(列) 取出數值，沒有資料時是 null。yAxis：1 左軸、2 右軸
export const CHART_DEFS = [
  {
    id: 'base', title: '電壓／溫度', yTitles: ['電壓 (V)', '溫度 (攝氏)'],
    series: [
      { name: '電壓 (V)', value: field('voltage') },
      { name: '溫度 (攝氏)', value: field('temperature'), yAxis: 2 },
    ],
  },
  {
    id: 'range', title: '測距／上傳時差', yTitles: ['距離 (mm)', '時間差 (秒)'],
    series: [
      { name: `${PRESSURE_NAME} (mm)`, value: field('distance_pressure') },
      { name: '超聲波 (mm)', value: field('distance_sound') },
      { name: '雷達波 (mm)', value: field('distance_radar') },
      { name: '時間差 (秒)', value: uploadDelaySec, yAxis: 2, type: 'scatter', color: 'red' },
    ],
  },
  {
    id: 'speed', title: '流速', yTitles: ['雷達波測速 (mm/s)'],
    series: [
      { name: '雷達波測速 (mm/s)', value: field('speed_radar'), color: '#9467bd' },
    ],
  },
  {
    id: 'turbidity', title: '濁度', yTitles: ['濁度 (NTU)', '濁度 (mg/L)'],
    series: [
      { name: '濁度 (NTU)', value: field('turbidity_ntu'), color: '#e377c2' },
      { name: '濁度 (mg/L)', value: field('turbidity_mg_l'), yAxis: 2, color: '#17becf' },
    ],
  },
  {
    id: 'gyro', title: '三軸感測器', wide: true, yTitles: ['加速度 (g)', '夾角 (度)'],
    series: [
      { name: 'X (g)', value: field('acceleration_x') },
      { name: 'Y (g)', value: field('acceleration_y') },
      { name: 'Z (g)', value: field('acceleration_z') },
      { name: '平面與垂直線夾角 (度)', value: row => planeToVertical(row.roll, row.pitch), yAxis: 2 },
    ],
  },
]

/** 排序過的時間 → 相鄰超過 GAP_THRESHOLD_MS 的區間 [開始, 結束] */
function gapsOf(times) {
  const gaps = []
  for (let i = 1; i < times.length; i++) {
    if (times[i] - times[i - 1] > GAP_THRESHOLD_MS) gaps.push([times[i - 1], times[i]])
  }
  return gaps
}

/** 相鄰兩點超過 GAP_THRESHOLD_MS 時插入空值，讓折線在斷線處斷開 */
function breakAtGaps(points) {
  return points.flatMap((point, i) =>
    i > 0 && point[0] - points[i - 1][0] > GAP_THRESHOLD_MS ? [[points[i - 1][0] + 1, null], point] : [point])
}

function chartOf(def, rows) {
  const xs = rows.map(row => row.data_time)
  const flags = rows.map(isTimeUntrusted)
  const series = def.series.map(({ value, ...rest }) => {
    const { points, untrustedPoints } = seriesPoints(xs, rows.map(value), flags, parseApiTime)
    return { yAxis: 1, type: 'line', ...rest, points, linePoints: breakAtGaps(points), untrustedPoints }
  })
  const times = [...new Set(series.flatMap(s => s.points.map(point => point[0])))].sort((a, b) => a - b)
  return { ...def, series, times, gaps: gapsOf(times) }
}

/** 錯誤碼時間軸：一筆紀錄有幾個錯誤項目就幾點；bits 是出現過的項目，依 order 排序（一項一列） */
function errorsOf(errorRows) {
  const points = errorRows.flatMap(row => {
    const time = parseApiTime(row.data_time).getTime()
    return Number.isNaN(time) ? [] : errorFlags(row).map(flag => ({ time, flag }))
  }).sort((a, b) => a.time - b.time)
  const byKey = new Map(points.map(({ flag }) => [flag.key, flag]))
  return { points, bits: [...byKey.values()].sort((a, b) => a.order - b.order) }
}

/** 所有圖共用同一段 X 範圍（全部點的聯集），連動縮放才會對齊；完全沒有點時是 null */
function extentOf(sortedTimeLists) {
  let min = Infinity
  let max = -Infinity
  for (const times of sortedTimeLists) {
    if (!times.length) continue
    min = Math.min(min, times[0])
    max = Math.max(max, times[times.length - 1])
  }
  if (min > max) return null
  return min === max ? [min - 3600000, max + 3600000] : [min, max]
}

/** rows：/api/data 的列；errorRows：/api/device_warning 的列。錯誤碼圖無法自己判斷斷線，用電壓圖的區間 */
export function buildHistoryModel(rows, errorRows) {
  const charts = CHART_DEFS.map(def => chartOf(def, rows))
  const errors = errorsOf(errorRows)
  return {
    charts,
    errors: { ...errors, gaps: charts[0].gaps },
    extent: extentOf([...charts.map(chart => chart.times), errors.points.map(point => point.time)]),
  }
}
