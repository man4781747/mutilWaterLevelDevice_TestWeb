// src/constants/battery.js 的測試（node 內建 test runner：npm test）
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lowBatteryAlert, lowVoltageThreshold, isImplausibleVoltage, LOW_VOLTAGE_DEFAULT, MIN_PLAUSIBLE_VOLTAGE } from '../src/constants/battery.js'

const ONLINE = { key: 'online', ago: '5 分鐘前' }
const STALE = { key: 'stale', ago: '45 分鐘前' }
const OFFLINE = { key: 'offline', ago: '6 天前' }
const UNKNOWN = { key: 'online', ago: '' }   // updated_at 沒有或不能解析

test('門檻：低於才警示，剛好等於不警示；數字字串也能判斷', () => {
  assert.equal(LOW_VOLTAGE_DEFAULT, 9.2)
  assert.equal(lowBatteryAlert('MA-0012', 9.2, ONLINE), null)
  assert.equal(lowBatteryAlert('MA-0012', 12.36, OFFLINE), null)
  assert.equal(lowBatteryAlert('MA-0012', 9.19, ONLINE).voltage, 9.19)
  assert.equal(lowBatteryAlert('MA-0012', '8.88', ONLINE).voltage, 8.88)
})

test('沒有資料或不合理的電壓不當成低電壓', () => {
  for (const value of [null, undefined, '', 'abc', NaN, -999, 0, '0', -1, 3.3, MIN_PLAUSIBLE_VOLTAGE - 0.01]) {
    assert.equal(lowBatteryAlert('MA-0012', value, ONLINE), null, String(value))
    assert.equal(lowBatteryAlert('MA-0012', value, OFFLINE), null, String(value))
  }
  assert.notEqual(lowBatteryAlert('MA-0012', MIN_PLAUSIBLE_VOLTAGE, ONLINE), null)
})

test('isImplausibleVoltage：0 是讀值異常，沒有資料不是', () => {
  assert.equal(isImplausibleVoltage(0), true)
  assert.equal(isImplausibleVoltage(8.88), false)
  assert.equal(isImplausibleVoltage(null), false)
  assert.equal(isImplausibleVoltage(-999), false)
})

test('分得出已停止上傳、仍在上傳、稍久沒連線、不知道連線時間', () => {
  const stopped = lowBatteryAlert('MA-0012', 8.88, OFFLINE)
  assert.equal(stopped.stopped, true)
  assert.equal(stopped.title, '電池可能已用完')
  assert.equal(stopped.detail, '最後一次回報 8.88 V，之後停止上傳（6 天前）')

  const uploading = lowBatteryAlert('MA-0012', 8.88, ONLINE)
  assert.equal(uploading.stopped, false)
  assert.equal(uploading.title, '電池快用完')
  assert.equal(uploading.detail, '最新電壓 8.88 V，仍在上傳（5 分鐘前）')

  const stale = lowBatteryAlert('MA-0012', 8.88, STALE)
  assert.equal(stale.stopped, false)
  assert.equal(stale.detail, '最新電壓 8.88 V，稍久沒連線（45 分鐘前）')

  assert.equal(lowBatteryAlert('MA-0012', 8.88, UNKNOWN).detail, '最新電壓 8.88 V')
})

test('依機台覆寫門檻', () => {
  const overrides = { 'MA-0012': 9.8 }
  assert.equal(lowVoltageThreshold('MA-0012', overrides), 9.8)
  assert.equal(lowVoltageThreshold('MA-0013', overrides), LOW_VOLTAGE_DEFAULT)
  assert.equal(lowVoltageThreshold('toString', overrides), LOW_VOLTAGE_DEFAULT)
  assert.equal(lowBatteryAlert('MA-0012', 9.5, ONLINE, overrides).threshold, 9.8)
  assert.equal(lowBatteryAlert('MA-0013', 9.5, ONLINE, overrides), null)
})
