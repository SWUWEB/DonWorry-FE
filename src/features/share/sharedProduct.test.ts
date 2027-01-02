import { describe, expect, it } from 'vitest'
import { getSharedProduct } from './sharedProduct'

describe('getSharedProduct', () => {
  it('reads title, text, and URL and removes trailing punctuation and unmatched brackets', () => {
    const search = new URLSearchParams({
      title: '상품 이름',
      text: '확인해 보세요 (https://shop.example/item?id=2).',
      url: 'https://fallback.example/product',
    }).toString()

    expect(getSharedProduct(`?${search}`)).toEqual({
      title: '상품 이름',
      text: '확인해 보세요 (https://shop.example/item?id=2).',
      url: 'https://shop.example/item?id=2',
    })
  })

  it('returns an empty URL when shared fields contain no URL', () => {
    const search = new URLSearchParams({ title: '상품', text: '링크가 없는 내용' }).toString()

    expect(getSharedProduct(`?${search}`).url).toBe('')
  })

  it('removes punctuation before an unmatched closing parenthesis', () => {
    const search = new URLSearchParams({ text: '상품 (https://shop.example/item.)' }).toString()

    expect(getSharedProduct(`?${search}`).url).toBe('https://shop.example/item')
  })

  it('preserves parentheses that are part of a URL', () => {
    const search = new URLSearchParams({ text: 'https://shop.example/item_(blue)' }).toString()

    expect(getSharedProduct(`?${search}`).url).toBe('https://shop.example/item_(blue)')
  })

  it('repeatedly removes trailing punctuation and unmatched brackets', () => {
    const search = new URLSearchParams({
      text: '상품: https://shop.example/item_(blue)]?!...))',
    }).toString()

    expect(getSharedProduct(`?${search}`).url).toBe('https://shop.example/item_(blue)')
  })
})
