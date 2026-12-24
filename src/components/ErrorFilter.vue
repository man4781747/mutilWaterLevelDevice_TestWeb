<template>
  <div class="error-filter" ref="root" @keydown.esc="close(true)" @focusout="onFocusOut">
    <button type="button" ref="button" class="btn" :class="active ? 'btn-dark' : 'btn-outline-dark'" :disabled="state !== 'ready'"
      :aria-expanded="isOpen" aria-haspopup="true" :title="stateText || '依 1 小時內的錯誤過濾機台'" @click="isOpen = !isOpen">
      <i class="fa-solid fa-triangle-exclamation me-1"></i><span class="error-filter-label">{{ buttonText }}</span>
      <i class="fa-solid fa-chevron-down ms-1 small"></i>
    </button>
    <div class="error-filter-menu" ref="menu" v-if="isOpen && state === 'ready'" role="group" aria-label="依 1 小時內的錯誤過濾">
      <div class="small text-secondary mb-2">只看最近 1 小時內的錯誤，不含更早的。可複選，符合任一個就顯示。</div>
      <input type="search" ref="keyword" class="form-control form-control-sm mb-2" placeholder="搜尋錯誤名稱" aria-label="搜尋錯誤名稱" v-model="keyword">
      <div class="error-filter-list">
        <template v-for="(group, name) of shown" :key="name">
          <label class="error-filter-item" v-for="choice of group" :key="choice.id">
            <input type="checkbox" class="form-check-input" :checked="modelValue.includes(choice.id)" @change="toggle(choice.id)">
            <span>{{ choice.name }}</span><span class="ms-auto text-nowrap">{{ choice.count }} 台</span>
          </label>
          <hr class="my-1" v-if="name === 'fixed' && group.length">
        </template>
        <div class="small text-secondary px-1" v-if="!shown.errors.length">{{ keyword.trim() ? '沒有符合的錯誤名稱' : '目前沒有機台出現錯誤' }}</div>
      </div>
      <button type="button" class="btn btn-sm btn-outline-secondary mt-2" :disabled="!modelValue.length" @click="$emit('update:modelValue', [])">清除選擇</button>
    </div>
  </div>
</template>

<script>
import { errorChoiceName, errorChoices } from '../utils/errorFilter.js'

const STATE_TEXT = { loading: '1 小時內錯誤（讀取中）', failed: '1 小時內錯誤（讀取失敗，暫停過濾）' }

/** 依 1 小時內的錯誤過濾：可搜尋、可複選的選單（v-model 是選項字串陣列，見 utils/errorFilter.js） */
export default {
  name: 'ErrorFilter',
  props: {
    modelValue: { type: Array, required: true },
    /** 全部的機台（台數不受其他過濾影響，和連線狀態的數字一樣） */
    devices: { type: Array, required: true },
    /** 錯誤資料：'loading' 還沒讀到、'ready'、'failed' 最近一次讀取失敗 */
    state: { type: String, required: true },
  },
  emits: ['update:modelValue'],
  data() {
    return { isOpen: false, keyword: '' }
  },
  computed: {
    active() {
      return this.state === 'ready' && this.modelValue.length > 0
    },
    stateText() {
      return STATE_TEXT[this.state]
    },
    buttonText() {
      if (this.stateText) return this.stateText
      if (!this.modelValue.length) return '1 小時內錯誤'
      return this.modelValue.length === 1 ? `1 小時內錯誤：${errorChoiceName(this.modelValue[0])}` : `1 小時內錯誤：已選 ${this.modelValue.length} 項`
    },
    shown() {
      const keyword = this.keyword.trim().toLowerCase()
      const { fixed, errors } = errorChoices(this.devices, this.modelValue)
      return keyword ? { fixed: [], errors: errors.filter(choice => choice.name.toLowerCase().includes(keyword)) } : { fixed, errors }
    },
  },
  watch: {
    async isOpen(open) {
      this.keyword = ''
      if (!open) return
      await this.$nextTick()
      this.place()
      this.$refs.keyword?.focus()
    },
    // 自動更新失敗時收起；下次成功不會自己又打開
    state(state) {
      if (state !== 'ready') this.isOpen = false
    },
  },
  methods: {
    /** 選單對齊按鈕，靠右邊時往左移，不超出外層的過濾列（外層要是定位元素） */
    place() {
      const { menu, button } = this.$refs
      if (!menu) return
      const outer = menu.offsetParent.getBoundingClientRect()
      const anchor = button.getBoundingClientRect()
      menu.style.top = `${anchor.bottom - outer.top + 4}px`
      menu.style.left = `${Math.max(0, Math.min(anchor.left - outer.left, outer.width - menu.offsetWidth))}px`
    },
    toggle(id) {
      const { modelValue } = this
      this.$emit('update:modelValue', modelValue.includes(id) ? modelValue.filter(other => other !== id) : [...modelValue, id])
    },
    close(backToButton) {
      if (!this.isOpen) return
      this.isOpen = false
      if (backToButton) this.$refs.button.focus()
    },
    /** 用 Tab 離開選單時收起（點選單內的文字時 relatedTarget 是 null，不收） */
    onFocusOut(event) {
      if (event.relatedTarget && !this.$refs.root.contains(event.relatedTarget)) this.close(false)
    },
    onMouseDown(event) {
      if (!this.$refs.root.contains(event.target)) this.close(false)
    },
  },
  updated() {
    this.place() // 按鈕上的文字變長時可能換行
  },
  mounted() {
    window.addEventListener('resize', this.place)
    document.addEventListener('mousedown', this.onMouseDown)
  },
  unmounted() {
    window.removeEventListener('resize', this.place)
    document.removeEventListener('mousedown', this.onMouseDown)
  },
}
</script>

<style>
.error-filter > .btn {
  display: flex;
  align-items: center;
  max-width: 100%;
}
.error-filter-label {
  max-width: min(260px, 60vw);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.error-filter-menu {
  position: absolute;
  z-index: 1030;
  width: 360px;
  max-width: 100%;
  padding: 12px;
  background-color: var(--bs-body-bg);
  border: 1px solid var(--bs-border-color);
  border-radius: 6px;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.18);
}
.error-filter-list {
  max-height: min(320px, 45vh);
  overflow-y: auto;
}
.error-filter-item {
  display: flex;
  gap: 8px;
  padding: 4px;
  cursor: pointer;
  overflow-wrap: anywhere;
}
.error-filter-item:hover {
  background-color: var(--bs-tertiary-bg);
}
.error-filter-item .form-check-input {
  flex: none;
}
</style>
