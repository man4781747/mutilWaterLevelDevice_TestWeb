<template>
  <div class="row g-2">
    <!-- 錯誤碼時間軸放最上面；高度依出現的錯誤種類數變化 -->
    <div class="col-12">
      <div class="card overflow-hidden">
        <div class="card-body p-0 position-relative">
          <div ref="errors" class="error-chart" :style="{ height: errorChartHeight + 'px' }"></div>
          <div class="update-ing" v-show="errorLoading">更新中</div>
        </div>
      </div>
    </div>
    <div v-for="def of chartDefs" :key="def.id" :class="def.wide ? 'col-12' : 'col-12 col-xl-6'">
      <div class="card overflow-hidden">
        <div class="card-body p-0 position-relative">
          <div :ref="def.id" class="chart-box"></div>
          <div class="chart-note" v-if="def.id === 'range' && hasPressure(rows)">{{ PRESSURE_HINT }}</div>
          <div class="chart-message" v-if="!loading && chartMessage(def.id)" :class="{ 'text-danger': failed }">{{ chartMessage(def.id) }}</div>
          <div class="update-ing" v-show="loading">更新中</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { markRaw } from 'vue'
import * as echarts from 'echarts/core'
import { LineChart, ScatterChart, CustomChart } from 'echarts/charts'
import { TitleComponent, TooltipComponent, LegendComponent, GridComponent, DataZoomComponent, ToolboxComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
// 錯誤碼圖用 grid.containLabel：ECharts 6 要另外載入這個才照 5 的方式排版
import { LegacyGridContainLabel } from 'echarts/features'
import 'echarts/theme/v5' // 註冊 'v5' 主題：ECharts 6 改了預設外觀，用它維持 5 的樣子
import { taiwanFormat, formatTaiwanDateTime } from '../assets/TaiwanTime.js'
import { hasPressure, PRESSURE_HINT, TIME_UNTRUSTED_LABEL } from '../constants/dataQuality.js'
import { buildHistoryModel, CHART_DEFS } from '../utils/chartModel.js'
import { errorTooltip, lineTooltip } from '../utils/chartTooltip.js'

echarts.use([LineChart, ScatterChart, CustomChart, TitleComponent, TooltipComponent, LegendComponent, GridComponent, DataZoomComponent, ToolboxComponent, CanvasRenderer, LegacyGridContainLabel])

// 同一個 group 的圖縮放與提示框連動
const CHART_GROUP = 'device-data'
const CHART_COLORS = ['#1f77b4', '#ff7f0e', '#2ca02c', '#d62728']
const GAP_SERIES_ID = '__gap'
// 時間不可信的空心點：每條序列各一個 scatter，id 用這個字首；圖例合併成一項「時間不可信」
const UNTRUSTED_SERIES_PREFIX = '__untrusted'
// 空心點的框線顏色：Bootstrap 的 orange（與卡片分級「普通」同色），固定一色讓圖例看得懂
const UNTRUSTED_COLOR = '#fd7e14'
const RESET_ICON = 'path://M512 160a352 352 0 1 0 352 352h-80a272 272 0 1 1-80-192.4L608 416h256V160l-90.5 90.5A351 351 0 0 0 512 160z'
const TITLE_STYLE = { fontSize: 15, fontWeight: 600, color: '#212529' }
echarts.connect(CHART_GROUP)

const axisTime = taiwanFormat('%m/%d %H:%M')
const timeText = value => formatTaiwanDateTime(new Date(value))

/** 錯誤碼圖左側名稱的寬度：手機寬度時最多占四成，留位置給時間軸 */
const errorLabelWidth = chart => Math.min(230, Math.round(chart.getWidth() * 0.4))

/** 斷線灰色區：不列在圖例，不能被關掉 */
function gapSeries(gaps) {
  return {
    id: GAP_SERIES_ID,
    name: '斷線',
    type: 'custom',
    silent: true,
    z: 0,
    encode: { x: [0, 1] },
    data: gaps,
    renderItem: (params, api) => {
      const area = params.coordSys
      const start = api.coord([api.value(0), 0])[0]
      const end = api.coord([api.value(1), 0])[0]
      const shape = echarts.graphic.clipRectByRect(
        { x: start, y: area.y, width: end - start, height: area.height },
        { x: area.x, y: area.y, width: area.width, height: area.height }
      )
      return shape && { type: 'rect', shape, style: { fill: 'rgba(108, 117, 125, 0.18)' } }
    },
  }
}

export default {
  name: 'HistoryCharts',
  props: {
    /** /api/data 的列 */
    rows: { type: Array, required: true },
    /** /api/device_warning 的列 */
    errorRows: { type: Array, required: true },
    loading: { type: Boolean, default: false },
    errorLoading: { type: Boolean, default: false },
    /** 這次查詢失敗（畫面不能寫成沒有資料） */
    failed: { type: Boolean, default: false },
    errorFailed: { type: Boolean, default: false },
  },
  data() {
    return { chartDefs: CHART_DEFS, PRESSURE_HINT }
  },
  computed: {
    model() {
      return markRaw(buildHistoryModel(this.rows, this.errorRows))
    },
    errorChartHeight() {
      return Math.max(200, 106 + this.model.errors.bits.length * 28)
    },
  },
  watch: {
    model() {
      this.renderAll()
    },
    errorFailed() {
      this.renderAll()
    },
    errorLoading() {
      this.renderAll()
    },
  },
  methods: {
    hasPressure,
    chartMessage(id) {
      if (this.failed) return '查詢失敗，沒有取得資料'
      return this.model.charts.find(chart => chart.id === id).times.length ? '' : '沒有資料'
    },
    renderAll() {
      this.model.charts.forEach(chart => this.renderChart(chart))
      // 高度跟著錯誤種類數變，等 DOM 更新後再畫
      this.$nextTick(() => this.renderErrorChart())
    },

    /** 取得（或建立）這個容器的圖；onCreate 只在建立時呼叫 */
    chartIn(key, container, onCreate) {
      let chart = echarts.getInstanceByDom(container)
      if (!chart) {
        chart = echarts.init(container, 'v5')
        chart.getZr().on('dblclick', () => this.resetZoom())
        onCreate(chart)
        this.charts[key] = markRaw(chart)
      }
      return chart
    },

    /** 兩種圖共用的設定 */
    commonOption() {
      const [min, max] = this.model.extent ?? []
      return {
        animation: false,
        toolbox: {
          right: 12,
          top: 6,
          feature: { myReset: { show: true, title: '還原縮放', icon: RESET_ICON, onclick: () => this.resetZoom() } },
        },
        xAxis: {
          type: 'time',
          min,
          max,
          axisLabel: { formatter: value => axisTime(new Date(value)), hideOverlap: true, color: '#495057' },
          splitLine: { show: false },
        },
        dataZoom: [
          { type: 'inside', filterMode: 'weakFilter' },
          { type: 'slider', filterMode: 'weakFilter', height: 18, bottom: 10, labelFormatter: timeText },
        ],
      }
    },

    renderChart(def) {
      const container = this.$refs[def.id]?.[0]
      if (!container) return
      const chart = this.chartIn(def.id, container, created => {
        created.group = CHART_GROUP
        // 錯誤碼圖不在 CHART_GROUP，虛線與縮放用時間值自己同步
        created.on('updateAxisPointer', event => this.syncErrorPointer(event))
        created.on('globalout', () => this.hideErrorPointer())
        created.on('datazoom', () => this.syncZoomToError(created))
      })
      const hasY2 = def.series.some(s => s.yAxis === 2)
      const untrusted = def.series.filter(s => s.untrustedPoints.length)
      const untrustedTimes = new Set(untrusted.flatMap(s => s.untrustedPoints.map(point => point[0])))
      const axisStyle = {
        type: 'value',
        scale: true,
        nameLocation: 'middle',
        nameGap: 48,
        nameMoveOverlap: false, // ECharts 6 預設會把軸名稱往外推，最左邊的會貼到圖的邊緣
        nameTextStyle: { color: '#495057' },
        axisLabel: { color: '#495057' },
      }

      chart.setOption({
        ...this.commonOption(),
        title: { text: def.title, left: 'center', top: 8, textStyle: TITLE_STYLE },
        legend: {
          type: 'scroll',
          top: 34,
          data: [
            ...def.series.map(s => s.name),
            // 圖例圖示沿用空心點 series 的 itemStyle（白底橘框）
            ...(untrusted.length ? [{ name: TIME_UNTRUSTED_LABEL, icon: 'circle' }] : []),
          ],
          textStyle: { fontSize: 11, color: '#495057' },
        },
        // outerBoundsMode: 'none'：ECharts 6 預設會為了軸名稱與標籤內縮 grid，關掉才維持原本的位置
        grid: { top: 72, left: 65, right: hasY2 ? 65 : 30, bottom: 62, outerBoundsMode: 'none' },
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'line', lineStyle: { type: 'dashed', color: '#6c757d' } },
          formatter: (params) => {
            const list = (Array.isArray(params) ? params : [params])
              .filter(p => p.seriesId !== GAP_SERIES_ID && !String(p.seriesId).startsWith(UNTRUSTED_SERIES_PREFIX) && p.value?.[1] != null)
            if (list.length === 0) return ''
            return lineTooltip(list, untrustedTimes.has(list[0].value[0]) ? UNTRUSTED_COLOR : null)
          },
        },
        yAxis: [
          { ...axisStyle, name: def.yTitles[0], splitLine: { lineStyle: { type: 'dashed', color: '#dee2e6' } } },
          ...(hasY2 ? [{ ...axisStyle, position: 'right', name: def.yTitles[1], splitLine: { show: false } }] : []),
        ],
        series: [
          gapSeries(def.gaps),
          ...def.series.map((s, i) => ({
            name: s.name,
            yAxisIndex: s.yAxis - 1,
            color: s.color ?? CHART_COLORS[i],
            ...(s.type === 'scatter'
              ? { type: 'scatter', data: s.points, symbolSize: 7 }
              : { type: 'line', data: s.linePoints, showSymbol: false, sampling: 'lttb', lineStyle: { width: 2 } }),
          })),
          // 時間不可信的點：白底、橘色粗框的空心圓，疊在原本的線／點上；圖例合併成一項「時間不可信」
          ...untrusted.map((s, i) => ({
            id: `${UNTRUSTED_SERIES_PREFIX}${i}`,
            name: TIME_UNTRUSTED_LABEL,
            type: 'scatter',
            yAxisIndex: s.yAxis - 1,
            data: s.untrustedPoints,
            symbol: 'circle',
            symbolSize: 9,
            z: 5,
            itemStyle: { color: '#fff', borderColor: UNTRUSTED_COLOR, borderWidth: 2 },
          })),
        ],
      }, true)
    },

    /**
     * 錯誤碼時間軸：Y 軸是這段期間出現過的錯誤，每筆紀錄的每個錯誤項目畫一個點。
     * 不加入 CHART_GROUP：echarts.connect 轉送的虛線事件帶的是來源圖的 series／dataIndex，在本圖對不到，
     * 會把虛線清掉；虛線與縮放改由下面的 sync* 以時間值雙向同步。
     */
    renderErrorChart() {
      const container = this.$refs.errors
      if (!container) return
      const chart = this.chartIn('errors', container, created => {
        created.on('updateAxisPointer', event => this.syncLinePointer(event))
        created.on('globalout', () => this.hideLinePointer())
        created.on('datazoom', () => this.syncZoomFromError())
      })
      chart.resize()
      const { points, bits, gaps } = this.model.errors
      const common = this.commonOption()
      chart.setOption({
        ...common,
        title: {
          text: '錯誤碼', left: 'center', top: 8, textStyle: TITLE_STYLE,
          subtext: this.errorLoading ? '' : this.errorFailed ? '查詢失敗，沒有取得錯誤碼紀錄' : bits.length ? '' : '這段期間沒有錯誤碼紀錄',
          subtextStyle: { fontSize: 13, color: this.errorFailed ? '#dc3545' : '#6c757d' },
        },
        grid: { top: 48, left: 12, right: 30, bottom: 62, containLabel: true },
        tooltip: {
          trigger: 'item',
          confine: true,
          formatter: p => errorTooltip(p.value[0], bits[p.value[1]], p.marker),
        },
        xAxis: {
          ...common.xAxis,
          // 時間虛線：滑鼠在本圖或其他圖移動時都會出現；提示框仍是滑到點上才顯示
          axisPointer: {
            show: true, type: 'line', snap: false, triggerTooltip: false,
            label: { show: false }, lineStyle: { type: 'dashed', color: '#6c757d' },
          },
        },
        yAxis: {
          type: 'category',
          data: bits.map(bit => bit.label),
          inverse: true,
          axisLabel: { color: '#495057', width: errorLabelWidth(chart), overflow: 'truncate' },
          splitLine: { show: true, lineStyle: { type: 'dashed', color: '#dee2e6' } },
        },
        series: [
          gapSeries(gaps),
          {
            name: '錯誤碼',
            type: 'scatter',
            color: '#dc3545',
            symbolSize: 9,
            data: points.map(({ time, flag }) => [time, bits.findIndex(bit => bit.key === flag.key)]),
          },
        ],
      }, true)
    },

    /** 容器大小改變（含頁籤從隱藏變成顯示、手機轉向）：重新量尺寸，名稱寬度也要跟著重算 */
    resizeAll() {
      if (!this.$el.clientWidth) return // 隱藏中，等顯示時再量
      Object.values(this.charts).forEach(chart => chart.resize())
      const { errors } = this.charts
      errors?.setOption({ yAxis: { axisLabel: { width: errorLabelWidth(errors) } } })
    },

    /** 第一張數值圖（在 CHART_GROUP 內，對它 dispatch 會由 echarts.connect 帶動其他數值圖） */
    firstLineChart() {
      return this.charts[CHART_DEFS[0].id]
    },

    /** 在 target 圖的某個時間畫虛線；silent 時不發事件（避免互相觸發） */
    showPointerAt(target, event, silent) {
      const value = event.axesInfo?.find(info => info.axisDim === 'x')?.value
      if (!target || value == null) return
      const x = target.convertToPixel({ xAxisIndex: 0 }, value)
      if (x == null || Number.isNaN(x)) return
      target.dispatchAction({ type: 'updateAxisPointer', x, y: target.getHeight() / 2 }, { silent })
    },
    syncErrorPointer(event) {
      this.showPointerAt(this.charts.errors, event, true)
    },
    syncLinePointer(event) {
      this.showPointerAt(this.firstLineChart(), event, false)
    },
    hideErrorPointer() {
      this.charts.errors?.dispatchAction({ type: 'updateAxisPointer', currTrigger: 'leave' }, { silent: true })
    },
    hideLinePointer() {
      const chart = this.firstLineChart()
      chart?.dispatchAction({ type: 'updateAxisPointer', currTrigger: 'leave' })
      chart?.dispatchAction({ type: 'hideTip' })
    },
    /** 縮放同步：各圖的 X 範圍相同，用百分比對應 */
    copyZoom(source, target, silent) {
      const zoom = source?.getOption().dataZoom?.[0]
      if (zoom) target?.dispatchAction({ type: 'dataZoom', start: zoom.start, end: zoom.end }, { silent })
    },
    syncZoomToError(source) {
      this.copyZoom(source, this.charts.errors, true)
    },
    syncZoomFromError() {
      this.copyZoom(this.charts.errors, this.firstLineChart(), false)
    },
    /** 還原縮放；其他圖會跟著還原 */
    resetZoom() {
      this.firstLineChart()?.dispatchAction({ type: 'dataZoom', start: 0, end: 100 })
    },
  },
  created() {
    // ECharts 實例不放進 data()，避免被 Vue 包成 reactive
    this.charts = {}
  },
  mounted() {
    this.renderAll()
    this.resizeObserver = new ResizeObserver(() => {
      cancelAnimationFrame(this.resizeFrame)
      this.resizeFrame = requestAnimationFrame(() => this.resizeAll())
    })
    this.resizeObserver.observe(this.$el)
  },
  unmounted() {
    this.resizeObserver.disconnect()
    cancelAnimationFrame(this.resizeFrame)
    Object.values(this.charts).forEach(chart => chart.dispose())
    this.charts = {}
  },
}
</script>

<style>
.chart-box {
  height: 380px;
}
/* 圖例與繪圖區中間的空白處（renderChart 的 grid.top 以上） */
.chart-note {
  position: absolute;
  top: 57px;
  left: 0;
  right: 0;
  text-align: center;
  font-size: 11px;
  line-height: 14px;
  color: #6c757d;
  pointer-events: none;
}
.chart-message {
  position: absolute;
  top: 50%;
  left: 0;
  right: 0;
  text-align: center;
  color: #6c757d;
  pointer-events: none;
}
</style>
