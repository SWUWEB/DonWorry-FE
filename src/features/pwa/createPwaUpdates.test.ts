import { afterEach, describe, expect, it, vi } from 'vitest'
import type { registerSW } from 'virtual:pwa-register'
import { createPwaUpdates } from './createPwaUpdates'

function setup(serviceWorkers?: ServiceWorkerContainer) {
  let options: Parameters<typeof registerSW>[0]
  const update = vi.fn<ReturnType<typeof registerSW>>().mockResolvedValue(undefined)
  const register = vi.fn<typeof registerSW>((callbacks) => {
    options = callbacks
    return update
  })
  const reload = vi.fn()
  const updates = createPwaUpdates(register, reload, serviceWorkers)
  updates.start()
  return { updates, register, update, reload, callbacks: () => options! }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('PWA 업데이트 수명 주기', () => {
  it('한 번만 등록하고 최초 설치에서는 업데이트를 요구하지 않는다', async () => {
    const { updates, register, update, reload } = setup()
    updates.start()
    await updates.apply()
    expect(register).toHaveBeenCalledOnce()
    expect(updates.getSnapshot().available).toBe(false)
    expect(update).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it('대기 중인 버전을 알리되 사용자가 적용하기 전에는 활성화하거나 새로고침하지 않는다', async () => {
    vi.useFakeTimers()
    const { updates, update, reload, callbacks } = setup()
    const listener = vi.fn()
    const unsubscribe = updates.subscribe(listener)
    callbacks().onNeedRefresh?.()
    expect(listener).toHaveBeenCalledOnce()
    expect(updates.getSnapshot().available).toBe(true)
    expect(update).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
    await updates.apply()
    await updates.apply()
    expect(update).toHaveBeenCalledExactlyOnceWith(true)
    expect(updates.getSnapshot().applying).toBe(true)
    callbacks().onNeedReload?.()
    expect(reload).toHaveBeenCalledOnce()
    expect(updates.getSnapshot().applying).toBe(false)
    unsubscribe()
    const callCount = listener.mock.calls.length
    callbacks().onNeedRefresh?.()
    expect(listener).toHaveBeenCalledTimes(callCount)
  })

  it('다른 탭이 활성화한 새 버전도 이 탭에서 동의하기 전에는 새로고침하지 않는다', async () => {
    const { updates, update, reload, callbacks } = setup()
    callbacks().onNeedReload?.()
    expect(reload).not.toHaveBeenCalled()
    expect(updates.getSnapshot().available).toBe(true)
    await updates.apply()
    expect(update).not.toHaveBeenCalled()
    expect(reload).toHaveBeenCalledOnce()
    // 브라우저의 이탈 경고에서 새로고침을 취소한 경우 재시도 가능
    await updates.apply()
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('활성화 요청이 실패하면 오류를 표시하고 재시도를 허용한다', async () => {
    vi.useFakeTimers()
    const { updates, update, reload, callbacks } = setup()
    callbacks().onNeedRefresh?.()
    update.mockRejectedValueOnce(new Error('failed'))
    await updates.apply()
    expect(updates.getSnapshot()).toMatchObject({ applying: false, error: expect.any(String) })
    expect(reload).not.toHaveBeenCalled()
    await updates.apply()
    expect(updates.getSnapshot()).toMatchObject({ applying: true, error: undefined })
    callbacks().onNeedReload?.()
  })

  it('활성화 응답이 없으면 무한 로딩 대신 오류를 표시한다', async () => {
    vi.useFakeTimers()
    const { updates, callbacks } = setup()
    callbacks().onNeedRefresh?.()
    await updates.apply()
    vi.advanceTimersByTime(15_000)
    expect(updates.getSnapshot()).toMatchObject({ applying: false, error: expect.any(String) })
  })

  it('등록 후 새 버전을 확인하고 네트워크 실패는 앱에 전파하지 않는다', async () => {
    const { updates, callbacks } = setup()
    const update = vi.fn().mockRejectedValue(new Error('offline'))
    callbacks().onRegisteredSW?.(
      '/sw.js',
      Object.assign(new EventTarget(), { update }) as unknown as ServiceWorkerRegistration,
    )
    await expect(updates.checkForUpdate()).resolves.toBeUndefined()
    expect(update).toHaveBeenCalledOnce()
    expect(updates.getSnapshot().available).toBe(false)
  })

  it('최초 방문 탭도 플러그인 콜백 없이 요청한 워커가 제어하면 한 번만 새로고침한다', async () => {
    vi.useFakeTimers()
    const container = Object.assign(new EventTarget(), { controller: null as ServiceWorker | null })
    const serviceWorkers = container as unknown as ServiceWorkerContainer
    const { updates, callbacks, reload, update } = setup(serviceWorkers)
    const first = {} as ServiceWorker
    const next = {} as ServiceWorker
    const registration = Object.assign(new EventTarget(), {
      active: first,
      waiting: null as ServiceWorker | null,
    })
    callbacks().onRegisteredSW?.('/sw.js', registration as ServiceWorkerRegistration)
    container.controller = first
    container.dispatchEvent(new Event('controllerchange'))
    expect(updates.getSnapshot().available).toBe(false)
    expect(reload).not.toHaveBeenCalled()

    registration.waiting = next
    callbacks().onNeedRefresh?.()
    await updates.apply()
    expect(update).toHaveBeenCalledExactlyOnceWith(true)
    registration.waiting = null
    registration.active = next
    container.controller = next
    container.dispatchEvent(new Event('controllerchange'))
    expect(reload).toHaveBeenCalledOnce()
    callbacks().onNeedReload?.()
    expect(reload).toHaveBeenCalledOnce()
    vi.advanceTimersByTime(15_000)
    expect(updates.getSnapshot().error).toBeUndefined()
  })

  it('다른 탭이 v2를 적용한 뒤 v3가 대기하면 v3 활성화를 먼저 요청한다', async () => {
    vi.useFakeTimers()
    const first = {} as ServiceWorker
    const second = {} as ServiceWorker
    const third = {} as ServiceWorker
    const container = Object.assign(new EventTarget(), { controller: first })
    const { updates, callbacks, reload, update } = setup(
      container as unknown as ServiceWorkerContainer,
    )
    const registration = Object.assign(new EventTarget(), {
      active: second,
      waiting: null as ServiceWorker | null,
    })
    callbacks().onRegisteredSW?.('/sw.js', registration as ServiceWorkerRegistration)
    container.controller = second
    container.dispatchEvent(new Event('controllerchange'))
    callbacks().onNeedReload?.()
    expect(updates.getSnapshot().available).toBe(true)
    expect(reload).not.toHaveBeenCalled()

    registration.waiting = third
    callbacks().onNeedRefresh?.()
    await updates.apply()
    expect(update).toHaveBeenCalledExactlyOnceWith(true)
    expect(reload).not.toHaveBeenCalled()
    expect(updates.getSnapshot().applying).toBe(true)
    registration.active = third
    registration.waiting = null
    container.controller = third
    container.dispatchEvent(new Event('controllerchange'))
    expect(reload).toHaveBeenCalledOnce()
  })

  it('B 설치 실패 이후 C가 설치되면 플러그인 콜백 없이도 안내하고 적용한다', async () => {
    vi.useFakeTimers()
    const first = {} as ServiceWorker
    const container = Object.assign(new EventTarget(), { controller: first })
    const { updates, callbacks, reload, update } = setup(
      container as unknown as ServiceWorkerContainer,
    )
    const registration = Object.assign(new EventTarget(), {
      active: first,
      installing: null as ServiceWorker | null,
      waiting: null as ServiceWorker | null,
    })
    callbacks().onRegisteredSW?.('/sw.js', registration as ServiceWorkerRegistration)
    vi.advanceTimersByTime(61_000)

    const failed = Object.assign(new EventTarget(), { state: 'installing' })
    registration.installing = failed as ServiceWorker
    registration.dispatchEvent(new Event('updatefound'))
    failed.state = 'redundant'
    registration.installing = null
    failed.dispatchEvent(new Event('statechange'))
    expect(updates.getSnapshot().available).toBe(false)

    const next = Object.assign(new EventTarget(), { state: 'installing' })
    registration.installing = next as ServiceWorker
    registration.dispatchEvent(new Event('updatefound'))
    registration.installing = null
    registration.waiting = next as ServiceWorker
    next.state = 'installed'
    next.dispatchEvent(new Event('statechange'))
    expect(updates.getSnapshot().available).toBe(true)
    expect(update).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()

    await updates.apply()
    expect(update).toHaveBeenCalledExactlyOnceWith(true)
    registration.waiting = null
    registration.active = next as ServiceWorker
    container.controller = next as ServiceWorker
    container.dispatchEvent(new Event('controllerchange'))
    expect(reload).toHaveBeenCalledOnce()
  })

  it('확인 중 발견한 대기 워커는 통신 실패와 관계없이 안내한다', async () => {
    const { updates, callbacks, reload } = setup()
    const registration = Object.assign(new EventTarget(), {
      active: {} as ServiceWorker,
      waiting: null as ServiceWorker | null,
      update: vi.fn().mockRejectedValue(new Error('offline')),
    })
    callbacks().onRegisteredSW?.('/sw.js', registration as unknown as ServiceWorkerRegistration)
    registration.waiting = {} as ServiceWorker
    await updates.checkForUpdate()
    expect(updates.getSnapshot().available).toBe(true)
    expect(reload).not.toHaveBeenCalled()
  })

  it('최초 설치 중 잠깐 대기 상태가 되어도 업데이트로 안내하지 않는다', () => {
    const { updates, callbacks, reload } = setup()
    const first = Object.assign(new EventTarget(), { state: 'installing' })
    const registration = Object.assign(new EventTarget(), {
      active: null,
      installing: first as ServiceWorker,
      waiting: null as ServiceWorker | null,
    })
    callbacks().onRegisteredSW?.('/sw.js', registration as unknown as ServiceWorkerRegistration)
    registration.waiting = first as ServiceWorker
    first.state = 'installed'
    first.dispatchEvent(new Event('statechange'))
    expect(updates.getSnapshot().available).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })
})
