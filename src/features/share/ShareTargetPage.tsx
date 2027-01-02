import { useCallback, useEffect, useRef } from 'react'
import type { MouseEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { getSharedProduct } from './sharedProduct'
import styles from './ShareTargetPage.module.css'

export default function ShareTargetPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const dialogRef = useRef<HTMLElement>(null)
  const firstActionRef = useRef<HTMLButtonElement>(null)
  const sharedProduct = getSharedProduct(`?${searchParams.toString()}`)
  const cancel = useCallback(() => {
    navigate('/', { replace: true })
  }, [navigate])

  useEffect(() => {
    const previouslyFocused = document.activeElement
    firstActionRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        cancel()
        return
      }

      if (event.key !== 'Tab' || !dialogRef.current) return

      const focusableElements =
        dialogRef.current.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
      const first = focusableElements[0]
      const last = focusableElements[focusableElements.length - 1]
      const focusIsOutside = !dialogRef.current.contains(document.activeElement)

      if (event.shiftKey && (document.activeElement === first || focusIsOutside)) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && (document.activeElement === last || focusIsOutside)) {
        event.preventDefault()
        first?.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) {
        previouslyFocused.focus()
      }
    }
  }, [cancel])

  const chooseDestination = (destination: '/record/new' | '/temptation') => {
    navigate(destination, { replace: true, state: { sharedProduct } })
  }

  const handleBackdropClick = (event: MouseEvent<HTMLElement>) => {
    if (event.target === event.currentTarget) cancel()
  }

  return (
    <main className={styles.overlay} onClick={handleBackdropClick}>
      <section
        className={styles.dialog}
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-title"
      >
        <h1 id="share-title">어디에 추가할까요?</h1>
        <p>
          {sharedProduct.title || '공유한 상품'}
          {sharedProduct.url
            ? '의 링크를 입력해 둘게요.'
            : '의 링크를 찾지 못했어요. 직접 입력할 수 있어요.'}
        </p>
        <div className={styles.actions}>
          <button
            ref={firstActionRef}
            type="button"
            onClick={() => chooseDestination('/record/new')}
          >
            소비기록 추가
          </button>
          <button type="button" onClick={() => chooseDestination('/temptation')}>
            위시리스트 추가
          </button>
          <button type="button" className={styles.cancelButton} onClick={cancel}>
            취소
          </button>
        </div>
      </section>
    </main>
  )
}
