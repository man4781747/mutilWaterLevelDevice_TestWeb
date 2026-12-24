// 圖表提示框的內容。ECharts 把它當 HTML 顯示，所有文字都要先跳脫；marker 是 ECharts 自己產生的色點。
import { format } from 'echarts/core'
import { formatTaiwanDateTime, taiwanFormat } from '../assets/TaiwanTime.js'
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

const HOUR_MINUTE = taiwanFormat('%H:%M')

/**
 * 疊圖：time 是游標所在的時間，rows 是 [{ name, color, point, untrusted }]，point 是各條線最接近游標的一筆。
 * 該筆與游標差 1 分鐘以上時附上它的時間。
 */
export function nearestTooltip(time, rows) {
  return titleOf(time) + rows.map(({ name, color, point, untrusted }) =>
    `<div><span style="display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:5px;background:${color}"></span>`
    + `${html(name)}: <b>${point[1].toFixed(2)}</b>`
    + (Math.abs(point[0] - time) >= 60000 ? ` <span style="color:#8a8578">（${HOUR_MINUTE(new Date(point[0]))}）</span>` : '')
    + (untrusted ? ` <span style="color:#c2412b">（${TIME_UNTRUSTED_LABEL}）</span>` : '') + '</div>').join('')
}
