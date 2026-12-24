// 設備總覽要的三份資料
import { getDeviceInfo, getLast3Data, getWarningsInOneHour } from './index.js'
import { infoByDevice, last3ByDevice, warningsByDevice } from '../utils/overview.js'

const SOURCES = [
  { key: 'info', what: '讀取機台資訊', load: async fetchImpl => infoByDevice(await getDeviceInfo(fetchImpl)) },
  { key: 'last3', what: '讀取最新 3 筆資料', load: async fetchImpl => last3ByDevice(await getLast3Data(fetchImpl)) },
  { key: 'warnings', what: '讀取 1 小時內錯誤', load: async fetchImpl => warningsByDevice(await getWarningsInOneHour(fetchImpl)) },
]

/**
 * 依序讀取（前一個完成才送下一個，避免觸發伺服器限流），每一份讀完就呼叫 onResult，不等其他的。
 * onResult({ key, what, value }) 或 onResult({ key, what, error })；其中一份失敗不影響其他份。
 */
export async function fetchOverview(onResult, fetchImpl) {
  for (const { key, what, load } of SOURCES) {
    const result = await load(fetchImpl).then(value => ({ value }), error => ({ error }))
    onResult({ key, what, ...result })
  }
}
