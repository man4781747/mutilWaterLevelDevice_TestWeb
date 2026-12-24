// src/api/index.js：網址與回應檢查
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fetchJson } from '../src/api/fetchJson.js'
import { getDeviceInfo, getHistory, getWarningHistory } from '../src/api/index.js'

function fake(body) {
  const impl = async path => {
    impl.calls.push(path)
    return { status: 200, ok: true, json: async () => body }
  }
  impl.calls = []
  return impl
}
const QUERY = { device: 'M@-9000', start: '2026-02-27', end: '2026-02-28', maxNum: 200 }

test('歷史查詢：台灣日期轉成帶時區的範圍（結束不含），+ 有編碼', async () => {
  const f = fake({ result: 'success', data: { header: [], data: [{ device: 'x' }] } })
  assert.deepEqual(await getHistory(QUERY, f), [{ device: 'x' }])
  assert.equal(f.calls[0], '/api/data?machine_id=M%40-9000&maxLimit=200&startDate=2026-02-27T00%3A00%3A00%2B08%3A00&endDate=2026-03-01T00%3A00%3A00%2B08%3A00&reverse=true')
  const w = fake([])
  await getWarningHistory(QUERY, w)
  assert.equal(w.calls[0], '/api/device_warning/M%40-9000?start_time=2026-02-27T00%3A00%3A00%2B08%3A00&end_time=2026-03-01T00%3A00%3A00%2B08%3A00')
})

test('HTTP 200 但 result 是 fail：丟出伺服器給的訊息，不當成沒有資料', async () => {
  await assert.rejects(getHistory(QUERY, fake({ result: 'fail', data: '查詢失敗' })), { message: '查詢失敗' })
  await assert.rejects(getHistory(QUERY, fake({ result: 'fail' })), { message: '伺服器沒有回傳成功' })
})

test('格式不對也是錯誤', async () => {
  for (const body of [null, {}, { result: 'success' }, { result: 'success', data: 'x' }]) {
    await assert.rejects(getHistory(QUERY, fake(body)))
  }
  await assert.rejects(getDeviceInfo(fake({ detail: 'x' })), { message: '伺服器回應的格式不正確' })
})

test('逾時：放棄等待並說明', async () => {
  const hang = (path, { signal }) => new Promise((resolve, reject) => {
    const keepAlive = setTimeout(() => {}, 1000)
    signal.addEventListener('abort', () => { clearTimeout(keepAlive); reject(signal.reason) })
  })
  await assert.rejects(fetchJson('/api/data', hang, 20), /沒有完成回應/)
})
