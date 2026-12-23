import * as THREE from 'three';
import type { BuildingDef, BuildingId, TimeOfDay } from '../types/world';
import {
  createBeaconBeamTexture,
  createBuildingLabelTexture,
  createCheckmarkBadgeTexture,
  createHoloCodeTexture,
  createRadialGlowTexture,
  createWindowFacadeTexture,
  getWorldTonePalette,
} from './materials';

export interface BuiltLandmark {
  def: BuildingDef;
  group: THREE.Group;
  colliderRadius: number;
  interactRadius: number;
  setCleared(cleared: boolean): void;
  setHovered(hovered: boolean): void;
  setTimeOfDay(time: TimeOfDay): void;
  update(time: number, dt: number): void;
}

function tagBuildingId(root: THREE.Object3D, id: BuildingId): void {
  root.traverse((obj) => {
    obj.userData.buildingId = id;
  });
}

function createBasePad(
  def: BuildingDef,
  themeColor: THREE.Color,
  accentColor: THREE.Color,
): {
  padGroup: THREE.Group;
  baseMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  entryRing: THREE.Mesh;
  entryRingMat: THREE.MeshStandardMaterial;
  archMat: THREE.MeshStandardMaterial;
  portalPoint: THREE.Vector3;
} {
  const padGroup = new THREE.Group();
  const r = def.radius;
  const initialTone = getWorldTonePalette('day');

  const baseMat = new THREE.MeshStandardMaterial({
    color: initialTone.padBase,
    roughness: 0.64,
    metalness: 0.14,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: initialTone.padTrim,
    roughness: 0.5,
    metalness: 0.24,
  });
  const entryRingMat = new THREE.MeshStandardMaterial({
    color: themeColor,
    emissive: themeColor,
    emissiveIntensity: 1.4 * initialTone.glowEmissiveScale,
    roughness: 0.25,
    metalness: 0.35,
  });
  const archMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 1.2 * initialTone.glowEmissiveScale,
    roughness: 0.22,
    metalness: 0.4,
  });

  // Two-tier hexagonal plinth
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 1.05, r * 1.18, 0.46, 8),
    baseMat,
  );
  plinth.position.y = 0.23;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  padGroup.add(plinth);

  const upperDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.94, r * 1.0, 0.24, 8),
    trimMat,
  );
  upperDeck.position.y = 0.52;
  upperDeck.receiveShadow = true;
  padGroup.add(upperDeck);

  // Glowing outer rim ring
  const entryRing = new THREE.Mesh(
    new THREE.TorusGeometry(r * 1.14, 0.14, 10, 48),
    entryRingMat,
  );
  entryRing.rotation.x = Math.PI / 2;
  entryRing.position.y = 0.12;
  padGroup.add(entryRing);

  // Entry portal arch facing plaza (local +Z after group lookAt(0,0,0))
  const archGroup = new THREE.Group();
  archGroup.position.set(0, 0.6, r * 0.92);
  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(1.65, 0.14, 10, 24, Math.PI),
    archMat,
  );
  arch.position.y = 0.95;
  archGroup.add(arch);

  const pillarGeo = new THREE.CylinderGeometry(0.16, 0.22, 1.3, 10);
  const pL = new THREE.Mesh(pillarGeo, trimMat);
  pL.position.set(-1.65, 0.55, 0);
  archGroup.add(pL);
  const pR = new THREE.Mesh(pillarGeo, trimMat);
  pR.position.set(1.65, 0.55, 0);
  archGroup.add(pR);

  const portalField = new THREE.Mesh(
    new THREE.CircleGeometry(1.48, 24),
    new THREE.MeshBasicMaterial({
      color: themeColor,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  portalField.position.y = 1.05;
  archGroup.add(portalField);

  padGroup.add(archGroup);

  return {
    padGroup,
    baseMat,
    trimMat,
    entryRing,
    entryRingMat,
    archMat,
    portalPoint: new THREE.Vector3(0, 0, r * 0.92),
  };
}

function buildHQTower(
  def: BuildingDef,
  theme: THREE.Color,
  accent: THREE.Color,
): { model: THREE.Group; height: number; update: (t: number, dt: number) => void } {
  const model = new THREE.Group();
  const facadeTex = createWindowFacadeTexture(def.themeColor, '#3c6896');
  const glassMat = new THREE.MeshStandardMaterial({
    map: facadeTex,
    roughness: 0.18,
    metalness: 0.55,
    emissiveMap: facadeTex,
    emissive: new THREE.Color('#6ee7ff'),
    emissiveIntensity: 0.16,
  });
  const whiteAlloy = new THREE.MeshStandardMaterial({
    color: 0xe2eef8,
    roughness: 0.28,
    metalness: 0.45,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: theme,
    emissive: theme,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const accentGlow = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });

  // Twin side fins / base wings
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.0, 7.6, 3.2), glassMat);
    wing.position.set(side * 2.45, 4.4, 0);
    wing.castShadow = true;
    wing.receiveShadow = true;
    model.add(wing);

    const wingCap = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.36, 3.5), whiteAlloy);
    wingCap.position.set(side * 2.45, 8.3, 0);
    model.add(wingCap);
  }

  // Central tiered spire
  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.0, 8.5, 6), glassMat);
  tier1.position.y = 4.9;
  tier1.castShadow = true;
  tier1.receiveShadow = true;
  model.add(tier1);

  const deck1 = new THREE.Mesh(new THREE.CylinderGeometry(3.35, 3.0, 0.55, 6), whiteAlloy);
  deck1.position.y = 9.2;
  deck1.castShadow = true;
  model.add(deck1);

  const deckGlow1 = new THREE.Mesh(new THREE.TorusGeometry(3.15, 0.12, 8, 6), glowMat);
  deckGlow1.rotation.x = Math.PI / 2;
  deckGlow1.position.y = 9.2;
  model.add(deckGlow1);

  // Skybridge arches linking wings to core
  const bridgeGeo = new THREE.BoxGeometry(6.2, 0.55, 1.15);
  const bridge = new THREE.Mesh(bridgeGeo, whiteAlloy);
  bridge.position.set(0, 6.2, 0.8);
  bridge.castShadow = true;
  model.add(bridge);
  const bridgeStrip = new THREE.Mesh(new THREE.BoxGeometry(6.25, 0.14, 1.2), glowMat);
  bridgeStrip.position.set(0, 6.02, 0.8);
  model.add(bridgeStrip);

  const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 2.2, 6.2, 6), glassMat);
  tier2.position.y = 12.5;
  tier2.castShadow = true;
  model.add(tier2);

  const deck2 = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 1.8, 0.45, 6), whiteAlloy);
  deck2.position.y = 15.7;
  model.add(deck2);

  // Upper tapered needle spire
  const needle = new THREE.Mesh(new THREE.ConeGeometry(1.05, 5.4, 6), whiteAlloy);
  needle.position.y = 18.6;
  needle.castShadow = true;
  model.add(needle);

  // Floating tilted halo ring
  const halo = new THREE.Mesh(new THREE.TorusGeometry(3.65, 0.16, 12, 48), accentGlow);
  halo.position.y = 14.3;
  halo.rotation.x = Math.PI * 0.42;
  model.add(halo);

  // Rotating rooftop diamond beacon
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.92, 0), glowMat);
  beacon.position.y = 22.3;
  model.add(beacon);

  // Orbiting micro-drones
  const dronePivot = new THREE.Group();
  dronePivot.position.y = 11.4;
  model.add(dronePivot);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const drone = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), accentGlow);
    drone.position.set(Math.cos(a) * 4.5, (i % 2) * 0.7, Math.sin(a) * 4.5);
    dronePivot.add(drone);
  }

  return {
    model,
    height: 23.8,
    update(t: number): void {
      halo.rotation.z = t * 0.45;
      halo.position.y = 14.3 + Math.sin(t * 1.4) * 0.35;
      beacon.rotation.y = t * 1.6;
      beacon.rotation.x = Math.sin(t * 1.2) * 0.3;
      beacon.position.y = 22.3 + Math.sin(t * 2.2) * 0.42;
      dronePivot.rotation.y = -t * 0.65;
    },
  };
}

function buildCodeForge(
  def: BuildingDef,
  theme: THREE.Color,
  accent: THREE.Color,
): { model: THREE.Group; height: number; update: (t: number, dt: number) => void } {
  const model = new THREE.Group();

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.44,
    metalness: 0.58,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x3f4f63,
    roughness: 0.52,
    metalness: 0.48,
  });
  const furnaceMat = new THREE.MeshStandardMaterial({
    color: theme,
    emissive: theme,
    emissiveIntensity: 1.9,
    roughness: 0.18,
  });
  const sparkMat = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });

  // Main angled industrial hall
  const mainHall = new THREE.Mesh(new THREE.BoxGeometry(6.2, 4.6, 5.2), darkMetal);
  mainHall.position.y = 2.9;
  mainHall.castShadow = true;
  mainHall.receiveShadow = true;
  model.add(mainHall);

  const roofSlope = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.7, 5.6), steelMat);
  roofSlope.position.y = 5.4;
  roofSlope.rotation.z = 0.06;
  roofSlope.castShadow = true;
  model.add(roofSlope);

  // Twin heavy gantry arches spanning the foundry
  for (const zOff of [-2.4, 2.4]) {
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(4.1, 0.46, 8, 18, Math.PI),
      steelMat,
    );
    arch.position.set(0, 2.2, zOff);
    arch.castShadow = true;
    model.add(arch);

    const archGlow = new THREE.Mesh(
      new THREE.TorusGeometry(3.8, 0.12, 6, 18, Math.PI),
      furnaceMat,
    );
    archGlow.position.set(0, 2.2, zOff);
    model.add(archGlow);
  }

  // Twin heat-vent stacks
  for (const xOff of [-2.3, 2.3]) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 5.6, 8), steelMat);
    stack.position.set(xOff, 7.6, -1.5);
    stack.castShadow = true;
    model.add(stack);

    const stackRing = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.09, 8, 16), sparkMat);
    stackRing.rotation.x = Math.PI / 2;
    stackRing.position.set(xOff, 10.1, -1.5);
    model.add(stackRing);
  }

  // Animated energy furnace core hovering above open roof bay
  const corePivot = new THREE.Group();
  corePivot.position.set(0, 7.8, 0.6);
  model.add(corePivot);

  const coreOct = new THREE.Mesh(new THREE.IcosahedronGeometry(1.45, 0), furnaceMat);
  corePivot.add(coreOct);

  const coreCage = new THREE.Mesh(
    new THREE.TorusGeometry(2.05, 0.11, 8, 24),
    sparkMat,
  );
  corePivot.add(coreCage);
  const coreCage2 = new THREE.Mesh(
    new THREE.TorusGeometry(2.35, 0.09, 8, 24),
    steelMat,
  );
  coreCage2.rotation.y = Math.PI * 0.5;
  corePivot.add(coreCage2);

  // Floating holographic code screens
  const codeTexA = createHoloCodeTexture(def.accentColor);
  const codeTexB = createHoloCodeTexture('#38bdf8');
  const screens: THREE.Mesh[] = [];
  const screenConfigs = [
    { x: -4.1, y: 6.2, z: 2.2, ry: 0.45, tex: codeTexA },
    { x: 4.1, y: 6.6, z: 2.0, ry: -0.45, tex: codeTexB },
    { x: 0, y: 11.4, z: 1.5, ry: 0, tex: codeTexA },
  ];
  screenConfigs.forEach((cfg) => {
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 2.0),
      new THREE.MeshBasicMaterial({
        map: cfg.tex,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
      }),
    );
    screen.position.set(cfg.x, cfg.y, cfg.z);
    screen.rotation.y = cfg.ry;
    model.add(screen);
    screens.push(screen);
  });

  // Rising forge sparks
  const sparks: THREE.Mesh[] = [];
  const sparkGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
  for (let i = 0; i < 8; i++) {
    const sp = new THREE.Mesh(sparkGeo, sparkMat);
    sp.position.set(
      (i % 2 === 0 ? -2.3 : 2.3) + (Math.random() - 0.5) * 0.4,
      10.2 + i * 0.7,
      -1.5,
    );
    model.add(sp);
    sparks.push(sp);
  }

  return {
    model,
    height: 13.8,
    update(t: number): void {
      coreOct.rotation.y = t * 1.1;
      coreOct.rotation.x = t * 0.7;
      const pulse = 1 + Math.sin(t * 3.8) * 0.08;
      coreOct.scale.setScalar(pulse);
      coreCage.rotation.x = t * 0.9;
      coreCage.rotation.y = t * 0.5;
      coreCage2.rotation.z = -t * 0.7;

      screens.forEach((s, idx) => {
        s.position.y = (idx === 2 ? 11.4 : idx === 1 ? 6.6 : 6.2) + Math.sin(t * 1.8 + idx * 1.9) * 0.28;
      });

      sparks.forEach((sp, i) => {
        const cycle = (t * 1.4 + i * 0.37) % 1;
        sp.position.y = 10.3 + cycle * 4.5;
        sp.rotation.x = t * 3 + i;
        sp.scale.setScalar(Math.max(0.1, 1 - cycle));
      });
    },
  };
}

function buildSkillLab(
  def: BuildingDef,
  theme: THREE.Color,
  accent: THREE.Color,
): { model: THREE.Group; height: number; update: (t: number, dt: number) => void } {
  const model = new THREE.Group();

  const labWhite = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.3,
    metalness: 0.35,
  });
  const ribMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.32,
    metalness: 0.78,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: theme,
    transparent: true,
    opacity: 0.24,
    roughness: 0.08,
    metalness: 0.1,
    transmission: 0.35,
    depthWrite: false,
  });
  const accentGlow = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  // Elevated circular lab collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.1, 1.8, 12), labWhite);
  collar.position.y = 1.5;
  collar.castShadow = true;
  collar.receiveShadow = true;
  model.add(collar);

  const collarRing = new THREE.Mesh(new THREE.TorusGeometry(4.85, 0.14, 10, 36), accentGlow);
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.y = 2.35;
  model.add(collarRing);

  // Inner glowing core column
  const coreCol = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.9, 6.2, 12), accentGlow);
  coreCol.position.y = 4.6;
  model.add(coreCol);

  // Geodesic glass dome + structural wireframe shell
  const dome = new THREE.Mesh(
    new THREE.IcosahedronGeometry(4.35, 2),
    glassMat,
  );
  dome.position.y = 4.6;
  model.add(dome);

  const wire = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(4.42, 1)),
    new THREE.LineBasicMaterial({ color: def.accentColor, transparent: true, opacity: 0.8 }),
  );
  wire.position.y = 4.6;
  model.add(wire);

  // Orbiting colored skill spheres inside the dome
  const orbPivot = new THREE.Group();
  orbPivot.position.y = 5.0;
  model.add(orbPivot);
  const orbColors = [0x38bdf8, 0xa855f7, 0x34d399, 0xfbbf24, 0xf472b6, 0x60a5fa];
  const orbs: THREE.Mesh[] = [];
  for (let i = 0; i < orbColors.length; i++) {
    const a = (i / orbColors.length) * Math.PI * 2;
    const mat = new THREE.MeshStandardMaterial({
      color: orbColors[i],
      emissive: orbColors[i],
      emissiveIntensity: 1.15,
      roughness: 0.2,
    });
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 16), mat);
    orb.position.set(Math.cos(a) * 2.55, Math.sin(a * 2) * 1.1, Math.sin(a) * 2.55);
    orbPivot.add(orb);
    orbs.push(orb);
  }

  // Spinning twin outer antenna rings
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(5.35, 0.14, 10, 48), ribMat);
  ringA.position.y = 5.2;
  ringA.rotation.x = Math.PI * 0.34;
  model.add(ringA);

  const ringB = new THREE.Mesh(new THREE.TorusGeometry(5.85, 0.1, 10, 48), accentGlow);
  ringB.position.y = 5.2;
  ringB.rotation.z = Math.PI * 0.38;
  model.add(ringB);

  // Top spire emitter
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.6, 2.8, 8), ribMat);
  spire.position.y = 10.2;
  model.add(spire);
  const topOrb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 16), accentGlow);
  topOrb.position.y = 11.9;
  model.add(topOrb);

  return {
    model,
    height: 13.4,
    update(t: number): void {
      orbPivot.rotation.y = t * 0.85;
      orbs.forEach((orb, idx) => {
        orb.position.y = Math.sin(t * 2.1 + idx * 1.05) * 1.45;
      });
      ringA.rotation.y = t * 0.4;
      ringA.rotation.x = Math.PI * 0.34 + Math.sin(t * 0.7) * 0.15;
      ringB.rotation.x = -t * 0.55;
      ringB.rotation.y = t * 0.3;
      topOrb.scale.setScalar(1 + Math.sin(t * 3.5) * 0.12);
    },
  };
}

function buildObservatory(
  _def: BuildingDef,
  theme: THREE.Color,
  accent: THREE.Color,
): { model: THREE.Group; height: number; update: (t: number, dt: number) => void } {
  const model = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.45,
    metalness: 0.25,
  });
  const slateMat = new THREE.MeshStandardMaterial({
    color: 0x43577a,
    roughness: 0.4,
    metalness: 0.45,
  });
  const starGlow = new THREE.MeshStandardMaterial({
    color: theme,
    emissive: theme,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const nebulaGlow = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const sunGold = new THREE.MeshStandardMaterial({
    color: 0xffd166,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });

  // Curved cylindrical tower drum
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.1, 7.2, 20), slateMat);
  drum.position.y = 4.2;
  drum.castShadow = true;
  drum.receiveShadow = true;
  model.add(drum);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 3.7, 0.75, 20), stoneMat);
  collar.position.y = 7.9;
  collar.castShadow = true;
  model.add(collar);

  const collarGlow = new THREE.Mesh(new THREE.TorusGeometry(3.92, 0.12, 8, 36), starGlow);
  collarGlow.rotation.x = Math.PI / 2;
  collarGlow.position.y = 7.9;
  model.add(collarGlow);

  // Side balcony fin
  const balcony = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.0, 2.2, 8), slateMat);
  balcony.position.set(3.2, 5.2, 1.6);
  model.add(balcony);

  // Rotating observatory dome turret + telescope arm
  const domePivot = new THREE.Group();
  domePivot.position.y = 8.2;
  model.add(domePivot);

  const domeHem = new THREE.Mesh(
    new THREE.SphereGeometry(3.45, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
    stoneMat,
  );
  domeHem.castShadow = true;
  domePivot.add(domeHem);

  // Dark slit stripe
  const slit = new THREE.Mesh(new THREE.BoxGeometry(1.05, 3.2, 2.8), new THREE.MeshStandardMaterial({ color: 0x0b1224, roughness: 0.3 }));
  slit.position.set(0, 1.9, 1.95);
  slit.rotation.x = 0.35;
  domePivot.add(slit);

  // Telescope barrel extending skyward
  const scopeGroup = new THREE.Group();
  scopeGroup.position.set(0, 1.85, 1.3);
  scopeGroup.rotation.x = -0.62;
  domePivot.add(scopeGroup);

  const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.62, 5.8, 16), slateMat);
  scopeTube.rotation.x = Math.PI / 2;
  scopeTube.position.z = 2.1;
  scopeTube.castShadow = true;
  scopeGroup.add(scopeTube);

  const lensRing = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.08, 8, 20), nebulaGlow);
  lensRing.position.z = 5.0;
  scopeGroup.add(lensRing);

  // Floating Celestial Planetary Orrery hovering high above the dome
  const orrery = new THREE.Group();
  orrery.position.y = 15.2;
  model.add(orrery);

  const orrerySun = new THREE.Mesh(new THREE.SphereGeometry(0.95, 20, 20), sunGold);
  orrery.add(orrerySun);

  const orbitSpecs = [
    { radius: 2.1, size: 0.32, color: 0x38bdf8, speed: 1.4, tilt: 0.25 },
    { radius: 3.3, size: 0.44, color: 0xe879f9, speed: -0.9, tilt: -0.3 },
    { radius: 4.5, size: 0.38, color: 0x34d399, speed: 0.62, tilt: 0.18 },
  ];
  const planets: Array<{ pivot: THREE.Group; speed: number }> = [];
  orbitSpecs.forEach((spec) => {
    const orbitPivot = new THREE.Group();
    orbitPivot.rotation.x = spec.tilt;
    orrery.add(orbitPivot);

    const track = new THREE.Mesh(
      new THREE.TorusGeometry(spec.radius, 0.045, 6, 48),
      new THREE.MeshBasicMaterial({ color: spec.color, transparent: true, opacity: 0.55 }),
    );
    track.rotation.x = Math.PI / 2;
    orbitPivot.add(track);

    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(spec.size, 14, 14),
      new THREE.MeshStandardMaterial({
        color: spec.color,
        emissive: spec.color,
        emissiveIntensity: 0.8,
        roughness: 0.25,
      }),
    );
    planet.position.x = spec.radius;
    orbitPivot.add(planet);

    if (spec.radius === 3.3) {
      const satRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.05, 6, 24),
        sunGold,
      );
      satRing.rotation.x = Math.PI * 0.4;
      planet.add(satRing);
    }

    planets.push({ pivot: orbitPivot, speed: spec.speed });
  });

  return {
    model,
    height: 17.6,
    update(t: number): void {
      domePivot.rotation.y = Math.sin(t * 0.26) * 0.9;
      scopeGroup.rotation.x = -0.62 + Math.sin(t * 0.4) * 0.12;
      orrery.position.y = 15.2 + Math.sin(t * 1.3) * 0.35;
      orrerySun.rotation.y = t * 0.8;
      planets.forEach((p) => {
        p.pivot.rotation.y = t * p.speed;
      });
    },
  };
}

function buildTrophyArena(
  def: BuildingDef,
  theme: THREE.Color,
  accent: THREE.Color,
): { model: THREE.Group; height: number; update: (t: number, dt: number) => void } {
  const model = new THREE.Group();

  const marbleMat = new THREE.MeshStandardMaterial({
    color: 0xe6e0d5,
    roughness: 0.36,
    metalness: 0.3,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x4a3d5a,
    roughness: 0.48,
    metalness: 0.45,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: theme,
    emissive: 0xd97706,
    emissiveIntensity: 0.95,
    roughness: 0.18,
    metalness: 0.85,
  });
  const roseMat = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  // Dramatic hexagonal colosseum bowl
  const outerWall = new THREE.Mesh(
    new THREE.CylinderGeometry(5.6, 5.1, 3.8, 6, 1, true),
    marbleMat,
  );
  outerWall.position.y = 2.5;
  outerWall.material.side = THREE.DoubleSide;
  outerWall.castShadow = true;
  outerWall.receiveShadow = true;
  model.add(outerWall);

  // Tiered arena rim
  const rim = new THREE.Mesh(new THREE.TorusGeometry(5.55, 0.38, 8, 6), darkMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 4.4;
  model.add(rim);

  // Glowing inner arena floor
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(4.7, 4.7, 0.22, 6),
    new THREE.MeshStandardMaterial({
      color: 0x1a1526,
      emissive: def.accentColor,
      emissiveIntensity: 0.25,
      roughness: 0.3,
    }),
  );
  floor.position.y = 0.8;
  model.add(floor);

  // 6 glowing corner pylons
  const pylonCount = 6;
  for (let i = 0; i < pylonCount; i++) {
    const a = (i / pylonCount) * Math.PI * 2;
    const x = Math.cos(a) * 5.65;
    const z = Math.sin(a) * 5.65;

    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.2, 0.9), darkMat);
    pylon.position.set(x, 3.4, z);
    pylon.rotation.y = -a;
    pylon.castShadow = true;
    model.add(pylon);

    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), i % 2 === 0 ? goldMat : roseMat);
    tip.position.set(x, 7.1, z);
    model.add(tip);
  }

  // Hovering holographic golden trophy cup!
  const trophy = new THREE.Group();
  trophy.position.y = 6.2;
  model.add(trophy);

  const cupBase = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.15, 0.55, 12), goldMat);
  cupBase.position.y = -1.6;
  trophy.add(cupBase);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.5, 12), goldMat);
  stem.position.y = -0.65;
  trophy.add(stem);
  const cupBody = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 0.82, 2.15, 16), goldMat);
  cupBody.position.y = 1.05;
  trophy.add(cupBody);
  const cupRim = new THREE.Mesh(new THREE.TorusGeometry(1.58, 0.14, 10, 24), goldMat);
  cupRim.rotation.x = Math.PI / 2;
  cupRim.position.y = 2.1;
  trophy.add(cupRim);
  // Handles
  for (const side of [-1, 1]) {
    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.14, 8, 16, Math.PI),
      goldMat,
    );
    handle.position.set(side * 1.48, 1.15, 0);
    handle.rotation.z = side === -1 ? Math.PI * 0.5 : -Math.PI * 0.5;
    trophy.add(handle);
  }

  // Rising cheering pulse rings
  const pulseRings: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const pr = new THREE.Mesh(
      new THREE.TorusGeometry(3.8, 0.09, 8, 32),
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? def.themeColor : def.accentColor,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      }),
    );
    pr.rotation.x = Math.PI / 2;
    pr.position.y = 1.5 + i * 2.2;
    model.add(pr);
    pulseRings.push(pr);
  }

  return {
    model,
    height: 12.2,
    update(t: number): void {
      trophy.rotation.y = t * 0.85;
      trophy.position.y = 6.2 + Math.sin(t * 2.0) * 0.45;
      pulseRings.forEach((pr, idx) => {
        const cycle = (t * 0.5 + idx / pulseRings.length) % 1;
        pr.position.y = 1.5 + cycle * 9.5;
        pr.scale.setScalar(0.78 + cycle * 0.55);
        (pr.material as THREE.MeshBasicMaterial).opacity = (1 - cycle) * 0.72;
      });
    },
  };
}

function buildSignalRelay(
  def: BuildingDef,
  theme: THREE.Color,
  accent: THREE.Color,
): { model: THREE.Group; height: number; update: (t: number, dt: number) => void } {
  const model = new THREE.Group();

  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.3,
    metalness: 0.55,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x3f5866,
    roughness: 0.46,
    metalness: 0.52,
  });
  const emeraldGlow = new THREE.MeshStandardMaterial({
    color: theme,
    emissive: theme,
    emissiveIntensity: 1.55,
    roughness: 0.2,
  });
  const cyanGlow = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 1.45,
    roughness: 0.2,
  });

  // Triangular tripod legs converging upward
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.52, 11.2, 8), darkMat);
    leg.position.set(Math.cos(a) * 1.9, 5.4, Math.sin(a) * 1.9);
    leg.lookAt(0, 12.2, 0);
    leg.rotateX(Math.PI / 2);
    leg.castShadow = true;
    model.add(leg);
  }

  // Central emitter core mast
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.95, 13.8, 10), alloyMat);
  mast.position.y = 7.4;
  mast.castShadow = true;
  model.add(mast);

  // Stacked glowing relay terrace rings
  [4.2, 7.6, 11.0].forEach((y, idx) => {
    const terrace = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6 - idx * 0.55, 2.3 - idx * 0.5, 0.42, 12),
      darkMat,
    );
    terrace.position.y = y;
    model.add(terrace);

    const glow = new THREE.Mesh(
      new THREE.TorusGeometry(2.65 - idx * 0.55, 0.1, 8, 28),
      idx % 2 === 0 ? emeraldGlow : cyanGlow,
    );
    glow.rotation.x = Math.PI / 2;
    glow.position.y = y;
    model.add(glow);
  });

  // Sweeping motorized parabolic radar dish
  const dishPivot = new THREE.Group();
  dishPivot.position.y = 14.3;
  model.add(dishPivot);

  const dishTilt = new THREE.Group();
  dishTilt.rotation.x = -0.58;
  dishPivot.add(dishTilt);

  const dish = new THREE.Mesh(
    new THREE.SphereGeometry(3.15, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.36),
    alloyMat,
  );
  dish.rotation.x = Math.PI;
  dish.position.y = 0.6;
  dish.material.side = THREE.DoubleSide;
  dish.castShadow = true;
  dishTilt.add(dish);

  const dishTrim = new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.1, 8, 32), emeraldGlow);
  dishTrim.rotation.x = Math.PI / 2;
  dishTrim.position.y = -0.65;
  dishTilt.add(dishTrim);

  const feedArm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.2, 8), darkMat);
  feedArm.position.y = -1.6;
  dishTilt.add(feedArm);

  const feedOrb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 14), cyanGlow);
  feedOrb.position.y = -3.1;
  dishTilt.add(feedOrb);

  // Pulsing concentric signal wave arcs
  const waves: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const w = new THREE.Mesh(
      new THREE.TorusGeometry(1.4, 0.08, 8, 28),
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? def.themeColor : def.accentColor,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
      }),
    );
    w.rotation.x = Math.PI / 2;
    w.position.y = -3.4 - i * 1.4;
    dishTilt.add(w);
    waves.push(w);
  }

  // 3 floating orbital satellite relays circling the tower
  const satPivot = new THREE.Group();
  satPivot.position.y = 9.4;
  model.add(satPivot);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const sat = new THREE.Group();
    sat.position.set(Math.cos(a) * 5.2, (i - 1) * 1.4, Math.sin(a) * 5.2);
    const satBody = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), alloyMat);
    sat.add(satBody);
    const panelGeo = new THREE.BoxGeometry(1.9, 0.06, 0.55);
    const panel = new THREE.Mesh(panelGeo, cyanGlow);
    sat.add(panel);
    satPivot.add(sat);
  }

  return {
    model,
    height: 17.8,
    update(t: number): void {
      dishPivot.rotation.y = t * 0.55;
      satPivot.rotation.y = -t * 0.72;
      waves.forEach((w, idx) => {
        const cycle = (t * 0.9 + idx / waves.length) % 1;
        w.position.y = -3.0 - cycle * 4.8;
        w.scale.setScalar(0.55 + cycle * 2.1);
        (w.material as THREE.MeshBasicMaterial).opacity = (1 - cycle) * 0.85;
      });
    },
  };
}

export function createBuildingLandmark(def: BuildingDef): BuiltLandmark {
  const group = new THREE.Group();
  group.name = `building-${def.id}`;
  group.position.set(def.position.x, def.position.y, def.position.z);

  // Face toward central Antigravity Plaza (0, 0, 0)
  group.lookAt(0, def.position.y, 0);

  const theme = new THREE.Color(def.themeColor);
  const accent = new THREE.Color(def.accentColor);
  const clearedGold = new THREE.Color('#ffd166');
  const clearedEmerald = new THREE.Color('#34d399');

  const { padGroup, baseMat, trimMat, entryRingMat, archMat } = createBasePad(def, theme, accent);
  group.add(padGroup);

  const initialTone = getWorldTonePalette('day');
  let activeTime: TimeOfDay = 'day';

  // Pick unique architectural landmark builder
  let built: { model: THREE.Group; height: number; update: (t: number, dt: number) => void };
  switch (def.id) {
    case 'hq-tower':
      built = buildHQTower(def, theme, accent);
      break;
    case 'code-forge':
      built = buildCodeForge(def, theme, accent);
      break;
    case 'skill-lab':
      built = buildSkillLab(def, theme, accent);
      break;
    case 'observatory':
      built = buildObservatory(def, theme, accent);
      break;
    case 'trophy-arena':
      built = buildTrophyArena(def, theme, accent);
      break;
    case 'signal-relay':
      built = buildSignalRelay(def, theme, accent);
      break;
  }
  group.add(built.model);

  // Vertical translucent beacon beam
  const beamTex = createBeaconBeamTexture();
  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    color: theme,
    transparent: true,
    opacity: 0.34 * initialTone.beamOpacityScale,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 2.2, 42, 16, 1, true),
    beamMat,
  );
  beam.position.y = 21.5;
  group.add(beam);

  // Ground glow halo beneath building
  const glowTex = createRadialGlowTexture(
    'rgba(255,255,255,0.6)',
    'rgba(255,255,255,0.18)',
    'rgba(0,0,0,0)',
  );
  const groundHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(def.radius * 3.1, def.radius * 3.1),
    new THREE.MeshBasicMaterial({
      map: glowTex,
      color: theme,
      transparent: true,
      opacity: 0.32 * initialTone.haloOpacityScale,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  groundHalo.rotation.x = -Math.PI / 2;
  groundHalo.position.y = 0.08;
  group.add(groundHalo);

  // Floating sign label sprite above the landmark
  const labelTex = createBuildingLabelTexture(def.name, def.miniGameTitle, def.themeColor);
  const labelSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: labelTex,
      transparent: true,
      depthTest: false,
    }),
  );
  labelSprite.scale.set(10.8, 2.7, 1);
  labelSprite.position.y = built.height + 2.4;
  group.add(labelSprite);

  // Cleared Crown + Checkmark badge (shown when cleared === true)
  const clearedGroup = new THREE.Group();
  clearedGroup.visible = false;
  clearedGroup.position.y = built.height + 0.3;
  group.add(clearedGroup);

  const crownRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.6, 0.16, 10, 32),
    new THREE.MeshStandardMaterial({
      color: clearedGold,
      emissive: clearedEmerald,
      emissiveIntensity: 1.35,
      roughness: 0.18,
      metalness: 0.75,
    }),
  );
  crownRing.rotation.x = Math.PI / 2;
  clearedGroup.add(crownRing);

  const checkTex = createCheckmarkBadgeTexture();
  const checkSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: checkTex,
      transparent: true,
      depthTest: false,
    }),
  );
  checkSprite.scale.set(3.1, 3.1, 1);
  checkSprite.position.y = 5.4;
  clearedGroup.add(checkSprite);

  // Local point light tinting nearby plaza floor subtly
  const pointLight = new THREE.PointLight(theme, 26 * initialTone.pointLightScale, 22, 1.5);
  pointLight.position.set(0, 6.5, def.radius * 0.4);
  group.add(pointLight);

  // Tag every child mesh so raycasting hits return buildingId cleanly
  tagBuildingId(group, def.id);

  let isCleared = false;
  let isHovered = false;
  const baseLabelY = built.height + 2.4;

  return {
    def,
    group,
    colliderRadius: def.radius * 0.86,
    interactRadius: def.radius + 5.8,

    setCleared(cleared: boolean): void {
      isCleared = cleared;
      clearedGroup.visible = cleared;
      const tone = getWorldTonePalette(activeTime);
      if (cleared) {
        beamMat.color.copy(clearedGold);
        beamMat.opacity = 0.48 * tone.beamOpacityScale;
        entryRingMat.color.copy(clearedEmerald);
        entryRingMat.emissive.copy(clearedGold);
        archMat.color.copy(clearedEmerald);
        archMat.emissive.copy(clearedEmerald);
        (groundHalo.material as THREE.MeshBasicMaterial).color.copy(clearedEmerald);
        pointLight.color.copy(clearedGold);
      } else {
        beamMat.color.copy(theme);
        beamMat.opacity = 0.34 * tone.beamOpacityScale;
        entryRingMat.color.copy(theme);
        entryRingMat.emissive.copy(theme);
        archMat.color.copy(accent);
        archMat.emissive.copy(accent);
        (groundHalo.material as THREE.MeshBasicMaterial).color.copy(theme);
        pointLight.color.copy(theme);
      }
    },

    setHovered(hovered: boolean): void {
      isHovered = hovered;
    },

    setTimeOfDay(time: TimeOfDay): void {
      activeTime = time;
      const tone = getWorldTonePalette(time);
      const isDay = time === 'day';

      baseMat.color.set(tone.padBase);
      baseMat.roughness = isDay ? 0.64 : 0.48;
      baseMat.metalness = isDay ? 0.14 : 0.55;

      trimMat.color.set(tone.padTrim);
      trimMat.roughness = isDay ? 0.5 : 0.35;
      trimMat.metalness = isDay ? 0.24 : 0.72;

      archMat.emissiveIntensity = 1.2 * tone.glowEmissiveScale;
      (groundHalo.material as THREE.MeshBasicMaterial).opacity = 0.32 * tone.haloOpacityScale;
      pointLight.intensity = 26 * tone.pointLightScale;
    },

    update(time: number, dt: number): void {
      built.update(time, dt);
      const tone = getWorldTonePalette(activeTime);

      // Gentle hover scale bounce on label + beam boost
      const targetScale = isHovered ? 1.12 : 1.0;
      const curScaleX = labelSprite.scale.x;
      const nextScaleX = THREE.MathUtils.lerp(curScaleX, 10.8 * targetScale, Math.min(1, dt * 10));
      labelSprite.scale.set(nextScaleX, nextScaleX * 0.25, 1);
      labelSprite.position.y = baseLabelY + Math.sin(time * 1.9 + def.position.x * 0.1) * 0.35;

      const targetEmissive = (isHovered ? 2.4 : isCleared ? 1.85 : 1.4) * tone.glowEmissiveScale;
      entryRingMat.emissiveIntensity = THREE.MathUtils.lerp(
        entryRingMat.emissiveIntensity,
        targetEmissive,
        Math.min(1, dt * 10),
      );
      beamMat.opacity = THREE.MathUtils.lerp(
        beamMat.opacity,
        (isHovered ? 0.62 : isCleared ? 0.45 : 0.3) * tone.beamOpacityScale,
        Math.min(1, dt * 8),
      );

      if (isCleared) {
        crownRing.rotation.z = time * 1.1;
        crownRing.position.y = Math.sin(time * 2.2) * 0.35;
        checkSprite.position.y = 5.4 + Math.sin(time * 2.6) * 0.28;
      }
    },
  };
}
