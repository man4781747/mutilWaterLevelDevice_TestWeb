// 對照機台和頁面的接線：什麼時候停、什麼時候查。查詢的規則在 components/a/peerHistory.js。
// 寫成一般的 js（不放在 .vue 裡），單元測試才測得到（test/withPeers.test.js）。
import { DEFAULT_TIMEOUT_MS } from '../../api/fetchJson.js'
import { PeerHistory } from '../../components/a/peerHistory.js'

/**
 * 在歷史查詢頁面（HomePage）上加入對照機台。
 * getHistory(filters, fetchImpl, timeoutMs, signal)：api/index.js 的歷史查詢。
 */
export function withPeers(Page, getHistory) {
  return {
    extends: Page,
    data() {
      return {
        networkOpen: false,
        /** 對照機台；換機台時勾選清空。每台筆數有上限，用一般的逾時 */
        peers: new PeerHistory((filters, signal) => getHistory(filters, undefined, DEFAULT_TIMEOUT_MS, signal)),
      }
    },
    computed: {
      ownBusy() {
        return this.historyLoading || this.errorLoading
      },
      /** 對照機台的請求還沒回來也算忙碌，自動更新會跳過。等待間隔時不算 */
      historyBusy() {
        return this.ownBusy || this.peers.requesting
      },
      /** 圖表看得到時才查對照機台 */
      peersVisible() {
        return this.networkOpen && this.activeTab === 'device'
      },
      peerCandidates() {
        return this.deviceList.filter(id => id !== this.historyDevice)
      },
      peerStations() {
        return this.peers.stations()
      },
    },
    watch: {
      peersVisible(visible) {
        this.peers.setEnabled(visible)
      },
      refreshing(refreshing) {
        this.peers.setHeld(refreshing)
      },
    },
    methods: {
      openDevice(device) {
        this.peers.pause(false) // 先中斷，才不會被當成本機忙碌而排隊
        Page.methods.openDevice.call(this, device)
      },
      /** 每次本機查詢與換機台都會經過這裡：正在查的對照機台馬上中斷，換機台時勾選清空 */
      resetHistory(device) {
        this.peers.pause(device !== this.historyDevice)
        Page.methods.resetHistory.call(this, device)
      },
      async searchHistory(filters) {
        await Page.methods.searchHistory.call(this, filters)
        // 查完時可能已經接著查別台，或換到還沒查詢的機台
        if (!this.ownBusy && this.historyRequested) this.peers.resume(filters, this.historyRefused)
      },
      /** 使用者按「重新讀取」時，對照機台也重查；自動更新不重查 */
      loadOverview(background = false) {
        if (!background && !this.refreshing) {
          this.peers.setHeld(true) // 等總覽讀完；讀完時由 refreshing 的 watch 放行
          this.peers.refresh()
        }
        return Page.methods.loadOverview.call(this, background)
      },
    },
  }
}
