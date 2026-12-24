// src/constants/dataQuality.js 的測試（node 內建 test runner：npm test）
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { hasPressure, PRESSURE_HINT, PRESSURE_NAME, PRESSURE_NOTE, validNumber, isTimeUntrusted, seriesPoints, NO_DATA_TEXT, TIME_UNTRUSTED_LABEL } from '../src/constants/dataQuality.js'

// TaiwanTime.js 的 parseApiTime 會 import d3；這裡只需要 ISO 字串 → Date
const parseTime = value => new Date(value)

test('validNumber：null、undefined、空字串、非數字、-999 都是沒有資料', () => {
  for (const value of [null, undefined, '', 'abc', NaN, -999, '-999']) {
    assert.equal(validNumber(value), null, String(value))
  }
  assert.equal(validNumber(0), 0)          // 0 是有效值，不能當沒有資料
  assert.equal(validNumber('-85'), -85)
  assert.equal(validNumber(12.5), 12.5)
})

test('isTimeUntrusted：只有 true 才標示', () => {
  assert.equal(isTimeUntrusted({ time_untrusted: true }), true)
  assert.equal(isTimeUntrusted({ time_untrusted: false }), false)
  assert.equal(isTimeUntrusted({ time_untrusted: null }), false)   // 舊版韌體沒有回報
  assert.equal(isTimeUntrusted({}), false)                          // 舊 API／Redis 沒有這欄
  assert.equal(isTimeUntrusted({ time_untrusted: 'true' }), false) // 不是布林就不標
  assert.equal(isTimeUntrusted({ time_untrusted: 1 }), false)
  assert.equal(isTimeUntrusted(null), false)
  assert.equal(isTimeUntrusted(undefined), false)
})

test('文字', () => {
  assert.equal(NO_DATA_TEXT, '無資料')
  assert.equal(TIME_UNTRUSTED_LABEL, '時間不可信')
})

test('seriesPoints：依時間排序、沒有資料的點不放、時間不可信的點另外列出', () => {
  const xs = ['2026-12-15T01:02:00+00:00', '2026-12-15T01:00:00+00:00', '2026-12-15T01:01:00+00:00', '2026-12-15T01:03:00+00:00', 'bad-time']
  const ys = [3, 1, null, 4, 5]
  const flags = [true, false, true, null, true]
  const { points, untrustedPoints } = seriesPoints(xs, ys, flags, parseTime)
  const t = s => new Date(s).getTime()
  assert.deepEqual(points, [
    [t('2026-12-15T01:00:00+00:00'), 1],
    [t('2026-12-15T01:02:00+00:00'), 3],
    [t('2026-12-15T01:03:00+00:00'), 4],
  ])
  // y 是 null 的那筆雖然時間不可信，但沒有點可標；不能解析的時間也不放
  assert.deepEqual(untrustedPoints, [[t('2026-12-15T01:02:00+00:00'), 3]])
})

test('seriesPoints：沒有旗標（Error Code 圖、舊資料）時沒有空心點；0 照畫', () => {
  const { points, untrustedPoints } = seriesPoints(['2026-12-15T01:00:00+00:00'], [0], undefined, parseTime)
  assert.equal(points.length, 1)
  assert.equal(points[0][1], 0)
  assert.deepEqual(untrustedPoints, [])
  assert.deepEqual(seriesPoints(undefined, undefined, undefined, parseTime), { points: [], untrustedPoints: [] })
})

test('seriesPoints：字串 NaN 不畫', () => {
  const { points } = seriesPoints(['2026-12-15T01:00:00+00:00'], ['nan'], [true], parseTime)
  assert.deepEqual(points, [])
})

test('壓力欄位：名稱中性、附說明；有讀值（含 0）才需要說明', () => {
  assert.equal(PRESSURE_NAME, '壓力式讀值')
  assert.equal(PRESSURE_NOTE, '沒有設定校正參數時不是水位')
  assert.equal(PRESSURE_HINT, '壓力式讀值：沒有設定校正參數時不是水位')
  assert.equal(hasPressure([]), false)
  assert.equal(hasPressure([{ distance_pressure: null }, { distance_pressure: -999 }, {}]), false)
  assert.equal(hasPressure([{ distance_pressure: null }, { distance_pressure: 0 }]), true)
})

test('兩版畫面的壓力名稱都用 PRESSURE_NAME，而且說明直接顯示', () => {
  const read = path => fs.readFileSync(new URL('../src/components/' + path, import.meta.url), 'utf8')
  for (const path of ['DeviceCard.vue', 'HistoryTable.vue', 'a/AHistoryTable.vue']) assert.match(read(path), /\{\{ PRESSURE_NAME.*\}\} \(mm\)<\/th>/, path)
  for (const path of ['DeviceCard.vue', 'HistoryTable.vue', 'HistoryCharts.vue', 'a/AHistoryTable.vue']) {
    assert.ok(read(path).includes('>{{ PRESSURE_HINT }}</'), path)
    assert.doesNotMatch(read(path), /壓力式?(測距|水位)|壓力 \(mm\)|壓力式 \(mm\)/, path)
  }
})
