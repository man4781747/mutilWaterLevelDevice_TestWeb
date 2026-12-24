<!-- 設備總覽的機台卡片：左邊狀態色條與量水尺，右邊狀態、警示與最近幾筆 -->
<template>
  <article class="gauge-card" :class="['st-' + connection.key, { compact, err: item.warnings?.length }]" tabindex="0"
    title="點一下查看這台的歷史資料" @click="$emit('open', item.device)" @keydown.enter.self="$emit('open', item.device)">
    <div class="gc-rail"></div>
    <div class="gc-gauge"><GaugeRuler :sensor="sensor" :rows="item.last3" :compact="compact" /></div>
    <div class="gc-main">
      <header class="gc-head">
        <h3 class="mono">{{ item.device }}</h3>
        <span v-if="!compact && item.info?.firmware_version" class="gc-fw" title="韌體版本">{{ item.info.firmware_version }}</span>
        <span class="gc-status" :title="connectionTitle">{{ connection.text }}</span>
      </header>
      <div v-if="!compact" class="gc-conn">
        <template v-if="item.info">最新連線 <span class="mono">{{ formatTaiwanDateTime(item.info.updated_at) }}</span><template v-if="connection.ago">（{{ connection.ago }}）</template></template>
        <template v-else>沒有機台資訊</template>
      </div>

      <DeviceSigns v-if="compact" :item="item" compact :errorFilter="errorFilter" @pick-error="$emit('pick-error', $event)" />
      <div class="gc-rows">
        <table v-if="item.last3.length" class="last3">
          <thead v-if="!compact">
            <tr><th scope="col">資料時間</th><th v-for="c of columns.shown" :key="c.field" scope="col" :title="c.note">{{ c.short }}<small>{{ c.unit }}</small></th></tr>
          </thead>
          <tbody>
            <tr v-for="row of item.last3" :key="row.data_time">
              <td class="mono t" :title="formatTaiwanDateTime(row.data_time)">{{ shortTime(row.data_time, now) }}<span v-if="isTimeUntrusted(row)" class="untrusted" :title="untrustedTitle">{{ untrustedLabel }}</span></td>
              <td v-for="c of columns.shown" :key="c.field" class="mono" :title="compact ? [`${c.short} ${c.unit}`, c.note].filter(Boolean).join('\n') : c.note">{{ formatNumber(row[c.field]) }}</td>
            </tr>
          </tbody>
        </table>
        <p v-else class="gc-none">沒有資料</p>
      </div>
      <p v-if="!compact && columns.missing.length" class="gc-missing">沒有資料：{{ columns.missing.join('、') }}</p>
      <DeviceSigns v-if="!compact" :item="item" :errorFilter="errorFilter" @pick-error="$emit('pick-error', $event)" />
    </div>
  </article>
</template>

<script>
import DeviceSigns from './DeviceSigns.vue'
import GaugeRuler from './GaugeRuler.vue'
import { formatTaiwanDateTime } from '../../assets/TaiwanTime.js'
import { isTimeUntrusted, TIME_UNTRUSTED_LABEL, TIME_UNTRUSTED_TITLE } from '../../constants/dataQuality.js'
import { formatNumber } from '../../utils/format.js'
import { connectionText, shortTime, valueColumns } from './detailModel.js'
import { mainSensor } from './gaugeModel.js'

export default {
  name: 'AGaugeCard',
  components: { DeviceSigns, GaugeRuler },
  props: {
    /** utils/overview.js buildDevices() 的一個元素 */
    item: { type: Object, required: true },
    /** 緊湊密度：尺變矮，只留狀態、警示與數值 */
    compact: { type: Boolean, default: false },
    /** 現在的毫秒數（判斷資料時間是不是今年） */
    now: { type: Number, required: true },
    /** 目前的錯誤過濾；有給時錯誤標籤可以點 */
    errorFilter: { type: Array, default: undefined },
  },
  emits: ['open', 'pick-error'],
  data() {
    return { untrustedLabel: TIME_UNTRUSTED_LABEL, untrustedTitle: TIME_UNTRUSTED_TITLE }
  },
  computed: {
    connection() {
      return connectionText(this.item)
    },
    connectionTitle() {
      return this.connection.ago && `最新連線 ${formatTaiwanDateTime(this.item.info.updated_at)}（${this.connection.ago}）`
    },
    sensor() {
      return mainSensor(this.item.last3)
    },
    columns() {
      return valueColumns(this.item.last3)
    },
  },
  methods: { formatNumber, formatTaiwanDateTime, isTimeUntrusted, shortTime },
}
</script>

<style scoped>
.gauge-card { display: grid; height: 100%; grid-template-columns: 6px 70px minmax(0, 1fr); background: var(--paper-2); border: 1px solid var(--rule);
  box-shadow: 0 1px 0 var(--rule-soft), 0 6px 14px -12px rgba(29, 42, 53, .5); outline: none; cursor: pointer; transition: transform .12s, box-shadow .12s; }
.gauge-card:hover, .gauge-card:focus-visible { transform: translateY(-2px); box-shadow: 0 0 0 2px var(--teal), 0 10px 20px -14px rgba(29, 42, 53, .6); }
.st-offline { background: var(--paper-dim); }

/* 左色條：狀態色；連線中但有錯誤碼時紅藍相間 */
.gc-rail { background: var(--status-unknown); }
.st-online .gc-rail { background: var(--status-online); }
.st-stale .gc-rail { background: var(--status-stale); }
.st-offline .gc-rail { background: var(--status-offline); }
.st-online.err .gc-rail { background: repeating-linear-gradient(180deg, var(--red) 0 8px, var(--teal) 8px 16px); }

.gc-gauge { padding: 10px 3px 6px; border-right: 1px dashed var(--rule); }
.gc-main { padding: 10px 12px 10px 11px; min-width: 0; }
.gc-head { display: flex; align-items: baseline; gap: 8px; }
.gc-head h3 { font-size: 19px; font-weight: 700; letter-spacing: -.01em; overflow-wrap: anywhere; }
.gc-fw { font: 500 11px var(--mono); color: var(--mute); }
.gc-status { margin-left: auto; font-size: 12px; font-weight: 700; color: var(--mute); white-space: nowrap; }
.st-online .gc-status { color: var(--teal); }
.st-stale .gc-status { color: var(--amber); }
.st-offline .gc-status { color: var(--red); }
.gc-conn { font-size: 12px; color: var(--mute); }
.gc-conn .mono { color: var(--ink-2); }

.gc-rows { overflow-x: auto; margin-top: 6px; }
.last3 { width: 100%; border-collapse: collapse; font-size: 11.5px; }
.last3 th { padding: 2px 3px; border-bottom: 1px solid var(--ink); font: 500 10.5px/1.25 var(--sans); color: var(--mute); text-align: right; white-space: nowrap; }
.last3 th small { display: block; font-size: 9.5px; }
.last3 td { padding: 2px 3px; border-bottom: 1px solid var(--rule-soft); text-align: right; white-space: nowrap; vertical-align: top; }
.last3 tr:first-child td { font-weight: 700; }
.last3 th:first-child, .last3 td.t { padding-left: 0; text-align: left; vertical-align: bottom; }
.last3 td.t { color: var(--ink-2); font-weight: 500; }
.untrusted { display: table; margin: 1px 0 2px; padding: 0 4px; background: var(--amber-soft); border: 1px solid var(--amber); color: #5c4108; font: 500 10.5px/1.4 var(--sans); }
.gc-none, .gc-missing { margin: 4px 0 0; font-size: 11.5px; color: var(--mute); }

.compact { grid-template-columns: 5px 68px minmax(0, 1fr); }
.compact .gc-gauge { padding: 4px 2px 2px; }
.compact .gc-main { padding: 5px 9px 5px 8px; }
.compact .gc-head h3 { font-size: 15px; }
.compact .gc-status { font-size: 11px; }
.compact .gc-rows { margin-top: 3px; }
.compact .last3 { font-size: 10.5px; }
.compact .last3 td { padding: 0 2px; line-height: 1.45; }
</style>
