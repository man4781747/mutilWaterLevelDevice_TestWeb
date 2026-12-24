// 水文刻度版面的純計算：量水尺、最近幾筆的欄位、摘要句、站網對照、排序
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { GAUGE_SENSORS, gaugeModel, mainSensor, readSensor, sensorsWithData } from '../src/components/a/gaugeModel.js'
import { connectionText, deviceStats, deviceSummary, shortTime, valueColumns, visibleErrors } from '../src/components/a/detailModel.js'
import { buildNetworkModel, isolatedPoints, MAX_PEERS, NEAREST_MS, nearestPoint, PEER_MAX_ROWS, stationColor } from '../src/components/a/networkModel.js'
import { issueScore, sortDevices } from '../src/pages/HomePageA/overviewModel.js'
import { PRESSURE_NOTE } from '../src/constants/dataQuality.js'
import { buildHistoryModel } from '../src/utils/chartModel.js'
import { nearestTooltip } from '../src/utils/chartTooltip.js'
import { buildDevices } from '../src/utils/overview.js'
import { errorChoiceOf } from '../src/utils/errorFilter.js'
import { currentLayout, LAYOUT_KEY, switchLayout } from '../src/layout.js'

const [RADAR, SOUND, PRESSURE] = GAUGE_SENSORS
const radar = value => ({ distance_radar: value })

test('讀值：null、-999 是沒有；測距 0、負值、超過雷達範圍是異常；壓力 0 是正常', () => {
  const state = (sensor, value) => readSensor(sensor, { [sensor.field]: value }).state
  assert.deepEqual([null, undefined, -999, '', 'x'].map(v => state(RADAR, v)), Array(5).fill('none'))
  assert.deepEqual([0, -5, 60001].map(v => state(RADAR, v)), Array(3).fill('bad'))
  assert.deepEqual([1, 60000, '2500'].map(v => state(RADAR, v)), Array(3).fill('ok'))
  assert.equal(state(SOUND, 0), 'bad')
  assert.equal(state(SOUND, 65000), 'ok')
  assert.equal(state(PRESSURE, 0), 'ok')
  assert.equal(readSensor(RADAR, undefined).state, 'none')
})

test('選感測器：雷達優先；最新一筆沒讀到也不換成別的；一直異常時改用有正常讀值的', () => {
  assert.equal(mainSensor([{ distance_radar: 1, distance_sound: 2, distance_pressure: 3 }]), RADAR)
  assert.equal(mainSensor([{ distance_radar: null, distance_sound: 2 }, { distance_radar: 5 }]), RADAR)
  assert.equal(mainSensor([{ distance_radar: 0, distance_sound: 2 }, { distance_radar: 0, distance_sound: 2 }]), SOUND)
  assert.equal(mainSensor([{ distance_pressure: 3 }]), PRESSURE)
  assert.equal(mainSensor([{ distance_radar: 0 }]), RADAR)
  assert.equal(mainSensor([{ distance_radar: -999 }]), undefined)
  assert.equal(mainSensor([]), undefined)
  assert.deepEqual(sensorsWithData([{ distance_radar: 0, distance_pressure: 3 }]), [RADAR, PRESSURE])
})

test('刻度方向：測距越大水面越低，壓力越大水面越高；水面在尺內', () => {
  const y = (sensor, value) => gaugeModel(sensor, [{ [sensor.field]: value }]).waterY
  assert.ok(y(RADAR, 1500) > y(RADAR, 500))
  assert.ok(y(PRESSURE, 1500) < y(PRESSURE, 500))
  for (const sensor of [RADAR, PRESSURE]) for (const value of [1, 999, 2000, 12345, 60000]) {
    const m = gaugeModel(sensor, [{ [sensor.field]: value }])
    assert.ok(m.waterY >= m.top && m.waterY <= m.bottom, `${value}`)
    assert.ok(m.ticks.some(t => t.text), `${value} 沒有刻度數字`)
    assert.equal(m.label, `${sensor.name} ${value} mm`)
  }
  // 2000 mm 時範圍是 3000：水面在三分之二處；1 m 的刻度也對得上
  const m = gaugeModel(RADAR, [radar(2000)])
  assert.equal(m.waterY, Math.round((m.top + (m.bottom - m.top) * 2 / 3) * 10) / 10)
  assert.equal(m.ticks.find(t => t.text === '2m').y, m.waterY)
})

test('沒有資料、沒讀到、讀值異常都不畫水面，文字各不相同', () => {
  const m = rows => gaugeModel(mainSensor(rows), rows)
  assert.deepEqual([m([]), m([{}]), m([radar(null), radar(5)]), m([radar(0)])].map(x => [x.state, x.label, x.waterY]), [
    ['empty', '沒有資料', null], ['empty', '沒有測距', null], ['none', '雷達沒讀到', null], ['bad', '雷達讀值異常', null]])
  assert.deepEqual(m([radar(100), radar(0), radar(200)]).prev.map(p => p.x1), [53]) // 前一筆異常不畫
})

test('卡片欄位：至少一筆有值才佔欄位，其餘列出名稱；0 是有值', () => {
  const { shown, missing } = valueColumns([{ distance_radar: 5, turbidity_ntu: -999 }, { distance_sound: 0, turbidity_mg_l: null }])
  assert.deepEqual(shown.map(c => c.field), ['distance_radar', 'distance_sound'])
  assert.deepEqual(missing, ['壓力', '測速', '濁度 NTU', '濁度 mg/L'])
  assert.deepEqual(valueColumns([]), { shown: [], missing: [] })
})

const NOW = Date.parse('2026-12-20T12:00:00+08:00')
const ago = minutes => new Date(NOW - minutes * 60000).toISOString()
const item = (info, last3 = [], warnings) => buildDevices({ info: { A: { device: 'A', ...info } }, last3: { A: last3 }, warnings: warnings ? { A: warnings } : {} }, NOW)[0]
const text = parts => parts.map(part => part.text).join('')

test('摘要句：連線、電池、錯誤碼、電壓、測距；不知道的不亂寫', () => {
  assert.equal(text(deviceSummary(item({ updated_at: ago(5), voltage: 12.3 }, [radar(2500)], []))), '連線正常，5 分鐘前回報；近 1 小時沒有錯誤碼；電壓 12.30 V；雷達波測距 2500 mm。')
  assert.equal(text(deviceSummary(item({ updated_at: ago(300), voltage: 8.9 }, [radar(0)]))), '可能已斷線，最後一次 5 小時前；電池可能已用完；電壓 8.90 V；雷達波測距讀值異常。')
  assert.equal(text(deviceSummary(item({ voltage: 0 }))), '連線時間不明；電壓 0.00 V（讀值異常）。')
  assert.equal(connectionText(item({})).key, 'unknown')
})

test('壓力不寫成水位', () => {
  const pressure = value => ({ distance_pressure: value })
  assert.equal(text(deviceSummary(item({ updated_at: ago(5) }, [pressure(12)]))), '連線正常，5 分鐘前回報；壓力式讀值 12 mm（沒有設定校正參數時不是水位）。')
  assert.match(text(deviceSummary(item({ updated_at: ago(5) }, [pressure(-5)]))), /；壓力式讀值異常。$/)
  assert.equal(gaugeModel(PRESSURE, [pressure(12)]).title, '壓力式讀值：壓力 12 mm\n由下往上畫；沒有設定校正參數時不是水位')
  assert.deepEqual(valueColumns([{ ...pressure(12), distance_radar: 5 }]).shown.map(c => c.note), [undefined, PRESSURE_NOTE])
  const { panels } = buildNetworkModel([{ id: 'A', model: buildHistoryModel([{ data_time: ago(0), created: ago(0), distance_radar: 5, ...pressure(12) }], []) }])
  assert.deepEqual(panels.map(p => [p.id, p.note]), [['radar', undefined], ['pressure', PRESSURE_NOTE]])
})

test('錯誤標籤：前幾個，加上過濾選到的；緊湊密度（0 個）只有選到的', () => {
  const flags = 'abcde'.split('').map(label => ({ label, key: label }))
  const show = (...args) => visibleErrors(flags, ...args).map(flag => flag.label).join('')
  assert.equal(show(undefined, 3), 'abc')
  assert.equal(show([errorChoiceOf(flags[4])], 3), 'abce')
  assert.equal(show([errorChoiceOf(flags[1])], 3), 'abc')
  assert.equal(show([errorChoiceOf(flags[4]), 'any'], 0), 'e')
  assert.equal(show(), 'abcde')
})

test('電壓與訊號：沒有資料的列在 missing，不顯示 0', () => {
  const { stats, missing } = deviceStats({ voltage: 12, RSRP: null, RSRQ: -999, RSSI: -61 })
  assert.deepEqual(stats.map(s => [s.name, s.value, s.level]), [['電壓', '12.00', '充足'], ['RSSI', '-61', '極佳']])
  assert.deepEqual(missing, ['RSRP', 'RSRQ', 'RSSNR'])
})

test('卡片時間：台灣時間；不是今年的寫出年份', () => {
  assert.equal(shortTime('2026-12-19T16:05:00Z', NOW), '12/20 00:05')
  assert.equal(shortTime('1970-01-01T00:00:00Z', NOW), '1970/01/01 08:00')
})

const golden = JSON.parse(fs.readFileSync(new URL('./fixtures/history-golden.json', import.meta.url)))
const SERIES = {
  radar: '雷達波 (mm)', sound: '超聲波 (mm)', pressure: '壓力式讀值 (mm)', speed: '雷達波測速 (mm/s)',
  ntu: '濁度 (NTU)', mgl: '濁度 (mg/L)', voltage: '電壓 (V)', temperature: '溫度 (攝氏)',
}
test('站網對照：每條線的點和 classic 的圖表相同；整張沒資料的不畫並列名；還沒查完的不寫成沒有資料', () => {
  const own = buildHistoryModel(golden.rows, golden.errorRows)
  const empty = buildHistoryModel([], [])
  const model = buildNetworkModel([{ id: 'A', model: own, ready: true }, { id: 'B', model: empty, ready: true }, { id: 'C', model: empty, ready: false }])
  const classic = new Map(own.charts.flatMap(chart => chart.series.map(s => [s.name, s])))
  for (const panel of model.panels) {
    assert.deepEqual(panel.series.map(s => s.name), ['A'])
    assert.equal(panel.series[0].points, classic.get(SERIES[panel.id]).points)
    assert.deepEqual(panel.missing, ['B'])
  }
  assert.equal(model.panels.length + model.diag.length + model.empty.length, 10)
  // 兩版畫的線合起來一條都沒少
  const drawn = [...model.panels, ...model.diag].flatMap(panel => panel.series.map(s => s.points))
  for (const s of classic.values()) if (s.points.length) assert.ok(drawn.includes(s.points), s.name)
  assert.deepEqual(model.extent, own.extent)
  assert.deepEqual(buildNetworkModel([{ id: 'B', model: empty }]).extent, null)
  assert.equal(buildNetworkModel([{ id: 'B', model: empty }]).empty.length, 10)
})

test('對照機台：最多 3 台、每台 2000 筆；每台一個顏色，線條與圖例相同', () => {
  assert.equal(MAX_PEERS, 3)
  assert.equal(PEER_MAX_ROWS, 2000)
  const colors = Array.from({ length: MAX_PEERS + 1 }, (_, i) => stationColor(i))
  assert.deepEqual(colors, ['#0b5d78', '#c2412b', '#6a4c93', '#b9800f'])
  const model = buildHistoryModel(golden.rows, [])
  const { panels } = buildNetworkModel(colors.map((_, i) => ({ id: `${i}`, model })))
  for (const panel of panels) assert.deepEqual(panel.series.map(s => s.color), colors)
})

test('時間範圍包含所有機台', () => {
  const rows = hours => hours.map(h => ({ data_time: new Date(NOW + h * 3600000).toISOString(), created: ago(0), voltage: 12 }))
  const { extent } = buildNetworkModel([rows([0, 1]), rows([-5, 0]), rows([1, 9])].map((r, i) => ({ id: `${i}`, model: buildHistoryModel(r, []) })))
  assert.deepEqual(extent, [NOW - 5 * 3600000, NOW + 9 * 3600000])
})

test('最近的一筆：30 分鐘內；孤立點：前後都斷開', () => {
  const points = [[0, 1], [1000, 2], [5000, 3], [5000 + 3 * NEAREST_MS, 4]]
  assert.equal(nearestPoint(points, 2900), points[1])
  assert.equal(nearestPoint(points, 3100), points[2])
  assert.equal(nearestPoint(points, 5000 + NEAREST_MS), points[2])
  assert.equal(nearestPoint(points, 5001 + NEAREST_MS), null)
  assert.equal(nearestPoint([], 0), null)
  assert.deepEqual(isolatedPoints([[1, 1], [2, null], [3, 3], [4, null], [5, 0], [6, 6]]), [[1, 1], [3, 3]])
})

test('疊圖提示框：名稱跳脫；差 1 分鐘以上附時間；標示時間不可信', () => {
  const html = nearestTooltip(NOW, [{ name: '<img src=x>', color: '#000', point: [NOW, 1.234], untrusted: true }, { name: 'B', color: '#000', point: [NOW - 60000, 2], untrusted: false }])
  assert.ok(!html.includes('<img') && html.includes('&lt;img'))
  assert.match(html, /1\.23<\/b>[^（]*（時間不可信）/)
  assert.match(html, /2\.00<\/b>[^（]*（11:59）/)
  assert.equal(html.match(/時間不可信/g).length, 1)
})

test('問題在前：電池、斷線、錯誤碼依序；同分維持編號順序，不少機台', () => {
  const make = (device, key, extra) => ({ device, status: { key }, ...extra })
  const list = [make('A', 'online'), make('B', 'stale'), make('C', 'online', { warnings: [1] }), make('D', 'offline'), make('E', 'offline', { lowBattery: {} }), make('F', 'online', { warnings: [] })]
  assert.equal(sortDevices(list, 'issue').map(i => i.device).join(''), 'EDCBAF')
  assert.equal(sortDevices(list, 'id'), list)
  assert.equal(issueScore(list[5]), 0)
})

test('版面：預設 classic；網址優先並記住；不認得的值不採用', () => {
  const saved = new Map()
  globalThis.localStorage = { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) }
  assert.equal(currentLayout(''), 'classic')
  assert.equal(currentLayout('?layout=x'), 'classic')
  assert.equal(currentLayout('?layout=a'), 'a')
  assert.equal(currentLayout(''), 'a')
  saved.set(LAYOUT_KEY, 'bad')
  assert.equal(currentLayout(''), 'classic')
  globalThis.localStorage = { getItem() { throw new Error('x') }, setItem() { throw new Error('x') } }
  assert.equal(currentLayout('?layout=a'), 'a')
  assert.equal(currentLayout(''), 'classic')
  delete globalThis.localStorage
})

test('切換版面：記得住時拿掉網址參數；瀏覽器不能存資料時改用網址帶過去，也切得回來', () => {
  let href = 'http://x/?layout=a&k=1'
  globalThis.window = { location: { get href() { return href }, get search() { return new URL(href).search }, replace(url) { href = url } } }
  const saved = new Map()
  globalThis.localStorage = { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) }
  switchLayout('classic')
  assert.equal(href, 'http://x/?k=1')
  assert.equal(currentLayout(), 'classic')

  const blocked = () => { throw new Error('x') }
  for (const storage of [{ getItem: blocked, setItem: blocked }, { getItem: () => null, setItem() {} }]) {
    globalThis.localStorage = storage
    href = 'http://x/'
    switchLayout('a')
    assert.equal(currentLayout(), 'a')
    switchLayout('classic')
    assert.equal(currentLayout(), 'classic')
    switchLayout('a')
    assert.equal(currentLayout(), 'a')
  }
  delete globalThis.localStorage
  delete globalThis.window
})
