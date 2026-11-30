import { useState, useSyncExternalStore } from 'react'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'
import { pwaUpdates } from './pwaUpdates'
import styles from './PwaUpdateNotice.module.css'

export function PwaUpdateNotice() {
  const { available, applying, error } = useSyncExternalStore(
    pwaUpdates.subscribe,
    pwaUpdates.getSnapshot,
  )
  const [deferred, setDeferred] = useState(true)

  if (!available) return null

  return (
    <>
      {deferred && (
        <aside className={styles.notice} aria-label="앱 업데이트">
          <span role="status">새 버전이 준비되었습니다.</span>
          <button type="button" onClick={() => setDeferred(false)}>
            업데이트 안내
          </button>
        </aside>
      )}
      <ConfirmDialog
        isOpen={!deferred}
        title="새 버전으로 업데이트할까요?"
        description="업데이트하면 화면이 새로고침됩니다. 저장하지 않은 입력 내용은 사라질 수 있으니 먼저 저장해주세요. 다른 돈워리 창에서도 업데이트 안내가 표시될 수 있습니다."
        cancelText="나중에"
        confirmText={applying ? '업데이트 중…' : '업데이트'}
        isLoading={applying}
        errorMessage={error}
        onCancel={() => setDeferred(true)}
        onConfirm={() => {
          void pwaUpdates.apply()
        }}
      />
    </>
  )
}
