<!-- 機台的警示與分級：電池、錯誤碼、電壓／訊號。卡片與「本機現場」共用 -->
<template>
  <div v-if="item.lowBattery" class="ds-battery" :class="{ stopped: item.lowBattery.stopped }"
    :title="`低於警示門檻 ${item.lowBattery.threshold} V（電壓讀值未校正，僅供參考）`">
    <b>{{ item.lowBattery.title }}</b><template v-if="!compact">　{{ item.lowBattery.detail }}</template>
  </div>
  <!-- warnings 是 undefined：近一小時沒有任何紀錄，不寫成沒有錯誤 -->
  <div v-if="item.warnings && !(compact && !item.warnings.length)" class="ds-errors">
    <template v-if="item.warnings.length">
      <span v-if="compact" class="a-tag danger" :title="allErrors">錯誤碼 {{ item.warnings.length }} 項</span>
      <!-- 總覽的錯誤標籤是按鈕：用這種錯誤過濾，不會觸發點卡片 -->
      <component :is="errorFilter ? 'button' : 'span'" v-for="flag of shownErrors" :key="flag.key" :type="errorFilter ? 'button' : null" class="a-tag danger" :class="{ picked: isPicked(flag) }"
        :title="errorFilter ? `${flag.name}\n點一下${isPicked(flag) ? '取消' : '只看有這種錯誤的機台'}` : flag.name" :aria-pressed="errorFilter ? isPicked(flag) : null"
        @click="pick($event, flag)">{{ flag.label }}</component>
      <button v-if="!compact && (open || item.warnings.length > shownErrors.length)" type="button" class="a-tag more" :aria-expanded="open" @click.stop="open = !open">
        {{ open ? '收合' : `另 ${item.warnings.length - shownErrors.length} 項` }}
      </button>
    </template>
    <span v-else class="ds-ok">1 小時內沒有錯誤</span>
  </div>
  <div v-if="item.info && !compact" class="ds-stats">
    <span v-for="s of signs.stats" :key="s.key" class="a-stat" :title="s.title">
      <i :style="{ background: s.color }"></i>{{ s.name }} <b class="mono">{{ s.value }}</b> {{ s.level }}
    </span>
    <span v-if="signs.missing.length" class="a-mute">{{ signs.missing.join('、') }}：無資料</span>
  </div>
</template>

<script>
import { errorChoiceOf } from '../../utils/errorFilter.js'
import { deviceStats, visibleErrors } from './detailModel.js'

export default {
  name: 'DeviceSigns',
  props: {
    /** utils/overview.js buildDevices() 的一個元素 */
    item: { type: Object, required: true },
    compact: { type: Boolean, default: false },
    /** 先顯示幾個錯誤碼，其餘收進「另 N 項」；過濾選到的一律顯示。緊湊密度只顯示過濾選到的 */
    limit: { type: Number, default: 3 },
    /** 目前的錯誤過濾；有給時錯誤標籤可以點，點了發出 pick-error（同 DeviceCard） */
    errorFilter: { type: Array, default: undefined },
  },
  emits: ['pick-error'],
  data() {
    return { open: false }
  },
  computed: {
    signs() {
      return deviceStats(this.item.info)
    },
    shownErrors() {
      return visibleErrors(this.item.warnings, this.errorFilter, this.compact ? 0 : this.open ? Infinity : this.limit)
    },
    allErrors() {
      return this.item.warnings.map(flag => flag.label).join('\n')
    },
  },
  methods: {
    isPicked(flag) {
      return !!this.errorFilter?.includes(errorChoiceOf(flag))
    },
    pick(event, flag) {
      event.stopPropagation() // 不能用來過濾時（錯誤資料讀取失敗）也不進單機頁
      if (this.errorFilter) this.$emit('pick-error', errorChoiceOf(flag))
    },
  },
}
</script>

<style scoped>
.ds-battery { margin: 6px 0; padding: 5px 9px; background: #f3cf72; border-left: 4px solid var(--amber); font-size: 12.5px; color: #3f2d03; }
.ds-battery.stopped { background: var(--red); border-color: #7f2415; color: #fff; }
.ds-errors { display: flex; flex-wrap: wrap; gap: 4px; margin: 6px 0; }
.ds-errors button { text-align: left; }
.ds-errors button:hover { text-decoration: underline; }
.ds-errors .picked { background: var(--red); color: #fff; }
.ds-ok { font-size: 12px; color: var(--teal); }
.ds-ok::before { content: '✓ '; }
.ds-stats { display: flex; flex-wrap: wrap; gap: 3px 12px; margin-top: 7px; font-size: 11.5px; color: var(--ink-2); }
</style>
