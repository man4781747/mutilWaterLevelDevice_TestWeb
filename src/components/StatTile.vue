<template>
  <div class="device-stat" :style="{ borderTopColor: level?.color }">
    <div class="device-stat-label">
      <span><i class="fa-solid me-1" :class="stat.icon"></i>{{ stat.name }}</span>
      <span class="signal-info">
        <i class="fa-solid fa-circle-info"></i>
        <div class="signal-info-popover">
          <div class="fw-bold mb-1">{{ stat.name }}（{{ stat.fullName }}）</div>
          <div class="mb-2">{{ stat.description }}</div>
          <div v-for="range of ranges" :key="range.label" class="d-flex justify-content-between">
            <span :style="{ color: range.color, fontWeight: 'bold' }">{{ range.label }}</span>
            <span>{{ range.text }} {{ stat.unit }}</span>
          </div>
        </div>
      </span>
    </div>
    <div class="device-stat-value" :style="level ? { color: level.color } : {}">
      <span v-if="level">{{ formatNumber(value, stat.digits) }} <small>{{ stat.unit }}</small></span>
      <!-- null（v4 訊號無效）、-999 都顯示「無資料」，不顯示 0 或 - -->
      <span class="device-stat-nodata" v-else>{{ noDataText }}</span>
      <span class="device-stat-level">{{ level?.label }}</span>
    </div>
  </div>
</template>

<script>
import { signalLevel, signalRanges } from '../constants/signalLevels.js'
import { NO_DATA_TEXT } from '../constants/dataQuality.js'
import { formatNumber } from '../utils/format.js'

/** 電壓／訊號分級色塊：上框線與數值依等級變色，滑鼠移到 ⓘ 上顯示各級區間 */
export default {
  name: 'StatTile',
  props: {
    stat: { type: Object, required: true },
    value: { default: null },
  },
  data() {
    return { noDataText: NO_DATA_TEXT }
  },
  computed: {
    level() {
      return signalLevel(this.stat, this.value)
    },
    ranges() {
      return signalRanges(this.stat)
    },
  },
  methods: { formatNumber },
}
</script>

<style>
/* 顏色用 Bootstrap 變數，卡片切成深色（data-bs-theme="dark"）時會跟著變 */
.device-stat {
  border: 1px solid var(--bs-border-color);
  border-top: 3px solid #adb5bd;
  border-radius: 6px;
  padding: 6px 10px;
  background-color: var(--bs-body-bg);
}
.device-stat-label {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.75rem;
  color: var(--bs-secondary-color);
}
.device-stat-value {
  display: flex;
  align-items: baseline;
  column-gap: 6px;
  font-size: 1.1rem;
  font-weight: 600;
  white-space: nowrap;
}
.device-stat-value small {
  font-size: 0.75rem;
  font-weight: 400;
}
/* 沒有數值（null、-999）：灰色一般字重，與有數值的區分 */
.device-stat-nodata {
  font-size: 0.9rem;
  font-weight: 400;
  color: var(--bs-secondary-color);
}
/* 評價與數值同一行、靠右 */
.device-stat-level {
  margin-left: auto;
  font-size: 0.75rem;
}
/* 說明框：滑鼠移到 ⓘ 上顯示，靠右對齊避免超出卡片 */
.signal-info {
  position: relative;
  color: #adb5bd;
  cursor: help;
}
.signal-info:hover {
  color: #6c757d;
}
.signal-info-popover {
  display: none;
  position: absolute;
  top: calc(100% + 6px);
  right: -6px;
  z-index: 10;
  width: 230px;
  padding: 8px 10px;
  border: 1px solid #dee2e6;
  border-radius: 6px;
  background-color: #fff;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  color: #212529;
  font-size: 0.8rem;
  font-weight: 400;
  line-height: 1.5;
  white-space: normal;
  cursor: default;
}
.signal-info:hover .signal-info-popover {
  display: block;
}
</style>
