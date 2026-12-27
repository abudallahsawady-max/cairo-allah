import { useEffect, useRef, useState } from 'react';
import {
  CAIRO_BUILDINGS,
  CAIRO_LANDMARKS,
  CAIRO_PARKS,
  CAIRO_ROADS,
  getGeziraPolygon,
  getNileChannelPolygon,
  type CairoLandmark,
} from '../game/cairoMap';
import { MapPin, Navigation, X } from 'lucide-react';

interface CairoAtlasModalProps {
  playerX: number;
  playerZ: number;
  waypointId: string | null;
  onClose: () => void;
  onSetWaypoint: (id: string | null) => void;
  onFastTravel: (id: string) => void;
}

const NILE_POLY = getNileChannelPolygon();
const GEZIRA_POLY = getGeziraPolygon();

export function CairoAtlasModal({
  playerX,
  playerZ,
  waypointId,
  onClose,
  onSetWaypoint,
  onFastTravel,
}: CairoAtlasModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [selected, setSelected] = useState<CairoLandmark>(
    () => CAIRO_LANDMARKS.find((l) => l.id === waypointId) ?? CAIRO_LANDMARKS[0],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const scale = 0.62;
    const cx = w * 0.52;
    const cz = h * 0.54;
    const toPt = (x: number, z: number): [number, number] => [cx + x * scale, cz + z * scale];

    ctx.fillStyle = '#1d222b';
    ctx.fillRect(0, 0, w, h);

    // Subtle map grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Nile River
    ctx.fillStyle = '#2c5368';
    ctx.beginPath();
    NILE_POLY.forEach((p, i) => {
      const [px, py] = toPt(p.x, p.z);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fill();

    // Gezira Island
    ctx.fillStyle = '#282d36';
    ctx.beginPath();
    GEZIRA_POLY.forEach((p, i) => {
      const [px, py] = toPt(p.x, p.z);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fill();

    // Parks
    ctx.fillStyle = '#334d36';
    for (const park of CAIRO_PARKS) {
      ctx.beginPath();
      park.points.forEach((p, i) => {
        const [px, py] = toPt(p.x, p.z);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fill();
    }

    // Buildings
    ctx.fillStyle = '#343942';
    for (const b of CAIRO_BUILDINGS) {
      const [px, py] = toPt(b.x, b.z);
      ctx.fillRect(px - (b.width * scale) / 2, py - (b.depth * scale) / 2, b.width * scale, b.depth * scale);
    }

    // Streets & Bridges
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const r of CAIRO_ROADS) {
      ctx.strokeStyle = r.isHighway ? '#f59e0b' : r.isBridge ? '#e5dec9' : '#6c727d';
      ctx.lineWidth = r.isHighway ? 4.2 : r.isBridge ? 3.5 : 2.1;
      ctx.beginPath();
      r.points.forEach((p, i) => {
        const [px, py] = toPt(p.x, p.z);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }

    // District labels
    ctx.fillStyle = 'rgba(244, 241, 234, 0.45)';
    ctx.font = '600 11px Plus Jakarta Sans, sans-serif';
    ctx.textAlign = 'center';
    const labels: Array<[string, number, number]> = [
      ['ZAMALEK', -108, -142],
      ['DOWNTOWN', 245, 58],
      ['BULAQ', 120, -295],
      ['GARDEN CITY', 110, 260],
      ['AGOUZA / DOKKI', -365, -20],
      ['NILE RIVER', -26, -42],
    ];
    for (const [text, lx, lz] of labels) {
      const [px, py] = toPt(lx, lz);
      ctx.fillText(text, px, py);
    }

    // Landmarks
    for (const lm of CAIRO_LANDMARKS) {
      const [px, py] = toPt(lm.x, lm.z);
      const isSel = selected.id === lm.id;
      const isWp = waypointId === lm.id;
      ctx.beginPath();
      ctx.arc(px, py, isSel ? 7.5 : 5, 0, Math.PI * 2);
      ctx.fillStyle = isSel ? '#f59e0b' : isWp ? '#38bdf8' : '#e5dec9';
      ctx.fill();
      ctx.strokeStyle = '#0e131b';
      ctx.lineWidth = 2;
      ctx.stroke();

      if (isSel || isWp) {
        ctx.fillStyle = '#f8fafc';
        ctx.font = '600 11px Plus Jakarta Sans, sans-serif';
        ctx.fillText(lm.name, px, py - 12);
      }
    }

    // Player marker
    const [ppx, ppy] = toPt(playerX, playerZ);
    ctx.beginPath();
    ctx.arc(ppx, ppy, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.strokeStyle = '#0e131b';
    ctx.lineWidth = 2;
    ctx.stroke();
  }, [playerX, playerZ, selected, waypointId]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const sy = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const scale = 0.62;
    const wx = (sx - canvas.width * 0.52) / scale;
    const wz = (sy - canvas.height * 0.54) / scale;

    let best = selected;
    let bestD = Infinity;
    for (const lm of CAIRO_LANDMARKS) {
      const d = Math.hypot(wx - lm.x, wz - lm.z);
      if (d < bestD && d < 65) {
        bestD = d;
        best = lm;
      }
    }
    setSelected(best);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(10, 14, 20, 0.82)' }}
      role="dialog"
      aria-label="Modern Cairo Map"
    >
      <div
        className="flex w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-white/10 shadow-2xl md:flex-row"
        style={{ backgroundColor: '#161b23', maxHeight: '86vh' }}
      >
        <div className="relative flex-1 bg-[#1d222b]">
          <canvas
            ref={canvasRef}
            width={720}
            height={560}
            onClick={handleCanvasClick}
            className="h-full w-full cursor-pointer object-contain"
          />
          <div className="pointer-events-none absolute top-3 left-3 text-xs font-medium tracking-wide text-stone-300">
            Greater Cairo Street &amp; Landmark Map
          </div>
          <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-4 text-[11px] text-stone-400">
            <span>Amber: 6th of October Skyway</span>
            <span>Cream: Bridges</span>
            <span>Yellow: You</span>
          </div>
        </div>

        <aside className="flex w-full flex-col border-t border-white/10 p-4 md:w-80 md:border-t-0 md:border-l">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-stone-100">Cairo Atlas</h2>
              <p className="text-xs text-stone-400">30.0444° N, 31.2357° E</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close map"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-stone-300 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mb-3 rounded-lg border border-white/10 bg-black/25 p-3">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-amber-400">{selected.name}</h3>
              <span className="text-[11px] text-stone-400">{selected.category}</span>
            </div>
            <p className="mt-0.5 text-xs text-stone-300">{selected.arabicName}</p>
            <p className="mt-2 text-xs leading-relaxed text-stone-400">{selected.description}</p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => onFastTravel(selected.id)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-amber-500 px-3 py-2 text-xs font-semibold text-stone-950 transition hover:bg-amber-400"
              >
                <Navigation className="h-3.5 w-3.5" />
                Go Here
              </button>
              <button
                type="button"
                onClick={() => onSetWaypoint(waypointId === selected.id ? null : selected.id)}
                className="flex items-center justify-center gap-1 rounded-md border border-white/15 px-3 py-2 text-xs font-medium text-stone-200 transition hover:bg-white/10"
              >
                <MapPin className="h-3.5 w-3.5" />
                {waypointId === selected.id ? 'Clear' : 'Pin'}
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto pr-1">
            <div className="space-y-1">
              {CAIRO_LANDMARKS.map((lm) => {
                const active = selected.id === lm.id;
                return (
                  <button
                    key={lm.id}
                    type="button"
                    onClick={() => setSelected(lm)}
                    className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-xs transition ${
                      active
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'text-stone-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <span className="truncate font-medium">{lm.name}</span>
                    <span className="ml-2 shrink-0 text-[10px] text-stone-500">{lm.category}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
