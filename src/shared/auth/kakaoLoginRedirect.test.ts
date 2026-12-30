import { beforeEach, describe, expect, it } from 'vitest'
import {
  consumeKakaoLoginRedirect,
  getKakaoLoginDestination,
  getKakaoLoginRedirect,
  saveKakaoLoginRedirect,
} from './kakaoLoginRedirect'

describe('kakaoLoginRedirect', () => {
  beforeEach(() => sessionStorage.clear())

  it('overwrites the stored path and validates it before returning it', () => {
    saveKakaoLoginRedirect({ from: '/old-path' })
    saveKakaoLoginRedirect({ from: '/share?text=https%3A%2F%2Fshop.example%2Fitem' })

    expect(getKakaoLoginRedirect()).toBe('/share?text=https%3A%2F%2Fshop.example%2Fitem')
  })

  it('keeps the path through onboarding and consumes it once after onboarding', () => {
    saveKakaoLoginRedirect({ from: '/share?url=https%3A%2F%2Fshop.example%2Fitem' })

    expect(getKakaoLoginDestination(false)).toBe('/onboarding')
    expect(getKakaoLoginRedirect()).toBe('/share?url=https%3A%2F%2Fshop.example%2Fitem')
    expect(getKakaoLoginDestination(true)).toBe('/share?url=https%3A%2F%2Fshop.example%2Fitem')
    expect(getKakaoLoginDestination(true)).toBe('/')
  })

  it('falls back to the app home for an unsafe path and removes the stored value', () => {
    saveKakaoLoginRedirect({ from: '//outside.example/path' })

    expect(consumeKakaoLoginRedirect()).toBe('/')
    expect(sessionStorage.getItem('kakaoLoginRedirect')).toBeNull()
  })
})
