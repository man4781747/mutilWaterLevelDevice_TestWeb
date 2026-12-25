<template>
  <!-- 頁首：名稱、頁籤、更新時間；總覽頁籤另有過濾列。兩個頁籤都用 v-show，切換時保留查詢結果 -->
  <div class="page-header">
    <div class="container-fluid">
      <div class="d-flex flex-wrap align-items-center gap-2 pt-2">
        <span class="fw-bold text-nowrap me-2"><i class="fa-solid fa-water text-primary me-1"></i>複合式水情盒</span>
        <ul class="nav nav-tabs flex-grow-1 page-tabs">
          <li class="nav-item" v-for="tab of tabs" :key="tab.key">
            <button type="button" class="nav-link" :class="{ active: activeTab === tab.key }" @click="switchTab(tab.key)">
              <i class="fa-solid me-1" :class="tab.icon"></i>{{ tab.label }}
            </button>
          </li>
        </ul>
        <span class="small text-secondary text-nowrap" title="每分鐘自動更新（網頁在背景時暫停）">
          資料更新 {{ lastUpdatedText }}<span class="text-danger" v-if="refreshFailed">　自動更新失敗，顯示的是舊資料</span>
        </span>
        <button type="button" class="btn btn-sm btn-outline-secondary text-nowrap" :disabled="refreshing" @click="loadOverview()">
          <i class="fa-solid fa-rotate me-1" :class="{ 'fa-spin': refreshing }"></i>重新讀取
        </button>
        <button type="button" class="btn btn-sm btn-outline-primary text-nowrap" title="換成新版面（會重新整理頁面）" @click="switchLayout('a')">試用新版</button>
      </div>
      <DeviceToolbar v-show="activeTab === 'overview'" v-model:filterText="filterText" v-model:onlyLowBattery="onlyLowBattery"
        v-model:errorFilter="errorFilter" :statusFilter="statusFilter" :statusCounts="statusCounts" :lowBatteryCount="lowBatteryCount"
        :devices="devices" :shownCount="visibleDevices.length" :filtered="filtered" :warningsState="warningsState" @clear="clearFilters"
        @toggle-status="key => statusFilter[key] = !statusFilter[key]" />
    </div>
  </div>

  <div class="container-fluid mt-2" v-if="errorMessages.length">
    <div class="alert alert-danger alert-dismissible py-2 mb-0" role="alert">
      <div v-for="message of errorMessages" :key="message"><i class="fa-solid fa-circle-exclamation me-1"></i>{{ message }}</div>
      <button type="button" class="btn-close py-2" aria-label="關閉" @click="errorMessages = []"></button>
    </div>
  </div>

  <!-- 設備總覽：機台卡片，點卡片進入單一機器 -->
  <div class="container-fluid mt-2 mb-4" v-show="activeTab === 'overview'">
    <div class="row g-2" v-if="loadingCards">
      <div class="col-12 col-lg-6 col-xl-4" v-for="i in 6" :key="i">
        <div class="card placeholder-glow" aria-hidden="true">
          <div class="card-header"><span class="placeholder col-4"></span></div>
          <div class="card-body">
            <span class="placeholder col-7 mb-2"></span>
            <span class="placeholder col-12 mb-2" style="height: 48px"></span>
            <span class="placeholder col-12" style="height: 80px"></span>
          </div>
        </div>
      </div>
      <div class="col-12 text-center text-secondary small">
        <span class="spinner-border spinner-border-sm me-1"></span>資料讀取中
      </div>
    </div>
    <div class="row g-2" v-else>
      <div class="col-12 col-lg-6 col-xl-4" v-for="item of visibleDevices" :key="item.device">
        <DeviceCard :item="item" clickable :errorFilter="warningsState === 'ready' ? errorFilter : undefined" @open="openDevice" @pick-error="pickError" />
      </div>
      <div class="col-12" v-if="!visibleDevices.length">
        <div class="card"><div class="card-body text-center text-muted py-4">
          <template v-if="devices.length">
            <div>共 {{ devices.length }} 台，沒有同時符合所有過濾條件的機台。每個條件單獨符合的台數：</div>
            <div v-for="reason of filterReasons" :key="reason.label" :class="{ 'text-danger': !reason.count }">{{ reason.label }}：{{ reason.count }} 台</div>
            <button type="button" class="btn btn-sm btn-outline-primary mt-2" @click="clearFilters">清除過濾</button>
          </template>
          <template v-else>沒有取得機台資料</template>
        </div></div>
      </div>
    </div>
  </div>

  <!-- 單一機器：搜尋列 → 該機台卡片（不含最新 3 筆）→ 資料表 → 圖表 -->
  <div class="container-fluid mt-2 mb-4" v-show="activeTab === 'device'">
    <HistorySearchBar ref="searchBar" :deviceList="deviceList" :loading="historyBusy" :now="now" :canDownload="historyRows.length !== 0"
      @search="searchHistory" @download="downloadCsv" />
    <div class="mt-2" v-if="shownItem">
      <DeviceCard :item="shownItem" :showLatest="false" />
    </div>
    <!-- 還沒有這一台的結果時不顯示資料表與圖表，避免把別台的資料看成這一台的 -->
    <div class="card mt-2" v-if="historyMessage">
      <div class="card-body text-center text-muted py-5" role="status">
        <span class="spinner-border mb-2" v-if="pendingDevice"></span>
        <i class="fa-solid fa-chart-line fa-2x mb-2 d-block" v-else></i>
        <div>{{ historyMessage }}</div>
      </div>
    </div>
    <template v-else>
      <div class="alert alert-warning small py-1 px-2 mt-2 mb-0" v-for="notice of historyNotices" :key="notice">
        <i class="fa-solid fa-triangle-exclamation me-1"></i>{{ notice }}
      </div>
      <div class="mt-2"><HistoryTable :rows="historyRows" :loading="historyLoading" :failed="historyFailed" /></div>
      <div class="mt-2">
        <HistoryCharts :rows="historyRows" :errorRows="errorRows" :loading="historyLoading" :errorLoading="errorLoading"
          :failed="historyFailed" :errorFailed="errorFailed" />
      </div>
    </template>
  </div>
</template>

<script>
import { markRaw } from 'vue'
import DeviceCard from '../../components/DeviceCard.vue'
import DeviceToolbar from '../../components/DeviceToolbar.vue'
import HistoryCharts from '../../components/HistoryCharts.vue'
import HistorySearchBar from '../../components/HistorySearchBar.vue'
import HistoryTable from '../../components/HistoryTable.vue'
import { getHistory, getWarningHistory } from '../../api/index.js'
import { fetchOverview } from '../../api/overview.js'
import { switchLayout } from '../../layout.js'
import { errorText } from '../../api/fetchJson.js'
import { taiwanFormat } from '../../assets/TaiwanTime.js'
import { pickOnly } from '../../utils/errorFilter.js'
import { buildDevices, countStatus, explainFilter, filterDevices, recentUploads } from '../../utils/overview.js'
import { buildCsv, historyLimitNotice, warningLimitNotice } from '../../utils/history.js'

const REFRESH_MS = 60 * 1000
const clockText = taiwanFormat('%H:%M')

/** 總覽的過濾條件，全部成立才顯示；errorFilter 是 1 小時內錯誤的選項（utils/errorFilter.js） */
const noFilters = () => ({
  filterText: '',
  statusFilter: { online: true, stale: true, offline: true },
  onlyLowBattery: false,
  errorFilter: [],
})

export default {
  components: { DeviceCard, DeviceToolbar, HistoryCharts, HistorySearchBar, HistoryTable },
  data() {
    return {
      tabs: [
        { key: 'overview', label: '設備總覽', icon: 'fa-table-cells-large' },
        { key: 'device', label: '單一機器', icon: 'fa-chart-line' },
      ],
      activeTab: 'overview',
      errorMessages: [],
      now: Date.now(),

      /** 以機台編號為鍵（utils/overview.js） */
      info: {},
      last3: {},
      warnings: {},
      /** 錯誤資料：'loading' 還沒讀到、'ready'、'failed' 最近一次讀取失敗（不能當成沒有錯誤，錯誤過濾暫停） */
      warningsState: 'loading',
      /** 讀取錯誤資料時最近有上傳的機台：不在錯誤資料裡就是沒有錯誤 */
      recent: [],
      loadingCards: true,
      refreshing: false,
      refreshFailed: false,
      lastUpdated: null,
      ...noFilters(),

      /** 單一機器頁籤目前的機台；historyRequested＝已經替它送出查詢 */
      historyDevice: '',
      historyRequested: false,
      /** 查詢中又點了別台卡片：查完接著查這台 */
      pendingDevice: '',
      historyRows: [],
      errorRows: [],
      historyLoading: false,
      historyFailed: false,
      errorLoading: false,
      errorFailed: false,
      /** 這次查詢遇到伺服器忙碌 */
      historyRefused: false,
      historyNotices: [],
    }
  },
  computed: {
    devices() {
      return buildDevices({ info: this.info, last3: this.last3, warnings: this.warnings, recent: this.recent }, this.now)
    },
    deviceList() {
      return this.devices.map(item => item.device)
    },
    visibleDevices() {
      return filterDevices(this.devices, this.activeFilter)
    },
    activeFilter() {
      return { text: this.filterText, status: this.statusFilter, onlyLowBattery: this.onlyLowBattery, errors: this.warningsState === 'ready' ? this.errorFilter : [] }
    },
    /** 每個有作用的條件單獨符合幾台 */
    filterReasons() {
      return explainFilter(this.devices, this.activeFilter)
    },
    filtered() {
      return this.filterReasons.length > 0 || this.errorFilter.length > 0
    },
    statusCounts() {
      return countStatus(this.devices)
    },
    lowBatteryCount() {
      return this.devices.filter(item => item.lowBattery).length
    },
    /** 單一機器頁籤的卡片：等待中的機台優先 */
    shownItem() {
      return this.devices.find(item => item.device === (this.pendingDevice || this.historyDevice))
    },
    /** 有文字時取代資料表與圖表 */
    historyMessage() {
      if (this.pendingDevice) return `等待查詢 ${this.pendingDevice}：${this.historyDevice} 的查詢完成後就會開始`
      if (!this.historyDevice) return '請選擇機台與日期後按「搜尋」'
      return this.historyRequested ? '' : `還沒有查詢 ${this.historyDevice}：請填好開始與結束日期後按「搜尋」`
    },
    historyBusy() {
      return this.historyLoading || this.errorLoading
    },
    lastUpdatedText() {
      return this.lastUpdated ? clockText(this.lastUpdated) : '—'
    },
  },
  methods: {
    switchLayout,
    switchTab(key) {
      this.activeTab = key
    },
    /** 總覽點卡片：切到單一機器，用搜尋列目前的日期與筆數查這台；上一個查詢還沒完就等它完再查 */
    openDevice(device) {
      this.switchTab('device')
      if (this.historyBusy) {
        this.pendingDevice = device
        this.$refs.searchBar.searchDevice(device) // 查詢中不會送出，只讓輸入框跟著換
      } else {
        this.searchDevice(device)
      }
    },
    /** 日期沒填、不能查詢時，換到這台並清掉上一台的結果 */
    searchDevice(device) {
      if (this.$refs.searchBar.searchDevice(device)) return
      this.resetHistory(device)
      this.historyRequested = false
    },
    clearFilters() {
      Object.assign(this, noFilters())
    },
    pickError(choice) {
      this.errorFilter = pickOnly(this.errorFilter, choice)
    },
    showError(what, error) {
      console.error(what, error)
      const message = errorText(what, error)
      if (!this.errorMessages.includes(message)) this.errorMessages.push(message)
    },

    /**
     * 讀取總覽的資料；請求依序送，避免觸發伺服器限流（src/api/overview.js）。
     * 讀不到的那一項保留上一次的資料。background＝每分鐘的自動更新，失敗只在更新時間旁提示。
     */
    async loadOverview(background = false) {
      if (this.refreshing) return
      this.refreshing = true
      if (!background) this.errorMessages = []
      let failed = false
      let infoRead = false
      await fetchOverview(({ key, what, value, at, error }) => {
        if (error) {
          failed = true
          if (background) console.error(what, error)
          else this.showError(what, error)
        } else {
          this[key] = value // key 是 info、last3、warnings
          if (key === 'info') infoRead = true
          // 機台資訊這次沒讀到時，舊資料不能用來判斷「沒有錯誤」
          if (key === 'warnings') this.recent = infoRead ? recentUploads(this.info, at) : []
        }
        if (key === 'warnings') this.warningsState = error ? 'failed' : 'ready'
        this.now = Date.now()
        this.loadingCards = false // 機台資訊讀到就先顯示卡片，不等另外兩份
      })
      this.refreshFailed = failed
      if (!failed) this.lastUpdated = new Date()
      this.refreshing = false
    },

    /** 換到這台並清掉上一次的結果：不能把上一台的資料留在新機台底下 */
    resetHistory(device) {
      this.historyDevice = device
      this.errorMessages = []
      this.historyRows = []
      this.errorRows = []
      this.historyNotices = []
      this.historyFailed = this.errorFailed = this.historyRefused = false
    },
    async searchHistory(filters) {
      this.resetHistory(filters.device)
      this.historyRequested = true
      this.historyLoading = this.errorLoading = true
      // 請求依序送，避免觸發伺服器限流；其中一個失敗不影響另一個
      try {
        this.historyRows = markRaw(await getHistory(filters))
        this.addNotice(historyLimitNotice(this.historyRows.length, filters.maxNum))
      } catch (error) {
        this.historyFailed = true
        this.historyRefused = !!error.busy
        this.showError('查詢歷史資料', error)
      }
      this.historyLoading = false
      // 已經改點別台就不用再查這台的錯誤碼
      if (!this.pendingDevice) {
        try {
          this.errorRows = markRaw(await getWarningHistory(filters))
          this.addNotice(warningLimitNotice(this.errorRows.length))
        } catch (error) {
          this.errorFailed = true
          this.historyRefused ||= !!error.busy
          this.showError('查詢錯誤碼紀錄', error)
        }
      }
      this.errorLoading = false

      if (this.pendingDevice) {
        await this.$nextTick() // 等搜尋列收到 loading＝false
        const device = this.pendingDevice
        this.pendingDevice = ''
        this.searchDevice(device)
      }
    },
    addNotice(notice) {
      if (notice) this.historyNotices.push(notice)
    },
    downloadCsv() {
      const url = URL.createObjectURL(new Blob([buildCsv(this.historyRows)], { type: 'text/csv;charset=utf-8' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `${this.historyDevice}_${taiwanFormat('%Y%m%d_%H%M%S')(new Date())}.csv`
      link.click()
      URL.revokeObjectURL(url)
    },
  },
  mounted() {
    // 每分鐘更新一次：「幾分鐘前」與連線狀態跟著變；網頁在前景、沒有正在查歷史資料時才重讀
    this.timer = setInterval(() => {
      this.now = Date.now()
      if (!document.hidden && !this.historyBusy) this.loadOverview(true)
    }, REFRESH_MS)
    this.loadOverview()
  },
  unmounted() {
    clearInterval(this.timer)
  },
}
</script>

<style>
/* 頁首固定在上方（手機寬度時不固定，過濾列換行後會占掉半個畫面） */
.page-header {
  background-color: var(--bs-tertiary-bg);
  border-bottom: 1px solid var(--bs-border-color);
}
@media (min-width: 992px) {
  .page-header {
    position: sticky;
    top: 0;
    z-index: 1020;
  }
}
.page-tabs {
  border-bottom: none;
}
.page-tabs .nav-link {
  white-space: nowrap;
}
.update-ing {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  right: 0;
  background-color: rgba(0, 0, 0, 0.5);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 2rem;
  z-index: 2;
}
</style>
