import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useWishlistContext } from '../hooks/WishlistContext'
import type { Product } from '../types'
import TemptationJudge from './TemptationJudge'

vi.mock('@/features/drawer/useDrawer', () => ({
  useDrawer: () => ({ open: vi.fn() }),
}))

vi.mock('../hooks/WishlistContext', () => ({
  useWishlistContext: vi.fn(),
}))

const expiredProduct: Product = {
  id: '1',
  name: '무선 이어폰',
  price: 0,
  time: new Date(Date.now() - 60 * 60 * 1000),
  timeOption: '1일',
  category: '기타',
  link: null,
  reason: null,
  createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000),
}

function mockContext(overrides: Partial<ReturnType<typeof useWishlistContext>> = {}) {
  vi.mocked(useWishlistContext).mockReturnValue({
    products: [expiredProduct],
    isLoading: false,
    isFetching: false,
    isUnauthorized: false,
    handleExtend: vi.fn(),
    isExtending: false,
    isExtendSuccess: false,
    isExtendError: false,
    isExtendUnauthorized: false,
    resetExtendStatus: vi.fn(),
    handleJudgeDecision: vi.fn(),
    isDeciding: false,
    isDecideSuccess: false,
    isDecideError: false,
    isDecideUnauthorized: false,
    decideErrorKind: null,
    resetDecideStatus: vi.fn(),
    ...overrides,
  } as unknown as ReturnType<typeof useWishlistContext>)
}

function DraftPreview() {
  const { state } = useLocation()
  return (
    <div>
      {state.draft.wishlistId} / {state.draft.title}
    </div>
  )
}

function page() {
  return (
    <MemoryRouter initialEntries={['/temptation/1/judge']}>
      <Routes>
        <Route path="/temptation/:id/judge" element={<TemptationJudge />} />
        <Route path="/temptation" element={<div>유혹 관리 목록</div>} />
        <Route path="/record/intervention" element={<DraftPreview />} />
      </Routes>
    </MemoryRouter>
  )
}

function renderPage() {
  return render(page())
}

describe('TemptationJudge', () => {
  it('가격이 없으면 질문 진입 전에 가격 안내를 표시한다', async () => {
    mockContext()
    renderPage()
    await userEvent.setup().click(screen.getByText('살래요'))
    expect(screen.getByText('가격 정보가 필요합니다.')).toBeInTheDocument()
  })

  it('살래요는 결정 요청 없이 상품 ID와 정보를 질문 화면으로 전달한다', async () => {
    const handleJudgeDecision = vi.fn()
    mockContext({ handleJudgeDecision, products: [{ ...expiredProduct, price: 3000 }] })
    renderPage()
    await userEvent.setup().click(screen.getByText('살래요'))
    expect(await screen.findByText('1 / 무선 이어폰')).toBeInTheDocument()
    expect(handleJudgeDecision).not.toHaveBeenCalled()
  })

  it('바로 포기하면 SKIP만 요청한다', async () => {
    const handleJudgeDecision = vi.fn()
    mockContext({ handleJudgeDecision })
    renderPage()
    await userEvent.setup().click(screen.getByText('안 살래요'))
    expect(handleJudgeDecision).toHaveBeenCalledWith('1', 'SKIP')
  })
  it.each([
    ['NOT_FOUND', '상품을 찾을 수 없습니다.'],
    ['FORBIDDEN', '접근 권한이 없습니다.'],
    ['ALREADY_DECIDED', '이미 결정된 상품입니다.'],
  ] as const)(
    '즉시 포기 후 상품이 제거돼도 %s 안내를 확인하고 목록으로 돌아간다',
    async (decideErrorKind, title) => {
      const user = userEvent.setup()
      mockContext()
      const { rerender } = renderPage()
      await user.click(screen.getByText('안 살래요'))
      mockContext({ products: [], isDecideError: true, decideErrorKind })
      rerender(page())
      expect(screen.getByText(title)).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: '확인' }))
      expect(await screen.findByText('유혹 관리 목록')).toBeInTheDocument()
    },
  )

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('가격이 없어 결정이 거부되면 가격 안내만 보여주고 일반 실패 안내는 함께 열지 않는다', async () => {
    const resetDecideStatus = vi.fn()
    mockContext({ isDecideError: true, decideErrorKind: 'PRICE_REQUIRED', resetDecideStatus })
    renderPage()

    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(screen.getByText('가격 정보가 필요합니다.')).toBeInTheDocument()
    expect(screen.queryByText('결정을 저장하지 못했습니다.')).not.toBeInTheDocument()

    await userEvent.setup().click(screen.getByRole('button', { name: '확인' }))
    expect(resetDecideStatus).toHaveBeenCalled()
  })

  it('분류되지 않은 결정 실패는 일반 실패 안내를 보여준다', () => {
    mockContext({ isDecideError: true, decideErrorKind: null })
    renderPage()

    expect(screen.getByText('결정을 저장하지 못했습니다.')).toBeInTheDocument()
    expect(screen.queryByText('가격 정보가 필요합니다.')).not.toBeInTheDocument()
  })
})
