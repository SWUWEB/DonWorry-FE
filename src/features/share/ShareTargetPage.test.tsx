import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import ShareTargetPage from './ShareTargetPage'

function renderShareTarget() {
  const router = createMemoryRouter(
    [
      { path: '/', element: <p>홈 화면</p> },
      { path: '/share', element: <ShareTargetPage /> },
      { path: '/record/new', element: <p>소비기록 입력</p> },
      { path: '/temptation', element: <p>위시리스트</p> },
    ],
    { initialEntries: ['/share?text=https%3A%2F%2Fshop.example%2Fitem'] },
  )

  render(<RouterProvider router={router} />)
  return router
}

describe('ShareTargetPage', () => {
  it('focuses and traps focus within the dialog', async () => {
    renderShareTarget()
    const recordButton = screen.getByRole('button', { name: '소비기록 추가' })
    const cancelButton = screen.getByRole('button', { name: '취소' })

    expect(recordButton).toHaveFocus()
    await userEvent.setup().keyboard('{Shift>}{Tab}{/Shift}')
    expect(cancelButton).toHaveFocus()
  })

  it('returns to the app home when cancelled with Escape', async () => {
    const router = renderShareTarget()

    await userEvent.setup().keyboard('{Escape}')

    expect(await screen.findByText('홈 화면')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })

  it('returns to the app home when the backdrop is clicked', async () => {
    const router = renderShareTarget()

    fireEvent.click(screen.getByRole('dialog').parentElement!)

    expect(await screen.findByText('홈 화면')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })
})
