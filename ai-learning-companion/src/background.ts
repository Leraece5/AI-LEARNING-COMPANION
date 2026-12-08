// src/background/index.ts

import { countSegments } from '@/lib/segment-store'
import {
  createSession,
  finishSession,
  markRecordingSessionsInterrupted,
} from '@/lib/session-store'

let isBusy = false;

function delay(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// 1. Créer l'offscreen document
async function setupOffscreenDocument() {
  const existingContexts = await chrome.runtime.getContexts({});
  const offscreenUrl = chrome.runtime.getURL('offscreen.html');
  const offscreenContext = existingContexts.find(
    c => c.contextType === 'OFFSCREEN_DOCUMENT' && c.documentUrl === offscreenUrl
  );

  if (!offscreenContext) {
    await chrome.offscreen.createDocument({
      url: offscreenUrl,
      reasons: [
        chrome.offscreen.Reason.USER_MEDIA,
        chrome.offscreen.Reason.AUDIO_PLAYBACK,
      ],
      justification: 'Capturer et restituer le son de l’onglet pour la transcription',
    });
  }
}

// Envoi avec quelques tentatives (le document offscreen peut ne pas être prêt).
// En mode dev, le loader CRXJS recharge la page : le listener peut mettre
// plusieurs centaines de ms à s'enregistrer.
async function sendToOffscreen(
  message: Record<string, unknown>,
  attempts = 3,
  delayMs = 150
) {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await chrome.runtime.sendMessage(message);
    } catch (error) {
      lastError = error;
      await delay(delayMs);
    }
  }
  throw lastError;
}

async function stopOffscreenQuietly() {
  try {
    await sendToOffscreen({ target: 'offscreen', type: 'STOP_CAPTURE' });
  } catch {
    // offscreen absent ou déjà arrêté : sans conséquence
  }
}

async function setCaptureState(active: boolean, tabId: number | null) {
  const patch: Record<string, unknown> = {
    captureActive: active,
    capturingTabId: active ? tabId : null,
  };
  if (!active) {
    patch.captureStartedAt = null;
    patch.currentSessionId = null;
    patch.captureTabTitle = null;
    patch.captureTabUrl = null;
  }
  await chrome.storage.session.set(patch);
}

// Badge : pastille rouge clignotante. Les appels chrome.action répétés
// maintiennent aussi le service worker éveillé pendant la capture.
let badgeBlinkTimer: ReturnType<typeof setInterval> | null = null;
let badgeVisible = false;

async function paintBadge() {
  try {
    await chrome.action.setBadgeText({ text: badgeVisible ? '●' : '' });
    if (badgeVisible) {
      await chrome.action.setBadgeBackgroundColor({ color: '#E5535B' });
    }
  } catch {
    // action indisponible : sans conséquence sur la capture
  }
}

function startBadgeBlink() {
  if (badgeBlinkTimer !== null) return;
  badgeVisible = true;
  void paintBadge();
  badgeBlinkTimer = setInterval(() => {
    badgeVisible = !badgeVisible;
    void paintBadge();
  }, 800);
}

function stopBadgeBlink() {
  if (badgeBlinkTimer !== null) {
    clearInterval(badgeBlinkTimer);
    badgeBlinkTimer = null;
  }
  badgeVisible = false;
  void paintBadge();
}

// Finalise la session courante (statut + durée + nombre de segments).
async function finalizeCurrentSession() {
  const { currentSessionId } = (await chrome.storage.session.get(
    'currentSessionId'
  )) as { currentSessionId?: string };
  if (!currentSessionId) return;

  let segmentCount: number | null = null;
  try {
    segmentCount = await countSegments(currentSessionId);
  } catch (error) {
    console.error('[background] comptage des segments impossible :', error);
  }

  try {
    await finishSession(currentSessionId, Date.now(), segmentCount);
  } catch (error) {
    console.error('[background] finalisation de session impossible :', error);
  }
}

function isActiveStreamError(error: unknown) {
  return error instanceof Error && /active stream/i.test(error.message);
}

// 2. Démarrer la capture (idempotent : stoppe un flux existant si besoin)
async function handleStartCapture() {
  if (isBusy) return { success: false, error: 'Opération déjà en cours' };
  isBusy = true;

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) throw new Error('Aucun onglet actif trouvé');

    // Appelé au plus tôt pour rester dans la fenêtre du geste utilisateur
    let streamId: string;
    try {
      streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
    } catch (error) {
      if (!isActiveStreamError(error)) throw error;

      // Un flux traîne encore sur cet onglet : on l'arrête puis on réessaie
      await setupOffscreenDocument();
      await stopOffscreenQuietly();
      await delay(300);
      streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
    }

    await setupOffscreenDocument();

    const result = await sendToOffscreen(
      { target: 'offscreen', type: 'START_CAPTURE', data: { streamId } },
      20,
      250
    );

    if (result && result.success === false) {
      throw new Error(result.error || 'Échec du démarrage de la capture');
    }

    await setCaptureState(true, tab.id);

    const startedAt = Date.now();
    const sessionId: string | undefined = result?.sessionId;
    await chrome.storage.session.set({
      captureStartedAt: startedAt,
      currentSessionId: sessionId ?? null,
      captureTabTitle: tab.title ?? '',
      captureTabUrl: tab.url ?? '',
    });
    startBadgeBlink();

    if (sessionId) {
      try {
        await createSession({
          id: sessionId,
          tabId: tab.id,
          title: tab.title ?? 'Formation',
          url: tab.url ?? '',
          startedAt,
          endedAt: null,
          status: 'recording',
          segmentCount: null,
        });
      } catch (error) {
        console.error('[background] création de session impossible :', error);
      }
    }

    return { success: true };
  } catch (error) {
    await setCaptureState(false, null);
    stopBadgeBlink();
    const message = error instanceof Error ? error.message : String(error);
    console.error('[background] startCapture :', error);
    return { success: false, error: message };
  } finally {
    isBusy = false;
  }
}

// 3. Arrêter la capture
async function handleStopCapture() {
  if (isBusy) return { success: false, error: 'Opération déjà en cours' };
  isBusy = true;

  try {
    await stopOffscreenQuietly();
    await finalizeCurrentSession();
    await setCaptureState(false, null);
    stopBadgeBlink();
    return { success: true };
  } finally {
    isBusy = false;
  }
}

// 4. Écouter les messages du popup et de l'offscreen
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.action === 'startCapture') {
    handleStartCapture().then(sendResponse);
    return true; // réponse asynchrone
  }

  if (message.action === 'stopCapture') {
    handleStopCapture().then(sendResponse);
    return true;
  }

  if (message.action === 'captureEnded') {
    finalizeCurrentSession().finally(async () => {
      await setCaptureState(false, null);
      stopBadgeBlink();
    });
    return;
  }
});

// 5. Si l'onglet capturé est fermé, on réinitialise l'état
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const { capturingTabId } = await chrome.storage.session.get('capturingTabId');
  if (tabId === capturingTabId) {
    await stopOffscreenQuietly();
    await finalizeCurrentSession();
    await setCaptureState(false, null);
    stopBadgeBlink();
  }
});

// Arrêt global via le raccourci clavier (une seule routine d'arrêt).
chrome.commands.onCommand.addListener(command => {
  if (command === 'stop-capture') {
    void handleStopCapture();
  }
});

// Au réveil du service worker : restaurer le badge si une capture tourne.
async function initCaptureState() {
  try {
    const { captureActive } = await chrome.storage.session.get('captureActive');
    if (captureActive) {
      startBadgeBlink();
    } else {
      stopBadgeBlink();
    }
  } catch (error) {
    console.error('[background] initialisation impossible :', error);
  }
}

void initCaptureState();

// Au démarrage du navigateur (pas à chaque réveil du worker) : toute session
// restée « recording » a été coupée par une fermeture de Chrome.
chrome.runtime.onStartup.addListener(() => {
  void markRecordingSessionsInterrupted().catch(error => {
    console.error('[background] réconciliation des sessions impossible :', error);
  });
});
