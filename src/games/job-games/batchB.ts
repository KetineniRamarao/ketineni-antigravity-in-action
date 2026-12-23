import * as THREE from 'three';
import type { MiniGameFactory } from '../../types/world';
import { createJobWorldKit } from './shared';

function makeLabelPad(x: number, z: number, radius: number, color: number, y = 0.04): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.65, radius, 24),
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.78 }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  return m;
}

/** Job 7: HelloFresh, Marley Spoon & The Meat Co — Pick crates -> load van -> drive & deliver */
const createHelloFreshGame: MiniGameFactory = (ctx) => {
  const kit = createJobWorldKit(ctx, {
    title: 'Cold-Chain Last Mile',
    subtitle: 'HelloFresh, Marley Spoon & The Meat Co · Sydney',
    howToPlay: 'Pick 4 chilled crates from the cold-room shelves, load your van, then drive & deliver to 4 Sydney doorsteps!',
    badgeTitle: 'Cold-Chain Captain',
    accentColor: '#38bdf8',
    durationSec: 95,
    arenaHalfW: 20,
    arenaHalfD: 15,
    floorColor: 0x0f2538,
    gridColor: 0x38bdf8,
    actionLabel: 'Pick / Deliver [E]',
    walls: [
      { x: -12, z: -1, w: 12, h: 1.8, d: 0.7, color: 0x1e3a5f }, // Cold-room divider
      { x: -16, z: -9, w: 6, h: 2.2, d: 1.4, color: 0x2563eb }, // Freezer rack
    ],
  });

  // Parked van prop during loading phase
  const parkedVan = new THREE.Group();
  const vanBody = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 1.4, 3.6),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3, metalness: 0.4 }),
  );
  vanBody.position.y = 0.85;
  const vanCab = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.7, 1.1),
    new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 0.4 }),
  );
  vanCab.position.set(0, 1.7, -0.6);
  parkedVan.add(vanBody, vanCab);
  parkedVan.position.set(-2, 0, -4);
  kit.scene.add(parkedVan);
  const vanPad = makeLabelPad(-2, -4, 3.1, 0xfbbf24);
  kit.scene.add(vanPad);

  // 4 chilled crates in cold-room
  const cratePositions = [
    new THREE.Vector3(-14, 0.45, -6),
    new THREE.Vector3(-10, 0.45, -6),
    new THREE.Vector3(-15, 0.45, -11.5),
    new THREE.Vector3(-9.5, 0.45, -11.5),
  ];
  const crates = cratePositions.map((p) => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.75, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 0.6 }),
    );
    m.position.copy(p);
    m.castShadow = true;
    kit.scene.add(m);
    return { mesh: m, taken: false };
  });

  // 4 house doorstep delivery zones (activated after loading)
  const houses = [
    { pos: new THREE.Vector3(12, 0, -9), delivered: false, color: 0x22c55e },
    { pos: new THREE.Vector3(14, 0, 1), delivered: false, color: 0x22c55e },
    { pos: new THREE.Vector3(12, 0, 10), delivered: false, color: 0x22c55e },
    { pos: new THREE.Vector3(-11, 0, 9.5), delivered: false, color: 0x22c55e },
  ].map((h) => {
    const g = new THREE.Group();
    const house = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 2.1, 2.4),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 }),
    );
    house.position.y = 1.05;
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(2.2, 1.3, 4),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 }),
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 2.7;
    const pad = makeLabelPad(0, 2.1, 1.9, 0x34d399);
    g.add(house, roof, pad);
    g.position.copy(h.pos);
    g.visible = false;
    kit.scene.add(g);
    return { ...h, group: g, dropPos: new THREE.Vector3(h.pos.x, 0, h.pos.z + 2.1), pad };
  });

  let phase: 'load' | 'drive' = 'load';
  let carrying = false;
  let loaded = 0;
  let delivered = 0;

  kit.setObjective('Phase 1: Pick chilled crates [E] and load your van!');
  kit.setProgress(0, 4, 'Loaded');

  kit.onAction(() => {
    if (phase === 'load') {
      if (!carrying) {
        const hit = crates.find((c) => !c.taken && kit.playerPos.distanceTo(c.mesh.position) < 2.9);
        if (hit) {
          hit.taken = true;
          hit.mesh.visible = false;
          carrying = true;
          const carried = new THREE.Mesh(
            new THREE.BoxGeometry(0.75, 0.62, 0.75),
            new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x0ea5e9, emissiveIntensity: 0.7 }),
          );
          kit.setCarryMesh(carried);
          kit.showBanner('Bring crate to the yellow van ring!', '#38bdf8');
          ctx.sound.playClick();
        }
      } else if (kit.playerPos.distanceTo(parkedVan.position) < 4.2) {
        carrying = false;
        kit.setCarryMesh(null);
        loaded += 1;
        kit.addScore(100);
        kit.setProgress(loaded, 4, 'Loaded');
        kit.spawnBurst(parkedVan.position.clone().setY(1.2), 0x38bdf8, 12);
        ctx.sound.playScore();

        if (loaded >= 4) {
          phase = 'drive';
          parkedVan.visible = false;
          vanPad.visible = false;
          kit.setVehicleMode('van');
          kit.playerPos.set(-2, 0, -2);
          houses.forEach((h) => (h.group.visible = true));
          kit.setObjective('Phase 2: Drive the van to all 4 glowing Sydney doorsteps!');
          kit.setProgress(0, 4, 'Delivered');
          kit.showBanner('VAN LOADED! Hit the road!', '#34d399');
        }
      }
    } else {
      const target = houses.find((h) => !h.delivered && kit.playerPos.distanceTo(h.dropPos) < 4.0);
      if (target) {
        target.delivered = true;
        target.pad.visible = false;
        delivered += 1;
        kit.addScore(200);
        kit.setProgress(delivered, 4, 'Delivered');
        kit.spawnBurst(target.dropPos.clone().setY(1.0), 0x34d399, 16);
        kit.showBanner(`Delivered ${delivered}/4 — Cold chain intact!`, '#34d399');
        ctx.sound.playScore();
        if (delivered >= 4) {
          kit.showWin('All 4 chilled meal-kit drops delivered on time with zero spoiled crates!');
        }
      }
    }
  });

  kit.onTick((_, elapsed) => {
    for (const c of crates) {
      if (!c.taken) c.mesh.position.y = 0.48 + Math.sin(elapsed * 3 + c.mesh.position.x) * 0.1;
    }
  });

  return kit;
};

/** Job 8: Sydney Showground — Live Event Setup Crew & Carpet Tactician */
const createShowgroundGame: MiniGameFactory = (ctx) => {
  const kit = createJobWorldKit(ctx, {
    title: 'Red Carpet Tactician',
    subtitle: 'Sydney Showground · Live Event Setup Crew',
    howToPlay: 'Grab precision red carpet rolls from the staging stack [E] and lay all 6 missing hall slots before gates open!',
    badgeTitle: 'Red Carpet Tactician',
    accentColor: '#ef4444',
    durationSec: 75,
    arenaHalfW: 16,
    arenaHalfD: 13,
    floorColor: 0x1f2033,
    gridColor: 0xef4444,
    actionLabel: 'Grab / Lay Tile [E]',
    walls: [
      { x: 0, z: -10.5, w: 20, h: 2.8, d: 0.9, color: 0x475569 }, // Stage backdrop
    ],
  });

  // Staging carpet roll stack
  const stackPos = new THREE.Vector3(-12, 0, 5);
  const stackMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 0.85, 2.2, 16),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.5 }),
  );
  stackMesh.rotation.z = Math.PI / 2;
  stackMesh.position.set(stackPos.x, 0.9, stackPos.z);
  kit.scene.add(stackMesh);
  kit.scene.add(makeLabelPad(stackPos.x, stackPos.z, 2.4, 0xfbbf24));

  const slots = [
    new THREE.Vector3(-4, 0, -5),
    new THREE.Vector3(0, 0, -5),
    new THREE.Vector3(4, 0, -5),
    new THREE.Vector3(-4, 0, -1),
    new THREE.Vector3(0, 0, -1),
    new THREE.Vector3(4, 0, -1),
  ].map((p) => {
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 3.4),
      new THREE.MeshBasicMaterial({ color: 0xfca5a5, side: THREE.DoubleSide, transparent: true, opacity: 0.35 }),
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(p.x, 0.05, p.z);
    kit.scene.add(pad);
    return { pos: p, pad, done: false };
  });

  let carrying = false;
  let laid = 0;

  kit.setObjective('Pick red carpet roll at left [E], then lay all 6 missing hall slots!');
  kit.setProgress(0, slots.length, 'Carpet');

  kit.onAction(() => {
    if (!carrying) {
      if (kit.playerPos.distanceTo(stackPos) < 3.4) {
        carrying = true;
        const roll = new THREE.Mesh(
          new THREE.CylinderGeometry(0.35, 0.35, 1.35, 12),
          new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: 0.5 }),
        );
        roll.rotation.z = Math.PI / 2;
        kit.setCarryMesh(roll);
        kit.showBanner('Lay carpet on any glowing pink slot!', '#f87171');
        ctx.sound.playClick();
      }
      return;
    }
    const target = slots.find((s) => !s.done && kit.playerPos.distanceTo(s.pos) < 3.1);
    if (target) {
      target.done = true;
      carrying = false;
      kit.setCarryMesh(null);
      (target.pad.material as THREE.MeshBasicMaterial).color.setHex(0xdc2626);
      (target.pad.material as THREE.MeshBasicMaterial).opacity = 0.96;
      laid += 1;
      kit.addScore(150);
      kit.setProgress(laid, slots.length, 'Carpet');
      kit.spawnBurst(target.pos.clone().setY(0.6), 0xef4444, 14);
      ctx.sound.playScore();
      if (laid >= slots.length) {
        kit.showWin('Every seam is laser-straight! Sydney Showground gates are ready to open!');
      }
    }
  });

  return kit;
};

/** Job 9: Merivale — Professional Party Referee (Venue Security & Crowd Diplomacy) */
const createMerivaleGame: MiniGameFactory = (ctx) => {
  const kit = createJobWorldKit(ctx, {
    title: 'Party Referee',
    subtitle: 'Merivale · Venue Security & Crowd Diplomacy',
    howToPlay: 'Patrol the dance floor! When a guest turns glowing red/rowdy, walk up and press [E] to peacefully calm them down!',
    badgeTitle: 'Crowd Diplomat',
    accentColor: '#a855f7',
    durationSec: 70,
    arenaHalfW: 15,
    arenaHalfD: 12,
    floorColor: 0x1a102b,
    gridColor: 0xa855f7,
    actionLabel: 'De-escalate [E]',
  });

  const guests = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    const mat = new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.45 });
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.9, 6, 10), mat);
    mesh.position.set(Math.cos(a) * 7, 0.85, Math.sin(a) * 6);
    mesh.castShadow = true;
    kit.scene.add(mesh);
    return {
      mesh,
      mat,
      rowdy: false,
      vx: (Math.random() - 0.5) * 3.6,
      vz: (Math.random() - 0.5) * 3.6,
    };
  });

  let calmed = 0;
  const target = 6;
  let flareTimer = 0.8;

  kit.setObjective('Spot glowing red rowdy guests and calmly de-escalate 6 [E]!');
  kit.setProgress(0, target, 'Calmed');

  kit.onAction(() => {
    const rowdy = guests.find((g) => g.rowdy && kit.playerPos.distanceTo(g.mesh.position) < 3.4);
    if (rowdy) {
      rowdy.rowdy = false;
      rowdy.mat.color.setHex(0x34d399);
      rowdy.mat.emissive.setHex(0x059669);
      rowdy.mat.emissiveIntensity = 0.45;
      calmed += 1;
      kit.addScore(180);
      kit.setProgress(calmed, target, 'Calmed');
      kit.spawnBurst(rowdy.mesh.position.clone().setY(1.4), 0x34d399, 14);
      kit.showBanner('"Mate, take a breather!" — Conflict avoided!', '#c084fc');
      ctx.sound.playScore();
      if (calmed >= target) {
        kit.showWin('No punches thrown. Plenty avoided. Merivale dance floor stayed legendary!');
      }
    }
  });

  kit.onTick((dt, elapsed) => {
    flareTimer -= dt;
    if (flareTimer <= 0 && guests.filter((g) => g.rowdy).length < 2) {
      const calmList = guests.filter((g) => !g.rowdy);
      if (calmList.length > 0) {
        const pick = calmList[Math.floor(Math.random() * calmList.length)];
        pick.rowdy = true;
        pick.mat.color.setHex(0xef4444);
        pick.mat.emissive.setHex(0xdc2626);
        pick.mat.emissiveIntensity = 1.4;
        ctx.sound.playHover();
      }
      flareTimer = 2.8;
    }

    for (const g of guests) {
      g.mesh.position.x += g.vx * dt;
      g.mesh.position.z += g.vz * dt;
      if (Math.abs(g.mesh.position.x) > 12.5) g.vx *= -1;
      if (Math.abs(g.mesh.position.z) > 9.5) g.vz *= -1;
      g.mesh.position.y = (g.rowdy ? 1.1 : 0.85) + Math.abs(Math.sin(elapsed * (g.rowdy ? 10 : 3))) * 0.25;
    }
  });

  return kit;
};

/** Job 10: Accor Stadium — Major Venue Stage Builder */
const createAccorStadiumGame: MiniGameFactory = (ctx) => {
  const kit = createJobWorldKit(ctx, {
    title: 'Concert Stage Builder',
    subtitle: 'Accor Stadium · Major Venue Production',
    howToPlay: 'Carry all 5 stage truss & speaker rigs from the loading dock to the glowing concert stage blueprint before showtime!',
    badgeTitle: 'Stage Master',
    accentColor: '#f59e0b',
    durationSec: 80,
    arenaHalfW: 17,
    arenaHalfD: 13,
    floorColor: 0x0f2b1e, // Stadium pitch
    gridColor: 0xf59e0b,
    actionLabel: 'Lift / Mount [E]',
  });

  // Loading dock crates
  const dock = [
    new THREE.Vector3(-13, 0.55, 7),
    new THREE.Vector3(-10, 0.55, 8.5),
    new THREE.Vector3(-14, 0.55, 3),
    new THREE.Vector3(-11, 0.55, 1.5),
    new THREE.Vector3(-13, 0.55, -2.5),
  ].map((p) => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 1.1, 1.1),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.6, metalness: 0.7 }),
    );
    m.position.copy(p);
    m.castShadow = true;
    kit.scene.add(m);
    return { mesh: m, taken: false };
  });

  // Concert stage slots
  const mounts = [
    new THREE.Vector3(6, 0, -5),
    new THREE.Vector3(10, 0, -5),
    new THREE.Vector3(10, 0, 0),
    new THREE.Vector3(10, 0, 5),
    new THREE.Vector3(6, 0, 5),
  ].map((p) => {
    const pad = makeLabelPad(p.x, p.z, 1.6, 0xfde047);
    kit.scene.add(pad);
    return { pos: p, pad, done: false };
  });

  let carrying = false;
  let built = 0;

  kit.setObjective('Grab stage rigs on the left dock [E] and mount all 5 on the right stage!');
  kit.setProgress(0, 5, 'Mounted');

  kit.onAction(() => {
    if (!carrying) {
      const rig = dock.find((d) => !d.taken && kit.playerPos.distanceTo(d.mesh.position) < 2.9);
      if (rig) {
        rig.taken = true;
        rig.mesh.visible = false;
        carrying = true;
        const held = new THREE.Mesh(
          new THREE.BoxGeometry(0.85, 0.85, 0.85),
          new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 0.7 }),
        );
        kit.setCarryMesh(held);
        kit.showBanner('Mount rig on a golden stage circle!', '#fbbf24');
        ctx.sound.playClick();
      }
      return;
    }

    const slot = mounts.find((m) => !m.done && kit.playerPos.distanceTo(m.pos) < 3.0);
    if (slot) {
      slot.done = true;
      slot.pad.visible = false;
      carrying = false;
      kit.setCarryMesh(null);
      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 3.6, 1.5),
        new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0xf59e0b, emissiveIntensity: 0.45, metalness: 0.8 }),
      );
      tower.position.set(slot.pos.x, 1.8, slot.pos.z);
      kit.scene.add(tower);
      built += 1;
      kit.addScore(180);
      kit.setProgress(built, 5, 'Mounted');
      kit.spawnBurst(slot.pos.clone().setY(2.2), 0xfde047, 16);
      ctx.sound.playScore();
      if (built >= 5) {
        kit.showWin('Stage locked and lights blazing before the confetti fell at Accor Stadium!');
      }
    }
  });

  return kit;
};

/** Job 11: The Star Sydney — Culinary Asset Sanitation Specialist */
const createStarSydneyGame: MiniGameFactory = (ctx) => {
  const kit = createJobWorldKit(ctx, {
    title: 'Five-Star Kitchen Wash',
    subtitle: 'The Star Sydney · Culinary Asset Sanitation',
    howToPlay: 'Grab dirty plate stacks [E], scrub them at the glowing cyan wash basin, and rack 5 gleaming stacks on the Chef Shelf!',
    badgeTitle: 'Five-Star Back-of-House',
    accentColor: '#eab308',
    durationSec: 75,
    arenaHalfW: 14,
    arenaHalfD: 11,
    floorColor: 0x1e2430,
    gridColor: 0xeab308,
    actionLabel: 'Grab / Wash / Rack [E]',
  });

  const dirtyPos = new THREE.Vector3(-9, 0, 3);
  const washPos = new THREE.Vector3(0, 0, -5);
  const shelfPos = new THREE.Vector3(9, 0, 3);

  const mkStation = (pos: THREE.Vector3, color: number, boxColor: number) => {
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.3, 2.2),
      new THREE.MeshStandardMaterial({ color: boxColor, roughness: 0.35, metalness: 0.5 }),
    );
    b.position.set(pos.x, 0.65, pos.z);
    kit.scene.add(b);
    kit.scene.add(makeLabelPad(pos.x, pos.z, 2.6, color));
  };
  mkStation(dirtyPos, 0xfb923c, 0x7c2d12);
  mkStation(washPos, 0x38bdf8, 0x0c4a6e);
  mkStation(shelfPos, 0xfde047, 0x713f12);

  let hold: 'none' | 'dirty' | 'clean' = 'none';
  let done = 0;

  kit.setObjective('1) Dirty Pass (left) -> 2) Wash Basin (top) -> 3) Chef Shelf (right) ×5!');
  kit.setProgress(0, 5, 'Clean Stacks');

  kit.onAction(() => {
    if (hold === 'none' && kit.playerPos.distanceTo(dirtyPos) < 3.4) {
      hold = 'dirty';
      kit.setCarryMesh(
        new THREE.Mesh(
          new THREE.CylinderGeometry(0.55, 0.55, 0.7, 14),
          new THREE.MeshStandardMaterial({ color: 0x9ca3af, emissive: 0x7c2d12, emissiveIntensity: 0.4 }),
        ),
      );
      kit.showBanner('Scrub plates at the cyan wash basin!', '#38bdf8');
      ctx.sound.playClick();
    } else if (hold === 'dirty' && kit.playerPos.distanceTo(washPos) < 3.4) {
      hold = 'clean';
      kit.setCarryMesh(
        new THREE.Mesh(
          new THREE.CylinderGeometry(0.55, 0.55, 0.7, 14),
          new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfbbf24, emissiveIntensity: 0.9, metalness: 0.8 }),
        ),
      );
      kit.spawnBurst(washPos.clone().setY(1.6), 0x7dd3fc, 14);
      kit.showBanner('Sparkling! Deliver to the Chef Shelf (right)!', '#fde047');
      ctx.sound.playBeam();
    } else if (hold === 'clean' && kit.playerPos.distanceTo(shelfPos) < 3.4) {
      hold = 'none';
      kit.setCarryMesh(null);
      done += 1;
      kit.addScore(200);
      kit.setProgress(done, 5, 'Clean Stacks');
      kit.spawnBurst(shelfPos.clone().setY(1.6), 0xfde047, 16);
      ctx.sound.playScore();
      if (done >= 5) {
        kit.showWin('100% hygiene record! Every five-star dinner service stayed spotless!');
      }
    }
  });

  return kit;
};

/** Job 12: ICC Sydney — Walk into Basement & Flat to clean spills & shine glass windows */
const createIccSydneyGame: MiniGameFactory = (ctx) => {
  const kit = createJobWorldKit(ctx, {
    title: 'Level 8 Mopping Specialist™',
    subtitle: 'ICC Sydney · Basement & Hall Cleaning Ops',
    howToPlay: 'Walk through the doorway between the Basement and Hall! Mop all 4 floor spills and shine all 3 glass window panels [E]!',
    badgeTitle: 'Level 8 Mopping Specialist™',
    accentColor: '#22d3ee',
    durationSec: 80,
    arenaHalfW: 16,
    arenaHalfD: 12,
    floorColor: 0x162436,
    gridColor: 0x22d3ee,
    actionLabel: 'Mop / Shine [E]',
    walls: [
      // Divider wall between Basement (left) and Flat/Hall (right) with wide doorway in middle!
      { x: 0, z: -7.2, w: 0.8, h: 2.8, d: 9.0, color: 0x475569 },
      { x: 0, z: 7.2, w: 0.8, h: 2.8, d: 9.0, color: 0x475569 },
    ],
  });

  // 4 Floor Spills (2 basement, 2 hall)
  const spills = [
    new THREE.Vector3(-9, 0.05, -5),
    new THREE.Vector3(-7, 0.05, 6),
    new THREE.Vector3(6, 0.05, -6),
    new THREE.Vector3(9, 0.05, 5),
  ].map((p) => {
    const m = new THREE.Mesh(
      new THREE.CircleGeometry(1.45, 20),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.copy(p);
    kit.scene.add(m);
    return { mesh: m, pos: p, clean: false };
  });

  // 3 Glass Window Panels on outer walls
  const windows = [
    new THREE.Vector3(-15.1, 1.5, 0),
    new THREE.Vector3(15.1, 1.5, -4),
    new THREE.Vector3(15.1, 1.5, 4),
  ].map((p) => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 2.8, 3.2),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, emissive: 0x334155, emissiveIntensity: 0.5, transparent: true, opacity: 0.65 }),
    );
    m.position.copy(p);
    kit.scene.add(m);
    return { mesh: m, pos: p, clean: false };
  });

  let cleaned = 0;
  const total = spills.length + windows.length;
  kit.setObjective('Walk through Basement & Hall! Mop 4 spills + shine 3 glass windows [E]!');
  kit.setProgress(0, total, 'Cleaned');

  kit.onAction(() => {
    const spill = spills.find((s) => !s.clean && kit.playerPos.distanceTo(s.pos) < 3.0);
    if (spill) {
      spill.clean = true;
      spill.mesh.visible = false;
      cleaned += 1;
      kit.addScore(140);
      kit.setProgress(cleaned, total, 'Cleaned');
      kit.spawnBurst(spill.pos.clone().setY(0.4), 0x67e8f9, 14);
      kit.showBanner('Floor spill spotless!', '#22d3ee');
      ctx.sound.playScore();
    } else {
      const win = windows.find((w) => !w.clean && kit.playerPos.distanceTo(new THREE.Vector3(w.pos.x, 0, w.pos.z)) < 3.3);
      if (win) {
        win.clean = true;
        const mat = win.mesh.material as THREE.MeshStandardMaterial;
        mat.color.setHex(0xe0f2fe);
        mat.emissive.setHex(0x38bdf8);
        mat.emissiveIntensity = 1.1;
        cleaned += 1;
        kit.addScore(160);
        kit.setProgress(cleaned, total, 'Cleaned');
        kit.spawnBurst(win.pos.clone(), 0xe0f2fe, 14);
        kit.showBanner('Glass panel gleaming!', '#67e8f9');
        ctx.sound.playBeam();
      }
    }
    if (cleaned >= total) {
      kit.showWin('ICC Sydney Basement & Hall sparkle with Level 8 perfection!');
    }
  });

  return kit;
};

/** Job 13: Jim's Mowing Australia — Direct Marketing Flyer Distribution */
const createJimsMowingGame: MiniGameFactory = (ctx) => {
  const kit = createJobWorldKit(ctx, {
    title: 'Field Funnel Flyer Run',
    subtitle: 'Jim’s Mowing Australia · Sydney Field Analytics',
    howToPlay: 'Walk the sunny suburban street loop and drop crisp flyers at all 8 glowing mailbox pads [E] to boost real call-back leads!',
    badgeTitle: 'Field Funnel Legend',
    accentColor: '#22c55e',
    durationSec: 65,
    arenaHalfW: 18,
    arenaHalfD: 12,
    floorColor: 0x143322,
    gridColor: 0x22c55e,
    actionLabel: 'Drop Flyer [E]',
  });

  const boxes = [
    new THREE.Vector3(-12, 0, -6),
    new THREE.Vector3(-4, 0, -6),
    new THREE.Vector3(4, 0, -6),
    new THREE.Vector3(12, 0, -6),
    new THREE.Vector3(-12, 0, 6),
    new THREE.Vector3(-4, 0, 6),
    new THREE.Vector3(4, 0, 6),
    new THREE.Vector3(12, 0, 6),
  ].map((p) => {
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 1.4, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8 }),
    );
    post.position.set(p.x, 0.7, p.z);
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.55, 0.6),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.5 }),
    );
    box.position.set(p.x, 1.5, p.z);
    const pad = makeLabelPad(p.x, p.z, 1.8, 0x4ade80);
    kit.scene.add(post, box, pad);
    return { pos: p, box, pad, done: false };
  });

  let dropped = 0;
  kit.setObjective('Walk the street and drop flyers into all 8 mailbox pads [E]!');
  kit.setProgress(0, boxes.length, 'Flyers');

  kit.onAction(() => {
    const hit = boxes.find((b) => !b.done && kit.playerPos.distanceTo(b.pos) < 3.0);
    if (hit) {
      hit.done = true;
      hit.pad.visible = false;
      (hit.box.material as THREE.MeshStandardMaterial).color.setHex(0x22c55e);
      (hit.box.material as THREE.MeshStandardMaterial).emissive.setHex(0x16a34a);
      dropped += 1;
      kit.addScore(125);
      kit.setProgress(dropped, boxes.length, 'Flyers');
      kit.spawnBurst(hit.pos.clone().setY(1.8), 0x4ade80, 10);
      ctx.sound.playScore();
      if (dropped >= boxes.length) {
        kit.showWin('8/8 mailboxes hit! Real offline funnel leads flowing in!');
      }
    }
  });

  return kit;
};

export function createBatchBGame(jobIndex: number): MiniGameFactory | null {
  switch (jobIndex) {
    case 7:
      return createHelloFreshGame;
    case 8:
      return createShowgroundGame;
    case 9:
      return createMerivaleGame;
    case 10:
      return createAccorStadiumGame;
    case 11:
      return createStarSydneyGame;
    case 12:
      return createIccSydneyGame;
    case 13:
      return createJimsMowingGame;
    default:
      return null;
  }
}
