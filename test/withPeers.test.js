// 對照機台和頁面的接線。用真的 Vue（不畫任何東西的 renderer），頁面換成假的
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRenderer, nextTick } from 'vue'
import { withPeers } from '../src/pages/HomePageA/withPeers.js'

const noop = () => {}
const { createApp } = createRenderer({ insert: noop, remove: noop, createComment: () => ({}), createText: () => ({}), createElement: () => ({}), parentNode: noop, nextSibling: noop })

/** 和 HomePage 同樣的欄位與流程；本機查詢等 finish() 才結束 */
function setup(t) {
  const seen = []
  let finish
  const Page = {
    data: () => ({ activeTab: 'overview', deviceList: ['A', 'B', 'C'], historyDevice: '', historyRequested: false, historyRefused: false, historyLoading: false, errorLoading: false, refreshing: false }),
    methods: {
      openDevice(device) {
        seen.push(`開啟 ${device} 忙碌=${this.historyBusy}`)
      },
      resetHistory(device) {
        this.historyDevice = device
      },
      async searchHistory({ device }) {
        this.resetHistory(device)
        this.historyRequested = this.historyLoading = true
        await new Promise(resolve => { finish = resolve })
        this.historyLoading = false
      },
      loadOverview(background) {
        seen.push(`讀取總覽 ${background}`)
      },
    },
    render: () => null,
  }
  const signals = []
  const page = createApp(withPeers(Page, (filters, fetchImpl, timeoutMs, signal) => {
    signals.push([filters.device, fetchImpl, timeoutMs, signal])
    return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
  })).mount({})
  // 只看接線：記下頁面怎麼呼叫佇列
  const calls = []
  for (const name of ['pause', 'resume', 'refresh', 'setHeld', 'setEnabled']) t.mock.method(page.peers, name, (...args) => { calls.push([name, ...args]) })
  const take = () => calls.splice(0)
  return { page, seen, signals, take, finish: async () => { finish(); await nextTick(); await nextTick() } }
}
const FILTERS = { device: 'A', start: '2026-12-20', end: '2026-12-21', maxNum: 200 }

test('本機查詢：開始時停掉對照，查完用同一組條件恢復；換機台才清勾選', async t => {
  const { page, take, finish } = setup(t)
  page.searchHistory(FILTERS)
  assert.deepEqual(take(), [['pause', true]])
  await finish()
  assert.deepEqual(take(), [['resume', FILTERS, false]])
  page.searchHistory(FILTERS)
  assert.deepEqual(take(), [['pause', false]])
  page.historyRefused = true
  await finish()
  assert.deepEqual(take(), [['resume', FILTERS, true]])
})

test('查完時已經接著查別台，或換到還沒查詢的機台：不恢復', async t => {
  for (const change of [{ errorLoading: true }, { historyRequested: false }]) {
    const { page, take, finish } = setup(t)
    page.searchHistory(FILTERS)
    Object.assign(page, change)
    await finish()
    assert.deepEqual(take(), [['pause', true]])
  }
})

test('圖表展開而且在單一機器頁籤才查；總覽讀取中先停', async t => {
  const { page, take } = setup(t)
  const change = async values => { Object.assign(page, values); await nextTick(); return take() }
  assert.deepEqual(await change({ networkOpen: true }), [])
  assert.deepEqual(await change({ activeTab: 'device' }), [['setEnabled', true]])
  assert.deepEqual(await change({ networkOpen: false }), [['setEnabled', false]])
  assert.deepEqual(await change({ refreshing: true }), [['setHeld', true]])
  assert.deepEqual(await change({ refreshing: false }), [['setHeld', false]])
})

test('按「重新讀取」才重查對照；自動更新、已經在讀取時不重查', t => {
  const { page, take, seen } = setup(t)
  page.loadOverview()
  assert.deepEqual(take(), [['setHeld', true], ['refresh']])
  page.loadOverview(true)
  page.refreshing = true
  page.loadOverview()
  assert.deepEqual([take(), seen], [[], ['讀取總覽 false', '讀取總覽 true', '讀取總覽 false']])
})

test('對照正在查時點別台：馬上中斷，不當成忙碌去排隊；可以勾的不含本機', async t => {
  const { page, seen, signals } = setup(t)
  t.mock.restoreAll()
  page.historyDevice = 'A'
  assert.deepEqual(page.peerCandidates, ['B', 'C'])
  page.peers.setEnabled(true)
  page.peers.toggle('B')
  page.peers.filters = FILTERS
  page.peers.run()
  const [device, fetchImpl, timeoutMs, signal] = signals[0]
  assert.deepEqual([device, fetchImpl, timeoutMs, signal.aborted, page.historyBusy], ['B', undefined, 30000, false, true])
  assert.equal(page.peerStations[0].state, '查詢中')
  page.openDevice('C')
  assert.deepEqual([signal.aborted, seen, page.historyBusy], [true, ['開啟 C 忙碌=false'], false])
  await nextTick()
  assert.equal(page.peerStations[0].state, '等待查詢')
})
