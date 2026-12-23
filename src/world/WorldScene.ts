import * as THREE from 'three';
import {
  WORLD_ZONE_LAYOUT,
  type BuildingDef,
  type BuildingId,
  type CollisionObstacle,
  type NearbyActivityPrompt,
  type NearbyJobPrompt,
  type PlayerSnapshot,
  type ProfileData,
  type SoundAPI,
  type TimeOfDay,
  type VirtualInputState,
  type WorldAPI,
  type WorldCallbacks,
  type WorldZoneId,
} from '../types/world';
import { createWorldActivities } from './activities';
import { createAvatar } from './avatar';
import { type BuiltLandmark, createBuildingLandmark } from './buildings';
import { createCareerDistrict } from './careerDistrict';
import { createEffectsSystem } from './effects';
import {
  createEnvironment,
  ISLAND_RADIUS,
  PLAZA_MONUMENT_COLLIDER_RADIUS,
} from './environment';
import { disposeObject3D } from './materials';

export interface WorldSceneOptions {
  profile: ProfileData;
  buildings: readonly BuildingDef[];
  sound: SoundAPI;
  callbacks: WorldCallbacks;
  initialTimeOfDay?: TimeOfDay;
}

const EXPOSURE_BY_TIME: Record<TimeOfDay, number> = {
  day: 1.12,
  dusk: 1.06,
  night: 1.04,
};

const GRAVITY = 28;
const JUMP_SPEED = 12.2;
const DOUBLE_JUMP_SPEED = 11.2;
const WALK_SPEED = 12.5;
const DASH_SPEED = 21.5;
const PLAYER_RADIUS = 0.72;

function findAncestorData<T>(
  obj: THREE.Object3D | null,
  key: string,
): T | undefined {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (cur.userData && key in cur.userData && cur.userData[key] !== undefined) {
      return cur.userData[key] as T;
    }
    cur = cur.parent;
  }
  return undefined;
}

export function createWorldScene(options: WorldSceneOptions): WorldAPI {
  const { profile, buildings, sound, callbacks, initialTimeOfDay = 'day' } = options;

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(56, 16 / 9, 0.4, 520);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = EXPOSURE_BY_TIME[initialTimeOfDay];
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.touchAction = 'none';

  // Core world subsystems
  const environment = createEnvironment(scene, buildings);
  const effects = createEffectsSystem(scene);

  // V2: Dedicated 14-Job Career Promenade & 5 in-world casual activities
  const careerDistrict = createCareerDistrict(scene, profile);
  const activities = createWorldActivities(scene, sound, (ev) => {
    callbacks.onActivityEvent?.(ev);
  });

  const trailRoot = new THREE.Group();
  trailRoot.name = 'avatar-trails';
  scene.add(trailRoot);

  const avatar = createAvatar(trailRoot);
  scene.add(avatar.group);

  // Build all 6 unique iconic buildings
  const landmarks = new Map<BuildingId, BuiltLandmark>();
  const buildingMeshes: THREE.Object3D[] = [];
  for (const def of buildings) {
    const lm = createBuildingLandmark(def);
    scene.add(lm.group);
    landmarks.set(def.id, lm);
    buildingMeshes.push(lm.group);
  }

  let targetExposure = EXPOSURE_BY_TIME[initialTimeOfDay];

  function applyTimeOfDayToSubsystems(time: TimeOfDay, immediate: boolean): void {
    targetExposure = EXPOSURE_BY_TIME[time];
    if (immediate) {
      renderer.toneMappingExposure = targetExposure;
    }
    environment.setTimeOfDay(time, immediate);
    careerDistrict.setTimeOfDay(time);
    for (const lm of landmarks.values()) {
      lm.setTimeOfDay(time);
    }
  }

  // Apply initial time-of-day immediately before first frame (zero dark flash!)
  applyTimeOfDayToSubsystems(initialTimeOfDay, true);

  // Player physics & state
  const playerPos = new THREE.Vector3(0, 0, 10.5); // Start on southern rim of plaza facing HQ Tower & north promenade
  const playerVel = new THREE.Vector3();
  let playerYaw = Math.PI; // Facing -Z
  let isGrounded = true;
  let jumpsUsed = 0;
  let lastTurnRate = 0;
  let nearbyBuildingId: BuildingId | null = null;
  let nearbyDistance: number | null = null;
  let nearbyJob: NearbyJobPrompt | null = null;
  let nearbyActivity: NearbyActivityPrompt | null = null;

  let hoveredBuildingId: BuildingId | null = null;
  let hoveredJobIndex: number | null = null;
  let hoveredActivity = false;
  let lastStepSoundTime = 0;

  // Orbit camera state
  let camYaw = 0;
  let camPitch = 0.42;
  let camDist = 19.5;
  const camTarget = new THREE.Vector3(0, 2.6, 10.5);
  const desiredCamTarget = new THREE.Vector3();
  const desiredCamPos = new THREE.Vector3();

  // Input state
  const keys = new Set<string>();
  let virtualInput: VirtualInputState = { moveX: 0, moveZ: 0, jump: false, dash: false };
  let prevVirtualJump = false;

  // Pointer drag / raycast state
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let isDragging = false;
  let dragPointerId: number | null = null;
  let dragStartX = 0;
  let dragStartY = 0;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let dragMovedDist = 0;

  // Lifecycle state
  let container: HTMLElement | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let rafId: number | null = null;
  let isPaused = false;
  let isDisposed = false;
  let elapsed = 0;
  let lastFrameMs = performance.now();
  let lastSnapshotEmitMs = 0;

  // Reusable scratch vectors
  const forwardVec = new THREE.Vector3();
  const rightVec = new THREE.Vector3();
  const moveDir = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);

  function syncPlayerTransform(): void {
    avatar.group.position.copy(playerPos);
    avatar.group.rotation.y = playerYaw;
  }

  function updateCameraImmediate(): void {
    camTarget.set(playerPos.x, playerPos.y + 2.4, playerPos.z);
    const cosPitch = Math.cos(camPitch);
    desiredCamPos.set(
      camTarget.x + Math.sin(camYaw) * cosPitch * camDist,
      camTarget.y + Math.sin(camPitch) * camDist,
      camTarget.z + Math.cos(camYaw) * cosPitch * camDist,
    );
    camera.position.copy(desiredCamPos);
    camera.lookAt(camTarget);
  }

  function buildSnapshot(): PlayerSnapshot {
    return {
      position: { x: playerPos.x, y: playerPos.y, z: playerPos.z },
      yaw: playerYaw,
      speed: Math.hypot(playerVel.x, playerVel.z),
      isGrounded,
      nearbyBuildingId,
      nearbyDistance,
      nearbyJob,
      nearbyActivity,
    };
  }

  function emitSnapshot(force = false): void {
    if (!callbacks.onPlayerUpdate) return;
    const now = performance.now();
    if (!force && now - lastSnapshotEmitMs < 40) return;
    lastSnapshotEmitMs = now;
    callbacks.onPlayerUpdate(buildSnapshot());
  }

  function resolveObstacleList(obstacles: readonly CollisionObstacle[], maxHeight: number): void {
    if (playerPos.y >= maxHeight) return;
    for (const obs of obstacles) {
      const dx = playerPos.x - obs.x;
      const dz = playerPos.z - obs.z;
      const dist = Math.hypot(dx, dz);
      const minDist = obs.radius + PLAYER_RADIUS;
      if (dist < minDist) {
        const safeDist = dist > 0.0001 ? dist : 0.0001;
        playerPos.x = obs.x + (dx / safeDist) * minDist;
        playerPos.z = obs.z + (dz / safeDist) * minDist;
      }
    }
  }

  function resolveCollisions(): void {
    // 1. Central plaza monument cylinder collision
    const monumentDist = Math.hypot(playerPos.x, playerPos.z);
    const minMonumentDist = PLAZA_MONUMENT_COLLIDER_RADIUS + PLAYER_RADIUS;
    if (monumentDist < minMonumentDist && playerPos.y < 8.5) {
      const safeDist = monumentDist > 0.0001 ? monumentDist : 0.0001;
      playerPos.x = (playerPos.x / safeDist) * minMonumentDist;
      playerPos.z = (playerPos.z / safeDist) * minMonumentDist;
    }

    // 2. Building cylinder collisions with smooth sliding
    let closestId: BuildingId | null = null;
    let closestDist = Infinity;

    for (const lm of landmarks.values()) {
      const bx = lm.def.position.x;
      const bz = lm.def.position.z;
      const dx = playerPos.x - bx;
      const dz = playerPos.z - bz;
      const dist = Math.hypot(dx, dz);

      const minDist = lm.colliderRadius + PLAYER_RADIUS;
      if (dist < minDist && playerPos.y < 10) {
        const safeDist = dist > 0.0001 ? dist : 0.0001;
        playerPos.x = bx + (dx / safeDist) * minDist;
        playerPos.z = bz + (dz / safeDist) * minDist;
      }

      if (dist <= lm.interactRadius && dist < closestDist) {
        closestDist = dist;
        closestId = lm.def.id;
      }
    }

    // 3. Career Promenade job plinths & Activity obstacles
    resolveObstacleList(careerDistrict.getCollisionObstacles(), 4.5);
    resolveObstacleList(activities.getCollisionObstacles(), 4.5);

    nearbyBuildingId = closestId;
    nearbyDistance = closestId
      ? Math.max(0, closestDist - (landmarks.get(closestId)?.colliderRadius ?? 0))
      : null;

    // 4. Seamless boundary across Main Island + North Skybridge + 14-Job Career Promenade deck
    const maxR = ISLAND_RADIUS - 1.1;
    const curR = Math.hypot(playerPos.x, playerPos.z);
    const onMainIsland = curR <= maxR;
    const onCareerDistrict = careerDistrict.isWalkable(playerPos.x, playerPos.z);

    if (!onMainIsland && !onCareerDistrict) {
      const bridgeHW = WORLD_ZONE_LAYOUT.careerPromenade.bridgeHalfWidth;
      const enteringBridge =
        playerPos.z <= WORLD_ZONE_LAYOUT.careerPromenade.bridgeStartZ + 0.5 &&
        Math.abs(playerPos.x) <= bridgeHW + 1.5;

      if (playerPos.z < -49.5 || enteringBridge) {
        careerDistrict.clampWalkable(playerPos);
      } else {
        playerPos.x = (playerPos.x / curR) * maxR;
        playerPos.z = (playerPos.z / curR) * maxR;
      }
    }

    // 5. Refresh nearby job pavilion & casual activity prompt
    nearbyJob = careerDistrict.getNearestJob(playerPos);
    nearbyActivity = activities.getNearestPrompt(playerPos);
  }

  function performJump(): void {
    if (isGrounded) {
      playerVel.y = JUMP_SPEED;
      isGrounded = false;
      jumpsUsed = 1;
      avatar.triggerJumpPop(false);
      effects.spawnShockRing(new THREE.Vector3(playerPos.x, playerPos.y + 0.15, playerPos.z), 0x38bdf8, 2.8);
      sound.playJump();
    } else if (jumpsUsed < 2) {
      playerVel.y = DOUBLE_JUMP_SPEED;
      jumpsUsed = 2;
      avatar.triggerJumpPop(true);
      effects.spawnShockRing(new THREE.Vector3(playerPos.x, playerPos.y + 0.15, playerPos.z), 0xffd166, 3.6);
      sound.playJump();
    }
  }

  type PickResult =
    | { kind: 'building'; id: BuildingId; object: THREE.Object3D }
    | { kind: 'job'; jobIndex: number; object: THREE.Object3D }
    | { kind: 'activity'; object: THREE.Object3D }
    | null;

  function pickInteractive(clientX: number, clientY: number): PickResult {
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);

    const targets: THREE.Object3D[] = [
      ...buildingMeshes,
      ...careerDistrict.getRaycastTargets(),
      ...activities.getRaycastTargets(),
    ];
    const hits = raycaster.intersectObjects(targets, true);
    for (const hit of hits) {
      const buildingId = findAncestorData<BuildingId>(hit.object, 'buildingId');
      if (buildingId && landmarks.has(buildingId)) {
        return { kind: 'building', id: buildingId, object: hit.object };
      }
      const jobIndex = findAncestorData<number>(hit.object, 'jobIndex');
      if (typeof jobIndex === 'number') {
        return { kind: 'job', jobIndex, object: hit.object };
      }
      const activityZone = findAncestorData<string>(hit.object, 'activityZone');
      if (activityZone) {
        return { kind: 'activity', object: hit.object };
      }
    }
    return null;
  }

  function updateHoverFromPick(pick: PickResult): void {
    const nextBuilding = pick?.kind === 'building' ? pick.id : null;
    const nextJob = pick?.kind === 'job' ? pick.jobIndex : null;
    const nextActivity = pick?.kind === 'activity';

    if (hoveredBuildingId !== nextBuilding) {
      if (hoveredBuildingId) {
        landmarks.get(hoveredBuildingId)?.setHovered(false);
      }
      hoveredBuildingId = nextBuilding;
      if (hoveredBuildingId) {
        landmarks.get(hoveredBuildingId)?.setHovered(true);
      }
    }

    hoveredJobIndex = nextJob;
    hoveredActivity = nextActivity;

    if (hoveredBuildingId || hoveredJobIndex !== null || hoveredActivity) {
      renderer.domElement.style.cursor = 'pointer';
    } else {
      renderer.domElement.style.cursor = isDragging ? 'grabbing' : 'grab';
    }
  }

  // ---- Input Event Handlers ----
  function isTypingInField(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (isPaused || isTypingInField(e.target)) return;
    const code = e.code;

    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (code === 'Space' && !keys.has('Space')) {
      sound.unlock();
      performJump();
    }

    if ((code === 'KeyE' || code === 'Enter') && !e.repeat) {
      if (nearbyBuildingId && callbacks.onEnterBuilding) {
        sound.unlock();
        callbacks.onEnterBuilding(nearbyBuildingId);
      } else if (nearbyJob && callbacks.onSelectJob) {
        sound.unlock();
        callbacks.onSelectJob(nearbyJob.jobIndex);
      }
    }

    if (code === 'KeyF' && !e.repeat) {
      sound.unlock();
      activities.triggerPrimaryAction(playerPos);
    }

    keys.add(code);
  }

  function onKeyUp(e: KeyboardEvent): void {
    keys.delete(e.code);
  }

  function onBlur(): void {
    keys.clear();
    isDragging = false;
    dragPointerId = null;
  }

  function onPointerDown(e: PointerEvent): void {
    if (isPaused) return;
    sound.unlock();
    isDragging = true;
    dragPointerId = e.pointerId;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    dragMovedDist = 0;
    renderer.domElement.setPointerCapture?.(e.pointerId);
    if (!hoveredBuildingId && hoveredJobIndex === null && !hoveredActivity) {
      renderer.domElement.style.cursor = 'grabbing';
    }
  }

  function onPointerMove(e: PointerEvent): void {
    if (isPaused) return;
    if (isDragging && e.pointerId === dragPointerId) {
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      dragMovedDist += Math.hypot(dx, dy);
      camYaw -= dx * 0.0062;
      camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.0048, 0.16, 1.18);
    } else {
      updateHoverFromPick(pickInteractive(e.clientX, e.clientY));
    }
  }

  function onPointerUp(e: PointerEvent): void {
    if (e.pointerId !== dragPointerId) return;
    const wasClick =
      dragMovedDist < 7 && Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) < 7;
    isDragging = false;
    dragPointerId = null;
    renderer.domElement.releasePointerCapture?.(e.pointerId);
    renderer.domElement.style.cursor =
      hoveredBuildingId || hoveredJobIndex !== null || hoveredActivity ? 'pointer' : 'grab';

    if (!isPaused && wasClick && e.button === 0) {
      const pick = pickInteractive(e.clientX, e.clientY);
      if (pick?.kind === 'building') {
        callbacks.onSelectBuilding?.(pick.id);
      } else if (pick?.kind === 'job') {
        callbacks.onSelectJob?.(pick.jobIndex);
      } else if (pick?.kind === 'activity') {
        activities.handleClickObject(pick.object);
      }
    }
  }

  function onWheel(e: WheelEvent): void {
    if (isPaused) return;
    e.preventDefault();
    camDist = THREE.MathUtils.clamp(camDist + e.deltaY * 0.016, 9.5, 48);
  }

  function onContextMenu(e: MouseEvent): void {
    e.preventDefault();
  }

  // ---- Sizing ----
  function updateSize(): void {
    if (!container) return;
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  // ---- Simulation Step ----
  function step(dt: number): void {
    elapsed += dt;

    let moveX = virtualInput.moveX;
    let moveZ = virtualInput.moveZ;

    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveZ -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveZ += 1;

    const inputMag = Math.hypot(moveX, moveZ);
    if (inputMag > 1) {
      moveX /= inputMag;
      moveZ /= inputMag;
    }

    const isDashing =
      keys.has('ShiftLeft') || keys.has('ShiftRight') || Boolean(virtualInput.dash);
    const maxSpeed = isDashing ? DASH_SPEED : WALK_SPEED;

    // Camera-relative horizontal basis vectors
    camera.getWorldDirection(forwardVec);
    forwardVec.y = 0;
    if (forwardVec.lengthSq() < 0.0001) {
      forwardVec.set(0, 0, -1);
    } else {
      forwardVec.normalize();
    }
    rightVec.crossVectors(forwardVec, upVec).normalize();

    moveDir.set(0, 0, 0);
    moveDir.addScaledVector(forwardVec, -moveZ);
    moveDir.addScaledVector(rightVec, moveX);

    const hasMove = moveDir.lengthSq() > 0.001;
    if (hasMove) {
      moveDir.normalize();
      const targetVelX = moveDir.x * maxSpeed;
      const targetVelZ = moveDir.z * maxSpeed;
      const accel = isGrounded ? 11.5 : 6.2;
      playerVel.x = THREE.MathUtils.lerp(playerVel.x, targetVelX, Math.min(1, dt * accel));
      playerVel.z = THREE.MathUtils.lerp(playerVel.z, targetVelZ, Math.min(1, dt * accel));

      const targetYaw = Math.atan2(moveDir.x, moveDir.z);
      let deltaYaw = targetYaw - playerYaw;
      while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
      while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
      const turnStep = deltaYaw * Math.min(1, dt * 11.0);
      playerYaw += turnStep;
      lastTurnRate = turnStep / Math.max(0.001, dt);

      if (isGrounded && elapsed - lastStepSoundTime > (isDashing ? 0.24 : 0.36)) {
        sound.playStep();
        lastStepSoundTime = elapsed;
      }
    } else {
      const friction = isGrounded ? 10.5 : 2.5;
      playerVel.x *= Math.exp(-friction * dt);
      playerVel.z *= Math.exp(-friction * dt);
      lastTurnRate = THREE.MathUtils.lerp(lastTurnRate, 0, Math.min(1, dt * 8));
    }

    // Integrate vertical jump / antigravity fall
    playerVel.y -= GRAVITY * dt;
    playerPos.addScaledVector(playerVel, dt);

    if (playerPos.y <= 0) {
      if (!isGrounded && playerVel.y < -5) {
        avatar.triggerJumpPop(false);
      }
      playerPos.y = 0;
      playerVel.y = 0;
      isGrounded = true;
      jumpsUsed = 0;
    }

    resolveCollisions();

    // Update interactive casual activities (geyser launch + sky boost rings + soccer/bowling/tower/chimes)
    const actRes = activities.update(dt, elapsed, playerPos, playerVel, isDashing && hasMove);
    if (typeof actRes.launchVelocityY === 'number') {
      playerVel.y = Math.max(playerVel.y, actRes.launchVelocityY);
      isGrounded = false;
      avatar.triggerJumpPop(true);
      effects.spawnShockRing(
        new THREE.Vector3(playerPos.x, playerPos.y + 0.2, playerPos.z),
        0x34d399,
        4.2,
      );
    }
    if (actRes.grantBoostJump) {
      jumpsUsed = 0;
    }

    // Highlight nearest or hovered job pavilion on the Career Promenade
    careerDistrict.highlightJob(hoveredJobIndex ?? nearbyJob?.jobIndex ?? null);
    careerDistrict.update(elapsed, dt, playerPos);

    syncPlayerTransform();

    // Update avatar visuals, landmarks, sky/environment, and particles
    const speed = Math.hypot(playerVel.x, playerVel.z);
    avatar.update(dt, elapsed, speed, WALK_SPEED, isGrounded, isDashing && hasMove, lastTurnRate);
    renderer.toneMappingExposure = THREE.MathUtils.lerp(
      renderer.toneMappingExposure,
      targetExposure,
      Math.min(1, dt * 3.0),
    );
    environment.update(elapsed, dt);
    effects.update(dt);
    for (const lm of landmarks.values()) {
      lm.update(elapsed, dt);
    }

    // Smooth camera spring follow & subtle FOV boost when dashing or airborne
    const targetFov = isDashing && speed > WALK_SPEED * 0.9 ? 61 : playerPos.y > 4 ? 60 : 56;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 6));
      camera.updateProjectionMatrix();
    }

    desiredCamTarget.set(playerPos.x, playerPos.y + 2.4, playerPos.z);
    camTarget.lerp(desiredCamTarget, Math.min(1, dt * 8.5));
    const cosPitch = Math.cos(camPitch);
    desiredCamPos.set(
      camTarget.x + Math.sin(camYaw) * cosPitch * camDist,
      camTarget.y + Math.sin(camPitch) * camDist,
      camTarget.z + Math.cos(camYaw) * cosPitch * camDist,
    );
    camera.position.lerp(desiredCamPos, Math.min(1, dt * 7.5));
    camera.lookAt(camTarget);

    emitSnapshot(false);
  }

  function renderFrame(): void {
    renderer.render(scene, camera);
  }

  function loop(now: number): void {
    if (isDisposed || isPaused) {
      rafId = null;
      return;
    }
    const rawDt = (now - lastFrameMs) / 1000;
    lastFrameMs = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    step(dt);
    renderFrame();
    rafId = window.requestAnimationFrame(loop);
  }

  function startLoop(): void {
    if (isDisposed || isPaused || rafId !== null) return;
    lastFrameMs = performance.now();
    rafId = window.requestAnimationFrame(loop);
  }

  function stopLoop(): void {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function finalizeTeleport(): void {
    playerVel.set(0, 0, 0);
    isGrounded = true;
    jumpsUsed = 0;
    resolveCollisions();
    syncPlayerTransform();
    updateCameraImmediate();
    effects.spawnShockRing(new THREE.Vector3(playerPos.x, 0.2, playerPos.z), 0x38bdf8, 4.5);
    sound.playBeam();
    emitSnapshot(true);
    if (isPaused) renderFrame();
  }

  // Initial transform & camera setup
  syncPlayerTransform();
  updateCameraImmediate();

  return {
    mount(target: HTMLElement): void {
      if (isDisposed) return;
      container = target;
      container.appendChild(renderer.domElement);
      renderer.domElement.style.cursor = 'grab';
      updateSize();

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
          updateSize();
          if (isPaused) renderFrame();
        });
        resizeObserver.observe(container);
      }
      window.addEventListener('resize', updateSize);
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onBlur);

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
      renderer.domElement.addEventListener('contextmenu', onContextMenu);

      resolveCollisions();
      emitSnapshot(true);
      renderFrame();
      startLoop();
    },

    setPaused(paused: boolean): void {
      isPaused = paused;
      if (paused) {
        keys.clear();
        isDragging = false;
        dragPointerId = null;
        stopLoop();
      } else {
        startLoop();
      }
    },

    setTimeOfDay(time: TimeOfDay): void {
      applyTimeOfDayToSubsystems(time, isPaused);
      if (isPaused) renderFrame();
    },

    resetCamera(): void {
      camYaw = playerYaw + Math.PI;
      camPitch = 0.42;
      camDist = 19.5;
      if (isPaused) {
        updateCameraImmediate();
        renderFrame();
      }
    },

    teleportTo(target: BuildingId | WorldZoneId): void {
      if (target === 'plaza') {
        playerPos.set(0, 0, 10.5);
        playerYaw = Math.PI;
        camYaw = 0;
      } else if (target === 'jobs') {
        const a = WORLD_ZONE_LAYOUT.careerPromenade.arrival;
        playerPos.set(a.x, a.y, a.z);
        playerYaw = Math.PI;
        camYaw = 0;
      } else if (target === 'bowling') {
        const a = WORLD_ZONE_LAYOUT.bowling.arrival;
        const c = WORLD_ZONE_LAYOUT.bowling.center;
        playerPos.set(a.x, a.y, a.z);
        playerYaw = Math.atan2(c.x - a.x, c.z - a.z);
        camYaw = Math.atan2(a.x - c.x, a.z - c.z);
      } else if (target === 'soccer') {
        const a = WORLD_ZONE_LAYOUT.soccer.arrival;
        const c = WORLD_ZONE_LAYOUT.soccer.center;
        playerPos.set(a.x, a.y, a.z);
        playerYaw = Math.atan2(c.x - a.x, c.z - a.z);
        camYaw = Math.atan2(a.x - c.x, a.z - c.z);
      } else if (target === 'tower') {
        const a = WORLD_ZONE_LAYOUT.tower.arrival;
        const c = WORLD_ZONE_LAYOUT.tower.center;
        playerPos.set(a.x, a.y, a.z);
        playerYaw = Math.atan2(c.x - a.x, c.z - a.z);
        camYaw = Math.atan2(a.x - c.x, a.z - c.z);
      } else if (target === 'chimes') {
        const a = WORLD_ZONE_LAYOUT.chimes.arrival;
        const c = WORLD_ZONE_LAYOUT.chimes.center;
        playerPos.set(a.x, a.y, a.z);
        playerYaw = Math.atan2(c.x - a.x, c.z - a.z);
        camYaw = Math.atan2(a.x - c.x, a.z - c.z);
      } else {
        const lm = landmarks.get(target);
        if (!lm) return;
        const bx = lm.def.position.x;
        const bz = lm.def.position.z;
        const toPlaza = new THREE.Vector2(-bx, -bz);
        if (toPlaza.lengthSq() < 0.001) toPlaza.set(0, 1);
        toPlaza.normalize();
        const standDist = lm.colliderRadius + 3.6;
        playerPos.set(bx + toPlaza.x * standDist, 0, bz + toPlaza.y * standDist);
        playerYaw = Math.atan2(-toPlaza.x, -toPlaza.y);
        camYaw = Math.atan2(toPlaza.x, toPlaza.y);
      }

      finalizeTeleport();
    },

    teleportToJob(jobIndex: number): void {
      const jobPos = careerDistrict.getJobWorldPosition(jobIndex);
      if (!jobPos) {
        this.teleportTo('jobs');
        return;
      }
      // Stand facing the job pavilion from the central aisle of the promenade
      const deckCenterZ = WORLD_ZONE_LAYOUT.careerPromenade.deckCenter.z;
      const offsetZ = jobPos.z < deckCenterZ ? 3.9 : -3.9;
      playerPos.set(jobPos.x, 0, jobPos.z + offsetZ);
      careerDistrict.clampWalkable(playerPos);
      playerYaw = Math.atan2(jobPos.x - playerPos.x, jobPos.z - playerPos.z);
      camYaw = Math.atan2(playerPos.x - jobPos.x, playerPos.z - jobPos.z);
      careerDistrict.highlightJob(jobIndex);
      finalizeTeleport();
    },

    triggerActivityAction(): void {
      sound.unlock();
      activities.triggerPrimaryAction(playerPos);
    },

    setBuildingCleared(buildingId: BuildingId, cleared: boolean): void {
      landmarks.get(buildingId)?.setCleared(cleared);
      if (isPaused) renderFrame();
    },

    triggerCelebration(buildingId: BuildingId): void {
      const lm = landmarks.get(buildingId);
      if (!lm) return;
      effects.spawnCelebration(
        new THREE.Vector3(lm.def.position.x, lm.def.position.y + 1.5, lm.def.position.z),
        lm.def.themeColor,
      );
      if (isPaused) renderFrame();
    },

    setVirtualInput(input: VirtualInputState): void {
      const jumpNow = Boolean(input.jump);
      if (jumpNow && !prevVirtualJump && !isPaused) {
        sound.unlock();
        performJump();
      }
      prevVirtualJump = jumpNow;
      virtualInput = input;
    },

    getPlayerSnapshot(): PlayerSnapshot {
      return buildSnapshot();
    },

    dispose(): void {
      isDisposed = true;
      stopLoop();
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      window.removeEventListener('resize', updateSize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);

      careerDistrict.dispose();
      activities.dispose();
      effects.dispose();
      environment.dispose();
      disposeObject3D(scene);
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      container = null;
    },
  };
}
