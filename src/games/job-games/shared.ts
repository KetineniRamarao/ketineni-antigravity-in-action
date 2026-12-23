import * as THREE from 'three';
import type { MiniGameContext, TimeOfDay } from '../../types/world';

export type JobVehicleMode = 'walk' | 'scooter' | 'van';

export interface WallSpec {
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color?: number;
}

export interface JobWorldConfig {
  title: string;
  subtitle: string;
  howToPlay: string;
  badgeTitle: string;
  accentColor: string;
  durationSec: number;
  arenaHalfW?: number;
  arenaHalfD?: number;
  floorColor?: number;
  gridColor?: number;
  walls?: WallSpec[];
  playerSpeed?: number;
  vehicleMode?: JobVehicleMode;
  actionLabel?: string;
}

export interface JobWorldKit {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  playerGroup: THREE.Group;
  playerPos: THREE.Vector3;
  getPlayerYaw(): number;
  setVehicleMode(mode: JobVehicleMode): void;
  setCarryMesh(mesh: THREE.Object3D | null): void;
  addWall(spec: WallSpec): THREE.Mesh;
  setObjective(text: string): void;
  setProgress(cur: number, total: number, label?: string): void;
  addScore(points: number): void;
  getScore(): number;
  getTimeLeft(): number;
  spawnBurst(pos: THREE.Vector3, color?: number, count?: number): void;
  showBanner(text: string, color?: string): void;
  onTick(cb: (dt: number, elapsed: number) => void): void;
  onAction(cb: () => void): void;
  showWin(summary: string, badgeTitle?: string): void;
  showFail(reason: string): void;
  start(): void;
  destroy(): void;
}

function esc(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function safeHexColor(hex: string, fallback = '#38bdf8'): string {
  return /^#[0-9a-fA-F]{3,8}$/.test(hex) ? hex : fallback;
}

function getSkyPalette(time: TimeOfDay) {
  if (time === 'day') {
    return {
      sky: '#4ea8ff',
      fog: 0xb8e3ff,
      fogDensity: 0.0085,
      amb: 0xe6f4ff,
      groundAmb: 0x7ab882,
      ambInt: 1.25,
      sun: 0xfff9e6,
      sunInt: 2.35,
      exposure: 1.12,
    };
  }
  if (time === 'night') {
    return {
      sky: '#070b1a',
      fog: 0x0b1630,
      fogDensity: 0.014,
      amb: 0x475569,
      groundAmb: 0x0f172a,
      ambInt: 1.05,
      sun: 0x93c5fd,
      sunInt: 1.35,
      exposure: 1.04,
    };
  }
  return {
    sky: '#1e1b4b',
    fog: 0x3b2458,
    fogDensity: 0.014,
    amb: 0xc084fc,
    groundAmb: 0x0f172a,
    ambInt: 1.05,
    sun: 0xffb570,
    sunInt: 1.75,
    exposure: 1.06,
  };
}

function getDayFloorColor(baseColor: number | undefined): number {
  if (baseColor === undefined) return 0xd4e6f0;
  const c = new THREE.Color(baseColor);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(hsl.s, 0.42), Math.max(hsl.l, 0.68));
  return c.getHex();
}

export function createJobWorldKit(ctx: MiniGameContext, config: JobWorldConfig): JobWorldKit {
  const accent = safeHexColor(config.accentColor);
  const halfW = config.arenaHalfW ?? 18;
  const halfD = config.arenaHalfD ?? 14;
  const moveSpeed = config.playerSpeed ?? 10.5;
  const timed = config.durationSec > 0;

  const timeOfDay = ctx.state.getState().timeOfDay;
  const isDay = timeOfDay === 'day';
  const pal = getSkyPalette(timeOfDay);

  const root = document.createElement('div');
  root.className = 'jg-root';
  root.style.setProperty('--jg-accent', accent);

  const styleEl = document.createElement('style');
  styleEl.textContent = `
    .jg-root { position: relative; width: 100%; height: 100%; overflow: hidden; font-family: system-ui, -apple-system, sans-serif; color: #f8fafc; user-select: none; background: ${pal.sky}; }
    .jg-canvas-wrap { position: absolute; inset: 0; }
    .jg-hud { position: absolute; top: 10px; left: 12px; right: 12px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; pointer-events: none; z-index: 4; }
    .jg-pill { background: rgba(10, 16, 34, 0.72); backdrop-filter: blur(10px); border: 1px solid rgba(148,163,184,0.28); border-radius: 12px; padding: 6px 12px; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; gap: 8px; box-shadow: 0 6px 20px rgba(0,0,0,0.35); }
    .jg-obj { color: #e2e8f0; max-width: 440px; }
    .jg-banner { position: absolute; top: 58px; left: 50%; transform: translateX(-50%); background: rgba(15,23,42,0.88); border: 1px solid var(--jg-accent); border-radius: 999px; padding: 6px 18px; font-weight: 700; font-size: 13px; z-index: 5; pointer-events: none; opacity: 0; transition: opacity 0.2s ease; }
    .jg-banner.is-visible { opacity: 1; }
    .jg-controls { position: absolute; bottom: 10px; left: 12px; right: 12px; display: flex; justify-content: space-between; align-items: flex-end; pointer-events: none; z-index: 4; }
    .jg-hint { background: rgba(10,16,34,0.68); backdrop-filter: blur(8px); border: 1px solid rgba(148,163,184,0.2); border-radius: 999px; padding: 5px 12px; font-size: 12px; color: #cbd5e1; }
    .jg-action-btn { pointer-events: auto; background: linear-gradient(135deg, var(--jg-accent), #6366f1); color: #fff; border: none; border-radius: 12px; padding: 10px 16px; font-weight: 700; font-size: 13px; cursor: pointer; box-shadow: 0 8px 22px rgba(0,0,0,0.4); }
    .jg-action-btn:active { transform: scale(0.96); }
    .jg-overlay { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; background: rgba(5, 10, 24, 0.78); backdrop-filter: blur(12px); z-index: 8; padding: 18px; }
    .jg-overlay.is-hidden { display: none; }
    .jg-card { max-width: 440px; width: 100%; background: rgba(15, 23, 42, 0.9); border: 1px solid rgba(148,163,184,0.28); border-radius: 18px; padding: 22px; text-align: center; box-shadow: 0 20px 50px rgba(0,0,0,0.55); }
    .jg-card h3 { margin: 0 0 6px; font-size: 20px; color: #fff; }
    .jg-card p { margin: 0 0 14px; font-size: 13px; line-height: 1.5; color: #cbd5e1; }
    .jg-card-actions { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }
    .jg-btn { border: none; border-radius: 10px; padding: 10px 18px; font-weight: 700; font-size: 13px; cursor: pointer; }
    .jg-btn-primary { background: linear-gradient(135deg, var(--jg-accent), #6366f1); color: #fff; }
    .jg-btn-ghost { background: rgba(255,255,255,0.09); color: #e2e8f0; border: 1px solid rgba(255,255,255,0.16); }
  `;
  root.appendChild(styleEl);

  const canvasWrap = document.createElement('div');
  canvasWrap.className = 'jg-canvas-wrap';
  root.appendChild(canvasWrap);

  const hud = document.createElement('div');
  hud.className = 'jg-hud';
  hud.innerHTML = `
    <div class="jg-pill jg-obj" data-obj></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <div class="jg-pill" data-prog>0 / 1</div>
      <div class="jg-pill" data-score>Score: 0</div>
      <div class="jg-pill" data-timer>${timed ? `${config.durationSec}s` : 'Free'}</div>
    </div>
  `;
  root.appendChild(hud);

  const bannerEl = document.createElement('div');
  bannerEl.className = 'jg-banner';
  root.appendChild(bannerEl);

  const controlsBar = document.createElement('div');
  controlsBar.className = 'jg-controls';
  controlsBar.innerHTML = `
    <div class="jg-hint">WASD / Arrows Move · Space Jump · E / Click ${esc(config.actionLabel ?? 'Interact')}</div>
    <button type="button" class="jg-action-btn" data-act>${esc(config.actionLabel ?? 'Interact [E]')}</button>
  `;
  root.appendChild(controlsBar);

  const overlay = document.createElement('div');
  overlay.className = 'jg-overlay';
  root.appendChild(overlay);

  const objEl = hud.querySelector<HTMLElement>('[data-obj]')!;
  const progEl = hud.querySelector<HTMLElement>('[data-prog]')!;
  const scoreEl = hud.querySelector<HTMLElement>('[data-score]')!;
  const timerEl = hud.querySelector<HTMLElement>('[data-timer]')!;
  const actionBtn = controlsBar.querySelector<HTMLButtonElement>('[data-act]')!;

  ctx.container.innerHTML = '';
  ctx.container.appendChild(root);

  // Three.js Setup
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(pal.sky);
  scene.fog = new THREE.FogExp2(pal.fog, pal.fogDensity);

  const camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.3, 180);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = pal.exposure;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  canvasWrap.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(pal.amb, pal.groundAmb, pal.ambInt));
  const sun = new THREE.DirectionalLight(pal.sun, pal.sunInt);
  sun.position.set(18, 28, 16);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -28;
  sun.shadow.camera.right = 28;
  sun.shadow.camera.top = 28;
  sun.shadow.camera.bottom = -28;
  scene.add(sun);

  // Floating deck platform
  const floorGeo = new THREE.BoxGeometry(halfW * 2, 1.2, halfD * 2);
  const floorMat = new THREE.MeshStandardMaterial({
    color: isDay ? getDayFloorColor(config.floorColor) : (config.floorColor ?? 0x162238),
    roughness: isDay ? 0.8 : 0.72,
    metalness: isDay ? 0.08 : 0.2,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.y = -0.6;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  const grid = new THREE.GridHelper(
    Math.max(halfW, halfD) * 2,
    Math.round(Math.max(halfW, halfD)),
    isDay ? (config.gridColor ?? 0x0284c7) : (config.gridColor ?? 0x38bdf8),
    isDay ? 0x7c97b0 : 0x1e293b,
  );
  grid.position.y = 0.02;
  scene.add(grid);

  const walls: Array<{ x: number; z: number; hw: number; hd: number }> = [];
  function addWall(spec: WallSpec): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(spec.w, spec.h, spec.d),
      new THREE.MeshStandardMaterial({
        color: spec.color ?? (isDay ? 0x94a3b8 : 0x334155),
        roughness: 0.55,
        metalness: isDay ? 0.15 : 0.3,
      }),
    );
    mesh.position.set(spec.x, spec.h / 2, spec.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    walls.push({ x: spec.x, z: spec.z, hw: spec.w / 2, hd: spec.d / 2 });
    return mesh;
  }
  for (const w of config.walls ?? []) addWall(w);

  // Player / Vehicle Group
  const playerGroup = new THREE.Group();
  scene.add(playerGroup);
  const vehicleMeshGroup = new THREE.Group();
  playerGroup.add(vehicleMeshGroup);
  const carryAnchor = new THREE.Group();
  carryAnchor.position.set(0, 2.25, 0);
  playerGroup.add(carryAnchor);

  const playerPos = new THREE.Vector3(0, 0, Math.min(6, halfD - 2.5));
  let playerYaw = Math.PI;
  let playerVelY = 0;
  let grounded = true;
  let currentMode: JobVehicleMode = config.vehicleMode ?? 'walk';
  let currentCarry: THREE.Object3D | null = null;

  function rebuildAvatar(mode: JobVehicleMode): void {
    currentMode = mode;
    while (vehicleMeshGroup.children.length > 0) {
      const child = vehicleMeshGroup.children[0];
      vehicleMeshGroup.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    }

    const accentHex = new THREE.Color(accent).getHex();
    const bodyMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.35, metalness: 0.4 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.6 });
    const visorMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 0.8 });

    if (mode === 'van') {
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.15, 2.9), bodyMat);
      chassis.position.y = 0.78;
      chassis.castShadow = true;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 0.9), visorMat);
      cab.position.set(0, 1.45, -0.5);
      for (const wx of [-0.82, 0.82]) {
        for (const wz of [-0.9, 0.9]) {
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12), darkMat);
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(wx, 0.32, wz);
          vehicleMeshGroup.add(wheel);
        }
      }
      vehicleMeshGroup.add(chassis, cab);
      carryAnchor.position.set(0, 2.1, 0.4);
    } else if (mode === 'scooter') {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.25, 1.55), bodyMat);
      deck.position.y = 0.38;
      const rider = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.65, 6, 10), darkMat);
      rider.position.set(0, 1.1, 0.1);
      const helm = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 12), visorMat);
      helm.position.set(0, 1.72, 0.05);
      vehicleMeshGroup.add(deck, rider, helm);
      carryAnchor.position.set(0, 2.25, 0.1);
    } else {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.16, 16), darkMat);
      disc.position.y = 0.12;
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.68, 6, 12), bodyMat);
      torso.position.y = 0.88;
      torso.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), visorMat);
      head.position.y = 1.58;
      vehicleMeshGroup.add(disc, torso, head);
      carryAnchor.position.set(0, 2.2, 0);
    }
  }
  rebuildAvatar(currentMode);

  // Burst particles
  const burstGeo = new THREE.SphereGeometry(0.16, 6, 6);
  const bursts: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3; life: number }> = [];
  function spawnBurst(pos: THREE.Vector3, color = 0x38bdf8, count = 14): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const m = new THREE.Mesh(burstGeo, mat);
      m.position.copy(pos);
      scene.add(m);
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 2.5 + Math.random() * 4.5;
      bursts.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(a) * spd, 3 + Math.random() * 4, Math.sin(a) * spd),
        life: 0.65,
      });
    }
  }

  let tickCb: ((dt: number, elapsed: number) => void) | null = null;
  let actionCb: (() => void) | null = null;
  let score = 0;
  let timeLeft = config.durationSec;
  let elapsed = 0;
  let state: 'title' | 'playing' | 'ended' = 'title';
  let rafId: number | null = null;
  let bannerTimer: number | null = null;
  let lastMs = performance.now();
  const keys = new Set<string>();

  function showTitleOverlay(): void {
    state = 'title';
    overlay.classList.remove('is-hidden');
    overlay.innerHTML = `
      <div class="jg-card">
        <h3>${esc(config.title)}</h3>
        <p style="color:#94a3b8;margin-bottom:8px;">${esc(config.subtitle)}</p>
        <p>${esc(config.howToPlay)}</p>
        <div class="jg-card-actions">
          <button type="button" class="jg-btn jg-btn-primary" data-start>Start Shift</button>
          <button type="button" class="jg-btn jg-btn-ghost" data-exit>Back to World</button>
        </div>
      </div>
    `;
    overlay.querySelector('[data-start]')?.addEventListener('click', () => {
      ctx.sound.unlock();
      ctx.sound.playClick();
      state = 'playing';
      overlay.classList.add('is-hidden');
      lastMs = performance.now();
    });
    overlay.querySelector('[data-exit]')?.addEventListener('click', () => {
      ctx.sound.playClick();
      ctx.onExit();
    });
  }

  function showEndOverlay(won: boolean, headline: string, detail: string): void {
    if (state === 'ended') return;
    state = 'ended';
    overlay.classList.remove('is-hidden');
    overlay.innerHTML = `
      <div class="jg-card">
        <h3>${won ? '✅ ' : '⏱️ '}${esc(headline)}</h3>
        <p>${esc(detail)}</p>
        <p style="font-weight:700;color:#fbbf24;">Score: ${Math.round(score)}</p>
        <div class="jg-card-actions">
          <button type="button" class="jg-btn jg-btn-primary" data-exit>Back to World</button>
        </div>
      </div>
    `;
    overlay.querySelector('[data-exit]')?.addEventListener('click', () => {
      ctx.sound.playClick();
      ctx.onExit();
    });
  }

  function resize(): void {
    const w = Math.max(320, canvasWrap.clientWidth || 640);
    const h = Math.max(240, canvasWrap.clientHeight || 420);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  ro?.observe(canvasWrap);
  resize();

  function triggerAction(): void {
    if (state !== 'playing') return;
    actionCb?.();
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (state !== 'playing') return;
    keys.add(e.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === 'Space' && grounded) {
      playerVelY = 9.2;
      grounded = false;
      ctx.sound.playJump();
    }
    if (e.code === 'KeyE' && !e.repeat) {
      triggerAction();
    }
  }
  function onKeyUp(e: KeyboardEvent): void {
    keys.delete(e.code);
  }
  function onCanvasClick(): void {
    triggerAction();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  renderer.domElement.addEventListener('click', onCanvasClick);
  actionBtn.addEventListener('click', triggerAction);

  function resolveBoundsAndWalls(): void {
    const margin = currentMode === 'van' ? 1.45 : 0.75;
    playerPos.x = Math.max(-halfW + margin, Math.min(halfW - margin, playerPos.x));
    playerPos.z = Math.max(-halfD + margin, Math.min(halfD - margin, playerPos.z));
    for (const w of walls) {
      const dx = playerPos.x - w.x;
      const dz = playerPos.z - w.z;
      const ox = w.hw + margin - Math.abs(dx);
      const oz = w.hd + margin - Math.abs(dz);
      if (ox > 0 && oz > 0) {
        if (ox < oz) playerPos.x += dx >= 0 ? ox : -ox;
        else playerPos.z += dz >= 0 ? oz : -oz;
      }
    }
  }

  function loop(now: number): void {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastMs) / 1000));
    lastMs = now;

    if (state === 'playing') {
      elapsed += dt;
      if (timed) {
        timeLeft = Math.max(0, timeLeft - dt);
        timerEl.textContent = `${Math.ceil(timeLeft)}s`;
        if (timeLeft <= 0) {
          ctx.sound.playError();
          ctx.onComplete({
            buildingId: ctx.building.id,
            score,
            maxScore: 1000,
            won: false,
          });
          showEndOverlay(false, 'Shift Time Up', 'Close the modal or try again from the Promenade.');
        }
      }

      let mx = 0;
      let mz = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) mz -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) mz += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
      if (mx !== 0 || mz !== 0) {
        const len = Math.hypot(mx, mz);
        const speedMult = currentMode === 'van' ? 1.35 : currentMode === 'scooter' ? 1.25 : 1.0;
        playerPos.x += (mx / len) * moveSpeed * speedMult * dt;
        playerPos.z += (mz / len) * moveSpeed * speedMult * dt;
        playerYaw = Math.atan2(mx, mz);
      }

      if (!grounded) {
        playerVelY -= 24 * dt;
        playerPos.y += playerVelY * dt;
        if (playerPos.y <= 0) {
          playerPos.y = 0;
          playerVelY = 0;
          grounded = true;
        }
      }

      resolveBoundsAndWalls();
      tickCb?.(dt, elapsed);
    }

    // Update bursts
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.life -= dt;
      b.vel.y -= 14 * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      (b.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, b.life / 0.65);
      if (b.life <= 0) {
        scene.remove(b.mesh);
        (b.mesh.material as THREE.Material).dispose();
        bursts.splice(i, 1);
      }
    }

    playerGroup.position.copy(playerPos);
    playerGroup.rotation.y = playerYaw;
    camera.position.set(playerPos.x * 0.55, 16.5, playerPos.z * 0.55 + 17.5);
    camera.lookAt(playerPos.x * 0.45, 0.8, playerPos.z * 0.45);
    renderer.render(scene, camera);

    rafId = window.requestAnimationFrame(loop);
  }

  return {
    scene,
    camera,
    playerGroup,
    playerPos,
    getPlayerYaw: () => playerYaw,
    setVehicleMode: rebuildAvatar,
    setCarryMesh(mesh) {
      if (currentCarry) {
        carryAnchor.remove(currentCarry);
      }
      currentCarry = mesh;
      if (mesh) carryAnchor.add(mesh);
    },
    addWall,
    setObjective(text) {
      objEl.textContent = text;
    },
    setProgress(cur, total, label) {
      progEl.textContent = label ? `${label}: ${cur}/${total}` : `${cur} / ${total}`;
    },
    addScore(points) {
      score = Math.max(0, score + Math.round(points));
      scoreEl.textContent = `Score: ${score}`;
    },
    getScore: () => score,
    getTimeLeft: () => timeLeft,
    spawnBurst,
    showBanner(text, color) {
      bannerEl.textContent = text;
      if (color) bannerEl.style.borderColor = safeHexColor(color, accent);
      bannerEl.classList.add('is-visible');
      if (bannerTimer !== null) window.clearTimeout(bannerTimer);
      bannerTimer = window.setTimeout(() => bannerEl.classList.remove('is-visible'), 2000);
    },
    onTick(cb) {
      tickCb = cb;
    },
    onAction(cb) {
      actionCb = cb;
    },
    showWin(summary, badgeTitle) {
      if (state !== 'playing') return;
      ctx.sound.playVictory();
      showEndOverlay(true, badgeTitle ?? config.badgeTitle, summary);
      ctx.onComplete({
        buildingId: ctx.building.id,
        score: Math.max(100, score + Math.round(timeLeft * 10)),
        maxScore: 1500,
        won: true,
        badgeTitle: badgeTitle ?? config.badgeTitle,
        summary,
      });
    },
    showFail(reason) {
      if (state !== 'playing') return;
      ctx.sound.playError();
      showEndOverlay(false, 'Shift Incomplete', reason);
      ctx.onComplete({
        buildingId: ctx.building.id,
        score,
        maxScore: 1500,
        won: false,
      });
    },
    start() {
      showTitleOverlay();
      lastMs = performance.now();
      rafId = window.requestAnimationFrame(loop);
    },
    destroy() {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (bannerTimer !== null) window.clearTimeout(bannerTimer);
      ro?.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      renderer.domElement.removeEventListener('click', onCanvasClick);
      actionBtn.removeEventListener('click', triggerAction);
      burstGeo.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      root.remove();
    },
  };
}
