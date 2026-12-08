// src/background/index.ts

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
  await chrome.storage.session.set({
    captureActive: active,
    capturingTabId: active ? tabId : null,
  });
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
    return { success: true };
  } catch (error) {
    await setCaptureState(false, null);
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
    await setCaptureState(false, null);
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
    setCaptureState(false, null);
    return;
  }
});

// 5. Si l'onglet capturé est fermé, on réinitialise l'état
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const { capturingTabId } = await chrome.storage.session.get('capturingTabId');
  if (tabId === capturingTabId) {
    await stopOffscreenQuietly();
    await setCaptureState(false, null);
  }
});
