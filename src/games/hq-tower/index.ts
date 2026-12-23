import * as THREE from 'three';
import type {
  MiniGameContext,
  MiniGameFactory,
  MiniGameInstance,
  TimeOfDay,
} from '../../types/world';

interface StackBlock {
  mesh: THREE.Group;
  x: number;
  z: number;
  w: number;
  d: number;
  y: number;
  perfect: boolean;
  label: string;
}

interface FallingSlice {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  life: number;
}

interface ParticleCube {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface ShockRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface MilestoneEntry {
  floor: number;
  title: string;
  detail: string;
  tag: string;
}

const TARGET_FLOORS = 6;
const BLOCK_HEIGHT = 0.62;
const BASE_SIZE = 3.6;
const PERFECT_TOLERANCE = 0.22;
const MIN_DIM = 0.45;
const SLIDE_BOUND = 4.9;

const TIER_COLORS = [
  { main: 0x0284c7, rim: 0x7dd3fc },
  { main: 0x0ea5e9, rim: 0xbae6fd },
  { main: 0x38bdf8, rim: 0xe0f2fe },
  { main: 0x6366f1, rim: 0xc7d2fe },
  { main: 0x8b5cf6, rim: 0xddd6fe },
  { main: 0xf59e0b, rim: 0xfde68a },
  { main: 0x10b981, rim: 0xa7f3d0 },
];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSkyPalette(time: TimeOfDay): { top: string; mid: string; bottom: string; fog: number; sun: number; amb: number; starAlpha: number } {
  if (time === 'day') {
    return { top: '#0c4a6e', mid: '#0284c7', bottom: '#bae6fd', fog: 0x3898c8, sun: 0xfff8e7, amb: 0x99d6f5, starAlpha: 0.15 };
  }
  if (time === 'dusk') {
    return { top: '#1e1b4b', mid: '#4c1d95', bottom: '#f97316', fog: 0x3b2259, sun: 0xfdba74, amb: 0x9d7bd8, starAlpha: 0.65 };
  }
  return { top: '#020617', mid: '#0c1f45', bottom: '#1e3a6e', fog: 0x091633, sun: 0x93c5fd, amb: 0x4f78c4, starAlpha: 1.0 };
}

function createSkyTexture(time: TimeOfDay): THREE.CanvasTexture {
  const pal = getSkyPalette(time);
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, pal.top);
    grad.addColorStop(0.55, pal.mid);
    grad.addColorStop(1, pal.bottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 4, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWindowTexture(accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 128, 32);
    for (let i = 0; i < 12; i++) {
      const lit = (i * 7 + 3) % 3 !== 0;
      ctx.fillStyle = lit ? accentHex : 'rgba(148,163,184,0.18)';
      ctx.globalAlpha = lit ? 0.85 : 0.4;
      ctx.fillRect(6 + i * 10, 7, 6, 18);
    }
    ctx.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function disposeObject(obj: THREE.Object3D, skipTextures?: Set<THREE.Texture>): void {
  obj.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (mat) {
      const mats = Array.isArray(mat) ? mat : [mat];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        if (std.map && !skipTextures?.has(std.map)) std.map.dispose();
        if (std.emissiveMap && !skipTextures?.has(std.emissiveMap)) std.emissiveMap.dispose();
        if (std.alphaMap && !skipTextures?.has(std.alphaMap)) std.alphaMap.dispose();
        if (std.roughnessMap && !skipTextures?.has(std.roughnessMap)) std.roughnessMap.dispose();
        if (std.metalnessMap && !skipTextures?.has(std.metalnessMap)) std.metalnessMap.dispose();
        m.dispose();
      }
    }
  });
}

function buildMilestones(ctx: MiniGameContext): MilestoneEntry[] {
  const { experience, name, headline, avatarTagline } = ctx.profile;
  const jobs = experience.filter((e) => !e.role.startsWith('Education ·'));
  const edu = experience.filter((e) => e.role.startsWith('Education ·'));

  // Climb chronologically from early field roots (#14) up toward leadership & Cloud Kitchen!
  const chronologicalJobs = [...jobs].reverse();
  const entries: MilestoneEntry[] = [];

  chronologicalJobs.forEach((job, idx) => {
    entries.push({
      floor: idx + 1,
      tag: `JOB #${chronologicalJobs.length - idx} · ${job.period}`,
      title: job.org.split('(')[0].trim(),
      detail: job.role,
    });
  });

  edu.forEach((ed) => {
    entries.push({
      floor: entries.length + 1,
      tag: `EDUCATION · ${ed.period}`,
      title: ed.org,
      detail: ed.role.replace(/^Education ·\s*/, ''),
    });
  });

  if (entries.length === 0) {
    entries.push({ floor: 1, tag: 'ORIGIN', title: name, detail: headline });
  }
  entries.push({
    floor: entries.length + 1,
    tag: 'SUMMIT',
    title: `${name} — Horizon`,
    detail: avatarTagline,
  });

  return entries;
}

const SCOPED_CSS = `
.hq-root {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #040918;
  color: #f1f5f9;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  user-select: none;
  touch-action: manipulation;
}
.hq-viewport {
  position: absolute;
  inset: 0;
  cursor: pointer;
}
.hq-viewport canvas {
  display: block;
  width: 100% !important;
  height: 100% !important;
}
.hq-hud {
  position: absolute;
  top: 12px;
  left: 12px;
  right: 12px;
  z-index: 4;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  pointer-events: none;
}
.hq-hud-group {
  display: flex;
  align-items: center;
  gap: 8px;
  pointer-events: auto;
}
.hq-stat {
  min-width: 62px;
  padding: 6px 12px;
  border-radius: 12px;
  background: rgba(6, 16, 36, 0.72);
  border: 1px solid rgba(56, 189, 248, 0.35);
  backdrop-filter: blur(10px);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.25);
}
.hq-stat-label {
  display: block;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #7dd3fc;
}
.hq-stat-val {
  font-size: 16px;
  font-weight: 800;
  color: #ffffff;
  font-variant-numeric: tabular-nums;
}
.hq-stat-val.hq-gold {
  color: #fbbf24;
}
.hq-combo-banner {
  position: absolute;
  top: 72px;
  left: 50%;
  transform: translateX(-50%) scale(0.85);
  z-index: 5;
  padding: 6px 18px;
  border-radius: 999px;
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.92), rgba(56, 189, 248, 0.92));
  color: #061024;
  font-size: 13px;
  font-weight: 900;
  letter-spacing: 0.08em;
  box-shadow: 0 0 28px rgba(251, 191, 36, 0.65);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s ease, transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}
.hq-combo-banner.hq-show {
  opacity: 1;
  transform: translateX(-50%) scale(1);
}
.hq-milestone-pop {
  position: absolute;
  top: 74px;
  right: 14px;
  z-index: 5;
  max-width: 265px;
  padding: 11px 14px;
  border-radius: 14px;
  background: rgba(6, 18, 42, 0.86);
  border: 1px solid rgba(56, 189, 248, 0.55);
  backdrop-filter: blur(12px);
  box-shadow: 0 12px 32px rgba(2, 132, 199, 0.32);
  transform: translateX(125%);
  opacity: 0;
  transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.28s ease;
  pointer-events: none;
}
.hq-milestone-pop.hq-show {
  transform: translateX(0);
  opacity: 1;
}
.hq-mp-tag {
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #38bdf8;
}
.hq-mp-title {
  font-size: 13.5px;
  font-weight: 800;
  color: #ffffff;
  margin-top: 2px;
}
.hq-mp-detail {
  font-size: 11.5px;
  color: #cbd5e1;
  margin-top: 2px;
  line-height: 1.3;
}
.hq-bottom-bar {
  position: absolute;
  bottom: 14px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 4;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 7px 14px;
  border-radius: 999px;
  background: rgba(6, 16, 36, 0.72);
  border: 1px solid rgba(56, 189, 248, 0.3);
  backdrop-filter: blur(10px);
  font-size: 12px;
  color: #bae6fd;
  white-space: nowrap;
}
.hq-drop-btn {
  padding: 7px 18px;
  border-radius: 999px;
  border: 1px solid rgba(125, 211, 252, 0.7);
  background: linear-gradient(135deg, #0ea5e9, #6366f1);
  color: #ffffff;
  font-weight: 800;
  font-size: 12px;
  letter-spacing: 0.06em;
  cursor: pointer;
  box-shadow: 0 4px 16px rgba(14, 165, 233, 0.45);
  transition: transform 0.12s ease;
}
.hq-drop-btn:active {
  transform: scale(0.94);
}
.hq-overlay {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(3, 9, 24, 0.68);
  backdrop-filter: blur(8px);
}
.hq-overlay.hq-hidden {
  display: none;
}
.hq-card {
  width: 100%;
  max-width: 470px;
  max-height: 92%;
  overflow-y: auto;
  padding: 24px 22px;
  border-radius: 20px;
  background: linear-gradient(160deg, rgba(10, 26, 56, 0.94), rgba(6, 13, 30, 0.97));
  border: 1px solid rgba(56, 189, 248, 0.48);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.62), 0 0 40px rgba(56, 189, 248, 0.2);
  text-align: center;
}
.hq-card.hq-win {
  border-color: rgba(251, 191, 36, 0.75);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65), 0 0 44px rgba(251, 191, 36, 0.26);
}
.hq-badge-icon {
  font-size: 42px;
  line-height: 1;
  margin-bottom: 8px;
}
.hq-title {
  margin: 0;
  font-size: 27px;
  font-weight: 900;
  letter-spacing: -0.02em;
  background: linear-gradient(90deg, #7dd3fc, #c4b5fd);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.hq-title.hq-win-title {
  background: linear-gradient(90deg, #fde68a, #38bdf8);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.hq-subtitle {
  margin: 8px 0 14px;
  font-size: 13.5px;
  line-height: 1.45;
  color: #cbd5e1;
}
.hq-score-summary {
  display: flex;
  justify-content: center;
  gap: 12px;
  margin: 12px 0;
}
.hq-mini-box {
  padding: 8px 14px;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.85);
  border: 1px solid rgba(148, 163, 184, 0.25);
}
.hq-mini-box small {
  display: block;
  font-size: 9.5px;
  color: #94a3b8;
  text-transform: uppercase;
  letter-spacing: 0.08em;
}
.hq-mini-box strong {
  font-size: 20px;
  color: #f8fafc;
}
.hq-timeline {
  text-align: left;
  margin: 12px 0 14px;
  padding: 10px 12px;
  border-radius: 14px;
  background: rgba(4, 12, 28, 0.78);
  border: 1px solid rgba(56, 189, 248, 0.25);
  max-height: 175px;
  overflow-y: auto;
}
.hq-timeline-item {
  display: flex;
  gap: 8px;
  padding: 5px 0;
  border-bottom: 1px solid rgba(148, 163, 184, 0.14);
  font-size: 11.5px;
}
.hq-timeline-item:last-child {
  border-bottom: none;
}
.hq-tl-floor {
  color: #fbbf24;
  font-weight: 800;
  min-width: 28px;
}
.hq-tl-text strong {
  color: #f1f5f9;
}
.hq-tl-text span {
  display: block;
  color: #94a3b8;
  font-size: 10.5px;
  line-height: 1.3;
}
.hq-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-top: 14px;
}
.hq-btn {
  padding: 10px 20px;
  border-radius: 12px;
  border: 1px solid transparent;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.12s ease, box-shadow 0.18s ease;
}
.hq-btn:active {
  transform: scale(0.96);
}
.hq-btn-primary {
  background: linear-gradient(135deg, #0ea5e9, #6366f1);
  color: #ffffff;
  box-shadow: 0 6px 20px rgba(14, 165, 233, 0.42);
}
.hq-btn-gold {
  background: linear-gradient(135deg, #f59e0b, #0ea5e9);
  color: #ffffff;
  box-shadow: 0 6px 20px rgba(245, 158, 11, 0.4);
}
.hq-btn-ghost {
  background: rgba(15, 23, 42, 0.78);
  border-color: rgba(148, 163, 184, 0.35);
  color: #e2e8f0;
}
@media (max-width: 560px) {
  .hq-milestone-pop {
    top: 72px;
    left: 10px;
    right: 10px;
    max-width: none;
  }
  .hq-bottom-bar span {
    display: none;
  }
  .hq-title {
    font-size: 22px;
  }
}
`;

export const createGame: MiniGameFactory = (ctx: MiniGameContext): MiniGameInstance => {
  const milestones = buildMilestones(ctx);
  let destroyed = false;
  let rafId = 0;
  let resizeObserver: ResizeObserver | null = null;
  let milestoneTimer = 0;
  let comboTimer = 0;
  let gameOverTimer = 0;
  let lastTime = 0;
  let elapsed = 0;

  // Game state
  type Phase = 'title' | 'playing' | 'won' | 'gameover';
  let phase: Phase = 'title';
  let endlessMode = false;
  let winReported = false;
  let bestScoreSession = 0;
  let score = 0;
  let combo = 0;
  let bestCombo = 0;
  let perfectCount = 0;
  let floorReached = 0;
  let shakeTime = 0;
  let shakeMag = 0;
  let camTargetY = 5.4;
  let camAngleOffset = 0;

  // Three.js objects
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let towerGroup: THREE.Group | null = null;
  let envGroup: THREE.Group | null = null;
  let haloRing: THREE.Mesh | null = null;
  let activeGuide: THREE.Mesh | null = null;
  let activeBlock: {
    group: THREE.Group;
    axis: 'x' | 'z';
    x: number;
    z: number;
    w: number;
    d: number;
    dir: number;
    speed: number;
  } | null = null;
  let coreBeam: THREE.Mesh | null = null;
  let clouds: THREE.Group[] = [];
  let floatingIslands: THREE.Group[] = [];

  let stack: StackBlock[] = [];
  let slices: FallingSlice[] = [];
  let particles: ParticleCube[] = [];
  let rings: ShockRing[] = [];
  const windowTexCache = new Map<number, THREE.CanvasTexture>();
  const cachedTexSet = new Set<THREE.Texture>();
  const particleGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);

  // DOM
  const root = document.createElement('div');
  root.className = 'hq-root';
  root.innerHTML = `
    <style>${SCOPED_CSS}</style>
    <div class="hq-viewport" data-hq="viewport"></div>
    <div class="hq-hud">
      <div class="hq-hud-group">
        <div class="hq-stat">
          <span class="hq-stat-label">Floor</span>
          <span class="hq-stat-val" data-hq="floor">0 / ${TARGET_FLOORS}</span>
        </div>
        <div class="hq-stat">
          <span class="hq-stat-label">Score</span>
          <span class="hq-stat-val hq-gold" data-hq="score">0</span>
        </div>
        <div class="hq-stat">
          <span class="hq-stat-label">Streak</span>
          <span class="hq-stat-val" data-hq="combo">x1</span>
        </div>
      </div>
      <div class="hq-hud-group">
        <button class="hq-btn hq-btn-ghost" type="button" data-hq="exit-hud" style="padding:7px 14px;font-size:12px;">Exit</button>
      </div>
    </div>
    <div class="hq-combo-banner" data-hq="combo-banner">PERFECT SNAP!</div>
    <div class="hq-milestone-pop" data-hq="milestone-pop">
      <div class="hq-mp-tag" data-hq="mp-tag">Floor 1</div>
      <div class="hq-mp-title" data-hq="mp-title"></div>
      <div class="hq-mp-detail" data-hq="mp-detail"></div>
    </div>
    <div class="hq-bottom-bar">
      <span>Space / Click / Tap to lock 3D deck</span>
      <button class="hq-drop-btn" type="button" data-hq="drop-btn">LOCK DECK</button>
    </div>
    <div class="hq-overlay" data-hq="title-overlay">
      <div class="hq-card">
        <div class="hq-badge-icon">${escapeHtml(ctx.building.icon)}</div>
        <h2 class="hq-title">${escapeHtml(ctx.building.miniGameTitle)} 3D</h2>
        <p class="hq-subtitle">
          Stack glowing antigravity sky-decks in 3D! Press <strong>Space</strong> or <strong>Click/Tap</strong> to align each floor. Reach <strong>Floor ${TARGET_FLOORS}</strong> to unlock the badge and climb through all <strong>14 real jobs</strong>!
        </p>
        <div class="hq-actions">
          <button class="hq-btn hq-btn-primary" type="button" data-hq="play">Play 3D</button>
          <button class="hq-btn hq-btn-ghost" type="button" data-hq="exit">Exit</button>
        </div>
      </div>
    </div>
    <div class="hq-overlay hq-hidden" data-hq="result-overlay">
      <div class="hq-card" data-hq="result-card">
        <div class="hq-badge-icon" data-hq="res-icon">🏅</div>
        <h2 class="hq-title" data-hq="res-title">Victory!</h2>
        <p class="hq-subtitle" data-hq="res-subtitle"></p>
        <div class="hq-score-summary">
          <div class="hq-mini-box"><small>Score</small><strong data-hq="res-score">0</strong></div>
          <div class="hq-mini-box"><small>Floor</small><strong data-hq="res-floor">0</strong></div>
          <div class="hq-mini-box"><small>Perfects</small><strong data-hq="res-perfects">0</strong></div>
        </div>
        <div class="hq-timeline" data-hq="res-timeline"></div>
        <div class="hq-actions" data-hq="res-actions"></div>
      </div>
    </div>
  `;

  const q = <T extends HTMLElement>(sel: string): T => root.querySelector(`[data-hq="${sel}"]`) as T;
  const viewportEl = q<HTMLDivElement>('viewport');
  const floorEl = q<HTMLSpanElement>('floor');
  const scoreEl = q<HTMLSpanElement>('score');
  const comboEl = q<HTMLSpanElement>('combo');
  const comboBanner = q<HTMLDivElement>('combo-banner');
  const milestonePop = q<HTMLDivElement>('milestone-pop');
  const mpTag = q<HTMLDivElement>('mp-tag');
  const mpTitle = q<HTMLDivElement>('mp-title');
  const mpDetail = q<HTMLDivElement>('mp-detail');
  const titleOverlay = q<HTMLDivElement>('title-overlay');
  const resultOverlay = q<HTMLDivElement>('result-overlay');
  const resultCard = q<HTMLDivElement>('result-card');
  const resIcon = q<HTMLDivElement>('res-icon');
  const resTitle = q<HTMLHeadingElement>('res-title');
  const resSubtitle = q<HTMLParagraphElement>('res-subtitle');
  const resScore = q<HTMLElement>('res-score');
  const resFloor = q<HTMLElement>('res-floor');
  const resPerfects = q<HTMLElement>('res-perfects');
  const resTimeline = q<HTMLDivElement>('res-timeline');
  const resActions = q<HTMLDivElement>('res-actions');

  function getWindowTex(colorHex: number): THREE.CanvasTexture {
    let tex = windowTexCache.get(colorHex);
    if (!tex) {
      tex = createWindowTexture(`#${colorHex.toString(16).padStart(6, '0')}`);
      windowTexCache.set(colorHex, tex);
      cachedTexSet.add(tex);
    }
    return tex;
  }

  function createBlockGroup(w: number, d: number, colorHex: number, rimHex: number, isPerfect = false): THREE.Group {
    const group = new THREE.Group();
    const sideMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      map: getWindowTex(rimHex),
      roughness: 0.28,
      metalness: 0.42,
      emissive: new THREE.Color(isPerfect ? 0xfbbf24 : colorHex),
      emissiveIntensity: isPerfect ? 0.38 : 0.22,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: isPerfect ? 0xfef08a : rimHex,
      roughness: 0.22,
      metalness: 0.35,
      emissive: new THREE.Color(isPerfect ? 0xf59e0b : colorHex),
      emissiveIntensity: isPerfect ? 0.32 : 0.14,
    });
    const geo = new THREE.BoxGeometry(w, BLOCK_HEIGHT, d);
    const mesh = new THREE.Mesh(geo, [sideMat, sideMat, capMat, capMat, sideMat, sideMat]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    const edgesGeo = new THREE.EdgesGeometry(geo);
    const edges = new THREE.LineSegments(
      edgesGeo,
      new THREE.LineBasicMaterial({ color: isPerfect ? 0xfde047 : 0xe0f2fe, transparent: true, opacity: isPerfect ? 0.95 : 0.55 }),
    );
    group.add(edges);
    return group;
  }

  function updateHud(): void {
    floorEl.textContent = endlessMode
      ? `${floorReached} ★`
      : `${Math.min(floorReached, TARGET_FLOORS)} / ${TARGET_FLOORS}`;
    scoreEl.textContent = String(Math.round(score));
    comboEl.textContent = `x${Math.max(1, combo + 1)}`;
  }

  function showMilestone(entry: MilestoneEntry): void {
    mpTag.textContent = entry.tag;
    mpTitle.textContent = entry.title;
    mpDetail.textContent = entry.detail;
    milestonePop.classList.add('hq-show');
    if (milestoneTimer) window.clearTimeout(milestoneTimer);
    milestoneTimer = window.setTimeout(() => milestonePop.classList.remove('hq-show'), 3200);
  }

  function flashCombo(text: string): void {
    comboBanner.textContent = text;
    comboBanner.classList.add('hq-show');
    if (comboTimer) window.clearTimeout(comboTimer);
    comboTimer = window.setTimeout(() => comboBanner.classList.remove('hq-show'), 950);
  }

  function spawnParticles(x: number, y: number, z: number, color: number, count: number, speed = 5.5): void {
    if (!scene) return;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(particleGeo, mat);
      mesh.position.set(x, y, z);
      const a = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * speed;
      scene.add(mesh);
      particles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: 1.5 + Math.random() * 4.5,
        vz: Math.sin(a) * spd,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.45,
      });
    }
  }

  function spawnShockRing(x: number, y: number, z: number, color: number, radius: number): void {
    if (!scene) return;
    const geo = new THREE.TorusGeometry(radius, 0.08, 10, 40);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    rings.push({ mesh, life: 0, maxLife: 0.58 });
  }

  function spawnSlice(x: number, y: number, z: number, w: number, d: number, color: number, vx: number, vz: number): void {
    if (!scene) return;
    const geo = new THREE.BoxGeometry(Math.max(0.08, w), BLOCK_HEIGHT * 0.94, Math.max(0.08, d));
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.35,
      metalness: 0.3,
      emissive: new THREE.Color(color),
      emissiveIntensity: 0.2,
      transparent: true,
      opacity: 0.96,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    slices.push({
      mesh,
      vx,
      vy: 1.2,
      vz,
      rx: (Math.random() - 0.5) * 3.8,
      ry: (Math.random() - 0.5) * 2.5,
      rz: (Math.random() - 0.5) * 3.8,
      life: 0,
    });
  }

  function clearTower(): void {
    if (!towerGroup || !scene) return;
    while (towerGroup.children.length > 0) {
      const child = towerGroup.children[0];
      towerGroup.remove(child);
      disposeObject(child, cachedTexSet);
    }
    if (activeBlock) {
      scene.remove(activeBlock.group);
      disposeObject(activeBlock.group, cachedTexSet);
      activeBlock = null;
    }
    if (activeGuide) {
      scene.remove(activeGuide);
      disposeObject(activeGuide, cachedTexSet);
      activeGuide = null;
    }
    for (const s of slices) {
      scene.remove(s.mesh);
      disposeObject(s.mesh, cachedTexSet);
    }
    slices = [];
    for (const p of particles) {
      scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    particles = [];
    for (const r of rings) {
      scene.remove(r.mesh);
      disposeObject(r.mesh, cachedTexSet);
    }
    rings = [];
    stack = [];
  }

  function addBasePad(): void {
    if (!towerGroup) return;
    const baseGroup = new THREE.Group();
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(BASE_SIZE + 0.5, 0.9, BASE_SIZE + 0.5),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.65 }),
    );
    plinth.position.y = -0.18;
    plinth.receiveShadow = true;
    baseGroup.add(plinth);

    const glowRim = new THREE.Mesh(
      new THREE.BoxGeometry(BASE_SIZE + 0.7, 0.14, BASE_SIZE + 0.7),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.75 }),
    );
    glowRim.position.y = 0.24;
    baseGroup.add(glowRim);

    const topDeck = createBlockGroup(BASE_SIZE, BASE_SIZE, 0x1e3a5f, 0x7dd3fc, false);
    topDeck.position.y = BLOCK_HEIGHT / 2;
    baseGroup.add(topDeck);

    towerGroup.add(baseGroup);
    stack.push({
      mesh: baseGroup,
      x: 0,
      z: 0,
      w: BASE_SIZE,
      d: BASE_SIZE,
      y: BLOCK_HEIGHT / 2,
      perfect: false,
      label: 'LAUNCH PAD',
    });
  }

  function spawnMovingBlock(): void {
    if (!scene) return;
    const prev = stack[stack.length - 1];
    const nextFloor = stack.length;
    const tier = TIER_COLORS[(nextFloor - 1) % TIER_COLORS.length];
    const axis: 'x' | 'z' = nextFloor % 2 === 1 ? 'x' : 'z';
    const startSign = nextFloor % 4 < 2 ? -1 : 1;
    const startX = axis === 'x' ? startSign * SLIDE_BOUND : prev.x;
    const startZ = axis === 'z' ? startSign * SLIDE_BOUND : prev.z;
    const y = (nextFloor + 0.5) * BLOCK_HEIGHT;

    const group = createBlockGroup(prev.w, prev.d, tier.main, tier.rim, false);
    group.position.set(startX, y, startZ);
    scene.add(group);

    // Translucent alignment drop-guide directly onto top of previous deck
    if (activeGuide) {
      scene.remove(activeGuide);
      disposeObject(activeGuide);
    }
    activeGuide = new THREE.Mesh(
      new THREE.BoxGeometry(prev.w, 0.04, prev.d),
      new THREE.MeshBasicMaterial({ color: tier.rim, transparent: true, opacity: 0.22 }),
    );
    activeGuide.position.set(prev.x, prev.y + BLOCK_HEIGHT / 2 + 0.025, prev.z);
    scene.add(activeGuide);

    activeBlock = {
      group,
      axis,
      x: startX,
      z: startZ,
      w: prev.w,
      d: prev.d,
      dir: -startSign,
      speed: 4.1 + Math.min(nextFloor * 0.34, 4.2),
    };
  }

  function resetGame(): void {
    if (!scene) return;
    phase = 'playing';
    endlessMode = false;
    winReported = false;
    bestScoreSession = 0;
    score = 0;
    combo = 0;
    bestCombo = 0;
    perfectCount = 0;
    floorReached = 0;
    shakeTime = 0;
    camTargetY = 4.6;
    milestonePop.classList.remove('hq-show');
    comboBanner.classList.remove('hq-show');

    clearTower();
    addBasePad();
    spawnMovingBlock();
    updateHud();

    titleOverlay.classList.add('hq-hidden');
    resultOverlay.classList.add('hq-hidden');
  }

  function renderTimelineHtml(list: MilestoneEntry[]): string {
    return list
      .map(
        (m) => `
        <div class="hq-timeline-item">
          <div class="hq-tl-floor">F${m.floor}</div>
          <div class="hq-tl-text">
            <strong>${escapeHtml(m.title)}</strong>
            <span>${escapeHtml(m.detail)}</span>
          </div>
        </div>`,
      )
      .join('');
  }

  function showVictoryModal(): void {
    phase = 'won';
    if (activeBlock && scene) {
      scene.remove(activeBlock.group);
      disposeObject(activeBlock.group, cachedTexSet);
      activeBlock = null;
    }
    if (activeGuide && scene) {
      scene.remove(activeGuide);
      disposeObject(activeGuide);
      activeGuide = null;
    }
    ctx.sound.playVictory();
    const finalScore = Math.round(score);
    if (!winReported || finalScore > bestScoreSession) {
      winReported = true;
      bestScoreSession = finalScore;
      ctx.onComplete({
        buildingId: ctx.building.id,
        score: finalScore,
        maxScore: 3000,
        won: true,
        badgeTitle: ctx.building.badgeTitle,
        summary: `Stacked 3D HQ Tower to Floor ${floorReached} (${perfectCount} perfect snaps)!`,
      });
    }

    resultCard.className = 'hq-card hq-win';
    resIcon.textContent = '🏅';
    resTitle.className = 'hq-title hq-win-title';
    resTitle.textContent = `${ctx.building.badgeTitle} Unlocked!`;
    resSubtitle.textContent = `You reached Floor ${floorReached}! Keep climbing in Endless mode to unlock all ${milestones.length} career & education milestones!`;
    resScore.textContent = String(finalScore);
    resFloor.textContent = String(floorReached);
    resPerfects.textContent = String(perfectCount);

    resTimeline.style.display = 'block';
    resTimeline.innerHTML = renderTimelineHtml(milestones);

    resActions.innerHTML = `
      <button class="hq-btn hq-btn-gold" type="button" data-res="endless">Endless Climb</button>
      <button class="hq-btn hq-btn-primary" type="button" data-res="again">Play Again</button>
      <button class="hq-btn hq-btn-ghost" type="button" data-res="world">Back to World</button>
    `;
    resultOverlay.classList.remove('hq-hidden');
  }

  function showGameOverModal(): void {
    phase = 'gameover';
    const finalScore = Math.round(score);

    if (endlessMode || winReported) {
      if (finalScore > bestScoreSession) {
        bestScoreSession = finalScore;
        ctx.onComplete({
          buildingId: ctx.building.id,
          score: finalScore,
          maxScore: 3000,
          won: true,
          badgeTitle: ctx.building.badgeTitle,
          summary: `Endless 3D Ascent reached Floor ${floorReached} (${perfectCount} perfects).`,
        });
      }
      resultCard.className = 'hq-card hq-win';
      resIcon.textContent = '🚀';
      resTitle.className = 'hq-title hq-win-title';
      resTitle.textContent = 'Skyline Run Complete!';
      resSubtitle.textContent = `Your 3D climb peaked at Floor ${floorReached} with a best streak of x${bestCombo + 1}!`;
    } else {
      ctx.onComplete({
        buildingId: ctx.building.id,
        score: finalScore,
        maxScore: 3000,
        won: false,
        summary: `Reached Floor ${floorReached} of ${TARGET_FLOORS}.`,
      });
      resultCard.className = 'hq-card';
      resIcon.textContent = '⚡';
      resTitle.className = 'hq-title';
      resTitle.textContent = 'Deck Off-Alignment';
      resSubtitle.textContent = `You reached Floor ${floorReached} of ${TARGET_FLOORS}. Time your drop closer to snap!`;
    }

    resScore.textContent = String(finalScore);
    resFloor.textContent = String(floorReached);
    resPerfects.textContent = String(perfectCount);

    const unlocked = milestones.slice(0, Math.min(floorReached, milestones.length));
    if (unlocked.length > 0) {
      resTimeline.style.display = 'block';
      resTimeline.innerHTML = renderTimelineHtml(unlocked);
    } else {
      resTimeline.style.display = 'none';
    }

    resActions.innerHTML = `
      <button class="hq-btn hq-btn-primary" type="button" data-res="again">${endlessMode || winReported ? 'Play Again' : 'Retry'}</button>
      <button class="hq-btn hq-btn-ghost" type="button" data-res="world">Back to World</button>
    `;
    resultOverlay.classList.remove('hq-hidden');
  }

  function dropBlock(): void {
    if (phase !== 'playing' || !activeBlock || !towerGroup || !scene) return;
    const prev = stack[stack.length - 1];
    const curr = activeBlock;
    const floorNum = stack.length;
    const y = (floorNum + 0.5) * BLOCK_HEIGHT;
    const tier = TIER_COLORS[(floorNum - 1) % TIER_COLORS.length];

    const delta = curr.axis === 'x' ? curr.x - prev.x : curr.z - prev.z;
    const size = curr.axis === 'x' ? prev.w : prev.d;
    const overlap = size - Math.abs(delta);

    if (overlap <= 0) {
      // Total miss!
      ctx.sound.playError();
      shakeTime = 0.35;
      shakeMag = 0.38;
      spawnSlice(
        curr.x,
        y,
        curr.z,
        curr.w,
        curr.d,
        tier.main,
        curr.axis === 'x' ? curr.dir * 2.5 : 0,
        curr.axis === 'z' ? curr.dir * 2.5 : 0,
      );
      scene.remove(curr.group);
      disposeObject(curr.group, cachedTexSet);
      activeBlock = null;
      if (activeGuide) {
        scene.remove(activeGuide);
        disposeObject(activeGuide, cachedTexSet);
        activeGuide = null;
      }
      if (gameOverTimer) window.clearTimeout(gameOverTimer);
      gameOverTimer = window.setTimeout(() => {
        gameOverTimer = 0;
        if (!destroyed && phase === 'playing') showGameOverModal();
      }, 420);
      return;
    }

    let placedX = prev.x;
    let placedZ = prev.z;
    let placedW = prev.w;
    let placedD = prev.d;
    let isPerfect = false;

    if (Math.abs(delta) <= PERFECT_TOLERANCE) {
      isPerfect = true;
      combo += 1;
      bestCombo = Math.max(bestCombo, combo);
      perfectCount += 1;
      score += 200 + combo * 100;
      if (curr.axis === 'x') placedW = Math.min(BASE_SIZE, prev.w + 0.14);
      else placedD = Math.min(BASE_SIZE, prev.d + 0.14);
      ctx.sound.playScore();
      spawnShockRing(placedX, y - BLOCK_HEIGHT / 2 + 0.05, placedZ, 0xfde047, Math.max(placedW, placedD) * 0.62);
      spawnParticles(placedX, y, placedZ, 0xfde047, 18, 6.2);
      flashCombo(combo > 1 ? `PERFECT x${combo + 1}!` : 'PERFECT SNAP!');
    } else {
      combo = 0;
      score += 100 + Math.round((overlap / size) * 100);
      ctx.sound.playJump();

      const cutSize = Math.abs(delta);
      if (curr.axis === 'x') {
        placedW = Math.max(MIN_DIM, overlap);
        placedX = prev.x + delta / 2;
        const sliceX = delta > 0 ? placedX + placedW / 2 + cutSize / 2 : placedX - placedW / 2 - cutSize / 2;
        spawnSlice(sliceX, y, placedZ, cutSize, placedD, tier.main, delta > 0 ? 2.4 : -2.4, 0);
      } else {
        placedD = Math.max(MIN_DIM, overlap);
        placedZ = prev.z + delta / 2;
        const sliceZ = delta > 0 ? placedZ + placedD / 2 + cutSize / 2 : placedZ - placedD / 2 - cutSize / 2;
        spawnSlice(placedX, y, sliceZ, placedW, cutSize, tier.main, 0, delta > 0 ? 2.4 : -2.4);
      }
      spawnParticles(placedX, y, placedZ, tier.rim, 9, 4.0);
    }

    scene.remove(curr.group);
    disposeObject(curr.group, cachedTexSet);
    activeBlock = null;

    const placedGroup = createBlockGroup(placedW, placedD, tier.main, tier.rim, isPerfect);
    placedGroup.position.set(placedX, y, placedZ);
    towerGroup.add(placedGroup);

    const milestone = milestones[floorNum - 1];
    stack.push({
      mesh: placedGroup,
      x: placedX,
      z: placedZ,
      w: placedW,
      d: placedD,
      y,
      perfect: isPerfect,
      label: milestone ? milestone.title : `Floor ${floorNum}`,
    });

    floorReached = floorNum;
    camTargetY = y + 3.8;
    if (milestone) showMilestone(milestone);
    updateHud();

    if (floorNum === TARGET_FLOORS && !endlessMode) {
      spawnParticles(placedX, y + 0.6, placedZ, 0xfbbf24, 30, 7.5);
      spawnParticles(placedX, y + 0.6, placedZ, 0x38bdf8, 22, 6.8);
      spawnShockRing(placedX, y + 0.2, placedZ, 0x38bdf8, 3.2);
      showVictoryModal();
      return;
    }

    spawnMovingBlock();
  }

  function buildScene(): void {
    const timeOfDay = ctx.state.getState().timeOfDay;
    const pal = getSkyPalette(timeOfDay);

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(pal.fog, 0.017);

    const skyTex = createSkyTexture(timeOfDay);
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(95, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }),
    );
    scene.add(skyDome);

    // Stars
    const starCount = 240;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 45 + Math.random() * 40;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.6;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi) + 8;
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.35, transparent: true, opacity: pal.starAlpha, fog: false }),
    );
    scene.add(stars);

    camera = new THREE.PerspectiveCamera(42, 1, 0.1, 180);
    camera.position.set(10.5, 8.2, 10.5);
    camera.lookAt(0, 2.2, 0);

    // Lights
    const hemi = new THREE.HemisphereLight(pal.amb, 0x0f172a, 0.95);
    scene.add(hemi);

    const dir = new THREE.DirectionalLight(pal.sun, 1.55);
    dir.position.set(14, 24, 12);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    dir.shadow.camera.near = 2;
    dir.shadow.camera.far = 65;
    dir.shadow.camera.left = -12;
    dir.shadow.camera.right = 12;
    dir.shadow.camera.top = 18;
    dir.shadow.camera.bottom = -8;
    scene.add(dir);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.7);
    rimLight.position.set(-12, 10, -14);
    scene.add(rimLight);

    towerGroup = new THREE.Group();
    scene.add(towerGroup);

    envGroup = new THREE.Group();
    scene.add(envGroup);

    // Glowing vertical antigravity core beam
    coreBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.42, 60, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.14, side: THREE.DoubleSide }),
    );
    coreBeam.position.y = 24;
    envGroup.add(coreBeam);

    // Rotating halo ring around active altitude
    haloRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.4, 0.06, 10, 64),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.45 }),
    );
    haloRing.rotation.x = Math.PI / 2;
    envGroup.add(haloRing);

    // Stylized floating clouds
    clouds = [];
    for (let i = 0; i < 8; i++) {
      const cg = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        color: timeOfDay === 'dusk' ? 0xfed7aa : 0xe0f2fe,
        roughness: 0.9,
        transparent: true,
        opacity: 0.52,
      });
      for (let j = 0; j < 3; j++) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1 + (j === 1 ? 0.5 : 0), 1), mat);
        puff.position.set((j - 1) * 1.25, (j === 1 ? 0.25 : 0), 0);
        puff.scale.y = 0.55;
        cg.add(puff);
      }
      const angle = (i / 8) * Math.PI * 2;
      const dist = 12 + (i % 3) * 5.5;
      cg.position.set(Math.cos(angle) * dist, 1 + i * 2.1, Math.sin(angle) * dist);
      cg.userData = { baseY: cg.position.y, angle, dist, speed: 0.05 + (i % 3) * 0.02 };
      clouds.push(cg);
      envGroup.add(cg);
    }

    // Distant floating crystal mini-islands
    floatingIslands = [];
    for (let i = 0; i < 5; i++) {
      const ig = new THREE.Group();
      const rock = new THREE.Mesh(
        new THREE.ConeGeometry(1.4 + (i % 2) * 0.6, 2.8, 6),
        new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.7, flatShading: true }),
      );
      rock.rotation.x = Math.PI;
      ig.add(rock);
      const top = new THREE.Mesh(
        new THREE.CylinderGeometry(1.5 + (i % 2) * 0.6, 1.3 + (i % 2) * 0.6, 0.3, 6),
        new THREE.MeshStandardMaterial({ color: 0x14b8a6, roughness: 0.6, flatShading: true }),
      );
      top.position.y = 1.4;
      ig.add(top);
      const ang = (i / 5) * Math.PI * 2 + 0.4;
      const r = 16 + (i % 2) * 5;
      ig.position.set(Math.cos(ang) * r, -1 + i * 2.5, Math.sin(ang) * r);
      ig.userData = { baseY: ig.position.y, phase: i * 1.3 };
      floatingIslands.push(ig);
      envGroup.add(ig);
    }

    // Demo tower behind title screen
    addBasePad();
    for (let i = 1; i <= 3; i++) {
      const t = TIER_COLORS[i - 1];
      const w = BASE_SIZE - i * 0.25;
      const g = createBlockGroup(w, w, t.main, t.rim, i === 2);
      g.position.set(0, (i + 0.5) * BLOCK_HEIGHT, 0);
      towerGroup.add(g);
      stack.push({ mesh: g, x: 0, z: 0, w, d: w, y: (i + 0.5) * BLOCK_HEIGHT, perfect: i === 2, label: `F${i}` });
    }
  }

  function resize(): void {
    if (!renderer || !camera) return;
    const rect = viewportEl.getBoundingClientRect();
    const w = Math.max(200, Math.floor(rect.width));
    const h = Math.max(200, Math.floor(rect.height));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  function loop(now: number): void {
    if (destroyed || !renderer || !scene || !camera) return;
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    elapsed += dt;

    // Gentle moving active deck
    if (activeBlock && phase === 'playing') {
      if (activeBlock.axis === 'x') {
        activeBlock.x += activeBlock.dir * activeBlock.speed * dt;
        if (activeBlock.x >= SLIDE_BOUND) {
          activeBlock.x = SLIDE_BOUND;
          activeBlock.dir = -1;
        } else if (activeBlock.x <= -SLIDE_BOUND) {
          activeBlock.x = -SLIDE_BOUND;
          activeBlock.dir = 1;
        }
      } else {
        activeBlock.z += activeBlock.dir * activeBlock.speed * dt;
        if (activeBlock.z >= SLIDE_BOUND) {
          activeBlock.z = SLIDE_BOUND;
          activeBlock.dir = -1;
        } else if (activeBlock.z <= -SLIDE_BOUND) {
          activeBlock.z = -SLIDE_BOUND;
          activeBlock.dir = 1;
        }
      }
      activeBlock.group.position.x = activeBlock.x;
      activeBlock.group.position.z = activeBlock.z;
    }

    // Update falling overhang slices
    for (let i = slices.length - 1; i >= 0; i--) {
      const s = slices[i];
      s.life += dt;
      s.vy -= 14 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      s.mesh.rotation.x += s.rx * dt;
      s.mesh.rotation.y += s.ry * dt;
      s.mesh.rotation.z += s.rz * dt;
      const mat = s.mesh.material as THREE.MeshStandardMaterial;
      mat.opacity = Math.max(0, 1 - s.life / 1.4);
      if (s.life > 1.4) {
        scene.remove(s.mesh);
        disposeObject(s.mesh);
        slices.splice(i, 1);
      }
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      p.vy -= 9.8 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 4;
      p.mesh.rotation.y += dt * 3;
      const prog = p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.01, 1 - prog));
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - prog);
      if (p.life >= p.maxLife) {
        scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        particles.splice(i, 1);
      }
    }

    // Expanding rings
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.life += dt;
      const prog = r.life / r.maxLife;
      r.mesh.scale.setScalar(1 + prog * 1.1);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - prog);
      if (r.life >= r.maxLife) {
        scene.remove(r.mesh);
        disposeObject(r.mesh);
        rings.splice(i, 1);
      }
    }

    // Ambient clouds & floating islands
    for (const cg of clouds) {
      const ud = cg.userData as { baseY: number; angle: number; dist: number; speed: number };
      const ang = ud.angle + elapsed * ud.speed;
      cg.position.set(Math.cos(ang) * ud.dist, ud.baseY + Math.sin(elapsed * 0.7 + ud.angle) * 0.35, Math.sin(ang) * ud.dist);
    }
    for (const ig of floatingIslands) {
      const ud = ig.userData as { baseY: number; phase: number };
      ig.position.y = ud.baseY + Math.sin(elapsed * 0.9 + ud.phase) * 0.45;
      ig.rotation.y += dt * 0.08;
    }

    if (haloRing) {
      const topY = (stack.length - 0.5) * BLOCK_HEIGHT;
      haloRing.position.y += (topY - haloRing.position.y) * Math.min(1, dt * 5);
      haloRing.rotation.z += dt * 0.5;
    }
    if (coreBeam) {
      coreBeam.position.y = Math.max(0, floorReached * BLOCK_HEIGHT - 12);
    }

    // Smooth camera orbit / track
    const orbit = phase === 'title' || phase === 'won';
    if (orbit) {
      camAngleOffset += dt * 0.28;
    } else {
      camAngleOffset += (0 - camAngleOffset) * Math.min(1, dt * 3);
    }
    const baseAngle = Math.PI / 4 + camAngleOffset;
    const camDist = 11.4;
    const targetLookY = Math.max(1.2, (stack.length - 1.2) * BLOCK_HEIGHT);
    camera.position.x += (Math.cos(baseAngle) * camDist - camera.position.x) * Math.min(1, dt * 4);
    camera.position.z += (Math.sin(baseAngle) * camDist - camera.position.z) * Math.min(1, dt * 4);
    camera.position.y += (camTargetY + 3.2 - camera.position.y) * Math.min(1, dt * 4.5);

    let sx = 0;
    let sy = 0;
    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - dt);
      sx = (Math.random() - 0.5) * shakeMag;
      sy = (Math.random() - 0.5) * shakeMag;
    }
    camera.lookAt(sx, targetLookY + sy, 0);

    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(loop);
  }

  function handleKeyDown(e: KeyboardEvent): void {
    if (phase !== 'playing') return;
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      dropBlock();
    }
  }

  function handlePointerDown(e: PointerEvent): void {
    if (phase !== 'playing') return;
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    ctx.sound.unlock();
    dropBlock();
  }

  function handleClick(e: MouseEvent): void {
    const target = e.target as HTMLElement;
    const actionEl = target.closest<HTMLElement>('[data-hq], [data-res]');
    if (!actionEl) return;
    const hq = actionEl.dataset.hq;
    const res = actionEl.dataset.res;

    if (hq === 'play' || res === 'again') {
      ctx.sound.unlock();
      ctx.sound.playClick();
      resetGame();
    } else if (hq === 'exit' || hq === 'exit-hud' || res === 'world') {
      ctx.sound.playClick();
      ctx.onExit();
    } else if (hq === 'drop-btn') {
      ctx.sound.unlock();
      dropBlock();
    } else if (res === 'endless') {
      ctx.sound.unlock();
      ctx.sound.playClick();
      endlessMode = true;
      phase = 'playing';
      resultOverlay.classList.add('hq-hidden');
      spawnMovingBlock();
      updateHud();
    }
  }

  return {
    start(): void {
      ctx.container.innerHTML = '';
      ctx.container.appendChild(root);

      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.15;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        viewportEl.appendChild(renderer.domElement);
        buildScene();
        resize();
      } catch {
        viewportEl.innerHTML = '<div style="display:flex;height:100%;align-items:center;justify-content:center;color:#bae6fd;padding:24px;text-align:center;">3D WebGL is unavailable in this browser. Try exiting back to the world.</div>';
      }

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(viewportEl);
      }
      window.addEventListener('resize', resize);
      window.addEventListener('keydown', handleKeyDown);
      viewportEl.addEventListener('pointerdown', handlePointerDown);
      root.addEventListener('click', handleClick);

      lastTime = performance.now();
      rafId = window.requestAnimationFrame(loop);
    },

    destroy(): void {
      destroyed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (milestoneTimer) window.clearTimeout(milestoneTimer);
      if (comboTimer) window.clearTimeout(comboTimer);
      if (gameOverTimer) window.clearTimeout(gameOverTimer);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', handleKeyDown);
      viewportEl.removeEventListener('pointerdown', handlePointerDown);
      root.removeEventListener('click', handleClick);

      if (scene) {
        for (const p of particles) {
          scene.remove(p.mesh);
          (p.mesh.material as THREE.Material).dispose();
        }
        particles = [];
        disposeObject(scene);
        scene = null;
      }
      particleGeo.dispose();
      windowTexCache.forEach((tex) => tex.dispose());
      windowTexCache.clear();
      cachedTexSet.clear();
      if (renderer) {
        renderer.dispose();
        renderer.forceContextLoss();
        renderer.domElement.remove();
        renderer = null;
      }
      root.remove();
    },
  };
};

export default createGame;
