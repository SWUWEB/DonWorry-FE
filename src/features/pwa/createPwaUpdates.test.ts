import { afterEach, describe, expect, it, vi } from 'vitest'
import type { registerSW } from 'virtual:pwa-register'
import { createPwaUpdates } from './createPwaUpdates'

function setup() {
  let options: Parameters<typeof registerSW>[0]
  const update = vi.fn<ReturnType<typeof registerSW>>().mockResolvedValue(undefined)
  const register = vi.fn<typeof registerSW>((callbacks) => {
    options = callbacks
    return update
  })
  const reload = vi.fn()
  const updates = createPwaUpdates(register, reload)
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
    callbacks().onRegisteredSW?.('/sw.js', { update } as unknown as ServiceWorkerRegistration)
    await expect(updates.checkForUpdate()).resolves.toBeUndefined()
    expect(update).toHaveBeenCalledOnce()
    expect(updates.getSnapshot().available).toBe(false)
  })
})
