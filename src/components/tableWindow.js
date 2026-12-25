// 歷史資料表筆數很多時，只畫捲動位置附近的列，其餘用空白高度代替（幾萬列全部畫出來，瀏覽器會停住好幾秒）。
// 只影響畫面：列的順序、內容、捲軸長度不變；圖表與 CSV 用的是全部資料，不經過這裡。

/** 超過這個筆數才只畫一部分；以下照舊全部畫 */
export const WINDOW_MIN_ROWS = 2000
/** 一次畫幾列，以及每捲過幾列換一批（要是偶數，隔列底色才不會跳） */
const DRAW_ROWS = 200
const STEP_ROWS = 50
/** 還沒量到實際列高時的估計值（px） */
const DEFAULT_ROW_HEIGHT = 33

/** 要畫的範圍 { start, end }（不含 end）；捲動位置前後都多畫至少 STEP_ROWS 列 */
export function rowWindow(count, scrollTop, rowHeight) {
  if (count <= WINDOW_MIN_ROWS) return { start: 0, end: count }
  const first = Math.floor(scrollTop / rowHeight)
  const start = Math.floor(Math.min(Math.max(first - STEP_ROWS, 0), count - DRAW_ROWS) / STEP_ROWS) * STEP_ROWS
  return { start, end: Math.min(count, start + DRAW_ROWS + STEP_ROWS) }
}

/**
 * 表格元件的 mixin（元件要有 rows）。樣板：捲動容器 ref="wrap" @scroll="onTableScroll"、
 * 資料列的 tbody ref="body" 用 shownRows，前後各一個 tbody 放空白高度 spaceAbove、spaceBelow。
 * 列的 key 用「在全部資料中的第幾列」（windowRange.start + i），不要用 data_time：同一時間可能有兩筆，key 重複時捲動後會殘留舊的列。
 */
export const tableWindow = {
  data() {
    return { rowHeight: DEFAULT_ROW_HEIGHT, windowRange: rowWindow(this.rows.length, 0, DEFAULT_ROW_HEIGHT) }
  },
  computed: {
    shownRows() {
      const { start, end } = this.windowRange
      return end - start === this.rows.length ? this.rows : this.rows.slice(start, end)
    },
    spaceAbove() {
      return this.windowRange.start * this.rowHeight
    },
    spaceBelow() {
      return (this.rows.length - this.windowRange.end) * this.rowHeight
    },
  },
  methods: {
    onTableScroll() {
      if (!this.$refs.wrap?.offsetHeight) return
      this.measureRow()
      this.updateWindow()
    },
    updateWindow() {
      const next = rowWindow(this.rows.length, this.$refs.wrap?.scrollTop ?? 0, this.rowHeight)
      const { start, end } = this.windowRange
      if (next.start !== start || next.end !== end) this.windowRange = next
    },
    /** 每次查詢、表格大小改變時量一次 */
    measureRow() {
      if (this.rowMeasured || this.rows.length <= WINDOW_MIN_ROWS) return
      const height = this.$refs.body?.offsetHeight
      if (!height) return
      this.rowHeight = height / this.shownRows.length
      this.rowMeasured = true
    },
    /** 表格藏著（切到別的頁籤、收合）時量不到，捲動位置也讀成 0，所以不動；再顯示時 ResizeObserver 會通知 */
    remeasureRow() {
      if (!this.$refs.wrap?.offsetHeight) return
      this.rowMeasured = false
      this.measureRow()
      this.updateWindow()
    },
  },
  watch: {
    rows() {
      // 換資料時回到最上面；在畫面更新前就換好範圍，不會先畫出全部
      if (this.$refs.wrap) this.$refs.wrap.scrollTop = 0
      this.updateWindow()
      this.$nextTick(this.remeasureRow)
    },
  },
  mounted() {
    this.wrapObserver = new ResizeObserver(() => this.remeasureRow())
    this.wrapObserver.observe(this.$refs.wrap)
  },
  unmounted() {
    this.wrapObserver.disconnect()
  },
}
