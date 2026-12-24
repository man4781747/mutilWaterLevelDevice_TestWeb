<!-- 歷史資料的查詢列：機台由頁首切換，這裡只有日期與筆數。查詢條件與規則沿用 HistorySearchBar -->
<template>
  <form class="as-bar" @submit.prevent="search">
    <label class="a-field">開始日期<input type="date" v-model="filters.start"></label>
    <label class="a-field">結束日期<input type="date" v-model="filters.end"></label>
    <label class="a-field as-limit">筆數上限
      <select v-model="filters.maxNum">
        <option :value="200">200</option>
        <option :value="2000">2000</option>
        <option :value="allRows">全部</option>
      </select>
    </label>
    <button type="submit" class="a-btn solid" :disabled="!canSearch">
      <svg viewBox="0 0 24 24" class="a-ico"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg>搜尋
    </button>
    <button type="button" class="a-btn" :disabled="!canDownload" title="下載目前查到的資料（CSV）" @click="$emit('download')">
      <svg viewBox="0 0 24 24" class="a-ico"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg>下載 CSV
    </button>
    <span v-if="!hasDates" class="as-hint a-bad">請填開始與結束日期</span>
    <span v-else-if="!filters.device" class="as-hint a-mute">請先在上方選機台</span>
  </form>
</template>

<script>
import HistorySearchBar from '../HistorySearchBar.vue'

export default {
  name: 'ASearchBar',
  extends: HistorySearchBar,
}
</script>

<style scoped>
.as-bar { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px 18px; padding: 10px 0 14px; border-bottom: 1px solid var(--rule); }
.as-limit select { min-width: 90px; }
.as-hint { align-self: center; font-size: 13px; }
@media (max-width: 760px) {
  .as-bar { gap: 10px; }
  .as-bar .a-field { flex: 1 1 40%; }
  .as-bar .a-field input, .as-bar .a-field select { min-width: 0; }
}
</style>
