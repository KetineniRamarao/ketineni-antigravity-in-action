import * as THREE from 'three';
import type {
  MiniGameContext,
  MiniGameFactory,
  MiniGameInstance,
  TimeOfDay,
} from '../../types/world';

type EntityKind = 'bug' | 'heavy' | 'clean' | 'powerup';

interface LaneEntity {
  kind: EntityKind;
  mesh: THREE.Group;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  hp: number;
  maxHp: number;
  wobble: number;
}

interface PlasmaBolt {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
}

interface ForgeDebris {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

const TOTAL_TIME = 45;
const MAX_LIVES = 3;
const LANE_HALF_W = 5.4;
const SPAWN_Z = -26;
const PLAYER_Z = 5.2;
const SHIELD_Z = 6.2;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeHttpsUrl(url?: string): boolean {
  if (!url) return false;
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

function getSkyPalette(time: TimeOfDay): { top: string; mid: string; bottom: string; fog: number; sun: number; amb: number } {
  if (time === 'day') {
    return { top: '#1e293b', mid: '#7c2d12', bottom: '#fed7aa', fog: 0x451a10, sun: 0xffedd5, amb: 0xfdba74 };
  }
  if (time === 'dusk') {
    return { top: '#1e1b4b', mid: '#7c2d12', bottom: '#f97316', fog: 0x2e120a, sun: 0xfdba74, amb: 0xc2410c };
  }
  return { top: '#09040a', mid: '#2a0e08', bottom: '#541b0a', fog: 0x1a0906, sun: 0xfb923c, amb: 0x7c2d12 };
}

function createSkyTex(time: TimeOfDay): THREE.CanvasTexture {
  const pal = getSkyPalette(time);
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, pal.top);
    g.addColorStop(0.55, pal.mid);
    g.addColorStop(1, pal.bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRunwayTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#140b0e';
    ctx.fillRect(0, 0, 256, 512);
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.25)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= 256; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
    for (let y = 0; y <= 512; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function disposeObject(obj: THREE.Object3D): void {
  obj.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material;
    if (mat) {
      const mats = Array.isArray(mat) ? mat : [mat];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.emissiveMap?.dispose();
        std.alphaMap?.dispose();
        m.dispose();
      }
    }
  });
}

const SCOPED_CSS = `
.cf-root {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #0d0608;
  color: #fff7ed;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  user-select: none;
  touch-action: none;
}
.cf-viewport {
  position: absolute;
  inset: 0;
  cursor: crosshair;
}
.cf-viewport canvas {
  display: block;
  width: 100% !important;
  height: 100% !important;
}
.cf-hud {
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
.cf-hud-group {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  pointer-events: auto;
}
.cf-stat {
  min-width: 58px;
  padding: 5px 11px;
  border-radius: 12px;
  background: rgba(24, 10, 8, 0.74);
  border: 1px solid rgba(251, 146, 60, 0.36);
  backdrop-filter: blur(10px);
}
.cf-stat-label {
  display: block;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #fdba74;
}
.cf-stat-val {
  font-size: 15px;
  font-weight: 800;
  color: #fff7ed;
  font-variant-numeric: tabular-nums;
}
.cf-stat-val.cf-amber {
  color: #fbbf24;
}
.cf-wave-pill {
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.06em;
  background: rgba(249, 115, 22, 0.3);
  border: 1px solid rgba(251, 146, 60, 0.55);
  color: #fed7aa;
  backdrop-filter: blur(8px);
}
.cf-power-bar {
  position: absolute;
  top: 70px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 5;
  padding: 5px 16px;
  border-radius: 999px;
  background: linear-gradient(135deg, #f59e0b, #fde047);
  color: #1c1008;
  font-size: 11.5px;
  font-weight: 900;
  letter-spacing: 0.08em;
  box-shadow: 0 0 26px rgba(251, 191, 36, 0.72);
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.2s ease;
}
.cf-power-bar.cf-active {
  opacity: 1;
}
.cf-toast {
  position: absolute;
  top: 106px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 5;
  padding: 4px 12px;
  border-radius: 999px;
  background: rgba(16, 8, 10, 0.8);
  border: 1px solid rgba(251, 191, 36, 0.45);
  font-size: 12px;
  font-weight: 800;
  color: #fde047;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.2s ease;
}
.cf-toast.cf-show {
  opacity: 1;
}
.cf-footer {
  position: absolute;
  bottom: 12px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 4;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  padding: 6px 14px;
  border-radius: 999px;
  font-size: 11px;
  color: #fed7aa;
  background: rgba(20, 8, 8, 0.76);
  border: 1px solid rgba(249, 115, 22, 0.3);
  backdrop-filter: blur(8px);
  white-space: nowrap;
}
.cf-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin-right: 4px;
}
.cf-flash {
  position: absolute;
  inset: 0;
  z-index: 3;
  background: rgba(239, 68, 68, 0.35);
  opacity: 0;
  pointer-events: none;
}
.cf-overlay {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(12, 5, 6, 0.74);
  backdrop-filter: blur(8px);
}
.cf-overlay.cf-hidden {
  display: none;
}
.cf-card {
  width: 100%;
  max-width: 465px;
  max-height: 92%;
  overflow-y: auto;
  padding: 24px 22px;
  border-radius: 20px;
  background: linear-gradient(160deg, rgba(44, 18, 10, 0.95), rgba(16, 8, 10, 0.98));
  border: 1px solid rgba(249, 115, 22, 0.52);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65), 0 0 38px rgba(249, 115, 22, 0.25);
  text-align: center;
}
.cf-card.cf-win {
  border-color: rgba(251, 191, 36, 0.78);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65), 0 0 44px rgba(251, 191, 36, 0.28);
}
.cf-icon { font-size: 42px; line-height: 1; margin-bottom: 8px; }
.cf-title {
  margin: 0;
  font-size: 27px;
  font-weight: 900;
  background: linear-gradient(90deg, #fb923c, #fde047);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.cf-subtitle {
  margin: 8px 0 14px;
  font-size: 13.5px;
  line-height: 1.45;
  color: #fed7aa;
}
.cf-stats-row {
  display: flex;
  justify-content: center;
  gap: 12px;
  margin: 10px 0 14px;
}
.cf-mini {
  padding: 8px 14px;
  border-radius: 12px;
  background: rgba(15, 10, 12, 0.85);
  border: 1px solid rgba(251, 146, 60, 0.28);
}
.cf-mini small {
  display: block;
  font-size: 9.5px;
  color: #fdba74;
  text-transform: uppercase;
  letter-spacing: 0.08em;
}
.cf-mini strong { font-size: 19px; color: #ffffff; }
.cf-project-card {
  text-align: left;
  margin: 12px 0 14px;
  padding: 12px 14px;
  border-radius: 14px;
  background: rgba(12, 8, 12, 0.8);
  border: 1px solid rgba(251, 191, 36, 0.36);
}
.cf-pc-tag {
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #fbbf24;
}
.cf-pc-title { font-size: 15px; font-weight: 800; color: #ffffff; margin-top: 3px; }
.cf-pc-desc { font-size: 12px; color: #e2e8f0; margin-top: 4px; line-height: 1.4; }
.cf-pc-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; }
.cf-chip {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 700;
  background: rgba(249, 115, 22, 0.22);
  border: 1px solid rgba(251, 146, 60, 0.42);
  color: #fed7aa;
}
.cf-pc-link {
  display: inline-block;
  margin-top: 9px;
  font-size: 12px;
  font-weight: 700;
  color: #fde047;
  text-decoration: none;
}
.cf-pc-link:hover { text-decoration: underline; }
.cf-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-top: 14px;
}
.cf-btn {
  padding: 10px 20px;
  border-radius: 12px;
  border: 1px solid transparent;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.12s ease;
}
.cf-btn:active { transform: scale(0.96); }
.cf-btn-primary {
  background: linear-gradient(135deg, #f97316, #eab308);
  color: #1c1008;
  box-shadow: 0 6px 20px rgba(249, 115, 22, 0.45);
}
.cf-btn-ghost {
  background: rgba(41, 25, 22, 0.8);
  border-color: rgba(253, 186, 116, 0.35);
  color: #fff7ed;
}
@media (max-width: 560px) {
  .cf-title { font-size: 22px; }
  .cf-footer { font-size: 9.5px; gap: 6px; padding: 5px 10px; }
}
`;

export const createGame: MiniGameFactory = (ctx: MiniGameContext): MiniGameInstance => {
  let destroyed = false;
  let rafId = 0;
  let resizeObserver: ResizeObserver | null = null;
  let toastTimer = 0;
  let lastTime = 0;
  let elapsed = 0;

  type Phase = 'title' | 'playing' | 'won' | 'gameover';
  let phase: Phase = 'title';
  let timeLeft = TOTAL_TIME;
  let lives = MAX_LIVES;
  let score = 0;
  let combo = 0;
  let bugsBlasted = 0;
  let cleanSaved = 0;
  let overclockTimer = 0;
  let wave = 1;
  let fireCooldown = 0;
  let spawnTimer = 0.5;
  let powerupTimer = 10;
  let shakeTime = 0;
  let hitFlash = 0;
  let roundReported = false;

  let playerX = 0;
  let targetPointerX: number | null = null;
  let firingPointer = false;
  const keys = new Set<string>();

  // Three.js objects
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let runwayTex: THREE.CanvasTexture | null = null;
  let playerShip: THREE.Group | null = null;
  let shipGlowMat: THREE.MeshBasicMaterial | null = null;
  let shieldBarMat: THREE.MeshBasicMaterial | null = null;
  let arches: THREE.Group[] = [];
  let embers: THREE.Points | null = null;

  let entities: LaneEntity[] = [];
  let bolts: PlasmaBolt[] = [];
  let debris: ForgeDebris[] = [];
  const debrisGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);

  const root = document.createElement('div');
  root.className = 'cf-root';
  root.innerHTML = `
    <style>${SCOPED_CSS}</style>
    <div class="cf-viewport" data-cf="viewport"></div>
    <div class="cf-flash" data-cf="flash"></div>
    <div class="cf-hud">
      <div class="cf-hud-group">
        <div class="cf-stat"><span class="cf-stat-label">Score</span><span class="cf-stat-val cf-amber" data-cf="score">0</span></div>
        <div class="cf-stat"><span class="cf-stat-label">Time</span><span class="cf-stat-val" data-cf="time">${TOTAL_TIME}s</span></div>
        <div class="cf-stat"><span class="cf-stat-label">Shield</span><span class="cf-stat-val" data-cf="lives">❤️❤️❤️</span></div>
        <div class="cf-stat"><span class="cf-stat-label">Combo</span><span class="cf-stat-val" data-cf="combo">x1</span></div>
      </div>
      <div class="cf-hud-group">
        <span class="cf-wave-pill" data-cf="wave">Wave 1 / 3</span>
        <button class="cf-btn cf-btn-ghost" type="button" data-cf="exit-hud" style="padding:7px 14px;font-size:12px;">Exit</button>
      </div>
    </div>
    <div class="cf-power-bar" data-cf="power-bar">⚡ SHIP IT OVERCLOCK — TRIPLE FIRE</div>
    <div class="cf-toast" data-cf="toast"></div>
    <div class="cf-footer">
      <span><i class="cf-dot" style="background:#f43f5e"></i>Bug (Shoot)</span>
      <span><i class="cf-dot" style="background:#a855f7"></i>Heavy (2 HP)</span>
      <span><i class="cf-dot" style="background:#10b981"></i>Clean PR (Save!)</span>
      <span><i class="cf-dot" style="background:#fbbf24"></i>Ship It (Power-up)</span>
    </div>
    <div class="cf-overlay" data-cf="title-overlay">
      <div class="cf-card">
        <div class="cf-icon">${escapeHtml(ctx.building.icon)}</div>
        <h2 class="cf-title">${escapeHtml(ctx.building.miniGameTitle)} 3D</h2>
        <p class="cf-subtitle">
          Pilot the 3D Forge Interceptor with <strong>Mouse / Drag / A-D / Arrows</strong> and fire with <strong>Click / Space</strong>. Blast voxel bugs, spare emerald <strong>Clean PR</strong> crystals, and survive <strong>${TOTAL_TIME}s</strong>!
        </p>
        <div class="cf-actions">
          <button class="cf-btn cf-btn-primary" type="button" data-cf="play">Play 3D</button>
          <button class="cf-btn cf-btn-ghost" type="button" data-cf="exit">Exit</button>
        </div>
      </div>
    </div>
    <div class="cf-overlay cf-hidden" data-cf="result-overlay">
      <div class="cf-card" data-cf="result-card">
        <div class="cf-icon" data-cf="res-icon">⚒️</div>
        <h2 class="cf-title" data-cf="res-title">Pipeline Defended!</h2>
        <p class="cf-subtitle" data-cf="res-subtitle"></p>
        <div class="cf-stats-row">
          <div class="cf-mini"><small>Score</small><strong data-cf="res-score">0</strong></div>
          <div class="cf-mini"><small>Bugs</small><strong data-cf="res-bugs">0</strong></div>
          <div class="cf-mini"><small>Clean PRs</small><strong data-cf="res-clean">0</strong></div>
        </div>
        <div class="cf-project-card" data-cf="res-project"></div>
        <div class="cf-actions" data-cf="res-actions"></div>
      </div>
    </div>
  `;

  const q = <T extends HTMLElement>(sel: string): T => root.querySelector(`[data-cf="${sel}"]`) as T;
  const viewportEl = q<HTMLDivElement>('viewport');
  const flashEl = q<HTMLDivElement>('flash');
  const scoreEl = q<HTMLSpanElement>('score');
  const timeEl = q<HTMLSpanElement>('time');
  const livesEl = q<HTMLSpanElement>('lives');
  const comboEl = q<HTMLSpanElement>('combo');
  const waveEl = q<HTMLSpanElement>('wave');
  const powerBar = q<HTMLDivElement>('power-bar');
  const toastEl = q<HTMLDivElement>('toast');
  const titleOverlay = q<HTMLDivElement>('title-overlay');
  const resultOverlay = q<HTMLDivElement>('result-overlay');
  const resultCard = q<HTMLDivElement>('result-card');
  const resIcon = q<HTMLDivElement>('res-icon');
  const resTitle = q<HTMLHeadingElement>('res-title');
  const resSubtitle = q<HTMLParagraphElement>('res-subtitle');
  const resScore = q<HTMLElement>('res-score');
  const resBugs = q<HTMLElement>('res-bugs');
  const resClean = q<HTMLElement>('res-clean');
  const resProject = q<HTMLDivElement>('res-project');
  const resActions = q<HTMLDivElement>('res-actions');

  function showToast(text: string): void {
    toastEl.textContent = text;
    toastEl.classList.add('cf-show');
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('cf-show'), 1000);
  }

  function updateHud(): void {
    scoreEl.textContent = String(Math.round(score));
    timeEl.textContent = `${Math.max(0, Math.ceil(timeLeft))}s`;
    livesEl.textContent = '❤️'.repeat(Math.max(0, lives)) + '🖤'.repeat(Math.max(0, MAX_LIVES - lives));
    comboEl.textContent = `x${Math.min(5, 1 + Math.floor(combo / 3))}`;
    waveEl.textContent = `Wave ${wave} / 3`;
    powerBar.classList.toggle('cf-active', overclockTimer > 0 && phase === 'playing');
    if (shieldBarMat) {
      shieldBarMat.color.setHex(lives >= 3 ? 0x10b981 : lives === 2 ? 0xf59e0b : 0xef4444);
    }
  }

  function spawnBurst(x: number, y: number, z: number, color: number, count: number): void {
    if (!scene) return;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(debrisGeo, mat);
      mesh.position.set(x, y, z);
      scene.add(mesh);
      const a = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 5.2;
      debris.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: 1.8 + Math.random() * 4.5,
        vz: Math.sin(a) * spd,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
      });
    }
  }

  function createEntityMesh(kind: EntityKind): THREE.Group {
    const g = new THREE.Group();
    if (kind === 'clean') {
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.62, 0),
        new THREE.MeshStandardMaterial({
          color: 0x10b981,
          emissive: 0x059669,
          emissiveIntensity: 0.55,
          roughness: 0.2,
          metalness: 0.4,
        }),
      );
      g.add(crystal);
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.86, 0.05, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0x6ee7b7, transparent: true, opacity: 0.8 }),
      );
      halo.rotation.x = Math.PI / 2;
      g.add(halo);
    } else if (kind === 'powerup') {
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.95, 0.95),
        new THREE.MeshStandardMaterial({
          color: 0xfbbf24,
          emissive: 0xd97706,
          emissiveIntensity: 0.65,
          roughness: 0.18,
          metalness: 0.7,
        }),
      );
      g.add(crate);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.9, 0.06, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0xfef08a }),
      );
      ring.rotation.x = Math.PI / 3;
      g.add(ring);
    } else if (kind === 'heavy') {
      const core = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.82, 0),
        new THREE.MeshStandardMaterial({
          color: 0xa855f7,
          emissive: 0x7e22ce,
          emissiveIntensity: 0.55,
          roughness: 0.25,
          metalness: 0.5,
          flatShading: true,
        }),
      );
      g.add(core);
      const armor = new THREE.Mesh(
        new THREE.TorusGeometry(1.05, 0.1, 6, 6),
        new THREE.MeshStandardMaterial({ color: 0xe879f9, emissive: 0xa21caf, emissiveIntensity: 0.4 }),
      );
      armor.rotation.x = Math.PI / 2;
      g.add(armor);
    } else {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.62, 0.9),
        new THREE.MeshStandardMaterial({
          color: 0xf43f5e,
          emissive: 0xbe123c,
          emissiveIntensity: 0.55,
          roughness: 0.3,
          metalness: 0.45,
        }),
      );
      g.add(body);
      const wingMat = new THREE.MeshBasicMaterial({ color: 0xfb7185 });
      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.55), wingMat);
        wing.position.set(side * 0.68, 0.05, 0);
        g.add(wing);
      }
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 0.12), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
      eye.position.set(0, 0.1, 0.44);
      g.add(eye);
    }
    return g;
  }

  function spawnEntity(forced?: EntityKind): void {
    if (!scene) return;
    let kind: EntityKind = forced ?? 'bug';
    if (!forced) {
      const r = Math.random();
      if (r < 0.18) kind = 'clean';
      else if (wave >= 2 && r < 0.18 + (wave === 2 ? 0.18 : 0.28)) kind = 'heavy';
      else kind = 'bug';
    }
    const x = (Math.random() * 2 - 1) * (LANE_HALF_W - 0.8);
    const mesh = createEntityMesh(kind);
    mesh.position.set(x, 0.85, SPAWN_Z);
    scene.add(mesh);
    const speed = 5.6 + wave * 1.45;
    entities.push({
      kind,
      mesh,
      x,
      z: SPAWN_Z,
      vx: (Math.random() - 0.5) * 1.4,
      vz: kind === 'clean' ? speed * 0.84 : kind === 'heavy' ? speed * 0.72 : speed,
      radius: kind === 'heavy' ? 1.05 : 0.82,
      hp: kind === 'heavy' ? 2 : 1,
      maxHp: kind === 'heavy' ? 2 : 1,
      wobble: Math.random() * Math.PI * 2,
    });
  }

  function fireBolts(): void {
    if (!scene || fireCooldown > 0 || phase !== 'playing') return;
    const makeBolt = (ox: number, vx: number, color: number): void => {
      const geo = new THREE.CylinderGeometry(0.08, 0.11, 1.35, 8);
      geo.rotateX(Math.PI / 2);
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color }));
      mesh.position.set(playerX + ox, 0.82, PLAYER_Z - 1.1);
      scene!.add(mesh);
      bolts.push({ mesh, x: playerX + ox, z: PLAYER_Z - 1.1, vx, vz: -28, life: 0 });
    };

    if (overclockTimer > 0) {
      fireCooldown = 0.14;
      makeBolt(0, 0, 0xfde047);
      makeBolt(-0.55, -3.2, 0xfb923c);
      makeBolt(0.55, 3.2, 0xfb923c);
      ctx.sound.playBeam();
    } else {
      fireCooldown = 0.21;
      makeBolt(0, 0, 0x38bdf8);
      ctx.sound.playJump();
    }
  }

  function clearEntities(): void {
    if (!scene) return;
    for (const e of entities) {
      scene.remove(e.mesh);
      disposeObject(e.mesh);
    }
    entities = [];
    for (const b of bolts) {
      scene.remove(b.mesh);
      disposeObject(b.mesh);
    }
    bolts = [];
    for (const d of debris) {
      scene.remove(d.mesh);
      (d.mesh.material as THREE.Material).dispose();
    }
    debris = [];
  }

  function resetGame(): void {
    clearEntities();
    phase = 'playing';
    timeLeft = TOTAL_TIME;
    lives = MAX_LIVES;
    score = 0;
    combo = 0;
    bugsBlasted = 0;
    cleanSaved = 0;
    overclockTimer = 0;
    wave = 1;
    fireCooldown = 0;
    spawnTimer = 0.4;
    powerupTimer = 10;
    shakeTime = 0;
    hitFlash = 0;
    roundReported = false;
    playerX = 0;
    targetPointerX = null;
    titleOverlay.classList.add('cf-hidden');
    resultOverlay.classList.add('cf-hidden');
    updateHud();
  }

  function finishGame(won: boolean): void {
    if (roundReported) return;
    roundReported = true;
    phase = won ? 'won' : 'gameover';
    if (won) ctx.sound.playVictory();
    else ctx.sound.playError();

    const finalScore = Math.round(score);
    ctx.onComplete({
      buildingId: ctx.building.id,
      score: finalScore,
      maxScore: 3000,
      won,
      badgeTitle: won ? ctx.building.badgeTitle : undefined,
      summary: won
        ? `Defended the 3D Forge pipeline across 3 waves (${bugsBlasted} bugs blasted, ${cleanSaved} clean PRs saved).`
        : `Pipeline breached with ${Math.ceil(timeLeft)}s remaining.`,
    });

    resultCard.className = won ? 'cf-card cf-win' : 'cf-card';
    resIcon.textContent = won ? '⚒️' : '🔥';
    resTitle.textContent = won ? `${ctx.building.badgeTitle} Unlocked!` : 'Production Breached!';
    resSubtitle.textContent = won
      ? 'Zero-downtime deploy! Featured project unlocked from the Forge:'
      : `You blasted ${bugsBlasted} bugs with ${Math.ceil(timeLeft)}s left. Retry and hold the line!`;
    resScore.textContent = String(finalScore);
    resBugs.textContent = String(bugsBlasted);
    resClean.textContent = String(cleanSaved);

    const featured = ctx.profile.projects[1] ?? ctx.profile.projects[0];
    if (won && featured) {
      const linkHtml = isSafeHttpsUrl(featured.url)
        ? `<a class="cf-pc-link" href="${escapeHtml(featured.url!)}" target="_blank" rel="noopener noreferrer">View on Behance ↗</a>`
        : '';
      resProject.style.display = 'block';
      resProject.innerHTML = `
        <div class="cf-pc-tag">Featured Build Unlocked</div>
        <div class="cf-pc-title">${escapeHtml(featured.title)}</div>
        <div class="cf-pc-desc">${escapeHtml(featured.tagline)} — ${escapeHtml(featured.impact)}</div>
        <div class="cf-pc-chips">${featured.tech.slice(0, 5).map((t) => `<span class="cf-chip">${escapeHtml(t)}</span>`).join('')}</div>
        ${linkHtml}
      `;
    } else {
      resProject.style.display = 'none';
    }

    resActions.innerHTML = `
      <button class="cf-btn cf-btn-primary" type="button" data-res="again">${won ? 'Play Again' : 'Retry'}</button>
      <button class="cf-btn cf-btn-ghost" type="button" data-res="world">Back to World</button>
    `;
    resultOverlay.classList.remove('cf-hidden');
  }

  function buildScene(): void {
    const timeOfDay = ctx.state.getState().timeOfDay;
    const pal = getSkyPalette(timeOfDay);

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(pal.fog, 0.025);

    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(90, 20, 14),
      new THREE.MeshBasicMaterial({ map: createSkyTex(timeOfDay), side: THREE.BackSide, fog: false }),
    );
    scene.add(skyDome);

    camera = new THREE.PerspectiveCamera(48, 1, 0.1, 150);
    camera.position.set(0, 7.6, 13.8);
    camera.lookAt(0, 0.4, -7);

    scene.add(new THREE.HemisphereLight(pal.amb, 0x1c0b07, 1.0));
    const dir = new THREE.DirectionalLight(pal.sun, 1.5);
    dir.position.set(8, 18, 10);
    scene.add(dir);
    const point = new THREE.PointLight(0xf97316, 2.2, 32);
    point.position.set(0, 4, -8);
    scene.add(point);

    // Scrolling neon forge runway deck
    runwayTex = createRunwayTexture();
    const runway = new THREE.Mesh(
      new THREE.PlaneGeometry(LANE_HALF_W * 2, 42),
      new THREE.MeshStandardMaterial({ map: runwayTex, roughness: 0.4, metalness: 0.65 }),
    );
    runway.rotation.x = -Math.PI / 2;
    runway.position.set(0, 0, -10);
    scene.add(runway);

    // Glowing side rails
    const railMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 42), railMat);
      rail.position.set(side * (LANE_HALF_W + 0.1), 0.12, -10);
      scene.add(rail);
    }

    // Production shield bar
    shieldBarMat = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.85 });
    const shieldBar = new THREE.Mesh(new THREE.BoxGeometry(LANE_HALF_W * 2 + 0.4, 0.26, 0.28), shieldBarMat);
    shieldBar.position.set(0, 0.22, SHIELD_Z);
    scene.add(shieldBar);

    // Moving forge gantry arches overhead
    arches = [];
    for (let i = 0; i < 6; i++) {
      const ag = new THREE.Group();
      const archMat = new THREE.MeshStandardMaterial({ color: 0x2c1612, roughness: 0.4, metalness: 0.7 });
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.6 });
      const leftP = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.8, 0.42), archMat);
      leftP.position.set(-LANE_HALF_W - 0.5, 2.4, 0);
      const rightP = leftP.clone();
      rightP.position.x = LANE_HALF_W + 0.5;
      const topB = new THREE.Mesh(new THREE.BoxGeometry(LANE_HALF_W * 2 + 1.4, 0.22, 0.22), glowMat);
      topB.position.set(0, 4.75, 0);
      ag.add(leftP, rightP, topB);
      ag.position.z = -28 + i * 7.2;
      arches.push(ag);
      scene.add(ag);
    }

    // Player 3D hover interceptor
    playerShip = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.22, metalness: 0.7, emissive: 0x9a3412, emissiveIntensity: 0.35 });
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.78, 1.9, 4), hullMat);
    body.rotation.x = -Math.PI / 2;
    body.rotation.y = Math.PI / 4;
    playerShip.add(body);
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.7), hullMat);
    wingL.position.set(-0.65, -0.05, 0.25);
    const wingR = wingL.clone();
    wingR.position.x = 0.65;
    playerShip.add(wingL, wingR);
    shipGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), shipGlowMat);
    cockpit.position.set(0, 0.28, 0.05);
    cockpit.scale.set(1, 0.65, 1.3);
    playerShip.add(cockpit);
    playerShip.position.set(0, 0.75, PLAYER_Z);
    scene.add(playerShip);

    // Rising ambient forge embers
    const emberCount = 120;
    const pos = new Float32Array(emberCount * 3);
    for (let i = 0; i < emberCount; i++) {
      pos[i * 3] = (Math.random() * 2 - 1) * 14;
      pos[i * 3 + 1] = Math.random() * 9;
      pos[i * 3 + 2] = -28 + Math.random() * 38;
    }
    const eGeo = new THREE.BufferGeometry();
    eGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    embers = new THREE.Points(eGeo, new THREE.PointsMaterial({ color: 0xfb923c, size: 0.18, transparent: true, opacity: 0.75 }));
    scene.add(embers);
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

  function update(dt: number): void {
    elapsed += dt;
    if (runwayTex) {
      runwayTex.offset.y -= dt * (phase === 'playing' ? 1.3 + wave * 0.35 : 0.6);
    }
    for (const a of arches) {
      a.position.z += dt * (phase === 'playing' ? 5.5 + wave * 1.4 : 2.5);
      if (a.position.z > 10) a.position.z -= arches.length * 7.2;
    }
    if (embers) {
      const attr = embers.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) + dt * 1.6;
        if (y > 9) y = 0;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }

    if (hitFlash > 0) {
      hitFlash = Math.max(0, hitFlash - dt * 2.4);
      flashEl.style.opacity = String(hitFlash);
    }
    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);

    if (phase !== 'playing') {
      if (playerShip) {
        playerShip.position.y = 0.78 + Math.sin(elapsed * 3) * 0.12;
        playerShip.rotation.z = Math.sin(elapsed * 1.5) * 0.08;
      }
      return;
    }

    timeLeft -= dt;
    if (timeLeft <= 0) {
      timeLeft = 0;
      score += lives * 250;
      updateHud();
      finishGame(true);
      return;
    }

    const newWave = timeLeft > 30 ? 1 : timeLeft > 15 ? 2 : 3;
    if (newWave !== wave) {
      wave = newWave;
      showToast(`WAVE ${wave} INCOMING!`);
      ctx.sound.playBeam();
    }

    if (overclockTimer > 0) overclockTimer = Math.max(0, overclockTimer - dt);
    if (fireCooldown > 0) fireCooldown = Math.max(0, fireCooldown - dt);

    // Move ship
    const left = keys.has('ArrowLeft') || keys.has('KeyA');
    const right = keys.has('ArrowRight') || keys.has('KeyD');
    const prevX = playerX;
    if (left) {
      targetPointerX = null;
      playerX -= 9.5 * dt;
    }
    if (right) {
      targetPointerX = null;
      playerX += 9.5 * dt;
    }
    if (targetPointerX !== null) {
      playerX += (targetPointerX - playerX) * Math.min(1, dt * 15);
    }
    playerX = Math.max(-LANE_HALF_W + 0.75, Math.min(LANE_HALF_W - 0.75, playerX));

    if (playerShip) {
      playerShip.position.x = playerX;
      playerShip.position.y = 0.78 + Math.sin(elapsed * 4.2) * 0.08;
      const bank = (prevX - playerX) * 2.2;
      playerShip.rotation.z += (bank - playerShip.rotation.z) * Math.min(1, dt * 12);
    }
    if (shipGlowMat) {
      shipGlowMat.color.setHex(overclockTimer > 0 ? 0xfde047 : 0x38bdf8);
    }

    if (keys.has('Space') || firingPointer) {
      fireBolts();
    }

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnEntity();
      spawnTimer = (wave === 1 ? 0.92 : wave === 2 ? 0.72 : 0.56) + Math.random() * 0.25;
    }
    powerupTimer -= dt;
    if (powerupTimer <= 0) {
      spawnEntity('powerup');
      powerupTimer = 11 + Math.random() * 4;
    }

    // Update bolts
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.life += dt;
      b.mesh.position.set(b.x, 0.82, b.z);
      if (b.z < SPAWN_Z - 4 || b.life > 1.8) {
        scene?.remove(b.mesh);
        disposeObject(b.mesh);
        bolts.splice(i, 1);
      }
    }

    // Update entities & collisions
    for (let i = entities.length - 1; i >= 0; i--) {
      const e = entities[i];
      e.wobble += dt * 3.5;
      e.x += (e.vx + Math.sin(e.wobble) * 0.65) * dt;
      e.z += e.vz * dt;
      if (e.x < -LANE_HALF_W + e.radius) {
        e.x = -LANE_HALF_W + e.radius;
        e.vx = Math.abs(e.vx);
      } else if (e.x > LANE_HALF_W - e.radius) {
        e.x = LANE_HALF_W - e.radius;
        e.vx = -Math.abs(e.vx);
      }
      e.mesh.position.set(e.x, 0.85 + Math.sin(e.wobble) * 0.14, e.z);
      e.mesh.rotation.y += dt * (e.kind === 'clean' || e.kind === 'powerup' ? 2.4 : 1.4);

      // Bolt hit check
      let removed = false;
      for (let j = bolts.length - 1; j >= 0; j--) {
        const b = bolts[j];
        const dx = b.x - e.x;
        const dz = b.z - e.z;
        if (dx * dx + dz * dz < (e.radius + 0.55) * (e.radius + 0.55)) {
          scene?.remove(b.mesh);
          disposeObject(b.mesh);
          bolts.splice(j, 1);

          if (e.kind === 'clean') {
            combo = 0;
            score = Math.max(0, score - 50);
            ctx.sound.playError();
            spawnBurst(e.x, 0.9, e.z, 0xf87171, 10);
            showToast('CLEAN PR HIT! -50');
            removed = true;
          } else if (e.kind === 'powerup') {
            overclockTimer = 6;
            score += 200;
            ctx.sound.playBeam();
            spawnBurst(e.x, 0.9, e.z, 0xfde047, 16);
            showToast('SHIP IT! OVERCLOCK!');
            removed = true;
          } else {
            e.hp -= 1;
            if (e.hp <= 0) {
              combo += 1;
              bugsBlasted += 1;
              const mult = Math.min(5, 1 + Math.floor(combo / 3));
              const pts = (e.kind === 'heavy' ? 180 : 100) * mult;
              score += pts;
              ctx.sound.playScore();
              spawnBurst(e.x, 0.9, e.z, e.kind === 'heavy' ? 0xc084fc : 0xfb7185, 14);
              if (mult > 1) showToast(`+${pts} x${mult} COMBO`);
              removed = true;
            } else {
              ctx.sound.playHit();
              spawnBurst(e.x, 0.9, e.z, 0xe879f9, 5);
            }
          }
          break;
        }
      }

      if (removed) {
        scene?.remove(e.mesh);
        disposeObject(e.mesh);
        entities.splice(i, 1);
        continue;
      }

      // Catch powerup with ship
      if (e.kind === 'powerup' && Math.abs(e.x - playerX) < 1.3 && Math.abs(e.z - PLAYER_Z) < 1.3) {
        overclockTimer = 6;
        score += 200;
        ctx.sound.playBeam();
        spawnBurst(e.x, 0.9, e.z, 0xfde047, 16);
        showToast('SHIP IT! OVERCLOCK!');
        scene?.remove(e.mesh);
        disposeObject(e.mesh);
        entities.splice(i, 1);
        continue;
      }

      // Reached shield bar
      if (e.z >= SHIELD_Z) {
        if (e.kind === 'clean') {
          cleanSaved += 1;
          score += 150;
          ctx.sound.playScore();
          spawnBurst(e.x, 0.8, SHIELD_Z, 0x34d399, 12);
          showToast('+150 CLEAN PR SAVED!');
          if (cleanSaved % 3 === 0 && lives < MAX_LIVES) {
            lives += 1;
            showToast('+1 SHIELD RESTORED!');
          }
        } else if (e.kind !== 'powerup') {
          lives -= 1;
          combo = 0;
          hitFlash = 0.85;
          shakeTime = 0.28;
          ctx.sound.playHit();
          spawnBurst(e.x, 0.8, SHIELD_Z, 0xef4444, 14);
          showToast('PRODUCTION BREACH!');
          if (lives <= 0) {
            lives = 0;
            scene?.remove(e.mesh);
            disposeObject(e.mesh);
            entities.splice(i, 1);
            updateHud();
            finishGame(false);
            return;
          }
        }
        scene?.remove(e.mesh);
        disposeObject(e.mesh);
        entities.splice(i, 1);
      }
    }

    // Update debris
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i];
      d.life += dt;
      d.vy -= 12 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += dt * 5;
      d.mesh.rotation.y += dt * 4;
      const p = d.life / d.maxLife;
      d.mesh.scale.setScalar(Math.max(0.01, 1 - p));
      (d.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - p);
      if (d.life >= d.maxLife) {
        scene?.remove(d.mesh);
        (d.mesh.material as THREE.Material).dispose();
        debris.splice(i, 1);
      }
    }

    updateHud();
  }

  function loop(now: number): void {
    if (destroyed || !renderer || !scene || !camera) return;
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    update(dt);

    let sx = 0;
    let sy = 0;
    if (shakeTime > 0) {
      sx = (Math.random() - 0.5) * 0.45;
      sy = (Math.random() - 0.5) * 0.3;
    }
    camera.position.set(playerX * 0.16 + sx, 7.6 + sy, 13.8);
    camera.lookAt(playerX * 0.1, 0.35, -7);
    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(loop);
  }

  function pointerToLaneX(e: PointerEvent): number {
    const rect = viewportEl.getBoundingClientRect();
    const norm = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    return Math.max(-LANE_HALF_W + 0.75, Math.min(LANE_HALF_W - 0.75, norm * (LANE_HALF_W - 0.2)));
  }

  function handlePointerMove(e: PointerEvent): void {
    if (phase !== 'playing') return;
    targetPointerX = pointerToLaneX(e);
  }

  function handlePointerDown(e: PointerEvent): void {
    if (phase !== 'playing') return;
    if ((e.target as HTMLElement).closest('button')) return;
    ctx.sound.unlock();
    targetPointerX = pointerToLaneX(e);
    firingPointer = true;
    fireBolts();
  }

  function handlePointerUp(): void {
    firingPointer = false;
  }

  function handleKeyDown(e: KeyboardEvent): void {
    if (phase === 'playing' && ['ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(e.code);
  }

  function handleKeyUp(e: KeyboardEvent): void {
    keys.delete(e.code);
  }

  function handleClick(e: MouseEvent): void {
    const target = e.target as HTMLElement;
    const actionEl = target.closest<HTMLElement>('[data-cf], [data-res]');
    if (!actionEl) return;
    const cf = actionEl.dataset.cf;
    const res = actionEl.dataset.res;

    if (cf === 'play' || res === 'again') {
      ctx.sound.unlock();
      ctx.sound.playClick();
      resetGame();
    } else if (cf === 'exit' || cf === 'exit-hud' || res === 'world') {
      ctx.sound.playClick();
      ctx.onExit();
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
        viewportEl.appendChild(renderer.domElement);
        buildScene();
        resize();
      } catch {
        viewportEl.innerHTML = '<div style="display:flex;height:100%;align-items:center;justify-content:center;color:#fed7aa;padding:24px;text-align:center;">3D WebGL is unavailable in this browser. Try exiting back to the world.</div>';
      }

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(viewportEl);
      }
      window.addEventListener('resize', resize);
      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('keyup', handleKeyUp);
      window.addEventListener('pointerup', handlePointerUp);
      viewportEl.addEventListener('pointermove', handlePointerMove);
      viewportEl.addEventListener('pointerdown', handlePointerDown);
      root.addEventListener('click', handleClick);

      lastTime = performance.now();
      rafId = window.requestAnimationFrame(loop);
    },

    destroy(): void {
      destroyed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (toastTimer) window.clearTimeout(toastTimer);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('pointerup', handlePointerUp);
      viewportEl.removeEventListener('pointermove', handlePointerMove);
      viewportEl.removeEventListener('pointerdown', handlePointerDown);
      root.removeEventListener('click', handleClick);

      if (scene) {
        for (const d of debris) {
          scene.remove(d.mesh);
          (d.mesh.material as THREE.Material).dispose();
        }
        debris = [];
        disposeObject(scene);
        scene = null;
      }
      debrisGeo.dispose();
      runwayTex?.dispose();
      runwayTex = null;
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
