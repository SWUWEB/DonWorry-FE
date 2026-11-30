import type { registerSW } from 'virtual:pwa-register'

interface UpdateState {
  available: boolean
  applying: boolean
  error: string | undefined
}

export function createPwaUpdates(
  register: typeof registerSW,
  reload: () => void,
  serviceWorkers: ServiceWorkerContainer | undefined = navigator.serviceWorker,
) {
  let state: UpdateState = { available: false, applying: false, error: undefined }
  const listeners = new Set<() => void>()
  let update: ReturnType<typeof registerSW> | undefined
  let started = false
  let controlledByNewWorker = false
  let registration: ServiceWorkerRegistration | undefined
  let controller = serviceWorkers?.controller
  let requestedWorker: ServiceWorker | null = null
  let timeout: ReturnType<typeof setTimeout> | undefined

  const publish = (next: UpdateState) => {
    state = next
    listeners.forEach((listener) => listener())
  }
  const stopWaiting = () => {
    clearTimeout(timeout)
    timeout = undefined
    requestedWorker = null
  }
  const reloadPage = () => {
    stopWaiting()
    reload()
    // beforeunload에서 사용자가 새로고침을 취소해도 다시 시도할 수 있습니다.
    publish({ available: true, applying: false, error: undefined })
  }

  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    start() {
      if (started) return
      started = true
      serviceWorkers?.addEventListener('controllerchange', () => {
        const nextController = serviceWorkers.controller
        if (!nextController || nextController === controller) return
        const previousController = controller
        controller = nextController
        // 최초 설치의 제어권 획득은 업데이트로 안내하지 않습니다.
        if (!previousController && !state.available) return
        if (registration && registration.active !== nextController) return
        controlledByNewWorker = true
        // 플러그인의 isUpdate 값과 무관하게 이 탭에서 요청한 버전만 적용합니다.
        if (state.applying && (!requestedWorker || requestedWorker === nextController)) {
          reloadPage()
        } else {
          publish({ ...state, available: true })
        }
      })
      update = register({
        immediate: true,
        onRegisteredSW(_url, registered) {
          registration = registered
        },
        onNeedRefresh() {
          publish({ ...state, available: true })
        },
        onNeedReload() {
          controlledByNewWorker = true
          // 다른 탭에서 업데이트를 적용해도 이 탭의 입력 내용을 보호합니다.
          if (state.applying) {
            if (!requestedWorker || serviceWorkers?.controller === requestedWorker) reloadPage()
          } else publish({ available: true, applying: false, error: undefined })
        },
      })
    },
    async checkForUpdate() {
      if (!registration || registration.installing || !navigator.onLine) return
      try {
        await registration.update()
      } catch {
        // 일시적인 네트워크 오류가 앱 사용이나 대기 중인 업데이트를 방해하지 않게 합니다.
      }
    },
    async apply() {
      if (!state.available || state.applying || !update) return
      publish({ available: true, applying: true, error: undefined })
      try {
        requestedWorker = registration?.waiting ?? null
        if (controlledByNewWorker && !requestedWorker) {
          reloadPage()
          return
        }
        timeout = setTimeout(() => {
          stopWaiting()
          publish({
            available: true,
            applying: false,
            error: '업데이트를 적용하지 못했습니다. 다시 시도해주세요.',
          })
        }, 15_000)
        await update(true)
      } catch {
        stopWaiting()
        publish({
          available: true,
          applying: false,
          error: '업데이트를 적용하지 못했습니다. 다시 시도해주세요.',
        })
      }
    },
  }
}
