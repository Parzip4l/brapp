import { useEffect, useRef, useState } from 'react';
import { useApp } from '../App';
import { isNativeApp, nativeSharePng } from '../lib/nativeBridge';
import {
  canNativeShareFile,
  downloadCanvasPng,
  renderShareCard,
  shareCanvasNative,
  whatsappTextUrl,
  type ShareAspect,
  type SharePayload,
  type ShareStyle,
} from '../lib/storyCard';
import { useTheme } from '../lib/theme';

export function ShareStoryModal({
  payload,
  onClose,
}: {
  payload: SharePayload;
  onClose(): void;
}) {
  const { toast } = useApp();
  const { theme } = useTheme();
  const [aspect, setAspect] = useState<ShareAspect>('9:16');
  const [style, setStyle] = useState<ShareStyle>(theme === 'light' ? 'light' : 'dark');
  const [rendering, setRendering] = useState(true);
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const supportsFileShare = canNativeShareFile();
  const fileBase = `${payload.filename}-${aspect.replace(':', 'x')}-${style}`;
  const shareTitle =
    payload.kind === 'tour'
      ? `${payload.title} — Brendy App`
      : `${payload.achievement.name} — Brendy App`;

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    setRendering(true);
    renderShareCard(canvas, payload, aspect, style)
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setRendering(false);
      });
    return () => {
      cancelled = true;
    };
  }, [payload, aspect, style]);

  function handleDownload() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    downloadCanvasPng(canvas, fileBase);
    toast('Gambar PNG disimpan ke perangkat');
  }

  async function handleShareStory() {
    const canvas = canvasRef.current;
    if (!canvas || busy) return;
    setBusy(true);
    try {
      if (isNativeApp()) {
        const ok = await nativeSharePng(canvas.toDataURL('image/png'), fileBase, payload.shareText);
        if (ok) {
          toast('Siap dibagikan ke Story');
          return;
        }
      }
      const res = await shareCanvasNative(canvas, fileBase, shareTitle, payload.shareText);
      if (res === 'shared') {
        toast('Siap dibagikan ke Story');
      } else if (res === 'fallback') {
        downloadCanvasPng(canvas, fileBase);
        toast('PNG diunduh — unggah ke WhatsApp Status atau IG Story');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleShareWhatsApp() {
    const canvas = canvasRef.current;
    if (!canvas || busy) return;
    setBusy(true);
    try {
      if (isNativeApp()) {
        const ok = await nativeSharePng(canvas.toDataURL('image/png'), fileBase, payload.shareText);
        if (ok) return;
      }
      // Di HP (Android/iOS), native share file paling cepat untuk kirim PNG langsung ke Status / Chat WhatsApp
      if (supportsFileShare) {
        const res = await shareCanvasNative(canvas, fileBase, shareTitle, payload.shareText);
        if (res === 'shared' || res === 'cancelled') return;
      }
      // Di desktop atau browser tanpa share file: unduh gambar + buka WhatsApp dengan caption siap kirim
      downloadCanvasPng(canvas, fileBase);
      window.open(whatsappTextUrl(payload.shareText), '_blank', 'noopener,noreferrer');
      toast('PNG diunduh & WhatsApp dibuka — lampirkan gambarnya');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="dialog-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Bagikan ke Story WhatsApp atau Instagram"
      onClick={onClose}
    >
      <div className="share-modal" onClick={(e) => e.stopPropagation()}>
        <header className="share-modal-head">
          <div>
            <strong>Bagikan Story</strong>
            <span className="share-modal-sub">
              {payload.kind === 'tour' ? 'Kartu Touring · 1080px' : 'Kartu Achievement · 1080px'}
            </span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Tutup">✕</button>
        </header>

        <div className="share-controls">
          <div className="segmented" role="tablist" aria-label="Ukuran kartu">
            <button type="button" role="tab" aria-selected={aspect === '9:16'} onClick={() => setAspect('9:16')}>
              Story 9:16
            </button>
            <button type="button" role="tab" aria-selected={aspect === '1:1'} onClick={() => setAspect('1:1')}>
              Post 1:1
            </button>
          </div>

          <div className="segmented" role="tablist" aria-label="Tema background">
            <button type="button" role="tab" aria-selected={style === 'dark'} onClick={() => setStyle('dark')}>
              Malam
            </button>
            <button type="button" role="tab" aria-selected={style === 'light'} onClick={() => setStyle('light')}>
              Siang
            </button>
            <button type="button" role="tab" aria-selected={style === 'sticker'} onClick={() => setStyle('sticker')}>
              Stiker
            </button>
          </div>
        </div>

        <div className={`share-canvas-wrap ${style === 'sticker' ? 'is-checker' : ''}`}>
          <canvas
            ref={canvasRef}
            className={`share-canvas ${aspect === '9:16' ? 'is-tall' : ''} ${rendering ? 'is-loading' : ''}`}
          />
        </div>

        {style === 'sticker' && (
          <p className="share-hint">
            Mode <strong>Stiker</strong> menghasilkan PNG transparan — cocok ditempel di atas foto touring di Instagram Story.
          </p>
        )}

        <div className="share-actions-stack">
          <button
            type="button"
            className="btn btn-primary btn-block"
            disabled={rendering || busy}
            onClick={handleShareStory}
          >
            <ShareIcon />
            {supportsFileShare ? 'Bagikan ke Story (WA / IG)' : 'Unduh & Bagikan Story'}
          </button>

          <div className="share-actions">
            <button
              type="button"
              className="btn share-btn-wa"
              disabled={rendering || busy}
              onClick={handleShareWhatsApp}
            >
              <WhatsAppIcon />
              WhatsApp
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={rendering || busy}
              onClick={handleDownload}
            >
              Unduh PNG
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ShareIcon({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
    </svg>
  );
}

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 11.5a8.5 8.5 0 0 1-12.5 7.5L3 20.5l1.6-5.2A8.5 8.5 0 1 1 21 11.5z" />
      <path d="M9.5 9.2c.2-.5.4-.5.7-.5h.5c.2 0 .4.1.5.4l.7 1.6c.1.2.1.5-.1.7l-.5.6c.5.9 1.3 1.7 2.2 2.2l.6-.5c.2-.2.5-.2.7-.1l1.6.7c.3.1.4.3.4.5v.5c0 .3 0 .5-.5.7-.5.2-1.6.4-3.1-.3-1.5-.7-3.4-2.5-4.1-4.1-.7-1.5-.5-2.6-.3-3.1z" />
    </svg>
  );
}
