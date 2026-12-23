import * as THREE from 'three';
import type { MiniGameContext, MiniGameFactory, MiniGameInstance, TimeOfDay } from '../../types/world';

interface GravityWell3D {
  group: THREE.Group;
  ring: THREE.Mesh;
  slingRing: THREE.Mesh;
  baseX: number;
  baseZ: number;
  x: number;
  z: number;
  coreRadius: number;
  pullRadius: number;
  slingRadius: number;
  strength: number;
  orbitAmp: number;
  orbitSpeed: number;
  phase: number;
  cooldown: number;
}

interface Asteroid3D {
  mesh: THREE.Mesh;
  vx: number;
  vz: number;
  radius: number;
  rotSpeedX: number;
  rotSpeedY: number;
}

interface Orb3D {
  group: THREE.Group;
  ring: THREE.Mesh;
  isSuper: boolean;
  phase: number;
}

interface Particle3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface FloatingLabel {
  el: HTMLDivElement;
  worldPos: THREE.Vector3;
  life: number;
  maxLife: number;
}

const STYLE_ID = 'ob-styles';
const TARGET_ORBS = 10;
const ROUND_TIME = 65;
const MAX_SHIELDS = 3;
const BOOST_COOLDOWN = 1.4;
const ARENA_R = 15.5;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSkyPalette(time: TimeOfDay): { top: number; mid: number; bottom: number; fog: number; ambient: number } {
  if (time === 'day') {
    return { top: 0x3b82f6, mid: 0x1e3a8a, bottom: 0x0f172a, fog: 0x172554, ambient: 0.95 };
  }
  if (time === 'night') {
    return { top: 0x090b1f, mid: 0x0e1436, bottom: 0x040610, fog: 0x070a1c, ambient: 0.55 };
  }
  return { top: 0x1d2354, mid: 0x13193b, bottom: 0x070b1e, fog: 0x0d122e, ambient: 0.72 };
}

function injectStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .ob-root {
      position: relative;
      width: 100%;
      height: 100%;
      min-height: 460px;
      background: #070b1e;
      border-radius: 16px;
      overflow: hidden;
      font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      color: #eef4ff;
      user-select: none;
      touch-action: none;
    }
    .ob-canvas-host {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }
    .ob-canvas-host canvas {
      display: block;
      width: 100% !important;
      height: 100% !important;
      cursor: crosshair;
    }
    .ob-popups {
      position: absolute;
      inset: 0;
      pointer-events: none;
      overflow: hidden;
      z-index: 3;
    }
    .ob-float-txt {
      position: absolute;
      transform: translate(-50%, -50%);
      font-size: 13px;
      font-weight: 800;
      text-shadow: 0 2px 10px rgba(0, 0, 0, 0.8);
      white-space: nowrap;
      pointer-events: none;
    }
    .ob-hud {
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
    .ob-hud-group {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .ob-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(10, 18, 44, 0.72);
      border: 1px solid rgba(103, 212, 255, 0.3);
      backdrop-filter: blur(10px);
      font-size: 13px;
      font-weight: 700;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3);
    }
    .ob-pill-accent {
      border-color: rgba(167, 139, 250, 0.48);
      color: #ddd6fe;
    }
    .ob-pill-gold {
      border-color: rgba(251, 191, 36, 0.52);
      color: #fde68a;
    }
    .ob-pill-label {
      color: rgba(210, 226, 255, 0.72);
      font-weight: 500;
      font-size: 11px;
      text-transform: uppercase;
    }
    .ob-shields {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .ob-shield-pip {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #38bdf8;
      box-shadow: 0 0 8px #38bdf8;
      transition: transform 0.2s ease, opacity 0.2s ease;
    }
    .ob-shield-pip.ob-lost {
      background: rgba(148, 163, 184, 0.25);
      box-shadow: none;
      transform: scale(0.72);
    }
    .ob-hud-btn {
      pointer-events: auto;
      border: 1px solid rgba(148, 197, 255, 0.32);
      background: rgba(12, 22, 54, 0.8);
      color: #e0f2fe;
      backdrop-filter: blur(8px);
      border-radius: 999px;
      padding: 6px 12px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s ease, transform 0.15s ease;
    }
    .ob-hud-btn:hover {
      background: rgba(56, 189, 248, 0.24);
      transform: translateY(-1px);
    }
    .ob-boost-bar {
      position: absolute;
      bottom: 14px;
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px 14px;
      border-radius: 999px;
      background: rgba(10, 18, 44, 0.72);
      border: 1px solid rgba(103, 212, 255, 0.28);
      backdrop-filter: blur(10px);
      font-size: 12px;
      color: rgba(219, 234, 254, 0.9);
      pointer-events: none;
      z-index: 4;
      white-space: nowrap;
    }
    .ob-boost-track {
      width: 68px;
      height: 6px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.14);
      overflow: hidden;
    }
    .ob-boost-fill {
      height: 100%;
      width: 100%;
      background: linear-gradient(90deg, #38bdf8, #a78bfa);
      border-radius: 999px;
    }
    .ob-overlay {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: rgba(5, 9, 24, 0.56);
      backdrop-filter: blur(8px);
      z-index: 10;
      animation: ob-fade-in 0.22s ease;
    }
    .ob-overlay.ob-hidden {
      display: none;
    }
    @keyframes ob-fade-in {
      from { opacity: 0; transform: scale(0.98); }
      to { opacity: 1; transform: scale(1); }
    }
    .ob-card {
      width: 100%;
      max-width: 440px;
      background: linear-gradient(160deg, rgba(16, 26, 58, 0.94), rgba(9, 14, 34, 0.94));
      border: 1px solid rgba(125, 211, 252, 0.38);
      border-radius: 20px;
      padding: 26px 24px;
      text-align: center;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.1);
    }
    .ob-card-badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #c4b5fd;
      background: rgba(167, 139, 250, 0.16);
      border: 1px solid rgba(167, 139, 250, 0.4);
      margin-bottom: 10px;
    }
    .ob-card-title {
      margin: 0 0 8px;
      font-size: 28px;
      font-weight: 800;
      background: linear-gradient(135deg, #e0f2fe, #7dd3fc 45%, #c4b5fd);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .ob-card-sub {
      margin: 0 0 18px;
      font-size: 14px;
      line-height: 1.5;
      color: rgba(219, 234, 254, 0.86);
    }
    .ob-stats {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin-bottom: 16px;
    }
    .ob-stat {
      padding: 10px 8px;
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(148, 197, 255, 0.18);
    }
    .ob-stat-val {
      font-size: 18px;
      font-weight: 800;
      color: #fde68a;
    }
    .ob-stat-lbl {
      font-size: 11px;
      color: rgba(186, 214, 255, 0.72);
      margin-top: 2px;
    }
    .ob-highlight {
      text-align: left;
      padding: 12px 14px;
      border-radius: 12px;
      background: rgba(56, 189, 248, 0.09);
      border: 1px solid rgba(56, 189, 248, 0.3);
      margin-bottom: 18px;
    }
    .ob-highlight-tag {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #7dd3fc;
      margin-bottom: 4px;
    }
    .ob-highlight-title {
      font-size: 14px;
      font-weight: 700;
      color: #f8fafc;
      margin-bottom: 4px;
    }
    .ob-highlight-body {
      font-size: 12px;
      line-height: 1.45;
      color: rgba(226, 238, 255, 0.82);
    }
    .ob-actions {
      display: flex;
      gap: 10px;
      justify-content: center;
      flex-wrap: wrap;
    }
    .ob-btn {
      padding: 11px 22px;
      border-radius: 12px;
      border: none;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
      transition: transform 0.15s ease, box-shadow 0.15s ease;
    }
    .ob-btn-primary {
      background: linear-gradient(135deg, #38bdf8, #818cf8);
      color: #061024;
      box-shadow: 0 8px 24px rgba(56, 189, 248, 0.35);
    }
    .ob-btn-primary:hover {
      transform: translateY(-2px);
      box-shadow: 0 12px 28px rgba(56, 189, 248, 0.5);
    }
    .ob-btn-secondary {
      background: rgba(255, 255, 255, 0.08);
      color: #e0f2fe;
      border: 1px solid rgba(148, 197, 255, 0.28);
    }
    .ob-btn-secondary:hover {
      background: rgba(255, 255, 255, 0.14);
      transform: translateY(-1px);
    }
    @media (max-width: 560px) {
      .ob-root { min-height: 420px; }
      .ob-pill { font-size: 11px; padding: 5px 9px; }
      .ob-card { padding: 20px 16px; }
      .ob-card-title { font-size: 24px; }
      .ob-boost-bar { font-size: 11px; }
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
      if (Array.isArray(mat)) {
        mat.forEach((m) => m.dispose());
      } else if (mat) {
        mat.dispose();
      }
    }
  });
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
  let orbsEl: HTMLSpanElement | null = null;
  let scoreEl: HTMLSpanElement | null = null;
  let comboEl: HTMLSpanElement | null = null;
  let timerEl: HTMLSpanElement | null = null;
  let shieldsEl: HTMLSpanElement | null = null;
  let boostFillEl: HTMLDivElement | null = null;

  // Three.js objects
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let probeGroup: THREE.Group | null = null;
  let shieldMesh: THREE.Mesh | null = null;
  let thrusterMesh: THREE.Mesh | null = null;
  let starField: THREE.Points | null = null;
  let tetherLine: THREE.Line | null = null;
  const trailMeshes: THREE.Mesh[] = [];
  const trailHistory: THREE.Vector3[] = [];
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();

  // Entities
  const wells: GravityWell3D[] = [];
  const asteroids: Asteroid3D[] = [];
  const orbs: Orb3D[] = [];
  const particles: Particle3D[] = [];
  const labels: FloatingLabel[] = [];

  // Shared particle geometry
  const particleGeo = new THREE.OctahedronGeometry(0.18, 0);

  // Viewport & game state
  let width = 800;
  let height = 520;
  let phase: 'title' | 'playing' | 'won' | 'lost' = 'title';
  let score = 0;
  let orbsCollected = 0;
  let shields = MAX_SHIELDS;
  let timeLeft = ROUND_TIME;
  let combo = 1;
  let comboTimer = 0;
  let elapsed = 0;
  let shake = 0;
  let hitStop = 0;

  const probe = {
    x: 0,
    z: 9.5,
    vx: 0,
    vz: 0,
    yaw: Math.PI,
    radius: 0.85,
    invuln: 0,
    boostCooldown: 0,
    boostTimer: 0,
  };

  const keys = new Set<string>();
  const pointer = {
    active: false,
    x: 0,
    z: 0,
  };

  let lastTimestamp = 0;

  function initThree(): void {
    if (!canvasHost) return;
    const palette = getSkyPalette(ctx.state.getState().timeOfDay);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(palette.fog);
    scene.fog = new THREE.FogExp2(palette.fog, 0.014);

    camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 200);
    camera.position.set(0, 22, 23);
    camera.lookAt(0, 0, 1.5);

    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    canvasHost.appendChild(renderer.domElement);

    // Sky dome gradient matching main world
    const skyGeo = new THREE.SphereGeometry(95, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(palette.top) },
        uMid: { value: new THREE.Color(palette.mid) },
        uBot: { value: new THREE.Color(palette.bottom) },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uBot;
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
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e1b4b, palette.ambient);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xe0f2fe, 1.8);
    keyLight.position.set(14, 24, 16);
    scene.add(keyLight);
    const rimLight = new THREE.PointLight(0xa78bfa, 2.5, 48);
    rimLight.position.set(-14, 8, -10);
    scene.add(rimLight);
    const accentLight = new THREE.PointLight(0x38bdf8, 2.2, 48);
    accentLight.position.set(14, 6, 12);
    scene.add(accentLight);

    // Twinkling 3D Starfield
    const starCount = 320;
    const starPos = new Float32Array(starCount * 3);
    const starCols = new Float32Array(starCount * 3);
    const tintColors = [
      new THREE.Color(0xe0f2fe),
      new THREE.Color(0xc4b5fd),
      new THREE.Color(0xfde68a),
    ];
    for (let i = 0; i < starCount; i++) {
      const r = 32 + Math.random() * 48;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const c = tintColors[i % tintColors.length];
      starCols[i * 3] = c.r;
      starCols[i * 3 + 1] = c.g;
      starCols[i * 3 + 2] = c.b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCols, 3));
    const starMat = new THREE.PointsMaterial({ size: 0.45, vertexColors: true, transparent: true, opacity: 0.85 });
    starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    // Arena orbital disc & glowing boundary rings
    const floorGeo = new THREE.CylinderGeometry(ARENA_R, ARENA_R * 0.92, 0.7, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0b1533,
      roughness: 0.6,
      metalness: 0.4,
      transparent: true,
      opacity: 0.52,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -1.25;
    scene.add(floor);

    const rimGeo = new THREE.TorusGeometry(ARENA_R, 0.22, 12, 80);
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.4,
      roughness: 0.25,
      metalness: 0.7,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    scene.add(rim);

    for (const frac of [0.38, 0.7]) {
      const gridRing = new THREE.Mesh(
        new THREE.TorusGeometry(ARENA_R * frac, 0.045, 8, 64),
        new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.16 }),
      );
      gridRing.rotation.x = Math.PI / 2;
      gridRing.position.y = -0.85;
      scene.add(gridRing);
    }

    // Build 2 glowing ringed gravity well planets
    const wellSpecs = [
      { bx: -6.2, bz: -1.8, phase: 0, color: 0x7c3aed, ringColor: 0xc4b5fd },
      { bx: 6.2, bz: 1.8, phase: Math.PI, color: 0x4f46e5, ringColor: 0x7dd3fc },
    ];
    for (const spec of wellSpecs) {
      const g = new THREE.Group();
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(1.15, 24, 18),
        new THREE.MeshStandardMaterial({
          color: 0x160b30,
          emissive: spec.color,
          emissiveIntensity: 1.0,
          roughness: 0.2,
          metalness: 0.6,
        }),
      );
      g.add(core);

      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(1.55, 20, 16),
        new THREE.MeshBasicMaterial({ color: spec.ringColor, transparent: true, opacity: 0.22 }),
      );
      g.add(halo);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.15, 0.12, 8, 48),
        new THREE.MeshStandardMaterial({
          color: spec.ringColor,
          emissive: spec.ringColor,
          emissiveIntensity: 1.1,
          transparent: true,
          opacity: 0.85,
        }),
      );
      ring.rotation.x = Math.PI * 0.42;
      ring.rotation.y = 0.25;
      g.add(ring);

      const slingRing = new THREE.Mesh(
        new THREE.RingGeometry(4.0, 4.22, 48),
        new THREE.MeshBasicMaterial({
          color: 0xc4b5fd,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.36,
        }),
      );
      slingRing.rotation.x = -Math.PI / 2;
      slingRing.position.y = -0.3;
      g.add(slingRing);

      g.position.set(spec.bx, 0, spec.bz);
      scene.add(g);

      wells.push({
        group: g,
        ring,
        slingRing,
        baseX: spec.bx,
        baseZ: spec.bz,
        x: spec.bx,
        z: spec.bz,
        coreRadius: 1.2,
        pullRadius: 7.4,
        slingRadius: 4.3,
        strength: 54,
        orbitAmp: 1.4,
        orbitSpeed: 0.62,
        phase: spec.phase,
        cooldown: 0,
      });
    }

    // Build 3D Player Probe
    probeGroup = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.ConeGeometry(0.62, 1.85, 6),
      new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x0284c7, emissiveIntensity: 0.35, metalness: 0.6, roughness: 0.25 }),
    );
    hull.rotation.x = Math.PI / 2;
    probeGroup.add(hull);

    const wingGeo = new THREE.BoxGeometry(2.1, 0.12, 0.65);
    const wingMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.7, metalness: 0.7, roughness: 0.2 });
    const wings = new THREE.Mesh(wingGeo, wingMat);
    wings.position.z = -0.22;
    probeGroup.add(wings);

    const cockpit = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x38bdf8, emissiveIntensity: 1.2, roughness: 0.1 }),
    );
    cockpit.position.set(0, 0.28, 0.12);
    probeGroup.add(cockpit);

    thrusterMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 1.05, 8),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.85 }),
    );
    thrusterMesh.rotation.x = -Math.PI / 2;
    thrusterMesh.position.z = -1.2;
    probeGroup.add(thrusterMesh);

    shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.18, 20, 14),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.14, wireframe: true }),
    );
    probeGroup.add(shieldMesh);

    probeGroup.position.set(probe.x, 0, probe.z);
    scene.add(probeGroup);

    // Trail beads
    const trailGeo = new THREE.SphereGeometry(0.22, 8, 8);
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(
        trailGeo,
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: (1 - i / 16) * 0.45 }),
      );
      m.visible = false;
      scene.add(m);
      trailMeshes.push(m);
    }

    // Pointer guide tether line
    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    tetherLine = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.45 }),
    );
    tetherLine.visible = false;
    scene.add(tetherLine);
  }

  function clearEntities(): void {
    if (!scene) return;
    for (const a of asteroids) {
      scene.remove(a.mesh);
      a.mesh.geometry.dispose();
      (a.mesh.material as THREE.Material).dispose();
    }
    asteroids.length = 0;

    for (const o of orbs) {
      scene.remove(o.group);
      disposeObject3D(o.group);
    }
    orbs.length = 0;

    for (const p of particles) {
      scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    particles.length = 0;

    for (const l of labels) l.el.remove();
    labels.length = 0;
    trailHistory.length = 0;
    for (const tm of trailMeshes) tm.visible = false;
  }

  function spawnAsteroids(): void {
    if (!scene) return;
    const count = 5;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + 0.35;
      const dist = ARENA_R * 0.72;
      const radius = 0.72 + Math.random() * 0.35;
      const geo = new THREE.IcosahedronGeometry(radius, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x475569,
        emissive: 0x1e293b,
        emissiveIntensity: 0.35,
        roughness: 0.85,
        flatShading: true,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
      scene.add(mesh);

      const moveA = angle + Math.PI * 0.58 + (Math.random() - 0.5) * 0.5;
      const spd = 2.6 + Math.random() * 2.1;
      asteroids.push({
        mesh,
        vx: Math.cos(moveA) * spd,
        vz: Math.sin(moveA) * spd,
        radius,
        rotSpeedX: (Math.random() - 0.5) * 1.8,
        rotSpeedY: (Math.random() - 0.5) * 1.8,
      });
    }
  }

  function spawnOrb(isSuper: boolean): void {
    if (!scene) return;
    let bx = 0;
    let bz = -8.5;
    for (let attempt = 0; attempt < 30; attempt++) {
      const a = Math.random() * Math.PI * 2;
      const d = ARENA_R * (0.25 + Math.random() * 0.6);
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      const farProbe = Math.hypot(x - probe.x, z - probe.z) > 4.2;
      const farWells = wells.every((w) => Math.hypot(x - w.x, z - w.z) > w.coreRadius + 2.6);
      const farOrbs = orbs.every((o) => Math.hypot(x - o.group.position.x, z - o.group.position.z) > 3.2);
      if (farProbe && farWells && farOrbs) {
        bx = x;
        bz = z;
        break;
      }
    }

    const group = new THREE.Group();
    const color = isSuper ? 0xfbbf24 : 0x38bdf8;
    const emissive = isSuper ? 0xd97706 : 0x0284c7;
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(isSuper ? 0.72 : 0.55, 0),
      new THREE.MeshStandardMaterial({
        color,
        emissive,
        emissiveIntensity: 1.6,
        roughness: 0.12,
        metalness: 0.3,
      }),
    );
    group.add(crystal);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(isSuper ? 1.0 : 0.8, 0.06, 8, 28),
      new THREE.MeshBasicMaterial({ color: isSuper ? 0xfef08a : 0xbae6fd, transparent: true, opacity: 0.85 }),
    );
    group.add(ring);

    group.position.set(bx, 0, bz);
    scene.add(group);
    orbs.push({ group, ring, isSuper, phase: Math.random() * Math.PI * 2 });
  }

  function spawnBurst(x: number, y: number, z: number, color: number, count: number): void {
    if (!scene) return;
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(
        particleGeo,
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 }),
      );
      m.position.set(x, y, z);
      scene.add(m);
      const a = Math.random() * Math.PI * 2;
      const spd = 3 + Math.random() * 8;
      particles.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: 1.5 + Math.random() * 4.5,
        vz: Math.sin(a) * spd,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.4,
      });
    }
  }

  function addFloatingLabel(x: number, y: number, z: number, text: string, color: string): void {
    if (!popupsEl) return;
    const el = document.createElement('div');
    el.className = 'ob-float-txt';
    el.style.color = color;
    el.textContent = text;
    popupsEl.appendChild(el);
    labels.push({
      el,
      worldPos: new THREE.Vector3(x, y, z),
      life: 0,
      maxLife: 0.9,
    });
  }

  function updateHUD(): void {
    if (orbsEl) orbsEl.textContent = `${orbsCollected} / ${TARGET_ORBS}`;
    if (scoreEl) scoreEl.textContent = `${Math.round(score)}`;
    if (comboEl) comboEl.textContent = `x${combo}`;
    if (timerEl) timerEl.textContent = `${Math.max(0, Math.ceil(timeLeft))}s`;
    if (shieldsEl) {
      shieldsEl.querySelectorAll('.ob-shield-pip').forEach((pip, i) => {
        pip.classList.toggle('ob-lost', i >= shields);
      });
    }
    if (boostFillEl) {
      const pct = probe.boostCooldown <= 0 ? 100 : Math.max(0, (1 - probe.boostCooldown / BOOST_COOLDOWN) * 100);
      boostFillEl.style.width = `${pct}%`;
    }
  }

  function renderTitleOverlay(): void {
    if (!overlayEl) return;
    overlayEl.classList.remove('ob-hidden');
    overlayEl.innerHTML = `
      <div class="ob-card">
        <div class="ob-card-badge">${escapeHtml(ctx.building.name)} · 3D</div>
        <h2 class="ob-card-title">Orbital Drift 3D</h2>
        <p class="ob-card-sub">
          Pilot your 3D antigravity probe around glowing gravity-well planets to gather <strong>${TARGET_ORBS} AI Insight Orbs</strong>.
          Skim the violet slingshot rings for combo multipliers!
        </p>
        <div class="ob-actions">
          <button class="ob-btn ob-btn-primary" data-ob-action="play">Play</button>
          <button class="ob-btn ob-btn-secondary" data-ob-action="exit">Exit</button>
        </div>
      </div>
    `;
  }

  function renderEndOverlay(won: boolean): void {
    if (!overlayEl) return;
    const innovation = ctx.profile.innovations[0];
    const highlightHtml = won
      ? `
        <div class="ob-highlight">
          <div class="ob-highlight-tag">Unlocked AI &amp; Innovation Highlight</div>
          <div class="ob-highlight-title">${escapeHtml(innovation ? innovation.title : 'Applied AI & Systems Exploration')}</div>
          <div class="ob-highlight-body">${escapeHtml(
            innovation
              ? `${innovation.area} — ${innovation.summary}`
              : 'Exploring intelligent tools, interactive experiences, and rapid prototyping.',
          )}</div>
        </div>
      `
      : '';

    overlayEl.classList.remove('ob-hidden');
    overlayEl.innerHTML = `
      <div class="ob-card">
        <div class="ob-card-badge">${won ? `Badge: ${escapeHtml(ctx.building.badgeTitle)}` : 'Orbit Interrupted'}</div>
        <h2 class="ob-card-title">${won ? 'Mission Complete!' : 'Shield Depleted'}</h2>
        <p class="ob-card-sub">${
          won
            ? 'Brilliant flying! You rode the gravity wells and gathered every AI Insight Orb.'
            : `Collected ${orbsCollected} of ${TARGET_ORBS} orbs. Skim the slingshot rings for a faster clear!`
        }</p>
        <div class="ob-stats">
          <div class="ob-stat">
            <div class="ob-stat-val">${Math.round(score)}</div>
            <div class="ob-stat-lbl">Score</div>
          </div>
          <div class="ob-stat">
            <div class="ob-stat-val">${orbsCollected}/${TARGET_ORBS}</div>
            <div class="ob-stat-lbl">Orbs</div>
          </div>
          <div class="ob-stat">
            <div class="ob-stat-val">${Math.max(0, Math.ceil(timeLeft))}s</div>
            <div class="ob-stat-lbl">Time Left</div>
          </div>
        </div>
        ${highlightHtml}
        <div class="ob-actions">
          <button class="ob-btn ob-btn-primary" data-ob-action="play">${won ? 'Play Again' : 'Retry'}</button>
          <button class="ob-btn ob-btn-secondary" data-ob-action="exit">Back to World</button>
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
    orbsCollected = 0;
    shields = MAX_SHIELDS;
    timeLeft = ROUND_TIME;
    combo = 1;
    comboTimer = 0;
    shake = 0;
    hitStop = 0;

    probe.x = 0;
    probe.z = 9.5;
    probe.vx = 0;
    probe.vz = 0;
    probe.yaw = Math.PI;
    probe.invuln = 1.0;
    probe.boostCooldown = 0;
    probe.boostTimer = 0;

    spawnAsteroids();
    spawnOrb(false);
    spawnOrb(false);
    spawnOrb(true);

    overlayEl?.classList.add('ob-hidden');
    updateHUD();
  }

  function finishGame(won: boolean): void {
    phase = won ? 'won' : 'lost';
    if (won) {
      score += Math.max(0, Math.round(timeLeft)) * 12 + shields * 100;
      spawnBurst(probe.x, 0.5, probe.z, 0x38bdf8, 28);
      spawnBurst(probe.x, 0.5, probe.z, 0xfde047, 22);
      ctx.sound.playVictory();
      ctx.onComplete({
        buildingId: ctx.building.id,
        score: Math.round(score),
        maxScore: 2600,
        won: true,
        badgeTitle: ctx.building.badgeTitle,
        summary: `Collected ${TARGET_ORBS} AI Insight Orbs with ${Math.max(0, Math.ceil(timeLeft))}s left.`,
      });
    } else {
      ctx.sound.playError();
      ctx.onComplete({
        buildingId: ctx.building.id,
        score: Math.round(score),
        maxScore: 2600,
        won: false,
        summary: `Collected ${orbsCollected}/${TARGET_ORBS} orbs.`,
      });
    }
    updateHUD();
    renderEndOverlay(won);
  }

  function triggerBoost(): void {
    if (phase !== 'playing' || probe.boostCooldown > 0) return;
    const spd = Math.hypot(probe.vx, probe.vz);
    const dx = spd > 0.6 ? probe.vx / spd : Math.sin(probe.yaw);
    const dz = spd > 0.6 ? probe.vz / spd : Math.cos(probe.yaw);
    probe.vx += dx * 16;
    probe.vz += dz * 16;
    probe.boostCooldown = BOOST_COOLDOWN;
    probe.boostTimer = 0.25;
    spawnBurst(probe.x - dx * 0.8, 0, probe.z - dz * 0.8, 0x38bdf8, 10);
    ctx.sound.playJump();
  }

  function takeDamage(fromX: number, fromZ: number): void {
    if (probe.invuln > 0 || phase !== 'playing') return;
    shields -= 1;
    combo = 1;
    comboTimer = 0;
    probe.invuln = 1.3;
    shake = 0.75;
    hitStop = 0.055;
    const dx = probe.x - fromX;
    const dz = probe.z - fromZ;
    const d = Math.hypot(dx, dz) || 1;
    probe.vx = (dx / d) * 12;
    probe.vz = (dz / d) * 12;
    spawnBurst(probe.x, 0.2, probe.z, 0xfb7185, 18);
    addFloatingLabel(probe.x, 1.5, probe.z, '-1 SHIELD', '#fda4af');
    ctx.sound.playHit();
    updateHUD();
    if (shields <= 0) finishGame(false);
  }

  function update(dt: number): void {
    elapsed += dt;
    if (shake > 0) shake = Math.max(0, shake - dt * 2.4);
    if (starField) starField.rotation.y += dt * 0.015;

    // Update drifting gravity well planets
    for (const w of wells) {
      w.x = w.baseX + Math.cos(elapsed * w.orbitSpeed + w.phase) * w.orbitAmp;
      w.z = w.baseZ + Math.sin(elapsed * w.orbitSpeed * 0.8 + w.phase) * (w.orbitAmp * 0.65);
      w.group.position.set(w.x, 0, w.z);
      w.ring.rotation.z += dt * 0.85;
      if (w.cooldown > 0) w.cooldown = Math.max(0, w.cooldown - dt);
      (w.slingRing.material as THREE.MeshBasicMaterial).opacity = w.cooldown > 0 ? 0.14 : 0.36;
    }

    // Update particles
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
        p.vy -= 4.5 * dt;
        const a = 1 - p.life / p.maxLife;
        p.mesh.scale.setScalar(Math.max(0.05, a));
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = a;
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
          l.worldPos.y += dt * 2.2;
          const proj = l.worldPos.clone().project(camera);
          l.el.style.left = `${(proj.x * 0.5 + 0.5) * width}px`;
          l.el.style.top = `${(-proj.y * 0.5 + 0.5) * height}px`;
          l.el.style.opacity = String(Math.max(0, 1 - l.life / l.maxLife));
        }
      }
    }

    // Animate orbs even on title screen
    for (const o of orbs) {
      o.group.position.y = Math.sin(elapsed * 3.5 + o.phase) * 0.3;
      o.group.rotation.y += dt * (o.isSuper ? 2.1 : 1.4);
      o.ring.rotation.x += dt * 1.6;
    }

    if (phase === 'playing' && hitStop <= 0) {
      timeLeft -= dt;
      if (timeLeft <= 0) {
        timeLeft = 0;
        finishGame(false);
        return;
      }

      if (probe.invuln > 0) probe.invuln = Math.max(0, probe.invuln - dt);
      if (probe.boostCooldown > 0) probe.boostCooldown = Math.max(0, probe.boostCooldown - dt);
      if (probe.boostTimer > 0) probe.boostTimer = Math.max(0, probe.boostTimer - dt);
      if (comboTimer > 0) {
        comboTimer -= dt;
        if (comboTimer <= 0) combo = 1;
      }

      // Thrust input
      let tx = 0;
      let tz = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) tx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) tx += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) tz -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) tz += 1;

      if (tx === 0 && tz === 0 && pointer.active) {
        const dx = pointer.x - probe.x;
        const dz = pointer.z - probe.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.6) {
          tx = dx / d;
          tz = dz / d;
        }
      }

      const len = Math.hypot(tx, tz);
      if (len > 0.01) {
        tx /= len;
        tz /= len;
        probe.vx += tx * 34 * dt;
        probe.vz += tz * 34 * dt;
        probe.yaw = Math.atan2(tx, tz);
      }

      // Gravity wells pull + slingshot bonus
      for (const w of wells) {
        const dx = w.x - probe.x;
        const dz = w.z - probe.z;
        const dist = Math.hypot(dx, dz);
        if (dist < w.pullRadius && dist > 0.1) {
          const clamped = Math.max(dist, 2.0);
          const pull = (w.strength / (clamped * clamped)) * (1 - dist / w.pullRadius);
          probe.vx += (dx / dist) * pull * dt;
          probe.vz += (dz / dist) * pull * dt;

          const spd = Math.hypot(probe.vx, probe.vz);
          if (dist <= w.slingRadius && dist > w.coreRadius + probe.radius + 0.3 && w.cooldown <= 0 && spd > 6.5) {
            w.cooldown = 1.6;
            combo = Math.min(4, combo + 1);
            comboTimer = 5.5;
            const bonus = 40 * combo;
            score += bonus;
            spawnBurst(probe.x, 0.2, probe.z, 0xc4b5fd, 10);
            addFloatingLabel(probe.x, 1.5, probe.z, `SLINGSHOT +${bonus}`, '#ddd6fe');
            ctx.sound.playBeam();
          }
        }
        if (dist < w.coreRadius + probe.radius - 0.1) {
          takeDamage(w.x, w.z);
        }
      }

      // Drag + speed cap
      const drag = Math.pow(0.26, dt);
      probe.vx *= drag;
      probe.vz *= drag;
      const maxSpd = probe.boostTimer > 0 ? 28 : 17.5;
      const spd = Math.hypot(probe.vx, probe.vz);
      if (spd > maxSpd) {
        probe.vx = (probe.vx / spd) * maxSpd;
        probe.vz = (probe.vz / spd) * maxSpd;
      }

      probe.x += probe.vx * dt;
      probe.z += probe.vz * dt;
      if (spd > 1.2 && len < 0.01) {
        probe.yaw = Math.atan2(probe.vx, probe.vz);
      }

      // Circular boundary bounce
      const pdist = Math.hypot(probe.x, probe.z);
      const maxR = ARENA_R - probe.radius - 0.2;
      if (pdist > maxR && pdist > 0) {
        const nx = probe.x / pdist;
        const nz = probe.z / pdist;
        probe.x = nx * maxR;
        probe.z = nz * maxR;
        const dot = probe.vx * nx + probe.vz * nz;
        if (dot > 0) {
          probe.vx -= 1.65 * dot * nx;
          probe.vz -= 1.65 * dot * nz;
        }
      }

      // Update asteroids
      for (const a of asteroids) {
        a.mesh.position.x += a.vx * dt;
        a.mesh.position.z += a.vz * dt;
        a.mesh.rotation.x += a.rotSpeedX * dt;
        a.mesh.rotation.y += a.rotSpeedY * dt;

        const ad = Math.hypot(a.mesh.position.x, a.mesh.position.z);
        const aMax = ARENA_R - a.radius - 0.2;
        if (ad > aMax && ad > 0) {
          const nx = a.mesh.position.x / ad;
          const nz = a.mesh.position.z / ad;
          a.mesh.position.x = nx * aMax;
          a.mesh.position.z = nz * aMax;
          const dot = a.vx * nx + a.vz * nz;
          if (dot > 0) {
            a.vx -= 2 * dot * nx;
            a.vz -= 2 * dot * nz;
          }
        }
        if (Math.hypot(probe.x - a.mesh.position.x, probe.z - a.mesh.position.z) < probe.radius + a.radius - 0.12) {
          takeDamage(a.mesh.position.x, a.mesh.position.z);
        }
      }

      // Pick up orbs
      for (let i = orbs.length - 1; i >= 0; i--) {
        const o = orbs[i];
        const d = Math.hypot(probe.x - o.group.position.x, probe.z - o.group.position.z);
        if (d < 3.4 && d > 0.05) {
          o.group.position.x += ((probe.x - o.group.position.x) / d) * 8.5 * dt;
          o.group.position.z += ((probe.z - o.group.position.z) / d) * 8.5 * dt;
        }
        if (d < probe.radius + 0.85) {
          const ox = o.group.position.x;
          const oz = o.group.position.z;
          const isSuper = o.isSuper;
          scene?.remove(o.group);
          disposeObject3D(o.group);
          orbs.splice(i, 1);

          orbsCollected += 1;
          const pts = (isSuper ? 200 : 100) * combo;
          score += pts;
          comboTimer = Math.max(comboTimer, 4.5);
          spawnBurst(ox, 0.2, oz, isSuper ? 0xfde047 : 0x38bdf8, isSuper ? 20 : 14);
          addFloatingLabel(ox, 1.4, oz, `+${pts}`, isSuper ? '#fde68a' : '#7dd3fc');
          ctx.sound.playScore();

          if (orbsCollected >= TARGET_ORBS) {
            finishGame(true);
            return;
          }
          spawnOrb(orbsCollected % 3 === 0);
        }
      }

      // Update trail beads
      trailHistory.unshift(new THREE.Vector3(probe.x, 0, probe.z));
      if (trailHistory.length > trailMeshes.length) trailHistory.pop();
      for (let i = 0; i < trailMeshes.length; i++) {
        const pos = trailHistory[i];
        if (pos) {
          trailMeshes[i].visible = true;
          trailMeshes[i].position.copy(pos);
          const s = 1 - i / trailMeshes.length;
          trailMeshes[i].scale.setScalar(s * (probe.boostTimer > 0 ? 1.5 : 1));
          (trailMeshes[i].material as THREE.MeshBasicMaterial).color.setHex(
            probe.boostTimer > 0 ? 0xfde047 : 0x38bdf8,
          );
        } else {
          trailMeshes[i].visible = false;
        }
      }

      updateHUD();
    } else if (hitStop > 0) {
      hitStop = Math.max(0, hitStop - dt);
    }

    // Update probe visual transform
    if (probeGroup) {
      probeGroup.position.set(probe.x, Math.sin(elapsed * 4) * 0.14, probe.z);
      probeGroup.rotation.y = probe.yaw;
      const bank = THREE.MathUtils.clamp(-probe.vx * 0.04, -0.42, 0.42);
      probeGroup.rotation.z = bank;
      const blink = probe.invuln > 0 && Math.floor(elapsed * 16) % 2 === 0;
      probeGroup.visible = !blink;
    }
    if (shieldMesh) {
      (shieldMesh.material as THREE.MeshBasicMaterial).color.setHex(
        probe.boostTimer > 0 ? 0xfde047 : 0x38bdf8,
      );
      shieldMesh.rotation.y += dt * 1.1;
    }
    if (thrusterMesh) {
      const spd = Math.hypot(probe.vx, probe.vz);
      thrusterMesh.scale.y = 0.6 + Math.min(1.8, spd * 0.08) + (probe.boostTimer > 0 ? 0.9 : 0);
      (thrusterMesh.material as THREE.MeshBasicMaterial).color.setHex(
        probe.boostTimer > 0 ? 0xfde047 : 0x7dd3fc,
      );
    }

    // Update tether line
    if (tetherLine) {
      tetherLine.visible = phase === 'playing' && pointer.active;
      if (tetherLine.visible) {
        tetherLine.geometry.setFromPoints([
          new THREE.Vector3(probe.x, 0.05, probe.z),
          new THREE.Vector3(pointer.x, 0.05, pointer.z),
        ]);
      }
    }

    // Smooth camera follow + micro shake
    if (camera) {
      const targetX = probe.x * 0.24;
      const targetZ = probe.z * 0.2 + 23.5;
      camera.position.x += (targetX - camera.position.x) * Math.min(1, dt * 4);
      camera.position.z += (targetZ - camera.position.z) * Math.min(1, dt * 4);
      if (shake > 0.01) {
        camera.position.x += (Math.random() - 0.5) * shake;
        camera.position.y = 21.5 + (Math.random() - 0.5) * shake * 0.6;
      } else {
        camera.position.y = 21.5;
      }
      camera.lookAt(probe.x * 0.14, 0, probe.z * 0.14);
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
    if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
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
      triggerBoost();
    }
  }

  function onKeyUp(e: KeyboardEvent): void {
    keys.delete(e.code);
  }

  function onOverlayClick(e: MouseEvent): void {
    const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-ob-action]');
    if (!btn) return;
    if (btn.dataset.obAction === 'play') resetAndPlay();
    else if (btn.dataset.obAction === 'exit') {
      ctx.sound.playClick();
      ctx.onExit();
    }
  }

  function onRestartClick(): void {
    resetAndPlay();
  }

  return {
    start(): void {
      injectStyles();

      root = document.createElement('div');
      root.className = 'ob-root';
      root.innerHTML = `
        <div class="ob-canvas-host" data-ob-host></div>
        <div class="ob-popups" data-ob-popups></div>
        <div class="ob-hud">
          <div class="ob-hud-group">
            <div class="ob-pill"><span class="ob-pill-label">Orbs</span><span data-ob-orbs>0 / ${TARGET_ORBS}</span></div>
            <div class="ob-pill ob-pill-gold"><span class="ob-pill-label">Score</span><span data-ob-score>0</span></div>
            <div class="ob-pill ob-pill-accent"><span class="ob-pill-label">Combo</span><span data-ob-combo>x1</span></div>
          </div>
          <div class="ob-hud-group">
            <div class="ob-pill"><span class="ob-pill-label">Shield</span><span class="ob-shields" data-ob-shields>
              <span class="ob-shield-pip"></span><span class="ob-shield-pip"></span><span class="ob-shield-pip"></span>
            </span></div>
            <div class="ob-pill"><span class="ob-pill-label">Time</span><span data-ob-timer>${ROUND_TIME}s</span></div>
            <button class="ob-hud-btn" type="button" data-ob-restart>Restart</button>
          </div>
        </div>
        <div class="ob-boost-bar">
          <span>WASD / Drag Steer · Space Boost</span>
          <div class="ob-boost-track"><div class="ob-boost-fill" data-ob-boost></div></div>
        </div>
        <div class="ob-overlay" data-ob-overlay></div>
      `;

      ctx.container.innerHTML = '';
      ctx.container.appendChild(root);

      canvasHost = root.querySelector('[data-ob-host]');
      popupsEl = root.querySelector('[data-ob-popups]');
      overlayEl = root.querySelector('[data-ob-overlay]');
      orbsEl = root.querySelector('[data-ob-orbs]');
      scoreEl = root.querySelector('[data-ob-score]');
      comboEl = root.querySelector('[data-ob-combo]');
      timerEl = root.querySelector('[data-ob-timer]');
      shieldsEl = root.querySelector('[data-ob-shields]');
      boostFillEl = root.querySelector('[data-ob-boost]');

      const rect = root.getBoundingClientRect();
      width = Math.max(300, Math.floor(rect.width));
      height = Math.max(360, Math.floor(rect.height));

      initThree();
      // Populate decorative orbs on title backdrop
      spawnOrb(false);
      spawnOrb(true);

      const dom = renderer?.domElement;
      dom?.addEventListener('pointerdown', onPointerDown);
      dom?.addEventListener('pointermove', onPointerMove);
      dom?.addEventListener('pointerup', onPointerUp);
      dom?.addEventListener('pointercancel', onPointerUp);

      root.querySelector<HTMLButtonElement>('[data-ob-restart]')?.addEventListener('click', onRestartClick);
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
      root?.querySelector<HTMLButtonElement>('[data-ob-restart]')?.removeEventListener('click', onRestartClick);

      clearEntities();
      particleGeo.dispose();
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
      probeGroup = null;
      shieldMesh = null;
      thrusterMesh = null;
      starField = null;
      tetherLine = null;
      wells.length = 0;
      trailMeshes.length = 0;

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
