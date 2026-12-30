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
  const state = {
    draft: { wishlistId, title: '이어폰', amount: 3000, category: '기타', reason: '' },
    risk: { riskLevel: 'low', riskScore: 0 },
    answers: [{ questionId: '5', answerValue: false }],
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[{ pathname: '/result', state }]}>
        <Routes>
          <Route path="/result" element={<RiskResultPage />} />
          <Route path="/record" element={<div>저장 완료</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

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
