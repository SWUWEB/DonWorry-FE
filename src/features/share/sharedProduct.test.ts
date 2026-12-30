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
})
