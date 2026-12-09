import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'

function formatDuration(totalSeconds: number) {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export default function App() {
  const [active, setActive] = useState(false)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [tabTitle, setTabTitle] = useState('')
  const [tabId, setTabId] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true

    const sync = async () => {
      const state = await chrome.storage.session.get([
        'captureActive',
        'captureStartedAt',
        'captureTabTitle',
        'capturingTabId',
      ])
      if (!mounted) return
      setActive(Boolean(state.captureActive))
      setStartedAt(
        typeof state.captureStartedAt === 'number'
          ? state.captureStartedAt
          : null
      )
      setTabTitle(
        typeof state.captureTabTitle === 'string' ? state.captureTabTitle : ''
      )
      setTabId(
        typeof state.capturingTabId === 'number' ? state.capturingTabId : null
      )
      setNow(Date.now())
    }

    void sync()

    const listener = (
      changes: { [key: string]: chrome.storage.StorageChange },
      area: string
    ) => {
      if (area !== 'session') return
      if (
        changes.captureActive ||
        changes.captureStartedAt ||
        changes.captureTabTitle ||
        changes.capturingTabId
      ) {
        void sync()
      }
    }

    chrome.storage.onChanged.addListener(listener)
    return () => {
      mounted = false
      chrome.storage.onChanged.removeListener(listener)
    }
  }, [])

  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [active])

  const elapsed = active && startedAt ? (now - startedAt) / 1000 : 0

  const stopCapture = () => {
    if (busy) return
    setBusy(true)
    setError(null)
    chrome.runtime.sendMessage({ action: 'stopCapture' }, response => {
      setBusy(false)
      if (!response || response.success === false) {
        setError(response?.error || 'Arrêt impossible')
      }
    })
  }

  const openTranscript = () => {
    void chrome.tabs.create({ url: chrome.runtime.getURL('app.html') })
  }

  return (
    <div className="min-h-screen bg-background p-6 text-foreground">
      <header className="mb-6">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          AI Learning Companion
        </p>
        <h1 className="mt-1 text-xl font-semibold">Espace de capture</h1>
      </header>

      <div className="rounded-xl border bg-card p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <span
            className={
              'inline-block size-2.5 rounded-full ' +
              (active ? 'animate-pulse bg-red-500' : 'bg-muted-foreground/40')
            }
          />
          <span className="text-sm font-medium">
            {active ? 'Capture en cours' : 'Aucune capture active'}
          </span>
        </div>

        {active ? (
          <>
            <p className="mt-4 truncate text-sm text-muted-foreground">
              {tabTitle || (tabId ? `Onglet #${tabId}` : 'Onglet source')}
            </p>
            <p className="mt-2 font-mono text-3xl font-semibold tabular-nums">
              {formatDuration(elapsed)}
            </p>
            <Button
              className="mt-5 w-full"
              variant="destructive"
              disabled={busy}
              onClick={stopCapture}
            >
              {busy ? 'Arrêt…' : 'Arrêter la capture'}
            </Button>
          </>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">
            Ouvrez le popup de l’extension pour démarrer une capture.
          </p>
        )}

        {error ? (
          <p className="mt-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </div>

      {import.meta.env.PROD ? (
        <Button className="mt-3 w-full" variant="outline" onClick={openTranscript}>
          Ouvrir la transcription
        </Button>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground">
          Page transcription disponible dans le build de production.
        </p>
      )}

      <p className="mt-4 text-xs text-muted-foreground">
        Raccourci d’arrêt : Alt+Shift+S
      </p>
    </div>
  )
}
