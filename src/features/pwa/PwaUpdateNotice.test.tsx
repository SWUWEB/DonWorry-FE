import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPwaUpdates } from './createPwaUpdates'

vi.mock('./pwaUpdates', () => ({
  pwaUpdates: {
    getSnapshot: vi.fn(),
    subscribe: vi.fn(),
    apply: vi.fn(),
  },
}))

import { pwaUpdates } from './pwaUpdates'
import { PwaUpdateNotice } from './PwaUpdateNotice'

const register = vi.fn()
const reload = vi.fn()
let manager: ReturnType<typeof createPwaUpdates>

beforeEach(() => {
  vi.clearAllMocks()
  register.mockReturnValue(vi.fn().mockResolvedValue(undefined))
  manager = createPwaUpdates(register, reload)
  manager.start()
  vi.mocked(pwaUpdates.getSnapshot).mockImplementation(manager.getSnapshot)
  vi.mocked(pwaUpdates.subscribe).mockImplementation(manager.subscribe)
  vi.mocked(pwaUpdates.apply).mockResolvedValue(undefined)
})

function announceUpdate() {
  act(() => {
    register.mock.calls[0][0].onNeedRefresh()
  })
}

describe('PwaUpdateNotice', () => {
  it('최초 설치에서는 안내를 띄우지 않는다', () => {
    render(<PwaUpdateNotice />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('안내와 보류는 작성 중인 화면·입력·포커스를 유지하고 나중에 다시 열 수 있다', () => {
    render(
      <>
        <label>
          소비 메모
          <input defaultValue="작성 중인 내용" />
        </label>
        <PwaUpdateNotice />
      </>,
    )
    const input = screen.getByRole('textbox', { name: '소비 메모' })
    input.focus()
    announceUpdate()
    expect(input).toHaveFocus()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '업데이트 안내' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('저장하지 않은 입력 내용은 사라질 수')
    fireEvent.click(screen.getByRole('button', { name: '나중에' }))
    expect(input).toHaveValue('작성 중인 내용')
    expect(pwaUpdates.apply).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '업데이트 안내' }))
    fireEvent.click(screen.getByRole('button', { name: /^업데이트$/ }))
    expect(pwaUpdates.apply).toHaveBeenCalledOnce()
  })

  it('Escape도 업데이트 적용 없이 안내를 닫는다', () => {
    render(<PwaUpdateNotice />)
    announceUpdate()
    fireEvent.click(screen.getByRole('button', { name: '업데이트 안내' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(pwaUpdates.apply).not.toHaveBeenCalled()
  })

  it('적용 중 중복 클릭과 보류를 막는다', async () => {
    render(<PwaUpdateNotice />)
    announceUpdate()
    fireEvent.click(screen.getByRole('button', { name: '업데이트 안내' }))
    await act(async () => {
      await manager.apply()
    })
    expect(screen.getByRole('button', { name: '업데이트 중…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '나중에' })).toBeDisabled()
    act(() => {
      register.mock.calls[0][0].onNeedReload()
    })
  })

  it('적용 실패를 안내하고 다시 시도할 수 있다', async () => {
    register.mock.results[0].value.mockRejectedValueOnce(new Error('failed'))
    vi.mocked(pwaUpdates.apply).mockImplementation(manager.apply)
    render(<PwaUpdateNotice />)
    announceUpdate()
    fireEvent.click(screen.getByRole('button', { name: '업데이트 안내' }))
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^업데이트$/ }))
    })
    expect(screen.getByRole('alert')).toHaveTextContent('다시 시도해주세요')
    expect(screen.getByRole('button', { name: /^업데이트$/ })).toBeEnabled()
    expect(screen.getByRole('button', { name: '나중에' })).toBeEnabled()
  })
})
