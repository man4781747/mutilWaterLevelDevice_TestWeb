// src/api/fetchJson.js 的測試（node 內建 test runner：npm test）
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fetchJson, errorText, BusyError, BUSY_MESSAGE } from '../src/api/fetchJson.js'

function fakeFetch(status, body = {}) {
  const calls = []
  const impl = async (path) => {
    calls.push(path)
    return { status, ok: status >= 200 && status < 300, json: async () => body }
  }
  impl.calls = calls
  return impl
}

test('200：回傳 JSON', async () => {
  const f = fakeFetch(200, { data: [1] })
  assert.deepEqual(await fetchJson('/api/data?x=1', f), { data: [1] })
})

test('429：丟出 BusyError，訊息固定，且只呼叫一次（不自動重試）', async () => {
  const f = fakeFetch(429)
  await assert.rejects(fetchJson('/api/data?x=1', f), (e) => {
    assert.ok(e instanceof BusyError)
    assert.equal(e.busy, true)
    assert.equal(e.message, '伺服器忙碌中，請稍後再試')
    return true
  })
  assert.equal(f.calls.length, 1)
})

test('其他 API 的 429 也一樣', async () => {
  for (const p of ['/api/device_info', '/api/last3data', '/api/device_waring_in_onehour', '/api/device_warning/MA-0001']) {
    await assert.rejects(fetchJson(p, fakeFetch(429)), BusyError, p)
  }
})

test('非 429 的錯誤維持 HTTP 狀態訊息（不當成忙碌）', async () => {
  for (const s of [400, 404, 500, 503]) {
    await assert.rejects(fetchJson('/api/data', fakeFetch(s)), (e) => {
      assert.ok(!(e instanceof BusyError))
      assert.ok(!e.busy)
      assert.equal(e.message, `HTTP ${s}`)
      return true
    }, String(s))
  }
})

test('errorText：忙碌只顯示固定訊息；其他維持原格式', () => {
  assert.equal(errorText('查詢歷史資料', new BusyError()), BUSY_MESSAGE)
  assert.equal(errorText('查詢歷史資料', new Error('HTTP 500')), '查詢歷史資料失敗：HTTP 500')
})
