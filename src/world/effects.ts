import * as THREE from 'three';

interface ConfettiPiece {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface ShockRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

export interface EffectsSystem {
  spawnCelebration(origin: THREE.Vector3, accentColor?: string): void;
  spawnShockRing(origin: THREE.Vector3, colorHex?: number, maxScale?: number): void;
  update(dt: number): void;
  dispose(): void;
}

export function createEffectsSystem(scene: THREE.Scene): EffectsSystem {
  const root = new THREE.Group();
  root.name = 'effects-root';
  scene.add(root);

  const confettiGeo = new THREE.BoxGeometry(0.28, 0.09, 0.28);
  const ringGeo = new THREE.TorusGeometry(1, 0.08, 8, 32);

  const pieces: ConfettiPiece[] = [];
  const rings: ShockRing[] = [];
  const palette = [0xffd166, 0x34d399, 0x38bdf8, 0xa78bfa, 0xf472b6, 0xffffff];

  return {
    spawnCelebration(origin: THREE.Vector3, accentColor?: string): void {
      const accentHex = accentColor ? new THREE.Color(accentColor).getHex() : 0x38bdf8;
      const colors = [...palette, accentHex];

      // Big expanding golden shock rings
      this.spawnShockRing(new THREE.Vector3(origin.x, origin.y + 0.6, origin.z), 0xffd166, 14);
      this.spawnShockRing(new THREE.Vector3(origin.x, origin.y + 4.5, origin.z), 0x34d399, 12);

      for (let i = 0; i < 64; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: colors[i % colors.length],
          transparent: true,
          opacity: 1,
        });
        const mesh = new THREE.Mesh(confettiGeo, mat);
        const angle = Math.random() * Math.PI * 2;
        const speed = 4 + Math.random() * 11;
        mesh.position.set(
          origin.x + (Math.random() - 0.5) * 3,
          origin.y + 2.5 + Math.random() * 4,
          origin.z + (Math.random() - 0.5) * 3,
        );
        root.add(mesh);
        pieces.push({
          mesh,
          vel: new THREE.Vector3(
            Math.cos(angle) * speed,
            10 + Math.random() * 12,
            Math.sin(angle) * speed,
          ),
          rotVel: new THREE.Vector3(
            (Math.random() - 0.5) * 10,
            (Math.random() - 0.5) * 10,
            (Math.random() - 0.5) * 10,
          ),
          life: 0,
          maxLife: 2.2 + Math.random() * 1.4,
        });
      }
    },

    spawnShockRing(origin: THREE.Vector3, colorHex = 0x38bdf8, maxScale = 4): void {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.copy(origin);
      mesh.scale.setScalar(0.6);
      root.add(mesh);
      rings.push({
        mesh,
        life: 0,
        maxLife: 0.72,
        maxScale,
      });
    },

    update(dt: number): void {
      for (let i = pieces.length - 1; i >= 0; i--) {
        const p = pieces[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          root.remove(p.mesh);
          (p.mesh.material as THREE.Material).dispose();
          pieces.splice(i, 1);
          continue;
        }
        p.vel.y -= 13 * dt;
        p.vel.x *= Math.exp(-1.1 * dt);
        p.vel.z *= Math.exp(-1.1 * dt);
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += p.rotVel.x * dt;
        p.mesh.rotation.y += p.rotVel.y * dt;
        p.mesh.rotation.z += p.rotVel.z * dt;
        const fade = Math.max(0, 1 - p.life / p.maxLife);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = fade;
      }

      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.life += dt;
        if (r.life >= r.maxLife) {
          root.remove(r.mesh);
          (r.mesh.material as THREE.Material).dispose();
          rings.splice(i, 1);
          continue;
        }
        const t = r.life / r.maxLife;
        const ease = 1 - Math.pow(1 - t, 3);
        r.mesh.scale.setScalar(0.6 + ease * r.maxScale);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
      }
    },

    dispose(): void {
      pieces.forEach((p) => (p.mesh.material as THREE.Material).dispose());
      rings.forEach((r) => (r.mesh.material as THREE.Material).dispose());
      confettiGeo.dispose();
      ringGeo.dispose();
      scene.remove(root);
    },
  };
}
