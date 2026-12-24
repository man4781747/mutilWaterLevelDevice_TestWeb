// 版面開關：'classic'＝原本的版面（Bootstrap），'a'＝水文刻度。預設 classic，選擇記在 localStorage。
// 兩版共用 HomePage 的資料讀取；載入的全域 CSS 不同，所以切換時重新整理頁面。

export const LAYOUT_KEY = 'multiwater.cloudweb.layout'
export const LAYOUTS = ['classic', 'a']

/** 回傳有沒有存成功（瀏覽器可能不讓網頁存資料） */
function saveLayout(layout) {
  try {
    localStorage.setItem(LAYOUT_KEY, layout)
    return localStorage.getItem(LAYOUT_KEY) === layout
  } catch {
    return false
  }
}

/** 目前的版面：網址 ?layout= 優先（並記住），其次 localStorage，都沒有或不認得時是 classic */
export function currentLayout(search = window.location.search) {
  const fromUrl = new URLSearchParams(search).get('layout')
  if (LAYOUTS.includes(fromUrl)) {
    saveLayout(fromUrl)
    return fromUrl
  }
  try {
    const saved = localStorage.getItem(LAYOUT_KEY)
    if (LAYOUTS.includes(saved)) return saved
  } catch { /* 讀不到就用預設 */ }
  return 'classic'
}

/** 記下選擇後重新整理。網址上的 ?layout= 會蓋過記住的值，所以拿掉；存不了時改用它帶過去 */
export function switchLayout(layout) {
  const url = new URL(window.location.href)
  if (saveLayout(layout)) url.searchParams.delete('layout')
  else url.searchParams.set('layout', layout)
  window.location.replace(url.toString())
}

/** 只有 classic 用的全域 CSS，順序不能換（後載的同權重規則會蓋過先載的） */
const CLASSIC_STYLESHEETS = [
  'https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css',
  ...['all', 'brands', 'regular', 'solid'].map(name => `https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.2.0/css/${name}.min.css`),
]

/** 載入 classic 的 CSS，排在本站自己的 CSS 前面；全部載完、失敗或逾時才 resolve，畫面不會先閃過沒有樣式的樣子 */
export function loadClassicStyles(timeoutMs = 5000) {
  const ownStyles = document.head.querySelector('link[rel="stylesheet"], style')
  const loads = CLASSIC_STYLESHEETS.map(href => new Promise(resolve => {
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = href
    link.onload = link.onerror = resolve
    document.head.insertBefore(link, ownStyles)
  }))
  return Promise.race([Promise.all(loads), new Promise(resolve => setTimeout(resolve, timeoutMs))])
}
