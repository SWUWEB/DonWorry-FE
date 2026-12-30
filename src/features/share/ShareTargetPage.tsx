import { useNavigate, useSearchParams } from 'react-router-dom'
import { getSharedProduct } from './sharedProduct'
import styles from './ShareTargetPage.module.css'

export default function ShareTargetPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const sharedProduct = getSharedProduct(`?${searchParams.toString()}`)

  const chooseDestination = (destination: '/record/new' | '/temptation') => {
    navigate(destination, { replace: true, state: { sharedProduct } })
  }

  return (
    <main className={styles.overlay}>
      <section
        className={styles.dialog}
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
          <button type="button" onClick={() => chooseDestination('/record/new')}>
            소비기록 추가
          </button>
          <button type="button" onClick={() => chooseDestination('/temptation')}>
            위시리스트 추가
          </button>
        </div>
      </section>
    </main>
  )
}
