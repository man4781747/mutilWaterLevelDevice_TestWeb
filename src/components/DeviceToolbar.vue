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
      </div>
    </div>
  </div>
</template>

<script>
import { STATUS_FILTER_OPTIONS } from '../constants/connection.js'

/** 設備總覽的過濾列（名稱、版本號、連線狀態、電池快用完） */
export default {
  name: 'DeviceToolbar',
  props: {
    filterText: { type: String, default: '' },
    statusFilter: { type: Object, required: true },
    statusCounts: { type: Object, required: true },
    onlyLowBattery: { type: Boolean, default: false },
    lowBatteryCount: { type: Number, default: 0 },
  },
  emits: ['update:filterText', 'update:onlyLowBattery', 'toggle-status'],
  data() {
    return { statusFilterOptions: STATUS_FILTER_OPTIONS }
  },
}
</script>

<style>
.device-toolbar {
  padding: 8px 0;
}
/* 名稱輸入框占滿剩餘寬度，快速過濾按鈕在右邊，太窄時換行 */
.device-filter-input {
  flex: 1 1 260px;
  width: auto;
}
</style>
