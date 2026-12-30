import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import client from '@/api/client'
import RiskResultPage from './RiskResultPage'

vi.mock('@/api/client', () => ({ default: { post: vi.fn() } }))

beforeEach(() => {
  vi.mocked(client.post)
    .mockReset()
    .mockResolvedValue({
      data: {
        data: { id: '9', type: 'CONSUMED', price: '3000', occurredAt: new Date().toISOString() },
      },
    })
})

function showResult(wishlistId?: string) {
  const queryClient = new QueryClient()
  queryClient.setQueryData(['wishlistItems'], [{ id: '42' }, { id: '43' }])
  const state = {
    draft: { wishlistId, title: '이어폰', amount: 3000, category: '기타', reason: '' },
    risk: { riskLevel: 'low', riskScore: 0 },
    answers: [{ questionId: '5', answerValue: false }],
  }
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[{ pathname: '/result', state }]}>
        <Routes>
          <Route path="/result" element={<RiskResultPage />} />
          <Route path="/record" element={<div>저장 완료</div>} />
          <Route path="/temptation" element={<div>유혹 관리</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return queryClient
}

it.each([
  ['WISH4091', '이미 결정된 상품입니다.'],
  ['WISH4041', '상품을 찾을 수 없습니다.'],
  ['WISH4031', '접근 권한이 없습니다.'],
])('%s 오류 시 해당 상품만 제거하고 재시도 없이 목록으로 이동한다', async (code, title) => {
  vi.mocked(client.post).mockRejectedValueOnce({ isAxiosError: true, response: { data: { code } } })
  const cache = showResult('42')
  const user = userEvent.setup()
  await user.click(screen.getByText('그래도 살게요'))
  expect(await screen.findByText(title)).toBeInTheDocument()
  expect(cache.getQueryData(['wishlistItems'])).toEqual([{ id: '43' }])
  expect(screen.getByText('안 살게요').closest('button')).toBeDisabled()
  expect(screen.getByText('그래도 살게요').closest('button')).toBeDisabled()
  await user.click(screen.getByText('목록으로'))
  expect(await screen.findByText('유혹 관리')).toBeInTheDocument()
  expect(client.post).toHaveBeenCalledTimes(1)
})

it('일시적인 실패는 상품을 유지하고 다시 결정할 수 있다', async () => {
  vi.mocked(client.post).mockRejectedValueOnce(new Error('network'))
  const cache = showResult('42')
  const user = userEvent.setup()
  await user.click(screen.getByText('안 살게요'))
  expect(await screen.findByText(/다시 시도해주세요/)).toBeInTheDocument()
  expect(cache.getQueryData(['wishlistItems'])).toHaveLength(2)
  await user.click(screen.getByText('안 살게요'))
  expect(await screen.findByText('저장 완료')).toBeInTheDocument()
})

it.each([
  ['그래도 살게요', 'BUY'],
  ['안 살게요', 'SKIP'],
])('%s 선택 시 결정 API만 한 번 호출한다', async (label, decisionType) => {
  showResult('42')
  await userEvent.setup().click(screen.getByText(label))
  expect(await screen.findByText('저장 완료')).toBeInTheDocument()
  expect(client.post).toHaveBeenCalledTimes(1)
  expect(client.post).toHaveBeenCalledWith('/api/v1/temptations/42/decisions', {
    decisionType,
    riskScore: 0,
    interventionAnswers: [{ questionId: 5, answerValue: false }],
  })
})

it('일반 기록은 소비 기록 생성 API만 호출한다', async () => {
  showResult()
  await userEvent.setup().click(screen.getByText('그래도 살게요'))
  expect(await screen.findByText('저장 완료')).toBeInTheDocument()
  expect(client.post).toHaveBeenCalledTimes(1)
  expect(client.post).toHaveBeenCalledWith(
    '/api/v1/consumption-records',
    expect.objectContaining({ type: 'CONSUMED' }),
  )
})
