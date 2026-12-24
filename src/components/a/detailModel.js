// 機台資料的文字與分級（純函式）：卡片、單一機器頁共用。item 是 utils/overview.js buildDevices() 的一個元素。
import { STAT_TYPES, signalLevel, signalRanges } from '../../constants/signalLevels.js'
import { taiwanFormat } from '../../assets/TaiwanTime.js'
import { PRESSURE_NOTE, validNumber } from '../../constants/dataQuality.js'
import { errorChoiceOf } from '../../utils/errorFilter.js'
import { formatNumber } from '../../utils/format.js'
import { mainSensor, readSensor } from './gaugeModel.js'

/** 連線狀態：{ key, text, ago }；不知道最新連線時間時 key 是 unknown，不寫成「連線中」 */
export function connectionText({ status }) {
  if (!status.ago) return { key: 'unknown', text: '連線時間不明', ago: '' }
  return { key: status.key, text: status.label || '連線中', ago: status.ago }
}

/** 電壓與訊號：stats 有數值的項目，missing 沒有資料的項目名稱 */
export function deviceStats(info) {
  const stats = []
  const missing = []
  for (const stat of STAT_TYPES) {
    const level = signalLevel(stat, info?.[stat.field])
    if (!level) {
      missing.push(stat.name)
      continue
    }
    const ranges = signalRanges(stat).map(range => `${range.label} ${range.text} ${stat.unit}`)
    stats.push({
      key: stat.field, name: stat.name, value: formatNumber(info[stat.field], stat.digits), unit: stat.unit, level: level.label, color: level.color,
      title: [`${stat.name}（${stat.fullName}）：${level.label}`, stat.description, ...ranges].join('\n'),
    })
  }
  return { stats, missing }
}

/** 標籤上先顯示的錯誤：前 limit 個，加上目前過濾選到的（過濾出來的卡片要看得到原因） */
export function visibleErrors(warnings, picked = [], limit = Infinity) {
  return warnings.filter((flag, i) => i < limit || picked.includes(errorChoiceOf(flag)))
}

/** 最近幾筆的數值欄位；short 是卡片表頭 */
const VALUE_COLUMNS = [
  { field: 'distance_radar', short: '雷達', unit: 'mm' },
  { field: 'distance_sound', short: '聲波', unit: 'mm' },
  { field: 'distance_pressure', short: '壓力', unit: 'mm', note: PRESSURE_NOTE },
  { field: 'speed_radar', short: '測速', unit: 'mm/s' },
  { field: 'turbidity_ntu', short: '濁度', unit: 'NTU' },
  { field: 'turbidity_mg_l', short: '濁度', unit: 'mg/L' },
]

/** 最近幾筆表格的欄位：shown 至少一筆有值，missing 每一筆都沒有值（不佔欄位，另外列出名稱） */
export function valueColumns(rows) {
  const hasValue = column => rows.some(row => validNumber(row[column.field]) != null)
  return {
    shown: VALUE_COLUMNS.filter(hasValue),
    missing: rows.length ? VALUE_COLUMNS.filter(column => !hasValue(column)).map(column => column.short === '濁度' ? `濁度 ${column.unit}` : column.short) : [],
  }
}

const sameYearTime = taiwanFormat('%m/%d %H:%M')
const otherYearTime = taiwanFormat('%Y/%m/%d %H:%M')
const year = taiwanFormat('%Y')

/** 卡片的資料時間；不是今年的要寫出年份，時鐘跑掉的資料才不會看起來像今年的 */
export function shortTime(value, now) {
  return year(value) === year(new Date(now)) ? sameYearTime(value) : otherYearTime(value)
}

/** 頁首摘要句的片段 [{ text, cls? }]；用片段而不是 HTML，外部文字不會被當成標籤 */
export function deviceSummary(item) {
  const connection = connectionText(item)
  const parts = [connection.key === 'online'
    ? [{ text: '連線正常', cls: 'a-ok' }, { text: `，${connection.ago}回報` }]
    : [{ text: connection.text, cls: 'a-bad' }, ...(connection.ago ? [{ text: `，最後一次 ${connection.ago}` }] : [])]]
  if (item.lowBattery) parts.push([{ text: item.lowBattery.title, cls: 'a-bad' }])
  // warnings 是 undefined：近一小時沒有任何紀錄，不寫成沒有錯誤
  if (item.warnings?.length) {
    parts.push([{ text: '近 1 小時有 ' }, { text: String(item.warnings.length), cls: 'a-bad' }, { text: ' 種錯誤碼' }])
  } else if (item.warnings) {
    parts.push([{ text: '近 1 小時沒有錯誤碼' }])
  }
  const voltage = deviceStats(item.info).stats.find(stat => stat.key === 'voltage')
  if (voltage) parts.push([{ text: `電壓 ${voltage.value} V${voltage.level === '讀值異常' ? '（讀值異常）' : ''}` }])
  const sensor = mainSensor(item.last3)
  if (sensor) {
    const reading = readSensor(sensor, item.last3[0])
    const bad = sensor.fullName.endsWith('讀值') ? '異常' : '讀值異常' // 不寫成「讀值讀值異常」
    parts.push([{ text: sensor.fullName + { ok: ` ${formatNumber(reading.value)} mm${sensor.note ? `（${sensor.note}）` : ''}`, bad, none: '這次沒有讀到' }[reading.state] }])
  }
  return [...parts.flatMap((part, i) => i ? [{ text: '；' }, ...part] : part), { text: '。' }]
}
