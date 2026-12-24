// 設備總覽的計算：連線狀態、訊號分級、機台清單與過濾
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { connectionStatus } from '../src/constants/connection.js'
import { signalLevel, signalRanges, STAT_TYPES } from '../src/constants/signalLevels.js'
import { buildDevices, countStatus, filterDevices, infoByDevice, last3ByDevice, warningsByDevice } from '../src/utils/overview.js'

const NOW = Date.parse('2026-12-20T12:00:00+08:00')
const ago = minutes => new Date(NOW - minutes * 60000).toISOString()

test('連線狀態：剛好 30 分鐘、3 小時還算前一級', () => {
  const at = minutes => connectionStatus({ updated_at: ago(minutes) }, NOW)
  assert.deepEqual(at(30), { key: 'online', label: '', ago: '30 分鐘前' })
  assert.equal(at(31).key, 'stale')
  assert.equal(at(180).key, 'stale')
  assert.deepEqual(at(181), { key: 'offline', label: '可能已斷線', ago: '3 小時前' })
  assert.equal(at(60 * 24 * 9).ago, '9 天前')
  assert.equal(at(-5).ago, '0 分鐘前') // 伺服器時間比瀏覽器快
  assert.deepEqual(connectionStatus(undefined, NOW), { key: 'online', label: '', ago: '' })
})

test('訊號分級：門檻含等於；null、-999 沒有等級；0 V 是讀值異常', () => {
  const [voltage, rsrp] = STAT_TYPES
  assert.equal(signalLevel(voltage, 11.7).label, '充足')
  assert.equal(signalLevel(voltage, 9.89).label, '過低')
  assert.equal(signalLevel(voltage, 0).label, '讀值異常')
  assert.equal(signalLevel(rsrp, -80).label, '極佳')
  assert.equal(signalLevel(rsrp, null), null)
  assert.equal(signalLevel(rsrp, -999), null)
  assert.deepEqual(signalRanges(rsrp).map(r => r.text), ['≥ -80', '-90 ～ -80', '-100 ～ -90', '< -100'])
})

const sources = {
  info: infoByDevice([
    { device: 'MB-9002', updated_at: ago(5), voltage: 9.1, firmware_version: 'V1.1.0' },
    { device: 'MA-9001', updated_at: ago(300), voltage: 9.0, firmware_version: 'V0.1.0' },
    { device: 'M@-9000', updated_at: ago(40), voltage: 12, firmware_version: 'V1.1.0' },
  ]),
  last3: last3ByDevice([
    { device: 'MA-9001', data_time: '2026-12-20T01:00:00+00:00' },
    { device: 'MA-9001', data_time: '2026-12-20T03:00:00+00:00' },
    { device: 'MA-9001', data_time: '2026-12-20 02:00:00+00' },
  ]),
  warnings: warningsByDevice([
    { device: 'MB-9002', errorcode_0: 1, firmware_version: 'legacy' },
    { device: 'MB-9002', errorcode_hex: '01'.padEnd(28, '0') + '03', firmware_version: 'V1.1.0' },
    { device: 'MC-9003', errorcode_0: 0 },
  ]),
}
const devices = buildDevices(sources, NOW)

test('機台清單：依編號排序，包含只有警告紀錄的機台；測試機（M@ 開頭）照樣列出', () => {
  assert.deepEqual(devices.map(d => d.device), ['M@-9000', 'MA-9001', 'MB-9002', 'MC-9003'])
  assert.deepEqual(devices[1].last3.map(r => r.data_time.slice(11, 13)), ['03', '02', '01'])
  assert.equal(devices[1].lowBattery.stopped, true)
  assert.equal(devices[2].lowBattery.stopped, false)
  assert.equal(devices[0].warnings, undefined)      // 沒有紀錄
  assert.deepEqual(devices[3].warnings, [])         // 有紀錄、沒有錯誤
  assert.equal(devices[2].warnings.filter(f => f.name === 'DeviceStart').length, 1) // 新舊布局合併
  assert.deepEqual(countStatus(devices), { online: 2, stale: 1, offline: 1 })
})

test('過濾：名稱、版本、連線狀態、電池快用完', () => {
  const all = { online: true, stale: true, offline: true }
  const names = filter => filterDevices(devices, { text: '', status: all, onlyLowBattery: false, ...filter }).map(d => d.device)
  assert.equal(names({}).length, 4)
  assert.deepEqual(names({ text: 'MB' }), ['MB-9002'])
  assert.deepEqual(names({ text: 'V1.1' }), ['M@-9000', 'MB-9002'])
  assert.deepEqual(names({ status: { ...all, offline: false }, onlyLowBattery: true }), ['MB-9002'])
})
