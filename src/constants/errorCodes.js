// ErrorCode 位元表與解讀（規格：meta repo specs/error-code.md、specs/cloud-api.md「ErrorCode 欄位（v3）」）。
// 位元只在這個檔案定義一次；畫面上的警告標籤、一小時警告、警告圖表都由這裡產生。
//
// index = ErrorCode 序號 × 8 + bit：ErrorCode_0（封包 byte 12）bit 0～7 → index 0～7，…，ErrorCode_6（byte 18）→ 48～55；
// v3 的 ErrorCode_7..14（封包 byte 20～27；byte 19 是長度、不佔 index）→ 56～119。
//
// 有兩份位元表，依「每一列」的 firmware_version 選（不用機台目前的版本）：
// - 舊布局（韌體 < 0.2.0，或 firmware_version 是 'legacy'、null、解析不了）：LEGACY_BITS，只看 byte 12～17 有寫入點的位元，
//   其餘（保留位元、byte 18、補的 0）照舊忽略。
// - v3 布局（韌體 ≥ 0.2.0）：V3_BITS，位置與意義同六合一；認不得的位元照原樣顯示成「未知位元」；
//   ErrorCode_13（byte 26）是檢查點數值，不當位元解析。

/**
 * 舊布局（韌體 0.0.x、0.1.x）：名稱採韌體「ErrorCode 擴充提案」的新名稱（D-128）；
 * label 是實際的寫入條件，要同時符合韌體 0.0.x 與 0.1.0。byte 15～17（errorcode_3～5）是 0.1.0 起的新位元，舊韌體一律為 0。
 * 不列出：保留位元（byte 14 bit 7、byte 17 bit 6～7、byte 18）、沒有寫入點的 SleepBoundarySkipped（byte 17 bit 0）。
 */
export const LEGACY_BITS = [
  { name: 'DeviceStart',               byte: 0, mask: 0b00000001, label: '非 Timer 喚醒（重開機）' },
  { name: 'RTC_Reset',                 byte: 0, mask: 0b00000010, label: '校時偏差超過 600 秒' },
  { name: 'IOT_AtNoResponse',          byte: 0, mask: 0b00000100, label: '數據機無 AT 回應' },
  { name: 'IOT_SignalFail',            byte: 0, mask: 0b00001000, label: '讀不到訊號強度' },
  { name: 'IOT_NetFlowRetryExhausted', byte: 0, mask: 0b00010000, label: '連網流程 3 次都失敗，沒有送出資料' },
  { name: 'SD_InitFail',               byte: 0, mask: 0b00100000, label: '開機時 SD 卡初始化失敗' },
  { name: 'DataAbandonByAge',          byte: 0, mask: 0b01000000, label: '待傳資料過舊或過多，被刪除' },
  { name: 'ErrorCodeFileRebuilt',      byte: 0, mask: 0b10000000, label: 'ErrorCode 紀錄檔重建' },
  { name: 'DataAbandonByServerReject', byte: 1, mask: 0b00000001, label: '伺服器多次拒收，資料被刪除' },
  { name: 'IOT_IpOrCpsiFail',          byte: 1, mask: 0b00000010, label: '拿不到 IP 或讀不到 CPSI' },
  { name: 'IOT_NetRegisterFail',       byte: 1, mask: 0b00000100, label: '網路註冊、APN 設定或 GPS 失敗' },
  { name: 'IOT_HttpRetryExhausted',    byte: 1, mask: 0b00001000, label: 'HTTP 3 次都失敗，放棄上傳' },
  { name: 'IOT_UploadAnyFail',         byte: 1, mask: 0b00010000, label: '上傳過程有失敗' },
  { name: 'IOT_HttpInitFail',          byte: 1, mask: 0b00100000, label: 'HTTP 初始化失敗' },
  { name: 'IOT_Modem600NotHttp',       byte: 1, mask: 0b01000000, label: '數據機回報 600' },
  { name: 'IOT_LocalFileLenFail',      byte: 1, mask: 0b10000000, label: '待傳檔案長度錯誤' },
  { name: 'IOT_Server598',             byte: 2, mask: 0b00000001, label: '伺服器回覆 598（校驗錯誤）' },
  { name: 'IOT_Server599',             byte: 2, mask: 0b00000010, label: '伺服器回覆 599（長度錯誤）' },
  { name: 'IOT_Server597',             byte: 2, mask: 0b00000100, label: '伺服器回覆 597（解析失敗）' },
  { name: 'IOT_HttpActionTimeout',     byte: 2, mask: 0b00001000, label: 'HTTP 等不到結果' },
  { name: 'IOT_ResponseAllocFail',     byte: 2, mask: 0b00010000, label: '回應記憶體配置失敗' },
  { name: 'IOT_OtherFail',             byte: 2, mask: 0b00100000, label: '其他上傳失敗' },
  { name: 'IOT_FileOpenOrMoveFail',    byte: 2, mask: 0b01000000, label: '檔案開啟或搬移失敗' },
  { name: 'SD_RuntimeWriteFail',       byte: 3, mask: 0b00000001, label: '清醒中 SD 寫入失敗' },
  { name: 'SD_DegradedMode',           byte: 3, mask: 0b00000010, label: 'SD 降級模式（資料暫存 LittleFS）' },
  { name: 'WakeTimeLimitHit',          byte: 3, mask: 0b00000100, label: '清醒時間到期，強制休眠' },
  { name: 'SubtaskTimeout',            byte: 3, mask: 0b00001000, label: '採樣或感測工作逾時' },
  { name: 'RTC_Untrusted',             byte: 3, mask: 0b00010000, label: '開機時 RTC 時間不可信' },
  { name: 'RestartDegraded',           byte: 3, mask: 0b00100000, label: '連續異常重啟，降級運作' },
  { name: 'TaskCreateFail',            byte: 3, mask: 0b01000000, label: '工作建立失敗（記憶體不足）' },
  { name: 'TempFileCleaned',           byte: 3, mask: 0b10000000, label: '清除上次中斷的暫存檔' },
  { name: 'GPS_CommandFail',           byte: 4, mask: 0b00000001, label: 'GPS 啟動指令失敗' },
  { name: 'GPS_Timeout',               byte: 4, mask: 0b00000010, label: 'GPS 10 分鐘定不到' },
  { name: 'GPS_ManualSkip',            byte: 4, mask: 0b00000100, label: 'GPS 定位被手動略過' },
  { name: 'ServerTimeRejected',        byte: 4, mask: 0b00001000, label: '伺服器時間不合理，沒有校時' },
  { name: 'ModemNetworkError',         byte: 4, mask: 0b00010000, label: '數據機回報 601（網路錯誤）' },
  { name: 'UploadRetryExhausted',      byte: 4, mask: 0b00100000, label: '3 次上傳都失敗，資料留到下次' },
  { name: 'ConfigFieldDefaulted',      byte: 4, mask: 0b01000000, label: '設定檔欄位改用預設值' },
  { name: 'ConfigWriteFail',           byte: 4, mask: 0b10000000, label: '設定檔寫入失敗' },
  { name: 'ModemDnsError',             byte: 5, mask: 0b00000010, label: '數據機回報 603（DNS 錯誤）' },
  { name: 'PreopenAbandoned',          byte: 5, mask: 0b00000100, label: '放棄濁度預開' },
  { name: 'SleepCountdownCapped',      byte: 5, mask: 0b00001000, label: '休眠倒數超過上限，被截短' },
  { name: 'ForcedKillInLock',          byte: 5, mask: 0b00010000, label: '強制結束持鎖中的工作' },
  { name: 'DataAbandonByBufferFull',   byte: 5, mask: 0b00100000, label: 'SD 失效期間暫存超過 20 筆，刪除最舊資料' },
].map(bit => ({ ...bit, index: bit.byte * 8 + Math.log2(bit.mask) }))

const LEGACY_BY_INDEX = new Map(LEGACY_BITS.map(bit => [bit.index, bit]))

/**
 * v3 布局（韌體 ≥ 0.2.0）：位置與意義同六合一（specs/error-code.md「byte 12～14 在 v3 的意義」、byte 15～27）。
 * 意義與舊布局相同的位元沿用上面的名稱（同名的位元在一小時警告只列一次）；意義改了的用六合一名稱。
 * 不列出（複合式固定 0，出現時顯示成未知位元）：SleepBoundarySkipped（index 40）、RainFault（114）、UnexpectedState（115）、保留位元。
 */
const V3_ONLY_BITS = [
  // errorcode_1（byte 13）：意義改了的位元
  { index: 8,  name: 'SomeDataAbandonByLen',           label: '資料被捨棄（伺服器 597 拒收第 7 次，或待傳檔壞掉）' },
  { index: 13, name: 'IOT_disconnectWhenPostRequests', label: 'HTTPINIT／HTTPPARA 失敗或回應記憶體配置失敗' },
  { index: 14, name: 'IOT_600Fail',                    label: '數據機回報 600 以上（含 601、603）' },
  { index: 15, name: 'IOT_dataLenFail',                label: '伺服器回覆 599（長度錯誤）' },
  // errorcode_2（byte 14）
  { index: 17, name: 'IOT_serverFailButPass',          label: '伺服器回覆 597（拒收，累計）' },
  { index: 18, name: 'IOT_serverUnknowFail',           label: '伺服器回覆其他 4xx／5xx 或回應不合法' },
  { index: 20, name: 'TOT_setDataBufferFail',          label: 'HTTPDATA 沒有回 DOWNLOAD' },
  { index: 21, name: 'TOT_putDataBufferFail',          label: '寫入封包後沒有回 OK' },
  { index: 22, name: 'TOT_postCommandFail',            label: 'HTTPACTION=1 指令失敗' },
  { index: 23, name: 'LocalFileAccessFail',            label: '待傳檔打不開或刪不掉，這次跳過（檔案保留）' },
  // errorcode_5（byte 17）bit 6、7
  { index: 46, name: 'LocalFileInvalid',               label: '待傳檔檔名、長度或 CRC 不符，已刪除' },
  { index: 47, name: 'AbnormalReset',                  label: '異常重開（當機、看門狗或電壓不足）' },
  // errorcode_6（byte 18）：開機原因與 coredump；index 52 WifiSwStuck 不是開機原因
  { index: 48, name: 'ResetPanic',                     label: '開機原因：程式當機（Panic）' },
  { index: 49, name: 'ResetTaskWdt',                   label: '開機原因：Task 看門狗' },
  { index: 50, name: 'ResetIntWdt',                    label: '開機原因：中斷或其他看門狗' },
  { index: 51, name: 'ResetBrownout',                  label: '開機原因：電壓不足（Brownout）' },
  { index: 52, name: 'WifiSwStuck',                    label: 'WIFI_SW 卡在 HIGH，開機忽略維護模式開關' },
  { index: 53, name: 'ResetPowerOn',                   label: '開機原因：上電' },
  { index: 54, name: 'ResetUnknown',                   label: '開機原因：無法判定' },
  { index: 55, name: 'CoredumpFound',                  label: '發現上次當機的 coredump' },
  // ErrorCode_7（byte 20）：感測器；index 57、63 是借用位元，名稱依產品（BORROWED_BITS）
  { index: 56, name: 'RangeFail',                      label: '雷達測距有效樣本不足' },
  { index: 58, name: 'SpeedFail',                      label: '雷達測速有效樣本不足' },
  { index: 59, name: 'TurbidityNtuFail',               label: '濁度 NTU（RS485）讀取失敗' },
  { index: 60, name: 'TurbiditySsFail',                label: '濁度 mg/L（RS485）讀取失敗' },
  { index: 61, name: 'TurbidityNotPowered',            label: '濁度電源未開，略過讀取' },
  { index: 62, name: 'ImuFail',                        label: '九軸感測器逾時或讀值全 0' },
  // ErrorCode_8（byte 21）：儲存與檔案
  { index: 64, name: 'SampleLost',                     label: 'SD 與 LittleFS 都寫不進，這筆資料遺失' },
  { index: 65, name: 'CsvWriteFail',                   label: 'CSV 寫入失敗' },
  { index: 66, name: 'PendingWriteFail',               label: 'SD 降級時 LittleFS 暫存寫入失敗' },
  { index: 67, name: 'SdRemountRecovered',             label: '存檔失敗，重新掛載 SD 後成功' },
  { index: 68, name: 'LittleFsGateTimeout',            label: '等待 LittleFS 操作閘門逾時' },
  { index: 69, name: 'ConfigRestoredFromBackup',       label: '設定檔改用 LittleFS 備份並重寫 SD' },
  { index: 70, name: 'ConfigAllDefaults',              label: '設定檔與備份都不能用，全部用預設值' },
  { index: 71, name: 'PendingRestoreFail',             label: '開機把暫存搬回 SD 部分失敗' },
  // ErrorCode_9（byte 22）：時間（bit 0～4 同時設 RTC_Untrusted）
  { index: 72, name: 'RtcReadFail',                    label: '開機讀不到 RTC（DS3231）' },
  { index: 73, name: 'RtcOscStopped',                  label: 'RTC 停振（備用電池沒電，要派人）' },
  { index: 74, name: 'RtcOutOfRange',                  label: 'RTC 讀值超出合理範圍' },
  { index: 75, name: 'RtcReadInconsistent',            label: 'RTC 開機連讀不一致，有重讀' },
  { index: 76, name: 'RtcRetainedTimeUsed',            label: '改用深度休眠保留的系統時間' },
  { index: 77, name: 'RtcWriteFail',                   label: '校時寫入 RTC 全部失敗' },
  { index: 78, name: 'RtcOsfClearFail',                label: '校時後清 RTC 停振旗標失敗' },
  { index: 79, name: 'GpsTimeRejected',                label: 'GPS 時間不合理，沒有校時' },
  // ErrorCode_10（byte 23）：電源與硬體
  { index: 80, name: 'BatteryLow',                     label: '電池電壓低於 9.5 V' },
  { index: 81, name: 'ModemNoAnswerDuringPost',        label: 'POST 途中數據機沒有回應' },
  { index: 82, name: 'ModemPowerCycled',               label: '同一次清醒重開過數據機' },
  { index: 83, name: 'FirmwareOtaFail',                label: '韌體 OTA 失敗' },
  { index: 84, name: 'WebOtaFail',                     label: '網頁 OTA 失敗' },
  { index: 85, name: 'MaintenanceEntered',             label: '進過維護模式' },
  { index: 86, name: 'WakeStateInvalid',               label: '跨休眠狀態驗證失敗（不是上電）' },
  { index: 87, name: 'ResourceLow',                    label: '記憶體或 stack 剩不到 30%' },
  // ErrorCode_11（byte 24）：上傳與伺服器細分
  { index: 88, name: 'ServerResponseInvalid',          label: '伺服器回 200 但回應不合法' },
  { index: 89, name: 'Server5xx',                      label: '伺服器回 5xx' },
  { index: 90, name: 'Server4xx',                      label: '伺服器回 4xx' },
  { index: 91, name: 'BatchSkipped',                   label: '有批次放進跳過清單' },
  { index: 92, name: 'RejectHeld',                     label: '被拒收的檔暫留（未滿 24 小時或時間不可信）' },
  { index: 93, name: 'OldExpired',                     label: 'old 超過 7 天或 1000 筆，刪除' },
  { index: 94, name: 'UnknownAgeExcess',               label: '年齡未知的待傳檔超過 20 筆，刪除' },
  { index: 95, name: 'WaitCapExceeded',                label: '待傳檔超過 1000 筆，刪除最舊' },
  // ErrorCode_12（byte 25）：程式異常（不該發生的路徑）
  { index: 96, name: 'SdLockTimeout',                  label: 'SD 互斥鎖等待逾時' },
  { index: 97, name: 'PendingLockTimeout',             label: 'LittleFS 暫存鎖等待逾時' },
  { index: 98, name: 'LockReplacedAfterKill',          label: '強制結束的工作持有鎖，已換新鎖' },
  { index: 99, name: 'LockRecreateFail',               label: '換新鎖時建立失敗' },
  { index: 100, name: 'TaskAlreadyRunning',            label: '工作已在執行，略過建立' },
  { index: 101, name: 'PowerSeqWaitCapped',            label: '上電排序等待超過上限，照常上電' },
  { index: 102, name: 'ModemReplyOverflow',            label: 'AT 回覆超過接收上限' },
  { index: 103, name: 'StaleModemReply',               label: '收到不屬於這次的數據機回覆' },
  // ErrorCode_14（byte 27）bit 0、1：IDF 5 新增的開機原因，同時設 AbnormalReset
  { index: 112, name: 'ResetPwrGlitch',                label: '開機原因：電源瞬斷' },
  { index: 113, name: 'ResetCpuLockup',                label: '開機原因：CPU 鎖死' },
]

/** 舊布局與 v3 意義相同的位元（v3 沿用舊名稱）：byte 12 全部、byte 13 bit 1～4、byte 14 bit 0、3、byte 15～17 bit 0～5 */
const SHARED_INDEXES = new Set([0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 16, 19, ...range(24, 40), 41, 42, 43, 44, 45])

/** 借用位元（Q3）：同一個 index 兩產品意義不同，依 DeviceID 字首選（M＝複合式） */
const BORROWED_BITS = {
  57: {
    M: { name: 'UltrasoundFail', label: '超聲波測距沒有有效樣本' },
    other: { name: 'RangeSensorNoReply', label: '測距感測器設定安裝高度沒有回應' },
  },
  63: {
    M: { name: 'PressureFail', label: '壓力（INA226）初始化失敗或樣本不足' },
    other: { name: 'AnalogTurbidityFail', label: '類比濁度讀取逾時' },
  },
}

function range(start, end) {
  return Array.from({ length: end - start }, (_, i) => start + i)
}

const V3_BY_INDEX = new Map([
  ...LEGACY_BITS.filter(bit => SHARED_INDEXES.has(bit.index)).map(bit => [bit.index, { index: bit.index, name: bit.name, label: bit.label }]),
  ...V3_ONLY_BITS.map(bit => [bit.index, bit]),
])

/** v3 的 ErrorCode_13（封包 byte 26）：最近一次異常重開時的檢查點編號（數值，0＝沒有；編號同六合一） */
export const CHECKPOINT_BYTE = 13
export const CHECKPOINT_NAMES = {
  1: '開機開始',
  2: '開機初始化完成',
  3: '協調 Task 開始',
  4: '採樣 Task 開始',
  5: '採樣存檔完成',
  6: '上傳 Task 開始',
  7: '網路流程成功',
  8: '一批 POST 開始',
  9: '一批 POST 結束',
  10: '上傳 Task 結束',
  11: '進入維護模式',
  12: 'OTA 開始',
  13: '強制刪除 Task',
  14: '預開喚醒睡回去',
  15: '進入休眠',
}

/** 舊 API（沒有 errorcode_hex）只有 errorcode_0..6 這 7 bytes */
export const ERROR_CODE_BYTES = 7

const V3_MIN_VERSION = [0, 2, 0]

/** 這一列的 firmware_version 是不是 v3 布局（≥ 0.2.0）；'legacy'、null、解析不了都是舊布局（與 db-loader、api-service 相同） */
export function isV3Layout(firmwareVersion) {
  if (typeof firmwareVersion !== 'string') return false
  const match = /^V?(\d+)\.(\d+)\.(\d+)$/.exec(firmwareVersion.trim())
  if (!match) return false
  const version = match.slice(1, 4).map(Number)
  for (let i = 0; i < 3; i++) {
    if (version[i] !== V3_MIN_VERSION[i]) return version[i] > V3_MIN_VERSION[i]
  }
  return true
}

/**
 * 一筆警告紀錄的整段 ErrorCode（byte 陣列）。
 * 有合法的 errorcode_hex 就用它（v3 是 7 + N bytes，之後可能更長）；沒有時（舊版 api-service）用 errorcode_0..6，
 * 欄位缺少或為 null 時當作 0。
 */
export function errorCodeBytes(record) {
  const hex = record.errorcode_hex
  // 至少 7 bytes 才用 hex（空字串、太短的不正常資料退回 errorcode_0..6，避免警告消失）
  if (typeof hex === 'string' && hex.length % 2 === 0 && hex.length >= ERROR_CODE_BYTES * 2 && /^[0-9a-fA-F]*$/.test(hex)) {
    const bytes = []
    for (let i = 0; i < hex.length; i += 2) bytes.push(parseInt(hex.slice(i, i + 2), 16))
    return bytes
  }
  return Array.from({ length: ERROR_CODE_BYTES }, (_, byte) => (Number(record['errorcode_' + byte]) || 0) & 0xFF)
}

function knownFlag(bit) {
  return { key: bit.name, name: bit.name, label: bit.label, order: bit.index }
}

function v3Bit(index, device) {
  const borrowed = BORROWED_BITS[index]
  if (borrowed) {
    const product = typeof device === 'string' && device.startsWith('M') ? borrowed.M : borrowed.other
    return { index, ...product }
  }
  return V3_BY_INDEX.get(index)
}

function unknownFlag(index) {
  return {
    key: 'Unknown_' + index, name: 'Unknown_' + index, order: index,
    label: `未知位元 ErrorCode_${Math.floor(index / 8)} bit ${index % 8}（index ${index}）`,
  }
}

function checkpointFlag(value) {
  const name = CHECKPOINT_NAMES[value]
  return {
    key: 'AbnormalResetCheckpoint_' + value, name: 'AbnormalResetCheckpoint_' + value,
    order: CHECKPOINT_BYTE * 8 + value / 1000,
    label: `異常重開時的檢查點：${value}${name ? ' ' + name : '（未知編號）'}`,
  }
}

/**
 * 一筆紀錄中出現的錯誤項目，依 order 排序。每個項目有 key（唯一；位元用名稱，所以新舊布局意義相同的位元 key 相同）、
 * name、label、order。
 * - 舊布局：只看 LEGACY_BITS 有列的位元（與 2026-12 以前的畫面相同）。
 * - v3 布局：V3 表的位元＋認不得的位元（未知位元）＋ErrorCode_13 不為 0 時的檢查點編號。
 */
export function errorFlags(record) {
  const bytes = errorCodeBytes(record)
  if (!isV3Layout(record.firmware_version)) {
    return LEGACY_BITS.filter(bit => ((bytes[bit.byte] || 0) & bit.mask) !== 0).map(knownFlag)
  }
  const flags = []
  bytes.forEach((value, byte) => {
    if (byte === CHECKPOINT_BYTE) {
      if (value) flags.push(checkpointFlag(value))
      return
    }
    for (let bit = 0; bit < 8; bit++) {
      if (!((value >> bit) & 1)) continue
      const index = byte * 8 + bit
      const known = v3Bit(index, record.device)
      flags.push(known ? knownFlag(known) : unknownFlag(index))
    }
  })
  return flags.sort((a, b) => a.order - b.order)
}

/**
 * 警告圖表的 y 值（1 起）：舊布局的位元用它在 LEGACY_BITS 的序號（與改版前相同）；
 * 其他項目（v3 才有的位元、未知位元、檢查點）排在後面，依 order 的名次。
 */
export function chartRows(flags) {
  const legacyRank = new Map(LEGACY_BITS.map((bit, i) => [bit.name, i + 1]))
  const rows = new Map()
  let next = LEGACY_BITS.length + 1
  for (const flag of flags) {
    rows.set(flag.key, legacyRank.get(flag.name) ?? next++)
  }
  return rows
}

/** 多組錯誤項目合併成一組（同 key 只留一個），依 order 排序；一小時警告同一台有新舊布局兩個元素時用 */
export function mergeFlags(flagLists) {
  const byKey = new Map()
  for (const flags of flagLists) {
    for (const flag of flags) {
      if (!byKey.has(flag.key)) byKey.set(flag.key, flag)
    }
  }
  return [...byKey.values()].sort((a, b) => a.order - b.order)
}

// 給測試用：確認舊布局的 index 都對得到 LEGACY_BITS
export const _internal = { LEGACY_BY_INDEX, V3_BY_INDEX, BORROWED_BITS }
