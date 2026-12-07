import { useState } from 'react';


export default function App() {
  const [isCapturing, setIsCapturing] = useState(false);
  const [status, setStatus] = useState('Prêt à capturer');

  const toggleCapture = () => {
    const action = isCapturing ? 'stopCapture' : 'startCapture';
    setStatus(isCapturing ? 'Arrêt en cours...' : 'Démarrage...');

    // Envoi du message au Service Worker
    chrome.runtime.sendMessage({ action }, (response) => {
      if (response && response.success) {
        setIsCapturing(!isCapturing);
        setStatus(isCapturing ? 'Capture arrêtée' : 'Capture en cours...');
      } else {
        setStatus('Erreur : ' + (response?.error || 'Inconnue'));
        console.error("Erreur de capture", response);
      }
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
        style={{
          width: '100%',
          padding: '10px',
          backgroundColor: isCapturing ? '#E5535B' : '#6040E8',
          color: 'white',
          border: 'none',
          borderRadius: '8px',
          cursor: 'pointer',
          fontWeight: 'bold',
          transition: 'background-color 0.2s'
        }}
      >
        {isCapturing ? '⏹ Arrêter la capture' : '⏺ Démarrer la capture'}
      </button>
    </div>
  );
}