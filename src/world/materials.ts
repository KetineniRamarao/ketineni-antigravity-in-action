import * as THREE from 'three';
import type { TimeOfDay } from '../types/world';

/**
 * Procedural canvas texture & disposal helpers.
 * Zero external asset requests — everything is synthesized cleanly in memory.
 */

export interface WorldTonePalette {
  plazaDeck: string;
  plazaInnerPad: string;
  walkwayStone: string;
  curbPost: string;
  undersideRock: string;
  miniIslandTop: string;
  miniIslandRock: string;
  lanternPost: string;
  padBase: string;
  padTrim: string;
  promenadeBridge: string;
  promenadeKeel: string;
  promenadePlinth: string;
  promenadeRibbon: string;
  promenadeRibbonEmissive: string;
  glowEmissiveScale: number;
  beamOpacityScale: number;
  haloOpacityScale: number;
  pointLightScale: number;
}

export function getWorldTonePalette(time: TimeOfDay): WorldTonePalette {
  if (time === 'day') {
    return {
      plazaDeck: '#eae5da',
      plazaInnerPad: '#d5e0ea',
      walkwayStone: '#dfe5ec',
      curbPost: '#dce4ec',
      undersideRock: '#9c8468',
      miniIslandTop: '#56b96c',
      miniIslandRock: '#9b8367',
      lanternPost: '#4b5b6b',
      padBase: '#dce4ee',
      padTrim: '#c5d1df',
      promenadeBridge: '#dfe7ef',
      promenadeKeel: '#9a8a77',
      promenadePlinth: '#e4eaf1',
      promenadeRibbon: '#bae6fd',
      promenadeRibbonEmissive: '#38bdf8',
      glowEmissiveScale: 0.22,
      beamOpacityScale: 0.36,
      haloOpacityScale: 0.42,
      pointLightScale: 0.28,
    };
  }
  if (time === 'dusk') {
    return {
      plazaDeck: '#27314a',
      plazaInnerPad: '#333f5e',
      walkwayStone: '#2c3852',
      curbPost: '#3f4962',
      undersideRock: '#3a2d46',
      miniIslandTop: '#2a7c6f',
      miniIslandRock: '#3c304a',
      lanternPost: '#353e56',
      padBase: '#233047',
      padTrim: '#32425e',
      promenadeBridge: '#25334c',
      promenadeKeel: '#2a283f',
      promenadePlinth: '#293750',
      promenadeRibbon: '#183757',
      promenadeRibbonEmissive: '#0284c7',
      glowEmissiveScale: 0.9,
      beamOpacityScale: 0.9,
      haloOpacityScale: 0.9,
      pointLightScale: 0.9,
    };
  }
  return {
    plazaDeck: '#1a2c44',
    plazaInnerPad: '#263a59',
    walkwayStone: '#20344d',
    curbPost: '#334155',
    undersideRock: '#192538',
    miniIslandTop: '#22786d',
    miniIslandRock: '#24344d',
    lanternPost: '#293b55',
    padBase: '#162436',
    padTrim: '#263954',
    promenadeBridge: '#1a2e46',
    promenadeKeel: '#0f1c2e',
    promenadePlinth: '#1e2e45',
    promenadeRibbon: '#0f2b46',
    promenadeRibbonEmissive: '#0284c7',
    glowEmissiveScale: 1.0,
    beamOpacityScale: 1.0,
    haloOpacityScale: 1.0,
    pointLightScale: 1.05,
  };
}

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

export function createIslandGroundTexture(
  size = 512,
  theme: TimeOfDay = 'day',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (theme === 'day') {
      // Sunlit lush meadow-park turf — bright, warm, cheerful Nintendo/Indie feel
      ctx.fillStyle = '#5eb86c';
      ctx.fillRect(0, 0, size, size);

      // Soft rolling sunlit meadow patches
      const centerGrad = ctx.createRadialGradient(
        size * 0.5,
        size * 0.5,
        size * 0.04,
        size * 0.5,
        size * 0.5,
        size * 0.56,
      );
      centerGrad.addColorStop(0, 'rgba(148, 224, 126, 0.52)');
      centerGrad.addColorStop(0.55, 'rgba(98, 196, 114, 0.25)');
      centerGrad.addColorStop(1, 'rgba(72, 166, 94, 0.22)');
      ctx.fillStyle = centerGrad;
      ctx.fillRect(0, 0, size, size);

      // Warm dappled lawn patches for organic depth (tile-friendly positions)
      const patchCoords = [
        [0.18, 0.24, 0.16, 'rgba(136, 214, 118, 0.34)'],
        [0.78, 0.22, 0.15, 'rgba(75, 168, 98, 0.28)'],
        [0.32, 0.76, 0.18, 'rgba(162, 232, 134, 0.3)'],
        [0.82, 0.74, 0.16, 'rgba(79, 174, 100, 0.26)'],
        [0.54, 0.16, 0.14, 'rgba(128, 210, 120, 0.26)'],
      ] as const;
      for (const [px, py, pr, col] of patchCoords) {
        const g = ctx.createRadialGradient(
          px * size,
          py * size,
          0,
          px * size,
          py * size,
          pr * size,
        );
        g.addColorStop(0, col);
        g.addColorStop(1, 'rgba(94, 184, 108, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, size, size);
      }

      // Subtle sunlit park lawn mowing / paver grid accents
      ctx.strokeStyle = 'rgba(255, 252, 232, 0.16)';
      ctx.lineWidth = 1.4;
      const step = 64;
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

      // Crisp subtle grass tufts & tiny sunlit wildflower/clover dots
      for (let i = 0; i < 480; i++) {
        const rx = ((i * 73) % 997) / 997;
        const ry = ((i * 191) % 991) / 991;
        const r = 1.4 + (i % 4) * 0.9;
        if (i % 19 === 0) {
          ctx.fillStyle = 'rgba(255, 245, 178, 0.48)'; // tiny buttercup speckle
        } else if (i % 11 === 0) {
          ctx.fillStyle = 'rgba(240, 255, 244, 0.34)'; // soft daisy hint
        } else if (i % 3 === 0) {
          ctx.fillStyle = 'rgba(56, 138, 76, 0.24)'; // deeper grass blade shade
        } else {
          ctx.fillStyle = 'rgba(164, 232, 146, 0.26)'; // sunlit blade tip
        }
        ctx.beginPath();
        ctx.arc(rx * size, ry * size, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (theme === 'dusk') {
      // Rich twilight teal-slate meadow
      ctx.fillStyle = '#253c52';
      ctx.fillRect(0, 0, size, size);

      const grad = ctx.createRadialGradient(
        size / 2,
        size / 2,
        size * 0.05,
        size / 2,
        size / 2,
        size * 0.52,
      );
      grad.addColorStop(0, 'rgba(116, 146, 184, 0.26)');
      grad.addColorStop(0.48, 'rgba(62, 118, 128, 0.22)');
      grad.addColorStop(1, 'rgba(28, 42, 68, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      ctx.strokeStyle = 'rgba(216, 198, 255, 0.12)';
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

      for (let i = 0; i < 420; i++) {
        const rx = ((i * 73) % 997) / 997;
        const ry = ((i * 191) % 991) / 991;
        const r = 1.5 + (i % 4) * 1.1;
        ctx.fillStyle =
          i % 3 === 0 ? 'rgba(118, 214, 186, 0.12)' : 'rgba(244, 198, 218, 0.08)';
        ctx.beginPath();
        ctx.arc(rx * size, ry * size, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Rich deep slate-blue tech meadow for Night
      ctx.fillStyle = '#1b3146';
      ctx.fillRect(0, 0, size, size);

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
