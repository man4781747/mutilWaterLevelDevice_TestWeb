// 對照機台的查詢：依序、間隔、上限、取消、留用結果、本機優先
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BUSY_MESSAGE, BusyError } from '../src/api/fetchJson.js'
import { PEER_CACHE_MS, PEER_CACHE_ROWS, PEER_INTERVAL_MS, PeerHistory } from '../src/components/a/peerHistory.js'

const FILTERS = { device: 'OWN', start: '2026-12-20', end: '2026-12-21', maxNum: 200 }
const settle = () => new Promise(resolve => setImmediate(resolve))

/** 假時鐘；respond(filters) 決定每次查詢的結果，hold＝true 時要等 release() 才回來 */
function setup({ respond = () => [{}], hold = false } = {}) {
  let now = 1e12
  const sleeping = []
  const waiting = []
  const calls = []
  let active = 0
  const env = { calls, peak: 0, aborted: [] }
  const peers = env.peers = new PeerHistory(async (filters, signal) => {
    calls.push({ ...filters, at: now })
    env.peak = Math.max(env.peak, ++active)
    try {
      if (hold) await new Promise((resolve, reject) => {
        waiting.push(resolve)
        signal.addEventListener('abort', () => { env.aborted.push(filters.device); waiting.splice(waiting.indexOf(resolve), 1); reject(signal.reason) })
      })
    } finally {
      active--
    }
    return respond(filters)
  }, { now: () => now, sleep: ms => new Promise(resolve => sleeping.push({ at: now + ms, resolve })) })
  env.pass = async ms => {
    for (const end = now + ms; now < end;) {
      now = Math.min(end, now + 250)
      for (const s of sleeping.splice(0)) s.at <= now ? s.resolve() : sleeping.push(s)
      await settle()
    }
  }
  env.release = async () => { waiting.shift()(); await settle() }
  env.devices = () => calls.map(c => c.device).join('')
  env.states = () => peers.stations().map(s => `${s.id}:${s.state}`).join(' ')
  peers.setEnabled(true)
  return env
}
/** 本機剛查完，而且已經過了間隔 */
async function ready(env, filters = FILTERS) {
  env.peers.resume(filters, false)
  await env.pass(PEER_INTERVAL_MS)
  return env
}

test('一台一台查，請求至少隔開間隔；和本機的查詢也隔開；倒數看得到', async () => {
  assert.equal(PEER_INTERVAL_MS, 8000)
  const env = setup()
  const { peers, calls } = env
  const start = 1e12
  peers.resume(FILTERS, false)
  for (const id of 'ABC') peers.toggle(id)
  await settle()
  assert.equal(calls.length, 0)
  assert.equal(peers.waitSeconds, PEER_INTERVAL_MS / 1000)
  await env.pass(PEER_INTERVAL_MS * 4)
  assert.deepEqual(calls.map(c => c.at - start), [1, 2, 3].map(n => n * PEER_INTERVAL_MS))
  assert.equal(env.devices(), 'ABC')
  assert.equal(env.peak, 1)
  assert.equal(peers.waitSeconds, 0)
  assert.equal(env.states(), 'A:1 筆 B:1 筆 C:1 筆')
})

test('上一台還沒回來就不送下一台', async () => {
  const env = await ready(setup({ hold: true }))
  env.peers.toggle('A')
  env.peers.toggle('B')
  await env.pass(PEER_INTERVAL_MS * 3)
  assert.equal(env.devices(), 'A')
  assert.equal(env.peers.requesting, true)
  await env.release()
  await env.pass(PEER_INTERVAL_MS - 250)
  assert.equal(env.devices(), 'A') // 間隔從回來時算
  await env.pass(250)
  assert.equal(env.devices(), 'AB')
})

test('最多 3 台；用本機的條件，每台最多 2000 筆；達上限時寫明', async () => {
  const env = await ready(setup({ respond: () => Array(2000).fill({}) }), { ...FILTERS, maxNum: 99999999 })
  for (const id of 'ABCD') env.peers.toggle(id)
  assert.deepEqual(env.peers.selected, ['A', 'B', 'C'])
  await settle()
  assert.deepEqual(env.calls[0], { ...FILTERS, device: 'A', maxNum: 2000, at: env.calls[0].at })
  assert.match(env.states(), /A:2000 筆（已達上限/)
})

test('本機查詢忙碌：不查對照，等本機重新搜尋成功', async () => {
  const env = setup()
  env.peers.resume(FILTERS, true)
  env.peers.toggle('A')
  await env.pass(PEER_INTERVAL_MS * 2)
  assert.equal(env.calls.length, 0)
  assert.equal(env.states(), `A:本機查詢時${BUSY_MESSAGE}`)
  env.peers.pause(false)
  await ready(env)
  assert.equal(env.devices(), 'A')
})

test('對照忙碌：後面的不再送；再勾一次才重查', async () => {
  let busy = true
  const env = await ready(setup({ respond: () => { if (busy) throw new BusyError(); return [] } }))
  const { error } = console
  console.error = () => {}
  env.peers.toggle('A')
  env.peers.toggle('B')
  await env.pass(PEER_INTERVAL_MS * 3)
  console.error = error
  assert.equal(env.devices(), 'A')
  assert.deepEqual(env.peers.stations().map(s => [s.state, s.bad]), [[BUSY_MESSAGE, true], [BUSY_MESSAGE, true]])
  busy = false
  env.peers.toggle('B')
  env.peers.toggle('B')
  await env.pass(PEER_INTERVAL_MS)
  assert.equal(env.devices(), 'AB')
})

test('等待中取消就不送；查詢中取消，回來的結果不顯示', async () => {
  const env = setup({ hold: true })
  env.peers.resume(FILTERS, false)
  env.peers.toggle('A')
  assert.equal(env.peers.stations()[0].pending, true)
  env.peers.toggle('A')
  await env.pass(PEER_INTERVAL_MS * 2)
  assert.equal(env.calls.length, 0)
  assert.equal(env.peers.waitSeconds, 0)
  env.peers.toggle('B')
  await settle()
  env.peers.toggle('B')
  await env.release()
  assert.deepEqual([env.devices(), env.peers.stations(), env.peers.data], ['B', [], {}])
})

test('本機要查詢時停下來；換機台清掉勾選與結果；舊條件的結果不採用', async () => {
  const env = await ready(setup({ hold: true, respond: f => Array(f.start === FILTERS.start ? 1 : 2).fill({}) }))
  env.peers.toggle('A')
  env.peers.toggle('B')
  await settle()
  const { error } = console
  const logged = []
  console.error = (...args) => logged.push(args)
  env.peers.pause(false) // 同一台換日期：正在查的馬上中斷，勾選保留
  assert.equal(env.peers.requesting, false)
  await settle()
  console.error = error
  assert.deepEqual([env.aborted, logged], [['A'], []]) // 中斷不是失敗
  assert.equal(env.states(), 'A:等待查詢 B:等待查詢')
  await env.pass(PEER_INTERVAL_MS * 2)
  assert.equal(env.devices(), 'A')
  env.peers.resume({ ...FILTERS, start: '2026-12-01' }, false)
  await env.pass(PEER_INTERVAL_MS - 250)
  assert.equal(env.devices(), 'A') // 重新排隊也要等間隔
  await env.pass(250)
  assert.equal(env.devices(), 'AA')
  await env.release()
  assert.equal(env.states(), 'A:2 筆 B:等待查詢')
  env.peers.pause(true) // 換機台
  assert.deepEqual([env.peers.selected, env.peers.data], [[], {}])
})

test('圖表收起或總覽讀取中不查，恢復後接著查', async () => {
  const env = await ready(setup())
  env.peers.setEnabled(false)
  env.peers.toggle('A')
  await env.pass(PEER_INTERVAL_MS)
  assert.equal(env.calls.length, 0)
  env.peers.setHeld(true)
  env.peers.setEnabled(true)
  await env.pass(PEER_INTERVAL_MS)
  assert.equal(env.calls.length, 0)
  env.peers.setHeld(false)
  await env.pass(250)
  assert.equal(env.devices(), 'A')
})

test('相同機台與條件的結果先留用；條件不同、過期、按重新讀取都會重查', async () => {
  const env = await ready(setup())
  const again = async () => { env.peers.toggle('A'); env.peers.toggle('A'); await settle() }
  env.peers.toggle('A')
  await settle()
  await again()
  assert.equal(env.states(), 'A:1 筆') // 不用等間隔
  assert.equal(env.calls.length, 1)
  env.peers.pause(false)
  await ready(env, { ...FILTERS, maxNum: 2000 })
  assert.equal(env.calls.length, 2)
  env.peers.refresh()
  await env.pass(PEER_INTERVAL_MS)
  assert.equal(env.calls.length, 3)
  await env.pass(PEER_CACHE_MS - 250)
  await again()
  assert.equal(env.calls.length, 3)
  await env.pass(PEER_INTERVAL_MS)
  await again()
  assert.equal(env.calls.length, 4)
})

test('按重新讀取時還在查的那一台，回來後重查', async () => {
  const env = await ready(setup({ hold: true }))
  env.peers.toggle('A')
  await settle()
  env.peers.refresh()
  await env.release()
  assert.equal(env.states(), 'A:等待查詢')
  await env.pass(PEER_INTERVAL_MS)
  assert.equal(env.devices(), 'AA')
})

test('留用的資料有總筆數上限，先丟最舊的', async () => {
  const env = await ready(setup({ respond: () => Array(2000).fill({}) }), { ...FILTERS, maxNum: 2000 })
  const count = PEER_CACHE_ROWS / 2000 + 1
  for (let i = 0; i < count; i++) {
    env.peers.toggle(`${i}`)
    await env.pass(PEER_INTERVAL_MS)
    env.peers.toggle(`${i}`)
  }
  assert.deepEqual(env.peers.cache.map(e => JSON.parse(e.key).device), Array.from({ length: count - 1 }, (_, i) => `${i + 1}`))
})

test('連續中斷：每次重查都隔開間隔，不會連續送出', async () => {
  const env = await ready(setup({ hold: true }))
  env.peers.toggle('A')
  await settle()
  for (let i = 0; i < 5; i++) {
    env.peers.pause(false)
    env.peers.resume(FILTERS, false) // 中斷的那一筆還沒結束就先恢復
    await env.pass(PEER_INTERVAL_MS + 250)
  }
  const times = env.calls.map(c => c.at)
  assert.equal(times.length, 6)
  assert.ok(times.slice(1).every((at, i) => at - times[i] >= PEER_INTERVAL_MS))
  assert.equal(env.peak, 1)
})
