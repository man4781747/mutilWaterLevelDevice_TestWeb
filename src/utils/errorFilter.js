// 用「1 小時內的錯誤」過濾機台（純計算）。選項是字串：下面三個固定選項，或 'error:' 加錯誤名稱。
// 沒有錯誤與沒有錯誤資料要分開，由 utils/overview.js 的 errorStatus 判斷。
import { errorGroupName } from '../constants/errorCodes.js'

/** id 就是機台的 errorStatus */
export const FIXED_CHOICES = [
  { id: 'any', name: '有任何錯誤' },
  { id: 'none', name: '沒有錯誤' },
  { id: 'unknown', name: '沒有錯誤資料（最近 1 小時內沒有上傳，或無法確認）' },
]
const PREFIX = 'error:'

/** 一個錯誤項目（errorFlags() 的一項）對應的選項 */
export const errorChoiceOf = flag => PREFIX + errorGroupName(flag)

export function errorChoiceName(id) {
  return FIXED_CHOICES.find(choice => choice.id === id)?.name ?? id.slice(PREFIX.length)
}

/** 這台機台的錯誤符合任一個選到的選項 */
export function matchesErrorChoices({ warnings = [], errorStatus }, choices) {
  return choices.some(id => id === errorStatus || warnings.some(flag => errorChoiceOf(flag) === id))
}

/**
 * 選單的內容：fixed 三個固定選項，errors 目前有出現的錯誤（台數多的在前，同台數依名稱），每項 { id, name, count }。
 * 選到的錯誤已經沒有機台出現時仍保留，台數是 0。
 */
export function errorChoices(devices, selected) {
  const counts = new Map(selected.filter(id => id.startsWith(PREFIX)).map(id => [id, 0]))
  for (const { warnings } of devices) {
    // 同一台同名的錯誤只算一次
    for (const id of new Set(warnings?.map(errorChoiceOf))) counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return {
    fixed: FIXED_CHOICES.map(({ id, name }) => ({ id, name, count: devices.filter(item => item.errorStatus === id).length })),
    errors: [...counts].map(([id, count]) => ({ id, name: errorChoiceName(id), count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-Hant')),
  }
}

/** 點卡片上的錯誤：只用這一種過濾；已經只選這一種時取消 */
export function pickOnly(selected, id) {
  return selected.length === 1 && selected[0] === id ? [] : [id]
}
