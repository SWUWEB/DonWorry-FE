import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import KakaoLink from './KakaoLink'
import { onboardingApi } from '@/features/onboarding/api/onboardingApi'
import { clearAuthSession, getAccessToken } from '@/shared/auth/session'
import { SESSION_EXPIRED_NOTICE } from '@/shared/auth/redirect'

const { linkWithPassword } = vi.hoisted(() => ({ linkWithPassword: vi.fn() }))

vi.mock('@/hooks/useKakaoLink', () => ({
  useKakaoLink: () => ({ mutate: linkWithPassword, isPending: false }),
}))

vi.mock('@/hooks/useKakaoLinkEmail', () => ({
  useKakaoLinkEmail: () => ({ mutate: vi.fn(), isPending: false }),
}))

vi.mock('@/hooks/useConfirmKakaoLinkEmail', () => ({
  useConfirmKakaoLinkEmail: () => ({ mutate: vi.fn(), isPending: false }),
}))

vi.mock('@/features/onboarding/api/onboardingApi', () => ({
  onboardingApi: { get: vi.fn() },
}))

const loginResponse = {
  data: { accessToken: 'access', refreshToken: 'refresh' },
}

function renderKakaoLink() {
  const router = createMemoryRouter(
    [
      { path: '/auth/kakao/link', element: <KakaoLink /> },
      { path: '/login', element: <p>로그인 화면</p> },
      { path: '/share', element: <p>공유 화면</p> },
      { path: '/onboarding', element: <p>온보딩 화면</p> },
      { path: '/', element: <p>홈 화면</p> },
    ],
    {
      initialEntries: [
        {
          pathname: '/auth/kakao/link',
          state: { linkingToken: 'link-token', verificationMethods: ['PASSWORD'] },
        },
      ],
    },
  )

  render(<RouterProvider router={router} />)
  return router
}

describe('KakaoLink login redirect', () => {
  beforeEach(() => {
    sessionStorage.clear()
    localStorage.clear()
    linkWithPassword.mockReset()
    vi.mocked(onboardingApi.get).mockReset()
  })

  it('returns to the saved share route after linking an onboarded account', async () => {
    sessionStorage.setItem('kakaoLoginRedirect', '/share?text=shared')
    vi.mocked(onboardingApi.get).mockResolvedValue({
      interestTags: ['saving'],
      savingGoalText: null,
      targetSavingAmount: null,
    })
    linkWithPassword.mockImplementation((_input, { onSuccess }) => onSuccess(loginResponse))
    const router = renderKakaoLink()

    await userEvent.setup().type(screen.getByLabelText('비밀번호'), 'password1!')
    await userEvent.setup().click(screen.getByRole('button', { name: '연결하기' }))

    expect(await screen.findByText('공유 화면')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?text=shared')
    expect(sessionStorage.getItem('kakaoLoginRedirect')).toBeNull()
  })

  it('keeps the saved route until onboarding is complete after linking', async () => {
    sessionStorage.setItem('kakaoLoginRedirect', '/share?text=shared')
    vi.mocked(onboardingApi.get).mockResolvedValue({
      interestTags: null,
      savingGoalText: null,
      targetSavingAmount: null,
    })
    linkWithPassword.mockImplementation((_input, { onSuccess }) => onSuccess(loginResponse))
    renderKakaoLink()

    const user = userEvent.setup()
    await user.type(screen.getByLabelText('비밀번호'), 'password1!')
    await user.click(screen.getByRole('button', { name: '연결하기' }))

    expect(await screen.findByText('온보딩 화면')).toBeInTheDocument()
    expect(sessionStorage.getItem('kakaoLoginRedirect')).toBe('/share?text=shared')
  })

  it('stays on the link screen and retries onboarding lookup after a temporary failure', async () => {
    sessionStorage.setItem('kakaoLoginRedirect', '/share?text=shared')
    vi.mocked(onboardingApi.get)
      .mockRejectedValueOnce(new Error('temporary failure'))
      .mockResolvedValueOnce({
        interestTags: ['saving'],
        savingGoalText: null,
        targetSavingAmount: null,
      })
    linkWithPassword.mockImplementation((_input, { onSuccess }) => onSuccess(loginResponse))
    const router = renderKakaoLink()

    const user = userEvent.setup()
    await user.type(screen.getByLabelText('비밀번호'), 'password1!')
    await user.click(screen.getByRole('button', { name: '연결하기' }))

    expect(await screen.findByRole('button', { name: '온보딩 정보 다시 조회' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/auth/kakao/link')
    expect(sessionStorage.getItem('kakaoLoginRedirect')).toBe('/share?text=shared')

    await user.click(screen.getByRole('button', { name: '온보딩 정보 다시 조회' }))

    expect(await screen.findByText('공유 화면')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?text=shared')
    expect(sessionStorage.getItem('kakaoLoginRedirect')).toBeNull()
  })

  it('returns to login with the saved route when onboarding lookup gets a 401', async () => {
    sessionStorage.setItem('kakaoLoginRedirect', '/share?text=shared')
    vi.mocked(onboardingApi.get).mockImplementation(async () => {
      clearAuthSession({ expired: true })
      throw { isAxiosError: true, response: { status: 401 } }
    })
    linkWithPassword.mockImplementation((_input, { onSuccess }) => onSuccess(loginResponse))
    const router = renderKakaoLink()
    const user = userEvent.setup()

    await user.type(screen.getByLabelText('비밀번호'), 'password1!')
    await user.click(screen.getByRole('button', { name: '연결하기' }))

    expect(await screen.findByText('로그인 화면')).toBeInTheDocument()
    expect(router.state.location.state).toEqual({
      from: '/share?text=shared',
      notice: SESSION_EXPIRED_NOTICE,
    })
    expect(sessionStorage.getItem('kakaoLoginRedirect')).toBeNull()
    expect(getAccessToken()).toBeNull()
  })

  it('keeps the retry screen and session when token refresh failed temporarily', async () => {
    sessionStorage.setItem('kakaoLoginRedirect', '/share?text=shared')
    vi.mocked(onboardingApi.get).mockRejectedValue({
      isAxiosError: true,
      response: { status: 401 },
      config: { _retry: true },
    })
    linkWithPassword.mockImplementation((_input, { onSuccess }) => onSuccess(loginResponse))
    const router = renderKakaoLink()
    const user = userEvent.setup()

    await user.type(screen.getByLabelText('비밀번호'), 'password1!')
    await user.click(screen.getByRole('button', { name: '연결하기' }))

    expect(await screen.findByRole('button', { name: '온보딩 정보 다시 조회' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/auth/kakao/link')
    expect(getAccessToken()).toBe('access')
    expect(sessionStorage.getItem('kakaoLoginRedirect')).toBe('/share?text=shared')
  })

  it('ignores a successful onboarding response after leaving the link screen', async () => {
    sessionStorage.setItem('kakaoLoginRedirect', '/share?text=shared')
    let resolveLookup!: (value: {
      interestTags: string[]
      savingGoalText: null
      targetSavingAmount: null
    }) => void
    vi.mocked(onboardingApi.get).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLookup = resolve
        }),
    )
    linkWithPassword.mockImplementation((_input, { onSuccess }) => onSuccess(loginResponse))
    const router = renderKakaoLink()
    const user = userEvent.setup()

    await user.type(document.querySelector('input[type="password"]')!, 'password1!')
    await user.click(screen.getAllByRole('button')[1])
    expect(onboardingApi.get).toHaveBeenCalledOnce()

    await act(async () => {
      await router.navigate('/login')
    })
    await act(async () => {
      resolveLookup({
        interestTags: ['saving'],
        savingGoalText: null,
        targetSavingAmount: null,
      })
    })

    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.state).toBeNull()
    expect(sessionStorage.getItem('kakaoLoginRedirect')).toBe('/share?text=shared')
    expect(getAccessToken()).toBe('access')
  })

  it('ignores a late onboarding 401 after leaving the link screen', async () => {
    sessionStorage.setItem('kakaoLoginRedirect', '/share?text=shared')
    let rejectLookup!: (error: unknown) => void
    vi.mocked(onboardingApi.get).mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          rejectLookup = reject
        }),
    )
    linkWithPassword.mockImplementation((_input, { onSuccess }) => onSuccess(loginResponse))
    const router = renderKakaoLink()
    const user = userEvent.setup()

    await user.type(document.querySelector('input[type="password"]')!, 'password1!')
    await user.click(screen.getAllByRole('button')[1])
    expect(onboardingApi.get).toHaveBeenCalledOnce()

    await act(async () => {
      await router.navigate('/login')
    })
    await act(async () => {
      rejectLookup({ isAxiosError: true, response: { status: 401 } })
      await Promise.resolve()
    })

    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.state).toBeNull()
    expect(sessionStorage.getItem('kakaoLoginRedirect')).toBe('/share?text=shared')
    expect(getAccessToken()).toBe('access')
  })
})
