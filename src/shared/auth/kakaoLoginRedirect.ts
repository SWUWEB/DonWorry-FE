import { getLoginRedirectPath } from './redirect'

const KAKAO_LOGIN_REDIRECT_KEY = 'kakaoLoginRedirect'

export function saveKakaoLoginRedirect(state: unknown): void {
  sessionStorage.setItem(KAKAO_LOGIN_REDIRECT_KEY, getLoginRedirectPath(state))
}

export function getKakaoLoginRedirect(): string {
  return getLoginRedirectPath({ from: sessionStorage.getItem(KAKAO_LOGIN_REDIRECT_KEY) })
}

export function clearKakaoLoginRedirect(): void {
  sessionStorage.removeItem(KAKAO_LOGIN_REDIRECT_KEY)
}

export function consumeKakaoLoginRedirect(): string {
  const redirectPath = getKakaoLoginRedirect()
  clearKakaoLoginRedirect()
  return redirectPath
}

export function getKakaoLoginDestination(hasCompletedOnboarding: boolean): string {
  return hasCompletedOnboarding ? consumeKakaoLoginRedirect() : '/onboarding'
}
