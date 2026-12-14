// src/constants/errorCodes.js 的測試（node 內建 test runner：npm test）
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LEGACY_BITS, isV3Layout, errorCodeBytes, errorFlags, mergeFlags, chartRows, _internal } from '../src/constants/errorCodes.js'

// 改版前 HomePage.vue 的解讀方式（舊布局要與它完全相同）
function oldDecode(data) {
  const errorCode = [0, 1, 2, 3, 4, 5].map(i => Number(data['errorcode_' + i]) || 0)
  return LEGACY_BITS.filter(bit => (errorCode[bit.byte] & bit.mask) !== 0).map(bit => bit.name)
}

function rng(seed) {
  let x = seed
  return () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648 }
}

test('isV3Layout：≥ 0.2.0 才是 v3；legacy、null、解析不了都是舊布局', () => {
  for (const v of ['V0.2.0', '0.2.0', 'V0.2.1', 'V0.10.0', 'V1.0.0', ' V0.3.0 ']) assert.equal(isV3Layout(v), true, v)
  for (const v of ['V0.1.9', 'V0.1.0', 'V0.0.9', 'legacy', null, undefined, '', 'V0.2', 'Vx.y.z', 20]) assert.equal(isV3Layout(v), false, String(v))
})

test('舊布局與改版前的結果相同（隨機 2000 筆，含舊 API、errorcode_hex、legacy、null 欄位）', () => {
  const r = rng(7)
  const pick = () => [0, 0, 0, 1, 2, 4, 8, 16, 32, 64, 128, 255, Math.floor(r() * 256)][Math.floor(r() * 13)]
  for (let n = 0; n < 2000; n++) {
    const codes = Array.from({ length: 7 }, pick)
    const record = { device: 'MA-0001' }
    codes.forEach((v, i) => { if (r() > 0.05) record['errorcode_' + i] = r() > 0.05 ? v : null })
    const mode = Math.floor(r() * 4)
    if (mode >= 1) {
      const full = Array.from({ length: 7 }, (_, i) => Number(record['errorcode_' + i]) || 0).concat(Array(8).fill(0))
      record.errorcode_hex = full.map(b => b.toString(16).padStart(2, '0')).join('')
    }
    if (mode === 2) record.firmware_version = ['legacy', 'V0.1.0', 'V0.0.8'][Math.floor(r() * 3)]
    if (mode === 3) record.firmware_version = null
    assert.deepEqual(errorFlags(record).map(f => f.name), oldDecode(record))
  }
})

test('舊布局忽略保留位元與 byte 18', () => {
  const record = { errorcode_hex: '0000800000c0ff' + '00'.repeat(8), firmware_version: 'V0.1.0' }
  assert.deepEqual(errorFlags(record), [])
})

test('errorCodeBytes：有 hex 用 hex（長度不固定），不合法的 hex 退回 errorcode_0..6', () => {
  assert.deepEqual(errorCodeBytes({ errorcode_hex: '01ff' + '00'.repeat(14) }).length, 16)
  assert.deepEqual(errorCodeBytes({ errorcode_hex: 'xyz', errorcode_0: 3 }), [3, 0, 0, 0, 0, 0, 0])
  assert.deepEqual(errorCodeBytes({ errorcode_hex: 'abc', errorcode_1: 2 }), [0, 2, 0, 0, 0, 0, 0])
  assert.deepEqual(errorCodeBytes({}), [0, 0, 0, 0, 0, 0, 0])
})

function hexWith(bits, extra = {}) {
  const bytes = Array(15).fill(0)
  for (const index of bits) bytes[Math.floor(index / 8)] |= 1 << (index % 8)
  for (const [byte, value] of Object.entries(extra)) bytes[byte] = value
  return bytes.map(b => b.toString(16).padStart(2, '0')).join('')
}

test('v3：byte 12～14 改成六合一意義（同一個 index 新舊布局名稱不同）', () => {
  const hex = hexWith([15, 17, 13])
  const legacy = errorFlags({ device: 'MA-0001', errorcode_hex: hex, firmware_version: 'V0.1.0' }).map(f => f.name)
  const v3 = errorFlags({ device: 'MA-0001', errorcode_hex: hex, firmware_version: 'V0.2.0' }).map(f => f.name)
  assert.deepEqual(legacy, ['IOT_HttpInitFail', 'IOT_LocalFileLenFail', 'IOT_Server599'])
  assert.deepEqual(v3, ['IOT_disconnectWhenPostRequests', 'IOT_dataLenFail', 'IOT_serverFailButPass'])
})

test('v3：意義相同的位元沿用舊名稱（合併時只列一次）', () => {
  const legacy = errorFlags({ errorcode_0: 1, errorcode_3: 1 })
  const v3 = errorFlags({ device: 'MA-0001', errorcode_hex: hexWith([0, 24, 46]), firmware_version: 'V0.2.0' })
  assert.deepEqual(v3.map(f => f.name), ['DeviceStart', 'SD_RuntimeWriteFail', 'LocalFileInvalid'])
  assert.deepEqual(mergeFlags([legacy, v3]).map(f => f.name), ['DeviceStart', 'SD_RuntimeWriteFail', 'LocalFileInvalid'])
})

test('v3：借用位元依 DeviceID 字首選名稱', () => {
  const hex = hexWith([57, 63])
  assert.deepEqual(errorFlags({ device: 'MA-0001', errorcode_hex: hex, firmware_version: 'V0.2.0' }).map(f => f.name), ['UltrasoundFail', 'PressureFail'])
  assert.deepEqual(errorFlags({ device: 'SB-0023', errorcode_hex: hex, firmware_version: 'V0.2.0' }).map(f => f.name), ['RangeSensorNoReply', 'AnalogTurbidityFail'])
})

test('v3：ErrorCode_13 是檢查點數值，不當位元；未知位元照原樣顯示', () => {
  const flags = errorFlags({ device: 'MA-0001', errorcode_hex: hexWith([40, 114, 119], { 13: 5 }) + '80', firmware_version: 'V0.2.0' })
  assert.deepEqual(flags.map(f => f.name), ['Unknown_40', 'AbnormalResetCheckpoint_5', 'Unknown_114', 'Unknown_119', 'Unknown_127'])
  assert.match(flags[1].label, /採樣存檔完成/)
  const unknownCp = errorFlags({ device: 'MA-0001', errorcode_hex: hexWith([], { 13: 99 }), firmware_version: 'V0.2.0' })
  assert.match(unknownCp[0].label, /99（未知編號）/)
})

test('v3 位元表：index 不重複、不落在 ErrorCode_13、名稱不重複（借用位元除外）', () => {
  const { V3_BY_INDEX, BORROWED_BITS } = _internal
  const names = new Set()
  for (const [index, bit] of V3_BY_INDEX) {
    assert.equal(bit.index, index)
    assert.ok(index < 104 || index >= 112, `index ${index} 在 ErrorCode_13`)
    assert.ok(!(index in BORROWED_BITS))
    assert.ok(!names.has(bit.name), bit.name)
    names.add(bit.name)
  }
  // 舊布局 index 與 byte／mask 一致
  for (const bit of LEGACY_BITS) assert.equal(bit.index, bit.byte * 8 + Math.log2(bit.mask))
})

test('mergeFlags：同 key 只留一個，依 order 排序', () => {
  const a = errorFlags({ errorcode_2: 4 })
  const b = errorFlags({ errorcode_0: 1, errorcode_2: 4 })
  assert.deepEqual(mergeFlags([a, b]).map(f => f.name), ['DeviceStart', 'IOT_Server597'])
  assert.deepEqual(mergeFlags([]), [])
})

// 改版前 HomePage.vue 的 ERROR_CODE_BITS（git ef131c0）：[name, byte, mask]，獨立於新程式的快照
const BEFORE = [['DeviceStart',0,0b00000001],['RTC_Reset',0,0b00000010],['IOT_AtNoResponse',0,0b00000100],['IOT_SignalFail',0,0b00001000],['IOT_NetFlowRetryExhausted',0,0b00010000],['SD_InitFail',0,0b00100000],['DataAbandonByAge',0,0b01000000],['ErrorCodeFileRebuilt',0,0b10000000],['DataAbandonByServerReject',1,0b00000001],['IOT_IpOrCpsiFail',1,0b00000010],['IOT_NetRegisterFail',1,0b00000100],['IOT_HttpRetryExhausted',1,0b00001000],['IOT_UploadAnyFail',1,0b00010000],['IOT_HttpInitFail',1,0b00100000],['IOT_Modem600NotHttp',1,0b01000000],['IOT_LocalFileLenFail',1,0b10000000],['IOT_Server598',2,0b00000001],['IOT_Server599',2,0b00000010],['IOT_Server597',2,0b00000100],['IOT_HttpActionTimeout',2,0b00001000],['IOT_ResponseAllocFail',2,0b00010000],['IOT_OtherFail',2,0b00100000],['IOT_FileOpenOrMoveFail',2,0b01000000],['SD_RuntimeWriteFail',3,0b00000001],['SD_DegradedMode',3,0b00000010],['WakeTimeLimitHit',3,0b00000100],['SubtaskTimeout',3,0b00001000],['RTC_Untrusted',3,0b00010000],['RestartDegraded',3,0b00100000],['TaskCreateFail',3,0b01000000],['TempFileCleaned',3,0b10000000],['GPS_CommandFail',4,0b00000001],['GPS_Timeout',4,0b00000010],['GPS_ManualSkip',4,0b00000100],['ServerTimeRejected',4,0b00001000],['ModemNetworkError',4,0b00010000],['UploadRetryExhausted',4,0b00100000],['ConfigFieldDefaulted',4,0b01000000],['ConfigWriteFail',4,0b10000000],['ModemDnsError',5,0b00000010],['PreopenAbandoned',5,0b00000100],['SleepCountdownCapped',5,0b00001000],['ForcedKillInLock',5,0b00010000],['DataAbandonByBufferFull',5,0b00100000]]

test('LEGACY_BITS 與改版前的位元表（名稱、byte、mask、順序）完全相同', () => {
  assert.deepEqual(LEGACY_BITS.map(b => [b.name, b.byte, b.mask]), BEFORE)
})

test('errorCodeBytes：空字串或不到 7 bytes 的 hex 退回 errorcode_0..6（警告不會消失）', () => {
  assert.deepEqual(errorFlags({ errorcode_hex: '', errorcode_5: 32 }).map(f => f.name), ['DataAbandonByBufferFull'])
  assert.deepEqual(errorCodeBytes({ errorcode_hex: '00', errorcode_0: 1 }), [1, 0, 0, 0, 0, 0, 0])
  assert.deepEqual(errorCodeBytes({ errorcode_hex: '0102030405060g', errorcode_0: 9 })[0], 9)
})

test('chartRows：舊布局位元的 y 值與改版前相同（ERROR_CODE_BITS 序號），其他排在後面', () => {
  const rows = chartRows(errorFlags({ errorcode_5: 32, errorcode_0: 1 }))
  assert.equal(rows.get('DataAbandonByBufferFull'), 44)
  assert.equal(rows.get('DeviceStart'), 1)
  const v3 = errorFlags({ device: 'MA-0001', errorcode_hex: hexWith([0, 15, 80]), firmware_version: 'V0.2.0' })
  const r3 = chartRows(v3)
  assert.equal(r3.get('DeviceStart'), 1)
  assert.equal(r3.get('IOT_dataLenFail'), 45)
  assert.equal(r3.get('BatteryLow'), 46)
})
