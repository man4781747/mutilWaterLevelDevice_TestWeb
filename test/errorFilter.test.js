// 用 1 小時內的錯誤過濾機台：分組、台數、選項、與其他條件取交集
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { errorFlags } from '../src/constants/errorCodes.js'
import { errorChoiceOf, errorChoices, matchesErrorChoices, pickOnly } from '../src/utils/errorFilter.js'
import { buildDevices, explainFilter, filterDevices, RECENT_UPLOAD_MS, recentUploads, warningsByDevice } from '../src/utils/overview.js'

const LEGACY = 'legacy'
const V3 = 'V1.1.0'
/** 只有第 index 個位元是 1 的 errorcode_hex；checkpoint 是 ErrorCode_13 的數值 */
function hex(indexes, checkpoint = 0) {
  const bytes = Array(15).fill(0)
  for (const index of indexes) bytes[index >> 3] |= 1 << (index & 7)
  bytes[13] = checkpoint
  return bytes.map(byte => byte.toString(16).padStart(2, '0')).join('')
}
const row = (device, firmware_version, indexes, checkpoint) => ({ device, firmware_version, errorcode_hex: hex(indexes, checkpoint) })
const choice = (firmware, index) => errorChoiceOf(errorFlags(row('MA-1', firmware, [index]))[0])

const REBOOT = choice(V3, 0)
const LENGTH = choice(V3, 15)
const CHECKPOINT = errorChoiceOf(errorFlags(row('MA-1', V3, [], 5))[0])

const warnings = warningsByDevice([
  row('A', LEGACY, [0, 17]),
  row('A', V3, [0, 15]), // 同一台同時有新舊格式
  row('B', V3, [0], 5),
  row('C', V3, [], 9),
])
const ALL = { online: true, stale: true, offline: true }
const devices = ['A', 'B', 'C', 'D', 'E'].map((device, i) => ({
  device, info: { firmware_version: V3 }, warnings: warnings[device], errorStatus: warnings[device] ? 'any' : device === 'D' ? 'none' : 'unknown', status: { key: i === 1 ? 'offline' : 'online' }, lowBattery: device === 'A' ? {} : null,
}))
const names = (filter = {}) => filterDevices(devices, { text: '', status: ALL, onlyLowBattery: false, errors: [], ...filter }).map(item => item.device).join('')

test('新舊格式中文名稱相同的歸在一起，key 不同也一樣；檢查點不分編號；開機原因、未知位元分開', () => {
  assert.equal(choice(LEGACY, 0), REBOOT)
  assert.notEqual(errorFlags(row('A', LEGACY, [17]))[0].key, errorFlags(row('A', V3, [15]))[0].key)
  assert.equal(choice(LEGACY, 17), LENGTH)
  assert.equal(errorChoiceOf(errorFlags(row('A', V3, [], 200))[0]), CHECKPOINT)
  const v3 = errorFlags({ device: 'MA-1', firmware_version: V3, errorcode_hex: 'ff'.repeat(18) })
  const groups = new Set(v3.map(errorChoiceOf))
  assert.equal(groups.size, new Set(v3.map(flag => flag.label)).size) // 只有檢查點換名稱，其他沒有併在一起
  assert.ok([...groups].filter(id => id.includes('開機原因')).length > 3)
  assert.ok([...groups].filter(id => id.includes('未知位元')).length > 3)
})

test('選單：一台只算一次、台數多的在前；三種固定選項分開算', () => {
  const { fixed, errors } = errorChoices(devices, [])
  assert.deepEqual(fixed.map(c => [c.id, c.count]), [['any', 3], ['none', 1], ['unknown', 1]])
  assert.deepEqual(errors.map(c => c.count), [2, 2, 1])
  assert.deepEqual(new Set(errors.slice(0, 2).map(c => c.id)), new Set([REBOOT, CHECKPOINT]))
  assert.equal(errors[2].id, LENGTH)
})

test('選到的錯誤已經沒有機台出現：選項保留、台數 0、不顯示任何機台', () => {
  const gone = choice(V3, 5)
  assert.deepEqual(errorChoices(devices, [gone, 'any']).errors.at(-1), { id: gone, name: gone.slice(6), count: 0 })
  assert.equal(names({ errors: [gone] }), '')
})

test('複選是符合任一個；沒有錯誤資料的機台不算沒有錯誤', () => {
  assert.equal(names(), 'ABCDE')
  assert.equal(names({ errors: ['any'] }), 'ABC')
  assert.equal(names({ errors: ['none'] }), 'D')
  assert.equal(names({ errors: ['unknown'] }), 'E')
  assert.equal(names({ errors: [REBOOT] }), 'AB')
  assert.equal(names({ errors: [LENGTH, CHECKPOINT, 'none'] }), 'ABCD')
  assert.equal(matchesErrorChoices({ warnings: undefined, errorStatus: 'unknown' }, ['any', 'none', REBOOT]), false)
})

test('和名稱、連線狀態、電池同時成立；說明每個條件單獨符合幾台', () => {
  const filter = { text: 'A', status: { ...ALL, offline: false }, onlyLowBattery: true, errors: [CHECKPOINT] }
  assert.equal(names(filter), '')
  assert.equal(names({ ...filter, errors: [REBOOT] }), 'A')
  assert.deepEqual(explainFilter(devices, filter).map(r => r.count), [1, 4, 1, 2])
  assert.match(explainFilter(devices, filter).map(r => r.label).join('｜'), /「A」｜連線狀態是連線中或稍久沒連線｜電池快用完｜1 小時內錯誤選「異常重開時的檢查點/)
  assert.deepEqual(explainFilter(devices, { text: '', status: ALL, onlyLowBattery: false, errors: [] }), [])
  assert.equal(explainFilter(devices, { text: '', status: {}, onlyLowBattery: false, errors: [] })[0].label, '連線狀態全部關閉')
})

test('點錯誤標籤：只用這一種；已經只選這一種時取消', () => {
  assert.deepEqual(pickOnly(['any', LENGTH], REBOOT), [REBOOT])
  assert.deepEqual(pickOnly([REBOOT, LENGTH], REBOOT), [REBOOT])
  assert.deepEqual(pickOnly([REBOOT], REBOOT), [])
})

const AT = Date.parse('2026-12-20T12:00:00+08:00')
const uploaded = ms => ({ firmware_version: V3, updated_at: new Date(AT - ms).toISOString() })
const statusOf = (info, { rows = [], recent = recentUploads({ A: info }, AT) } = {}) =>
  buildDevices({ info: { A: info }, last3: {}, warnings: warningsByDevice(rows), recent }, AT)[0].errorStatus

test('錯誤 API 不列出沒有錯誤的機台：55 分鐘內有上傳才算沒有錯誤', () => {
  assert.equal(RECENT_UPLOAD_MS, 55 * 60000)
  assert.equal(statusOf(uploaded(3 * 60000)), 'none')
  assert.equal(statusOf(uploaded(RECENT_UPLOAD_MS)), 'none')
  assert.equal(statusOf(uploaded(RECENT_UPLOAD_MS + 1)), 'unknown')
  assert.equal(statusOf(uploaded(59 * 60000)), 'unknown')
  assert.equal(statusOf(uploaded(9 * 86400000)), 'unknown')
  assert.equal(statusOf(uploaded(3 * 60000), { rows: [row('A', V3, [0])] }), 'any')
  assert.equal(statusOf(uploaded(58 * 60000), { rows: [row('A', V3, [0])] }), 'any')
})

test('無法確認的都不算沒有錯誤：時間在未來、不能解析、沒有韌體版本、機台資訊沒讀到', () => {
  assert.equal(statusOf(uploaded(-60000)), 'unknown')
  assert.equal(statusOf(uploaded(-900)), 'none') // Date 標頭只到秒
  assert.equal(statusOf({ firmware_version: V3, updated_at: 'x' }), 'unknown')
  assert.equal(statusOf({ firmware_version: V3 }), 'unknown')
  assert.equal(statusOf({ ...uploaded(60000), firmware_version: null }), 'unknown')
  assert.equal(statusOf(uploaded(60000), { recent: [] }), 'unknown')
  assert.equal(statusOf(uploaded(60000), { rows: [row('A', V3, [])] }), 'unknown') // 有紀錄卻解不出錯誤
})
