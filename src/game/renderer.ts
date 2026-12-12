import {
  BRIDGE_SPECS,
  CUP,
  G_GRAV,
  GRID_LETTERS,
  GRID_NAMES,
  GROUP_DEFS,
  H_CV,
  MAP_COLS,
  MAP_H,
  MAP_ROWS,
  MAP_W,
  NS,
  OPERATION_MAPS,
  RIVER_HALF_W,
  SC,
  SIGHT_BINOC,
  T,
  W_CV,
  CX,
  CY,
  barricades,
  camps,
  getFaction,
  greenery,
  ground,
  hedgehogs,
  hulks,
  isSovietVehicle,
  nx,
  ny,
  riverCenterAt,
  roads,
  snowDrifts,
  trees,
  trenches,
  traps,
  type HouseWall,
} from './constants.ts';
import { getLang, L } from './i18n.ts';
import type { Interior3DRenderer } from './interior3d.ts';
import { type TankModelDef } from './models.ts';
import { ALL_MODELS as MODELS } from './modelsExtra.ts';
import {
  computeBlackoutFlashState,
  computeCupolaCameraMotion,
  countSectorOwnership,
  dropAngle,
  isRoad,
  resolveActiveViewYaw,
  shellSpeed,
  type CellCoord,
  type CupolaCameraMotion,
} from './navigation.ts';
import type {
  AllyGroup,
  BaseRepairPhase,
  BinocularDesignation,
  Bridge,
  CampState,
  CrewStation,
  DamageSummary,
  DeathAnim,
  DriverRoute,
  Flash,
  InvasionSector,
  OperationMapId,
  PhotoCam,
  PostBattleSummary,
  RadioOrder,
  Shot,
  Soldier,
  Spark,
  Tank,
  TankDeco,
  Tracer,
  VehicleStats,
  Wreck,
  WreckCrew,
} from './types.ts';

export interface HudMessage {
  t: string;
  c: string;
  l: number;
}

export interface RenderState {
  side: number | null;
  mapId: OperationMapId;
  activeStation: CrewStation;
  steerVal?: number;
  hullMgRec?: number;
  postBattleSummary?: PostBattleSummary | null;
  me: Tank;
  allies: Tank[];
  foes: Tank[];
  walls: HouseWall[];
  bridges: Bridge[];
  sectors: InvasionSector[];
  matchTimeLeft: number;
  radioOrder: RadioOrder;
  fieldRepairing: boolean;
  atBaseResupply: boolean;
  damageSummary: DamageSummary;
  infantry: Soldier[];
  wrecks: Wreck[];
  shots: Shot[];
  tracers: Tracer[];
  sparks: Spark[];
  flashes: Flash[];
  camp: CampState | null;
  deco: TankDeco;
  veh: VehicleStats;
  ammoType: 'AP' | 'HE';
  rangeSet: number;
  aim: number;
  elAim: number;
  hatchOpen: boolean;
  zoomView: boolean;
  binocularView: boolean;
  freeCam: boolean;
  rightLook?: boolean;
  lookA: number;
  lookP: number;
  baseRepairPhase: BaseRepairPhase;
  baseRepairTick: number;
  baseRepairCam: { x: number; y: number } | null;
  respawnCountdownSec: number;
  photoMode: boolean;
  photoPaused: boolean;
  photoFrozenT: number;
  photoCam: PhotoCam;
  recoilHaze: number;
  deathAnim: DeathAnim | null;
  over: boolean;
  ready: boolean;
  fast: boolean;
  battleMapVisible: boolean;
  mapHoverCell: CellCoord | null;
  driverRoute: DriverRoute | null;
  allyGroups: AllyGroup[];
  binocularTarget?: BinocularDesignation | null;
  msg: HudMessage;
  canLockPointer: boolean;
  isPointerLocked: boolean;
  pointerLockBlocked: boolean;
  timeOfDay?: number;
  nightFactor?: number;
  engineOff?: boolean;
  bivouacActive?: boolean;
  bivouacTick?: number;
}

export interface CameraView {
  x: number;
  y: number;
  a: number;
  h: number;
  fov: number;
}

export interface BattlefieldRenderer {
  renderFrame: (s: RenderState) => CameraView;
  sight: (s: RenderState, a: number, el: number, camView: CameraView, hz: number) => [number, number];
  battleMapBounds: () => { mapW: number; mapH: number; mapX: number; mapY: number };
}

interface ProjectedFace {
  o: number[][];
  color: string;
  shade: number;
  d: number;
  g: number;
  l: number;
  alpha: number;
  burn: number;
}

const hash2 = (x: number, y: number): number => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
};

const GROUND_PALETTE = ['#44522b', '#4a5730', '#515b33', '#404c27', '#555b35', '#49512b'] as const;

export function createBattlefieldRenderer(
  cv: HTMLCanvasElement,
  interior3d: Interior3DRenderer | null
): BattlefieldRenderer {
  const g = cv.getContext('2d')!;

  const grainTile = document.createElement('canvas');
  grainTile.width = 128;
  grainTile.height = 128;
  let grainPattern: CanvasPattern | null = null;
  {
    const gc = grainTile.getContext('2d');
    if (gc) {
      const img = gc.createImageData(128, 128);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = (hash2(i * 0.13, i * 0.37) * 255) | 0;
        img.data[i] = v;
        img.data[i + 1] = v;
        img.data[i + 2] = Math.max(0, v - 10);
        img.data[i + 3] = 255;
      }
      gc.putImageData(img, 0, 0);
      try {
        grainPattern = g.createPattern(grainTile, 'repeat');
      } catch {
        grainPattern = null;
      }
    }
  }

  const dustMotes = Array.from({ length: 26 }, (_, i) => ({
    x: hash2(i, 3.1) * W_CV,
    y: hash2(i, 7.4) * H_CV,
    r: 0.9 + hash2(i, 11.2) * 1.9,
    vx: 0.14 + hash2(i, 17.8) * 0.28,
    vy: -0.05 + (hash2(i, 23.5) - 0.5) * 0.16,
    a: 0.12 + hash2(i, 31.7) * 0.22,
  }));

  const snowFlakes = Array.from({ length: 110 }, (_, i) => ({
    x: hash2(i, 41.3) * W_CV,
    y: hash2(i, 53.7) * H_CV,
    r: 1.2 + hash2(i, 61.1) * 2.4,
    vx: -0.45 - hash2(i, 71.9) * 0.75,
    vy: 1.15 + hash2(i, 83.2) * 1.65,
    a: 0.45 + hash2(i, 97.4) * 0.48,
  }));

  const skyStars = Array.from({ length: 85 }, (_, i) => ({
    az: hash2(i, 101.7) * Math.PI * 2,
    el: 0.08 + hash2(i, 113.3) * 0.62,
    r: 0.8 + hash2(i, 127.9) * 1.4,
    twinkle: hash2(i, 139.1) * Math.PI * 2,
  }));

  const binocularBuffer = document.createElement('canvas');
  binocularBuffer.width = W_CV;
  binocularBuffer.height = H_CV;
  const binocularCtx = binocularBuffer.getContext('2d');

  const BINO_R = Math.min(204, H_CV * 0.435);
  const BINO_SEP = BINO_R * 0.62;
  const BINO_Y = CY - 2;
  const binocularMask = document.createElement('canvas');
  binocularMask.width = W_CV;
  binocularMask.height = H_CV;
  {
    const m = binocularMask.getContext('2d');
    if (m) {
      m.fillStyle = '#020302';
      m.fillRect(0, 0, W_CV, H_CV);
      m.globalCompositeOperation = 'destination-out';
      for (const bx of [CX - BINO_SEP, CX + BINO_SEP]) {
        const rg = m.createRadialGradient(bx, BINO_Y, BINO_R * 0.71, bx, BINO_Y, BINO_R);
        rg.addColorStop(0, 'rgba(0,0,0,1)');
        rg.addColorStop(0.68, 'rgba(0,0,0,1)');
        rg.addColorStop(0.84, 'rgba(0,0,0,.72)');
        rg.addColorStop(0.94, 'rgba(0,0,0,.24)');
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        m.fillStyle = rg;
        m.beginPath();
        m.arc(bx, BINO_Y, BINO_R, 0, Math.PI * 2);
        m.fill();
      }
      m.globalCompositeOperation = 'source-over';
    }
  }

  const makeUnitRing = (n: number, step?: number): [number, number][] =>
    Array.from({ length: n }, (_, i) => {
      const a = step !== undefined ? i * step : (i * Math.PI * 2) / n;
      return [Math.cos(a), Math.sin(a)];
    });
  const RING_CRATER_OUTER = Array.from({ length: 10 }, (_, q) => {
    const k = 1.26 + (q % 2) * 0.12;
    const a = q * 0.628;
    return [Math.cos(a) * k, Math.sin(a) * k] as [number, number];
  });
  const RING_9 = makeUnitRing(9, 0.698);
  const RING_8 = makeUnitRing(8, 0.785);
  const RING_7_PUDDLE = makeUnitRing(7, 0.9);

  const hexRgbCache = new Map<string, [number, number, number]>();
  const shadedColorCache = new Map<string, string>();
  const parseHexRgb = (hex: string): [number, number, number] | null => {
    let rgb = hexRgbCache.get(hex);
    if (rgb) return rgb;
    if (!hex.startsWith('#')) return null;
    if (hex.length === 4) {
      rgb = [
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
        parseInt(hex[3] + hex[3], 16),
      ];
    } else if (hex.length === 7) {
      rgb = [
        parseInt(hex.slice(1, 3), 16),
        parseInt(hex.slice(3, 5), 16),
        parseInt(hex.slice(5, 7), 16),
      ];
    } else {
      return null;
    }
    hexRgbCache.set(hex, rgb);
    return rgb;
  };
  const shadeColor = (color: string, shade: number, burnVal: number): string => {
    if (shade >= 0.995 && burnVal <= 0.005) return color;
    const qShade = Math.round(shade * 64);
    const qBurn = Math.round(burnVal * 32);
    const key = `${color}|${qShade}|${qBurn}`;
    const cached = shadedColorCache.get(key);
    if (cached) return cached;
    const rgb = parseHexRgb(color);
    if (!rgb) return color;
    const sFactor = qShade / 64;
    const bFactor = qBurn / 32;
    const invBurn = 1 - bFactor;
    const r = Math.max(0, Math.min(255, Math.round(rgb[0] * sFactor * invBurn + 18 * bFactor)));
    const gr = Math.max(0, Math.min(255, Math.round(rgb[1] * sFactor * invBurn + 13 * bFactor)));
    const b = Math.max(0, Math.min(255, Math.round(rgb[2] * sFactor * invBurn + 10 * bFactor)));
    const out = `rgb(${r},${gr},${b})`;
    if (shadedColorCache.size > 4096) shadedColorCache.clear();
    shadedColorCache.set(key, out);
    return out;
  };

  let cachedHzGradKey = '';
  let cachedSkyGrad: CanvasGradient | null = null;
  let cachedGroundGrad: CanvasGradient | null = null;
  let cachedHazeGrad: CanvasGradient | null = null;
  let cachedVigDmg = -1;
  let cachedVigGrad: CanvasGradient | null = null;

  let faces: ProjectedFace[] = [];
  let cam: { x: number; y: number; a: number } = { x: 0, y: 0, a: 0 };
  let camSin = 0;
  let camCos = 1;
  let camGround = 0;
  let camH = 75;
  let fov = 560;
  let hz = CY - 20;
  let group: number | null = null;
  let layer = 0;
  let burn = 0;
  let unitAlpha = 1;
  let lastCamAngle = 0;
  let prevMeA = 0;
  let smoothTurnInertia = 0;
  const getModelIdx = (t: Tank, fallbackSide: number | null): number =>
    t.modelIdx ?? (t.isAlly ? (fallbackSide ?? 0) : getFaction(fallbackSide) === 0 ? 1 : 0);

  const toCam = ([x, y, z]: number[]): [number, number, number] => {
    const dx = x - cam.x;
    const dy = y - cam.y;
    return [
      -dx * camSin + dy * camCos,
      camH + camGround - z - ground(x, y),
      dx * camCos + dy * camSin,
    ];
  };

  function poly(pts: number[][], color: string, shade: number, alpha = 1): void {
    const n = pts.length;
    if (n < 3) return;
    const base = camH + camGround;
    const vx: number[] = new Array(n);
    const vy: number[] = new Array(n);
    const vz: number[] = new Array(n);
    let dSum = 0;
    let allBehind = true;
    for (let i = 0; i < n; i++) {
      const pt = pts[i];
      const dx = pt[0] - cam.x;
      const dy = pt[1] - cam.y;
      const cx = -dx * camSin + dy * camCos;
      const cy = base - pt[2] - ground(pt[0], pt[1]);
      const cz = dx * camCos + dy * camSin;
      vx[i] = cx;
      vy[i] = cy;
      vz[i] = cz;
      if (cz > 8) allBehind = false;
      dSum += Math.hypot(cx, cy, cz);
    }
    if (allBehind) return;
    const o: number[][] = [];
    for (let i = 0; i < n; i++) {
      const ni = i + 1 < n ? i + 1 : 0;
      const pz = vz[i];
      const qz = vz[ni];
      const pIn = pz > 8;
      if (pIn) o.push([vx[i], vy[i], pz]);
      if (pIn !== (qz > 8)) {
        const k = (8 - pz) / (qz - pz);
        o.push([vx[i] + (vx[ni] - vx[i]) * k, vy[i] + (vy[ni] - vy[i]) * k, 8]);
      }
    }
    if (o.length > 2) {
      const d = dSum / n;
      faces.push({ o, color, shade, d, g: group ?? d, l: layer, alpha: alpha * unitAlpha, burn });
    }
  }

  function box(cx: number, cy: number, a: number, l: number, w: number, z: number, h: number, color: string): void {
    const c = Math.cos(a);
    const n = Math.sin(a);
    const P = (i: number, j: number, k: number) => [
      cx + (c * i * l) / 2 - (n * j * w) / 2,
      cy + (n * i * l) / 2 + (c * j * w) / 2,
      z + k * h,
    ];
    const q: [number, number][] = [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ];
    q.forEach(([i, j], k) => {
      const [u, v] = q[(k + 1) % 4];
      poly([P(i, j, 0), P(u, v, 0), P(u, v, 1), P(i, j, 1)], color, [0.8, 0.65, 0.5, 0.65][k]);
    });
    poly(
      q.map(([i, j]) => P(i, j, 1)),
      color,
      1
    );
  }

  function solid(A: number[][], B: number[][], color: string): void {
    const all = [...A, ...B];
    const mid = (p: number[][]) => [0, 1, 2].map((j) => p.reduce((n, v) => n + v[j], 0) / p.length);
    const O = mid(all);
    const E = [cam.x, cam.y, camH];
    const face = (p: number[][]) => {
      const m = mid(p);
      const u = p[1].map((n, j) => n - p[0][j]);
      const v = p[2].map((n, j) => n - p[0][j]);
      let N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      if (N.reduce((n, x, j) => n + x * (m[j] - O[j]), 0) < 0) N = N.map((x) => -x);
      if (N.reduce((n, x, j) => n + x * (E[j] - m[j]), 0) <= 0) return;
      const len = Math.hypot(N[0], N[1], N[2]) || 1;
      poly(p, color, Math.min(1, 0.68 + (0.32 * N[2]) / len + (0.12 * N[0]) / len));
    };
    face(A);
    face(B);
    A.forEach((p, i) => {
      const k = (i + 1) % A.length;
      face([p, A[k], B[k], B[i]]);
    });
  }

  function makePose(t: Tank, M: TankModelDef, openOf: (node: string) => number) {
    const ca = Math.cos(t.a);
    const sa = Math.sin(t.a);
    const d = t.t - t.a;
    const cd = Math.cos(d);
    const sd = Math.sin(d);
    const ce = Math.cos(t.el);
    const se = Math.sin(t.el);
    const tp = M.piv.turret;
    const gp = M.piv.gun;
    const H = M.piv.hatches;
    return (node: string, x: number, y: number, z: number, w: number): [number, number, number] => {
      const k = w ? 1 : 0;
      if (node === 'gun') {
        const px = gp[0] * k;
        const py = gp[1] * k;
        const dx = x - px;
        const dy = y - py;
        x = px + dx * ce - dy * se - (w ? (t.rec || 0) * 0.3 : 0);
        y = py + dx * se + dy * ce;
      } else if (H[node]) {
        const h = H[node];
        const an = openOf(node) * h.angle;
        const c = Math.cos(an);
        const s = Math.sin(an);
        const px = h.at[0] * k;
        const py = h.at[1] * k;
        const dx = x - px;
        const dy = y - py;
        x = px + dx * c - dy * s;
        y = py + dx * s + dy * c;
      }
      if (node === 'turret' || node === 'gun' || ((node === 'cupola' || node === 'loader') && H[node]?.parent !== 'hull')) {
        const px = tp[0] * k;
        const pz = tp[2] * k;
        const dx = x - px;
        const dz = z - pz;
        x = px + dx * cd - dz * sd;
        z = pz + dx * sd + dz * cd;
      }
      const X = x * ca - z * sa;
      const Y = x * sa + z * ca;
      return w ? [t.x + X * SC, t.y + Y * SC, y * SC] : [X, Y, y];
    };
  }

  function figure(
    x: number,
    y: number,
    z0: number,
    ang: number,
    U: string,
    pose: string,
    k: number,
    K = 11.5,
    infantry = false,
    helmetColor = '#38362a',
    factionStyle: 'us' | 'german' | 'soviet' = 'us'
  ): void {
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);
    const P = ([f, h, s]: number[]) => [x + (ux * f - uy * s) * K, y + (uy * f + ux * s) * K, h * K + z0];
    const seg = (p: number[], q: number[], r0: number, color: string, r1 = r0) => {
      const A = P(p);
      const B = P(q);
      const d = B.map((v, i) => v - A[i]);
      const len = Math.hypot(d[0], d[1], d[2]) || 1;
      let u = Math.abs(d[2] / len) > 0.9 ? [1, 0, 0] : [-d[1], d[0], 0];
      const ul = Math.hypot(u[0], u[1], u[2]) || 1;
      u = u.map((v) => v / ul);
      const v = [
        d[1] * u[2] - d[2] * u[1],
        d[2] * u[0] - d[0] * u[2],
        d[0] * u[1] - d[1] * u[0],
      ].map((n) => n / len);
      const ringAt = (o: number[], r: number) =>
        [0, 1, 2, 3, 4, 5].map((i) =>
          o.map((n, j) => n + (u[j] * Math.cos(i * 1.047) + v[j] * Math.sin(i * 1.047)) * r * K)
        );
      solid(ringAt(A, r0), ringAt(B, r1), color);
    };

    const sit = pose === 'sit';
    const low = sit ? -0.45 : 0;
    const binoc = pose === 'binoc';
    const cheer = pose === 'cheer';
    const salute = pose === 'salute';
    const mourn = pose === 'mourn';

    const trousersCol =
      factionStyle === 'german'
        ? infantry
          ? '#4e564e'
          : '#23262a'
        : factionStyle === 'soviet'
          ? '#59543c'
          : '#6b6244';
    const bootCol = factionStyle === 'german' ? '#1b1b1d' : '#32261c';
    const beltCol = factionStyle === 'german' ? '#201e1c' : '#4a3d28';
    const strapCol = factionStyle === 'german' ? '#2b2926' : factionStyle === 'soviet' ? '#685032' : '#9c865b';

    for (const q of [-1, 1]) {
      const step = pose === 'run' ? Math.sin(k) * q : 0;
      if (!binoc) {
        const hip = [0, 0.82 + low, q * 0.09];
        const knee = sit ? [0.42, 0.45, q * 0.14] : [step * 0.27 + 0.05, 0.45, q * 0.1];
        const foot = sit
          ? [0.55, 0.08, q * 0.15]
          : [step * 0.5 - 0.02, 0.08 + Math.max(0, -step) * 0.14, q * 0.1];
        seg(hip, knee, 0.085, trousersCol);
        seg(knee, foot, 0.066, factionStyle === 'german' ? bootCol : trousersCol);
        seg([foot[0] - 0.06, foot[1] - 0.04, foot[2]], [foot[0] + 0.14, foot[1] - 0.04, foot[2]], 0.06, bootCol);
      }
      const shoulder = [0.07, 1.3 + low, q * 0.2];
      let elbow = [-step * 0.18 + 0.05, 1.05 + low, q * 0.25];
      let hand = [-step * 0.34 + 0.18, 1.0 + low, q * 0.2];
      if (pose === 'work') {
        const w = Math.sin(k) * 0.35;
        elbow = [0.28, 1.15 + w * 0.5, q * 0.2];
        hand = [0.45, 1.2 + w, q * 0.08];
      } else if (cheer) {
        const wave = Math.sin(k + q * 0.7) * 0.16;
        elbow = [0.1, 1.54 + wave * 0.5, q * 0.3];
        hand = [0.14, 1.82 + wave, q * 0.24];
      } else if (salute && q === 1) {
        elbow = [0.16, 1.34, 0.32];
        hand = [0.15, 1.56, 0.12];
      } else if (mourn) {
        elbow = [0.12, 1.05, q * 0.2];
        hand = [0.22, 0.94, q * 0.06];
      } else if (binoc) {
        elbow = [0.2, 1.05 + k * 0.12, q * 0.27];
        hand = [0.18 + k * 0.1, 1.0 + k * 0.52, q * 0.1];
      }
      seg(shoulder, elbow, 0.058, U);
      seg(elbow, hand, 0.047, U);
      seg(hand, [hand[0] + 0.07, hand[1], hand[2]], 0.04, '#d3a57f');
    }

    // Torso tunic & shoulder boards / collar insignia
    const headPitchFwd = mourn ? 0.08 : 0;
    seg([0, 0.8 + low, 0], [0.08, 1.36 + low, 0], 0.15, U, 0.185);
    // Collar tabs / piping (crimson for Panzer crew, khaki/gold for Soviet & US)
    const collarCol =
      factionStyle === 'german' && !infantry ? '#9f2a36' : factionStyle === 'soviet' ? '#9e382b' : '#9c865b';
    seg([0.09, 1.34 + low, -0.11], [0.09, 1.34 + low, 0.11], 0.036, collarCol);
    seg([0.08, 1.36 + low, 0], [0.09 + headPitchFwd * 0.4, 1.45 + low, 0], 0.055, '#d3a57f');
    seg([0.09 + headPitchFwd * 0.4, 1.43 + low, 0], [0.1 + headPitchFwd, 1.62 + low - headPitchFwd * 0.25, 0], 0.1, '#d3a57f');

    // Faction-authentic headgear: Soviet ribbed Shlemofon / German Stahlhelm or officer cap / US tanker or M1 helmet
    const hTop = 1.68 + low - headPitchFwd * 0.25;
    if (factionStyle === 'soviet' && !infantry) {
      // Dark ribbed padded Shlemofon tanker helmet
      seg([0.09 + headPitchFwd, 1.54 + low, 0], [0.1 + headPitchFwd, hTop + 0.02, 0], 0.125, '#252624', 0.078);
      seg([0.11 + headPitchFwd, 1.62 + low, -0.11], [0.11 + headPitchFwd, 1.62 + low, 0.11], 0.04, '#363834');
    } else if (factionStyle === 'german' && !infantry) {
      // Dark Panzer field cap / tanker headset
      seg([0.1 + headPitchFwd, 1.57 + low, 0], [0.1 + headPitchFwd, hTop, 0], 0.118, '#1e2024', 0.075);
      seg([0.14 + headPitchFwd, 1.59 + low, 0], [0.22 + headPitchFwd, 1.58 + low, 0], 0.035, '#191b1e');
    } else {
      seg([0.1 + headPitchFwd, 1.57 + low, 0], [0.1 + headPitchFwd, hTop, 0], 0.125, helmetColor, 0.068);
      if (factionStyle === 'soviet') {
        seg([0.2 + headPitchFwd, 1.6 + low, 0], [0.22 + headPitchFwd, 1.6 + low, 0], 0.022, '#c6362b');
      }
    }

    // Webbing / cross straps & belt
    seg([-0.02, 1.25 + low, -0.16], [0.12, 0.91 + low, -0.16], 0.033, strapCol);
    seg([-0.02, 1.25 + low, 0.16], [0.12, 0.91 + low, 0.16], 0.033, strapCol);
    seg([-0.02, 0.91 + low, -0.2], [0.02, 0.91 + low, 0.2], 0.046, beltCol);

    if (infantry) {
      for (const q of [-1, 1]) {
        seg([0.09, 1.06 + low, q * 0.17], [0.16, 1.06 + low, q * 0.2], 0.042, beltCol);
        seg([0.09, 0.95 + low, q * 0.17], [0.16, 0.95 + low, q * 0.2], 0.038, beltCol);
      }
      seg([0.32, 1.18 + low, -0.23], [0.32, 1.18 + low, 0.23], 0.035, '#29231b');
      seg([0.32, 1.18 + low, 0.23], [0.48, 1.18 + low, 0.23], 0.018, '#77705a');
      seg([0.32, 1.18 + low, -0.23], [0.18, 1.18 + low, -0.23], 0.04, '#493a28');
    }
    if (binoc) {
      for (const q of [-1, 1]) {
        seg([0.2 + k * 0.06, 1.0 + k * 0.53, q * 0.055], [0.34 + k * 0.1, 1.0 + k * 0.53, q * 0.055], 0.045, '#111');
      }
    }
    if (pose === 'work') {
      const w = Math.sin(k) * 0.35;
      seg([0.45, 1.2 + w, 0], [0.95, 1.25 + w * 2, 0], 0.025, '#7a5a35');
      seg([0.95, 1.17 + w * 2, 0], [0.95, 1.35 + w * 2, 0], 0.06, '#444');
    }
  }

  function drawAT(t: Tank): void {
    const P = (f: number, l: number) => [t.x + Math.cos(t.a) * f - Math.sin(t.a) * l, t.y + Math.sin(t.a) * f + Math.cos(t.a) * l];
    group = Math.hypot(t.x - cam.x, t.y - cam.y, 70);
    layer = 3;
    let p = P(0, 0);
    box(p[0], p[1], t.a, 24, 9, 6, 5, '#3b3a30');
    for (const s of [-1, 1]) {
      p = P(0, s * 14);
      box(p[0], p[1], t.a, 15, 3, 0, 15, '#222');
      p = P(-17, s * 9);
      box(p[0], p[1], t.a + s * 0.35, 28, 3, 2, 3, '#33322a');
    }
    layer = 3.5;
    p = [t.x + Math.cos(t.t) * 24, t.y + Math.sin(t.t) * 24];
    box(p[0], p[1], t.t, 50, 3.4, 15, 3.4, '#2e2e29');
    layer = 4;
    p = [t.x + Math.cos(t.t) * 9, t.y + Math.sin(t.t) * 9];
    box(p[0], p[1], t.t, 3, 28, 6, 19, t.c);
    group = null;
    layer = 0;
  }

  function tankModel(t: Tank, s: RenderState, unitMaxDist = 1720): void {
    const dCam = Math.hypot(t.x - cam.x, t.y - cam.y);
    unitAlpha =
      t === s.me
        ? 1
        : dCam > unitMaxDist * 0.78
          ? Math.max(0.08, 1 - (dCam - unitMaxDist * 0.78) / (unitMaxDist * 0.22))
          : 1;
    if (t.at) {
      drawAT(t);
      unitAlpha = 1;
      return;
    }
    const ti = getModelIdx(t, s.side);
    const M = MODELS[ti] || MODELS[0];
    const ta = t.t;
    const openOf = (node: string) =>
      t.dead ? 1 : Math.max(t.allHatchesOpen || 0, node === 'cupola' ? t.hatch || 0 : 0);
    const pose = makePose(t, M, openOf);
    const ca = Math.cos(t.a);
    const sa = Math.sin(t.a);
    const E = [cam.x, cam.y, camH];
    const left = (cam.x - t.x) * -sa + (cam.y - t.y) * ca;
    const fwd = (cam.x - t.x) * ca + (cam.y - t.y) * sa;
    const rel = Math.cos(ta - cam.a);
    const dist = Math.max(30, Math.hypot(t.x - cam.x, t.y - cam.y));
    const pxk = (fov / dist) * (fov / dist) * SC * SC;
    group = Math.hypot(t.x - cam.x, t.y - cam.y, 70);
    const inBaseRepairView =
      s.baseRepairPhase === 'exiting' || s.baseRepairPhase === 'repairing' || s.baseRepairPhase === 'reboarding';
    const hidePlayerTurret2D =
      t === s.me && !s.photoMode && !s.camp && !inBaseRepairView && !t.dead && Boolean(interior3d);
    for (const G of M.g) {
      if (hidePlayerTurret2D && (G.n === 'turret' || G.n === 'gun' || G.n === 'cupola' || G.n === 'loader')) {
        continue;
      }
      let ly: number;
      if (G.k === 'r') {
        if (G.s * left <= 0 && Math.abs(left) > 22) continue;
        ly = G.s * left > 0 ? 2 : 0;
      } else if (G.n === 'gun') ly = rel < -0.3 ? 6 : 3.5;
      else if (G.n === 'hatchL' || G.n === 'hatchR') ly = fwd > 0 ? 4.5 : 3.8;
      else if (G.n === 'cupola' || G.n === 'loader') ly = 5;
      else if (G.n === 'turret') ly = G.k === 'm' ? 5.5 : G.k === 'k' ? 4.2 : 4;
      else ly = G.k === 'm' ? 3.3 : G.k === 'k' ? 2.6 : 3;
      layer = ly;
      const col = G.c;
      const dark = G.k === 'r' ? 0.9 : 1;
      for (const p of G.P) {
        if (p[3] * pxk < 2.2) continue;
        const n = pose(G.n, p[0], p[1], p[2], 0);
        const nv = (p.length - 4) / 3;
        const a = pose(G.n, p[4], p[5], p[6], 1);
        const oi = 4 + 3 * (nv >> 1);
        const b = nv > 2 ? pose(G.n, p[oi], p[oi + 1], p[oi + 2], 1) : a;
        if (
          n[0] * (E[0] - (a[0] + b[0]) / 2) +
            n[1] * (E[1] - (a[1] + b[1]) / 2) +
            n[2] * (E[2] - (a[2] + b[2]) / 2) <=
          0
        ) {
          continue;
        }
        const pts: number[][] = [a];
        for (let i = 7; i < p.length; i += 3) pts.push(pose(G.n, p[i], p[i + 1], p[i + 2], 1));
        poly(pts, col, Math.max(0.42, Math.min(1, (0.62 + 0.3 * n[2] + 0.12 * n[0]) * dark)));
      }
    }

    if (dist < 1150) {
      const pBox = (node: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: string) => {
        const A = [
          [x0, y0, z0],
          [x1, y0, z0],
          [x1, y1, z0],
          [x0, y1, z0],
        ].map((v) => pose(node, v[0], v[1], v[2], 1));
        const B = [
          [x0, y0, z1],
          [x1, y0, z1],
          [x1, y1, z1],
          [x0, y1, z1],
        ].map((v) => pose(node, v[0], v[1], v[2], 1));
        solid(A, B, col);
      };
      const grpAccent =
        t.isAlly && t.groupId !== undefined && t.groupId >= 0 && GROUP_DEFS[t.groupId]
          ? GROUP_DEFS[t.groupId].color
          : t.isAlly
            ? '#d9a62e'
            : null;

      if (ti === 0) {
        layer = 3.35;
        // Bow .30 cal MG ball mount & barrel + front tow cable + rear stowage shelf
        pBox('hull', 1.98, 1.05, 0.34, 2.48, 1.15, 0.44, '#20231e');
        pBox('hull', 2.02, 0.86, -0.76, 2.18, 0.94, 0.76, '#3b3c33');
        pBox('hull', -2.86, 1.24, -0.72, -2.56, 1.48, 0.72, '#5a5038');
        for (const sideSign of [-1, 1]) {
          pBox('hull', -0.45, 1.24, sideSign * 1.3, 0.55, 1.56, sideSign * 1.35, '#4b532d');
          pBox('hull', 2.08, 0.72, sideSign * 0.74, 2.28, 0.94, sideSign * 0.88, '#262922');
          pBox('hull', -2.76, 0.76, sideSign * 0.34, -2.58, 0.94, sideSign * 0.54, '#362e26');
          pBox('hull', -1.8, 1.22, sideSign * 1.18, -0.6, 1.34, sideSign * 1.28, '#393d29');
          if (dist < 750 && sideSign * left > -15) {
            for (const bx of [-1.42, -0.08, 1.26]) {
              pBox('hull', bx - 0.34, 0.2, sideSign * 1.21, bx + 0.34, 0.58, sideSign * 1.31, '#3d4425');
              pBox('hull', bx - 0.14, 0.6, sideSign * 1.21, bx + 0.14, 0.78, sideSign * 1.29, '#2b2d24');
            }
          }
        }
        pBox('hull', -2.36, 1.56, -0.78, -1.62, 1.67, -0.14, '#24271e');
        pBox('hull', -2.36, 1.56, 0.14, -1.62, 1.67, 0.78, '#24271e');
        pBox('hull', -2.02, 1.66, -0.08, -1.52, 1.7, 0.08, '#ebe7d4');
        pBox('hull', -1.85, 1.66, -0.26, -1.69, 1.7, 0.26, '#ebe7d4');

        if (!hidePlayerTurret2D) {
          layer = 5.2;
          pBox('turret', -1.24, 1.98, -0.44, -0.98, 2.34, 0.44, '#5e553b');
          pBox('turret', -0.92, 2.42, -0.72, -0.82, 2.52, 0.72, '#3c4226');
          pBox('turret', -0.74, 2.68, 0.16, -0.52, 2.92, 0.28, '#272924');
          if (grpAccent) pBox('turret', -1.03, 2.18, -0.62, -0.96, 2.32, 0.62, grpAccent);
          layer = rel < -0.3 ? 6.1 : 3.6;
          pBox('gun', 1.12, 2.02, -0.42, 1.34, 2.34, 0.42, '#434928');
          pBox('gun', 3.0, 2.1, -0.11, 3.16, 2.26, 0.11, '#383d22');
        }
      } else if (ti === 2) {
        layer = 3.35;
        pBox('hull', 1.85, 0.92, -0.76, 2.14, 1.14, 0.76, '#3a3b30');
        pBox('hull', -2.38, 1.3, -0.72, -1.35, 1.42, -0.1, '#22261c');
        pBox('hull', -2.38, 1.3, 0.1, -1.35, 1.42, 0.72, '#22261c');
        pBox('hull', -1.96, 1.4, -0.07, -1.48, 1.44, 0.07, '#ebe7d4');
        pBox('hull', -1.78, 1.4, -0.24, -1.64, 1.44, 0.24, '#ebe7d4');
        // Rear gun travel lock & tow cable across engine deck
        pBox('hull', -2.62, 1.12, -0.58, -2.44, 1.32, 0.58, '#4a4a3a');
        for (const sideSign of [-1, 1]) {
          pBox('hull', 2.12, 0.98, sideSign * 0.98, 2.36, 1.11, sideSign * 1.14, '#e5dec2');
          pBox('hull', 2.14, 0.68, sideSign * 0.62, 2.34, 0.86, sideSign * 0.76, '#232620');
          pBox('hull', -0.4, 1.16, sideSign * 1.24, 0.65, 1.34, sideSign * 1.34, '#444b24');
          pBox('hull', -1.65, 1.14, sideSign * 1.2, -0.55, 1.3, sideSign * 1.3, '#5c5339');
          if (dist < 750 && sideSign * left > -15) {
            for (const bx of [-1.5, -0.75, 0.0, 0.75, 1.5]) {
              pBox('hull', bx - 0.18, 0.18, sideSign * 1.14, bx + 0.18, 0.48, sideSign * 1.23, '#3b4222');
            }
          }
        }
        if (!hidePlayerTurret2D) {
          layer = 5.2;
          // Bustle stowage roll + tarp straps + whip antenna base
          pBox('turret', -1.58, 1.72, -0.48, -1.34, 2.04, 0.48, '#5a5238');
          pBox('turret', -1.48, 2.02, -0.44, -1.26, 2.16, 0.44, '#6d6245');
          pBox('turret', -1.16, 1.98, -0.56, -1.06, 2.95, -0.5, '#2b2d27');
          if (grpAccent) pBox('turret', -1.44, 1.88, -0.58, -1.34, 2.04, 0.58, grpAccent);
          // Articulated roof M2 Browning .50 cal seated directly on rear-right turret rail pintle
          // Note: pose() already returns local elevation above ground (y * SC), and box() adds ground() internally.
          const pintleW = pose('turret', -0.52, 2.04, 0.48, 1);
          const m2A = t.m2Yaw ?? t.t;
          const m2E = t.m2El ?? 0;
          const m2Rec = (t.m2Rec ?? 0) * 1.3;
          const m2Z = pintleW[2];
          // Steel pintle post + cradle attached directly to trolley rail
          box(pintleW[0], pintleW[1], m2A, 1.8, 1.8, m2Z - 1.2, 3.6, '#232621');
          box(pintleW[0], pintleW[1], m2A, 2.8, 2.6, m2Z + 2.0, 1.3, '#2d3129');
          // Side .50 cal steel ammo box mounted on left of cradle
          box(
            pintleW[0] - Math.sin(m2A) * 2.1,
            pintleW[1] + Math.cos(m2A) * 2.1,
            m2A,
            3.2,
            1.7,
            m2Z + 1.8,
            2.2,
            '#3b4428'
          );
          // Heavy M2 receiver + spade grips
          box(
            pintleW[0] + Math.cos(m2A) * (1.2 - m2Rec),
            pintleW[1] + Math.sin(m2A) * (1.2 - m2Rec),
            m2A,
            6.8,
            1.9,
            m2Z + 2.4,
            1.8,
            '#1d1f1b'
          );
          box(
            pintleW[0] - Math.cos(m2A) * (2.6 + m2Rec),
            pintleW[1] - Math.sin(m2A) * (2.6 + m2Rec),
            m2A,
            1.4,
            2.4,
            m2Z + 2.3,
            1.6,
            '#3a342a'
          );
          // Perforated barrel jacket + heavy .50 barrel
          box(
            pintleW[0] + Math.cos(m2A) * (5.8 - m2Rec),
            pintleW[1] + Math.sin(m2A) * (5.8 - m2Rec),
            m2A,
            3.2,
            1.2,
            m2Z + 2.75 + Math.sin(m2E) * 1.4,
            1.15,
            '#2c2f29'
          );
          box(
            pintleW[0] + Math.cos(m2A) * (10.4 - m2Rec),
            pintleW[1] + Math.sin(m2A) * (10.4 - m2Rec),
            m2A,
            7.8,
            0.78,
            m2Z + 2.9 + Math.sin(m2E) * 3.2,
            0.78,
            '#232622'
          );
          layer = rel < -0.3 ? 6.1 : 3.6;
          pBox('gun', 0.92, 1.8, -0.38, 1.16, 2.12, 0.38, '#404824');
          pBox('gun', 3.64, 1.88, -0.14, 3.74, 2.06, 0.14, '#242622');
          pBox('gun', 3.8, 1.88, -0.15, 3.88, 2.06, 0.15, '#191b18');
          pBox('gun', 3.93, 1.88, -0.15, 4.02, 2.06, 0.15, '#242622');
        }
      } else if (ti === 3) {
        layer = 3.35;
        // Bolted nose armor, spare track rack, spare roadwheels on rear deck & Notek light
        pBox('hull', 1.82, 0.88, -0.78, 2.08, 1.1, 0.78, '#2d2b26');
        pBox('hull', 1.98, 1.06, -0.68, 2.16, 1.24, 0.68, '#7a6a3d');
        pBox('hull', 2.04, 1.18, -0.96, 2.22, 1.32, -0.78, '#36342c');
        pBox('hull', -2.62, 1.36, -0.7, -1.4, 1.46, -0.12, '#343026');
        pBox('hull', -2.62, 1.36, 0.12, -1.4, 1.46, 0.7, '#343026');
        pBox('hull', -2.45, 1.46, -0.64, -1.85, 1.68, -0.2, '#2d2c26');
        pBox('hull', -2.45, 1.46, 0.2, -1.85, 1.68, 0.64, '#2d2c26');
        pBox('hull', -2.72, 0.72, -0.55, -2.54, 0.96, 0.55, '#4c3828');
        pBox('hull', 1.44, 1.47, -0.68, 1.52, 1.57, -0.35, '#181a1c');
        pBox('hull', 0.48, 1.74, -0.44, 0.92, 1.88, -0.14, '#8d7a47');
        for (const sideSign of [-1, 1]) {
          pBox('hull', -1.88, 0.52, sideSign * 1.31, -1.04, 1.03, sideSign * 1.36, '#6e4530');
          pBox('hull', -1.0, 0.52, sideSign * 1.31, -0.12, 1.03, sideSign * 1.36, '#96824b');
          pBox('hull', -0.08, 0.52, sideSign * 1.31, 0.8, 1.03, sideSign * 1.36, '#6e4530');
          pBox('hull', 0.84, 0.52, sideSign * 1.31, 1.68, 1.03, sideSign * 1.36, '#96824b');
          if (dist < 750 && sideSign * left > -15) {
            for (const bx of [-1.6, -0.55, 0.5, 1.5]) {
              pBox('hull', bx - 0.15, 0.18, sideSign * 1.16, bx + 0.15, 0.44, sideSign * 1.24, '#564e34');
            }
          }
        }
        if (grpAccent) pBox('hull', -1.16, 1.56, -0.68, -1.04, 1.72, 0.68, grpAccent);
        if (!hidePlayerTurret2D) {
          layer = 5.2;
          pBox('cupola', -0.72, 2.02, -0.5, -0.34, 2.12, -0.18, '#8a7746');
          pBox('hull', -0.12, 1.76, 0.25, -0.02, 2.03, 0.59, '#7a693d');
          pBox('hull', 0.0, 1.88, 0.36, 0.72, 1.98, 0.48, '#1d1f1d');
          layer = rel < -0.3 ? 6.1 : 3.6;
          pBox('gun', 1.22, 1.36, -0.04, 1.58, 1.64, 0.32, '#8f7b48');
          pBox('gun', 4.0, 1.39, 0.02, 4.1, 1.61, 0.26, '#222421');
          pBox('gun', 4.15, 1.39, 0.02, 4.24, 1.61, 0.26, '#171917');
          pBox('gun', 4.3, 1.39, 0.02, 4.38, 1.61, 0.26, '#222421');
        }
      } else {
        layer = 3.35;
        // Panzer IV Ausf. H: bow MG 34 barrel, front spare tracks, Notek light, rear muffler & side brackets
        pBox('hull', 2.26, 0.9, -0.82, 2.46, 1.12, 0.82, '#2d2b26');
        pBox('hull', 2.12, 1.34, 0.32, 2.66, 1.44, 0.42, '#20221e');
        pBox('hull', -2.96, 0.88, -0.58, -2.74, 1.14, 0.58, '#4e3929');
        pBox('hull', -2.84, 1.22, -0.82, -2.66, 1.38, 0.82, '#3a342a');
        pBox('hull', -2.28, 1.66, -0.74, -1.52, 1.76, -0.16, '#383428');
        pBox('hull', -2.28, 1.66, 0.16, -1.52, 1.76, 0.74, '#383428');
        for (const sideSign of [-1, 1]) {
          pBox('hull', 2.24, 1.26, sideSign * 0.82, 2.4, 1.42, sideSign * 0.98, '#36342d');
          pBox('hull', -2.1, 0.88, sideSign * 1.56, -0.85, 1.38, sideSign * 1.6, '#6e442f');
          pBox('hull', 0.2, 0.92, sideSign * 1.56, 1.45, 1.38, sideSign * 1.6, '#5a633b');
          pBox('hull', -1.5, 1.38, sideSign * 1.32, 1.1, 1.46, sideSign * 1.58, '#464134');
          if (dist < 750 && sideSign * left > -15) {
            for (const bx of [-1.65, -0.55, 0.55, 1.55]) {
              pBox('hull', bx - 0.15, 0.18, sideSign * 1.24, bx + 0.15, 0.44, sideSign * 1.31, '#585036');
            }
          }
        }

        if (!hidePlayerTurret2D) {
          layer = 5.2;
          pBox('turret', -1.38, 1.92, -0.48, -0.92, 2.32, 0.48, '#8a7644');
          pBox('turret', -1.42, 2.02, -0.34, -1.36, 2.24, -0.24, '#3a362b');
          pBox('turret', -1.42, 2.02, 0.24, -1.36, 2.24, 0.34, '#3a362b');
          for (const sideSign of [-1, 1]) {
            pBox('turret', 0.52, 2.02, sideSign * 0.9, 0.72, 2.22, sideSign * 1.02, '#3a3932');
          }
          pBox('cupola', -0.76, 2.66, -0.32, -0.22, 2.78, 0.32, '#736339');
          if (grpAccent) pBox('turret', -1.39, 2.1, -0.49, -1.28, 2.24, 0.49, grpAccent);
          layer = rel < -0.3 ? 6.1 : 3.6;
          pBox('gun', 4.76, 1.98, -0.17, 5.14, 2.22, 0.17, '#424038');
          pBox('gun', 4.86, 2.02, -0.18, 4.96, 2.18, 0.18, '#141414');
        }
      }
    }

    if (t === s.me && !t.dead) {
      layer = 3.4;
      const P = (x: number, y: number, z: number) => pose('hull', x, y, z, 1);
      if (s.deco.logs) {
        for (const z of [-0.55, 0, 0.55]) {
          const p = P(-1.35, 1.5, z);
          box(p[0], p[1], t.a, 15, 3.4, p[2], 3.6, '#5a4328');
        }
      }
      if (s.deco.tracks) {
        for (let i = 0; i < 5; i++) {
          const p = P(1.55 + i * 0.1, 1.52 + i * 0.09, 0);
          box(p[0], p[1], t.a, 2, 11, p[2], 2, '#4a473e');
        }
      }
      if (s.deco.wheels) {
        const p = P(-2.3, 1.2, -0.8);
        box(p[0], p[1], t.a, 6, 6, p[2], 3, '#2b2a25');
      }
    }
    if (t.riders && t.riders > 0 && !t.dead) {
      layer = 6.4;
      for (const z of [-0.5, 0.5]) {
        const p = pose('hull', -1.5, 1.5, z, 1);
        figure(p[0], p[1], p[2], t.a, getFaction(ti) === 0 ? '#8a7a50' : '#5f6657', 'sit', 0);
      }
    }
    const rise01 = t !== s.me && !t.dead ? t.hatch || 0 : 0;
    if (rise01 > 0) {
      layer = 6.5;
      const cp = CUP[ti] || CUP[0];
      const at = pose('cupola', cp.x, cp.top, cp.y, 1);
      const base = cp.top * SC;
      const fStyle = isSovietVehicle(ti) ? 'soviet' : getFaction(ti) === 1 ? 'german' : 'us';
      const uCol = fStyle === 'soviet' ? '#706745' : fStyle === 'german' ? '#24272c' : '#7b6d47';
      const hCol = fStyle === 'soviet' ? '#252624' : fStyle === 'german' ? '#1e2024' : '#4a5534';
      figure(
        at[0],
        at[1],
        base - 16 + 8.5 * Math.min(1, rise01 * 1.6),
        ta,
        uCol,
        'binoc',
        Math.max(0, rise01 * 2 - 1),
        11.2,
        false,
        hCol,
        fStyle
      );
    }
    if (t.stun > 0 && t !== s.me && !t.dead) {
      layer = 7;
      const q = t.stun * 0.3;
      const S3 = (k: number) => [t.x + Math.cos(q + k) * 8, t.y + Math.sin(q + k) * 8, 56];
      poly([S3(0), S3(2.1), S3(4.2)], '#ffe27a', 1);
    }
    group = null;
    layer = 0;
    unitAlpha = 1;
  }

  function wreckFx(w: Wreck, s: RenderState, unitMaxDist = 1720): void {
    const t = w.t;
    const dCam = Math.hypot(t.x - cam.x, t.y - cam.y);
    unitAlpha =
      t === s.me
        ? 1
        : dCam > unitMaxDist * 0.78
          ? Math.max(0.08, 1 - (dCam - unitMaxDist * 0.78) / (unitMaxDist * 0.22))
          : 1;
    const now = w.age;
    const S = 1.35;
    const W = (x: number, y: number, z: number) => [
      t.x + (Math.cos(t.a) * x - Math.sin(t.a) * y) * S,
      t.y + (Math.sin(t.a) * x + Math.cos(t.a) * y) * S,
      z * S,
    ];
    group = Math.hypot(t.x - cam.x, t.y - cam.y, 70) - 0.1;
    layer = 8;
    burn = Math.min(0.6, now / 60);
    const MW = MODELS[getModelIdx(t, s.side)] || MODELS[0];
    const posW = makePose(t, MW, () => 1);
    if (!t.at) {
      for (const [nd, x, y, z, hx, hz0] of MW.holes) {
        poly(
          [
            [x - hx, y, z - hz0],
            [x + hx, y, z - hz0],
            [x + hx, y, z + hz0],
            [x - hx, y, z + hz0],
          ].map((v) => posW(nd, v[0], v[1] + 0.01, v[2], 1)),
          '#0b0b0a',
          1
        );
      }
    }
    burn = 0;
    const puff = (x: number, y: number, z: number, r: number, c: string, al: number) => {
      const rx = -Math.sin(cam.a) * r;
      const ry = Math.cos(cam.a) * r;
      const p = W(x, y, z);
      poly(
        [
          [p[0] - rx, p[1] - ry, p[2]],
          [p[0], p[1], p[2] - r],
          [p[0] + rx, p[1] + ry, p[2]],
          [p[0], p[1], p[2] + r * 1.7],
        ],
        c,
        1,
        al
      );
    };
    const grow = Math.min(1, now / 40);
    layer = 9;
    for (let i = 0; i < 9; i++) {
      const k = ((now + i * 17) % 150) / 150;
      puff(
        -8 + Math.sin(i * 5) * 5 + k * 14,
        Math.cos(i * 3) * 5,
        24 + k * 70,
        (4 + k * 11) * grow,
        '#2b2a28',
        0.6 * (1 - k)
      );
    }
    layer = 10;
    for (let i = 0; i < 12; i++) {
      const k = ((now * 1.7 + i * 11) % 40) / 40;
      puff(
        -9 + Math.sin(i * 7) * 9,
        Math.cos(i * 4) * 8,
        17 + k * 20,
        (5.5 * (1 - k) + 1) * grow,
        ['#ff5a14', '#ff9a1f', '#ffd84a'][i % 3],
        0.9 * (1 - k * 0.7)
      );
    }
    if (now < 18) puff(0, 0, 18, 8 + now * 1.6, '#ffe9a0', 1 - now / 18);
    group = null;
    layer = 0;
    unitAlpha = 1;
  }

  function crewModel(c: WreckCrew): void {
    if (!c.run || c.run > 290) return;
    const al = c.run < 165 ? 1 : Math.max(0, 1 - (c.run - 165) / 125);
    let drawX = c.x;
    let drawY = c.y;
    let up = 0;
    let pose = 'run';
    if (c.exitX !== undefined && c.exitY !== undefined && c.exitZ !== undefined && c.vaultX !== undefined && c.vaultY !== undefined) {
      if (c.run < 22) {
        const k = c.run / 22;
        drawX = c.exitX;
        drawY = c.exitY;
        up = Math.max(2, c.exitZ - 14 + k * 15);
        pose = 'stand';
      } else if (c.run < 44) {
        const k = (c.run - 22) / 22;
        drawX = c.exitX + (c.vaultX - c.exitX) * k;
        drawY = c.exitY + (c.vaultY - c.exitY) * k;
        up = c.exitZ * (1 - k) + Math.sin(k * Math.PI) * 7.5;
        pose = 'run';
      } else {
        drawX = c.x;
        drawY = c.y;
        up = 0;
        pose = 'run';
      }
    } else {
      up = c.run < 30 ? 22 * (1 - c.run / 30) : 0;
      pose = c.run < 30 ? 'stand' : 'run';
    }
    group = Math.hypot(drawX - cam.x, drawY - cam.y, 70) - (c.run < 44 ? 34 : 0);
    layer = 11;
    const first = faces.length;
    figure(drawX, drawY, up, c.a, c.uniform, pose, c.run * 0.34);
    for (let i = first; i < faces.length; i++) faces[i].alpha = al;
    group = null;
    layer = 0;
  }

  function drawBaseEquipment(
    cx: number,
    cy: number,
    exitAngle: number,
    german: boolean,
    animT: number,
    isSovietBase = false
  ): void {
    const fwdX = Math.cos(exitAngle);
    const fwdY = Math.sin(exitAngle);
    const rgtX = -fwdY;
    const rgtY = fwdX;
    const loc = (f: number, r: number): [number, number] => [cx + fwdX * f + rgtX * r, cy + fwdY * f + rgtY * r];

    // Base flagpole flying authentic US / USSR / Axis pennant
    const [fx, fy] = loc(48, 92);
    box(fx, fy, exitAngle, 1.8, 1.8, 0, 56, '#4a4e49');
    const wave = Math.sin(animT * 0.09) * 0.18;
    const flagCol = german ? '#991b1b' : isSovietBase ? '#b91c1c' : '#1e3a8a';
    box(fx + Math.cos(exitAngle + wave) * 11, fy + Math.sin(exitAngle + wave) * 11, exitAngle + wave, 22, 1.4, 44, 11, flagCol);
    if (isSovietBase && !german) {
      // Gold star & emblem accent on USSR flag
      box(fx + Math.cos(exitAngle + wave) * 6, fy + Math.sin(exitAngle + wave) * 6, exitAngle + wave, 4.5, 1.8, 50.5, 3.6, '#facc15');
    } else if (!german) {
      box(fx + Math.cos(exitAngle + wave) * 14, fy + Math.sin(exitAngle + wave) * 14, exitAngle + wave, 12, 1.6, 44, 5.5, '#b91c1c');
    } else {
      box(fx + Math.cos(exitAngle + wave) * 11, fy + Math.sin(exitAngle + wave) * 11, exitAngle + wave, 6, 1.8, 46.5, 6, '#f8fafc');
    }

    // 1. Heavy A-Frame Mechanical Gantry Crane lifting a tank engine block
    const [gx, gy] = loc(-120, -195);
    const ga = exitAngle + 0.28;
    const gCos = Math.cos(ga);
    const gSin = Math.sin(ga);
    for (const sideS of [-24, 24]) {
      for (const legF of [-11, 11]) {
        const lx = gx + gCos * legF - gSin * sideS;
        const ly = gy + gSin * legF + gCos * sideS;
        box(lx, ly, ga, 2.6, 2.6, 0, 42, '#4a4e49');
      }
      const bx = gx - gSin * sideS;
      const by = gy + gCos * sideS;
      box(bx, by, ga, 26, 3.2, 0, 2.8, '#363a35');
      box(bx, by, ga, 18, 2.2, 22, 2.2, '#4d524b');
    }
    // Overhead steel I-beam & pulley hoist trolley
    box(gx, gy, ga, 5.2, 54, 41, 4.6, '#5c6055');
    box(gx, gy, ga, 7.6, 7.6, 36.5, 4.8, '#b8862e');
    // Hoist chains + suspended V12/radial tank engine block gently swaying
    const sway = Math.sin(animT * 0.035) * 1.4;
    const ex = gx + gCos * sway;
    const ey = gy + gSin * sway;
    for (const cOff of [-3.2, 3.2]) {
      box(ex - gSin * cOff, ey + gCos * cOff, ga, 0.85, 0.85, 19, 18, '#262825');
    }
    // Engine block, twin cylinder heads, exhaust manifolds & radiator fan
    box(ex, ey, ga, 14, 11, 11.5, 8.2, '#2d312d');
    box(ex, ey, ga, 12.5, 13.5, 15.2, 3.8, '#4a4f49');
    box(ex + gCos * 7.2, ey + gSin * 7.2, ga, 2.2, 7.5, 12.5, 6.4, '#6e4e34');
    // Wooden pallet & mechanics' tool workbench + spare oil drums beneath gantry
    box(gx, gy, ga, 20, 16, 0, 2.4, '#7a5c3c');
    const [wbx, wby] = loc(-162, -166);
    box(wbx, wby, ga, 22, 9, 0, 9.5, '#6d5438');
    box(wbx, wby, ga, 10, 5, 9.5, 3.2, '#8b3228');
    for (const dOff of [-18, -9, 0]) {
      const [dx, dy] = loc(-145 + dOff, -236);
      box(dx, dy, 0, 6.2, 6.2, 0, 10.5, german ? '#4a534c' : '#4a5634');
    }

    // 2. Field Medical Tent with crisp white placard and bold Red Cross
    const [mx, my] = loc(-185, 155);
    const ma = exitAngle - 0.35;
    box(mx, my, ma, 44, 58, 0, 14, german ? '#6c7161' : '#5e6b46');
    box(mx, my, ma, 30, 60, 14, 9, german ? '#52574a' : '#495436');
    box(mx, my, ma, 18, 18, 22.8, 0.8, '#f0efe6');
    box(mx, my, ma, 13, 4.2, 23.4, 0.9, '#c62828');
    box(mx, my, ma, 4.2, 13, 23.4, 0.9, '#c62828');
    const [stx, sty] = loc(-148, 132);
    box(stx, sty, ma, 15, 6.5, 0, 4.2, '#b9ad8c');
    box(stx + Math.cos(ma) * 14, sty + Math.sin(ma) * 14, ma, 8, 7, 0, 6.5, '#e8e4d4');

    // 3. Munitions Tent with stacked wooden shell crates, brass rounds & blast wall
    const [ax, ay] = loc(85, -225);
    const aa = exitAngle + 0.15;
    box(ax, ay, aa, 42, 52, 0, 13, german ? '#5b6052' : '#515d3a');
    box(ax, ay, aa, 28, 54, 13, 8, german ? '#43473d' : '#3d472b');
    for (let k = 0; k < 4; k++) {
      const [cx0, cy0] = loc(64 + k * 14, -186);
      box(cx0, cy0, aa, 11, 8, 0, 6.5, '#7c623d');
      box(cx0, cy0, aa + 0.15, 9, 6.5, 6.5, 4.5, '#665232');
      box(cx0 + Math.cos(aa) * 2, cy0 + Math.sin(aa) * 2, aa, 8, 2.2, 11, 2.1, '#d4af37');
    }
    const [sbx, sby] = loc(118, -206);
    box(sbx, sby, aa + Math.PI / 2, 34, 6.5, 0, 9.5, '#a19375');

    // 4. Fortified Sandbagged Machine-Gun Bunkers defending forward camp flanks
    for (const flankSign of [-1, 1]) {
      const [bx, by] = loc(235, flankSign * 142);
      const ba = exitAngle + flankSign * 0.26;
      box(bx, by, ba + Math.PI / 2, 26, 7, 0, 9, '#9f9072');
      box(bx - Math.cos(ba) * 11, by - Math.sin(ba) * 11, ba, 14, 24, 0, 13, '#544530');
      box(bx - Math.cos(ba) * 9, by - Math.sin(ba) * 9, ba, 19, 28, 13, 3.2, '#433827');
      box(bx + Math.cos(ba) * 8, by + Math.sin(ba) * 8, ba, 13, 1.4, 8.6, 1.4, '#1f221e');
      box(bx + Math.cos(ba) * 2, by + Math.sin(ba) * 2, ba, 4.2, 2.2, 8.2, 2.2, '#2d3129');
    }
  }

  function drawBivouacCamp(s: RenderState): void {
    const fStyle = isSovietVehicle(s.side) ? 'soviet' : getFaction(s.side) === 1 ? 'german' : 'us';
    const U = fStyle === 'soviet' ? '#706745' : fStyle === 'german' ? '#24272c' : '#7b6d47';
    const H = fStyle === 'soviet' ? '#252624' : fStyle === 'german' ? '#1e2024' : '#455232';
    const ca = Math.cos(s.me.a);
    const sa = Math.sin(s.me.a);
    const at = (f: number, l: number): [number, number] => [s.me.x + ca * f - sa * l, s.me.y + sa * f + ca * l];
    const tick = (s.bivouacTick || 0) * 0.16;

    // Campfire stone ring + crossed logs + animated crackling flame right beside tank
    const [fx, fy] = at(32, -52);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      box(fx + Math.cos(a) * 6.5, fy + Math.sin(a) * 6.5, a, 3.2, 2.4, 0, 2.1, '#5d5852');
    }
    box(fx, fy, s.me.a + 0.4, 11, 2.2, 0.4, 2.0, '#4f351e');
    box(fx, fy, s.me.a - 0.5, 11, 2.2, 0.8, 2.0, '#442b17');
    const fH = 5.5 + Math.sin(tick * 2.4) * 1.8;
    box(fx, fy, tick * 0.3, 4.2, 4.2, 1.5, fH, '#ff6d1f');
    box(fx + Math.sin(tick * 3.1) * 0.8, fy + Math.cos(tick * 2.7) * 0.8, -tick * 0.5, 2.4, 2.4, 3.2, fH * 0.85, '#ffd447');

    // Field bivouac canvas tent & fuel jerrycans + ammo crate
    const [tx, ty] = at(-12, -84);
    box(tx, ty, s.me.a + 0.25, 28, 24, 0, 11, fStyle === 'german' ? '#636857' : '#53613c');
    box(tx, ty, s.me.a + 0.25, 16, 26, 11, 6.5, fStyle === 'german' ? '#4a4f42' : '#3d482c');
    const [cx0, cy0] = at(14, -74);
    box(cx0, cy0, s.me.a - 0.1, 10, 7, 0, 5.5, '#7c623d');
    const [jx, jy] = at(22, -32);
    box(jx, jy, s.me.a + 0.5, 3.5, 5.5, 0, 6.2, '#4b5634');

    // Crew & platoonmates gathered sitting & warming hands around the campfire
    const spots: [number, number, number, string, number][] = [
      [18, -42, -0.7, 'sit', tick],
      [44, -40, -2.3, 'sit', tick + 1.2],
      [44, -64, 2.2, 'sit', tick + 2.4],
      [20, -64, 0.75, 'work', tick + 0.5],
      [32, -34, -1.57, 'stand', tick + 1.9],
    ];
    for (const [f, l, face, pose, k] of spots) {
      const [px, py] = at(f, l);
      group = Math.hypot(px - cam.x, py - cam.y, 70);
      layer = 11;
      figure(px, py, 0, s.me.a + face, U, pose, k, 9.8, false, H, fStyle);
      group = null;
      layer = 0;
    }
  }

  function drawBaseRepairCrew(s: RenderState): void {
    const fStyle = isSovietVehicle(s.side) ? 'soviet' : getFaction(s.side) === 1 ? 'german' : 'us';
    const U = fStyle === 'soviet' ? '#706745' : fStyle === 'german' ? '#24272c' : '#7b6d47';
    const H = fStyle === 'soviet' ? '#252624' : fStyle === 'german' ? '#1e2024' : '#455232';
    const at = (f: number, l: number): [number, number] => [
      s.me.x + Math.cos(s.me.a) * f - Math.sin(s.me.a) * l,
      s.me.y + Math.sin(s.me.a) * f + Math.cos(s.me.a) * l,
    ];
    const tAnim = s.baseRepairTick * 0.22;
    const crewSpots: [number, number, number, string, number][] = [
      [14, -30, 1.57, 'work', tAnim],
      [-22, -28, 1.25, 'work', tAnim + 1.8],
      [-34, 8, 0.15, 'work', tAnim + 3.4],
      [28, 22, -2.35, s.baseRepairPhase === 'reboarding' ? 'run' : 'work', tAnim + 0.9],
    ];
    for (const [f, l, face, pose, k] of crewSpots) {
      const [x, y] = at(f, l);
      group = Math.hypot(x - cam.x, y - cam.y, 70);
      layer = 11;
      figure(x, y, 0, s.me.a + face, U, pose, k, 9.8, false, H, fStyle);
      group = null;
      layer = 0;
    }
    const [tx, ty] = at(-4, -44);
    box(tx, ty, s.me.a, 8, 5, 0, 4.2, '#7d2f24');
    const [rx, ry] = at(-28, -42);
    box(rx, ry, s.me.a + 0.4, 12, 7, 0, 3.2, '#4a483e');
  }

  function drawPostBattleCeremony(s: RenderState): void {
    const summary = s.postBattleSummary;
    if (!summary) return;
    const fStyle = isSovietVehicle(s.side) ? 'soviet' : getFaction(s.side) === 1 ? 'german' : 'us';
    const U = fStyle === 'soviet' ? '#706745' : fStyle === 'german' ? '#24272c' : '#7b6d47';
    const H = fStyle === 'soviet' ? '#252624' : fStyle === 'german' ? '#1e2024' : '#455232';
    const at = (f: number, l: number): [number, number] => [
      s.me.x + Math.cos(s.me.a) * f - Math.sin(s.me.a) * l,
      s.me.y + Math.sin(s.me.a) * f + Math.cos(s.me.a) * l,
    ];
    const hasFallen = summary.fallenThisBattle.length > 0;
    const victoryCheer = summary.outcome === 'victory' && !hasFallen;
    const poseA = victoryCheer ? 'cheer' : hasFallen ? 'salute' : 'stand';
    const poseB = victoryCheer ? 'cheer' : hasFallen ? 'mourn' : 'salute';
    const tAnim = (summary.ceremonyTick || 0) * 0.14;
    const spots: [number, number, number, string, number, number][] = [
      [38, -26, -0.5, poseA, tAnim, 0],
      [42, -8, -0.1, poseB, tAnim + 1.1, 0],
      [40, 12, 0.25, poseA, tAnim + 2.2, 0],
      [34, 28, 0.6, poseB, tAnim + 0.6, 0],
    ];
    if (!s.me.dead) {
      spots.push([8, 0, 0, victoryCheer ? 'cheer' : 'salute', tAnim + 1.7, 21]);
    }
    for (const [f, l, face, pose, k, z] of spots) {
      const [x, y] = at(f, l);
      group = Math.hypot(x - cam.x, y - cam.y, 70) - (z ? 35 : 0);
      layer = 11;
      figure(x, y, z, s.me.a + face, U, pose, k, 10.2, false, H, fStyle);
      group = null;
      layer = 0;
    }
  }

  function campScene(s: RenderState): void {
    if (!s.camp) return;
    const U = getFaction(s.side) === 0 ? '#8a7a50' : '#5f6657';
    const at = (f: number, l: number): [number, number] => [
      s.me.x + Math.cos(s.me.a) * f - Math.sin(s.me.a) * l,
      s.me.y + Math.sin(s.me.a) * f + Math.cos(s.me.a) * l,
    ];
    const person = (f: number, l: number, face: number, pose: string, k: number, z = 0) => {
      const [x, y] = at(f, l);
      group = Math.hypot(x - cam.x, y - cam.y, 70) - (z ? 45 : 0);
      layer = 11;
      figure(x, y, z, s.me.a + face, U, pose, k);
      group = null;
      layer = 0;
    };
    const busy = !!s.camp.job;
    person(18, 62, -2.2, 'sit', 0);
    person(-30, 70, -1.2, 'sit', 0);
    if (busy) {
      person(12, 44, -1.57, 'work', s.camp.t * 0.2);
      person(-16, 44, -1.57, 'work', s.camp.t * 0.2 + 2);
    } else {
      person(55, 48, -2.4, 'work', s.camp.t * 0.07);
      person(-55, 40, 0.5, 'stand', 0);
    }
    person(-14, -48, 1.57, 'work', s.camp.t * 0.11);
    for (const [f, l, w, d, h, col] of [
      [38, 80, 22, 16, 11, '#7b6a45'],
      [-5, 92, 34, 24, 2, '#a1835a'],
      [-48, 88, 14, 14, 18, '#5b6335'],
      [62, 74, 12, 20, 8, '#66624a'],
    ] as [number, number, number, number, number, string][]) {
      const [x, y] = at(f, l);
      box(x, y, s.me.a, w, d, 0, h, col);
    }
    for (let i = 0; i < 8; i++) {
      const [x, y] = at(-40 + i * 7, 72 + (i % 3) * 6);
      box(x, y, s.me.a + i, 9, 3, 2, 3, '#b8933f');
    }
    drawBaseEquipment(s.me.x, s.me.y, s.me.a, getFaction(s.side) === 1, s.camp.t);
    for (let i = 0; i < 18; i++) {
      const a = i * 0.349;
      const d = 290 + (i % 3) * 40;
      const x = s.me.x + Math.cos(a) * d;
      const y = s.me.y + Math.sin(a) * d;
      if (Math.cos(a - Math.atan2(cam.y - s.me.y, cam.x - s.me.x)) > 0.25) continue;
      box(x, y, 0, 9, 9, 0, 30, '#59422e');
      box(x, y, a, 46, 46, 28, 28, '#2c3a22');
      box(x, y, a + 0.8, 30, 30, 54, 24, '#4b6538');
    }
  }

  function paint(): void {
    const len = faces.length;
    if (!len) return;
    faces.sort((p, q) => q.g - p.g || p.l - q.l || q.d - p.d);
    let prevAlpha = 1;
    let prevFill = '';
    for (let fi = 0; fi < len; fi++) {
      const f = faces[fi];
      const o = f.o;
      const oLen = o.length;
      g.beginPath();
      const p0 = o[0];
      g.moveTo(CX + (p0[0] * fov) / p0[2], hz + (p0[1] * fov) / p0[2]);
      for (let i = 1; i < oLen; i++) {
        const p = o[i];
        g.lineTo(CX + (p[0] * fov) / p[2], hz + (p[1] * fov) / p[2]);
      }
      g.closePath();
      if (f.alpha !== prevAlpha) {
        g.globalAlpha = f.alpha;
        prevAlpha = f.alpha;
      }
      const fillCol = shadeColor(f.color, f.shade, f.burn);
      if (fillCol !== prevFill) {
        g.fillStyle = fillCol;
        prevFill = fillCol;
      }
      g.fill();
    }
    if (prevAlpha !== 1) g.globalAlpha = 1;
    faces.length = 0;
  }

  function drawOptic(s: RenderState): void {
    const R = 258;
    const isSoviet = isSovietVehicle(s.side);
    const isTiger = s.side === 4;
    const isUS = getFaction(s.side) === 0 && !isSoviet;
    const nightAmt = s.nightFactor || 0;
    const opticLabel = s.side === 2 ? '76 - M70F' : '75 - M61';
    const axisOpticName = isTiger ? 'TZF 9b (8,8cm KwK 36)' : s.side === 3 ? 'Sfl.Z.F. 1a' : 'TZF 5f';
    g.fillStyle = '#060706';
    g.beginPath();
    g.rect(-20, -20, W_CV + 40, H_CV + 40);
    g.arc(CX, CY, R, 0, Math.PI * 2, true);
    g.fill();

    const drawReticleContent = (isMainPass: boolean) => {
      g.textAlign = 'center';
      g.beginPath();
      g.arc(CX, CY, R, 0, Math.PI * 2);
      g.stroke();
      const line = (x0: number, y0: number, x1: number, y1: number) => {
        g.beginPath();
        g.moveTo(CX + x0, CY + y0);
        g.lineTo(CX + x1, CY + y1);
        g.stroke();
      };

      if (isSoviet) {
        // Authentic Soviet TMFD-7 gunsight (T-34/76 & KV-1)
        const vAP = shellSpeed(s.side || 5, 'AP');
        const vHE = shellSpeed(s.side || 5, 'HE');
        const yAP = (m: number) => fov * Math.tan(dropAngle(m, vAP));
        const yHE = (m: number) => fov * Math.tan(dropAngle(m, vHE));

        // Horizontal mil deflection scale (-32 -24 -16 -8  0  8 16 24 32)
        line(-220, 0, -14, 0);
        line(14, 0, 220, 0);
        g.font = 'bold 10px monospace';
        for (let m = -32; m <= 32; m += 4) {
          if (m === 0) continue;
          const xm = m * 6.2;
          const major = m % 8 === 0;
          line(xm, 0, xm, major ? -10 : -5);
          if (major) {
            g.fillText(String(Math.abs(m)), CX + xm, CY - 14);
          }
        }

        // Central Soviet aiming chevron (^), flanking short ticks, and vertical drop columns:
        // Center = БР (AP), Left = ДТ (MG), Right = ОФ (HE)
        g.beginPath();
        g.moveTo(CX - 9, CY + 12);
        g.lineTo(CX, CY);
        g.lineTo(CX + 9, CY + 12);
        g.stroke();

        // Column headers
        g.font = 'bold 11px monospace';
        g.fillText('БР', CX, CY - 26);
        g.fillText('ДТ', CX - 42, CY + 18);
        g.fillText('ОФ', CX + 42, CY + 18);

        // AP (БР) central ballistic drop chevrons every 200m
        line(0, 14, 0, Math.min(220, yAP(2000)));
        g.font = 'bold 10px monospace';
        for (const dist of [400, 600, 800, 1000, 1200, 1600, 2000]) {
          const yy = yAP(dist);
          if (yy > 224) break;
          const major = dist % 400 === 0;
          line(major ? -12 : -7, yy, major ? 12 : 7, yy);
          if (major) {
            g.fillText(String(dist / 100), CX - 20, CY + yy + 3);
          }
        }

        // HE (ОФ) right-side drop ladder
        line(42, 24, 42, Math.min(215, yHE(1800)));
        for (const dist of [400, 800, 1200, 1600]) {
          const yy = yHE(dist);
          if (yy > 218) break;
          line(36, yy, 50, yy);
          g.fillText(String(dist / 100), CX + 62, CY + yy + 3);
        }

        // MG (ДТ) left-side drop ticks
        line(-42, 24, -42, 118);
        for (let k = 1; k <= 4; k++) {
          const yy = 24 + k * 21;
          line(-48, yy, -36, yy);
        }

        // Soviet stadia rangefinder curve (bottom-right quadrant, 2.7m target height)
        g.font = 'bold 9px monospace';
        line(95, 132, 185, 132);
        g.beginPath();
        g.moveTo(CX + 98, CY + 82);
        g.quadraticCurveTo(CX + 132, CY + 114, CX + 184, CY + 122);
        g.stroke();
        g.fillText('2.7m', CX + 140, CY + 145);
      } else if (isUS) {
        const v = shellSpeed(s.side || 0, s.ammoType);
        const y = (n: number) => fov * Math.tan(dropAngle(n * 100, v));
        g.font = 'bold 14px sans-serif';
        g.fillText(opticLabel, CX, CY - 180);
        line(-8, 0, 8, 0);
        line(0, -8, 0, 8);
        g.setLineDash([7, 5]);
        line(0, 12, 0, y(24));
        g.setLineDash([]);
        for (const n of [4, 8, 12, 16, 20, 24]) {
          const major = n === 8 || n === 16 || n === 24;
          const yy = y(n);
          for (const q of [-1, 1]) {
            line(q * 12, yy, q * 36, yy);
            line(q * 48, yy, q * (n === 8 ? 90 : 72), yy);
          }
          if (major) {
            const x = n === 8 || n === 16 ? 106 : 92;
            g.fillText(String(n), CX - x, CY + yy + 5);
            g.fillText(String(n), CX + x, CY + yy + 5);
          }
        }
      } else if (isTiger) {
        // Authentic Tiger I TZF 9b rotating-ring reticle (exact match to historical TZF 9b / 9d diagram)
        const tri = (x: number, h: number, w: number) => {
          g.beginPath();
          g.moveTo(CX + x, CY);
          g.lineTo(CX + x - w, CY + h);
          g.lineTo(CX + x + w, CY + h);
          g.closePath();
          g.stroke();
        };
        // Center main triangle + 3 small rangefinder triangles on each side
        tri(0, 14, 7.5);
        for (let i = 1; i <= 3; i++) {
          tri(-7.5 - i * 11, 6.2, 3.6);
          tri(7.5 + i * 11, 6.2, 3.6);
        }
        // Straight vertical stadia post descending from the center triangle down to the bottom rim
        line(0, 18, 0, R - 2);

        // Rotating scale ring calibrated to rangeSet (in hundreds of meters)
        // Right arc: Spgr 42 u. MG 34 (0..40, 0° to 150° clockwise from top)
        // Left outer arc: Pzgr 39/42 (0..30, 200° to 290° clockwise from top)
        // Left inner tick arc: Pzgr 40/42 (0..20, 202° to 250° clockwise from top)
        const heDeg = (n: number) => (n / 40) * 146;
        const apDeg = (n: number) => 204 + (n / 30) * 92;
        const apcrDeg = (n: number) => 205 + (n / 20) * 46;
        const turn = s.ammoType === 'HE' ? heDeg(s.rangeSet) : apDeg(s.rangeSet);

        const at = (deg: number, rad: number): [number, number] => {
          const a = ((deg - turn - 90) * Math.PI) / 180;
          return [CX + Math.cos(a) * rad, CY + Math.sin(a) * rad];
        };
        const rotLabel = (text: string, deg: number, rad: number) => {
          const [x, y] = at(deg, rad);
          g.save();
          g.translate(x, y);
          g.rotate(((deg - turn) * Math.PI) / 180);
          g.fillText(text, 0, 3.5);
          g.restore();
        };

        // Right arc: Spgr 42 u. MG 34 (5, 10, 15, 20, 25, 30, 35, 40)
        g.font = 'bold 10.5px sans-serif';
        for (let n = 0; n <= 40; n += 1) {
          const d = heDeg(n);
          const [x, y] = at(d, 194);
          const major = n % 5 === 0;
          g.beginPath();
          g.arc(x, y, major ? 3.2 : 1.9, 0, Math.PI * 2);
          if (major) g.stroke();
          else g.fill();
          if (major && n >= 5) rotLabel(String(n), d, 212);
        }
        g.font = 'bold 11.5px sans-serif';
        rotLabel('Spgr 42', 162, 206);
        rotLabel('u. MG 34', 163, 188);

        // Left outer arc: Pzgr 39/42 (0, 5, 10, 15, 20, 25, 30)
        g.font = 'bold 10.5px sans-serif';
        for (let n = 0; n <= 30; n += 1) {
          const d = apDeg(n);
          const [x, y] = at(d, 196);
          const major = n % 5 === 0;
          g.beginPath();
          g.arc(x, y, major ? 3.1 : 1.8, 0, Math.PI * 2);
          if (major) g.stroke();
          else g.fill();
          if (major) rotLabel(String(n), d, 214);
        }
        g.font = 'bold 11px sans-serif';
        rotLabel('Pzgr 39/42', 307, 206);

        // Left inner tick ladder: Pzgr 40/42 (0, 5, 10, 15, 20)
        g.font = 'bold 9.5px sans-serif';
        for (let n = 0; n <= 20; n += 1) {
          const d = apcrDeg(n);
          const major = n % 5 === 0;
          const [x0, y0] = at(d, major ? 168 : 173);
          const [x1, y1] = at(d, 184);
          g.beginPath();
          g.moveTo(x0, y0);
          g.lineTo(x1, y1);
          g.stroke();
          if (major) rotLabel(String(n), d, 156);
        }
        g.font = 'bold 10px sans-serif';
        rotLabel('Pzgr 40/42', 268, 174);

        // Top 12-o'clock solid black triangular index pointer descending to the scale ring
        if (isMainPass) {
          g.beginPath();
          g.moveTo(CX, CY - 196);
          g.lineTo(CX - 11, CY - R);
          g.lineTo(CX + 11, CY - R);
          g.closePath();
          g.fill();
        }
      } else {
        // Standard Panzer IV / StuG III TZF 5f / Sfl.Z.F. 1a rotating sight
        const tri = (x: number, h: number, w: number) => {
          g.beginPath();
          g.moveTo(CX + x, CY);
          g.lineTo(CX + x - w, CY + h);
          g.lineTo(CX + x + w, CY + h);
          g.closePath();
          g.stroke();
        };
        tri(0, 17, 10);
        for (let i = 1; i <= 3; i++) {
          tri(-10 - i * 14, 7, 4);
          tri(10 + i * 14, 7, 4);
        }
        const apDeg = (n: number) => (n / 24) * 76;
        const heDeg = (n: number) => 95 + (n / 30) * 175;
        const turn = s.ammoType === 'HE' ? heDeg(s.rangeSet) : apDeg(s.rangeSet);
        const at = (deg: number, rad: number): [number, number] => {
          const a = ((deg - turn - 90) * Math.PI) / 180;
          return [CX + Math.cos(a) * rad, CY + Math.sin(a) * rad];
        };
        const label = (text: string, deg: number, rad: number) => {
          const [x, y] = at(deg, rad);
          g.save();
          g.translate(x, y);
          g.rotate(((deg - turn) * Math.PI) / 180);
          g.fillText(text, 0, 4);
          g.restore();
        };
        const scale = (max: number, deg: (n: number) => number, stepLabel = 4) => {
          for (let n = 0; n <= max; n += 2) {
            const [x, y] = at(deg(n), 214);
            g.beginPath();
            g.arc(x, y, 2.8, 0, Math.PI * 2);
            g.stroke();
            if (n % stepLabel === 0) label(String(n), deg(n), 196);
          }
        };
        g.font = 'bold 11px sans-serif';
        scale(24, apDeg, 4);
        scale(30, heDeg, 6);
        label('MG u Pzgr', apDeg(12), 234);
        label('Sprgr', heDeg(15), 234);
        g.beginPath();
        g.moveTo(CX, CY - 224);
        g.lineTo(CX - 7, CY - 248);
        g.lineTo(CX + 7, CY - 248);
        g.fill();
      }
    };

    // Automatic WW2 warm red/amber illuminated reticle at dusk/night!
    const nightIllum = nightAmt > 0.32;
    g.strokeStyle = nightIllum ? 'rgba(255, 110, 48, 0.36)' : 'rgba(232, 236, 214, 0.36)';
    g.fillStyle = nightIllum ? 'rgba(255, 110, 48, 0.36)' : 'rgba(232, 236, 214, 0.36)';
    g.lineWidth = nightIllum ? 3.8 : 3.2;
    drawReticleContent(false);

    g.strokeStyle = nightIllum ? '#ff7a3c' : '#0c0e0c';
    g.fillStyle = nightIllum ? '#ff7a3c' : '#0c0e0c';
    g.lineWidth = 1.65;
    drawReticleContent(true);

    g.fillStyle = '#e6b83a';
    g.font = 'bold 14px monospace';
    g.textAlign = 'left';
    const nightTag = nightIllum ? L(' · ILUM. NOCTURNA', ' · NIGHT ILLUM.') : '';
    g.fillText(
      isSoviet
        ? L(
            `Mira TMFD-7 (${s.ammoType === 'AP' ? 'БР' : 'ОФ'}) · Marcas ×100 m${nightTag}`,
            `TMFD-7 Sight (${s.ammoType === 'AP' ? 'БР' : 'ОФ'}) · Marks ×100 m${nightTag}`
          )
        : isUS
          ? L(
              `Mira ${opticLabel.replace(' - ', '-')} (${s.ammoType}) · Marcas ×100 m${nightTag}`,
              `${opticLabel.replace(' - ', '-')} Sight (${s.ammoType}) · Marks ×100 m${nightTag}`
            )
          : L(
              `${axisOpticName} · Alcance: ${s.rangeSet * 100} m (C / X)${nightTag}`,
              `${axisOpticName} · Range: ${s.rangeSet * 100} m (C / X)${nightTag}`
            ),
      20,
      H_CV - 26
    );
  }

  function drawTankInterior(s: RenderState): void {
    if (s.me.dead) return;
    if (s.zoomView) {
      drawOptic(s);
      return;
    }
    const h = s.me.hatch || 0;
    const k = 1 - h;
    if (k > 0.01) {
      const top = 150 * k;
      const bot = 140 * k;
      const sideW = 150 * k;
      const bob = Math.sin(Date.now() * 0.003) * 2;
      g.fillStyle = '#0d0f0c';
      g.fillRect(-20, -20, W_CV + 40, top + 20);
      g.fillRect(-20, H_CV - bot, W_CV + 40, bot + 20);
      g.fillRect(-20, -20, sideW + 20, H_CV + 40);
      g.fillRect(W_CV - sideW, -20, sideW + 20, H_CV + 40);
      g.strokeStyle = '#363930';
      g.lineWidth = 10;
      g.strokeRect(sideW - 2, top - 2, W_CV - 2 * sideW + 4, H_CV - top - bot + 4);
      g.strokeStyle = '#5c6052';
      g.lineWidth = 3;
      g.strokeRect(sideW + 3, top + 3, W_CV - 2 * sideW - 6, H_CV - top - bot - 6);
      g.fillStyle = '#2a2c24';
      for (const [rx, ry] of [
        [sideW + 12, top + 12],
        [W_CV - sideW - 12, top + 12],
        [sideW + 12, H_CV - bot - 12],
        [W_CV - sideW - 12, H_CV - bot - 12],
      ]) {
        g.beginPath();
        g.arc(rx, ry, 4, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = Math.min(1, k * 1.4);
      const pan = s.freeCam ? Math.atan2(Math.sin(s.lookA - s.aim), Math.cos(s.lookA - s.aim)) * 300 : 0;
      const down = s.freeCam ? Math.min(0, s.lookP) * 260 : 0;
      for (const x0 of [105, W_CV - 105]) {
        const x = x0 - pan;
        const y = H_CV - 150 + bob + down;
        g.fillStyle = getFaction(s.side) === 0 ? '#4b4431' : '#30362f';
        g.beginPath();
        g.moveTo(x - 115, H_CV + 40);
        g.lineTo(x - 90, y + 40);
        g.quadraticCurveTo(x, y + 5, x + 90, y + 40);
        g.lineTo(x + 115, H_CV + 40);
        g.fill();
        g.fillStyle = '#1f1c14';
        g.fillRect(x - 55, y + 45, 18, 120);
        g.fillRect(x + 37, y + 45, 18, 120);
        g.fillStyle = '#8d6b50';
        g.beginPath();
        g.ellipse(x, y - 8, 44, 52, 0, 0, 7);
        g.fill();
        g.fillStyle = '#17180f';
        g.beginPath();
        g.arc(x, y - 26, 53, Math.PI, 0);
        g.fill();
        g.fillRect(x - 55, y - 30, 17, 40);
        g.fillRect(x + 38, y - 30, 17, 40);
      }
      g.globalAlpha = 1;
    }
    if (h > 0.02 && h < 0.98) {
      g.fillStyle = '#1b1d17';
      g.fillRect(CX - 190, -20, 380, 20 + 140 * (1 - h));
    }
    if (s.recoilHaze > 0.03 && h < 0.6) {
      g.fillStyle = `rgba(190,175,150,${s.recoilHaze * 0.38})`;
      g.fillRect(0, 0, W_CV, H_CV);
    }
  }

  function drawCommander(s: RenderState): void {
    if (s.me.dead || s.zoomView) return;
    const y = H_CV - 46 + (s.freeCam ? Math.min(250, Math.max(-60, s.lookP * 360)) : 30);
    const cloth = getFaction(s.side) === 0 ? '#6a5f42' : '#444c44';
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (s.freeCam && s.lookP < -0.05) {
      g.strokeStyle = '#2b2921';
      g.lineWidth = 74;
      for (const q of [-1, 1]) {
        g.beginPath();
        g.moveTo(CX + q * 60, y + 190);
        g.lineTo(CX + q * 95, y + 40);
        g.stroke();
      }
      g.fillStyle = cloth;
      g.beginPath();
      g.moveTo(CX - 120, H_CV + 60);
      g.lineTo(CX - 85, y + 70);
      g.lineTo(CX + 85, y + 70);
      g.lineTo(CX + 120, H_CV + 60);
      g.fill();
      g.fillStyle = '#25221a';
      g.fillRect(CX - 105, y + 150, 210, 22);
    }
    g.fillStyle = cloth;
    g.beginPath();
    g.moveTo(CX - 112, H_CV + 24);
    g.lineTo(CX - 76, y + 70);
    g.lineTo(CX + 76, y + 70);
    g.lineTo(CX + 112, H_CV + 24);
    g.fill();
    g.strokeStyle = '#292b24';
    g.lineWidth = 12;
    g.beginPath();
    g.moveTo(CX - 65, y + 88);
    g.lineTo(CX - 18, H_CV + 8);
    g.moveTo(CX + 65, y + 88);
    g.lineTo(CX + 18, H_CV + 8);
    g.stroke();
    g.fillStyle = '#b88a66';
    g.beginPath();
    g.ellipse(CX, y - 13, 30, 37, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = getFaction(s.side) === 0 ? '#4b5436' : '#39413b';
    g.beginPath();
    g.ellipse(CX, y - 36, 43, 23, 0, Math.PI, Math.PI * 2);
    g.fill();
    g.fillRect(CX - 43, y - 38, 86, 8);
    g.fillStyle = '#252a22';
    g.fillRect(CX - 29, y + 7, 58, 12);
    for (const q of [-1, 1]) {
      g.strokeStyle = cloth;
      g.lineWidth = 48;
      g.beginPath();
      g.moveTo(CX + q * 290, y + 170);
      g.lineTo(CX + q * 215, y + 45);
      g.lineTo(CX + q * 140, y + 12);
      g.stroke();
      g.fillStyle = '#b88a66';
      g.beginPath();
      g.ellipse(CX + q * 125, y + 6, 25, 19, q * 0.4, 0, 7);
      g.fill();
      g.strokeStyle = '#d1c5a5';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(CX + q * 175, y + 54);
      g.lineTo(CX + q * 145, y + 20);
      g.stroke();
    }
    g.restore();
  }

  function drawBinoculars(s: RenderState): void {
    if (!s.binocularView || !s.hatchOpen || s.me.dead || s.zoomView || !binocularCtx) return;
    binocularCtx.clearRect(0, 0, W_CV, H_CV);
    binocularCtx.drawImage(cv, 0, 0);
    g.save();
    g.fillStyle = '#020302';
    g.fillRect(0, 0, W_CV, H_CV);

    const halfW = BINO_R + BINO_SEP;
    const halfH = BINO_R;
    const destX = CX - halfW;
    const destY = BINO_Y - halfH;
    const destW = halfW * 2;
    const destH = halfH * 2;
    const zoomFactor = 2.3;
    const srcW = destW / zoomFactor;
    const srcH = destH / zoomFactor;

    g.save();
    g.beginPath();
    g.arc(CX - BINO_SEP, BINO_Y, BINO_R, 0, Math.PI * 2);
    g.arc(CX + BINO_SEP, BINO_Y, BINO_R, 0, Math.PI * 2);
    g.clip();
    g.drawImage(binocularBuffer, CX - srcW / 2, CY - srcH / 2, srcW, srcH, destX, destY, destW, destH);
    g.fillStyle = 'rgba(182, 206, 184, 0.055)';
    g.fillRect(destX, destY, destW, destH);
    if (grainPattern) {
      g.globalAlpha = 0.04;
      g.fillStyle = grainPattern;
      g.fillRect(destX, destY, destW, destH);
      g.globalAlpha = 1;
    }
    g.restore();

    g.drawImage(binocularMask, 0, 0);

    const centerRetY = BINO_Y;
    const vStep = 24;
    const scaleY = centerRetY + 42;
    const hStep = 18;
    const drawReticlePass = (strokeStyle: string, fillStyle: string, lineW: number, pad = 0) => {
      g.strokeStyle = strokeStyle;
      g.fillStyle = fillStyle;
      g.lineWidth = lineW;
      g.lineCap = 'butt';

      const yCap = centerRetY - vStep * 2;
      g.beginPath();
      g.moveTo(CX - 9 - pad, yCap);
      g.lineTo(CX + 9 + pad, yCap);
      g.moveTo(CX, yCap);
      g.lineTo(CX, yCap + 12 + pad);
      g.moveTo(CX - 9 - pad, centerRetY - vStep);
      g.lineTo(CX + 9 + pad, centerRetY - vStep);
      g.moveTo(CX - 9 - pad, centerRetY);
      g.lineTo(CX + 9 + pad, centerRetY);
      g.moveTo(CX, centerRetY - 12 - pad);
      g.lineTo(CX, centerRetY + 12 + pad);
      g.moveTo(CX - 9 - pad, centerRetY + vStep);
      g.lineTo(CX + 9 + pad, centerRetY + vStep);
      g.moveTo(CX - 9 - pad, centerRetY + vStep * 2);
      g.lineTo(CX + 9 + pad, centerRetY + vStep * 2);
      g.moveTo(CX, centerRetY + vStep * 2 - 12 - pad);
      g.lineTo(CX, centerRetY + vStep * 2 + 12 + pad);

      for (let i = 1; i <= 8; i++) {
        const major = i % 2 === 0;
        const topH = major ? 11 + pad : 6 + pad;
        const botH = major ? 12 + pad : 7 + pad;
        const lxTick = CX - i * hStep;
        const rxTick = CX + i * hStep;
        g.moveTo(lxTick, scaleY - topH);
        g.lineTo(lxTick, scaleY + botH);
        g.moveTo(rxTick, scaleY - topH);
        g.lineTo(rxTick, scaleY + botH);
      }
      g.stroke();

      if (pad === 0) {
        g.font = 'bold 12px monospace';
        g.textAlign = 'center';
        for (let i = 2; i <= 8; i += 2) {
          const val = String((i / 2) * 10);
          g.fillText(val, CX - i * hStep, scaleY - 17);
          g.fillText(val, CX + i * hStep, scaleY + 26);
        }
      }
    };

    drawReticlePass('rgba(235, 242, 224, 0.24)', 'rgba(235, 242, 224, 0.24)', 3.6, 0.4);
    drawReticlePass('#0a0c0a', '#0a0c0a', 2.2, 0);

    if (s.binocularTarget && s.binocularTarget.timer > 0) {
      const bt = s.binocularTarget;
      const p = toCam([bt.x, bt.y, bt.z]);
      if (p[2] > 8) {
        const rawX = CX + (p[0] * fov) / p[2];
        const rawY = hz + (p[1] * fov) / p[2];
        const bx = CX + (rawX - CX) * zoomFactor;
        const by = BINO_Y + (rawY - CY) * zoomFactor;
        if (Math.hypot(bx - CX, by - BINO_Y) < BINO_R + BINO_SEP) {
          g.save();
          g.beginPath();
          g.arc(CX - BINO_SEP, BINO_Y, BINO_R, 0, Math.PI * 2);
          g.arc(CX + BINO_SEP, BINO_Y, BINO_R, 0, Math.PI * 2);
          g.clip();
          g.strokeStyle = bt.isTank ? '#facc15' : '#38bdf8';
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(bx, by - 14);
          g.lineTo(bx + 14, by);
          g.lineTo(bx, by + 14);
          g.lineTo(bx - 14, by);
          g.closePath();
          g.stroke();
          g.fillStyle = 'rgba(6, 8, 7, 0.84)';
          g.fillRect(bx - 62, by - 32, 124, 15);
          g.fillStyle = '#ffffff';
          g.font = 'bold 9.5px monospace';
          g.textAlign = 'center';
          g.fillText(bt.label.toUpperCase(), bx, by - 21);
          g.restore();
        }
      }
    }

    g.fillStyle = 'rgba(6,8,7,.82)';
    g.fillRect(CX - 285, H_CV - 29, 570, 21);
    g.fillStyle = '#ffffff';
    g.font = 'bold 11px monospace';
    g.textAlign = 'center';
    g.fillText(
      L(
        'PRISMÁTICOS 8× · CLIC: MARCAR A ESCOLTAS · F: FUEGO SINCRONIZADO · B: GUARDAR',
        '8× BINOCULARS · CLICK: MARK FOR ESCORTS · F: SYNC SALVO · B: STOW'
      ),
      CX,
      H_CV - 14
    );
    g.restore();
  }

  function drawOrientation(me: Tank, cx: number, cy: number, R: number, isCasemate = false): void {
    const ref = cam.a;
    const deg = (r: number) => Math.round((((r * 180) / Math.PI) % 360 + 360) % 360);
    const hullA = me.a - ref;
    const turA = me.t - ref;
    const relT = Math.round(((((me.t - me.a) * 180) / Math.PI + 540) % 360) - 180);
    g.save();
    g.translate(cx, cy);
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.beginPath();
    g.arc(0, 0, R + 4, 0, 7);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.28)';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(0, 0, R, 0, 7);
    g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      g.beginPath();
      g.moveTo(Math.sin(a) * (R - 4), -Math.cos(a) * (R - 4));
      g.lineTo(Math.sin(a) * R, -Math.cos(a) * R);
      g.stroke();
    }
    g.fillStyle = '#ffe27a';
    g.beginPath();
    g.moveTo(0, -R - 3);
    g.lineTo(-5, -R + 6);
    g.lineTo(5, -R + 6);
    g.closePath();
    g.fill();

    g.save();
    g.rotate(hullA);
    g.fillStyle = '#2b2a25';
    g.fillRect(-14, -19, 6, 38);
    g.fillRect(8, -19, 6, 38);
    g.fillStyle = me.c;
    g.strokeStyle = '#111';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(-8, -17);
    g.lineTo(8, -17);
    g.lineTo(10, 18);
    g.lineTo(-10, 18);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(0, -24);
    g.lineTo(-5, -17);
    g.lineTo(5, -17);
    g.closePath();
    g.fill();
    g.restore();

    g.save();
    g.rotate(turA);
    g.strokeStyle = '#111';
    g.lineWidth = 4.5;
    g.beginPath();
    g.moveTo(0, -4);
    g.lineTo(0, -R + 2);
    g.stroke();
    g.strokeStyle = '#d8d8c0';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(0, -4);
    g.lineTo(0, -R + 2);
    g.stroke();
    g.fillStyle = me.c;
    g.strokeStyle = '#111';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(0, 0, 9, 0, 7);
    g.fill();
    g.stroke();
    g.restore();
    g.restore();

    g.save();
    g.fillStyle = 'rgba(6, 8, 7, 0.74)';
    g.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    g.lineWidth = 1;
    g.beginPath();
    g.roundRect(cx + R + 10, cy - 27, 128, 54, 7);
    g.fill();
    g.stroke();
    g.font = 'bold 12px monospace';
    g.textAlign = 'left';
    g.fillStyle = '#ffffff';
    g.fillText(`${L('Casco', 'Hull')}   ${String(deg(me.a + Math.PI / 2)).padStart(3, '0')}°`, cx + R + 18, cy - 8);
    g.fillStyle = isCasemate ? '#facc15' : Math.abs(relT) > 100 ? '#ff9a4a' : '#9fe7a0';
    g.fillText(
      `${isCasemate ? L('Casamata', 'Casemate') : L('Torreta', 'Turret')} ${relT > 0 ? '+' : ''}${relT}°`,
      cx + R + 18,
      cy + 9
    );
    g.fillStyle = 'rgba(255, 255, 255, 0.72)';
    g.font = '10px system-ui';
    g.fillText(L('▲ dirección de vista', '▲ view direction'), cx + R + 18, cy + 22);
    g.restore();
  }

  function drawDivisionPatch(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    grpIdx: number | 'YOU',
    kind: 'tank' | 'inf' = 'tank',
    count = 0,
    heading: number | null = null,
    side: number | null = 0,
    scale = 1,
    isSoviet = false
  ): void {
    ctx.save();
    ctx.translate(x, y);
    if (scale !== 1) ctx.scale(scale, scale);
    const isAxis = getFaction(side) === 1;

    if (grpIdx === 'YOU') {
      ctx.fillStyle = isAxis ? '#22262b' : isSoviet ? '#991b1b' : '#2f3b21';
      ctx.strokeStyle = isAxis ? '#e2e8f0' : '#facc15';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -8.5);
      ctx.lineTo(7.5, -4);
      ctx.lineTo(5.8, 6.8);
      ctx.lineTo(0, 8.8);
      ctx.lineTo(-5.8, 6.8);
      ctx.lineTo(-7.5, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (isAxis) {
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-4.5, 0);
        ctx.lineTo(4.5, 0);
        ctx.moveTo(0, -4.5);
        ctx.lineTo(0, 4.5);
        ctx.stroke();
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-2.8, 0);
        ctx.lineTo(2.8, 0);
        ctx.moveTo(0, -2.8);
        ctx.lineTo(0, 2.8);
        ctx.stroke();
      } else {
        ctx.fillStyle = isSoviet ? '#facc15' : '#f8fafc';
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 === 0 ? 4.8 : 2.0;
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
      if (heading !== null) {
        ctx.strokeStyle = isAxis ? '#f8fafc' : '#facc15';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(Math.cos(heading) * 8, Math.sin(heading) * 8);
        ctx.lineTo(Math.cos(heading) * 14, Math.sin(heading) * 14);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    const idx = Math.max(0, Math.min(4, grpIdx));
    if (!isAxis && isSoviet) {
      // Soviet Guards Red & Gold Shield Emblem (1st Gds, 5th Gds, 2nd Gds, 29th Tk, 18th Tk)
      ctx.fillStyle = '#991b1b';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -8.5);
      ctx.lineTo(7.4, -4.5);
      ctx.lineTo(6.2, 3.2);
      ctx.lineTo(0, 8.6);
      ctx.lineTo(-6.2, 3.2);
      ctx.lineTo(-7.4, -4.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Gold Red Army star on top
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 3.2 : 1.3;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const px = Math.cos(a) * r;
        const py = -3.4 + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 5.5px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const nums = ['1G', '5G', '2G', '29', '18'];
      ctx.fillText(nums[idx] || 'G', 0, 3.0);
    } else if (!isAxis) {
      if (idx === 0 || idx === 1 || idx === 3) {
        ctx.beginPath();
        ctx.moveTo(0, -8.5);
        ctx.lineTo(8.2, 6.8);
        ctx.lineTo(-8.2, 6.8);
        ctx.closePath();
        ctx.save();
        ctx.clip();
        ctx.fillStyle = '#eab308';
        ctx.fillRect(-9, -9, 18, 8.2);
        ctx.fillStyle = '#1d4ed8';
        ctx.fillRect(-9, -0.8, 9, 9);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(0, -0.8, 9, 9);
        ctx.restore();
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 1.25;
        ctx.stroke();

        ctx.fillStyle = '#111827';
        ctx.font = 'bold 6.5px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(idx === 0 ? '2' : idx === 1 ? '3' : '4', 0, -2.5);
        if (idx === 1 || idx === 3) {
          ctx.fillStyle = idx === 3 ? '#c084fc' : '#f8fafc';
          ctx.fillRect(-2.4, 2.2, 4.8, 1.5);
        }
      } else if (idx === 2) {
        ctx.fillStyle = '#4d5b2d';
        ctx.strokeStyle = '#14180c';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-6.5, -7.5);
        ctx.lineTo(6.5, -7.5);
        ctx.lineTo(6.2, 1.8);
        ctx.lineTo(0, 8.5);
        ctx.lineTo(-6.2, 1.8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#dc2626';
        ctx.fillRect(-2.1, -5.0, 4.2, 10.2);
        ctx.fillRect(-3.6, -5.0, 4.2, 2.0);
        ctx.fillRect(-3.8, 3.4, 7.6, 1.9);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, 7.2, 0, Math.PI * 2);
        ctx.fillStyle = '#1e3a8a';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, 0, 7.2, -Math.PI * 0.5, Math.PI * 0.5);
        ctx.fillStyle = '#94a3b8';
        ctx.fill();
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, 7.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#25282c';
      ctx.strokeStyle =
        idx === 0 ? '#f472b6' : idx === 1 ? '#eab308' : idx === 2 ? '#e2e8f0' : idx === 3 ? '#a855f7' : '#38bdf8';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(-6.5, -7.5);
      ctx.lineTo(6.5, -7.5);
      ctx.lineTo(6.2, 1.8);
      ctx.lineTo(0, 8.5);
      ctx.lineTo(-6.2, 1.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#f8fafc';
      ctx.fillStyle = '#f8fafc';
      if (idx === 0) {
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(-2.5, -4.5);
        ctx.lineTo(-2.5, 3.6);
        ctx.lineTo(3.4, 3.6);
        ctx.stroke();
      } else if (idx === 1) {
        ctx.font = 'bold 6.2px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('21', 0, -0.5);
        ctx.fillStyle = '#eab308';
        ctx.fillRect(-4, 3.2, 8, 1.4);
      } else if (idx === 2) {
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -4.8);
        ctx.lineTo(0, 4.5);
        ctx.moveTo(-3.4, -3.5);
        ctx.lineTo(-3.4, -0.4);
        ctx.lineTo(3.4, -0.4);
        ctx.lineTo(3.4, -3.5);
        ctx.stroke();
      } else if (idx === 3) {
        ctx.font = 'bold 5.5px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('116', 0, 0);
      } else {
        ctx.font = 'bold 6.2px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('12', 0, -0.2);
      }
    }

    if (kind === 'inf' && count > 0) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fillRect(-6, 5.2, 12, 6.2);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 5.2px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`I:${count}`, 0, 8.3);
    }
    ctx.restore();
  }

  function drawDivisionFlag(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    grpIdx: number | 'YOU',
    side: 0 | 1,
    label: string,
    subLabel: string,
    isFriendly: boolean,
    isSoviet = false
  ): void {
    ctx.save();
    ctx.translate(x, y);

    const fw = 26;
    const fh = 15;
    const fx = -fw / 2;
    const fy = -fh / 2;

    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(fx + 1.5, fy + 1.5, fw, fh);

    ctx.fillStyle = '#1e1912';
    ctx.font = 'bold 7.5px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(grpIdx === 'YOU' ? L('★ TÚ', '★ YOU') : 'XX', 0, fy - 2.5);

    if (side === 0 && isSoviet) {
      // Authentic USSR Red Flag with gold 5-point star + hammer & sickle emblem in canton
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(fx, fy, fw, fh);
      // Gold 5-point star
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 2.1 : 0.85;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const sx = fx + 6.2 + Math.cos(a) * r;
        const sy = fy + 3.4 + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();
      // Gold crescent sickle & crossed hammer below star
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(fx + 6.4, fy + 8.6, 2.6, -Math.PI * 0.72, Math.PI * 0.72);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(fx + 3.8, fy + 10.8);
      ctx.lineTo(fx + 8.4, fy + 6.4);
      ctx.stroke();
    } else if (side === 0) {
      // Allied US Flag
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(fx, fy, fw, fh);
      ctx.fillStyle = '#b91c1c';
      for (let sIdx = 0; sIdx < 4; sIdx++) {
        ctx.fillRect(fx, fy + sIdx * 4, fw, 2);
      }
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(fx, fy, 11.5, 8.5);
      ctx.fillStyle = '#ffffff';
      for (let r = 0; r < 2; r++) {
        for (let c0 = 0; c0 < 3; c0++) {
          ctx.fillRect(fx + 2 + c0 * 3.4, fy + 2 + r * 3.6, 1.5, 1.5);
        }
      }
    } else {
      // German Wehrmacht Battle Flag (Balkenkreuz)
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(fx, fy, fw, fh);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(fx, fy + fh / 2 - 2.1, fw, 4.2);
      ctx.fillRect(fx + fw * 0.34, fy, 4.2, fh);
      ctx.fillStyle = '#111827';
      ctx.fillRect(fx, fy + fh / 2 - 1, fw, 2);
      ctx.fillRect(fx + fw * 0.34 + 1.1, fy, 2, fh);
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(fx + fw * 0.34 + 2.1, fy + fh / 2, 4.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(fx + fw * 0.34 + 2.1 - 2.6, fy + fh / 2);
      ctx.lineTo(fx + fw * 0.34 + 2.1 + 2.6, fy + fh / 2);
      ctx.moveTo(fx + fw * 0.34 + 2.1, fy + fh / 2 - 2.6);
      ctx.lineTo(fx + fw * 0.34 + 2.1, fy + fh / 2 + 2.6);
      ctx.stroke();
    }

    ctx.strokeStyle = isFriendly ? (isSoviet && side === 0 ? '#facc15' : '#1d4ed8') : '#7f1d1d';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(fx, fy, fw, fh);

    // Real Division Patch docked on right corner of the flag
    drawDivisionPatch(ctx, fx + fw + 6, 0, grpIdx, 'tank', 0, null, side, 0.78, isSoviet);

    // Readable unit designation label below
    const pillText = subLabel ? `${label} · ${subLabel}` : label;
    ctx.font = 'bold 7.5px monospace';
    const pw = Math.ceil(ctx.measureText(pillText).width) + 8;
    ctx.fillStyle = isFriendly
      ? isSoviet && side === 0
        ? 'rgba(136, 22, 22, 0.92)'
        : 'rgba(22, 44, 92, 0.9)'
      : 'rgba(116, 24, 24, 0.9)';
    ctx.fillRect(-pw / 2 + 4, fh / 2 + 2, pw, 11);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(pillText, 4, fh / 2 + 10);

    ctx.restore();
  }

  function drawOperationalArrow(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    color: string,
    bend = 12,
    dashed = false
  ): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    if (dist < 14) return;
    const nx0 = -dy / dist;
    const ny0 = dx / dist;
    const cx = (x0 + x1) * 0.5 + nx0 * bend;
    const cy = (y0 + y1) * 0.5 + ny0 * bend;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    if (dashed) ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
    ctx.setLineDash([]);

    const ang = Math.atan2(y1 - cy, x1 - cx);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - Math.cos(ang - 0.45) * 9, y1 - Math.sin(ang - 0.45) * 9);
    ctx.lineTo(x1 - Math.cos(ang + 0.45) * 9, y1 - Math.sin(ang + 0.45) * 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function sight(s: RenderState, a: number, el: number, camView: CameraView, hzVal: number): [number, number] {
    cam = { x: camView.x, y: camView.y, a: camView.a };
    camSin = Math.sin(camView.a);
    camCos = Math.cos(camView.a);
    camGround = ground(camView.x, camView.y);
    camH = camView.h;
    fov = camView.fov;
    hz = hzVal;
    const v = shellSpeed(s.side || 0, s.ammoType);
    const spec = T[s.side || 0] || T[0];
    const reach = (spec.barrelReach ?? 25) * 1.35;
    let x = s.me.x + Math.cos(a) * reach;
    let y = s.me.y + Math.sin(a) * reach;
    let z = ground(s.me.x, s.me.y) + (spec.gunHeight ?? 23) + (reach - 11) * Math.tan(el);
    const vx = Math.cos(a) * v;
    const vy = Math.sin(a) * v;
    let vz = Math.tan(el) * v;
    const houseBlocked = (hx: number, hy: number, r: number) =>
      hx < r ||
      hy < r ||
      hx > MAP_W - r ||
      hy > MAP_H - r ||
      s.walls.some((o) => o.hp > 0 && hx > o[0] - r && hx < o[0] + o[2] + r && hy > o[1] - r && hy < o[1] + o[3] + r);
    for (let i = 0, limit = Math.ceil(2800 / v); i < limit; i++) {
      x += vx;
      y += vy;
      z += vz;
      vz -= G_GRAV;
      const gz = ground(x, y);
      if (
        z < gz ||
        (z < gz + 38 && houseBlocked(x, y, 3)) ||
        (z < gz + 40 && s.foes.some((f) => (f.spot || 0) > 0 && Math.hypot(f.x - x, f.y - y) < 22))
      ) {
        break;
      }
    }
    const [px, py, pz] = toCam([x, y, Math.max(0, z - ground(x, y))]);
    if (pz <= 1) return [CX, CY];
    return [CX + (px * fov) / pz, hz + (py * fov) / pz];
  }

  function battleMapBounds() {
    return { mapW: 374, mapH: 374, mapX: 158, mapY: 86 };
  }

  function renderFrame(s: RenderState): CameraView {
    const blackoutFlash = !s.photoMode && s.deathAnim && s.deathAnim.type === 'blackout'
      ? computeBlackoutFlashState(s.deathAnim.age)
      : null;

    if (blackoutFlash && blackoutFlash.blackAlpha >= 1) {
      g.fillStyle = '#000000';
      g.fillRect(0, 0, W_CV, H_CV);
      if (blackoutFlash.showText || s.ready) {
        g.fillStyle = '#fff';
        g.textAlign = 'center';
        g.font = 'bold 34px system-ui';
        g.fillText(
          s.deathAnim?.exploded
            ? L('¡TANQUE EXPLOTÓ! · TRIPULACIÓN CAÍDA', 'TANK EXPLODED! · CREW LOST')
            : L('COMANDANTE CAÍDO · ESCOTILLA ABIERTA', 'COMMANDER KILLED · HATCH OPEN'),
          CX,
          CY - 15
        );
        if (s.ready) {
          g.font = '18px system-ui';
          g.fillStyle = '#e6b83a';
          g.fillText(
            L('Haz clic en el campo o pulsa Enter para continuar', 'Click the battlefield or press Enter to continue'),
            CX,
            CY + 25
          );
        }
      }
      return { x: s.me.x, y: s.me.y, a: s.aim, h: 75, fov: 560 };
    }

    const dHull = Math.atan2(Math.sin(s.me.a - prevMeA), Math.cos(s.me.a - prevMeA));
    prevMeA = s.me.a;
    const clampedDHull = Math.abs(dHull) < 0.35 ? dHull : 0;
    smoothTurnInertia += (clampedDHull * 1.45 - smoothTurnInertia) * 0.16;

    const c = Math.cos(s.me.t);
    const n = Math.sin(s.me.t);
    const bailoutThirdPerson = !s.photoMode && s.deathAnim && s.deathAnim.type === 'bailout';
    const inBaseRepairView =
      !s.photoMode &&
      !s.camp &&
      !s.me.dead &&
      Boolean(s.baseRepairCam) &&
      (s.baseRepairPhase === 'exiting' || s.baseRepairPhase === 'repairing' || s.baseRepairPhase === 'reboarding');
    const binoActive = Boolean(!inBaseRepairView && s.binocularView && s.hatchOpen && (s.me.hatch || 0) > 0.85);
    const firstPersonActive =
      !s.photoMode && !bailoutThirdPerson && !inBaseRepairView && !s.zoomView && !s.me.dead && !s.camp;
    const viewYaw = resolveActiveViewYaw({
      freeCam: s.freeCam,
      rightLook: Boolean(s.rightLook),
      aim: s.aim,
      lookA: s.lookA,
    });
    const nowSec = s.photoMode && s.photoPaused ? s.photoFrozenT * 100 : Date.now() * 0.001;
    const vehIdx = s.side !== null && s.side >= 0 && s.side < T.length ? s.side : 0;
    const activeStation: CrewStation = s.activeStation || 'commander';
    const postBattleOrbit = Boolean(!s.photoMode && s.over && s.postBattleSummary && !s.camp);
    const bivouacOrbit = Boolean(!s.photoMode && !s.camp && !s.me.dead && s.bivouacActive);
    const camMotion: CupolaCameraMotion | null = firstPersonActive && !postBattleOrbit && !bivouacOrbit
      ? computeCupolaCameraMotion({
          side: vehIdx,
          yaw: s.me.t - viewYaw,
          pitch: s.freeCam || s.rightLook || s.binocularView ? s.lookP : 0,
          hatch: activeStation === 'commander' ? s.me.hatch || 0 : 0,
          speed: s.me.speed || 0,
          rec: s.me.rec || 0,
          turnInertia: smoothTurnInertia,
          timeSec: nowSec,
          onRoad: isRoad(s.me.x, s.me.y),
        })
      : null;

    if (s.photoMode) {
      cam = { x: s.photoCam.x, y: s.photoCam.y, a: s.photoCam.a };
      camH = s.photoCam.z;
      fov = s.photoCam.fov;
    } else if (postBattleOrbit) {
      const orbitA = s.me.a + 0.55 + Math.sin(nowSec * 0.24) * 0.52;
      cam = { x: s.me.x + Math.cos(orbitA) * 145, y: s.me.y + Math.sin(orbitA) * 145, a: orbitA + Math.PI };
      camH = 54;
      fov = 650;
    } else if (bivouacOrbit) {
      const orbitA = s.me.a - 0.9 + Math.sin(nowSec * 0.16) * 0.45;
      cam = { x: s.me.x + Math.cos(orbitA) * 138, y: s.me.y + Math.sin(orbitA) * 138, a: orbitA + Math.PI };
      camH = 44;
      fov = 610;
    } else if (bailoutThirdPerson && s.deathAnim) {
      cam = { x: s.deathAnim.camX ?? s.me.x - Math.cos(s.aim) * 165, y: s.deathAnim.camY ?? s.me.y - Math.sin(s.aim) * 165, a: s.deathAnim.camA ?? s.aim };
      camH = s.deathAnim.camZ ?? 58;
      fov = 600;
    } else if (inBaseRepairView && s.baseRepairCam) {
      cam = { x: s.baseRepairCam.x, y: s.baseRepairCam.y, a: s.lookA };
      camH = 17.5;
      fov = 580;
    } else if (s.zoomView && !s.me.dead) {
      cam = { x: s.me.x + 11 * c, y: s.me.y + 11 * n, a: s.me.t };
      camH = (T[vehIdx].gunHeight ?? 23) + 1;
      fov = activeStation === 'gunner' ? 1420 : 1250;
    } else if (!s.me.dead && !s.camp) {
      const hh = activeStation === 'commander' ? s.me.hatch || 0 : 0;
      const cp = CUP[vehIdx] || CUP[0];
      const mod = MODELS[vehIdx] || MODELS[0];
      if (activeStation === 'driver') {
        const ca = Math.cos(s.me.a);
        const sa = Math.sin(s.me.a);
        cam = { x: s.me.x + ca * 22 - sa * -7, y: s.me.y + sa * 22 + ca * -7, a: s.me.a + (s.freeCam ? Math.max(-0.42, Math.min(0.42, Math.atan2(Math.sin(s.lookA - s.me.a), Math.cos(s.lookA - s.me.a)))) : 0) };
        camH = 15.5 + (camMotion ? camMotion.offsetY * SC * 0.45 : 0);
        fov = 440;
      } else if (activeStation === 'radio') {
        const ca = Math.cos(s.me.a);
        const sa = Math.sin(s.me.a);
        cam = { x: s.me.x + ca * 22 - sa * 7, y: s.me.y + sa * 22 + ca * 7, a: s.me.a + (s.freeCam ? Math.max(-0.48, Math.min(0.48, Math.atan2(Math.sin(s.lookA - s.me.a), Math.cos(s.lookA - s.me.a)))) : 0) };
        camH = 15.2 + (camMotion ? camMotion.offsetY * SC * 0.45 : 0);
        fov = 460;
      } else if (activeStation === 'gunner') {
        cam = { x: s.me.x + 12 * c - 5 * n, y: s.me.y + 12 * n + 5 * c, a: s.me.t };
        camH = (T[vehIdx].gunHeight ?? 22) + 1.4;
        fov = 560;
      } else if (activeStation === 'loader') {
        cam = { x: s.me.x + 6 * c + 6 * n, y: s.me.y + 6 * n - 6 * c, a: viewYaw };
        camH = (T[vehIdx].gunHeight ?? 22) + 3.2;
        fov = 430;
      } else {
        const anchorNode = mod.piv.hatches.cupola?.parent === 'hull' ? 'hull' : 'turret';
        const pc = makePose(s.me, mod, (node) => (node === 'cupola' ? hh : 0))(anchorNode, cp.x, cp.top, cp.y, 1);
        // Mirror Soviet commander side-lean beside the forward-opening hatch
        const isSovietCmd = vehIdx === 5 || vehIdx === 6;
        const leanLat = isSovietCmd ? hh * 4.2 : 0;
        cam = { x: pc[0] - n * leanLat, y: pc[1] + c * leanLat, a: viewYaw };
        camH = cp.top * SC + 1 + (vehIdx === 2 ? 4.8 : 9) * hh + (camMotion && !binoActive ? camMotion.offsetY * SC * 0.72 : 0);
        const boost = camMotion && !binoActive ? camMotion.fovBoost : 0;
        fov = binoActive
          ? interior3d
            ? 680
            : 780
          : interior3d
            ? 400 + boost
            : 560 + 260 * (1 - hh) + boost;
      }
    } else {
      cam = { x: s.me.x - Math.cos(s.aim) * 250, y: s.me.y - Math.sin(s.aim) * 250, a: s.aim };
      camH = 100;
      fov = 640;
    }
    if (s.camp && !s.photoMode) {
      const a = s.me.a + 1.5 + Math.sin(s.camp.t * 0.004) * 0.7;
      cam = { x: s.me.x + Math.cos(a) * 190, y: s.me.y + Math.sin(a) * 190, a: a + Math.PI };
      camH = 105;
      fov = 700;
    }

    hz = s.photoMode
      ? CY - 20 + s.photoCam.fov * Math.tan(s.photoCam.p)
      : postBattleOrbit
        ? CY - 62
        : bivouacOrbit
          ? CY - 46
          : bailoutThirdPerson
            ? CY - 20 + fov * Math.tan(s.deathAnim?.camP ?? -0.18)
            : inBaseRepairView
              ? CY - 20 + fov * Math.tan(s.lookP)
              : s.zoomView && !s.me.dead && !s.camp
                ? CY + fov * Math.tan(s.me.el - (getFaction(s.side) === 1 ? dropAngle(s.rangeSet * 100, shellSpeed(vehIdx, s.ammoType)) : 0))
                : s.camp
                  ? CY - 155
                  : CY - 20 + fov * Math.tan(((s.freeCam || s.rightLook || s.binocularView) && !s.me.dead ? s.lookP : 0) + (camMotion && !binoActive ? camMotion.pitchOff : 0));

    faces = [];
    camSin = Math.sin(cam.a);
    camCos = Math.cos(cam.a);
    camGround = ground(cam.x, cam.y);
    const camView: CameraView = { x: cam.x, y: cam.y, a: cam.a, h: camH, fov };

    g.save();
    const speedVib =
      !s.photoMode && !s.camp && !s.me.dead && !postBattleOrbit && !bivouacOrbit
        ? Math.min(1, Math.abs(s.me.speed || 0) * 0.9) * (isRoad(s.me.x, s.me.y) ? 0.55 : 1.35)
        : 0;
    const bailoutShake = bailoutThirdPerson && s.deathAnim && s.deathAnim.age < 55
      ? Math.max(0, 1 - s.deathAnim.age / 55) * 2.2
      : 0;
    const sh = s.photoMode || postBattleOrbit || bivouacOrbit ? 0 : (s.me.stun > 0 ? s.me.stun / 12 : 0) + (s.me.rec || 0) * 4 + speedVib + bailoutShake;
    g.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);

    const apply2DRoll = Boolean(camMotion && !binoActive && !s.camp && !s.photoMode && !postBattleOrbit && !bivouacOrbit);
    if (apply2DRoll && camMotion) {
      g.save();
      g.translate(CX, CY);
      g.rotate(camMotion.rollZ);
      g.translate(-CX, -CY);
    }

    const mapDef = OPERATION_MAPS[s.mapId || 'normandy_vire'] || OPERATION_MAPS.normandy_vire;
    const timeOfDay = s.timeOfDay ?? 11.0;
    const nightAmt = Math.max(0, Math.min(1, s.nightFactor ?? 0));
    // Dusk/dawn warm glow factor peaks around 18:00–19:30 and 05:30–07:00
    const duskAmt = Math.max(
      Math.max(0, 1 - Math.abs(timeOfDay - 18.6) / 1.8),
      Math.max(0, 1 - Math.abs(timeOfDay - 6.1) / 1.6)
    );
    const horizonY = hz;
    const qNight = Math.round(nightAmt * 20);
    const qDusk = Math.round(duskAmt * 12);
    const hzGradKey = `${mapDef.id}|${Math.round(horizonY)}|${qNight}|${qDusk}`;
    if (hzGradKey !== cachedHzGradKey || !cachedSkyGrad || !cachedGroundGrad || !cachedHazeGrad) {
      cachedHzGradKey = hzGradKey;
      const hzInt = Math.round(horizonY);
      const mixHex = (aHex: string, bHex: string, t: number): string => {
        const k = Math.max(0, Math.min(1, t));
        const a = parseInt(aHex.slice(1), 16);
        const b = parseInt(bHex.slice(1), 16);
        const r = Math.round(((a >> 16) & 255) * (1 - k) + ((b >> 16) & 255) * k);
        const gr = Math.round(((a >> 8) & 255) * (1 - k) + ((b >> 8) & 255) * k);
        const bl = Math.round((a & 255) * (1 - k) + (b & 255) * k);
        return `rgb(${r},${gr},${bl})`;
      };
      const skyTopCol = mixHex(mixHex(mapDef.skyTop, '#2d2238', duskAmt * 0.55), '#080e1c', nightAmt * 0.92);
      const skyMidCol = mixHex(mixHex(mapDef.skyMid, '#994d32', duskAmt * 0.55), '#101b30', nightAmt * 0.9);
      const skyLowCol = mixHex(mixHex(mapDef.skyLow, '#e38748', duskAmt * 0.65), '#1a273d', nightAmt * 0.88);

      const skyG = g.createLinearGradient(0, 0, 0, Math.max(40, hzInt));
      skyG.addColorStop(0, skyTopCol);
      skyG.addColorStop(0.52, skyMidCol);
      skyG.addColorStop(1, skyLowCol);
      cachedSkyGrad = skyG;

      const gndG = g.createLinearGradient(0, hzInt, 0, H_CV);
      gndG.addColorStop(0, mixHex(mapDef.groundTop, '#0e141c', nightAmt * 0.82));
      gndG.addColorStop(0.35, mixHex(mapDef.groundMid, '#0a1017', nightAmt * 0.84));
      gndG.addColorStop(1, mixHex(mapDef.groundLow, '#070b10', nightAmt * 0.86));
      cachedGroundGrad = gndG;

      const hzG = g.createLinearGradient(0, hzInt - 10, 0, hzInt + 58);
      const hRgb = nightAmt > 0.5 ? '20,30,48' : duskAmt > 0.4 ? '195,125,84' : mapDef.hazeRgb;
      hzG.addColorStop(0, `rgba(${hRgb},0)`);
      hzG.addColorStop(0.2, `rgba(${hRgb},${0.62 - nightAmt * 0.16})`);
      hzG.addColorStop(1, `rgba(${hRgb},0)`);
      cachedHazeGrad = hzG;
    }

    g.fillStyle = cachedSkyGrad;
    g.fillRect(-20, -20, W_CV + 40, Math.max(0, horizonY + 21));

    // Twinkling stars & glowing moon at dusk/night!
    if (nightAmt > 0.2 && horizonY > 30) {
      const starVis = Math.min(1, (nightAmt - 0.2) / 0.55);
      for (const st of skyStars) {
        const diff = Math.atan2(Math.sin(st.az - cam.a), Math.cos(st.az - cam.a));
        if (Math.abs(diff) > 1.25) continue;
        const sx = CX + Math.tan(diff) * fov;
        const sy = horizonY - Math.tan(st.el) * fov;
        if (sy < -10 || sy > horizonY - 12) continue;
        const tw = 0.55 + 0.45 * Math.sin(nowSec * 2.2 + st.twinkle);
        g.fillStyle = `rgba(226, 236, 255, ${(starVis * tw * 0.88).toFixed(2)})`;
        g.fillRect(sx, sy, st.r, st.r);
      }
      const moonDiff = Math.atan2(Math.sin(1.85 - cam.a), Math.cos(1.85 - cam.a));
      if (Math.abs(moonDiff) < 1.2) {
        const mx = CX + Math.tan(moonDiff) * fov;
        const my = Math.max(36, horizonY - 135);
        const mg = g.createRadialGradient(mx, my, 4, mx, my, 62);
        mg.addColorStop(0, `rgba(235, 244, 255, ${(starVis * 0.92).toFixed(2)})`);
        mg.addColorStop(0.24, `rgba(210, 226, 250, ${(starVis * 0.45).toFixed(2)})`);
        mg.addColorStop(1, 'rgba(180, 204, 240, 0)');
        g.fillStyle = mg;
        g.beginPath();
        g.arc(mx, my, 62, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = `rgba(244, 248, 255, ${(starVis * 0.95).toFixed(2)})`;
        g.beginPath();
        g.arc(mx, my, 12, 0, Math.PI * 2);
        g.fill();
      }
    }

    const nowT = s.photoMode && s.photoPaused ? s.photoFrozenT : Date.now() * 0.000018;
    const sunDiff = Math.atan2(Math.sin(-0.9 - cam.a), Math.cos(-0.9 - cam.a));
    if (Math.abs(sunDiff) < 1.25 && horizonY > 40 && nightAmt < 0.85) {
      const sx = CX + Math.tan(sunDiff) * fov;
      const sy = Math.max(28, horizonY - 125 * (1 - duskAmt * 0.72));
      const sg = g.createRadialGradient(sx, sy, 12, sx, sy, 230);
      const sunAlpha = (1 - nightAmt) * (0.28 + duskAmt * 0.25);
      sg.addColorStop(0, duskAmt > 0.3 ? `rgba(255, 185, 110, ${sunAlpha.toFixed(2)})` : `rgba(245, 240, 222, ${sunAlpha.toFixed(2)})`);
      sg.addColorStop(0.45, duskAmt > 0.3 ? `rgba(235, 130, 82, ${(sunAlpha * 0.42).toFixed(2)})` : `rgba(220, 222, 212, ${(sunAlpha * 0.4).toFixed(2)})`);
      sg.addColorStop(1, 'rgba(200, 205, 200, 0)');
      g.fillStyle = sg;
      g.fillRect(-20, -20, W_CV + 40, horizonY + 21);
    }

    for (let layerIdx = 0; layerIdx < 2; layerIdx++) {
      g.fillStyle =
        nightAmt > 0.55
          ? layerIdx === 0
            ? 'rgba(18, 26, 44, 0.45)'
            : 'rgba(34, 46, 68, 0.32)'
          : layerIdx === 0
            ? 'rgba(92, 102, 106, 0.34)'
            : 'rgba(208, 214, 212, 0.24)';
      g.beginPath();
      g.moveTo(-20, 0);
      for (let x = -20; x <= W_CV + 20; x += 28) {
        const a = cam.a + Math.atan((x - CX) / fov) + nowT * (layerIdx ? 1.4 : 0.7);
        const bandY =
          (layerIdx ? horizonY * 0.48 : horizonY * 0.26) +
          Math.sin(a * 5 + layerIdx * 2) * 18 +
          Math.cos(a * 13 - layerIdx) * 9;
        g.lineTo(x, Math.min(horizonY - 14, bandY));
      }
      g.lineTo(W_CV + 20, 0);
      g.closePath();
      g.fill();
    }

    g.fillStyle = cachedGroundGrad;
    g.fillRect(-20, horizonY, W_CV + 40, Math.max(0, H_CV - horizonY + 40));

    const hills = (color: string, height: number, seed: number) => {
      g.fillStyle = nightAmt > 0.45 ? '#141c28' : color;
      g.beginPath();
      g.moveTo(-20, horizonY + 1);
      for (let x = -20; x <= W_CV + 20; x += 20) {
        const a = cam.a + Math.atan((x - CX) / fov);
        g.lineTo(x, horizonY - height * (1 + 0.45 * Math.sin(a * 7 + seed) + 0.25 * Math.sin(a * 17 + seed * 2)));
      }
      g.lineTo(W_CV + 20, horizonY + 1);
      g.fill();
    };
    hills(mapDef.hillFar, 36, 1);
    hills(mapDef.hillNear, 18, 4);

    const unitMaxDist = binoActive ? 2450 : s.zoomView ? 1980 : 1720;
    const treeMaxDist = Math.max(1750, unitMaxDist + 80);
    const wallMaxDist = Math.max(1900, unitMaxDist + 140);
    const greeneryMaxDist = Math.max(1320, binoActive ? 1750 : 1420);
    const tanHalfFov = CX / fov + 0.22;
    const near = (x: number, y: number, d = 1900) => {
      const dx = x - cam.x;
      const dy = y - cam.y;
      if (dx * dx + dy * dy >= d * d) return false;
      const fwd = dx * camCos + dy * camSin;
      if (fwd <= -220) return false;
      if (fwd > 140) {
        const lat = -dx * camSin + dy * camCos;
        if (Math.abs(lat) > fwd * tanHalfFov + 240) return false;
      }
      return true;
    };
    const tile = 100;
    const minTileX = Math.max(0, Math.floor((cam.x - 2050) / tile) * tile);
    const maxTileX = Math.min(MAP_W, Math.ceil((cam.x + 2050) / tile) * tile);
    const minTileY = Math.max(0, Math.floor((cam.y - 2050) / tile) * tile);
    const maxTileY = Math.min(MAP_H, Math.ceil((cam.y + 2050) / tile) * tile);

    for (let x = minTileX; x < maxTileX; x += tile) {
      for (let y = minTileY; y < maxTileY; y += tile) {
        const mx0 = x + 50;
        const my0 = y + 50;
        if (!near(mx0, my0, 2100)) continue;
        const h = hash2(x / tile, y / tile);
        const gx = (ground(x + 92, my0) - ground(x + 8, my0)) * 0.011;
        const gz = (ground(mx0, y + 92) - ground(mx0, y + 8)) * 0.011;
        const shade = Math.max(0.78, Math.min(1, 0.92 + gx * 0.9 - gz * 0.65 + (h - 0.5) * 0.08));
        const col = mapDef.groundPalette[Math.floor(h * mapDef.groundPalette.length)] || GROUND_PALETTE[0];
        poly(
          [
            [x, y, 0],
            [x + tile, y, 0],
            [x + tile, y + tile, 0],
            [x, y + tile, 0],
          ],
          col,
          shade
        );
        const dxCam = mx0 - cam.x;
        const dyCam = my0 - cam.y;
        if (dxCam * dxCam + dyCam * dyCam < 846400 && h > 0.28) {
          const px = x + 18 + hash2(x, y + 19) * 64;
          const py = y + 18 + hash2(x + 31, y) * 64;
          const sz = 10 + h * 18;
          const pCol = mapDef.winter
            ? h > 0.65
              ? '#9da7ad'
              : '#dce2e6'
            : h > 0.74
              ? '#5c5539'
              : h > 0.52
                ? mapDef.treeLeafDark
                : mapDef.treeLeafLight;
          poly(
            [
              [px - sz, py - sz * 0.4, 0.2],
              [px + sz * 0.7, py - sz * 0.7, 0.2],
              [px + sz, py + sz * 0.5, 0.2],
              [px - sz * 0.6, py + sz * 0.8, 0.2],
            ],
            pCol,
            shade
          );
        }
      }
    }

    for (let i = 0; i < 70; i++) {
      const cx0 = (i * 977) % MAP_W;
      const cy0 = (i * 613 + 300) % MAP_H;
      if (!near(cx0, cy0, 1700)) continue;
      const r = 18 + (i % 5) * 7;
      poly(
        RING_CRATER_OUTER.map(([ux, uy]) => [cx0 + ux * r, cy0 + uy * r, 0.35]),
        '#594c36',
        1
      );
      poly(
        RING_9.map(([ux, uy]) => [cx0 + ux * r * 0.92, cy0 + uy * r * 0.92, 0.45]),
        '#352e22',
        1
      );
      poly(
        RING_8.map(([ux, uy]) => [cx0 + ux * r * 0.48, cy0 + uy * r * 0.48, 0.5]),
        '#221d17',
        1
      );
    }
    paint();

    for (const rd of roads) {
      rd.forEach((b, i) => {
        if (!i) {
          if (near(b[0], b[1], 1800)) {
            poly(
              RING_8.map(([ux, uy]) => [b[0] + ux * 35, b[1] + uy * 35, 0.28]),
              '#6d5c42',
              0.96
            );
          }
          return;
        }
        const a = rd[i - 1];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const nxx = -(b[1] - a[1]) / len;
        const nyy = (b[0] - a[0]) / len;
        for (let k = 0; k < len; k += 110) {
          const P = (d: number, o: number) => [
            a[0] + ((b[0] - a[0]) * d) / len + nxx * o,
            a[1] + ((b[1] - a[1]) * d) / len + nyy * o,
            0.3,
          ];
          const e = Math.min(len, k + 116);
          const mid = P(k + 55, 0);
          if (!near(mid[0], mid[1])) continue;
          const segH = hash2(Math.round(mid[0] / 60), Math.round(mid[1] / 60));
          const roadCol = segH > 0.66 ? '#726147' : segH < 0.33 ? '#65553d' : '#6c5b42';
          const gx = (ground(mid[0] + 50, mid[1]) - ground(mid[0] - 50, mid[1])) * 0.01;
          const rShade = Math.max(0.8, Math.min(1, 0.94 + gx + (segH - 0.5) * 0.06));

          poly([P(k, -43), P(e, -43), P(e, -32), P(k, -32)], '#524d34', rShade);
          poly([P(k, 32), P(e, 32), P(e, 43), P(k, 43)], '#524d34', rShade);
          poly([P(k, -34), P(e, -34), P(e, 34), P(k, 34)], roadCol, rShade);
          poly([P(k, -6), P(e, -6), P(e, 6), P(k, 6)], '#7c6b4f', rShade);
          for (const o of [-16, 16]) {
            poly([P(k, o - 5.5), P(e, o - 5.5), P(e, o + 5.5), P(k, o + 5.5)], '#4c3f2c', rShade);
            poly(
              [
                P(k, o + (o < 0 ? -6.5 : 4.5)),
                P(e, o + (o < 0 ? -6.5 : 4.5)),
                P(e, o + (o < 0 ? -4.5 : 6.5)),
                P(k, o + (o < 0 ? -4.5 : 6.5)),
              ],
              '#7d6c50',
              rShade
            );
          }
          const mdx = mid[0] - cam.x;
          const mdy = mid[1] - cam.y;
          if (mdx * mdx + mdy * mdy < 1102500) {
            if (segH > 0.72) {
              const px = mid[0] + nxx * ((segH - 0.85) * 32);
              const py = mid[1] + nyy * ((segH - 0.85) * 32);
              poly(
                RING_7_PUDDLE.map(([ux, uy]) => [px + ux * 11, py + uy * 6, 0.34]),
                '#4a4e47',
                0.95
              );
            } else if (segH < 0.38) {
              const gx0 = mid[0] + nxx * 9;
              const gy0 = mid[1] + nyy * 9;
              poly(
                [
                  [gx0 - 6, gy0 - 3, 0.33],
                  [gx0 + 5, gy0 - 4, 0.33],
                  [gx0 + 7, gy0 + 3, 0.33],
                  [gx0 - 4, gy0 + 4, 0.33],
                ],
                '#564733',
                rShade
              );
            }
          }
        }
        if (near(b[0], b[1], 1800)) {
          poly(
            RING_8.map(([ux, uy]) => [b[0] + ux * 35, b[1] + ux * 0 + uy * 35, 0.28]),
            '#6c5b42',
            0.96
          );
        }
      });
    }

    // Río central diagonal (NO -> SE) con riberas de barro y corriente animada
    if (!s.camp) {
      const camS = (cam.x + cam.y) * 0.5;
      const rStep = 140;
      const sMin = Math.max(-500, Math.floor((camS - 2350) / rStep) * rStep);
      const sMax = Math.min(MAP_W + 500, camS + 2350);
      const waveShift = Math.sin(nowSec * 1.4) * 8;
      for (let sVal = sMin; sVal < sMax; sVal += rStep) {
        const c0 = riverCenterAt(sVal);
        const c1 = riverCenterAt(sVal + rStep);
        const mxR = (c0.x + c1.x) * 0.5;
        const myR = (c0.y + c1.y) * 0.5;
        if (!near(mxR, myR, 2350)) continue;
        const u0x = Math.cos(c0.angle);
        const u0y = Math.sin(c0.angle);
        const u1x = Math.cos(c1.angle);
        const u1y = Math.sin(c1.angle);
        const bankW = RIVER_HALF_W + 34;
        const watW = RIVER_HALF_W;
        poly(
          [
            [c0.x - u0x * bankW, c0.y - u0y * bankW, 0.8],
            [c0.x - u0x * watW, c0.y - u0y * watW, 1.8],
            [c1.x - u1x * watW, c1.y - u1y * watW, 1.8],
            [c1.x - u1x * bankW, c1.y - u1y * bankW, 0.8],
          ],
          '#695e44',
          0.94
        );
        poly(
          [
            [c0.x + u0x * watW, c0.y + u0y * watW, 1.8],
            [c0.x + u0x * bankW, c0.y + u0y * bankW, 0.8],
            [c1.x + u1x * bankW, c1.y + u1y * bankW, 0.8],
            [c1.x + u1x * watW, c1.y + u1y * watW, 1.8],
          ],
          '#695e44',
          0.94
        );
        const rShade = 0.88 + 0.08 * Math.sin(sVal * 0.008 + nowSec * 1.6);
        poly(
          [
            [c0.x - u0x * watW, c0.y - u0y * watW, 2.2],
            [c0.x, c0.y, 7.6],
            [c1.x, c1.y, 7.6],
            [c1.x - u1x * watW, c1.y - u1y * watW, 2.2],
          ],
          '#295267',
          rShade
        );
        poly(
          [
            [c0.x, c0.y, 7.6],
            [c0.x + u0x * watW, c0.y + u0y * watW, 2.2],
            [c1.x + u1x * watW, c1.y + u1y * watW, 2.2],
            [c1.x, c1.y, 7.6],
          ],
          '#2f5d74',
          rShade
        );
        const wOff = ((Math.round(sVal / rStep) % 2) === 0 ? 1 : -1) * 32 + waveShift;
        poly(
          [
            [c0.x + u0x * (wOff - 7), c0.y + u0y * (wOff - 7), 7.8],
            [c0.x + u0x * (wOff + 7), c0.y + u0y * (wOff + 7), 7.8],
            [c1.x + u1x * (wOff + 7), c1.y + u1y * (wOff + 7), 7.8],
            [c1.x + u1x * (wOff - 7), c1.y + u1y * (wOff - 7), 7.8],
          ],
          '#4e7e94',
          0.96,
          0.48
        );
      }
    }
    paint();

    g.fillStyle = cachedHazeGrad;
    g.fillRect(-20, horizonY - 10, W_CV + 40, 68);

    // 3 puentes destruibles sobre el río central
    if (!s.camp) {
      for (const br of s.bridges) {
        if (!near(br.x, br.y, Math.max(1950, wallMaxDist))) continue;
        const caB = Math.cos(br.angle);
        const saB = Math.sin(br.angle);
        const bPt = (f: number, l: number): [number, number] => [
          br.x + caB * f - saB * l,
          br.y + saB * f + caB * l,
        ];
        group = Math.hypot(br.x - cam.x, br.y - cam.y, 80) - 20;
        layer = 1;
        // Estribos de piedra en ambas orillas
        for (const endSign of [-1, 1]) {
          const [ex, ey] = bPt(endSign * (br.length * 0.5 - 14), 0);
          box(ex, ey, br.angle, 38, br.width + 18, 0, 11.5, '#736d60');
        }
        // Pilares intermedios
        for (const pF of [-64, 64]) {
          for (const pL of [-36, 36]) {
            const [px, py] = bPt(pF, pL);
            box(px, py, br.angle, 22, 16, 0, 10.5, '#625c52');
          }
        }
        if (!br.destroyed) {
          layer = 2;
          box(br.x, br.y, br.angle, br.length - 12, br.width, 8.5, 4.5, '#6a5d48');
          box(br.x, br.y, br.angle, br.length - 16, br.width - 16, 13, 1.4, '#7e6b4e');
          layer = 3;
          for (const sideSign of [-1, 1]) {
            const [rx, ry] = bPt(0, sideSign * (br.width * 0.5 - 4));
            box(rx, ry, br.angle, br.length - 18, 5, 13, 7.2, '#575247');
          }
          if (br.demoProg > 0) {
            const blink = Math.sin(nowSec * 12) > 0;
            for (const pF of [-42, 42]) {
              const [dx, dy] = bPt(pF, 0);
              box(dx, dy, br.angle, 9, 9, 13.5, 4, blink ? '#ef4444' : '#f59e0b');
            }
          }
        } else {
          layer = 2;
          for (const endSign of [-1, 1]) {
            const [sx0, sy0] = bPt(endSign * 132, 0);
            box(sx0, sy0, br.angle + endSign * 0.06, 58, br.width - 4, 6.5, 4.5, '#584e40');
          }
          for (const deb of [-38, 12, 54]) {
            const [dx, dy] = bPt(deb, deb * 0.25);
            box(dx, dy, br.angle + deb * 0.04, 34, 24, 1, 3.5, '#3b3329');
          }
        }
        group = null;
        layer = 0;
      }
    }

    for (const o of s.walls) {
      const [x, y, w, h] = o;
      const cx = x + w / 2;
      const cy = y + h / 2;
      if (!near(cx, cy, wallMaxDist)) continue;
      const dHouse = Math.hypot(cx - cam.x, cy - cam.y, 60);
      group = dHouse - 25;
      if (o.hp <= 0) {
        layer = 1;
        box(x + 8, y + 8, 0.08, 14, 14, 0, 14, '#7d7365');
        box(x + w - 8, y + h - 8, -0.08, 14, 14, 0, 11, '#756b5e');
        box(x + w - 9, y + 9, 0.25, 11, 11, 0, 7, '#665c50');
        box(cx, cy, 0.42, Math.min(w, h) * 0.7, 4, 0, 4.5, '#2b241d');
        for (let i = 0; i < 6; i++) {
          box(
            x + 8 + ((i * 29) % Math.max(12, w - 16)),
            y + 8 + ((i * 19) % Math.max(12, h - 16)),
            i * 0.65,
            14,
            11,
            0,
            4 + (i % 3) * 3.5,
            i % 2 ? '#6d6258' : '#8a7a68'
          );
        }
        group = null;
        layer = 0;
        continue;
      }

      // Intact or damaged Norman farmhouse
      layer = 1;
      box(cx, cy, 0, w + 3, h + 3, 0, 7, '#7e7669'); // stone plinth

      layer = 2;
      const wallCol = o.hp === 2 ? '#c7bca4' : '#9c8f7a';
      box(cx, cy, 0, w, h, 7, 29, wallCol); // limewashed plaster core

      if (dHouse < 1300) {
        layer = 3;
        const beamCol = '#4d3826';
        // Horizontal colombage timber belts
        box(cx, cy, 0, w + 1.4, h + 1.4, 20.5, 2.4, beamCol);
        box(cx, cy, 0, w + 1.4, h + 1.4, 33.4, 2.6, beamCol);
        // Corner vertical oak posts
        for (const px of [x + 1, x + w - 1]) {
          for (const py of [y + 1, y + h - 1]) {
            box(px, py, 0, 2.8, 2.8, 7, 29, beamCol);
          }
        }
        // Timber plank door & stone doorstep on south/north facades
        box(cx, y - 0.6, 0, 11, 1.8, 7, 16.5, '#5c432c');
        box(cx, y - 1.6, 0, 13, 3.2, 0, 7, '#877f71');

        // Shuttered dark glass windows on long/short facades
        if (w >= 46) {
          for (const wx of [x + w * 0.28, x + w * 0.72]) {
            box(wx, y - 0.5, 0, 8.5, 1.4, 23, 8.2, '#1d2428');
            box(wx, y + h + 0.5, 0, 8.5, 1.4, 23, 8.2, '#1d2428');
            box(wx - 6.0, y - 0.6, 0, 3.0, 1.4, 22.8, 8.6, '#546153');
            box(wx + 6.0, y - 0.6, 0, 3.0, 1.4, 22.8, 8.6, '#546153');
          }
        }
        for (const wy of [cy]) {
          box(x - 0.5, wy, 0, 1.4, 8.5, 23, 8.2, '#1d2428');
          box(x + w + 0.5, wy, 0, 1.4, 8.5, 23, 8.2, '#1d2428');
        }
      }

      // Overhanging clay-tile gable roof + ridge beam + stone chimney
      layer = 4;
      const A = [x - 4, y - 4, 36];
      const B = [x + w + 4, y - 4, 36];
      const C = [x + w + 4, y + h + 4, 36];
      const D = [x - 4, y + h + 4, 36];
      const R = [x + 6, cy, 58];
      const S = [x + w - 6, cy, 58];
      solid([A, B, S, R], [D, C, S, R], mapDef.houseRoof);
      box(cx, cy, 0, Math.max(10, w - 11), 4.5, 56.5, 3, '#573328');
      box(x + w * 0.25, y + h * 0.28, 0, 8.5, 8.5, 44, 18, '#7a7064');
      box(x + w * 0.25, y + h * 0.28, 0, 10.5, 10.5, 61.5, 2.2, '#5a5248');
      group = null;
      layer = 0;
    }

    for (const tr of trees) {
      if (s.camp || !near(tr.x, tr.y, treeMaxDist)) continue;
      const sc = Math.max(0.85, Math.min(1.45, tr.h / 42));
      const trunkH = 18 * sc;
      const trunkCol = tr.birch ? '#d8d4ca' : mapDef.winter ? '#6a6258' : '#59422e';
      box(tr.x, tr.y, 0, 6 * sc, 6 * sc, 0, trunkH, trunkCol);
      if (tr.birch) {
        box(tr.x, tr.y, 0.2, 6.4 * sc, 6.4 * sc, trunkH * 0.45, 2.2 * sc, '#2b2b29');
      }
      box(tr.x, tr.y, 0.4, 27 * sc, 27 * sc, trunkH - 2, 18 * sc, mapDef.treeLeafDark);
      box(tr.x, tr.y, 0.95, 17 * sc, 17 * sc, trunkH + 14 * sc, 14 * sc, mapDef.winter ? '#dde6eb' : mapDef.treeLeafLight);
    }

    // 3D snowdrifts on winter Eastern Front maps
    if (mapDef.winter && !s.camp) {
      for (const sd of snowDrifts) {
        if (!near(sd.x, sd.y, 1300)) continue;
        box(sd.x, sd.y, 0.4, sd.r * 1.4, sd.r * 0.9, 0, sd.h, '#d9e2e7');
      }
    }

    const placeProp = <U extends number[]>(list: [number, number, number, ...U][], fn: (X: number, Y: number, a: number, flag?: U[0]) => void) => {
      for (const item of list) {
        const X = nx(item[0]);
        const Y = ny(item[1]);
        if (near(X, Y, 1300)) fn(X, Y, -item[2], item[3] as U[0] | undefined);
      }
    };
    const off = (X: number, Y: number, a: number, f: number, l: number): [number, number] => [
      X + Math.cos(a) * f - Math.sin(a) * l,
      Y + Math.sin(a) * f + Math.cos(a) * l,
    ];
    placeProp(hedgehogs, (X, Y, a) => {
      for (const q of [0, 1.05, 2.1]) box(X, Y, a + q, 18, 2.5, 3, 3, '#33383b');
      box(X, Y, a, 3, 3, 0, 12, '#2c3033');
    });
    placeProp(traps, (X, Y, a) => {
      const [x1, y1] = off(X, Y, a, 0, 8);
      box(x1, y1, a, 42, 16, 0, 0.6, '#382d20');
      const [x2, y2] = off(X, Y, a, 0, -6);
      box(x2, y2, a, 41, 8, 0, 7, '#998b6f');
    });
    placeProp(barricades, (X, Y, a) => {
      box(X, Y, a, 34, 7, 0, 6, '#998b6f');
      box(X, Y, a, 33, 2.5, 6, 2.5, '#4d3723');
    });
    placeProp(trenches, (X, Y, a) => {
      box(X, Y, a, 55, 13, 0, 0.6, '#382d20');
      const [x1, y1] = off(X, Y, a, 0, -8);
      box(x1, y1, a, 56, 6, 0, 6, '#998b6f');
    });
    for (const [hx, hz0, r, truck] of hulks) {
      const X = nx(hx);
      const Y = ny(hz0);
      if (!near(X, Y, 1300)) continue;
      const a = -r;
      for (const q of [-7, 7]) {
        const [x1, y1] = off(X, Y, a, 0, q);
        box(x1, y1, a, 29, 3, 0, 4, '#1e1d1b');
      }
      box(X, Y, a, 30, 13, 3, 7, '#2d2a26');
      const [tx, ty] = off(X, Y, a, truck ? 9 : -1, 0);
      box(tx, ty, a + (truck ? 0 : 0.35), 11, 11, 10, truck ? 8 : 5, '#3b332b');
    }

    for (const cp of camps) {
      if (!near(cp.x, cp.y, 1600)) continue;
      const cloth = cp.german ? '#6b705e' : '#5c6b43';
      const roof = cp.german ? '#45493e' : '#3f4a2e';
      for (const [ox, oy, r] of [
        [-24, -20, 0.35],
        [24, 20, -0.25],
        [-34, -8, 0.15],
        [8, 34, -0.4],
      ]) {
        box(cp.x + ox * NS, cp.y + oy * NS, -r, 34, 48, 0, 11, cloth);
        box(cp.x + ox * NS, cp.y + oy * NS, -r, 22, 50, 11, 8, roof);
      }
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const d = (30 + (i % 2) * 4) * NS;
        const exit = cp.german ? Math.PI * 0.75 : -Math.PI / 4;
        if (Math.cos(a - exit) > 0.85) continue;
        box(cp.x + Math.cos(a) * d, cp.y + Math.sin(a) * d, a + Math.PI / 2, 26, 7, 0, 7, '#9c8e72');
      }
      for (const [ox, oy] of cp.german
        ? [
            [16, 8],
            [-14, -24],
          ]
        : [
            [-16, -8],
            [14, 24],
          ]) {
        box(cp.x + ox * NS, cp.y + oy * NS, 0.3, 18, 14, 0, 9, '#7d5d3b');
      }
      const tx = cp.x + (cp.german ? 26 : -26) * NS;
      const ty = cp.y + (cp.german ? -24 : 24) * NS;
      box(tx, ty, 0, 17, 17, 0, 45, '#543c26');
      drawBaseEquipment(
        cp.x,
        cp.y,
        cp.german ? Math.PI * 0.75 : -Math.PI / 4,
        cp.german,
        nowSec * 60,
        !cp.german && mapDef.theater === 'east'
      );
    }

    const soldier = (
      x: number,
      y: number,
      a: number,
      uniform: string,
      helmet: string,
      step: number,
      dead: boolean,
      prone: boolean,
      far = false,
      fStyle: 'us' | 'german' | 'soviet' = 'us'
    ) => {
      if (dead) return;
      group = Math.hypot(x - cam.x, y - cam.y, 70) - (prone ? 22 : 0);
      layer = 11;
      if (far) {
        box(x, y, a, 3.8, 4.6, 0, prone ? 5 : 13.5, uniform);
        box(x, y, a, 2.8, 2.8, prone ? 5 : 13.5, 3, helmet);
        group = null;
        layer = 0;
        return;
      }
      figure(x, y, 0, a, uniform, prone ? 'sit' : 'run', (step || 0) * 0.28, 9.8, true, helmet, fStyle);
      if (!prone) {
        box(x - Math.cos(a) * 1.9, y - Math.sin(a) * 1.9, a, 1.7, 2.6, 8.8, 2.8, '#5b5038');
        box(
          x - Math.cos(a) * 2.1 + Math.sin(a) * 1.4,
          y - Math.sin(a) * 2.1 - Math.cos(a) * 1.4,
          a,
          0.9,
          1.1,
          7.8,
          1.5,
          '#88734b'
        );
      }
      group = null;
      layer = 0;
    };

    const isEastMap = mapDef.theater === 'east';
    for (const st of s.infantry) {
      if (!near(st.x, st.y, 900)) continue;
      const alliedFaction = st.ally === (getFaction(s.side) === 0);
      const fStyle: 'us' | 'german' | 'soviet' = alliedFaction ? (isEastMap ? 'soviet' : 'us') : 'german';
      const uCol = fStyle === 'soviet' ? '#7a7048' : fStyle === 'german' ? '#565e54' : '#7d704a';
      const hCol = fStyle === 'soviet' ? '#495434' : fStyle === 'german' ? '#323839' : '#455232';
      const far = Math.hypot(st.x - cam.x, st.y - cam.y) > 420;
      soldier(st.x, st.y, st.a, uCol, hCol, st.step, st.dead, st.down > 0 && st.run <= 0, far, fStyle);
    }
    for (const cp of camps) {
      if (!near(cp.x, cp.y, 900)) continue;
      const far = Math.hypot(cp.x - cam.x, cp.y - cam.y) > 520;
      const fStyle: 'us' | 'german' | 'soviet' = cp.german ? 'german' : isEastMap ? 'soviet' : 'us';
      const uCol = fStyle === 'soviet' ? '#7a7048' : fStyle === 'german' ? '#545e56' : '#666e4e';
      const hCol = fStyle === 'soviet' ? '#495434' : fStyle === 'german' ? '#3b423c' : '#455232';
      for (const [x, y, a] of [
        [-4.8, -13.2, 0.3],
        [-7.4, -12.8, -0.6],
        [5.8, 11.4, -0.5],
        [12.4, -8.2, 0.9],
        [-11.5, 9.5, 1.8],
        [0.5, -5.5, 0.1],
        [-14, -9.5, 0.7],
      ]) {
        soldier(cp.x + x * NS, cp.y + y * NS, -a, uCol, hCol, 0, false, false, far, fStyle);
      }
    }
    for (const v of greenery) {
      if (!s.camp && near(v.x, v.y, greeneryMaxDist)) {
        box(v.x, v.y, v.a, v.l, v.w, 0, v.h, mapDef.winter ? '#adb7bc' : v.c);
      }
    }

    if (s.camp) campScene(s);
    if (inBaseRepairView) drawBaseRepairCrew(s);
    if (bivouacOrbit) drawBivouacCamp(s);
    if (postBattleOrbit) drawPostBattleCeremony(s);
    for (const t of [s.me, ...s.allies, ...s.foes]) {
      if (!t || t.dead) continue;
      if (t === s.me && s.zoomView && !inBaseRepairView) continue;
      if (s.camp && t !== s.me && !(t.slot && t.slot[1] < 0)) continue;
      if (t !== s.me && !near(t.x, t.y, unitMaxDist)) continue;
      tankModel(t, s, unitMaxDist);
    }
    for (const w of s.wrecks) {
      if (!near(w.t.x, w.t.y, unitMaxDist)) continue;
      burn = Math.min(0.68, w.age / 60);
      tankModel(w.t, s, unitMaxDist);
      burn = 0;
      wreckFx(w, s, unitMaxDist);
      w.crew.forEach(crewModel);
    }

    for (const p of s.sparks) {
      if (p.smoke) {
        poly(
          [
            [p.x - 2, p.y, p.z],
            [p.x + 2, p.y, p.z],
            [p.x, p.y, p.z + 3],
          ],
          '#55524c',
          1,
          Math.min(0.5, p.life / 15)
        );
      } else {
        box(p.x, p.y, 0, 2.5, 2.5, p.z, 2.5, '#ffae34');
      }
    }
    paint();

    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    const streak = (a: number[], b: number[], col: string, wd: number, c0: string, c1: string, glow: number) => {
      const p1 = toCam(a);
      const p2 = toCam(b);
      if (!Number.isFinite(p1[2]) || !Number.isFinite(p2[2]) || p1[2] < 8 || p2[2] < 8) return;
      const x1 = CX + (p1[0] * fov) / p1[2];
      const y1 = hz + (p1[1] * fov) / p1[2];
      const x2 = CX + (p2[0] * fov) / p2[2];
      const y2 = hz + (p2[1] * fov) / p2[2];
      const gr = g.createLinearGradient(x1, y1, x2, y2);
      gr.addColorStop(0, c0);
      gr.addColorStop(1, c1);
      g.strokeStyle = gr;
      g.lineWidth = wd;
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();
      const rr = Math.max(3, (glow * fov) / p2[2]);
      const hg = g.createRadialGradient(x2, y2, 0, x2, y2, rr);
      hg.addColorStop(0, col);
      hg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = hg;
      g.beginPath();
      g.arc(x2, y2, rr, 0, 7);
      g.fill();
    };
    for (const tr of s.tracers) {
      const lenMul = tr.cal50 ? 2.8 : 2.2;
      const tx0 = tr.x - tr.vx * lenMul;
      const ty0 = tr.y - tr.vy * lenMul;
      const tz0 = Math.max(0.4, tr.z - tr.vz * lenMul - ground(tx0, ty0));
      const tz1 = Math.max(0.4, tr.z - ground(tr.x, tr.y));
      const bounced = (tr.bounces || 0) > 0;
      if (tr.cal50) {
        streak(
          [tx0, ty0, tz0],
          [tr.x, tr.y, tz1],
          bounced ? 'rgba(255,230,120,1)' : 'rgba(255,180,65,1)',
          bounced ? 3.5 : 3.2,
          bounced ? 'rgba(255,140,40,0.22)' : 'rgba(255,85,30,0)',
          'rgba(255,238,145,1)',
          bounced ? 10 : 7.5
        );
      } else {
        streak(
          [tx0, ty0, tz0],
          [tr.x, tr.y, tz1],
          bounced ? 'rgba(225,255,95,1)' : tr.mine ? 'rgba(120,255,80,1)' : 'rgba(190,255,70,1)',
          bounced ? 3 : 2.4,
          bounced ? 'rgba(140,255,60,0.18)' : 'rgba(60,255,40,0)',
          bounced ? 'rgba(235,255,140,1)' : 'rgba(150,255,110,1)',
          bounced ? 8 : 5
        );
      }
    }
    for (const q of s.shots) {
      const qx0 = q.x - q.vx * 4;
      const qy0 = q.y - q.vy * 4;
      const qz0 = Math.max(0.5, q.z - q.vz * 4 - ground(qx0, qy0));
      const qz1 = Math.max(0.5, q.z - ground(q.x, q.y));
      const bounced = (q.bounces || 0) > 0;
      streak(
        [qx0, qy0, qz0],
        [q.x, q.y, qz1],
        bounced
          ? 'rgba(255,245,165,1)'
          : q.type === 'HE'
            ? 'rgba(255,150,50,1)'
            : q.rocket
              ? 'rgba(255,200,120,1)'
              : 'rgba(255,235,160,1)',
        bounced ? 3.6 : 3,
        bounced ? 'rgba(255,175,60,0.22)' : 'rgba(255,120,30,0)',
        'rgba(255,250,220,1)',
        bounced ? 12 : 9
      );
    }
    g.restore();

    for (const f of s.flashes) {
      const p = toCam([f.x, f.y, f.z]);
      if (Number.isFinite(p[2]) && p[2] > 8 && f.maxLife > 0) {
        const sx = CX + (p[0] * fov) / p[2];
        const sy = hz + (p[1] * fov) / p[2];
        const sr = ((f.r * fov) / p[2]) * Math.max(0, f.life / f.maxLife);
        if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(sr)) continue;
        const grad = g.createRadialGradient(sx, sy, 1, sx, sy, Math.max(2, sr));
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.4, f.color);
        grad.addColorStop(1, 'rgba(255, 100, 0, 0)');
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = grad;
        g.beginPath();
        g.arc(sx, sy, Math.max(2, sr), 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    }

    // Night ambient darkness tint + warm tank headlights / bivouac campfire glow
    if (nightAmt > 0.05) {
      g.fillStyle = `rgba(6, 12, 26, ${(nightAmt * 0.54).toFixed(3)})`;
      g.fillRect(-20, -20, W_CV + 40, H_CV + 40);
      // Warm glowing headlight beam ahead when engine is running at dusk/night
      if (!s.engineOff && !s.me.dead && !bivouacOrbit && !s.camp && nightAmt > 0.25) {
        const hlX = s.me.x + Math.cos(s.me.a) * 140;
        const hlY = s.me.y + Math.sin(s.me.a) * 140;
        const hp = toCam([hlX, hlY, 8]);
        if (Number.isFinite(hp[2]) && hp[2] > 18) {
          const sx = CX + (hp[0] * fov) / hp[2];
          const sy = hz + (hp[1] * fov) / hp[2];
          const rad = Math.min(340, Math.max(90, (115 * fov) / hp[2]));
          const hg = g.createRadialGradient(sx, sy, 8, sx, sy, rad);
          hg.addColorStop(0, `rgba(255, 224, 152, ${(nightAmt * 0.24).toFixed(2)})`);
          hg.addColorStop(0.55, `rgba(255, 200, 118, ${(nightAmt * 0.1).toFixed(2)})`);
          hg.addColorStop(1, 'rgba(255, 180, 90, 0)');
          g.save();
          g.globalCompositeOperation = 'lighter';
          g.fillStyle = hg;
          g.beginPath();
          g.arc(sx, sy, rad, 0, Math.PI * 2);
          g.fill();
          g.restore();
        }
      }
      // Warm flickering campfire light during bivouac
      if (bivouacOrbit) {
        const ca = Math.cos(s.me.a);
        const sa = Math.sin(s.me.a);
        const fp = toCam([s.me.x + ca * 32 - sa * -52, s.me.y + sa * 32 + ca * -52, 8]);
        if (Number.isFinite(fp[2]) && fp[2] > 10) {
          const sx = CX + (fp[0] * fov) / fp[2];
          const sy = hz + (fp[1] * fov) / fp[2];
          const fr = 195 + Math.sin(nowSec * 9) * 16;
          const fg = g.createRadialGradient(sx, sy, 6, sx, sy, fr);
          fg.addColorStop(0, 'rgba(255, 165, 64, 0.45)');
          fg.addColorStop(0.5, 'rgba(255, 108, 28, 0.16)');
          fg.addColorStop(1, 'rgba(255, 80, 10, 0)');
          g.save();
          g.globalCompositeOperation = 'lighter';
          g.fillStyle = fg;
          g.beginPath();
          g.arc(sx, sy, fr, 0, Math.PI * 2);
          g.fill();
          g.restore();
        }
      }
    } else {
      g.fillStyle = 'rgba(46,44,36,0.16)';
      g.fillRect(-20, -20, W_CV + 40, H_CV + 40);
    }

    const camDelta = Math.atan2(Math.sin(cam.a - lastCamAngle), Math.cos(cam.a - lastCamAngle));
    lastCamAngle = cam.a;
    const panShift = camDelta * fov * 0.6;
    const nearBurning = s.wrecks.some((w) => Math.hypot(w.t.x - cam.x, w.t.y - cam.y) < 550);
    g.save();
    if (mapDef.winter) {
      // Falling Eastern Front winter snow
      for (const fl of snowFlakes) {
        const svx = s.photoMode && s.photoPaused ? 0 : fl.vx;
        const svy = s.photoMode && s.photoPaused ? 0 : fl.vy;
        fl.x = (((fl.x + svx - panShift * 0.8) % W_CV) + W_CV) % W_CV;
        fl.y = (((fl.y + svy) % H_CV) + H_CV) % H_CV;
        g.globalAlpha = fl.a * (1 - nightAmt * 0.35);
        g.fillStyle = '#edf4fa';
        g.beginPath();
        g.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
        g.fill();
      }
    } else {
      for (const m of dustMotes) {
        const dvx = s.photoMode && s.photoPaused ? 0 : m.vx;
        const dvy = s.photoMode && s.photoPaused ? 0 : m.vy;
        m.x = (((m.x + dvx - panShift) % W_CV) + W_CV) % W_CV;
        m.y = (((m.y + dvy) % H_CV) + H_CV) % H_CV;
        g.globalAlpha = m.a;
        g.fillStyle = nearBurning && m.r > 2.0 ? '#ffb668' : '#d6d4c4';
        g.fillRect(m.x, m.y, m.r, m.r);
      }
    }
    g.globalAlpha = 1;
    if (s.flashes.length) {
      const fGlow = Math.min(0.14, s.flashes.length * 0.025);
      g.fillStyle = `rgba(255, 195, 115, ${fGlow})`;
      g.fillRect(-20, -20, W_CV + 40, H_CV + 40);
    }
    if (!s.zoomView && !s.camp) {
      const qDmg = s.me.maxHp ? Math.round(Math.max(0, 1 - Math.max(0, s.me.hp) / s.me.maxHp) * 16) : 0;
      if (qDmg !== cachedVigDmg || !cachedVigGrad) {
        cachedVigDmg = qDmg;
        const vig = g.createRadialGradient(CX, CY, H_CV * 0.36, CX, CY, W_CV * 0.66);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, `rgba(10, 12, 9, ${0.26 + qDmg * 0.01})`);
        cachedVigGrad = vig;
      }
      g.fillStyle = cachedVigGrad;
      g.fillRect(-20, -20, W_CV + 40, H_CV + 40);
    }
    if (grainPattern) {
      g.globalAlpha = s.zoomView ? 0.055 : 0.04;
      g.fillStyle = grainPattern;
      g.fillRect(-20, -20, W_CV + 40, H_CV + 40);
    }
    g.restore();

    if (!s.me.dead && s.deco.name) {
      const pz = makePose(s.me, MODELS[s.side || 0], () => 0);
      const A = toCam(pz('gun', 1.7, 2.3, 0, 1));
      const B = toCam(pz('gun', 2.95, 2.3, 0, 1));
      if (A[2] > 8 && B[2] > 8) {
        const ax = CX + (A[0] * fov) / A[2];
        const ay = hz + (A[1] * fov) / A[2];
        const bx = CX + (B[0] * fov) / B[2];
        const by = hz + (B[1] * fov) / B[2];
        const len = Math.hypot(bx - ax, by - ay);
        if (len > 14) {
          let an = Math.atan2(by - ay, bx - ax);
          if (Math.abs(an) > Math.PI / 2) an += Math.PI;
          g.save();
          g.translate((ax + bx) / 2, (ay + by) / 2);
          g.rotate(an);
          g.font = `bold ${Math.max(5, Math.min(26, len / (s.deco.name.length * 0.62)))}px system-ui`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillStyle = '#e8e4d0';
          g.fillText(s.deco.name, 0, 0);
          g.restore();
        }
      }
    }

    if (apply2DRoll) {
      g.restore();
    }

    if (
      s.side !== null &&
      !s.camp &&
      !s.photoMode &&
      !postBattleOrbit &&
      !bivouacOrbit &&
      !inBaseRepairView &&
      !s.me.dead &&
      !(s.binocularView && s.hatchOpen && (s.me.hatch || 0) > 0.85)
    ) {
      let drew3D = false;
      if (interior3d && !s.zoomView) {
        try {
          const reloadProg = s.me.cool > 0 && s.me.maxCool > 0 ? 1 - s.me.cool / s.me.maxCool : 0;
          interior3d.draw(
            g,
            s.side || 0,
            s.me.t - cam.a,
            s.freeCam || s.rightLook ? s.lookP : 0,
            activeStation === 'commander' ? s.me.hatch || 0 : 0,
            s.me.el || 0,
            s.me.rec || 0,
            camMotion ? camMotion.offsetX : 0,
            camMotion ? camMotion.offsetY : 0,
            camMotion ? camMotion.offsetZ : 0,
            camMotion ? camMotion.rollZ : 0,
            camMotion ? camMotion.pitchOff : 0,
            binoActive ? 680 : 400 + (camMotion ? camMotion.fovBoost : 0),
            s.me.a - cam.a,
            s.me.t - (s.me.m2Yaw ?? s.me.t),
            s.me.m2El ?? 0,
            s.me.m2Rec ?? 0,
            activeStation,
            reloadProg,
            s.steerVal ?? 0,
            s.hullMgRec ?? 0
          );
          drew3D = true;
        } catch {
          drew3D = false;
        }
      }
      if (drew3D) {
        if (s.recoilHaze > 0.03) {
          g.fillStyle = `rgba(190,175,150,${s.recoilHaze * 0.3})`;
          g.fillRect(0, 0, W_CV, H_CV);
        }
      } else {
        drawTankInterior(s);
        drawCommander(s);
      }

      if (s.veh.optics < 85 && !s.zoomView) {
        const dmgRatio = Math.max(0, Math.min(1, (85 - s.veh.optics) / 85));
        const crackedBad = s.veh.optics < 40;
        g.save();
        g.fillStyle = `rgba(12, 14, 12, ${crackedBad ? 0.32 : 0.1 + dmgRatio * 0.14})`;
        g.fillRect(0, 0, W_CV, H_CV);
        const origins: [number, number][] = crackedBad
          ? [
              [CX - 180, CY - 95],
              [CX + 165, CY + 85],
            ]
          : [[CX - 195, CY - 105]];
        for (const [ox, oy] of origins) {
          g.strokeStyle = `rgba(235, 242, 248, ${0.42 + dmgRatio * 0.35})`;
          g.lineWidth = crackedBad ? 1.8 : 1.1;
          for (let ray = 0; ray < 9; ray++) {
            const ang = ray * 0.72 + (ox > CX ? 0.4 : 0);
            const len = (crackedBad ? 190 : 105) + (ray % 3) * 45;
            g.beginPath();
            g.moveTo(ox, oy);
            g.lineTo(ox + Math.cos(ang) * len * 0.55, oy + Math.sin(ang) * len * 0.55);
            g.lineTo(ox + Math.cos(ang + 0.12) * len, oy + Math.sin(ang + 0.12) * len);
            g.stroke();
          }
        }
        g.restore();
      }
    }

    if (!s.me.dead && !s.camp && !s.photoMode && !inBaseRepairView) {
      const lookingUpDown = (s.freeCam || s.rightLook) && Math.abs(s.lookP) > 0.25;
      if (!s.zoomView && !s.hatchOpen && !s.binocularView && !lookingUpDown && Math.cos(s.me.t - cam.a) > 0.6) {
        const [cx, cy] = sight(s, s.aim, s.elAim, camView, hz);
        const [ox, oy] = sight(s, s.me.t, s.me.el, camView, hz);
        g.lineWidth = 2;
        g.strokeStyle = '#fff';
        g.beginPath();
        g.moveTo(cx - 10, cy);
        g.lineTo(cx + 10, cy);
        g.moveTo(cx, cy - 10);
        g.lineTo(cx, cy + 10);
        g.stroke();
        g.strokeStyle = s.me.cool > 0 ? '#ff6a4a' : '#7ae582';
        g.beginPath();
        g.arc(ox, oy, 12, 0, 7);
        g.stroke();
      }

      const reloadPct = s.me.cool > 0 ? Math.max(0, 1 - s.me.cool / (s.me.maxCool || 100)) : 1;
      g.fillStyle = 'rgba(0,0,0,0.7)';
      g.fillRect(CX - 80, H_CV - 32, 160, 18);
      g.fillStyle = reloadPct >= 1 ? '#7ae582' : '#f77f00';
      g.fillRect(CX - 78, H_CV - 30, 156 * reloadPct, 14);
      g.fillStyle = '#fff';
      g.font = 'bold 11px monospace';
      g.textAlign = 'center';
      g.fillText(
        reloadPct >= 1 ? `${L('LISTO', 'READY')} [${s.ammoType}]` : `${L('RECARGANDO', 'RELOADING')} ${s.ammoType}...`,
        CX,
        H_CV - 19
      );
      if (s.side === 2) {
        g.fillStyle = 'rgba(0,0,0,0.68)';
        g.fillRect(CX - 80, H_CV - 50, 160, 15);
        g.fillStyle = s.veh.mg > 0 ? '#ffd166' : '#ff6a4a';
        g.font = 'bold 10px monospace';
        g.fillText(`M2 .50 CAL [G]: ${s.veh.mg}`, CX, H_CV - 39);
      }
    }
    g.restore();

    const showMapOverlay = !s.camp && !s.me.dead && !s.over && s.battleMapVisible;
    if (!s.photoMode && !showMapOverlay && !inBaseRepairView) drawBinoculars(s);

    const showCompassHud =
      !s.photoMode &&
      !s.camp &&
      !s.me.dead &&
      !s.over &&
      !s.battleMapVisible &&
      s.side !== null &&
      !(s.binocularView && s.hatchOpen && (s.me.hatch || 0) > 0.85);

    if (showCompassHud) {
      g.save();
      g.fillStyle = 'rgba(6, 8, 7, 0.74)';
      g.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      g.lineWidth = 1;
      g.beginPath();
      g.roundRect(10, 44, 244, 56, 7);
      g.fill();
      g.stroke();
      g.fillStyle = '#ffffff';
      g.font = 'bold 12px monospace';
      g.textAlign = 'left';
      g.fillText(`AP ${s.veh.ap}  HE ${s.veh.he}  MG ${s.veh.mg}`, 18, 61);
      const kmh = Math.round(Math.abs(s.me.speed || 0) * 33);
      const concealedPct = Math.round(((s.me.concealed || 0) / 0.64) * 100);
      const stealthTag = concealedPct >= 25 ? ` · ${L('Oculto', 'Hidden')} ${concealedPct}%` : '';
      g.fillStyle = s.fast ? '#facc15' : concealedPct >= 25 ? '#9fe7a0' : '#e2e8f0';
      g.fillText(`${kmh} km/h${s.fast ? ' ▶▶ x4' : stealthTag}`, 18, 77);
      g.font = 'bold 10.5px monospace';
      const fuelCol = s.veh.fuel < 22 ? '#f87171' : '#93c5fd';
      const trkCol = s.veh.tracks < 25 ? '#f87171' : s.veh.tracks < 85 ? '#fbbf24' : '#a7f3d0';
      const optCol = s.veh.optics < 40 ? '#f87171' : s.veh.optics < 85 ? '#fbbf24' : '#a7f3d0';
      g.fillStyle = fuelCol;
      g.fillText(`${L('Comb', 'Fuel')} ${Math.round(s.veh.fuel)}%`, 18, 92);
      g.fillStyle = trkCol;
      g.fillText(`${L('Oru', 'Trk')} ${Math.round(s.veh.tracks)}%`, 98, 92);
      g.fillStyle = optCol;
      g.fillText(`${L('Vis', 'Opt')} ${Math.round(s.veh.optics)}%`, 172, 92);
      g.restore();
      drawOrientation(s.me, 54, 152, 38, s.side === 3);
    }

    const showBattleMap = !s.photoMode && !s.camp && s.battleMapVisible && !s.me.dead && !s.over;
    if (showBattleMap) {
      const bm = battleMapBounds();
      const bmW = bm.mapW;
      const bmH = bm.mapH;
      const bmX = bm.mapX;
      const bmY = bm.mapY;
      const bx = (x: number) => bmX + (x / MAP_W) * bmW;
      const by = (y: number) => bmY + (y / MAP_H) * bmH;
      const bmSheetX = 122;
      const bmSheetY = 36;
      const bmSheetW = 716;
      const bmSheetH = 442;

      const secCounts = countSectorOwnership(s.sectors);
      const alliedSecPct = Math.round((secCounts.allied / Math.max(1, s.sectors.length)) * 100);
      const axisSecPct = Math.round((secCounts.axis / Math.max(1, s.sectors.length)) * 100);
      const remSec = Math.max(0, Math.ceil(s.matchTimeLeft / 60));
      const mmStr = String(Math.floor(remSec / 60)).padStart(2, '0');
      const ssStr = String(remSec % 60).padStart(2, '0');

      g.save();
      g.fillStyle = 'rgba(0, 0, 0, 0.52)';
      g.fillRect(0, 0, W_CV, H_CV);

      g.fillStyle = 'rgba(0, 0, 0, 0.42)';
      g.fillRect(bmSheetX + 5, bmSheetY + 5, bmSheetW, bmSheetH);
      g.fillStyle = '#e7dfc2';
      g.fillRect(bmSheetX, bmSheetY, bmSheetW, bmSheetH);
      g.strokeStyle = '#3d311f';
      g.lineWidth = 2.2;
      g.strokeRect(bmSheetX, bmSheetY, bmSheetW, bmSheetH);

      g.fillStyle = '#251d12';
      g.font = 'bold 11.5px monospace';
      g.textAlign = 'left';
      g.fillText(L('MAPA DEL FRENTE · SECTORES DE INVASIÓN (M)', 'FRONT LINE MAP · INVASION SECTORS (M)'), bmX, bmSheetY + 18);

      g.fillStyle = '#dcd4b4';
      g.fillRect(bmX, bmY, bmW, bmH);

      const bCw = bmW / MAP_COLS;
      const bCh = bmH / MAP_ROWS;

      // 49 Invasion Sector tiles
      for (const sec of s.sectors) {
        const sx = bmX + sec.col * bCw;
        const sy = bmY + sec.row * bCh;
        if (sec.owner === 1) {
          g.fillStyle = 'rgba(37, 99, 235, 0.28)';
          g.fillRect(sx, sy, bCw, bCh);
        } else if (sec.owner === -1) {
          g.fillStyle = 'rgba(220, 38, 38, 0.28)';
          g.fillRect(sx, sy, bCw, bCh);
        } else if (sec.prog > 10) {
          g.fillStyle = 'rgba(59, 130, 246, 0.13)';
          g.fillRect(sx, sy, bCw, bCh);
        } else if (sec.prog < -10) {
          g.fillStyle = 'rgba(239, 68, 68, 0.13)';
          g.fillRect(sx, sy, bCw, bCh);
        } else {
          g.fillStyle = 'rgba(202, 165, 68, 0.14)';
          g.fillRect(sx, sy, bCw, bCh);
        }

        if (Math.abs(sec.prog) > 8 && Math.abs(sec.prog) < 96) {
          const bw = bCw - 10;
          g.fillStyle = 'rgba(15, 18, 14, 0.55)';
          g.fillRect(sx + 5, sy + bCh - 6, bw, 3);
          g.fillStyle = sec.prog >= 0 ? '#60a5fa' : '#f87171';
          g.fillRect(sx + 5, sy + bCh - 6, (bw * Math.abs(sec.prog)) / 100, 3);
        }
      }

      if (s.driverRoute?.cell) {
        const { col, row } = s.driverRoute.cell;
        g.fillStyle = 'rgba(217, 166, 46, 0.28)';
        g.fillRect(bmX + col * bCw, bmY + row * bCh, bCw, bCh);
      }
      if (s.mapHoverCell) {
        const { col, row } = s.mapHoverCell;
        g.fillStyle = 'rgba(37, 99, 235, 0.16)';
        g.fillRect(bmX + col * bCw, bmY + row * bCh, bCw, bCh);
        g.strokeStyle = 'rgba(29, 78, 216, 0.85)';
        g.lineWidth = 1.6;
        g.strokeRect(bmX + col * bCw + 1, bmY + row * bCh + 1, bCw - 2, bCh - 2);
      }

      // Radio HQ order highlight
      {
        const rx = bmX + s.radioOrder.targetCol * bCw;
        const ry = bmY + s.radioOrder.targetRow * bCh;
        g.save();
        g.strokeStyle = '#d97706';
        g.lineWidth = 2.2;
        g.setLineDash([4, 3]);
        g.strokeRect(rx + 3, ry + 3, bCw - 6, bCh - 6);
        g.setLineDash([]);
        g.fillStyle = 'rgba(180, 83, 9, 0.9)';
        g.font = 'bold 7.5px monospace';
        g.textAlign = 'right';
        g.fillText('HQ', rx + bCw - 5, ry + 11);
        g.restore();
      }

      // Woods & hedges
      g.fillStyle = 'rgba(84, 114, 62, 0.5)';
      trees.forEach((tr) => g.fillRect(bx(tr.x) - 1.5, by(tr.y) - 1.5, 3, 3));

      // Diagonal River ribbon across the center of Normandy
      g.save();
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.beginPath();
      for (let rsVal = 0; rsVal <= MAP_W; rsVal += 700) {
        const pt = riverCenterAt(rsVal);
        if (rsVal === 0) g.moveTo(bx(pt.x), by(pt.y));
        else g.lineTo(bx(pt.x), by(pt.y));
      }
      g.strokeStyle = '#64748b';
      g.lineWidth = 9;
      g.stroke();
      g.strokeStyle = '#2b6cb0';
      g.lineWidth = 6.2;
      g.stroke();
      g.restore();

      // Dirt roads
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.strokeStyle = '#6c5334';
      g.lineWidth = 4.6;
      roads.forEach((rd) => {
        g.beginPath();
        rd.forEach(([x, y], i) => (i === 0 ? g.moveTo(bx(x), by(y)) : g.lineTo(bx(x), by(y))));
        g.stroke();
      });
      g.strokeStyle = '#c4a472';
      g.lineWidth = 2.2;
      roads.forEach((rd) => {
        g.beginPath();
        rd.forEach(([x, y], i) => (i === 0 ? g.moveTo(bx(x), by(y)) : g.lineTo(bx(x), by(y))));
        g.stroke();
      });

      // Buildings
      s.walls.forEach((o) => {
        g.fillStyle = o.hp > 0 ? '#57463a' : '#a8a090';
        g.fillRect(bx(o[0]), by(o[1]), 4.2, 3.2);
      });

      // 7x7 Grid & Labels
      g.strokeStyle = 'rgba(65, 54, 34, 0.32)';
      g.lineWidth = 0.9;
      for (let col = 0; col <= MAP_COLS; col++) {
        const gx = bmX + col * bCw;
        g.beginPath();
        g.moveTo(gx, bmY);
        g.lineTo(gx, bmY + bmH);
        g.stroke();
        if (col < MAP_COLS) {
          g.fillStyle = '#2d2417';
          g.font = 'bold 9.5px monospace';
          g.textAlign = 'center';
          g.fillText(GRID_LETTERS[col], gx + bCw / 2, bmY - 13);
          g.fillStyle = '#5f4e35';
          g.font = 'bold 7.5px sans-serif';
          g.fillText(GRID_NAMES[col], gx + bCw / 2, bmY - 3);
        }
      }
      for (let r = 0; r <= MAP_ROWS; r++) {
        const gy = bmY + r * bCh;
        g.beginPath();
        g.moveTo(bmX, gy);
        g.lineTo(bmX + bmW, gy);
        g.stroke();
        if (r < MAP_ROWS) {
          g.fillStyle = '#2d2417';
          g.font = 'bold 10px monospace';
          g.textAlign = 'right';
          g.fillText(String(r + 1), bmX - 6, gy + bCh / 2 + 4);
        }
      }
      g.fillStyle = 'rgba(45, 36, 23, 0.45)';
      g.font = 'bold 7px monospace';
      g.textAlign = 'left';
      for (const sec of s.sectors) {
        g.fillText(sec.code, bmX + sec.col * bCw + 3, bmY + sec.row * bCh + 9);
      }

      // Corner Bases (SW Allies/USSR, NE Axis)
      camps.forEach((cp) => {
        const cxp = bx(cp.x);
        const cyp = by(cp.y);
        g.fillStyle = cp.german ? '#475569' : isEastMap ? '#b91c1c' : '#1e3a8a';
        g.fillRect(cxp - 6, cyp - 6, 12, 12);
        g.strokeStyle = cp.german ? '#ffffff' : isEastMap ? '#facc15' : '#ffffff';
        g.lineWidth = 1.4;
        g.strokeRect(cxp - 6, cyp - 6, 12, 12);
        g.fillStyle = '#ffffff';
        g.font = 'bold 6.5px monospace';
        g.textAlign = 'center';
        g.fillText(
          cp.german ? L('EJE', 'AXIS') : isEastMap ? L('URSS', 'USSR') : L('ALI', 'ALLIES'),
          cxp,
          cyp + 16
        );
      });

      // Destructible Bridges (N, C, S)
      s.bridges.forEach((br) => {
        const px = bx(br.x);
        const py = by(br.y);
        g.save();
        g.translate(px, py);
        if (br.destroyed) {
          g.fillStyle = 'rgba(127, 29, 29, 0.92)';
          g.beginPath();
          g.arc(0, 0, 8.5, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = '#fecaca';
          g.lineWidth = 1.6;
          g.beginPath();
          g.moveTo(-4, -4);
          g.lineTo(4, 4);
          g.moveTo(4, -4);
          g.lineTo(-4, 4);
          g.stroke();
        } else {
          g.rotate(br.angle);
          g.fillStyle = br.demoProg > 0 ? '#d97706' : '#475569';
          g.strokeStyle = '#f8fafc';
          g.lineWidth = 1.2;
          g.fillRect(-7.5, -3.5, 15, 7);
          g.strokeRect(-7.5, -3.5, 15, 7);
        }
        g.restore();
        g.fillStyle = br.destroyed ? '#991b1b' : '#0f172a';
        g.font = 'bold 7.5px monospace';
        g.textAlign = 'center';
        const brPrefix = getLang() === 'en' ? 'B' : 'P';
        g.fillText(
          br.destroyed ? `✕${br.id}` : br.demoProg > 0 ? `${br.id} ${Math.round(br.demoProg)}%` : `${brPrefix}-${br.id}`,
          px,
          py - 10
        );
      });

      // Player driver route on M map
      if (s.driverRoute && s.driverRoute.points.length) {
        const pts = s.driverRoute.points;
        g.strokeStyle = '#1d4ed8';
        g.lineWidth = 2.4;
        g.setLineDash([5, 3]);
        g.beginPath();
        g.moveTo(bx(s.me.x), by(s.me.y));
        for (let i = s.driverRoute.index; i < pts.length; i++) g.lineTo(bx(pts[i].x), by(pts[i].y));
        g.stroke();
        g.setLineDash([]);
      }

      const friendlySide: 0 | 1 = getFaction(s.side);
      const opposingSide: 0 | 1 = friendlySide === 0 ? 1 : 0;
      const sideShortName = (def: (typeof GROUP_DEFS)[number], sideCode: 0 | 1) =>
        sideCode === 1 ? def.germanShortDiv : isEastMap ? def.sovietShortDiv : def.shortDiv;
      const friendlyArrowColor =
        friendlySide === 0 ? (isEastMap ? '#b91c1c' : '#1d4ed8') : '#334155';
      const opposingArrowColor =
        opposingSide === 0 ? (isEastMap ? '#b91c1c' : '#1d4ed8') : '#991b1b';

      // Friendly 5 divisions advance arrows & flags
      const friendlyCenters: { idx: number; x: number; y: number; count: number }[] = [];
      s.allyGroups.forEach((grp, idx) => {
        const grpTanks = s.allies.filter((a) => a && a.hp > 0 && !a.dead && a.groupId === idx);
        const grpMen = s.infantry.filter((m) => m && !m.dead && m.ally && m.groupId === idx);
        const members = grpTanks.length ? grpTanks : grpMen;
        if (!members.length) return;
        const ux = members.reduce((acc, u) => acc + u.x, 0) / members.length;
        const uy = members.reduce((acc, u) => acc + u.y, 0) / members.length;
        const bridge = s.bridges.find((b) => b.id === grp.defaultBridge && !b.destroyed) || s.bridges[1];
        const targetX = grp.goal?.x ?? bridge.x;
        const targetY = grp.goal?.y ?? bridge.y;
        drawOperationalArrow(g, bx(ux), by(uy), bx(targetX), by(targetY), friendlyArrowColor, idx % 2 === 0 ? 12 : -12, false);
        friendlyCenters.push({ idx, x: ux, y: uy, count: grpTanks.length });
      });

      // Opposing 5 divisions spotted positions / bridgehead estimates
      const opposingEntries: { idx: number; x: number; y: number; count: number; name: string; spotted: boolean }[] = [];
      GROUP_DEFS.forEach((def, idx) => {
        const grpFoes = s.foes.filter((f) => f && !f.dead && f.hp > 0 && (f.groupId ?? idx % 5) === idx);
        if (!grpFoes.length) return;
        const spottedFoes = grpFoes.filter((f) => (f.spot || 0) > 0);
        const bridge = BRIDGE_SPECS.find((b) => b.id === def.defaultBridge) || BRIDGE_SPECS[1];
        const opposingRear = opposingSide === 1 ? camps[1] : camps[0];
        let ax: number;
        let ay: number;
        if (spottedFoes.length) {
          ax = spottedFoes.reduce((acc, u) => acc + u.x, 0) / spottedFoes.length;
          ay = spottedFoes.reduce((acc, u) => acc + u.y, 0) / spottedFoes.length;
        } else {
          ax = opposingRear.x * 0.45 + bridge.x * 0.55;
          ay = opposingRear.y * 0.45 + bridge.y * 0.55;
        }
        drawOperationalArrow(
          g,
          bx(ax),
          by(ay),
          bx(bridge.x),
          by(bridge.y),
          opposingArrowColor,
          idx % 2 === 0 ? -10 : 10,
          !spottedFoes.length
        );
        opposingEntries.push({
          idx,
          x: ax,
          y: ay,
          count: grpFoes.length,
          name: sideShortName(def, opposingSide),
          spotted: spottedFoes.length > 0,
        });
      });

      interface FlagPlot {
        px: number;
        py: number;
        grpIdx: number | 'YOU';
        side: 0 | 1;
        label: string;
        sub: string;
        friendly: boolean;
      }
      const clampFlagX = (v: number) => Math.max(bmX + 42, Math.min(bmX + bmW - 42, v));
      const clampFlagY = (v: number) => Math.max(bmY + 24, Math.min(bmY + bmH - 22, v));
      const flagPlots: FlagPlot[] = [
        ...opposingEntries.map((op) => ({
          px: clampFlagX(bx(op.x)),
          py: clampFlagY(by(op.y)),
          grpIdx: op.idx as number,
          side: opposingSide,
          label: op.name,
          sub: op.spotted ? `${op.count}T` : 'Est.',
          friendly: false,
        })),
        ...friendlyCenters.map((fc) => {
          const def = GROUP_DEFS[fc.idx];
          return {
            px: clampFlagX(bx(fc.x)),
            py: clampFlagY(by(fc.y)),
            grpIdx: fc.idx as number,
            side: friendlySide,
            label: sideShortName(def, friendlySide),
            sub: `${fc.count}T`,
            friendly: true,
          };
        }),
        {
          px: clampFlagX(bx(s.me.x)),
          py: clampFlagY(by(s.me.y)),
          grpIdx: 'YOU',
          side: friendlySide,
          label: L('TÚ', 'YOU'),
          sub: T[s.side || 0].n.split(' ')[0],
          friendly: true,
        },
      ];
      const rxF = 70;
      const ryF = 34;
      for (let pass = 0; pass < 10; pass++) {
        for (let i = 0; i < flagPlots.length; i++) {
          for (let j = i + 1; j < flagPlots.length; j++) {
            const a = flagPlots[i];
            const b = flagPlots[j];
            const dx = b.px - a.px;
            const dy = b.py - a.py;
            const normD = Math.hypot(dx / rxF, dy / ryF);
            if (normD < 1) {
              const ang = normD > 0.01 ? Math.atan2(dy / ryF, dx / rxF) : (i + j) * 1.15;
              const overlap = (1 - normD) * 0.55;
              const pushX = Math.cos(ang) * rxF * overlap;
              const pushY = Math.sin(ang) * ryF * overlap;
              a.px = clampFlagX(a.px - pushX);
              a.py = clampFlagY(a.py - pushY);
              b.px = clampFlagX(b.px + pushX);
              b.py = clampFlagY(b.py + pushY);
            }
          }
        }
      }
      flagPlots.forEach((fp) => {
        drawDivisionFlag(g, fp.px, fp.py, fp.grpIdx, fp.side, fp.label, fp.sub, fp.friendly, isEastMap);
      });

      g.strokeStyle = '#3c3a30';
      g.lineWidth = 2;
      g.strokeRect(bmX, bmY, bmW, bmH);

      // Right-Hand Legend Panel: Invasion Score, Match Clock, Symbology & 5 Divisions
      const legX = bmX + bmW + 14;
      const legY = bmY;
      const legW = 268;
      const legH = bmH;
      g.fillStyle = '#f2ebd2';
      g.fillRect(legX, legY, legW, legH);
      g.strokeStyle = '#4a3d28';
      g.lineWidth = 1.6;
      g.strokeRect(legX, legY, legW, legH);

      g.fillStyle = '#251d12';
      g.font = 'bold 9.5px monospace';
      g.textAlign = 'left';
      g.fillText(L('INVASIÓN (49 SECTORES)', 'INVASION (49 SECTORS)'), legX + 10, legY + 15);
      g.textAlign = 'right';
      g.fillStyle = remSec <= 60 ? '#b91c1c' : '#1e3a8a';
      g.fillText(`⏱ ${mmStr}:${ssStr}`, legX + legW - 10, legY + 15);

      const barX = legX + 10;
      const barY = legY + 21;
      const barW = legW - 20;
      g.fillStyle = '#d6ceb0';
      g.fillRect(barX, barY, barW, 10);
      g.fillStyle = isEastMap ? '#b91c1c' : '#2563eb';
      g.fillRect(barX, barY, (barW * alliedSecPct) / 100, 10);
      g.fillStyle = isEastMap ? '#334155' : '#dc2626';
      g.fillRect(barX + barW - (barW * axisSecPct) / 100, barY, (barW * axisSecPct) / 100, 10);
      g.strokeStyle = '#251d12';
      g.lineWidth = 1;
      g.strokeRect(barX, barY, barW, 10);

      g.font = 'bold 9px monospace';
      g.textAlign = 'left';
      g.fillStyle = isEastMap ? '#991b1b' : '#1e3a8a';
      g.fillText(`${isEastMap ? L('URSS', 'USSR') : L('ALI', 'ALLIES')} ${secCounts.allied}`, barX, barY + 20);
      g.textAlign = 'center';
      g.fillStyle = '#78716c';
      g.fillText(`${L('DISPUTA', 'CONTESTED')} ${secCounts.contested}`, barX + barW / 2, barY + 20);
      g.fillStyle = isEastMap ? '#334155' : '#991b1b';
      g.textAlign = 'right';
      g.fillText(`${L('EJE', 'AXIS')} ${secCounts.axis}`, barX + barW, barY + 20);

      g.textAlign = 'left';
      g.fillStyle = '#251d12';
      g.font = 'bold 9px monospace';
      g.fillText(L('SIMBOLOGÍA Y PUENTES', 'LEGEND & BRIDGES'), legX + 10, legY + 57);
      g.strokeStyle = 'rgba(74,61,40,0.35)';
      g.beginPath();
      g.moveTo(legX + 10, legY + 61);
      g.lineTo(legX + legW - 10, legY + 61);
      g.stroke();

      g.font = 'bold 8px system-ui';
      g.fillStyle = '#2d2417';
      g.fillRect(legX + 12, legY + 68, 12, 6);
      g.fillText(L('Puente activo · ✕ Destruido (solo infantería)', 'Intact bridge · ✕ Destroyed (infantry only)'), legX + 30, legY + 74);
      g.strokeStyle = '#d97706';
      g.lineWidth = 1.6;
      g.setLineDash([3, 2]);
      g.strokeRect(legX + 12, legY + 80, 12, 8);
      g.setLineDash([]);
      g.fillText(`Radio HQ: ${s.radioOrder.targetLabel}`, legX + 30, legY + 87, legW - 40);

      g.fillStyle = '#251d12';
      g.font = 'bold 9px monospace';
      const friendlyHeader =
        friendlySide === 1
          ? L('5 DIVISIONES DEL EJE', '5 AXIS DIVISIONS')
          : isEastMap
            ? L('5 DIVISIONES SOVIÉTICAS (URSS)', '5 SOVIET DIVISIONS (USSR)')
            : L('5 DIVISIONES ALIADAS', '5 ALLIED DIVISIONS');
      g.fillText(friendlyHeader, legX + 10, legY + 105);
      g.strokeStyle = 'rgba(74,61,40,0.35)';
      g.beginPath();
      g.moveTo(legX + 10, legY + 109);
      g.lineTo(legX + legW - 10, legY + 109);
      g.stroke();

      s.allyGroups.forEach((grp, idx) => {
        const ry = legY + 123 + idx * 22;
        const cntT = s.allies.filter((a) => a && !a.dead && a.hp > 0 && a.groupId === idx).length;
        const cntI = s.infantry.filter((m) => m && !m.dead && m.ally && m.groupId === idx).length;
        drawDivisionPatch(g, legX + 18, ry, idx, 'tank', 0, null, friendlySide, 0.8, isEastMap);
        g.fillStyle = '#1f1a12';
        g.font = 'bold 8px system-ui';
        const divName = sideShortName(grp, friendlySide);
        g.fillText(`${grp.code} ${divName} · ${cntT}T / ${cntI}I`, legX + 31, ry - 1, legW - 40);
        g.fillStyle = '#5f4e35';
        g.font = '7.2px monospace';
        g.fillText(
          `${L('Puente', 'Bridge')} ${grp.defaultBridge} · ${grp.goal?.short ?? L('Frente', 'Front')}`,
          legX + 31,
          ry + 8,
          legW - 40
        );
      });

      g.fillStyle = '#991b1b';
      g.font = 'bold 9px monospace';
      const opposingHeader =
        opposingSide === 1
          ? L('5 DIVISIONES DEL EJE', '5 AXIS DIVISIONS')
          : isEastMap
            ? L('5 DIVISIONES SOVIÉTICAS (URSS)', '5 SOVIET DIVISIONS (USSR)')
            : L('5 DIVISIONES ALIADAS', '5 ALLIED DIVISIONS');
      g.fillText(opposingHeader, legX + 10, legY + 240);
      g.strokeStyle = 'rgba(153,27,27,0.3)';
      g.beginPath();
      g.moveTo(legX + 10, legY + 244);
      g.lineTo(legX + legW - 10, legY + 244);
      g.stroke();

      GROUP_DEFS.forEach((def, idx) => {
        const ry = legY + 258 + idx * 21;
        const aliveF = s.foes.filter((f) => f && !f.dead && f.hp > 0 && (f.groupId ?? idx % 5) === idx).length;
        drawDivisionPatch(g, legX + 18, ry, idx, 'tank', 0, null, opposingSide, 0.78, isEastMap);
        g.fillStyle = aliveF > 0 ? '#1f1a12' : '#78716c';
        g.font = 'bold 7.8px system-ui';
        const opName = sideShortName(def, opposingSide);
        g.fillText(`${def.code} ${opName}`, legX + 31, ry - 1, legW - 40);
        g.fillStyle = aliveF > 0 ? '#7f1d1d' : '#78716c';
        g.font = '7px monospace';
        g.fillText(
          aliveF > 0
            ? `${aliveF} ${L('blind.', 'armor')} · ${L('Sector P-', 'Sector B-')}${def.defaultBridge}`
            : L('Refuerzos en camino', 'Reinforcements inbound'),
          legX + 31,
          ry + 8
        );
      });

      g.fillStyle = '#362c1c';
      g.font = 'bold 8px monospace';
      g.textAlign = 'center';
      g.fillText(
        L(
          'CLIC EN CASILLA, PUENTE O BASE PARA ENVIAR AL PILOTO · M / ESC CERRAR',
          'CLICK CELL, BRIDGE OR BASE TO DISPATCH DRIVER · M / ESC CLOSE'
        ),
        bmSheetX + bmSheetW / 2,
        bmSheetY + bmSheetH - 7
      );
      g.restore();
    }

    if (s.me.stun > 0 && !s.photoMode && !s.me.dead) {
      const a = Math.min(1, s.me.stun / 80);
      g.globalAlpha = 0.35 * a;
      g.drawImage(cv, Math.sin(s.me.stun * 0.3) * 9, Math.cos(s.me.stun * 0.22) * 5);
      g.globalAlpha = 1;
      const r = g.createRadialGradient(CX, CY, 110, CX, CY, 520);
      r.addColorStop(0, 'rgba(0,0,0,0)');
      r.addColorStop(1, `rgba(0,0,0,${0.8 * a})`);
      g.fillStyle = r;
      g.fillRect(0, 0, W_CV, H_CV);
      if (s.me.stun > 85) {
        g.fillStyle = `rgba(255,255,255,${(s.me.stun - 85) / 50})`;
        g.fillRect(0, 0, W_CV, H_CV);
      }
    }

    if (s.msg.l > 0 && !s.photoMode && !s.me.dead) {
      g.save();
      g.globalAlpha = Math.min(1, s.msg.l / 20);
      if (showBattleMap) {
        g.font = 'bold 12px system-ui';
        g.textAlign = 'center';
        const tw = Math.min(480, Math.ceil(g.measureText(s.msg.t).width) + 22);
        g.fillStyle = 'rgba(6, 8, 7, 0.92)';
        g.strokeStyle = 'rgba(255, 255, 255, 0.32)';
        g.lineWidth = 1;
        g.beginPath();
        g.roundRect(CX - tw / 2, 479, tw, 24, 6);
        g.fill();
        g.stroke();
        g.fillStyle = s.msg.c;
        g.fillText(s.msg.t, CX, 495, 464);
      } else {
        const fs = s.msg.t.length > 46 ? 19 : 23;
        g.font = `bold ${fs}px system-ui`;
        g.textAlign = 'center';
        g.lineJoin = 'round';
        g.strokeStyle = 'rgba(0, 0, 0, 0.78)';
        g.lineWidth = 4;
        g.strokeText(s.msg.t, CX, 78, W_CV - 48);
        g.fillStyle = s.msg.c;
        g.fillText(s.msg.t, CX, 78, W_CV - 48);
      }
      g.restore();
    }

    if (s.canLockPointer && !s.isPointerLocked && !s.photoMode && !showBattleMap && s.msg.l <= 0) {
      g.save();
      const badgeText = s.pointerLockBlocked
        ? L('Arrastra en el combate para girar la torreta', 'Drag on screen to traverse turret')
        : L('Clic en el combate para fijar ratón · Esc libera', 'Click battlefield to lock mouse · Esc releases');
      g.font = '600 11px system-ui';
      const bw = Math.min(390, Math.ceil(g.measureText(badgeText).width) + 22);
      const bx = W_CV - bw - 12;
      const by = 44;
      g.fillStyle = 'rgba(6, 8, 7, 0.78)';
      g.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      g.lineWidth = 1;
      g.beginPath();
      g.roundRect(bx, by, bw, 24, 6);
      g.fill();
      g.stroke();
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.fillText(badgeText, bx + bw / 2, by + 16);
      g.restore();
    }

    if (blackoutFlash) {
      if (blackoutFlash.flashAlpha > 0) {
        const fg = g.createRadialGradient(CX, CY, 30, CX, CY, W_CV * 0.72);
        fg.addColorStop(0, `rgba(255, 252, 235, ${blackoutFlash.flashAlpha})`);
        fg.addColorStop(0.55, `rgba(255, 185, 80, ${blackoutFlash.flashAlpha * 0.78})`);
        fg.addColorStop(1, `rgba(255, 110, 35, ${blackoutFlash.flashAlpha * 0.55})`);
        g.fillStyle = fg;
        g.fillRect(-20, -20, W_CV + 40, H_CV + 40);
      }
      if (blackoutFlash.redAlpha > 0) {
        const rg = g.createRadialGradient(CX, CY, 60, CX, CY, W_CV * 0.7);
        rg.addColorStop(0, `rgba(170, 20, 12, ${blackoutFlash.redAlpha * 0.35})`);
        rg.addColorStop(1, `rgba(120, 10, 6, ${blackoutFlash.redAlpha})`);
        g.fillStyle = rg;
        g.fillRect(-20, -20, W_CV + 40, H_CV + 40);
      }
      if (blackoutFlash.blackAlpha > 0) {
        g.fillStyle = `rgba(0, 0, 0, ${blackoutFlash.blackAlpha})`;
        g.fillRect(-20, -20, W_CV + 40, H_CV + 40);
      }
    }

    if (inBaseRepairView && !s.photoMode) {
      g.save();
      const repairLabel =
        s.baseRepairPhase === 'exiting'
          ? L('ESCOTILLAS ABIERTAS · TRIPULACIÓN DESEMBARCANDO PARA REPARAR', 'HATCHES OPEN · CREW DISEMBARKING FOR REPAIRS')
          : s.baseRepairPhase === 'reboarding'
            ? L('REPARACIÓN COMPLETA · TRIPULACIÓN SUBIENDO AL TANQUE', 'REPAIRS COMPLETE · CREW BOARDING TANK')
            : L('REPARACIÓN EN BASE (1ª PERSONA) · MUEVE EL RATÓN PARA MIRAR · W O ENTER PARA SUBIR', 'BASE REPAIR (1ST PERSON) · MOVE MOUSE TO LOOK · W OR ENTER TO BOARD');
      g.fillStyle = 'rgba(10, 14, 11, 0.84)';
      g.strokeStyle = 'rgba(122, 229, 130, 0.65)';
      g.lineWidth = 1.4;
      g.beginPath();
      g.roundRect(CX - 340, H_CV - 48, 680, 32, 7);
      g.fill();
      g.stroke();
      g.fillStyle = '#d9f99d';
      g.font = 'bold 12px monospace';
      g.textAlign = 'center';
      g.fillText(repairLabel, CX, H_CV - 28);
      g.restore();
    }

    if (bailoutThirdPerson && s.deathAnim?.canRespawn && !s.over) {
      g.save();
      g.fillStyle = 'rgba(10, 14, 11, 0.84)';
      g.strokeStyle = 'rgba(251, 191, 36, 0.72)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.roundRect(CX - 320, H_CV - 56, 640, 36, 8);
      g.fill();
      g.stroke();
      g.fillStyle = '#fde68a';
      g.font = 'bold 13px monospace';
      g.textAlign = 'center';
      g.fillText(
        L(
          `TRIPULACIÓN EVACUADA CON VIDA · REGRESO AL SPAWN CON NUEVO CARRO EN ${Math.max(1, s.respawnCountdownSec)} s`,
          `CREW BAILED OUT ALIVE · RETURNING TO SPAWN WITH NEW TANK IN ${Math.max(1, s.respawnCountdownSec)} s`
        ),
        CX,
        H_CV - 34
      );
      g.restore();
    }

    if (s.ready && !s.photoMode) {
      const secScore = countSectorOwnership(s.sectors);
      const isAlliedPlayer = getFaction(s.side) === 0;
      const mySecs = isAlliedPlayer ? secScore.allied : secScore.axis;
      const foeSecs = isAlliedPlayer ? secScore.axis : secScore.allied;
      const headline =
        s.me.hp <= 0
          ? s.deathAnim && s.deathAnim.type === 'bailout'
            ? L('UNIDAD DESTRUIDA · EVACUACIÓN', 'UNIT DESTROYED · BAILOUT')
            : L('UNIDAD DESTRUIDA', 'UNIT DESTROYED')
          : mySecs > foeSecs
            ? L(`¡VICTORIA EN EL FRENTE! (${mySecs}–${foeSecs})`, `FRONT LINE VICTORY! (${mySecs}–${foeSecs})`)
            : mySecs < foeSecs
              ? L(`DERROTA EN EL FRENTE (${mySecs}–${foeSecs})`, `FRONT LINE DEFEAT (${mySecs}–${foeSecs})`)
              : L(`EMPATE EN EL FRENTE (${mySecs}–${foeSecs})`, `FRONT LINE DRAW (${mySecs}–${foeSecs})`);
      g.fillStyle = 'rgba(0,0,0,0.72)';
      g.fillRect(0, 0, W_CV, H_CV);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.font = 'bold 34px system-ui';
      g.fillText(headline, CX, CY - 15);
      g.font = '18px system-ui';
      g.fillStyle = '#e6b83a';
      g.fillText(
        L('Haz clic en el campo o pulsa Enter para continuar', 'Click the battlefield or press Enter to continue'),
        CX,
        CY + 25
      );
    }

    return camView;
  }

  return {
    renderFrame,
    sight,
    battleMapBounds,
  };
}
