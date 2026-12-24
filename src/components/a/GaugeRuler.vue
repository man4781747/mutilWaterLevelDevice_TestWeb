<!-- 量水尺：計算全在 gaugeModel.js，這裡只畫 SVG -->
<template>
  <svg class="gauge" :class="'g-' + m.state" :viewBox="`0 0 ${m.W} ${m.H}`" :width="m.W" :height="m.H" role="img" :aria-label="m.title">
    <title>{{ m.title }}</title>
    <defs>
      <linearGradient :id="waveId" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" class="wv-top" />
        <stop offset="1" class="wv-bottom" />
      </linearGradient>
      <pattern :id="hatchId" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="5" class="hatch-line" />
      </pattern>
    </defs>
    <rect class="tube" :x="m.tubeX" :y="m.top" :width="m.tubeW" :height="m.bottom - m.top" />
    <!-- 水面以下塗藍，旁邊的細短線是前兩筆 -->
    <template v-if="m.waterY != null">
      <rect :x="m.tubeX" :y="m.waterY" :width="m.tubeW" :height="m.bottom - m.waterY" :fill="`url(#${waveId})`" />
      <path class="wave" :d="`M${m.tubeX} ${m.waterY} q3.6 -2.5 7.25 0 t7.25 0 t7.25 0 t7.25 0`" />
      <line v-for="(p, i) of m.prev" :key="'p' + i" class="prev" :x1="p.x1" :x2="p.x2" :y1="p.y" :y2="p.y" :opacity="p.opacity" />
    </template>
    <!-- 沒讀到、讀值異常：紅斜線 -->
    <rect v-else-if="m.state !== 'empty'" :x="m.tubeX" :y="m.top" :width="m.tubeW" :height="m.bottom - m.top" :fill="`url(#${hatchId})`" />
    <template v-for="(t, i) of m.ticks" :key="'t' + i">
      <line class="tick" :class="{ major: t.major }" :x1="t.x1" :x2="m.tubeX - 1" :y1="t.y" :y2="t.y" />
      <text v-if="t.text" class="tick-text" x="14" :y="t.y + 3" text-anchor="end">{{ t.text }}</text>
    </template>
    <!-- 三角形是感測器的位置：測距在上方，壓力探頭在底端 -->
    <template v-if="m.state !== 'empty'">
      <path v-if="m.fromTop" class="device" :d="`M${m.tubeX + 7} ${m.top - 9} h15 l-7.5 7z`" />
      <path v-else class="device" :d="`M${m.tubeX + 9} ${m.bottom} h11 l-5.5 -7z`" />
    </template>
    <text class="label" :x="m.W / 2" :y="m.H - 2" text-anchor="middle">{{ m.label }}</text>
  </svg>
</template>

<script>
import { gaugeModel } from './gaugeModel.js'

// SVG 的 gradient／pattern id 在整頁要唯一
let seq = 0

export default {
  name: 'GaugeRuler',
  props: {
    /** GAUGE_SENSORS 的一項；沒有測距資料時是 undefined */
    sensor: { type: Object, default: undefined },
    /** 最近幾筆，新的在前 */
    rows: { type: Array, required: true },
    compact: { type: Boolean, default: false },
  },
  data() {
    seq += 1
    return { waveId: `a-gauge-wv-${seq}`, hatchId: `a-gauge-hatch-${seq}` }
  },
  computed: {
    m() {
      return gaugeModel(this.sensor, this.rows, this.compact)
    },
  },
}
</script>

<style scoped>
.gauge { display: block; overflow: visible; }
.wv-top { stop-color: #5fa7bf; stop-opacity: .55; }
.wv-bottom { stop-color: var(--teal); stop-opacity: .85; }
.hatch-line { stroke: var(--red); stroke-width: 1.2; opacity: .35; }
.tube { fill: var(--paper-2); stroke: var(--ink); stroke-width: .8; }
.wave { fill: none; stroke: var(--teal); stroke-width: 1.4; }
.prev { stroke: var(--ink); stroke-width: 1.2; }
.tick { stroke: var(--ink); stroke-width: .6; opacity: .45; }
.tick.major { stroke-width: 1; opacity: .8; }
.tick-text { font: 7.5px var(--sans); fill: var(--mute); }
.device { fill: var(--ink); }
.label { font: 600 8.5px var(--sans); fill: var(--ink); }
.g-none .label, .g-bad .label { fill: var(--red); }
.g-empty .label { fill: var(--mute); }
</style>
