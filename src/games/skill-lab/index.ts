import * as THREE from 'three';
import type {
  MiniGameContext,
  MiniGameFactory,
  MiniGameInstance,
  SkillItem,
  TimeOfDay,
} from '../../types/world';

interface TileNode {
  id: number;
  pairKey: string;
  skill: SkillItem;
  variant: 'name' | 'category';
  accent: string;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  rimMat: THREE.MeshBasicMaterial;
  basePos: THREE.Vector3;
  flipped: boolean;
  matched: boolean;
  wrongTimer: number;
  rotY: number;
  targetRotY: number;
  phase: number;
}

interface NeuralBeam {
  mesh: THREE.Mesh;
  pulse: THREE.Mesh;
  a: THREE.Vector3;
  b: THREE.Vector3;
  t: number;
}

interface Spark {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

const ACCENT_PALETTE = [
  '#38bdf8',
  '#a855f7',
  '#22d3ee',
  '#f472b6',
  '#34d399',
  '#fbbf24',
  '#818cf8',
  '#fb923c',
];

const DEFAULT_TIME = 75;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function getSkyPalette(time: TimeOfDay): { top: string; mid: string; bottom: string; fog: number; sun: number; amb: number } {
  if (time === 'day') {
    return { top: '#1e1b4b', mid: '#4338ca', bottom: '#67e8f9', fog: 0x262666, sun: 0xe0f2fe, amb: 0xa5b4fc };
  }
  if (time === 'dusk') {
    return { top: '#1e1038', mid: '#581c87', bottom: '#ec4899', fog: 0x28104a, sun: 0xf5d0fe, amb: 0xc084fc };
  }
  return { top: '#040615', mid: '#1d0d42', bottom: '#0e284f', fog: 0x0e0a2a, sun: 0xa5f3fc, amb: 0x818cf8 };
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

function createCardBackTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, '#2e1065');
    grad.addColorStop(1, '#0c1e42');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, 228, 228);

    ctx.strokeStyle = 'rgba(168, 85, 247, 0.65)';
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.arc(128, 128, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#a5f3fc';
    ctx.font = 'bold 58px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✦', 128, 130);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

function createCardFaceTexture(skill: SkillItem, variant: 'name' | 'category', accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, '#130d36');
    grad.addColorStop(1, '#081e36');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = accent;
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 236, 236);

    // Icon
    ctx.font = '64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(skill.icon ?? '⚡', 128, 66);

    if (variant === 'name') {
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 24px system-ui, sans-serif';
      const lines = wrapText(ctx, skill.name, 206);
      lines.forEach((ln, idx) => ctx.fillText(ln, 128, 134 + idx * 27));

      ctx.fillStyle = accent;
      ctx.font = '800 16px system-ui, sans-serif';
      ctx.fillText('SKILL NODE', 128, 224);
    } else {
      ctx.fillStyle = '#f5f3ff';
      ctx.font = '800 27px system-ui, sans-serif';
      const lines = wrapText(ctx, skill.category, 206);
      lines.forEach((ln, idx) => ctx.fillText(ln, 128, 138 + idx * 28));

      // Mastery bar
      ctx.fillStyle = 'rgba(148, 163, 184, 0.3)';
      ctx.fillRect(38, 194, 180, 12);
      ctx.fillStyle = accent;
      ctx.fillRect(38, 194, 180 * Math.max(0.1, Math.min(1, skill.level / 100)), 12);

      ctx.fillStyle = accent;
      ctx.font = '800 16px system-ui, sans-serif';
      ctx.fillText(`${skill.level}% MASTERY`, 128, 226);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function disposeObject(obj: THREE.Object3D, skipTextures?: Set<THREE.Texture>): void {
  obj.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material;
    if (mat) {
      const mats = Array.isArray(mat) ? mat : [mat];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        if (std.map && !skipTextures?.has(std.map)) std.map.dispose();
        if (std.emissiveMap && !skipTextures?.has(std.emissiveMap)) std.emissiveMap.dispose();
        m.dispose();
      }
    }
  });
}

const SCOPED_CSS = `
.sl-root {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #08051a;
  color: #f5f3ff;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  user-select: none;
}
.sl-viewport {
  position: absolute;
  inset: 0;
  cursor: pointer;
}
.sl-viewport canvas {
  display: block;
  width: 100% !important;
  height: 100% !important;
}
.sl-hud {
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
.sl-hud-group {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  pointer-events: auto;
}
.sl-stat {
  min-width: 56px;
  padding: 5px 11px;
  border-radius: 12px;
  background: rgba(18, 10, 44, 0.74);
  border: 1px solid rgba(168, 85, 247, 0.38);
  backdrop-filter: blur(10px);
}
.sl-stat-label {
  display: block;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #d8b4fe;
}
.sl-stat-val {
  font-size: 15px;
  font-weight: 800;
  color: #ffffff;
  font-variant-numeric: tabular-nums;
}
.sl-stat-val.sl-cyan { color: #22d3ee; }
.sl-toast {
  position: absolute;
  bottom: 48px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 5;
  padding: 5px 16px;
  border-radius: 999px;
  background: rgba(14, 165, 233, 0.28);
  border: 1px solid rgba(34, 211, 238, 0.55);
  backdrop-filter: blur(8px);
  font-size: 12px;
  font-weight: 800;
  color: #e0f2fe;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.2s ease;
  white-space: nowrap;
}
.sl-toast.sl-show { opacity: 1; }
.sl-footer {
  position: absolute;
  bottom: 12px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 4;
  padding: 5px 14px;
  border-radius: 999px;
  background: rgba(12, 8, 32, 0.74);
  border: 1px solid rgba(168, 85, 247, 0.3);
  backdrop-filter: blur(8px);
  font-size: 11px;
  color: #d8b4fe;
  white-space: nowrap;
}
.sl-overlay {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(8, 5, 22, 0.76);
  backdrop-filter: blur(8px);
}
.sl-overlay.sl-hidden { display: none; }
.sl-modal {
  width: 100%;
  max-width: 465px;
  max-height: 92%;
  overflow-y: auto;
  padding: 24px 22px;
  border-radius: 20px;
  background: linear-gradient(160deg, rgba(32, 16, 68, 0.95), rgba(10, 12, 32, 0.98));
  border: 1px solid rgba(168, 85, 247, 0.55);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65), 0 0 40px rgba(168, 85, 247, 0.28);
  text-align: center;
}
.sl-modal.sl-win {
  border-color: rgba(34, 211, 238, 0.75);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65), 0 0 44px rgba(34, 211, 238, 0.3);
}
.sl-icon { font-size: 42px; line-height: 1; margin-bottom: 8px; }
.sl-title {
  margin: 0;
  font-size: 27px;
  font-weight: 900;
  background: linear-gradient(90deg, #c084fc, #22d3ee);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.sl-subtitle {
  margin: 8px 0 14px;
  font-size: 13.5px;
  line-height: 1.45;
  color: #ddd6fe;
}
.sl-stats-row {
  display: flex;
  justify-content: center;
  gap: 12px;
  margin: 10px 0 14px;
}
.sl-mini {
  padding: 8px 14px;
  border-radius: 12px;
  background: rgba(15, 10, 36, 0.85);
  border: 1px solid rgba(192, 132, 252, 0.25);
}
.sl-mini small {
  display: block;
  font-size: 9.5px;
  color: #c4b5fd;
  text-transform: uppercase;
  letter-spacing: 0.08em;
}
.sl-mini strong { font-size: 19px; color: #ffffff; }
.sl-mastery {
  text-align: left;
  margin: 12px 0 14px;
  padding: 10px 12px;
  border-radius: 14px;
  background: rgba(9, 12, 28, 0.8);
  border: 1px solid rgba(34, 211, 238, 0.28);
  max-height: 170px;
  overflow-y: auto;
}
.sl-m-row { margin-bottom: 7px; }
.sl-m-row:last-child { margin-bottom: 0; }
.sl-m-head {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  font-weight: 700;
  color: #e2e8f0;
  margin-bottom: 3px;
}
.sl-m-track {
  height: 6px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.2);
  overflow: hidden;
}
.sl-m-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #a855f7, #22d3ee);
}
.sl-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-top: 14px;
}
.sl-btn {
  padding: 10px 20px;
  border-radius: 12px;
  border: 1px solid transparent;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.12s ease;
}
.sl-btn:active { transform: scale(0.96); }
.sl-btn-primary {
  background: linear-gradient(135deg, #a855f7, #06b6d4);
  color: #ffffff;
  box-shadow: 0 6px 20px rgba(168, 85, 247, 0.45);
}
.sl-btn-ghost {
  background: rgba(30, 22, 58, 0.8);
  border-color: rgba(192, 132, 252, 0.35);
  color: #f5f3ff;
}
@media (max-width: 560px) {
  .sl-title { font-size: 22px; }
  .sl-footer { font-size: 10px; }
}
`;

export const createGame: MiniGameFactory = (ctx: MiniGameContext): MiniGameInstance => {
  const sourceSkills: SkillItem[] =
    ctx.profile.skills.length >= 2
      ? ctx.profile.skills.slice(0, 8)
      : [
          { name: 'Agentic AI', category: 'AI & Cloud', level: 96, icon: '🤖' },
          { name: 'Analytics', category: 'Data', level: 90, icon: '📊' },
          { name: 'Cold Chain', category: 'Operations', level: 93, icon: '🧊' },
          { name: 'Gov Policy', category: 'Strategy', level: 89, icon: '🏛️' },
        ];

  const totalPairs = sourceSkills.length;
  const maxMoves = Math.max(12, totalPairs * 3 - 2);

  let destroyed = false;
  let rafId = 0;
  let tickTimer = 0;
  let previewTimer = 0;
  let lockTimer = 0;
  let winTimer = 0;
  let toastTimer = 0;
  let resizeObserver: ResizeObserver | null = null;
  let lastTime = 0;
  let elapsed = 0;

  type Phase = 'title' | 'preview' | 'playing' | 'won' | 'gameover';
  let phase: Phase = 'title';
  let selectedIds: number[] = [];
  let matchedPairs = 0;
  let movesLeft = maxMoves;
  let movesUsed = 0;
  let timeLeft = DEFAULT_TIME;
  let score = 0;
  let streak = 0;
  let focusedIndex = 0;
  let hoveredId: number | null = null;
  let roundReported = false;
  let mouseNX = 0;
  let mouseNY = 0;

  // Three.js objects
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let domeMesh: THREE.LineSegments | null = null;
  let outerRing: THREE.Mesh | null = null;
  let focusReticle: THREE.Mesh | null = null;
  let boardGroup: THREE.Group | null = null;
  let sharedBackTex: THREE.CanvasTexture | null = null;
  const skipTexSet = new Set<THREE.Texture>();
  const sparkGeo = new THREE.OctahedronGeometry(0.11, 0);
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  let tiles: TileNode[] = [];
  let beams: NeuralBeam[] = [];
  let sparks: Spark[] = [];

  const root = document.createElement('div');
  root.className = 'sl-root';
  root.innerHTML = `
    <style>${SCOPED_CSS}</style>
    <div class="sl-viewport" data-sl="viewport"></div>
    <div class="sl-hud">
      <div class="sl-hud-group">
        <div class="sl-stat"><span class="sl-stat-label">Pairs</span><span class="sl-stat-val sl-cyan" data-sl="pairs">0 / ${totalPairs}</span></div>
        <div class="sl-stat"><span class="sl-stat-label">Moves</span><span class="sl-stat-val" data-sl="moves">${maxMoves}</span></div>
        <div class="sl-stat"><span class="sl-stat-label">Time</span><span class="sl-stat-val" data-sl="time">${DEFAULT_TIME}s</span></div>
        <div class="sl-stat"><span class="sl-stat-label">Score</span><span class="sl-stat-val sl-cyan" data-sl="score">0</span></div>
        <div class="sl-stat"><span class="sl-stat-label">Streak</span><span class="sl-stat-val" data-sl="streak">x1</span></div>
      </div>
      <div class="sl-hud-group">
        <button class="sl-btn sl-btn-ghost" type="button" data-sl="exit-hud" style="padding:7px 14px;font-size:12px;">Exit</button>
      </div>
    </div>
    <div class="sl-toast" data-sl="toast"></div>
    <div class="sl-footer">Click / Tap 3D crystal tiles (or Arrow keys + Space) to link each skill to its category</div>
    <div class="sl-overlay" data-sl="title-overlay">
      <div class="sl-modal">
        <div class="sl-icon">${escapeHtml(ctx.building.icon)}</div>
        <h2 class="sl-title">${escapeHtml(ctx.building.miniGameTitle)} 3D</h2>
        <p class="sl-subtitle">
          Inside the glowing geodesic dome, flip &amp; link all <strong>${totalPairs} 3D skill crystals</strong> to their category &amp; mastery partners. Watch the quick opening flash!
        </p>
        <div class="sl-actions">
          <button class="sl-btn sl-btn-primary" type="button" data-sl="play">Play 3D</button>
          <button class="sl-btn sl-btn-ghost" type="button" data-sl="exit">Exit</button>
        </div>
      </div>
    </div>
    <div class="sl-overlay sl-hidden" data-sl="result-overlay">
      <div class="sl-modal" data-sl="result-modal">
        <div class="sl-icon" data-sl="res-icon">🧬</div>
        <h2 class="sl-title" data-sl="res-title">Neural Sync Complete!</h2>
        <p class="sl-subtitle" data-sl="res-subtitle"></p>
        <div class="sl-stats-row">
          <div class="sl-mini"><small>Score</small><strong data-sl="res-score">0</strong></div>
          <div class="sl-mini"><small>Moves Used</small><strong data-sl="res-moves">0</strong></div>
          <div class="sl-mini"><small>Time Left</small><strong data-sl="res-time">0s</strong></div>
        </div>
        <div class="sl-mastery" data-sl="res-mastery"></div>
        <div class="sl-actions" data-sl="res-actions"></div>
      </div>
    </div>
  `;

  const q = <T extends HTMLElement>(sel: string): T => root.querySelector(`[data-sl="${sel}"]`) as T;
  const viewportEl = q<HTMLDivElement>('viewport');
  const pairsEl = q<HTMLSpanElement>('pairs');
  const movesEl = q<HTMLSpanElement>('moves');
  const timeEl = q<HTMLSpanElement>('time');
  const scoreEl = q<HTMLSpanElement>('score');
  const streakEl = q<HTMLSpanElement>('streak');
  const toastEl = q<HTMLDivElement>('toast');
  const titleOverlay = q<HTMLDivElement>('title-overlay');
  const resultOverlay = q<HTMLDivElement>('result-overlay');
  const resultModal = q<HTMLDivElement>('result-modal');
  const resIcon = q<HTMLDivElement>('res-icon');
  const resTitle = q<HTMLHeadingElement>('res-title');
  const resSubtitle = q<HTMLParagraphElement>('res-subtitle');
  const resScore = q<HTMLElement>('res-score');
  const resMoves = q<HTMLElement>('res-moves');
  const resTime = q<HTMLElement>('res-time');
  const resMastery = q<HTMLDivElement>('res-mastery');
  const resActions = q<HTMLDivElement>('res-actions');

  function showToast(text: string): void {
    toastEl.textContent = text;
    toastEl.classList.add('sl-show');
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('sl-show'), 1400);
  }

  function updateHud(): void {
    pairsEl.textContent = `${matchedPairs} / ${totalPairs}`;
    movesEl.textContent = String(movesLeft);
    timeEl.textContent = `${Math.max(0, timeLeft)}s`;
    scoreEl.textContent = String(Math.round(score));
    streakEl.textContent = `x${Math.max(1, streak + 1)}`;
  }

  function clearTimers(): void {
    if (tickTimer) {
      window.clearInterval(tickTimer);
      tickTimer = 0;
    }
    if (previewTimer) {
      window.clearTimeout(previewTimer);
      previewTimer = 0;
    }
    if (lockTimer) {
      window.clearTimeout(lockTimer);
      lockTimer = 0;
    }
    if (winTimer) {
      window.clearTimeout(winTimer);
      winTimer = 0;
    }
  }

  function spawnSparks(pos: THREE.Vector3, colorHex: string, count = 16): void {
    if (!scene) return;
    const color = new THREE.Color(colorHex);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.position.copy(pos);
      scene.add(mesh);
      const a = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 4.2;
      sparks.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.7 + 1.2,
        vz: (Math.random() - 0.5) * 3.0,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.4,
      });
    }
  }

  function addNeuralBeam(posA: THREE.Vector3, posB: THREE.Vector3, colorHex: string): void {
    if (!scene) return;
    const a = posA.clone();
    const b = posB.clone();
    a.z -= 0.15;
    b.z -= 0.15;
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const geo = new THREE.CylinderGeometry(0.035, 0.035, len, 8);
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex), transparent: true, opacity: 0.7 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    scene.add(mesh);

    const pulse = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    pulse.position.copy(a);
    scene.add(pulse);
    beams.push({ mesh, pulse, a, b, t: Math.random() });
  }

  function clearBoard(): void {
    if (!boardGroup || !scene) return;
    while (boardGroup.children.length > 0) {
      const ch = boardGroup.children[0];
      boardGroup.remove(ch);
      disposeObject(ch, skipTexSet);
    }
    tiles = [];
    for (const bm of beams) {
      scene.remove(bm.mesh);
      disposeObject(bm.mesh, skipTexSet);
      scene.remove(bm.pulse);
      disposeObject(bm.pulse, skipTexSet);
    }
    beams = [];
    for (const sp of sparks) {
      scene.remove(sp.mesh);
      (sp.mesh.material as THREE.Material).dispose();
    }
    sparks = [];
  }

  function createTileMesh(skill: SkillItem, variant: 'name' | 'category', accent: string, id: number): {
    group: THREE.Group;
    hitMesh: THREE.Mesh;
    rimMat: THREE.MeshBasicMaterial;
  } {
    const group = new THREE.Group();
    const w = 1.62;
    const h = 1.62;
    const d = 0.14;

    if (!sharedBackTex) {
      sharedBackTex = createCardBackTexture();
      skipTexSet.add(sharedBackTex);
    }
    const faceTex = createCardFaceTexture(skill, variant, accent);

    const sideMat = new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.3, metalness: 0.7 });
    const frontMat = new THREE.MeshBasicMaterial({ map: sharedBackTex });
    const backMat = new THREE.MeshBasicMaterial({ map: faceTex });

    const bodyGeo = new THREE.BoxGeometry(w, h, d);
    // Box faces: +x, -x, +y, -y, +z (faces camera when rotY=0), -z (faces camera when rotY=PI)
    const body = new THREE.Mesh(bodyGeo, [sideMat, sideMat, sideMat, sideMat, frontMat, backMat]);
    body.userData = { tileId: id };
    group.add(body);

    const rimMat = new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.5 });
    const rim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, h + 0.08, d - 0.04), rimMat);
    group.add(rim);

    return { group, hitMesh: body, rimMat };
  }

  function populateBoard(initialFlipped: boolean): void {
    if (!boardGroup) return;
    clearBoard();

    const cardsData: Array<{ pairKey: string; skill: SkillItem; variant: 'name' | 'category'; accent: string }> = [];
    sourceSkills.forEach((skill, idx) => {
      const accent = ACCENT_PALETTE[idx % ACCENT_PALETTE.length];
      cardsData.push({ pairKey: skill.name, skill, variant: 'name', accent });
      cardsData.push({ pairKey: skill.name, skill, variant: 'category', accent });
    });

    const shuffled = shuffle(cardsData);
    const cols = 4;
    const rows = Math.ceil(shuffled.length / cols);
    const spacingX = 2.02;
    const spacingY = 1.98;

    shuffled.forEach((item, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = (col - (cols - 1) / 2) * spacingX;
      const y = ((rows - 1) / 2 - row) * spacingY;
      // Gentle amphitheater arc in Z for gorgeous 3D depth!
      const z = -Math.pow(Math.abs(x) / 3.8, 1.5) * 0.65;

      const id = idx + 1;
      const built = createTileMesh(item.skill, item.variant, item.accent, id);
      built.group.position.set(x, y, z);
      built.group.rotation.y = initialFlipped ? Math.PI : 0;
      boardGroup!.add(built.group);

      tiles.push({
        id,
        pairKey: item.pairKey,
        skill: item.skill,
        variant: item.variant,
        accent: item.accent,
        group: built.group,
        hitMesh: built.hitMesh,
        rimMat: built.rimMat,
        basePos: new THREE.Vector3(x, y, z),
        flipped: initialFlipped,
        matched: false,
        wrongTimer: 0,
        rotY: initialFlipped ? Math.PI : 0,
        targetRotY: initialFlipped ? Math.PI : 0,
        phase: idx * 0.45,
      });
    });
  }

  function buildScene(): void {
    const timeOfDay = ctx.state.getState().timeOfDay;
    const pal = getSkyPalette(timeOfDay);

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(pal.fog, 0.022);

    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(90, 20, 14),
      new THREE.MeshBasicMaterial({ map: createSkyTex(timeOfDay), side: THREE.BackSide, fog: false }),
    );
    scene.add(skyDome);

    camera = new THREE.PerspectiveCamera(44, 1, 0.1, 150);
    camera.position.set(0, 0.2, 12.2);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.HemisphereLight(pal.amb, 0x0f0a2a, 1.1));
    const dir = new THREE.DirectionalLight(pal.sun, 1.4);
    dir.position.set(8, 12, 14);
    scene.add(dir);

    // Rotating geodesic dome wireframe shell surrounding the cards!
    const domeGeo = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(9.6, 1));
    domeMesh = new THREE.LineSegments(
      domeGeo,
      new THREE.LineBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.26 }),
    );
    scene.add(domeMesh);

    outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(6.8, 0.06, 10, 64),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.36 }),
    );
    outerRing.rotation.x = Math.PI / 2.2;
    scene.add(outerRing);

    focusReticle = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.07, 4),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
    );
    focusReticle.rotation.z = Math.PI / 4;
    focusReticle.visible = false;
    scene.add(focusReticle);

    boardGroup = new THREE.Group();
    scene.add(boardGroup);

    populateBoard(false);
  }

  function finishGame(won: boolean): void {
    if (roundReported) return;
    roundReported = true;
    clearTimers();
    phase = won ? 'won' : 'gameover';
    if (focusReticle) focusReticle.visible = false;

    if (won) {
      score += movesLeft * 45 + timeLeft * 15;
      ctx.sound.playVictory();
      tiles.forEach((t, i) => {
        if (i % 2 === 0) spawnSparks(t.group.position, t.accent, 10);
      });
    } else {
      ctx.sound.playError();
    }

    const finalScore = Math.round(score);
    ctx.onComplete({
      buildingId: ctx.building.id,
      score: finalScore,
      maxScore: 3000,
      won,
      badgeTitle: won ? ctx.building.badgeTitle : undefined,
      summary: won
        ? `Linked all ${totalPairs} 3D skill pairs in ${movesUsed} moves (${timeLeft}s left).`
        : `Linked ${matchedPairs} of ${totalPairs} pairs before running out of ${timeLeft <= 0 ? 'time' : 'moves'}.`,
    });

    resultModal.className = won ? 'sl-modal sl-win' : 'sl-modal';
    resIcon.textContent = won ? '🧬' : '⏱️';
    resTitle.textContent = won ? `${ctx.building.badgeTitle} Unlocked!` : 'Neural Sync Incomplete';
    resSubtitle.textContent = won
      ? 'All 3D neural links locked! Here is your Skill Lab mastery summary:'
      : `You linked ${matchedPairs} of ${totalPairs} pairs. Give it another run!`;
    resScore.textContent = String(finalScore);
    resMoves.textContent = String(movesUsed);
    resTime.textContent = `${Math.max(0, timeLeft)}s`;

    resMastery.innerHTML = sourceSkills
      .map(
        (s) => `
        <div class="sl-m-row">
          <div class="sl-m-head">
            <span>${escapeHtml(s.icon ?? '⚡')} ${escapeHtml(s.name)} <em style="color:#a5b4fc;font-style:normal;">(${escapeHtml(s.category)})</em></span>
            <span>${s.level}%</span>
          </div>
          <div class="sl-m-track"><div class="sl-m-fill" style="width:${Math.max(8, Math.min(100, s.level))}%"></div></div>
        </div>`,
      )
      .join('');
    resMastery.style.display = won ? 'block' : 'none';

    resActions.innerHTML = `
      <button class="sl-btn sl-btn-primary" type="button" data-res="again">${won ? 'Play Again' : 'Retry'}</button>
      <button class="sl-btn sl-btn-ghost" type="button" data-res="world">Back to World</button>
    `;
    updateHud();
    resultOverlay.classList.remove('sl-hidden');
  }

  function startRound(): void {
    clearTimers();
    roundReported = false;
    selectedIds = [];
    matchedPairs = 0;
    movesLeft = maxMoves;
    movesUsed = 0;
    timeLeft = DEFAULT_TIME;
    score = 0;
    streak = 0;
    focusedIndex = 0;

    populateBoard(true);
    phase = 'preview';
    titleOverlay.classList.add('sl-hidden');
    resultOverlay.classList.add('sl-hidden');
    updateHud();
    showToast('Memorize the 3D neural links...');

    previewTimer = window.setTimeout(() => {
      if (destroyed || phase !== 'preview') return;
      tiles.forEach((t) => {
        t.flipped = false;
        t.targetRotY = 0;
      });
      phase = 'playing';
      showToast('Link all matching skill & category pairs!');

      tickTimer = window.setInterval(() => {
        if (destroyed || phase !== 'playing') return;
        timeLeft -= 1;
        updateHud();
        if (timeLeft <= 0) finishGame(false);
      }, 1000);
    }, 1700);
  }

  function handleFlip(tileId: number): void {
    if (phase !== 'playing' || lockTimer !== 0) return;
    const idx = tiles.findIndex((t) => t.id === tileId);
    if (idx === -1) return;
    const tile = tiles[idx];
    if (tile.flipped || tile.matched) return;

    focusedIndex = idx;
    tile.flipped = true;
    tile.targetRotY = Math.PI;
    selectedIds.push(tile.id);
    ctx.sound.playClick();

    if (selectedIds.length === 2) {
      movesUsed += 1;
      movesLeft = Math.max(0, movesLeft - 1);
      const [idA, idB] = selectedIds;
      const tileA = tiles.find((t) => t.id === idA)!;
      const tileB = tiles.find((t) => t.id === idB)!;

      if (tileA.pairKey === tileB.pairKey) {
        tileA.matched = true;
        tileB.matched = true;
        matchedPairs += 1;
        streak += 1;
        const pts = 150 + streak * 60;
        score += pts;
        selectedIds = [];
        ctx.sound.playScore();

        addNeuralBeam(tileA.basePos, tileB.basePos, tileA.accent);
        spawnSparks(tileA.group.position, tileA.accent, 14);
        spawnSparks(tileB.group.position, '#22d3ee', 14);
        showToast(`${tileA.skill.name} linked! +${pts}`);
        updateHud();

        if (matchedPairs === totalPairs) {
          winTimer = window.setTimeout(() => {
            winTimer = 0;
            if (!destroyed) finishGame(true);
          }, 420);
        } else if (movesLeft <= 0) {
          finishGame(false);
        }
      } else {
        streak = 0;
        tileA.wrongTimer = 0.55;
        tileB.wrongTimer = 0.55;
        ctx.sound.playError();
        updateHud();

        lockTimer = window.setTimeout(() => {
          lockTimer = 0;
          if (destroyed) return;
          tileA.flipped = false;
          tileB.flipped = false;
          tileA.targetRotY = 0;
          tileB.targetRotY = 0;
          selectedIds = [];
          if (movesLeft <= 0 && phase === 'playing') {
            finishGame(false);
          }
        }, 640);
      }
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
    // Keep all 4 columns nicely framed on narrow mobile portrait viewports
    camera.position.z = w < 520 ? 15.8 : w < 720 ? 13.6 : 11.4;
  }

  function loop(now: number): void {
    if (destroyed || !renderer || !scene || !camera) return;
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    elapsed += dt;

    if (domeMesh) {
      domeMesh.rotation.y += dt * 0.08;
      domeMesh.rotation.x += dt * 0.03;
    }
    if (outerRing) {
      outerRing.rotation.z += dt * 0.25;
    }

    // Parallax camera orbit
    const targetCamX = mouseNX * 1.15;
    const targetCamY = -mouseNY * 0.65 + 0.15;
    camera.position.x += (targetCamX - camera.position.x) * Math.min(1, dt * 4);
    camera.position.y += (targetCamY - camera.position.y) * Math.min(1, dt * 4);
    camera.lookAt(0, 0, 0);

    // Animate tiles
    tiles.forEach((t, idx) => {
      t.rotY += (t.targetRotY - t.rotY) * Math.min(1, dt * 11);
      t.group.rotation.y = t.rotY;

      let shakeX = 0;
      if (t.wrongTimer > 0) {
        t.wrongTimer = Math.max(0, t.wrongTimer - dt);
        shakeX = Math.sin(elapsed * 45) * 0.12;
      }
      const hoverBoost = t.id === hoveredId && phase === 'playing' && !t.matched ? 0.36 : 0;
      const flipPop = t.flipped && !t.matched ? 0.45 : 0;
      t.group.position.x = t.basePos.x + shakeX;
      t.group.position.y = t.basePos.y + Math.sin(elapsed * 1.7 + t.phase) * 0.07;
      t.group.position.z += (t.basePos.z + hoverBoost + flipPop - t.group.position.z) * Math.min(1, dt * 9);

      if (t.wrongTimer > 0) {
        t.rimMat.color.setHex(0xf43f5e);
        t.rimMat.opacity = 0.95;
      } else if (t.matched) {
        t.rimMat.color.setHex(0x22d3ee);
        t.rimMat.opacity = 0.92;
      } else if (t.id === hoveredId || (idx === focusedIndex && phase === 'playing')) {
        t.rimMat.color.setHex(0x38bdf8);
        t.rimMat.opacity = 0.85;
      } else {
        t.rimMat.color.set(t.accent);
        t.rimMat.opacity = 0.42;
      }
    });

    if (focusReticle) {
      const fTile = tiles[focusedIndex];
      if (fTile && phase === 'playing') {
        focusReticle.visible = true;
        focusReticle.position.set(fTile.group.position.x, fTile.group.position.y, fTile.group.position.z - 0.12);
        focusReticle.scale.setScalar(1.12 + Math.sin(elapsed * 4) * 0.04);
      } else {
        focusReticle.visible = false;
      }
    }

    // Neural beam pulses
    for (const bm of beams) {
      bm.t = (bm.t + dt * 0.85) % 1;
      bm.pulse.position.lerpVectors(bm.a, bm.b, bm.t);
    }

    // Sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life += dt;
      s.vy -= 6.5 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      s.mesh.rotation.x += dt * 4;
      s.mesh.rotation.y += dt * 4;
      const p = s.life / s.maxLife;
      s.mesh.scale.setScalar(Math.max(0.01, 1 - p));
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - p);
      if (s.life >= s.maxLife) {
        scene.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        sparks.splice(i, 1);
      }
    }

    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(loop);
  }

  function pickTile(e: PointerEvent): number | null {
    if (!camera || tiles.length === 0) return null;
    const rect = viewportEl.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(tiles.map((t) => t.hitMesh), false);
    if (hits.length === 0) return null;
    const id = hits[0].object.userData?.tileId;
    return typeof id === 'number' ? id : null;
  }

  function handlePointerMove(e: PointerEvent): void {
    const rect = viewportEl.getBoundingClientRect();
    mouseNX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    mouseNY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    if (phase === 'playing') {
      hoveredId = pickTile(e);
      viewportEl.style.cursor = hoveredId !== null ? 'pointer' : 'default';
    }
  }

  function handlePointerDown(e: PointerEvent): void {
    if (phase !== 'playing') return;
    if ((e.target as HTMLElement).closest('button')) return;
    ctx.sound.unlock();
    const id = pickTile(e);
    if (id !== null) handleFlip(id);
  }

  function handleKeyDown(e: KeyboardEvent): void {
    if (phase !== 'playing' || tiles.length === 0) return;
    const cols = 4;
    if (e.code === 'ArrowRight') {
      e.preventDefault();
      focusedIndex = (focusedIndex + 1) % tiles.length;
    } else if (e.code === 'ArrowLeft') {
      e.preventDefault();
      focusedIndex = (focusedIndex - 1 + tiles.length) % tiles.length;
    } else if (e.code === 'ArrowDown') {
      e.preventDefault();
      focusedIndex = (focusedIndex + cols) % tiles.length;
    } else if (e.code === 'ArrowUp') {
      e.preventDefault();
      focusedIndex = (focusedIndex - cols + tiles.length) % tiles.length;
    } else if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      handleFlip(tiles[focusedIndex].id);
    }
  }

  function handleClick(e: MouseEvent): void {
    const target = e.target as HTMLElement;
    const actionEl = target.closest<HTMLElement>('[data-sl], [data-res]');
    if (!actionEl) return;
    const sl = actionEl.dataset.sl;
    const res = actionEl.dataset.res;

    if (sl === 'play' || res === 'again') {
      ctx.sound.unlock();
      ctx.sound.playClick();
      startRound();
    } else if (sl === 'exit' || sl === 'exit-hud' || res === 'world') {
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
        viewportEl.innerHTML = '<div style="display:flex;height:100%;align-items:center;justify-content:center;color:#d8b4fe;padding:24px;text-align:center;">3D WebGL is unavailable in this browser. Try exiting back to the world.</div>';
      }

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(viewportEl);
      }
      window.addEventListener('resize', resize);
      window.addEventListener('keydown', handleKeyDown);
      viewportEl.addEventListener('pointermove', handlePointerMove);
      viewportEl.addEventListener('pointerdown', handlePointerDown);
      root.addEventListener('click', handleClick);

      lastTime = performance.now();
      rafId = window.requestAnimationFrame(loop);
    },

    destroy(): void {
      destroyed = true;
      clearTimers();
      if (toastTimer) window.clearTimeout(toastTimer);
      if (rafId) window.cancelAnimationFrame(rafId);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', handleKeyDown);
      viewportEl.removeEventListener('pointermove', handlePointerMove);
      viewportEl.removeEventListener('pointerdown', handlePointerDown);
      root.removeEventListener('click', handleClick);

      if (scene) {
        for (const sp of sparks) {
          scene.remove(sp.mesh);
          (sp.mesh.material as THREE.Material).dispose();
        }
        sparks = [];
        disposeObject(scene);
        scene = null;
      }
      sparkGeo.dispose();
      sharedBackTex?.dispose();
      sharedBackTex = null;
      skipTexSet.clear();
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
