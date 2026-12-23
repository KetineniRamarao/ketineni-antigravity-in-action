import * as THREE from 'three';

/**
 * Procedural canvas texture & disposal helpers.
 * Zero external asset requests — everything is synthesized cleanly in memory.
 */

export function createRadialGlowTexture(
  innerColor: string,
  midColor: string,
  outerColor = 'rgba(0,0,0,0)',
  size = 128,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, innerColor);
    grad.addColorStop(0.35, midColor);
    grad.addColorStop(1, outerColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createIslandGroundTexture(size = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Stylized sci-fi meadow-slate base
    ctx.fillStyle = '#1d3448';
    ctx.fillRect(0, 0, size, size);

    // Subtle soft radial variation
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.05,
      size / 2,
      size / 2,
      size * 0.52,
    );
    grad.addColorStop(0, 'rgba(72, 165, 200, 0.28)');
    grad.addColorStop(0.45, 'rgba(42, 118, 128, 0.22)');
    grad.addColorStop(1, 'rgba(20, 42, 64, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle hexagonal/grid tech lines
    ctx.strokeStyle = 'rgba(130, 225, 255, 0.12)';
    ctx.lineWidth = 1.5;
    const step = 32;
    for (let x = 0; x <= size; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
    for (let y = 0; y <= size; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }

    // Soft organic speckles for stylized terrain feel
    for (let i = 0; i < 420; i++) {
      const rx = ((i * 73) % 997) / 997;
      const ry = ((i * 191) % 991) / 991;
      const r = 1.5 + (i % 4) * 1.1;
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(92, 214, 184, 0.12)' : 'rgba(165, 225, 255, 0.08)';
      ctx.beginPath();
      ctx.arc(rx * size, ry * size, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createWindowFacadeTexture(
  accentHex: string,
  baseHex = '#101d30',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 512);

    const cols = 8;
    const rows = 20;
    const padX = 8;
    const padY = 8;
    const cellW = 256 / cols;
    const cellH = 512 / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const hash = (r * 31 + c * 17) % 11;
        if (hash < 4) {
          ctx.fillStyle = accentHex;
          ctx.globalAlpha = 0.72 + (hash % 2) * 0.2;
        } else if (hash < 7) {
          ctx.fillStyle = '#c8ecff';
          ctx.globalAlpha = 0.35;
        } else {
          ctx.fillStyle = '#1b314d';
          ctx.globalAlpha = 0.9;
        }
        ctx.fillRect(
          c * cellW + padX * 0.5,
          r * cellH + padY * 0.5,
          cellW - padX,
          cellH - padY,
        );
      }
    }
    ctx.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createHoloCodeTexture(accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(8, 22, 38, 0.88)';
    ctx.fillRect(0, 0, 256, 160);

    // Border frame
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 152);

    // Top bar dots
    const dotColors = ['#ff6b6b', '#ffd166', '#34d399'];
    dotColors.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(20 + i * 14, 18, 4, 0, Math.PI * 2);
      ctx.fill();
    });

    // Stylized code lines
    const lineWidths = [110, 165, 92, 180, 140, 75, 155, 118];
    lineWidths.forEach((w, i) => {
      const y = 38 + i * 14;
      const indent = i === 0 || i === 5 ? 16 : 30;
      ctx.fillStyle = i % 3 === 0 ? accentHex : i % 2 === 0 ? '#7dd3fc' : '#e2e8f0';
      ctx.globalAlpha = 0.85;
      ctx.fillRect(indent, y, Math.min(w, 232 - indent), 6);
    });
    ctx.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createBeaconBeamTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 256, 0, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0.62)');
    grad.addColorStop(0.28, 'rgba(255,255,255,0.28)');
    grad.addColorStop(0.75, 'rgba(255,255,255,0.06)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createCheckmarkBadgeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    // Outer ring glow
    const grad = ctx.createRadialGradient(64, 64, 18, 64, 64, 62);
    grad.addColorStop(0, 'rgba(255, 224, 102, 0.95)');
    grad.addColorStop(0.65, 'rgba(52, 211, 153, 0.85)');
    grad.addColorStop(1, 'rgba(52, 211, 153, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(64, 64, 62, 0, Math.PI * 2);
    ctx.fill();

    // Crisp inner disc
    ctx.fillStyle = '#0f2924';
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(64, 64, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Checkmark
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(47, 65);
    ctx.lineTo(59, 77);
    ctx.lineTo(82, 51);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createBuildingLabelTexture(
  title: string,
  subtitle: string,
  accentHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 128);

    // Rounded glass pill background
    const x = 16;
    const y = 18;
    const w = 480;
    const h = 92;
    const r = 46;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();

    ctx.fillStyle = 'rgba(8, 16, 32, 0.78)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = accentHex;
    ctx.stroke();

    // Accent dot
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(54, 64, 10, 0, Math.PI * 2);
    ctx.fill();

    // Title
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 34px "Segoe UI", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 266, 51, 380);

    // Subtitle
    ctx.fillStyle = accentHex;
    ctx.font = '600 21px "Segoe UI", system-ui, -apple-system, sans-serif';
    ctx.fillText(subtitle, 266, 86, 380);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Recursively disposes geometries, materials, and attached textures inside an Object3D.
 */
export function disposeObject3D(root: THREE.Object3D): void {
  const textures = new Set<THREE.Texture>();
  const materials = new Set<THREE.Material>();
  const geometries = new Set<THREE.BufferGeometry>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh & THREE.Sprite & THREE.Points & THREE.Line;
    if (mesh.geometry) {
      geometries.add(mesh.geometry);
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => materials.add(m));
    } else if (mat) {
      materials.add(mat);
    }
  });

  materials.forEach((m) => {
    const record = m as unknown as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      const value = record[key];
      if (value instanceof THREE.Texture) {
        textures.add(value);
      }
    }
    m.dispose();
  });

  textures.forEach((t) => t.dispose());
  geometries.forEach((g) => g.dispose());
}
