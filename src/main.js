import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import store from './store'
import './index.css'
import './styles/a.css'
import './assets/DateFormat.js'
import { currentLayout, loadClassicStyles } from './layout.js'

// https://cn.vitejs.dev/guide/features.html#glob-import
// 這樣做可以import json格式檔案
// import field from './test.json'
// console.log(field)

// 根節點的 class 決定哪一版的樣式生效；classic 等 Bootstrap 載完再掛載
const layout = currentLayout()
document.documentElement.classList.add('layout-' + layout)
const ready = layout === 'classic' ? loadClassicStyles() : Promise.resolve()
ready.then(() => createApp(App).use(store).use(router).mount('#app'))
