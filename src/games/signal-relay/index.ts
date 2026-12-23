import * as THREE from 'three';
import type { MiniGameContext, MiniGameFactory, MiniGameInstance, TimeOfDay } from '../../types/world';

// Directions: 0 = North (-Z), 1 = East (+X), 2 = South (+Z), 3 = West (-X)
type Dir = 0 | 1 | 2 | 3;
type TileKind = 'source' | 'target' | 'straight' | 'corner' | 'tee' | 'empty';

interface TileBlueprint {
  kind: TileKind;
  solvedRot: number;
  startRot: number;
  onSolution?: boolean;
}

interface LevelDef {
  name: string;
  size: number;
  parMoves: number;
  tiles: TileBlueprint[][];
}

interface Tile3D {
  row: number;
  col: number;
  kind: TileKind;
  rot: number;
  targetAngle: number;
  currentAngle: number;
  solvedRot: number;
  onSolution: boolean;
  powered: boolean;
  hinted: boolean;
  group: THREE.Group;
  rotor: THREE.Group;
  baseMat: THREE.MeshStandardMaterial;
  coreMat: THREE.MeshStandardMaterial;
  beamMats: THREE.MeshBasicMaterial[];
  hitMesh: THREE.Mesh;
  popTimer: number;
}

interface PulseRing3D {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

const STYLE_ID = 'sr-styles';
const TOTAL_TIME = 150;
const TILE_SPACING = 2.45;

const DR: readonly number[] = [-1, 0, 1, 0];
const DC: readonly number[] = [0, 1, 0, -1];

function basePorts(kind: TileKind): Dir[] {
  switch (kind) {
    case 'source':
      return [1]; // East
    case 'target':
      return [3]; // West
    case 'straight':
      return [1, 3]; // East-West
    case 'corner':
      return [0, 1]; // North-East
    case 'tee':
      return [0, 1, 3]; // North-East-West
    case 'empty':
      return [];
  }
}

function getOpenPorts(kind: TileKind, rot: number): Dir[] {
  const r = ((rot % 4) + 4) % 4;
  return basePorts(kind).map((d) => (((d + r) % 4) as Dir));
}

function opposite(d: Dir): Dir {
  return ((d + 2) % 4) as Dir;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHttpsUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function safeEmail(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(trimmed) ? trimmed : null;
}

function getSkyPalette(time: TimeOfDay): { top: number; mid: number; bottom: number; fog: number; ambient: number } {
  if (time === 'day') {
    return { top: 0x38bdf8, mid: 0x0369a1, bottom: 0x082f49, fog: 0x0c4a6e, ambient: 0.95 };
  }
  if (time === 'night') {
    return { top: 0x041222, mid: 0x071a2c, bottom: 0x030811, fog: 0x04101c, ambient: 0.65 };
  }
  return { top: 0x0b354d, mid: 0x092136, bottom: 0x040d18, fog: 0x061929, ambient: 0.8 };
}

function t(kind: TileKind, solvedRot: number, startRot: number, onSolution = false): TileBlueprint {
  return { kind, solvedRot, startRot, onSolution };
}

/**
 * 3 mathematically verified solvable orbital relay circuits (BFS-checked).
 */
const LEVELS: readonly LevelDef[] = [
  {
    name: 'Orbital Uplink',
    size: 4,
    parMoves: 9,
    tiles: [
      [t('source', 0, 0, true), t('corner', 2, 0, true), t('straight', 1, 0), t('corner', 2, 3)],
      [t('corner', 1, 3), t('corner', 0, 2, true), t('corner', 2, 1, true), t('straight', 1, 0)],
      [t('straight', 0, 1), t('tee', 1, 0), t('straight', 1, 0, true), t('corner', 3, 1)],
      [t('corner', 0, 2), t('straight', 0, 1), t('corner', 0, 3, true), t('target', 0, 0, true)],
    ],
  },
  {
    name: 'Relay Matrix',
    size: 5,
    parMoves: 14,
    tiles: [
      [t('source', 0, 0, true), t('straight', 0, 1, true), t('corner', 2, 0, true), t('straight', 0, 1), t('corner', 2, 1)],
      [t('corner', 1, 0), t('corner', 2, 3), t('straight', 1, 0, true), t('corner', 3, 2), t('straight', 1, 0)],
      [t('straight', 1, 0), t('corner', 1, 3, true), t('corner', 3, 1, true), t('tee', 2, 0), t('corner', 3, 0)],
      [t('corner', 0, 2), t('straight', 1, 0, true), t('corner', 2, 1), t('straight', 0, 1), t('corner', 2, 3)],
      [t('straight', 0, 1), t('corner', 0, 2, true), t('straight', 0, 1, true), t('straight', 0, 1, true), t('target', 0, 0, true)],
    ],
  },
  {
    name: 'Global Broadcast',
    size: 5,
    parMoves: 17,
    tiles: [
      [t('corner', 1, 3), t('corner', 1, 0, true), t('straight', 0, 1, true), t('corner', 2, 0, true), t('corner', 2, 1)],
      [t('straight', 1, 0), t('straight', 1, 0, true), t('tee', 0, 2), t('straight', 1, 0, true), t('straight', 1, 0)],
      [t('source', 0, 0, true), t('corner', 3, 1, true), t('straight', 0, 1), t('tee', 1, 3, true), t('corner', 3, 0)],
      [t('corner', 1, 2), t('corner', 0, 3), t('corner', 2, 0), t('straight', 1, 0, true), t('straight', 1, 0)],
      [t('straight', 0, 1), t('tee', 0, 1), t('straight', 0, 1), t('corner', 0, 2, true), t('target', 0, 0, true)],
    ],
  },
];

function injectStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .sr-root {
      position: relative;
      width: 100%;
      height: 100%;
      min-height: 460px;
      background: #040d18;
      border-radius: 16px;
      overflow: hidden;
      font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      color: #ecfeff;
      user-select: none;
    }
    .sr-canvas-host {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }
    .sr-canvas-host canvas {
      display: block;
      width: 100% !important;
      height: 100% !important;
      cursor: pointer;
    }
    .sr-hud {
      position: absolute;
      top: 12px;
      left: 12px;
      right: 12px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      pointer-events: none;
      z-index: 4;
    }
    .sr-hud-group {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .sr-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(6, 22, 36, 0.76);
      border: 1px solid rgba(34, 211, 238, 0.36);
      backdrop-filter: blur(10px);
      font-size: 13px;
      font-weight: 700;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3);
    }
    .sr-pill-gold {
      border-color: rgba(251, 191, 36, 0.52);
      color: #fde68a;
    }
    .sr-pill-lbl {
      font-size: 11px;
      font-weight: 500;
      text-transform: uppercase;
      color: rgba(165, 243, 252, 0.74);
    }
    .sr-hud-btn {
      pointer-events: auto;
      border: 1px solid rgba(34, 211, 238, 0.4);
      background: rgba(10, 36, 52, 0.84);
      color: #cffafe;
      backdrop-filter: blur(8px);
      border-radius: 999px;
      padding: 6px 12px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s ease, transform 0.15s ease;
    }
    .sr-hud-btn:hover {
      background: rgba(34, 211, 238, 0.24);
      transform: translateY(-1px);
    }
    .sr-stage-bar {
      position: absolute;
      bottom: 14px;
      left: 50%;
      transform: translateX(-50%);
      padding: 6px 16px;
      border-radius: 999px;
      background: rgba(6, 22, 36, 0.76);
      border: 1px solid rgba(34, 211, 238, 0.3);
      backdrop-filter: blur(10px);
      font-size: 12px;
      font-weight: 600;
      color: rgba(165, 243, 252, 0.92);
      pointer-events: none;
      z-index: 4;
      white-space: nowrap;
    }
    .sr-overlay {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: rgba(3, 12, 22, 0.58);
      backdrop-filter: blur(8px);
      z-index: 10;
      animation: sr-fade 0.22s ease;
    }
    .sr-overlay.sr-hidden {
      display: none;
    }
    @keyframes sr-fade {
      from { opacity: 0; transform: scale(0.98); }
      to { opacity: 1; transform: scale(1); }
    }
    .sr-card {
      width: 100%;
      max-width: 465px;
      max-height: 92%;
      overflow-y: auto;
      background: linear-gradient(160deg, rgba(10, 32, 48, 0.95), rgba(5, 16, 28, 0.95));
      border: 1px solid rgba(34, 211, 238, 0.42);
      border-radius: 20px;
      padding: 24px 22px;
      text-align: center;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.1);
    }
    .sr-badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #67e8f9;
      background: rgba(34, 211, 238, 0.16);
      border: 1px solid rgba(34, 211, 238, 0.38);
      margin-bottom: 10px;
    }
    .sr-title {
      margin: 0 0 8px;
      font-size: 27px;
      font-weight: 800;
      background: linear-gradient(135deg, #ecfeff, #22d3ee 48%, #fde047);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .sr-sub {
      margin: 0 0 16px;
      font-size: 13.5px;
      line-height: 1.5;
      color: rgba(207, 250, 254, 0.86);
    }
    .sr-stats {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin-bottom: 16px;
    }
    .sr-stat {
      padding: 9px 8px;
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(34, 211, 238, 0.24);
    }
    .sr-stat-val {
      font-size: 18px;
      font-weight: 800;
      color: #fde68a;
    }
    .sr-stat-lbl {
      font-size: 11px;
      color: rgba(165, 243, 252, 0.72);
      margin-top: 2px;
    }
    .sr-contact-card {
      text-align: left;
      padding: 14px;
      border-radius: 14px;
      background: rgba(34, 211, 238, 0.08);
      border: 1px solid rgba(34, 211, 238, 0.32);
      margin-bottom: 16px;
    }
    .sr-contact-heading {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #67e8f9;
      margin-bottom: 6px;
    }
    .sr-contact-note {
      font-size: 12px;
      line-height: 1.45;
      color: rgba(224, 242, 254, 0.84);
      margin: 0 0 10px;
    }
    .sr-link-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 7px 10px;
      border-radius: 10px;
      background: rgba(6, 20, 32, 0.72);
      border: 1px solid rgba(103, 232, 249, 0.22);
      margin-bottom: 6px;
      font-size: 12.5px;
    }
    .sr-link-row:last-child { margin-bottom: 0; }
    .sr-link-a {
      color: #67e8f9;
      text-decoration: none;
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .sr-link-a:hover {
      color: #fde047;
      text-decoration: underline;
    }
    .sr-copy-btn {
      flex-shrink: 0;
      padding: 4px 10px;
      border-radius: 8px;
      border: 1px solid rgba(251, 191, 36, 0.48);
      background: rgba(251, 191, 36, 0.16);
      color: #fef3c7;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }
    .sr-copy-btn:hover {
      background: rgba(251, 191, 36, 0.28);
    }
    .sr-actions {
      display: flex;
      gap: 10px;
      justify-content: center;
      flex-wrap: wrap;
    }
    .sr-btn {
      padding: 11px 22px;
      border-radius: 12px;
      border: none;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
      transition: transform 0.15s ease, box-shadow 0.15s ease;
    }
    .sr-btn-primary {
      background: linear-gradient(135deg, #22d3ee, #fde047);
      color: #051824;
      box-shadow: 0 8px 24px rgba(34, 211, 238, 0.32);
    }
    .sr-btn-primary:hover {
      transform: translateY(-2px);
      box-shadow: 0 12px 28px rgba(34, 211, 238, 0.48);
    }
    .sr-btn-secondary {
      background: rgba(255, 255, 255, 0.08);
      color: #cffafe;
      border: 1px solid rgba(103, 232, 249, 0.3);
    }
    .sr-btn-secondary:hover {
      background: rgba(255, 255, 255, 0.14);
      transform: translateY(-1px);
    }
    @media (max-width: 560px) {
      .sr-pill { font-size: 11px; padding: 5px 9px; }
      .sr-stage-bar { font-size: 11px; }
    }
  `;
  document.head.appendChild(style);
}

function removeStyles(): void {
  document.getElementById(STYLE_ID)?.remove();
}

function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      obj.geometry?.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose();
    }
  });
}

export const createGame: MiniGameFactory = (ctx: MiniGameContext): MiniGameInstance => {
  let root: HTMLDivElement | null = null;
  let canvasHost: HTMLDivElement | null = null;
  let overlayEl: HTMLDivElement | null = null;
  let stageBarEl: HTMLDivElement | null = null;
  let levelEl: HTMLSpanElement | null = null;
  let movesEl: HTMLSpanElement | null = null;
  let timerEl: HTMLSpanElement | null = null;
  let scoreEl: HTMLSpanElement | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let rafId = 0;
  let timerId = 0;
  let transitionTimeoutId = 0;
  let destroyed = false;

  // Three.js objects
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let boardGroup: THREE.Group | null = null;
  let orbitRingA: THREE.Mesh | null = null;
  let orbitRingB: THREE.Mesh | null = null;
  let hoverTile: Tile3D | null = null;
  let keyCursor: { row: number; col: number } | null = null;
  const hitMeshes: THREE.Mesh[] = [];
  const pulseRings: PulseRing3D[] = [];
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  // State
  let grid: Tile3D[][] = [];
  let width = 800;
  let height = 520;
  let phase: 'title' | 'playing' | 'transition' | 'won' | 'lost' = 'title';
  let levelIdx = 0;
  let totalMoves = 0;
  let totalScore = 0;
  let timeLeft = TOTAL_TIME;
  let elapsed = 0;
  let transmitting = false;
  let lastTimestamp = 0;

  function initThree(): void {
    if (!canvasHost) return;
    const palette = getSkyPalette(ctx.state.getState().timeOfDay);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(palette.fog);
    scene.fog = new THREE.FogExp2(palette.fog, 0.015);

    camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 160);
    camera.position.set(0, 14.5, 11.2);
    camera.lookAt(0, 0, 0.2);

    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    canvasHost.appendChild(renderer.domElement);

    // Sky dome gradient matching world
    const skyGeo = new THREE.SphereGeometry(85, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(palette.top) },
        uMid: { value: new THREE.Color(palette.mid) },
        uBot: { value: new THREE.Color(palette.bottom) },
      },
      vertexShader: `varying vec3 vPos; void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uTop, uMid, uBot;
        varying vec3 vPos;
        void main() {
          float h = normalize(vPos).y;
          vec3 col = mix(uMid, uTop, smoothstep(0.0, 0.65, h));
          col = mix(uBot, col, smoothstep(-0.35, 0.08, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    scene.add(new THREE.Mesh(skyGeo, skyMat));

    // Lighting
    scene.add(new THREE.HemisphereLight(0xa5f3fc, 0x082f49, palette.ambient));
    const keyLight = new THREE.DirectionalLight(0xe0f2fe, 1.8);
    keyLight.position.set(10, 22, 12);
    scene.add(keyLight);
    const accent = new THREE.PointLight(0x22d3ee, 2.8, 36);
    accent.position.set(-10, 8, -8);
    scene.add(accent);

    // Orbiting outer orbital relay rings for spatial wow-factor
    orbitRingA = new THREE.Mesh(
      new THREE.TorusGeometry(9.2, 0.08, 8, 72),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.25 }),
    );
    orbitRingA.rotation.x = Math.PI * 0.48;
    orbitRingA.position.y = -1.6;
    scene.add(orbitRingA);

    orbitRingB = new THREE.Mesh(
      new THREE.TorusGeometry(11.4, 0.05, 8, 72),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.16 }),
    );
    orbitRingB.rotation.x = Math.PI * 0.42;
    orbitRingB.rotation.y = 0.22;
    orbitRingB.position.y = -2.1;
    scene.add(orbitRingB);

    // Star motes
    const starPos = new Float32Array(220 * 3);
    for (let i = 0; i < 220; i++) {
      const r = 24 + Math.random() * 40;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      starPos[i * 3 + 1] = r * Math.cos(ph);
      starPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.35, transparent: true, opacity: 0.75 })));

    boardGroup = new THREE.Group();
    scene.add(boardGroup);
  }

  function clearBoard(): void {
    if (boardGroup) {
      disposeObject3D(boardGroup);
      boardGroup.clear();
    }
    hitMeshes.length = 0;
    grid = [];
    hoverTile = null;
    keyCursor = null;
  }

  function spawnPulseRing(x: number, y: number, z: number, color: number): void {
    if (!scene) return;
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 0.9, 32),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    scene.add(mesh);
    pulseRings.push({ mesh, life: 0, maxLife: 1.0 });
  }

  function loadLevel(idx: number): void {
    if (!boardGroup || !camera) return;
    clearBoard();
    levelIdx = idx;
    transmitting = false;

    const def = LEVELS[idx];
    const size = def.size;
    const offset = ((size - 1) * TILE_SPACING) / 2;

    // Adjust camera distance smoothly for 4x4 vs 5x5
    const dist = size === 4 ? 11.4 : 13.6;
    camera.position.set(0, dist * 1.15, dist * 0.85);
    camera.lookAt(0, 0, 0.2);

    // Floating circuit deck plinth
    const deckSize = size * TILE_SPACING + 0.9;
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(deckSize, 0.65, deckSize),
      new THREE.MeshStandardMaterial({
        color: 0x082235,
        metalness: 0.55,
        roughness: 0.35,
      }),
    );
    deck.position.y = -0.58;
    boardGroup.add(deck);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(deckSize + 0.24, 0.22, deckSize + 0.24),
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x0891b2,
        emissiveIntensity: 0.85,
        metalness: 0.7,
        roughness: 0.25,
      }),
    );
    frame.position.y = -0.35;
    boardGroup.add(frame);

    const armGeo = new THREE.BoxGeometry(0.42, 0.26, TILE_SPACING * 0.5);
    const beamGeo = new THREE.CylinderGeometry(0.085, 0.085, TILE_SPACING * 0.52, 10);

    grid = def.tiles.map((row, r) =>
      row.map((bp, c) => {
        const g = new THREE.Group();
        const wx = c * TILE_SPACING - offset;
        const wz = r * TILE_SPACING - offset;
        g.position.set(wx, 0, wz);

        const isFixed = bp.kind === 'source' || bp.kind === 'target';
        const baseMat = new THREE.MeshStandardMaterial({
          color: isFixed ? 0x2b2412 : 0x0f2d44,
          emissive: isFixed ? 0x92400e : 0x082f49,
          emissiveIntensity: 0.35,
          metalness: 0.5,
          roughness: 0.32,
        });
        const tileBase = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.38, 2.12), baseMat);
        tileBase.position.y = -0.05;
        g.add(tileBase);

        const rotor = new THREE.Group();
        rotor.position.y = 0.22;
        g.add(rotor);

        const coreMat = new THREE.MeshStandardMaterial({
          color: bp.kind === 'source' ? 0xfbbf24 : bp.kind === 'target' ? 0x22d3ee : 0x67e8f9,
          emissive: bp.kind === 'source' ? 0xd97706 : 0x0891b2,
          emissiveIntensity: isFixed ? 1.4 : 0.45,
          roughness: 0.2,
          metalness: 0.4,
        });

        const beamMats: THREE.MeshBasicMaterial[] = [];

        // Build pipe/relay arms facing each base port
        for (const d of basePorts(bp.kind)) {
          const armPivot = new THREE.Group();
          // Rotate clockwise around Y so port 0=N(-Z), 1=E(+X), 2=S(+Z), 3=W(-X)
          armPivot.rotation.y = -d * (Math.PI / 2);

          const arm = new THREE.Mesh(
            armGeo.clone(),
            new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 }),
          );
          arm.position.z = -TILE_SPACING * 0.25;
          armPivot.add(arm);

          const bm = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28 });
          beamMats.push(bm);
          const beam = new THREE.Mesh(beamGeo.clone(), bm);
          beam.rotation.x = Math.PI / 2;
          beam.position.set(0, 0.17, -TILE_SPACING * 0.25);
          armPivot.add(beam);

          rotor.add(armPivot);
        }

        // Hub crystal / dish centerpiece
        if (bp.kind === 'source') {
          const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), coreMat);
          orb.position.y = 0.42;
          rotor.add(orb);
        } else if (bp.kind === 'target') {
          const dish = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.65, 16, 1, true), coreMat);
          dish.rotation.x = Math.PI;
          dish.position.y = 0.42;
          rotor.add(dish);
          const tip = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), coreMat);
          tip.position.y = 0.6;
          rotor.add(tip);
        } else if (bp.kind !== 'empty') {
          const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 0.38, 8), coreMat);
          hub.position.y = 0.16;
          rotor.add(hub);
        }

        // Invisible generous click target
        const hitMesh = new THREE.Mesh(
          new THREE.BoxGeometry(2.2, 1.0, 2.2),
          new THREE.MeshBasicMaterial({ visible: false }),
        );
        hitMesh.position.y = 0.25;
        hitMesh.userData = { row: r, col: c };
        g.add(hitMesh);
        hitMeshes.push(hitMesh);

        // Apply starting clockwise rotation
        const angle = -bp.startRot * (Math.PI / 2);
        rotor.rotation.y = angle;

        boardGroup!.add(g);

        return {
          row: r,
          col: c,
          kind: bp.kind,
          rot: bp.startRot,
          targetAngle: angle,
          currentAngle: angle,
          solvedRot: bp.solvedRot,
          onSolution: Boolean(bp.onSolution),
          powered: false,
          hinted: false,
          group: g,
          rotor,
          baseMat,
          coreMat,
          beamMats,
          hitMesh,
          popTimer: 0,
        };
      }),
    );

    armGeo.dispose();
    beamGeo.dispose();

    if (stageBarEl) {
      stageBarEl.textContent = `Circuit ${idx + 1}: ${def.name} (${def.size}×${def.size}) · Click any 3D relay node to rotate`;
    }
    computePower();
    syncVisuals();
    updateHUD();
  }

  function computePower(): { poweredCount: number; reachedTarget: boolean } {
    const size = grid.length;
    let srcR = 0;
    let srcC = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        grid[r][c].powered = false;
        if (grid[r][c].kind === 'source') {
          srcR = r;
          srcC = c;
        }
      }
    }

    const q: [number, number][] = [[srcR, srcC]];
    grid[srcR][srcC].powered = true;
    let poweredCount = 1;
    let reachedTarget = false;

    while (q.length > 0) {
      const [r, c] = q.shift()!;
      const tile = grid[r][c];
      for (const d of getOpenPorts(tile.kind, tile.rot)) {
        const nr = r + DR[d];
        const nc = c + DC[d];
        if (nr < 0 || nc < 0 || nr >= size || nc >= size) continue;
        const nb = grid[nr][nc];
        if (nb.powered) continue;
        if (getOpenPorts(nb.kind, nb.rot).includes(opposite(d))) {
          nb.powered = true;
          poweredCount += 1;
          if (nb.kind === 'target') reachedTarget = true;
          q.push([nr, nc]);
        }
      }
    }
    return { poweredCount, reachedTarget };
  }

  function syncVisuals(): void {
    for (const row of grid) {
      for (const ts of row) {
        const isFixed = ts.kind === 'source' || ts.kind === 'target';
        const isGold = transmitting && ts.powered;

        if (isGold) {
          ts.baseMat.emissive.setHex(0xf59e0b);
          ts.baseMat.emissiveIntensity = 0.85;
          ts.coreMat.color.setHex(0xfde047);
          ts.coreMat.emissive.setHex(0xf59e0b);
          ts.coreMat.emissiveIntensity = 2.0;
        } else if (ts.powered) {
          ts.baseMat.emissive.setHex(isFixed ? 0xd97706 : 0x06b6d4);
          ts.baseMat.emissiveIntensity = 0.65;
          ts.coreMat.color.setHex(isFixed ? 0xfde047 : 0x67e8f9);
          ts.coreMat.emissive.setHex(isFixed ? 0xf59e0b : 0x22d3ee);
          ts.coreMat.emissiveIntensity = 1.6;
        } else if (ts.hinted) {
          ts.baseMat.emissive.setHex(0xfacc15);
          ts.baseMat.emissiveIntensity = 0.9;
        } else if (hoverTile === ts && !isFixed && phase === 'playing') {
          ts.baseMat.emissive.setHex(0x38bdf8);
          ts.baseMat.emissiveIntensity = 0.55;
        } else {
          ts.baseMat.emissive.setHex(isFixed ? 0x92400e : 0x082f49);
          ts.baseMat.emissiveIntensity = 0.3;
          ts.coreMat.color.setHex(ts.kind === 'source' ? 0xfbbf24 : ts.kind === 'target' ? 0x22d3ee : 0x67e8f9);
          ts.coreMat.emissive.setHex(ts.kind === 'source' ? 0xd97706 : 0x0891b2);
          ts.coreMat.emissiveIntensity = isFixed ? 1.2 : 0.4;
        }

        for (const bm of ts.beamMats) {
          if (isGold) {
            bm.color.setHex(0xfde047);
            bm.opacity = 1.0;
          } else if (ts.powered) {
            bm.color.setHex(0x22d3ee);
            bm.opacity = 0.95;
          } else {
            bm.color.setHex(0x38bdf8);
            bm.opacity = 0.22;
          }
        }
      }
    }
  }

  function updateHUD(): void {
    if (levelEl) levelEl.textContent = `${levelIdx + 1} / ${LEVELS.length}`;
    if (movesEl) movesEl.textContent = `${totalMoves}`;
    if (timerEl) timerEl.textContent = `${Math.max(0, Math.ceil(timeLeft))}s`;
    if (scoreEl) scoreEl.textContent = `${Math.round(totalScore)}`;
  }

  function renderTitleOverlay(): void {
    if (!overlayEl) return;
    overlayEl.classList.remove('sr-hidden');
    overlayEl.innerHTML = `
      <div class="sr-card">
        <div class="sr-badge">${escapeHtml(ctx.building.name)} · 3D</div>
        <h2 class="sr-title">Beam Router 3D</h2>
        <p class="sr-sub">
          Click or tap the floating 3D relay prisms to route the glowing laser from the golden <strong>Origin</strong>
          to the cyan <strong>World Receiver</strong> dish. Clear all ${LEVELS.length} circuits to unlock the Contact Hub!
        </p>
        <div class="sr-actions">
          <button class="sr-btn sr-btn-primary" data-sr-action="play">Play</button>
          <button class="sr-btn sr-btn-secondary" data-sr-action="exit">Exit</button>
        </div>
      </div>
    `;
  }

  function renderContactLinks(): string {
    const links = ctx.profile.links;
    const rows: string[] = [];

    const addHttpsRow = (label: string, raw: string | undefined) => {
      const safe = safeHttpsUrl(raw);
      if (!safe) return;
      const display = safe.replace(/^https:\/\//, '').replace(/\/$/, '');
      rows.push(`
        <div class="sr-link-row">
          <a class="sr-link-a" href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)} · ${escapeHtml(display)}</a>
          <button class="sr-copy-btn" type="button" data-sr-copy="${escapeHtml(safe)}">Copy</button>
        </div>
      `);
    };

    addHttpsRow('LinkedIn', links.linkedin);
    addHttpsRow('Behance', links.behance);
    addHttpsRow('GitHub', links.github);
    addHttpsRow('Website', links.website);

    const email = safeEmail(links.email);
    if (email) {
      rows.push(`
        <div class="sr-link-row">
          <a class="sr-link-a" href="mailto:${escapeHtml(email)}">Email · ${escapeHtml(email)}</a>
          <button class="sr-copy-btn" type="button" data-sr-copy="${escapeHtml(email)}">Copy</button>
        </div>
      `);
    }

    return `
      <div class="sr-contact-card">
        <div class="sr-contact-heading">Contact &amp; Social Hub Unlocked</div>
        <p class="sr-contact-note">${escapeHtml(ctx.profile.contactNote)}</p>
        ${rows.join('')}
      </div>
    `;
  }

  function renderEndOverlay(won: boolean): void {
    if (!overlayEl) return;
    overlayEl.classList.remove('sr-hidden');
    overlayEl.innerHTML = `
      <div class="sr-card">
        <div class="sr-badge">${won ? `Badge: ${escapeHtml(ctx.building.badgeTitle)}` : 'Signal Timed Out'}</div>
        <h2 class="sr-title">${won ? 'Signal Connected!' : 'Link Lost'}</h2>
        <p class="sr-sub">${
          won
            ? 'All 3 orbital 3D relay circuits locked! Transmission pulse broadcast across the globe.'
            : `Reached circuit ${levelIdx + 1} of ${LEVELS.length}. Try again and tap Hint anytime!`
        }</p>
        <div class="sr-stats">
          <div class="sr-stat">
            <div class="sr-stat-val">${Math.round(totalScore)}</div>
            <div class="sr-stat-lbl">Score</div>
          </div>
          <div class="sr-stat">
            <div class="sr-stat-val">${totalMoves}</div>
            <div class="sr-stat-lbl">Moves</div>
          </div>
          <div class="sr-stat">
            <div class="sr-stat-val">${Math.max(0, Math.ceil(timeLeft))}s</div>
            <div class="sr-stat-lbl">Time Left</div>
          </div>
        </div>
        ${won ? renderContactLinks() : ''}
        <div class="sr-actions">
          <button class="sr-btn sr-btn-primary" data-sr-action="play">${won ? 'Play Again' : 'Retry'}</button>
          <button class="sr-btn sr-btn-secondary" data-sr-action="exit">Back to World</button>
        </div>
      </div>
    `;
  }

  function stopTimers(): void {
    if (timerId) {
      window.clearInterval(timerId);
      timerId = 0;
    }
    if (transitionTimeoutId) {
      window.clearTimeout(transitionTimeoutId);
      transitionTimeoutId = 0;
    }
  }

  function startTimer(): void {
    stopTimers();
    timerId = window.setInterval(() => {
      if (destroyed || phase !== 'playing') return;
      timeLeft -= 1;
      if (timeLeft <= 0) {
        timeLeft = 0;
        finishGame(false);
      }
      updateHUD();
    }, 1000);
  }

  function resetAndPlay(): void {
    ctx.sound.unlock();
    ctx.sound.playClick();
    stopTimers();

    phase = 'playing';
    totalMoves = 0;
    totalScore = 0;
    timeLeft = TOTAL_TIME;
    overlayEl?.classList.add('sr-hidden');
    loadLevel(0);
    startTimer();
  }

  function finishGame(won: boolean): void {
    stopTimers();
    phase = won ? 'won' : 'lost';
    if (won) {
      totalScore += Math.max(0, Math.round(timeLeft)) * 6;
      ctx.sound.playVictory();
      ctx.onComplete({
        buildingId: ctx.building.id,
        score: Math.round(totalScore),
        maxScore: 2200,
        won: true,
        badgeTitle: ctx.building.badgeTitle,
        summary: `Synced all ${LEVELS.length} orbital 3D relay circuits in ${totalMoves} moves.`,
      });
    } else {
      ctx.sound.playError();
      ctx.onComplete({
        buildingId: ctx.building.id,
        score: Math.round(totalScore),
        maxScore: 2200,
        won: false,
        summary: `Timed out on circuit ${levelIdx + 1} of ${LEVELS.length}.`,
      });
    }
    updateHUD();
    renderEndOverlay(won);
  }

  function rotateTile(tile: Tile3D): void {
    if (phase !== 'playing' || tile.kind === 'source' || tile.kind === 'target') return;
    ctx.sound.unlock();
    tile.rot = (tile.rot + 1) % 4;
    tile.targetAngle -= Math.PI / 2;
    tile.hinted = false;
    tile.popTimer = 0.22;
    totalMoves += 1;

    const prevPowered = grid.reduce((s, r) => s + r.filter((x) => x.powered).length, 0);
    const { poweredCount, reachedTarget } = computePower();

    if (reachedTarget) {
      transmitting = true;
      totalScore += 400 + LEVELS[levelIdx].parMoves * 10;
      const targetTile = grid.flat().find((x) => x.kind === 'target');
      if (targetTile) {
        spawnPulseRing(targetTile.group.position.x, 0.85, targetTile.group.position.z, 0xfde047);
      }
      syncVisuals();
      updateHUD();

      if (levelIdx + 1 < LEVELS.length) {
        phase = 'transition';
        ctx.sound.playScore();
        if (stageBarEl) stageBarEl.textContent = `Circuit ${levelIdx + 1} Synced! Routing next relay...`;
        transitionTimeoutId = window.setTimeout(() => {
          if (destroyed) return;
          phase = 'playing';
          loadLevel(levelIdx + 1);
        }, 950);
      } else {
        phase = 'transition';
        ctx.sound.playBeam();
        if (stageBarEl) stageBarEl.textContent = 'Transmission Beam Locked! Broadcasting...';
        transitionTimeoutId = window.setTimeout(() => {
          if (destroyed) return;
          finishGame(true);
        }, 900);
      }
    } else {
      syncVisuals();
      updateHUD();
      if (poweredCount > prevPowered) ctx.sound.playBeam();
      else ctx.sound.playClick();
    }
  }

  function pickTile(e: PointerEvent): Tile3D | null {
    if (!renderer || !camera) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(hitMeshes, false);
    if (hits.length === 0) return null;
    const data = hits[0].object.userData as { row?: number; col?: number };
    if (typeof data.row !== 'number' || typeof data.col !== 'number') return null;
    return grid[data.row]?.[data.col] ?? null;
  }

  function onPointerMove(e: PointerEvent): void {
    const next = pickTile(e);
    if (next !== hoverTile) {
      hoverTile = next;
      syncVisuals();
      if (renderer) {
        const clickable = hoverTile && hoverTile.kind !== 'source' && hoverTile.kind !== 'target' && phase === 'playing';
        renderer.domElement.style.cursor = clickable ? 'pointer' : 'default';
      }
    }
  }

  function onPointerDown(e: PointerEvent): void {
    if (phase !== 'playing') return;
    const tile = pickTile(e);
    if (tile) {
      keyCursor = null;
      rotateTile(tile);
    }
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (phase !== 'playing') return;
    const size = grid.length;
    if (size === 0) return;

    if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault();
      if (!keyCursor) {
        keyCursor = { row: 0, col: Math.min(1, size - 1) };
      } else {
        if (e.code === 'ArrowUp') keyCursor.row = (keyCursor.row - 1 + size) % size;
        if (e.code === 'ArrowDown') keyCursor.row = (keyCursor.row + 1) % size;
        if (e.code === 'ArrowLeft') keyCursor.col = (keyCursor.col - 1 + size) % size;
        if (e.code === 'ArrowRight') keyCursor.col = (keyCursor.col + 1) % size;
      }
      hoverTile = grid[keyCursor.row]?.[keyCursor.col] ?? null;
      syncVisuals();
      ctx.sound.playHover();
    } else if (e.code === 'Space' || e.code === 'Enter') {
      if (keyCursor) {
        e.preventDefault();
        const tile = grid[keyCursor.row]?.[keyCursor.col];
        if (tile) rotateTile(tile);
      }
    }
  }

  function onHintClick(): void {
    if (phase !== 'playing') return;
    for (const row of grid) for (const ts of row) ts.hinted = false;
    for (const row of grid) {
      for (const ts of row) {
        if (!ts.onSolution || ts.kind === 'source' || ts.kind === 'target') continue;
        const aligned = ts.kind === 'straight' ? ts.rot % 2 === ts.solvedRot % 2 : ts.rot === ts.solvedRot;
        if (!aligned) {
          ts.hinted = true;
          syncVisuals();
          ctx.sound.playHover();
          return;
        }
      }
    }
  }

  function onRestartClick(): void {
    resetAndPlay();
  }

  function onOverlayClick(e: MouseEvent): void {
    const target = e.target as HTMLElement | null;
    const copyBtn = target?.closest<HTMLButtonElement>('[data-sr-copy]');
    if (copyBtn) {
      const value = copyBtn.dataset.srCopy ?? '';
      const markCopied = () => {
        if (destroyed) return;
        copyBtn.textContent = 'Copied!';
        ctx.sound.playScore();
        window.setTimeout(() => {
          if (!destroyed) copyBtn.textContent = 'Copy';
        }, 1400);
      };
      if (value && navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(value).then(markCopied).catch(() => {
          copyBtn.textContent = 'Copy Failed';
        });
      } else if (value) {
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand('copy');
          markCopied();
        } catch {
          copyBtn.textContent = 'Copy Failed';
        }
        ta.remove();
      }
      return;
    }

    const btn = target?.closest<HTMLButtonElement>('[data-sr-action]');
    if (!btn) return;
    if (btn.dataset.srAction === 'play') resetAndPlay();
    else if (btn.dataset.srAction === 'exit') {
      ctx.sound.playClick();
      ctx.onExit();
    }
  }

  function update(dt: number): void {
    elapsed += dt;
    if (orbitRingA) orbitRingA.rotation.z += dt * 0.16;
    if (orbitRingB) orbitRingB.rotation.z -= dt * 0.12;

    // Smooth tile rotation spring & click bounce
    for (const row of grid) {
      for (const ts of row) {
        ts.currentAngle += (ts.targetAngle - ts.currentAngle) * Math.min(1, dt * 14);
        ts.rotor.rotation.y = ts.currentAngle;
        if (ts.popTimer > 0) {
          ts.popTimer = Math.max(0, ts.popTimer - dt);
          ts.group.position.y = Math.sin((ts.popTimer / 0.22) * Math.PI) * 0.34;
        } else if (ts.hinted) {
          ts.group.position.y = 0.18 + Math.sin(elapsed * 8) * 0.14;
        } else {
          ts.group.position.y = 0;
        }
      }
    }

    // Pulse rings on circuit lock
    for (let i = pulseRings.length - 1; i >= 0; i--) {
      const pr = pulseRings[i];
      pr.life += dt;
      if (pr.life >= pr.maxLife) {
        scene?.remove(pr.mesh);
        pr.mesh.geometry.dispose();
        (pr.mesh.material as THREE.Material).dispose();
        pulseRings.splice(i, 1);
      } else {
        const tNorm = pr.life / pr.maxLife;
        pr.mesh.scale.setScalar(1 + tNorm * 7);
        pr.mesh.position.y += dt * 4;
        (pr.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - tNorm;
      }
    }

    // Gentle orbital camera breathing
    if (boardGroup) {
      boardGroup.rotation.y = Math.sin(elapsed * 0.25) * 0.04;
    }
  }

  function loop(timestamp: number): void {
    if (destroyed) return;
    if (lastTimestamp === 0) lastTimestamp = timestamp;
    const dt = Math.min(0.05, Math.max(0, (timestamp - lastTimestamp) / 1000));
    lastTimestamp = timestamp;

    update(dt);
    if (renderer && scene && camera) renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(loop);
  }

  function resize(): void {
    if (!root || !renderer || !camera) return;
    const rect = root.getBoundingClientRect();
    width = Math.max(300, Math.floor(rect.width));
    height = Math.max(360, Math.floor(rect.height));
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  }

  return {
    start(): void {
      injectStyles();

      root = document.createElement('div');
      root.className = 'sr-root';
      root.innerHTML = `
        <div class="sr-canvas-host" data-sr-host></div>
        <div class="sr-hud">
          <div class="sr-hud-group">
            <div class="sr-pill"><span class="sr-pill-lbl">Circuit</span><span data-sr-level>1 / ${LEVELS.length}</span></div>
            <div class="sr-pill sr-pill-gold"><span class="sr-pill-lbl">Score</span><span data-sr-score>0</span></div>
            <div class="sr-pill"><span class="sr-pill-lbl">Moves</span><span data-sr-moves>0</span></div>
          </div>
          <div class="sr-hud-group">
            <div class="sr-pill"><span class="sr-pill-lbl">Time</span><span data-sr-timer>${TOTAL_TIME}s</span></div>
            <button class="sr-hud-btn" type="button" data-sr-hint>Hint</button>
            <button class="sr-hud-btn" type="button" data-sr-restart>Restart</button>
          </div>
        </div>
        <div class="sr-stage-bar" data-sr-stage>Circuit 1: ${escapeHtml(LEVELS[0].name)}</div>
        <div class="sr-overlay" data-sr-overlay></div>
      `;

      ctx.container.innerHTML = '';
      ctx.container.appendChild(root);

      canvasHost = root.querySelector('[data-sr-host]');
      overlayEl = root.querySelector('[data-sr-overlay]');
      stageBarEl = root.querySelector('[data-sr-stage]');
      levelEl = root.querySelector('[data-sr-level]');
      movesEl = root.querySelector('[data-sr-moves]');
      timerEl = root.querySelector('[data-sr-timer]');
      scoreEl = root.querySelector('[data-sr-score]');

      const rect = root.getBoundingClientRect();
      width = Math.max(300, Math.floor(rect.width));
      height = Math.max(360, Math.floor(rect.height));

      initThree();
      loadLevel(0);

      const dom = renderer?.domElement;
      dom?.addEventListener('pointermove', onPointerMove);
      dom?.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('keydown', onKeyDown);

      root.querySelector<HTMLButtonElement>('[data-sr-hint]')?.addEventListener('click', onHintClick);
      root.querySelector<HTMLButtonElement>('[data-sr-restart]')?.addEventListener('click', onRestartClick);
      overlayEl?.addEventListener('click', onOverlayClick);

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => resize());
        resizeObserver.observe(root);
      }

      renderTitleOverlay();
      lastTimestamp = 0;
      rafId = window.requestAnimationFrame(loop);
    },

    destroy(): void {
      destroyed = true;
      stopTimers();
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      resizeObserver = null;

      const dom = renderer?.domElement;
      dom?.removeEventListener('pointermove', onPointerMove);
      dom?.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);

      root?.querySelector<HTMLButtonElement>('[data-sr-hint]')?.removeEventListener('click', onHintClick);
      root?.querySelector<HTMLButtonElement>('[data-sr-restart]')?.removeEventListener('click', onRestartClick);
      overlayEl?.removeEventListener('click', onOverlayClick);

      clearBoard();
      for (const pr of pulseRings) {
        scene?.remove(pr.mesh);
        pr.mesh.geometry.dispose();
        (pr.mesh.material as THREE.Material).dispose();
      }
      pulseRings.length = 0;

      if (scene) {
        disposeObject3D(scene);
        scene.clear();
        scene = null;
      }
      if (renderer) {
        renderer.dispose();
        renderer.forceContextLoss();
        renderer.domElement.remove();
        renderer = null;
      }
      camera = null;
      boardGroup = null;
      orbitRingA = null;
      orbitRingB = null;

      root?.remove();
      root = null;
      canvasHost = null;
      overlayEl = null;
      removeStyles();
    },
  };
};

export default createGame;
