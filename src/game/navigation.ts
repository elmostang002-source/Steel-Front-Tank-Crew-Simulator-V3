import {
  ARM,
  BRIDGE_SPECS,
  G_GRAV,
  GRID_LETTERS,
  GRID_NAMES,
  MAP_COLS,
  MAP_H,
  MAP_ROWS,
  MAP_W,
  RIVER_HALF_W,
  SC,
  SIGHT_BINOC,
  T,
  camps,
  getActiveMapLayoutId,
  getFaction,
  greenery,
  ground,
  isImpassableRiver,
  isOnBridgeSpec,
  minRoadDist,
  riverSignedOffset,
  roads,
  solids,
  trees,
  type HouseWall,
  type RoadPoint,
  type TankSpec,
} from './constants.ts';
import { L, MAP_TEXT_EN } from './i18n.ts';
import type { Bridge, CrewStation, DamageSummary, HatchRole, InvasionSector, Tank, VehicleStats } from './types.ts';

export interface CellCoord {
  col: number;
  row: number;
}

export interface MapDestination {
  x: number;
  y: number;
  cell: CellCoord;
  label: string;
  short: string;
  bridgeId?: 'N' | 'C' | 'S';
}

export interface RoutePoint {
  x: number;
  y: number;
  onRoad: boolean;
}

export function createInitialBridges(): Bridge[] {
  const mapId = getActiveMapLayoutId();
  const enBridges = MAP_TEXT_EN[mapId]?.bridgeNames;
  return BRIDGE_SPECS.map((b, idx) => ({
    id: b.id,
    name: L(b.name, enBridges?.[idx] ?? b.name),
    x: b.x,
    y: b.y,
    angle: b.angle,
    length: b.length,
    width: b.width,
    hp: 100,
    maxHp: 100,
    destroyed: false,
    demoProg: 0,
    demoBy: null,
  }));
}

export const segDist = (x: number, y: number, [ax, ay]: RoadPoint, [bx, by]: RoadPoint): number => {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(x - ax, y - ay);
  const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / lenSq));
  return Math.hypot(x - ax - dx * k, y - ay - dy * k);
};

export const isRoad = (x: number, y: number): boolean =>
  roads.some((rd) => rd.some((p, i) => i > 0 && segDist(x, y, rd[i - 1], p) < 38));

export const cellToWorld = (col: number, row: number): { x: number; y: number } => ({
  x: (col + 0.5) * (MAP_W / MAP_COLS),
  y: (row + 0.5) * (MAP_H / MAP_ROWS),
});

export const worldToCell = (x: number, y: number): CellCoord => ({
  col: Math.max(0, Math.min(MAP_COLS - 1, Math.floor(x / (MAP_W / MAP_COLS)))),
  row: Math.max(0, Math.min(MAP_ROWS - 1, Math.floor(y / (MAP_H / MAP_ROWS)))),
});

export const formatCellLabel = (col: number, row: number): string =>
  `${GRID_NAMES[col]} ${row + 1} (${GRID_LETTERS[col]},${row + 1})`;

export const dropAngle = (d: number, v: number): number =>
  Math.atan((G_GRAV * Math.max(0, d - v * 0.5)) / (2 * v * v));

export const shellSpeed = (side: number, type: 'AP' | 'HE'): number =>
  T[side || 0].shell * (type === 'HE' ? 0.82 : 1);

interface RoadGraph {
  nodes: { x: number; y: number }[];
  adj: { to: number; w: number; bridgeId?: 'N' | 'C' | 'S' }[][];
}

export const roadGraph: RoadGraph = (() => {
  const nodes: { x: number; y: number }[] = [];
  const adj: { to: number; w: number; bridgeId?: 'N' | 'C' | 'S' }[][] = [];
  const addNode = (x: number, y: number) => {
    nodes.push({ x, y });
    adj.push([]);
    return nodes.length - 1;
  };
  const edgeBridgeId = (ax: number, ay: number, bx: number, by: number): 'N' | 'C' | 'S' | undefined => {
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5;
    if (Math.abs(riverSignedOffset(mx, my)) > RIVER_HALF_W + 30) return undefined;
    for (const b of BRIDGE_SPECS) {
      if (Math.hypot(mx - b.x, my - b.y) < 260) return b.id;
    }
    return undefined;
  };
  const connect = (i: number, j: number) => {
    if (i === j) return;
    const w = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y);
    const bridgeId = edgeBridgeId(nodes[i].x, nodes[i].y, nodes[j].x, nodes[j].y);
    if (!adj[i].some((e) => e.to === j)) adj[i].push({ to: j, w, bridgeId });
    if (!adj[j].some((e) => e.to === i)) adj[j].push({ to: i, w, bridgeId });
  };
  for (const rd of roads) {
    let prev = -1;
    for (let k = 0; k < rd.length - 1; k++) {
      const [ax, ay] = rd[k];
      const [bx, by] = rd[k + 1];
      const segLen = Math.hypot(bx - ax, by - ay);
      const steps = Math.max(1, Math.ceil(segLen / 450));
      for (let s = k === 0 ? 0 : 1; s <= steps; s++) {
        const t = s / steps;
        const idx = addNode(ax + (bx - ax) * t, ay + (by - ay) * t);
        if (prev >= 0) connect(prev, idx);
        prev = idx;
      }
    }
  }
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      if (Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y) < 180) {
        connect(i, j);
      }
    }
  }
  return { nodes, adj };
})();

export function planRoadRoute(
  sx: number,
  sy: number,
  gx: number,
  gy: number,
  bridges?: readonly Bridge[]
): RoutePoint[] {
  const directDist = Math.hypot(gx - sx, gy - sy);
  const crossesRiver =
    Math.sign(riverSignedOffset(sx, sy)) !== Math.sign(riverSignedOffset(gx, gy)) &&
    Math.abs(riverSignedOffset(sx, sy)) > 35 &&
    Math.abs(riverSignedOffset(gx, gy)) > 35;

  const { nodes, adj } = roadGraph;
  if (!nodes.length || (directDist < 480 && !crossesRiver)) {
    return [{ x: gx, y: gy, onRoad: false }];
  }

  const destroyedSet = new Set<string>();
  if (bridges) {
    for (const b of bridges) {
      if (b.destroyed) destroyedSet.add(b.id);
    }
  }

  let startIdx = 0;
  let bestStart = Infinity;
  let goalIdx = 0;
  let bestGoal = Infinity;
  const sSide = Math.sign(riverSignedOffset(sx, sy));
  const gSide = Math.sign(riverSignedOffset(gx, gy));

  for (let i = 0; i < nodes.length; i++) {
    const nSide = Math.sign(riverSignedOffset(nodes[i].x, nodes[i].y));
    const ds = Math.hypot(nodes[i].x - sx, nodes[i].y - sy) + (sSide !== 0 && nSide !== 0 && sSide !== nSide ? 9000 : 0);
    const dg = Math.hypot(nodes[i].x - gx, nodes[i].y - gy) + (gSide !== 0 && nSide !== 0 && gSide !== nSide ? 9000 : 0);
    if (ds < bestStart) {
      bestStart = ds;
      startIdx = i;
    }
    if (dg < bestGoal) {
      bestGoal = dg;
      goalIdx = i;
    }
  }

  if (!crossesRiver && bestStart + bestGoal > directDist * 1.15) {
    return [{ x: gx, y: gy, onRoad: false }];
  }

  const dist = new Array<number>(nodes.length).fill(Infinity);
  const prev = new Array<number>(nodes.length).fill(-1);
  const used = new Array<boolean>(nodes.length).fill(false);
  dist[startIdx] = 0;

  for (let iter = 0; iter < nodes.length; iter++) {
    let u = -1;
    let best = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      if (!used[i] && dist[i] < best) {
        best = dist[i];
        u = i;
      }
    }
    if (u < 0 || u === goalIdx) break;
    used[u] = true;
    for (const edge of adj[u]) {
      if (edge.bridgeId && destroyedSet.has(edge.bridgeId)) continue;
      const alt = dist[u] + edge.w;
      if (alt < dist[edge.to]) {
        dist[edge.to] = alt;
        prev[edge.to] = u;
      }
    }
  }

  if (!Number.isFinite(dist[goalIdx])) {
    // Todos los puentes destruidos o destino inaccesible al otro lado: aproximar a la cabeza de puente o punto cercano en la misma orilla
    return [{ x: nodes[startIdx].x, y: nodes[startIdx].y, onRoad: true }];
  }

  const roadIds: number[] = [];
  for (let cur = goalIdx; cur >= 0; cur = prev[cur]) roadIds.push(cur);
  roadIds.reverse();

  if (roadIds.length >= 2) {
    const n0 = nodes[roadIds[0]];
    const n1 = nodes[roadIds[1]];
    const v0x = n0.x - sx;
    const v0y = n0.y - sy;
    const v1x = n1.x - sx;
    const v1y = n1.y - sy;
    if (v0x * v1x + v0y * v1y < 0 || Math.hypot(n1.x - sx, n1.y - sy) < Math.hypot(n0.x - sx, n0.y - sy) + 120) {
      roadIds.shift();
    }
  }
  while (roadIds.length >= 2) {
    const last = nodes[roadIds[roadIds.length - 1]];
    const before = nodes[roadIds[roadIds.length - 2]];
    if (Math.hypot(before.x - gx, before.y - gy) <= Math.hypot(last.x - gx, last.y - gy)) {
      roadIds.pop();
    } else break;
  }

  const route: RoutePoint[] = roadIds.map((i) => ({ x: nodes[i].x, y: nodes[i].y, onRoad: true }));
  route.push({ x: gx, y: gy, onRoad: false });
  return route;
}

const PHONETIC_ALIASES: Record<string, number> = {
  a: 0,
  alpha: 0,
  alfa: 0,
  b: 1,
  bravo: 1,
  c: 2,
  charlie: 2,
  d: 3,
  delta: 3,
  e: 4,
  echo: 4,
  eco: 4,
  f: 5,
  foxtrot: 5,
  g: 6,
  golf: 6,
};

export function parseMapOrder(raw: string, side: number | null = 0): MapDestination | null {
  const clean = String(raw || '')
    .trim()
    .replace(/[()[\]]/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (!clean) return null;

  const enBridges = MAP_TEXT_EN[getActiveMapLayoutId()]?.bridgeNames;
  const brLabel = (idx: 0 | 1 | 2) => L(BRIDGE_SPECS[idx].name, enBridges?.[idx] ?? BRIDGE_SPECS[idx].name);

  if (
    /^(?:(?:puente\s*)?(?:norte|n)|(?:north|n)\s*(?:bridge|ford|causeway)?|bridge\s*1|puente\s*1)$/.test(clean)
  ) {
    const br = BRIDGE_SPECS[0];
    const cell = worldToCell(br.x, br.y);
    const name = brLabel(0);
    return { x: br.x, y: br.y, cell, label: name, short: name, bridgeId: 'N' };
  }
  if (
    /^(?:(?:puente\s*)?(?:central|centro|medio)|(?:center|central|middle)\s*(?:bridge|ford|causeway)?|bridge\s*2|puente\s*2)$/.test(clean)
  ) {
    const br = BRIDGE_SPECS[1];
    const cell = worldToCell(br.x, br.y);
    const name = brLabel(1);
    return { x: br.x, y: br.y, cell, label: name, short: name, bridgeId: 'C' };
  }
  if (
    /^(?:(?:puente\s*)?(?:sur|s)|(?:south|s)\s*(?:bridge|ford|causeway)?|bridge\s*3|puente\s*3)$/.test(clean)
  ) {
    const br = BRIDGE_SPECS[2];
    const cell = worldToCell(br.x, br.y);
    const name = brLabel(2);
    return { x: br.x, y: br.y, cell, label: name, short: name, bridgeId: 'S' };
  }

  if (
    /^(?:base|camp|campamento|spawn|reparar|repair)(?:\s+(?:aliada|aliado|propia|propio|allied|own|friendly|hq))?$|^(?:allied|own|friendly)\s+(?:base|camp|spawn)$/.test(
      clean
    )
  ) {
    const sp = getFaction(side) === 0 ? camps[0] : camps[1];
    const cell = worldToCell(sp.x, sp.y);
    return { x: sp.x, y: sp.y, cell, label: L('Base Propia (Reparación)', 'Friendly Base (Repair)'), short: 'Base' };
  }

  const tokens = clean.split(/[\s,;:\-]+/).filter(Boolean);
  let colStr: string | null = null;
  let rowStr: string | null = null;
  if (tokens.length === 1) {
    const m = tokens[0].match(/^([a-z]+)([1-9]\d*)$/);
    if (m) {
      colStr = m[1];
      rowStr = m[2];
    }
  } else if (tokens.length >= 2) {
    colStr = tokens[0];
    rowStr = tokens[1];
  }
  if (!colStr || !rowStr) return null;

  const col = PHONETIC_ALIASES[colStr];
  const rowNum = parseInt(rowStr, 10);
  if (col === undefined || Number.isNaN(rowNum) || rowNum < 1 || rowNum > MAP_ROWS) return null;
  const row = rowNum - 1;
  const pos = cellToWorld(col, row);
  return {
    x: pos.x,
    y: pos.y,
    cell: { col, row },
    label: formatCellLabel(col, row),
    short: `${GRID_NAMES[col]} ${row + 1}`,
  };
}

export function computeFormationSlot(orderType: 6 | 7, index: number): [number, number] {
  if (orderType === 6) return [90 * (index + 1), 0];
  const lineLats = [-100, 100, -200, 200, -300, 300];
  return [0, lineLats[index] ?? (index % 2 ? 1 : -1) * (Math.floor(index / 2) + 1) * 100];
}

export function computeArmorEffect(
  targetTypeIdx: 0 | 1 | 2 | 3,
  face: 0 | 1 | 2,
  incidenceAngle: number,
  hatchExposed: boolean
): number {
  const exposedPenalty = hatchExposed ? 0.45 : 1;
  return (ARM[targetTypeIdx][face] * exposedPenalty) / Math.max(Math.cos(incidenceAngle), 0.1);
}

export interface GroundRicochetResult {
  bounced: boolean;
  vx: number;
  vy: number;
  vz: number;
}

export function computeGroundRicochet(
  vx: number,
  vy: number,
  vz: number,
  maxScatterRad = 0.65,
  randFn: () => number = Math.random
): GroundRicochetResult {
  const hSpd = Math.hypot(vx, vy);
  if (hSpd < 4 || vz >= 0) {
    return { bounced: false, vx: 0, vy: 0, vz: 0 };
  }
  const slopeRatio = Math.abs(vz) / hSpd;
  if (slopeRatio > 0.55) {
    return { bounced: false, vx: 0, vy: 0, vz: 0 };
  }
  const baseAngle = Math.atan2(vy, vx);
  const scatter = (randFn() - 0.5) * 2 * maxScatterRad;
  const newAngle = baseAngle + scatter;
  const damp = 0.66 + randFn() * 0.22;
  const newH = hSpd * damp;
  const newVz = Math.max(1.3, Math.abs(vz) * 0.72 + 1.05 + randFn() * 2.2);
  return {
    bounced: true,
    vx: Math.cos(newAngle) * newH,
    vy: Math.sin(newAngle) * newH,
    vz: newVz,
  };
}

export type BinocularClickMatch =
  | { kind: 'tank'; tankIndex: number; x: number; y: number; z: number; label: string }
  | { kind: 'point'; x: number; y: number; z: number; label: string };

export function resolveBinocularClick(
  camX: number,
  camY: number,
  camZAbs: number,
  aim: number,
  lookP: number,
  foes: readonly Tank[],
  maxDist = SIGHT_BINOC
): BinocularClickMatch {
  let bestIdx = -1;
  let bestScore = Infinity;

  for (let i = 0; i < foes.length; i++) {
    const f = foes[i];
    if (!f || f.dead || f.hp <= 0) continue;
    const dx = f.x - camX;
    const dy = f.y - camY;
    const dist = Math.hypot(dx, dy);
    if (dist < 25 || dist > maxDist) continue;
    const yawDiff = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - aim), Math.cos(Math.atan2(dy, dx) - aim)));
    const targetZAbs = ground(f.x, f.y) + (f.at ? 11 : 18);
    const pitchDiff = Math.abs(Math.atan2(targetZAbs - camZAbs, dist) - lookP);
    const cone = Math.max(0.05, Math.min(0.095, 32 / Math.max(dist, 180)));
    if (yawDiff <= cone && pitchDiff <= cone * 1.15) {
      const score = Math.hypot(yawDiff, pitchDiff) + dist * 0.00001;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
  }

  if (bestIdx >= 0) {
    const target = foes[bestIdx];
    return {
      kind: 'tank',
      tankIndex: bestIdx,
      x: target.x,
      y: target.y,
      z: target.at ? 12 : 18,
      label: target.at ? 'Cañón Antitanque' : 'Blindado enemigo',
    };
  }

  const cosP = Math.cos(lookP);
  const sinP = Math.sin(lookP);
  const dirX = Math.cos(aim) * cosP;
  const dirY = Math.sin(aim) * cosP;
  let gx = Math.max(80, Math.min(MAP_W - 80, camX + dirX * 950));
  let gy = Math.max(80, Math.min(MAP_H - 80, camY + dirY * 950));
  for (let d = 90; d <= maxDist; d += 35) {
    const px = camX + dirX * d;
    const py = camY + dirY * d;
    const pz = camZAbs + sinP * d;
    if (pz <= ground(px, py)) {
      gx = Math.max(80, Math.min(MAP_W - 80, px));
      gy = Math.max(80, Math.min(MAP_H - 80, py));
      break;
    }
  }
  const cell = worldToCell(gx, gy);
  return {
    kind: 'point',
    x: gx,
    y: gy,
    z: 4,
    label: `${GRID_NAMES[cell.col]} ${cell.row + 1}`,
  };
}

export interface HatchExitSpec {
  hatchKey: HatchRole;
  exitX: number;
  exitY: number;
  exitZ: number;
  vaultX: number;
  vaultY: number;
  runAngle: number;
  wait: number;
}

const TANK_TURRET_PIVOTS: readonly [number, number][] = [
  [0.1, 0],
  [0.15, 0],
  [0.1, 0],
  [0.82, 0.14],
  [0.0, 0],     // Tiger Ausf. H1
  [0.34, 0],    // T-34/76
  [0.18, 0],    // KV-1
];

const TANK_HATCH_SPECS: readonly (readonly {
  key: HatchRole;
  parent: 'hull' | 'turret';
  local: readonly [number, number, number];
  relEscape: number;
  vaultDist: number;
  wait: number;
}[])[] = [
  // Sherman 75
  [
    { key: 'cupola', parent: 'turret', local: [-0.6, 2.74, 0.45], relEscape: 1.9, vaultDist: 28, wait: 10 },
    { key: 'loader', parent: 'turret', local: [-0.38, 2.59, -0.42], relEscape: -1.9, vaultDist: 28, wait: 18 },
    { key: 'hatchL', parent: 'hull', local: [0.94, 1.9, -0.62], relEscape: -1.35, vaultDist: 24, wait: 26 },
    { key: 'hatchR', parent: 'hull', local: [0.94, 1.9, 0.62], relEscape: 1.35, vaultDist: 24, wait: 34 },
  ],
  // Panzer IV Ausf. H
  [
    { key: 'cupola', parent: 'turret', local: [-0.8, 2.68, 0], relEscape: 2.35, vaultDist: 30, wait: 10 },
    { key: 'loader', parent: 'turret', local: [-0.2, 2.28, -0.78], relEscape: -1.85, vaultDist: 28, wait: 18 },
    { key: 'hatchL', parent: 'hull', local: [0.96, 1.81, -0.58], relEscape: -1.35, vaultDist: 24, wait: 26 },
    { key: 'hatchR', parent: 'hull', local: [0.96, 1.81, 0.58], relEscape: 1.35, vaultDist: 24, wait: 34 },
  ],
  // M18 Hellcat
  [
    { key: 'cupola', parent: 'turret', local: [-0.31, 2.1, 0.41], relEscape: 1.9, vaultDist: 28, wait: 10 },
    { key: 'loader', parent: 'turret', local: [-0.31, 2.05, -0.35], relEscape: -1.9, vaultDist: 28, wait: 18 },
    { key: 'hatchL', parent: 'hull', local: [1.4, 1.45, -0.5], relEscape: -1.35, vaultDist: 24, wait: 26 },
    { key: 'hatchR', parent: 'hull', local: [1.4, 1.45, 0.5], relEscape: 1.35, vaultDist: 24, wait: 34 },
  ],
  // StuG III Ausf. G
  [
    { key: 'cupola', parent: 'hull', local: [-0.55, 2.02, -0.34], relEscape: -2.05, vaultDist: 28, wait: 10 },
    { key: 'loader', parent: 'hull', local: [-0.05, 1.8, 0.4], relEscape: 1.85, vaultDist: 28, wait: 18 },
    { key: 'hatchL', parent: 'hull', local: [2.05, 1.05, -0.5], relEscape: -1.35, vaultDist: 24, wait: 26 },
    { key: 'hatchR', parent: 'hull', local: [2.05, 1.05, 0.5], relEscape: 1.35, vaultDist: 24, wait: 34 },
  ],
  // Tiger Ausf. H1
  [
    { key: 'cupola', parent: 'turret', local: [-0.42, 2.86, -0.46], relEscape: -2.0, vaultDist: 30, wait: 10 },
    { key: 'loader', parent: 'turret', local: [-0.14, 2.58, 0.42], relEscape: 1.9, vaultDist: 30, wait: 18 },
    { key: 'hatchL', parent: 'hull', local: [1.82, 1.76, -0.82], relEscape: -1.4, vaultDist: 26, wait: 26 },
    { key: 'hatchR', parent: 'hull', local: [1.82, 1.76, 0.82], relEscape: 1.4, vaultDist: 26, wait: 34 },
  ],
  // T-34/76
  [
    { key: 'cupola', parent: 'turret', local: [-0.18, 2.38, 0.16], relEscape: 1.9, vaultDist: 28, wait: 10 },
    { key: 'loader', parent: 'turret', local: [0.24, 2.3, -0.26], relEscape: -1.9, vaultDist: 28, wait: 18 },
    { key: 'hatchL', parent: 'hull', local: [1.88, 1.36, -0.32], relEscape: -1.35, vaultDist: 24, wait: 26 },
    { key: 'hatchR', parent: 'hull', local: [1.88, 1.32, 0.44], relEscape: 1.35, vaultDist: 24, wait: 34 },
  ],
  // KV-1
  [
    { key: 'cupola', parent: 'turret', local: [-0.42, 2.66, 0.08], relEscape: 2.05, vaultDist: 30, wait: 10 },
    { key: 'loader', parent: 'turret', local: [0.3, 2.56, -0.32], relEscape: -1.85, vaultDist: 28, wait: 18 },
    { key: 'hatchL', parent: 'hull', local: [1.84, 1.66, -0.52], relEscape: -1.35, vaultDist: 26, wait: 26 },
    { key: 'hatchR', parent: 'hull', local: [1.84, 1.66, 0.52], relEscape: 1.35, vaultDist: 26, wait: 34 },
  ],
];

export function computeBailoutHatchExits(
  side: number,
  tankX: number,
  tankY: number,
  tankA: number,
  tankT: number
): HatchExitSpec[] {
  const safeSide = side >= 0 && side < TANK_HATCH_SPECS.length ? side : 0;
  const ca = Math.cos(tankA);
  const sa = Math.sin(tankA);
  const d = tankT - tankA;
  const cd = Math.cos(d);
  const sd = Math.sin(d);
  const [tpx, tpz] = TANK_TURRET_PIVOTS[safeSide];

  return TANK_HATCH_SPECS[safeSide].map((h) => {
    let lx = h.local[0];
    const ly = h.local[1];
    let lz = h.local[2];
    if (h.parent === 'turret') {
      const dx = lx - tpx;
      const dz = lz - tpz;
      lx = tpx + dx * cd - dz * sd;
      lz = tpz + dx * sd + dz * cd;
    }
    const wx = tankX + (lx * ca - lz * sa) * SC;
    const wy = tankY + (lx * sa + lz * ca) * SC;
    const wz = ly * SC;
    const baseHeading = h.parent === 'turret' ? tankT : tankA;
    const runAngle = baseHeading + h.relEscape;
    return {
      hatchKey: h.key,
      exitX: wx,
      exitY: wy,
      exitZ: wz,
      vaultX: wx + Math.cos(runAngle) * h.vaultDist,
      vaultY: wy + Math.sin(runAngle) * h.vaultDist,
      runAngle,
      wait: h.wait,
    };
  });
}

export interface BlackoutFlashState {
  flashAlpha: number;
  redAlpha: number;
  blackAlpha: number;
  showText: boolean;
}

export function computeBlackoutFlashState(age: number): BlackoutFlashState {
  if (age < 10) {
    const t = age / 10;
    return {
      flashAlpha: 0.95 - t * 0.2,
      redAlpha: 0.25 + t * 0.35,
      blackAlpha: 0,
      showText: false,
    };
  }
  if (age < 42) {
    const t = (age - 10) / 32;
    return {
      flashAlpha: Math.max(0, 0.75 * (1 - t)),
      redAlpha: Math.max(0, 0.6 * (1 - t * 0.65)),
      blackAlpha: t * 0.58,
      showText: false,
    };
  }
  if (age < 76) {
    const t = (age - 42) / 34;
    return {
      flashAlpha: 0,
      redAlpha: Math.max(0, 0.21 * (1 - t)),
      blackAlpha: 0.58 + t * 0.42,
      showText: false,
    };
  }
  return {
    flashAlpha: 0,
    redAlpha: 0,
    blackAlpha: 1,
    showText: age >= 84,
  };
}

export function alertTankToAttacker(
  victim: Tank | null | undefined,
  attacker: Tank | null | undefined,
  durationFrames = 560
): boolean {
  if (!victim || victim.dead || victim.hp <= 0) return false;
  if (!attacker || attacker.dead || attacker.hp <= 0) return false;
  if (victim.isAlly === attacker.isAlly) return false;
  victim.priorityFoe = attacker;
  victim.priorityUntil = Math.max(victim.priorityUntil || 0, durationFrames);
  if ((victim.hatch || 0) > 0.25) {
    victim.hatch = 0.25;
  }
  return true;
}

export function canUseBinoculars(
  hatchOpen: boolean,
  hatchProgress: number,
  dead: boolean,
  zoomView: boolean,
  inCamp: boolean
): boolean {
  return Boolean(hatchOpen && hatchProgress >= 0.5 && !dead && !zoomView && !inCamp);
}

export interface CupolaCameraMotion {
  windowFocus: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  rollZ: number;
  pitchOff: number;
  fovBoost: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function computeCupolaCameraMotion(params: {
  side: number;
  yaw: number;
  pitch: number;
  hatch: number;
  speed: number;
  rec: number;
  turnInertia: number;
  timeSec: number;
  onRoad: boolean;
}): CupolaCameraMotion {
  const { side, yaw, pitch, hatch, speed, rec, turnInertia, timeSec, onRoad } = params;
  const numWindows = side === 1 || side === 4 ? 5 : side === 2 ? 0 : side === 5 ? 4 : 6;
  let windowFocus = 0;
  if (numWindows > 0) {
    const step = (Math.PI * 2) / numWindows;
    const viewAngle = -yaw;
    let minAng = Math.PI;
    for (let i = 0; i < numWindows; i++) {
      const targetA = i * step;
      const diff = Math.abs(Math.atan2(Math.sin(viewAngle - targetA), Math.cos(viewAngle - targetA)));
      if (diff < minAng) minAng = diff;
    }
    const closedWeight = clamp01(1 - hatch / 0.35);
    const yawFocus = clamp01(1 - minAng / 0.24);
    const pitchFocus = clamp01(1 - Math.abs(pitch) / 0.28);
    windowFocus = closedWeight * yawFocus * pitchFocus;
  }

  const leanDist = windowFocus * 0.24;
  const dirX = -Math.sin(yaw);
  const dirZ = -Math.cos(yaw);

  // Lower camera slightly into the fighting compartment when looking downward
  const lookDownFactor = pitch < -0.05 ? clamp01((-pitch - 0.05) / 0.85) * (1 - hatch * 0.65) : 0;
  const lookDownY = -0.17 * lookDownFactor;

  // Realistic organic + mechanical camera motion inside and outside the tank
  const absSpd = Math.min(1.4, Math.abs(speed));
  const roadScale = onRoad ? 0.55 : 1.15;
  const exteriorGain = 1 + hatch * 0.45;
  const idleVibY = Math.sin(timeSec * 28.0) * 0.0014 + Math.cos(timeSec * 17.0) * 0.0009;
  const breathY = Math.sin(timeSec * 1.9) * (0.0045 + hatch * 0.0035);
  const breathX = Math.cos(timeSec * 1.15) * (0.0035 + hatch * 0.003);
  const moveBobY =
    absSpd > 0.02
      ? (Math.sin(timeSec * (8.5 + absSpd * 6.5)) * 0.012 + Math.sin(timeSec * 19.2) * 0.004) *
        absSpd *
        roadScale *
        exteriorGain
      : 0;
  const moveSwayX =
    absSpd > 0.02 ? Math.cos(timeSec * 4.7) * 0.009 * absSpd * roadScale * exteriorGain : 0;

  const pitchMotion =
    (absSpd > 0.02 ? Math.sin(timeSec * 6.8) * 0.0085 * absSpd * roadScale : 0) +
    Math.sin(timeSec * 1.6) * (0.0022 + hatch * 0.0025) -
    rec * 0.028 -
    lookDownFactor * 0.018;

  const rollZ =
    Math.max(-0.045, Math.min(0.045, turnInertia * (0.65 + hatch * 0.4))) +
    (absSpd > 0.02 ? Math.sin(timeSec * 5.2) * 0.0095 * absSpd * roadScale * exteriorGain : 0);

  const recBack = rec * 0.055;

  return {
    windowFocus,
    offsetX: dirX * (leanDist - recBack) + (breathX + moveSwayX) * Math.cos(yaw),
    offsetY: lookDownY + windowFocus * 0.008 + idleVibY + breathY + moveBobY,
    offsetZ: dirZ * (leanDist - recBack) - (breathX + moveSwayX) * Math.sin(yaw),
    rollZ,
    pitchOff: pitchMotion,
    fovBoost: windowFocus * 115,
  };
}

export function createInitialInvasionGrid(): InvasionSector[] {
  const sectors: InvasionSector[] = [];
  for (let row = 0; row < MAP_ROWS; row++) {
    for (let col = 0; col < MAP_COLS; col++) {
      const pos = cellToWorld(col, row);
      const rOff = riverSignedOffset(pos.x, pos.y);
      let owner: -1 | 0 | 1 = 0;
      let prog = 0;
      if (rOff < -2400) {
        owner = 1;
        prog = 100;
      } else if (rOff > 2400) {
        owner = -1;
        prog = -100;
      }
      sectors.push({
        col,
        row,
        code: `${GRID_LETTERS[col]}${row + 1}`,
        name: `${GRID_NAMES[col]} ${row + 1}`,
        x: pos.x,
        y: pos.y,
        owner,
        prog,
      });
    }
  }
  return sectors;
}

export function stepInvasionGrid(
  sectors: InvasionSector[],
  allies: readonly Tank[],
  foes: readonly Tank[],
  infantry: readonly { x: number; y: number; ally: boolean; dead: boolean }[],
  playerSide: number | null,
  me?: Tank | null,
  dtScale = 1
): { flipped: InvasionSector[] } {
  const playerIsAllied = getFaction(playerSide) === 0;
  const balances = new Array<number>(sectors.length).fill(0);

  const addUnit = (wx: number, wy: number, factionSign: 1 | -1, weight: number) => {
    const cell = worldToCell(wx, wy);
    const idx = cell.row * MAP_COLS + cell.col;
    if (idx >= 0 && idx < balances.length) {
      balances[idx] += factionSign * weight;
    }
  };

  if (me && !me.dead && me.hp > 0) {
    addUnit(me.x, me.y, playerIsAllied ? 1 : -1, 4);
  }
  for (const a of allies) {
    if (a && !a.dead && a.hp > 0) addUnit(a.x, a.y, playerIsAllied ? 1 : -1, 3);
  }
  for (const f of foes) {
    if (f && !f.dead && f.hp > 0) addUnit(f.x, f.y, playerIsAllied ? -1 : 1, 3);
  }
  for (const m of infantry) {
    if (m && !m.dead) addUnit(m.x, m.y, m.ally ? 1 : -1, 1);
  }

  // Campamentos de esquina proyectan control sólido en su propia casilla base
  addUnit(camps[0].x, camps[0].y, 1, 8);
  addUnit(camps[1].x, camps[1].y, -1, 8);

  const flipped: InvasionSector[] = [];
  for (let i = 0; i < sectors.length; i++) {
    const sec = sectors[i];
    const bal = balances[i];
    if (Math.abs(bal) < 0.5) continue;
    const prevOwner = sec.owner;
    const rate = Math.max(-4.5, Math.min(4.5, bal * 0.42)) * dtScale;
    sec.prog = Math.max(-100, Math.min(100, sec.prog + rate));
    if (sec.prog >= 55) sec.owner = 1;
    else if (sec.prog <= -55) sec.owner = -1;
    else if (Math.abs(sec.prog) < 22) sec.owner = 0;

    if (sec.owner !== prevOwner && sec.owner !== 0) {
      flipped.push(sec);
    }
  }
  return { flipped };
}

export function countSectorOwnership(sectors: readonly InvasionSector[]): {
  allied: number;
  axis: number;
  contested: number;
} {
  let allied = 0;
  let axis = 0;
  let contested = 0;
  for (const s of sectors) {
    if (s.owner === 1) allied++;
    else if (s.owner === -1) axis++;
    else contested++;
  }
  return { allied, axis, contested };
}

export function categorizeVehicleDamage(
  stats: VehicleStats,
  hp: number,
  maxHp: number,
  spec: Pick<TankSpec, 'apMax' | 'heMax'>
): DamageSummary {
  const fieldIssues: string[] = [];
  const baseIssues: string[] = [];

  if (stats.tracks < 25) baseIssues.push(L('Oruga partida (Irreparable en campaña)', 'Thrown track (Base repair only)'));
  else if (stats.tracks < 85) fieldIssues.push(L('Oruga averiada (Reparable)', 'Damaged track (Field repairable)'));

  if (stats.optics < 40) baseIssues.push(L('Visores de cúpula destrozados (Irreparable)', 'Shattered cupola optics (Base repair only)'));
  else if (stats.optics < 85) fieldIssues.push(L('Visores sucios/agrietados (Reparable)', 'Cracked/dirty optics (Field repairable)'));

  if (stats.engine < 30) baseIssues.push(L('Motor crítico (Irreparable en campaña)', 'Critical engine damage (Base repair only)'));
  else if (stats.engine < 85) fieldIssues.push(L('Motor tocado (Reparable)', 'Engine hit (Field repairable)'));

  if (stats.gun < 35) baseIssues.push(L('Cañón averiado (Irreparable en campaña)', 'Damaged cannon breech (Base repair only)'));
  else if (stats.gun < 85) fieldIssues.push(L('Mecanismo de torre tocado (Reparable)', 'Turret drive hit (Field repairable)'));

  if (stats.fuel < 22) baseIssues.push(L('Combustible bajo', 'Low fuel'));
  if (hp < maxHp) baseIssues.push(L('Blindaje perforado (Base)', 'Hull armor breached (Base)'));
  if (stats.ap < Math.ceil(spec.apMax * 0.16) && stats.he < Math.ceil(spec.heMax * 0.16)) {
    baseIssues.push(L('Munición escasa', 'Low ammunition'));
  }

  const canFieldRepair = fieldIssues.length > 0;
  const needsBaseResupply = baseIssues.length > 0;
  const category = needsBaseResupply ? 'base' : canFieldRepair ? 'field' : 'none';
  return {
    category,
    fieldIssues,
    baseIssues,
    canFieldRepair,
    needsBaseResupply,
  };
}

const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export function stepTurretStabilizer(params: {
  aim: number;
  hullA: number;
  hullDelta: number;
  turretIdleFrames: number;
  crewViewingOutsideTurret: boolean;
  isMovingOrTurning: boolean;
  travRate: number;
}): { aim: number; stabilized: boolean } {
  const { aim, hullA, hullDelta, turretIdleFrames, crewViewingOutsideTurret, isMovingOrTurning, travRate } = params;
  const stabilized = !crewViewingOutsideTurret && turretIdleFrames <= 55;
  if (stabilized) {
    return { aim, stabilized: true };
  }
  // Sin estabilizador: la torreta gira junto con el casco y sigue suavemente la dirección del tanque al desplazarse
  let nextAim = wrapAngle(aim + hullDelta);
  if (isMovingOrTurning) {
    const diff = wrapAngle(hullA - nextAim);
    const followStep = Math.max(0.004, travRate * 0.92);
    nextAim = wrapAngle(nextAim + Math.max(-followStep, Math.min(followStep, diff)));
  }
  return { aim: nextAim, stabilized: false };
}

export function hasTerrainLoS(
  fx: number,
  fy: number,
  fzOffset: number,
  tx: number,
  ty: number,
  tzOffset: number,
  walls: readonly HouseWall[] = []
): boolean {
  const dist = Math.hypot(tx - fx, ty - fy);
  if (dist < 45) return true;
  const steps = Math.min(20, Math.max(4, Math.floor(dist / 120)));
  const z0 = ground(fx, fy) + fzOffset;
  const z1 = ground(tx, ty) + tzOffset;
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const px = fx + (tx - fx) * t;
    const py = fy + (ty - fy) * t;
    if (
      walls.some(
        (w) => w.hp > 0 && px >= w[0] && px <= w[0] + w[2] && py >= w[1] && py <= w[1] + w[3]
      )
    ) {
      return false;
    }
    const losZ = z0 + (z1 - z0) * t;
    if (ground(px, py) > losZ + 4.5) return false;
  }
  return true;
}

export function computeConcealment(x: number, y: number): number {
  let cover = 0;
  for (let i = 0; i < trees.length; i++) {
    const tr = trees[i];
    const dx = tr.x - x;
    const dy = tr.y - y;
    const dSq = dx * dx + dy * dy;
    if (dSq < 92 * 92) {
      const d = Math.sqrt(dSq);
      cover += 0.34 * (1 - d / 92);
      if (cover >= 0.64) return 0.64;
    }
  }
  for (let i = 0; i < greenery.length; i++) {
    const gr = greenery[i];
    if (gr.h < 8) continue;
    const dx = gr.x - x;
    const dy = gr.y - y;
    const dSq = dx * dx + dy * dy;
    if (dSq < 68 * 68) {
      const d = Math.sqrt(dSq);
      cover += 0.28 * (1 - d / 68);
      if (cover >= 0.64) return 0.64;
    }
  }
  return Math.min(0.64, cover);
}

export interface StrategicCoverSpot {
  x: number;
  y: number;
  concealment: number;
  score: number;
}

export function findStrategicCoverSpot(params: {
  unit: Tank;
  anchorX: number;
  anchorY: number;
  threatX: number;
  threatY: number;
  walls: readonly HouseWall[];
  squadmates: readonly Tank[];
  bridges?: readonly Bridge[];
  seed?: number;
}): StrategicCoverSpot | null {
  const { unit, anchorX, anchorY, threatX, threatY, walls, squadmates, bridges, seed = 0 } = params;
  const watchDist = Math.hypot(threatX - anchorX, threatY - anchorY);
  const watchAng = watchDist > 40 ? Math.atan2(threatY - anchorY, threatX - anchorX) : unit.a + Math.PI;
  const baseBackAng = watchAng + Math.PI;
  const anchorGround = ground(anchorX, anchorY);

  let best: StrategicCoverSpot | null = null;
  const rings = [240, 420, 620, 840];
  const angleOffsets = [-1.45, -1.05, -0.68, -0.34, 0, 0.34, 0.68, 1.05, 1.45];

  for (const r of rings) {
    for (let ai = 0; ai < angleOffsets.length; ai++) {
      const jitter = (((seed * 37 + ai * 13) % 11) - 5) * 0.03;
      const a = baseBackAng + angleOffsets[ai] + jitter;
      const cx = anchorX + Math.cos(a) * r;
      const cy = anchorY + Math.sin(a) * r;
      if (cx < 260 || cy < 260 || cx > MAP_W - 260 || cy > MAP_H - 260) continue;
      if (isImpassableRiver(cx, cy, bridges) || isOnBridgeSpec(cx, cy, bridges, true)) continue;
      if (minRoadDist(cx, cy) < 52) continue;
      if (camps.some((c) => Math.hypot(cx - c.x, cy - c.y) < 320)) continue;
      if (
        walls.some(
          (w) => w.hp > 0 && cx > w[0] - 26 && cx < w[0] + w[2] + 26 && cy > w[1] - 26 && cy < w[1] + w[3] + 26
        )
      ) {
        continue;
      }
      if (solids.some(([ox, oy, sr]) => Math.hypot(ox - cx, oy - cy) < sr + 28)) continue;
      if (squadmates.some((m) => m !== unit && m.hp > 0 && !m.dead && Math.hypot(m.x - cx, m.y - cy) < 95)) {
        continue;
      }

      const concealment = computeConcealment(cx, cy);
      if (concealment < 0.08 && ground(cx, cy) - anchorGround < 3) continue;
      if (!hasTerrainLoS(cx, cy, 18, anchorX, anchorY, 18, walls)) continue;

      const elevBonus = Math.max(-4, Math.min(18, (ground(cx, cy) - anchorGround) * 0.65));
      const losToThreat = hasTerrainLoS(cx, cy, 18, threatX, threatY, 18, walls) ? 14 : 0;
      const travelPenalty = Math.hypot(cx - unit.x, cy - unit.y) * 0.012;
      const flankBonus = Math.abs(angleOffsets[ai]) > 0.3 && Math.abs(angleOffsets[ai]) < 1.15 ? 7 : 0;
      const score = concealment * 56 + elevBonus + losToThreat + flankBonus - travelPenalty;

      if (!best || score > best.score) {
        best = { x: cx, y: cy, concealment, score };
      }
    }
  }

  return best;
}

export function resolveActiveViewYaw(params: {
  freeCam: boolean;
  rightLook: boolean;
  aim: number;
  lookA: number;
}): number {
  return params.freeCam || params.rightLook ? params.lookA : params.aim;
}

export function evaluateFatalHitOutcome(params: {
  face: 0 | 1 | 2;
  pen: number;
  effArm: number;
  isHE: boolean;
  heDirect: boolean;
  hatchOpen: boolean;
  roll?: number;
}): 'explode' | 'bailout' {
  const r = params.roll ?? Math.random();
  if (params.heDirect) {
    return r < 0.72 ? 'explode' : 'bailout';
  }
  if (params.isHE) {
    return r < 0.28 ? 'explode' : 'bailout';
  }
  const overmatch = params.effArm > 0 ? params.pen / params.effArm : 1.5;
  if (params.face !== 0) {
    // Side or rear hull penetration strikes ammo stowage / fuel tanks far more often
    const chance = overmatch >= 1.4 ? 0.76 : 0.52;
    return r < chance ? 'explode' : 'bailout';
  }
  if (overmatch >= 1.48) {
    return r < 0.62 ? 'explode' : 'bailout';
  }
  if (params.hatchOpen) {
    return r < 0.14 ? 'explode' : 'bailout';
  }
  return r < 0.18 ? 'explode' : 'bailout';
}

export interface FormationDriveCommand {
  speed: number;
  targetAngle: number;
  reversing: boolean;
}

/**
 * Computes formation escort velocity and heading so wingman tanks match the player's
 * forward convoy speed and NEVER drive in reverse while the player advances or holds.
 */
export function computeFormationDrive(params: {
  tankX: number;
  tankY: number;
  tankA: number;
  slotX: number;
  slotY: number;
  leaderA: number;
  leaderSpeed: number;
  maxSpeed: number;
}): FormationDriveCommand {
  const { tankX, tankY, slotX, slotY, leaderA, leaderSpeed, maxSpeed } = params;
  const dx = slotX - tankX;
  const dy = slotY - tankY;
  const slotDist = Math.hypot(dx, dy);

  const fwdX = Math.cos(leaderA);
  const fwdY = Math.sin(leaderA);
  const rightX = -fwdY;
  const rightY = fwdX;

  // Positive alongSlot means the slot is ahead of the tank; negative means the tank overshot ahead of its slot.
  const alongSlot = dx * fwdX + dy * fwdY;
  const latSlot = dx * rightX + dy * rightY;

  // Only allow reversing when the player themselves is clearly reversing
  if (leaderSpeed < -0.04) {
    const revSpeed = Math.max(-maxSpeed * 0.72, Math.min(-0.08, leaderSpeed + alongSlot * 0.008));
    return {
      speed: slotDist < 18 && Math.abs(leaderSpeed) < 0.05 ? 0 : revSpeed,
      targetAngle: leaderA,
      reversing: true,
    };
  }

  // Forward or stationary convoy: NEVER reverse!
  // Compute a smooth lead point ahead along leader's heading so lateral corrections happen smoothly forward.
  const lookAhead = Math.max(85, Math.min(260, 110 + Math.max(0, leaderSpeed) * 90));
  const steerAngle =
    slotDist > 165 && alongSlot > -25
      ? Math.atan2(dy, dx)
      : Math.atan2(
          fwdY * lookAhead + rightY * Math.max(-135, Math.min(135, latSlot * 0.85)),
          fwdX * lookAhead + rightX * Math.max(-135, Math.min(135, latSlot * 0.85))
        );

  const absLeader = Math.max(0, leaderSpeed);
  if (absLeader < 0.025) {
    // Leader stopped: gently roll forward into slot if behind, or halt cleanly if already level/ahead
    if (alongSlot < -18 || slotDist < 26) {
      return { speed: 0, targetAngle: leaderA, reversing: false };
    }
    const catchup = Math.min(maxSpeed * 0.78, Math.max(0.12, slotDist / 95));
    return { speed: catchup, targetAngle: steerAngle, reversing: false };
  }

  // Match leader's exact cruising speed, adjusting gently (+/-) to close gap without overtaking or reversing
  let speed = absLeader;
  if (alongSlot > 24) {
    speed = Math.min(maxSpeed, absLeader + Math.min(0.45, (alongSlot - 24) / 140));
  } else if (alongSlot < -16) {
    // Tank slightly overshot ahead of slot -> throttle down gently (never negative!)
    speed = Math.max(0, absLeader * Math.max(0.15, 1 + alongSlot / 130));
  }
  return {
    speed: Math.max(0, Math.min(maxSpeed, speed)),
    targetAngle: steerAngle,
    reversing: false,
  };
}

export interface StationBonuses {
  reloadMult: number;
  speedMult: number;
  hullTurnMult: number;
  travMult: number;
  spotMult: number;
  accuracySpreadMult: number;
  hullMgManual: boolean;
  autoMapIntel: boolean;
  directDriveForced: boolean;
}

export function getStationBonuses(station: CrewStation): StationBonuses {
  switch (station) {
    case 'gunner':
      return {
        reloadMult: 1,
        speedMult: 1,
        hullTurnMult: 1,
        travMult: 1.35,
        spotMult: 1.05,
        accuracySpreadMult: 0.65,
        hullMgManual: false,
        autoMapIntel: false,
        directDriveForced: false,
      };
    case 'loader':
      return {
        reloadMult: 1.32,
        speedMult: 1,
        hullTurnMult: 1,
        travMult: 0.92,
        spotMult: 0.9,
        accuracySpreadMult: 1,
        hullMgManual: false,
        autoMapIntel: false,
        directDriveForced: false,
      };
    case 'driver':
      return {
        reloadMult: 0.96,
        speedMult: 1.18,
        hullTurnMult: 1.25,
        travMult: 0.9,
        spotMult: 0.95,
        accuracySpreadMult: 1,
        hullMgManual: false,
        autoMapIntel: false,
        directDriveForced: true,
      };
    case 'radio':
      return {
        reloadMult: 1,
        speedMult: 1,
        hullTurnMult: 1,
        travMult: 0.92,
        spotMult: 1.15,
        accuracySpreadMult: 0.92,
        hullMgManual: true,
        autoMapIntel: true,
        directDriveForced: false,
      };
    case 'commander':
    default:
      return {
        reloadMult: 1,
        speedMult: 1,
        hullTurnMult: 1,
        travMult: 1,
        spotMult: 1.2,
        accuracySpreadMult: 0.95,
        hullMgManual: false,
        autoMapIntel: false,
        directDriveForced: false,
      };
  }
}


