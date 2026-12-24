import { useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import Alert from '@mui/material/Alert'
import Snackbar from '@mui/material/Snackbar'
import type { DrawingState } from '../drawing/types'
import { PlanFileError, parsePlanJson, planFileToJson } from '../drawing/planFile'
import { useAuth } from '../auth/AuthProvider'

function downloadJson(filename: string, text: string) {
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

/**
 * A plan in from a file, and out to one. Both need a sign-in. `element` holds
 * the file picker and what went wrong; render it once, anywhere.
 */
export function usePlanFiles(
  floors: DrawingState[],
  onLoad: (floors: DrawingState[]) => void,
): { upload: () => void; download: () => void; locked: boolean; element: ReactNode } {
  const { t } = useTranslation()
  const { user, requireAuth } = useAuth()
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // allow re-selecting the same file later
    if (!file) return
    try {
      onLoad(parsePlanJson(await file.text(), file.name.replace(/\.json$/i, '')).floors)
      setError(null)
    } catch (err) {
      setError(err instanceof PlanFileError ? err.message : file.name)
    }
  }

  return {
    upload: () => requireAuth(() => input.current?.click()),
    download: () =>
      requireAuth(() => downloadJson('house-plan.json', planFileToJson(floors, 'My plan'))),
    locked: user === null,
    element: (
      <>
        <input ref={input} type="file" accept=".json,application/json" hidden onChange={onFile} />
        <Snackbar open={error !== null} onClose={(_, why) => why !== 'clickaway' && setError(null)}>
          <Alert severity="error" onClose={() => setError(null)}>
            {t('gallery.importError')}: {error}
          </Alert>
        </Snackbar>
      </>
    ),
  }
}
