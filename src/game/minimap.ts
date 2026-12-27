import {
  CAIRO_BUILDINGS,
  CAIRO_LANDMARKS,
  CAIRO_PARKS,
  CAIRO_ROADS,
  getGeziraPolygon,
  getNileChannelPolygon,
} from '../game/cairoMap';
import type { MinimapDynamicState } from '../game/CairoEngine';

const NILE_POLY = getNileChannelPolygon();
const GEZIRA_POLY = getGeziraPolygon();

/**
 * Draws the crisp circular real-world Cairo radar minimap (inspired directly by
 * both reference screenshots) onto a 2D canvas with zero React re-renders.
 */
export function drawCairoMinimap(canvas: HTMLCanvasElement, state: MinimapDynamicState): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const size = canvas.width;
  const half = size * 0.5;
  const scale = 0.44; // pixels per world meter

  ctx.save();
  ctx.clearRect(0, 0, size, size);

  // Circular clip mask
  ctx.beginPath();
  ctx.arc(half, half, half - 2, 0, Math.PI * 2);
  ctx.clip();

  // Warm muted urban ground
  ctx.fillStyle = '#979184';
  ctx.fillRect(0, 0, size, size);

  const toScreen = (wx: number, wz: number): [number, number] => [
    half + (wx - state.playerX) * scale,
    half + (wz - state.playerZ) * scale,
  ];

  // Nile River channel
  ctx.fillStyle = '#4f7f94';
  ctx.beginPath();
  NILE_POLY.forEach((p, i) => {
    const [sx, sy] = toScreen(p.x, p.z);
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.closePath();
  ctx.fill();

  // Gezira Island (Zamalek)
  ctx.fillStyle = '#989285';
  ctx.beginPath();
  GEZIRA_POLY.forEach((p, i) => {
    const [sx, sy] = toScreen(p.x, p.z);
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.closePath();
  ctx.fill();

  // Parks & Gardens
  ctx.fillStyle = '#627d55';
  for (const park of CAIRO_PARKS) {
    ctx.beginPath();
    park.points.forEach((p, i) => {
      const [sx, sy] = toScreen(p.x, p.z);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    ctx.fill();
  }

  // Building footprints
  ctx.fillStyle = '#6e695f';
  for (const b of CAIRO_BUILDINGS) {
    const [sx, sy] = toScreen(b.x, b.z);
    if (sx < -30 || sx > size + 30 || sy < -30 || sy > size + 30) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-b.rotation);
    const w = Math.max(3, b.width * scale);
    const h = Math.max(3, b.depth * scale);
    ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
    ctx.restore();
  }

  // Landmark gold footprints
  ctx.fillStyle = '#b99c62';
  for (const lm of CAIRO_LANDMARKS) {
    if (lm.kind === 'bridge_qasr' || lm.kind === 'bridge_october') continue;
    const [sx, sy] = toScreen(lm.x, lm.z);
    if (sx < -30 || sx > size + 30 || sy < -30 || sy > size + 30) continue;
    const w = Math.max(5, lm.width * scale);
    const h = Math.max(5, lm.depth * scale);
    ctx.fillRect(sx - w * 0.5, sy - h * 0.5, w, h);
  }

  // Roads & Bridges
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const road of CAIRO_ROADS) {
    ctx.strokeStyle = road.isHighway ? '#f2ece1' : road.isBridge ? '#e5dec9' : '#c6c0b4';
    ctx.lineWidth = Math.max(2.5, road.width * scale * 0.72);
    ctx.beginPath();
    road.points.forEach((p, i) => {
      const [sx, sy] = toScreen(p.x, p.z);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.stroke();
  }

  // Live traffic dots
  ctx.fillStyle = '#f8fafc';
  for (const t of state.traffic) {
    const [sx, sy] = toScreen(t.x, t.z);
    if (sx < 0 || sx > size || sy < 0 || sy > size) continue;
    ctx.fillRect(sx - 1.5, sy - 1.5, 3, 3);
  }

  // Waypoint route line & marker
  if (state.waypoint) {
    const [wx, wy] = toScreen(state.waypoint.x, state.waypoint.z);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(half, half);
    ctx.lineTo(wx, wy);
    ctx.stroke();
    ctx.setLineDash([]);

    const dx = wx - half;
    const dy = wy - half;
    const d = Math.hypot(dx, dy);
    const maxR = half - 10;
    const px = d > maxR ? half + (dx / d) * maxR : wx;
    const py = d > maxR ? half + (dy / d) * maxR : wy;
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(px, py, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#141414';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Parked car dot when player is on foot
  if (!state.inCar) {
    const [cx, cy] = toScreen(state.carX, state.carZ);
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // Player yellow chevron arrow
  ctx.save();
  ctx.translate(half, half);
  // yaw = PI -> North (-Z = up on screen), yaw = PI/2 -> East (+X = right)
  const screenAngle = Math.atan2(Math.sin(state.playerYaw), -Math.cos(state.playerYaw));
  ctx.rotate(screenAngle);
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(6.5, 6.5);
  ctx.lineTo(0, 3.2);
  ctx.lineTo(-6.5, 6.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Crisp subtle N compass indicator
  ctx.fillStyle = '#f4f1ea';
  ctx.font = 'bold 12px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = 'rgba(15, 20, 28, 0.85)';
  ctx.lineWidth = 3;
  ctx.strokeText('N', half, 13);
  ctx.fillText('N', half, 13);

  ctx.restore();

  // Outer radar border ring
  ctx.beginPath();
  ctx.arc(half, half, half - 1.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(20, 24, 30, 0.9)';
  ctx.lineWidth = 3;
  ctx.stroke();
}
