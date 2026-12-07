// src/background/index.ts

// 1. Créer l'offscreen document
async function setupOffscreenDocument() {
  const existingContexts = await chrome.runtime.getContexts({});
  const offscreenUrl = chrome.runtime.getURL('offscreen.html');
  const offscreenContext = existingContexts.find(c => c.contextType === 'OFFSCREEN_DOCUMENT' && c.documentUrl === offscreenUrl);

  if (!offscreenContext) {
    await chrome.offscreen.createDocument({
      url: offscreenUrl,
      reasons: [chrome.offscreen.Reason.USER_MEDIA],
      justification: 'Capture audio pour transcription',
    });
  }
}

// 2. Écouter les messages du popup
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.action === 'startCapture') {
    (async () => {
      try {
        await setupOffscreenDocument();
        
        // Obtenir un streamId pour l'onglet actif
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab || !tab.id) throw new Error("Aucun onglet actif trouvé");

        const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
        
        // Envoyer le streamId à l'offscreen
        await chrome.runtime.sendMessage({
          target: 'offscreen',
          type: 'START_CAPTURE',
          data: { streamId }
        });
        
        sendResponse({ success: true });
      } catch (err: any) {
        console.error(err);
        sendResponse({ success: false, error: err.message });
      }
    })();
    return true; // Indique à Chrome que la réponse est asynchrone
  }

  if (message.action === 'stopCapture') {
    chrome.runtime.sendMessage({ target: 'offscreen', type: 'STOP_CAPTURE' });
    sendResponse({ success: true });
  }
});