import { useEffect, useRef, useState } from 'react';
import { useApp } from '../App';
import { formatDay } from '../lib/routing';
import type { AchievementItem } from '../lib/types';

type Aspect = '1:1' | '9:16';

export function ShareAchievementCard({
  achievement,
  riderName,
  onClose,
}: {
  achievement: AchievementItem;
  riderName: string;
  onClose(): void;
}) {
  const { toast } = useApp();
  const [aspect, setAspect] = useState<Aspect>('1:1');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = 1080;
    const h = aspect === '1:1' ? 1080 : 1920;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Latar gelap automotive
    ctx.fillStyle = '#14171A';
    ctx.fillRect(0, 0, w, h);

    // Garis marka halus
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 3;
    ctx.strokeRect(48, 48, w - 96, h - 96);

    // Aksen atas warna tier
    ctx.fillStyle = achievement.color;
    ctx.fillRect(48, 48, w - 96, 12);

    // Header branding
    ctx.fillStyle = '#F5C400';
    ctx.font = '800 34px "Barlow Semi Condensed", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('BRENDY APP', 96, 134);

    ctx.fillStyle = '#8F99A3';
    ctx.font = '600 28px "Barlow", system-ui, sans-serif';
    ctx.textAlign = 'right';
    const dateLabel = achievement.unlocked_at ? formatDay(achievement.unlocked_at) : 'Touring Achievement';
    ctx.fillText(dateLabel, w - 96, 134);

    const cy = aspect === '1:1' ? 430 : 760;

    // Lingkaran aura badge
    ctx.beginPath();
    ctx.arc(w / 2, cy, 178, 0, Math.PI * 2);
    ctx.fillStyle = `${achievement.color}22`;
    ctx.fill();

    // Perisai badge utama
    ctx.beginPath();
    ctx.arc(w / 2, cy, 136, 0, Math.PI * 2);
    ctx.fillStyle = achievement.color;
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();

    // Simbol tengah
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 84px "Barlow Semi Condensed", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const glyph = achievement.tier === 'special' ? '★' : String(achievement.level || '★');
    ctx.fillText(glyph, w / 2, cy + 4);
    ctx.textBaseline = 'alphabetic';

    // Teks rarity & judul
    ctx.fillStyle = achievement.color;
    ctx.font = '700 32px "Barlow Semi Condensed", system-ui, sans-serif';
    ctx.fillText(achievement.rarity.toUpperCase(), w / 2, cy + 235);

    ctx.fillStyle = '#F2F4F7';
    ctx.font = '800 68px "Barlow Semi Condensed", system-ui, sans-serif';
    ctx.fillText(achievement.name, w / 2, cy + 315);

    ctx.fillStyle = '#B8C1CC';
    ctx.font = '500 32px "Barlow", system-ui, sans-serif';
    wrapCenterText(ctx, achievement.description, w / 2, cy + 375, w - 220, 44);

    // XP pill
    const pillY = cy + 470;
    ctx.fillStyle = 'rgba(245,196,0,0.16)';
    roundRect(ctx, w / 2 - 140, pillY - 38, 280, 56, 28);
    ctx.fill();
    ctx.fillStyle = '#F5C400';
    ctx.font = '700 30px "Barlow Semi Condensed", system-ui, sans-serif';
    ctx.fillText(`+${achievement.xp.toLocaleString('id-ID')} XP`, w / 2, pillY);

    // Footer rider name (tanpa lokasi sensitif)
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(96, h - 146);
    ctx.lineTo(w - 96, h - 146);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#F2F4F7';
    ctx.font = '700 34px "Barlow Semi Condensed", system-ui, sans-serif';
    ctx.fillText(riderName, 96, h - 92);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#8F99A3';
    ctx.font = '500 28px "Barlow", system-ui, sans-serif';
    ctx.fillText('brapp.gm-tekno.com', w - 96, h - 92);
  }, [achievement, riderName, aspect]);

  function downloadPng() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `brendy-${achievement.code.replace(/\./g, '-')}-${aspect.replace(':', 'x')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    toast('Kartu achievement diunduh');
  }

  async function shareNative() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
      if (blob && navigator.share) {
        const file = new File([blob], `brendy-${achievement.code}.png`, { type: 'image/png' });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ title: `${achievement.name} — Brendy App`, files: [file] });
          return;
        }
      }
      downloadPng();
    } catch {
      /* dibatalkan */
    }
  }

  return (
    <div className="dialog-overlay" role="dialog" aria-modal="true" aria-label="Bagikan kartu achievement" onClick={onClose}>
      <div className="share-modal" onClick={(e) => e.stopPropagation()}>
        <header className="share-modal-head">
          <strong>Bagikan achievement</strong>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Tutup">✕</button>
        </header>

        <div className="segmented" role="tablist">
          <button type="button" role="tab" aria-selected={aspect === '1:1'} onClick={() => setAspect('1:1')}>
            Post 1:1
          </button>
          <button type="button" role="tab" aria-selected={aspect === '9:16'} onClick={() => setAspect('9:16')}>
            Story 9:16
          </button>
        </div>

        <div className="share-canvas-wrap">
          <canvas ref={canvasRef} className={`share-canvas ${aspect === '9:16' ? 'is-tall' : ''}`} />
        </div>

        <div className="share-actions">
          <button type="button" className="btn btn-primary" onClick={shareNative}>Bagikan</button>
          <button type="button" className="btn btn-secondary" onClick={downloadPng}>Unduh PNG</button>
        </div>
      </div>
    </div>
  );
}

function wrapCenterText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lineH: number) {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, cy);
      line = w;
      cy += lineH;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cy);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
