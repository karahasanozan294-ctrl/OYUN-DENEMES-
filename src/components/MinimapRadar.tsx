import React, { useEffect, useRef } from 'react';
import { GameHudSnapshot } from '../game/NavalEngine';

interface MinimapRadarProps {
  hud: GameHudSnapshot;
  onOpenMap: () => void;
}

/**
 * Black Flag Brass Pirate Compass & Minimap Radar (HTML5 2D Canvas).
 * - Rotating gold N / E / S / W compass ring synchronized to ship heading
 * - Bright turquoise wind arrow around the bezel
 * - Translucent camera FOV view cone anchored at the center Jackdaw icon
 * - Live islands, allies, enemies, forts, Legendary Ships, active waypoint route line & edge marker
 * - Tap (or press Tab / M on PC) to open full-screen Parchment World Map
 */
export const MinimapRadar: React.FC<MinimapRadarProps> = ({ hud, onOpenMap }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hudRef = useRef<GameHudSnapshot>(hud);

  useEffect(() => {
    hudRef.current = hud;
  }, [hud]);

  useEffect(() => {
    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const snap = hudRef.current;
      const range = 1400;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssSize = 112;
      if (canvas.width !== cssSize * dpr || canvas.height !== cssSize * dpr) {
        canvas.width = cssSize * dpr;
        canvas.height = cssSize * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, cssSize, cssSize);

      const cx = cssSize / 2;
      const cy = cssSize / 2;
      const outerR = cx - 2;
      const innerR = outerR - 11;
      const scale = innerR / range;

      // Ship heading in radians (clockwise from North, world -Z = North)
      const headRad = (snap.headingDeg * Math.PI) / 180;
      const cosH = Math.cos(-headRad);
      const sinH = Math.sin(-headRad);

      const toRadar = (wx: number, wz: number): [number, number] => {
        const dx = wx - snap.playerX;
        const dz = wz - snap.playerZ;
        // Rotate world delta opposite ship heading so forward is UP (-Y)
        const rx = dx * cosH - dz * sinH;
        const ry = dx * sinH + dz * cosH;
        return [rx * scale, ry * scale];
      };

      const nowSec = performance.now() * 0.001;

      // 1. Translucent dark ocean/parchment base disc
      const bgGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, outerR);
      bgGrad.addColorStop(0, 'rgba(8, 25, 39, 0.88)');
      bgGrad.addColorStop(0.76, 'rgba(5, 16, 27, 0.90)');
      bgGrad.addColorStop(1, 'rgba(18, 15, 10, 0.94)');
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
      ctx.fillStyle = bgGrad;
      ctx.fill();

      // Clip interior map layer
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      ctx.clip();

      // Subtle nautical range rings & crosshairs
      ctx.strokeStyle = 'rgba(217, 164, 65, 0.16)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(cx, cy, innerR * 0.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - innerR, cy);
      ctx.lineTo(cx + innerR, cy);
      ctx.moveTo(cx, cy - innerR);
      ctx.lineTo(cx, cy + innerR);
      ctx.stroke();

      // 1b. Camera View Cone (Black Flag translucent golden/white FOV wedge from Jackdaw)
      const camYawRad = ((snap.camYawOffsetDeg || 0) * Math.PI) / 180;
      const coneCenter = -Math.PI / 2 - camYawRad;
      const halfFov = (29 * Math.PI) / 180;
      const coneGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, innerR * 0.94);
      coneGrad.addColorStop(0, 'rgba(254, 243, 199, 0.30)');
      coneGrad.addColorStop(0.55, 'rgba(251, 191, 36, 0.13)');
      coneGrad.addColorStop(1, 'rgba(251, 191, 36, 0.0)');
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, innerR * 0.94, coneCenter - halfFov, coneCenter + halfFov);
      ctx.closePath();
      ctx.fillStyle = coneGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(253, 230, 138, 0.24)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(
        cx + Math.cos(coneCenter - halfFov) * innerR * 0.88,
        cy + Math.sin(coneCenter - halfFov) * innerR * 0.88
      );
      ctx.moveTo(cx, cy);
      ctx.lineTo(
        cx + Math.cos(coneCenter + halfFov) * innerR * 0.88,
        cy + Math.sin(coneCenter + halfFov) * innerR * 0.88
      );
      ctx.stroke();

      // 2. Fog Banks (translucent turquoise cloud discs)
      if (snap.hazards) {
        for (let i = 0; i < snap.hazards.length; i++) {
          const h = snap.hazards[i];
          if (h.kind !== 'fog') continue;
          const [rx, ry] = toRadar(h.x, h.z);
          const rr = Math.max(5, h.radius * scale);
          ctx.beginPath();
          ctx.arc(cx + rx, cy + ry, rr, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(94, 234, 212, 0.22)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(153, 246, 228, 0.42)';
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
      }

      // 3. Islands matching 3D positions & sizes
      for (let i = 0; i < snap.islands.length; i++) {
        const isl = snap.islands[i];
        const [rx, ry] = toRadar(isl.x, isl.z);
        const dist = Math.hypot(rx, ry);
        const ir = Math.max(3.2, isl.radius * scale);
        if (dist - ir > innerR + 4) continue;

        ctx.beginPath();
        ctx.arc(cx + rx, cy + ry, ir, 0, Math.PI * 2);
        ctx.fillStyle =
          isl.biome === 'ice'
            ? 'rgba(186, 230, 253, 0.72)'
            : isl.biome === 'volcanic'
            ? 'rgba(124, 45, 18, 0.78)'
            : isl.biome === 'city' || isl.hasCity
            ? 'rgba(161, 98, 7, 0.78)'
            : 'rgba(22, 101, 52, 0.76)';
        ctx.fill();
        ctx.strokeStyle =
          isl.biome === 'city' || isl.hasCity
            ? 'rgba(253, 224, 71, 0.6)'
            : 'rgba(134, 239, 172, 0.35)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }

      // 4. Waterspouts (spinning gray/cyan danger vortex icons)
      if (snap.hazards) {
        for (let i = 0; i < snap.hazards.length; i++) {
          const h = snap.hazards[i];
          if (h.kind !== 'waterspout') continue;
          const [rx, ry] = toRadar(h.x, h.z);
          const dist = Math.hypot(rx, ry);
          const clampR = innerR - 4;
          const px = dist > clampR ? (rx / dist) * clampR : rx;
          const py = dist > clampR ? (ry / dist) * clampR : ry;

          ctx.save();
          ctx.translate(cx + px, cy + py);
          ctx.rotate(nowSec * 3.8);
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(0, 0, 4.2, 0.2, Math.PI * 1.6);
          ctx.stroke();
          ctx.strokeStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(0, 0, 2.2, Math.PI, Math.PI * 2.4);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 5. Allied Fleet Ships (turquoise/blue dots)
      if (snap.allies) {
        for (let i = 0; i < snap.allies.length; i++) {
          const a = snap.allies[i];
          const [rx, ry] = toRadar(a.x, a.z);
          const dist = Math.hypot(rx, ry);
          const clampR = innerR - 4;
          const px = dist > clampR ? (rx / dist) * clampR : rx;
          const py = dist > clampR ? (ry / dist) * clampR : ry;
          ctx.beginPath();
          ctx.arc(cx + px, cy + py, 2.9, 0, Math.PI * 2);
          ctx.fillStyle = '#38bdf8';
          ctx.fill();
          ctx.strokeStyle = '#07131e';
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      }

      ctx.restore(); // end inner clip

      // 5b. Living Caribbean Port Cities (edge-clamped brass castle/anchor badges)
      if (snap.ports) {
        for (let i = 0; i < snap.ports.length; i++) {
          const pt = snap.ports[i];
          const [rx, ry] = toRadar(pt.x, pt.z);
          const dist = Math.hypot(rx, ry);
          const clampR = innerR - 4;
          const px = dist > clampR ? (rx / dist) * clampR : rx;
          const py = dist > clampR ? (ry / dist) * clampR : ry;
          const isHostile = pt.hostile;

          // Subtle safe harbor ring when inside radar range
          if (dist < innerR) {
            ctx.beginPath();
            ctx.arc(cx + rx, cy + ry, Math.max(4, pt.safeRadius * scale), 0, Math.PI * 2);
            ctx.strokeStyle = isHostile
              ? 'rgba(244, 63, 94, 0.55)'
              : 'rgba(251, 191, 36, 0.38)';
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }

          // Miniature castle/turret square icon
          ctx.save();
          ctx.translate(cx + px, cy + py);
          ctx.fillStyle = isHostile ? '#f43f5e' : '#fbbf24';
          ctx.strokeStyle = '#07131e';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.rect(-3.6, -2.0, 7.2, 5.2);
          ctx.rect(-3.6, -4.0, 2.0, 2.2);
          ctx.rect(-1.0, -4.0, 2.0, 2.2);
          ctx.rect(1.6, -4.0, 2.0, 2.2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // 5c. Coastal Enemy / Friendly Forts (red/emerald squares)
      if (snap.forts) {
        for (let i = 0; i < snap.forts.length; i++) {
          const ft = snap.forts[i];
          const [rx, ry] = toRadar(ft.x, ft.z);
          const dist = Math.hypot(rx, ry);
          const clampR = innerR - 4;
          const px = dist > clampR ? (rx / dist) * clampR : rx;
          const py = dist > clampR ? (ry / dist) * clampR : ry;
          ctx.save();
          ctx.translate(cx + px, cy + py);
          ctx.fillStyle = ft.captured ? '#10b981' : '#e11d48';
          ctx.strokeStyle = '#fde68a';
          ctx.lineWidth = 1.0;
          ctx.fillRect(-3.8, -3.8, 7.6, 7.6);
          ctx.strokeRect(-3.8, -3.8, 7.6, 7.6);
          ctx.restore();
        }
      }

      // 5d. Golden Shipwreck Salvage Sites (pulsing gold diamonds)
      if (snap.wrecks) {
        for (let i = 0; i < snap.wrecks.length; i++) {
          const wk = snap.wrecks[i];
          const [rx, ry] = toRadar(wk.x, wk.z);
          const dist = Math.hypot(rx, ry);
          const clampR = innerR - 3;
          const px = dist > clampR ? (rx / dist) * clampR : rx;
          const py = dist > clampR ? (ry / dist) * clampR : ry;
          const sc = 0.85 + Math.sin(nowSec * 5 + i) * 0.18;
          ctx.save();
          ctx.translate(cx + px, cy + py);
          ctx.scale(sc, sc);
          ctx.beginPath();
          ctx.moveTo(0, -4);
          ctx.lineTo(3.4, 0);
          ctx.lineTo(0, 4);
          ctx.lineTo(-3.4, 0);
          ctx.closePath();
          ctx.fillStyle = '#fde047';
          ctx.fill();
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 0.8;
          ctx.stroke();
          ctx.restore();
        }
      }

      // 6. Edge-Clamped Floating Loot Dots (gold / turquoise / orange)
      if (snap.loots) {
        for (let i = 0; i < snap.loots.length; i++) {
          const l = snap.loots[i];
          const [rx, ry] = toRadar(l.x, l.z);
          const dist = Math.hypot(rx, ry);
          const clampR = innerR - 2;
          const px = dist > clampR ? (rx / dist) * clampR : rx;
          const py = dist > clampR ? (ry / dist) * clampR : ry;
          const pulse = 2.2 + Math.sin(nowSec * 6 + i) * 0.6;
          ctx.beginPath();
          ctx.arc(cx + px, cy + py, pulse, 0, Math.PI * 2);
          ctx.fillStyle =
            l.kind === 'repair' ? '#2dd4bf' : l.kind === 'ammo' ? '#fb923c' : '#fde047';
          ctx.fill();
          ctx.strokeStyle = '#07131e';
          ctx.lineWidth = 0.6;
          ctx.stroke();
        }
      }

      // 7. Enemy Ships (red triangles) & Bosses (pulsing large purple/crimson crown icon)
      for (let i = 0; i < snap.enemies.length; i++) {
        const en = snap.enemies[i];
        const [rx, ry] = toRadar(en.x, en.z);
        const dist = Math.hypot(rx, ry);
        const clampR = innerR - (en.isBoss ? 1 : 2);
        const px = dist > clampR ? (rx / dist) * clampR : rx;
        const py = dist > clampR ? (ry / dist) * clampR : ry;

        if (en.isBoss) {
          const pulse = 0.82 + 0.25 * Math.sin(nowSec * 7.5);
          ctx.save();
          ctx.translate(cx + px, cy + py);
          ctx.scale(pulse, pulse);
          // Outer pulsing aura
          ctx.beginPath();
          ctx.arc(0, 0, 5.6, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(192, 38, 211, 0.42)';
          ctx.fill();
          // Crown / skull badge
          ctx.beginPath();
          ctx.moveTo(-4, 2.5);
          ctx.lineTo(-4.5, -2.5);
          ctx.lineTo(-1.5, 0);
          ctx.lineTo(0, -4);
          ctx.lineTo(1.5, 0);
          ctx.lineTo(4.5, -2.5);
          ctx.lineTo(4, 2.5);
          ctx.closePath();
          ctx.fillStyle = '#f43f5e';
          ctx.fill();
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 0.9;
          ctx.stroke();
          ctx.restore();
        } else {
          const ang = Math.atan2(ry, rx) + Math.PI / 2;
          ctx.save();
          ctx.translate(cx + px, cy + py);
          ctx.rotate(dist > clampR ? ang : 0);
          ctx.beginPath();
          ctx.moveTo(0, -3.5);
          ctx.lineTo(3, 2.8);
          ctx.lineTo(-3, 2.8);
          ctx.closePath();
          ctx.fillStyle = en.isHostile ? '#f43f5e' : '#fb7185';
          ctx.fill();
          ctx.strokeStyle = '#07131e';
          ctx.lineWidth = 0.7;
          ctx.stroke();
          ctx.restore();
        }
      }

      // 7b. Corner Legendary Ship compass badges (always visible)
      if (snap.legendaryMarkers && snap.legendaryMarkers.length > 0) {
        for (let i = 0; i < snap.legendaryMarkers.length; i++) {
          const leg = snap.legendaryMarkers[i];
          const [rx, ry] = toRadar(leg.x, leg.z);
          const dist = Math.hypot(rx, ry);
          const clampR = innerR - 1;
          const px = dist > clampR ? (rx / dist) * clampR : rx;
          const py = dist > clampR ? (ry / dist) * clampR : ry;
          const pulse = leg.defeated ? 0.85 : 0.85 + 0.18 * Math.sin(nowSec * 6.0 + i);
          ctx.save();
          ctx.translate(cx + px, cy + py);
          ctx.scale(pulse, pulse);
          ctx.beginPath();
          ctx.moveTo(0, -5);
          ctx.lineTo(4.2, 0);
          ctx.lineTo(0, 5);
          ctx.lineTo(-4.2, 0);
          ctx.closePath();
          ctx.fillStyle = leg.defeated ? '#4c0519' : '#9f1239';
          ctx.fill();
          ctx.strokeStyle = leg.defeated ? '#fbbf24' : '#fde047';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.restore();
        }
      }

      // 7c. Active Waypoint Dashed Gold Route & Edge-Clamped Star Marker
      if (snap.activeWaypoint) {
        const [wrx, wry] = toRadar(snap.activeWaypoint.x, snap.activeWaypoint.z);
        const wDist = Math.hypot(wrx, wry);
        const clampR = innerR - 2;
        const wpx = wDist > clampR ? (wrx / wDist) * clampR : wrx;
        const wpy = wDist > clampR ? (wry / wDist) * clampR : wry;

        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + wpx, cy + wpy);
        ctx.stroke();
        ctx.setLineDash([]);

        const wpPulse = 0.9 + 0.16 * Math.sin(nowSec * 6.5);
        ctx.translate(cx + wpx, cy + wpy);
        ctx.scale(wpPulse, wpPulse);
        ctx.beginPath();
        ctx.moveTo(0, -5);
        ctx.lineTo(1.8, -1.6);
        ctx.lineTo(5, 0);
        ctx.lineTo(1.8, 1.6);
        ctx.lineTo(0, 5);
        ctx.lineTo(-1.8, 1.6);
        ctx.lineTo(-5, 0);
        ctx.lineTo(-1.8, -1.6);
        ctx.closePath();
        ctx.fillStyle = '#fde047';
        ctx.fill();
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 0.9;
        ctx.stroke();
        ctx.restore();
      }

      // 8. Player Ship Center Arrow (gold-white, forward = UP)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.beginPath();
      ctx.moveTo(0, -6.2);
      ctx.lineTo(4.2, 4.5);
      ctx.lineTo(0, 2.2);
      ctx.lineTo(-4.2, 4.5);
      ctx.closePath();
      ctx.fillStyle = '#fef3c7';
      ctx.fill();
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();

      // 9. Outer Brass Bezel Ring
      ctx.beginPath();
      ctx.arc(cx, cy, outerR - 0.5, 0, Math.PI * 2);
      ctx.strokeStyle = '#d9a441';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(217, 164, 65, 0.45)';
      ctx.lineWidth = 1.0;
      ctx.stroke();

      // 10. Rotating Gold Compass Cardinal Letters (N, E, S, W)
      const cardinals: [string, number][] = [
        ['N', 0],
        ['E', Math.PI / 2],
        ['S', Math.PI],
        ['W', (Math.PI * 3) / 2],
      ];
      ctx.font = 'bold 8.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const labelR = (outerR + innerR) * 0.5;
      for (let i = 0; i < cardinals.length; i++) {
        const [letter, worldAng] = cardinals[i];
        const a = worldAng - headRad - Math.PI / 2;
        const lx = cx + Math.cos(a) * labelR;
        const ly = cy + Math.sin(a) * labelR;
        ctx.fillStyle = letter === 'N' ? '#fde047' : 'rgba(251, 191, 36, 0.88)';
        ctx.fillText(letter, lx, ly);
      }

      // 11. Bright Turquoise Wind Direction Arrow around bezel
      const windRelRad = ((snap.windAngleDeg - snap.headingDeg) * Math.PI) / 180 - Math.PI / 2;
      ctx.save();
      ctx.translate(cx + Math.cos(windRelRad) * (outerR - 4.5), cy + Math.sin(windRelRad) * (outerR - 4.5));
      ctx.rotate(windRelRad + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(4.2, 3.2);
      ctx.lineTo(0, 1.4);
      ctx.lineTo(-4.2, 3.2);
      ctx.closePath();
      ctx.fillStyle = '#2dd4bf';
      ctx.fill();
      ctx.strokeStyle = '#042f2e';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    };

    draw();
    const timer = window.setInterval(draw, 45);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <button
      type="button"
      onClick={onOpenMap}
      className="hud-minimap pointer-events-auto relative h-[78px] w-[78px] sm:h-[92px] sm:w-[92px] shrink-0 rounded-full shadow-xl transition-transform active:scale-95 focus:outline-none"
      title="Pusulalı Mini Harita — Büyük Haritayı Aç (Tab / M)"
      aria-label="Korsan pusulası ve tam ekran dünya haritasını aç"
    >
      <canvas ref={canvasRef} className="h-full w-full block rounded-full" />
      <span className="hud-minimap-badge pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full border border-amber-500/45 bg-[#07131e]/92 px-1.5 py-px font-mono-num text-[8.5px] font-bold text-amber-200 leading-none">
        Harita
      </span>
    </button>
  );
};
