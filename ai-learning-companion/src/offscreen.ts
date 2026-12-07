// src/offscreen.ts
let outputAudioContext: AudioContext | null = null;
let mediaStream: MediaStream | null = null;

chrome.runtime.onMessage.addListener((message) => {
  if (message.target !== 'offscreen') return;

  if (message.type === 'START_CAPTURE') {
    startCapture(message.data.streamId);
  } else if (message.type === 'STOP_CAPTURE') {
    stopCapture();
  }
});

async function startCapture(streamId: string) {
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
    const source = outputAudioContext.createMediaStreamSource(mediaStream);
    source.connect(outputAudioContext.destination);

    const track = mediaStream.getAudioTracks()[0];
    console.log('Capture audio :', {
      trackSampleRate: track?.getSettings().sampleRate,
      contextSampleRate: outputAudioContext.sampleRate,
      baseLatency: outputAudioContext.baseLatency
    });

    console.log("Capture démarrée et son préservé !");

    // TODO: Ici, envoyer le flux audio à l'API de transcription (ElevenLabs)
    // Exemple : const mediaRecorder = new MediaRecorder(mediaStream