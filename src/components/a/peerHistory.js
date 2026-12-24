// 對照機台的歷史查詢：一台一台查、請求之間拉開間隔、結果短暫留用。
// 本機的查詢永遠優先：正在查的對照機台馬上中斷，本機查完再重新排隊。
// 不碰畫面也不碰 Vue：HomePageA 把它放進 data()，欄位改變時畫面會跟著更新。
import { BUSY_MESSAGE, errorText } from '../../api/fetchJson.js'
import { historyLimitNotice } from '../../utils/history.js'
import { MAX_PEERS, PEER_MAX_ROWS } from './networkModel.js'

/** 對照機台的請求和前一次歷史查詢（含本機）至少隔這麼久，避免觸發伺服器限流 */
export const PEER_INTERVAL_MS = 8 * 1000
/** 查過的結果留用多久、總共最多留幾筆資料 */
export const PEER_CACHE_MS = 5 * 60 * 1000
export const PEER_CACHE_ROWS = 6 * PEER_MAX_ROWS
/** 等待中多久看一次能不能查；倒數秒數也在這時更新 */
const TICK_MS = 250
const NO_ROWS = Object.freeze([])

const CLOCK = { now: () => Date.now(), sleep: ms => new Promise(resolve => setTimeout(resolve, ms)) }

export class PeerHistory {
  /** fetchRows(filters, signal)：查一台的歷史資料，回傳資料列，失敗或被 signal 中斷時丟出錯誤 */
  constructor(fetchRows, clock = CLOCK) {
    this.fetchRows = fetchRows
    this.clock = clock
    /** 勾選的機台，依勾選順序 */
    this.selected = []
    /** { 機台: { rows, loading, error, limited } }；還沒查的不在裡面 */
    this.data = {}
    /** 本機這次的查詢條件，對照機台用同一組；本機還沒查完時是 null */
    this.filters = null
    /** 本機查詢遇到伺服器忙碌：不查對照，等本機重新搜尋成功 */
    this.refused = false
    /** 圖表展開中；總覽正在讀取 */
    this.enabled = false
    this.held = false
    /** 有請求還沒回來 */
    this.requesting = false
    /** 中斷正在查的請求。存函式：AbortController 被 Vue 包成 reactive 後不能用 */
    this.cancel = () => {}
    /** 下一台還要等幾秒，0 是沒有在等 */
    this.waitSeconds = 0
    this.running = false
    this.nextAt = 0
    /** 條件換掉或要求重查時加 1：之前送出的請求回來後不採用 */
    this.version = 0
    /** 查過的結果，舊的在前 [{ key, at, rows }] */
    this.cache = []
  }

  toggle(id) {
    if (this.selected.includes(id)) {
      this.selected = this.selected.filter(other => other !== id)
      if (!this.data[id]?.loading) delete this.data[id] // 失敗的再勾一次就重查
      return
    }
    if (this.selected.length >= MAX_PEERS) return
    this.selected.push(id)
    this.run()
  }

  /** 本機要查詢或換機台了：正在查的馬上中斷，之前的結果不再顯示；換機台時勾選也清空 */
  pause(clearSelected) {
    this.version++
    this.cancel()
    this.requesting = false
    this.filters = null
    this.data = {}
    if (clearSelected) this.selected = []
  }

  /** 本機查完了；refused＝本機遇到伺服器忙碌 */
  resume(filters, refused) {
    this.filters = filters
    this.refused = refused
    this.nextAt = Math.max(this.nextAt, this.clock.now() + PEER_INTERVAL_MS)
    this.run()
  }

  /** 不用留著的結果，全部重查；正在查的不中斷，回來後不採用 */
  refresh() {
    this.version++
    this.cache = []
    this.data = {}
    this.run()
  }

  setEnabled(enabled) {
    this.enabled = enabled
    this.run()
  }

  setHeld(held) {
    this.held = held
    this.run()
  }

  /** 下一台要查的；現在不能查時是 undefined */
  next() {
    if (!this.filters || this.refused || !this.enabled) return undefined
    return this.selected.find(id => !this.data[id])
  }

  /** 依序查到沒有要查的為止；等待中每隔一小段時間重看一次，取消、換機台、收起圖表都會馬上生效 */
  async run() {
    if (this.running) return
    this.running = true
    for (let id = this.next(); id; id = this.next()) {
      const filters = { ...this.filters, device: id, maxNum: Math.min(this.filters.maxNum, PEER_MAX_ROWS) }
      const cached = this.cached(filters)
      if (cached) {
        this.show(id, cached, filters)
        continue
      }
      const wait = this.nextAt - this.clock.now()
      if (wait > 0 || this.held) {
        this.waitSeconds = Math.max(0, Math.ceil(wait / 1000))
        await this.clock.sleep(TICK_MS)
        continue
      }
      this.waitSeconds = 0
      await this.load(id, filters)
    }
    this.waitSeconds = 0
    this.running = false
  }

  async load(id, filters) {
    const { version } = this
    this.data[id] = { rows: NO_ROWS, loading: true }
    this.requesting = true
    const controller = new AbortController()
    this.cancel = () => controller.abort()
    const result = await this.fetchRows(filters, controller.signal).then(rows => ({ rows }), error => ({ error }))
    this.requesting = false
    this.nextAt = this.clock.now() + PEER_INTERVAL_MS
    if (version !== this.version) return
    if (result.rows) this.remember(filters, result.rows)
    if (!this.selected.includes(id)) {
      delete this.data[id]
    } else if (result.rows) {
      this.show(id, result.rows, filters)
    } else {
      console.error('查詢對照機台', result.error)
      const failure = { rows: NO_ROWS, error: errorText('查詢', result.error) }
      this.data[id] = failure
      // 伺服器忙碌時，後面還沒查的也不再送
      if (result.error.busy) for (const peer of this.selected) this.data[peer] ??= failure
    }
  }

  show(id, rows, { maxNum }) {
    this.data[id] = { rows, limited: historyLimitNotice(rows.length, maxNum) !== '' }
  }

  cached(filters) {
    const key = JSON.stringify(filters)
    this.cache = this.cache.filter(entry => this.clock.now() - entry.at < PEER_CACHE_MS)
    return this.cache.find(entry => entry.key === key)?.rows
  }

  remember(filters, rows) {
    this.cache.push({ key: JSON.stringify(filters), at: this.clock.now(), rows })
    while (this.cache.reduce((sum, entry) => sum + entry.rows.length, 0) > PEER_CACHE_ROWS) this.cache.shift()
  }

  /** 畫面用 [{ id, rows, state, bad, pending }]；pending 是還沒查完、可以取消的 */
  stations() {
    return this.selected.map(id => {
      const peer = this.data[id]
      if (!peer) return { id, rows: NO_ROWS, state: this.refused ? `本機查詢時${BUSY_MESSAGE}` : '等待查詢', bad: this.refused, pending: true }
      const state = peer.loading ? '查詢中' : peer.error || `${peer.rows.length} 筆${peer.limited ? '（已達上限，只有最新的部分）' : ''}`
      return { id, rows: peer.rows, state, bad: !!peer.error, pending: !!peer.loading }
    })
  }
}
