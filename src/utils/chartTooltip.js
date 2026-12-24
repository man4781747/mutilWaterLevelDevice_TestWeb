// 圖表提示框的內容。ECharts 把它當 HTML 顯示，所有文字都要先跳脫；marker 是 ECharts 自己產生的色點。
import { format } from 'echarts/core'
import { formatTaiwanDateTime } from '../assets/TaiwanTime.js'
import { TIME_UNTRUSTED_LABEL } from '../constants/dataQuality.js'

const html = text => format.encodeHTML(String(text))
const titleOf = time => `<div style="font-weight:bold;margin-bottom:2px;">${formatTaiwanDateTime(new Date(time))}</div>`

/** 數值圖：同一時間各條線的值；untrustedColor 有給時加一行「時間不可信」 */
export function lineTooltip(items, untrustedColor) {
  return titleOf(items[0].axisValue)
    + (untrustedColor ? `<div style="color:${untrustedColor};font-weight:bold;">○ ${TIME_UNTRUSTED_LABEL}</div>` : '')
    + items.map(p => `<div>${p.marker}${html(p.seriesName)}: <b>${Number(p.value[1]).toFixed(2)}</b></div>`).join('')
}

/** 錯誤碼圖的一個點；bit 是 errorFlags() 的一項 */
export function errorTooltip(time, bit, marker) {
  return `${titleOf(time)}<div>${marker}${html(bit.label)}</div><div style="color:#6c757d">${html(bit.name)}</div>`
}
