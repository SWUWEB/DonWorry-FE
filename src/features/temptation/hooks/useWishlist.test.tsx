import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { createQueryClient } from '@/api/queryClient'
import {
  fetchWishlistItems,
  submitTemptationDecision,
  type TemptationDecisionResult,
} from '../api/wishlistApi'
import { useWishlist } from './useWishlist'

vi.mock('../api/wishlistApi', { spy: true })

it('결정 상태를 초기화한 뒤 SKIP이 성공하면 이전 목록을 다시 받아도 상품을 숨긴다', async () => {
  const client = createQueryClient()
  const product = {
    id: '1',
    name: '이어폰',
    price: 3000,
    category: '기타',
    timeOption: '1일',
    time: new Date(Date.now() + 3600000),
    createdAt: new Date(),
    link: null,
    reason: null,
  } as const
  vi.mocked(fetchWishlistItems).mockResolvedValue([product])
  let finish!: (value: TemptationDecisionResult) => void
  vi.mocked(submitTemptationDecision).mockReturnValue(
    new Promise((resolve) => {
      finish = resolve
    }),
  )
  const { result } = renderHook(() => useWishlist(), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  })
  await waitFor(() => expect(result.current.products).toEqual([product]))
  act(() => result.current.handleJudgeDecision(product.id, 'SKIP'))
  await waitFor(() => expect(result.current.isDeciding).toBe(true))
  act(() => result.current.resetDecideStatus())
  await waitFor(() => expect(result.current.isDeciding).toBe(false))
  expect(result.current.products).toEqual([product])
  await act(async () => finish({ selectedWaitUntil: null, selectedWaitType: null }))
  await waitFor(() => {
    expect(fetchWishlistItems).toHaveBeenCalledTimes(2)
    expect(client.getQueryData(['wishlistItems'])).toEqual([product])
    expect(result.current.products).toEqual([])
  })
  expect(result.current.isDecideSuccess).toBe(false)
})
