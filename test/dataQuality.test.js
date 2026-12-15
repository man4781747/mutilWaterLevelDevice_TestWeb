// src/constants/dataQuality.js 的測試（node 內建 test runner：npm test）
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validNumber, isTimeUntrusted, seriesPoints, NO_DATA_TEXT, TIME_UNTRUSTED_LABEL } from '../src/constants/dataQuality.js'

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
