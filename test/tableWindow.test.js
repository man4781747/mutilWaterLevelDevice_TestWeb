// 歷史資料表只畫捲動位置附近的列（src/components/tableWindow.js）
import test from 'node:test'
import assert from 'node:assert/strict'
import { rowWindow, WINDOW_MIN_ROWS } from '../src/components/tableWindow.js'

test('筆數不多時全部畫', () => {
  assert.deepEqual(rowWindow(0, 0, 33), { start: 0, end: 0 })
  assert.deepEqual(rowWindow(WINDOW_MIN_ROWS, 5000, 33), { start: 0, end: WINDOW_MIN_ROWS })
})

test('任何捲動位置：畫面看得到的列都在範圍內，範圍不超過 250 列，起點是偶數', () => {
  for (const count of [WINDOW_MIN_ROWS + 1, 60000, 99999]) {
    for (let top = 0; top <= count * 33; top += 1777) {
      const { start, end } = rowWindow(count, top, 33)
      const first = Math.min(Math.floor(top / 33), count - 1)
      const last = Math.min(first + 20, count - 1)
      assert.ok(start <= first && last < end && start >= 0 && end <= count && end - start <= 250 && start % 2 === 0, `count=${count} top=${top}`)
    }
    assert.equal(rowWindow(count, count * 33, 33).end, count)
  }
})
