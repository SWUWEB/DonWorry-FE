import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import OnboardingCompletePage from './OnboardingCompletePage'

vi.mock('./onboardingSession', () => ({
  getOnboardingDraft: () => ({
    interests: [{ label: '저축' }],
    purposeLabel: '여행',
    purposeEmoji: '✈️',
    amount: 500000,
  }),
  clearOnboardingDraft: vi.fn(),
}))

describe('OnboardingCompletePage Kakao login redirect', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('returns to the saved route and consumes it after onboarding completes', async () => {
    sessionStorage.setItem('kakaoLoginRedirect', '/share?text=shared')
    const router = createMemoryRouter(
      [
        { path: '/onboarding/step3', element: <OnboardingCompletePage /> },
        { path: '/share', element: <p>공유 화면</p> },
        { path: '/', element: <p>홈 화면</p> },
      ],
      { initialEntries: ['/onboarding/step3'] },
    )
    render(<RouterProvider router={router} />)

    await userEvent.setup().click(screen.getByRole('button', { name: '홈으로 가기' }))

    expect(await screen.findByText('공유 화면')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?text=shared')
    expect(sessionStorage.getItem('kakaoLoginRedirect')).toBeNull()
  })
})
