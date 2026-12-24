<!-- 依 1 小時內的錯誤過濾：選項、鍵盤操作與規則沿用 ErrorFilter，只換外觀 -->
<template>
  <div class="error-filter" ref="root" @keydown.esc="close(true)" @focusout="onFocusOut">
    <button type="button" ref="button" class="toggle" :class="{ on: active }" :disabled="state !== 'ready'"
      :aria-expanded="isOpen" aria-haspopup="true" :title="stateText || '依 1 小時內的錯誤過濾機台'" @click="isOpen = !isOpen">
      <span class="error-filter-label">{{ buttonText }}</span> ▾
    </button>
    <div class="error-filter-menu" ref="menu" v-if="isOpen && state === 'ready'" role="group" aria-label="依 1 小時內的錯誤過濾">
      <p>只看最近 1 小時內的錯誤，不含更早的。可複選，符合任一個就顯示。</p>
      <input type="search" ref="keyword" class="keyword" placeholder="搜尋錯誤名稱" aria-label="搜尋錯誤名稱" v-model="keyword">
      <div class="error-filter-list">
        <div v-for="(group, name) of shown" :key="name" :class="name">
          <label class="error-filter-item" v-for="choice of group" :key="choice.id">
            <input type="checkbox" :checked="modelValue.includes(choice.id)" @change="toggle(choice.id)">
            <span>{{ choice.name }}</span><span class="mono count">{{ choice.count }} 台</span>
          </label>
        </div>
        <p v-if="!shown.errors.length">{{ keyword.trim() ? '沒有符合的錯誤名稱' : '目前沒有機台出現錯誤' }}</p>
      </div>
      <button type="button" class="a-btn small" :disabled="!modelValue.length" @click="$emit('update:modelValue', [])">清除選擇</button>
    </div>
  </div>
</template>

<script>
import ErrorFilter from '../ErrorFilter.vue'

export default {
  name: 'AErrorFilter',
  extends: ErrorFilter,
}
</script>

<style scoped>
.toggle { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; border: 1px solid var(--ink); background: transparent; padding: 4px 12px; font-size: 13px; border-radius: 2px; }
.toggle.on { background: var(--teal); border-color: var(--teal); color: #fff; }
.toggle:disabled { border-style: dashed; color: var(--mute); }
.error-filter-menu { background: var(--paper-2); border: 1.5px solid var(--ink); border-radius: 0; padding: 10px 14px 12px; box-shadow: 0 6px 14px rgb(29 42 53 / .16); }
.error-filter-menu p { margin: 0 0 6px; font-size: 12px; color: var(--mute); }
.keyword { width: 100%; margin-bottom: 6px; padding: 4px 2px; border: 0; border-bottom: 1.5px solid var(--ink); background: transparent; }
.error-filter-item { font-size: 13px; }
.error-filter-item:hover { background: var(--teal-soft); }
.error-filter-item .count { margin-left: auto; white-space: nowrap; }
.fixed:not(:empty) { margin-bottom: 4px; padding-bottom: 4px; border-bottom: 1px solid var(--rule); }
.a-btn { margin-top: 8px; }
</style>
