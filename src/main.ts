import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import './styles/main.scss'

createApp(App).use(createPinia()).mount('#app')

const canInstall = !__SINGLE_FILE__ && import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')
if (canInstall) void navigator.serviceWorker.register('./sw.js').catch(() => undefined)
