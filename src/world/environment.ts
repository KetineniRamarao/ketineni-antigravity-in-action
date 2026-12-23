import * as THREE from 'three';
import { type BuildingDef, type TimeOfDay, WORLD_ZONE_LAYOUT } from '../types/world';
import {
  createBuildingLabelTexture,
  createIslandGroundTexture,
  createRadialGlowTexture,
  getWorldTonePalette,
} from './materials';

export const ISLAND_RADIUS = WORLD_ZONE_LAYOUT.mainIslandRadius;
export const PLAZA_MONUMENT_COLLIDER_RADIUS = 3.1;

interface TimePreset {
  zenith: string;
  horizon: string;
  bottom: string;
  fog: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimColor: string;
  rimIntensity: number;
  sunPos: THREE.Vector3;
  starOpacity: number;
  cloudTint: string;
  cloudOpacity: number;
  orbColor: string;
  orbOpacity: number;
  orbScale: number;
  rimEmissive: number;
  crystalEmissive: number;
  plazaLightIntensity: number;
  moteColor: string;
  moteOpacity: number;
  groundRoughness: number;
  groundMetalness: number;
  waterfallOpacity: number;
}

const TIME_PRESETS: Record<TimeOfDay, TimePreset> = {
  day: {
    zenith: '#2f80ed',
    horizon: '#dff4ff',
    bottom: '#7ec8f5',
    fog: '#c8eaff',
    fogDensity: 0.0028,
    sunColor: '#fff9eb',
    sunIntensity: 2.65,
    hemiSky: '#d6f0ff',
    hemiGround: '#5c9c64',
    hemiIntensity: 1.35,
    rimColor: '#bfe6ff',
    rimIntensity: 0.45,
    sunPos: new THREE.Vector3(58, 86, 48),
    starOpacity: 0.0,
    cloudTint: '#ffffff',
    cloudOpacity: 0.94,
    orbColor: '#fff5c0',
    orbOpacity: 0.96,
    orbScale: 46,
    rimEmissive: 0.24,
    crystalEmissive: 0.55,
    plazaLightIntensity: 10,
    moteColor: '#fff4be',
    moteOpacity: 0.42,
    groundRoughness: 0.88,
    groundMetalness: 0.04,
    waterfallOpacity: 0.78,
  },
  dusk: {
    zenith: '#25174f',
    horizon: '#fb7185',
    bottom: '#1d2240',
    fog: '#633868',
    fogDensity: 0.0056,
    sunColor: '#ffb570',
    sunIntensity: 1.95,
    hemiSky: '#c084fc',
    hemiGround: '#24304a',
    hemiIntensity: 0.92,
    rimColor: '#38bdf8',
    rimIntensity: 1.0,
    sunPos: new THREE.Vector3(-68, 28, -50),
    starOpacity: 0.58,
    cloudTint: '#ffd6e0',
    cloudOpacity: 0.86,
    orbColor: '#ff9e75',
    orbOpacity: 0.95,
    orbScale: 44,
    rimEmissive: 1.15,
    crystalEmissive: 1.35,
    plazaLightIntensity: 36,
    moteColor: '#ffd6a5',
    moteOpacity: 0.65,
    groundRoughness: 0.76,
    groundMetalness: 0.14,
    waterfallOpacity: 0.68,
  },
  night: {
    zenith: '#050816',
    horizon: '#162c54',
    bottom: '#060c1f',
    fog: '#0d1b38',
    fogDensity: 0.0064,
    sunColor: '#b8dcff',
    sunIntensity: 1.28,
    hemiSky: '#4361a8',
    hemiGround: '#0d1a2d',
    hemiIntensity: 0.72,
    rimColor: '#818cf8',
    rimIntensity: 1.2,
    sunPos: new THREE.Vector3(-42, 68, -62),
    starOpacity: 1.0,
    cloudTint: '#2b4372',
    cloudOpacity: 0.78,
    orbColor: '#d9ecff',
    orbOpacity: 0.92,
    orbScale: 40,
    rimEmissive: 1.4,
    crystalEmissive: 1.55,
    plazaLightIntensity: 44,
    moteColor: '#7dd3fc',
    moteOpacity: 0.75,
    groundRoughness: 0.72,
    groundMetalness: 0.18,
    waterfallOpacity: 0.65,
  },
};

export interface EnvironmentController {
  root: THREE.Group;
  setTimeOfDay(time: TimeOfDay, immediate?: boolean): void;
  update(time: number, dt: number): void;
  dispose(): void;
}

interface FloatingIsland {
  group: THREE.Group;
  baseY: number;
  bobSpeed: number;
  bobOffset: number;
  orbitAngle: number;
  orbitRadius: number;
  orbitSpeed: number;
  waterfallMotes: THREE.Mesh[];
}

export function createEnvironment(
  scene: THREE.Scene,
  buildings: readonly BuildingDef[],
): EnvironmentController {
  const root = new THREE.Group();
  root.name = 'world-environment';
  scene.add(root);

  // ---- Sky Dome Shader (defaults to bright sunny Day — zero dark flash!) ----
  const initialPreset = TIME_PRESETS.day;
  const initialTone = getWorldTonePalette('day');
  const skyUniforms = {
    uZenith: { value: new THREE.Color(initialPreset.zenith) },
    uHorizon: { value: new THREE.Color(initialPreset.horizon) },
    uBottom: { value: new THREE.Color(initialPreset.bottom) },
  };
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(320, 32, 20),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uBottom;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = h >= 0.0
            ? mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.65))
            : mix(uHorizon, uBottom, pow(clamp(-h, 0.0, 1.0), 0.55));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  root.add(skyDome);

  // ---- Sun / Moon glowing orb ----
  const orbTex = createRadialGlowTexture(
    'rgba(255,255,255,1)',
    'rgba(255,235,190,0.45)',
    'rgba(0,0,0,0)',
  );
  const celestialOrb = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: orbTex,
      color: new THREE.Color(initialPreset.orbColor),
      transparent: true,
      opacity: initialPreset.orbOpacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  celestialOrb.scale.set(initialPreset.orbScale, initialPreset.orbScale, 1);
  celestialOrb.position.copy(initialPreset.sunPos).normalize().multiplyScalar(190);
  root.add(celestialOrb);

  // ---- Twinkling Starfield ----
  const starCount = 900;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(Math.random() * 1.15 - 0.15);
    const r = 170 + Math.random() * 75;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = Math.abs(r * Math.cos(phi)) + 6;
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 1.4,
    transparent: true,
    opacity: initialPreset.starOpacity,
    depthWrite: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.visible = initialPreset.starOpacity > 0.01;
  root.add(stars);

  // ---- Lights & Fog ----
  const fog = new THREE.FogExp2(initialPreset.fog, initialPreset.fogDensity);
  scene.fog = fog;

  const hemiLight = new THREE.HemisphereLight(
    initialPreset.hemiSky,
    initialPreset.hemiGround,
    initialPreset.hemiIntensity,
  );
  root.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(
    initialPreset.sunColor,
    initialPreset.sunIntensity,
  );
  sunLight.position.copy(initialPreset.sunPos);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 260;
  const sBounds = 64;
  sunLight.shadow.camera.left = -sBounds;
  sunLight.shadow.camera.right = sBounds;
  sunLight.shadow.camera.top = 96;
  sunLight.shadow.camera.bottom = -96;
  sunLight.shadow.bias = -0.0005;
  root.add(sunLight);

  const rimLight = new THREE.DirectionalLight(
    initialPreset.rimColor,
    initialPreset.rimIntensity,
  );
  rimLight.position.set(45, 22, -55);
  root.add(rimLight);

  // ---- Main Antigravity Floating Island ----
  const islandGroup = new THREE.Group();
  root.add(islandGroup);

  // Pre-synthesize ground textures once so switching Day/Dusk/Night never leaks or allocates
  const groundTextures: Record<TimeOfDay, THREE.CanvasTexture> = {
    day: createIslandGroundTexture(512, 'day'),
    dusk: createIslandGroundTexture(512, 'dusk'),
    night: createIslandGroundTexture(512, 'night'),
  };
  const topSlabMat = new THREE.MeshStandardMaterial({
    map: groundTextures.day,
    roughness: initialPreset.groundRoughness,
    metalness: initialPreset.groundMetalness,
  });
  const topSlab = new THREE.Mesh(
    new THREE.CylinderGeometry(ISLAND_RADIUS + 1.4, ISLAND_RADIUS - 0.8, 3.2, 48),
    topSlabMat,
  );
  topSlab.position.y = -1.6;
  topSlab.receiveShadow = true;
  islandGroup.add(topSlab);

  // Tapered rocky floating underside (sunlit sandstone in Day, dark rocky slate at Night)
  const undersideRockMat = new THREE.MeshStandardMaterial({
    color: initialTone.undersideRock,
    roughness: 0.92,
    metalness: 0.06,
    flatShading: true,
  });
  const undersideRock = new THREE.Mesh(
    new THREE.ConeGeometry(ISLAND_RADIUS - 0.8, 32, 18),
    undersideRockMat,
  );
  undersideRock.rotation.x = Math.PI;
  undersideRock.position.y = -19.0;
  islandGroup.add(undersideRock);

  // Outer rim rail + antigravity levitation band around main island
  const rimGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: initialPreset.rimEmissive,
    roughness: 0.28,
  });
  const rimBand = new THREE.Mesh(
    new THREE.TorusGeometry(ISLAND_RADIUS + 1.3, 0.28, 10, 84),
    rimGlowMat,
  );
  rimBand.rotation.x = Math.PI / 2;
  rimBand.position.y = -0.05;
  islandGroup.add(rimBand);

  const underRingMat = new THREE.MeshStandardMaterial({
    color: 0x818cf8,
    emissive: 0x6366f1,
    emissiveIntensity: initialPreset.rimEmissive,
    roughness: 0.28,
  });
  const underRing = new THREE.Mesh(
    new THREE.TorusGeometry(28, 0.45, 10, 64),
    underRingMat,
  );
  underRing.rotation.x = Math.PI / 2;
  underRing.position.y = -16.5;
  islandGroup.add(underRing);

  // Soft outer rim curb posts (leave north opening unobstructed for 14-Job Career Promenade skybridge!)
  const postMat = new THREE.MeshStandardMaterial({
    color: initialTone.curbPost,
    roughness: 0.62,
    metalness: 0.18,
  });
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const x = Math.cos(a) * (ISLAND_RADIUS + 0.6);
    const z = Math.sin(a) * (ISLAND_RADIUS + 0.6);
    if (z < -40 && Math.abs(x) < 9.5) continue; // Open gateway to 14-Job Promenade skybridge
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.3, 0.45), postMat);
    post.position.set(x, 0.65, z);
    post.rotation.y = -a;
    islandGroup.add(post);

    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), rimGlowMat);
    orb.position.set(x, 1.45, z);
    islandGroup.add(orb);
  }

  // Grand Wayfinding Arch at north edge leading onto the 14-Job Career Promenade skybridge
  const bridgeArchGroup = new THREE.Group();
  bridgeArchGroup.position.set(0, 0, WORLD_ZONE_LAYOUT.careerPromenade.bridgeStartZ + 0.4);
  const archGoldMat = new THREE.MeshStandardMaterial({
    color: 0xf5c542,
    emissive: 0xf59e0b,
    emissiveIntensity: initialPreset.rimEmissive,
    roughness: 0.26,
    metalness: 0.65,
  });
  for (const side of [-4.6, 4.6]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 7.6, 10), postMat);
    col.position.set(side, 3.8, 0);
    col.castShadow = true;
    bridgeArchGroup.add(col);
    const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), archGoldMat);
    cap.position.set(side, 7.85, 0);
    bridgeArchGroup.add(cap);
  }
  const archBeam = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.2, 10, 32, Math.PI), archGoldMat);
  archBeam.position.y = 7.4;
  bridgeArchGroup.add(archBeam);
  const promoLabelTex = createBuildingLabelTexture(
    '14-JOB CAREER PROMENADE',
    'Walk North · Explore Every Chapter',
    '#ffd166',
  );
  const promoLabel = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: promoLabelTex,
      transparent: true,
      depthTest: false,
    }),
  );
  promoLabel.scale.set(13.2, 3.3, 1);
  promoLabel.position.set(0, 10.6, 0);
  bridgeArchGroup.add(promoLabel);
  islandGroup.add(bridgeArchGroup);

  // ---- Central Antigravity Plaza ----
  const plazaGroup = new THREE.Group();
  root.add(plazaGroup);

  const plazaDeckMat = new THREE.MeshStandardMaterial({
    color: initialTone.plazaDeck,
    roughness: 0.66,
    metalness: 0.1,
  });
  const plazaDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(11.6, 12.6, 0.34, 32),
    plazaDeckMat,
  );
  plazaDeck.position.y = 0.08;
  plazaDeck.receiveShadow = true;
  plazaGroup.add(plazaDeck);

  const compassRing = new THREE.Mesh(
    new THREE.TorusGeometry(11.2, 0.14, 10, 64),
    rimGlowMat,
  );
  compassRing.rotation.x = Math.PI / 2;
  compassRing.position.y = 0.25;
  plazaGroup.add(compassRing);

  const innerPadMat = new THREE.MeshStandardMaterial({
    color: initialTone.plazaInnerPad,
    roughness: 0.52,
    metalness: 0.2,
  });
  const innerPad = new THREE.Mesh(
    new THREE.CylinderGeometry(4.4, 5.1, 0.62, 8),
    innerPadMat,
  );
  innerPad.position.y = 0.31;
  innerPad.receiveShadow = true;
  innerPad.castShadow = true;
  plazaGroup.add(innerPad);

  // Levitating central crystal monument
  const monumentPivot = new THREE.Group();
  monumentPivot.position.y = 6.2;
  plazaGroup.add(monumentPivot);

  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x38bdf8,
    emissiveIntensity: initialPreset.crystalEmissive,
    roughness: 0.08,
    metalness: 0.25,
    transparent: true,
    opacity: 0.92,
  });
  const mainCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(2.1, 0), crystalMat);
  mainCrystal.scale.set(0.88, 1.85, 0.88);
  monumentPivot.add(mainCrystal);

  const crystalInner = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.15, 0),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  crystalInner.scale.set(0.7, 1.65, 0.7);
  monumentPivot.add(crystalInner);

  const plazaRingAMat = new THREE.MeshStandardMaterial({
    color: 0xffd166,
    emissive: 0xf59e0b,
    emissiveIntensity: initialPreset.rimEmissive,
    roughness: 0.22,
  });
  const plazaRingA = new THREE.Mesh(
    new THREE.TorusGeometry(3.45, 0.12, 10, 48),
    plazaRingAMat,
  );
  plazaRingA.position.y = 6.0;
  plazaGroup.add(plazaRingA);

  const plazaRingBMat = new THREE.MeshStandardMaterial({
    color: 0xa78bfa,
    emissive: 0x8b5cf6,
    emissiveIntensity: initialPreset.rimEmissive,
    roughness: 0.22,
  });
  const plazaRingB = new THREE.Mesh(
    new THREE.TorusGeometry(4.3, 0.09, 10, 48),
    plazaRingBMat,
  );
  plazaRingB.position.y = 6.0;
  plazaGroup.add(plazaRingB);

  const plazaLight = new THREE.PointLight(0x38bdf8, initialPreset.plazaLightIntensity, 32, 1.4);
  plazaLight.position.set(0, 6.5, 0);
  plazaGroup.add(plazaLight);

  // ---- Radiating Walkways to all 6 buildings ----
  const walkwayBaseMat = new THREE.MeshStandardMaterial({
    color: initialTone.walkwayStone,
    roughness: 0.72,
    metalness: 0.1,
  });
  const lanternPostMat = new THREE.MeshStandardMaterial({
    color: initialTone.lanternPost,
    roughness: 0.5,
    metalness: 0.45,
  });

  const walkwayAngles: number[] = [];
  const walkwayAccentMats: THREE.MeshStandardMaterial[] = [];

  for (const b of buildings) {
    const dx = b.position.x;
    const dz = b.position.z;
    const dist = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    walkwayAngles.push(angle);

    const startR = 11.2;
    const endR = dist - b.radius * 0.9;
    const len = Math.max(2, endR - startR);
    const midR = (startR + endR) * 0.5;

    const pathGroup = new THREE.Group();
    pathGroup.position.set(Math.sin(angle) * midR, 0.06, Math.cos(angle) * midR);
    pathGroup.rotation.y = angle;
    root.add(pathGroup);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, len), walkwayBaseMat);
    deck.receiveShadow = true;
    pathGroup.add(deck);

    const accentMat = new THREE.MeshStandardMaterial({
      color: b.themeColor,
      emissive: b.themeColor,
      emissiveIntensity: initialTone.glowEmissiveScale * 1.3,
      roughness: 0.25,
    });
    walkwayAccentMats.push(accentMat);
    for (const side of [-1.78, 1.78]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, len), accentMat);
      strip.position.set(side, 0.04, 0);
      pathGroup.add(strip);
    }

    // Center glowing stepping bars pointing toward building
    const stepCount = Math.max(2, Math.floor(len / 4.2));
    for (let s = 0; s < stepCount; s++) {
      const zLocal = -len * 0.36 + (s / Math.max(1, stepCount - 1)) * (len * 0.72);
      const chevron = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.17, 0.22), accentMat);
      chevron.position.set(0, 0.02, zLocal);
      pathGroup.add(chevron);
    }

    // Glowing path lanterns along walkway flanks
    for (const side of [-2.45, 2.45]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 2.6, 8), lanternPostMat);
      post.position.set(side, 1.3, 0);
      post.castShadow = true;
      pathGroup.add(post);

      const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), accentMat);
      lamp.position.set(side, 2.8, 0);
      pathGroup.add(lamp);
    }
  }

  // Subtle path connecting HQ Tower edge to the north Career Promenade skybridge
  const bridgeApproach = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.14, 8.8),
    walkwayBaseMat,
  );
  bridgeApproach.position.set(0, 0.06, -42.5);
  bridgeApproach.receiveShadow = true;
  root.add(bridgeApproach);
  const bridgeGoldMat = new THREE.MeshStandardMaterial({
    color: 0xf5c542,
    emissive: 0xf59e0b,
    emissiveIntensity: initialTone.glowEmissiveScale * 1.15,
    roughness: 0.25,
  });
  for (const side of [-2.75, 2.75]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 8.8), bridgeGoldMat);
    strip.position.set(side, 0.04, -42.5);
    root.add(strip);
  }

  // ---- Stylized Trees, Bushes & Energy Crystals ----
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x72523a, roughness: 0.9 });
  const leafPalette = [0x2ea043, 0x38b85a, 0x4cc968, 0x38bdf8, 0x818cf8];
  const crystalClusterMats: THREE.MeshStandardMaterial[] = [];

  function isSpotClear(x: number, z: number, minPad = 2.6): boolean {
    const r = Math.hypot(x, z);
    if (r < 14.5 || r > ISLAND_RADIUS - 3.0) return false;
    // Avoid north skybridge corridor
    if (z < -38 && Math.abs(x) < 8.5) return false;
    // Avoid walkways
    const a = Math.atan2(x, z);
    for (const wa of walkwayAngles) {
      let diff = Math.abs(a - wa);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      const perpDist = Math.sin(diff) * r;
      if (diff < Math.PI * 0.4 && perpDist < 4.5) return false;
    }
    // Avoid buildings
    for (const b of buildings) {
      if (Math.hypot(x - b.position.x, z - b.position.z) < b.radius + minPad + 3.2) {
        return false;
      }
    }
    // Avoid V2 casual activity zones
    const { bowling, soccer, tower, chimes, geysers } = WORLD_ZONE_LAYOUT;
    if (x > bowling.pinsOrigin.x - 4.5 && x < bowling.arrival.x + 3.5 && Math.abs(z - bowling.center.z) < 5.5) {
      return false;
    }
    if (
      Math.abs(x - soccer.center.x) < soccer.halfWidth + 4.5 &&
      Math.abs(z - soccer.center.z) < soccer.halfLength + 4.5
    ) {
      return false;
    }
    if (Math.hypot(x - tower.center.x, z - tower.center.z) < 7.5) return false;
    if (Math.hypot(x - chimes.center.x, z - chimes.center.z) < 7.8) return false;
    for (const g of geysers) {
      if (Math.hypot(x - g.x, z - g.z) < 5.2) return false;
    }
    return true;
  }

  const propGroup = new THREE.Group();
  root.add(propGroup);

  for (let i = 0; i < 42; i++) {
    const angle = (i / 42) * Math.PI * 2 + (i % 3) * 0.08;
    const rad = 18 + ((i * 19) % 25);
    const x = Math.sin(angle) * rad;
    const z = Math.cos(angle) * rad;
    if (!isSpotClear(x, z, 2.2)) continue;

    if (i % 5 === 0) {
      // Glowing miniature crystal cluster
      const cMat = new THREE.MeshStandardMaterial({
        color: leafPalette[i % leafPalette.length],
        emissive: leafPalette[i % leafPalette.length],
        emissiveIntensity: initialTone.glowEmissiveScale * 0.95,
        roughness: 0.15,
      });
      crystalClusterMats.push(cMat);
      for (let k = 0; k < 3; k++) {
        const shard = new THREE.Mesh(
          new THREE.ConeGeometry(0.45 - k * 0.08, 2.4 - k * 0.45, 5),
          cMat,
        );
        shard.position.set(x + (k - 1) * 0.48, 0.9 - k * 0.1, z + (k % 2) * 0.35);
        shard.rotation.z = (k - 1) * 0.25;
        propGroup.add(shard);
      }
    } else {
      // Stylized low-poly pine/orb tree
      const tree = new THREE.Group();
      tree.position.set(x, 0, z);
      const scale = 0.8 + (i % 4) * 0.22;
      tree.scale.setScalar(scale);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 2.2, 7), trunkMat);
      trunk.position.y = 1.1;
      trunk.castShadow = true;
      tree.add(trunk);

      const foliageColor = leafPalette[(i + 1) % 3];
      const foliageMat = new THREE.MeshStandardMaterial({
        color: foliageColor,
        roughness: 0.65,
        flatShading: true,
      });
      if (i % 2 === 0) {
        const crown1 = new THREE.Mesh(new THREE.ConeGeometry(1.75, 3.0, 7), foliageMat);
        crown1.position.y = 3.0;
        crown1.castShadow = true;
        tree.add(crown1);
        const crown2 = new THREE.Mesh(new THREE.ConeGeometry(1.25, 2.3, 7), foliageMat);
        crown2.position.y = 4.55;
        crown2.castShadow = true;
        tree.add(crown2);
      } else {
        const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.55, 0), foliageMat);
        crown.position.y = 3.2;
        crown.castShadow = true;
        tree.add(crown);
      }
      propGroup.add(tree);
    }
  }

  // ---- Floating Mini Antigravity Rock Islands with Waterfalls ----
  const miniIslands: FloatingIsland[] = [];
  const miniRockMat = new THREE.MeshStandardMaterial({
    color: initialTone.miniIslandRock,
    roughness: 0.88,
    flatShading: true,
  });
  const miniTopMat = new THREE.MeshStandardMaterial({
    color: initialTone.miniIslandTop,
    roughness: 0.78,
    flatShading: true,
  });
  const waterfallMoteGeo = new THREE.BoxGeometry(0.32, 1.4, 0.32);
  const waterfallMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: initialPreset.waterfallOpacity,
  });

  for (let i = 0; i < 6; i++) {
    const orbitAngle = (i / 6) * Math.PI * 2 + 0.35;
    const orbitRadius = 96 + (i % 3) * 11;
    const baseY = 6 + (i % 3) * 9 - 2;
    const scale = 0.85 + (i % 3) * 0.32;

    const g = new THREE.Group();
    g.scale.setScalar(scale);

    const top = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 4.2, 1.3, 9), miniTopMat);
    top.position.y = 0.65;
    g.add(top);

    const rock = new THREE.Mesh(new THREE.ConeGeometry(4.2, 8.2, 7), miniRockMat);
    rock.rotation.x = Math.PI;
    rock.position.y = -4.1;
    g.add(rock);

    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), rimGlowMat);
    crystal.position.set(0, 2.3, 0);
    g.add(crystal);

    const waterfallMotes: THREE.Mesh[] = [];
    for (let m = 0; m < 4; m++) {
      const mote = new THREE.Mesh(waterfallMoteGeo, waterfallMat);
      mote.position.set(2.4, -0.5 - m * 2.2, 0.2);
      g.add(mote);
      waterfallMotes.push(mote);
    }

    root.add(g);
    miniIslands.push({
      group: g,
      baseY,
      bobSpeed: 0.7 + (i % 3) * 0.25,
      bobOffset: i * 1.3,
      orbitAngle,
      orbitRadius,
      orbitSpeed: (i % 2 === 0 ? 1 : -1) * (0.025 + i * 0.004),
      waterfallMotes,
    });
  }

  // ---- Stylized Cloud Clusters ----
  const cloudMat = new THREE.MeshStandardMaterial({
    color: initialPreset.cloudTint,
    roughness: 0.92,
    metalness: 0.0,
    transparent: true,
    opacity: initialPreset.cloudOpacity,
  });
  const clouds: Array<{ group: THREE.Group; baseX: number; speed: number; range: number }> = [];
  for (let i = 0; i < 10; i++) {
    const c = new THREE.Group();
    const puffs = 3 + (i % 2);
    for (let p = 0; p < puffs; p++) {
      const puff = new THREE.Mesh(
        new THREE.IcosahedronGeometry(3.2 + (p === 1 ? 1.4 : 0), 1),
        cloudMat,
      );
      puff.position.set((p - 1) * 3.4, (p % 2) * 1.1, (p % 3 - 1) * 0.8);
      puff.scale.set(1.2, 0.72, 1.0);
      c.add(puff);
    }
    const baseX = -110 + i * 24;
    const baseY = 34 + (i % 4) * 8;
    const baseZ = (i % 2 === 0 ? -1 : 1) * (96 + (i % 3) * 16);
    c.position.set(baseX, baseY, baseZ);
    root.add(c);
    clouds.push({ group: c, baseX, speed: 1.1 + (i % 3) * 0.45, range: 145 });
  }

  // ---- Drifting Ambient Energy Motes ----
  const moteCount = 150;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 4 + Math.random() * (ISLAND_RADIUS + 4);
    motePos[i * 3] = Math.cos(a) * r;
    motePos[i * 3 + 1] = 1.2 + Math.random() * 18;
    motePos[i * 3 + 2] = Math.sin(a) * r;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteTex = createRadialGlowTexture(
    'rgba(255,255,255,1)',
    'rgba(103,232,249,0.55)',
    'rgba(0,0,0,0)',
    64,
  );
  const moteMat = new THREE.PointsMaterial({
    map: moteTex,
    size: 0.9,
    color: initialPreset.moteColor,
    transparent: true,
    opacity: initialPreset.moteOpacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  root.add(motes);

  // ---- Time-of-day blending state (starts at TRUE bright sunny Day!) ----
  let currentTime: TimeOfDay = 'day';
  let targetPreset = TIME_PRESETS.day;
  const targetZenith = new THREE.Color(targetPreset.zenith);
  const targetHorizon = new THREE.Color(targetPreset.horizon);
  const targetBottom = new THREE.Color(targetPreset.bottom);
  const targetFog = new THREE.Color(targetPreset.fog);
  const targetSunColor = new THREE.Color(targetPreset.sunColor);
  const targetHemiSky = new THREE.Color(targetPreset.hemiSky);
  const targetHemiGround = new THREE.Color(targetPreset.hemiGround);
  const targetRim = new THREE.Color(targetPreset.rimColor);
  const targetCloud = new THREE.Color(targetPreset.cloudTint);
  const targetOrbColor = new THREE.Color(targetPreset.orbColor);
  const targetMoteColor = new THREE.Color(targetPreset.moteColor);
  const targetUnderside = new THREE.Color(initialTone.undersideRock);
  const targetMiniTop = new THREE.Color(initialTone.miniIslandTop);
  const targetMiniRock = new THREE.Color(initialTone.miniIslandRock);
  const targetPlazaDeck = new THREE.Color(initialTone.plazaDeck);
  const targetInnerPad = new THREE.Color(initialTone.plazaInnerPad);
  const targetWalkway = new THREE.Color(initialTone.walkwayStone);
  const targetPost = new THREE.Color(initialTone.curbPost);
  const targetLanternPost = new THREE.Color(initialTone.lanternPost);

  function applySurfacePalette(time: TimeOfDay): void {
    const tone = getWorldTonePalette(time);
    const nextTex = groundTextures[time];
    if (topSlabMat.map !== nextTex) {
      topSlabMat.map = nextTex;
      topSlabMat.needsUpdate = true;
    }
    targetUnderside.set(tone.undersideRock);
    targetMiniTop.set(tone.miniIslandTop);
    targetMiniRock.set(tone.miniIslandRock);
    targetPlazaDeck.set(tone.plazaDeck);
    targetInnerPad.set(tone.plazaInnerPad);
    targetWalkway.set(tone.walkwayStone);
    targetPost.set(tone.curbPost);
    targetLanternPost.set(tone.lanternPost);

    // Smoothly snap or blend metalness/roughness for sunny stone vs sleek dusk/night
    const isDay = time === 'day';
    plazaDeckMat.roughness = isDay ? 0.66 : 0.38;
    plazaDeckMat.metalness = isDay ? 0.1 : 0.45;
    innerPadMat.roughness = isDay ? 0.52 : 0.3;
    innerPadMat.metalness = isDay ? 0.2 : 0.68;
    walkwayBaseMat.roughness = isDay ? 0.72 : 0.45;
    walkwayBaseMat.metalness = isDay ? 0.1 : 0.45;
    postMat.roughness = isDay ? 0.62 : 0.4;
    postMat.metalness = isDay ? 0.18 : 0.7;
    lanternPostMat.metalness = isDay ? 0.45 : 0.7;
  }

  function applyPreset(preset: TimePreset, lerpFactor: number): void {
    const tone = getWorldTonePalette(currentTime);
    targetZenith.set(preset.zenith);
    targetHorizon.set(preset.horizon);
    targetBottom.set(preset.bottom);
    targetFog.set(preset.fog);
    targetSunColor.set(preset.sunColor);
    targetHemiSky.set(preset.hemiSky);
    targetHemiGround.set(preset.hemiGround);
    targetRim.set(preset.rimColor);
    targetCloud.set(preset.cloudTint);
    targetOrbColor.set(preset.orbColor);
    targetMoteColor.set(preset.moteColor);

    skyUniforms.uZenith.value.lerp(targetZenith, lerpFactor);
    skyUniforms.uHorizon.value.lerp(targetHorizon, lerpFactor);
    skyUniforms.uBottom.value.lerp(targetBottom, lerpFactor);
    fog.color.lerp(targetFog, lerpFactor);
    fog.density = THREE.MathUtils.lerp(fog.density, preset.fogDensity, lerpFactor);

    sunLight.color.lerp(targetSunColor, lerpFactor);
    sunLight.intensity = THREE.MathUtils.lerp(sunLight.intensity, preset.sunIntensity, lerpFactor);
    sunLight.position.lerp(preset.sunPos, lerpFactor);

    hemiLight.color.lerp(targetHemiSky, lerpFactor);
    hemiLight.groundColor.lerp(targetHemiGround, lerpFactor);
    hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, preset.hemiIntensity, lerpFactor);

    rimLight.color.lerp(targetRim, lerpFactor);
    rimLight.intensity = THREE.MathUtils.lerp(rimLight.intensity, preset.rimIntensity, lerpFactor);

    starMat.opacity = THREE.MathUtils.lerp(starMat.opacity, preset.starOpacity, lerpFactor);
    stars.visible = starMat.opacity > 0.01;
    cloudMat.color.lerp(targetCloud, lerpFactor);
    cloudMat.opacity = THREE.MathUtils.lerp(cloudMat.opacity, preset.cloudOpacity, lerpFactor);
    celestialOrb.material.color.lerp(targetOrbColor, lerpFactor);
    celestialOrb.material.opacity = THREE.MathUtils.lerp(
      celestialOrb.material.opacity,
      preset.orbOpacity,
      lerpFactor,
    );
    const orbScale = THREE.MathUtils.lerp(celestialOrb.scale.x, preset.orbScale, lerpFactor);
    celestialOrb.scale.set(orbScale, orbScale, 1);

    const orbTarget = preset.sunPos.clone().normalize().multiplyScalar(190);
    celestialOrb.position.lerp(orbTarget, lerpFactor);

    // Terrain & architectural daylight materials
    topSlabMat.roughness = THREE.MathUtils.lerp(topSlabMat.roughness, preset.groundRoughness, lerpFactor);
    topSlabMat.metalness = THREE.MathUtils.lerp(topSlabMat.metalness, preset.groundMetalness, lerpFactor);
    undersideRockMat.color.lerp(targetUnderside, lerpFactor);
    miniTopMat.color.lerp(targetMiniTop, lerpFactor);
    miniRockMat.color.lerp(targetMiniRock, lerpFactor);
    plazaDeckMat.color.lerp(targetPlazaDeck, lerpFactor);
    innerPadMat.color.lerp(targetInnerPad, lerpFactor);
    walkwayBaseMat.color.lerp(targetWalkway, lerpFactor);
    postMat.color.lerp(targetPost, lerpFactor);
    lanternPostMat.color.lerp(targetLanternPost, lerpFactor);

    // Lanterns & glowing trim calm during bright Day, glowing warmly at Dusk/Night
    rimGlowMat.emissiveIntensity = THREE.MathUtils.lerp(rimGlowMat.emissiveIntensity, preset.rimEmissive, lerpFactor);
    underRingMat.emissiveIntensity = THREE.MathUtils.lerp(underRingMat.emissiveIntensity, preset.rimEmissive, lerpFactor);
    archGoldMat.emissiveIntensity = THREE.MathUtils.lerp(archGoldMat.emissiveIntensity, preset.rimEmissive, lerpFactor);
    bridgeGoldMat.emissiveIntensity = THREE.MathUtils.lerp(
      bridgeGoldMat.emissiveIntensity,
      tone.glowEmissiveScale * 1.15,
      lerpFactor,
    );
    plazaRingAMat.emissiveIntensity = THREE.MathUtils.lerp(plazaRingAMat.emissiveIntensity, preset.rimEmissive, lerpFactor);
    plazaRingBMat.emissiveIntensity = THREE.MathUtils.lerp(plazaRingBMat.emissiveIntensity, preset.rimEmissive, lerpFactor);
    crystalMat.emissiveIntensity = THREE.MathUtils.lerp(crystalMat.emissiveIntensity, preset.crystalEmissive, lerpFactor);
    plazaLight.intensity = THREE.MathUtils.lerp(plazaLight.intensity, preset.plazaLightIntensity, lerpFactor);

    const targetLanternGlow = tone.glowEmissiveScale * 1.3;
    for (const mat of walkwayAccentMats) {
      mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, targetLanternGlow, lerpFactor);
    }
    const targetClusterGlow = tone.glowEmissiveScale * 0.95;
    for (const mat of crystalClusterMats) {
      mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, targetClusterGlow, lerpFactor);
    }

    waterfallMat.opacity = THREE.MathUtils.lerp(waterfallMat.opacity, preset.waterfallOpacity, lerpFactor);
    moteMat.color.lerp(targetMoteColor, lerpFactor);
    moteMat.opacity = THREE.MathUtils.lerp(moteMat.opacity, preset.moteOpacity, lerpFactor);
  }

  return {
    root,
    setTimeOfDay(time: TimeOfDay, immediate = false): void {
      currentTime = time;
      targetPreset = TIME_PRESETS[time];
      applySurfacePalette(time);
      if (immediate) {
        applyPreset(targetPreset, 1);
      }
    },
    update(time: number, dt: number): void {
      // Smooth atmospheric blend
      applyPreset(targetPreset, Math.min(1, dt * 2.5));

      // Central crystal monument animation
      monumentPivot.position.y = 6.2 + Math.sin(time * 1.6) * 0.45;
      monumentPivot.rotation.y = time * 0.55;
      plazaRingA.rotation.x = time * 0.65;
      plazaRingA.rotation.y = time * 0.35;
      plazaRingB.rotation.z = -time * 0.45;
      plazaRingB.rotation.x = Math.PI * 0.35;
      underRing.rotation.z = time * 0.16;

      // Floating mini islands & waterfalls
      for (const isl of miniIslands) {
        const a = isl.orbitAngle + time * isl.orbitSpeed;
        isl.group.position.set(
          Math.cos(a) * isl.orbitRadius,
          isl.baseY + Math.sin(time * isl.bobSpeed + isl.bobOffset) * 1.4,
          Math.sin(a) * isl.orbitRadius,
        );
        isl.group.rotation.y = -a + time * 0.08;
        isl.waterfallMotes.forEach((m, idx) => {
          const cycle = (time * 1.15 + idx / isl.waterfallMotes.length) % 1;
          m.position.y = -0.3 - cycle * 11.5;
          m.scale.y = 0.6 + (1 - cycle) * 0.8;
        });
      }

      // Drifting clouds
      for (const cl of clouds) {
        const span = cl.range * 2;
        cl.group.position.x = ((cl.baseX + time * cl.speed + cl.range) % span) - cl.range;
      }

      // Slow ambient energy mote swirl
      motes.rotation.y = time * 0.04;
      const arr = moteGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < moteCount; i++) {
        arr[i * 3 + 1] += dt * (0.35 + (i % 4) * 0.12);
        if (arr[i * 3 + 1] > 20) arr[i * 3 + 1] = 1.0;
      }
      moteGeo.attributes.position.needsUpdate = true;

      // Subtle starfield drift
      stars.rotation.y = time * 0.006;
    },
    dispose(): void {
      // Ensure all pre-synthesized time-of-day ground textures (including inactive ones) are freed
      groundTextures.day.dispose();
      groundTextures.dusk.dispose();
      groundTextures.night.dispose();
    },
  };
}
