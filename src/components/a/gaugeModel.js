// 量水尺的計算（純函式，GaugeRuler.vue 只負責畫）。單位 mm，值是 API 原值。
// - 雷達、聲波：儀器在上方，往下量到水面。0 在尺的頂端，數字越大水位越低；尺的底端只是刻度範圍，不是河床。
// - 壓力：由下往上畫，0 在尺的底端；名稱與說明見 constants/dataQuality.js 的 PRESSURE_NAME、PRESSURE_NOTE。
import { PRESSURE_NAME, PRESSURE_NOTE, validNumber } from '../../constants/dataQuality.js'

/** 順序就是總覽卡片選用的優先順序；max 是感測器能量到的最大值 */
export const GAUGE_SENSORS = [
  { field: 'distance_radar', name: '雷達', fullName: '雷達波測距', fromTop: true, max: 60000 },
  { field: 'distance_sound', name: '聲波', fullName: '超聲波測距', fromTop: true, max: Infinity },
  { field: 'distance_pressure', name: '壓力', fullName: PRESSURE_NAME, fromTop: false, max: Infinity, note: PRESSURE_NOTE },
]

/** SVG 尺寸（px，1:1 顯示）；緊湊密度只縮高度 */
export const GAUGE_SIZE = { standard: { W: 64, H: 176 }, compact: { W: 64, H: 108 } }
const TUBE_X = 29
const PAD = 15
const MIN_SPAN = 2000
/** 前兩筆細短線的不透明度（越舊越淡） */
const PREV_OPACITY = [0.55, 0.35]

/** 一筆的讀值：'none' 沒有值、'bad' 不可能的值（測距 ≤ 0 是舊韌體的讀取失敗）、'ok' */
export function readSensor(sensor, row) {
  const value = validNumber(row?.[sensor.field])
  if (value == null) return { state: 'none', value: null }
  const ok = (sensor.fromTop ? value > 0 : value >= 0) && value <= sensor.max
  return ok ? { state: 'ok', value } : { state: 'bad', value }
}

const has = (rows, sensor, states) => rows.some(row => states.includes(readSensor(sensor, row).state))

/** 最近幾筆出現過讀值的感測器 */
export function sensorsWithData(rows) {
  return GAUGE_SENSORS.filter(sensor => has(rows, sensor, ['ok', 'bad']))
}

/**
 * 卡片上的尺用哪個感測器：最近幾筆有正常讀值的第一個；都沒有時用有讀值（異常）的第一個；完全沒有時是 undefined。
 * 看最近幾筆而不是只看最新一筆：雷達偶爾一次沒讀到時要看得出來，不能悄悄換成另一個感測器。
 */
export function mainSensor(rows) {
  return GAUGE_SENSORS.find(sensor => has(rows, sensor, ['ok'])) ?? sensorsWithData(rows)[0]
}

const round1 = n => Math.round(n * 10) / 10

function tickStep(span) {
  if (span <= 6000) return 1000
  if (span <= 15000) return 5000
  return span <= 30000 ? 10000 : 20000
}

/**
 * 一支尺要畫的全部數值。rows 新的在前（最多用 3 筆）；sensor 是 GAUGE_SENSORS 的一項或 undefined。
 * state：ok 正常、none 這筆沒有讀值、bad 讀值異常、empty 沒有任何資料可畫。
 */
export function gaugeModel(sensor, rows, compact = false) {
  const { W, H } = compact ? GAUGE_SIZE.compact : GAUGE_SIZE.standard
  const top = PAD
  const bottom = H - PAD
  const latest = sensor ? readSensor(sensor, rows[0]) : { state: 'empty', value: null }
  const { state } = latest
  const fromTop = sensor?.fromTop ?? true

  const span = Math.max(MIN_SPAN, Math.ceil((state === 'ok' ? latest.value : 0) * 1.25 / 1000) * 1000)
  const y = value => {
    const offset = (bottom - top) * Math.min(value / span, 1)
    return round1(fromTop ? top + offset : bottom - offset)
  }

  const step = tickStep(span)
  const ticks = []
  for (let v = 0; v <= span; v += step / 2) {
    const major = v % step === 0
    ticks.push({ y: y(v), major, x1: major ? 16 : 21, text: major && v > 0 && v < span ? `${v / 1000}m` : null })
  }

  const prev = state !== 'ok' ? [] : rows.slice(1, 3).flatMap((row, i) => {
    const reading = readSensor(sensor, row)
    return reading.state === 'ok' ? [{ x1: 47 + i * 6, x2: 52 + i * 6, y: y(reading.value), opacity: PREV_OPACITY[i] }] : []
  })

  const label = {
    empty: rows.length ? '沒有測距' : '沒有資料',
    none: `${sensor?.name}沒讀到`,
    bad: `${sensor?.name}讀值異常`,
    ok: `${sensor?.name} ${Math.round(latest.value)} mm`,
  }[state]
  const title = !sensor ? label
    : `${sensor.fullName}：${label}\n` + (fromTop
      ? '從儀器往下量到水面的距離，數字越大水位越低；尺的底端不是河床'
      : `由下往上畫；${sensor.note}`)
  return {
    W, H, top, bottom, tubeX: TUBE_X, tubeW: W - TUBE_X - 6, fromTop, state, label, title, ticks, prev,
    waterY: state === 'ok' ? y(latest.value) : null,
  }
}
