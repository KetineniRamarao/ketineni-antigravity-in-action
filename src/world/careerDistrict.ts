import * as THREE from 'three';
import {
  WORLD_ZONE_LAYOUT,
  type CollisionObstacle,
  type ExperienceItem,
  type NearbyJobPrompt,
  type ProfileData,
  type TimeOfDay,
} from '../types/world';
import {
  createRadialGlowTexture,
  disposeObject3D,
  getWorldTonePalette,
} from './materials';

export interface CareerDistrictAPI {
  group: THREE.Group;
  setTimeOfDay(time: TimeOfDay): void;
  update(elapsed: number, dt: number, playerPos: THREE.Vector3): void;
  highlightJob(jobIndex: number | null): void;
  isWalkable(x: number, z: number): boolean;
  clampWalkable(pos: THREE.Vector3): void;
  getCollisionObstacles(): CollisionObstacle[];
  getRaycastTargets(): THREE.Object3D[];
  getNearestJob(playerPos: THREE.Vector3, maxDist?: number): NearbyJobPrompt | null;
  getJobWorldPosition(jobIndex: number): THREE.Vector3 | null;
  dispose(): void;
}

interface JobTheme {
  shortName: string;
  color: string;
  accent: string;
}

const JOB_THEMES: readonly JobTheme[] = [
  { shortName: 'Univissta', color: '#38bdf8', accent: '#bae6fd' },
  { shortName: 'Zomato · Swiggy · Uber', color: '#f97316', accent: '#fed7aa' },
  { shortName: 'Fourth Partner', color: '#22c55e', accent: '#bbf7d0' },
  { shortName: 'TechIntelli', color: '#8b5cf6', accent: '#ddd6fe' },
  { shortName: 'EventTitans', color: '#ec4899', accent: '#fbcfe8' },
  { shortName: 'Amazon', color: '#fbbf24', accent: '#fef08a' },
  { shortName: 'Shining Sydney', color: '#eab308', accent: '#fef9c3' },
  { shortName: 'HelloFresh', color: '#06b6d4', accent: '#a5f3fc' },
  { shortName: 'Sydney Showground', color: '#ef4444', accent: '#fecaca' },
  { shortName: 'Merivale', color: '#c084fc', accent: '#f3e8ff' },
  { shortName: 'Accor Stadium', color: '#60a5fa', accent: '#dbeafe' },
  { shortName: 'The Star Sydney', color: '#fde047', accent: '#fef9c3' },
  { shortName: 'ICC Sydney', color: '#2dd4bf', accent: '#ccfbf1' },
  { shortName: 'Jim’s Mowing', color: '#4ade80', accent: '#dcfce7' },
];

const PLINTH_COLLIDER_RADIUS = 1.85;
const DEFAULT_INTERACT_RADIUS = 5.4;
const DECK_RAIL_MARGIN = 1.15;
const BRIDGE_RAIL_MARGIN = 0.85;

interface PavilionRuntime {
  jobIndex: number;
  item: ExperienceItem;
  theme: JobTheme;
  shortPeriod: string;
  worldPos: THREE.Vector3;
  group: THREE.Group;
  sculpturePivot: THREE.Group;
  baseGlowRing: THREE.Mesh;
  hoverPlate: THREE.Mesh;
  decalMat: THREE.MeshBasicMaterial;
  haloRing: THREE.Mesh;
  labelSprite: THREE.Sprite;
  labelBaseY: number;
  sculptureBaseY: number;
  animate: (elapsed: number, dt: number, activeAmt: number) => void;
  activeMix: number;
}

function getShortCompany(item: ExperienceItem, index: number): string {
  const preset = JOB_THEMES[index];
  if (preset) return preset.shortName;
  const cleaned = item.org.split('(')[0].split(',')[0].trim();
  return cleaned.length > 20 ? `${cleaned.slice(0, 18)}…` : cleaned;
}

function getShortPeriod(period: string): string {
  const main = period.split('·')[0].trim();
  if (main.includes('Present')) {
    const startYear = main.match(/\d{4}/)?.[0] ?? '';
    return startYear ? `${startYear}–Now` : 'Present';
  }
  const years = main.match(/\d{4}/g);
  if (years && years.length >= 2) {
    if (years[0] === years[1]) {
      const months = main.match(/Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec/g);
      if (months && months.length >= 2) return `${months[0]}–${months[1]} ${years[0]}`;
      return `${main}`;
    }
    return `${years[0]}–${years[1]}`;
  }
  return main;
}

function createPromenadeDeckTexture(theme: TimeOfDay = 'day'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (theme === 'day') {
      // Bright sunlit architectural limestone/concrete promenade deck
      ctx.fillStyle = '#e7ecf2';
      ctx.fillRect(0, 0, 512, 256);

      const grad = ctx.createRadialGradient(256, 128, 18, 256, 128, 270);
      grad.addColorStop(0, 'rgba(255, 252, 240, 0.72)');
      grad.addColorStop(0.55, 'rgba(214, 232, 248, 0.42)');
      grad.addColorStop(1, 'rgba(196, 212, 228, 0.25)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);

      ctx.strokeStyle = 'rgba(100, 128, 158, 0.22)';
      ctx.lineWidth = 1.5;
      for (let x = 0; x <= 512; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 256);
        ctx.stroke();
      }
      for (let y = 0; y <= 256; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(512, y);
        ctx.stroke();
      }

      // Warm sunlit sandstone center aisle highlight
      ctx.fillStyle = 'rgba(245, 198, 92, 0.18)';
      ctx.fillRect(0, 108, 512, 40);
    } else if (theme === 'dusk') {
      ctx.fillStyle = '#22324c';
      ctx.fillRect(0, 0, 512, 256);

      const grad = ctx.createRadialGradient(256, 128, 20, 256, 128, 260);
      grad.addColorStop(0, 'rgba(244, 154, 182, 0.22)');
      grad.addColorStop(0.55, 'rgba(129, 140, 248, 0.16)');
      grad.addColorStop(1, 'rgba(22, 28, 48, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);

      ctx.strokeStyle = 'rgba(196, 214, 255, 0.16)';
      ctx.lineWidth = 1.5;
      for (let x = 0; x <= 512; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 256);
        ctx.stroke();
      }
      for (let y = 0; y <= 256; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(512, y);
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(255, 209, 102, 0.08)';
      ctx.fillRect(0, 108, 512, 40);
    } else {
      ctx.fillStyle = '#13263b';
      ctx.fillRect(0, 0, 512, 256);

      const grad = ctx.createRadialGradient(256, 128, 20, 256, 128, 260);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
      grad.addColorStop(0.55, 'rgba(129, 140, 248, 0.14)');
      grad.addColorStop(1, 'rgba(10, 22, 38, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);

      ctx.strokeStyle = 'rgba(125, 211, 252, 0.16)';
      ctx.lineWidth = 1.5;
      for (let x = 0; x <= 512; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 256);
        ctx.stroke();
      }
      for (let y = 0; y <= 256; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(512, y);
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(255, 209, 102, 0.06)';
      ctx.fillRect(0, 108, 512, 40);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createRoundedRectShape(halfW: number, halfD: number, radius: number): THREE.Shape {
  const s = new THREE.Shape();
  const r = Math.min(radius, halfW, halfD);
  s.moveTo(-halfW + r, -halfD);
  s.lineTo(halfW - r, -halfD);
  s.quadraticCurveTo(halfW, -halfD, halfW, -halfD + r);
  s.lineTo(halfW, halfD - r);
  s.quadraticCurveTo(halfW, halfD, halfW - r, halfD);
  s.lineTo(-halfW + r, halfD);
  s.quadraticCurveTo(-halfW, halfD, -halfW, halfD - r);
  s.lineTo(-halfW, -halfD + r);
  s.quadraticCurveTo(-halfW, -halfD, -halfW + r, -halfD);
  return s;
}

function createJobLabelTexture(
  numberLabel: string,
  company: string,
  years: string,
  accentHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 148;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 148);

    // Rounded glass badge
    const x = 14;
    const y = 14;
    const w = 484;
    const h = 120;
    const r = 34;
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

    ctx.fillStyle = 'rgba(7, 16, 30, 0.86)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = accentHex;
    ctx.stroke();

    // Job number pill on left
    ctx.fillStyle = accentHex;
    const bx = 34;
    const by = 40;
    const bw = 82;
    const bh = 68;
    const br = 20;
    ctx.beginPath();
    ctx.moveTo(bx + br, by);
    ctx.lineTo(bx + bw - br, by);
    ctx.quadraticCurveTo(bx + bw, by, bx + bw, by + br);
    ctx.quadraticCurveTo(bx + bw, by + bh, bx + bw - br, by + bh);
    ctx.lineTo(bx + br, by + bh);
    ctx.quadraticCurveTo(bx, by + bh, bx, by + bh - br);
    ctx.quadraticCurveTo(bx, by, bx + br, by);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#07101e';
    ctx.font = '800 32px "Segoe UI", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(numberLabel, bx + bw / 2, by + bh / 2 + 1);

    // Company title
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 31px "Segoe UI", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(company, 134, 57, 344);

    // Years subtitle
    ctx.fillStyle = accentHex;
    ctx.font = '600 24px "Segoe UI", system-ui, -apple-system, sans-serif';
    ctx.fillText(years, 134, 98, 344);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBannerTexture(
  title: string,
  subtitle: string,
  accentHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 768, 160);
    const x = 16;
    const y = 16;
    const w = 736;
    const h = 128;
    const r = 42;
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

    ctx.fillStyle = 'rgba(7, 15, 29, 0.88)';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = accentHex;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 44px "Segoe UI", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 384, 62, 680);

    ctx.fillStyle = '#ffd166';
    ctx.font = '600 25px "Segoe UI", system-ui, -apple-system, sans-serif';
    ctx.fillText(subtitle, 384, 108, 680);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPillarLabelTexture(
  numStr: string,
  years: string,
  accentHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(8, 20, 38, 0.85)';
    ctx.fillRect(0, 0, 160, 256);

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 144, 240);

    // Subtle top glow bar
    ctx.fillStyle = accentHex;
    ctx.fillRect(24, 24, 112, 10);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 56px "Segoe UI", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(numStr, 80, 102);

    ctx.fillStyle = accentHex;
    ctx.font = '700 22px "Segoe UI", system-ui, -apple-system, sans-serif';
    ctx.fillText(years, 80, 174, 128);

    ctx.fillStyle = 'rgba(255, 209, 102, 0.9)';
    ctx.fillRect(40, 212, 80, 8);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function tagJobIndex(root: THREE.Object3D, jobIndex: number): void {
  root.traverse((obj) => {
    obj.userData.jobIndex = jobIndex;
  });
}

function buildJobSculpture(
  jobIndex: number,
  colorHex: string,
  accentHex: string,
): { group: THREE.Group; animate: (elapsed: number, dt: number, activeAmt: number) => void } {
  const g = new THREE.Group();
  const mainColor = new THREE.Color(colorHex);
  const accentColor = new THREE.Color(accentHex);

  const primaryMat = new THREE.MeshStandardMaterial({
    color: mainColor,
    emissive: mainColor,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.45,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: mainColor,
    emissiveIntensity: 1.15,
    roughness: 0.15,
    metalness: 0.2,
  });
  const slateMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.65,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.35,
    metalness: 0.15,
  });

  switch (jobIndex) {
    case 0: {
      // 1. Univissta (Gov Tech & Policy): Miniature classical dome + pillars + glowing data scroll
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.18, 0.22, 12), slateMat);
      base.position.y = 0.11;
      g.add(base);

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.85, 8), whiteMat);
        col.position.set(Math.cos(a) * 0.72, 0.64, Math.sin(a) * 0.72);
        g.add(col);
      }

      const cornice = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.12, 12), slateMat);
      cornice.position.y = 1.12;
      g.add(cornice);

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.76, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        primaryMat,
      );
      dome.position.y = 1.16;
      g.add(dome);

      const spire = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), glowMat);
      spire.position.y = 2.08;
      g.add(spire);

      // Orbiting data scroll ribbon
      const scroll = new THREE.Group();
      const scrollBody = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.65, 8), glowMat);
      scrollBody.rotation.z = Math.PI / 2;
      scrollBody.position.set(1.05, 1.0, 0);
      scroll.add(scrollBody);
      g.add(scroll);

      return {
        group: g,
        animate: (elapsed, _dt, activeAmt) => {
          scroll.rotation.y = elapsed * (1.2 + activeAmt * 0.8);
          scroll.position.y = Math.sin(elapsed * 2.5) * 0.14;
          spire.rotation.y = -elapsed * 1.8;
        },
      };
    }

    case 1: {
      // 2. Zomato/Swiggy/Uber (Cloud Kitchen Research): Hover-delivery pod + thermal box
      const pod = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.42, 1.55), slateMat);
      hull.position.y = 0.75;
      pod.add(hull);

      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.6, 4), primaryMat);
      nose.rotation.x = -Math.PI / 2;
      nose.rotation.z = Math.PI / 4;
      nose.position.set(0, 0.75, -1.02);
      pod.add(nose);

      // Orange thermal food delivery box on back
      const thermalBox = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.82, 0.92), primaryMat);
      thermalBox.position.set(0, 1.35, 0.25);
      pod.add(thermalBox);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.14, 0.96), glowMat);
      stripe.position.set(0, 1.36, 0.25);
      pod.add(stripe);

      // Twin hover thruster rings underneath
      const thrusterGeo = new THREE.TorusGeometry(0.28, 0.06, 8, 16);
      const tLeft = new THREE.Mesh(thrusterGeo, glowMat);
      tLeft.rotation.x = Math.PI / 2;
      tLeft.position.set(-0.5, 0.45, -0.35);
      pod.add(tLeft);

      const tRight = tLeft.clone();
      tRight.position.x = 0.5;
      pod.add(tRight);

      const tRear = tLeft.clone();
      tRear.position.set(0, 0.45, 0.55);
      pod.add(tRear);

      g.add(pod);
      return {
        group: g,
        animate: (elapsed, _dt, activeAmt) => {
          pod.position.y = Math.sin(elapsed * 2.8) * 0.18;
          pod.rotation.z = Math.sin(elapsed * 1.9) * (0.08 + activeAmt * 0.06);
          pod.rotation.y = elapsed * 0.6;
        },
      };
    }

    case 2: {
      // 3. Fourth Partner Energy (Solar & Wind): Tilted solar panel + spinning wind turbine
      const panelStand = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.72, 6), slateMat);
      panelStand.position.set(-0.48, 0.36, 0.25);
      g.add(panelStand);

      const panelFrame = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.08, 0.78), slateMat);
      panelFrame.position.set(-0.48, 0.78, 0.25);
      panelFrame.rotation.x = -0.5;
      panelFrame.rotation.z = 0.2;
      g.add(panelFrame);

      const solarCells = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.09, 0.66),
        new THREE.MeshStandardMaterial({
          color: 0x0284c7,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.75,
          roughness: 0.12,
          metalness: 0.8,
        }),
      );
      solarCells.position.copy(panelFrame.position);
      solarCells.rotation.copy(panelFrame.rotation);
      g.add(solarCells);

      // Wind turbine tower
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 1.95, 8), whiteMat);
      tower.position.set(0.45, 0.98, -0.2);
      g.add(tower);

      const hub = new THREE.Group();
      hub.position.set(0.45, 1.95, -0.05);
      const nacelle = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), glowMat);
      hub.add(nacelle);
      for (let i = 0; i < 3; i++) {
        const bladeWrap = new THREE.Group();
        bladeWrap.rotation.z = (i / 3) * Math.PI * 2;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.85, 0.04), whiteMat);
        blade.position.y = 0.45;
        bladeWrap.add(blade);
        hub.add(bladeWrap);
      }
      g.add(hub);

      // Tiny golden sun orb
      const sunOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xfde047 }),
      );
      sunOrb.position.set(-0.62, 1.85, -0.35);
      g.add(sunOrb);

      return {
        group: g,
        animate: (elapsed, dt, activeAmt) => {
          hub.rotation.z -= dt * (3.2 + activeAmt * 2.5);
          sunOrb.position.y = 1.85 + Math.sin(elapsed * 2.2) * 0.12;
        },
      };
    }

    case 3: {
      // 4. TechIntelli (Analytics & Ops): 3D ascending bar-chart crystal cluster
      const basePlate = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.12, 1.1), slateMat);
      basePlate.position.y = 0.06;
      g.add(basePlate);

      const heights = [0.55, 0.92, 1.38, 1.88];
      const bars: THREE.Mesh[] = [];
      heights.forEach((h, i) => {
        const mat = i === 3 ? glowMat : primaryMat;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.28, h, 0.28), mat);
        bar.position.set(-0.56 + i * 0.37, h * 0.5 + 0.12, 0);
        g.add(bar);
        bars.push(bar);
      });

      const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), glowMat);
      spark.position.set(0.55, 2.28, 0);
      g.add(spark);

      return {
        group: g,
        animate: (elapsed, _dt, activeAmt) => {
          bars.forEach((bar, i) => {
            const pulse = 1 + Math.sin(elapsed * 2.6 + i * 0.8) * (0.08 + activeAmt * 0.06);
            bar.scale.y = pulse;
          });
          spark.rotation.y = elapsed * 2.2;
          spark.position.y = 2.28 + Math.sin(elapsed * 3.0) * 0.14;
        },
      };
    }

    case 4: {
      // 5. EventTitans (Event SaaS): Floating glowing holographic ticket / arch
      const ticketGroup = new THREE.Group();
      const ticketBody = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.92, 0.12), primaryMat);
      ticketBody.position.y = 1.2;
      ticketGroup.add(ticketBody);

      const border = new THREE.Mesh(
        new THREE.BoxGeometry(1.68, 1.04, 0.07),
        new THREE.MeshBasicMaterial({ color: accentColor, transparent: true, opacity: 0.45 }),
      );
      border.position.y = 1.2;
      ticketGroup.add(border);

      // Stub notch dots
      for (const side of [-0.77, 0.77]) {
        const notch = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.18, 10), slateMat);
        notch.rotation.x = Math.PI / 2;
        notch.position.set(side, 1.2, 0);
        ticketGroup.add(notch);
      }

      // Holographic arch behind ticket
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(0.98, 0.06, 8, 28, Math.PI),
        glowMat,
      );
      arch.position.set(0, 0.52, -0.35);
      ticketGroup.add(arch);

      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), whiteMat);
      star.position.set(0, 1.2, 0.16);
      ticketGroup.add(star);

      g.add(ticketGroup);
      return {
        group: g,
        animate: (elapsed, _dt, activeAmt) => {
          ticketGroup.rotation.y = Math.sin(elapsed * 1.1) * 0.45 + elapsed * 0.35;
          ticketGroup.position.y = Math.sin(elapsed * 2.4) * (0.14 + activeAmt * 0.06);
          star.rotation.z = elapsed * 2.4;
        },
      };
    }

    case 5: {
      // 6. Amazon (Consumer Psychology & LTV): Stacked glowing parcel cubes + smile arc
      const boxMatA = new THREE.MeshStandardMaterial({
        color: 0xd97706,
        roughness: 0.45,
        metalness: 0.2,
      });
      const boxA = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.62, 0.72), boxMatA);
      boxA.position.set(-0.24, 0.35, 0.1);
      boxA.rotation.y = 0.25;
      g.add(boxA);

      const tapeA = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.64, 0.14), glowMat);
      tapeA.position.copy(boxA.position);
      tapeA.rotation.copy(boxA.rotation);
      g.add(tapeA);

      const boxB = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.68), primaryMat);
      boxB.position.set(0.32, 0.32, -0.18);
      boxB.rotation.y = -0.35;
      g.add(boxB);

      const topParcel = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.52, 0.58), glowMat);
      topParcel.position.set(0, 1.15, 0);
      g.add(topParcel);

      // Stylized floating smile arc underneath top parcel
      const smile = new THREE.Mesh(
        new THREE.TorusGeometry(0.85, 0.075, 8, 28, Math.PI * 0.78),
        new THREE.MeshBasicMaterial({ color: 0xfef08a }),
      );
      smile.rotation.z = Math.PI + Math.PI * 0.11;
      smile.position.set(0, 1.55, 0);
      g.add(smile);

      return {
        group: g,
        animate: (elapsed, _dt, activeAmt) => {
          topParcel.position.y = 1.15 + Math.sin(elapsed * 2.5) * 0.14;
          topParcel.rotation.y = elapsed * (0.9 + activeAmt * 0.8);
          smile.rotation.y = -elapsed * 0.55;
        },
      };
    }

    case 6: {
      // 7. Shining Sydney (Maintenance Contracting): Wrench silhouette + toolbox + beacon
      const toolbox = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.62, 0.7), primaryMat);
      toolbox.position.set(0, 0.34, 0.1);
      g.add(toolbox);

      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.1), slateMat);
      handle.position.set(0, 0.74, 0.1);
      g.add(handle);

      const wrenchPivot = new THREE.Group();
      wrenchPivot.position.set(0, 1.38, 0);
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.15, 0.14), whiteMat);
      wrenchPivot.add(shaft);

      const head = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.09, 8, 12, Math.PI * 1.45), glowMat);
      head.position.y = 0.62;
      head.rotation.z = Math.PI * 0.78;
      wrenchPivot.add(head);

      wrenchPivot.rotation.z = -0.35;
      g.add(wrenchPivot);

      const beacon = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 0.38, 8),
        new THREE.MeshBasicMaterial({ color: 0xfef08a }),
      );
      beacon.position.set(0.52, 0.84, -0.18);
      g.add(beacon);

      return {
        group: g,
        animate: (elapsed, _dt, activeAmt) => {
          wrenchPivot.rotation.y = elapsed * (1.2 + activeAmt * 0.9);
          wrenchPivot.position.y = 1.38 + Math.sin(elapsed * 2.4) * 0.12;
          beacon.scale.setScalar(0.88 + Math.sin(elapsed * 5.0) * 0.18);
        },
      };
    }

    case 7: {
      // 8. HelloFresh (Cold-Chain Logistics): Frosted icy crystal crate + snowflake halo
      const iceMat = new THREE.MeshStandardMaterial({
        color: 0x67e8f9,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.75,
        roughness: 0.08,
        metalness: 0.25,
        transparent: true,
        opacity: 0.88,
      });
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.92, 1.05), iceMat);
      crate.position.y = 0.98;
      g.add(crate);

      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.36, 0),
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
      );
      core.position.y = 0.98;
      g.add(core);

      // 6-point snowflake halo floating above
      const flake = new THREE.Group();
      flake.position.y = 1.98;
      for (let i = 0; i < 3; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.07, 0.07), whiteMat);
        spoke.rotation.y = (i / 3) * Math.PI;
        flake.add(spoke);
      }
      g.add(flake);

      return {
        group: g,
        animate: (elapsed, _dt, activeAmt) => {
          crate.rotation.y = elapsed * 0.55;
          crate.position.y = 0.98 + Math.sin(elapsed * 2.2) * 0.1;
          core.rotation.y = -elapsed * 1.6;
          flake.rotation.y = -elapsed * (1.5 + activeAmt * 1.2);
        },
      };
    }

    case 8: {
      // 9. Sydney Showground (Live Events & Carpet): Rolled red carpet + truss frame
      const carpet = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 1.8), primaryMat);
      carpet.position.set(0, 0.08, 0.18);
      g.add(carpet);

      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.98, 12), primaryMat);
      roll.rotation.z = Math.PI / 2;
      roll.position.set(0, 0.28, 0.95);
      g.add(roll);

      // Truss legs + top crossbar
      for (const side of [-0.72, 0.72]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.85, 0.14), slateMat);
        leg.position.set(side, 0.92, -0.35);
        g.add(leg);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.18, 0.18), slateMat);
      beam.position.set(0, 1.82, -0.35);
      g.add(beam);

      // Overhead show lamps
      const lamps: THREE.Mesh[] = [];
      for (const lx of [-0.45, 0, 0.45]) {
        const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), glowMat);
        lamp.position.set(lx, 1.6, -0.2);
        g.add(lamp);
        lamps.push(lamp);
      }

      return {
        group: g,
        animate: (elapsed, _dt, activeAmt) => {
          lamps.forEach((lamp, i) => {
            lamp.rotation.y = elapsed * 2.0 + i;
            lamp.scale.setScalar(0.9 + Math.sin(elapsed * 4 + i * 1.4) * (0.14 + activeAmt * 0.1));
          });
        },
      };
    }

    case 9: {
      // 10. Merivale (Party Referee): Velvet rope posts + glowing "Stop / Peace" orb
      const posts = [-0.72, 0.72];
      for (const px of posts) {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.08, 0.98, 8),
          new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.8, roughness: 0.25 }),
        );
        post.position.set(px, 0.49, 0.25);
        g.add(post);

        const cap = new THREE.Mesh(
          new THREE.SphereGeometry(0.12, 10, 10),
          new THREE.MeshStandardMaterial({ color: 0xfde047, metalness: 0.7, roughness: 0.2 }),
        );
        cap.position.set(px, 1.0, 0.25);
        g.add(cap);
      }

      // Curved velvet rope between posts
      const rope = new THREE.Mesh(
        new THREE.TorusGeometry(0.76, 0.055, 8, 24, Math.PI * 0.88),
        new THREE.MeshStandardMaterial({ color: 0xe11d48, emissive: 0x9f1239, emissiveIntensity: 0.45 }),
      );
      rope.rotation.z = Math.PI + Math.PI * 0.06;
      rope.position.set(0, 0.95, 0.25);
      g.add(rope);

      // Floating glowing Peace / Calm orb
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 16, 16),
        glowMat,
      );
      orb.position.set(0, 1.48, -0.15);
      g.add(orb);

      const eqRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.72, 0.05, 8, 32),
        new THREE.MeshBasicMaterial({ color: 0xa5f3fc }),
      );
      eqRing.position.set(0, 1.48, -0.15);
      g.add(eqRing);

      return {
        group: g,
        animate: (elapsed, _dt, activeAmt) => {
          orb.position.y = 1.48 + Math.sin(elapsed * 2.0) * 0.1;
          eqRing.position.y = orb.position.y;
          eqRing.rotation.x = Math.sin(elapsed * 1.1) * 0.65;
          eqRing.rotation.y = elapsed * (1.2 + activeAmt * 0.9);
        },
      };
    }

    case 10: {
      // 11. Accor Stadium (Stage Builder): Curved stadium arch + spotlight beams
      const stageDeck = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 1.0), slateMat);
      stageDeck.position.y = 0.16;
      g.add(stageDeck);

      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(1.06, 0.11, 10, 32, Math.PI),
        whiteMat,
      );
      arch.position.set(0, 0.22, -0.18);
      g.add(arch);

      const archGlow = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.05, 8, 32, Math.PI),
        glowMat,
      );
      archGlow.position.set(0, 0.22, -0.18);
      g.add(archGlow);

      const beamMat = new THREE.MeshBasicMaterial({
        color: 0x93c5fd,
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const beamL = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.9, 10, 1, true), beamMat);
      beamL.position.set(-0.45, 1.25, 0.1);
      beamL.rotation.z = -0.35;
      g.add(beamL);

      const beamR = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.9, 10, 1, true), beamMat);
      beamR.position.set(0.45, 1.25, 0.1);
      beamR.rotation.z = 0.35;
      g.add(beamR);

      return {
        group: g,
        animate: (elapsed, _dt, activeAmt) => {
          beamL.rotation.z = -0.35 + Math.sin(elapsed * 1.9) * (0.28 + activeAmt * 0.15);
          beamR.rotation.z = 0.35 - Math.sin(elapsed * 1.9 + 0.8) * (0.28 + activeAmt * 0.15);
        },
      };
    }

    case 11: {
      // 12. The Star Sydney (Culinary Sanitation): Golden plate stack + shimmering bubbles
      const platesGroup = new THREE.Group();
      const goldMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xca8a04,
        emissiveIntensity: 0.55,
        roughness: 0.12,
        metalness: 0.88,
      });

      for (let i = 0; i < 4; i++) {
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.68 - i * 0.04, 0.52 - i * 0.04, 0.1, 16), goldMat);
        plate.position.y = 0.18 + i * 0.16;
        platesGroup.add(plate);
      }

      const heroPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.48, 0.08, 18), glowMat);
      heroPlate.position.set(0, 1.18, 0);
      heroPlate.rotation.x = 0.5;
      platesGroup.add(heroPlate);
      g.add(platesGroup);

      // Rising shimmering bubbles
      const bubbles: Array<{ mesh: THREE.Mesh; offset: number; x: number; z: number }> = [];
      const bubbleMat = new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        emissive: 0x7dd3fc,
        emissiveIntensity: 0.8,
        roughness: 0.05,
        transparent: true,
        opacity: 0.65,
      });
      for (let i = 0; i < 5; i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.11 + (i % 2) * 0.05, 10, 10), bubbleMat);
        const angle = (i / 5) * Math.PI * 2;
        const bx = Math.cos(angle) * 0.68;
        const bz = Math.sin(angle) * 0.68;
        g.add(b);
        bubbles.push({ mesh: b, offset: i * 0.2, x: bx, z: bz });
      }

      return {
        group: g,
        animate: (elapsed) => {
          heroPlate.rotation.y = elapsed * 1.4;
          bubbles.forEach((b) => {
            const cycle = (elapsed * 0.55 + b.offset) % 1;
            b.mesh.position.set(b.x, 0.5 + cycle * 1.85, b.z);
            b.mesh.scale.setScalar(0.65 + Math.sin(cycle * Math.PI) * 0.55);
          });
        },
      };
    }

    case 12: {
      // 13. ICC Sydney (Facilities Optimization): Mirror-shine prism pillar + sparkle motes
      const prismMat = new THREE.MeshStandardMaterial({
        color: 0x5eead4,
        emissive: 0x14b8a6,
        emissiveIntensity: 0.72,
        roughness: 0.06,
        metalness: 0.92,
      });
      const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), prismMat);
      prism.scale.set(0.85, 1.85, 0.85);
      prism.position.y = 1.28;
      g.add(prism);

      const sparkleRing = new THREE.Group();
      sparkleRing.position.y = 1.25;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const mote = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.11, 0),
          new THREE.MeshBasicMaterial({ color: 0xffffff }),
        );
        mote.position.set(Math.cos(a) * 0.98, Math.sin(a * 2) * 0.35, Math.sin(a) * 0.98);
        sparkleRing.add(mote);
      }
      g.add(sparkleRing);

      return {
        group: g,
        animate: (elapsed, _dt, activeAmt) => {
          prism.rotation.y = elapsed * (0.9 + activeAmt * 0.9);
          prism.position.y = 1.28 + Math.sin(elapsed * 2.2) * 0.12;
          sparkleRing.rotation.y = -elapsed * 1.4;
        },
      };
    }

    default: {
      // 14. Jim’s Mowing (Direct Marketing): Spinning compass / flyer card + floating lawn ring
      const lawnRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.85, 0.16, 10, 28),
        new THREE.MeshStandardMaterial({
          color: 0x22c55e,
          emissive: 0x15803d,
          emissiveIntensity: 0.45,
          roughness: 0.6,
        }),
      );
      lawnRing.rotation.x = Math.PI / 2;
      lawnRing.position.y = 0.25;
      g.add(lawnRing);

      // Angled crisp flyer card hovering inside
      const flyerGroup = new THREE.Group();
      flyerGroup.position.y = 1.25;
      const flyer = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.12, 0.08), whiteMat);
      flyer.rotation.z = -0.18;
      flyerGroup.add(flyer);

      const headerBar = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.2, 0.1), primaryMat);
      headerBar.position.set(0.06, 0.32, 0);
      headerBar.rotation.z = -0.18;
      flyerGroup.add(headerBar);

      const ctaDot = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.1), glowMat);
      ctaDot.position.set(-0.04, -0.25, 0);
      ctaDot.rotation.z = -0.18;
      flyerGroup.add(ctaDot);
      g.add(flyerGroup);

      // Compass needle spinning around top
      const compass = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.65, 4), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
      compass.rotation.z = -Math.PI / 2;
      compass.position.set(0, 2.08, 0);
      g.add(compass);

      return {
        group: g,
        animate: (elapsed, _dt, activeAmt) => {
          flyerGroup.rotation.y = elapsed * (1.1 + activeAmt * 0.8);
          flyerGroup.position.y = 1.25 + Math.sin(elapsed * 2.5) * 0.12;
          compass.rotation.y = -elapsed * 2.6;
        },
      };
    }
  }
}

export function createCareerDistrict(
  scene: THREE.Scene,
  profile: ProfileData,
): CareerDistrictAPI {
  const layout = WORLD_ZONE_LAYOUT.careerPromenade;
  const deckZ = layout.deckCenter.z;
  const halfW = layout.deckHalfWidth;
  const halfD = layout.deckHalfDepth;
  const deckMinZ = deckZ - halfD;
  const deckMaxZ = deckZ + halfD;
  const bridgeMinZ = layout.bridgeEndZ;
  const bridgeMaxZ = layout.bridgeStartZ;
  const bridgeHW = layout.bridgeHalfWidth;

  const group = new THREE.Group();
  group.name = 'career-promenade-district';
  scene.add(group);

  // Filter strictly to the 14 real career jobs (exclude Education entries)
  const jobs = profile.experience
    .filter((exp) => !exp.role.startsWith('Education ·'))
    .slice(0, 14);

  // Default initial visuals to bright sunlit Day (zero dark flash on startup!)
  const initialTone = getWorldTonePalette('day');
  let activeTime: TimeOfDay = 'day';

  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.35 * initialTone.glowEmissiveScale,
    roughness: 0.24,
  });
  const goldGlowMat = new THREE.MeshStandardMaterial({
    color: 0xf5c542,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.2 * initialTone.glowEmissiveScale,
    roughness: 0.24,
  });
  const railPostMat = new THREE.MeshStandardMaterial({
    color: initialTone.curbPost,
    roughness: 0.56,
    metalness: 0.2,
  });
  const railGlassMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.28,
    roughness: 0.1,
    metalness: 0.15,
    side: THREE.DoubleSide,
  });

  // ---- 1. Sunlit Skybridge connecting Main Island to Career Promenade ----
  const bridgeLen = bridgeMaxZ - bridgeMinZ;
  const bridgeCenterZ = (bridgeMinZ + bridgeMaxZ) * 0.5;
  const bridgeDeckMat = new THREE.MeshStandardMaterial({
    color: initialTone.promenadeBridge,
    roughness: 0.64,
    metalness: 0.12,
  });
  const bridgeDeck = new THREE.Mesh(
    new THREE.BoxGeometry(bridgeHW * 2, 0.9, bridgeLen + 1.2),
    bridgeDeckMat,
  );
  bridgeDeck.position.set(0, -0.42, bridgeCenterZ);
  bridgeDeck.receiveShadow = true;
  group.add(bridgeDeck);

  // Bridge underside keel + antigravity strip
  const bridgeKeelMat = new THREE.MeshStandardMaterial({
    color: initialTone.promenadeKeel,
    roughness: 0.85,
    metalness: 0.1,
  });
  const bridgeKeel = new THREE.Mesh(
    new THREE.BoxGeometry(bridgeHW * 1.4, 0.85, bridgeLen - 0.5),
    bridgeKeelMat,
  );
  bridgeKeel.position.set(0, -1.25, bridgeCenterZ);
  group.add(bridgeKeel);

  for (const side of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, bridgeLen + 1.2), glowMat);
    strip.position.set(side * (bridgeHW - 0.12), 0.1, bridgeCenterZ);
    group.add(strip);

    // Sleek glowing glass rail
    const railPane = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.05, bridgeLen + 0.6), railGlassMat);
    railPane.position.set(side * (bridgeHW - 0.08), 0.62, bridgeCenterZ);
    group.add(railPane);

    const handrail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, bridgeLen + 0.6), glowMat);
    handrail.position.set(side * (bridgeHW - 0.08), 1.18, bridgeCenterZ);
    group.add(handrail);
  }

  // Forward-pointing glowing chevrons leading north onto the Career Promenade
  const bridgeChevrons: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const chev = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.34), goldGlowMat);
    chev.position.set(0, 0.07, bridgeMaxZ - 1.8 - i * 2.8);
    group.add(chev);
    bridgeChevrons.push(chev);
  }

  // ---- 2. Grand Entrance Portal Arch at Promenade Mouth ----
  const archZ = bridgeMinZ - 0.4;
  const archGroup = new THREE.Group();
  archGroup.position.set(0, 0, archZ);
  group.add(archGroup);

  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.95, 7.6, 0.95), railPostMat);
    pylon.position.set(side * 5.6, 3.8, 0);
    pylon.castShadow = true;
    archGroup.add(pylon);

    const pylonAccent = new THREE.Mesh(new THREE.BoxGeometry(0.24, 7.0, 1.04), glowMat);
    pylonAccent.position.set(side * 5.6, 3.8, 0);
    archGroup.add(pylonAccent);

    const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), goldGlowMat);
    crown.position.set(side * 5.6, 8.2, 0);
    archGroup.add(crown);
  }

  const portalArch = new THREE.Mesh(
    new THREE.TorusGeometry(5.6, 0.3, 12, 40, Math.PI),
    glowMat,
  );
  portalArch.position.set(0, 6.2, 0);
  archGroup.add(portalArch);

  const bannerTex = createBannerTexture(
    '14-JOB CAREER PROMENADE',
    'INDIA · REMOTE · SYDNEY  ·  CLICK OR PRESS [E]',
    '#38bdf8',
  );
  const bannerSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: bannerTex, transparent: true, depthWrite: false }),
  );
  bannerSprite.scale.set(14.0, 2.9, 1);
  bannerSprite.position.set(0, 13.0, 0);
  archGroup.add(bannerSprite);

  // ---- 3. Main Floating Promenade Deck (Rounded Sky-Platform) ----
  const cornerRadius = 5.0;
  // Pre-synthesize all 3 deck textures once so switching Day/Dusk/Night never leaks or reallocates
  const deckTextures: Record<TimeOfDay, THREE.CanvasTexture> = {
    day: createPromenadeDeckTexture('day'),
    dusk: createPromenadeDeckTexture('dusk'),
    night: createPromenadeDeckTexture('night'),
  };
  const deckShape = createRoundedRectShape(halfW, halfD, cornerRadius);
  const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
    depth: 2.2,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.45,
    bevelThickness: 0.4,
  });
  deckGeo.rotateX(Math.PI / 2);
  // Normalize UVs across top deck so procedural grid texture maps neatly
  const uvAttr = deckGeo.attributes.uv;
  const posAttr = deckGeo.attributes.position;
  for (let i = 0; i < uvAttr.count; i++) {
    const px = posAttr.getX(i);
    const pz = posAttr.getZ(i);
    uvAttr.setXY(i, (px + halfW) / (halfW * 2), (pz + halfD) / (halfD * 2));
  }
  uvAttr.needsUpdate = true;

  const deckMat = new THREE.MeshStandardMaterial({
    map: deckTextures.day,
    roughness: 0.68,
    metalness: 0.08,
  });
  const deckMesh = new THREE.Mesh(deckGeo, deckMat);
  // Align flat top face (y = +0.4 local due to bevelThickness) flush with world y = -0.02
  deckMesh.position.set(0, -0.42, deckZ);
  deckMesh.receiveShadow = true;
  group.add(deckMesh);

  // Tapered underside rocky/sci-fi hull keels
  const hullMat = new THREE.MeshStandardMaterial({
    color: initialTone.undersideRock,
    roughness: 0.88,
    metalness: 0.08,
    flatShading: true,
  });
  for (const hx of [-18, 0, 18]) {
    const keel = new THREE.Mesh(new THREE.ConeGeometry(hx === 0 ? 12.5 : 8.8, 12.5, 8), hullMat);
    keel.rotation.x = Math.PI;
    keel.position.set(hx, -8.2, deckZ);
    group.add(keel);

    const thrusterRing = new THREE.Mesh(
      new THREE.TorusGeometry(hx === 0 ? 6.2 : 4.2, 0.28, 8, 32),
      hx === 0 ? goldGlowMat : glowMat,
    );
    thrusterRing.rotation.x = Math.PI / 2;
    thrusterRing.position.set(hx, -7.8, deckZ);
    group.add(thrusterRing);
  }

  // Glowing perimeter rim posts + low light orbs around the promenade deck
  const postPositions: Array<[number, number]> = [];
  for (let x = -halfW + 4; x <= halfW - 4; x += 10) {
    postPositions.push([x, deckMinZ + 0.55]); // North rim
    if (Math.abs(x) > bridgeHW + 1.5) {
      postPositions.push([x, deckMaxZ - 0.55]); // South rim (skip bridge opening)
    }
  }
  for (let z = deckMinZ + 5; z <= deckMaxZ - 5; z += 9) {
    postPositions.push([-halfW + 0.55, z]);
    postPositions.push([halfW - 0.55, z]);
  }
  for (const [px, pz] of postPositions) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.15, 0.36), railPostMat);
    post.position.set(px, 0.58, pz);
    group.add(post);

    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), glowMat);
    orb.position.set(px, 1.32, pz);
    group.add(orb);
  }

  // Subtle inlaid crescent walkway strip linking the whole gallery
  const centerRibbonMat = new THREE.MeshStandardMaterial({
    color: initialTone.promenadeRibbon,
    emissive: initialTone.promenadeRibbonEmissive,
    emissiveIntensity: 0.14,
    roughness: 0.55,
  });
  const centerRibbon = new THREE.Mesh(
    new THREE.BoxGeometry(halfW * 1.72, 0.06, 2.2),
    centerRibbonMat,
  );
  centerRibbon.position.set(0, 0.02, deckZ);
  group.add(centerRibbon);

  // Subtle floating Hyderabad <-> Sydney connecting orbital arc high overhead (zero view clutter!)
  const overheadGroup = new THREE.Group();
  overheadGroup.position.set(0, 12.2, deckZ);
  group.add(overheadGroup);

  const overheadArc = new THREE.Mesh(
    new THREE.TorusGeometry(13.5, 0.14, 10, 48, Math.PI),
    goldGlowMat,
  );
  overheadArc.rotation.y = Math.PI * 0.0;
  overheadGroup.add(overheadArc);

  const arcTraveler = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  overheadGroup.add(arcTraveler);

  // Twin glowing node anchors at West (India) & East (Sydney) ends of arc
  for (const [ax, col] of [[-13.5, 0xf97316], [13.5, 0x2dd4bf]] as const) {
    const node = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.55, 0),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.4 }),
    );
    node.position.set(ax, 0, 0);
    overheadGroup.add(node);
  }

  // Soft chapter floor marker badges (small sleek labels for Era orientation)
  const indiaBannerTex = createBannerTexture(
    'INDIA & REMOTE · JOBS 01–06',
    'GOV TECH · CLOUD KITCHEN · ENERGY · ANALYTICS · SAAS · AMAZON',
    '#f97316',
  );
  const indiaPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 3.2),
    new THREE.MeshBasicMaterial({ map: indiaBannerTex, transparent: true, depthWrite: false }),
  );
  indiaPlate.rotation.x = -Math.PI / 2;
  indiaPlate.position.set(0, 0.06, -61.8);
  group.add(indiaPlate);

  const sydneyBannerTex = createBannerTexture(
    'SYDNEY ERA · JOBS 07–14',
    'TRADES · COLD-CHAIN · LIVE EVENTS · STADIUM · HOSPITALITY · FIELD OPS',
    '#2dd4bf',
  );
  const sydneyPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(17, 3.2),
    new THREE.MeshBasicMaterial({ map: sydneyBannerTex, transparent: true, depthWrite: false }),
  );
  sydneyPlate.rotation.x = -Math.PI / 2;
  sydneyPlate.position.set(0, 0.06, -72.0);
  group.add(sydneyPlate);

  // ---- 4. Ambient Promenade Light ----
  const promLight = new THREE.PointLight(0x38bdf8, 45 * initialTone.pointLightScale, 58, 1.3);
  promLight.position.set(0, 12, deckZ);
  group.add(promLight);

  // Shared plinth material so Day/Dusk/Night updates all 14 job pedestals in one step
  const sharedPlinthMat = new THREE.MeshStandardMaterial({
    color: initialTone.promenadePlinth,
    roughness: 0.52,
    metalness: 0.16,
  });
  const pillarSideMats: THREE.MeshStandardMaterial[] = [];
  const pillarFaceMats: THREE.MeshStandardMaterial[] = [];
  const hoverPlateMats: THREE.MeshStandardMaterial[] = [];

  // ---- 5. Build All 14 Unique Job Pavilions ----
  const pavilions: PavilionRuntime[] = [];
  const raycastTargets: THREE.Object3D[] = [];
  const obstacles: CollisionObstacle[] = [];
  const glowTex = createRadialGlowTexture(
    'rgba(255,255,255,0.85)',
    'rgba(56,189,248,0.35)',
    'rgba(0,0,0,0)',
    128,
  );

  // Non-overlapping 2-row amphitheater layout:
  // South row: 6 jobs (#01–#06 India & Remote) with generous central aisle opening at x=0
  // North row: 8 jobs (#07–#14 Sydney Era) curving smoothly along the north vista
  const pavilionPositions: THREE.Vector3[] = [];
  const southXs = [-27.5, -16.5, -5.5, 5.5, 16.5, 27.5];
  for (const x of southXs) {
    const curve = Math.pow(Math.abs(x) / 27.5, 2) * 2.6;
    pavilionPositions.push(new THREE.Vector3(x, 0, -66.2 + curve));
  }
  const northXs = [-31.5, -22.5, -13.5, -4.5, 4.5, 13.5, 22.5, 31.5];
  for (const x of northXs) {
    const curve = Math.pow(Math.abs(x) / 31.5, 2) * 3.4;
    pavilionPositions.push(new THREE.Vector3(x, 0, -79.4 + curve));
  }

  jobs.forEach((item, index) => {
    const pos = pavilionPositions[index] ?? new THREE.Vector3(0, 0, deckZ);
    const theme = JOB_THEMES[index] ?? {
      shortName: getShortCompany(item, index),
      color: '#38bdf8',
      accent: '#bae6fd',
    };
    const numLabel = `#${String(index + 1).padStart(2, '0')}`;
    const shortCompany = getShortCompany(item, index);
    const shortPeriod = getShortPeriod(item.period);
    const colorObj = new THREE.Color(theme.color);

    const pGroup = new THREE.Group();
    pGroup.name = `job-pavilion-${index + 1}`;
    pGroup.position.copy(pos);
    group.add(pGroup);

    // Base glow decal on deck (softer in bright Day to avoid white additive glare)
    const decalMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: colorObj,
      transparent: true,
      opacity: 0.42 * initialTone.haloOpacityScale,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 5.1), decalMat);
    decal.rotation.x = -Math.PI / 2;
    decal.position.y = 0.05;
    pGroup.add(decal);

    // Outer ground selection / proximity ring
    const baseGlowRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.15, 0.09, 8, 32),
      new THREE.MeshStandardMaterial({
        color: colorObj,
        emissive: colorObj,
        emissiveIntensity: initialTone.glowEmissiveScale,
        roughness: 0.24,
      }),
    );
    baseGlowRing.rotation.x = Math.PI / 2;
    baseGlowRing.position.y = 0.09;
    pGroup.add(baseGlowRing);

    // Sleek octagonal plinth base
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.85, 0.72, 8),
      sharedPlinthMat,
    );
    plinth.position.y = 0.36;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    pGroup.add(plinth);

    // Floating glowing hover disc above plinth where sculpture levitates
    const hoverPlateMat = new THREE.MeshStandardMaterial({
      color: colorObj,
      emissive: colorObj,
      emissiveIntensity: 0.85 * initialTone.glowEmissiveScale,
      roughness: 0.24,
      metalness: 0.4,
    });
    hoverPlateMats.push(hoverPlateMat);
    const hoverPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(1.22, 1.08, 0.16, 16),
      hoverPlateMat,
    );
    hoverPlate.position.y = 1.02;
    pGroup.add(hoverPlate);

    // Rotating subtle orbital halo around plinth waist
    const haloRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.78, 0.045, 8, 32),
      new THREE.MeshBasicMaterial({
        color: theme.accent,
        transparent: true,
        opacity: 0.55,
      }),
    );
    haloRing.rotation.x = Math.PI / 2;
    haloRing.position.y = 1.02;
    pGroup.add(haloRing);

    // Compact holographic Year / #XX Pillar beside plinth (angled slightly toward visitor)
    const pillarTex = createPillarLabelTexture(numLabel, shortPeriod, theme.color);
    const pillarSideMat = new THREE.MeshStandardMaterial({
      color: initialTone.promenadePlinth,
      emissive: colorObj,
      emissiveIntensity: 0.22 * initialTone.glowEmissiveScale,
      roughness: 0.42,
      metalness: 0.22,
    });
    const pillarFaceMat = new THREE.MeshStandardMaterial({
      map: pillarTex,
      emissive: colorObj,
      emissiveIntensity: 0.28 * initialTone.glowEmissiveScale,
      roughness: 0.3,
    });
    pillarSideMats.push(pillarSideMat);
    pillarFaceMats.push(pillarFaceMat);
    const pillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 1.25, 0.16),
      [pillarSideMat, pillarSideMat, pillarSideMat, pillarSideMat, pillarFaceMat, pillarFaceMat],
    );
    pillar.position.set(1.48, 1.48, 0.88);
    pillar.rotation.y = -0.35;
    pGroup.add(pillar);

    // Unique 3D Job Sculpture
    const sculptureBuilt = buildJobSculpture(index, theme.color, theme.accent);
    const sculpturePivot = new THREE.Group();
    const sculptureBaseY = 1.18;
    sculpturePivot.position.y = sculptureBaseY;
    sculpturePivot.add(sculptureBuilt.group);
    pGroup.add(sculpturePivot);

    // Crisp floating label sign
    const labelTex = createJobLabelTexture(numLabel, shortCompany, shortPeriod, theme.color);
    const labelSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: labelTex, transparent: true, depthWrite: false }),
    );
    const labelBaseY = 4.65;
    labelSprite.scale.set(5.2, 1.5, 1);
    labelSprite.position.set(0, labelBaseY, 0);
    pGroup.add(labelSprite);

    // Generous invisible hit cylinder for effortless mouse/touch raycasting
    const hitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.1, 5.2, 10),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitMesh.position.y = 2.6;
    pGroup.add(hitMesh);

    tagJobIndex(pGroup, index);
    raycastTargets.push(pGroup);
    obstacles.push({ x: pos.x, z: pos.z, radius: PLINTH_COLLIDER_RADIUS });

    pavilions.push({
      jobIndex: index,
      item,
      theme,
      shortPeriod,
      worldPos: pos.clone(),
      group: pGroup,
      sculpturePivot,
      baseGlowRing,
      hoverPlate,
      decalMat,
      haloRing,
      labelSprite,
      labelBaseY,
      sculptureBaseY,
      animate: sculptureBuilt.animate,
      activeMix: 0,
    });
  });

  let highlightedJobIndex: number | null = null;

  return {
    group,

    setTimeOfDay(time: TimeOfDay): void {
      activeTime = time;
      const tone = getWorldTonePalette(time);
      const isDay = time === 'day';

      const nextDeckTex = deckTextures[time];
      if (deckMat.map !== nextDeckTex) {
        deckMat.map = nextDeckTex;
        deckMat.needsUpdate = true;
      }
      deckMat.roughness = isDay ? 0.68 : 0.56;
      deckMat.metalness = isDay ? 0.08 : 0.25;

      bridgeDeckMat.color.set(tone.promenadeBridge);
      bridgeDeckMat.roughness = isDay ? 0.64 : 0.42;
      bridgeDeckMat.metalness = isDay ? 0.12 : 0.48;
      bridgeKeelMat.color.set(tone.promenadeKeel);
      hullMat.color.set(tone.undersideRock);

      railPostMat.color.set(tone.curbPost);
      railPostMat.roughness = isDay ? 0.56 : 0.4;
      railPostMat.metalness = isDay ? 0.2 : 0.72;
      railGlassMat.opacity = isDay ? 0.28 : 0.18;

      centerRibbonMat.color.set(tone.promenadeRibbon);
      centerRibbonMat.emissive.set(tone.promenadeRibbonEmissive);
      centerRibbonMat.emissiveIntensity = isDay ? 0.14 : 0.35;

      sharedPlinthMat.color.set(tone.promenadePlinth);
      sharedPlinthMat.roughness = isDay ? 0.52 : 0.34;
      sharedPlinthMat.metalness = isDay ? 0.16 : 0.62;

      glowMat.emissiveIntensity = 1.35 * tone.glowEmissiveScale;
      goldGlowMat.emissiveIntensity = 1.2 * tone.glowEmissiveScale;
      promLight.intensity = 45 * tone.pointLightScale;

      for (const m of hoverPlateMats) {
        m.emissiveIntensity = 0.85 * tone.glowEmissiveScale;
      }
      for (const m of pillarSideMats) {
        m.color.set(tone.promenadePlinth);
        m.emissiveIntensity = 0.22 * tone.glowEmissiveScale;
      }
      for (const m of pillarFaceMats) {
        m.emissiveIntensity = 0.28 * tone.glowEmissiveScale;
      }
      for (const p of pavilions) {
        p.decalMat.opacity = 0.42 * tone.haloOpacityScale;
      }
    },

    update(elapsed: number, dt: number, playerPos: THREE.Vector3): void {
      // Animate bridge guidance chevrons moving north toward promenade
      bridgeChevrons.forEach((c, idx) => {
        const wave = Math.sin(elapsed * 4.2 - idx * 0.9);
        const s = 0.92 + wave * 0.14;
        c.scale.set(s, 1, 1);
        c.position.y = 0.07 + Math.max(0, wave) * 0.03;
      });

      // Animate overhead Hyderabad <-> Sydney arc traveler dot
      const t = (Math.sin(elapsed * 0.55) + 1) * 0.5;
      const angle = t * Math.PI;
      arcTraveler.position.set(Math.cos(angle) * 13.5, Math.sin(angle) * 13.5, 0);

      // Update every job pavilion
      for (const p of pavilions) {
        const dist = Math.hypot(playerPos.x - p.worldPos.x, playerPos.z - p.worldPos.z);
        const isNear = dist <= DEFAULT_INTERACT_RADIUS;
        const isActive = highlightedJobIndex === p.jobIndex || isNear;
        const targetMix = isActive ? 1 : 0;
        p.activeMix = THREE.MathUtils.lerp(p.activeMix, targetMix, Math.min(1, dt * 7));

        const bob = Math.sin(elapsed * 1.9 + p.jobIndex * 0.7) * 0.11;
        p.hoverPlate.position.y = 1.02 + bob + p.activeMix * 0.14;
        p.sculpturePivot.position.y = p.sculptureBaseY + bob + p.activeMix * 0.2;
        p.sculpturePivot.scale.setScalar(1 + p.activeMix * 0.14);

        p.haloRing.position.y = p.hoverPlate.position.y;
        p.haloRing.rotation.z = elapsed * (0.8 + p.activeMix * 1.2);
        p.haloRing.scale.setScalar(1 + p.activeMix * 0.16);

        p.baseGlowRing.scale.setScalar(1 + p.activeMix * 0.18 + Math.sin(elapsed * 3.5 + p.jobIndex) * 0.03 * p.activeMix);
        const ringMat = p.baseGlowRing.material as THREE.MeshStandardMaterial;
        const glowScale = getWorldTonePalette(activeTime).glowEmissiveScale;
        ringMat.emissiveIntensity = (0.85 + p.activeMix * 1.6) * glowScale;

        p.labelSprite.position.y = p.labelBaseY + bob * 0.65 + p.activeMix * 0.3;
        const ls = 1 + p.activeMix * 0.12;
        p.labelSprite.scale.set(5.2 * ls, 1.5 * ls, 1);

        p.animate(elapsed, dt, p.activeMix);
      }
    },

    highlightJob(jobIndex: number | null): void {
      highlightedJobIndex = jobIndex;
    },

    isWalkable(x: number, z: number): boolean {
      const bridgeInnerHW = bridgeHW - BRIDGE_RAIL_MARGIN;
      const maxX = halfW - DECK_RAIL_MARGIN;
      const minZ = deckMinZ + DECK_RAIL_MARGIN;
      const maxZ = deckMaxZ - DECK_RAIL_MARGIN;

      // Extend bridge corridor north into the deck opening so crossing in either direction has zero gap
      const onBridge =
        Math.abs(x) <= bridgeInnerHW &&
        z >= maxZ - 1.0 &&
        z <= bridgeMaxZ + 1.0;
      if (onBridge) return true;

      if (Math.abs(x) > maxX || z < minZ || z > maxZ) return false;

      // Respect rounded corners so player never floats past visual deck edge
      const cr = Math.max(0, cornerRadius - DECK_RAIL_MARGIN);
      const innerX = maxX - cr;
      const localZ = z - deckZ;
      const innerZ = (halfD - DECK_RAIL_MARGIN) - cr;
      if (Math.abs(x) > innerX && Math.abs(localZ) > innerZ) {
        const dx = Math.abs(x) - innerX;
        const dz = Math.abs(localZ) - innerZ;
        return dx * dx + dz * dz <= cr * cr;
      }
      return true;
    },

    clampWalkable(pos: THREE.Vector3): void {
      const bridgeInnerHW = bridgeHW - BRIDGE_RAIL_MARGIN;
      const maxX = halfW - DECK_RAIL_MARGIN;
      const minZ = deckMinZ + DECK_RAIL_MARGIN;
      const maxZ = deckMaxZ - DECK_RAIL_MARGIN;

      // Keep bridge gateway open both north-bound and south-bound without clamping z to maxZ
      const inBridgeGateway =
        pos.z > maxZ - 1.0 &&
        (pos.z > deckMaxZ || Math.abs(pos.x) <= bridgeInnerHW);

      if (inBridgeGateway) {
        pos.x = THREE.MathUtils.clamp(pos.x, -bridgeInnerHW, bridgeInnerHW);
        return;
      }

      pos.x = THREE.MathUtils.clamp(pos.x, -maxX, maxX);
      pos.z = THREE.MathUtils.clamp(pos.z, minZ, maxZ);

      const cr = Math.max(0, cornerRadius - DECK_RAIL_MARGIN);
      const innerX = maxX - cr;
      const localZ = pos.z - deckZ;
      const innerZ = (halfD - DECK_RAIL_MARGIN) - cr;
      if (Math.abs(pos.x) > innerX && Math.abs(localZ) > innerZ) {
        const sx = pos.x >= 0 ? 1 : -1;
        const sz = localZ >= 0 ? 1 : -1;
        const dx = Math.abs(pos.x) - innerX;
        const dz = Math.abs(localZ) - innerZ;
        const dist = Math.hypot(dx, dz);
        if (dist > cr && dist > 0.0001) {
          pos.x = sx * (innerX + (dx / dist) * cr);
          pos.z = deckZ + sz * (innerZ + (dz / dist) * cr);
        }
      }
    },

    getCollisionObstacles(): CollisionObstacle[] {
      return obstacles;
    },

    getRaycastTargets(): THREE.Object3D[] {
      return raycastTargets;
    },

    getNearestJob(playerPos: THREE.Vector3, maxDist = DEFAULT_INTERACT_RADIUS): NearbyJobPrompt | null {
      let best: PavilionRuntime | null = null;
      let bestDist = maxDist;
      for (const p of pavilions) {
        const d = Math.hypot(playerPos.x - p.worldPos.x, playerPos.z - p.worldPos.z);
        if (d <= bestDist) {
          bestDist = d;
          best = p;
        }
      }
      if (!best) return null;
      return {
        jobIndex: best.jobIndex,
        role: best.item.role,
        org: best.item.org,
        period: best.item.period,
        summary: best.item.summary,
        highlights: best.item.highlights,
      };
    },

    getJobWorldPosition(jobIndex: number): THREE.Vector3 | null {
      const found = pavilions.find((p) => p.jobIndex === jobIndex);
      return found ? found.worldPos.clone() : null;
    },

    dispose(): void {
      deckTextures.day.dispose();
      deckTextures.dusk.dispose();
      deckTextures.night.dispose();
      disposeObject3D(group);
      scene.remove(group);
    },
  };
}
