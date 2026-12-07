// src/offscreen.ts
let outputAudioContext: AudioContext | null = null;
let mediaStream: MediaStream | null = null;

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  console.log('[offscreen] message reçu :', message.type);
  if (message.target !== 'offscreen') return;

  if (message.type === 'START_CAPTURE') {
    startCapture(message.data.streamId)
      .then(() => sendResponse({ success: true }))
      .catch((error: unknown) =>
        sendResponse({
          success: false,
          error: error instanceof Error ? error.message : String(error)
        })
      );
    return true;
  }

  if (message.type === 'STOP_CAPTURE') {
    stopCapture();
    sendResponse({ success: true });
    return true;
  }
});

async function startCapture(streamId: string) {
  // Idempotent : repartir d'un état propre avant toute nouvelle capture
  stopCapture();

  try {
    // 1. Obtenir le flux audio de l'onglet
    mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        mandatory: {
          chromeMediaSource: 'tab',
          chromeMediaSourceId: streamId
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
    console.log('[offscreen] capture active :', {
      contextState: outputAudioContext.state,
      trackSampleRate: settings?.sampleRate,
      trackChannels: settings?.channelCount,
      contextSampleRate: outputAudioContext.sampleRate,
      baseLatency: outputAudioContext.baseLatency,
      outputLatency: outputAudioContext.outputLatency
    });

    track?.addEventListener('ended', () => {
      console.log('[offscreen] piste audio terminée');
      stopCapture();
      chrome.runtime
        .sendMessage({ target: 'background', action: 'captureEnded' })
        .catch(() => {});
    });

    console.log('[offscreen] Capture démarrée et son préservé !');
  } catch (error) {
    console.error('[offscreen] Erreur de capture :', error);
    stopCapture();
    throw error;
  }
}

function stopCapture() {
  if (mediaStream) {
    mediaStream.getTracks().forEach(track => track.stop());
    mediaStream = null;
  }
  if (outputAudioContext) {
    outputAudioContext.close().catch(() => {});
    outputAudioContext = null;
  }
  console.log('[offscreen] Capture arrêtée.');
}
