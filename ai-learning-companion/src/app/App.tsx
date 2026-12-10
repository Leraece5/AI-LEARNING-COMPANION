import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BrainCircuit,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  FileDown,
  FileText,
  Info,
  Languages,
  Loader2,
  Moon,
  Search,
  Sun,
  Trash2,
  X,
} from 'lucide-react'
import { toLanguageCode } from '@/core/domain/language'
import type {
  BilingualSegment,
  BilingualTranscript,
} from '@/core/domain/transcript'
import {
  buildExportFileName,
  formatTimestamp,
  toDocxBlob,
  toPdfBlob,
  toPlainText,
  type TranscriptExportInput,
} from '@/core/export/transcript-export'
import { transcribeSession } from '@/core/services/transcription'
import { translateSession } from '@/core/services/translate-session'
import {
  countSegments,
  deleteSegmentsBySession,
  getSegmentsBySession,
} from '@/lib/segment-store'
import { getLatestSession, getSession } from '@/lib/session-store'
import type { SessionRecord } from '@/lib/session-store'
import { chromeTranscriptStore } from '@/platform/chrome/transcript-store'
import { backendTranscriptionGateway } from '@/platform/web/backend-transcription-gateway'
import { backendTranslationGateway } from '@/platform/web/backend-translation-gateway'
import { copyTextToClipboard } from '@/platform/web/clipboard'
import { downloadBlob } from '@/platform/web/download'
import { DEMO_TRANSCRIPT } from '@/app/demo-transcript'

type Theme = 'light' | 'dark'

type ViewState =
  | { status: 'loading' }
  | { status: 'ready'; transcript: BilingualTranscript; isDemo: boolean }
  | { status: 'empty'; session: SessionRecord | null }
  | { status: 'transcribing'; session: SessionRecord }
  | {
      status: 'transcription-error'
      message: string
      session: SessionRecord | null
    }
  | { status: 'error'; message: string }

interface ToastState {
  message: string
  tone: 'success' | 'error'
}

type ExportMode = 'original' | 'bilingual'

const EMPTY_SEGMENTS: BilingualSegment[] = []

const MAX_AUDIO_MB = 24
const MAX_AUDIO_BYTES = MAX_AUDIO_MB * 1024 * 1024

function formatDurationLabel(ms: number): string {
  const totalMinutes = Math.max(0, Math.round(ms / 60000))
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return hours > 0
    ? `${hours} h ${String(minutes).padStart(2, '0')}`
    : `${minutes} min`
}

function sourceLabel(sourceUrl: string): string {
  try {
    const host = new URL(sourceUrl).hostname.replace(/^www\./, '')
    if (host.includes('youtube')) return 'YouTube'
    if (host.includes('udemy')) return 'Udemy'
    if (host.includes('coursera')) return 'Coursera'
    return host
  } catch {
    return 'Source'
  }
}

function highlight(text: string, query: string): ReactNode {
  if (!query) return text
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'))
  const lower = query.toLowerCase()
  return parts.map((part, index) =>
    part.toLowerCase() === lower ? <mark key={index}>{part}</mark> : part
  )
}

function Sidebar() {
  return (
    <aside className="sidebar" aria-label="Barre latérale">
      <div className="brand">
        <span className="brand-mark">
          <BrainCircuit className="od-icon" size={22} />
        </span>
        <div className="brand-text">
          <span className="brand-name">AI Learning Companion</span>
          <span className="brand-tag">Transcription bilingue</span>
        </div>
      </div>

      <nav className="nav" aria-label="Navigation principale">
        <span className="nav-label">Navigation</span>
        <a
          className="nav-item is-active"
          href="#/transcription"
          aria-current="page"
        >
          <FileText className="od-icon" size={18} />
          <span>Transcription</span>
        </a>
      </nav>

      <div className="sidebar-foot">
        <span>Capture locale · export client</span>
      </div>
    </aside>
  )
}

interface TopbarProps {
  theme: Theme
  isDemo: boolean
  onToggleTheme: () => void
}

function Topbar({ theme, isDemo, onToggleTheme }: TopbarProps) {
  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="topbar-copy">
          <span className="topbar-title">Transcription &amp; Traduction</span>
          <span className="topbar-sub">Lecture synchronisée bilingue</span>
        </div>
      </div>

      <div className="topbar-actions">
        {isDemo ? (
          <span className="badge badge-warning">
            <AlertTriangle className="od-icon" size={13} />
            Aperçu de démonstration
          </span>
        ) : null}
        <button
          className="icon-btn"
          type="button"
          onClick={onToggleTheme}
          aria-label={
            theme === 'dark'
              ? 'Activer le thème clair'
              : 'Activer le thème sombre'
          }
        >
          {theme === 'dark' ? (
            <Sun className="od-icon" size={18} />
          ) : (
            <Moon className="od-icon" size={18} />
          )}
        </button>
      </div>
    </header>
  )
}

function closeCurrentTab(): void {
  chrome.tabs.getCurrent(tab => {
    if (tab?.id !== undefined) {
      void chrome.tabs.remove(tab.id)
    } else {
      window.close()
    }
  })
}

export default function App() {
  const [view, setView] = useState<ViewState>({ status: 'loading' })
  const [theme, setTheme] = useState<Theme>(() =>
    localStorage.getItem('od-theme') === 'dark' ? 'dark' : 'light'
  )
  const [search, setSearch] = useState('')
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [exportMode, setExportMode] = useState<ExportMode>('original')
  const [translationVisible, setTranslationVisible] = useState(false)
  const [translationLoading, setTranslationLoading] = useState(false)
  const [translationError, setTranslationError] = useState<string | null>(null)
  const [keepAudio, setKeepAudio] = useState(
    () => localStorage.getItem('od-keep-audio') === 'true'
  )
  const [audioSegmentCount, setAudioSegmentCount] = useState<number | null>(null)
  const [toast, setToast] = useState<ToastState | null>(null)
  const toastTimer = useRef<number | null>(null)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('od-theme', theme)
  }, [theme])

  useEffect(() => {
    localStorage.setItem('od-keep-audio', keepAudio ? 'true' : 'false')
  }, [keepAudio])

  useEffect(() => {
    return () => {
      if (toastTimer.current !== null) {
        window.clearTimeout(toastTimer.current)
      }
    }
  }, [])

  useEffect(() => {
    if (!exportOpen) return
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      if (!target?.closest('[data-export-root]')) {
        setExportOpen(false)
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [exportOpen])

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      try {
        const stored = await chrome.storage.session.get('currentSessionId')
        const sessionId =
          typeof stored.currentSessionId === 'string'
            ? stored.currentSessionId
            : null

        // Session courante connue : on ne montre que sa transcription. Sans
        // session courante (après l'arrêt), on affiche la dernière disponible.
        const transcript: BilingualTranscript | null = sessionId
          ? await chromeTranscriptStore.getBySession(sessionId)
          : await chromeTranscriptStore.getLatest()
        if (cancelled) return

        if (transcript) {
          setView({ status: 'ready', transcript, isDemo: false })
          return
        }

        const session = sessionId
          ? await getSession(sessionId)
          : await getLatestSession()
        if (cancelled) return

        if (session) {
          setView({ status: 'empty', session })
        } else {
          setView({
            status: 'ready',
            transcript: DEMO_TRANSCRIPT,
            isDemo: true,
          })
        }
      } catch (error) {
        if (cancelled) return
        setView({
          status: 'error',
          message:
            error instanceof Error
              ? error.message
              : 'Erreur de lecture des données locales.',
        })
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [])

  const showToast = (message: string, tone: ToastState['tone'] = 'success') => {
    if (toastTimer.current !== null) {
      window.clearTimeout(toastTimer.current)
    }
    setToast({ message, tone })
    toastTimer.current = window.setTimeout(() => setToast(null), 2600)
  }

  const transcriptData =
    view.status === 'ready' ? view.transcript : null
  const isDemo = view.status === 'ready' ? view.isDemo : false
  const transcriptSessionId = transcriptData?.sessionId ?? null

  useEffect(() => {
    if (!transcriptSessionId || isDemo) {
      setAudioSegmentCount(null)
      return
    }
    let cancelled = false
    void countSegments(transcriptSessionId)
      .then(count => {
        if (!cancelled) setAudioSegmentCount(count)
      })
      .catch(() => {
        if (!cancelled) setAudioSegmentCount(null)
      })
    return () => {
      cancelled = true
    }
  }, [transcriptSessionId, isDemo])

  const segments = transcriptData?.segments ?? EMPTY_SEGMENTS
  const query = search.trim()
  const lowerQuery = query.toLowerCase()

  const filteredSegments = useMemo(() => {
    if (!lowerQuery) return segments
    return segments.filter(
      segment =>
        segment.original.toLowerCase().includes(lowerQuery) ||
        (translationVisible &&
          (segment.translation?.toLowerCase().includes(lowerQuery) ?? false))
    )
  }, [segments, lowerQuery, translationVisible])

  const meta = useMemo(() => {
    if (!transcriptData) return null
    const lastSegment =
      transcriptData.segments[transcriptData.segments.length - 1]
    return {
      source: sourceLabel(transcriptData.sourceUrl),
      date: new Date(transcriptData.createdAt).toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
      duration: formatDurationLabel(lastSegment?.endMs ?? 0),
      originalCode: toLanguageCode(transcriptData.originalLanguage),
      targetCode: toLanguageCode(transcriptData.targetLanguage),
    }
  }, [transcriptData])

  const hasTranslation = segments.some(segment =>
    Boolean(segment.translation)
  )

  const audioStatusText =
    audioSegmentCount === null
      ? 'Audio local : vérification…'
      : audioSegmentCount === 0
        ? 'Audio local : supprimé après transcription.'
        : `Audio local : ${audioSegmentCount} segment${
            audioSegmentCount > 1 ? 's' : ''
          } conservé${audioSegmentCount > 1 ? 's' : ''}.`

  useEffect(() => {
    if (!hasTranslation && exportMode === 'bilingual') {
      setExportMode('original')
    }
  }, [hasTranslation, exportMode])

  const buildExportInput = (
    includeTranslation: boolean
  ): TranscriptExportInput | null =>
    transcriptData
      ? {
          title: transcriptData.title,
          createdAt: transcriptData.createdAt,
          sourceUrl: transcriptData.sourceUrl,
          originalLanguage: transcriptData.originalLanguage,
          targetLanguage: transcriptData.targetLanguage,
          includeTranslation: includeTranslation && hasTranslation,
          segments: transcriptData.segments,
        }
      : null

  const handleCopyAll = async (includeTranslation: boolean) => {
    const input = buildExportInput(includeTranslation)
    if (!input) {
      showToast('Aucune transcription à copier.', 'error')
      return
    }
    try {
      await copyTextToClipboard(toPlainText(input))
      showToast(
        input.includeTranslation
          ? 'Texte bilingue copié.'
          : 'Texte original copié.'
      )
    } catch {
      showToast('Copie impossible. Réessayez.', 'error')
    }
  }

  const handleCopySegment = async (text: string) => {
    try {
      await copyTextToClipboard(text)
      showToast('Segment copié.')
    } catch {
      showToast('Copie impossible. Réessayez.', 'error')
    }
  }

  const handleExport = async (
    format: 'txt' | 'pdf' | 'docx',
    includeTranslation: boolean
  ) => {
    const input = buildExportInput(includeTranslation)
    if (!input) {
      showToast('Aucune transcription à exporter.', 'error')
      return
    }
    setExportOpen(false)
    try {
      const suffix = input.includeTranslation ? 'bilingue' : undefined
      if (format === 'txt') {
        downloadBlob(
          new Blob([toPlainText(input)], {
            type: 'text/plain;charset=utf-8',
          }),
          buildExportFileName(input.title, 'txt', suffix)
        )
      } else if (format === 'pdf') {
        downloadBlob(
          toPdfBlob(input),
          buildExportFileName(input.title, 'pdf', suffix)
        )
      } else {
        downloadBlob(
          await toDocxBlob(input),
          buildExportFileName(input.title, 'docx', suffix)
        )
      }
      showToast('Export prêt.')
    } catch {
      showToast('Export impossible. Réessayez.', 'error')
    }
  }

  const showDemo = () => {
    setSearch('')
    setActiveIndex(null)
    setTranslationVisible(false)
    setTranslationError(null)
    setTranslationLoading(false)
    setExportMode('original')
    setView({
      status: 'ready',
      transcript: DEMO_TRANSCRIPT,
      isDemo: true,
    })
  }

  const handleDeleteAudio = async (sessionId: string) => {
    try {
      const deleted = await deleteSegmentsBySession(sessionId)
      setAudioSegmentCount(0)
      showToast(
        deleted > 0
          ? 'Audio local supprimé. La transcription est conservée.'
          : 'Aucun audio local à supprimer.'
      )
    } catch {
      showToast('Suppression impossible. Réessayez.', 'error')
    }
  }

  const handleTranslate = async () => {
    if (!transcriptData) return
    if (hasTranslation) {
      setTranslationVisible(true)
      setTranslationError(null)
      return
    }
    if (transcriptData.sessionId === 'demo') {
      setTranslationVisible(true)
      return
    }

    setTranslationLoading(true)
    setTranslationError(null)
    try {
      const outcome = await translateSession(
        transcriptData.sessionId,
        transcriptData.targetLanguage,
        {
          gateway: backendTranslationGateway,
          store: chromeTranscriptStore,
        }
      )

      if (outcome.status === 'error') {
        setTranslationError(outcome.message)
        showToast(outcome.message, 'error')
        return
      }

      setView({
        status: 'ready',
        transcript: outcome.transcript,
        isDemo: false,
      })
      setTranslationVisible(true)
      showToast('Traduction terminée.')
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Traduction impossible. Réessayez.'
      setTranslationError(message)
      showToast(message, 'error')
    } finally {
      setTranslationLoading(false)
    }
  }

  const startTranscription = async (session: SessionRecord) => {
    setSearch('')
    setActiveIndex(null)
    setTranslationVisible(false)
    setTranslationError(null)
    setTranslationLoading(false)
    setExportMode('original')
    setView({ status: 'transcribing', session })

    try {
      const audioSegments = await getSegmentsBySession(session.id)
      if (audioSegments.length === 0) {
        setView({
          status: 'transcription-error',
          message:
            'Aucun audio local pour cette session. Relancez la capture avant de transcrire.',
          session,
        })
        return
      }

      const totalBytes = audioSegments.reduce(
        (sum, segment) => sum + segment.size,
        0
      )
      if (totalBytes > MAX_AUDIO_BYTES) {
        setView({
          status: 'transcription-error',
          message: `Audio trop volumineux (${Math.ceil(
            totalBytes / 1024 / 1024
          )} Mo). Maximum ${MAX_AUDIO_MB} Mo par session pour l’instant. La découpe progressive arrive en P0.5b.`,
          session,
        })
        return
      }

      const audio = new Blob(
        audioSegments.map(segment => segment.blob),
        { type: 'audio/webm' }
      )

      const outcome = await transcribeSession(
        {
          session: {
            sessionId: session.id,
            title: session.title,
            sourceUrl: session.url,
            startedAt: session.startedAt,
            endedAt: session.endedAt,
          },
          audio,
          targetLanguage: 'Français',
        },
        {
          gateway: backendTranscriptionGateway,
          store: chromeTranscriptStore,
        }
      )

      if (outcome.status === 'error') {
        setView({
          status: 'transcription-error',
          message: outcome.message,
          session,
        })
        return
      }

      setView({
        status: 'ready',
        transcript: outcome.transcript,
        isDemo: false,
      })

      if (keepAudio) {
        setAudioSegmentCount(audioSegments.length)
        showToast('Transcription terminée. Audio local conservé.')
      } else {
        try {
          const deleted = await deleteSegmentsBySession(session.id)
          setAudioSegmentCount(0)
          showToast(
            deleted > 0
              ? 'Transcription terminée. Audio local supprimé.'
              : 'Transcription terminée.'
          )
        } catch {
          setAudioSegmentCount(audioSegments.length)
          showToast(
            'Transcription terminée, mais la suppression de l’audio a échoué. Vous pouvez réessayer manuellement.',
            'error'
          )
        }
      }
    } catch (error) {
      setView({
        status: 'transcription-error',
        message:
          error instanceof Error
            ? error.message
            : 'Transcription impossible. Réessayez.',
        session,
      })
    }
  }

  const renderPage = () => {
    if (view.status === 'loading') {
      return (
        <main className="page page--wide page-fade">
          <div className="empty">
            <span className="empty-icon">
              <Loader2 className="od-icon app-spinner" size={28} />
            </span>
            <h2 className="empty-title">Chargement de la transcription…</h2>
            <p className="empty-text">Lecture des sessions locales.</p>
          </div>
        </main>
      )
    }

    if (view.status === 'transcribing') {
      return (
        <main className="page page--wide page-fade">
          <div className="empty">
            <span className="empty-icon">
              <Loader2 className="od-icon app-spinner" size={28} />
            </span>
            <h2 className="empty-title">Transcription en cours…</h2>
            <p className="empty-text">
              La session « {view.session.title} » est envoyée à Groq Whisper.
              Cela peut prendre une minute selon la durée de la formation.
            </p>
            <p className="empty-text">
              Gardez cet onglet ouvert jusqu’à la fin du traitement.
            </p>
          </div>
        </main>
      )
    }

    if (view.status === 'transcription-error') {
      return (
        <main className="page page--wide page-fade">
          <div className="empty">
            <span className="empty-icon">
              <AlertCircle className="od-icon" size={28} />
            </span>
            <h2 className="empty-title">Transcription impossible</h2>
            <p className="empty-text">{view.message}</p>
            <div className="empty-actions">
              {view.session ? (
                <button
                  className="btn btn-primary"
                  type="button"
                  onClick={() => void startTranscription(view.session!)}
                >
                  <FileText className="od-icon" size={16} />
                  Réessayer
                </button>
              ) : null}
              <button
                className="btn btn-secondary"
                type="button"
                onClick={showDemo}
              >
                <FileText className="od-icon" size={16} />
                Afficher l’aperçu de démonstration
              </button>
            </div>
          </div>
        </main>
      )
    }

    if (view.status === 'error') {
      return (
        <main className="page page--wide page-fade">
          <div className="empty">
            <span className="empty-icon">
              <AlertCircle className="od-icon" size={28} />
            </span>
            <h2 className="empty-title">Transcription indisponible</h2>
            <p className="empty-text">{view.message}</p>
            <button
              className="btn btn-primary"
              type="button"
              onClick={showDemo}
            >
              <FileText className="od-icon" size={16} />
              Afficher l’aperçu de démonstration
            </button>
          </div>
        </main>
      )
    }

    if (view.status === 'empty') {
      return (
        <main className="page page--wide page-fade">
          <div className="empty">
            <span className="empty-icon">
              <FileText className="od-icon" size={28} />
            </span>
            <h2 className="empty-title">Aucune transcription disponible</h2>
            <p className="empty-text">
              {view.session?.title
                ? `La session « ${view.session.title} » est enregistrée. Lancez la transcription pour obtenir le texte.`
                : 'Aucune session transcrite pour le moment.'}{' '}
              L’audio sera supprimé automatiquement après la transcription,
              sauf si vous cochez « Conserver l’audio ».
            </p>
            <label className="keep-audio-option">
              <input
                type="checkbox"
                checked={keepAudio}
                onChange={event => setKeepAudio(event.target.checked)}
              />
              <span>Conserver l’audio après la transcription</span>
            </label>
            <div className="empty-actions">
              {view.session ? (
                <button
                  className="btn btn-primary"
                  type="button"
                  onClick={() => void startTranscription(view.session!)}
                >
                  <FileText className="od-icon" size={16} />
                  Transcrire cette session
                </button>
              ) : null}
              <button
                className={
                  view.session
                    ? 'btn btn-secondary'
                    : 'btn btn-primary'
                }
                type="button"
                onClick={showDemo}
              >
                <FileText className="od-icon" size={16} />
                Afficher l’aperçu de démonstration
              </button>
            </div>
          </div>
        </main>
      )
    }

    const { transcript } = view

    return (
      <main className="page page--wide page-fade">
        <div className="page-head">
          <div className="transcript-title-row">
            <button
              className="back-btn"
              type="button"
              onClick={closeCurrentTab}
              aria-label="Fermer la transcription"
            >
              <ArrowLeft className="od-icon" size={18} />
            </button>
            <div>
              <h1
                className="page-title"
                style={{ fontSize: 'clamp(21px, 2.2vw, 26px)' }}
              >
                {transcript.title}
              </h1>
              <p className="page-sub">
                {meta?.source} · {meta?.date} · {meta?.duration} ·{' '}
                {meta?.originalCode} → {meta?.targetCode}
              </p>
            </div>
          </div>

          <div className="head-actions">
            <span
              className={
                isDemo
                  ? 'badge badge-warning'
                  : 'badge badge-success badge-dot'
              }
            >
              {isDemo ? (
                <>
                  <AlertTriangle className="od-icon" size={13} />
                  Aperçu de démonstration
                </>
              ) : (
                'Transcription terminée'
              )}
            </span>
            {!isDemo ? (
              <button
                className="btn btn-ghost btn-sm"
                type="button"
                onClick={() => void handleDeleteAudio(transcript.sessionId)}
              >
                <Trash2 className="od-icon" size={16} />
                Supprimer l’audio local
              </button>
            ) : null}
            <button
              className="btn btn-secondary btn-sm"
              type="button"
              onClick={() =>
                void handleCopyAll(hasTranslation && translationVisible)
              }
              disabled={!transcriptData}
            >
              <Copy className="od-icon" size={16} />
              Copier tout
            </button>
            <div style={{ position: 'relative' }} data-export-root>
              <button
                className="btn btn-primary btn-sm"
                type="button"
                onClick={() => setExportOpen(value => !value)}
                aria-haspopup="menu"
                aria-expanded={exportOpen}
              >
                <Download className="od-icon" size={16} />
                Exporter
                <ChevronDown className="od-icon" size={14} />
              </button>
              {exportOpen ? (
                <div className="menu export-menu" role="menu">
                  <div className="menu-label">Contenu à exporter</div>
                  <div className="export-mode" role="group" aria-label="Contenu">
                    <button
                      className={
                        exportMode === 'original'
                          ? 'export-mode-btn is-active'
                          : 'export-mode-btn'
                      }
                      type="button"
                      aria-pressed={exportMode === 'original'}
                      onClick={() => setExportMode('original')}
                    >
                      Original
                    </button>
                    <button
                      className={
                        exportMode === 'bilingual'
                          ? 'export-mode-btn is-active'
                          : 'export-mode-btn'
                      }
                      type="button"
                      aria-pressed={exportMode === 'bilingual'}
                      disabled={!hasTranslation}
                      onClick={() => setExportMode('bilingual')}
                    >
                      Bilingue
                    </button>
                  </div>
                  <div className="menu-sep" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExportOpen(false)
                      void handleCopyAll(exportMode === 'bilingual')
                    }}
                  >
                    <Copy className="od-icon" size={16} />
                    Copier le texte
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() =>
                      void handleExport('pdf', exportMode === 'bilingual')
                    }
                  >
                    <FileDown className="od-icon" size={16} />
                    Télécharger en PDF
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() =>
                      void handleExport('docx', exportMode === 'bilingual')
                    }
                  >
                    <FileText className="od-icon" size={16} />
                    Télécharger en Word (.docx)
                  </button>
                  <div className="menu-sep" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() =>
                      void handleExport('txt', exportMode === 'bilingual')
                    }
                  >
                    <FileText className="od-icon" size={16} />
                    Texte (.txt)
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>

        <div
          className={
            translationVisible
              ? 'transcript-shell'
              : 'transcript-shell transcript-shell--original'
          }
        >
          <div className="transcript-toolbar">
            <div className="search">
              <Search className="od-icon" size={17} />
              <input
                id="trSearch"
                className="input"
                type="search"
                placeholder="Rechercher dans la transcription."
                value={search}
                onChange={event => setSearch(event.target.value)}
                aria-label="Rechercher dans la transcription"
              />
              {search ? (
                <button
                  className="search-clear"
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Effacer la recherche"
                >
                  <X className="od-icon" size={16} />
                </button>
              ) : null}
            </div>
            <span className="result-count" style={{ margin: 0 }}>
              {query
                ? `${filteredSegments.length} segment${
                    filteredSegments.length > 1 ? 's' : ''
                  } trouvé${filteredSegments.length > 1 ? 's' : ''}`
                : ''}
            </span>
            <span className="badge badge-neutral" style={{ marginLeft: 'auto' }}>
              <Languages className="od-icon" size={13} />
              {translationVisible
                ? `${meta?.originalCode} → ${meta?.targetCode}`
                : meta?.originalCode}
            </span>
          </div>

          {!translationVisible ? (
            <div className="transcript-original-layout">
              <div className="transcript-original-pane">
                <div className="transcript-head transcript-head--single">
                  <div className="transcript-col-head">
                    <span className="lang-flag">{meta?.originalCode}</span>
                    Texte original · {transcript.originalLanguage}
                  </div>
                </div>

                <div className="transcript-body">
                  {filteredSegments.length === 0 ? (
                    <div className="empty" style={{ margin: 24 }}>
                      <span className="empty-icon">
                        <Search className="od-icon" size={28} />
                      </span>
                      <h2 className="empty-title">Aucun segment trouvé</h2>
                      <p className="empty-text">Essayez un autre mot-clé.</p>
                    </div>
                  ) : (
                    filteredSegments.map(segment => (
                      <div
                        className="seg-row seg-row--single"
                        key={segment.index}
                      >
                        <div
                          className={
                            activeIndex === segment.index
                              ? 'seg is-active'
                              : 'seg'
                          }
                        >
                          <button
                            className="ts"
                            type="button"
                            onClick={() => setActiveIndex(segment.index)}
                            aria-label={`Aller à ${formatTimestamp(
                              segment.startMs
                            )}`}
                          >
                            {formatTimestamp(segment.startMs)}
                          </button>
                          <p className="seg-text">
                            {highlight(segment.original, query)}
                          </p>
                          <button
                            className="seg-copy"
                            type="button"
                            onClick={() =>
                              void handleCopySegment(segment.original)
                            }
                            aria-label={`Copier le segment ${formatTimestamp(
                              segment.startMs
                            )}`}
                          >
                            <Copy className="od-icon" size={15} />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <aside className="translation-cta">
                <span className="translation-cta-icon">
                  <Languages className="od-icon" size={26} />
                </span>
                <h2 className="translation-cta-title">
                  Traduction en français
                </h2>
                <p className="translation-cta-text">
                  {hasTranslation
                    ? 'La traduction est prête. Affichez-la quand vous le souhaitez.'
                    : 'La traduction sera générée uniquement quand vous cliquerez. Aucun appel automatique.'}
                </p>
                {translationError ? (
                  <p className="translation-cta-error" role="alert">
                    <AlertCircle className="od-icon" size={15} />
                    {translationError}
                  </p>
                ) : null}
                <button
                  className="btn btn-primary"
                  type="button"
                  onClick={() => void handleTranslate()}
                  disabled={translationLoading}
                >
                  {translationLoading ? (
                    <Loader2 className="od-icon app-spinner" size={16} />
                  ) : (
                    <Languages className="od-icon" size={16} />
                  )}
                  {translationLoading
                    ? 'Traduction en cours…'
                    : hasTranslation
                      ? 'Afficher la traduction'
                      : 'Traduire en français'}
                </button>
                <p className="translation-cta-hint">
                  Les timings restent visibles à l’écran et sont retirés des
                  exports.
                </p>
              </aside>
            </div>
          ) : (
            <>
              <div className="transcript-head">
                <div className="transcript-col-head">
                  <span className="lang-flag">{meta?.originalCode}</span>
                  Texte original · {transcript.originalLanguage}
                </div>
                <div className="transcript-col-head">
                  <span className="lang-flag">{meta?.targetCode}</span>
                  Traduction · {transcript.targetLanguage}
                </div>
              </div>

              <div className="transcript-body">
                {filteredSegments.length === 0 ? (
                  <div className="empty" style={{ margin: 24 }}>
                    <span className="empty-icon">
                      <Search className="od-icon" size={28} />
                    </span>
                    <h2 className="empty-title">Aucun segment trouvé</h2>
                    <p className="empty-text">Essayez un autre mot-clé.</p>
                  </div>
                ) : (
                  filteredSegments.map(segment => (
                    <div className="seg-row" key={segment.index}>
                      <div
                        className={
                          activeIndex === segment.index
                            ? 'seg is-active'
                            : 'seg'
                        }
                      >
                        <button
                          className="ts"
                          type="button"
                          onClick={() => setActiveIndex(segment.index)}
                          aria-label={`Aller à ${formatTimestamp(
                            segment.startMs
                          )}`}
                        >
                          {formatTimestamp(segment.startMs)}
                        </button>
                        <p className="seg-text">
                          {highlight(segment.original, query)}
                        </p>
                        <button
                          className="seg-copy"
                          type="button"
                          onClick={() =>
                            void handleCopySegment(segment.original)
                          }
                          aria-label={`Copier le segment ${formatTimestamp(
                            segment.startMs
                          )}`}
                        >
                          <Copy className="od-icon" size={15} />
                        </button>
                      </div>

                      <div
                        className={
                          activeIndex === segment.index
                            ? 'seg seg--translated is-active'
                            : 'seg seg--translated'
                        }
                      >
                        <button
                          className="ts"
                          type="button"
                          onClick={() => setActiveIndex(segment.index)}
                          aria-label={`Aller à ${formatTimestamp(
                            segment.startMs
                          )}`}
                        >
                          {formatTimestamp(segment.startMs)}
                        </button>
                        <p className="seg-text">
                          {segment.translation
                            ? highlight(segment.translation, query)
                            : '—'}
                        </p>
                        {segment.translation ? (
                          <button
                            className="seg-copy"
                            type="button"
                            onClick={() =>
                              void handleCopySegment(segment.translation ?? '')
                            }
                            aria-label={`Copier la traduction de ${formatTimestamp(
                              segment.startMs
                            )}`}
                          >
                            <Copy className="od-icon" size={15} />
                          </button>
                        ) : (
                          <span />
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          <div className="transcript-note">
            <Info className="od-icon" size={16} />
            <span>
              {isDemo
                ? 'Aperçu de démonstration : les données sont fictives. '
                : `Transcription réelle. ${audioStatusText} `}
              Lecture audio synchronisée : à venir (P0.5b). Copie et export
              disponibles.
            </span>
          </div>
        </div>
      </main>
    )
  }

  return (
    <div className="app">
      <Sidebar />
      <div className="main">
        <Topbar
          theme={theme}
          isDemo={isDemo}
          onToggleTheme={() =>
            setTheme(value => (value === 'dark' ? 'light' : 'dark'))
          }
        />
        {renderPage()}
      </div>

      <div className="toast-region" role="status" aria-live="polite">
        {toast ? (
          <div
            className={
              toast.tone === 'error' ? 'toast toast--error' : 'toast'
            }
          >
            {toast.tone === 'error' ? (
              <AlertCircle className="od-icon" size={16} />
            ) : (
              <CheckCircle2 className="od-icon" size={16} />
            )}
            <span>{toast.message}</span>
          </div>
        ) : null}
      </div>
    </div>
  )
}
