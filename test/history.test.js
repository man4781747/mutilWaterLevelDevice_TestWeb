// src/utils/history.js 與 format.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { ALL_ROWS, buildCsv, historyLimitNotice, warningLimitNotice } from '../src/utils/history.js'
import { formatNumber, planeToVertical } from '../src/utils/format.js'

test('formatNumber：沒有資料是 -，0 照樣顯示', () => {
  assert.equal(formatNumber(null, 2), '-')
  assert.equal(formatNumber(-999), '-')
  assert.equal(formatNumber(0, 2), '0.00')
  assert.equal(formatNumber('12.345', 1), '12.3')
  assert.equal(formatNumber(-25.5), '-25.5')
})

test('planeToVertical：平放 90 度、直立 0 度，缺一個就沒有', () => {
  assert.equal(planeToVertical(0, 0), 90)
  assert.equal(planeToVertical(90, 0), 0)
  assert.equal(planeToVertical(-999, 0), null)
  assert.equal(planeToVertical(0, null), null)
})

test('筆數上限提示：「全部」以 API 上限為準', () => {
  assert.equal(historyLimitNotice(199, 200), '')
  assert.match(historyLimitNotice(200, 200), /最新的 200 筆/)
  assert.equal(historyLimitNotice(99999, ALL_ROWS), '')
  assert.match(historyLimitNotice(100000, ALL_ROWS), /100000/)
  assert.equal(warningLimitNotice(1999), '')
  assert.notEqual(warningLimitNotice(2000), '')
})

test('CSV：台灣時間、原值不四捨五入、沒有資料留空白、特殊文字不會被當公式', () => {
  const [header, first, second, end] = buildCsv([
    { device: 'MA-9001', data_time: '2026-12-20T16:00:05+00:00', created: '2026-12-20T16:01:00+00:00', time_untrusted: true,
      voltage: 12.3456, temperature: null, distance_sound: -999, distance_radar: 0, speed_radar: -25.5, roll: 0, pitch: 0 },
    { device: '=1+1,"x"', data_time: 'x' },
  ]).split('\r\n')
  const cells = Object.fromEntries(header.split(',').map((title, i) => [title, first.split(',')[i]]))
  assert.equal(header.slice(0, 7), '\uFEFFdevice')
  assert.equal(cells['data_time (UTC+8)'], '2026-12-21 00:00:05')
  assert.equal(cells['voltage (V)'], '12.3456')
  assert.equal(cells['temperature (degC)'], '')
  assert.equal(cells['distance_sound (mm)'], '')
  assert.equal(cells['distance_radar (mm)'], '0')
  assert.equal(cells['speed_radar (mm/s)'], '-25.5')
  assert.equal(cells['plane_to_vertical (deg)'], '90')
  assert.equal(cells.time_untrusted, 'true')
  assert.ok(second.startsWith('"\'=1+1,""x""",-,'))
  assert.equal(end, '')
})

test('CSV 公式防護：開頭是 = + - @ Tab CR 的文字加單引號（含只有一個字元）；負數與「-」不加', () => {
  const firstCell = device => buildCsv([{ device, data_time: 'x', created: 'x' }]).split('\r\n')[1].split(',')[0]
  for (const text of ['=1+1', '+1', '-1+1', '@SUM(A1)', '=', '+', '@', '\tx']) assert.equal(firstCell(text), `'${text}`)
  assert.equal(firstCell('\rx'), `"'\rx"`) // 含換行字元，另外加雙引號
  for (const text of ['MA-9001', 'M@-9000', '-']) assert.equal(firstCell(text), text)
  const line = buildCsv([{ device: 'MA-9001', data_time: 'x', created: 'x', voltage: -0.5, temperature: '-3.25', speed_radar: -25, roll: 100, pitch: 0 }]).split('\r\n')[1]
  assert.equal(line, 'MA-9001,-,,-0.5,-3.25,,,,100,0,-10,,,,-25,,,-')
})

test('CSV 整份不能變：欄名、順序、內容與換行逐位元組相同', () => {
  const { rows } = JSON.parse(fs.readFileSync(new URL('./fixtures/history-golden.json', import.meta.url)))
  const csv = buildCsv(rows)
  assert.equal(csv.split('\r\n')[0].slice(1), 'device,data_time (UTC+8),time_untrusted,voltage (V),temperature (degC),acceleration_x (g),acceleration_y (g),acceleration_z (g),roll (deg),pitch (deg),plane_to_vertical (deg),distance_pressure (mm),distance_sound (mm),distance_radar (mm),speed_radar (mm/s),turbidity_ntu (NTU),turbidity_mg_l (mg/L),created (UTC+8)')
  assert.equal(createHash('sha256').update(csv).digest('hex'), '36a2d2c9313d310aabc8ec998766576fba743b2d0ffdd35949ac4390e39b0284')
})
