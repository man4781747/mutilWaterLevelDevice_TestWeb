// src/api/overview.js：依序送請求
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fetchOverview } from '../src/api/overview.js'

const PATHS = ['/api/device_info', '/api/last3data', '/api/device_waring_in_onehour']

/** 記錄送出順序與同時進行的數量；failing 裡的路徑回 500 */
function slowFetch(failing = []) {
  const stats = { calls: [], active: 0, peak: 0 }
  const impl = async path => {
    stats.calls.push(path)
    stats.peak = Math.max(stats.peak, ++stats.active)
    await new Promise(resolve => setTimeout(resolve, 5))
    const ok = !failing.includes(path)
    return { status: ok ? 200 : 500, ok, json: async () => { stats.active--; return [{ device: 'MA-9001' }] } }
  }
  return { impl, stats }
}

test('前一個完成才送下一個，每一份各回報一次', async () => {
  const { impl, stats } = slowFetch()
  const keys = []
  await fetchOverview(({ key, value }) => { assert.ok(value['MA-9001']); keys.push([key, stats.calls.length]) }, impl)
  assert.deepEqual(stats.calls, PATHS)
  assert.equal(stats.peak, 1)
  assert.deepEqual(keys, [['info', 1], ['last3', 2], ['warnings', 3]]) // 讀完一份就回報，還沒送下一個
})

test('其中一份失敗：其他份照常讀取，不重試', async () => {
  const { impl, stats } = slowFetch([PATHS[1]])
  const results = []
  await fetchOverview(result => results.push(result), impl)
  assert.deepEqual(stats.calls, PATHS)
  assert.deepEqual(results.map(r => r.error?.message), [undefined, 'HTTP 500', undefined])
  assert.equal(results[1].what, '讀取最新 3 筆資料')
})

test('回報伺服器時間（Date 標頭）；沒有時用瀏覽器時間', async () => {
  const run = async headers => {
    const times = []
    await fetchOverview(({ at }) => times.push(at), async () => ({ status: 200, ok: true, headers, json: async () => [] }))
    return times
  }
  const date = 'Sun, 20 Dec 2026 04:00:00 GMT'
  assert.deepEqual(await run(new Headers({ Date: date })), Array(3).fill(Date.parse(date)))
  const before = Date.now()
  for (const headers of [new Headers(), new Headers({ Date: 'x' }), undefined]) {
    for (const at of await run(headers)) assert.ok(at >= before && at <= Date.now())
  }
})
