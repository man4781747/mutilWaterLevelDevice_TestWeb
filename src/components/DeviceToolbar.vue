<template>
  <!-- d-flex 是 !important，要放在內層，頁面的 v-show 才藏得住這一列 -->
  <div class="device-toolbar">
    <div class="d-flex flex-wrap align-items-center gap-2">
      <div class="input-group device-filter-input">
        <span class="input-group-text"><i class="fa-solid fa-magnifying-glass me-1"></i>過濾</span>
        <input type="text" class="form-control" placeholder="請輸入名稱或版本號以過濾儀器"
          :value="filterText" @input="$emit('update:filterText', $event.target.value.trim())">
      </div>
      <!-- 快速過濾：每種連線狀態各自開關，開著的才顯示 -->
      <div class="d-flex flex-wrap gap-2" role="group" aria-label="依連線狀態過濾">
        <button type="button" v-for="option of statusFilterOptions" :key="option.key"
          class="btn" :class="statusFilter[option.key] ? 'btn-' + option.color : 'btn-outline-' + option.color"
          :aria-pressed="statusFilter[option.key]"
          :title="statusFilter[option.key] ? '點一下隱藏' : '點一下顯示'"
          @click="$emit('toggle-status', option.key)">
          <i class="fa-solid me-1" :class="statusFilter[option.key] ? 'fa-toggle-on' : 'fa-toggle-off'"></i>{{ option.label }}
          <span class="badge rounded-pill ms-1" :class="statusFilter[option.key] ? 'text-bg-light' : 'text-bg-' + option.color">{{ statusCounts[option.key] }}</span>
        </button>
        <button type="button" class="btn" :class="onlyLowBattery ? 'btn-warning' : 'btn-outline-warning text-body'"
          :aria-pressed="onlyLowBattery"
          :title="onlyLowBattery ? '點一下取消，顯示全部' : '點一下只看電池快用完的機台（仍受左邊的連線狀態過濾）'"
          @click="$emit('update:onlyLowBattery', !onlyLowBattery)">
          <i class="fa-solid fa-battery-quarter me-1"></i>只看電池快用完
          <span class="badge rounded-pill ms-1 text-bg-dark">{{ lowBatteryCount }}</span>
        </button>
        <ErrorFilter :modelValue="errorFilter" :devices="devices" :state="warningsState" @update:modelValue="$emit('update:errorFilter', $event)" />
      </div>
    </div>
    <div class="d-flex flex-wrap align-items-center gap-2 mt-1 small" v-if="filtered" role="status">
      <span>顯示 {{ shownCount }} / {{ devices.length }} 台</span>
      <button type="button" class="btn btn-sm btn-link p-0" @click="$emit('clear')">清除過濾</button>
      <span class="text-danger" v-if="errorFilter.length && warningsState === 'failed'">錯誤資料讀取失敗，目前沒有依錯誤過濾；讀到後會恢復</span>
    </div>
  </div>
</template>

<script>
import ErrorFilter from './ErrorFilter.vue'
import { STATUS_FILTER_OPTIONS } from '../constants/connection.js'

/** 設備總覽的過濾列（名稱、版本號、連線狀態、電池快用完、1 小時內錯誤） */
export default {
  name: 'DeviceToolbar',
  components: { ErrorFilter },
  props: {
    filterText: { type: String, default: '' },
    statusFilter: { type: Object, required: true },
    statusCounts: { type: Object, required: true },
    onlyLowBattery: { type: Boolean, default: false },
    lowBatteryCount: { type: Number, default: 0 },
    /** 全部的機台，與過濾後剩幾台 */
    devices: { type: Array, required: true },
    shownCount: { type: Number, required: true },
    /** 有任何過濾條件 */
    filtered: { type: Boolean, default: false },
    errorFilter: { type: Array, required: true },
    /** 錯誤資料的狀態，見 ErrorFilter */
    warningsState: { type: String, required: true },
  },
  emits: ['update:filterText', 'update:onlyLowBattery', 'update:errorFilter', 'toggle-status', 'clear'],
  data() {
    return { statusFilterOptions: STATUS_FILTER_OPTIONS }
  },
}
</script>

<style>
.device-toolbar {
  position: relative;
  padding: 8px 0;
}
/* 名稱輸入框占滿剩餘寬度，快速過濾按鈕在右邊，太窄時換行 */
.device-filter-input {
  flex: 1 1 260px;
  width: auto;
}
</style>
