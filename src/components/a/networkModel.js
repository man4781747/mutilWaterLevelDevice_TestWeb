// 站網對照的資料模型（純函式）：每項量測一張圖，本機與勾選的對照機台疊在同一條時間軸；本機診斷只畫本機。
// 數值、斷線、時間不可信的點都直接取 utils/chartModel.js 的結果，和 classic 版面相同，這裡不重算。

import { PRESSURE_NAME, PRESSURE_NOTE } from '../../constants/dataQuality.js'

/** 對照機台最多幾台：每台要多一個請求 */
export const MAX_PEERS = 3
/** 對照機台一次最多查這麼多筆 */
export const PEER_MAX_ROWS = 2000

const OWN_COLOR = '#0b5d78'
/** 對照機台依勾選順序取色 */
const PEER_COLORS = ['#c2412b', '#6a4c93', '#b9800f']
/** 第幾台的顏色，0 是本機；線條與圖例都用這個 */
export const stationColor = index => index === 0 ? OWN_COLOR : PEER_COLORS[index - 1]

/** 疊圖的量測；chart、series 對應 chartModel.js 的 CHART_DEFS */
export const OVERLAY_METRICS = [
  { id: 'radar', title: '雷達波測距', unit: 'mm', chart: 'range', series: '雷達波 (mm)' },
  { id: 'sound', title: '超聲波測距', unit: 'mm', chart: 'range', series: '超聲波 (mm)' },
  { id: 'pressure', title: '壓力式', unit: 'mm', chart: 'range', series: `${PRESSURE_NAME} (mm)`, note: PRESSURE_NOTE },
  { id: 'speed', title: '雷達波測速', unit: 'mm/s', chart: 'speed', series: '雷達波測速 (mm/s)' },
  { id: 'ntu', title: '濁度', unit: 'NTU', chart: 'turbidity', series: '濁度 (NTU)' },
  { id: 'mgl', title: '濁度', unit: 'mg/L', chart: 'turbidity', series: '濁度 (mg/L)' },
  { id: 'voltage', title: '電壓', unit: 'V', chart: 'base', series: '電壓 (V)' },
  { id: 'temperature', title: '溫度', unit: '攝氏', chart: 'base', series: '溫度 (攝氏)' },
]
/** 本機診斷（只畫本機） */
export const DIAG_METRICS = [
  { id: 'gyro', title: '三軸感測器', chart: 'gyro', colors: ['#1d2a35', '#0b5d78', '#b9800f', '#c2412b'] },
  { id: 'delay', title: '上傳時間差（秒）', chart: 'range', series: ['時間差 (秒)'], colors: ['#c2412b'] },
]

const chartOf = (model, id) => model.charts.find(chart => chart.id === id)

/**
 * stations：[{ id, model, ready }]，第一台是本機；model 是 buildHistoryModel() 的結果，ready 是查完而且沒有失敗。
 * 整張都沒有資料的圖不畫，名稱放進 empty；有圖但某台沒有資料時，機台放進該圖的 missing（還沒查完、查詢失敗的不算沒有資料）。
 */
export function buildNetworkModel(stations) {
  const colored = stations.map((station, i) => ({ ...station, own: i === 0, color: stationColor(i) }))
  const extents = colored.map(({ model }) => model.extent).filter(Boolean)
  const extent = extents.length ? [Math.min(...extents.map(e => e[0])), Math.max(...extents.map(e => e[1]))] : null

  const panels = OVERLAY_METRICS.map(metric => {
    const series = colored.map(({ id, own, color, model, ready }) => {
      const { points, linePoints, untrustedPoints } = chartOf(model, metric.chart).series.find(s => s.name === metric.series)
      return { name: id, own, color, ready, points, linePoints, untrustedPoints }
    })
    return { ...metric, series: series.filter(s => s.points.length), missing: series.filter(s => s.ready && !s.points.length).map(s => s.name) }
  })

  const own = colored[0].model
  const diag = DIAG_METRICS.map(metric => {
    const chart = chartOf(own, metric.chart)
    return {
      ...metric, gaps: chart.gaps,
      series: chart.series.filter(s => !metric.series || metric.series.includes(s.name)).map((s, i) => ({ ...s, color: metric.colors[i] })),
    }
  })
  const drawn = panel => panel.series.some(s => s.points.length)
  return {
    extent,
    panels: panels.filter(drawn),
    diag: diag.filter(drawn),
    empty: [...panels, ...diag].filter(panel => !drawn(panel)).map(panel => panel.unit ? `${panel.title}（${panel.unit}）` : panel.title),
  }
}

/** 提示框的容許範圍：每條線取游標前後這段時間內最接近的一筆 */
export const NEAREST_MS = 30 * 60 * 1000

/** points（依時間排序、都有值）中最接近 time 的一筆；超過 NEAREST_MS 時是 null */
export function nearestPoint(points, time) {
  let low = 0
  let high = points.length
  while (low < high) {
    const mid = (low + high) >> 1
    if (points[mid][0] < time) low = mid + 1
    else high = mid
  }
  const near = [points[low - 1], points[low]].filter(point => point && Math.abs(point[0] - time) <= NEAREST_MS)
  return near.sort((a, b) => Math.abs(a[0] - time) - Math.abs(b[0] - time))[0] ?? null
}

/** 前後都斷開的孤立點：線不畫點時看不到，要另外畫。linePoints 裡 null 是斷開處 */
export function isolatedPoints(linePoints) {
  return linePoints.filter((point, i) => point[1] != null && linePoints[i - 1]?.[1] == null && linePoints[i + 1]?.[1] == null)
}
