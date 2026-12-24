// 水文刻度版面設備總覽的排序（純函式）

/** 問題的嚴重程度，越高越前面：電池快用完 50，已斷線 40、稍久沒連線 20，近一小時有錯誤碼 30 */
export function issueScore(item) {
  return (item.lowBattery ? 50 : 0) + ({ offline: 40, stale: 20 }[item.status.key] ?? 0) + (item.warnings?.length ? 30 : 0)
}

/** sortBy：'id' 維持原本的編號順序、'issue' 問題在前（同分依編號）；只改順序，不隱藏機台 */
export function sortDevices(devices, sortBy) {
  return sortBy === 'issue' ? [...devices].sort((a, b) => issueScore(b) - issueScore(a)) : devices
}
