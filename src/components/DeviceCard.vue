<template>
  <div class="card device-card" :class="['device-card-' + item.status.key, { 'device-card-clickable': clickable }]"
    :data-bs-theme="item.status.key === 'offline' ? 'dark' : null"
    :title="clickable ? '點一下查看這台的歷史資料' : null" :tabindex="clickable ? 0 : null"
    @click="open" @keydown.enter.self="open">
    <div class="card-header bg-body-tertiary device-card-header">
      <div class="d-flex align-items-center gap-2">
        <i class="fa-solid fa-tower-cell text-secondary"></i>
        <h5 class="mb-0">{{ item.device }}</h5>
        <span class="badge rounded-pill bg-secondary-subtle text-secondary-emphasis border" v-if="item.info?.firmware_version" title="韌體版本">
          <i class="fa-solid fa-microchip me-1"></i>{{ item.info.firmware_version }}
        </span>
      </div>
      <span class="badge connection-badge" v-if="item.status.label">
        <i class="fa-solid fa-plug-circle-xmark me-1"></i>{{ item.status.label }}
      </span>
    </div>
    <div class="card-body">
      <div class="small text-body-secondary mb-2" v-if="item.info">
        <i class="fa-regular fa-clock me-1"></i>最新連線 {{ formatTaiwanDateTime(item.info.updated_at) }}<template v-if="item.status.ago">（{{ item.status.ago }}）</template>
      </div>
      <div class="small text-body-secondary mb-2" v-else>沒有機台資訊</div>

      <div class="low-battery" :class="{ 'low-battery-stopped': item.lowBattery.stopped }" v-if="item.lowBattery"
        :title="'低於警示門檻 ' + item.lowBattery.threshold + ' V（電壓讀值未校正，僅供參考）'">
        <i class="fa-solid" :class="item.lowBattery.stopped ? 'fa-battery-empty' : 'fa-battery-quarter'"></i>
        <span><strong>{{ item.lowBattery.title }}</strong>　{{ item.lowBattery.detail }}</span>
      </div>

      <!-- warnings 是 undefined 時（近一小時沒有任何紀錄）不寫「沒有錯誤」 -->
      <div class="device-warning" v-if="item.warnings">
        <template v-if="item.warnings.length">
          <span class="small text-danger me-1"><i class="fa-solid fa-triangle-exclamation me-1"></i>1 小時內錯誤</span>
          <!-- 總覽的錯誤標籤是按鈕：用這種錯誤過濾，不會觸發點卡片 -->
          <component :is="errorFilter ? 'button' : 'span'" :type="errorFilter ? 'button' : null" class="badge fw-medium text-wrap text-start"
            :class="isPicked(flag) ? 'text-bg-danger border border-danger' : 'bg-danger-subtle text-danger-emphasis border border-danger-subtle'"
            v-for="flag of item.warnings" :key="flag.key" :title="errorFilter ? `${flag.name}\n點一下${isPicked(flag) ? '取消' : '只看有這種錯誤的機台'}` : flag.name"
            :aria-pressed="errorFilter ? isPicked(flag) : null" @click="pick($event, flag)">{{ flag.label }}</component>
        </template>
        <span class="small text-success" v-else><i class="fa-solid fa-circle-check me-1"></i>1 小時內沒有錯誤</span>
      </div>

      <div class="device-stats" v-if="item.info">
        <StatTile v-for="stat of statTypes" :key="stat.field" :stat="stat" :value="item.info[stat.field]" />
      </div>

      <div class="table-responsive" v-if="showLatest">
        <table class="table table-sm table-hover align-middle mb-0 device-table">
          <thead>
            <tr>
              <th scope="col">資料時間（台灣）</th>
              <th scope="col" class="text-end pressure-head">{{ PRESSURE_NAME.replace('式', '式\n') }} (mm)</th>
              <th scope="col" class="text-end">聲波 (mm)</th>
              <th scope="col" class="text-end">雷達測距 (mm)</th>
              <th scope="col" class="text-end">雷達測速 (mm/s)</th>
              <th scope="col" class="text-end">濁度 (NTU)</th>
              <th scope="col" class="text-end">濁度 (mg/L)</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row of item.last3" :key="row.data_time">
              <td class="text-nowrap">
                {{ formatTaiwanDateTime(row.data_time) }}
                <span class="badge time-untrusted-badge ms-1" v-if="isTimeUntrusted(row)" :title="untrustedTitle"><i class="fa-regular fa-clock me-1"></i>{{ untrustedLabel }}</span>
              </td>
              <td class="text-end">{{ formatNumber(row.distance_pressure) }}</td>
              <td class="text-end">{{ formatNumber(row.distance_sound) }}</td>
              <td class="text-end">{{ formatNumber(row.distance_radar) }}</td>
              <td class="text-end">{{ formatNumber(row.speed_radar) }}</td>
              <td class="text-end">{{ formatNumber(row.turbidity_ntu) }}</td>
              <td class="text-end">{{ formatNumber(row.turbidity_mg_l) }}</td>
            </tr>
            <tr v-if="!item.last3.length">
              <td colspan="7" class="text-center text-muted">沒有資料</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="pressure-hint" v-if="showLatest && hasPressure(item.last3)">{{ PRESSURE_HINT }}</div>
    </div>
  </div>
</template>

<script>
import StatTile from './StatTile.vue'
import { formatTaiwanDateTime } from '../assets/TaiwanTime.js'
import { hasPressure, isTimeUntrusted, PRESSURE_HINT, PRESSURE_NAME, TIME_UNTRUSTED_LABEL, TIME_UNTRUSTED_TITLE } from '../constants/dataQuality.js'
import { STAT_TYPES } from '../constants/signalLevels.js'
import { errorChoiceOf } from '../utils/errorFilter.js'
import { formatNumber } from '../utils/format.js'

export default {
  name: 'DeviceCard',
  components: { StatTile },
  props: {
    /** utils/overview.js buildDevices() 的一個元素 */
    item: { type: Object, required: true },
    /** 設備總覽的卡片可點，點了發出 open（切到單一機器） */
    clickable: { type: Boolean, default: false },
    /** 是否顯示最新 3 筆表格；單一機器頁籤下方另有資料表，所以不顯示 */
    showLatest: { type: Boolean, default: true },
    /** 目前的錯誤過濾（utils/errorFilter.js）；有給時錯誤標籤可以點，點了發出 pick-error（選項字串） */
    errorFilter: { type: Array, default: undefined },
  },
  emits: ['open', 'pick-error'],
  data() {
    return { PRESSURE_HINT, PRESSURE_NAME, statTypes: STAT_TYPES, untrustedLabel: TIME_UNTRUSTED_LABEL, untrustedTitle: TIME_UNTRUSTED_TITLE }
  },
  methods: {
    formatNumber,
    formatTaiwanDateTime,
    hasPressure,
    isTimeUntrusted,
    isPicked(flag) {
      return !!this.errorFilter?.includes(errorChoiceOf(flag))
    },
    pick(event, flag) {
      if (this.clickable) event.stopPropagation() // 不能用來過濾時（錯誤資料讀取失敗）也不進單一機器
      if (this.errorFilter) this.$emit('pick-error', errorChoiceOf(flag))
    },
    open() {
      if (this.clickable) this.$emit('open', this.item.device)
    },
  },
}
</script>

<style>
.device-card {
  height: 100%;
}
.device-card-clickable {
  cursor: pointer;
  transition: box-shadow 0.15s;
}
.device-card-clickable:hover,
.device-card-clickable:focus-visible {
  box-shadow: 0 0 0 2px rgba(13, 110, 253, 0.5);
  outline: none;
}
.device-card-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
/* 電池快用完：仍在上傳是黃底，已停止上傳是紅底（深色卡片上也看得清楚） */
.low-battery {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 12px;
  padding: 6px 10px;
  border-radius: 6px;
  background-color: #ffc107;
  color: #212529;
}
.low-battery-stopped {
  background-color: #dc3545;
  color: #fff;
}
.device-warning {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  margin-bottom: 12px;
}
.device-stats {
  display: grid;
  /* 寬度不夠時自動換行，手機上不會撐出橫向捲軸 */
  grid-template-columns: repeat(auto-fit, minmax(125px, 1fr));
  gap: 8px;
  margin-bottom: 12px;
}
/* 名稱較長，固定在中間換行，才不會把這一欄撐寬、擠到其他欄 */
.pressure-head {
  white-space: pre-line;
}
/* 壓力欄位的說明（資料表也用） */
.pressure-hint {
  padding-top: 4px;
  font-size: 0.75rem;
  color: var(--bs-secondary-color);
}
/* 表頭底色用主題變數（不用 table-light），深色卡片時不會出現一條白色 */
.device-table thead th {
  font-weight: 500;
  font-size: 0.85rem;
  color: var(--bs-secondary-color);
  background-color: var(--bs-tertiary-bg);
}
/* 連線狀態：stale 稍久沒連線 → 整張卡片灰色；offline 可能已斷線 → 深色（data-bs-theme="dark"） */
.device-card-stale {
  --bs-body-bg: #e9ecef;
  --bs-tertiary-bg: #dee2e6;
  --bs-tertiary-bg-rgb: 206, 212, 218;
  --bs-border-color: #ced4da;
  border-color: #adb5bd;
}
/* 深色卡片半透明，滑鼠移上去時恢復，方便查看；有低電壓警示的不變淡 */
.device-card-offline {
  border-color: #495057;
  opacity: 0.75;
  transition: opacity 0.2s;
}
.device-card-offline:has(.low-battery),
.device-card-offline:hover {
  opacity: 1;
}
.connection-badge {
  font-weight: 500;
}
/* 時間不可信（資料表也用）：Bootstrap 的 warning 淡色徽章，用主題變數，深色卡片也看得清楚 */
.time-untrusted-badge {
  font-weight: 500;
  color: var(--bs-warning-text-emphasis);
  background-color: var(--bs-warning-bg-subtle);
  border: 1px solid var(--bs-warning-border-subtle);
}
.device-card-stale .connection-badge {
  background-color: #6c757d;
}
.device-card-offline .connection-badge {
  background-color: #dc3545;
}
</style>
