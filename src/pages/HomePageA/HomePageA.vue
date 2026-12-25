<!-- 水文刻度版面。資料讀取、過濾、自動更新、歷史查詢都繼承 HomePage（extends），這裡只換畫面，
     另外加上排序、卡片密度、頁首切換機台與對照機台 -->
<template>
  <header class="mast">
    <div class="mast-top">
      <button type="button" class="mast-brand" title="回設備總覽" @click="goOverview">
        <span class="mast-kicker">複合式水情盒</span>
        <h1>雲端總覽</h1>
      </button>
      <div class="mast-date">
        <span>{{ todayText }}</span>
        <span class="mast-note" title="每分鐘自動更新（網頁在背景時暫停）">資料更新 {{ lastUpdatedText }}</span>
        <span v-if="refreshFailed" class="a-bad">自動更新失敗，顯示的是舊資料</span>
      </div>
      <button type="button" class="a-btn" title="重新讀取" aria-label="重新讀取" :disabled="refreshing" @click="loadOverview()">
        <svg viewBox="0 0 24 24" class="a-ico" :class="{ 'a-spin': refreshing }"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v4h-4"/></svg><span>重新讀取</span>
      </button>
      <button type="button" class="a-btn layout-switch" title="切回舊版面（會重新整理頁面）" @click="switchLayout('classic')">回舊版</button>
    </div>
    <nav class="mast-tabs">
      <button type="button" :class="{ on: activeTab === 'overview' }" @click="goOverview">設備總覽</button>
      <button type="button" :class="{ on: activeTab === 'device' }" @click="switchTab('device')">單一機器<template v-if="shownItem">　<b class="mono">{{ shownItem.device }}</b></template></button>
    </nav>
  </header>

  <div v-if="errorMessages.length" class="page-alert">
    <div class="a-alert" role="alert">
      <div><div v-for="message of errorMessages" :key="message">{{ message }}</div></div>
      <button type="button" aria-label="關閉" @click="errorMessages = []">×</button>
    </div>
  </div>

  <!-- 設備總覽 -->
  <main v-show="activeTab === 'overview'" class="overview">
    <p v-if="devices.length" class="lede">
      共 <b class="mono">{{ devices.length }}</b> 台儀器。
      <b class="mono a-ok">{{ statusCounts.online }}</b> 台連線中，
      <b class="mono" :class="{ 'a-bad': statusCounts.offline }">{{ statusCounts.offline }}</b> 台超過 3 小時沒連線，
      <template v-if="warningsState === 'ready'"><b class="mono" :class="{ 'a-bad': withErrorCount }">{{ withErrorCount }}</b> 台近 1 小時出現錯誤碼，</template>
      <b class="mono" :class="{ 'a-bad': lowBatteryCount }">{{ lowBatteryCount }}</b> 台電池快用完。
    </p>
    <div class="filters">
      <label class="search">
        <svg viewBox="0 0 24 24" class="a-ico"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg>
        <input v-model.trim="filterText" placeholder="搜尋編號或韌體版本" aria-label="搜尋機台">
      </label>
      <div class="chips" role="group" aria-label="連線狀態">
        <button v-for="option of STATUS_FILTER_OPTIONS" :key="option.key" type="button" class="chip" :class="['st-' + option.key, { on: statusFilter[option.key] }]"
          :aria-pressed="statusFilter[option.key]" @click="statusFilter[option.key] = !statusFilter[option.key]">
          <i class="dot"></i>{{ option.label }}<span class="mono">{{ statusCounts[option.key] }}</span>
        </button>
      </div>
      <button type="button" class="toggle" :class="{ on: onlyLowBattery }" :aria-pressed="onlyLowBattery" @click="onlyLowBattery = !onlyLowBattery">
        只看電池快用完 <span class="mono">{{ lowBatteryCount }}</span>
      </button>
      <AErrorFilter v-model="errorFilter" :devices="devices" :state="warningsState" />
      <div class="a-seg" role="group" aria-label="排序">
        <button type="button" :class="{ on: sortBy === 'id' }" :aria-pressed="sortBy === 'id'" @click="sortBy = 'id'">依編號</button>
        <button type="button" :class="{ on: sortBy === 'issue' }" :aria-pressed="sortBy === 'issue'" @click="sortBy = 'issue'">問題在前</button>
      </div>
      <div class="a-seg" role="group" aria-label="卡片密度">
        <button type="button" :class="{ on: density === 'standard' }" :aria-pressed="density === 'standard'" @click="density = 'standard'">標準</button>
        <button type="button" :class="{ on: density === 'compact' }" :aria-pressed="density === 'compact'" @click="density = 'compact'">緊湊</button>
      </div>
    </div>
    <p v-if="filtered" class="filter-state" role="status">
      顯示 {{ visibleDevices.length }} / {{ devices.length }} 台
      <button type="button" class="link" @click="clearFilters">清除過濾</button>
      <span v-if="errorFilter.length && warningsState === 'failed'" class="a-bad">錯誤資料讀取失敗，目前沒有依錯誤過濾；讀到後會恢復</span>
    </p>

    <template v-if="loadingCards">
      <p class="empty" role="status">資料讀取中…</p>
      <div class="cards" aria-hidden="true"><div v-for="i in 6" :key="i" class="card-skeleton"></div></div>
    </template>
    <p v-else-if="!devices.length" class="empty">沒有取得機台資料</p>
    <div v-else-if="!visibleDevices.length" class="history-message">
      <div>共 {{ devices.length }} 台，沒有同時符合所有過濾條件的機台。每個條件單獨符合的台數：</div>
      <div v-for="reason of filterReasons" :key="reason.label" :class="{ 'a-bad': !reason.count }">{{ reason.label }}：{{ reason.count }} 台</div>
      <button type="button" class="link" @click="clearFilters">清除過濾</button>
    </div>
    <template v-else>
      <p class="gauge-hint">{{ GAUGE_HINT }}</p>
      <div class="cards" :class="'density-' + density">
        <AGaugeCard v-for="item of sortedDevices" :key="item.device" :item="item" :compact="density === 'compact'" :now="now"
          :errorFilter="warningsState === 'ready' ? errorFilter : undefined" @open="openDevice" @pick-error="pickError" />
      </div>
    </template>
  </main>

  <!-- 單一機器：頁首（摘要句、切換機台）→ 站網對照 → 本機現場 → 歷史資料與明細 -->
  <main v-show="activeTab === 'device'" class="detail">
    <header class="dh">
      <button type="button" class="dh-back" @click="goOverview">← 返回總覽</button>
      <div class="dh-row">
        <div v-if="shownItem" class="dh-id">
          <p v-if="shownItem.info?.firmware_version" class="dh-kicker">韌體 {{ shownItem.info.firmware_version }}</p>
          <h2 class="dh-title">{{ shownItem.device }}</h2>
          <p class="dh-sum"><span v-for="(part, i) of summary" :key="i" :class="part.cls && [part.cls, 'dh-strong']">{{ part.text }}</span></p>
        </div>
        <p v-else class="empty dh-id">從總覽點一台，或在這裡選機台。</p>
        <!-- 可以打字也可以從清單選；是清單中的機台才查，日期與筆數沿用頁底的查詢列 -->
        <label class="a-field dh-switch">切換機台
          <input v-model.trim="switchID" list="dh-device-list" placeholder="輸入或選擇機台" autocomplete="off" :class="{ 'dh-invalid': switchID && !deviceList.includes(switchID) }"
            @focus="$event.target.select()" @change="switchDevice" @keydown.enter.prevent="switchDevice">
          <datalist id="dh-device-list"><option v-for="id of deviceList" :key="id" :value="id"></option></datalist>
        </label>
      </div>
    </header>

    <template v-if="shownItem">
      <!-- 還沒有這一台的結果時不顯示圖表與資料表，避免把別台的資料看成這一台的 -->
      <p v-if="historyMessage" class="history-message" role="status">{{ historyMessage }}</p>
      <ANetworkCharts v-else v-model:expanded="networkOpen" :own="ownStation" :peers="peerStations" :candidates="peerCandidates"
        :loading="historyLoading" :failed="historyFailed" :errorLoading="errorLoading" :errorFailed="errorFailed" :peerWait="peers.waitSeconds" @toggle-peer="peers.toggle($event)" />

      <section class="site">
        <h2 class="sec-title">本機現場</h2>
        <div class="site-body">
          <div v-if="siteSensors.length" class="site-gauges">
            <GaugeRuler v-for="sensor of siteSensors" :key="sensor.field" :sensor="sensor" :rows="shownItem.last3" />
            <p>{{ GAUGE_HINT }}</p>
          </div>
          <div class="site-text">
            <dl class="site-meta">
              <div><dt>連線</dt><dd>{{ connection.text }}<template v-if="connection.ago">（{{ connection.ago }}）</template></dd></div>
              <div><dt>最新連線</dt><dd class="mono">{{ shownItem.info ? formatTaiwanDateTime(shownItem.info.updated_at) : '沒有機台資訊' }}</dd></div>
              <div v-if="shownItem.last3.length"><dt>最新資料</dt><dd><span class="mono">{{ formatTaiwanDateTime(shownItem.last3[0].data_time) }}</span><span v-if="isTimeUntrusted(shownItem.last3[0])" class="a-bad">　{{ untrustedLabel }}</span></dd></div>
            </dl>
            <DeviceSigns :item="shownItem" :limit="Infinity" />
          </div>
        </div>
      </section>
    </template>

    <section class="records">
      <h2 class="sec-title">歷史資料與明細</h2>
      <ASearchBar ref="searchBar" :deviceList="deviceList" :loading="ownBusy" :now="now" :canDownload="historyRows.length !== 0" @search="searchHistory" @download="downloadCsv" />
      <template v-if="!historyMessage">
        <p v-for="notice of historyNotices" :key="notice" class="a-note limit">{{ notice }}</p>
        <AHistoryTable :rows="historyRows" :loading="historyLoading" :failed="historyFailed" />
      </template>
    </section>
  </main>
</template>

<script>
import { markRaw } from 'vue'
import HomePage from '../HomePage/HomePage.vue'
import AErrorFilter from '../../components/a/AErrorFilter.vue'
import AGaugeCard from '../../components/a/AGaugeCard.vue'
import AHistoryTable from '../../components/a/AHistoryTable.vue'
import ANetworkCharts from '../../components/a/ANetworkCharts.vue'
import ASearchBar from '../../components/a/ASearchBar.vue'
import DeviceSigns from '../../components/a/DeviceSigns.vue'
import GaugeRuler from '../../components/a/GaugeRuler.vue'
import { getHistory } from '../../api/index.js'
import { formatTaiwanDateTime, taiwanFormat } from '../../assets/TaiwanTime.js'
import { connectionText, deviceSummary } from '../../components/a/detailModel.js'
import { sensorsWithData } from '../../components/a/gaugeModel.js'
import { STATUS_FILTER_OPTIONS } from '../../constants/connection.js'
import { isTimeUntrusted, PRESSURE_NAME, PRESSURE_NOTE, TIME_UNTRUSTED_LABEL } from '../../constants/dataQuality.js'
import { sortDevices } from './overviewModel.js'
import { withPeers } from './withPeers.js'

/** 原版面的頁面加上對照機台；markRaw：資料量大，不包成 reactive */
const PeerPage = withPeers(HomePage, async (...args) => markRaw(await getHistory(...args)))

const GAUGE_HINT = `量水尺：雷達、聲波由上往下量到水面，數字越大水位越低，尺的底端不是河床；${PRESSURE_NAME}由下往上畫（${PRESSURE_NOTE}）。`
const dateText = taiwanFormat('%Y 年 %-m 月 %-d 日')
const weekday = taiwanFormat('%w')

const SORT_KEY = 'multiwater.cloudweb.a.sort'
const DENSITY_KEY = 'multiwater.cloudweb.a.density'
/** 讀出記住的選擇；讀不到或不認得時用第一個 */
function readChoice(key, allowed) {
  try {
    const saved = localStorage.getItem(key)
    return allowed.includes(saved) ? saved : allowed[0]
  } catch {
    return allowed[0]
  }
}
function saveChoice(key, value) {
  try { localStorage.setItem(key, value) } catch { /* 存不了只影響下次開啟 */ }
}

export default {
  name: 'HomePageA',
  extends: PeerPage,
  components: { AErrorFilter, AGaugeCard, AHistoryTable, ANetworkCharts, ASearchBar, DeviceSigns, GaugeRuler },
  data() {
    return {
      GAUGE_HINT,
      STATUS_FILTER_OPTIONS,
      untrustedLabel: TIME_UNTRUSTED_LABEL,
      sortBy: readChoice(SORT_KEY, ['id', 'issue']),
      density: readChoice(DENSITY_KEY, ['standard', 'compact']),
      /** 離開總覽時的捲動位置，返回時還原 */
      overviewScrollY: 0,
      /** 頁首「切換機台」欄的內容 */
      switchID: '',
    }
  },
  computed: {
    sortedDevices() {
      return sortDevices(this.visibleDevices, this.sortBy)
    },
    withErrorCount() {
      return this.devices.filter(item => item.warnings?.length).length
    },
    todayText() {
      const today = new Date(this.now)
      return `${dateText(today)}　星期${'日一二三四五六'[weekday(today)]}`
    },
    connection() {
      return connectionText(this.shownItem)
    },
    summary() {
      return deviceSummary(this.shownItem)
    },
    siteSensors() {
      return sensorsWithData(this.shownItem.last3)
    },
    ownStation() {
      return { id: this.historyDevice, rows: this.historyRows, errorRows: this.errorRows }
    },
  },
  watch: {
    sortBy(value) {
      saveChoice(SORT_KEY, value)
    },
    density(value) {
      saveChoice(DENSITY_KEY, value)
    },
    'shownItem.device'(device) {
      this.switchID = device ?? ''
    },
  },
  methods: {
    formatTaiwanDateTime,
    isTimeUntrusted,
    async goOverview() {
      if (this.activeTab === 'overview') return
      this.switchTab('overview')
      await this.$nextTick()
      window.scrollTo(0, this.overviewScrollY)
    },
    switchTab(key) {
      if (this.activeTab === 'overview' && key !== 'overview') this.overviewScrollY = window.scrollY
      HomePage.methods.switchTab.call(this, key)
    },
    openDevice(device) {
      PeerPage.methods.openDevice.call(this, device)
      window.scrollTo(0, 0)
    },
    switchDevice() {
      if (this.deviceList.includes(this.switchID) && this.switchID !== this.shownItem?.device) this.openDevice(this.switchID)
    },
  },
}
</script>

<style scoped>
/* ---- 報頭 ---- */
.mast { padding: 22px var(--page-pad) 0; border-bottom: 3px double var(--ink); background: linear-gradient(var(--paper-2), transparent); }
.mast-top { display: flex; align-items: flex-end; gap: 16px 24px; }
.mast-brand { border: 0; background: transparent; padding: 0; text-align: left; }
.mast-kicker { font: 600 12px var(--sans); letter-spacing: .32em; color: var(--teal); }
.mast h1 { margin: 2px 0 0; font: 900 40px/1 var(--serif); letter-spacing: .08em; }
.mast-date { margin-left: auto; text-align: right; display: flex; flex-direction: column; font: 500 13px var(--sans); color: var(--ink-2); }
.mast-note { font-size: 12px; color: var(--mute); }
.layout-switch { border-style: dashed; }
.mast-tabs { display: flex; gap: 28px; margin-top: 14px; }
.mast-tabs button { border: 0; background: transparent; padding: 8px 0 10px; font: 700 15px var(--sans); color: var(--mute); border-bottom: 3px solid transparent; margin-bottom: -3px; }
.mast-tabs button.on { color: var(--ink); border-color: var(--teal); }
.page-alert { padding: 12px var(--page-pad) 0; }

/* ---- 設備總覽 ---- */
.overview, .detail { padding: 18px var(--page-pad) 40px; }
.lede { margin: 6px 0 16px; font: 500 19px/1.6 var(--serif); max-width: 1000px; }
.lede b { font-size: 21px; }
.filters { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 18px; padding: 12px 0; border-top: 1px solid var(--rule); border-bottom: 1px solid var(--rule);
  position: sticky; top: 0; z-index: 1000; background: rgba(247, 242, 232, .94); backdrop-filter: blur(3px); }
.search { display: flex; align-items: center; gap: 8px; border-bottom: 1.5px solid var(--ink); padding: 3px 2px; min-width: 280px; }
.search input { border: 0; background: transparent; outline: none; width: 100%; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border: 1px solid var(--rule); background: transparent; border-radius: 99px; font-size: 13px; color: var(--mute); }
.chip .mono { font-size: 12px; }
.chip .dot { width: 8px; height: 8px; border-radius: 50%; background: currentColor; opacity: .4; }
.chip.on { color: var(--ink); border-color: var(--ink); background: var(--paper-2); }
.chip.on .dot { opacity: 1; }
.chip.st-online.on .dot { background: var(--status-online); }
.chip.st-stale.on .dot { background: var(--status-stale); }
.chip.st-offline.on .dot { background: var(--status-offline); }
.toggle { display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--ink); background: transparent; padding: 4px 12px; font-size: 13px; border-radius: 2px; }
.toggle.on { background: var(--teal); border-color: var(--teal); color: #fff; }

.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(390px, 1fr)); gap: 18px; margin-top: 12px; }
.cards.density-compact { grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 10px; }
.gauge-hint { margin: 12px 0 0; font-size: 12px; color: var(--mute); }
.filter-state { display: flex; flex-wrap: wrap; gap: 4px 12px; margin: 10px 0 0; font-size: 13px; }
.link { padding: 0; border: 0; background: none; color: var(--teal); text-decoration: underline; }
.card-skeleton { height: 230px; background: var(--paper-2); border: 1px solid var(--rule-soft); animation: a-pulse 1.4s ease-in-out infinite; }
@keyframes a-pulse { 50% { opacity: .5; } }
.empty { margin: 18px 0; color: var(--mute); font: 500 16px var(--serif); }

/* ---- 單一機器 ---- */
.dh { padding-bottom: 14px; border-bottom: 2px solid var(--ink); }
.dh-back { padding: 0; border: 0; background: none; font: 700 14px var(--sans); color: var(--teal); }
.dh-back:hover { text-decoration: underline; }
.dh-row { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px 24px; margin-top: 10px; }
.dh-id { flex: 1 1 520px; min-width: 0; margin: 0; }
.dh-kicker { margin: 0; font: 700 12px var(--sans); letter-spacing: .2em; color: var(--teal); }
.dh-title { margin: 4px 0 6px; font: 800 38px/1.15 var(--mono); letter-spacing: -.01em; overflow-wrap: anywhere; }
.dh-strong { font-weight: 800; }
.dh-sum { margin: 0; max-width: 900px; font: 500 17px/1.7 var(--serif); }
.dh-switch input { min-width: 180px; }
.dh-invalid { border-bottom-color: var(--red) !important; color: var(--red) !important; }
.sec-title { margin: 0; padding-top: 14px; border-top: 2px solid var(--ink); font: 900 24px var(--serif); }
.history-message { margin: 22px 0 0; padding: 30px; border: 1.5px dashed var(--rule); text-align: center; font: 500 16px var(--serif); color: var(--ink-2); }
.site { margin-top: 22px; }
.site-body { display: flex; flex-wrap: wrap; gap: 20px 34px; padding-top: 14px; }
.site-gauges { display: flex; flex-wrap: wrap; gap: 14px 22px; max-width: 320px; }
.site-gauges p { margin: 0; font-size: 12px; color: var(--mute); }
.site-text { flex: 1 1 320px; min-width: 0; }
.site-meta { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 8px 24px; margin: 0 0 12px; }
.site-meta > div { padding-top: 4px; border-top: 1px solid var(--rule); }
.site-meta dt { font-size: 11px; color: var(--mute); letter-spacing: .1em; }
.site-meta dd { margin: 0; font-weight: 500; }
.records { margin-top: 26px; }
.limit { margin: 14px 0 0; }

@media (max-width: 760px) {
  .mast { padding-top: 14px; }
  .mast h1 { font-size: 30px; }
  .mast-top { flex-wrap: wrap; gap: 8px 12px; }
  .mast-date { order: 3; width: 100%; text-align: left; flex-direction: row; gap: 10px; font-size: 12px; }
  .mast-top .a-btn span { display: none; }
  .lede { font-size: 16px; }
  .lede b { font-size: 17px; }
  /* 手機上過濾列有好幾行，不固定在上方，免得占掉半個畫面 */
  .filters { position: relative; gap: 8px 10px; }
  .search { min-width: 0; width: 100%; }
  .cards, .cards.density-compact { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .dh-title { font-size: 28px; }
  .dh-switch, .dh-switch input { width: 100%; min-width: 0; }
}
</style>
