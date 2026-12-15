// fetch JSON（同網域的相對路徑）；HTTP 狀態不是 2xx 時丟出錯誤。
// 429（伺服器忙碌，或同一 IP 請求太頻繁）丟出 BusyError：顯示固定訊息、不自動重試，由使用者自己重按。

export const BUSY_MESSAGE = '伺服器忙碌中，請稍後再試'

export class BusyError extends Error {
  constructor() {
    super(BUSY_MESSAGE)
    this.name = 'BusyError'
    this.busy = true
  }
}

/** fetchImpl 預設是全域 fetch（測試時換成假的） */
export async function fetchJson(path, fetchImpl = fetch) {
  const response = await fetchImpl(path)
  if (response.status === 429) {
    throw new BusyError()
  }
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`)
  }
  return response.json()
}

/** 畫面上顯示的錯誤文字：忙碌時只顯示固定訊息，其他維持「<動作>失敗：<原因>」 */
export function errorText(what, error) {
  if (error && error.busy) return BUSY_MESSAGE
  return `${what}失敗：${error.message}`
}
