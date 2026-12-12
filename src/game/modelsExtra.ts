import { MODELS, type TankModelDef, type TankPart } from './models.ts';

type Vec3 = [number, number, number];

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function makePoly(verts: Vec3[], interiorRef: Vec3): number[] {
  const cx = verts.reduce((s, v) => s + v[0], 0) / verts.length;
  const cy = verts.reduce((s, v) => s + v[1], 0) / verts.length;
  const cz = verts.reduce((s, v) => s + v[2], 0) / verts.length;

  let nx = 0;
  let ny = 0;
  let nz = 0;
  for (let i = 1; i + 1 < verts.length; i++) {
    const cr = cross(sub(verts[i], verts[0]), sub(verts[i + 1], verts[0]));
    nx += cr[0];
    ny += cr[1];
    nz += cr[2];
  }
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len;
  ny /= len;
  nz /= len;
  const area = 0.5 * len;
  const outVec: Vec3 = [cx - interiorRef[0], cy - interiorRef[1], cz - interiorRef[2]];
  if (dot([nx, ny, nz], outVec) < 0) {
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }
  const out: number[] = [
    Number(nx.toFixed(3)),
    Number(ny.toFixed(3)),
    Number(nz.toFixed(3)),
    Number(area.toFixed(4)),
  ];
  for (const v of verts) {
    out.push(Number(v[0].toFixed(3)), Number(v[1].toFixed(3)), Number(v[2].toFixed(3)));
  }
  return out;
}

function pushBox(polys: number[][], x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  const c: Vec3 = [(x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5];
  const faces: Vec3[][] = [
    [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]],
    [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]],
    [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]],
    [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]],
    [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]],
    [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]],
  ];
  for (const f of faces) polys.push(makePoly(f, c));
}

function pushOctPrism(
  polys: number[][],
  ptsBottom: Vec3[],
  ptsTop: Vec3[],
  capBottom = true,
  capTop = true
) {
  const n = ptsBottom.length;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (let i = 0; i < n; i++) {
    cx += ptsBottom[i][0] + ptsTop[i][0];
    cy += ptsBottom[i][1] + ptsTop[i][1];
    cz += ptsBottom[i][2] + ptsTop[i][2];
  }
  const c: Vec3 = [cx / (2 * n), cy / (2 * n), cz / (2 * n)];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    polys.push(makePoly([ptsBottom[i], ptsBottom[j], ptsTop[j], ptsTop[i]], c));
  }
  if (capBottom) polys.push(makePoly(ptsBottom.slice(), c));
  if (capTop) polys.push(makePoly(ptsTop.slice(), c));
}

function pushCylinderX(
  polys: number[][],
  x0: number,
  x1: number,
  cy: number,
  cz: number,
  r0: number,
  r1 = r0,
  segs = 8
) {
  const c: Vec3 = [(x0 + x1) * 0.5, cy, cz];
  const ring0: Vec3[] = [];
  const ring1: Vec3[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const dy = Math.cos(a);
    const dz = Math.sin(a);
    ring0.push([x0, cy + dy * r0, cz + dz * r0]);
    ring1.push([x1, cy + dy * r1, cz + dz * r1]);
  }
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % segs;
    polys.push(makePoly([ring0[i], ring0[j], ring1[j], ring1[i]], c));
  }
  polys.push(makePoly(ring0, c));
  polys.push(makePoly(ring1, c));
}

function pushWheelZ(polys: number[][], cx: number, cy: number, z0: number, z1: number, r: number, segs = 10) {
  const c: Vec3 = [cx, cy, (z0 + z1) * 0.5];
  const r0: Vec3[] = [];
  const r1: Vec3[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const dx = Math.cos(a) * r;
    const dy = Math.sin(a) * r;
    r0.push([cx + dx, cy + dy, z0]);
    r1.push([cx + dx, cy + dy, z1]);
  }
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % segs;
    polys.push(makePoly([r0[i], r0[j], r1[j], r1[i]], c));
  }
  polys.push(makePoly(r0, c));
  polys.push(makePoly(r1, c));
}

function pushTrackLoop(polys: number[][], profile: [number, number][], z0: number, z1: number) {
  const cx = profile.reduce((s, p) => s + p[0], 0) / profile.length;
  const cy = profile.reduce((s, p) => s + p[1], 0) / profile.length;
  const c: Vec3 = [cx, cy, (z0 + z1) * 0.5];
  for (let i = 0; i < profile.length; i++) {
    const j = (i + 1) % profile.length;
    const [ax, ay] = profile[i];
    const [bx, by] = profile[j];
    polys.push(makePoly([[ax, ay, z0], [bx, by, z0], [bx, by, z1], [ax, ay, z1]], c));
  }
}

function buildHellcatModel(): TankModelDef {
  const parts: TankPart[] = [];

  // Running gear (5 large roadwheels + torsion arms + 4 return rollers + sprocket + idler per side)
  for (const s of [-1, 1] as const) {
    const zIn = s < 0 ? -1.16 : 0.88;
    const zOut = s < 0 ? -0.88 : 1.16;
    const zTrkIn = s < 0 ? -1.22 : 0.84;
    const zTrkOut = s < 0 ? -0.84 : 1.22;

    const wheelP: number[][] = [];
    const hubP: number[][] = [];
    for (const wx of [-1.62, -0.82, -0.02, 0.78, 1.56]) {
      pushWheelZ(wheelP, wx, 0.34, zIn, zOut, 0.32, 12);
      pushWheelZ(hubP, wx, 0.34, s < 0 ? -1.19 : 1.14, s < 0 ? -1.14 : 1.19, 0.145, 8);
      // Torsion swing arm behind wheel
      pushBox(hubP, wx - 0.1, 0.32, s < 0 ? -0.92 : 0.78, wx + 0.04, 0.5, s < 0 ? -0.78 : 0.92);
    }
    // 4 return rollers
    for (const rx of [-1.45, -0.52, 0.42, 1.32]) {
      pushWheelZ(wheelP, rx, 0.73, zIn, zOut, 0.1, 8);
    }
    // Front drive sprocket & rear idler
    pushWheelZ(wheelP, 2.26, 0.56, zIn, zOut, 0.29, 12);
    pushWheelZ(hubP, 2.26, 0.56, s < 0 ? -1.2 : 1.15, s < 0 ? -1.15 : 1.2, 0.15, 8);
    pushWheelZ(wheelP, -2.18, 0.54, zIn, zOut, 0.27, 12);
    pushWheelZ(hubP, -2.18, 0.54, s < 0 ? -1.19 : 1.14, s < 0 ? -1.14 : 1.19, 0.13, 8);

    const trackP: number[][] = [];
    pushTrackLoop(
      trackP,
      [
        [-2.24, 0.78],
        [2.32, 0.83],
        [2.54, 0.55],
        [1.76, 0.03],
        [-1.82, 0.03],
        [-2.44, 0.52],
      ],
      zTrkIn,
      zTrkOut
    );

    parts.push({ n: 'hull', k: 'r', c: '#23251f', s, P: wheelP });
    parts.push({ n: 'hull', k: 'r', c: '#4d552c', s, P: hubP });
    parts.push({ n: 'hull', k: 'r', c: '#2c2b26', s, P: trackP });
  }

  // Main Hellcat sloped hull + sharp glacis + rounded transmission nose bulge
  const hullMain: number[][] = [];
  pushBox(hullMain, -2.28, 0.44, -0.86, 2.22, 0.96, 0.86);
  // Front transmission housing bulge
  pushOctPrism(
    hullMain,
    [
      [2.12, 0.46, -0.8],
      [2.52, 0.56, -0.72],
      [2.52, 0.56, 0.72],
      [2.12, 0.46, 0.8],
    ],
    [
      [2.05, 0.96, -0.84],
      [2.58, 0.96, -0.76],
      [2.58, 0.96, 0.76],
      [2.05, 0.96, 0.84],
    ]
  );
  // Sloped upper superstructure (low, sleek wedge)
  pushOctPrism(
    hullMain,
    [
      [-2.38, 0.94, -1.12],
      [2.05, 0.94, -1.12],
      [2.56, 0.96, -0.9],
      [2.56, 0.96, 0.9],
      [2.05, 0.94, 1.12],
      [-2.38, 0.94, 1.12],
    ],
    [
      [-2.22, 1.38, -0.96],
      [1.45, 1.44, -0.96],
      [1.88, 1.38, -0.78],
      [1.88, 1.38, 0.78],
      [1.45, 1.44, 0.96],
      [-2.22, 1.38, 0.96],
    ]
  );
  parts.push({ n: 'hull', k: 'a', c: '#525b2e', s: 0, P: hullMain });

  // Sponsons, mudguards, driver periscope hoods, rear stowage frame & tool mounts
  const hullTrim: number[][] = [];
  pushBox(hullTrim, -2.38, 0.88, -1.25, 2.42, 0.96, -0.88);
  pushBox(hullTrim, -2.38, 0.88, 0.88, 2.42, 0.96, 1.25);
  pushBox(hullTrim, -2.44, 0.54, -0.8, -2.26, 1.18, 0.8);
  // Front tow shackles
  pushBox(hullTrim, 2.52, 0.64, -0.68, 2.66, 0.78, -0.56);
  pushBox(hullTrim, 2.52, 0.64, 0.56, 2.66, 0.78, 0.68);
  // Driver/bow periscope hoods
  pushBox(hullTrim, 1.66, 1.38, -0.64, 1.84, 1.48, -0.4);
  pushBox(hullTrim, 1.66, 1.38, 0.4, 1.84, 1.48, 0.64);
  // Side stowage tool rails & fender braces
  pushBox(hullTrim, -1.45, 1.0, -1.16, 0.85, 1.08, -1.07);
  pushBox(hullTrim, -1.45, 1.0, 1.07, 0.85, 1.08, 1.16);
  // Rear engine bulkhead stowage shelf
  pushBox(hullTrim, -2.46, 1.18, -0.82, -2.28, 1.32, 0.82);
  parts.push({ n: 'hull', k: 'a', c: '#454c27', s: 0, P: hullTrim });

  // Headlight housings + glowing blackout/headlamp lenses on front fenders
  const lampsDark: number[][] = [];
  pushBox(lampsDark, 2.1, 0.96, -1.15, 2.34, 1.12, -0.97);
  pushBox(lampsDark, 2.1, 0.96, 0.97, 2.34, 1.12, 1.15);
  // Exhaust outlets & turret ring collar
  pushBox(lampsDark, -2.52, 0.82, -0.68, -2.36, 0.96, -0.42);
  pushBox(lampsDark, -2.52, 0.82, 0.42, -2.36, 0.96, 0.68);
  parts.push({ n: 'hull', k: 'k', c: '#292c21', s: 0, P: lampsDark });

  const lampLenses: number[][] = [];
  pushBox(lampLenses, 2.32, 0.99, -1.12, 2.37, 1.09, -1.0);
  pushBox(lampLenses, 2.32, 0.99, 1.0, 2.37, 1.09, 1.12);
  parts.push({ n: 'hull', k: 'm', c: '#ebe4c8', s: 0, P: lampLenses });

  // Rear engine deck louvers & twin cooling vents
  const hullDeck: number[][] = [];
  pushBox(hullDeck, -2.14, 1.38, -0.74, -1.12, 1.45, -0.12);
  pushBox(hullDeck, -2.14, 1.38, 0.12, -1.12, 1.45, 0.74);
  pushBox(hullDeck, -1.96, 1.38, -0.09, -1.25, 1.44, 0.09);
  parts.push({ n: 'hull', k: 'k', c: '#24271e', s: 0, P: hullDeck });

  // Hull hatches (driver & bow assistant)
  const hatchL: number[][] = [];
  pushBox(hatchL, 1.18, 1.42, -0.74, 1.62, 1.49, -0.26);
  parts.push({ n: 'hatchL', k: 'a', c: '#454c27', s: 0, P: hatchL });

  const hatchR: number[][] = [];
  pushBox(hatchR, 1.18, 1.42, 0.26, 1.62, 1.49, 0.74);
  parts.push({ n: 'hatchR', k: 'a', c: '#454c27', s: 0, P: hatchR });

  // Allied white star markings on flanks & engine deck
  const stars: number[][] = [];
  pushBox(stars, -0.32, 1.04, -1.07, 0.08, 1.3, -1.03);
  pushBox(stars, -0.32, 1.04, 1.03, 0.08, 1.3, 1.07);
  pushBox(stars, -1.78, 1.44, -0.07, -1.44, 1.47, 0.07);
  parts.push({ n: 'hull', k: 'm', c: '#f2efe0', s: 0, P: stars });

  // Open-top sleek M18 turret walls (4 outer facets + chamfered lower collar + prominent rear bustle)
  const turretWalls: number[][] = [];
  // Turret ring race collar
  pushOctPrism(
    turretWalls,
    [
      [-0.74, 1.39, -0.72],
      [0.82, 1.39, -0.72],
      [0.98, 1.39, -0.38],
      [0.98, 1.39, 0.38],
      [0.82, 1.39, 0.72],
      [-0.74, 1.39, 0.72],
    ],
    [
      [-0.72, 1.46, -0.7],
      [0.8, 1.46, -0.7],
      [0.95, 1.46, -0.36],
      [0.95, 1.46, 0.36],
      [0.8, 1.46, 0.7],
      [-0.72, 1.46, 0.7],
    ]
  );
  // Front cheeks left & right around gun slot
  pushOctPrism(
    turretWalls,
    [
      [0.88, 1.45, -0.69],
      [1.08, 1.45, -0.32],
      [1.08, 1.45, -0.25],
      [0.72, 1.45, -0.58],
    ],
    [
      [0.74, 1.99, -0.58],
      [0.93, 1.99, -0.28],
      [0.93, 1.99, -0.23],
      [0.64, 1.99, -0.5],
    ]
  );
  pushOctPrism(
    turretWalls,
    [
      [0.72, 1.45, 0.58],
      [1.08, 1.45, 0.25],
      [1.08, 1.45, 0.32],
      [0.88, 1.45, 0.69],
    ],
    [
      [0.64, 1.99, 0.5],
      [0.93, 1.99, 0.23],
      [0.93, 1.99, 0.28],
      [0.74, 1.99, 0.58],
    ]
  );
  // Left wall
  pushOctPrism(
    turretWalls,
    [
      [-0.78, 1.45, -0.77],
      [0.88, 1.45, -0.69],
      [0.74, 1.45, -0.54],
      [-0.7, 1.45, -0.62],
    ],
    [
      [-0.68, 2.02, -0.64],
      [0.74, 1.99, -0.58],
      [0.64, 1.99, -0.48],
      [-0.6, 2.02, -0.54],
    ]
  );
  // Right wall
  pushOctPrism(
    turretWalls,
    [
      [-0.7, 1.45, 0.62],
      [0.74, 1.45, 0.54],
      [0.88, 1.45, 0.69],
      [-0.78, 1.45, 0.77],
    ],
    [
      [-0.6, 2.02, 0.54],
      [0.64, 1.99, 0.48],
      [0.74, 1.99, 0.58],
      [-0.68, 2.02, 0.64],
    ]
  );
  // Extended tapered rear bustle counterweight
  pushOctPrism(
    turretWalls,
    [
      [-1.54, 1.52, -0.52],
      [-0.72, 1.45, -0.77],
      [-0.72, 1.45, 0.77],
      [-1.54, 1.52, 0.52],
    ],
    [
      [-1.44, 2.01, -0.46],
      [-0.64, 2.02, -0.64],
      [-0.64, 2.02, 0.64],
      [-1.44, 2.01, 0.46],
    ]
  );
  parts.push({ n: 'turret', k: 'a', c: '#525b2e', s: 0, P: turretWalls });

  // Turret bustle canvas roll & side spare-track racks
  const turretStowage: number[][] = [];
  pushBox(turretStowage, -1.56, 1.72, -0.44, -1.4, 1.98, 0.44);
  pushBox(turretStowage, -0.55, 1.58, -0.79, 0.15, 1.88, -0.69);
  pushBox(turretStowage, -0.55, 1.58, 0.69, 0.15, 1.88, 0.79);
  parts.push({ n: 'turret', k: 'a', c: '#5e553b', s: 0, P: turretStowage });

  // Open-top dark turret interior + breech block + commander/gunner/loader crew silhouettes
  const turretOpenInterior: number[][] = [];
  pushBox(turretOpenInterior, -0.68, 1.48, -0.54, 0.65, 1.56, 0.54);
  pushBox(turretOpenInterior, 0.08, 1.66, -0.14, 0.74, 1.94, 0.14);
  // Gunner & loader shoulders/helmets tucked inside open fighting compartment
  pushBox(turretOpenInterior, -0.34, 1.66, -0.44, -0.04, 1.96, -0.18);
  pushBox(turretOpenInterior, -0.36, 1.66, 0.14, -0.06, 1.94, 0.42);
  parts.push({ n: 'turret', k: 'k', c: '#303429', s: 0, P: turretOpenInterior });

  // White-olive interior armor rim lining
  const turretInnerLining: number[][] = [];
  pushBox(turretInnerLining, -0.66, 1.56, -0.54, 0.62, 1.97, -0.49);
  pushBox(turretInnerLining, -0.66, 1.56, 0.49, 0.62, 1.97, 0.54);
  pushBox(turretInnerLining, -0.68, 1.56, -0.5, -0.6, 1.97, 0.5);
  parts.push({ n: 'turret', k: 'k', c: '#868478', s: 0, P: turretInnerLining });

  // Trolley rail ring on turret coaming (articulated M2 Browning is rendered cleanly by renderer/interior3d)
  const trolleyRail: number[][] = [];
  pushBox(trolleyRail, -0.62, 2.01, 0.18, -0.06, 2.07, 0.56);
  // Bustle grab rails & antenna spring mount
  pushBox(trolleyRail, -1.52, 1.88, -0.46, -1.44, 1.94, 0.46);
  pushBox(trolleyRail, -0.66, 2.02, -0.56, -0.54, 2.18, -0.46);
  pushCylinderX(trolleyRail, -0.61, -0.59, 2.52, -0.51, 0.012, 0.006, 6);
  parts.push({ n: 'turret', k: 'k', c: '#23261f', s: 0, P: trolleyRail });

  const loaderP: number[][] = [];
  pushBox(loaderP, -0.48, 2.02, -0.5, -0.15, 2.07, -0.22);
  parts.push({ n: 'loader', k: 'a', c: '#454c27', s: 0, P: loaderP });

  // 76mm M1A2 gun mantlet rotor, concentric collar, tapered barrel & double-baffle muzzle brake
  const gunMantlet: number[][] = [];
  pushBox(gunMantlet, 0.78, 1.62, -0.33, 1.18, 1.98, 0.33);
  pushCylinderX(gunMantlet, 0.94, 1.24, 1.83, 0, 0.17, 0.155, 10);
  pushCylinderX(gunMantlet, 1.24, 1.62, 1.84, 0, 0.115, 0.1, 8);
  parts.push({ n: 'gun', k: 'a', c: '#485128', s: 0, P: gunMantlet });

  const gunBarrel: number[][] = [];
  pushCylinderX(gunBarrel, 1.62, 3.64, 1.84, 0, 0.082, 0.068, 10);
  parts.push({ n: 'gun', k: 'a', c: '#525b2e', s: 0, P: gunBarrel });

  // Slotted double-baffle M1A2 muzzle brake (rear collar + middle baffle + front crown + dark core)
  const gunBrake: number[][] = [];
  pushCylinderX(gunBrake, 3.64, 3.72, 1.84, 0, 0.102, 0.105, 10);
  pushCylinderX(gunBrake, 3.79, 3.87, 1.84, 0, 0.108, 0.108, 10);
  pushCylinderX(gunBrake, 3.93, 4.02, 1.84, 0, 0.108, 0.1, 10);
  pushCylinderX(gunBrake, 3.66, 3.99, 1.84, 0, 0.072, 0.072, 8);
  parts.push({ n: 'gun', k: 'k', c: '#23261f', s: 0, P: gunBrake });

  return {
    piv: {
      turret: [0.1, 1.46, 0],
      gun: [0.95, 1.84, 0],
      hatches: {
        hatchL: { at: [1.4, 1.45, -0.5], axis: 2, angle: 1.65, parent: 'hull' },
        hatchR: { at: [1.4, 1.45, 0.5], axis: 2, angle: 1.65, parent: 'hull' },
        cupola: { at: [-0.25, 2.04, 0.35], axis: 2, angle: 0, parent: 'turret' },
        loader: { at: [-0.3, 2.05, -0.35], axis: 2, angle: 1.4, parent: 'turret' },
      },
    },
    g: parts,
    holes: [
      ['hull', 1.4, 1.45, -0.5, 0.2, 0.2],
      ['hull', 1.4, 1.45, 0.5, 0.2, 0.2],
      ['turret', -0.1, 1.98, 0.0, 0.48, 0.46],
    ],
  };
}

function buildStugIIIModel(): TankModelDef {
  const parts: TankPart[] = [];

  // Panzer III running gear (6 dual roadwheels + hub caps + 3 return rollers + sprocket + idler per side)
  for (const s of [-1, 1] as const) {
    const zIn = s < 0 ? -1.18 : 0.9;
    const zOut = s < 0 ? -0.9 : 1.18;
    const zTrkIn = s < 0 ? -1.21 : 0.87;
    const zTrkOut = s < 0 ? -0.87 : 1.21;

    const wheelP: number[][] = [];
    const hubP: number[][] = [];
    for (const wx of [-1.62, -0.98, -0.34, 0.3, 0.94, 1.58]) {
      pushWheelZ(wheelP, wx, 0.26, zIn, zOut, 0.245, 12);
      pushWheelZ(hubP, wx, 0.26, s < 0 ? -1.2 : 1.16, s < 0 ? -1.16 : 1.2, 0.11, 8);
    }
    pushWheelZ(wheelP, 2.26, 0.52, zIn, zOut, 0.285, 12);
    pushWheelZ(hubP, 2.26, 0.52, s < 0 ? -1.2 : 1.16, s < 0 ? -1.16 : 1.2, 0.13, 8);
    pushWheelZ(wheelP, -2.24, 0.48, zIn, zOut, 0.265, 12);
    pushWheelZ(hubP, -2.24, 0.48, s < 0 ? -1.2 : 1.16, s < 0 ? -1.16 : 1.2, 0.12, 8);
    for (const rx of [-1.15, 0.0, 1.15]) {
      pushWheelZ(wheelP, rx, 0.68, zIn, zOut, 0.11, 8);
    }

    const trackP: number[][] = [];
    pushTrackLoop(
      trackP,
      [
        [-2.32, 0.72],
        [2.34, 0.76],
        [2.51, 0.5],
        [1.76, 0.02],
        [-1.82, 0.02],
        [-2.46, 0.46],
      ],
      zTrkIn,
      zTrkOut
    );

    parts.push({ n: 'hull', k: 'r', c: '#24231f', s, P: wheelP });
    parts.push({ n: 'hull', k: 'r', c: '#8f7d4b', s, P: hubP });
    parts.push({ n: 'hull', k: 'r', c: '#2f2d28', s, P: trackP });
  }

  // Lower hull + Panzer III sloped engine deck + 80mm bolted front glacis + StuG III Ausf. G casemate
  const hullMain: number[][] = [];
  pushBox(hullMain, -2.42, 0.36, -0.88, 2.34, 0.92, 0.88);
  pushBox(hullMain, -2.52, 0.9, -1.22, 2.46, 1.0, 1.22);
  // Sloped rear engine compartment
  pushOctPrism(
    hullMain,
    [
      [-2.52, 1.0, -1.06],
      [-0.6, 1.0, -1.06],
      [-0.6, 1.0, 1.06],
      [-2.52, 1.0, 1.06],
    ],
    [
      [-2.38, 1.42, -0.96],
      [-0.55, 1.46, -0.96],
      [-0.55, 1.46, 0.96],
      [-2.38, 1.42, 0.96],
    ]
  );
  // Low angular StuG III Ausf. G casemate superstructure (integral to hull)
  pushOctPrism(
    hullMain,
    [
      [-0.65, 1.0, -1.23],
      [1.36, 1.0, -1.23],
      [1.92, 1.0, -0.92],
      [1.92, 1.0, 0.92],
      [1.36, 1.0, 1.23],
      [-0.65, 1.0, 1.23],
    ],
    [
      [-0.55, 1.76, -0.96],
      [1.08, 1.76, -0.96],
      [1.36, 1.74, -0.78],
      [1.36, 1.74, 0.78],
      [1.08, 1.76, 0.96],
      [-0.55, 1.76, 0.96],
    ]
  );
  // Front lower glacis nose wedge + bolted applique armor plate
  pushOctPrism(
    hullMain,
    [
      [1.35, 0.44, -0.94],
      [2.45, 0.88, -0.94],
      [2.45, 0.88, 0.94],
      [1.35, 0.44, 0.94],
    ],
    [
      [1.35, 1.03, -0.94],
      [2.45, 1.01, -0.94],
      [2.45, 1.01, 0.94],
      [1.35, 1.03, 0.94],
    ]
  );
  // Front-left driver armored visor housing (Fahrersehklappe)
  pushBox(hullMain, 1.18, 1.38, -0.78, 1.48, 1.66, -0.28);
  // Sfl.Z.F. 1a gun sight roof hood bulge
  pushBox(hullMain, 0.45, 1.74, -0.44, 0.92, 1.88, -0.14);
  parts.push({ n: 'hull', k: 'a', c: '#ab9558', s: 0, P: hullMain });

  // Segmented spaced Schürzen plates (4 distinct side-armor plates per side + mounting rails + camo variation)
  const schuerzenA: number[][] = [];
  const schuerzenCamo: number[][] = [];
  for (const sideSign of [-1, 1] as const) {
    const zIn = sideSign * 1.29;
    const zOut = sideSign * 1.35;
    // Upper horizontal mounting rail
    pushBox(schuerzenA, -1.9, 1.0, sideSign * 1.24, 1.72, 1.07, sideSign * 1.31);
    const plates: [number, number, boolean][] = [
      [-1.88, -1.04, true],
      [-1.0, -0.12, false],
      [-0.08, 0.8, true],
      [0.84, 1.68, false],
    ];
    for (const [x0, x1, alt] of plates) {
      pushBox(alt ? schuerzenCamo : schuerzenA, x0, 0.5, zIn, x1, 1.03, zOut);
    }
  }
  parts.push({ n: 'hull', k: 'a', c: '#97834c', s: 0, P: schuerzenA });
  parts.push({ n: 'hull', k: 'a', c: '#6e5836', s: 0, P: schuerzenCamo });

  // Engine grilles, exhaust mufflers, tow hooks, spare track links, Notek lamp & remote MG-34 shield
  const hullDetail: number[][] = [];
  pushBox(hullDetail, -2.26, 1.42, -0.74, -1.35, 1.47, -0.14);
  pushBox(hullDetail, -2.26, 1.42, 0.14, -1.35, 1.47, 0.74);
  pushBox(hullDetail, -2.58, 0.76, -0.62, -2.38, 1.02, 0.62);
  // Spare roadwheel rack on rear right engine deck
  pushBox(hullDetail, -1.24, 1.45, 0.36, -0.72, 1.64, 0.88);
  // Front tow hooks & spare track bar across nose
  pushBox(hullDetail, 2.42, 0.78, -0.74, 2.58, 0.94, -0.58);
  pushBox(hullDetail, 2.42, 0.78, 0.58, 2.58, 0.94, 0.74);
  pushBox(hullDetail, 1.72, 1.0, -0.68, 2.28, 1.12, 0.68);
  // Notek blackout headlight on left front fender
  pushBox(hullDetail, 2.12, 1.0, -1.14, 2.34, 1.16, -0.94);
  // Folded gun travel lock brace on front deck
  pushBox(hullDetail, 1.66, 1.02, -0.1, 1.82, 1.18, 0.38);
  // Side towing cable & rear tow pintle
  pushBox(hullDetail, -2.56, 0.72, -0.14, -2.42, 0.9, 0.14);
  pushBox(hullDetail, -1.6, 1.02, -1.18, 0.9, 1.09, -1.08);
  // Remote roof MG-34 armored shield & cradle
  pushBox(hullDetail, -0.12, 1.76, 0.24, -0.02, 2.04, 0.6);
  // Driver vision slit + roof gun sight aperture
  pushBox(hullDetail, 1.44, 1.48, -0.68, 1.51, 1.56, -0.36);
  pushBox(hullDetail, 0.9, 1.78, -0.4, 0.96, 1.85, -0.18);
  parts.push({ n: 'hull', k: 'k', c: '#2d2b26', s: 0, P: hullDetail });

  // Roof MG-34 barrel + drum magazine on right casemate roof
  const roofMg: number[][] = [];
  pushBox(roofMg, -0.02, 1.9, 0.34, 0.24, 2.0, 0.5);
  pushCylinderX(roofMg, 0.24, 0.76, 1.95, 0.42, 0.026, 0.02, 8);
  parts.push({ n: 'hull', k: 'k', c: '#1d1f1d', s: 0, P: roofMg });

  // Balkenkreuz on casemate flanks
  const crossWhite: number[][] = [];
  pushBox(crossWhite, 0.1, 1.32, -1.16, 0.48, 1.44, -1.12);
  pushBox(crossWhite, 0.23, 1.19, -1.16, 0.35, 1.57, -1.12);
  pushBox(crossWhite, 0.1, 1.32, 1.12, 0.48, 1.44, 1.16);
  pushBox(crossWhite, 0.23, 1.19, 1.12, 0.35, 1.57, 1.16);
  parts.push({ n: 'hull', k: 'm', c: '#f2efe0', s: 0, P: crossWhite });

  // Front inspection hatches
  const hatchL: number[][] = [];
  pushBox(hatchL, 1.85, 0.99, -0.76, 2.28, 1.05, -0.24);
  parts.push({ n: 'hatchL', k: 'a', c: '#94804a', s: 0, P: hatchL });

  const hatchR: number[][] = [];
  pushBox(hatchR, 1.85, 0.99, 0.24, 2.28, 1.05, 0.76);
  parts.push({ n: 'hatchR', k: 'a', c: '#94804a', s: 0, P: hatchR });

  // Loader right-side casemate roof hatch
  const loaderP: number[][] = [];
  pushBox(loaderP, -0.35, 1.76, 0.14, 0.25, 1.83, 0.68);
  parts.push({ n: 'loader', k: 'a', c: '#94804a', s: 0, P: loaderP });

  // Commander Cupola on rear-left roof (aligned with CUP[3]: x=-0.55, y=-0.34, top=2.02)
  const cupolaRing: number[][] = [];
  pushOctPrism(
    cupolaRing,
    [
      [-0.84, 1.76, -0.48],
      [-0.68, 1.76, -0.64],
      [-0.4, 1.76, -0.64],
      [-0.24, 1.76, -0.48],
      [-0.24, 1.76, -0.2],
      [-0.4, 1.76, -0.04],
      [-0.68, 1.76, -0.04],
      [-0.84, 1.76, -0.2],
    ],
    [
      [-0.8, 2.02, -0.46],
      [-0.66, 2.02, -0.6],
      [-0.42, 2.02, -0.6],
      [-0.28, 2.02, -0.46],
      [-0.28, 2.02, -0.22],
      [-0.42, 2.02, -0.08],
      [-0.66, 2.02, -0.08],
      [-0.8, 2.02, -0.22],
    ]
  );
  parts.push({ n: 'hull', k: 'a', c: '#9a854d', s: 0, P: cupolaRing });

  // Dark cupola periscope slits around bevel
  const cupolaSlits: number[][] = [];
  pushBox(cupolaSlits, -0.83, 1.88, -0.44, -0.25, 1.95, -0.24);
  pushBox(cupolaSlits, -0.64, 1.88, -0.63, -0.44, 1.95, -0.05);
  parts.push({ n: 'hull', k: 'k', c: '#1c1f21', s: 0, P: cupolaSlits });

  const cupolaLid: number[][] = [];
  pushBox(cupolaLid, -0.78, 2.02, -0.58, -0.3, 2.1, -0.1);
  parts.push({ n: 'cupola', k: 'a', c: '#ab9558', s: 0, P: cupolaLid });

  // Traversing turret-mount collar (pivots within +-0.21 rad)
  const turretMount: number[][] = [];
  pushBox(turretMount, 0.85, 1.24, -0.14, 1.25, 1.68, 0.42);
  parts.push({ n: 'turret', k: 'a', c: '#94804a', s: 0, P: turretMount });

  // Saukopf ("pig's head") rounded-wedge cast mantlet + recoil sleeve + 7.5cm StuK 40 L/48 + slotted double brake
  const gunMantlet: number[][] = [];
  pushOctPrism(
    gunMantlet,
    [
      [1.14, 1.28, -0.18],
      [1.62, 1.38, -0.06],
      [1.62, 1.38, 0.34],
      [1.14, 1.28, 0.46],
    ],
    [
      [1.14, 1.7, -0.14],
      [1.58, 1.63, -0.04],
      [1.58, 1.63, 0.32],
      [1.14, 1.7, 0.42],
    ]
  );
  pushCylinderX(gunMantlet, 1.48, 1.94, 1.5, 0.14, 0.14, 0.11, 10);
  parts.push({ n: 'gun', k: 'a', c: '#9f8a50', s: 0, P: gunMantlet });

  const gunBarrel: number[][] = [];
  pushCylinderX(gunBarrel, 1.94, 4.02, 1.5, 0.14, 0.078, 0.064, 10);
  parts.push({ n: 'gun', k: 'a', c: '#ab9558', s: 0, P: gunBarrel });

  // Slotted double-baffle StuK 40 L/48 muzzle brake
  const gunBrake: number[][] = [];
  pushCylinderX(gunBrake, 4.0, 4.08, 1.5, 0.14, 0.112, 0.116, 10);
  pushCylinderX(gunBrake, 4.15, 4.24, 1.5, 0.14, 0.118, 0.118, 10);
  pushCylinderX(gunBrake, 4.3, 4.38, 1.5, 0.14, 0.118, 0.108, 10);
  pushCylinderX(gunBrake, 4.02, 4.35, 1.5, 0.14, 0.076, 0.076, 8);
  parts.push({ n: 'gun', k: 'k', c: '#232422', s: 0, P: gunBrake });

  return {
    piv: {
      turret: [0.82, 1.5, 0.14],
      gun: [1.18, 1.5, 0.14],
      hatches: {
        hatchL: { at: [2.05, 1.05, -0.5], axis: 2, angle: 1.65, parent: 'hull' },
        hatchR: { at: [2.05, 1.05, 0.5], axis: 2, angle: 1.65, parent: 'hull' },
        cupola: { at: [-0.78, 2.04, -0.34], axis: 2, angle: 1.85, parent: 'hull' },
        loader: { at: [-0.05, 1.8, 0.4], axis: 2, angle: 1.75, parent: 'hull' },
      },
    },
    g: parts,
    holes: [
      ['hull', 2.05, 1.04, -0.5, 0.18, 0.18],
      ['hull', 2.05, 1.04, 0.5, 0.18, 0.18],
      ['hull', -0.55, 2.02, -0.34, 0.22, 0.22],
      ['hull', -0.05, 1.78, 0.4, 0.24, 0.24],
    ],
  };
}

function pushEastBox(
  polys: number[][],
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number
) {
  pushBox(polys, x0, y0, z0, x1, y1, z1);
}

function pushPrismY(polys: number[][], y0: number, y1: number, xzPts: [number, number][]) {
  const ptsBottom: Vec3[] = xzPts.map(([x, z]) => [x, y0, z]);
  const ptsTop: Vec3[] = xzPts.map(([x, z]) => [x, y1, z]);
  pushOctPrism(polys, ptsBottom, ptsTop, true, true);
}

function pushCylinderY(
  polys: number[][],
  y0: number,
  y1: number,
  cx: number,
  cz: number,
  r0: number,
  r1 = r0,
  segs = 10
) {
  const ptsBottom: Vec3[] = [];
  const ptsTop: Vec3[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    ptsBottom.push([cx + dx * r0, y0, cz + dz * r0]);
    ptsTop.push([cx + dx * r1, y1, cz + dz * r1]);
  }
  pushOctPrism(polys, ptsBottom, ptsTop, true, true);
}

function pushCylinderZ(
  polys: number[][],
  z0: number,
  z1: number,
  cx: number,
  cy: number,
  r: number,
  segs = 10
) {
  pushWheelZ(polys, cx, cy, z0, z1, r, segs);
}

function pushQuad(polys: number[][], v0: Vec3, v1: Vec3, v2: Vec3, v3: Vec3) {
  polys.push(makePoly([v0, v1, v2, v3], [0, 1.0, 0]));
}

function buildTigerH1Model(): TankModelDef {
  const parts: TankPart[] = [];
  const base = '#a69662';
  const baseLight = '#b7a670';
  const dark = '#7e7147';
  const trim = '#524a32';
  const steel = '#2e312e';
  const rubber = '#1f201e';
  const track = '#252622';

  // Wide lower hull tub
  const lower: number[][] = [];
  pushPrismY(lower, 0.42, 1.16, [
    [2.64, -1.06],
    [2.9, -0.98],
    [2.9, 0.98],
    [2.64, 1.06],
    [-2.94, 1.06],
    [-3.12, 0.96],
    [-3.12, -0.96],
    [-2.94, -1.06],
  ]);
  parts.push({ n: 'hull', k: 'b', c: dark, s: 0, P: lower });

  // Signature wide boxy Tiger Ausf. H1 superstructure + 100mm vertical front visor plate + sloped lower glacis
  const upper: number[][] = [];
  // Main box superstructure overhanging tracks
  pushEastBox(upper, -3.04, 2.28, 1.16, 1.72, -1.72, 1.72);
  // Sloped upper nose deck ahead of vertical visor plate
  pushQuad(upper, [2.28, 1.72, -1.72], [2.28, 1.72, 1.72], [2.94, 1.24, 1.62], [2.94, 1.24, -1.62]);
  // Vertical 100mm driver/radio bulkhead recessed cleanly on front upper hull
  pushEastBox(upper, 2.18, 2.52, 1.26, 1.72, -1.62, 1.62);
  // Sloped lower front glacis connecting nose to belly
  pushQuad(upper, [2.94, 1.24, 1.62], [2.94, 1.24, -1.62], [2.66, 0.62, -1.06], [2.66, 0.62, 1.06]);
  // Armored Fahrersehklappe driver's visor block (left) & Kugelblende bow MG mount (right)
  pushEastBox(upper, 2.5, 2.66, 1.44, 1.62, -1.16, -0.58);
  pushEastBox(upper, 2.5, 2.66, 1.42, 1.6, 0.56, 0.98);
  // Front armored folding mudguard flaps & side fender skirts (segmented)
  for (const sgn of [-1, 1]) {
    const z0 = sgn < 0 ? -1.86 : 1.68;
    const z1 = sgn < 0 ? -1.68 : 1.86;
    pushEastBox(upper, -2.98, 2.74, 1.04, 1.18, z0, z1);
    // Front fender lip overhanging track
    pushEastBox(upper, 2.74, 3.04, 0.96, 1.14, sgn < 0 ? -1.84 : 1.02, sgn < 0 ? -1.02 : 1.84);
    // Rear mudflap
    pushEastBox(upper, -3.22, -2.96, 0.92, 1.12, sgn < 0 ? -1.82 : 1.04, sgn < 0 ? -1.04 : 1.82);
  }
  parts.push({ n: 'hull', k: 'a', c: base, s: 0, P: upper });

  // Engine deck grilles, Maybach fan louvers, Feifel air cleaners, twin armored exhaust shrouds, Bosch lamp, spare tracks
  const deckDetails: number[][] = [];
  // 4 Maybach engine cooling grilles on rear deck
  pushEastBox(deckDetails, -2.76, -1.58, 1.72, 1.78, -1.36, -0.48);
  pushEastBox(deckDetails, -2.76, -1.58, 1.72, 1.78, 0.48, 1.36);
  pushEastBox(deckDetails, -2.42, -1.66, 1.72, 1.8, -0.38, 0.38);
  // Engine hatch seam ribs
  pushEastBox(deckDetails, -2.86, -1.48, 1.72, 1.75, -0.44, -0.4);
  pushEastBox(deckDetails, -2.86, -1.48, 1.72, 1.75, 0.4, 0.44);
  // Twin vertical armored exhaust shrouds with caps on rear hull plate
  for (const ez of [-0.62, 0.62]) {
    pushEastBox(deckDetails, -3.32, -3.02, 0.98, 1.72, ez - 0.17, ez + 0.17);
    pushCylinderY(deckDetails, 1.66, 1.86, -3.17, ez, 0.085, 0.085, 8);
  }
  // Twin Feifel cylindrical air filter canisters mounted high on rear + intake pipes
  for (const fz of [-1.18, 1.18]) {
    pushCylinderY(deckDetails, 1.24, 1.76, -3.18, fz, 0.16, 0.16, 10);
    pushCylinderX(deckDetails, -3.18, -2.82, 1.74, fz * 0.92, 0.06, 0.06, 6);
  }
  // Spare track links rack across lower front glacis + tow shackles
  pushEastBox(deckDetails, 2.74, 2.98, 0.94, 1.18, -1.04, 1.04);
  pushEastBox(deckDetails, 2.86, 3.06, 1.12, 1.24, -1.38, -1.24);
  pushEastBox(deckDetails, 2.86, 3.06, 1.12, 1.24, 1.24, 1.38);
  // Centered Bosch headlamp on front hull roof
  pushCylinderX(deckDetails, 2.42, 2.66, 1.84, 0, 0.085, 0.075, 8);
  pushEastBox(deckDetails, 2.48, 2.58, 1.72, 1.82, -0.04, 0.04);
  // Side tow cables & jack block at rear
  pushEastBox(deckDetails, -2.8, 1.6, 1.72, 1.78, -1.66, -1.56);
  pushEastBox(deckDetails, -2.8, 1.6, 1.72, 1.78, 1.56, 1.66);
  pushEastBox(deckDetails, -3.26, -3.04, 0.88, 1.18, -0.22, 0.22);
  parts.push({ n: 'hull', k: 'k', c: trim, s: 0, P: deckDetails });

  // Bow MG-34 barrel + armored sleeve
  const bowMg: number[][] = [];
  pushCylinderX(bowMg, 2.62, 3.12, 1.5, 0.77, 0.036, 0.028, 6);
  parts.push({ n: 'hull', k: 'k', c: steel, s: 0, P: bowMg });

  // Wide 725mm heavy Tiger tracks & 8 interleaved Schachtellaufwerk roadwheels per side
  const tracks: number[][] = [];
  const wheels: number[][] = [];
  const rims: number[][] = [];
  for (const sideSign of [-1, 1]) {
    const zIn = sideSign < 0 ? -1.82 : 1.06;
    const zOut = sideSign < 0 ? -1.06 : 1.82;
    const zMid = (zIn + zOut) * 0.5;
    pushEastBox(tracks, -2.98, 2.86, 0.02, 0.2, zIn, zOut);
    pushEastBox(tracks, -2.92, 2.8, 0.9, 1.04, zIn, zOut);
    pushEastBox(tracks, 2.66, 3.0, 0.18, 0.94, zIn, zOut);
    pushEastBox(tracks, -3.1, -2.76, 0.18, 0.94, zIn, zOut);
    for (let w = 0; w < 8; w++) {
      const wx = -2.36 + w * 0.67;
      const wzOff = (w % 2 === 0 ? 0.17 : -0.14) * sideSign;
      pushCylinderZ(rims, zMid + wzOff - 0.13, zMid + wzOff + 0.13, wx, 0.45, 0.4, 12);
      pushCylinderZ(wheels, zMid + wzOff - 0.145, zMid + wzOff + 0.145, wx, 0.45, 0.32, 12);
    }
    // Front toothed drive sprocket & rear idler
    pushCylinderZ(wheels, zIn + 0.06, zOut - 0.06, 2.74, 0.64, 0.37, 12);
    pushCylinderZ(wheels, zIn + 0.06, zOut - 0.06, -2.84, 0.62, 0.34, 12);
  }
  parts.push({ n: 'hull', k: 't', c: track, s: 0, P: tracks });
  parts.push({ n: 'hull', k: 'k', c: rubber, s: 0, P: rims });
  parts.push({ n: 'hull', k: 'w', c: dark, s: 0, P: wheels });

  // Hull crew hatches (driver left, radio operator right)
  const hatchL: number[][] = [];
  pushEastBox(hatchL, 1.38, 2.08, 1.72, 1.81, -1.2, -0.5);
  parts.push({ n: 'hatchL', k: 'a', c: baseLight, s: 0, P: hatchL });
  const hatchR: number[][] = [];
  pushEastBox(hatchR, 1.38, 2.08, 1.72, 1.81, 0.5, 1.2);
  parts.push({ n: 'hatchR', k: 'a', c: baseLight, s: 0, P: hatchR });

  // Horseshoe-shaped heavy Tiger Ausf. H1 turret (curved rear, flat front cheeks)
  const turret: number[][] = [];
  pushPrismY(turret, 1.74, 2.58, [
    [1.26, -0.88],
    [1.26, 0.88],
    [0.58, 1.18],
    [-0.48, 1.2],
    [-1.18, 0.98],
    [-1.52, 0.48],
    [-1.52, -0.48],
    [-1.18, -0.98],
    [-0.48, -1.2],
    [0.58, -1.18],
  ]);
  // Turret roof beveled crown & ventilator fan dome
  pushEastBox(turret, 0.25, 1.12, 2.56, 2.63, -0.78, 0.78);
  pushCylinderY(turret, 2.58, 2.68, 0.22, 0.04, 0.14, 0.12, 10);
  // Iconic rear Rommelkiste stowage bin with angled side chamfers
  pushEastBox(turret, -2.04, -1.44, 1.94, 2.52, -0.82, 0.82);
  pushEastBox(turret, -2.06, -1.42, 2.48, 2.56, -0.84, 0.84);
  // Tall cylindrical H1 drum cupola ring with 5 armored vision hoods
  pushCylinderY(turret, 2.56, 2.89, -0.42, -0.46, 0.35, 0.34, 14);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const hx = -0.42 + Math.cos(a) * 0.34;
    const hz = -0.46 + Math.sin(a) * 0.34;
    pushEastBox(turret, hx - 0.06, hx + 0.06, 2.66, 2.82, hz - 0.06, hz + 0.06);
  }
  parts.push({ n: 'turret', k: 'a', c: base, s: 0, P: turret });

  // Turret exterior steel details: spare track links on turret cheeks + Nebelkerzen smoke launchers + pistol port
  const turretGear: number[][] = [];
  for (const sgn of [-1, 1]) {
    // 5 spare track links hanging on each turret flank
    pushEastBox(turretGear, -0.92, 0.44, 1.94, 2.46, sgn < 0 ? -1.28 : 1.18, sgn < 0 ? -1.18 : 1.28);
    // Triple smoke grenade discharger tubes on front cheeks
    for (let k = 0; k < 3; k++) {
      pushCylinderX(turretGear, 0.94 + k * 0.07, 1.26 + k * 0.07, 2.34 + k * 0.05, sgn * 1.18, 0.036, 0.036, 6);
    }
  }
  // Escape hatch drum on right rear turret flank
  pushCylinderZ(turretGear, 0.98, 1.18, -1.04, 2.16, 0.24, 10);
  parts.push({ n: 'turret', k: 'k', c: trim, s: 0, P: turretGear });

  // Cupola hatch lid & loader hatch
  const cupola: number[][] = [];
  pushCylinderY(cupola, 2.88, 2.96, -0.42, -0.46, 0.35, 0.33, 14);
  parts.push({ n: 'cupola', k: 'a', c: dark, s: 0, P: cupola });

  const loader: number[][] = [];
  pushEastBox(loader, -0.44, 0.18, 2.57, 2.66, 0.14, 0.72);
  parts.push({ n: 'loader', k: 'a', c: dark, s: 0, P: loader });

  // Massive full-width Tiger gun mantlet with armored ribs + stepped recoil collar + 88mm KwK 36 L/56 + 2-chamber muzzle brake
  const mantlet: number[][] = [];
  pushEastBox(mantlet, 1.22, 1.62, 1.88, 2.46, -0.88, 0.88);
  // Sculpted armored mantlet cheek bulges + binocular sight brow + coax MG-34 shroud
  pushEastBox(mantlet, 1.56, 1.76, 1.98, 2.36, -0.64, 0.64);
  pushCylinderX(mantlet, 1.64, 2.38, 2.18, 0, 0.21, 0.16, 12);
  // Coax MG-34 port on right side of mantlet
  pushCylinderX(mantlet, 1.68, 1.92, 2.18, 0.38, 0.04, 0.034, 6);
  parts.push({ n: 'gun', k: 'a', c: dark, s: 0, P: mantlet });

  const barrel: number[][] = [];
  // Two-stage tapered 88mm L/56 barrel
  pushCylinderX(barrel, 2.36, 3.65, 2.18, 0, 0.125, 0.102, 12);
  pushCylinderX(barrel, 3.63, 4.98, 2.18, 0, 0.102, 0.084, 12);
  parts.push({ n: 'gun', k: 'a', c: baseLight, s: 0, P: barrel });

  // Authentic German double-baffle 88mm muzzle brake
  const brake: number[][] = [];
  pushCylinderX(brake, 4.92, 5.06, 2.18, 0, 0.175, 0.18, 12);
  pushCylinderX(brake, 5.14, 5.26, 2.18, 0, 0.185, 0.185, 12);
  pushCylinderX(brake, 5.34, 5.48, 2.18, 0, 0.175, 0.145, 12);
  pushCylinderX(brake, 4.94, 5.44, 2.18, 0, 0.095, 0.095, 10);
  parts.push({ n: 'gun', k: 'k', c: '#232422', s: 0, P: brake });

  return {
    piv: {
      turret: [0.0, 1.74, 0],
      gun: [1.36, 2.18, 0],
      hatches: {
        hatchL: { at: [1.38, 1.79, -0.85], axis: 2, angle: 1.75, parent: 'hull' },
        hatchR: { at: [1.38, 1.79, 0.85], axis: 2, angle: 1.75, parent: 'hull' },
        cupola: { at: [-0.76, 2.91, -0.46], axis: 2, angle: 1.9, parent: 'turret' },
        loader: { at: [-0.44, 2.62, 0.43], axis: 2, angle: 1.8, parent: 'turret' },
      },
    },
    g: parts,
    holes: [
      ['hull', 1.73, 1.72, -0.85, 0.28, 0.28],
      ['hull', 1.73, 1.72, 0.85, 0.28, 0.28],
      ['turret', -0.42, 2.88, -0.46, 0.27, 0.27],
      ['turret', -0.14, 2.57, 0.43, 0.24, 0.24],
    ],
  };
}

function buildT34Model(): TankModelDef {
  const parts: TankPart[] = [];
  const base = '#4c5e37';
  const baseLight = '#5a6e42';
  const dark = '#39482a';
  const trim = '#2c3721';
  const wood = '#6b5336';
  const rubber = '#1f211e';
  const track = '#252622';

  // Lower hull tub
  const lower: number[][] = [];
  pushEastBox(lower, -2.56, 2.18, 0.42, 0.98, -0.96, 0.96);
  parts.push({ n: 'hull', k: 'b', c: dark, s: 0, P: lower });

  // Authentic sloped T-34/76 Model 1943 hull (60° front glacis, 40° side sponsons, sloped engine rear)
  const hull: number[][] = [];
  const pF0 = 2.82;
  const pF1 = 1.42;
  const pR0 = -2.88;
  const pR1 = -2.26;
  // Upper front 60° sloped glacis
  pushQuad(hull, [pF0, 0.92, -1.42], [pF0, 0.92, 1.42], [pF1, 1.56, 1.06], [pF1, 1.56, -1.06]);
  // Rear sloped transmission plate
  pushQuad(hull, [pR0, 0.96, 1.4], [pR0, 0.96, -1.4], [pR1, 1.52, -1.04], [pR1, 1.52, 1.04]);
  // Flat armored top engine & turret deck
  pushQuad(hull, [pR1, 1.52, -1.04], [pF1, 1.56, -1.06], [pF1, 1.56, 1.06], [pR1, 1.52, 1.04]);
  // Sloped side sponsons (40° angle)
  pushQuad(hull, [pR0, 0.96, -1.4], [pF0, 0.92, -1.42], [pF1, 1.56, -1.06], [pR1, 1.52, -1.04]);
  pushQuad(hull, [pF0, 0.92, 1.42], [pR0, 0.96, 1.4], [pR1, 1.52, 1.04], [pF1, 1.56, 1.06]);
  // Lower sloped belly nose & rear lower hull
  pushQuad(hull, [2.18, 0.42, 0.96], [2.18, 0.42, -0.96], [pF0, 0.92, -1.42], [pF0, 0.92, 1.42]);
  pushQuad(hull, [-2.56, 0.42, -0.96], [-2.56, 0.42, 0.96], [pR0, 0.96, 1.4], [pR0, 0.96, -1.4]);
  // Rounded Soviet front mudguards & side fender shelves
  for (const sgn of [-1, 1]) {
    pushEastBox(hull, 2.34, 2.94, 0.86, 0.96, sgn < 0 ? -1.48 : 0.98, sgn < 0 ? -0.98 : 1.48);
    pushEastBox(hull, -2.84, 2.4, 0.92, 1.0, sgn < 0 ? -1.48 : 1.38, sgn < 0 ? -1.38 : 1.48);
  }
  parts.push({ n: 'hull', k: 'a', c: base, s: 0, P: hull });

  // Authentic Soviet exterior equipment: 3 cylindrical external fuel drums, engine intake grilles, twin exhausts, DT bow MG, headlamp, tow hooks, wooden unditching log
  const details: number[][] = [];
  // Engine radiator louvered cover & rear circular transmission hatch
  pushEastBox(details, -2.18, -1.16, 1.52, 1.62, -0.78, 0.78);
  pushCylinderY(details, 1.52, 1.58, -2.52, 0, 0.24, 0.24, 10);
  // Twin tilted Soviet exhaust pipes on rear plate
  pushCylinderX(details, -3.02, -2.62, 1.18, -0.58, 0.068, 0.068, 8);
  pushCylinderX(details, -3.02, -2.62, 1.18, 0.58, 0.068, 0.068, 8);
  // Iconic cylindrical Soviet external fuel tanks on rear side sponsons
  pushCylinderX(details, -2.38, -1.48, 1.24, -1.52, 0.175, 0.175, 10);
  pushCylinderX(details, -2.38, -1.48, 1.24, 1.52, 0.175, 0.175, 10);
  pushCylinderX(details, -1.36, -0.52, 1.24, 1.52, 0.175, 0.175, 10);
  // Armored stowage box on left sponson + spare track links across nose
  pushEastBox(details, -1.24, -0.24, 1.08, 1.34, -1.5, -1.26);
  pushEastBox(details, 2.52, 2.8, 0.94, 1.08, -0.78, 0.78);
  // Front tow hooks & left-side headlamp
  pushEastBox(details, 2.74, 2.94, 0.88, 1.02, -0.96, -0.82);
  pushEastBox(details, 2.74, 2.94, 0.88, 1.02, 0.82, 0.96);
  pushCylinderX(details, 1.56, 1.78, 1.52, -1.16, 0.07, 0.06, 8);
  // Armored DT bow MG ball mount + barrel
  pushEastBox(details, 1.98, 2.26, 1.16, 1.38, 0.34, 0.72);
  pushCylinderX(details, 2.2, 2.74, 1.26, 0.53, 0.036, 0.028, 6);
  parts.push({ n: 'hull', k: 'k', c: trim, s: 0, P: details });

  // Classic Soviet wooden unditching log strapped on left flank
  const logParts: number[][] = [];
  pushCylinderX(logParts, -2.28, -0.68, 1.06, -1.54, 0.09, 0.085, 8);
  parts.push({ n: 'hull', k: 'k', c: wood, s: 0, P: logParts });

  // Wide Soviet tracks & 5 large Christie roadwheels with rubber tires + spoked steel hubs
  const tracks: number[][] = [];
  const wheels: number[][] = [];
  const rims: number[][] = [];
  for (const sideSign of [-1, 1]) {
    const zIn = sideSign < 0 ? -1.48 : 0.96;
    const zOut = sideSign < 0 ? -0.96 : 1.48;
    pushEastBox(tracks, -2.64, 2.54, 0.02, 0.18, zIn, zOut);
    pushEastBox(tracks, -2.58, 2.5, 0.82, 0.94, zIn, zOut);
    pushEastBox(tracks, 2.38, 2.74, 0.18, 0.88, zIn, zOut);
    pushEastBox(tracks, -2.78, -2.44, 0.18, 0.88, zIn, zOut);
    for (let w = 0; w < 5; w++) {
      const wx = -1.94 + w * 0.96;
      pushCylinderZ(rims, zIn + 0.05, zOut - 0.05, wx, 0.45, 0.41, 12);
      pushCylinderZ(wheels, zIn + 0.035, zOut - 0.035, wx, 0.45, 0.31, 12);
    }
    pushCylinderZ(wheels, zIn + 0.06, zOut - 0.06, 2.52, 0.62, 0.3, 10);
    pushCylinderZ(wheels, zIn + 0.06, zOut - 0.06, -2.58, 0.6, 0.33, 10);
  }
  parts.push({ n: 'hull', k: 't', c: track, s: 0, P: tracks });
  parts.push({ n: 'hull', k: 'k', c: rubber, s: 0, P: rims });
  parts.push({ n: 'hull', k: 'w', c: dark, s: 0, P: wheels });

  // Protruding sloped driver's hatch on front glacis (with twin periscope hoods)
  const hatchL: number[][] = [];
  pushEastBox(hatchL, 1.62, 2.18, 1.28, 1.44, -0.62, -0.04);
  pushEastBox(hatchL, 1.76, 1.98, 1.42, 1.5, -0.52, -0.36);
  pushEastBox(hatchL, 1.76, 1.98, 1.42, 1.5, -0.28, -0.12);
  parts.push({ n: 'hatchL', k: 'a', c: baseLight, s: 0, P: hatchL });
  const hatchR: number[][] = [];
  pushEastBox(hatchR, 1.62, 2.1, 1.24, 1.34, 0.22, 0.68);
  parts.push({ n: 'hatchR', k: 'a', c: dark, s: 0, P: hatchR });

  // Iconic cast hexagonal "Gajka" Model 1943 T-34/76 turret with tapered sloped cheeks
  const turret: number[][] = [];
  const tBot: Vec3[] = [
    [1.38, 1.56, -0.52],
    [1.38, 1.56, 0.52],
    [0.44, 1.56, 0.94],
    [-0.78, 1.56, 0.78],
    [-1.08, 1.56, 0.36],
    [-1.08, 1.56, -0.36],
    [-0.78, 1.56, -0.78],
    [0.44, 1.56, -0.94],
  ];
  const tTop: Vec3[] = [
    [1.16, 2.32, -0.44],
    [1.16, 2.32, 0.44],
    [0.36, 2.32, 0.76],
    [-0.68, 2.32, 0.62],
    [-0.92, 2.32, 0.28],
    [-0.92, 2.32, -0.28],
    [-0.68, 2.32, -0.62],
    [0.36, 2.32, -0.76],
  ];
  pushOctPrism(turret, tBot, tTop, true, true);
  // Roof ventilator dome & PT-4-7 commander periscope hood
  pushCylinderY(turret, 2.3, 2.4, -0.64, 0, 0.14, 0.12, 10);
  pushEastBox(turret, 0.48, 0.72, 2.3, 2.44, -0.42, -0.18);
  // Commander hatch rim (left side of turret) + loader hatch rim (right side - "Mickey Mouse" twin hatches)
  pushCylinderY(turret, 2.3, 2.4, -0.18, 0.18, 0.29, 0.27, 12);
  pushCylinderY(turret, 2.3, 2.38, 0.24, -0.28, 0.26, 0.24, 12);
  parts.push({ n: 'turret', k: 'a', c: base, s: 0, P: turret });

  // Turret side grab handrails for tank-riding Soviet infantry
  const rails: number[][] = [];
  for (const sgn of [-1, 1]) {
    pushCylinderX(rails, -0.64, 0.34, 2.02, sgn * 0.88, 0.022, 0.022, 6);
  }
  parts.push({ n: 'turret', k: 'k', c: trim, s: 0, P: rails });

  // Twin "Mickey Mouse" round roof hatches
  const cupola: number[][] = [];
  pushCylinderY(cupola, 2.39, 2.46, -0.18, 0.18, 0.29, 0.27, 12);
  parts.push({ n: 'cupola', k: 'a', c: baseLight, s: 0, P: cupola });

  const loader: number[][] = [];
  pushCylinderY(loader, 2.37, 2.44, 0.24, -0.28, 0.26, 0.24, 12);
  parts.push({ n: 'loader', k: 'a', c: baseLight, s: 0, P: loader });

  // Curved armored F-34 gun mantlet + under-barrel recoil recuperator shroud + tapered 76.2mm F-34 barrel
  const gunMantlet: number[][] = [];
  pushEastBox(gunMantlet, 1.18, 1.66, 1.72, 2.16, -0.44, 0.44);
  pushCylinderZ(gunMantlet, -0.42, 0.42, 1.46, 1.94, 0.22, 10);
  // Armored recuperator housing beneath the barrel (iconic T-34 silhouette)
  pushEastBox(gunMantlet, 1.56, 2.38, 1.78, 1.96, -0.13, 0.13);
  parts.push({ n: 'gun', k: 'a', c: dark, s: 0, P: gunMantlet });

  const barrel: number[][] = [];
  pushCylinderX(barrel, 1.96, 3.96, 1.96, 0, 0.086, 0.062, 12);
  parts.push({ n: 'gun', k: 'a', c: baseLight, s: 0, P: barrel });

  return {
    piv: {
      turret: [0.34, 1.56, 0],
      gun: [1.34, 1.95, 0],
      hatches: {
        hatchL: { at: [1.62, 1.4, -0.33], axis: 2, angle: 1.65, parent: 'hull' },
        hatchR: { at: [1.62, 1.34, 0.45], axis: 2, angle: 1.65, parent: 'hull' },
        cupola: { at: [0.1, 2.43, 0.18], axis: 2, angle: 1.85, parent: 'turret' },
        loader: { at: [0.5, 2.41, -0.28], axis: 2, angle: 1.85, parent: 'turret' },
      },
    },
    g: parts,
    holes: [
      ['hull', 1.88, 1.32, -0.33, 0.24, 0.24],
      ['hull', 1.88, 1.3, 0.45, 0.22, 0.22],
      ['turret', -0.18, 2.38, 0.18, 0.24, 0.24],
      ['turret', 0.24, 2.34, -0.28, 0.22, 0.22],
    ],
  };
}

function buildKV1Model(): TankModelDef {
  const parts: TankPart[] = [];
  const base = '#465634';
  const baseLight = '#54663f';
  const dark = '#354227';
  const trim = '#28321e';
  const steel = '#2c2f2c';
  const track = '#222420';

  // Long heavy welded KV-1 lower hull
  const lower: number[][] = [];
  pushEastBox(lower, -3.14, 2.94, 0.42, 1.1, -1.04, 1.04);
  parts.push({ n: 'hull', k: 'b', c: dark, s: 0, P: lower });

  // Heavy KV-1 welded upper hull with stepped driver's breastplate, sloped nose & rounded sloped rear tail
  const upper: number[][] = [];
  pushEastBox(upper, -2.74, 2.18, 1.08, 1.64, -1.52, 1.52);
  // Sloped upper glacis leading into vertical 75mm driver/MG step
  pushQuad(upper, [2.18, 1.64, -1.52], [2.18, 1.64, 1.52], [2.98, 1.26, 1.48], [2.98, 1.26, -1.48]);
  // Vertical heavy driver visor plate + bolted brow
  pushEastBox(upper, 2.12, 2.48, 1.34, 1.64, -1.04, 1.04);
  // Sloped lower front nose
  pushQuad(upper, [2.98, 1.26, 1.48], [2.98, 1.26, -1.48], [2.72, 0.66, -1.04], [2.72, 0.66, 1.04]);
  // Characteristic KV-1 sloped rear hull deck
  pushQuad(upper, [-2.74, 1.64, 1.52], [-2.74, 1.64, -1.52], [-3.22, 1.14, -1.46], [-3.22, 1.14, 1.46]);
  // Wide heavy fenders + triangular mudguard brackets + dual armored stowage boxes
  for (const sgn of [-1, 1]) {
    const zIn = sgn < 0 ? -1.68 : 1.48;
    const zOut = sgn < 0 ? -1.48 : 1.68;
    pushEastBox(upper, -3.14, 2.96, 1.02, 1.12, zIn, zOut);
    pushEastBox(upper, -1.78, 0.92, 1.12, 1.44, sgn < 0 ? -1.66 : 1.36, sgn < 0 ? -1.36 : 1.66);
  }
  parts.push({ n: 'hull', k: 'a', c: base, s: 0, P: upper });

  // Engine radiator grilles, armored intake vents, twin exhaust pipes, bow DT MG, front headlamp, tow hooks
  const details: number[][] = [];
  pushEastBox(details, -2.68, -1.32, 1.64, 1.72, -1.14, 1.14);
  pushEastBox(details, -2.52, -1.46, 1.72, 1.76, -0.94, -0.2);
  pushEastBox(details, -2.52, -1.46, 1.72, 1.76, 0.2, 0.94);
  pushCylinderX(details, -3.32, -2.96, 1.38, -0.72, 0.085, 0.085, 8);
  pushCylinderX(details, -3.32, -2.96, 1.38, 0.72, 0.085, 0.085, 8);
  // Driver's armored visor slit block & DT bow MG ball mount
  pushEastBox(details, 2.46, 2.6, 1.42, 1.58, -0.62, -0.14);
  pushEastBox(details, 2.46, 2.62, 1.4, 1.58, 0.34, 0.72);
  pushCylinderX(details, 2.54, 3.04, 1.48, 0.54, 0.038, 0.03, 6);
  // Front heavy tow hooks & headlamp
  pushEastBox(details, 2.88, 3.12, 1.06, 1.24, -1.12, -0.96);
  pushEastBox(details, 2.88, 3.12, 1.06, 1.24, 0.96, 1.12);
  pushCylinderX(details, 2.46, 2.7, 1.64, -1.18, 0.075, 0.065, 8);
  parts.push({ n: 'hull', k: 'k', c: trim, s: 0, P: details });

  // Heavy KV-1 wide tracks, 6 steel-rimmed roadwheels + 3 return rollers per side
  const tracks: number[][] = [];
  const wheels: number[][] = [];
  for (const sideSign of [-1, 1]) {
    const zIn = sideSign < 0 ? -1.66 : 1.02;
    const zOut = sideSign < 0 ? -1.02 : 1.66;
    pushEastBox(tracks, -3.12, 2.94, 0.02, 0.2, zIn, zOut);
    pushEastBox(tracks, -3.04, 2.88, 0.9, 1.04, zIn, zOut);
    pushEastBox(tracks, 2.76, 3.1, 0.18, 0.96, zIn, zOut);
    pushEastBox(tracks, -3.22, -2.9, 0.18, 0.96, zIn, zOut);
    for (let w = 0; w < 6; w++) {
      const wx = -2.32 + w * 0.92;
      pushCylinderZ(wheels, zIn + 0.06, zOut - 0.06, wx, 0.44, 0.35, 12);
    }
    for (let r = 0; r < 3; r++) {
      const rx = -1.72 + r * 1.68;
      pushCylinderZ(wheels, zIn + 0.1, zOut - 0.1, rx, 0.88, 0.14, 8);
    }
    pushCylinderZ(wheels, zIn + 0.06, zOut - 0.06, 2.9, 0.64, 0.35, 12);
    pushCylinderZ(wheels, zIn + 0.06, zOut - 0.06, -3.0, 0.64, 0.36, 12);
  }
  parts.push({ n: 'hull', k: 't', c: track, s: 0, P: tracks });
  parts.push({ n: 'hull', k: 'w', c: dark, s: 0, P: wheels });

  const hatchL: number[][] = [];
  pushEastBox(hatchL, 1.48, 2.12, 1.64, 1.72, -0.84, -0.22);
  parts.push({ n: 'hatchL', k: 'a', c: baseLight, s: 0, P: hatchL });
  const hatchR: number[][] = [];
  pushEastBox(hatchR, 1.48, 2.12, 1.64, 1.72, 0.22, 0.84);
  parts.push({ n: 'hatchR', k: 'a', c: baseLight, s: 0, P: hatchR });

  // Heavy welded KV-1 turret with bolted appliqué armor cheeks, sloped rear bustle & rear defensive DT MG
  const turret: number[][] = [];
  const kvBot: Vec3[] = [
    [1.3, 1.64, -0.78],
    [1.3, 1.64, 0.78],
    [0.34, 1.64, 1.02],
    [-1.18, 1.64, 0.92],
    [-1.64, 1.64, 0.52],
    [-1.64, 1.64, -0.52],
    [-1.18, 1.64, -0.92],
    [0.34, 1.64, -1.02],
  ];
  const kvTop: Vec3[] = [
    [1.14, 2.58, -0.7],
    [1.14, 2.58, 0.7],
    [0.28, 2.58, 0.88],
    [-1.1, 2.58, 0.8],
    [-1.48, 2.58, 0.44],
    [-1.48, 2.58, -0.44],
    [-1.1, 2.58, -0.8],
    [0.28, 2.58, -0.88],
  ];
  pushOctPrism(turret, kvBot, kvTop, true, true);
  // Roof periscope hoods & heavy commander cupola ring
  pushEastBox(turret, 0.46, 0.72, 2.56, 2.7, -0.56, -0.32);
  pushEastBox(turret, 0.46, 0.72, 2.56, 2.7, 0.32, 0.56);
  pushCylinderY(turret, 2.56, 2.7, -0.42, 0.08, 0.33, 0.31, 12);
  parts.push({ n: 'turret', k: 'a', c: base, s: 0, P: turret });

  // Bolted appliqué side armor slabs + rear defensive DT MG ball mount + turret handrails
  const applique: number[][] = [];
  for (const sgn of [-1, 1]) {
    pushEastBox(applique, -1.02, 0.36, 1.78, 2.44, sgn < 0 ? -1.04 : 0.92, sgn < 0 ? -0.92 : 1.04);
    pushCylinderX(applique, -0.94, 0.24, 2.28, sgn * 1.08, 0.022, 0.022, 6);
  }
  // Rear turret defensive MG ball mount & barrel
  pushEastBox(applique, -1.68, -1.48, 1.98, 2.24, -0.18, 0.18);
  pushCylinderX(applique, -2.02, -1.62, 2.11, 0, 0.04, 0.03, 6);
  parts.push({ n: 'turret', k: 'k', c: steel, s: 0, P: applique });

  const cupola: number[][] = [];
  pushCylinderY(cupola, 2.69, 2.77, -0.42, 0.08, 0.32, 0.3, 12);
  parts.push({ n: 'cupola', k: 'a', c: baseLight, s: 0, P: cupola });

  const loader: number[][] = [];
  pushEastBox(loader, 0.04, 0.58, 2.58, 2.66, -0.58, -0.04);
  parts.push({ n: 'loader', k: 'a', c: dark, s: 0, P: loader });

  // Heavy square bolted KV-1 mantlet + recoil recuperator box + tapered 76.2mm ZiS-5 gun
  const mantlet: number[][] = [];
  pushEastBox(mantlet, 1.18, 1.66, 1.84, 2.38, -0.54, 0.54);
  pushEastBox(mantlet, 1.62, 2.32, 1.94, 2.24, -0.18, 0.18);
  parts.push({ n: 'gun', k: 'a', c: dark, s: 0, P: mantlet });

  const barrel: number[][] = [];
  pushCylinderX(barrel, 2.28, 4.12, 2.1, 0, 0.09, 0.068, 12);
  parts.push({ n: 'gun', k: 'a', c: baseLight, s: 0, P: barrel });

  return {
    piv: {
      turret: [0.18, 1.64, 0],
      gun: [1.34, 2.1, 0],
      hatches: {
        hatchL: { at: [1.48, 1.7, -0.53], axis: 2, angle: 1.75, parent: 'hull' },
        hatchR: { at: [1.48, 1.7, 0.53], axis: 2, angle: 1.75, parent: 'hull' },
        cupola: { at: [-0.74, 2.73, 0.08], axis: 2, angle: 1.85, parent: 'turret' },
        loader: { at: [0.04, 2.62, -0.31], axis: 2, angle: 1.8, parent: 'turret' },
      },
    },
    g: parts,
    holes: [
      ['hull', 1.8, 1.64, -0.53, 0.24, 0.24],
      ['hull', 1.8, 1.64, 0.53, 0.24, 0.24],
      ['turret', -0.42, 2.68, 0.08, 0.26, 0.26],
      ['turret', 0.3, 2.58, -0.31, 0.24, 0.24],
    ],
  };
}

export const M18_HELLCAT_MODEL: TankModelDef = buildHellcatModel();
export const STUG_III_MODEL: TankModelDef = buildStugIIIModel();
export const TIGER_H1_MODEL: TankModelDef = buildTigerH1Model();
export const T34_MODEL: TankModelDef = buildT34Model();
export const KV1_MODEL: TankModelDef = buildKV1Model();
export const ALL_MODELS: TankModelDef[] = [
  ...MODELS,
  M18_HELLCAT_MODEL,
  STUG_III_MODEL,
  TIGER_H1_MODEL,
  T34_MODEL,
  KV1_MODEL,
];


