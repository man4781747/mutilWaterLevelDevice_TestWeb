<!-- 歷史資料表：欄位、文字與規則沿用 HistoryTable，只換外觀 -->
<template>
  <section class="at">
    <header class="at-head">
      <h3>詳細資料表</h3>
      <span class="mono">{{ rows.length }} 筆</span>
      <button type="button" class="a-btn small" :aria-expanded="!collapsed" @click="collapsed = !collapsed">{{ collapsed ? '展開' : '收合' }}</button>
    </header>
    <div ref="wrap" class="at-wrap" v-show="!collapsed" @scroll="onTableScroll">
      <table class="at-table">
          <thead>
            <tr>
              <th scope="col">機器編號</th>
              <th scope="col">資料時間（台灣）</th>
              <th scope="col">電壓 (V)</th>
              <th scope="col">溫度 (攝氏)</th>
              <th scope="col">加速度x,y,z (g)</th>
              <th scope="col">與垂直線的夾角 (度)</th>
              <th scope="col">{{ PRESSURE_NAME }} (mm)</th>
              <th scope="col">超聲波測距 (mm)</th>
              <th scope="col">雷達波測距 (mm)</th>
              <th scope="col">雷達波測速 (mm/s)</th>
              <th scope="col">RS485濁度 (NTU)</th>
              <th scope="col">RS485濁度 (mg/L)</th>
            </tr>
          </thead>
          <tbody v-if="spaceAbove" class="at-space" aria-hidden="true"><tr><td colspan="12" :style="{ height: spaceAbove + 'px' }"></td></tr></tbody>
          <tbody ref="body">
            <tr v-for="(row, i) of shownRows" :key="windowRange.start + i">
              <td>{{ row.device }}</td>
              <td>
                {{ formatTaiwanDateTime(row.data_time) }}
                <span class="at-untrusted" v-if="isTimeUntrusted(row)" :title="untrustedTitle">{{ untrustedLabel }}</span>
              </td>
              <td>{{ formatNumber(row.voltage, 2) }}</td>
              <td>{{ formatNumber(row.temperature, 2) }}</td>
              <td>{{ formatNumber(row.acceleration_x, 2) }}, {{ formatNumber(row.acceleration_y, 2) }}, {{ formatNumber(row.acceleration_z, 2) }}</td>
              <td>{{ planeToVertical(row.roll, row.pitch) ?? '-' }}</td>
              <td>{{ formatNumber(row.distance_pressure, 0) }}</td>
              <td>{{ formatNumber(row.distance_sound, 0) }}</td>
              <td>{{ formatNumber(row.distance_radar, 0) }}</td>
              <td>{{ formatNumber(row.speed_radar, 0) }}</td>
              <td>{{ formatNumber(row.turbidity_ntu, 2) }}</td>
              <td>{{ formatNumber(row.turbidity_mg_l, 2) }}</td>
            </tr>
            <tr v-if="!rows.length">
              <!-- 查詢失敗與真的沒有資料分開寫，避免誤會機台沒有上傳 -->
              <td colspan="12" class="at-empty" :class="{ 'a-bad': failed }">{{ loading ? '查詢中' : failed ? '查詢失敗，沒有取得資料' : '沒有資料' }}</td>
            </tr>
          </tbody>
          <tbody v-if="spaceBelow" class="at-space" aria-hidden="true"><tr><td colspan="12" :style="{ height: spaceBelow + 'px' }"></td></tr></tbody>
        </table>
      <div class="at-loading" v-show="loading" role="status">更新中</div>
    </div>
    <p class="at-hint" v-if="hasPressure(rows)" v-show="!collapsed">{{ PRESSURE_HINT }}</p>
  </section>
</template>

<script>
import HistoryTable from '../HistoryTable.vue'

export default {
  name: 'AHistoryTable',
  extends: HistoryTable,
}
</script>

<style scoped>
.at { margin-top: 12px; }
.at-head { display: flex; align-items: baseline; gap: 14px; padding: 8px 0; }
.at-head h3 { font: 900 19px var(--serif); }
.at-head .a-btn { margin-left: auto; }
.at-wrap { position: relative; max-height: 620px; overflow: auto; border: 1px solid var(--rule); background: var(--paper-2); }
.at-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.at-table th { position: sticky; top: 0; z-index: 1; padding: 6px 8px; background: var(--ink); color: var(--paper); font-weight: 500; text-align: right; white-space: nowrap; }
.at-table td { padding: 4px 8px; text-align: right; border-bottom: 1px solid var(--rule-soft); font-family: var(--mono); font-variant-numeric: tabular-nums; white-space: nowrap; }
.at-table tbody tr:nth-child(even) td { background: rgba(235, 228, 214, .35); }
.at-table tbody tr:hover td { background: var(--teal-soft); }
.at-table .at-space td { padding: 0; border: 0; background: none; }
.at-table th:nth-child(-n+2), .at-table td:nth-child(-n+2) { text-align: left; }
.at-untrusted { margin-left: 6px; padding: 0 5px; border: 1px solid var(--amber); background: var(--amber-soft); color: #5c4108; font: 500 11px var(--sans); }
.at-table td.at-empty { padding: 26px 8px; text-align: center; color: var(--mute); font-family: var(--sans); }
.at-table td.at-empty.a-bad { color: var(--red); }
.at-hint { margin: 4px 0 0; font-size: 12px; color: var(--ink-2); }
.at-loading { position: sticky; bottom: 0; left: 0; padding: 4px 10px; background: var(--amber-soft); color: #5c4108; font-size: 12px; }
</style>
