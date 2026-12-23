import * as THREE from 'three';
import { createRadialGlowTexture } from './materials';

export interface AvatarController {
  group: THREE.Group;
  update(
    dt: number,
    time: number,
    moveSpeed: number,
    maxSpeed: number,
    isGrounded: boolean,
    isDashing: boolean,
    turnRate: number,
  ): void;
  triggerJumpPop(isDoubleJump: boolean): void;
}

interface TrailDot {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  vel: THREE.Vector3;
}

export function createAvatar(trailParent: THREE.Object3D): AvatarController {
  const group = new THREE.Group();
  group.name = 'player-avatar';

  // Inner pivot handles pitch/roll/bob without fighting world yaw/position
  const pivot = new THREE.Group();
  group.add(pivot);

  const glowTex = createRadialGlowTexture(
    'rgba(120, 240, 255, 0.95)',
    'rgba(56, 189, 248, 0.45)',
    'rgba(0, 0, 0, 0)',
  );

  // Materials
  const suitMat = new THREE.MeshStandardMaterial({
    color: 0xeef6ff,
    roughness: 0.28,
    metalness: 0.25,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.65,
  });
  const cyanEmissive = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.4,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x0b1628,
    emissive: 0x22d3ee,
    emissiveIntensity: 0.85,
    roughness: 0.1,
    metalness: 0.9,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xffd166,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.5,
    roughness: 0.25,
    metalness: 0.8,
  });

  // Hover-disc / Antigravity board
  const hoverGroup = new THREE.Group();
  hoverGroup.position.y = 0.22;
  pivot.add(hoverGroup);

  const boardBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.48, 0.1, 24),
    trimMat,
  );
  boardBase.castShadow = true;
  hoverGroup.add(boardBase);

  const boardCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.36, 0.12, 24),
    cyanEmissive,
  );
  boardCore.position.y = -0.02;
  hoverGroup.add(boardCore);

  const boardRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.7, 0.035, 10, 32),
    cyanEmissive,
  );
  boardRing.rotation.x = Math.PI / 2;
  hoverGroup.add(boardRing);

  const underGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  underGlow.scale.set(2.1, 2.1, 1);
  underGlow.position.y = -0.08;
  hoverGroup.add(underGlow);

  // Character body root
  const body = new THREE.Group();
  body.position.y = 0.34;
  pivot.add(body);

  // Boots / legs
  const legGeo = new THREE.CapsuleGeometry(0.11, 0.36, 6, 10);
  const leftLeg = new THREE.Mesh(legGeo, trimMat);
  leftLeg.position.set(-0.18, 0.32, 0);
  leftLeg.castShadow = true;
  body.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, trimMat);
  rightLeg.position.set(0.18, 0.32, 0);
  rightLeg.castShadow = true;
  body.add(rightLeg);

  // Boot accents
  const bootGeo = new THREE.BoxGeometry(0.18, 0.1, 0.28);
  const leftBoot = new THREE.Mesh(bootGeo, cyanEmissive);
  leftBoot.position.set(-0.18, 0.06, 0.05);
  body.add(leftBoot);

  const rightBoot = new THREE.Mesh(bootGeo, cyanEmissive);
  rightBoot.position.set(0.18, 0.06, 0.05);
  body.add(rightBoot);

  // Torso
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.28, 0.42, 8, 16),
    suitMat,
  );
  torso.position.y = 0.9;
  torso.castShadow = true;
  body.add(torso);

  // Chest energy emblem
  const chestPlate = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.11, 0),
    cyanEmissive,
  );
  chestPlate.position.set(0, 0.98, 0.27);
  chestPlate.scale.set(0.85, 1.1, 0.5);
  body.add(chestPlate);

  // Belt trim
  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.29, 0.28, 0.1, 16),
    goldMat,
  );
  belt.position.y = 0.65;
  body.add(belt);

  // Jetpack on back (negative Z since forward is +Z)
  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.48, 0.24),
    trimMat,
  );
  pack.position.set(0, 0.96, -0.28);
  pack.castShadow = true;
  body.add(pack);

  const thrusterGeo = new THREE.CylinderGeometry(0.065, 0.09, 0.18, 12);
  const thrusterL = new THREE.Mesh(thrusterGeo, goldMat);
  thrusterL.position.set(-0.12, 0.68, -0.3);
  body.add(thrusterL);
  const thrusterR = new THREE.Mesh(thrusterGeo, goldMat);
  thrusterR.position.set(0.12, 0.68, -0.3);
  body.add(thrusterR);

  const flameGeo = new THREE.ConeGeometry(0.075, 0.34, 10);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
  });
  const flameL = new THREE.Mesh(flameGeo, flameMat);
  flameL.rotation.x = Math.PI;
  flameL.position.set(-0.12, 0.44, -0.3);
  body.add(flameL);
  const flameR = new THREE.Mesh(flameGeo, flameMat);
  flameR.rotation.x = Math.PI;
  flameR.position.set(0.12, 0.44, -0.3);
  body.add(flameR);

  // Arms
  const armGeo = new THREE.CapsuleGeometry(0.085, 0.34, 6, 10);
  const leftArm = new THREE.Mesh(armGeo, suitMat);
  leftArm.position.set(-0.39, 0.92, 0);
  leftArm.rotation.z = 0.22;
  leftArm.castShadow = true;
  body.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, suitMat);
  rightArm.position.set(0.39, 0.92, 0);
  rightArm.rotation.z = -0.22;
  rightArm.castShadow = true;
  body.add(rightArm);

  // Helmet / Head
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.31, 20, 16),
    suitMat,
  );
  head.position.y = 1.5;
  head.castShadow = true;
  body.add(head);

  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.27, 20, 14, -Math.PI * 0.35, Math.PI * 0.7, Math.PI * 0.26, Math.PI * 0.46),
    visorMat,
  );
  visor.position.set(0, 1.5, 0.08);
  visor.rotation.y = Math.PI * 0.5;
  body.add(visor);

  // Tiny helmet antenna with glowing orb
  const antenna = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.024, 0.22, 8),
    trimMat,
  );
  antenna.position.set(0.22, 1.77, -0.05);
  antenna.rotation.z = -0.25;
  body.add(antenna);

  const antennaTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 10, 10),
    cyanEmissive,
  );
  antennaTip.position.set(0.26, 1.88, -0.05);
  body.add(antennaTip);

  // Orbiting mini halo ring behind helmet
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.02, 8, 28),
    goldMat,
  );
  halo.position.set(0, 1.52, -0.02);
  halo.rotation.x = Math.PI * 0.44;
  body.add(halo);

  // World-space trail particles
  const trailDots: TrailDot[] = [];
  const trailGeo = new THREE.SphereGeometry(0.11, 8, 8);
  let trailTimer = 0;

  let popScale = 1;
  let squashVel = 0;
  const worldPos = new THREE.Vector3();

  function spawnTrail(isDashing: boolean, isDouble: boolean): void {
    group.getWorldPosition(worldPos);
    const mat = new THREE.MeshBasicMaterial({
      color: isDouble ? 0xffd166 : isDashing ? 0x67e8f9 : 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const dot = new THREE.Mesh(trailGeo, mat);
    dot.position.set(
      worldPos.x + (Math.random() - 0.5) * 0.45,
      worldPos.y + 0.18 + Math.random() * 0.15,
      worldPos.z + (Math.random() - 0.5) * 0.45,
    );
    const scale = isDashing || isDouble ? 1.25 : 0.85;
    dot.scale.setScalar(scale);
    trailParent.add(dot);
    trailDots.push({
      mesh: dot,
      life: 0,
      maxLife: isDashing ? 0.5 : 0.36,
      vel: new THREE.Vector3(
        (Math.random() - 0.5) * 0.8,
        0.5 + Math.random() * 0.8,
        (Math.random() - 0.5) * 0.8,
      ),
    });

    if (trailDots.length > 42) {
      const old = trailDots.shift();
      if (old) {
        trailParent.remove(old.mesh);
        (old.mesh.material as THREE.Material).dispose();
      }
    }
  }

  return {
    group,
    triggerJumpPop(isDoubleJump: boolean): void {
      popScale = isDoubleJump ? 1.24 : 1.15;
      squashVel = 0;
      const burstCount = isDoubleJump ? 8 : 4;
      for (let i = 0; i < burstCount; i++) {
        spawnTrail(true, isDoubleJump);
      }
    },
    update(
      dt: number,
      time: number,
      moveSpeed: number,
      maxSpeed: number,
      isGrounded: boolean,
      isDashing: boolean,
      turnRate: number,
    ): void {
      const ratio = Math.min(1, moveSpeed / Math.max(0.01, maxSpeed));

      // Gentle hover bobbing
      const bob = isGrounded
        ? Math.sin(time * (4 + ratio * 4)) * (0.06 + ratio * 0.03)
        : Math.sin(time * 7) * 0.03;
      pivot.position.y = bob;

      // Forward pitch when cruising, bank on turns
      const targetPitch = ratio * (isDashing ? 0.34 : 0.2);
      const targetRoll = THREE.MathUtils.clamp(-turnRate * 0.22, -0.28, 0.28);
      pivot.rotation.x = THREE.MathUtils.lerp(pivot.rotation.x, targetPitch, Math.min(1, dt * 10));
      pivot.rotation.z = THREE.MathUtils.lerp(pivot.rotation.z, targetRoll, Math.min(1, dt * 10));

      // Spring squash/stretch back to 1
      const force = (1 - popScale) * 28;
      squashVel = (squashVel + force * dt) * Math.exp(-9 * dt);
      popScale += squashVel * dt;
      const invXZ = 1 / Math.sqrt(Math.max(0.65, popScale));
      pivot.scale.set(invXZ, popScale, invXZ);

      // Rotate hover ring & halo
      boardRing.rotation.z = time * (isDashing ? 5.5 : 2.1);
      halo.rotation.z = time * 0.9;
      halo.position.y = 1.52 + Math.sin(time * 3) * 0.035;

      // Subtle thruster flames
      const flameScaleY = 0.6 + ratio * 1.15 + (isDashing ? 1.0 : 0) + (isGrounded ? 0 : 0.65) + Math.sin(time * 28) * 0.18;
      flameL.scale.set(1, flameScaleY, 1);
      flameR.scale.set(1, flameScaleY, 1);
      flameMat.color.setHex(isDashing ? 0xffd166 : 0x38bdf8);
      underGlow.material.color.setHex(isDashing ? 0xffd166 : 0x38bdf8);
      underGlow.material.opacity = 0.58 + ratio * 0.25 + Math.sin(time * 6) * 0.08;

      // Slight arm sway when moving
      const swing = Math.sin(time * 9) * ratio * 0.26;
      leftArm.rotation.x = swing;
      rightArm.rotation.x = -swing;

      // Emit hover trail particles when moving or airborne
      if (ratio > 0.12 || !isGrounded) {
        trailTimer -= dt;
        if (trailTimer <= 0) {
          spawnTrail(isDashing, false);
          trailTimer = isDashing ? 0.028 : 0.065;
        }
      }

      // Update trail particles
      for (let i = trailDots.length - 1; i >= 0; i--) {
        const dot = trailDots[i];
        dot.life += dt;
        if (dot.life >= dot.maxLife) {
          trailParent.remove(dot.mesh);
          (dot.mesh.material as THREE.Material).dispose();
          trailDots.splice(i, 1);
          continue;
        }
        const t = dot.life / dot.maxLife;
        dot.mesh.position.addScaledVector(dot.vel, dt);
        dot.mesh.scale.setScalar((1 - t) * 0.9);
        (dot.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.68;
      }
    },
  };
}
