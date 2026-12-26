import React, { useEffect, useRef } from 'react';
import type { SessionStatus, ThemeMode, VisualMode } from '../types';

export interface RippleEvent {
  id: number;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  kind: 'touch' | 'drum' | 'chime';
  timestamp: number;
}

interface ActiveRipple {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  maxRadius: number;
  kind: 'touch' | 'drum' | 'chime';
}

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

interface BranchNode {
  depth: number;
  angle: number;
  lengthRatio: number;
  thicknessRatio: number;
  curveOffset: number;
  children: BranchNode[];
  hasLeaf: boolean;
  leafHueShift: number;
  leafRadius: number;
}

interface SanctuaryCanvasProps {
  visualMode: VisualMode;
  themeMode: ThemeMode;
  sessionStatus: SessionStatus;
  breathLevelRef: React.MutableRefObject<number>; // 0 (rest/exhaled) .. 1 (full inhale)
  pulseGlowRef: React.MutableRefObject<number>;   // 0 .. 1 decaying on heartbeat drum
  windIntensity: number;                          // 0 .. 1
  sharedPresence: boolean;
  lastRipple: RippleEvent | null;
  onCanvasTap: (normalizedX: number, normalizedY: number) => void;
}

// Deterministic seeded PRNG so the ancient tree keeps its calm identity every frame
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildTreeStructure(): BranchNode {
  const rand = mulberry32(4219);

  const grow = (depth: number, maxDepth: number, baseAngle: number, lenRatio: number, thickRatio: number): BranchNode => {
    const children: BranchNode[] = [];
    if (depth < maxDepth) {
      const count = depth === 0 ? 3 : depth === 1 ? 3 : rand() > 0.35 ? 2 : 3;
      const spread = depth === 0 ? 0.56 : depth === 1 ? 0.62 : 0.72;
      for (let i = 0; i < count; i++) {
        const frac = i / (count - 1) - 0.5;
        const jitter = (rand() - 0.5) * 0.16;
        const childAngle = baseAngle + frac * spread + jitter;
        const childLen = lenRatio * (0.67 + rand() * 0.14);
        const childThick = thickRatio * (0.6 + rand() * 0.08);
        children.push(grow(depth + 1, maxDepth, childAngle, childLen, childThick));
      }
    }
    return {
      depth,
      angle: baseAngle,
      lengthRatio: lenRatio,
      thicknessRatio: thickRatio,
      curveOffset: (rand() - 0.5) * 0.22,
      children,
      hasLeaf: depth >= maxDepth - 2,
      leafHueShift: (rand() - 0.5) * 20,
      leafRadius: 0.7 + rand() * 0.65,
    };
  };

  return grow(0, 4, -Math.PI / 2, 0.25, 0.028);
}

// Create a small reusable offscreen paper grain texture for tactile organic light
function createGrainCanvas(isDark: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const img = ctx.createImageData(160, 160);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.random() > 0.5 ? (isDark ? 245 : 38) : (isDark ? 10 : 250);
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v - (isDark ? 6 : 4);
    d[i + 3] = Math.floor(Math.random() * 14);
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export const SanctuaryCanvas: React.FC<SanctuaryCanvasProps> = ({
  visualMode,
  themeMode,
  sessionStatus,
  breathLevelRef,
  pulseGlowRef,
  windIntensity,
  sharedPresence,
  lastRipple,
  onCanvasTap,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ripplesRef = useRef<ActiveRipple[]>([]);
  const motesRef = useRef<Mote[]>([]);
  const pointerRef = useRef({ x: 0.5, y: 0.5, targetX: 0.5, targetY: 0.5, active: false });
  const treeRef = useRef<BranchNode | null>(null);
  const grainDarkRef = useRef<HTMLCanvasElement | null>(null);
  const grainLightRef = useRef<HTMLCanvasElement | null>(null);

  // Sync incoming external ripples (from heartbeat pulse / touch)
  useEffect(() => {
    if (!lastRipple) return;
    ripplesRef.current.push({
      x: lastRipple.x,
      y: lastRipple.y,
      age: 0,
      maxAge: lastRipple.kind === 'drum' ? 2.6 : 3.2,
      maxRadius: lastRipple.kind === 'drum' ? 0.52 : 0.34,
      kind: lastRipple.kind,
    });
    if (ripplesRef.current.length > 18) {
      ripplesRef.current.shift();
    }
  }, [lastRipple]);

  useEffect(() => {
    if (!treeRef.current) {
      treeRef.current = buildTreeStructure();
    }
    if (!grainDarkRef.current) {
      grainDarkRef.current = createGrainCanvas(true);
    }
    if (!grainLightRef.current) {
      grainLightRef.current = createGrainCanvas(false);
    }
    if (motesRef.current.length === 0) {
      for (let i = 0; i < 24; i++) {
        motesRef.current.push({
          x: Math.random(),
          y: Math.random(),
          vx: (Math.random() - 0.3) * 0.008,
          vy: (Math.random() - 0.5) * 0.006 - 0.002,
          size: 1.0 + Math.random() * 2.1,
          alpha: 0.14 + Math.random() * 0.28,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let smoothedBreath = 0.28;
    let grainPattern: CanvasPattern | null = null;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const gc = themeMode === 'dusk' ? grainDarkRef.current : grainLightRef.current;
      grainPattern = gc ? ctx.createPattern(gc, 'repeat') : null;
    };

    resize();
    window.addEventListener('resize', resize);

    // Deterministic outer ring angles representing quiet fellow breathers around earth
    const presencePoints = Array.from({ length: 14 }, (_, i) => ({
      angle: (i / 14) * Math.PI * 2 + (i % 2 === 0 ? 0.08 : -0.05),
      orbitScale: 0.88 + ((i * 37) % 100) / 310,
      phaseOffset: ((i * 19) % 100) / 100 * 0.9,
      size: 1.4 + (i % 3) * 0.55,
    }));

    const drawSharedPresence = (
      cx: number,
      cy: number,
      baseR: number,
      time: number,
      isDark: boolean
    ) => {
      if (!sharedPresence) return;
      // Quiet universal 10-second breathing wave (6 breaths/min)
      for (const p of presencePoints) {
        const wave = 0.5 + 0.5 * Math.sin(time * 0.6283 - p.phaseOffset);
        const orbit = baseR * (1.28 + p.orbitScale * 0.34) + wave * (prefersReduced ? 3 : 10);
        const px = cx + Math.cos(p.angle + time * 0.008) * orbit;
        const py = cy + Math.sin(p.angle + time * 0.008) * orbit * 0.86;

        const alpha = (isDark ? 0.14 : 0.18) + wave * (isDark ? 0.22 : 0.18);
        const glow = ctx.createRadialGradient(px, py, 0, px, py, p.size * 6.5);
        if (isDark) {
          glow.addColorStop(0, `rgba(232, 222, 200, ${alpha})`);
          glow.addColorStop(1, 'rgba(232, 222, 200, 0)');
        } else {
          glow.addColorStop(0, `rgba(88, 108, 86, ${alpha})`);
          glow.addColorStop(1, 'rgba(88, 108, 86, 0)');
        }
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(px, py, p.size * 6.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isDark
          ? `rgba(244, 238, 224, ${alpha * 1.15})`
          : `rgba(74, 92, 74, ${alpha * 1.15})`;
        ctx.beginPath();
        ctx.arc(px, py, p.size * (0.8 + wave * 0.28), 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const drawOrb = (
      cx: number,
      cy: number,
      minDim: number,
      breath: number,
      pulse: number,
      time: number,
      isDark: boolean
    ) => {
      const motionAmp = prefersReduced ? 0.2 : 1.0;
      const baseRadius = Math.min(minDim * 0.255, 195);
      const radius = baseRadius * (0.86 + breath * 0.26 + pulse * 0.045);

      // Gentle outer sanctuary halo
      const haloGrad = ctx.createRadialGradient(cx, cy, radius * 0.35, cx, cy, radius * 2.15);
      if (isDark) {
        haloGrad.addColorStop(0, `rgba(205, 194, 166, ${0.18 + breath * 0.08 + pulse * 0.05})`);
        haloGrad.addColorStop(0.45, `rgba(116, 138, 118, ${0.11 + breath * 0.05})`);
        haloGrad.addColorStop(1, 'rgba(20, 23, 20, 0)');
      } else {
        haloGrad.addColorStop(0, `rgba(166, 152, 120, ${0.16 + breath * 0.06 + pulse * 0.04})`);
        haloGrad.addColorStop(0.5, `rgba(104, 126, 102, ${0.09 + breath * 0.04})`);
        haloGrad.addColorStop(1, 'rgba(245, 242, 235, 0)');
      }
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 2.15, 0, Math.PI * 2);
      ctx.fill();

      // Draw soft concentric watercolor breathing veils (organic polar curves, never spiky)
      const layers = [
        { scale: 1.18, alpha: isDark ? 0.14 : 0.12, phase: 0.4, speed: 0.28, amp: 0.036 },
        { scale: 1.04, alpha: isDark ? 0.26 : 0.22, phase: 1.7, speed: 0.36, amp: 0.028 },
        { scale: 0.92, alpha: isDark ? 0.92 : 0.9, phase: 2.9, speed: 0.24, amp: 0.020 },
      ];

      for (let li = 0; li < layers.length; li++) {
        const layer = layers[li];
        const steps = 72;
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const theta = (i / steps) * Math.PI * 2;
          const wobble =
            Math.sin(theta * 2 + time * layer.speed + layer.phase) * layer.amp * 0.65 +
            Math.cos(theta * 3 - time * layer.speed * 0.72 + layer.phase) * layer.amp * 0.45 +
            Math.sin(theta * 4 + time * layer.speed * 0.4) * layer.amp * 0.22;
          const r = radius * layer.scale * (1 + wobble * motionAmp);
          const x = cx + Math.cos(theta) * r;
          const y = cy + Math.sin(theta) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();

        if (li < 2) {
          ctx.fillStyle = isDark
            ? `rgba(176, 189, 166, ${layer.alpha + breath * 0.04})`
            : `rgba(122, 138, 118, ${layer.alpha + breath * 0.03})`;
          ctx.fill();
        } else {
          // Primary luminous alabaster/stone body with gentle inner depth
          const offX = cx - radius * 0.22;
          const offY = cy - radius * 0.26;
          const bodyGrad = ctx.createRadialGradient(offX, offY, radius * 0.08, cx, cy, radius * 1.05);
          if (isDark) {
            bodyGrad.addColorStop(0, `rgba(246, 240, 224, ${0.95})`);
            bodyGrad.addColorStop(0.38, `rgba(218, 206, 182, ${0.86})`);
            bodyGrad.addColorStop(0.74, `rgba(116, 134, 115, ${0.68})`);
            bodyGrad.addColorStop(1, `rgba(48, 59, 49, ${0.42})`);
          } else {
            bodyGrad.addColorStop(0, `rgba(255, 253, 247, ${0.96})`);
            bodyGrad.addColorStop(0.42, `rgba(224, 217, 198, ${0.90})`);
            bodyGrad.addColorStop(0.78, `rgba(138, 154, 134, ${0.72})`);
            bodyGrad.addColorStop(1, `rgba(74, 92, 75, ${0.48})`);
          }
          ctx.fillStyle = bodyGrad;
          ctx.fill();

          // Soft hairline rim light for calm sculptural clarity
          ctx.strokeStyle = isDark
            ? `rgba(245, 238, 220, ${0.22 + breath * 0.14})`
            : `rgba(72, 86, 70, ${0.14 + breath * 0.08})`;
          ctx.lineWidth = 1;
          ctx.stroke();

          // Warm candlelit core answering each heartbeat drum
          const coreGrad = ctx.createRadialGradient(cx, cy + radius * 0.06, 0, cx, cy + radius * 0.06, radius * 0.65);
          if (isDark) {
            coreGrad.addColorStop(0, `rgba(252, 238, 208, ${0.18 + pulse * 0.34 + breath * 0.08})`);
            coreGrad.addColorStop(1, 'rgba(252, 238, 208, 0)');
          } else {
            coreGrad.addColorStop(0, `rgba(255, 246, 224, ${0.22 + pulse * 0.30 + breath * 0.08})`);
            coreGrad.addColorStop(1, 'rgba(255, 246, 224, 0)');
          }
          ctx.fillStyle = coreGrad;
          ctx.fill();
        }
      }

      // Whisper-soft horizon guide line marking breath ceiling calmly
      ctx.save();
      ctx.strokeStyle = isDark ? 'rgba(237, 233, 223, 0.07)' : 'rgba(36, 35, 31, 0.07)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius * 1.15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };

    const drawBranch = (
      node: BranchNode,
      x: number,
      y: number,
      parentSway: number,
      treeScale: number,
      time: number,
      windAmp: number,
      breath: number,
      pulse: number,
      isDark: boolean
    ) => {
      const swayFreq = 0.55 + node.depth * 0.22;
      const swayMag = (prefersReduced ? 0.008 : 0.025) * (0.35 + windAmp * 1.25) * (node.depth + 0.6) * 0.38;
      const breathSpread = node.depth > 0 ? (node.angle + Math.PI / 2) * breath * 0.07 : 0;
      const localSway =
        parentSway +
        Math.sin(time * swayFreq + node.depth * 1.3 + node.curveOffset * 10) * swayMag +
        Math.sin(time * 0.28 + node.angle * 3) * swayMag * 0.45 +
        breathSpread;

      const angle = node.angle + localSway;
      const len = treeScale * node.lengthRatio * (0.97 + breath * 0.045);
      const ex = x + Math.cos(angle) * len;
      const ey = y + Math.sin(angle) * len;

      const midX = (x + ex) * 0.5 - Math.sin(angle) * len * node.curveOffset;
      const midY = (y + ey) * 0.5 + Math.cos(angle) * len * node.curveOffset;

      const thickness = Math.max(1.2, treeScale * node.thicknessRatio);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(midX, midY, ex, ey);
      ctx.lineWidth = thickness;
      ctx.lineCap = 'round';
      ctx.strokeStyle = isDark
        ? `rgba(${104 - node.depth * 6}, ${98 - node.depth * 5}, ${88 - node.depth * 4}, ${0.88 - node.depth * 0.08})`
        : `rgba(${68 + node.depth * 6}, ${64 + node.depth * 5}, ${56 + node.depth * 4}, ${0.82 - node.depth * 0.08})`;
      ctx.stroke();

      if (node.hasLeaf) {
        // Soft painterly watercolor leaf clusters that brighten gently with breath & heartbeat
        const leafR = treeScale * 0.058 * node.leafRadius * (0.94 + breath * 0.1 + pulse * 0.04);
        const lg = ctx.createRadialGradient(ex - leafR * 0.15, ey - leafR * 0.2, 0, ex, ey, leafR);
        if (isDark) {
          const r = 132 + node.leafHueShift * 0.7;
          const g = 152 + node.leafHueShift * 0.6;
          const b = 128 + node.leafHueShift * 0.4;
          lg.addColorStop(0, `rgba(${Math.round(r + 38)}, ${Math.round(g + 34)}, ${Math.round(b + 24)}, ${0.28 + breath * 0.12 + pulse * 0.07})`);
          lg.addColorStop(0.6, `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${0.14 + breath * 0.06})`);
          lg.addColorStop(1, 'rgba(92, 112, 92, 0)');
        } else {
          const r = 84 + node.leafHueShift * 0.7;
          const g = 108 + node.leafHueShift * 0.6;
          const b = 82 + node.leafHueShift * 0.4;
          lg.addColorStop(0, `rgba(${Math.round(r + 22)}, ${Math.round(g + 26)}, ${Math.round(b + 16)}, ${0.24 + breath * 0.1 + pulse * 0.06})`);
          lg.addColorStop(0.65, `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${0.12 + breath * 0.05})`);
          lg.addColorStop(1, 'rgba(84, 108, 82, 0)');
        }
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(ex, ey, leafR, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const child of node.children) {
        drawBranch(child, ex, ey, localSway, treeScale, time, windAmp, breath, pulse, isDark);
      }
    };

    const drawTree = (
      cx: number,
      cy: number,
      minDim: number,
      breath: number,
      pulse: number,
      time: number,
      isDark: boolean
    ) => {
      const tree = treeRef.current;
      if (!tree) return;

      const treeScale = Math.min(minDim * 0.92, 560);
      const baseY = cy + treeScale * 0.28;

      // Dappled sanctuary backlight behind the canopy
      const canopyY = cy - treeScale * 0.06;
      const sunGrad = ctx.createRadialGradient(cx, canopyY, treeScale * 0.04, cx, canopyY, treeScale * 0.56);
      if (isDark) {
        sunGrad.addColorStop(0, `rgba(232, 220, 192, ${0.16 + breath * 0.09 + pulse * 0.06})`);
        sunGrad.addColorStop(0.55, `rgba(112, 134, 112, ${0.09 + breath * 0.04})`);
        sunGrad.addColorStop(1, 'rgba(20, 23, 20, 0)');
      } else {
        sunGrad.addColorStop(0, `rgba(255, 249, 232, ${0.42 + breath * 0.14 + pulse * 0.08})`);
        sunGrad.addColorStop(0.5, `rgba(176, 184, 162, ${0.14 + breath * 0.05})`);
        sunGrad.addColorStop(1, 'rgba(245, 242, 235, 0)');
      }
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(cx, canopyY, treeScale * 0.56, 0, Math.PI * 2);
      ctx.fill();

      // Gentle earth hill line beneath the roots
      ctx.save();
      const hillGrad = ctx.createLinearGradient(0, baseY - 12, 0, height);
      if (isDark) {
        hillGrad.addColorStop(0, 'rgba(42, 48, 41, 0.55)');
        hillGrad.addColorStop(0.4, 'rgba(20, 23, 20, 0.15)');
        hillGrad.addColorStop(1, 'rgba(20, 23, 20, 0)');
      } else {
        hillGrad.addColorStop(0, 'rgba(130, 124, 108, 0.18)');
        hillGrad.addColorStop(0.5, 'rgba(245, 242, 235, 0)');
        hillGrad.addColorStop(1, 'rgba(245, 242, 235, 0)');
      }
      ctx.fillStyle = hillGrad;
      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(0, baseY + 14);
      ctx.quadraticCurveTo(cx, baseY - 18, width, baseY + 14);
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Delicate grounded roots
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = isDark ? 'rgba(98, 92, 82, 0.42)' : 'rgba(72, 68, 58, 0.32)';
      const roots = [-0.14, -0.06, 0.05, 0.15];
      for (const rOff of roots) {
        ctx.lineWidth = Math.max(1.5, treeScale * 0.008);
        ctx.beginPath();
        ctx.moveTo(cx, baseY - 4);
        ctx.quadraticCurveTo(cx + treeScale * rOff * 0.5, baseY + 4, cx + treeScale * rOff, baseY + 8);
        ctx.stroke();
      }
      ctx.restore();

      // Draw recursive wind-swayed branches and foliage
      const windAmp = 0.25 + windIntensity * 0.95;
      drawBranch(tree, cx, baseY, 0, treeScale, time, windAmp, breath, pulse, isDark);
    };

    const drawRipples = (minDim: number, dt: number, isDark: boolean) => {
      const next: ActiveRipple[] = [];
      for (const r of ripplesRef.current) {
        r.age += dt;
        if (r.age >= r.maxAge) continue;
        next.push(r);

        const p = r.age / r.maxAge;
        const ease = 1 - Math.pow(1 - p, 3);
        const rx = r.x * width;
        const ry = r.y * height;
        const rad = minDim * (0.03 + r.maxRadius * ease);
        const alpha = (1 - p) * (1 - p) * (r.kind === 'drum' ? 0.28 : 0.42);

        ctx.save();
        ctx.beginPath();
        ctx.arc(rx, ry, rad, 0, Math.PI * 2);
        ctx.lineWidth = r.kind === 'drum' ? 1.4 : 1.1;
        if (r.kind === 'drum') {
          ctx.strokeStyle = isDark
            ? `rgba(218, 200, 166, ${alpha})`
            : `rgba(118, 102, 74, ${alpha})`;
        } else {
          ctx.strokeStyle = isDark
            ? `rgba(232, 228, 214, ${alpha})`
            : `rgba(74, 94, 74, ${alpha})`;
        }
        ctx.stroke();

        // Soft secondary echo ring for tactile water feel
        if (p > 0.08 && r.kind !== 'drum') {
          const rad2 = rad * 0.72;
          ctx.beginPath();
          ctx.arc(rx, ry, rad2, 0, Math.PI * 2);
          ctx.lineWidth = 0.75;
          ctx.strokeStyle = isDark
            ? `rgba(182, 198, 178, ${alpha * 0.52})`
            : `rgba(96, 114, 94, ${alpha * 0.48})`;
          ctx.stroke();
        }
        ctx.restore();
      }
      ripplesRef.current = next;
    };

    const drawMotes = (dt: number, time: number, isDark: boolean) => {
      if (prefersReduced) return;
      const windPush = (0.2 + windIntensity * 1.4) * dt * 0.012;
      for (const m of motesRef.current) {
        m.x += m.vx * dt + windPush;
        m.y += m.vy * dt + Math.sin(time * 0.45 + m.phase) * 0.002 * dt;
        if (m.x > 1.04) m.x = -0.04;
        if (m.x < -0.04) m.x = 1.04;
        if (m.y > 1.04) m.y = -0.04;
        if (m.y < -0.04) m.y = 1.04;

        const twinkle = 0.55 + 0.45 * Math.sin(time * 0.8 + m.phase);
        const alpha = m.alpha * twinkle * (isDark ? 0.82 : 0.55);
        ctx.fillStyle = isDark
          ? `rgba(232, 224, 202, ${alpha})`
          : `rgba(92, 102, 86, ${alpha})`;
        ctx.beginPath();
        ctx.arc(m.x * width, m.y * height, m.size, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      const isDark = themeMode === 'dusk';
      const minDim = Math.min(width, height);

      // Gentle ambient breath when idle so the sanctuary always feels quietly alive
      const targetBreath =
        sessionStatus === 'active'
          ? breathLevelRef.current
          : 0.36 + 0.24 * Math.sin(elapsed * 0.6283);
      smoothedBreath += (targetBreath - smoothedBreath) * Math.min(1, dt * 4.2);

      // Soft exponential decay for heartbeat glow
      pulseGlowRef.current = Math.max(0, pulseGlowRef.current - dt * 1.45);
      const pulse = pulseGlowRef.current;

      // Soft gravitational drift toward touch
      const ptr = pointerRef.current;
      ptr.x += (ptr.targetX - ptr.x) * Math.min(1, dt * 2.4);
      ptr.y += (ptr.targetY - ptr.y) * Math.min(1, dt * 2.4);
      const driftX = (ptr.x - 0.5) * 18;
      const driftY = (ptr.y - 0.5) * 14;

      const cx = width * 0.5 + driftX;
      // Slightly elevated above center so thumb controls never crowd the centerpiece
      const cy = height * (visualMode === 'tree' ? 0.49 : 0.46) + driftY;

      // Warm deep background canvas
      const bgGrad = ctx.createRadialGradient(
        cx,
        cy,
        minDim * 0.05,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.85
      );
      if (isDark) {
        bgGrad.addColorStop(0, '#1d221d');
        bgGrad.addColorStop(0.55, '#151815');
        bgGrad.addColorStop(1, '#0f120f');
      } else {
        bgGrad.addColorStop(0, '#faf7f1');
        bgGrad.addColorStop(0.6, '#f3efe6');
        bgGrad.addColorStop(1, '#e8e2d5');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      drawMotes(dt, elapsed, isDark);

      const presenceBaseR = Math.min(minDim * 0.255, 195);
      drawSharedPresence(cx, cy, presenceBaseR, elapsed, isDark);

      if (visualMode === 'orb') {
        drawOrb(cx, cy, minDim, smoothedBreath, pulse, elapsed, isDark);
      } else {
        drawTree(cx, cy, minDim, smoothedBreath, pulse, elapsed, isDark);
      }

      drawRipples(minDim, dt, isDark);

      // Subtle tactile paper/linen grain layer
      if (grainPattern) {
        ctx.save();
        ctx.fillStyle = grainPattern;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [visualMode, themeMode, sessionStatus, windIntensity, sharedPresence, breathLevelRef, pulseGlowRef]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    pointerRef.current.targetX = nx;
    pointerRef.current.targetY = ny;
    pointerRef.current.active = true;
    onCanvasTap(nx, ny);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    pointerRef.current.targetX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    pointerRef.current.targetY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
  };

  const handlePointerLeave = () => {
    pointerRef.current.targetX = 0.5;
    pointerRef.current.targetY = 0.5;
    pointerRef.current.active = false;
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      aria-label={
        visualMode === 'orb'
          ? 'Interactive breathing light orb. Tap anywhere to create a ripple and warm harmonic tone.'
          : 'Interactive wind-swayed tree. Tap anywhere to create a ripple and warm harmonic tone.'
      }
      className="fixed inset-0 h-full w-full touch-none select-none cursor-pointer"
    />
  );
};
