// 歷史資料表捲動時的列（真的執行元件，用假的 DOM 節點）：同一時間有兩筆時，畫出來的列仍要與資料一致
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRenderer, h, nextTick } from 'vue'
import { compileTemplate, parse } from 'vue/compiler-sfc'

const COMPONENTS = join(dirname(fileURLToPath(import.meta.url)), '../src/components')
const VUE_URL = pathToFileURL(join(dirname(createRequire(import.meta.url).resolve('vue/package.json')), 'index.mjs')).href
const dataUrl = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64')

/** 編譯 .vue 成可以 import 的網址；相對路徑的 import 換成完整網址 */
function componentUrl(file) {
  const { descriptor } = parse(readFileSync(file, 'utf8'))
  const template = compileTemplate({ source: descriptor.template.content, filename: file, id: 'test' })
  const script = descriptor.script.content.replace(/from '(\.[^']+)'/g, (_, path) => {
    const target = join(dirname(file), path)
    return `from '${path.endsWith('.vue') ? componentUrl(target) : pathToFileURL(target).href}'`
  })
  const code = script.replace('export default', 'const component =') + template.code.replace('export function render', 'function render')
    + '\nexport default { ...component, render }'
  return dataUrl(code.replace(/from ["']vue["']/g, `from '${VUE_URL}'`))
}

const ROW_HEIGHT = 33
class Node {
  constructor(tag, text = '') { Object.assign(this, { tag, text, children: [], parent: null, props: {}, style: {}, scrollTop: 0 }) }
  get textContent() { return this.text + this.children.map(child => child.textContent).join('') }
  get offsetHeight() { return this.tag === 'tbody' ? this.all('tr').length * ROW_HEIGHT : 620 }
  all(tag) { return this.children.flatMap(child => [...(child.tag === tag ? [child] : []), ...child.all(tag)]) }
}
const remove = node => {
  if (node.parent) node.parent.children.splice(node.parent.children.indexOf(node), 1)
  node.parent = null
}
const insert = (node, parent, anchor) => {
  remove(node)
  parent.children.splice(anchor ? parent.children.indexOf(anchor) : parent.children.length, 0, node)
  node.parent = parent
}
const { render } = createRenderer({
  createElement: tag => new Node(tag),
  createText: text => new Node('#text', text),
  createComment: () => new Node('#comment'),
  setText: (node, text) => { node.text = text },
  setElementText: (node, text) => { node.children = []; node.text = text },
  parentNode: node => node.parent,
  nextSibling: node => node.parent?.children[node.parent.children.indexOf(node) + 1] ?? null,
  patchProp: (node, key, _, value) => { node.props[key] = value },
  insertStaticContent: (_, parent, anchor) => { const node = new Node('#static'); insert(node, parent, anchor); return [node, node] },
  insert,
  remove,
})
globalThis.ResizeObserver ??= class { observe() {} disconnect() {} }

/** 每列的電壓都不同，用它認是哪一列；每 100 列有一組同時間的兩筆，另有一組三筆 */
function duplicatedRows(count) {
  return Array.from({ length: count }, (_, i) => {
    const minute = i % 100 === 41 ? i - 1 : i === 171 || i === 172 ? 170 : i
    return { device: 'X-0001', data_time: new Date(Date.UTC(2026, 0, 1) - minute * 60000).toISOString().slice(0, 19) + '+00:00', voltage: ((i + 1) / 100).toFixed(2) }
  })
}

for (const name of ['HistoryTable', 'a/AHistoryTable']) {
  test(`${name}：有重複時間時，往下、往上、跳著捲都畫出正確的列`, async () => {
    const { default: component } = await import(/* @vite-ignore */ componentUrl(join(COMPONENTS, `${name}.vue`)))
    const rows = duplicatedRows(3000)
    const root = new Node('root')
    render(h(component, { rows }), root)
    await nextTick()
    const wrap = root.all('div').find(node => node.props.onScroll)
    const height = rows.length * ROW_HEIGHT
    const down = Array.from({ length: Math.ceil(height / 1500) }, (_, i) => i * 1500)
    for (const top of [...down, ...down.toReversed(), ...down, 50000, 0, height, 5600, 0]) {
      wrap.scrollTop = top
      wrap.props.onScroll()
      await nextTick()
      const drawn = wrap.all('tr').filter(row => row.children.filter(cell => cell.tag === 'td').length === 12).map(row => row.all('td')[2].textContent)
      const start = rows.findIndex(row => row.voltage === drawn[0])
      assert.ok(start * ROW_HEIGHT <= top && drawn.length <= 250)
      assert.deepEqual(drawn, rows.slice(start, start + drawn.length).map(row => row.voltage))
    }
  })
}
