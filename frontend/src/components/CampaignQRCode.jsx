import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';

export default function CampaignQRCode({ url, size = 180 }) {
  const canvasRef = useRef(null);
  const [generation, setGeneration] = useState({ key: null, status: 'idle' });
  const generationKey = JSON.stringify([url, size]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !url) {
      setGeneration({ key: generationKey, status: 'idle' });
      return undefined;
    }

    let active = true;
    setGeneration({ key: generationKey, status: 'loading' });

    Promise.resolve()
      .then(() =>
        QRCode.toCanvas(canvas, url, {
          width: size,
          margin: 2,
          color: { dark: '#111111', light: '#ffffff' },
        })
      )
      .then(() => {
        if (active) setGeneration({ key: generationKey, status: 'ready' });
      })
      .catch(() => {
        if (active) setGeneration({ key: generationKey, status: 'error' });
      });

    return () => {
      active = false;
    };
  }, [generationKey, size, url]);

  const ready = generation.key === generationKey && generation.status === 'ready';
  const failed = generation.key === generationKey && generation.status === 'error';

  const downloadPng = () => {
    try {
      const link = document.createElement('a');
      link.download = 'campaign-qr.png';
      link.href = canvasRef.current.toDataURL('image/png');
      link.click();
    } catch {
      setGeneration({ key: generationKey, status: 'error' });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
      <canvas key={generationKey} ref={canvasRef} />
      <button
        type="button"
        onClick={downloadPng}
        disabled={!ready}
        style={{ fontSize: '0.8rem', color: '#7c3aed', fontWeight: 600 }}
      >
        Download QR
      </button>
      {failed && (
        <p role="status" style={{ fontSize: '0.8rem', textAlign: 'center' }}>
          QR code unavailable. Open the campaign directly:{' '}
          <a href={url} style={{ color: '#7c3aed', textDecoration: 'underline' }}>
            Campaign link
          </a>
        </p>
      )}
    </div>
  );
}
