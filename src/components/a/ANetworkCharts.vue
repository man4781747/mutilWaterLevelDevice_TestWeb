<!-- 站網對照：每項量測一張圖，本機與勾選的機台疊在同一條時間軸；下方本機診斷只畫本機。
     預設摺疊，收起時不建 ECharts。所有圖共用時間軸、縮放與游標 -->
<template>
  <section class="anc" :class="{ folded: !expanded }">
    <header class="anc-head">
      <h3><button type="button" class="anc-fold" :aria-expanded="expanded" @click="$emit('update:expanded', !expanded)">站網對照</button></h3>
      <p v-if="!expanded" class="anc-range">點一下展開圖表：各項量測、錯誤碼時間軸，並可疊上其他機台</p>
      <p v-else-if="hasData" class="anc-range mono">{{ rangeText }}</p>
      <div v-if="expanded" class="anc-tools">
        <details class="anc-peers" ref="peerBox" @toggle="placePeers" @keydown.esc="closePeers">
          <summary ref="peerButton">對照機台　<b class="mono">已選 {{ peers.length }} / {{ MAX_PEERS }}</b></summary>
          <div class="anc-peer-list" ref="peerList" role="group" aria-label="對照機台">
            <p class="anc-hint">最多 {{ MAX_PEERS }} 台，用本機這次的日期範圍依序查詢</p>
            <p v-if="!candidates.length" class="anc-hint">沒有其他機台</p>
            <label v-for="id of candidates" :key="id" :class="{ off: peerDisabled(id) }">
              <input type="checkbox" :checked="isPeer(id)" :disabled="peerDisabled(id)" @change="$emit('toggle-peer', id)"><b class="mono">{{ id }}</b>
            </label>
          </div>
        </details>
        <button v-if="hasData" type="button" class="a-btn small" title="也可以在圖上按兩下" @click="resetZoom">還原縮放</button>
      </div>
    </header>

    <template v-if="expanded">
      <p v-if="loading" class="anc-note" role="status">查詢中…</p>
      <p v-else-if="failed" class="anc-note a-bad">查詢失敗，沒有取得資料</p>
      <ul v-if="peers.length" class="anc-keys">
        <li v-for="s of stationKeys" :key="s.id"><i :style="{ background: s.color }"></i><b class="mono">{{ s.id }}</b><span :class="s.bad ? 'a-bad' : 'a-mute'">{{ s.state }}</span>
          <button v-if="s.pending" type="button" class="anc-cancel" :aria-label="`取消對照 ${s.id}`" @click="$emit('toggle-peer', s.id)">取消</button></li>
      </ul>
      <p v-if="peerWait" class="anc-note">對照機台分開查詢，{{ peerWait }} 秒後查下一台</p>

      <div v-if="!hasData && !loading && !failed" class="anc-empty">這段期間沒有資料</div>
      <div v-if="hasData" class="anc-body">
        <div class="anc-time"><span>共用時間軸</span><div ref="timeline" class="anc-timeline"></div></div>
        <div v-if="model.panels.length" class="anc-grid">
          <section v-for="panel of model.panels" :key="panel.id" class="anc-panel">
            <h4>{{ panel.title }}<small>（{{ panel.unit }}）</small></h4>
            <div :ref="panel.id" class="anc-chart"></div>
            <p v-if="panel.note" class="anc-foot">{{ panel.note }}</p>
            <p v-if="panel.missing.length" class="anc-foot">{{ panel.missing.join('、') }} 沒有這項資料</p>
          </section>
        </div>
        <h3 class="anc-sub">本機診斷<small class="mono">{{ own.id }}</small></h3>
        <div class="anc-grid">
          <section class="anc-panel wide">
            <h4>錯誤碼時間軸</h4>
            <div v-if="errors.bits.length" ref="errors" class="anc-chart" :style="{ height: errorHeight + 'px' }"></div>
            <p v-else class="anc-foot" :class="{ 'a-bad': errorFailed }">{{ errorText }}</p>
          </section>
          <section v-for="panel of model.diag" :key="panel.id" class="anc-panel">
            <h4>{{ panel.title }}</h4>
            <div :ref="panel.id" class="anc-chart"></div>
          </section>
        </div>
        <p class="anc-note">
          <template v-if="model.empty.length && !loading && !failed">這段期間沒有資料的項目不畫：{{ model.empty.join('、') }}。</template>
          相鄰兩筆超過 30 分鐘時線會斷開；<b>空心點</b>是機台回報「時間不可信」的那筆。
        </p>
      </div>
      <p v-else-if="errorFailed" class="anc-note a-bad">{{ errorText }}</p>
    </template>
  </section>
</template>

<script>
import { markRaw } from 'vue'
import * as echarts from 'echarts/core'
import { LineChart, ScatterChart, CustomChart } from 'echarts/charts'
import { TooltipComponent, LegendComponent, GridComponent, DataZoomComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { taiwanFormat } from '../../assets/TaiwanTime.js'
import { buildHistoryModel } from '../../utils/chartModel.js'
import { errorTooltip, nearestTooltip } from '../../utils/chartTooltip.js'
import { buildNetworkModel, isolatedPoints, MAX_PEERS, nearestPoint, stationColor } from './networkModel.js'

echarts.use([LineChart, ScatterChart, CustomChart, TooltipComponent, LegendComponent, GridComponent, DataZoomComponent, CanvasRenderer])

// 對應 styles/a.css 的變數（canvas 讀不到 CSS 變數）
const COLORS = { ink: '#1d2a35', mute: '#8a8578', rule: '#d9d0bd', ruleSoft: '#ebe4d6', paper2: '#fffdf8', teal: '#0b5d78', red: '#c2412b' }
const FONT = "'Noto Sans TC', 'Microsoft JhengHei', 'PingFang TC', system-ui, sans-serif"
/** 一條線少於這麼多點時畫出點；多於 SAMPLE_ABOVE 時抽樣，畫起來才不會卡 */
const SYMBOL_BELOW = 40
const SAMPLE_ABOVE = 5000

const axisTime = taiwanFormat('%m/%d %H:%M')
const minuteTime = taiwanFormat('%Y/%m/%d %H:%M')
const axisText = value => axisTime(new Date(value))

const AXIS_LINE = { lineStyle: { color: COLORS.rule } }
const SPLIT_LINE = { show: true, lineStyle: { color: COLORS.ruleSoft } }
const VALUE_AXIS = {
  type: 'value', scale: true, axisLabel: { color: COLORS.mute, fontSize: 10 }, axisLine: { show: false },
  splitLine: { lineStyle: { color: COLORS.ruleSoft, type: 'dashed' } },
}
// confine：手機上提示框較寬，不限制會超出畫面
const TOOLTIP = { confine: true, backgroundColor: COLORS.paper2, borderColor: COLORS.ink, borderWidth: 1, textStyle: { color: COLORS.ink, fontSize: 12, fontFamily: FONT } }

/** 斷線灰色區（只畫在本機診斷：疊圖時各台斷線不同，用線斷開表示） */
function gapSeries(gaps) {
  return {
    id: '__gap', name: '斷線', type: 'custom', silent: true, z: 0, encode: { x: [0, 1] }, data: gaps,
    renderItem: ({ coordSys: area }, api) => {
      const start = api.coord([api.value(0), 0])[0]
      const end = api.coord([api.value(1), 0])[0]
      const shape = echarts.graphic.clipRectByRect(
        { x: start, y: area.y, width: end - start, height: area.height },
        { x: area.x, y: area.y, width: area.width, height: area.height },
      )
      return shape && { type: 'rect', shape, style: { fill: 'rgba(138, 133, 120, .16)' } }
    },
  }
}

/** 一條線 → ECharts series：線、孤立點、時間不可信的空心點；三者同名，圖例一起開關 */
function lineSeries(s) {
  const common = { name: s.name, color: s.color, yAxisIndex: s.yAxis === 2 ? 1 : 0, z: s.own ? 3 : 2 }
  const showSymbol = s.points.length < SYMBOL_BELOW
  const isolated = showSymbol || s.type === 'scatter' ? [] : isolatedPoints(s.linePoints)
  return [
    s.type === 'scatter'
      ? { ...common, type: 'scatter', data: s.points, symbolSize: 5 }
      : { ...common, type: 'line', data: s.linePoints, showSymbol, symbolSize: 4, lineStyle: { width: s.own ? 1.8 : 1.4 }, sampling: s.points.length > SAMPLE_ABOVE ? 'lttb' : undefined },
    ...(isolated.length ? [{ ...common, type: 'scatter', data: isolated, symbolSize: 4 }] : []),
    ...(s.untrustedPoints.length ? [{
      ...common, type: 'scatter', data: s.untrustedPoints, symbol: 'circle', symbolSize: 8, z: common.z + 1,
      itemStyle: { color: COLORS.paper2, borderColor: s.color, borderWidth: 1.8 },
    }] : []),
  ]
}

/**
 * 對照機台的資料列 → 圖表資料，同一份只算一次（勾選、取消別台時不重算）。
 * 不放在實例上：watch 會在 created() 之前先算一次 computed，那時實例的欄位還沒有。
 */
const peerModels = new WeakMap()
function peerModel(rows) {
  if (!peerModels.has(rows)) peerModels.set(rows, buildHistoryModel(rows, []))
  return peerModels.get(rows)
}

/** 先停掉還沒畫完的分段繪圖再銷毀；直接銷毀的話，資料很多時下一段會出錯 */
function disposeChart(chart) {
  chart.clear()
  chart.getZr().refreshImmediately()
  chart.dispose()
}

export default {
  name: 'ANetworkCharts',
  props: {
    /** 本機 { id, rows, errorRows } */
    own: { type: Object, required: true },
    /** 勾選的對照機台，依勾選順序 [{ id, rows, state, bad, pending }]；state 是狀態文字，pending 是還沒查完 */
    peers: { type: Array, default: () => [] },
    /** 下一台對照機台還要等幾秒；不放進 peers，倒數時才不會重畫圖表 */
    peerWait: { type: Number, default: 0 },
    /** 可以勾選的機台編號 */
    candidates: { type: Array, default: () => [] },
    expanded: { type: Boolean, default: false },
    loading: { type: Boolean, default: false },
    failed: { type: Boolean, default: false },
    errorLoading: { type: Boolean, default: false },
    errorFailed: { type: Boolean, default: false },
  },
  emits: ['update:expanded', 'toggle-peer'],
  data() {
    return { MAX_PEERS }
  },
  computed: {
    ownModel() {
      return markRaw(buildHistoryModel(this.own.rows, this.own.errorRows))
    },
    model() {
      return markRaw(buildNetworkModel([
        { id: this.own.id, model: this.ownModel, ready: !this.loading && !this.failed },
        ...this.peers.map(({ id, rows, pending, bad }) => ({ id, model: peerModel(rows), ready: !pending && !bad })),
      ]))
    },
    errors() {
      return this.ownModel.errors
    },
    errorHeight() {
      return Math.max(120, 50 + this.errors.bits.length * 24)
    },
    errorText() {
      return this.errorLoading ? '查詢中…' : this.errorFailed ? '查詢失敗，沒有取得錯誤碼紀錄' : '這段期間沒有錯誤碼紀錄'
    },
    hasData() {
      return this.model.extent !== null
    },
    rangeText() {
      return this.model.extent.map(time => minuteTime(new Date(time))).join(' — ')
    },
    stationKeys() {
      return [{ id: this.own.id, color: stationColor(0), state: '本機' }, ...this.peers.map((peer, i) => ({ ...peer, color: stationColor(i + 1) }))]
    },
  },
  watch: {
    model() {
      this.scheduleDraw()
    },
    expanded() {
      this.scheduleDraw()
    },
  },
  methods: {
    isPeer(id) {
      return this.peers.some(peer => peer.id === id)
    },
    peerDisabled(id) {
      return !this.isPeer(id) && this.peers.length >= MAX_PEERS
    },

    // ---- 畫圖 ----
    scheduleDraw() {
      this.$nextTick(() => {
        if (!this.isUnmounted) this.draw()
      })
    },
    /**
     * 目前的縮放（時間值）；顯示全部時是 null。存時間值而不是百分比：加入對照機台後時間範圍可能變大，
     * 百分比會跑到別的時段。
     */
    currentZoom() {
      const zoom = this.timeline?.getOption().dataZoom[0]
      if (!zoom || (zoom.start <= 0.01 && zoom.end >= 99.99)) return null
      return { startValue: zoom.startValue, endValue: zoom.endValue }
    },
    disposeAll() {
      if (this.timeline) disposeChart(this.timeline)
      this.timeline = null
      this.errorChart = null
      this.linkedCharts.forEach(disposeChart)
      this.linkedCharts = []
      this.pointerTime = null
    },
    draw() {
      // 本機的資料沒變（只換了對照機台）時保留縮放
      const zoom = this.own.rows === this.drawnRows ? this.currentZoom() : null
      this.disposeAll()
      this.drawnRows = this.own.rows
      this.needsDraw = !this.$el.clientWidth // 頁籤隱藏中量不到寬度，等顯示時再畫
      if (this.needsDraw || !this.expanded || !this.hasData) return
      this.zoom = zoom ?? { start: 0, end: 100 }
      for (const panel of this.model.panels) this.drawValues(panel, {})
      for (const panel of this.model.diag) this.drawValues(panel, { gaps: panel.gaps, legend: panel.series.length > 1 })
      if (this.errors.bits.length) this.drawErrors()
      this.drawTimeline()
    },
    initChart(el) {
      const chart = markRaw(echarts.init(el))
      chart.getZr().on('dblclick', () => this.resetZoom())
      return chart
    },
    xAxis() {
      const [min, max] = this.model.extent
      return {
        type: 'time', min, max, axisLine: AXIS_LINE, axisTick: { show: false }, splitLine: SPLIT_LINE,
        axisLabel: { formatter: axisText, hideOverlap: true, color: COLORS.mute, fontSize: 10 },
      }
    },
    insideZoom() {
      return [{ type: 'inside', filterMode: 'weakFilter', ...this.zoom }]
    },
    drawValues(panel, { gaps, legend = false }) {
      const chart = this.initChart(this.$refs[panel.id][0])
      const twoAxes = panel.series.some(s => s.yAxis === 2) && panel.series.some(s => s.yAxis !== 2)
      const series = twoAxes ? panel.series : panel.series.map(s => ({ ...s, yAxis: 1 }))
      chart.setOption({
        animation: false,
        textStyle: { fontFamily: FONT },
        legend: legend ? { type: 'scroll', top: 0, left: 0, right: 0, itemWidth: 14, itemHeight: 3, icon: 'rect', textStyle: { color: COLORS.ink, fontSize: 11 }, data: series.map(s => s.name) } : undefined,
        tooltip: { ...TOOLTIP, trigger: 'axis', axisPointer: { type: 'line', lineStyle: { color: COLORS.ink, type: 'dashed' } }, formatter: () => this.valueTooltip(chart, series) },
        grid: { left: 50, right: twoAxes ? 46 : 14, top: legend ? 28 : 10, bottom: 24, outerBoundsMode: 'none' },
        // 游標不吸附：吸附時各圖停在各自最近的資料點，連動的虛線會落在不同時間
        xAxis: { ...this.xAxis(), axisPointer: { snap: false } },
        yAxis: [VALUE_AXIS, ...(twoAxes ? [{ ...VALUE_AXIS, position: 'right', splitLine: { show: false } }] : [])],
        series: [...(gaps ? [gapSeries(gaps)] : []), ...series.flatMap(lineSeries)],
        dataZoom: this.insideZoom(),
      })
      this.linkChart(chart)
    },
    /**
     * 每條線列出最接近游標時間的一筆。不用 ECharts 給的 params：斷線處的空值可能比有值的點更接近游標，會整條漏掉。
     * 用圖例關掉的線不列。
     */
    valueTooltip(chart, series) {
      const time = this.pointerTime
      if (time == null) return ''
      const selected = chart.getOption().legend?.[0]?.selected ?? {}
      const rows = series.flatMap(s => {
        const point = selected[s.name] !== false && nearestPoint(s.points, time)
        return point ? [{ name: s.name, color: s.color, point, untrusted: s.untrustedPoints.includes(point) }] : []
      })
      return rows.length ? nearestTooltip(time, rows) : ''
    },
    /** 錯誤碼名稱的寬度：手機寬度時最多占四成 */
    errorLabelWidth(chart) {
      return Math.min(230, Math.round(chart.getWidth() * 0.4))
    },
    drawErrors() {
      const { points, bits } = this.errors
      const chart = this.errorChart = this.initChart(this.$refs.errors)
      const width = this.errorLabelWidth(chart)
      const rowOf = new Map(bits.map((bit, i) => [bit.key, i]))
      chart.setOption({
        animation: false,
        textStyle: { fontFamily: FONT },
        tooltip: { ...TOOLTIP, trigger: 'item', formatter: p => errorTooltip(p.value[0], bits[p.value[1]], p.marker) },
        grid: { left: width + 10, right: 14, top: 10, bottom: 24, outerBoundsMode: 'none' },
        xAxis: { ...this.xAxis(), axisPointer: { show: true, type: 'line', snap: false, triggerTooltip: false, label: { show: false }, lineStyle: { type: 'dashed', color: COLORS.ink } } },
        yAxis: {
          type: 'category', data: bits.map(bit => bit.label), inverse: true, axisLine: AXIS_LINE, axisTick: { show: false }, splitLine: SPLIT_LINE,
          axisLabel: { color: COLORS.ink, fontSize: 11, width, overflow: 'truncate', interval: 0 },
        },
        series: [{ name: '錯誤碼', type: 'scatter', symbol: 'rect', symbolSize: [4, 12], color: COLORS.red, data: points.map(({ time, flag }) => [time, rowOf.get(flag.key)]) }],
        dataZoom: this.insideZoom(),
      })
      this.linkChart(chart)
    },
    /** 共用時間軸：只有拉桿的一張小圖 */
    drawTimeline() {
      const chart = this.timeline = this.initChart(this.$refs.timeline)
      chart.setOption({
        animation: false,
        textStyle: { fontFamily: FONT },
        grid: { left: 0, right: 0, top: 0, height: 0 },
        xAxis: { ...this.xAxis(), show: false },
        yAxis: { show: false },
        series: [{ type: 'line', data: [] }],
        dataZoom: [{
          type: 'slider', filterMode: 'weakFilter', top: 6, left: chart.getWidth() < 700 ? 76 : 180, right: 76, height: 20,
          borderColor: COLORS.rule, fillerColor: 'rgba(11, 93, 120, .14)', handleStyle: { color: COLORS.teal },
          textStyle: { color: COLORS.ink, fontSize: 11 }, labelFormatter: axisText, ...this.zoom,
        }],
      })
      chart.on('datazoom', () => this.syncZoom(chart))
    },

    // ---- 游標與縮放連動 ----
    // 不用 echarts.connect：游標不吸附時多數圖收不到。以游標所在的時間（pointerTime）為唯一來源推給其他圖，
    // 推過去的動作一律 silent，不會再送回來。
    linkChart(chart) {
      chart.on('updateAxisPointer', event => this.syncPointer(chart, event))
      chart.on('globalout', () => this.hidePointers(chart))
      chart.on('datazoom', () => this.syncZoom(chart))
      this.linkedCharts.push(chart)
    },
    syncPointer(source, event) {
      const time = event.axesInfo?.find(info => info.axisDim === 'x')?.value
      // 游標移到繪圖區外（軸標籤、圖例）：其他圖也要清掉
      if (time == null) {
        this.hidePointers(source)
        return
      }
      this.pointerTime = time
      for (const chart of this.linkedCharts) {
        if (chart === source) continue
        // 先 hideTip：最近的資料點沒變時 ECharts 只移動提示框、不重算內容
        chart.dispatchAction({ type: 'hideTip' }, { silent: true })
        chart.dispatchAction({ type: 'updateAxisPointer', x: chart.convertToPixel({ xAxisIndex: 0 }, time), y: chart.getHeight() / 2 }, { silent: true })
      }
    },
    hidePointers(source) {
      this.pointerTime = null
      for (const chart of this.linkedCharts) {
        if (chart === source) continue
        chart.dispatchAction({ type: 'updateAxisPointer', currTrigger: 'leave' }, { silent: true })
        chart.dispatchAction({ type: 'hideTip' }, { silent: true })
      }
    },
    /** 所有圖的時間範圍相同，縮放百分比直接套用 */
    syncZoom(source) {
      const { start, end } = source.getOption().dataZoom[0]
      for (const chart of [...this.linkedCharts, this.timeline]) {
        if (chart !== source) chart.dispatchAction({ type: 'dataZoom', start, end }, { silent: true })
      }
    },
    /** 還原縮放；不是 silent，會由 syncZoom 帶動其他圖 */
    resetZoom() {
      this.timeline?.dispatchAction({ type: 'dataZoom', start: 0, end: 100 })
    },

    onResize() {
      if (!this.$el.clientWidth) return
      this.placePeers()
      if (this.needsDraw) {
        this.draw()
        return
      }
      this.linkedCharts.forEach(chart => chart.resize())
      this.timeline?.resize()
      if (this.errorChart) {
        const width = this.errorLabelWidth(this.errorChart)
        this.errorChart.setOption({ grid: { left: width + 10 }, yAxis: { axisLabel: { width } } })
      }
    },
    /** 選單右邊對齊按鈕，不超出整列標題的範圍（按鈕會換行，位置不固定） */
    placePeers() {
      const { peerBox, peerList, peerButton } = this.$refs
      if (!peerBox?.open) return
      const head = peerList.offsetParent.getBoundingClientRect()
      const left = peerButton.getBoundingClientRect().right - head.left - peerList.offsetWidth
      peerList.style.left = `${Math.max(0, Math.min(left, head.width - peerList.offsetWidth))}px`
    },
    /** Esc：收起選單，焦點回到按鈕 */
    closePeers() {
      this.$refs.peerBox.open = false
      this.$refs.peerButton.focus()
    },
    /** 點選單外面就收起對照機台選單 */
    onDocumentClick(event) {
      const box = this.$refs.peerBox
      if (box?.open && !box.contains(event.target)) box.open = false
    },
  },
  created() {
    // ECharts 實例不放進 data()，避免被 Vue 包成 reactive
    this.linkedCharts = []
    this.timeline = null
    this.errorChart = null
    this.pointerTime = null
  },
  mounted() {
    this.resizeObserver = new ResizeObserver(() => {
      cancelAnimationFrame(this.resizeFrame)
      this.resizeFrame = requestAnimationFrame(() => this.onResize())
    })
    this.resizeObserver.observe(this.$el)
    document.addEventListener('click', this.onDocumentClick)
    this.scheduleDraw()
  },
  unmounted() {
    this.isUnmounted = true
    this.resizeObserver.disconnect()
    cancelAnimationFrame(this.resizeFrame)
    document.removeEventListener('click', this.onDocumentClick)
    this.disposeAll()
  },
}
</script>

<style scoped>
.anc { padding: 22px 0 6px; }
.anc-head { position: relative; display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 18px; }
.anc-head h3 { font: 900 24px var(--serif); white-space: nowrap; }
.anc-fold { padding: 0; border: 0; background: none; font: inherit; }
.anc-fold::before { content: '▾ '; font-size: .7em; vertical-align: .12em; }
.folded .anc-fold::before { content: '▸ '; }
.anc-fold:hover { color: var(--teal); }
.anc-range { margin: 0; color: var(--mute); font-size: 13px; }
.anc-tools { margin-left: auto; display: inline-flex; align-items: center; gap: 10px; }
.anc-peers summary { cursor: pointer; padding: 4px 10px; border: 1px solid var(--ink); font-size: 13px; list-style: none; }
.anc-peers summary::-webkit-details-marker { display: none; }
.anc-peers summary::before { content: '▸ '; }
.anc-peers[open] summary::before { content: '▾ '; }
/* 左右位置由 placePeers() 決定 */
.anc-peer-list { position: absolute; left: 0; margin-top: 4px; z-index: 1200; width: min(88vw, 340px); max-height: 18rem; overflow: auto;
  padding: 8px 12px 10px; border: 1.5px solid var(--ink); background: var(--paper-2); box-shadow: 0 6px 14px rgb(29 42 53 / .16); }
.anc-hint { margin: 0 0 4px; font-size: 12px; color: var(--mute); }
.anc-peer-list label { display: flex; align-items: center; gap: 8px; padding: 3px 0; font-size: 13px; cursor: pointer; }
.anc-peer-list label.off { opacity: .5; cursor: not-allowed; }
.anc-note { margin: 8px 0 4px; font-size: 12.5px; color: var(--ink-2); }
.anc-note.a-bad { color: var(--red); }
.anc-keys { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 0; padding: 6px 0 0; list-style: none; font-size: 13px; }
.anc-keys li { display: inline-flex; align-items: center; gap: 6px; }
.anc-cancel { padding: 0 2px; border: 0; background: none; color: var(--teal); text-decoration: underline; }
.anc-keys i { width: 16px; height: 4px; }

.anc-empty { margin-top: 14px; padding: 30px; border: 1.5px dashed var(--rule); text-align: center; font: 500 16px var(--serif); color: var(--ink-2); }
.anc-body { margin-top: 12px; }
.anc-time { position: relative; border: 1.5px solid var(--ink); border-bottom: 0; background: var(--paper-2); }
.anc-time span { position: absolute; left: 10px; top: 8px; font: 700 12px var(--sans); letter-spacing: .08em; pointer-events: none; }
.anc-timeline { height: 34px; }
.anc-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); border-top: 1.5px solid var(--ink); border-left: 1px solid var(--rule); }
.anc-panel { min-width: 0; padding: 12px 14px 8px; background: var(--paper-2); border-right: 1px solid var(--rule); border-bottom: 1px solid var(--rule); }
.anc-panel.wide { grid-column: 1 / -1; }
.anc-panel h4 { margin: 0 0 4px; padding-bottom: 4px; border-bottom: 1px solid var(--ink); font: 900 17px var(--serif); }
.anc-panel h4 small { font: 500 12px var(--sans); color: var(--ink-2); }
.anc-chart { height: 220px; }
.anc-foot { margin: 4px 0 0; padding-top: 5px; font-size: 12px; color: var(--ink-2); }
.anc-foot.a-bad { color: var(--red); }
.anc-sub { margin: 22px 0 8px; font: 900 19px var(--serif); }
.anc-sub small { margin-left: 10px; font-size: 13px; color: var(--ink-2); }

@media (max-width: 760px) {
  .anc-tools { margin-left: 0; }
  .anc-grid { grid-template-columns: minmax(0, 1fr); }
  .anc-time span { display: none; }
}
</style>
