import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BRIDGE_SPECS,
  CUP,
  G_GRAV,
  GROUP_DEFS,
  HOUSE_BLUEPRINTS,
  MAP_CX,
  MAP_CY,
  MAP_H,
  MAP_W,
  MATCH_DURATION_FRAMES,
  NS,
  OPERATION_MAPS,
  T,
  applyOperationMapLayout,
  barricades,
  buildHouses,
  camps,
  getFaction,
  greenery,
  hedgehogs,
  hulks,
  isImpassableRiver,
  isSovietVehicle,
  minRoadDist,
  nx,
  ny,
  riverCenterAt,
  roads,
  snowDrifts,
  traps,
  trees,
  trenches,
} from './constants.ts';
import {
  alertTankToAttacker,
  canUseBinoculars,
  categorizeVehicleDamage,
  cellToWorld,
  computeArmorEffect,
  computeBailoutHatchExits,
  computeBlackoutFlashState,
  computeConcealment,
  computeCupolaCameraMotion,
  computeFormationDrive,
  computeFormationSlot,
  computeGroundRicochet,
  countSectorOwnership,
  createInitialBridges,
  createInitialInvasionGrid,
  dropAngle,
  evaluateFatalHitOutcome,
  findStrategicCoverSpot,
  getStationBonuses,
  resolveActiveViewYaw,
  isRoad,
  parseMapOrder,
  planRoadRoute,
  resolveBinocularClick,
  shellSpeed,
  stepInvasionGrid,
  worldToCell,
} from './navigation.ts';
import { getLang, setLang } from './i18n.ts';
import type { Tank, VehicleStats } from './types.ts';

test('cellToWorld and worldToCell round-trip grid coordinates across 7x7 map', () => {
  for (let col = 0; col < 7; col++) {
    for (let row = 0; row < 7; row++) {
      const world = cellToWorld(col, row);
      assert.ok(world.x > 0 && world.x < MAP_W);
      assert.ok(world.y > 0 && world.y < MAP_H);
      const cell = worldToCell(world.x, world.y);
      assert.deepEqual(cell, { col, row });
    }
  }
});

test('parseMapOrder parses phonetic coordinates, compact tokens, bridges, and faction bases', () => {
  const bravo4 = parseMapOrder('Bravo 4', 0);
  assert.ok(bravo4);
  assert.deepEqual(bravo4.cell, { col: 1, row: 3 });
  assert.equal(bravo4.short, 'Bravo 4');

  const compactA1 = parseMapOrder('(A,1)', 0);
  assert.ok(compactA1);
  assert.deepEqual(compactA1.cell, { col: 0, row: 0 });

  const brN = parseMapOrder('Puente Norte', 0);
  const brC = parseMapOrder('Puente Central', 0);
  const brS = parseMapOrder('Puente Sur', 0);
  assert.ok(brN && brC && brS);
  assert.equal(brN.bridgeId, 'N');
  assert.equal(brN.x, BRIDGE_SPECS[0].x);
  assert.equal(brC.bridgeId, 'C');
  assert.equal(brC.x, BRIDGE_SPECS[1].x);
  assert.equal(brS.bridgeId, 'S');
  assert.equal(brS.x, BRIDGE_SPECS[2].x);

  const baseAlly = parseMapOrder('base aliada', 0);
  const baseHellcat = parseMapOrder('base aliada', 2);
  const baseAxis = parseMapOrder('base', 1);
  const baseStug = parseMapOrder('base', 3);
  assert.ok(baseAlly && baseHellcat && baseAxis && baseStug);
  assert.equal(baseAlly.x, camps[0].x);
  assert.equal(baseAlly.x, baseHellcat.x);
  assert.equal(baseAxis.x, camps[1].x);
  assert.equal(baseAxis.x, baseStug.x);
  assert.notEqual(baseAlly.x, baseAxis.x);

  assert.equal(parseMapOrder('Zulu 9', 0), null);
  assert.equal(parseMapOrder('Alpha 8', 0), null);
});

test('planRoadRoute crosses river via intact bridges and detours around destroyed bridges', () => {
  const bridges = createInitialBridges();
  const route = planRoadRoute(camps[0].x, camps[0].y, camps[1].x, camps[1].y, bridges);
  assert.ok(route.length > 2);
  assert.ok(route.some((pt) => pt.onRoad));
  const last = route[route.length - 1];
  assert.equal(last.x, camps[1].x);
  assert.equal(last.y, camps[1].y);
  assert.equal(last.onRoad, false);

  const centerBridge = bridges.find((b) => b.id === 'C')!;
  centerBridge.destroyed = true;
  const detour = planRoadRoute(camps[0].x, camps[0].y, camps[1].x, camps[1].y, bridges);
  assert.ok(detour.length > 2);
  assert.ok(
    detour.every((pt) => Math.hypot(pt.x - centerBridge.x, pt.y - centerBridge.y) > 220),
    'Route must detour around destroyed central bridge'
  );
  assert.equal(detour[detour.length - 1].x, camps[1].x);

  const shortRoute = planRoadRoute(MAP_CX, MAP_CY, MAP_CX + 200, MAP_CY + 100, bridges);
  assert.equal(shortRoute.length, 1);
  assert.equal(shortRoute[0].onRoad, false);
});

test('isRoad detects points along the central cross-country road', () => {
  assert.equal(isRoad(MAP_CX, MAP_CY), true);
  assert.equal(isRoad(2000, 2000), false);
});

test('ballistics dropAngle, shellSpeed, armor slope, and formation slots behave deterministically', () => {
  assert.equal(shellSpeed(0, 'AP'), T[0].shell);
  assert.equal(shellSpeed(2, 'AP'), T[2].shell);
  assert.equal(shellSpeed(3, 'AP'), T[3].shell);
  assert.ok(shellSpeed(0, 'HE') < shellSpeed(0, 'AP'));
  assert.ok(dropAngle(1000, shellSpeed(1, 'AP')) < dropAngle(1000, shellSpeed(0, 'AP')));
  assert.ok(dropAngle(1000, shellSpeed(2, 'AP')) < dropAngle(1000, shellSpeed(0, 'AP')));

  // Discrete Euler verification against dropAngle across 500m, 1000m, 1500m for all 4 vehicles
  for (const side of [0, 1, 2, 3] as const) {
    const v = shellSpeed(side, 'AP');
    for (const dist of [500, 1000, 1500]) {
      const ang = dropAngle(dist, v);
      let x = 0;
      let z = 0;
      const vx = Math.cos(ang) * v;
      let vz = Math.sin(ang) * v;
      while (x < dist) {
        x += vx;
        z += vz;
        vz -= G_GRAV;
      }
      // Within ~4 world units (~4m) of muzzle height over 500–1500m flight
      assert.ok(Math.abs(z) < 5, `side=${side} dist=${dist} residual z=${z}`);
    }
  }

  const slopedFront = computeArmorEffect(0, 0, Math.PI / 4, false);
  const flatFront = computeArmorEffect(0, 0, 0, false);
  assert.ok(slopedFront > flatFront);
  assert.ok(computeArmorEffect(0, 0, 0, true) < flatFront);
  assert.ok(computeArmorEffect(3, 0, 0, false) > computeArmorEffect(2, 0, 0, false));

  assert.deepEqual(computeFormationSlot(6, 0), [90, 0]);
  assert.deepEqual(computeFormationSlot(7, 0), [0, -100]);
  assert.deepEqual(computeFormationSlot(7, 1), [0, 100]);
});

test('computeGroundRicochet bounces grazing rounds and rejects steep plunging angles', () => {
  const shallow = computeGroundRicochet(24, 0, -1.8, 0.5, () => 0.5);
  assert.equal(shallow.bounced, true);
  assert.ok(shallow.vz > 1.2);
  assert.ok(Math.hypot(shallow.vx, shallow.vy) > 12);

  const steep = computeGroundRicochet(10, 0, -9, 0.5, () => 0.5);
  assert.equal(steep.bounced, false);
});

test('resolveBinocularClick locks onto tank in reticle or falls back to terrain sector', () => {
  const foe: Tank = {
    x: 12800,
    y: 12000,
    a: Math.PI,
    c: '#b5a87a',
    hp: 4,
    maxHp: 4,
    cool: 0,
    maxCool: 100,
    mgCool: 0,
    hullMgCool: 0,
    t: Math.PI,
    el: 0,
    stun: 0,
    isAlly: false,
    ammo: 'AP',
    reloadSnd: 0,
    ang: 0,
    turn: 0,
    formOffset: 0,
  };
  const lock = resolveBinocularClick(12000, 12000, 38, 0, -0.02, [foe]);
  assert.equal(lock.kind, 'tank');
  if (lock.kind === 'tank') assert.equal(lock.tankIndex, 0);

  const groundClick = resolveBinocularClick(12000, 12000, 38, Math.PI, -0.04, [foe]);
  assert.equal(groundClick.kind, 'point');
  assert.ok(groundClick.label.length > 0);
});

test('computeBailoutHatchExits yields 4 distinct rotated hatch positions for all 4 vehicles', () => {
  for (const side of [0, 1, 2, 3] as const) {
    const exits = computeBailoutHatchExits(side, 12000, 12000, 0.4, 1.1);
    assert.equal(exits.length, 4);
    const keys = new Set(exits.map((e) => e.hatchKey));
    assert.deepEqual([...keys].sort(), ['cupola', 'hatchL', 'hatchR', 'loader']);
    for (const ex of exits) {
      assert.ok(ex.exitZ > 10);
      assert.ok(Math.hypot(ex.vaultX - ex.exitX, ex.vaultY - ex.exitY) > 15);
    }
  }
});

test('computeBlackoutFlashState transitions from bright impact flash to full blackness and shows message', () => {
  const flash0 = computeBlackoutFlashState(0);
  assert.ok(flash0.flashAlpha > 0.8);
  assert.equal(flash0.blackAlpha, 0);
  assert.equal(flash0.showText, false);

  const mid = computeBlackoutFlashState(45);
  assert.ok(mid.blackAlpha > 0.5 && mid.blackAlpha < 1);
  assert.equal(mid.showText, false);

  const end = computeBlackoutFlashState(90);
  assert.equal(end.flashAlpha, 0);
  assert.equal(end.blackAlpha, 1);
  assert.equal(end.showText, true);
});

test('alertTankToAttacker locks hit rival onto shooter and ducks open hatch while ignoring friendly fire', () => {
  const baseTank = (isAlly: boolean, hp = 4, hatch = 0.8): Tank => ({
    x: 12000,
    y: 12000,
    a: 0,
    c: isAlly ? '#5b6637' : '#b5a87a',
    hp,
    maxHp: 4,
    cool: 0,
    maxCool: 100,
    mgCool: 0,
    hullMgCool: 0,
    t: 0,
    el: 0,
    stun: 0,
    isAlly,
    ammo: 'AP',
    reloadSnd: 0,
    ang: 0,
    turn: 0,
    formOffset: 0,
    hatch,
  });

  const enemy = baseTank(false, 4, 0.9);
  const player = baseTank(true, 3, 0);
  const friendly = baseTank(false, 4, 0.9);

  assert.equal(alertTankToAttacker(enemy, friendly, 560), false);
  assert.equal(enemy.priorityFoe, undefined);

  assert.equal(alertTankToAttacker(enemy, player, 560), true);
  assert.equal(enemy.priorityFoe, player);
  assert.equal(enemy.priorityUntil, 560);
  assert.ok((enemy.hatch || 0) <= 0.25);

  const deadPlayer = baseTank(true, 0, 0);
  deadPlayer.dead = true;
  assert.equal(alertTankToAttacker(baseTank(false), deadPlayer, 560), false);
});

test('canUseBinoculars strictly requires open hatch and alive non-zoom state', () => {
  assert.equal(canUseBinoculars(false, 0, false, false, false), false);
  assert.equal(canUseBinoculars(false, 1, false, false, false), false);
  assert.equal(canUseBinoculars(true, 0.4, false, false, false), false);
  assert.equal(canUseBinoculars(true, 0.9, false, false, false), true);
  assert.equal(canUseBinoculars(true, 1.0, true, false, false), false);
  assert.equal(canUseBinoculars(true, 1.0, false, true, false), false);
  assert.equal(canUseBinoculars(true, 1.0, false, false, true), false);
});

test('computeCupolaCameraMotion leans near cupola window, drops when looking down, and produces physical motion', () => {
  const closedAtFrontWindow = computeCupolaCameraMotion({
    side: 0,
    yaw: 0,
    pitch: 0,
    hatch: 0,
    speed: 0,
    rec: 0,
    turnInertia: 0,
    timeSec: 0,
    onRoad: true,
  });
  const closedAtPillar = computeCupolaCameraMotion({
    side: 0,
    yaw: -Math.PI / 6, // 30 deg halfway between Sherman's 60 deg windows
    pitch: 0,
    hatch: 0,
    speed: 0,
    rec: 0,
    turnInertia: 0,
    timeSec: 0,
    onRoad: true,
  });
  assert.ok(closedAtFrontWindow.windowFocus > 0.9);
  assert.ok(closedAtFrontWindow.offsetZ < -0.18);
  assert.ok(closedAtFrontWindow.fovBoost > 80);
  assert.equal(closedAtPillar.windowFocus, 0);

  const lookingDown = computeCupolaCameraMotion({
    side: 1,
    yaw: 0,
    pitch: -0.75,
    hatch: 0,
    speed: 0,
    rec: 0,
    turnInertia: 0,
    timeSec: 0,
    onRoad: true,
  });
  assert.ok(lookingDown.offsetY < -0.1);

  const drivingOutside = computeCupolaCameraMotion({
    side: 0,
    yaw: 0,
    pitch: 0,
    hatch: 1,
    speed: 1.0,
    rec: 0.5,
    turnInertia: 0.03,
    timeSec: 1.2,
    onRoad: false,
  });
  assert.equal(drivingOutside.windowFocus, 0);
  assert.ok(Math.abs(drivingOutside.rollZ) > 0.005);
  assert.ok(drivingOutside.offsetZ > 0.01);
  const hellcatMotion = computeCupolaCameraMotion({
    side: 2,
    yaw: 0,
    pitch: 0,
    hatch: 0,
    speed: 1.0,
    rec: 0,
    turnInertia: 0,
    timeSec: 0.6,
    onRoad: false,
  });
  assert.equal(hellcatMotion.windowFocus, 0);

  const stugWindow = computeCupolaCameraMotion({
    side: 3,
    yaw: 0,
    pitch: 0,
    hatch: 0,
    speed: 0,
    rec: 0,
    turnInertia: 0,
    timeSec: 0,
    onRoad: true,
  });
  assert.ok(stugWindow.windowFocus > 0.9);
});

test('invasion grid initializes 49 sectors, tracks captures, and counts faction totals', () => {
  const sectors = createInitialInvasionGrid();
  assert.equal(sectors.length, 49);
  const initialCounts = countSectorOwnership(sectors);
  assert.equal(initialCounts.allied + initialCounts.axis + initialCounts.contested, 49);
  assert.ok(initialCounts.allied > 10);
  assert.ok(initialCounts.axis > 10);

  // SW Allied base corner (row 6, col 0) owned by Allies (+1); NE Axis base corner (row 0, col 6) owned by Axis (-1)
  assert.equal(sectors[6 * 7 + 0].owner, 1);
  assert.equal(sectors[0 * 7 + 6].owner, -1);

  const contested = sectors.find((s) => s.owner === 0);
  assert.ok(contested);
  const allyTank: Tank = {
    x: contested.x,
    y: contested.y,
    a: 0,
    c: '#59622f',
    hp: 3,
    maxHp: 3,
    cool: 0,
    maxCool: 300,
    mgCool: 0,
    hullMgCool: 0,
    t: 0,
    el: 0,
    stun: 0,
    isAlly: true,
    ammo: 'AP',
    reloadSnd: 0,
    ang: 0,
    turn: 0,
    formOffset: 0,
  };
  for (let i = 0; i < 60; i++) {
    stepInvasionGrid(sectors, [allyTank], [], [], 0, allyTank, 1);
  }
  assert.equal(contested.owner, 1);
});

test('categorizeVehicleDamage distinguishes none, field-repairable, and base-only damage', () => {
  const baseStats: VehicleStats = {
    engine: 100,
    gun: 100,
    tracks: 100,
    optics: 100,
    fuel: 100,
    ap: 55,
    he: 35,
    mg: 800,
  };
  const spec = T[0];
  assert.equal(categorizeVehicleDamage(baseStats, 3, 3, spec).category, 'none');

  const fieldDamaged = categorizeVehicleDamage(
    { ...baseStats, tracks: 60, optics: 65 },
    3,
    3,
    spec
  );
  assert.equal(fieldDamaged.category, 'field');
  assert.equal(fieldDamaged.canFieldRepair, true);
  assert.equal(fieldDamaged.needsBaseResupply, false);

  const shatteredOptics = categorizeVehicleDamage(
    { ...baseStats, optics: 30 },
    3,
    3,
    spec
  );
  assert.equal(shatteredOptics.category, 'base');
  assert.equal(shatteredOptics.needsBaseResupply, true);

  const lowFuel = categorizeVehicleDamage(
    { ...baseStats, fuel: 15 },
    3,
    3,
    spec
  );
  assert.equal(lowFuel.category, 'base');
  assert.equal(lowFuel.needsBaseResupply, true);
});

test('river blocks vehicles outside intact bridges and blocks broken bridge crossings', () => {
  const bridges = createInitialBridges();
  const centerBridge = bridges[1];
  assert.equal(isImpassableRiver(centerBridge.x, centerBridge.y, bridges), false);

  const midRiver = riverCenterAt(13500);
  assert.equal(isImpassableRiver(midRiver.x, midRiver.y, bridges), true);

  centerBridge.destroyed = true;
  assert.equal(isImpassableRiver(centerBridge.x, centerBridge.y, bridges), true);
});

test('CUP[2] keeps M18 Hellcat commander camera inside open-top turret compartment', () => {
  assert.ok(CUP[2].top < 2.02);
  assert.ok(CUP[2].top < CUP[0].top);
  assert.ok(CUP[2].top < CUP[1].top);
});

test('all houses, fortifications, and Normandy vegetation stay cleanly clear of roads', () => {
  assert.equal(MAP_W, 36000);
  assert.equal(MAP_H, 36000);

  for (const [bx, bz, w, , d] of HOUSE_BLUEPRINTS) {
    const wx = nx(bx);
    const wy = ny(bz);
    const halfDiag = Math.hypot((w * NS) / 2, (d * NS) / 2);
    const dist = minRoadDist(wx, wy);
    assert.ok(dist >= 48 + halfDiag, `House at (${wx}, ${wy}) too close to road: ${dist}`);
  }

  for (const [ox, oz] of [...hedgehogs, ...traps, ...barricades, ...trenches, ...hulks]) {
    const wx = nx(ox);
    const wy = ny(oz);
    const dist = minRoadDist(wx, wy);
    assert.ok(dist >= 68, `Obstacle at (${wx}, ${wy}) too close to road: ${dist}`);
  }

  assert.ok(trees.length > 1200, `Expected >1200 trees, got ${trees.length}`);
  for (const tr of trees) {
    assert.ok(minRoadDist(tr.x, tr.y) >= 58, `Tree at (${tr.x}, ${tr.y}) overlaps road`);
  }

  assert.ok(greenery.length > 1500, `Expected >1500 greenery props, got ${greenery.length}`);
  for (const gr of greenery) {
    assert.ok(minRoadDist(gr.x, gr.y) >= 52, `Greenery at (${gr.x}, ${gr.y}) overlaps road`);
  }
});

test('computeConcealment and findStrategicCoverSpot favor covered off-road ambush positions', () => {
  const sampleTree = trees[0];
  assert.ok(sampleTree);
  const groveCover = computeConcealment(sampleTree.x, sampleTree.y);
  const roadCover = computeConcealment(MAP_CX, MAP_CY);
  assert.ok(groveCover > 0.25, `Expected grove cover > 0.25, got ${groveCover}`);
  assert.ok(groveCover > roadCover, `Expected groveCover (${groveCover}) > roadCover (${roadCover})`);

  const bridges = createInitialBridges();
  const centerBridge = BRIDGE_SPECS[1];
  const walls = buildHouses();
  const aiUnit: Tank = {
    x: centerBridge.x + 180,
    y: centerBridge.y - 180,
    a: Math.PI,
    c: '#b09a5c',
    hp: 4,
    maxHp: 4,
    cool: 0,
    maxCool: 360,
    mgCool: 0,
    hullMgCool: 0,
    t: Math.PI,
    el: 0,
    stun: 0,
    isAlly: false,
    ammo: 'AP',
    reloadSnd: 0,
    ang: 0,
    turn: 0,
    formOffset: 0,
  };

  const spot = findStrategicCoverSpot({
    unit: aiUnit,
    anchorX: centerBridge.x,
    anchorY: centerBridge.y,
    threatX: camps[0].x,
    threatY: camps[0].y,
    walls,
    squadmates: [aiUnit],
    bridges,
    seed: 3,
  });

  assert.ok(spot, 'Expected findStrategicCoverSpot to locate a valid cover position');
  assert.ok(minRoadDist(spot.x, spot.y) >= 52, 'Cover spot must remain off-road');
  assert.equal(isImpassableRiver(spot.x, spot.y, bridges), false, 'Cover spot must stay out of river');
  assert.ok(
    !walls.some((w) => spot.x >= w[0] - 20 && spot.x <= w[0] + w[2] + 20 && spot.y >= w[1] - 20 && spot.y <= w[1] + w[3] + 20),
    'Cover spot must not intersect houses'
  );
});

test('resolveActiveViewYaw keeps horizontal binocular panning working when turret control is deactivated', () => {
  assert.equal(
    resolveActiveViewYaw({ freeCam: true, rightLook: false, aim: 0.4, lookA: 1.85 }),
    1.85
  );
  assert.equal(
    resolveActiveViewYaw({ freeCam: false, rightLook: true, aim: 0.4, lookA: -1.1 }),
    -1.1
  );
  assert.equal(
    resolveActiveViewYaw({ freeCam: false, rightLook: false, aim: 0.4, lookA: 1.85 }),
    0.4
  );
});

test('evaluateFatalHitOutcome distinguishes catastrophic explosions from survivable knockouts', () => {
  assert.equal(
    evaluateFatalHitOutcome({ face: 1, pen: 95, effArm: 40, isHE: false, heDirect: false, hatchOpen: false, roll: 0.2 }),
    'explode'
  );
  assert.equal(
    evaluateFatalHitOutcome({ face: 0, pen: 72, effArm: 68, isHE: false, heDirect: false, hatchOpen: false, roll: 0.5 }),
    'bailout'
  );
  assert.equal(
    evaluateFatalHitOutcome({ face: 0, pen: 40, effArm: 80, isHE: true, heDirect: true, hatchOpen: false, roll: 0.3 }),
    'explode'
  );
  assert.equal(
    evaluateFatalHitOutcome({ face: 2, pen: 80, effArm: 30, isHE: false, heDirect: false, hatchOpen: false, roll: 0.9 }),
    'bailout'
  );
});

test('computeFormationDrive matches leader speed and never reverses when wingman overshoots forward convoy', () => {
  // Wingman is slightly ahead of its slot while leader drives forward at 1.0
  const aheadDrive = computeFormationDrive({
    tankX: 12120,
    tankY: 12000,
    tankA: 0,
    slotX: 12000,
    slotY: 12000,
    leaderA: 0,
    leaderSpeed: 1.0,
    maxSpeed: 1.35,
  });
  assert.equal(aheadDrive.reversing, false);
  assert.ok(aheadDrive.speed >= 0, `Expected non-negative speed when ahead of slot, got ${aheadDrive.speed}`);
  assert.ok(aheadDrive.speed < 1.0, 'Wingman ahead of slot should throttle down rather than reverse');

  // Wingman aligned with slot matches leader cruising speed closely
  const matchedDrive = computeFormationDrive({
    tankX: 12000,
    tankY: 12000,
    tankA: 0,
    slotX: 12000,
    slotY: 12000,
    leaderA: 0,
    leaderSpeed: 0.95,
    maxSpeed: 1.4,
  });
  assert.equal(matchedDrive.reversing, false);
  assert.ok(Math.abs(matchedDrive.speed - 0.95) < 0.08, `Expected matched speed ~0.95, got ${matchedDrive.speed}`);

  // Wingman behind slot accelerates gently to catch up without exceeding max speed
  const catchupDrive = computeFormationDrive({
    tankX: 11850,
    tankY: 12000,
    tankA: 0,
    slotX: 12000,
    slotY: 12000,
    leaderA: 0,
    leaderSpeed: 0.9,
    maxSpeed: 1.35,
  });
  assert.equal(catchupDrive.reversing, false);
  assert.ok(catchupDrive.speed > 0.9 && catchupDrive.speed <= 1.35);

  // Explicit leader reverse allows reversing in formation
  const reverseDrive = computeFormationDrive({
    tankX: 12020,
    tankY: 12000,
    tankA: 0,
    slotX: 12000,
    slotY: 12000,
    leaderA: 0,
    leaderSpeed: -0.4,
    maxSpeed: 1.1,
  });
  assert.equal(reverseDrive.reversing, true);
  assert.ok(reverseDrive.speed < 0);
});

test('getStationBonuses gives distinct tactical advantages for all 5 crew stations', () => {
  const cmd = getStationBonuses('commander');
  const gun = getStationBonuses('gunner');
  const load = getStationBonuses('loader');
  const drv = getStationBonuses('driver');
  const rad = getStationBonuses('radio');

  assert.ok(cmd.spotMult > 1.15);
  assert.ok(gun.travMult > 1.25);
  assert.ok(gun.accuracySpreadMult < 0.8);
  assert.ok(load.reloadMult > 1.25);
  assert.ok(drv.speedMult > 1.1);
  assert.ok(drv.hullTurnMult > 1.1);
  assert.equal(rad.hullMgManual, true);
  assert.equal(cmd.hullMgManual, false);
});

test('Eastern Front vehicles (Tiger H1, T-34/76, KV-1) and 4 operation maps are configured properly', () => {
  assert.equal(T.length, 7);
  assert.equal(getFaction(4), 1); // Tiger Ausf. H1 -> Axis
  assert.equal(getFaction(5), 0); // T-34/76 -> Allied/USSR
  assert.equal(getFaction(6), 0); // KV-1 -> Allied/USSR
  assert.equal(isSovietVehicle(5), true);
  assert.equal(isSovietVehicle(6), true);
  assert.equal(isSovietVehicle(4), false);
  assert.ok(T[4].pen > T[1].pen); // Tiger 88mm > Panzer IV 75mm
  assert.equal(MATCH_DURATION_FRAMES, 2700 * 60); // 45-minute battle for full day/night cycle

  assert.equal(Object.keys(OPERATION_MAPS).length, 4);
  assert.equal(OPERATION_MAPS.kursk_steppe.theater, 'east');
  assert.equal(OPERATION_MAPS.kharkov_winter.winter, true);
  for (const g of GROUP_DEFS) {
    assert.ok(g.sovietDiv.length > 0 && g.sovietShortDiv.length > 0);
  }

  for (const side of [4, 5, 6] as const) {
    const exits = computeBailoutHatchExits(side, 14000, 14000, 0.25, 0.9);
    assert.equal(exits.length, 4);
    const cupolaMotion = computeCupolaCameraMotion({
      side,
      yaw: 0,
      pitch: 0,
      hatch: 0,
      speed: 0,
      rec: 0,
      turnInertia: 0,
      timeSec: 0,
      onRoad: true,
    });
    assert.ok(cupolaMotion.windowFocus >= 0);
  }
});

test('applyOperationMapLayout produces unique bridges, road layouts, and Kharkov winter snowdrifts', () => {
  applyOperationMapLayout('normandy_vire');
  const normandyCenter = { x: BRIDGE_SPECS[1].x, y: BRIDGE_SPECS[1].y };
  const normandyRoadCount = roads.length;
  assert.equal(snowDrifts.length, 0);

  applyOperationMapLayout('kursk_steppe');
  const kurskCenter = { x: BRIDGE_SPECS[1].x, y: BRIDGE_SPECS[1].y };
  assert.ok(
    Math.hypot(kurskCenter.x - normandyCenter.x, kurskCenter.y - normandyCenter.y) > 400,
    'Kursk central bridge should differ geometrically from Normandy'
  );
  assert.equal(snowDrifts.length, 0);

  applyOperationMapLayout('kharkov_winter');
  const kharkovCenter = { x: BRIDGE_SPECS[1].x, y: BRIDGE_SPECS[1].y };
  assert.ok(
    Math.hypot(kharkovCenter.x - kurskCenter.x, kharkovCenter.y - kurskCenter.y) > 400,
    'Kharkov central bridge should differ geometrically from Kursk'
  );
  assert.ok(snowDrifts.length > 100, `Expected winter snowDrifts > 100, got ${snowDrifts.length}`);
  assert.ok(roads.length >= 4 && normandyRoadCount >= 4);

  applyOperationMapLayout('normandy_vire');
  assert.equal(snowDrifts.length, 0);
});

test('i18n switches bridge names, map orders, and vehicle damage descriptions between es and en', () => {
  const prevLang = getLang();
  try {
    setLang('en');
    applyOperationMapLayout('normandy_vire');
    const enBridges = createInitialBridges();
    assert.ok(enBridges[0].name.includes('North Bridge'));
    const enOrder = parseMapOrder('Center Bridge', 0);
    assert.ok(enOrder);
    assert.equal(enOrder.bridgeId, 'C');
    assert.ok(enOrder.label.includes('Center Bridge'));

    const enBaseOrder = parseMapOrder('Allied Base', 0);
    assert.ok(enBaseOrder);
    assert.equal(enBaseOrder.label, 'Friendly Base (Repair)');

    const enDmg = categorizeVehicleDamage(
      { engine: 100, gun: 100, tracks: 20, optics: 100, fuel: 100, ap: 20, he: 10, mg: 500 },
      3,
      3,
      T[0]
    );
    assert.ok(enDmg.baseIssues[0].includes('Thrown track'));

    setLang('es');
    const esBridges = createInitialBridges();
    assert.ok(esBridges[0].name.includes('Puente Norte'));
    const esOrder = parseMapOrder('North Bridge', 0);
    assert.ok(esOrder);
    assert.equal(esOrder.bridgeId, 'N');
    assert.ok(esOrder.label.includes('Puente Norte'));

    const esDmg = categorizeVehicleDamage(
      { engine: 100, gun: 100, tracks: 20, optics: 100, fuel: 100, ap: 20, he: 10, mg: 500 },
      3,
      3,
      T[0]
    );
    assert.ok(esDmg.baseIssues[0].includes('Oruga partida'));
  } finally {
    setLang(prevLang);
  }
});



