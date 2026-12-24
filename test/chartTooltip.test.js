// src/utils/chartTooltip.js：提示框是 HTML，外部文字不能被當成標籤
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { errorTooltip, lineTooltip } from '../src/utils/chartTooltip.js'

const EVIL = '<img src=x onerror="alert(1)">'
const TIME = Date.parse('2026-12-20T16:00:00Z')

test('錯誤碼提示框：名稱與代號都跳脫，時間是台灣時間', () => {
  const text = errorTooltip(TIME, { label: EVIL, name: EVIL }, '<span></span>')
  assert.ok(!text.includes('<img'))
  assert.equal(text.split('&lt;img').length, 3)
  assert.ok(text.includes('2026-12-21 00:00:00') && text.includes('<span></span>'))
})

test('數值圖提示框：名稱跳脫、數值兩位小數、時間不可信才加註', () => {
  const items = [{ axisValue: TIME, marker: '', seriesName: EVIL, value: [TIME, EVIL] }, { marker: '', seriesName: '電壓 (V)', value: [TIME, 12.345] }]
  assert.ok(!lineTooltip(items).includes('<img'))
  assert.ok(lineTooltip(items).includes('電壓 (V): <b>12.35</b>') || lineTooltip(items).includes('電壓 (V): <b>12.34</b>'))
  assert.ok(!lineTooltip(items).includes('時間不可信'))
  assert.ok(lineTooltip(items, 'red').includes('時間不可信'))
})
