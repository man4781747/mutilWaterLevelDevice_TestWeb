// src/utils/chartModel.js：與改版前的計算結果逐點比對（標準答案怎麼來的見 fixtures/history-golden.json 的 note）
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildHistoryModel, uploadDelaySec } from '../src/utils/chartModel.js'
import { planeToVertical } from '../src/utils/format.js'

const { rows, errorRows, expected } = JSON.parse(readFileSync(new URL('./fixtures/history-golden.json', import.meta.url)))
const model = buildHistoryModel(rows, errorRows)

for (const [id, old] of Object.entries(expected.charts)) {
  test(`${id} 圖：點、斷線處、時間不可信的點與改版前相同`, () => {
    const chart = model.charts.find(c => c.id === id)
    const drawn = Object.fromEntries(chart.series.map(s => [s.name, s.type === 'scatter' ? s.points : s.linePoints]))
    // 標準答案的序列名稱是改名前的
    const series = Object.fromEntries(Object.entries(old.series).map(([name, points]) => [name === '壓力式 (mm)' ? '壓力式讀值 (mm)' : name, points]))
    assert.deepEqual(drawn, series)
    assert.deepEqual(chart.series.map(s => s.untrustedPoints).filter(p => p.length), old.untrusted)
    assert.deepEqual(chart.gaps, old.gaps)
  })
}

test('X 範圍、夾角、每個錯誤項目的時間與改版前相同', () => {
  assert.deepEqual(model.extent, expected.extent)
  assert.deepEqual(rows.map(row => planeToVertical(row.roll, row.pitch)), expected.angles)
  const times = {}
  // 舊版不排序、時間保留 API 字串；這裡只比對內容
  for (const { time, flag } of model.errors.points) (times[flag.name] ??= []).push(time)
  assert.deepEqual(times, Object.fromEntries(Object.entries(expected.errors).map(([name, list]) => [name, list.toSorted((a, b) => a - b)])))
  assert.equal(model.errors.gaps, model.charts[0].gaps)
})

test('新增的流速、濁度圖：-999 與 null 不畫，負流速照畫', () => {
  const speed = model.charts.find(c => c.id === 'speed').series[0]
  const valid = rows.filter(row => row.speed_radar !== -999)
  assert.equal(speed.points.length, valid.length)
  assert.ok(speed.points.some(point => point[1] < 0))
  const [ntu] = model.charts.find(c => c.id === 'turbidity').series
  assert.equal(ntu.points.length, rows.filter(row => row.turbidity_ntu != null).length)
})

test('上傳時差：資料時間捨去到整分', () => {
  assert.equal(uploadDelaySec({ data_time: '2026-12-20T00:00:30+00:00', created: '2026-12-20T00:01:00+00:00' }), 60)
})

test('沒有資料時沒有範圍；只有一筆時前後各留一小時', () => {
  assert.equal(buildHistoryModel([], []).extent, null)
  const time = Date.parse('2026-12-20T00:00:00Z')
  const one = { data_time: '2026-12-20T00:00:00+00:00', created: '2026-12-20T00:00:10+00:00', voltage: 12 }
  assert.deepEqual(buildHistoryModel([one], []).extent, [time - 3600000, time + 3600000])
})
