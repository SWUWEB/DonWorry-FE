import userEvent from '@testing-library/user-event'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useWishlistContext } from '../hooks/WishlistContext'
import { useWishlistDetail } from '../hooks/useWishlistDetail'
import TemptationInfo from './TemptationInfo'

vi.mock('@/features/drawer/useDrawer', () => ({
  useDrawer: () => ({ open: vi.fn() }),
}))

vi.mock('../hooks/WishlistContext', () => ({
  useWishlistContext: vi.fn(),
}))

vi.mock('../hooks/useWishlistDetail', () => ({
  useWishlistDetail: vi.fn(),
}))

function mockContext(overrides: Partial<ReturnType<typeof useWishlistContext>>) {
  vi.mocked(useWishlistContext).mockReturnValue({
    products: [],
    isLoading: false,
    isFetching: false,
    handleDelete: vi.fn(),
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

function mockDetail(overrides: Partial<ReturnType<typeof useWishlistDetail>> = {}) {
  vi.mocked(useWishlistDetail).mockReturnValue({
    isUnauthorized: false,
    errorKind: null,
    isLoading: false,
    ...overrides,
  } as unknown as ReturnType<typeof useWishlistDetail>)
}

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

function page() {
  return (
    <MemoryRouter initialEntries={['/temptation/1']}>
      <Routes>
        <Route path="/temptation" element={<p>유혹 목록</p>} />
        <Route path="/temptation/:id" element={<TemptationInfo />} />
      </Routes>
    </MemoryRouter>
  )
}

const renderPage = () => render(page())

describe('TemptationInfo', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockDetail()
  })

  it('목록을 불러오는 동안에는 "상품을 찾을 수 없습니다" 대신 스켈레톤을 보여준다', () => {
    mockContext({ isLoading: true })
    renderPage()

    expect(screen.getByRole('status', { name: '상품 정보 불러오는 중' })).toBeInTheDocument()
    expect(screen.queryByText('상품을 찾을 수 없습니다.')).not.toBeInTheDocument()
  })

  it('목록을 다 불러왔는데 상품이 없으면 찾을 수 없다고 안내한다', () => {
    mockContext({ isLoading: false, isFetching: false })
    renderPage()

    expect(screen.getByText('상품을 찾을 수 없습니다.')).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('목록 캐시에 없어도 백그라운드 재조회 중이면 찾을 수 없다고 단정하지 않는다', () => {
    // staleTime이 없어 isLoading은 false여도 isFetching은 true일 수 있다 (회귀 테스트).
    mockContext({ isLoading: false, isFetching: true })
    renderPage()

    expect(screen.getByRole('status', { name: '상품 정보 불러오는 중' })).toBeInTheDocument()
    expect(screen.queryByText('상품을 찾을 수 없습니다.')).not.toBeInTheDocument()
  })

  it('상세 조회가 아직 진행 중이면 찾을 수 없다고 단정하지 않는다', () => {
    mockContext({ isLoading: false, isFetching: false })
    mockDetail({ isLoading: true })
    renderPage()

    expect(screen.getByRole('status', { name: '상품 정보 불러오는 중' })).toBeInTheDocument()
    expect(screen.queryByText('상품을 찾을 수 없습니다.')).not.toBeInTheDocument()
  })

  it('포기 확인 시 삭제 없이 SKIP을 한 번 요청하고 성공하면 목록으로 이동한다', async () => {
    const user = userEvent.setup()
    const handleJudgeDecision = vi.fn()
    const handleDelete = vi.fn()
    const context = { products: [product], handleJudgeDecision, handleDelete }
    mockContext(context)
    const view = renderPage()
    await user.click(screen.getByText('포기하기'))
    expect(handleJudgeDecision).not.toHaveBeenCalled()
    await user.click(within(screen.getByRole('dialog')).getByText('포기하기'))
    mockContext({ ...context, isDeciding: true })
    view.rerender(page())
    expect(screen.getByText('취소')).toBeDisabled()
    expect(handleJudgeDecision).toHaveBeenCalledExactlyOnceWith('1', 'SKIP')
    expect(handleDelete).not.toHaveBeenCalled()
    mockContext({ isDecideSuccess: true })
    view.rerender(page())
    expect(screen.getByText('유혹 목록')).toBeInTheDocument()
  })

  it('포기 요청 중 상세 화면을 떠나면 공유된 결정 상태를 초기화한다', async () => {
    const user = userEvent.setup()
    const resetDecideStatus = vi.fn()
    const context = { products: [product], resetDecideStatus }
    mockContext(context)
    const view = renderPage()
    await user.click(screen.getByText('포기하기'))
    await user.click(within(screen.getByRole('dialog')).getByText('포기하기'))
    mockContext({ ...context, isDeciding: true })
    view.rerender(page())

    resetDecideStatus.mockClear()
    view.unmount()
    expect(resetDecideStatus).toHaveBeenCalledTimes(1)
  })

  it('결정 오류로 상품이 목록에서 빠져도 이미 결정된 상품임을 안내한다', async () => {
    const user = userEvent.setup()
    mockContext({ products: [product] })
    const view = renderPage()
    await user.click(screen.getByText('포기하기'))
    await user.click(within(screen.getByRole('dialog')).getByText('포기하기'))
    mockContext({ isDecideError: true, decideErrorKind: 'ALREADY_DECIDED' })
    view.rerender(page())
    expect(screen.getByText('이미 결정된 상품입니다.')).toBeInTheDocument()
    await user.click(screen.getByText('확인'))
    expect(screen.getByText('유혹 목록')).toBeInTheDocument()
  })
})
