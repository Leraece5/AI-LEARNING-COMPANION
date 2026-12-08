import { countSegments, saveAudioSegment } from '@/lib/segment-store'

const SEGMENT_DURATION_MS = 15_000
const PREFERRED_MIME_TYPE = 'audio/webm;codecs=opus'
const FALLBACK_MIME_TYPE = 'audio/webm'

let outputAudioContext: AudioContext | null = null
let mediaStream: MediaStream | null = null
let mediaRecorder: MediaRecorder | null = null
let sessionId: string | null = null
let segmentIndex = 0
let segmentStartedAt = 0
let writeQueue: Promise<void> = Promise.resolve()
let stopping: Promise<void> | null = null

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  console.log('[offscreen] message reçu :', message.type)
  if (message.target !== 'offscreen') return

  if (message.type === 'START_CAPTURE') {
    startCapture(message.data.streamId)
      .then(() => sendResponse({ success: true, sessionId }))
      .catch((error: unknown) =>
        sendResponse({
          success: false,
          error: error instanceof Error ? error.message : String(error)
        })
      );
    return true;
  }

  if (message.type === 'STOP_CAPTURE') {
    stopCapture()
      .then(() => sendResponse({ success: true }))
      .catch((error: unknown) =>
        sendResponse({
          success: false,
          error: error instanceof Error ? error.message : String(error)
        })
      );
    return true;
  }
});

async function startCapture(streamId: string) {
  // Idempotent : repartir d'un état propre avant toute nouvelle capture
  await stopCapture()

  try {
    // 1. Obtenir le flux audio de l'onglet
    // Le son d'onglet doit rester brut : on désactive les traitements voix
    // (annulation d'écho, réduction de bruit, gain auto, filtre passe-haut)
    // qui étouffent le son. On reste dans le bloc `mandatory` : Chrome refuse
    // de mélanger ancienne syntaxe (mandatory) et contraintes standard.
    mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        mandatory: {
          chromeMediaSource: 'tab',
          chromeMediaSourceId: streamId,
          googEchoCancellation: false,
          googAutoGainControl: false,
          googNoiseSuppression: false,
          googHighpassFilter: false
        }
      },
      video: false
    } as any);

    // 2. MAINtenir le son pour l'utilisateur (éviter le mute de tabCapture)
    // latencyHint 'playback' : évite les craquements d'une lecture continue
    outputAudioContext = new AudioContext({ latencyHint: 'playback' });
    if (outputAudioContext.state === 'suspended') {
      await outputAudioContext.resume();
    }

    const source = outputAudioContext.createMediaStreamSource(mediaStream);
    source.connect(outputAudioContext.destination);

    const track = mediaStream.getAudioTracks()[0];
    const settings = track?.getSettings();
    // Diagnostic qualité audio : révèle le traitement appliqué par Chrome
    // (echoCancellation / noiseSuppression / autoGainControl), les canaux et
    // les taux d'échantillonnage du flux, du contexte et de la sortie.
    console.log('[offscreen] capture active :', {
      contextState: outputAudioContext.state,
      trackSettings: settings,
      trackConstraints: track?.getConstraints(),
      contextSampleRate: outputAudioContext.sampleRate,
      contextChannels: outputAudioContext.destination.channelCount,
      baseLatency: outputAudioContext.baseLatency,
      outputLatency: outputAudioContext.outputLatency
    });

    sessionId = crypto.randomUUID();
    segmentIndex = 0;
    segmentStartedAt = Date.now();
    startRecorder();

    track?.addEventListener('ended', () => {
      console.log('[offscreen] piste audio terminée');
      void handleTrackEnded();
    });

    console.log('[offscreen] Capture démarrée et son préservé !', {
      sessionId,
      mimeType: mediaRecorder?.mimeType,
      segmentDurationMs: SEGMENT_DURATION_MS
    });
  } catch (error) {
    console.error('[offscreen] Erreur de capture :', error);
    await stopCapture();
    throw error;
  }
}

function startRecorder() {
  if (!mediaStream) return;

  const mimeType = MediaRecorder.isTypeSupported(PREFERRED_MIME_TYPE)
    ? PREFERRED_MIME_TYPE
    : FALLBACK_MIME_TYPE;

  mediaRecorder = new MediaRecorder(mediaStream, { mimeType });

  mediaRecorder.addEventListener('dataavailable', event => {
    if (event.data.size > 0) {
      handleSegment(event.data);
    }
  });

  mediaRecorder.addEventListener('error', event => {
    const error = (event as Event & { error?: DOMException }).error;
    console.error('[offscreen] MediaRecorder erreur :', error ?? event);
  });

  mediaRecorder.start(SEGMENT_DURATION_MS);

  console.log('[offscreen] MediaRecorder démarré :', {
    mimeType: mediaRecorder.mimeType,
    timesliceMs: SEGMENT_DURATION_MS
  });
}

function handleSegment(blob: Blob) {
  if (!sessionId) return;

  const now = Date.now();
  const durationMs = now - segmentStartedAt;
  const index = segmentIndex++;
  const capturedAt = now - durationMs;
  segmentStartedAt = now;

  console.log(`[offscreen] segment #${index} reçu :`, {
    sizeBytes: blob.size,
    durationMs,
    mimeType: blob.type,
    sessionId
  });

  writeQueue = writeQueue
    .then(() =>
      saveAudioSegment({
        sessionId: sessionId as string,
        index,
        capturedAt,
        durationMs,
        mimeType: blob.type || mediaRecorder?.mimeType || FALLBACK_MIME_TYPE,
        size: blob.size,
        blob
      })
    )
    .then(() => {
      console.log(`[offscreen] segment #${index} sauvegardé (IndexedDB)`);
    })
    .catch(error => {
      console.error(`[offscreen] échec sauvegarde segment #${index} :`, error);
    });
}

async function handleTrackEnded() {
  await stopCapture();

  if (sessionId) {
    try {
      const total = await countSegments(sessionId);
      console.log('[offscreen] segments persistés pour la session', sessionId, ':', total);
    } catch (error) {
      console.error('[offscreen] comptage des segments impossible :', error);
    }
  }

  chrome.runtime
    .sendMessage({ target: 'background', action: 'captureEnded' })
    .catch(() => {});
}

function stopCapture(): Promise<void> {
  if (stopping) return stopping;
  stopping = doStopCapture().finally(() => {
    stopping = null;
  });
  return stopping;
}

async function doStopCapture() {
  const recorder = mediaRecorder;

  if (recorder && recorder.state !== 'inactive') {
    await new Promise<void>(resolve => {
      recorder.addEventListener('stop', () => resolve(), { once: true });
      try {
        recorder.stop();
      } catch {
        resolve();
      }
    });
  }
  mediaRecorder = null;

  // Attend que tous les segments en cours d'écriture soient persistés
  await writeQueue;

  if (mediaStream) {
    mediaStream.getTracks().forEach(track => track.stop());
    mediaStream = null;
  }
  if (outputAudioContext) {
    await outputAudioContext.close().catch(() => {});
    outputAudioContext = null;
  }

  console.log('[offscreen] Capture arrêtée.', {
    sessionId,
    segmentsProduced: segmentIndex
  });
}
