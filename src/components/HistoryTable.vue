<template>
  <div class="card">
    <div class="card-header py-1 d-flex align-items-center justify-content-between" :class="{ 'border-bottom-0': collapsed }">
      <span class="small text-secondary"><i class="fa-solid fa-table me-1"></i>資料表（{{ rows.length }} 筆）</span>
      <button type="button" class="btn btn-sm btn-outline-secondary py-0" :aria-expanded="!collapsed" @click="collapsed = !collapsed">
        <i class="fa-solid me-1" :class="collapsed ? 'fa-chevron-down' : 'fa-chevron-up'"></i>{{ collapsed ? '展開' : '收合' }}
      </button>
    </div>
    <div class="card-body p-0 position-relative" v-show="!collapsed">
      <div ref="wrap" class="history-table-wrap" @scroll="onTableScroll">
        <table class="table table-sm table-hover mb-0">
          <thead class="table-light">
            <tr>
              <th scope="col">機器編號</th>
              <th scope="col">資料時間（台灣）</th>
              <th scope="col" class="text-end">電壓 (V)</th>
              <th scope="col" class="text-end">溫度 (攝氏)</th>
              <th scope="col" class="text-end">加速度x,y,z (g)</th>
              <th scope="col" class="text-end">與垂直線的夾角 (度)</th>
              <th scope="col" class="text-end">{{ PRESSURE_NAME }} (mm)</th>
              <th scope="col" class="text-end">超聲波測距 (mm)</th>
              <th scope="col" class="text-end">雷達波測距 (mm)</th>
              <th scope="col" class="text-end">雷達波測速 (mm/s)</th>
              <th scope="col" class="text-end">RS485濁度 (NTU)</th>
              <th scope="col" class="text-end">RS485濁度 (mg/L)</th>
            </tr>
          </thead>
          <tbody v-if="spaceAbove" aria-hidden="true"><tr><td colspan="12" class="p-0 border-0" :style="{ height: spaceAbove + 'px' }"></td></tr></tbody>
          <tbody ref="body">
            <tr v-for="(row, i) of shownRows" :key="windowRange.start + i">
              <td class="fw-medium text-nowrap">{{ row.device }}</td>
              <td class="text-nowrap">
                {{ formatTaiwanDateTime(row.data_time) }}
                <span class="badge time-untrusted-badge ms-1" v-if="isTimeUntrusted(row)" :title="untrustedTitle"><i class="fa-regular fa-clock me-1"></i>{{ untrustedLabel }}</span>
              </td>
              <td class="text-end">{{ formatNumber(row.voltage, 2) }}</td>
              <td class="text-end">{{ formatNumber(row.temperature, 2) }}</td>
              <td class="text-end text-nowrap">{{ formatNumber(row.acceleration_x, 2) }}, {{ formatNumber(row.acceleration_y, 2) }}, {{ formatNumber(row.acceleration_z, 2) }}</td>
              <td class="text-end">{{ planeToVertical(row.roll, row.pitch) ?? '-' }}</td>
              <td class="text-end">{{ formatNumber(row.distance_pressure, 0) }}</td>
              <td class="text-end">{{ formatNumber(row.distance_sound, 0) }}</td>
              <td class="text-end">{{ formatNumber(row.distance_radar, 0) }}</td>
              <td class="text-end">{{ formatNumber(row.speed_radar, 0) }}</td>
              <td class="text-end">{{ formatNumber(row.turbidity_ntu, 2) }}</td>
              <td class="text-end">{{ formatNumber(row.turbidity_mg_l, 2) }}</td>
            </tr>
            <tr v-if="!rows.length">
              <!-- 查詢失敗與真的沒有資料分開寫，避免誤會機台沒有上傳 -->
              <td colspan="12" class="text-center" :class="failed ? 'text-danger' : 'text-muted'">{{ loading ? '查詢中' : failed ? '查詢失敗，沒有取得資料' : '沒有資料' }}</td>
            </tr>
          </tbody>
          <tbody v-if="spaceBelow" aria-hidden="true"><tr><td colspan="12" class="p-0 border-0" :style="{ height: spaceBelow + 'px' }"></td></tr></tbody>
        </table>
      </div>
      <div class="pressure-hint px-2" v-if="hasPressure(rows)">{{ PRESSURE_HINT }}</div>
      <div class="update-ing" v-show="loading">更新中</div>
    </div>
  </div>
</template>

<script>
import { formatTaiwanDateTime } from '../assets/TaiwanTime.js'
import { hasPressure, isTimeUntrusted, PRESSURE_HINT, PRESSURE_NAME, TIME_UNTRUSTED_LABEL, TIME_UNTRUSTED_TITLE } from '../constants/dataQuality.js'
import { formatNumber, planeToVertical } from '../utils/format.js'
import { tableWindow } from './tableWindow.js'

export default {
  name: 'HistoryTable',
  mixins: [tableWindow],
  props: {
    /** /api/data 的列，新的在前 */
    rows: { type: Array, required: true },
    loading: { type: Boolean, default: false },
    /** 這次查詢失敗 */
    failed: { type: Boolean, default: false },
  },
  data() {
    return {
      /** 收合時只留標題列，整個表格摺起來 */
      collapsed: false,
      PRESSURE_HINT,
      PRESSURE_NAME,
      untrustedLabel: TIME_UNTRUSTED_LABEL,
      untrustedTitle: TIME_UNTRUSTED_TITLE,
    }
  },
  methods: { formatNumber, formatTaiwanDateTime, hasPressure, isTimeUntrusted, planeToVertical },
}
</script>

<style>
/* 表頭在捲動時固定；最高約 18 列，超過時在表格內捲動 */
.history-table-wrap {
  min-height: 120px;
  max-height: 620px;
  overflow: auto;
}
.history-table-wrap thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  white-space: nowrap;
}
</style>
