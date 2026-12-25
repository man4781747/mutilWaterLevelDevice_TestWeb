// 搜尋列的預設日期（兩種版面）：網頁開著過了台灣午夜要自動換，使用者改過或清空的不動
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from 'vue/compiler-sfc'

/** 取出 .vue 的元件設定；其他元件的 import 換成 components 裡的替身，不需要 DOM */
async function load(path, components) {
  const url = new URL(`../src/components/${path}`, import.meta.url)
  globalThis.__stubs = components
  const code = parse(readFileSync(url, 'utf8')).descriptor.script.content
    .replace(/import (\w+) from '[^']+\.vue'/g, 'const $1 = globalThis.__stubs.$1')
    .replace(/from '(\.[^']+)'/g, (_, file) => `from '${new URL(file, url).href}'`)
  return (await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))).default
}
const classic = await load('HistorySearchBar.vue', { DeviceSelect: {} })
const layoutA = await load('a/ASearchBar.vue', { HistorySearchBar: classic })

/** 在 opened 打開網頁，edit 是使用者改的日期；at(時間) 換時間 */
function open(t, component, opened, edit = {}) {
  const at = text => t.mock.timers.setTime(Date.parse(text + '+08:00'))
  t.mock.timers.enable({ apis: ['Date'] })
  at(opened)
  const options = { ...component.extends, ...component }
  const sent = []
  const bar = { deviceList: ['MA-0001', 'MB-0002'], loading: false, $emit: (_, filters) => sent.push(`${filters.device} ${filters.start}~${filters.end}`), ...options.data(), ...options.methods }
  for (const [name, get] of Object.entries(options.computed)) Object.defineProperty(bar, name, { get })
  Object.assign(bar.filters, { device: 'MA-0001', ...edit })
  return { bar, sent, at, tick: () => options.watch.now.call(bar) }
}

for (const [name, component] of [['原本的版面', classic], ['水文刻度版面', layoutA]]) {
  test(`${name}：睡眠數天後馬上按搜尋、點卡片，都用新日期`, t => {
    const { bar, sent, at } = open(t, component, '2026-12-29T18:00:00')
    at('2027-01-03T08:00:00')
    bar.search()
    at('2027-01-31T23:59:59')
    bar.search()
    at('2027-02-01T00:00:00')
    assert.equal(bar.searchDevice('MB-0002'), true)
    assert.deepEqual(sent, ['MA-0001 2026-12-31~2027-01-03', 'MA-0001 2027-01-28~2027-01-31', 'MB-0002 2027-01-29~2027-02-01'])
  })

  test(`${name}：開著過午夜，畫面上的日期跟著換`, t => {
    const { bar, at, tick } = open(t, component, '2026-12-31T23:59:30')
    tick()
    assert.deepEqual([bar.filters.start, bar.filters.end], ['2026-12-28', '2026-12-31'])
    at('2027-01-01T00:00:30')
    tick()
    assert.deepEqual([bar.filters.start, bar.filters.end], ['2026-12-29', '2027-01-01'])
  })

  test(`${name}：使用者改過的日期不動；清空的不補、不能搜尋`, t => {
    const edited = open(t, component, '2026-12-29T18:00:00', { start: '2026-12-01' })
    edited.at('2027-01-03T08:00:00')
    edited.bar.search()
    edited.bar.search()
    assert.deepEqual(edited.sent, Array(2).fill('MA-0001 2026-12-01~2026-12-29'))
    t.mock.timers.reset()
    const cleared = open(t, component, '2026-12-29T18:00:00', { end: '' })
    cleared.at('2027-01-03T08:00:00')
    cleared.tick()
    cleared.bar.search()
    assert.equal(cleared.bar.searchDevice('MB-0002'), false)
    assert.deepEqual([cleared.sent, cleared.bar.filters.start, cleared.bar.filters.end], [[], '2026-12-26', ''])
  })
}
