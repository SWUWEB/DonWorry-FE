export interface SharedProduct {
  title: string
  text: string
  url: string
}

const URL_PATTERN = /https?:\/\/[^\s<>"']+/gi
const TRAILING_PUNCTUATION = /[.,!?;:，。！？；：]+$/

function cleanSharedUrl(candidate: string): string {
  let url = candidate

  while (true) {
    const previousUrl = url
    url = url.replace(TRAILING_PUNCTUATION, '')

    while (/[)\]}]$/.test(url)) {
      const closing = url.at(-1)
      const opening = closing === ')' ? '(' : closing === ']' ? '[' : '{'
      const openCount = [...url].filter((character) => character === opening).length
      const closeCount = [...url].filter((character) => character === closing).length
      if (closeCount <= openCount) break
      url = url.slice(0, -1)
    }

    if (url === previousUrl) return url
  }
}

export function getSharedProduct(search: string): SharedProduct {
  const params = new URLSearchParams(search)
  const title = params.get('title')?.trim() ?? ''
  const text = params.get('text')?.trim() ?? ''
  const explicitUrl = params.get('url')?.trim() ?? ''
  const combinedText = [text, explicitUrl].filter(Boolean).join(' ')
  const url =
    [...combinedText.matchAll(URL_PATTERN)]
      .map((match) => cleanSharedUrl(match[0]))
      .find((candidate) => candidate.length > 'https://'.length) ?? ''

  return { title, text, url }
}
