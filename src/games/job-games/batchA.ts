import * as THREE from 'three';
import type { MiniGameFactory } from '../../types/world';
import { createJobWorldKit } from './shared';

function makeLabelRing(radius: number, color: number): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.78, radius, 24),
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.78 }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.05;
  return m;
}

function makeCarryBox(color: number, w = 0.75, h = 0.55, d = 0.75): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.3 }),
  );
  m.castShadow = true;
  return m;
}

/** Job 0: Univissta Softech — Voter Roll Deduplication & Secretary Briefing */
const univisstaGame: MiniGameFactory = (ctx) => {
  const kit = createJobWorldKit(ctx, {
    title: 'Univissta · Voter Roll Audit',
    subtitle: 'Government Contracts, Data & Policy',
    howToPlay: 'Walk to each flickering duplicate record pedestal and press E/Click to deduplicate it, then brief the Principal Secretary at the north desk!',
    badgeTitle: 'Civic Data Auditor',
    accentColor: '#38bdf8',
    durationSec: 75,
    arenaHalfW: 16,
    arenaHalfD: 13,
    floorColor: 0x0e1d33,
    gridColor: 0x38bdf8,
    actionLabel: 'Audit [E]',
    walls: [
      { x: -7, z: -2, w: 1.4, h: 2.8, d: 1.4, color: 0x334155 },
      { x: 7, z: -2, w: 1.4, h: 2.8, d: 1.4, color: 0x334155 },
      { x: -7, z: 4, w: 1.4, h: 2.8, d: 1.4, color: 0x334155 },
      { x: 7, z: 4, w: 1.4, h: 2.8, d: 1.4, color: 0x334155 },
    ],
  });

  const dupeCoords: Array<[number, number]> = [
    [-11, -7],
    [11, -7],
    [-11, 2],
    [11, 2],
    [-10, 9],
    [10, 9],
  ];

  interface RecNode {
    pos: THREE.Vector3;
    gem: THREE.Mesh;
    ring: THREE.Mesh;
    cleaned: boolean;
  }
  const nodes: RecNode[] = dupeCoords.map(([x, z]) => {
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.85, 0.9, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.5 }),
    );
    ped.position.set(x, 0.45, z);
    ped.castShadow = true;
    kit.scene.add(ped);

    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.55, 0),
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xbe123c, emissiveIntensity: 0.7 }),
    );
    gem.position.set(x, 1.55, z);
    kit.scene.add(gem);

    const ring = makeLabelRing(1.5, 0xf43f5e);
    ring.position.set(x, 0.05, z);
    kit.scene.add(ring);
    return { pos: new THREE.Vector3(x, 0, z), gem, ring, cleaned: false };
  });

  // Principal Secretary Briefing Desk (north center)
  const deskPos = new THREE.Vector3(0, 0, -9.2);
  const desk = new THREE.Mesh(
    new THREE.BoxGeometry(4.6, 1.15, 1.7),
    new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.3, metalness: 0.45 }),
  );
  desk.position.set(deskPos.x, 0.58, deskPos.z);
  kit.scene.add(desk);
  const deskRing = makeLabelRing(2.8, 0x64748b);
  deskRing.position.set(deskPos.x, 0.06, deskPos.z + 1.1);
  kit.scene.add(deskRing);

  let cleaned = 0;
  kit.setObjective('Deduplicate all 6 red voter-roll nodes');
  kit.setProgress(0, nodes.length, 'Cleaned');

  kit.onTick((dt, elapsed) => {
    for (const n of nodes) {
      n.gem.rotation.y += dt * (n.cleaned ? 1.0 : 3.2);
      n.gem.position.y = 1.5 + Math.sin(elapsed * 3 + n.pos.x) * 0.16;
    }
  });

  kit.onAction(() => {
    if (cleaned < nodes.length) {
      const target = nodes.find((n) => !n.cleaned && n.pos.distanceTo(kit.playerPos) < 2.8);
      if (target) {
        target.cleaned = true;
        cleaned += 1;
        const mat = target.gem.material as THREE.MeshStandardMaterial;
        mat.color.setHex(0x10b981);
        mat.emissive.setHex(0x059669);
        (target.ring.material as THREE.MeshBasicMaterial).color.setHex(0x10b981);
        kit.spawnBurst(target.gem.position, 0x38bdf8, 16);
        kit.addScore(150);
        kit.setProgress(cleaned, nodes.length, 'Cleaned');
        ctx.sound.playScore();
        if (cleaned === nodes.length) {
          (deskRing.material as THREE.MeshBasicMaterial).color.setHex(0xfbbf24);
          kit.setObjective('All clean! Brief the Principal Secretary (north gold desk)');
          kit.showBanner('Rolls Deduplicated! Head to the Gold Desk!', '#fbbf24');
        } else {
          kit.showBanner(`Record verified (${cleaned}/${nodes.length})`, '#38bdf8');
        }
      }
    } else if (kit.playerPos.distanceTo(new THREE.Vector3(deskPos.x, 0, deskPos.z + 1.1)) < 3.6) {
      kit.spawnBurst(deskPos, 0xfbbf24, 24);
      kit.addScore(350);
      kit.showWin('Presented clean electoral voter rolls to the Principal Secretary!');
    }
  });

  return kit;
};

/** Job 1: Zomato/Swiggy/Uber — Hover Scooter Cloud Kitchen Delivery Research */
const deliveryResearchGame: MiniGameFactory = (ctx) => {
  const kit = createJobWorldKit(ctx, {
    title: 'Zomato · Cloud Kitchen Research',
    subtitle: 'Bottom-of-the-Stack Delivery Run',
    howToPlay: 'Pick up hot biryani orders at the orange Cloud Kitchen pass (E) and ride your hover-scooter to each glowing customer drop-off!',
    badgeTitle: 'Route Economist',
    accentColor: '#f97316',
    durationSec: 75,
    arenaHalfW: 19,
    arenaHalfD: 15,
    floorColor: 0x1a1520,
    gridColor: 0xf97316,
    vehicleMode: 'scooter',
    playerSpeed: 12,
    actionLabel: 'Pick / Drop [E]',
    walls: [
      { x: -6, z: -3, w: 4, h: 1.8, d: 2, color: 0x334155 },
      { x: 6, z: 3, w: 4, h: 1.8, d: 2, color: 0x334155 },
      { x: -7, z: 6, w: 2, h: 1.6, d: 4, color: 0x475569 },
    ],
  });

  const kitchenPos = new THREE.Vector3(0, 0, -10.5);
  const kitchen = new THREE.Mesh(
    new THREE.BoxGeometry(5.5, 2.2, 2.6),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35 }),
  );
  kitchen.position.set(kitchenPos.x, 1.1, kitchenPos.z - 1.2);
  kit.scene.add(kitchen);
  const kitchenRing = makeLabelRing(2.8, 0xf97316);
  kitchenRing.position.set(kitchenPos.x, 0.06, kitchenPos.z + 1.0);
  kit.scene.add(kitchenRing);

  const stops: Array<{ pos: THREE.Vector3; note: string; mesh: THREE.Mesh; ring: THREE.Mesh; done: boolean }> = [
    { pos: new THREE.Vector3(-14, 0, -8), note: 'Mapped fuel & rider wait time', mesh: null as unknown as THREE.Mesh, ring: null as unknown as THREE.Mesh, done: false },
    { pos: new THREE.Vector3(14, 0, -7), note: 'Measured packaging heat retention', mesh: null as unknown as THREE.Mesh, ring: null as unknown as THREE.Mesh, done: false },
    { pos: new THREE.Vector3(13, 0, 10), note: 'Captured platform commission math', mesh: null as unknown as THREE.Mesh, ring: null as unknown as THREE.Mesh, done: false },
    { pos: new THREE.Vector3(-13, 0, 10), note: 'Studied 1am solo order behavior', mesh: null as unknown as THREE.Mesh, ring: null as unknown as THREE.Mesh, done: false },
  ];

  stops.forEach((s) => {
    const house = new THREE.Mesh(
      new THREE.ConeGeometry(1.15, 2.2, 4),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5 }),
    );
    house.position.set(s.pos.x, 1.1, s.pos.z);
    kit.scene.add(house);
    const ring = makeLabelRing(2.4, 0x334155);
    ring.position.set(s.pos.x, 0.06, s.pos.z);
    kit.scene.add(ring);
    s.mesh = house;
    s.ring = ring;
  });

  let activeIdx = 0;
  let carrying = false;
  let delivered = 0;
  kit.setObjective('Ride to the orange Cloud Kitchen pass & press E to grab order #1');
  kit.setProgress(0, stops.length, 'Orders');

  kit.onTick((_dt, elapsed) => {
    stops.forEach((s, idx) => {
      const mat = s.ring.material as THREE.MeshBasicMaterial;
      if (s.done) {
        mat.color.setHex(0x10b981);
      } else if (carrying && idx === activeIdx) {
        mat.color.setHex(0xfbbf24);
        s.mesh.position.y = 1.1 + Math.sin(elapsed * 5) * 0.22;
      } else {
        mat.color.setHex(0x334155);
        s.mesh.position.y = 1.1;
      }
    });
  });

  kit.onAction(() => {
    if (!carrying) {
      if (kit.playerPos.distanceTo(new THREE.Vector3(kitchenPos.x, 0, kitchenPos.z + 1.0)) < 4.0) {
        carrying = true;
        kit.setCarryMesh(makeCarryBox(0xf97316, 0.85, 0.65, 0.85));
        ctx.sound.playClick();
        kit.setObjective(`Deliver order #${activeIdx + 1} to the pulsing gold beacon!`);
        kit.showBanner('Hot Order Loaded — Ride!', '#f97316');
      }
    } else {
      const stop = stops[activeIdx];
      if (stop && kit.playerPos.distanceTo(stop.pos) < 3.6) {
        carrying = false;
        stop.done = true;
        kit.setCarryMesh(null);
        delivered += 1;
        activeIdx += 1;
        (stop.mesh.material as THREE.MeshStandardMaterial).color.setHex(0x10b981);
        kit.spawnBurst(stop.pos, 0xfbbf24, 18);
        kit.addScore(220);
        kit.setProgress(delivered, stops.length, 'Orders');
        ctx.sound.playScore();
        kit.showBanner(`Delivered! ${stop.note}`, '#10b981');
        if (delivered === stops.length) {
          kit.showWin('Completed all 4 Hyderabad delivery routes with real unit-economic insights!');
        } else {
          kit.setObjective(`Return to Cloud Kitchen pass for order #${activeIdx + 1}`);
        }
      }
    }
  });

  return kit;
};

/** Job 2: Fourth Partner Energy — Solar Panels & Wind Turbines */
const energyGame: MiniGameFactory = (ctx) => {
  const kit = createJobWorldKit(ctx, {
    title: 'Fourth Partner · Renewable Grid',
    subtitle: 'Solar & Wind Marketing + Contraband AI Speed',
    howToPlay: 'Walk to all 4 dusty solar panels and 2 stalled wind turbines. Press E/Click to clean & energize the whole renewable grid!',
    badgeTitle: 'Grid Energizer',
    accentColor: '#eab308',
    durationSec: 65,
    arenaHalfW: 16,
    arenaHalfD: 13,
    floorColor: 0x0f2422,
    gridColor: 0x10b981,
    actionLabel: 'Energize [E]',
  });

  interface EnergyUnit {
    pos: THREE.Vector3;
    type: 'solar' | 'wind';
    rotor?: THREE.Group;
    surface?: THREE.Mesh;
    ring: THREE.Mesh;
    active: boolean;
  }

  const units: EnergyUnit[] = [];
  const solarCoords: Array<[number, number]> = [
    [-10, -5],
    [-4, -5],
    [4, -5],
    [10, -5],
  ];
  for (const [x, z] of solarCoords) {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.35, 1.0, 8),
      new THREE.MeshStandardMaterial({ color: 0x475569 }),
    );
    base.position.set(x, 0.5, z);
    kit.scene.add(base);
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.14, 1.7),
      new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9 }),
    );
    panel.position.set(x, 1.15, z);
    panel.rotation.x = 0.4;
    kit.scene.add(panel);
    const ring = makeLabelRing(2.1, 0xf59e0b);
    ring.position.set(x, 0.05, z);
    kit.scene.add(ring);
    units.push({ pos: new THREE.Vector3(x, 0, z), type: 'solar', surface: panel, ring, active: false });
  }

  for (const [x, z] of [[-8, 5], [8, 5]] as Array<[number, number]>) {
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.34, 4.4, 8),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35 }),
    );
    mast.position.set(x, 2.2, z);
    kit.scene.add(mast);
    const rotor = new THREE.Group();
    rotor.position.set(x, 4.2, z + 0.25);
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8 });
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.2, 0.08), bladeMat);
      b.position.y = 1.0;
      const pivot = new THREE.Group();
      pivot.rotation.z = (i * Math.PI * 2) / 3;
      pivot.add(b);
      rotor.add(pivot);
    }
    kit.scene.add(rotor);
    const ring = makeLabelRing(2.3, 0xf59e0b);
    ring.position.set(x, 0.05, z);
    kit.scene.add(ring);
    units.push({ pos: new THREE.Vector3(x, 0, z), type: 'wind', rotor, ring, active: false });
  }

  let doneCount = 0;
  kit.setObjective('Clean 4 solar panels & spin up 2 wind turbines');
  kit.setProgress(0, units.length, 'Grid');

  kit.onTick((dt) => {
    for (const u of units) {
      if (u.rotor) u.rotor.rotation.z += dt * (u.active ? 5.2 : 0.2);
    }
  });

  kit.onAction(() => {
    const target = units.find((u) => !u.active && u.pos.distanceTo(kit.playerPos) < 3.2);
    if (!target) return;
    target.active = true;
    doneCount += 1;
    (target.ring.material as THREE.MeshBasicMaterial).color.setHex(0x10b981);
    if (target.surface) {
      const m = target.surface.material as THREE.MeshStandardMaterial;
      m.color.setHex(0x0284c7);
      m.emissive.setHex(0x0369a1);
      m.emissiveIntensity = 0.65;
      m.roughness = 0.2;
    }
    kit.spawnBurst(new THREE.Vector3(target.pos.x, 1.5, target.pos.z), 0xfde047, 16);
    kit.addScore(180);
    kit.setProgress(doneCount, units.length, 'Grid');
    ctx.sound.playScore();
    kit.showBanner(target.type === 'solar' ? 'Solar Panel Gleaming!' : 'Turbine Spinning Full Power!', '#10b981');
    if (doneCount === units.length) {
      kit.showWin('Energized all 6 renewable units — 100% clean power campaign launched!');
    }
  });

  return kit;
};

/** Job 3: TechIntelli Solutions — Analytics & Operations 3D Bar Chart */
const analyticsGame: MiniGameFactory = (ctx) => {
  const kit = createJobWorldKit(ctx, {
    title: 'TechIntelli · Analytics Sync',
    subtitle: 'Tableau, SQL, GA, Salesforce & SEMrush',
    howToPlay: 'Collect all 5 glowing data crystal orbs around the racks (E) and deposit each into the central Dashboard Console to grow the 3D bar chart!',
    badgeTitle: 'Pipeline Analyst',
    accentColor: '#6366f1',
    durationSec: 70,
    arenaHalfW: 16,
    arenaHalfD: 13,
    floorColor: 0x0e1028,
    gridColor: 0x818cf8,
    actionLabel: 'Collect / Sync [E]',
  });

  const hubPos = new THREE.Vector3(0, 0, 0);
  const hubRing = makeLabelRing(2.8, 0x22d3ee);
  kit.scene.add(hubRing);

  const colors = [0x38bdf8, 0xa855f7, 0x10b981, 0xf59e0b, 0xf472b6];
  const labels = ['SQL', 'Tableau', 'GA4', 'Salesforce', 'SEMrush'];
  const coords: Array<[number, number]> = [
    [-11, -7],
    [11, -7],
    [12, 4],
    [0, 9.5],
    [-12, 4],
  ];

  const orbs = coords.map(([x, z], i) => {
    const mesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.62, 0),
      new THREE.MeshStandardMaterial({ color: colors[i], emissive: colors[i], emissiveIntensity: 0.65 }),
    );
    mesh.position.set(x, 1.35, z);
    kit.scene.add(mesh);
    const ring = makeLabelRing(1.6, colors[i]);
    ring.position.set(x, 0.05, z);
    kit.scene.add(ring);
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 1, 0.65),
      new THREE.MeshStandardMaterial({ color: colors[i], emissive: colors[i], emissiveIntensity: 0.45 }),
    );
    bar.scale.y = 0.2;
    bar.position.set((i - 2) * 0.9, 0.1, 0);
    kit.scene.add(bar);
    return { pos: new THREE.Vector3(x, 0, z), mesh, ring, bar, color: colors[i], label: labels[i], picked: false, synced: false };
  });

  let carryingIdx: number | null = null;
  let synced = 0;
  kit.setObjective('Grab any data orb (SQL, Tableau, GA4, Salesforce, SEMrush)');
  kit.setProgress(0, orbs.length, 'Synced');

  kit.onTick((dt, elapsed) => {
    for (const o of orbs) {
      if (!o.picked) {
        o.mesh.rotation.y += dt * 2.5;
        o.mesh.position.y = 1.35 + Math.sin(elapsed * 3 + o.pos.x) * 0.18;
      }
    }
  });

  kit.onAction(() => {
    if (carryingIdx === null) {
      const idx = orbs.findIndex((o) => !o.picked && o.pos.distanceTo(kit.playerPos) < 2.9);
      if (idx !== -1) {
        const o = orbs[idx];
        o.picked = true;
        o.mesh.visible = false;
        o.ring.visible = false;
        carryingIdx = idx;
        kit.setCarryMesh(makeCarryBox(o.color, 0.65, 0.65, 0.65));
        ctx.sound.playClick();
        kit.setObjective(`Bring ${o.label} to the center Dashboard Console!`);
        kit.showBanner(`Picked up ${o.label}`, '#38bdf8');
      }
    } else if (kit.playerPos.distanceTo(hubPos) < 3.4) {
      const o = orbs[carryingIdx];
      o.synced = true;
      carryingIdx = null;
      kit.setCarryMesh(null);
      synced += 1;
      const targetH = 1.4 + synced * 0.7;
      o.bar.scale.y = targetH;
      o.bar.position.y = targetH / 2;
      kit.spawnBurst(hubPos, o.color, 18);
      kit.addScore(180);
      kit.setProgress(synced, orbs.length, 'Synced');
      ctx.sound.playScore();
      kit.showBanner(`${o.label} connected to pipeline!`, '#22d3ee');
      if (synced === orbs.length) {
        kit.showWin('All 5 analytics sources synced — live 3D operations dashboard online!');
      } else {
        kit.setObjective('Grab the next data orb around the floor');
      }
    }
  });

  return kit;
};

/** Job 4: EventTitans — Deliver Value SaaS Modules, Avoid Vanity Bloat */
const eventTitansGame: MiniGameFactory = (ctx) => {
  const kit = createJobWorldKit(ctx, {
    title: 'EventTitans · Value vs Bloat',
    subtitle: 'Event Management SaaS ($2K–$10K Deals)',
    howToPlay: 'Pick up all 5 GREEN real-value SaaS modules (E) and deliver them to the north Buyer Stage. Skip the RED vanity-bloat crates!',
    badgeTitle: 'SaaS Truth Teller',
    accentColor: '#10b981',
    durationSec: 70,
    arenaHalfW: 16,
    arenaHalfD: 13,
    floorColor: 0x0f1f29,
    gridColor: 0x10b981,
    actionLabel: 'Grab / Pitch [E]',
  });

  const stagePos = new THREE.Vector3(0, 0, -9.2);
  const stage = new THREE.Mesh(
    new THREE.BoxGeometry(6.5, 0.8, 2.8),
    new THREE.MeshStandardMaterial({ color: 0x6366f1, emissive: 0x4338ca, emissiveIntensity: 0.35 }),
  );
  stage.position.set(stagePos.x, 0.4, stagePos.z);
  kit.scene.add(stage);
  const stageRing = makeLabelRing(3.1, 0xfbbf24);
  stageRing.position.set(stagePos.x, 0.06, stagePos.z + 1.5);
  kit.scene.add(stageRing);

  const items: Array<{ pos: THREE.Vector3; mesh: THREE.Mesh; good: boolean; taken: boolean; label: string }> = [
    { pos: new THREE.Vector3(-11, 0, -1), mesh: null as unknown as THREE.Mesh, good: true, taken: false, label: 'Ticketing' },
    { pos: new THREE.Vector3(-5, 0, 6), mesh: null as unknown as THREE.Mesh, good: true, taken: false, label: 'Crew Sync' },
    { pos: new THREE.Vector3(5, 0, 6), mesh: null as unknown as THREE.Mesh, good: true, taken: false, label: 'Check-In' },
    { pos: new THREE.Vector3(11, 0, -1), mesh: null as unknown as THREE.Mesh, good: true, taken: false, label: 'Live ROI' },
    { pos: new THREE.Vector3(0, 0, 9), mesh: null as unknown as THREE.Mesh, good: true, taken: false, label: 'Buyer Trust' },
    { pos: new THREE.Vector3(-10, 0, 8), mesh: null as unknown as THREE.Mesh, good: false, taken: false, label: 'Fake Likes' },
    { pos: new THREE.Vector3(10, 0, 8), mesh: null as unknown as THREE.Mesh, good: false, taken: false, label: 'Spam Views' },
    { pos: new THREE.Vector3(-4, 0, -1), mesh: null as unknown as THREE.Mesh, good: false, taken: false, label: 'Invoice Bloat' },
  ];

  items.forEach((it) => {
    const c = it.good ? 0x10b981 : 0xf43f5e;
    const mesh = makeCarryBox(c, 1.0, 1.0, 1.0);
    mesh.position.set(it.pos.x, 0.7, it.pos.z);
    kit.scene.add(mesh);
    it.mesh = mesh;
  });

  let carrying = false;
  let pitched = 0;
  kit.setObjective('Grab the 5 GREEN real-value crates → North Buyer Stage');
  kit.setProgress(0, 5, 'Pitched');

  kit.onTick((dt) => {
    for (const it of items) {
      if (!it.taken) it.mesh.rotation.y += dt * (it.good ? 1.8 : 2.8);
    }
  });

  kit.onAction(() => {
    if (!carrying) {
      const hit = items.find((it) => !it.taken && it.pos.distanceTo(kit.playerPos) < 2.6);
      if (!hit) return;
      if (!hit.good) {
        kit.addScore(-30);
        ctx.sound.playError();
        kit.spawnBurst(hit.pos, 0xf43f5e, 10);
        kit.showBanner(`Skipped bloat: ${hit.label}! (−30)`, '#f43f5e');
        return;
      }
      hit.taken = true;
      hit.mesh.visible = false;
      carrying = true;
      kit.setCarryMesh(makeCarryBox(0x10b981, 0.75, 0.75, 0.75));
      ctx.sound.playClick();
      kit.setObjective(`Deliver "${hit.label}" to the gold Buyer Stage!`);
      kit.showBanner(`Picked up ${hit.label}`, '#10b981');
    } else if (kit.playerPos.distanceTo(new THREE.Vector3(stagePos.x, 0, stagePos.z + 1.5)) < 3.8) {
      carrying = false;
      kit.setCarryMesh(null);
      pitched += 1;
      kit.spawnBurst(stagePos, 0xfbbf24, 16);
      kit.addScore(200);
      kit.setProgress(pitched, 5, 'Pitched');
      ctx.sound.playScore();
      if (pitched === 5) {
        kit.showWin('Shipped all 5 genuine SaaS value features — zero vanity bloat!');
      } else {
        kit.setObjective('Grab the next GREEN value module');
      }
    }
  });

  return kit;
};

/** Job 5: Amazon — Customer Service 2-Minute Handle Time & LTV */
const amazonGame: MiniGameFactory = (ctx) => {
  const kit = createJobWorldKit(ctx, {
    title: 'Amazon · LTV Support Sprint',
    subtitle: 'Customer Psychology & 2-Min Handle Time',
    howToPlay: 'Sprint between the 5 glowing amber customer beacons and press E/Click to resolve every case fast for maximum CSAT & LTV!',
    badgeTitle: 'Customer Champion',
    accentColor: '#f59e0b',
    durationSec: 60,
    arenaHalfW: 16,
    arenaHalfD: 13,
    floorColor: 0x161a26,
    gridColor: 0xf59e0b,
    playerSpeed: 12.2,
    actionLabel: 'Resolve [E]',
    walls: [
      { x: 0, z: -2, w: 4, h: 1.8, d: 1.2, color: 0x334155 },
      { x: 0, z: 4, w: 4, h: 1.8, d: 1.2, color: 0x334155 },
    ],
  });

  const cases = [
    { pos: new THREE.Vector3(-11, 0, -7), label: 'Return Policy Insight' },
    { pos: new THREE.Vector3(11, 0, -7), label: 'LTV Escalation Save' },
    { pos: new THREE.Vector3(-12, 0, 2), label: 'Logistics Delay Fix' },
    { pos: new THREE.Vector3(12, 0, 2), label: 'Prime Trust Recovery' },
    { pos: new THREE.Vector3(0, 0, 9), label: 'Root-Cause Metric Note' },
  ].map((c) => {
    const desk = new THREE.Mesh(
      new THREE.CylinderGeometry(1.0, 1.15, 0.95, 6),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 }),
    );
    desk.position.set(c.pos.x, 0.48, c.pos.z);
    kit.scene.add(desk);
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.85 }),
    );
    beacon.position.set(c.pos.x, 1.7, c.pos.z);
    kit.scene.add(beacon);
    const ring = makeLabelRing(2.1, 0xf59e0b);
    ring.position.set(c.pos.x, 0.05, c.pos.z);
    kit.scene.add(ring);
    return { ...c, beacon, ring, resolved: false };
  });

  let resolvedCount = 0;
  kit.setObjective('Resolve all 5 amber customer stations before time expires');
  kit.setProgress(0, cases.length, 'Tickets');

  kit.onTick((_dt, elapsed) => {
    for (const c of cases) {
      if (!c.resolved) {
        c.beacon.position.y = 1.65 + Math.sin(elapsed * 5 + c.pos.x) * 0.22;
      }
    }
  });

  kit.onAction(() => {
    const target = cases.find((c) => !c.resolved && c.pos.distanceTo(kit.playerPos) < 3.0);
    if (!target) return;
    target.resolved = true;
    resolvedCount += 1;
    const mat = target.beacon.material as THREE.MeshStandardMaterial;
    mat.color.setHex(0x10b981);
    mat.emissive.setHex(0x059669);
    (target.ring.material as THREE.MeshBasicMaterial).color.setHex(0x10b981);
    kit.spawnBurst(target.beacon.position, 0xfbbf24, 16);
    kit.addScore(180 + Math.round(kit.getTimeLeft() * 2));
    kit.setProgress(resolvedCount, cases.length, 'Tickets');
    ctx.sound.playScore();
    kit.showBanner(`Resolved: ${target.label}`, '#10b981');
    if (resolvedCount === cases.length) {
      kit.showWin('5/5 customer cases resolved under SLA — consumer psychology & LTV mastered!');
    }
  });

  return kit;
};

/** Job 6: Shining Sydney — Equipment Leverage -> Million-Dollar Subcontract */
const shiningSydneyGame: MiniGameFactory = (ctx) => {
  const kit = createJobWorldKit(ctx, {
    title: 'Shining Sydney · Trade Contract',
    subtitle: 'Gig Work to Million-Dollar Subcontract',
    howToPlay: 'Collect 3 capital-leverage machines (cyan) then complete 3 site contracts (gold) with E/Click to win the Million-Dollar Subcontract!',
    badgeTitle: 'Site Contractor',
    accentColor: '#22d3ee',
    durationSec: 75,
    arenaHalfW: 17,
    arenaHalfD: 13,
    floorColor: 0x10232b,
    gridColor: 0x22d3ee,
    actionLabel: 'Equip / Fix [E]',
  });

  const tools = [
    { pos: new THREE.Vector3(-11, 0, 7), label: 'Pressure Washer' },
    { pos: new THREE.Vector3(0, 0, 9), label: 'Polisher Rig' },
    { pos: new THREE.Vector3(11, 0, 7), label: 'Trade Van Kit' },
  ].map((t) => {
    const mesh = makeCarryBox(0x22d3ee, 1.0, 0.9, 1.0);
    mesh.position.set(t.pos.x, 0.7, t.pos.z);
    kit.scene.add(mesh);
    const ring = makeLabelRing(1.9, 0x22d3ee);
    ring.position.set(t.pos.x, 0.05, t.pos.z);
    kit.scene.add(ring);
    return { ...t, mesh, ring, taken: false };
  });

  const sites = [
    { pos: new THREE.Vector3(-11, 0, -7), label: 'North Tower Site' },
    { pos: new THREE.Vector3(0, 0, -8), label: 'CBD Plaza Site' },
    { pos: new THREE.Vector3(11, 0, -7), label: 'Harbour Subcontract' },
  ].map((s) => {
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 1.1, 2.2, 6),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 }),
    );
    pillar.position.set(s.pos.x, 1.1, s.pos.z);
    kit.scene.add(pillar);
    const ring = makeLabelRing(2.3, 0x64748b);
    ring.position.set(s.pos.x, 0.06, s.pos.z);
    kit.scene.add(ring);
    return { ...s, pillar, ring, done: false };
  });

  let gearCount = 0;
  let fixedCount = 0;
  kit.setObjective('Phase 1: Gather all 3 cyan equipment rigs (capacity leverage!)');
  kit.setProgress(0, 6, 'Progress');

  kit.onTick((dt) => {
    for (const t of tools) if (!t.taken) t.mesh.rotation.y += dt * 2.2;
  });

  kit.onAction(() => {
    if (gearCount < tools.length) {
      const t = tools.find((x) => !x.taken && x.pos.distanceTo(kit.playerPos) < 2.9);
      if (t) {
        t.taken = true;
        t.mesh.visible = false;
        t.ring.visible = false;
        gearCount += 1;
        kit.setCarryMesh(makeCarryBox(0x22d3ee, 0.6, 0.5, 0.6));
        kit.spawnBurst(t.pos, 0x22d3ee, 14);
        kit.addScore(140);
        kit.setProgress(gearCount, 6, 'Progress');
        ctx.sound.playClick();
        if (gearCount === tools.length) {
          sites.forEach((s) => (s.ring.material as THREE.MeshBasicMaterial).color.setHex(0xfbbf24));
          kit.setObjective('Phase 2: Complete all 3 gold Sydney site contracts!');
          kit.showBanner('Machines Ready! Sell Capacity, Not Hours!', '#fbbf24');
        } else {
          kit.showBanner(`Equipped: ${t.label}`, '#22d3ee');
        }
      }
      return;
    }

    const site = sites.find((s) => !s.done && s.pos.distanceTo(kit.playerPos) < 3.4);
    if (site) {
      site.done = true;
      fixedCount += 1;
      const mat = site.pillar.material as THREE.MeshStandardMaterial;
      mat.color.setHex(0xfbbf24);
      mat.emissive.setHex(0xb45309);
      mat.emissiveIntensity = 0.55;
      (site.ring.material as THREE.MeshBasicMaterial).color.setHex(0x10b981);
      kit.spawnBurst(site.pos, 0xfbbf24, 18);
      kit.addScore(220);
      kit.setProgress(gearCount + fixedCount, 6, 'Progress');
      ctx.sound.playScore();
      kit.showBanner(`Delivered: ${site.label}!`, '#10b981');
      if (fixedCount === sites.length) {
        kit.setCarryMesh(null);
        kit.showWin('Won the Million-Dollar Sydney Subcontract through reliability & equipment leverage!');
      }
    }
  });

  return kit;
};

const FACTORIES: Record<number, MiniGameFactory> = {
  0: univisstaGame,
  1: deliveryResearchGame,
  2: energyGame,
  3: analyticsGame,
  4: eventTitansGame,
  5: amazonGame,
  6: shiningSydneyGame,
};

export function createBatchAGame(jobIndex: number): MiniGameFactory | null {
  return FACTORIES[jobIndex] ?? null;
}
