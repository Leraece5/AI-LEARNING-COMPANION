import { useEffect, useState } from 'react';


export default function App() {
  const [isCapturing, setIsCapturing] = useState(false);
  const [status, setStatus] = useState('Prêt à capturer');
  const [busy, setBusy] = useState(false);

  // Synchronise le popup avec l'état réel persisté par le background
  useEffect(() => {
    let mounted = true;

    chrome.storage.session.get('captureActive').then(({ captureActive }) => {
      if (!mounted) return;
      setIsCapturing(Boolean(captureActive));
      setStatus(captureActive ? 'Capture en cours...' : 'Prêt à capturer');
    });

    const listener = (
      changes: { [key: string]: chrome.storage.StorageChange },
      area: string
    ) => {
      if (area !== 'session' || !changes.captureActive) return;
      const active = Boolean(changes.captureActive.newValue);
      setIsCapturing(active);
      setStatus(active ? 'Capture en cours...' : 'Capture arrêtée');
    };

    chrome.storage.onChanged.addListener(listener);
    return () => {
      mounted = false;
      chrome.storage.onChanged.removeListener(listener);
    };
  }, []);

  const toggleCapture = () => {
    if (busy) return;
    const action = isCapturing ? 'stopCapture' : 'startCapture';
    setBusy(true);
    setStatus(isCapturing ? 'Arrêt en cours...' : 'Démarrage...');

    chrome.runtime.sendMessage({ action }, (response) => {
      setBusy(false);

      if (response && response.success) {
        setStatus(isCapturing ? 'Capture arrêtée' : 'Capture en cours...');
        return;
      }

      // Message lisible même si l'erreur n'est pas une chaîne
      const rawError = response?.error;
      const message =
        typeof rawError === 'string'
          ? rawError
          : rawError
            ? JSON.stringify(rawError)
            : 'Inconnue';

      setStatus('Erreur : ' + message);
      // console.warn (et non console.error) : un échec géré ne doit pas
      // polluer la liste d'erreurs de chrome://extensions
      console.warn('Échec de capture : ' + message);
    });
  };

  return (
    <div style={{ padding: '20px', minWidth: '300px', fontFamily: 'sans-serif' }}>
      <h2 style={{ marginTop: 0, fontSize: '18px' }}>AI Learning Companion</h2>
      
      <p style={{ fontSize: '14px', color: '#666', marginBottom: '20px' }}>
        Statut : <strong>{status}</strong>
      </p>

      <button
        onClick={toggleCapture}
        disabled={busy}
        style={{
          width: '100%',
          padding: '10px',
          backgroundColor: isCapturing ? '#E5535B' : '#6040E8',
          color: 'white',
          border: 'none',
          borderRadius: '8px',
          cursor: busy ? 'wait' : 'pointer',
          opacity: busy ? 0.7 : 1,
          fontWeight: 'bold',
          transition: 'background-color 0.2s'
        }}
      >
        {isCapturing ? '⏹ Arrêter la capture' : '⏺ Démarrer la capture'}
      </button>
    </div>
  );
}
