import { createSignal, onCleanup, onMount } from 'solid-js';

interface Ember {
  x: number; // normalized 0..1 across left pane
  y: number; // normalized 0..1 down left pane
  speed: number;
  phase: number;
  drift: number;
  tier: number;
}

interface Bolt {
  points: { x: number; y: number }[];
  branches: { x: number; y: number }[][];
  life: number;
  maxLife: number;
  intensity: number;
}

interface SpritePixel {
  x: number;
  y: number;
  tag: string;
}

// 4x4 Bayer ordered-dither matrix (0..15) for fine retro comic halftone glow
const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5]
];

type RGB = [number, number, number];
const PALETTE: Record<string, RGB> = {
  K: [10, 8, 15],      // Deep comic ink outline
  I: [20, 17, 30],     // Inner comic crease / seam
  W: [242, 247, 255],  // Bright specular comic glint
  U: [198, 214, 238],  // Bright uru top/bevel highlight
  S: [130, 150, 182],  // Forged uru mid-steel
  M: [78, 92, 124],    // Shadowed uru steel
  D: [44, 52, 74],     // Deep uru slate
  N: [28, 34, 50],     // Darkest side recess
  H: [255, 249, 219],  // White-hot Odinforce rune core
  Y: [253, 230, 138],  // Pale solar gold
  G: [245, 185, 66],   // Sovereign gold
  A: [182, 114, 22],   // Antique amber gold
  O: [106, 60, 12],    // Dark bronze shadow
  T: [184, 116, 52],   // Leather highlight
  B: [112, 62, 32],    // Leather mid brown
  L: [62, 34, 18],     // Leather deep shadow
  R: [18, 15, 26]      // Carved rune stone recess
};

// Crisp 5x7 pixel Elder Futhark runes for the high-res orbital halo rings
const PIXEL_RUNES: string[][] = [
  ['1...1', '1..1.', '1.1..', '11.1.', '1.1..', '1....', '1....'],
  ['111..', '1..1.', '1...1', '1...1', '1...1', '1...1', '1...1'],
  ['1....', '11...', '1.1..', '1..1.', '1.1..', '11...', '1....'],
  ['11...', '1.1..', '1..1.', '11...', '1.1..', '1..1.', '1....'],
  ['111..', '1..1.', '1..1.', '111..', '1.1..', '1..1.', '1...1'],
  ['...1.', '..1..', '.1...', '1....', '.1...', '..1..', '...1.'],
  ['1...1', '.1.1.', '..1..', '..1..', '..1..', '.1.1.', '1...1'],
  ['..1..', '.111.', '1.1.1', '..1..', '..1..', '..1..', '..1..'],
  ['..1..', '.1.1.', '1...1', '.1.1.', '..1..', '.1.1.', '1...1'],
  ['1.1.1', '.111.', '..1..', '..1..', '..1..', '..1..', '..1..'],
  ['...11', '..1..', '.1...', '..1..', '...1.', '..1..', '11...'],
  ['1...1', '11.11', '1.1.1', '1.1.1', '1.1.1', '11.11', '1...1']
];

const GOLD_RGB: RGB = [245, 185, 66];
const AMBER_RGB: RGB = [196, 126, 22];
const PALE_GOLD_RGB: RGB = [253, 230, 138];
const WHITE_HOT_RGB: RGB = [255, 249, 219];
const BRONZE_RGB: RGB = [108, 66, 14];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function mixRGB(a: RGB, b: RGB, t: number): RGB {
  const k = clamp(t, 0, 1);
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k)
  ];
}

// Build a razor-sharp comic-book pixel Mjölnir (baked once for 60fps animation)
function buildMjolnirSprite(): { pixels: SpritePixel[]; width: number; height: number } {
  const W = 72;
  const H = 102;
  const grid: (string | null)[][] = Array.from({ length: H }, () => Array(W).fill(null));
  const cx = 35.5;

  const put = (x: number, y: number, tag: string) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix >= 0 && ix < W && iy >= 0 && iy < H) grid[iy][ix] = tag;
  };

  // --- 1. HEAD ---
  for (let y = 2; y <= 9; y++) {
    const t = (y - 2) / 7;
    const half = 25 + t * 9;
    const x0 = Math.round(cx - half);
    const x1 = Math.round(cx + half);
    for (let x = x0; x <= x1; x++) {
      const nx = (x - x0) / (x1 - x0);
      if (y === 2 || x === x0 || x === x1) put(x, y, 'K');
      else if (y === 3) put(x, y, nx < 0.55 ? 'W' : nx < 0.8 ? 'U' : 'S');
      else if (y === 9) put(x, y, 'I');
      else {
        const isDither = nx > 0.72 && ((x + y) & 1) === 0;
        let tag = nx < 0.25 ? 'W' : nx < 0.62 ? 'U' : isDither ? 'M' : 'S';
        if (nx > 0.85) tag = 'M';
        put(x, y, tag);
      }
    }
  }

  const headX0 = 2;
  const headX1 = 69;
  const sideW = 8;
  for (let y = 10; y <= 31; y++) {
    const ny = (y - 10) / 21;
    for (let x = headX0; x <= headX1; x++) {
      if (x === headX0 || x === headX1) {
        put(x, y, 'K');
      } else if (x < headX0 + sideW) {
        const sx = (x - headX0) / sideW;
        if (x === headX0 + sideW - 1) put(x, y, 'I');
        else if (ny < 0.28) put(x, y, sx < 0.5 ? 'U' : 'W');
        else if (ny < 0.65) put(x, y, sx < 0.5 ? 'S' : 'U');
        else put(x, y, 'M');
      } else if (x > headX1 - sideW) {
        const sx = (headX1 - x) / sideW;
        if (x === headX1 - sideW + 1) put(x, y, 'I');
        else if (ny < 0.2) put(x, y, 'M');
        else if (ny < 0.72) put(x, y, sx > 0.5 ? 'M' : 'D');
        else put(x, y, 'N');
      } else {
        const fx = (x - (headX0 + sideW)) / (headX1 - headX0 - sideW * 2);
        let tag = 'S';
        if (y === 10) tag = fx < 0.65 ? 'U' : 'S';
        else if (y === 31) tag = 'D';
        else if (ny < 0.22) tag = fx < 0.52 ? 'U' : 'S';
        else if (ny < 0.55) tag = fx < 0.28 ? 'U' : fx < 0.7 ? 'S' : 'M';
        else if (ny < 0.8) tag = fx < 0.25 ? 'S' : fx < 0.68 ? 'M' : 'D';
        else tag = fx < 0.4 ? 'M' : 'D';

        const diag = fx * 42 + ny * 21;
        if (diag > 9 && diag < 14 && y > 10 && y < 30) {
          tag = diag > 10.5 && diag < 12.5 ? 'W' : 'U';
        }
        if (diag > 17 && diag < 18.8 && y > 10 && y < 29) {
          tag = 'U';
        }
        if ((y === 14 && x === 14) || (y === 27 && x === 54) || (y === 26 && x === 55)) {
          tag = 'U';
        }
        const isRivet =
          (x === headX0 + sideW + 3 || x === headX1 - sideW - 3) && (y === 13 || y === 28);
        if (isRivet) tag = 'G';

        put(x, y, tag);
      }
    }
  }

  for (let x = headX0 + sideW + 1; x <= headX1 - sideW - 1; x++) {
    put(x, 11, 'U');
    put(x, 30, 'I');
  }

  const emblemX = Math.round(cx - 10);
  const emblemY = 14;
  const EMBLEM = [
    '......AAAAAAAAA......',
    '....AAYYGGGGGGGAA....',
    '...AYGRRRRYYHYRGYA...',
    '..AYGRRRRYHHYRRRGYA..',
    '..AGGRRRYHHYRRRRGGA..',
    '..AGGRRYHHYRRRRRGGA..',
    '..AGGRYHHHHHHYRRGGA..',
    '..AGGRRRRRYHHYRRGGA..',
    '..AGGRRRRYHHYRRRGGA..',
    '..AOGRRRYHYRRRRRGOA..',
    '...AOGRYRRRRRRRGOA...',
    '....AAOOGGGGGGGAA....',
    '......AAAAAAAAA......'
  ];
  for (let r = -1; r <= EMBLEM.length; r++) {
    for (let c = -1; c <= EMBLEM[0].length; c++) {
      const ch = r >= 0 && r < EMBLEM.length && c >= 0 && c < EMBLEM[0].length ? EMBLEM[r][c] : '.';
      if (ch !== '.') continue;
      let near = false;
      for (let dy = -1; dy <= 1 && !near; dy++) {
        for (let dx = -1; dx <= 1 && !near; dx++) {
          const rr = r + dy;
          const cc = c + dx;
          if (rr >= 0 && rr < EMBLEM.length && cc >= 0 && cc < EMBLEM[0].length && EMBLEM[rr][cc] !== '.') {
            near = true;
          }
        }
      }
      if (near) put(emblemX + c, emblemY + r, 'R');
    }
  }
  for (let r = 0; r < EMBLEM.length; r++) {
    for (let c = 0; c < EMBLEM[0].length; c++) {
      const ch = EMBLEM[r][c];
      if (ch !== '.') put(emblemX + c, emblemY + r, ch);
    }
  }

  for (let y = 32; y <= 38; y++) {
    const t = (y - 32) / 6;
    const half = 34 - t * 9;
    const x0 = Math.round(cx - half);
    const x1 = Math.round(cx + half);
    for (let x = x0; x <= x1; x++) {
      if (y === 38 || x === x0 || x === x1) put(x, y, 'K');
      else if (y === 32) put(x, y, 'I');
      else if (y >= 35 && y <= 37) {
        const nx = (x - x0) / (x1 - x0);
        if (y === 35) put(x, y, nx < 0.65 ? 'Y' : 'G');
        else if (y === 36) put(x, y, nx < 0.45 ? 'G' : nx < 0.78 ? 'A' : 'O');
        else put(x, y, nx < 0.35 ? 'A' : 'O');
      } else {
        put(x, y, x < cx ? 'D' : 'N');
      }
    }
  }

  // --- 2. GOLD FERRULE COLLAR ---
  for (let y = 39; y <= 45; y++) {
    const half = y === 39 || y === 45 ? 9 : 8;
    const x0 = Math.round(cx - half);
    const x1 = Math.round(cx + half);
    for (let x = x0; x <= x1; x++) {
      const nx = (x - x0) / (x1 - x0);
      if (x === x0 || x === x1 || y === 45) put(x, y, 'K');
      else if (y === 40) put(x, y, nx < 0.55 ? 'Y' : 'G');
      else if (y === 44) put(x, y, 'O');
      else put(x, y, nx < 0.35 ? 'Y' : nx < 0.68 ? 'G' : 'A');
    }
  }

  // --- 3. LEATHER-WRAPPED HANDLE ---
  const hx0 = Math.round(cx - 6.5);
  const hx1 = Math.round(cx + 6.5);
  const goldBands = new Set([55, 56, 57, 68, 69, 70]);

  for (let y = 46; y <= 79; y++) {
    for (let x = hx0; x <= hx1; x++) {
      const nx = (x - hx0) / (hx1 - hx0);
      if (x === hx0 || x === hx1) {
        put(x, y, 'K');
      } else if (goldBands.has(y)) {
        if (y === 55 || y === 68) put(x, y, nx < 0.6 ? 'Y' : 'G');
        else if (y === 57 || y === 70) put(x, y, nx < 0.5 ? 'A' : 'O');
        else put(x, y, nx < 0.35 ? 'Y' : nx < 0.72 ? 'G' : 'A');
      } else {
        const wrapPhase = ((y - 46) + Math.floor((x - hx0) * 0.45)) % 5;
        if (wrapPhase === 0) put(x, y, 'L');
        else if (wrapPhase === 1) put(x, y, nx < 0.6 ? 'T' : 'B');
        else if (wrapPhase === 2) put(x, y, nx < 0.45 ? 'T' : nx < 0.8 ? 'B' : 'L');
        else put(x, y, nx < 0.3 ? 'B' : 'L');
      }
    }
  }

  // --- 4. FLARED POMMEL CAP ---
  for (let y = 80; y <= 88; y++) {
    const half =
      y === 80 ? 8 : y === 81 ? 9 : y >= 82 && y <= 85 ? 10 : y === 86 ? 9 : y === 87 ? 7 : 5;
    const x0 = Math.round(cx - half);
    const x1 = Math.round(cx + half);
    for (let x = x0; x <= x1; x++) {
      const nx = (x - x0) / (x1 - x0);
      if (x === x0 || x === x1 || y === 88) put(x, y, 'K');
      else if (y === 80 || y === 81) put(x, y, nx < 0.55 ? 'Y' : 'G');
      else if (y >= 86) put(x, y, nx < 0.4 ? 'A' : 'O');
      else put(x, y, nx < 0.25 ? 'Y' : nx < 0.62 ? 'G' : nx < 0.85 ? 'A' : 'O');
    }
  }
  put(cx - 4, 83, 'O');
  put(cx + 4, 83, 'O');

  // --- 5. CURVED LEATHER WRIST STRAP ---
  const loopCy = 93;
  const loopR = 6.2;
  for (let y = 89; y <= 100; y++) {
    for (let x = Math.round(cx - 8); x <= Math.round(cx + 8); x++) {
      const d = Math.hypot((x - cx) / loopR, (y - loopCy) / loopR);
      if (d >= 0.92 && d <= 1.2) put(x, y, 'K');
      else if (d >= 0.58 && d < 0.92) put(x, y, x < cx ? 'T' : 'B');
      else if (d >= 0.42 && d < 0.58) put(x, y, 'K');
    }
  }

  // Final pass: crisp 1px outer comic ink silhouette
  const out: SpritePixel[] = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const tag = grid[y][x];
      if (tag) {
        out.push({ x, y, tag });
      } else {
        const touchesSolid =
          (y > 0 && grid[y - 1][x] && grid[y - 1][x] !== 'K') ||
          (y < H - 1 && grid[y + 1][x] && grid[y + 1][x] !== 'K') ||
          (x > 0 && grid[y][x - 1] && grid[y][x - 1] !== 'K') ||
          (x < W - 1 && grid[y][x + 1] && grid[y][x + 1] !== 'K');
        if (touchesSolid) out.push({ x, y, tag: 'K' });
      }
    }
  }

  return { pixels: out, width: W, height: H };
}

const MJOLNIR = buildMjolnirSprite();

function makeBolt(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  jitter: number
): { x: number; y: number }[] {
  let pts = [
    { x: x0, y: y0 },
    { x: x1, y: y1 }
  ];
  let disp = jitter;
  for (let i = 0; i < 4; i++) {
    const next: { x: number; y: number }[] = [pts[0]];
    for (let j = 0; j < pts.length - 1; j++) {
      const a = pts[j];
      const b = pts[j + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const off = (Math.random() - 0.5) * 2 * disp;
      next.push({
        x: (a.x + b.x) * 0.5 + nx * off,
        y: (a.y + b.y) * 0.5 + ny * off
      });
      next.push(b);
    }
    pts = next;
    disp *= 0.54;
  }
  return pts;
}

function projectRingPoint(
  angle: number,
  rx: number,
  rz: number,
  tiltX: number,
  tiltZ: number,
  bobY: number
) {
  const x0 = Math.cos(angle) * rx;
  const z0 = Math.sin(angle) * rz;
  const cosX = Math.cos(tiltX);
  const sinX = Math.sin(tiltX);
  const y1 = -z0 * sinX;
  const z1 = z0 * cosX;
  const cosZ = Math.cos(tiltZ);
  const sinZ = Math.sin(tiltZ);
  return {
    x: x0 * cosZ - y1 * sinZ,
    y: x0 * sinZ + y1 * cosZ + bobY,
    z: z1
  };
}

export function OdinforceScene() {
  let canvasRef!: HTMLCanvasElement;
  let stageRef!: HTMLDivElement;
  const [hovered, setHovered] = createSignal(false);

  onMount(() => {
    const pane = canvasRef.parentElement;
    if (!pane) return;

    const displayCtx = canvasRef.getContext('2d');
    if (!displayCtx) return;

    const buffer = document.createElement('canvas');
    const bctx = buffer.getContext('2d');
    if (!bctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;

    // Normalized embers spanning the entire left pane (rising all the way to the top edge)
    const embers: Ember[] = Array.from({ length: 68 }, () => ({
      x: Math.random(),
      y: Math.random(),
      speed: 0.028 + Math.random() * 0.058,
      phase: Math.random() * Math.PI * 2,
      drift: (Math.random() - 0.5) * 0.018,
      tier: Math.random() > 0.78 ? 2 : Math.random() > 0.42 ? 1 : 0
    }));

    const bolts: Bolt[] = [];

    let displayW = 500;
    let displayH = 720;
    let logicalW = 256;
    let logicalH = 368;
    let centerX = 128; // Logical center of the hammer stage
    let centerY = 200;
    let img = bctx.createImageData(logicalW, logicalH);
    let pixels = img.data;

    const resize = () => {
      const paneRect = pane.getBoundingClientRect();
      const stageRect = stageRef.getBoundingClientRect();

      displayW = Math.max(240, Math.round(paneRect.width));
      displayH = Math.max(260, Math.round(paneRect.height));

      // Keep crisp comic pixel density regardless of viewport size
      const targetStageW = Math.max(220, stageRect.width);
      const targetStageH = Math.max(200, stageRect.height);
      const pixelSize = Math.max(1.5, Math.min(targetStageW / 265, targetStageH / 160));

      logicalW = Math.max(180, Math.round(displayW / pixelSize));
      logicalH = Math.max(180, Math.round(displayH / pixelSize));

      buffer.width = logicalW;
      buffer.height = logicalH;
      img = bctx.createImageData(logicalW, logicalH);
      pixels = img.data;

      centerX = ((stageRect.left - paneRect.left + stageRect.width * 0.5) / paneRect.width) * logicalW;
      centerY = ((stageRect.top - paneRect.top + stageRect.height * 0.5) / paneRect.height) * logicalH;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvasRef.style.width = `${displayW}px`;
      canvasRef.style.height = `${displayH}px`;
      canvasRef.width = Math.round(displayW * dpr);
      canvasRef.height = Math.round(displayH * dpr);
      displayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      displayCtx.imageSmoothingEnabled = false;
    };

    const setPixel = (x: number, y: number, rgb: RGB, alpha = 1) => {
      const ix = Math.round(x);
      const iy = Math.round(y);
      if (ix < 0 || ix >= logicalW || iy < 0 || iy >= logicalH || alpha <= 0) return;
      const idx = (iy * logicalW + ix) * 4;
      const a = clamp(alpha, 0, 1);
      const dstA = pixels[idx + 3] / 255;
      const outA = a + dstA * (1 - a);
      if (outA <= 0) return;
      pixels[idx] = Math.round((rgb[0] * a + pixels[idx] * dstA * (1 - a)) / outA);
      pixels[idx + 1] = Math.round((rgb[1] * a + pixels[idx + 1] * dstA * (1 - a)) / outA);
      pixels[idx + 2] = Math.round((rgb[2] * a + pixels[idx + 2] * dstA * (1 - a)) / outA);
      pixels[idx + 3] = Math.round(outA * 255);
    };

    const drawLine = (x0: number, y0: number, x1: number, y1: number, rgb: RGB, alpha: number) => {
      let ix0 = Math.round(x0);
      let iy0 = Math.round(y0);
      const ix1 = Math.round(x1);
      const iy1 = Math.round(y1);
      const dx = Math.abs(ix1 - ix0);
      const dy = Math.abs(iy1 - iy0);
      const sx = ix0 < ix1 ? 1 : -1;
      const sy = iy0 < iy1 ? 1 : -1;
      let err = dx - dy;

      for (let guard = 0; guard < 360; guard++) {
        setPixel(ix0, iy0, rgb, alpha);
        if (ix0 === ix1 && iy0 === iy1) break;
        const e2 = 2 * err;
        if (e2 > -dy) {
          err -= dy;
          ix0 += sx;
        }
        if (e2 < dx) {
          err += dx;
          iy0 += sy;
        }
      }
    };

    // Seamless frameless Bayer-dithered golden Odinforce aura that fades organically into AmbientBg
    const drawDitherAura = (cx: number, cy: number, energy: number) => {
      const rx = 98 + energy * 22;
      const ry = 66 + energy * 16;
      const minX = Math.max(0, Math.floor(cx - rx));
      const maxX = Math.min(logicalW - 1, Math.ceil(cx + rx));
      const minY = Math.max(0, Math.floor(cy - ry));
      const maxY = Math.min(logicalH - 1, Math.ceil(cy + ry));

      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const dx = (x - cx) / rx;
          const dy = (y - cy) / ry;
          const d = Math.hypot(dx, dy);
          if (d >= 1) continue;
          const strength = (1 - d) * (1 - d) * (0.44 + energy * 0.34);
          const threshold = (BAYER4[y & 3][x & 3] + 0.5) / 16;
          if (strength > threshold) {
            const col = d < 0.36 ? mixRGB(AMBER_RGB, GOLD_RGB, energy * 0.55) : BRONZE_RGB;
            const a = d < 0.36 ? 0.32 + energy * 0.16 : 0.2 + energy * 0.1;
            setPixel(x, y, col, a);
          }
        }
      }
    };

    const drawPixelRune = (cx: number, cy: number, runeIdx: number, rgb: RGB, alpha: number, halo: boolean) => {
      const glyph = PIXEL_RUNES[runeIdx % PIXEL_RUNES.length];
      for (let r = 0; r < glyph.length; r++) {
        const line = glyph[r];
        for (let c = 0; c < line.length; c++) {
          if (line[c] === '1') {
            const px = cx + c - 2;
            const py = cy + r - 3;
            if (halo) setPixel(px + 1, py + 1, [10, 8, 15], 0.55);
            setPixel(px, py, rgb, alpha);
          }
        }
      }
    };

    const drawRings = (side: 'back' | 'front', t: number, cx: number, cy: number, bobY: number, energy: number) => {
      const rings = [
        {
          rx: 92,
          rz: 44,
          tiltX: 0.36 + 0.04 * Math.sin(t * 0.35),
          tiltZ: -0.2,
          speed: 0.26 + energy * 0.62,
          dotCount: 156,
          runeCount: 12,
          offset: 0
        },
        {
          rx: 74,
          rz: 36,
          tiltX: 0.84 + 0.04 * Math.cos(t * 0.29),
          tiltZ: 0.34,
          speed: -(0.2 + energy * 0.52),
          dotCount: 124,
          runeCount: 10,
          offset: 1.25
        }
      ];

      for (let ri = 0; ri < rings.length; ri++) {
        const ring = rings[ri];

        for (let i = 0; i < ring.dotCount; i++) {
          const angle = (i / ring.dotCount) * Math.PI * 2 + t * ring.speed + ring.offset;
          const p = projectRingPoint(angle, ring.rx, ring.rz, ring.tiltX, ring.tiltZ, bobY);
          const isFront = p.z >= 0;
          if ((side === 'front') !== isFront) continue;
          if (i % 4 === 3) continue;

          const depth = clamp((p.z / ring.rz + 1) * 0.5, 0, 1);
          const col = mixRGB(AMBER_RGB, energy > 0.45 ? PALE_GOLD_RGB : GOLD_RGB, depth * 0.8 + energy * 0.25);
          const a = isFront ? 0.55 + depth * 0.4 : 0.2 + depth * 0.24;
          setPixel(cx + p.x, cy + p.y, col, a);
        }

        for (let i = 0; i < ring.runeCount; i++) {
          const angle = (i / ring.runeCount) * Math.PI * 2 + t * ring.speed + ring.offset;
          const p = projectRingPoint(angle, ring.rx, ring.rz, ring.tiltX, ring.tiltZ, bobY);
          const isFront = p.z >= 0;
          if ((side === 'front') !== isFront) continue;

          const depth = clamp((p.z / ring.rz + 1) * 0.5, 0, 1);
          const pulse = 0.78 + 0.22 * Math.sin(t * (2.8 + energy * 3) + i * 1.3 + ri);
          const col = isFront
            ? mixRGB(GOLD_RGB, WHITE_HOT_RGB, depth * 0.55 + energy * 0.35)
            : mixRGB(BRONZE_RGB, GOLD_RGB, depth * 0.75);
          const alpha = clamp((isFront ? 0.8 + depth * 0.2 : 0.3 + depth * 0.26) * pulse, 0.2, 1);

          drawPixelRune(
            Math.round(cx + p.x),
            Math.round(cy + p.y),
            i + ri * 5,
            col,
            alpha,
            isFront && depth > 0.45
          );
        }
      }
    };

    const drawHammer = (t: number, cx: number, cy: number, bobY: number, energy: number) => {
      const startX = Math.round(cx - MJOLNIR.width * 0.5);
      const startY = Math.round(cy - MJOLNIR.height * 0.5 + bobY);

      const runePulse = 0.55 + 0.45 * Math.sin(t * (3.2 + energy * 4.5));
      const sheenPos = ((t * (28 + energy * 34)) % (MJOLNIR.width + 54)) - 27;

      for (const sp of MJOLNIR.pixels) {
        const { x, y, tag } = sp;
        let rgb = PALETTE[tag] ?? PALETTE.S;

        if (tag === 'H' || tag === 'Y' || tag === 'G') {
          if (y >= 13 && y <= 27) {
            rgb = mixRGB(GOLD_RGB, WHITE_HOT_RGB, clamp(runePulse * 0.72 + energy * 0.32, 0, 1));
          } else if (tag === 'G' && energy > 0.2) {
            rgb = mixRGB(GOLD_RGB, PALE_GOLD_RGB, energy * 0.55);
          }
        } else if ((tag === 'U' || tag === 'S' || tag === 'M') && y >= 10 && y <= 31) {
          const diag = x + y * 0.8;
          if (Math.abs(diag - sheenPos) < 2.8) {
            rgb = mixRGB(rgb, WHITE_HOT_RGB, 0.36 + energy * 0.24);
          } else if (energy > 0.25 && y <= 12) {
            rgb = mixRGB(rgb, PALE_GOLD_RGB, energy * 0.25);
          }
        }

        setPixel(startX + x, startY + y, rgb, 1);
      }

      if (energy > 0.1) {
        const rimA = clamp(energy * 0.78, 0, 0.85);
        const rimCol = energy > 0.55 ? WHITE_HOT_RGB : PALE_GOLD_RGB;
        const corners = [
          [startX + 10, startY + 2],
          [startX + 61, startY + 2],
          [startX + 2, startY + 10],
          [startX + 69, startY + 10],
          [startX + 2, startY + 31],
          [startX + 69, startY + 31]
        ];
        for (const [px, py] of corners) {
          setPixel(px - 1, py, rimCol, rimA * 0.7);
          setPixel(px + 1, py, rimCol, rimA * 0.7);
          setPixel(px, py - 1, rimCol, rimA * 0.7);
          setPixel(px - 2, py, GOLD_RGB, rimA * 0.4);
          setPixel(px + 2, py, GOLD_RGB, rimA * 0.4);
        }
      }
    };

    const drawBolts = (energy: number) => {
      for (const b of bolts) {
        const lifeRatio = 1 - b.life / b.maxLife;
        const alpha = clamp(lifeRatio * b.intensity, 0, 1);

        for (const br of b.branches) {
          for (let i = 0; i < br.length - 1; i++) {
            drawLine(br[i].x, br[i].y, br[i + 1].x, br[i + 1].y, GOLD_RGB, alpha * 0.75);
          }
        }

        for (let i = 0; i < b.points.length - 1; i++) {
          const a = b.points[i];
          const p = b.points[i + 1];
          drawLine(a.x, a.y + 1, p.x, p.y + 1, GOLD_RGB, alpha * (0.4 + energy * 0.2));
          drawLine(a.x + 1, a.y, p.x + 1, p.y, AMBER_RGB, alpha * 0.35);
          drawLine(a.x, a.y, p.x, p.y, mixRGB(GOLD_RGB, WHITE_HOT_RGB, alpha), alpha);
        }

        const mid = b.points[Math.floor(b.points.length / 2)];
        if (alpha > 0.42 && mid) {
          setPixel(mid.x, mid.y, WHITE_HOT_RGB, alpha);
          for (let d = 1; d <= 2; d++) {
            const f = d === 1 ? 0.9 : 0.45;
            const c = d === 1 ? PALE_GOLD_RGB : GOLD_RGB;
            setPixel(mid.x - d, mid.y, c, alpha * f);
            setPixel(mid.x + d, mid.y, c, alpha * f);
            setPixel(mid.x, mid.y - d, c, alpha * f);
            setPixel(mid.x, mid.y + d, c, alpha * f);
          }
        }
      }
    };

    const drawEmbers = (t: number, energy: number) => {
      for (const e of embers) {
        const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * (2.2 + energy * 2.5) + e.phase));
        // Softly dissolve embers near the pane edges so the field blends without framing
        const topFade = clamp(e.y / 0.12, 0.25, 1);
        const rightFade = clamp((1 - e.x) / 0.12, 0.2, 1);
        const bottomFade = clamp((1 - e.y) / 0.08, 0.25, 1);
        const a = clamp(
          twinkle * (0.34 + energy * 0.36) * topFade * rightFade * bottomFade,
          0.05,
          0.95
        );
        const col = e.tier === 2 ? WHITE_HOT_RGB : e.tier === 1 ? PALE_GOLD_RGB : GOLD_RGB;
        const ix = Math.round(e.x * logicalW);
        const iy = Math.round(e.y * logicalH);
        setPixel(ix, iy, col, a);
        if (e.tier === 2 && twinkle > 0.65) {
          setPixel(ix - 1, iy, GOLD_RGB, a * 0.55);
          setPixel(ix + 1, iy, GOLD_RGB, a * 0.55);
          setPixel(ix, iy - 1, GOLD_RGB, a * 0.55);
          setPixel(ix, iy + 1, GOLD_RGB, a * 0.55);
        } else if (energy > 0.45 && e.tier === 1) {
          setPixel(ix, iy + 1, AMBER_RGB, a * 0.4);
        }
      }
    };

    const spawnBoltFromRing = (boost: number, t: number) => {
      const ringCy = centerY - 20;
      const bobY = Math.round(Math.sin(t * 1.6) * 3);
      const startY = Math.round(centerY - MJOLNIR.height * 0.5 + bobY);
      const anchors = [
        { x: centerX - 34, y: startY + 10 },
        { x: centerX + 34, y: startY + 10 },
        { x: centerX - 34, y: startY + 28 },
        { x: centerX + 34, y: startY + 28 },
        { x: centerX, y: startY + 2 },
        { x: centerX - 22, y: startY + 2 },
        { x: centerX + 22, y: startY + 2 }
      ];
      const anchor = anchors[Math.floor(Math.random() * anchors.length)];
      const angle = Math.random() * Math.PI * 2;
      const ringPt = projectRingPoint(
        angle,
        92,
        44,
        0.36 + 0.04 * Math.sin(t * 0.35),
        -0.2,
        bobY
      );
      const points = makeBolt(anchor.x, anchor.y, centerX + ringPt.x, ringCy + ringPt.y, 6 + boost * 3.5);
      const branches: { x: number; y: number }[][] = [];
      if (points.length > 6) {
        const fork = points[Math.floor(points.length * (0.35 + Math.random() * 0.3))];
        branches.push(
          makeBolt(
            fork.x,
            fork.y,
            fork.x + (Math.random() - 0.5) * 28,
            fork.y + (Math.random() - 0.5) * 24,
            3.5
          )
        );
      }
      bolts.push({
        points,
        branches,
        life: 0,
        maxLife: 0.14 + Math.random() * 0.2,
        intensity: 0.82 + boost * 0.25
      });
    };

    let simTime = 0;
    let surge = 0;
    let boltCooldown = 0.65;

    const renderFrame = (t: number) => {
      const energy = clamp(surge, 0, 1);
      const bobY = Math.round(Math.sin(t * 1.6) * 3);
      const ringCy = centerY - 20;

      pixels.fill(0);

      // Layer 1: Seamless Bayer-dithered golden Odinforce aura
      drawDitherAura(centerX, ringCy + bobY, energy);

      // Layer 2: Pixel starlight embers extending across the entire left pane to the top
      drawEmbers(t, energy);

      // Layer 3: Back half of 3D orbiting pixel rune rings
      drawRings('back', t, centerX, ringCy, bobY, energy);

      // Layer 4: High-detail comic-book pixel Mjölnir
      drawHammer(t, centerX, centerY, bobY, energy);

      // Layer 5: Front half of 3D orbiting pixel rune rings
      drawRings('front', t, centerX, ringCy, bobY, energy);

      // Layer 6: Crackling golden pixel lightning arcs with forks
      drawBolts(energy);

      bctx.putImageData(img, 0, 0);

      displayCtx.clearRect(0, 0, displayW, displayH);
      displayCtx.imageSmoothingEnabled = false;
      displayCtx.drawImage(buffer, 0, 0, displayW, displayH);
    };

    const ro = new ResizeObserver(() => {
      resize();
      renderFrame(simTime);
    });
    ro.observe(pane);
    ro.observe(stageRef);
    resize();

    let rafId = 0;
    let lastNow = performance.now();

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const tick = (now: number) => {
      if (reducedMotion || document.hidden) {
        rafId = 0;
        return;
      }

      const dt = Math.min(0.05, (now - lastNow) * 0.001);
      lastNow = now;

      const targetSurge = hovered() ? 1 : 0;
      surge += (targetSurge - surge) * Math.min(1, dt * 4.8);

      const energy = clamp(surge, 0, 1);
      simTime += dt * (1 + energy * 0.65);

      for (const e of embers) {
        e.y -= e.speed * dt * (1 + energy * 0.85);
        e.x += Math.sin(simTime * 0.65 + e.phase) * e.drift * dt;
        if (e.y < -0.02) {
          e.y = 1.02;
          e.x = Math.random();
        }
        if (e.x < -0.02) e.x = 1.02;
        if (e.x > 1.02) e.x = -0.02;
      }

      for (let i = bolts.length - 1; i >= 0; i--) {
        bolts[i].life += dt;
        if (bolts[i].life >= bolts[i].maxLife) bolts.splice(i, 1);
      }

      boltCooldown -= dt;
      const maxBolts = hovered() ? 4 : 2;
      if (boltCooldown <= 0 && bolts.length < maxBolts) {
        spawnBoltFromRing(energy, simTime);
        boltCooldown = hovered() ? 0.14 + Math.random() * 0.24 : 0.85 + Math.random() * 1.6;
      }

      renderFrame(simTime);
      rafId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (reducedMotion || document.hidden || rafId) return;
      lastNow = performance.now();
      rafId = requestAnimationFrame(tick);
    };

    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (reducedMotion) {
        stopLoop();
        renderFrame(simTime);
      } else {
        startLoop();
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) stopLoop();
      else startLoop();
    };

    motionQuery.addEventListener('change', onMotionChange);
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (reducedMotion) {
      simTime = 1.0;
      const pts = makeBolt(centerX - 34, centerY - 32, centerX - 88, centerY - 22, 6);
      bolts.push({
        points: pts,
        branches: [makeBolt(pts[6].x, pts[6].y, pts[6].x - 12, pts[6].y - 16, 3)],
        life: 0.02,
        maxLife: 0.25,
        intensity: 0.9
      });
      renderFrame(simTime);
    } else {
      startLoop();
    }

    onCleanup(() => {
      stopLoop();
      ro.disconnect();
      motionQuery.removeEventListener('change', onMotionChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    });
  });

  return (
    <>
      <canvas ref={canvasRef} class="odinforce-bg-canvas" aria-hidden="true" />
      <div
        ref={stageRef}
        class="odinforce-stage"
        role="img"
        aria-label="Pixel-art animation of Mjölnir hovering inside a rotating golden runic ring"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      />
    </>
  );
}
