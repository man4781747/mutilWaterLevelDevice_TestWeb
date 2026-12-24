// fetch JSON（同網域的相對路徑）；HTTP 狀態不是 2xx 時丟出錯誤。
// 429（伺服器忙碌或限流）丟出 BusyError：顯示固定訊息、不自動重試，由使用者自己重按。

export const BUSY_MESSAGE = '伺服器忙碌中，請稍後再試'

/** 等這麼久還沒收完回應就放棄，畫面才不會一直停在「讀取中」 */
export const DEFAULT_TIMEOUT_MS = 30 * 1000

export class BusyError extends Error {
  constructor() {
    super(BUSY_MESSAGE)
    this.name = 'BusyError'
    this.busy = true
  }
}

/** 任一個中斷就中斷，保留原因（AbortSignal.any 較舊的瀏覽器沒有） */
function anySignal(signals) {
  const controller = new AbortController()
  for (const signal of signals) {
    if (signal.aborted) controller.abort(signal.reason)
    else signal.addEventListener('abort', () => controller.abort(signal.reason), { once: true })
  }
  return controller.signal
}

/** fetchImpl 預設是全域 fetch（測試時換成假的）；signal 用來中途取消，取消時丟出 AbortError */
export async function fetchJson(path, fetchImpl = fetch, timeoutMs = DEFAULT_TIMEOUT_MS, signal) {
  try {
    const timeout = AbortSignal.timeout(timeoutMs)
    const response = await fetchImpl(path, { signal: signal ? anySignal([signal, timeout]) : timeout })
    if (response.status === 429) {
      throw new BusyError()
    }
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`)
    }
    return await response.json()
  } catch (error) {
    if (error?.name === 'TimeoutError') {
      throw new Error(`伺服器超過 ${Math.round(timeoutMs / 1000)} 秒沒有完成回應`, { cause: error })
    }
    throw error
  }
}

/** 畫面上顯示的錯誤文字：忙碌時只顯示固定訊息，其他維持「<動作>失敗：<原因>」 */
export function errorText(what, error) {
  if (error && error.busy) return BUSY_MESSAGE
  return `${what}失敗：${error.message}`
}
