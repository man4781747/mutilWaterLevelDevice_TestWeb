<template>
  <div class="card">
    <div class="card-body py-2">
      <div class="d-flex flex-wrap align-items-center gap-2">
        <div class="input-group input-group-sm search-device">
          <span class="input-group-text"><i class="fa-solid fa-tower-cell me-1"></i>機台</span>
          <!-- 可以打字篩選，也可以從清單選；必須是清單中的機台才能搜尋 -->
          <DeviceSelect v-model="filters.device" :options="deviceList" placeholder="輸入或選擇機台" @enter="search" />
        </div>
        <div class="input-group input-group-sm search-date">
          <span class="input-group-text"><i class="fa-regular fa-calendar me-1"></i>日期</span>
          <input class="form-control" type="date" aria-label="開始日期" v-model="filters.start">
          <span class="input-group-text">~</span>
          <input class="form-control" type="date" aria-label="結束日期" v-model="filters.end">
        </div>
        <div class="input-group input-group-sm search-limit">
          <span class="input-group-text">筆數</span>
          <select class="form-select form-select-sm" aria-label="筆數" v-model="filters.maxNum">
            <option :value="200">200</option>
            <option :value="2000">2000</option>
            <option :value="allRows">全部</option>
          </select>
        </div>
        <button type="button" class="btn btn-sm btn-primary" :disabled="!canSearch" @click="search">
          <i class="fa-solid fa-magnifying-glass me-1"></i>搜尋
        </button>
        <button type="button" class="btn btn-sm btn-outline-primary" :disabled="!canDownload" title="下載目前查到的資料（CSV）" @click="$emit('download')">
          <i class="fa-solid fa-download me-1"></i>下載
        </button>
        <span class="small text-danger" v-if="!hasDates"><i class="fa-solid fa-circle-exclamation me-1"></i>請填開始與結束日期</span>
      </div>
    </div>
  </div>
</template>

<script>
import DeviceSelect from './DeviceSelect.vue'
import { taiwanDate } from '../assets/TaiwanTime.js'
import { ALL_ROWS } from '../utils/history.js'

/** 預設查最近 4 天（台灣日期，含今天） */
const defaultDates = () => ({ start: taiwanDate(-3), end: taiwanDate() })

export default {
  name: 'HistorySearchBar',
  components: { DeviceSelect },
  props: {
    deviceList: { type: Array, required: true },
    loading: { type: Boolean, default: false },
    canDownload: { type: Boolean, default: false },
    /** 目前時間（毫秒，每分鐘更新）：過了午夜，預設日期要跟著換 */
    now: { type: Number, default: () => Date.now() },
  },
  emits: ['search', 'download'],
  data() {
    const dates = defaultDates()
    return {
      allRows: ALL_ROWS,
      /** 上次填入的預設日期 */
      dates,
      filters: { device: '', maxNum: 200, ...dates },
    }
  },
  computed: {
    hasDates() {
      return !!this.filters.start && !!this.filters.end
    },
    canSearch() {
      return this.deviceList.includes(this.filters.device) && this.hasDates && !this.loading
    },
  },
  watch: {
    now() {
      this.updateDates()
    },
  },
  methods: {
    /** 換日後更新預設日期；使用者改過日期（任一欄）就不動 */
    updateDates() {
      const dates = defaultDates()
      if (dates.end === this.dates.end) return
      if (this.filters.start === this.dates.start && this.filters.end === this.dates.end) Object.assign(this.filters, dates)
      this.dates = dates
    },
    search() {
      if (!this.canSearch) return
      this.updateDates() // 電腦剛從睡眠醒來時，now 可能還沒更新
      this.$emit('search', { ...this.filters })
    },
    /** 從外部指定機台（總覽點卡片時使用）並搜尋，日期與筆數沿用目前的設定；日期沒填、不能搜尋時回傳 false */
    searchDevice(device) {
      this.filters.device = device
      if (!this.canSearch) return false
      this.search()
      return true
    },
  },
}
</script>

<style>
/* 各欄位的最小寬度，視窗太窄時整組換行 */
.search-device {
  width: auto;
  min-width: 200px;
}
.search-date {
  width: auto;
  min-width: 320px;
}
.search-limit {
  width: auto;
  min-width: 140px;
}
</style>
