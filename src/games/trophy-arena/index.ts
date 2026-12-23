import * as THREE from 'three';
import type { MiniGameContext, MiniGameFactory, MiniGameInstance, TimeOfDay } from '../../types/world';

interface PulseWave3D {
  group: THREE.Group;
  arcMesh: THREE.Mesh;
  gapMesh: THREE.Mesh;
  radius: number;
  speed: number;
  gapAngle: number;
  gapHalfWidth: number;
  hitPlayer: boolean;
}

interface Trophy3D {
  group: THREE.Group;
  isBonus: boolean;
  phase: number;
}

interface Particle3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  life: number;
  maxLife: number;
  isConfetti: boolean;
}

interface FloatingLabel {
  el: HTMLDivElement;
  worldPos: THREE.Vector3;
  life: number;
  maxLife: number;
}

const STYLE_ID = 'ta-styles';
const TARGET_TROPHIES = 8;
const SURVIVE_SECONDS = 45;
const MAX_SHIELDS = 3;
const DASH_DURATION = 0.24;
const DASH_COOLDOWN = 0.95;
const ARENA_R = 14.5;
const CORE_R = 2.05;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

function getSkyPalette(time: TimeOfDay): { top: number; mid: number; bottom: number; fog: number; ambient: number } {
  if (time === 'day') {
    return { top: 0x60a5fa, mid: 0x7c3aed, bottom: 0x1e1b4b, fog: 0x2e1065, ambient: 0.95 };
  }
  if (time === 'night') {
    return { top: 0x180a26, mid: 0x120922, bottom: 0x07040e, fog: 0x0e071a, ambient: 0.6 };
  }
  return { top: 0x3b1745, mid: 0x1f1135, bottom: 0x0c0719, fog: 0x180d2c, ambient: 0.78 };
}

function injectStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .ta-root {
      position: relative;
      width: 100%;
      height: 100%;
      min-height: 460px;
      background: #0c0719;
      border-radius: 16px;
      overflow: hidden;
      font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      color: #fff7ed;
      user-select: none;
      touch-action: none;
    }
    .ta-canvas-host {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }
    .ta-canvas-host canvas {
      display: block;
      width: 100% !important;
      height: 100% !important;
      cursor: crosshair;
    }
    .ta-popups {
      position: absolute;
      inset: 0;
      pointer-events: none;
      overflow: hidden;
      z-index: 3;
    }
    .ta-float-txt {
      position: absolute;
      transform: translate(-50%, -50%);
      font-size: 14px;
      font-weight: 800;
      text-shadow: 0 2px 10px rgba(0, 0, 0, 0.85);
      white-space: nowrap;
      pointer-events: none;
    }
    .ta-hud {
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
    .ta-hud-group {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .ta-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(24, 14, 34, 0.74);
      border: 1px solid rgba(251, 191, 36, 0.36);
      backdrop-filter: blur(10px);
      font-size: 13px;
      font-weight: 700;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3);
    }
    .ta-pill-gold {
      color: #fde68a;
      border-color: rgba(251, 191, 36, 0.56);
    }
    .ta-pill-lbl {
      font-size: 11px;
      font-weight: 500;
      text-transform: uppercase;
      color: rgba(254, 215, 170, 0.74);
    }
    .ta-pips {
      display: inline-flex;
      gap: 4px;
    }
    .ta-pip {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #fbbf24;
      box-shadow: 0 0 8px #f59e0b;
      transition: transform 0.2s ease, opacity 0.2s ease;
    }
    .ta-pip.ta-lost {
      background: rgba(255, 255, 255, 0.16);
      box-shadow: none;
      transform: scale(0.7);
    }
    .ta-hud-btn {
      pointer-events: auto;
      border: 1px solid rgba(251, 191, 36, 0.38);
      background: rgba(40, 22, 52, 0.82);
      color: #fef3c7;
      backdrop-filter: blur(8px);
      border-radius: 999px;
      padding: 6px 12px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s ease, transform 0.15s ease;
    }
    .ta-hud-btn:hover {
      background: rgba(251, 191, 36, 0.24);
      transform: translateY(-1px);
    }
    .ta-bottom-bar {
      position: absolute;
      bottom: 14px;
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(24, 14, 34, 0.74);
      border: 1px solid rgba(251, 191, 36, 0.3);
      backdrop-filter: blur(10px);
      font-size: 12px;
      color: rgba(255, 237, 213, 0.9);
      z-index: 4;
      white-space: nowrap;
    }
    .ta-dash-track {
      width: 66px;
      height: 6px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.14);
      overflow: hidden;
    }
    .ta-dash-fill {
      height: 100%;
      width: 100%;
      background: linear-gradient(90deg, #f59e0b, #fde047);
      border-radius: 999px;
    }
    .ta-dash-btn {
      padding: 4px 10px;
      border-radius: 999px;
      border: 1px solid rgba(251, 191, 36, 0.5);
      background: rgba(251, 191, 36, 0.2);
      color: #fef3c7;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }
    .ta-dash-btn:hover {
      background: rgba(251, 191, 36, 0.36);
    }
    .ta-overlay {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: rgba(12, 7, 20, 0.56);
      backdrop-filter: blur(8px);
      z-index: 10;
      animation: ta-fade 0.22s ease;
    }
    .ta-overlay.ta-hidden {
      display: none;
    }
    @keyframes ta-fade {
      from { opacity: 0; transform: scale(0.98); }
      to { opacity: 1; transform: scale(1); }
    }
    .ta-card {
      width: 100%;
      max-width: 450px;
      background: linear-gradient(160deg, rgba(38, 20, 48, 0.94), rgba(18, 11, 30, 0.94));
      border: 1px solid rgba(251, 191, 36, 0.44);
      border-radius: 20px;
      padding: 26px 24px;
      text-align: center;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.1);
    }
    .ta-badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #fde68a;
      background: rgba(251, 191, 36, 0.16);
      border: 1px solid rgba(251, 191, 36, 0.4);
      margin-bottom: 10px;
    }
    .ta-title {
      margin: 0 0 8px;
      font-size: 28px;
      font-weight: 800;
      background: linear-gradient(135deg, #fef3c7, #fbbf24 50%, #fb923c);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .ta-sub {
      margin: 0 0 18px;
      font-size: 14px;
      line-height: 1.5;
      color: rgba(255, 237, 213, 0.86);
    }
    .ta-stats {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin-bottom: 16px;
    }
    .ta-stat {
      padding: 10px 8px;
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(251, 191, 36, 0.22);
    }
    .ta-stat-val {
      font-size: 18px;
      font-weight: 800;
      color: #fde68a;
    }
    .ta-stat-lbl {
      font-size: 11px;
      color: rgba(254, 215, 170, 0.72);
      margin-top: 2px;
    }
    .ta-ach-list {
      text-align: left;
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-bottom: 18px;
    }
    .ta-ach-item {
      padding: 10px 12px;
      border-radius: 12px;
      background: rgba(251, 191, 36, 0.09);
      border: 1px solid rgba(251, 191, 36, 0.3);
    }
    .ta-ach-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      margin-bottom: 3px;
    }
    .ta-ach-title {
      font-size: 13px;
      font-weight: 700;
      color: #fef3c7;
    }
    .ta-ach-metric {
      font-size: 11px;
      font-weight: 700;
      color: #fbbf24;
    }
    .ta-ach-detail {
      font-size: 12px;
      line-height: 1.4;
      color: rgba(255, 237, 213, 0.8);
    }
    .ta-actions {
      display: flex;
      gap: 10px;
      justify-content: center;
      flex-wrap: wrap;
    }
    .ta-btn {
      padding: 11px 22px;
      border-radius: 12px;
      border: none;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
      transition: transform 0.15s ease, box-shadow 0.15s ease;
    }
    .ta-btn-primary {
      background: linear-gradient(135deg, #fbbf24, #f97316);
      color: #1c0f04;
      box-shadow: 0 8px 24px rgba(245, 158, 11, 0.36);
    }
    .ta-btn-primary:hover {
      transform: translateY(-2px);
      box-shadow: 0 12px 28px rgba(245, 158, 11, 0.52);
    }
    .ta-btn-secondary {
      background: rgba(255, 255, 255, 0.08);
      color: #fef3c7;
      border: 1px solid rgba(251, 191, 36, 0.3);
    }
    .ta-btn-secondary:hover {
      background: rgba(255, 255, 255, 0.14);
      transform: translateY(-1px);
    }
    @media (max-width: 560px) {
      .ta-root { min-height: 420px; }
      .ta-pill { font-size: 11px; padding: 5px 9px; }
      .ta-card { padding: 20px 16px; }
      .ta-title { font-size: 24px; }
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

function buildTrophyMesh(isBonus: boolean): THREE.Group {
  const g = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({
    color: isBonus ? 0xfef08a : 0xfbbf24,
    emissive: isBonus ? 0xf59e0b : 0xb45309,
    emissiveIntensity: 0.9,
    metalness: 0.85,
    roughness: 0.18,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.56, 0.25, 16), goldMat);
  base.position.y = -0.58;
  g.add(base);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.5, 12), goldMat);
  stem.position.y = -0.22;
  g.add(stem);

  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.24, 0.72, 16), goldMat);
  cup.position.y = 0.34;
  g.add(cup);

  const handleL = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 8, 16, Math.PI), goldMat);
  handleL.position.set(-0.46, 0.4, 0);
  handleL.rotation.z = Math.PI / 2;
  g.add(handleL);

  const handleR = handleL.clone();
  handleR.position.x = 0.46;
  handleR.rotation.z = -Math.PI / 2;
  g.add(handleR);

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.05, 24),
    new THREE.MeshBasicMaterial({
      color: isBonus ? 0xfef08a : 0xfbbf24,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
    }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = -0.68;
  g.add(halo);

  return g;
}

export const createGame: MiniGameFactory = (ctx: MiniGameContext): MiniGameInstance => {
  let root: HTMLDivElement | null = null;
  let canvasHost: HTMLDivElement | null = null;
  let popupsEl: HTMLDivElement | null = null;
  let overlayEl: HTMLDivElement | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let rafId = 0;
  let destroyed = false;

  // HUD refs
  let trophyEl: HTMLSpanElement | null = null;
  let scoreEl: HTMLSpanElement | null = null;
  let timerEl: HTMLSpanElement | null = null;
  let shieldsEl: HTMLSpanElement | null = null;
  let dashFillEl: HTMLDivElement | null = null;

  // Three.js objects
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let coreMesh: THREE.Mesh | null = null;
  let coreRingA: THREE.Mesh | null = null;
  let coreRingB: THREE.Mesh | null = null;
  let playerGroup: THREE.Group | null = null;
  let playerAura: THREE.Mesh | null = null;
  const pylonOrbs: THREE.Mesh[] = [];
  const afterimages: { mesh: THREE.Mesh; alpha: number }[] = [];

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();

  // Dynamic entities
  const waves: PulseWave3D[] = [];
  const trophies: Trophy3D[] = [];
  const particles: Particle3D[] = [];
  const labels: FloatingLabel[] = [];
  const unitBoxGeo = new THREE.BoxGeometry(0.28, 0.16, 0.1);
  const afterGeo = new THREE.SphereGeometry(0.62, 12, 10);

  // State
  let width = 800;
  let height = 520;
  let phase: 'title' | 'playing' | 'won' | 'lost' = 'title';
  let score = 0;
  let trophiesCollected = 0;
  let timeLeft = SURVIVE_SECONDS;
  let shields = MAX_SHIELDS;
  let elapsed = 0;
  let waveTimer = 1.0;
  let waveIndex = 0;
  let hitStop = 0;
  let shake = 0;

  const player = {
    x: 0,
    z: 8.5,
    dirX: 0,
    dirZ: -1,
    radius: 0.72,
    dashTimer: 0,
    dashCooldown: 0,
    invuln: 0,
  };

  const keys = new Set<string>();
  const pointer = { active: false, x: 0, z: 8.5 };
  let lastTimestamp = 0;

  function initThree(): void {
    if (!canvasHost) return;
    const palette = getSkyPalette(ctx.state.getState().timeOfDay);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(palette.fog);
    scene.fog = new THREE.FogExp2(palette.fog, 0.015);

    camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 180);
    camera.position.set(0, 20.5, 22);
    camera.lookAt(0, 0, 0.8);

    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    canvasHost.appendChild(renderer.domElement);

    // Sky dome gradient
    const skyGeo = new THREE.SphereGeometry(90, 24, 16);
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
    scene.add(new THREE.HemisphereLight(0xfde68a, 0x2e1065, palette.ambient));
    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.8);
    keyLight.position.set(12, 26, 14);
    scene.add(keyLight);
    const coreLight = new THREE.PointLight(0xf97316, 4.0, 32);
    coreLight.position.set(0, 3.2, 0);
    scene.add(coreLight);

    // Hexagonal colosseum floor
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(ARENA_R, ARENA_R * 0.9, 1.6, 6),
      new THREE.MeshStandardMaterial({
        color: 0x23132e,
        roughness: 0.45,
        metalness: 0.45,
      }),
    );
    floor.position.y = -0.82;
    scene.add(floor);

    // Glowing gold hex border trim
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(ARENA_R, 0.25, 10, 6),
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xd97706,
        emissiveIntensity: 1.25,
        metalness: 0.8,
        roughness: 0.2,
      }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.rotation.z = Math.PI / 6;
    rim.position.y = 0.08;
    scene.add(rim);

    // Inner hex floor inlays
    for (const frac of [0.38, 0.68]) {
      const inlay = new THREE.Mesh(
        new THREE.RingGeometry(ARENA_R * frac - 0.08, ARENA_R * frac, 6),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.2 }),
      );
      inlay.rotation.x = -Math.PI / 2;
      inlay.rotation.z = Math.PI / 6;
      inlay.position.y = 0.02;
      scene.add(inlay);
    }

    // 6 corner colosseum pylons
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = Math.cos(a) * (ARENA_R - 0.4);
      const pz = Math.sin(a) * (ARENA_R - 0.4);
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.65, 4.2, 6),
        new THREE.MeshStandardMaterial({ color: 0x3b1f47, metalness: 0.6, roughness: 0.35 }),
      );
      pillar.position.set(px, 2.0, pz);
      scene.add(pillar);

      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.55, 0),
        new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 1.6 }),
      );
      orb.position.set(px, 4.7, pz);
      scene.add(orb);
      pylonOrbs.push(orb);
    }

    // Central plasma reactor core
    coreMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(CORE_R * 0.72, CORE_R * 0.92, 2.8, 12),
      new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xea580c,
        emissiveIntensity: 1.4,
        metalness: 0.5,
        roughness: 0.2,
      }),
    );
    coreMesh.position.y = 1.4;
    scene.add(coreMesh);

    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.2,
      metalness: 0.8,
      roughness: 0.2,
    });
    coreRingA = new THREE.Mesh(new THREE.TorusGeometry(CORE_R * 1.12, 0.14, 10, 32), ringMat);
    coreRingA.position.y = 2.0;
    scene.add(coreRingA);
    coreRingB = new THREE.Mesh(new THREE.TorusGeometry(CORE_R * 0.9, 0.1, 10, 32), ringMat.clone());
    coreRingB.position.y = 2.9;
    scene.add(coreRingB);

    // 3D Player Champion
    playerGroup = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 18, 14),
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.75,
        metalness: 0.4,
        roughness: 0.2,
      }),
    );
    body.position.y = 0.75;
    playerGroup.add(body);

    const hoverDisc = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.12, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.3 }),
    );
    hoverDisc.rotation.x = Math.PI / 2;
    hoverDisc.position.y = 0.2;
    playerGroup.add(hoverDisc);

    playerAura = new THREE.Mesh(
      new THREE.SphereGeometry(1.05, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.0, wireframe: true }),
    );
    playerAura.position.y = 0.75;
    playerGroup.add(playerAura);

    playerGroup.position.set(player.x, 0, player.z);
    scene.add(playerGroup);
  }

  function clearEntities(): void {
    if (!scene) return;
    for (const w of waves) {
      scene.remove(w.group);
      disposeObject3D(w.group);
    }
    waves.length = 0;

    for (const t of trophies) {
      scene.remove(t.group);
      disposeObject3D(t.group);
    }
    trophies.length = 0;

    for (const p of particles) {
      scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    particles.length = 0;

    for (const a of afterimages) {
      scene.remove(a.mesh);
      (a.mesh.material as THREE.Material).dispose();
    }
    afterimages.length = 0;

    for (const l of labels) l.el.remove();
    labels.length = 0;
  }

  function spawnTrophy(isBonus = false): void {
    if (!scene) return;
    const minDist = CORE_R + 2.4;
    const maxDist = ARENA_R * 0.72;
    let bx = maxDist * 0.7;
    let bz = 0;
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = minDist + Math.random() * (maxDist - minDist);
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (Math.hypot(x - player.x, z - player.z) > 4.5 && trophies.every((t) => Math.hypot(x - t.group.position.x, z - t.group.position.z) > 3.5)) {
        bx = x;
        bz = z;
        break;
      }
    }
    const g = buildTrophyMesh(isBonus);
    g.position.set(bx, 0.9, bz);
    scene.add(g);
    trophies.push({ group: g, isBonus, phase: Math.random() * Math.PI * 2 });
  }

  function spawnWave(): void {
    if (!scene) return;
    const colors = [0xf97316, 0xec4899, 0xfbbf24];
    const col = colors[waveIndex % colors.length];
    const gapAngle = Math.random() * Math.PI * 2;
    const gapHalfWidth = Math.max(0.45, 0.68 - waveIndex * 0.01);
    const speedBoost = Math.min(5.2, waveIndex * 0.3 + trophiesCollected * 0.42);

    const g = new THREE.Group();
    const arcLen = Math.PI * 2 - gapHalfWidth * 2;
    const arcMesh = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.075, 10, 48, arcLen),
      new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 1.7,
        roughness: 0.2,
      }),
    );
    arcMesh.rotation.x = Math.PI / 2;
    arcMesh.rotation.z = gapAngle + gapHalfWidth;
    g.add(arcMesh);

    // Safe gap green floor guide arc
    const gapMesh = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.03, 6, 16, gapHalfWidth * 2),
      new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.8 }),
    );
    gapMesh.rotation.x = Math.PI / 2;
    gapMesh.rotation.z = gapAngle - gapHalfWidth;
    g.add(gapMesh);

    g.position.y = 0.52;
    g.scale.setScalar(CORE_R + 0.3);
    scene.add(g);

    waves.push({
      group: g,
      arcMesh,
      gapMesh,
      radius: CORE_R + 0.3,
      speed: 7.4 + speedBoost,
      gapAngle,
      gapHalfWidth,
      hitPlayer: false,
    });
    waveIndex += 1;
    ctx.sound.playBeam();
  }

  function spawnBurst(x: number, y: number, z: number, color: number, count: number, confetti = false): void {
    if (!scene) return;
    const palette = [0xfde047, 0xf97316, 0xfb7185, 0x38bdf8, 0xa78bfa, 0x34d399];
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: confetti ? palette[i % palette.length] : color,
        transparent: true,
        opacity: 1,
      });
      const m = new THREE.Mesh(unitBoxGeo, mat);
      m.position.set(x, y, z);
      scene.add(m);
      const a = Math.random() * Math.PI * 2;
      const spd = confetti ? 4 + Math.random() * 10 : 3 + Math.random() * 7;
      particles.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: confetti ? 6 + Math.random() * 8 : 2 + Math.random() * 5,
        vz: Math.sin(a) * spd,
        rx: (Math.random() - 0.5) * 10,
        ry: (Math.random() - 0.5) * 10,
        life: 0,
        maxLife: confetti ? 1.4 + Math.random() * 0.9 : 0.45 + Math.random() * 0.35,
        isConfetti: confetti,
      });
    }
  }

  function addLabel(x: number, y: number, z: number, text: string, color: string): void {
    if (!popupsEl) return;
    const el = document.createElement('div');
    el.className = 'ta-float-txt';
    el.style.color = color;
    el.textContent = text;
    popupsEl.appendChild(el);
    labels.push({ el, worldPos: new THREE.Vector3(x, y, z), life: 0, maxLife: 0.9 });
  }

  function updateHUD(): void {
    if (trophyEl) trophyEl.textContent = `${trophiesCollected} / ${TARGET_TROPHIES}`;
    if (scoreEl) scoreEl.textContent = `${Math.round(score)}`;
    if (timerEl) timerEl.textContent = `${Math.max(0, Math.ceil(timeLeft))}s`;
    if (shieldsEl) {
      shieldsEl.querySelectorAll('.ta-pip').forEach((pip, i) => {
        pip.classList.toggle('ta-lost', i >= shields);
      });
    }
    if (dashFillEl) {
      const pct = player.dashCooldown <= 0 ? 100 : Math.max(0, (1 - player.dashCooldown / DASH_COOLDOWN) * 100);
      dashFillEl.style.width = `${pct}%`;
    }
  }

  function renderTitleOverlay(): void {
    if (!overlayEl) return;
    overlayEl.classList.remove('ta-hidden');
    overlayEl.innerHTML = `
      <div class="ta-card">
        <div class="ta-badge">${escapeHtml(ctx.building.name)} · 3D</div>
        <h2 class="ta-title">Pulse Arena 3D</h2>
        <p class="ta-sub">
          Slip through the emerald safe gaps or press <strong>Space / Shift</strong> to dash right over expanding 3D shockwave rings.
          Grab <strong>${TARGET_TROPHIES} golden trophies</strong> or survive <strong>${SURVIVE_SECONDS}s</strong> to win!
        </p>
        <div class="ta-actions">
          <button class="ta-btn ta-btn-primary" data-ta-action="play">Play</button>
          <button class="ta-btn ta-btn-secondary" data-ta-action="exit">Exit</button>
        </div>
      </div>
    `;
  }

  function renderEndOverlay(won: boolean, reason: string): void {
    if (!overlayEl) return;
    const achItems = ctx.profile.achievements.slice(0, 2);
    const achHtml =
      won && achItems.length > 0
        ? `<div class="ta-ach-list">${achItems
            .map(
              (a) => `
          <div class="ta-ach-item">
            <div class="ta-ach-top">
              <span class="ta-ach-title">${escapeHtml(a.title)}</span>
              <span class="ta-ach-metric">${escapeHtml(a.metric)}</span>
            </div>
            <div class="ta-ach-detail">${escapeHtml(a.detail)}</div>
          </div>
        `,
            )
            .join('')}</div>`
        : '';

    overlayEl.classList.remove('ta-hidden');
    overlayEl.innerHTML = `
      <div class="ta-card">
        <div class="ta-badge">${won ? `Champion Badge: ${escapeHtml(ctx.building.badgeTitle)}` : 'Arena Knockdown'}</div>
        <h2 class="ta-title">${won ? 'Arena Conquered!' : 'Out of Shields'}</h2>
        <p class="ta-sub">${escapeHtml(reason)}</p>
        <div class="ta-stats">
          <div class="ta-stat">
            <div class="ta-stat-val">${Math.round(score)}</div>
            <div class="ta-stat-lbl">Score</div>
          </div>
          <div class="ta-stat">
            <div class="ta-stat-val">${trophiesCollected}/${TARGET_TROPHIES}</div>
            <div class="ta-stat-lbl">Trophies</div>
          </div>
          <div class="ta-stat">
            <div class="ta-stat-val">${Math.max(0, Math.ceil(timeLeft))}s</div>
            <div class="ta-stat-lbl">Remaining</div>
          </div>
        </div>
        ${achHtml}
        <div class="ta-actions">
          <button class="ta-btn ta-btn-primary" data-ta-action="play">${won ? 'Play Again' : 'Retry'}</button>
          <button class="ta-btn ta-btn-secondary" data-ta-action="exit">Back to World</button>
        </div>
      </div>
    `;
  }

  function resetAndPlay(): void {
    ctx.sound.unlock();
    ctx.sound.playClick();
    clearEntities();

    phase = 'playing';
    score = 0;
    trophiesCollected = 0;
    timeLeft = SURVIVE_SECONDS;
    shields = MAX_SHIELDS;
    waveTimer = 0.85;
    waveIndex = 0;
    hitStop = 0;
    shake = 0;

    player.x = 0;
    player.z = 8.5;
    player.dirX = 0;
    player.dirZ = -1;
    player.dashTimer = 0;
    player.dashCooldown = 0;
    player.invuln = 0.8;

    spawnTrophy(false);
    spawnTrophy(false);

    overlayEl?.classList.add('ta-hidden');
    updateHUD();
  }

  function finishGame(won: boolean, reason: string): void {
    phase = won ? 'won' : 'lost';
    if (won) {
      score += Math.max(0, Math.round(timeLeft)) * 15 + shields * 120;
      spawnBurst(0, 2, 0, 0xfde047, 50, true);
      spawnBurst(player.x, 1.2, player.z, 0xfbbf24, 24, true);
      ctx.sound.playVictory();
      ctx.onComplete({
        buildingId: ctx.building.id,
        score: Math.round(score),
        maxScore: 2200,
        won: true,
        badgeTitle: ctx.building.badgeTitle,
        summary: reason,
      });
    } else {
      ctx.sound.playError();
      ctx.onComplete({
        buildingId: ctx.building.id,
        score: Math.round(score),
        maxScore: 2200,
        won: false,
        summary: reason,
      });
    }
    updateHUD();
    renderEndOverlay(won, reason);
  }

  function triggerDash(): void {
    if (phase !== 'playing' || player.dashCooldown > 0) return;
    player.dashTimer = DASH_DURATION;
    player.dashCooldown = DASH_COOLDOWN;
    player.invuln = Math.max(player.invuln, DASH_DURATION + 0.08);
    spawnBurst(player.x, 0.7, player.z, 0xfde047, 10, false);
    ctx.sound.playJump();
  }

  function takeHit(): void {
    if (player.invuln > 0 || player.dashTimer > 0 || phase !== 'playing') return;
    shields -= 1;
    player.invuln = 1.1;
    shake = 0.9;
    hitStop = 0.06;
    spawnBurst(player.x, 0.8, player.z, 0xfb7185, 20, false);
    addLabel(player.x, 2.0, player.z, '-1 SHIELD', '#fda4af');
    ctx.sound.playHit();
    updateHUD();
    if (shields <= 0) {
      finishGame(false, `Grabbed ${trophiesCollected} of ${TARGET_TROPHIES} trophies. Dash right as rings pass!`);
    }
  }

  function update(dt: number): void {
    elapsed += dt;
    if (shake > 0) shake = Math.max(0, shake - dt * 2.8);

    // Core & pylons idle animation
    if (coreRingA) {
      coreRingA.rotation.x += dt * 1.1;
      coreRingA.rotation.y += dt * 0.7;
    }
    if (coreRingB) {
      coreRingB.rotation.x -= dt * 0.9;
      coreRingB.rotation.z += dt * 1.3;
    }
    pylonOrbs.forEach((o, i) => {
      o.rotation.y += dt * 1.5;
      o.position.y = 4.65 + Math.sin(elapsed * 3 + i) * 0.25;
    });

    // Animate trophies
    for (const t of trophies) {
      t.group.rotation.y += dt * 2.1;
      t.group.position.y = 0.9 + Math.sin(elapsed * 4 + t.phase) * 0.22;
    }

    // Update particles / confetti
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        scene?.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        particles.splice(i, 1);
      } else {
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        if (p.isConfetti) {
          p.vy -= 11 * dt;
          p.mesh.rotation.x += p.rx * dt;
          p.mesh.rotation.y += p.ry * dt;
        }
        const a = Math.max(0, 1 - p.life / p.maxLife);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = a;
      }
    }

    // Update afterimages
    for (let i = afterimages.length - 1; i >= 0; i--) {
      const ai = afterimages[i];
      ai.alpha -= dt * 3.8;
      if (ai.alpha <= 0) {
        scene?.remove(ai.mesh);
        (ai.mesh.material as THREE.Material).dispose();
        afterimages.splice(i, 1);
      } else {
        (ai.mesh.material as THREE.MeshBasicMaterial).opacity = ai.alpha * 0.55;
      }
    }

    // Update projected floating labels
    if (camera) {
      for (let i = labels.length - 1; i >= 0; i--) {
        const l = labels[i];
        l.life += dt;
        if (l.life >= l.maxLife) {
          l.el.remove();
          labels.splice(i, 1);
        } else {
          l.worldPos.y += dt * 2.5;
          const proj = l.worldPos.clone().project(camera);
          l.el.style.left = `${(proj.x * 0.5 + 0.5) * width}px`;
          l.el.style.top = `${(-proj.y * 0.5 + 0.5) * height}px`;
          l.el.style.opacity = String(Math.max(0, 1 - l.life / l.maxLife));
        }
      }
    }

    if (phase === 'playing' && hitStop <= 0) {
      timeLeft -= dt;
      if (timeLeft <= 0) {
        timeLeft = 0;
        finishGame(true, `You survived all ${SURVIVE_SECONDS} seconds and captured ${trophiesCollected} trophies!`);
        return;
      }

      if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
      if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);
      if (player.dashTimer > 0) {
        player.dashTimer = Math.max(0, player.dashTimer - dt);
        if (scene) {
          const m = new THREE.Mesh(
            afterGeo,
            new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.55 }),
          );
          m.position.set(player.x, 0.75 + Math.sin((player.dashTimer / DASH_DURATION) * Math.PI) * 1.4, player.z);
          scene.add(m);
          afterimages.push({ mesh: m, alpha: 1 });
        }
      }

      // Movement
      let mx = 0;
      let mz = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) mz -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) mz += 1;

      if (mx === 0 && mz === 0 && pointer.active) {
        const dx = pointer.x - player.x;
        const dz = pointer.z - player.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.5) {
          mx = dx / d;
          mz = dz / d;
        }
      }

      const len = Math.hypot(mx, mz);
      if (len > 0.01) {
        mx /= len;
        mz /= len;
        player.dirX = mx;
        player.dirZ = mz;
      }

      const spd = player.dashTimer > 0 ? 27.5 : 13.5;
      if (player.dashTimer > 0) {
        player.x += player.dirX * spd * dt;
        player.z += player.dirZ * spd * dt;
      } else {
        player.x += mx * spd * dt;
        player.z += mz * spd * dt;
      }

      // Clamp between core and outer hex rim
      const pdist = Math.hypot(player.x, player.z);
      const minD = CORE_R + player.radius + 0.15;
      const maxD = ARENA_R * 0.84 - player.radius;
      if (pdist < minD && pdist > 0) {
        player.x = (player.x / pdist) * minD;
        player.z = (player.z / pdist) * minD;
      } else if (pdist > maxD && pdist > 0) {
        player.x = (player.x / pdist) * maxD;
        player.z = (player.z / pdist) * maxD;
      }

      // Core telegraph glow
      if (coreMesh) {
        const warn = waveTimer < 0.4;
        const mat = coreMesh.material as THREE.MeshStandardMaterial;
        mat.emissive.setHex(warn ? 0xfde047 : 0xea580c);
        mat.emissiveIntensity = warn ? 2.4 : 1.3;
      }

      // Spawn waves
      waveTimer -= dt;
      if (waveTimer <= 0) {
        spawnWave();
        waveTimer = Math.max(1.25, 2.2 - trophiesCollected * 0.08 - (SURVIVE_SECONDS - timeLeft) * 0.008);
      }

      // Update expanding waves & collision
      const playerDist = Math.hypot(player.x, player.z);
      // Note: TorusGeometry in XZ plane after rotation.x = +PI/2 maps angle theta -> (cos(theta), sin(theta)) in (x, z)
      const playerAngle = Math.atan2(player.z, player.x);
      for (let i = waves.length - 1; i >= 0; i--) {
        const w = waves[i];
        w.radius += w.speed * dt;
        w.group.scale.setScalar(w.radius);
        if (w.radius > ARENA_R + 1.5) {
          scene?.remove(w.group);
          disposeObject3D(w.group);
          waves.splice(i, 1);
          continue;
        }
        const hitThickness = Math.max(0.55, w.radius * 0.075);
        if (!w.hitPlayer && Math.abs(playerDist - w.radius) < hitThickness + player.radius * 0.65) {
          const diff = Math.abs(normalizeAngle(playerAngle - w.gapAngle));
          if (diff > w.gapHalfWidth) {
            w.hitPlayer = true;
            takeHit();
          }
        }
      }

      // Collect trophies
      for (let i = trophies.length - 1; i >= 0; i--) {
        const t = trophies[i];
        if (Math.hypot(player.x - t.group.position.x, player.z - t.group.position.z) < player.radius + 1.0) {
          const tx = t.group.position.x;
          const tz = t.group.position.z;
          const pts = t.isBonus ? 200 : 100;
          scene?.remove(t.group);
          disposeObject3D(t.group);
          trophies.splice(i, 1);

          trophiesCollected += 1;
          score += pts;
          hitStop = 0.035;
          spawnBurst(tx, 1.0, tz, 0xfde047, 16, false);
          addLabel(tx, 2.0, tz, `+${pts}`, '#fde047');
          ctx.sound.playScore();

          if (trophiesCollected >= TARGET_TROPHIES) {
            finishGame(true, `You claimed all ${TARGET_TROPHIES} trophies with ${Math.max(0, Math.ceil(timeLeft))}s to spare!`);
            return;
          }
          spawnTrophy(trophiesCollected === 3 || trophiesCollected === 6);
        }
      }

      updateHUD();
    } else if (hitStop > 0) {
      hitStop = Math.max(0, hitStop - dt);
    }

    // Player visual position (hops up during Dash!)
    if (playerGroup) {
      const hopY = player.dashTimer > 0 ? Math.sin((player.dashTimer / DASH_DURATION) * Math.PI) * 1.45 : 0;
      playerGroup.position.set(player.x, hopY, player.z);
      const blink = player.invuln > 0 && player.dashTimer <= 0 && Math.floor(elapsed * 16) % 2 === 0;
      playerGroup.visible = !blink;
    }
    if (playerAura) {
      (playerAura.material as THREE.MeshBasicMaterial).opacity = player.dashTimer > 0 ? 0.65 : 0;
    }

    // Camera subtle dynamic tilt & shake
    if (camera) {
      camera.position.x = player.x * 0.16 + (shake > 0.01 ? (Math.random() - 0.5) * shake : 0);
      camera.position.y = 20.5 + (shake > 0.01 ? (Math.random() - 0.5) * shake * 0.6 : 0);
      camera.position.z = 22.0 + player.z * 0.12;
      camera.lookAt(player.x * 0.1, 0.5, player.z * 0.1);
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

  function projectPointer(e: PointerEvent): void {
    if (!renderer || !camera) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    if (raycaster.ray.intersectPlane(floorPlane, hitPoint)) {
      pointer.x = hitPoint.x;
      pointer.z = hitPoint.z;
    }
  }

  function onPointerDown(e: PointerEvent): void {
    if (phase !== 'playing') return;
    pointer.active = true;
    projectPointer(e);
    renderer?.domElement.setPointerCapture?.(e.pointerId);
  }

  function onPointerMove(e: PointerEvent): void {
    if (!pointer.active) return;
    projectPointer(e);
  }

  function onPointerUp(e: PointerEvent): void {
    pointer.active = false;
    try {
      renderer?.domElement.releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignore if not captured
    }
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (phase === 'playing' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(e.code);
    if ((e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') && phase === 'playing') {
      triggerDash();
    }
  }

  function onKeyUp(e: KeyboardEvent): void {
    keys.delete(e.code);
  }

  function onOverlayClick(e: MouseEvent): void {
    const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-ta-action]');
    if (!btn) return;
    if (btn.dataset.taAction === 'play') resetAndPlay();
    else if (btn.dataset.taAction === 'exit') {
      ctx.sound.playClick();
      ctx.onExit();
    }
  }

  function onRestartClick(): void {
    resetAndPlay();
  }

  function onDashBtnClick(): void {
    triggerDash();
  }

  return {
    start(): void {
      injectStyles();

      root = document.createElement('div');
      root.className = 'ta-root';
      root.innerHTML = `
        <div class="ta-canvas-host" data-ta-host></div>
        <div class="ta-popups" data-ta-popups></div>
        <div class="ta-hud">
          <div class="ta-hud-group">
            <div class="ta-pill ta-pill-gold"><span class="ta-pill-lbl">Trophies</span><span data-ta-trophies>0 / ${TARGET_TROPHIES}</span></div>
            <div class="ta-pill"><span class="ta-pill-lbl">Score</span><span data-ta-score>0</span></div>
          </div>
          <div class="ta-hud-group">
            <div class="ta-pill"><span class="ta-pill-lbl">Shield</span><span class="ta-pips" data-ta-shields>
              <span class="ta-pip"></span><span class="ta-pip"></span><span class="ta-pip"></span>
            </span></div>
            <div class="ta-pill"><span class="ta-pill-lbl">Time</span><span data-ta-timer>${SURVIVE_SECONDS}s</span></div>
            <button class="ta-hud-btn" type="button" data-ta-restart>Restart</button>
          </div>
        </div>
        <div class="ta-bottom-bar">
          <span>WASD / Drag Move</span>
          <div class="ta-dash-track"><div class="ta-dash-fill" data-ta-dash-fill></div></div>
          <button class="ta-dash-btn" type="button" data-ta-dash-btn>Dash [Space]</button>
        </div>
        <div class="ta-overlay" data-ta-overlay></div>
      `;

      ctx.container.innerHTML = '';
      ctx.container.appendChild(root);

      canvasHost = root.querySelector('[data-ta-host]');
      popupsEl = root.querySelector('[data-ta-popups]');
      overlayEl = root.querySelector('[data-ta-overlay]');
      trophyEl = root.querySelector('[data-ta-trophies]');
      scoreEl = root.querySelector('[data-ta-score]');
      timerEl = root.querySelector('[data-ta-timer]');
      shieldsEl = root.querySelector('[data-ta-shields]');
      dashFillEl = root.querySelector('[data-ta-dash-fill]');

      const rect = root.getBoundingClientRect();
      width = Math.max(300, Math.floor(rect.width));
      height = Math.max(360, Math.floor(rect.height));

      initThree();
      // Decorative showcase trophy on title screen
      spawnTrophy(true);

      const dom = renderer?.domElement;
      dom?.addEventListener('pointerdown', onPointerDown);
      dom?.addEventListener('pointermove', onPointerMove);
      dom?.addEventListener('pointerup', onPointerUp);
      dom?.addEventListener('pointercancel', onPointerUp);

      root.querySelector<HTMLButtonElement>('[data-ta-restart]')?.addEventListener('click', onRestartClick);
      root.querySelector<HTMLButtonElement>('[data-ta-dash-btn]')?.addEventListener('click', onDashBtnClick);
      overlayEl?.addEventListener('click', onOverlayClick);
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => resize());
        resizeObserver.observe(root);
      }

      renderTitleOverlay();
      updateHUD();
      lastTimestamp = 0;
      rafId = window.requestAnimationFrame(loop);
    },

    destroy(): void {
      destroyed = true;
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      resizeObserver = null;

      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);

      const dom = renderer?.domElement;
      dom?.removeEventListener('pointerdown', onPointerDown);
      dom?.removeEventListener('pointermove', onPointerMove);
      dom?.removeEventListener('pointerup', onPointerUp);
      dom?.removeEventListener('pointercancel', onPointerUp);

      overlayEl?.removeEventListener('click', onOverlayClick);
      root?.querySelector<HTMLButtonElement>('[data-ta-restart]')?.removeEventListener('click', onRestartClick);
      root?.querySelector<HTMLButtonElement>('[data-ta-dash-btn]')?.removeEventListener('click', onDashBtnClick);

      clearEntities();
      unitBoxGeo.dispose();
      afterGeo.dispose();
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
      coreMesh = null;
      coreRingA = null;
      coreRingB = null;
      playerGroup = null;
      playerAura = null;
      pylonOrbs.length = 0;

      root?.remove();
      root = null;
      canvasHost = null;
      popupsEl = null;
      overlayEl = null;
      removeStyles();
    },
  };
};

export default createGame;
