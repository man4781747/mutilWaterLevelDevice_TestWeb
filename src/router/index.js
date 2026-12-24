import { createRouter, createWebHistory } from 'vue-router'
import HomePage from '/src/pages/HomePage/HomePage.vue'
import HomePageA from '/src/pages/HomePageA/HomePageA.vue'
import { currentLayout } from '../layout.js'

let history = createWebHistory()
let routes = [
  {
    path: '/',
    name: 'HomePage',
    component: currentLayout() === 'a' ? HomePageA : HomePage
  }
]

export default createRouter({ history, routes })