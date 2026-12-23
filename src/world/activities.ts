import * as THREE from 'three';
import {
  WORLD_ZONE_LAYOUT,
  type ActivityZoneId,
  type CollisionObstacle,
  type NearbyActivityPrompt,
  type SoundAPI,
  type WorldActivityEvent,
} from '../types/world';
import { createRadialGlowTexture, disposeObject3D } from './materials';

export interface ActivityUpdateResult {
  launchVelocityY?: number;
  grantBoostJump?: boolean;
}

export interface WorldActivitiesController {
  group: THREE.Group;
  update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerVel: THREE.Vector3,
    playerIsDashing: boolean,
  ): ActivityUpdateResult;
  triggerPrimaryAction(playerPos: THREE.Vector3): boolean;
  handleClickObject(object: THREE.Object3D): boolean;
  getRaycastTargets(): THREE.Object3D[];
  getCollisionObstacles(): CollisionObstacle[];
  getNearestPrompt(playerPos: THREE.Vector3, maxDist?: number): NearbyActivityPrompt | null;
  getZonePosition(zone: 'bowling' | 'soccer' | 'tower' | 'chimes'): THREE.Vector3;
  dispose(): void;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  spin: boolean;
}

interface RippleRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
  riseSpeed: number;
}

interface FallingDebris {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface BowlingPin {
  group: THREE.Group;
  homePos: THREE.Vector3;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  tiltAxis: THREE.Vector3;
  tiltAngle: number;
  tiltVel: number;
  spinY: number;
  spinAngle: number;
  knocked: boolean;
  settled: boolean;
  bodyMat: THREE.MeshStandardMaterial;
}

interface TowerBlockEntry {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  w: number;
  d: number;
  y: number;
}

interface SkyRing {
  group: THREE.Group;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  halo: THREE.Mesh;
  pos: THREE.Vector3;
  baseY: number;
  bobOffset: number;
  cooldown: number;
  outerMat: THREE.MeshStandardMaterial;
  innerMat: THREE.MeshStandardMaterial;
  haloMat: THREE.MeshBasicMaterial;
}

interface GeyserPad {
  group: THREE.Group;
  pos: THREE.Vector3;
  chevrons: THREE.Mesh[];
  coreMat: THREE.MeshBasicMaterial;
  cooldown: number;
}

interface ChimeStone {
  group: THREE.Group;
  pad: THREE.Mesh;
  rim: THREE.Mesh;
  orb: THREE.Mesh;
  pos: THREE.Vector3;
  baseColor: number;
  padMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
  orbMat: THREE.MeshBasicMaterial;
  offsetY: number;
  velY: number;
  glowBoost: number;
  playerInside: boolean;
  cooldown: number;
}

interface DynamicSign {
  sprite: THREE.Sprite;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
  texture: THREE.CanvasTexture;
  accentHex: string;
  update: (title: string, subtitle: string) => void;
}

const BOWLING_LANE_HALF_W = 2.45;
const BOWLING_BALL_RADIUS = 0.56;
const BOWLING_PIN_RADIUS = 0.25;
const BOWLING_BACKSTOP_X = -36.2;

const SOCCER_BALL_RADIUS = 1.02;
const SOCCER_GOAL_HALF_W = 2.7;
const SOCCER_GOAL_HEIGHT = 3.25;

const TOWER_BASE_SIZE = 3.2;
const TOWER_BLOCK_HEIGHT = 0.56;
const TOWER_PERFECT_EPS = 0.26;
const TOWER_MAX_BLOCKS = 32;

const CHIME_PALETTE = [
  0xff6b9d,
  0xffb347,
  0xffe066,
  0x34d399,
  0x38bdf8,
  0xa78bfa,
  0xf472b6,
];

const TOWER_PALETTE = [
  0x38bdf8,
  0x22d3ee,
  0x34d399,
  0xa78bfa,
  0xe879f9,
  0xffd166,
  0xfb7185,
];

const CONFETTI_COLORS = [0xffd166, 0x34d399, 0x38bdf8, 0xa78bfa, 0xf472b6, 0xffffff];

function createDynamicSign(
  title: string,
  subtitle: string,
  accentHex: string,
  scaleW = 6.2,
  scaleH = 1.55,
): DynamicSign {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  let lastTitle = '';
  let lastSub = '';

  const draw = (nextTitle: string, nextSub: string): void => {
    if (!ctx || (nextTitle === lastTitle && nextSub === lastSub)) return;
    lastTitle = nextTitle;
    lastSub = nextSub;

    ctx.clearRect(0, 0, 512, 128);
    const x = 14;
    const y = 16;
    const w = 484;
    const h = 96;
    const r = 48;

    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();

    ctx.fillStyle = 'rgba(8, 17, 34, 0.84)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = accentHex;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 34px "Segoe UI", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(nextTitle, 256, 50, 420);

    ctx.fillStyle = accentHex;
    ctx.font = '600 22px "Segoe UI", system-ui, -apple-system, sans-serif';
    ctx.fillText(nextSub, 256, 86, 420);

    texture.needsUpdate = true;
  };

  draw(title, subtitle);

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
    }),
  );
  sprite.scale.set(scaleW, scaleH, 1);

  return { sprite, canvas, ctx, texture, accentHex, update: draw };
}

function createBowlingLaneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Sleek glossy lane wood/synth blend
    const grad = ctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, '#0f253d');
    grad.addColorStop(0.5, '#193556');
    grad.addColorStop(1, '#122943');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 128);

    // Subtle lengthwise neon grain lines
    for (let i = 0; i < 16; i++) {
      const y = (i / 16) * 128;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(56, 189, 248, 0.08)' : 'rgba(255, 255, 255, 0.03)';
      ctx.fillRect(0, y, 512, 4);
    }

    // Guiding chevrons pointing toward pins (-X = left side in U texture)
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.55)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 5; i++) {
      const cx = 120 + i * 70;
      ctx.beginPath();
      ctx.moveTo(cx + 14, 42);
      ctx.lineTo(cx - 10, 64);
      ctx.lineTo(cx + 14, 86);
      ctx.stroke();
    }

    // Center diamond lane marker
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(360, 64, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoccerPitchTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Stylized mowed emerald-teal turf bands
    const stripes = 8;
    const stripeH = 512 / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#0d4a46' : '#115d55';
      ctx.fillRect(0, i * stripeH, 512, stripeH);
    }

    // Glowing field border & markings
    ctx.strokeStyle = 'rgba(165, 243, 252, 0.75)';
    ctx.lineWidth = 6;
    ctx.strokeRect(20, 20, 472, 472);

    // Midfield line
    ctx.beginPath();
    ctx.moveTo(20, 256);
    ctx.lineTo(492, 256);
    ctx.stroke();

    // Center circle
    ctx.beginPath();
    ctx.arc(256, 256, 66, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(256, 256, 9, 0, Math.PI * 2);
    ctx.fill();

    // Penalty boxes (top = north goal, bottom = south goal)
    ctx.strokeRect(142, 20, 228, 86);
    ctx.strokeRect(142, 406, 228, 86);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function tagInteractive(obj: THREE.Object3D, zone: ActivityZoneId): void {
  obj.traverse((child) => {
    child.userData.activityZone = zone;
  });
}

export function createWorldActivities(
  scene: THREE.Scene,
  sound: SoundAPI,
  onEvent: (ev: WorldActivityEvent) => void,
): WorldActivitiesController {
  const root = new THREE.Group();
  root.name = 'world-activities';
  scene.add(root);

  const raycastTargets: THREE.Object3D[] = [];
  const collisionObstacles: CollisionObstacle[] = [];
  const glowTex = createRadialGlowTexture(
    'rgba(255,255,255,1)',
    'rgba(125,211,252,0.55)',
    'rgba(0,0,0,0)',
    128,
  );

  // Shared lightweight particle / ripple / debris pools
  const confettiGeo = new THREE.BoxGeometry(0.24, 0.08, 0.24);
  const sparkGeo = new THREE.OctahedronGeometry(0.16, 0);
  const rippleGeo = new THREE.TorusGeometry(1, 0.07, 8, 32);

  const particles: BurstParticle[] = [];
  const ripples: RippleRing[] = [];
  const debrisList: FallingDebris[] = [];

  const spawnBurst = (
    origin: THREE.Vector3,
    count: number,
    opts?: {
      colors?: number[];
      speed?: number;
      upBoost?: number;
      gravity?: number;
      confetti?: boolean;
      maxLife?: number;
    },
  ): void => {
    const colors = opts?.colors ?? CONFETTI_COLORS;
    const baseSpeed = opts?.speed ?? 7;
    const upBoost = opts?.upBoost ?? 8;
    const gravity = opts?.gravity ?? 14;
    const maxLife = opts?.maxLife ?? 1.45;
    const geo = opts?.confetti ? confettiGeo : sparkGeo;

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      const angle = Math.random() * Math.PI * 2;
      const spd = baseSpeed * (0.45 + Math.random() * 0.85);
      root.add(mesh);
      particles.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(angle) * spd,
          upBoost * (0.45 + Math.random() * 0.8),
          Math.sin(angle) * spd,
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 11,
          (Math.random() - 0.5) * 11,
          (Math.random() - 0.5) * 11,
        ),
        life: 0,
        maxLife: maxLife * (0.75 + Math.random() * 0.45),
        gravity,
        spin: Boolean(opts?.confetti),
      });
    }
  };

  const spawnRipple = (
    origin: THREE.Vector3,
    colorHex: number,
    maxScale = 3.2,
    riseSpeed = 0.25,
    maxLife = 0.72,
  ): void => {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(rippleGeo, mat);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.copy(origin);
    mesh.scale.setScalar(0.5);
    root.add(mesh);
    ripples.push({ mesh, life: 0, maxLife, maxScale, riseSpeed });
  };

  // Helper to safely invoke V2 audio hooks while keeping graceful resilience
  const sfxPinCrash = () => sound.playPinCrash?.();
  const sfxStrike = () => sound.playStrike?.();
  const sfxGoal = () => sound.playGoal?.();
  const sfxKick = () => sound.playKick?.();
  const sfxChime = (n: number) => sound.playChime?.(n);
  const sfxLaunch = () => sound.playLaunch?.();
  const sfxStackPlace = (c: number) => sound.playStackPlace?.(c);

  // =========================================================================
  // 1. ANTIGRAVITY CRYSTAL BOWLING ALLEY (West Lawn: (-26, 0, 0))
  // =========================================================================
  const bowlingCfg = WORLD_ZONE_LAYOUT.bowling;
  const bowlingGroup = new THREE.Group();
  bowlingGroup.name = 'activity-bowling';
  root.add(bowlingGroup);

  const laneLen = 19.6;
  const laneTex = createBowlingLaneTexture();
  const laneDeck = new THREE.Mesh(
    new THREE.BoxGeometry(laneLen, 0.22, BOWLING_LANE_HALF_W * 2),
    new THREE.MeshStandardMaterial({
      map: laneTex,
      roughness: 0.24,
      metalness: 0.45,
    }),
  );
  laneDeck.position.set(-27.0, 0.11, 0);
  laneDeck.receiveShadow = true;
  bowlingGroup.add(laneDeck);

  // Side gutter energy rails
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, laneLen + 0.4, 8),
      railMat,
    );
    rail.rotation.z = Math.PI / 2;
    rail.position.set(-27.0, 0.34, side * (BOWLING_LANE_HALF_W + 0.12));
    bowlingGroup.add(rail);

    const gutter = new THREE.Mesh(
      new THREE.BoxGeometry(laneLen, 0.12, 0.36),
      new THREE.MeshStandardMaterial({ color: 0x0b1629, roughness: 0.6 }),
    );
    gutter.position.set(-27.0, 0.08, side * (BOWLING_LANE_HALF_W - 0.1));
    bowlingGroup.add(gutter);
  }

  // Foul line & tee ring
  const foulStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.05, BOWLING_LANE_HALF_W * 2 - 0.2),
    new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xf43f5e,
      emissiveIntensity: 1.2,
    }),
  );
  foulStrip.position.set(-20.9, 0.23, 0);
  bowlingGroup.add(foulStrip);

  const teePad = new THREE.Mesh(
    new THREE.TorusGeometry(0.92, 0.06, 8, 32),
    new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.35,
    }),
  );
  teePad.rotation.x = Math.PI / 2;
  teePad.position.set(bowlingCfg.tee.x, 0.24, bowlingCfg.tee.z);
  bowlingGroup.add(teePad);

  // Backstop neon arch & backboard behind pins
  const backArchMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.72,
    roughness: 0.28,
  });
  const backstopFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 3.8, BOWLING_LANE_HALF_W * 2 + 0.8),
    backArchMat,
  );
  backstopFrame.position.set(-36.75, 1.9, 0);
  backstopFrame.castShadow = true;
  bowlingGroup.add(backstopFrame);

  const backGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.3,
  });
  const backGlowBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.22, BOWLING_LANE_HALF_W * 2 + 0.9),
    backGlowMat,
  );
  backGlowBar.position.set(-36.5, 3.85, 0);
  bowlingGroup.add(backGlowBar);

  // Bowling floating sign
  const bowlingSign = createDynamicSign(
    'CRYSTAL BOWLING',
    'Walk up & [F] / Click to Roll!',
    '#38bdf8',
    6.4,
    1.6,
  );
  bowlingSign.sprite.position.set(-29.5, 5.4, 0);
  bowlingGroup.add(bowlingSign.sprite);

  // Bowling orb on tee
  const bowlingBallGeo = new THREE.SphereGeometry(BOWLING_BALL_RADIUS, 24, 24);
  const bowlingBallMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.85,
    metalness: 0.55,
    roughness: 0.14,
  });
  const bowlingBall = new THREE.Mesh(bowlingBallGeo, bowlingBallMat);
  bowlingBall.castShadow = true;
  const ballHome = new THREE.Vector3(bowlingCfg.tee.x, 0.22 + BOWLING_BALL_RADIUS, bowlingCfg.tee.z);
  bowlingBall.position.copy(ballHome);
  bowlingGroup.add(bowlingBall);

  const ballBand = new THREE.Mesh(
    new THREE.TorusGeometry(BOWLING_BALL_RADIUS + 0.03, 0.045, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xffd166 }),
  );
  bowlingBall.add(ballBand);

  // 10 crystal bowling pins arranged in a triangle facing +X
  const pinBodyGeo = new THREE.CylinderGeometry(0.11, 0.23, 0.95, 8);
  const pinCapGeo = new THREE.OctahedronGeometry(0.15, 0);
  const pinRingGeo = new THREE.TorusGeometry(0.165, 0.03, 6, 16);
  const pinRingMat = new THREE.MeshBasicMaterial({ color: 0xf472b6 });

  const pins: BowlingPin[] = [];
  const headPinX = -31.6;
  const rowDx = -0.94;
  const colDz = 0.94;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col <= row; col++) {
      const px = headPinX + row * rowDx;
      const pz = (col - row * 0.5) * colDz;

      const pinGroup = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.45,
        roughness: 0.12,
        metalness: 0.2,
      });
      const body = new THREE.Mesh(pinBodyGeo, bodyMat);
      body.position.y = 0.48;
      body.castShadow = true;
      pinGroup.add(body);

      const band = new THREE.Mesh(pinRingGeo, pinRingMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.7;
      pinGroup.add(band);

      const cap = new THREE.Mesh(pinCapGeo, bodyMat);
      cap.position.y = 1.08;
      pinGroup.add(cap);

      const homePos = new THREE.Vector3(px, 0.22, pz);
      pinGroup.position.copy(homePos);
      bowlingGroup.add(pinGroup);

      pins.push({
        group: pinGroup,
        homePos,
        pos: homePos.clone(),
        vel: new THREE.Vector3(),
        tiltAxis: new THREE.Vector3(0, 0, 1),
        tiltAngle: 0,
        tiltVel: 0,
        spinY: 0,
        spinAngle: 0,
        knocked: false,
        settled: true,
        bodyMat,
      });
    }
  }

  let bowlingState: 'ready' | 'rolling' | 'settling' | 'resetting' = 'ready';
  const bowlingVel = new THREE.Vector3();
  let bowlingCurve = 0;
  let bowlingTimer = 0;
  let bowlingStrikes = 0;
  let bowlingLastKnocked = 0;
  let bowlingLastPinSoundMs = 0;
  let bowlingFlash = 0;

  const resetBowling = (): void => {
    bowlingState = 'ready';
    bowlingTimer = 0;
    bowlingVel.set(0, 0, 0);
    bowlingCurve = 0;
    bowlingBall.position.copy(ballHome);
    bowlingBall.rotation.set(0, 0, 0);
    bowlingBall.visible = true;
    for (const p of pins) {
      p.pos.copy(p.homePos);
      p.vel.set(0, 0, 0);
      p.tiltAngle = 0;
      p.tiltVel = 0;
      p.spinY = 0;
      p.spinAngle = 0;
      p.knocked = false;
      p.settled = true;
      p.group.position.copy(p.homePos);
      p.group.rotation.set(0, 0, 0);
      p.bodyMat.emissive.setHex(0x38bdf8);
      p.bodyMat.emissiveIntensity = 0.45;
    }
    bowlingSign.update(
      bowlingStrikes > 0 ? `CRYSTAL BOWLING · ${bowlingStrikes}★` : 'CRYSTAL BOWLING',
      'Walk up & [F] / Click to Roll!',
    );
  };

  const launchBowlingRoll = (playerPos?: THREE.Vector3): boolean => {
    if (bowlingState === 'rolling' || bowlingState === 'settling') return false;
    if (bowlingState === 'resetting') {
      resetBowling();
    }
    const aimOffsetZ = playerPos
      ? THREE.MathUtils.clamp(playerPos.z * 0.55, -1.25, 1.25)
      : 0;
    bowlingBall.position.set(ballHome.x, ballHome.y, aimOffsetZ);
    bowlingVel.set(-20.5, 0, -aimOffsetZ * 0.25);
    // Delightful gentle pocket hook
    bowlingCurve = aimOffsetZ > 0.12 ? -1.4 : aimOffsetZ < -0.12 ? 1.4 : 0.45;
    bowlingState = 'rolling';
    bowlingTimer = 0;
    bowlingLastKnocked = 0;
    bowlingSign.update('ROLLING...', 'Watch the crystal pins fly!');
    sfxKick();
    spawnRipple(new THREE.Vector3(ballHome.x, 0.26, aimOffsetZ), 0x38bdf8, 2.2, 0.2);
    return true;
  };

  const updateBowling = (dt: number, elapsed: number): void => {
    if (bowlingFlash > 0) {
      bowlingFlash = Math.max(0, bowlingFlash - dt * 1.8);
      backGlowMat.emissive.setHex(bowlingFlash > 0.2 ? 0xffd166 : 0x38bdf8);
      backGlowMat.emissiveIntensity = 1.3 + bowlingFlash * 2.2;
      railMat.emissiveIntensity = 1.35 + bowlingFlash * 1.4;
    }

    if (bowlingState === 'ready') {
      bowlingBall.position.y = ballHome.y + Math.sin(elapsed * 3.0) * 0.08;
      bowlingBall.rotation.z += dt * 0.9;
      bowlingBall.rotation.x += dt * 0.6;
      return;
    }

    bowlingTimer += dt;

    if (bowlingState === 'rolling') {
      // Subtle curve & forward glide
      bowlingVel.z += bowlingCurve * dt;
      bowlingCurve *= Math.exp(-0.9 * dt);
      bowlingBall.position.addScaledVector(bowlingVel, dt);
      bowlingBall.rotation.z -= (bowlingVel.x / BOWLING_BALL_RADIUS) * dt;
      bowlingBall.rotation.x += (bowlingVel.z / BOWLING_BALL_RADIUS) * dt;

      // Keep inside lane gutters gently
      const maxBallZ = BOWLING_LANE_HALF_W - BOWLING_BALL_RADIUS - 0.15;
      if (Math.abs(bowlingBall.position.z) > maxBallZ) {
        bowlingBall.position.z = Math.sign(bowlingBall.position.z) * maxBallZ;
        bowlingVel.z *= -0.25;
      }

      // Ball-to-pin collisions
      for (const p of pins) {
        const dx = p.pos.x - bowlingBall.position.x;
        const dz = p.pos.z - bowlingBall.position.z;
        const dist = Math.hypot(dx, dz);
        const minDist = BOWLING_BALL_RADIUS + BOWLING_PIN_RADIUS;
        if (dist < minDist && Math.abs(p.pos.y - bowlingBall.position.y) < 1.2) {
          const nx = dist > 0.001 ? dx / dist : -1;
          const nz = dist > 0.001 ? dz / dist : 0;
          const pushSpeed = Math.max(7, bowlingVel.length() * 0.62);
          p.vel.x += nx * pushSpeed + (Math.random() - 0.5) * 1.8;
          p.vel.z += nz * pushSpeed + (Math.random() - 0.5) * 2.4;
          p.vel.y = Math.max(p.vel.y, 3.2 + Math.random() * 2.6);
          p.tiltAxis.set(-nz, 0, nx).normalize();
          p.tiltVel += 9 + Math.random() * 5;
          p.spinY = (Math.random() - 0.5) * 9;
          p.knocked = true;
          p.settled = false;
          p.bodyMat.emissive.setHex(0xffd166);
          p.bodyMat.emissiveIntensity = 1.1;

          // Slight momentum drag on ball
          bowlingVel.x *= 0.94;
          spawnBurst(new THREE.Vector3(p.pos.x, 0.85, p.pos.z), 4, {
            colors: [0x7dd3fc, 0xffffff, 0xf472b6],
            speed: 4.5,
            upBoost: 4.5,
            maxLife: 0.55,
          });
          const now = performance.now();
          if (now - bowlingLastPinSoundMs > 75) {
            bowlingLastPinSoundMs = now;
            sfxPinCrash();
          }
        }
      }

      if (bowlingBall.position.x <= BOWLING_BACKSTOP_X || bowlingTimer > 2.4) {
        bowlingBall.position.x = Math.max(BOWLING_BACKSTOP_X, bowlingBall.position.x);
        bowlingVel.set(0, 0, 0);
        bowlingState = 'settling';
        bowlingTimer = 0;
      }
    }

    // Pin-to-pin cascade collisions & crystal tumble physics
    for (let i = 0; i < pins.length; i++) {
      const a = pins[i];
      if (!a.settled) {
        a.vel.y -= 16 * dt;
        a.pos.addScaledVector(a.vel, dt);
        a.vel.x *= Math.exp(-2.1 * dt);
        a.vel.z *= Math.exp(-2.1 * dt);

        if (a.pos.y <= 0.22) {
          a.pos.y = 0.22;
          if (a.vel.y < -1.5) a.vel.y *= -0.32;
          else a.vel.y = 0;
        }
        // Soft lane backstop & rail bounds
        if (a.pos.x < BOWLING_BACKSTOP_X + 0.1) {
          a.pos.x = BOWLING_BACKSTOP_X + 0.1;
          a.vel.x *= -0.35;
        }
        if (Math.abs(a.pos.z) > BOWLING_LANE_HALF_W + 0.4) {
          a.pos.z = Math.sign(a.pos.z) * (BOWLING_LANE_HALF_W + 0.4);
          a.vel.z *= -0.35;
        }

        if (a.knocked) {
          a.tiltAngle = Math.min(Math.PI * 0.49, a.tiltAngle + a.tiltVel * dt);
          a.tiltVel *= Math.exp(-2.4 * dt);
          a.spinAngle += a.spinY * dt;
          a.spinY *= Math.exp(-2.2 * dt);
          if (a.tiltAngle >= Math.PI * 0.46) {
            a.tiltAngle = Math.PI * 0.46;
            a.tiltVel = 0;
          }
        }

        a.group.position.copy(a.pos);
        a.group.setRotationFromAxisAngle(a.tiltAxis, a.tiltAngle);
        a.group.rotateY(a.spinAngle);

        if (a.vel.lengthSq() < 0.04 && Math.abs(a.pos.y - 0.22) < 0.05 && a.tiltVel < 0.1) {
          a.settled = true;
        }
      }

      // Cascade hit checks from moving knocked pins
      if (!a.knocked || a.vel.lengthSq() < 1.2) continue;
      for (let j = 0; j < pins.length; j++) {
        if (i === j) continue;
        const b = pins[j];
        if (b.knocked) continue;
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < BOWLING_PIN_RADIUS * 2.5) {
          const nx = dist > 0.001 ? dx / dist : -1;
          const nz = dist > 0.001 ? dz / dist : 0.3;
          b.vel.x += nx * (4.2 + Math.random() * 2.4);
          b.vel.z += nz * (4.2 + Math.random() * 2.4);
          b.vel.y = 2.4 + Math.random() * 1.8;
          b.tiltAxis.set(-nz, 0, nx).normalize();
          b.tiltVel = 8 + Math.random() * 4;
          b.spinY = (Math.random() - 0.5) * 7;
          b.knocked = true;
          b.settled = false;
          b.bodyMat.emissive.setHex(0xf472b6);
          b.bodyMat.emissiveIntensity = 0.95;

          const now = performance.now();
          if (now - bowlingLastPinSoundMs > 80) {
            bowlingLastPinSoundMs = now;
            sfxPinCrash();
          }
        }
      }
    }

    if (bowlingState === 'settling') {
      const knockedCount = pins.filter((p) => p.knocked).length;
      if (bowlingTimer > 1.35 || (knockedCount === 10 && bowlingTimer > 0.65)) {
        bowlingLastKnocked = knockedCount;
        bowlingState = 'resetting';
        bowlingTimer = 0;
        if (knockedCount === 10) {
          bowlingStrikes += 1;
          bowlingFlash = 1.0;
          sfxStrike();
          spawnBurst(new THREE.Vector3(-33, 1.8, 0), 48, {
            confetti: true,
            speed: 9.5,
            upBoost: 12,
            maxLife: 2.2,
          });
          spawnRipple(new THREE.Vector3(-33, 0.32, 0), 0xffd166, 7.2, 0.45, 0.95);
          bowlingSign.update(`STRIKE!! (10/10)`, `Total Strikes: ${bowlingStrikes} · Resetting...`);
          onEvent({
            zone: 'bowling',
            kind: 'strike',
            title: 'BOWLING STRIKE!',
            message: `10/10 crystal pins smashed! (${bowlingStrikes} total)`,
            score: bowlingStrikes,
            variant: 'gold',
          });
        } else if (knockedCount >= 7) {
          sfxStrike();
          spawnBurst(new THREE.Vector3(-33, 1.4, 0), 22, {
            confetti: true,
            speed: 7,
            upBoost: 9,
          });
          bowlingSign.update(`${knockedCount} / 10 PINS!`, 'So close to a Strike! Resetting...');
          onEvent({
            zone: 'bowling',
            kind: 'spare',
            title: `Awesome Roll: ${knockedCount}/10`,
            message: 'Almost cleared the whole deck!',
            score: knockedCount,
            variant: 'success',
          });
        } else {
          sound.playScore();
          bowlingSign.update(`${knockedCount} / 10 PINS`, 'Roll again in a moment...');
          onEvent({
            zone: 'bowling',
            kind: 'pin',
            title: `Knocked ${knockedCount} Pin${knockedCount === 1 ? '' : 's'}`,
            message: 'Try lining up slightly left or right for a strike!',
            score: knockedCount,
            variant: 'info',
          });
        }
      }
    } else if (bowlingState === 'resetting' && bowlingTimer >= 3.5) {
      resetBowling();
    }
  };

  tagInteractive(bowlingGroup, 'bowling');
  raycastTargets.push(bowlingGroup);

  // =========================================================================
  // 2. GRAVITY KICK-SPHERE SOCCER PITCH (East Lawn: (26, 0, 0))
  // =========================================================================
  const soccerCfg = WORLD_ZONE_LAYOUT.soccer;
  const soccerCenterX = soccerCfg.center.x;
  const soccerCenterZ = soccerCfg.center.z;
  const pitchW = soccerCfg.halfWidth * 2;
  const pitchL = soccerCfg.halfLength * 2;

  const soccerGroup = new THREE.Group();
  soccerGroup.name = 'activity-soccer';
  root.add(soccerGroup);

  const pitchTex = createSoccerPitchTexture();
  const pitchMesh = new THREE.Mesh(
    new THREE.BoxGeometry(pitchW + 0.8, 0.14, pitchL + 0.8),
    new THREE.MeshStandardMaterial({
      map: pitchTex,
      roughness: 0.72,
      metalness: 0.08,
    }),
  );
  pitchMesh.position.set(soccerCenterX, 0.07, soccerCenterZ);
  pitchMesh.receiveShadow = true;
  soccerGroup.add(pitchMesh);

  // Low glowing boundary light strips on East & West flanks (walkable right across)
  const boundaryMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.0,
  });
  for (const sx of [-1, 1]) {
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.16, pitchL + 0.4),
      boundaryMat,
    );
    strip.position.set(soccerCenterX + sx * soccerCfg.halfWidth, 0.14, soccerCenterZ);
    soccerGroup.add(strip);
  }

  // Two glowing Energy Goal Arches (North -Z = Cyan, South +Z = Gold)
  const goalPostGeo = new THREE.CylinderGeometry(0.18, 0.22, SOCCER_GOAL_HEIGHT, 10);
  const goalCrossGeo = new THREE.CylinderGeometry(0.16, 0.16, SOCCER_GOAL_HALF_W * 2 + 0.2, 10);
  const goalNetMats: THREE.MeshBasicMaterial[] = [];
  const goalRingMats: THREE.MeshStandardMaterial[] = [];

  for (const [idx, sz] of [-1, 1].entries()) {
    const gz = soccerCenterZ + sz * soccerCfg.halfLength;
    const goalColor = idx === 0 ? 0x38bdf8 : 0xfbbf24;
    const gMat = new THREE.MeshStandardMaterial({
      color: goalColor,
      emissive: goalColor,
      emissiveIntensity: 1.35,
      roughness: 0.2,
    });
    goalRingMats.push(gMat);

    for (const sx of [-1, 1]) {
      const px = soccerCenterX + sx * SOCCER_GOAL_HALF_W;
      const post = new THREE.Mesh(goalPostGeo, gMat);
      post.position.set(px, SOCCER_GOAL_HEIGHT * 0.5, gz);
      soccerGroup.add(post);
      // Tiny upright collider so players bump neatly around goalposts
      collisionObstacles.push({ x: px, z: gz, radius: 0.28 });
    }

    const crossbar = new THREE.Mesh(goalCrossGeo, gMat);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(soccerCenterX, SOCCER_GOAL_HEIGHT, gz);
    soccerGroup.add(crossbar);

    const netMat = new THREE.MeshBasicMaterial({
      color: goalColor,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    goalNetMats.push(netMat);
    const netPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(SOCCER_GOAL_HALF_W * 2, SOCCER_GOAL_HEIGHT),
      netMat,
    );
    netPlane.position.set(soccerCenterX, SOCCER_GOAL_HEIGHT * 0.5, gz + sz * 0.35);
    soccerGroup.add(netPlane);
  }

  // Giant buoyant glowing energy Kick-Sphere
  const soccerBallGroup = new THREE.Group();
  const soccerCoreMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x34d399,
    emissiveIntensity: 0.65,
    roughness: 0.16,
    metalness: 0.22,
  });
  const soccerBallMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(SOCCER_BALL_RADIUS, 1),
    soccerCoreMat,
  );
  soccerBallMesh.castShadow = true;
  soccerBallGroup.add(soccerBallMesh);

  const soccerCage = new THREE.Mesh(
    new THREE.IcosahedronGeometry(SOCCER_BALL_RADIUS + 0.04, 1),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, wireframe: true, transparent: true, opacity: 0.6 }),
  );
  soccerBallGroup.add(soccerCage);

  const soccerHome = new THREE.Vector3(soccerCenterX, SOCCER_BALL_RADIUS + 0.14, soccerCenterZ);
  soccerBallGroup.position.copy(soccerHome);
  soccerGroup.add(soccerBallGroup);

  const soccerShadow = new THREE.Mesh(
    new THREE.CircleGeometry(SOCCER_BALL_RADIUS * 1.05, 24),
    new THREE.MeshBasicMaterial({
      color: 0x042f2e,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );
  soccerShadow.rotation.x = -Math.PI / 2;
  soccerShadow.position.set(soccerCenterX, 0.16, soccerCenterZ);
  soccerGroup.add(soccerShadow);

  const soccerSign = createDynamicSign(
    'KICK-SPHERE PITCH',
    'Run/Dash into Ball or [F] to Kick!',
    '#34d399',
    6.4,
    1.6,
  );
  soccerSign.sprite.position.set(soccerCenterX, 5.2, soccerCenterZ);
  soccerGroup.add(soccerSign.sprite);

  const soccerPos = soccerHome.clone();
  const soccerVel = new THREE.Vector3();
  let soccerSpinY = 0;
  let soccerGoals = 0;
  let soccerResetTimer = 0;
  let soccerGoalFlash = 0;
  let lastKickMs = 0;

  const kickSoccerBall = (fromPos: THREE.Vector3, baseVel?: THREE.Vector3, dashPower = false): boolean => {
    if (soccerResetTimer > 0) return false;
    const dx = soccerPos.x - fromPos.x;
    const dz = soccerPos.z - fromPos.z;
    const dist = Math.hypot(dx, dz);
    const dirX = dist > 0.01 ? dx / dist : 0;
    const dirZ = dist > 0.01 ? dz / dist : -1;

    // Blend player travel vector for satisfying directional aiming
    let aimX = dirX;
    let aimZ = dirZ;
    if (baseVel) {
      const pSpeed = Math.hypot(baseVel.x, baseVel.z);
      if (pSpeed > 1.0) {
        aimX = dirX * 0.6 + (baseVel.x / pSpeed) * 0.4;
        aimZ = dirZ * 0.6 + (baseVel.z / pSpeed) * 0.4;
        const mag = Math.hypot(aimX, aimZ) || 1;
        aimX /= mag;
        aimZ /= mag;
      }
    }

    const power = dashPower ? 20.5 : 13.5;
    soccerVel.set(aimX * power, dashPower ? 6.8 : 4.2, aimZ * power);
    soccerSpinY = (dirX * aimZ - dirZ * aimX) * (dashPower ? 6.0 : 3.2);
    soccerCoreMat.emissive.setHex(dashPower ? 0xffd166 : 0x34d399);
    soccerCoreMat.emissiveIntensity = dashPower ? 1.5 : 0.95;

    sfxKick();
    spawnBurst(new THREE.Vector3(soccerPos.x, soccerPos.y - 0.3, soccerPos.z), dashPower ? 14 : 7, {
      colors: [0x34d399, 0x38bdf8, 0xffd166],
      speed: dashPower ? 8 : 5,
      upBoost: 5.5,
      maxLife: 0.65,
    });
    lastKickMs = performance.now();
    return true;
  };

  const updateSoccer = (
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerVel: THREE.Vector3,
    playerIsDashing: boolean,
  ): void => {
    if (soccerGoalFlash > 0) {
      soccerGoalFlash = Math.max(0, soccerGoalFlash - dt * 1.4);
      goalRingMats.forEach((m) => {
        m.emissiveIntensity = 1.35 + soccerGoalFlash * 2.8;
      });
      goalNetMats.forEach((m) => {
        m.opacity = 0.18 + soccerGoalFlash * 0.45;
      });
    }

    if (soccerResetTimer > 0) {
      soccerResetTimer -= dt;
      soccerBallGroup.scale.setScalar(Math.max(0.01, soccerResetTimer / 1.4));
      if (soccerResetTimer <= 0) {
        soccerPos.set(soccerHome.x, soccerHome.y + 1.2, soccerHome.z);
        soccerVel.set(0, 0, 0);
        soccerSpinY = 0;
        soccerBallGroup.scale.setScalar(1);
        soccerCoreMat.emissive.setHex(0x34d399);
        soccerCoreMat.emissiveIntensity = 0.65;
        spawnRipple(new THREE.Vector3(soccerHome.x, 0.2, soccerHome.z), 0x34d399, 3.6, 0.3);
        soccerSign.update(
          soccerGoals > 0 ? `KICK-SPHERE · ${soccerGoals} GOAL${soccerGoals === 1 ? '' : 'S'}` : 'KICK-SPHERE PITCH',
          'Run/Dash into Ball or [F] to Kick!',
        );
      }
      soccerBallGroup.position.copy(soccerPos);
      return;
    }

    // Player physical bump / kick check
    const dxP = soccerPos.x - playerPos.x;
    const dzP = soccerPos.z - playerPos.z;
    const distP = Math.hypot(dxP, dzP);
    const hitRadius = SOCCER_BALL_RADIUS + 0.85;
    if (
      distP < hitRadius &&
      Math.abs(soccerPos.y - (playerPos.y + 1.0)) < SOCCER_BALL_RADIUS + 1.15 &&
      performance.now() - lastKickMs > 180
    ) {
      kickSoccerBall(playerPos, playerVel, playerIsDashing);
    }

    // Buoyant antigravity flight + subtle curve
    soccerVel.y -= 13.5 * dt;
    if (Math.abs(soccerSpinY) > 0.05) {
      const spdXZ = Math.hypot(soccerVel.x, soccerVel.z);
      if (spdXZ > 0.5) {
        const perpX = -soccerVel.z / spdXZ;
        const perpZ = soccerVel.x / spdXZ;
        soccerVel.x += perpX * soccerSpinY * dt * 1.4;
        soccerVel.z += perpZ * soccerSpinY * dt * 1.4;
      }
      soccerSpinY *= Math.exp(-1.1 * dt);
    }

    soccerPos.addScaledVector(soccerVel, dt);

    // Ground bounce
    const minY = 0.14 + SOCCER_BALL_RADIUS;
    if (soccerPos.y <= minY) {
      soccerPos.y = minY;
      if (soccerVel.y < -1.1) {
        soccerVel.y *= -0.72;
      } else {
        soccerVel.y = 0;
      }
      soccerVel.x *= Math.exp(-1.45 * dt);
      soccerVel.z *= Math.exp(-1.45 * dt);
    } else {
      soccerVel.x *= Math.exp(-0.38 * dt);
      soccerVel.z *= Math.exp(-0.38 * dt);
    }

    // Check goals (north -Z or south +Z)
    const relX = soccerPos.x - soccerCenterX;
    const relZ = soccerPos.z - soccerCenterZ;
    const insideGoalMouth = Math.abs(relX) < SOCCER_GOAL_HALF_W - 0.18 && soccerPos.y < SOCCER_GOAL_HEIGHT;

    if (insideGoalMouth && Math.abs(relZ) >= soccerCfg.halfLength - 0.35) {
      soccerGoals += 1;
      soccerResetTimer = 1.4;
      soccerGoalFlash = 1.0;
      const gColor = relZ < 0 ? 0x38bdf8 : 0xfbbf24;
      sfxGoal();
      spawnBurst(soccerPos.clone(), 44, {
        confetti: true,
        speed: 9.2,
        upBoost: 11.5,
        maxLife: 2.0,
      });
      spawnRipple(new THREE.Vector3(soccerPos.x, 0.35, soccerPos.z), gColor, 6.2, 0.55, 0.9);
      soccerSign.update(`GOAL!! (${soccerGoals})`, relZ < 0 ? 'Cyan Goal!' : 'Gold Goal!');
      onEvent({
        zone: 'soccer',
        kind: 'goal',
        title: `GOAAAL! #${soccerGoals}`,
        message: relZ < 0 ? 'Blasted into the North Cyan Goal!' : 'Curved into the South Gold Goal!',
        score: soccerGoals,
        variant: 'gold',
      });
      return;
    }

    // Soft pitch bounds containment (bounce cleanly back onto pitch!)
    const maxX = soccerCfg.halfWidth - SOCCER_BALL_RADIUS;
    if (Math.abs(relX) > maxX) {
      soccerPos.x = soccerCenterX + Math.sign(relX) * maxX;
      soccerVel.x *= -0.78;
    }
    const maxZ = soccerCfg.halfLength - SOCCER_BALL_RADIUS;
    if (!insideGoalMouth && Math.abs(relZ) > maxZ) {
      soccerPos.z = soccerCenterZ + Math.sign(relZ) * maxZ;
      soccerVel.z *= -0.78;
    }

    // Crisp goalpost ricochet on the 4 goal uprights
    if (soccerPos.y < SOCCER_GOAL_HEIGHT + SOCCER_BALL_RADIUS * 0.4) {
      for (const sz of [-1, 1]) {
        const pz = soccerCenterZ + sz * soccerCfg.halfLength;
        for (const sx of [-1, 1]) {
          const px = soccerCenterX + sx * SOCCER_GOAL_HALF_W;
          const dxG = soccerPos.x - px;
          const dzG = soccerPos.z - pz;
          const dG = Math.hypot(dxG, dzG);
          const minG = SOCCER_BALL_RADIUS + 0.22;
          if (dG < minG && dG > 0.001) {
            const nx = dxG / dG;
            const nz = dzG / dG;
            soccerPos.x = px + nx * minG;
            soccerPos.z = pz + nz * minG;
            const dot = soccerVel.x * nx + soccerVel.z * nz;
            if (dot < 0) {
              soccerVel.x -= 1.75 * dot * nx;
              soccerVel.z -= 1.75 * dot * nz;
            }
          }
        }
      }
    }

    // Visual update + rolling spin
    soccerBallGroup.position.copy(soccerPos);
    soccerBallGroup.rotation.z -= (soccerVel.x / SOCCER_BALL_RADIUS) * dt;
    soccerBallGroup.rotation.x += (soccerVel.z / SOCCER_BALL_RADIUS) * dt;
    soccerCoreMat.emissiveIntensity = THREE.MathUtils.lerp(
      soccerCoreMat.emissiveIntensity,
      0.65 + Math.sin(elapsed * 2.5) * 0.15,
      Math.min(1, dt * 4),
    );
    soccerShadow.position.set(soccerPos.x, 0.16, soccerPos.z);
    const heightScale = Math.max(0.42, 1.05 - (soccerPos.y - minY) * 0.12);
    soccerShadow.scale.setScalar(heightScale);
  };

  tagInteractive(soccerGroup, 'soccer');
  raycastTargets.push(soccerGroup);

  // =========================================================================
  // 3. 3D SKY-STACK TOWER PAD (NE Open Wedge: (14.5, 0, -24.5))
  // =========================================================================
  const towerCfg = WORLD_ZONE_LAYOUT.tower;
  const towerCenterX = towerCfg.center.x;
  const towerCenterZ = towerCfg.center.z;

  const towerGroup = new THREE.Group();
  towerGroup.name = 'activity-tower';
  root.add(towerGroup);

  const padBase = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 4.3, 0.28, 8),
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.34,
      metalness: 0.65,
    }),
  );
  padBase.position.set(towerCenterX, 0.14, towerCenterZ);
  padBase.receiveShadow = true;
  towerGroup.add(padBase);

  const padRingMat = new THREE.MeshStandardMaterial({
    color: 0xa78bfa,
    emissive: 0x8b5cf6,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const padRing = new THREE.Mesh(new THREE.TorusGeometry(3.55, 0.11, 8, 8), padRingMat);
  padRing.rotation.x = Math.PI / 2;
  padRing.position.set(towerCenterX, 0.3, towerCenterZ);
  towerGroup.add(padRing);

  const towerSign = createDynamicSign(
    'SKY-STACK TOWER',
    'Walk up & [F] / Click to Drop!',
    '#c084fc',
    6.2,
    1.55,
  );
  towerSign.sprite.position.set(towerCenterX, 4.8, towerCenterZ);
  towerGroup.add(towerSign.sprite);

  // Small center collider so player stands cleanly on rim without clipping inside stack
  collisionObstacles.push({ x: towerCenterX, z: towerCenterZ, radius: 1.95 });

  const towerBlocks: TowerBlockEntry[] = [];
  const towerBlocksGroup = new THREE.Group();
  towerGroup.add(towerBlocksGroup);

  const holoMat = new THREE.MeshStandardMaterial({
    color: TOWER_PALETTE[1],
    emissive: TOWER_PALETTE[1],
    emissiveIntensity: 1.15,
    transparent: true,
    opacity: 0.72,
    roughness: 0.15,
  });
  const holoBlock = new THREE.Mesh(
    new THREE.BoxGeometry(TOWER_BASE_SIZE, TOWER_BLOCK_HEIGHT, TOWER_BASE_SIZE),
    holoMat,
  );
  towerGroup.add(holoBlock);

  let towerCombo = 0;
  let towerScoreFloor = 0;
  let towerBest = 0;
  let towerPhase = 0;
  let towerAxis: 'x' | 'z' = 'x';
  let towerResetTimer = 0;
  let towerPadFlash = 0;

  const getTowerTop = (): TowerBlockEntry => towerBlocks[towerBlocks.length - 1];
  const getTowerFloor = (): number => towerScoreFloor;

  const syncHoloGeometry = (w: number, d: number, colorHex: number): void => {
    holoBlock.geometry.dispose();
    holoBlock.geometry = new THREE.BoxGeometry(w, TOWER_BLOCK_HEIGHT, d);
    holoMat.color.setHex(colorHex);
    holoMat.emissive.setHex(colorHex);
  };

  const resetTower = (): void => {
    while (towerBlocksGroup.children.length > 0) {
      const ch = towerBlocksGroup.children[0] as THREE.Mesh;
      towerBlocksGroup.remove(ch);
      ch.geometry?.dispose();
      (ch.material as THREE.Material)?.dispose();
    }
    towerBlocks.length = 0;
    towerCombo = 0;
    towerScoreFloor = 0;
    towerAxis = 'x';
    towerPhase = 0;
    towerResetTimer = 0;

    // Foundation deck
    const baseColor = TOWER_PALETTE[0];
    const baseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(TOWER_BASE_SIZE, TOWER_BLOCK_HEIGHT, TOWER_BASE_SIZE),
      new THREE.MeshStandardMaterial({
        color: baseColor,
        emissive: baseColor,
        emissiveIntensity: 0.55,
        roughness: 0.22,
        metalness: 0.35,
      }),
    );
    const baseY = 0.28 + TOWER_BLOCK_HEIGHT * 0.5;
    baseMesh.position.set(towerCenterX, baseY, towerCenterZ);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    towerBlocksGroup.add(baseMesh);
    towerBlocks.push({
      mesh: baseMesh,
      x: towerCenterX,
      z: towerCenterZ,
      w: TOWER_BASE_SIZE,
      d: TOWER_BASE_SIZE,
      y: baseY,
    });

    holoBlock.visible = true;
    syncHoloGeometry(TOWER_BASE_SIZE, TOWER_BASE_SIZE, TOWER_PALETTE[1]);
    towerSign.sprite.position.set(towerCenterX, 4.8, towerCenterZ);
    towerSign.update(
      towerBest > 0 ? `SKY-STACK · BEST ${towerBest}` : 'SKY-STACK TOWER',
      'Walk up & [F] / Click to Drop!',
    );
  };

  const spawnDebrisSlice = (
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    colorHex: number,
    kickX: number,
    kickZ: number,
  ): void => {
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.95,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, TOWER_BLOCK_HEIGHT, d), mat);
    mesh.position.set(x, y, z);
    root.add(mesh);
    debrisList.push({
      mesh,
      vel: new THREE.Vector3(kickX, 2.2, kickZ),
      rotVel: new THREE.Vector3(
        (Math.random() - 0.5) * 6,
        (Math.random() - 0.5) * 4,
        (Math.random() - 0.5) * 6,
      ),
      life: 0,
      maxLife: 1.5,
    });
  };

  const dropTowerBlock = (): boolean => {
    if (towerResetTimer > 0) return false;
    const prev = getTowerTop();
    if (!prev) return false;

    const floorNext = getTowerFloor() + 1;
    const colorHex = TOWER_PALETTE[floorNext % TOWER_PALETTE.length];
    const dropX = holoBlock.position.x;
    const dropZ = holoBlock.position.z;
    const dropY = prev.y + TOWER_BLOCK_HEIGHT;

    let newX = prev.x;
    let newZ = prev.z;
    let newW = prev.w;
    let newD = prev.d;
    let isPerfect = false;

    if (towerAxis === 'x') {
      const delta = dropX - prev.x;
      const absDelta = Math.abs(delta);
      if (absDelta >= prev.w) {
        // Missed!
        spawnDebrisSlice(dropX, dropY, dropZ, prev.w, prev.d, colorHex, Math.sign(delta) * 4, 0);
        sound.playError();
        towerResetTimer = 1.6;
        holoBlock.visible = false;
        const finalFloor = getTowerFloor();
        towerSign.update('TOWER COMPLETE!', `Reached Floor ${finalFloor} · Resetting...`);
        onEvent({
          zone: 'tower',
          kind: 'info',
          title: `Tower Run: Floor ${finalFloor}`,
          message: towerBest > 0 ? `Best height: ${towerBest} floors!` : 'Press [F] to build higher!',
          score: finalFloor,
          variant: finalFloor >= 5 ? 'success' : 'info',
        });
        return true;
      }
      if (absDelta <= TOWER_PERFECT_EPS) {
        isPerfect = true;
        newX = prev.x;
        newW = Math.min(TOWER_BASE_SIZE, prev.w + (towerCombo >= 2 ? 0.16 : 0));
      } else {
        newW = prev.w - absDelta;
        newX = prev.x + delta * 0.5;
        const trimW = absDelta;
        const trimX = newX + Math.sign(delta) * (newW * 0.5 + trimW * 0.5);
        spawnDebrisSlice(trimX, dropY, prev.z, trimW, prev.d, colorHex, Math.sign(delta) * 3.2, 0);
      }
    } else {
      const delta = dropZ - prev.z;
      const absDelta = Math.abs(delta);
      if (absDelta >= prev.d) {
        spawnDebrisSlice(dropX, dropY, dropZ, prev.w, prev.d, colorHex, 0, Math.sign(delta) * 4);
        sound.playError();
        towerResetTimer = 1.6;
        holoBlock.visible = false;
        const finalFloor = getTowerFloor();
        towerSign.update('TOWER COMPLETE!', `Reached Floor ${finalFloor} · Resetting...`);
        onEvent({
          zone: 'tower',
          kind: 'info',
          title: `Tower Run: Floor ${finalFloor}`,
          message: towerBest > 0 ? `Best height: ${towerBest} floors!` : 'Press [F] to build higher!',
          score: finalFloor,
          variant: finalFloor >= 5 ? 'success' : 'info',
        });
        return true;
      }
      if (absDelta <= TOWER_PERFECT_EPS) {
        isPerfect = true;
        newZ = prev.z;
        newD = Math.min(TOWER_BASE_SIZE, prev.d + (towerCombo >= 2 ? 0.16 : 0));
      } else {
        newD = prev.d - absDelta;
        newZ = prev.z + delta * 0.5;
        const trimD = absDelta;
        const trimZ = newZ + Math.sign(delta) * (newD * 0.5 + trimD * 0.5);
        spawnDebrisSlice(prev.x, dropY, trimZ, prev.w, trimD, colorHex, 0, Math.sign(delta) * 3.2);
      }
    }

    const placedMesh = new THREE.Mesh(
      new THREE.BoxGeometry(newW, TOWER_BLOCK_HEIGHT, newD),
      new THREE.MeshStandardMaterial({
        color: isPerfect ? 0xffd166 : colorHex,
        emissive: isPerfect ? 0xf59e0b : colorHex,
        emissiveIntensity: isPerfect ? 1.1 : 0.65,
        roughness: 0.2,
        metalness: 0.35,
      }),
    );
    placedMesh.position.set(newX, dropY, newZ);
    placedMesh.castShadow = true;
    placedMesh.receiveShadow = true;
    towerBlocksGroup.add(placedMesh);
    towerBlocks.push({ mesh: placedMesh, x: newX, z: newZ, w: newW, d: newD, y: dropY });

    // Gracefully cap super tall stacks so FPS and framing stay crisp
    if (towerBlocks.length > TOWER_MAX_BLOCKS) {
      const oldest = towerBlocks.shift();
      if (oldest) {
        towerBlocksGroup.remove(oldest.mesh);
        oldest.mesh.geometry.dispose();
        (oldest.mesh.material as THREE.Material).dispose();
        for (const b of towerBlocks) {
          b.y -= TOWER_BLOCK_HEIGHT;
          b.mesh.position.y = b.y;
        }
      }
    }

    if (isPerfect) {
      towerCombo += 1;
      towerPadFlash = 1.0;
      spawnRipple(new THREE.Vector3(newX, dropY + 0.3, newZ), 0xffd166, 3.8, 0.45, 0.7);
      spawnBurst(new THREE.Vector3(newX, dropY + 0.35, newZ), 16, {
        colors: [0xffd166, 0xffffff, colorHex],
        speed: 5.5,
        upBoost: 6,
      });
    } else {
      towerCombo = 0;
    }

    sfxStackPlace(isPerfect ? towerCombo : 0);

    towerScoreFloor = floorNext;
    const floorNow = towerScoreFloor;
    const beatBest = floorNow > towerBest;
    if (beatBest) towerBest = floorNow;

    towerAxis = towerAxis === 'x' ? 'z' : 'x';
    towerPhase = 0;
    const nextColor = TOWER_PALETTE[(floorNext + 1) % TOWER_PALETTE.length];
    syncHoloGeometry(newW, newD, nextColor);

    const topNow = getTowerTop();
    towerSign.sprite.position.set(towerCenterX, Math.min(20, topNow.y + 3.4), towerCenterZ);
    towerSign.update(
      `FLOOR ${floorNow}${towerCombo > 1 ? ` · x${towerCombo}` : ''}`,
      isPerfect ? `PERFECT SNAP! Best: ${towerBest}` : `Best: ${towerBest} · [F] / Click`,
    );

    if (isPerfect || floorNow % 5 === 0 || beatBest && floorNow >= 4) {
      onEvent({
        zone: 'tower',
        kind: 'stack',
        title: isPerfect ? `PERFECT! Floor ${floorNow}` : `Tower Floor ${floorNow}!`,
        message: isPerfect
          ? `Golden snap combo x${towerCombo}!`
          : beatBest
            ? 'New Sky-Stack record!'
            : 'Keep stacking skyward!',
        score: floorNow,
        variant: isPerfect ? 'gold' : 'success',
      });
    }
    return true;
  };

  resetTower();

  const updateTower = (dt: number, elapsed: number): void => {
    padRing.rotation.z = elapsed * 0.45;
    if (towerPadFlash > 0) {
      towerPadFlash = Math.max(0, towerPadFlash - dt * 2.0);
      padRingMat.emissive.setHex(towerPadFlash > 0.2 ? 0xffd166 : 0x8b5cf6);
      padRingMat.emissiveIntensity = 1.4 + towerPadFlash * 1.8;
    }

    if (towerResetTimer > 0) {
      towerResetTimer -= dt;
      if (towerResetTimer <= 0) {
        resetTower();
      }
      return;
    }

    const top = getTowerTop();
    if (!top) return;
    const speed = Math.min(4.2, 1.9 + getTowerFloor() * 0.14);
    towerPhase += dt * speed;
    const swing = Math.sin(towerPhase) * (TOWER_BASE_SIZE * 1.05);
    const nextY = top.y + TOWER_BLOCK_HEIGHT;
    if (towerAxis === 'x') {
      holoBlock.position.set(top.x + swing, nextY, top.z);
    } else {
      holoBlock.position.set(top.x, nextY, top.z + swing);
    }
    holoMat.opacity = 0.65 + Math.sin(elapsed * 7) * 0.12;
  };

  tagInteractive(towerGroup, 'tower');
  raycastTargets.push(towerGroup);

  // =========================================================================
  // 4. GEYSER LAUNCH PADS (3) + COLLECTIBLE SKY BOOST RINGS (8)
  // =========================================================================
  const geysersGroup = new THREE.Group();
  geysersGroup.name = 'activity-geysers';
  root.add(geysersGroup);

  const geyserPads: GeyserPad[] = [];
  const geyserRingGeo = new THREE.TorusGeometry(1.55, 0.08, 8, 24);
  for (const gp of WORLD_ZONE_LAYOUT.geysers) {
    const g = new THREE.Group();
    g.position.set(gp.x, 0, gp.z);

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.45, 0.24, 8),
      new THREE.MeshStandardMaterial({
        color: 0x162e4d,
        roughness: 0.3,
        metalness: 0.65,
      }),
    );
    disc.position.y = 0.12;
    g.add(disc);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(2.05, 0.11, 8, 24),
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 1.4,
      }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.26;
    g.add(rim);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const windCol = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.85, 4.8, 12, 1, true),
      coreMat,
    );
    windCol.position.y = 2.6;
    g.add(windCol);

    const chevrons: THREE.Mesh[] = [];
    for (let c = 0; c < 3; c++) {
      const ch = new THREE.Mesh(
        geyserRingGeo,
        new THREE.MeshBasicMaterial({
          color: c === 0 ? 0x67e8f9 : 0xa78bfa,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
        }),
      );
      ch.rotation.x = Math.PI / 2;
      ch.position.y = 0.7 + c * 1.4;
      g.add(ch);
      chevrons.push(ch);
    }

    geysersGroup.add(g);
    geyserPads.push({
      group: g,
      pos: new THREE.Vector3(gp.x, 0, gp.z),
      chevrons,
      coreMat,
      cooldown: 0,
    });
  }

  // 8 Sky Boost Rings floating in inviting aerial arcs
  const ringsGroup = new THREE.Group();
  ringsGroup.name = 'activity-sky-rings';
  root.add(ringsGroup);

  const ringCoords: Array<{ x: number; y: number; z: number; rotY: number }> = [
    { x: -14.5, y: 8.2, z: -24.5, rotY: 0.4 },
    { x: -7.5, y: 11.2, z: -26.5, rotY: 1.1 },
    { x: 14.5, y: 8.4, z: 24.5, rotY: 2.3 },
    { x: 19.5, y: 11.0, z: 15.5, rotY: 0.2 },
    { x: -14.5, y: 8.2, z: 24.5, rotY: -0.5 },
    { x: -20.0, y: 10.6, z: 13.5, rotY: 0.1 },
    { x: -26.0, y: 7.6, z: 0, rotY: Math.PI / 2 },
    { x: 26.0, y: 8.0, z: 0, rotY: Math.PI / 2 },
  ];

  const skyRings: SkyRing[] = [];
  const ringOuterGeo = new THREE.TorusGeometry(2.15, 0.19, 10, 32);
  const ringInnerGeo = new THREE.TorusGeometry(1.65, 0.08, 8, 28);
  const ringHaloGeo = new THREE.CircleGeometry(1.72, 24);

  ringCoords.forEach((rc, idx) => {
    const rg = new THREE.Group();
    rg.position.set(rc.x, rc.y, rc.z);
    rg.rotation.y = rc.rotY;

    const outerMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.25,
      roughness: 0.18,
      metalness: 0.4,
      transparent: true,
      opacity: 1,
    });
    const outerRing = new THREE.Mesh(ringOuterGeo, outerMat);
    rg.add(outerRing);

    const innerMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.3,
      roughness: 0.18,
      transparent: true,
      opacity: 0.95,
    });
    const innerRing = new THREE.Mesh(ringInnerGeo, innerMat);
    rg.add(innerRing);

    const haloMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xffd166,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const halo = new THREE.Mesh(ringHaloGeo, haloMat);
    rg.add(halo);

    ringsGroup.add(rg);
    skyRings.push({
      group: rg,
      outerRing,
      innerRing,
      halo,
      pos: new THREE.Vector3(rc.x, rc.y, rc.z),
      baseY: rc.y,
      bobOffset: idx * 0.95,
      cooldown: 0,
      outerMat,
      innerMat,
      haloMat,
    });
  });

  let ringCombo = 0;
  let ringComboTimer = 0;
  let lastGeyserEventMs = 0;

  // =========================================================================
  // 5. PENTATONIC CHIME STEPPING STONES (SE Inner Lawn Arc near (13.5, 0, 14.5))
  // =========================================================================
  const chimesGroup = new THREE.Group();
  chimesGroup.name = 'activity-chimes';
  root.add(chimesGroup);

  const chimeStones: ChimeStone[] = [];
  const chimePadGeo = new THREE.CylinderGeometry(0.86, 0.96, 0.24, 6);
  const chimeRimGeo = new THREE.TorusGeometry(0.82, 0.065, 6, 6);
  const chimeOrbGeo = new THREE.OctahedronGeometry(0.2, 0);

  const arcDefs = [
    { deg: 12.0, r: 20.4 },
    { deg: 18.2, r: 20.9 },
    { deg: 24.4, r: 21.3 },
    { deg: 30.6, r: 21.4 },
    { deg: 36.8, r: 21.1 },
    { deg: 43.0, r: 20.7 },
    { deg: 49.2, r: 20.2 },
  ];

  arcDefs.forEach((def, idx) => {
    const rad = THREE.MathUtils.degToRad(def.deg);
    const x = Math.sin(rad) * def.r;
    const z = Math.cos(rad) * def.r;
    const col = CHIME_PALETTE[idx % CHIME_PALETTE.length];

    const sg = new THREE.Group();
    sg.position.set(x, 0.14, z);

    const padMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: col,
      emissiveIntensity: 0.42,
      roughness: 0.25,
      metalness: 0.4,
    });
    const pad = new THREE.Mesh(chimePadGeo, padMat);
    pad.receiveShadow = true;
    pad.castShadow = true;
    sg.add(pad);

    const rimMat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 1.15,
      roughness: 0.18,
    });
    const rim = new THREE.Mesh(chimeRimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.rotation.z = Math.PI / 6;
    rim.position.y = 0.14;
    sg.add(rim);

    const orbMat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.72,
    });
    const orb = new THREE.Mesh(chimeOrbGeo, orbMat);
    orb.position.y = 0.65;
    sg.add(orb);

    chimesGroup.add(sg);
    chimeStones.push({
      group: sg,
      pad,
      rim,
      orb,
      pos: new THREE.Vector3(x, 0.14, z),
      baseColor: col,
      padMat,
      rimMat,
      orbMat,
      offsetY: 0,
      velY: 0,
      glowBoost: 0,
      playerInside: false,
      cooldown: 0,
    });
  });

  const chimeSign = createDynamicSign(
    'CHIME STONES',
    'Step across to play a melody!',
    '#f472b6',
    5.4,
    1.35,
  );
  chimeSign.sprite.position.set(11.1, 3.2, 18.2);
  chimesGroup.add(chimeSign.sprite);

  let chimePlayedMask = 0;
  let chimeStreakTimer = 0;

  // =========================================================================
  // INTERACTION & PUBLIC API
  // =========================================================================
  const triggerZoneAction = (zone: ActivityZoneId, playerPos?: THREE.Vector3): boolean => {
    if (zone === 'bowling') {
      return launchBowlingRoll(playerPos);
    }
    if (zone === 'soccer') {
      const origin = playerPos ?? new THREE.Vector3(soccerCenterX - 2, 0, soccerCenterZ);
      return kickSoccerBall(origin, undefined, true);
    }
    if (zone === 'tower') {
      return dropTowerBlock();
    }
    return false;
  };

  return {
    group: root,

    update(
      dt: number,
      elapsed: number,
      playerPos: THREE.Vector3,
      playerVel: THREE.Vector3,
      playerIsDashing: boolean,
    ): ActivityUpdateResult {
      const out: ActivityUpdateResult = {};

      updateBowling(dt, elapsed);
      updateSoccer(dt, elapsed, playerPos, playerVel, playerIsDashing);
      updateTower(dt, elapsed);

      // Geyser launch pads
      for (const g of geyserPads) {
        if (g.cooldown > 0) g.cooldown -= dt;
        g.chevrons.forEach((ch, idx) => {
          const cycle = (elapsed * 1.45 + idx / g.chevrons.length) % 1;
          ch.position.y = 0.4 + cycle * 4.2;
          ch.scale.setScalar(0.85 + Math.sin(cycle * Math.PI) * 0.25);
          (ch.material as THREE.MeshBasicMaterial).opacity = (1 - cycle) * 0.78;
        });

        const distXZ = Math.hypot(playerPos.x - g.pos.x, playerPos.z - g.pos.z);
        if (distXZ <= 2.35 && playerPos.y <= 1.8 && g.cooldown <= 0) {
          g.cooldown = 0.75;
          out.launchVelocityY = 25.5;
          out.grantBoostJump = true;
          sfxLaunch();
          spawnRipple(new THREE.Vector3(g.pos.x, 0.35, g.pos.z), 0x22d3ee, 4.8, 1.4, 0.75);
          spawnBurst(new THREE.Vector3(g.pos.x, 0.6, g.pos.z), 18, {
            colors: [0x67e8f9, 0xa78bfa, 0xffffff],
            speed: 4.5,
            upBoost: 15,
            gravity: 10,
            maxLife: 0.9,
          });
          if (performance.now() - lastGeyserEventMs > 2800) {
            lastGeyserEventMs = performance.now();
            onEvent({
              zone: 'geysers',
              kind: 'geyser',
              title: 'Antigravity Launch!',
              message: 'Aim through the floating Sky Boost Rings!',
              variant: 'info',
            });
          }
        }
      }

      // Sky Boost Rings
      if (ringComboTimer > 0) {
        ringComboTimer -= dt;
        if (ringComboTimer <= 0) ringCombo = 0;
      }
      for (const r of skyRings) {
        if (r.cooldown > 0) {
          r.cooldown -= dt;
        }
        r.group.position.y = r.baseY + Math.sin(elapsed * 1.9 + r.bobOffset) * 0.45;
        r.outerRing.rotation.z = elapsed * 0.85 + r.bobOffset;
        r.innerRing.rotation.z = -elapsed * 1.45;

        const ready = r.cooldown <= 0;
        r.outerMat.opacity = ready ? 1 : 0.28;
        r.innerMat.opacity = ready ? 0.95 : 0.22;
        r.haloMat.opacity = ready ? 0.32 + Math.sin(elapsed * 3.5 + r.bobOffset) * 0.1 : 0.05;

        if (ready && playerPos.distanceTo(r.group.position) <= 2.95) {
          r.cooldown = 4.0;
          ringCombo += 1;
          ringComboTimer = 9.0;
          out.grantBoostJump = true;
          sfxChime(Math.min(6, (ringCombo - 1) % 7));
          spawnBurst(r.group.position.clone(), 20, {
            confetti: true,
            colors: [0xffd166, 0x38bdf8, 0xffffff],
            speed: 7.5,
            upBoost: 5.5,
            gravity: 6,
            maxLife: 1.1,
          });
          spawnRipple(r.group.position.clone(), 0xffd166, 4.4, 0.2, 0.65);
          onEvent({
            zone: 'rings',
            kind: 'ring',
            title: `Sky Boost Ring x${ringCombo}!`,
            message: ringCombo >= 3 ? 'Aerial chain! Extra air jump charged!' : 'Extra jump boost refilled!',
            score: ringCombo,
            variant: ringCombo >= 3 ? 'gold' : 'success',
          });
        }
      }

      // Pentatonic Chime Stepping Stones
      if (chimeStreakTimer > 0) {
        chimeStreakTimer -= dt;
        if (chimeStreakTimer <= 0) chimePlayedMask = 0;
      }
      chimeStones.forEach((s, idx) => {
        if (s.cooldown > 0) s.cooldown -= dt;
        // Spring return
        const springF = -s.offsetY * 85 - s.velY * 10;
        s.velY += springF * dt;
        s.offsetY += s.velY * dt;
        s.group.position.y = s.pos.y + s.offsetY;

        s.orb.position.y = 0.68 + Math.sin(elapsed * 2.8 + idx * 0.7) * 0.12 + s.glowBoost * 0.35;
        s.orb.rotation.y = elapsed * 1.4 + idx;

        if (s.glowBoost > 0) s.glowBoost = Math.max(0, s.glowBoost - dt * 1.8);
        s.padMat.emissiveIntensity = 0.42 + s.glowBoost * 1.65;
        s.rimMat.emissiveIntensity = 1.15 + s.glowBoost * 1.8;

        const dist = Math.hypot(playerPos.x - s.pos.x, playerPos.z - s.pos.z);
        const inside = dist <= 1.08 && playerPos.y <= 1.2;
        if (inside && !s.playerInside && s.cooldown <= 0) {
          s.playerInside = true;
          s.cooldown = 0.42;
          s.velY = -1.95;
          s.glowBoost = 1.0;
          sfxChime(idx);
          spawnRipple(new THREE.Vector3(s.pos.x, 0.32, s.pos.z), s.baseColor, 2.7, 1.15, 0.7);

          chimePlayedMask |= 1 << idx;
          chimeStreakTimer = 8.0;
          if (chimePlayedMask === (1 << chimeStones.length) - 1) {
            chimePlayedMask = 0;
            spawnBurst(new THREE.Vector3(s.pos.x, 1.2, s.pos.z), 28, {
              confetti: true,
              colors: CHIME_PALETTE,
              speed: 6.5,
              upBoost: 9,
            });
            onEvent({
              zone: 'chimes',
              kind: 'chime',
              title: 'Pentatonic Harmony!',
              message: 'You lit up all 7 glowing crystal chime stones!',
              score: 7,
              variant: 'gold',
            });
          }
        } else if (!inside) {
          s.playerInside = false;
        }
      });

      // Shared particle update
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          root.remove(p.mesh);
          (p.mesh.material as THREE.Material).dispose();
          particles.splice(i, 1);
          continue;
        }
        p.vel.y -= p.gravity * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        if (p.spin) {
          p.mesh.rotation.x += p.rotVel.x * dt;
          p.mesh.rotation.y += p.rotVel.y * dt;
          p.mesh.rotation.z += p.rotVel.z * dt;
        }
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - p.life / p.maxLife);
      }

      // Shared ripple rings update
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.life += dt;
        if (r.life >= r.maxLife) {
          root.remove(r.mesh);
          (r.mesh.material as THREE.Material).dispose();
          ripples.splice(i, 1);
          continue;
        }
        const t = r.life / r.maxLife;
        const ease = 1 - Math.pow(1 - t, 3);
        r.mesh.scale.setScalar(0.5 + ease * r.maxScale);
        r.mesh.position.y += r.riseSpeed * dt;
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
      }

      // Falling trimmed tower debris
      for (let i = debrisList.length - 1; i >= 0; i--) {
        const d = debrisList[i];
        d.life += dt;
        if (d.life >= d.maxLife) {
          root.remove(d.mesh);
          d.mesh.geometry.dispose();
          (d.mesh.material as THREE.Material).dispose();
          debrisList.splice(i, 1);
          continue;
        }
        d.vel.y -= 18 * dt;
        d.mesh.position.addScaledVector(d.vel, dt);
        d.mesh.rotation.x += d.rotVel.x * dt;
        d.mesh.rotation.y += d.rotVel.y * dt;
        d.mesh.rotation.z += d.rotVel.z * dt;
        if (d.mesh.position.y < 0.25) {
          d.mesh.position.y = 0.25;
          d.vel.y *= -0.35;
          d.vel.x *= 0.8;
          d.vel.z *= 0.8;
        }
        (d.mesh.material as THREE.MeshStandardMaterial).opacity = Math.max(
          0,
          1 - d.life / d.maxLife,
        );
      }

      return out;
    },

    triggerPrimaryAction(playerPos: THREE.Vector3): boolean {
      const prompt = this.getNearestPrompt(playerPos, 11.5);
      if (!prompt || !prompt.canTriggerWithF) return false;
      return triggerZoneAction(prompt.zone, playerPos);
    },

    handleClickObject(object: THREE.Object3D): boolean {
      let curr: THREE.Object3D | null = object;
      while (curr) {
        const zone = curr.userData?.activityZone as ActivityZoneId | undefined;
        if (zone) {
          return triggerZoneAction(zone);
        }
        curr = curr.parent;
      }
      return false;
    },

    getRaycastTargets(): THREE.Object3D[] {
      return raycastTargets;
    },

    getCollisionObstacles(): CollisionObstacle[] {
      return collisionObstacles;
    },

    getNearestPrompt(playerPos: THREE.Vector3, maxDist = 10.5): NearbyActivityPrompt | null {
      const candidates: Array<{ dist: number; prompt: NearbyActivityPrompt }> = [];

      // Bowling tee distance
      const bowlDist = Math.hypot(
        playerPos.x - bowlingCfg.tee.x,
        playerPos.z - bowlingCfg.tee.z,
      );
      if (bowlDist <= maxDist) {
        candidates.push({
          dist: bowlDist,
          prompt: {
            zone: 'bowling',
            title: 'Crystal Bowling',
            hint:
              bowlingState === 'ready'
                ? 'Line up on the tee and launch the crystal orb!'
                : bowlingState === 'resetting'
                  ? `Last roll: ${bowlingLastKnocked}/10 — press F for instant reset!`
                  : 'Rolling down the lane...',
            actionLabel: bowlingState === 'ready' ? 'Roll Ball' : 'Roll Again',
            canTriggerWithF: bowlingState === 'ready' || bowlingState === 'resetting',
            scoreText: `Strikes: ${bowlingStrikes}`,
          },
        });
      }

      // Soccer ball / pitch distance
      const soccerDist = Math.hypot(
        playerPos.x - soccerPos.x,
        playerPos.z - soccerPos.z,
      );
      if (soccerDist <= maxDist) {
        candidates.push({
          dist: soccerDist,
          prompt: {
            zone: 'soccer',
            title: 'Gravity Kick-Sphere',
            hint: 'Run or dash (Shift) into the glowing ball — score in either goal!',
            actionLabel: 'Power Kick',
            canTriggerWithF: soccerResetTimer <= 0,
            scoreText: `Goals: ${soccerGoals}`,
          },
        });
      }

      // 3D Sky-Stack Tower Pad distance
      const towerDist = Math.hypot(
        playerPos.x - towerCenterX,
        playerPos.z - towerCenterZ,
      );
      if (towerDist <= maxDist) {
        candidates.push({
          dist: towerDist,
          prompt: {
            zone: 'tower',
            title: '3D Sky-Stack Tower',
            hint: 'Time the sliding holo-block right above the stack to grow skyward!',
            actionLabel: 'Drop Block',
            canTriggerWithF: towerResetTimer <= 0,
            scoreText: `Floor ${getTowerFloor()} · Best ${towerBest}`,
          },
        });
      }

      // Chimes distance
      const chimeDist = Math.hypot(
        playerPos.x - WORLD_ZONE_LAYOUT.chimes.center.x,
        playerPos.z - WORLD_ZONE_LAYOUT.chimes.center.z,
      );
      if (chimeDist <= 7.8) {
        candidates.push({
          dist: chimeDist,
          prompt: {
            zone: 'chimes',
            title: 'Chime Stepping Stones',
            hint: 'Walk or hop across all 7 glowing stones to play a melody!',
            actionLabel: 'Step to Play',
            canTriggerWithF: false,
            scoreText: ringCombo > 0 ? `Ring Combo x${ringCombo}` : undefined,
          },
        });
      }

      if (candidates.length === 0) return null;
      candidates.sort((a, b) => a.dist - b.dist);
      return candidates[0].prompt;
    },

    getZonePosition(zone: 'bowling' | 'soccer' | 'tower' | 'chimes'): THREE.Vector3 {
      const cfg = WORLD_ZONE_LAYOUT[zone];
      return new THREE.Vector3(cfg.center.x, cfg.center.y, cfg.center.z);
    },

    dispose(): void {
      particles.forEach((p) => (p.mesh.material as THREE.Material).dispose());
      particles.length = 0;
      ripples.forEach((r) => (r.mesh.material as THREE.Material).dispose());
      ripples.length = 0;
      debrisList.forEach((d) => {
        d.mesh.geometry.dispose();
        (d.mesh.material as THREE.Material).dispose();
      });
      debrisList.length = 0;

      confettiGeo.dispose();
      sparkGeo.dispose();
      rippleGeo.dispose();
      glowTex.dispose();

      disposeObject3D(root);
      scene.remove(root);
    },
  };
}
