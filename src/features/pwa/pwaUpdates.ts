import { registerSW } from 'virtual:pwa-register'
import { createPwaUpdates } from './createPwaUpdates'

// React StrictMode 및 화면 이동으로 서비스 워커가 중복 등록되지 않도록 한 번만 시작합니다.
export const pwaUpdates = createPwaUpdates(registerSW, () => window.location.reload())

let started = false
export function startPwaUpdates() {
  if (started) return
  started = true
  pwaUpdates.start()
  const checkWhenVisible = () => {
    if (document.visibilityState === 'visible') void pwaUpdates.checkForUpdate()
  }
  window.addEventListener('focus', checkWhenVisible)
  window.addEventListener('online', checkWhenVisible)
  document.addEventListener('visibilitychange', checkWhenVisible)
  window.setInterval(checkWhenVisible, 60 * 60 * 1000)
}
