import { createSoundSystem, type CrewRole, type SoundKind } from './audio.ts';
import {
  ARM,
  BRIDGE_SPECS,
  CREW,
  CREW_BOND_BANTER,
  CREW_CHECK_BANTER,
  CREW_IDLE_BANTER,
  CREW_LOSS_GRIEF,
  CREW_NAMES,
  CUP,
  G_GRAV,
  GRID_NAMES,
  GROUP_DEFS,
  H_CV,
  MAP_COLS,
  MAP_H,
  MAP_ROWS,
  MAP_W,
  MATCH_DURATION_FRAMES,
  OPERATION_MAPS,
  ORDERS,
  PLATOON_PRESETS,
  SC,
  SIGHT_ALLY,
  SIGHT_BINOC,
  SIGHT_CLOSE,
  STATION_INFO,
  STATION_ORDER,
  T,
  W_CV,
  applyOperationMapLayout,
  buildHouses,
  camps,
  getFaction,
  ground,
  isImpassableRiver,
  isOnBridgeSpec,
  isSovietVehicle,
  riverSignedOffset,
  solids,
  type HouseWall,
} from './constants.ts';
import {
  CREW_BOND_BANTER_EN,
  CREW_LOSS_GRIEF_EN,
  CREW_NAMES_EN,
  getLang,
  L,
  MAP_TEXT_EN,
  PLATOON_EN,
  setLang as setGlobalLang,
  STATION_INFO_EN,
  syncDocumentMeta,
  type Lang,
} from './i18n.ts';
import { createInterior3D } from './interior3d.ts';
import {
  alertTankToAttacker,
  canUseBinoculars,
  categorizeVehicleDamage,
  cellToWorld,
  computeBailoutHatchExits,
  computeConcealment,
  computeFormationDrive,
  computeGroundRicochet,
  countSectorOwnership,
  createInitialBridges,
  createInitialInvasionGrid,
  dropAngle,
  evaluateFatalHitOutcome,
  findStrategicCoverSpot,
  formatCellLabel,
  getStationBonuses,
  isRoad,
  parseMapOrder,
  planRoadRoute,
  resolveActiveViewYaw,
  resolveBinocularClick,
  stepInvasionGrid,
  stepTurretStabilizer,
  worldToCell,
  type CellCoord,
  type MapDestination,
  type RoutePoint,
} from './navigation.ts';
import { createBattlefieldRenderer, type CameraView, type HudMessage, type RenderState } from './renderer.ts';
import type {
  AllyGroup,
  BaseRepairPhase,
  BinocularDesignation,
  Bridge,
  CampJobUi,
  CampState,
  CrewMate,
  CrewStation,
  DeathAnim,
  DriverRoute,
  Flash,
  GameController,
  GamePhase,
  GameSnapshot,
  GroupUiItem,
  IntercomAlert,
  InvasionSector,
  JobKey,
  OperationMapId,
  PhotoCam,
  PlatoonMember,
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

const freshVehicle = (): VehicleStats => ({
  tracks: 82,
  engine: 85,
  gun: 88,
  optics: 84,
  fuel: 94,
  ap: 24,
  he: 14,
  mg: 900,
});

const createTank = (x: number, y: number, a: number, c: string, hp: number, isAlly = false): Tank => ({
  x,
  y,
  a,
  c,
  hp,
  maxHp: hp,
  cool: 60,
  maxCool: 100,
  mgCool: 0,
  hullMgCool: 0,
  t: a,
  el: 0,
  stun: 0,
  isAlly,
  ammo: 'AP',
  reloadSnd: 3,
  ang: (Math.random() < 0.5 ? -1 : 1) * 0.65,
  turn: 0,
  formOffset: 0,
  m2Cool: 0,
  m2Rec: 0,
  m2Yaw: a,
  m2El: 0,
  hmgHits: 0,
});

export function createGameEngine(
  cv: HTMLCanvasElement,
  onSnapshot: (snap: GameSnapshot) => void
): GameController {
  const interior3d = createInterior3D();
  const renderer = createBattlefieldRenderer(cv, interior3d);

  let walls: HouseWall[] = buildHouses();
  let bridges: Bridge[] = createInitialBridges();
  let sectors: InvasionSector[] = createInitialInvasionGrid();

  let sparks: Spark[] = [];
  let flashes: Flash[] = [];
  let msg: HudMessage = { t: '', c: '#fff', l: 0 };
  let campMsg: HudMessage | null = null;
  let wrecks: Wreck[] = [];
  let elAim = 0;
  let aim = -Math.PI / 4;
  let prevAim = -Math.PI / 4;
  let prevHullA = -Math.PI / 4;
  let turretStabilized = true;
  let turretIdleFrames = 0;
  let side: number | null = null;
  let mapId: OperationMapId = 'normandy_vire';
  let activeStation: CrewStation = 'commander';
  let steerVal = 0;
  let hullMgRec = 0;
  let platoonRoster: PlatoonMember[] = [];
  let crewRoster: CrewMate[] = [];
  let battleStartFallenIds = new Set<string>();
  let playerKillsThisBattle = 0;
  let postBattleSummary: PostBattleSummary | null = null;
  let allies: Tank[] = [];
  let me!: Tank;
  let foes: Tank[] = [];
  let shots: Shot[] = [];
  let tracers: Tracer[] = [];
  let infantry: Soldier[] = [];
  let level = 1;
  let mode: 'attack' | 'defend' = 'attack';
  let over = false;
  let menuHidden = false;
  let matchTimeLeft = MATCH_DURATION_FRAMES;
  let reinforcementTimer = 0;

  let rangeSet = 0;
  let hatchOpen = false;
  let zoomView = false;
  let binocularView = false;
  let ammoType: 'AP' | 'HE' = 'AP';

  let camp: CampState | null = null;
  let veh: VehicleStats = freshVehicle();
  let fast = false;
  const deco: TankDeco = { name: '', logs: true, tracks: true, wheels: true };
  let fieldRepairing = false;
  let baseRepairPhase: BaseRepairPhase = 'none';
  let baseRepairTick = 0;
  let baseRepairCam: { x: number; y: number } | null = null;
  let baseRepairDoneCooldown = 0;
  let fieldRepairTicks = 0;
  let atBaseResupply = false;
  let baseResupplyTick = 0;
  let timeOfDay = 10.5;
  let engineOff = false;
  let bivouacActive = false;
  let bivouacTick = 0;
  let engineOffToastCool = 0;

  const computeNightFactor = (tod: number): number => {
    const h = ((tod % 24) + 24) % 24;
    if (h >= 7.5 && h <= 17.5) return 0;
    if (h > 17.5 && h < 20.5) return (h - 17.5) / 3;
    if (h >= 20.5 || h <= 4.5) return 1;
    return (7.5 - h) / 3;
  };

  const formatClock = (tod: number): string => {
    const h = ((tod % 24) + 24) % 24;
    const hh = Math.floor(h);
    const mm = Math.floor((h - hh) * 60);
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  };

  let mouseDrive = false;
  let drive = 0;
  let turnRem = 0;
  let freeCam = false;
  let rightLook = false;
  let lookA = 0;
  let lookP = 0;
  let battleMapVisible = false;
  let driverGoal: RoutePoint | null = null;
  let driverRoute: DriverRoute | null = null;
  let mapHoverCell: CellCoord | null = null;
  let driverStuck = 0;
  let driverAvoid = 0;
  let driverAvoidSign = 1;
  let driverAvoidAngle = 0;
  let deathAnim: DeathAnim | null = null;
  let recoilHaze = 0;

  let binocularTarget: BinocularDesignation | null = null;
  let intercomAlerts: IntercomAlert[] = [];
  let nextAlertId = 1;
  let intercomCheckTimer = 0;
  let banterTimer = 460;
  let pendingCheckTimer = 0;
  let banterIndex = 0;

  let allyGroups: AllyGroup[] = [];
  const localEscortTanks = new Set<Tank>();
  let localFormationOrder: 6 | 7 = 6;
  let radioOrder: RadioOrder = {
    id: 1,
    title: 'Asegurar Puente Central',
    detail: 'Avanzad hacia el cruce central del río y asegurad los sectores fronterizos.',
    targetCol: 3,
    targetRow: 3,
    targetLabel: 'Puente Central (D4)',
    bridgeId: 'C',
    issuedAtFrame: 0,
  };
  let radioOrderTimer = 0;
  let nextRadioOrderId = 2;

  let photoMode = false;
  let photoPaused = true;
  let photoCleanHud = false;
  let photoFrozenT = 0;
  let photoCam: PhotoCam = { x: 0, y: 0, z: 90, a: 0, p: -0.1, fov: 640 };
  let lastCamView: CameraView = { x: 0, y: 0, a: 0, h: 75, fov: 560 };

  const K: Record<string, boolean> = {};
  let drag: [number, number] | null = null;
  let binoClickStart: [number, number] | null = null;
  let binoDragDist = 0;
  let pointerLockBlocked = false;
  let skipNextPointerMove = 0;

  const getModelIdx = (t: Tank): number =>
    t.modelIdx ?? (t.isAlly ? (side ?? 0) : getFaction(side) === 0 ? 1 : 0);

  let disposed = false;
  let rafId = 0;
  let lastSnapTime = 0;
  let lastSnapJson = '';
  const timers = new Set<number>();

  const sound = createSoundSystem(() => Boolean(me && !me.dead && side !== null && !over && !camp && menuHidden));

  const schedule = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!disposed) fn();
    }, ms);
    timers.add(id);
  };

  const snd = (kind: SoundKind, x: number, y: number) => {
    sound.snd(kind, x, y, me ? me.x : 0, me ? me.y : 0);
  };

  const crew = (key: keyof typeof CREW, force = false) => {
    if (!me || me.dead || side === null) return;
    const txt = sound.crew(key, side, force);
    if (txt && msg.l < 40) {
      msg = { t: `«${txt}»`, c: '#a3e635', l: 70 };
    }
  };

  const pushIntercom = (
    kind: 'loss' | 'help',
    title: string,
    detail: string,
    sector?: string,
    severity: 'warn' | 'crit' = 'warn'
  ) => {
    if (kind === 'help' && sector && intercomAlerts.some((a) => a.kind === 'help' && a.sector === sector)) {
      return;
    }
    const next: IntercomAlert = { id: nextAlertId++, kind, title, detail, sector, severity };
    intercomAlerts = [next, ...intercomAlerts].slice(0, 3);
    emitSnapshot(true);
  };

  const maxRange = () => (ammoType === 'HE' ? 30 : 24);
  const setRange = (d: number) => {
    rangeSet = Math.max(0, Math.min(maxRange(), rangeSet + d));
  };

  const isPointerLocked = () => document.pointerLockElement === cv;
  const canLockPointer = () =>
    !camp && menuHidden && !battleMapVisible && (photoMode || (!over && !ready() && Boolean(me) && !me.dead));

  const releasePointerLock = () => {
    drag = null;
    skipNextPointerMove = 0;
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        // ignore
      }
    }
  };

  const requestGamePointerLock = () => {
    if (pointerLockBlocked || !canLockPointer() || isPointerLocked() || !cv.requestPointerLock) return;
    try {
      const res = (cv.requestPointerLock as (opts?: { unadjustedMovement?: boolean }) => Promise<void> | void)({
        unadjustedMovement: true,
      });
      if (res && typeof res.catch === 'function') {
        res.catch(() => {
          try {
            const fb = (cv.requestPointerLock as () => Promise<void> | void)();
            if (fb && typeof fb.catch === 'function') fb.catch(() => {});
          } catch {
            // ignore
          }
        });
      }
    } catch {
      try {
        const fb = (cv.requestPointerLock as () => Promise<void> | void)();
        if (fb && typeof fb.catch === 'function') fb.catch(() => {});
      } catch {
        pointerLockBlocked = true;
      }
    }
  };

  const houseAt = (x: number, y: number, r: number): HouseWall | undefined =>
    walls.find((o) => o.hp > 0 && x > o[0] - r && x < o[0] + o[2] + r && y > o[1] - r && y < o[1] + o[3] + r);

  const blocked = (x: number, y: number, r: number): boolean =>
    x < r || y < r || x > MAP_W - r || y > MAP_H - r || Boolean(houseAt(x, y, r));

  const sees = (a: { x: number; y: number }, b: { x: number; y: number }): boolean => {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d < 40) return true;
    const ga = ground(a.x, a.y);
    const gb = ground(b.x, b.y);
    for (let k = 45; k < d - 45; k += 36) {
      const t = k / d;
      const px = a.x + (b.x - a.x) * t;
      const py = a.y + (b.y - a.y) * t;
      if (houseAt(px, py, 0)) return false;
      const lineZ = ga + (gb - ga) * t + 22;
      if (ground(px, py) > lineZ + 12) return false;
    }
    return true;
  };

  const ready = (): boolean =>
    over && (!deathAnim || deathAnim.age >= deathAnim.maxAge) && wrecks.every((w) => w.age > 200);

  const getJobLabel = (key: JobKey): string => {
    switch (key) {
      case 'tracks':
        return L('Reparar orugas', 'Repair tracks');
      case 'engine':
        return L('Reparar motor', 'Repair engine');
      case 'gun':
        return L('Reparar cañón', 'Repair gun');
      case 'optics':
        return L('Cambiar visores cúpula', 'Replace cupola optics');
      case 'fuel':
        return L('Llenar depósito', 'Refuel tank');
      case 'ap':
        return L('Cargar munición AP', 'Load AP ammo');
      case 'he':
        return L('Cargar munición HE', 'Load HE ammo');
      case 'mg':
        return L('Cargar cintas MG', 'Load MG belts');
    }
  };

  const jobs: Record<JobKey, [string, () => void]> = {
    tracks: ['tracks', () => (veh.tracks = 100)],
    engine: ['engine', () => (veh.engine = 100)],
    gun: ['gun', () => (veh.gun = 100)],
    optics: ['optics', () => (veh.optics = 100)],
    fuel: ['fuel', () => (veh.fuel = 100)],
    ap: ['ap', () => (veh.ap = T[side || 0].apMax)],
    he: ['he', () => (veh.he = T[side || 0].heMax)],
    mg: ['mg', () => (veh.mg = 3000)],
  };

  const computePhase = (): GamePhase => {
    if (!menuHidden) return 'title';
    if (photoMode) return 'photo';
    if (camp) return 'camp';
    if (over) return 'gameover';
    return 'playing';
  };

  const formatTimer = (frames: number): string => {
    const totalSec = Math.max(0, Math.ceil(frames / 60));
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const buildSnapshot = (): GameSnapshot => {
    const phase = computePhase();
    const sIdx = side || 0;
    const full: Record<JobKey, number> = {
      tracks: 100,
      engine: 100,
      gun: 100,
      optics: 100,
      fuel: 100,
      ap: T[sIdx].apMax,
      he: T[sIdx].heMax,
      mg: 3000,
    };

    const campJobs: CampJobUi[] = (Object.keys(jobs) as JobKey[]).map((key) => ({
      key,
      name: getJobLabel(key),
      working: Boolean(camp && camp.job === key),
      disabled: Boolean(!camp || camp.job || veh[key] >= full[key]),
      progressLabel:
        camp && camp.job === key
          ? L('trabajando…', 'working…')
          : `${Math.round(veh[key])}${key !== 'ap' && key !== 'he' && key !== 'mg' ? ' %' : ` / ${full[key]}`}`,
    }));

    const groupUi: GroupUiItem[] = allyGroups.map((grp, idx) => ({
      idx,
      code: grp.code,
      name: grp.name,
      shortDiv: getFaction(side) === 1 ? grp.germanShortDiv : grp.shortDiv,
      color: grp.color,
      tankCount: allies.filter((a) => a && a.hp > 0 && !a.dead && a.groupId === idx).length,
      infCount: infantry.filter((m) => m && !m.dead && m.ally && m.groupId === idx).length,
      status: grp.goal ? grp.goal.short : grp.defaultBridge,
    }));

    const orderStateText = mouseDrive
      ? L('DIRECTO (Y)', 'DIRECT (Y)')
      : driverRoute
        ? `${L('PILOTO', 'DRIVER')}: ${driverRoute.short.toUpperCase()}`
        : turnRem
          ? L('GIRANDO', 'TURNING')
          : drive > 0
            ? L('AVANZANDO', 'MOVING')
            : drive < 0
              ? L('ATRÁS', 'REVERSE')
              : L('ALTO', 'HALT');

    const mapRouteStateText = driverRoute
      ? `${L('PILOTO', 'DRIVER')}: ${driverRoute.short.toUpperCase()}`
      : L('PILOTO: MANUAL', 'DRIVER: MANUAL');

    const secCounts = countSectorOwnership(sectors);
    const dmg = categorizeVehicleDamage(veh, me ? me.hp : 0, me ? me.maxHp : 1, T[sIdx]);
    const dmgIssues = [...dmg.baseIssues, ...dmg.fieldIssues];
    const damageNote =
      baseRepairPhase === 'need_stop'
        ? L('Frena por completo (6) para que salga la tripulación a reparar', 'Full stop (6) so the crew can dismount and repair')
        : baseRepairPhase === 'exiting' || baseRepairPhase === 'repairing'
          ? L('Tripulación reparando el carro en base', 'Crew repairing the tank at base')
          : baseRepairPhase === 'reboarding'
            ? L('Tripulación regresando al interior del tanque', 'Crew returning inside the tank')
            : fieldRepairing
              ? L('Reparando en campaña…', 'Field repairing…')
              : atBaseResupply
                ? L('Base propia: sistemas al 100%', 'Friendly base: systems at 100%')
                : dmgIssues[0] || L('Sistemas operativos', 'All systems operational');

    const timerText = formatTimer(matchTimeLeft);
    const respawnCountdownSec =
      deathAnim && deathAnim.type === 'bailout' && deathAnim.canRespawn && !over
        ? Math.max(0, Math.ceil((deathAnim.maxAge - deathAnim.age) / 60))
        : 0;

    const infoText =
      side === null
        ? L('Steel Front · Selecciona tu unidad en el menú', 'Steel Front · Select your unit in the menu')
        : camp
          ? L(`Base de Operaciones · ${T[side].n} · Batalla ${level}`, `Operations Base · ${T[side].n} · Battle ${level}`)
          : me.dead && deathAnim?.type === 'blackout'
            ? deathAnim.exploded
              ? L(`${T[side].n} · ¡Tanque explotó! Tripulación caída`, `${T[side].n} · Tank exploded! Crew lost`)
              : L(`${T[side].n} · Comandante caído`, `${T[side].n} · Commander KIA`)
            : me.dead && deathAnim?.canRespawn
              ? L(
                  `${T[side].n} · Tripulación evacuada · Nuevo carro en base en ${respawnCountdownSec}s`,
                  `${T[side].n} · Crew bailed out · Replacement tank at base in ${respawnCountdownSec}s`
                )
              : L(
                  `${T[side].n} · Blindaje ${Math.max(me.hp, 0)}/${me.maxHp} · ${timerText} · Sectores ${secCounts.allied}-${secCounts.axis}`,
                  `${T[side].n} · Armor ${Math.max(me.hp, 0)}/${me.maxHp} · ${timerText} · Sectors ${secCounts.allied}-${secCounts.axis}`
                );

    const curMapDef = OPERATION_MAPS[mapId] || OPERATION_MAPS.normandy_vire;
    const enMapDef = MAP_TEXT_EN[curMapDef.id];
    const mapTitleLoc = L(curMapDef.name, enMapDef.name);
    const mapDateLoc = L(curMapDef.dateLabel, enMapDef.dateLabel);
    const mapBriefLoc = L(curMapDef.storyBrief, enMapDef.storyBrief);
    const campMissionText = `${mapTitleLoc} (${mapDateLoc}) · ${mapBriefLoc}`;

    const blackout = !photoMode && deathAnim?.type === 'blackout';
    const inBaseRepairActive =
      baseRepairPhase === 'exiting' || baseRepairPhase === 'repairing' || baseRepairPhase === 'reboarding';
    const canBailOut = Boolean(
      !blackout && !photoMode && !camp && menuHidden && side !== null && me && !me.dead && !over && !inBaseRepairActive
    );

    return {
      lang: getLang(),
      phase,
      menuHidden,
      side,
      theater: curMapDef.theater,
      mapId,
      mapName: mapTitleLoc,
      activeStation,
      level,
      mode,
      infoText,
      inCamp: Boolean(camp),
      campMissionText,
      campJobs,
      deco: { ...deco },
      ordersVisible: !blackout && !photoMode && !camp && menuHidden && side !== null && !me.dead && !inBaseRepairActive && !over,
      orderStateText,
      hatchOpen,
      zoomView,
      binocularView,
      ammoType,
      rangeSet,
      freeCam,
      turretStabilized,
      battleMapVisible: !blackout && !photoMode && battleMapVisible && !me.dead && menuHidden && !camp && !inBaseRepairActive && !over,
      groupUi,
      hqStatus: driverRoute ? driverRoute.short : 'Manual',
      mapRouteStateText,
      radioOrderText: `${radioOrder.title} · ${radioOrder.detail}`,
      radioOrderTarget: radioOrder.targetLabel,
      timerText,
      timeOfDay,
      timeOfDayText: formatClock(timeOfDay),
      nightFactor: computeNightFactor(timeOfDay),
      engineOff,
      bivouacActive,
      bivouacHint: bivouacActive
        ? L(
            'Vivac activo con aliados · Recuperando combustible, munición y fuerzas (V o W para partir)',
            'Bivouac active with allies · Restoring fuel, ammo & crew morale (V or W to depart)'
          )
        : engineOff
          ? L('Motor apagado · Pulsa O para encender o V para acampar', 'Engine off · Press O to start or V to set up camp')
          : '',
      alliedSectors: secCounts.allied,
      axisSectors: secCounts.axis,
      fuelPct: Math.max(0, Math.round(veh.fuel)),
      opticsPct: Math.max(0, Math.round(veh.optics)),
      tracksPct: Math.max(0, Math.round(veh.tracks)),
      damageCategory: dmg.category,
      damageNote,
      fieldRepairing,
      atBaseResupply,
      baseRepairPhase,
      respawnCountdownSec,
      canBailOut,
      photoMode,
      photoPaused,
      photoCleanHud,
      photoBarVisible: photoMode && !photoCleanHud && menuHidden && !camp,
      intercomAlerts: intercomAlerts.map((a) => ({ ...a })),
      intercomVisible: !blackout && !photoMode && !camp && menuHidden && side !== null && !me.dead && !over,
      platoonRoster: platoonRoster.map((m) => ({ ...m })),
      crewRoster: crewRoster.map((c) => ({ ...c })),
      postBattleSummary: postBattleSummary
        ? {
            ...postBattleSummary,
            survivedMembers: postBattleSummary.survivedMembers.map((m) => ({ ...m })),
            fallenThisBattle: postBattleSummary.fallenThisBattle.map((m) => ({ ...m })),
            totalFallen: postBattleSummary.totalFallen.map((m) => ({ ...m })),
          }
        : null,
      meDead: Boolean(me?.dead),
      over,
    };
  };

  const emitSnapshot = (force = true) => {
    if (disposed) return;
    const now = performance.now();
    if (!force && now - lastSnapTime < 150) return;
    lastSnapTime = now;
    const snap = buildSnapshot();
    const json = JSON.stringify(snap);
    if (!force && json === lastSnapJson) return;
    lastSnapJson = json;
    document.body.dataset.state = snap.phase;
    document.body.classList.toggle('photo-mode', photoMode);
    onSnapshot(snap);
  };

  function initAllyGroups() {
    localEscortTanks.clear();
    localFormationOrder = 6;
    allyGroups = GROUP_DEFS.map((def) => {
      const br = BRIDGE_SPECS.find((b) => b.id === def.defaultBridge) || BRIDGE_SPECS[1];
      return {
        ...def,
        mode: 'target',
        zoneId: null,
        goal: {
          x: br.x,
          y: br.y,
          cell: worldToCell(br.x, br.y),
          label: br.name,
          short: br.name,
          bridgeId: br.id,
        },
      };
    });
  }

  function issueRadioOrder(announce = true) {
    if (side === null) return;
    const playerIsAllied = getFaction(side) === 0;
    const intact = bridges.filter((b) => !b.destroyed);
    const contested = sectors
      .filter((sec) => (playerIsAllied ? sec.owner !== 1 : sec.owner !== -1))
      .sort((a, b) => Math.abs(a.prog) - Math.abs(b.prog));

    const targetBridge = intact.length
      ? intact[nextRadioOrderId % intact.length]
      : bridges[1];
    const targetSec = contested[0] || sectors[3 * MAP_COLS + 3];
    const useBridge = intact.length > 0 && nextRadioOrderId % 2 === 1;
    const targetCol = useBridge ? worldToCell(targetBridge.x, targetBridge.y).col : targetSec.col;
    const targetRow = useBridge ? worldToCell(targetBridge.x, targetBridge.y).row : targetSec.row;
    const targetLabel = useBridge ? targetBridge.name : `${targetSec.name} (${targetSec.code})`;
    const title = useBridge
      ? L(`Radio HQ: Asegurar ${targetBridge.name}`, `Radio HQ: Secure ${targetBridge.name}`)
      : L(`Radio HQ: Capturar sector ${targetSec.code}`, `Radio HQ: Capture sector ${targetSec.code}`);
    const detail = useBridge
      ? L(
          `Empujad hacia ${targetBridge.name}; nuestra infantería prepara cargas o cubre el cruce.`,
          `Push toward ${targetBridge.name}; our infantry is prepping charges or covering the crossing.`
        )
      : L(
          `Mando ordena avanzar sobre ${targetSec.name} (${targetSec.code}) antes de fin de reloj.`,
          `HQ orders an advance on ${targetSec.name} (${targetSec.code}) before the timer runs out.`
        );

    radioOrder = {
      id: nextRadioOrderId++,
      title,
      detail,
      targetCol,
      targetRow,
      targetLabel,
      bridgeId: useBridge ? targetBridge.id : undefined,
      issuedAtFrame: MATCH_DURATION_FRAMES - matchTimeLeft,
    };

    const destPos = useBridge
      ? { x: targetBridge.x, y: targetBridge.y }
      : cellToWorld(targetCol, targetRow);
    // Actualizar las 2 divisiones de vanguardia hacia la orden de radio para apoyar al frente
    for (let gi = 0; gi < allyGroups.length; gi++) {
      if (gi % 2 === nextRadioOrderId % 2 || !allyGroups[gi].goal) {
        allyGroups[gi].goal = {
          x: destPos.x,
          y: destPos.y,
          cell: { col: targetCol, row: targetRow },
          label: targetLabel,
          short: useBridge ? targetBridge.name : targetSec.code,
          bridgeId: useBridge ? targetBridge.id : undefined,
        };
      }
    }

    if (announce && menuHidden && !camp && me && !me.dead) {
      const voice =
        getFaction(side) === 0
          ? useBridge
            ? `HQ orders: push for ${targetBridge.id === 'N' ? 'North' : targetBridge.id === 'S' ? 'South' : 'Center'} bridge!`
            : `HQ orders: advance into sector ${targetSec.code}!`
          : useBridge
            ? `Funkspruch: Vorstoß zur ${targetBridge.id === 'N' ? 'Nord' : targetBridge.id === 'S' ? 'Süd' : 'Zentral'}brücke!`
            : `Funkspruch: Sektor ${targetSec.code} angreifen!`;
      sound.say(voice, side, 'radio');
      msg = { t: `📻 ${title} · ${targetLabel}`, c: '#7dd3fc', l: 155 };
    }
    emitSnapshot(true);
  }

  function spawnInfantry() {
    infantry = [];
    for (const ally of [true, false]) {
      const isAlliedSide = getFaction(side) === 0 ? ally : !ally;
      const base = camps[isAlliedSide ? 0 : 1];
      const baseAngle = isAlliedSide ? -Math.PI / 4 : Math.PI * 0.75;
      for (let i = 0; i < 80; i++) {
        const squad = Math.floor(i / 8); // 10 escuadras por bando
        const gId = squad % GROUP_DEFS.length;
        const br = bridges[squad % bridges.length] || bridges[1];
        const sideApproach = isAlliedSide ? -230 : 230;
        const goalPt = {
          x: br.x + Math.cos(br.angle) * sideApproach * 0.4,
          y: br.y + Math.sin(br.angle) * sideApproach * 0.4,
        };
        const along = 320 + (squad % 3) * 260;
        const lat = ((squad % 5) - 2) * 145;
        const sx = Math.max(240, Math.min(MAP_W - 240, base.x + Math.cos(baseAngle) * along - Math.sin(baseAngle) * lat + (i % 4) * 16));
        const sy = Math.max(240, Math.min(MAP_H - 240, base.y + Math.sin(baseAngle) * along + Math.cos(baseAngle) * lat + Math.floor((i % 8) / 4) * 18));
        infantry.push({
          x: sx,
          y: sy,
          a: Math.atan2(goalPt.y - sy, goalPt.x - sx),
          ally,
          squad,
          groupId: gId,
          cool: 40 + (i % 20) * 3,
          goal: goalPt,
          at: i % 8 === 0,
          dead: false,
          step: i,
          escort: -1,
          run: 0,
          down: 0,
          flee: 0,
        });
      }
    }
  }

  function initPlatoonAndCrew(playerIdx: number) {
    const mapDef = OPERATION_MAPS[mapId] || OPERATION_MAPS.normandy_vire;
    const isEast = mapDef.theater === 'east';
    const presetKey = isSovietVehicle(playerIdx)
      ? 'soviet'
      : getFaction(playerIdx) === 1
        ? isEast
          ? 'german_east'
          : 'german_west'
        : 'us';
    const baseList = PLATOON_PRESETS[presetKey];
    const enList = PLATOON_EN[presetKey];
    const wingModel = (i: number): number => {
      if (presetKey === 'german_east') return i <= 2 ? 4 : i === 3 ? 1 : 3;
      if (presetKey === 'soviet') return i === 3 ? 6 : 5;
      if (presetKey === 'german_west') return i === 4 ? 3 : 1;
      return i === 4 ? 2 : 0;
    };
    platoonRoster = baseList.map((p, idx) => ({
      id: p.id,
      callsign: L(p.callsign, enList[idx].callsign),
      commanderName: L(p.commanderName, enList[idx].commanderName),
      tankModelIdx: idx === 0 ? playerIdx : wingModel(idx),
      alive: true,
      kills: 0,
      bond: 68 + idx * 4,
      bio: L(p.bio, enList[idx].bio),
      isPlayer: Boolean('isPlayer' in p && p.isPlayer),
    }));
    const cn = getLang() === 'en' ? CREW_NAMES_EN[presetKey] : CREW_NAMES[presetKey];
    crewRoster = [
      { role: 'commander', roleLabel: L('Comandante', 'Commander'), name: cn.commander, bond: 80, alive: true, trait: L('Cúpula 360°', '360° Cupola') },
      { role: 'gunner', roleLabel: L('Artillero', 'Gunner'), name: cn.gunner, bond: 78, alive: true, trait: L('+35% giro torreta', '+35% turret traverse') },
      { role: 'loader', roleLabel: L('Cargador', 'Loader'), name: cn.loader, bond: 76, alive: true, trait: L('+32% recarga', '+32% reload') },
      { role: 'driver', roleLabel: L('Conductor', 'Driver'), name: cn.driver, bond: 77, alive: true, trait: L('+18% velocidad', '+18% speed') },
      { role: 'radio', roleLabel: L('Radio', 'Radio Op'), name: cn.radio, bond: 74, alive: true, trait: L('MG frontal + radar', 'Bow MG + intel') },
    ];
  }

  function pickTheaterTankModel(forAlliedFaction: boolean, seq: number): number {
    const mapDef = OPERATION_MAPS[mapId] || OPERATION_MAPS.normandy_vire;
    if (mapDef.theater === 'east') {
      if (forAlliedFaction) {
        // USSR: T-34/76 & KV-1
        return seq % 3 === 2 ? 6 : 5;
      }
      // Axis Eastern Front: Tiger Ausf. H1, Panzer IV, StuG III
      return seq % 3 === 0 ? 4 : seq % 3 === 1 ? 1 : 3;
    }
    // Western Front
    if (forAlliedFaction) return seq % 4 === 3 ? 2 : 0;
    return seq % 4 === 3 ? 3 : 1;
  }

  function start() {
    const playerIdx = side || 0;
    const p = T[playerIdx];
    const allySide = getFaction(playerIdx) === 0;
    const mapDef = OPERATION_MAPS[mapId] || OPERATION_MAPS.normandy_vire;
    const foeDefaultIdx = pickTheaterTankModel(!allySide, 0);
    const e = T[foeDefaultIdx];

    if (!platoonRoster.length || platoonRoster[0]?.tankModelIdx !== playerIdx) {
      initPlatoonAndCrew(playerIdx);
    }
    battleStartFallenIds = new Set(platoonRoster.filter((m) => !m.alive).map((m) => m.id));
    playerKillsThisBattle = 0;
    postBattleSummary = null;
    activeStation = 'commander';
    steerVal = 0;
    hullMgRec = 0;

    applyOperationMapLayout(mapId);
    const west = { x: camps[0].x, y: camps[0].y, a: -Math.PI / 4 };
    const east = { x: camps[1].x, y: camps[1].y, a: Math.PI * 0.75 };
    const mySpawn = allySide ? west : east;
    const foeSpawn = allySide ? east : west;
    const place = (sp: { x: number; y: number; a: number }, back: number, lat: number): [number, number] => [
      Math.max(260, Math.min(MAP_W - 260, sp.x - Math.cos(sp.a) * back - Math.sin(sp.a) * lat)),
      Math.max(260, Math.min(MAP_H - 260, sp.y - Math.sin(sp.a) * back + Math.cos(sp.a) * lat)),
    ];

    bridges = createInitialBridges();
    sectors = createInitialInvasionGrid();
    matchTimeLeft = MATCH_DURATION_FRAMES;
    timeOfDay = mapId === 'kharkov_winter' ? 14.2 : 10.5;
    engineOff = false;
    bivouacActive = false;
    bivouacTick = 0;
    reinforcementTimer = 0;
    radioOrderTimer = 180;
    fieldRepairing = false;
    fieldRepairTicks = 0;
    atBaseResupply = false;
    baseRepairPhase = 'none';
    baseRepairTick = 0;
    baseRepairCam = null;
    baseRepairDoneCooldown = 0;

    me = createTank(mySpawn.x, mySpawn.y, mySpawn.a, p.c, p.hp, true);
    me.modelIdx = playerIdx;
    me.platoonId = 'p0';
    me.callsign = platoonRoster[0]?.callsign || p.n;
    me.kills = 0;
    me.cool = 0;
    me.speed = 0;
    me.diedHatchOpen = false;
    me.exploded = false;
    me.allHatchesOpen = 0;
    deathAnim = null;
    initAllyGroups();

    // 1. Tu pelotón hermano (hasta 4 tanques compañeros vivos junto a ti para formar el grupo de 5)
    allies = [];
    const livingWingmen = platoonRoster.filter((m) => !m.isPlayer && m.alive);
    livingWingmen.forEach((member, idx) => {
      const sideSign = idx % 2 === 0 ? -1 : 1;
      const row = Math.floor(idx / 2);
      const back = 90 + row * 95;
      const lat = sideSign * (88 + row * 38);
      let [ax, ay] = place(mySpawn, back, lat);
      for (let k = 0; k < 10 && (blocked(ax, ay, 22) || isImpassableRiver(ax, ay, bridges)); k++) {
        ax += Math.cos(mySpawn.a) * 28;
        ay += Math.sin(mySpawn.a) * 28;
      }
      const alSpec = T[member.tankModelIdx] || T[playerIdx];
      const al = createTank(ax, ay, mySpawn.a, alSpec.c, Math.min(4, alSpec.hp), true);
      al.modelIdx = member.tankModelIdx;
      al.platoonId = member.id;
      al.callsign = member.callsign;
      al.kills = 0;
      al.cool = 60 + idx * 18;
      al.slot = [95 + row * 92, sideSign * (86 + row * 28)];
      al.groupId = 0;
      al.groupOff = [sideSign * 75, (row === 0 ? -1 : 1) * 70];
      allies.push(al);
      localEscortTanks.add(al);
    });

    // 2. Apoyo inicial escalonado (4 tanques en flancos; el resto llega gradualmente por oleadas para evitar lag)
    for (let sIdx = 0; sIdx < 4; sIdx++) {
      const gId = (sIdx + 1) % GROUP_DEFS.length;
      const lat = (sIdx - 1.5) * 280;
      let [ax, ay] = place(mySpawn, -180 - (sIdx % 2) * 105, lat);
      for (let k = 0; k < 10 && (blocked(ax, ay, 22) || isImpassableRiver(ax, ay, bridges)); k++) {
        ax += Math.cos(mySpawn.a) * 28;
        ay += Math.sin(mySpawn.a) * 28;
      }
      const alIdx = pickTheaterTankModel(allySide, sIdx + 1);
      const alSpec = T[alIdx];
      const al = createTank(ax, ay, mySpawn.a, alSpec.c, Math.min(3, alSpec.hp), true);
      al.modelIdx = alIdx;
      al.cool = 70 + sIdx * 20;
      al.slot = [260 + sIdx * 75, (sIdx % 2 === 0 ? -1 : 1) * 110];
      al.groupId = gId;
      al.groupOff = [(sIdx % 2 === 0 ? -1 : 1) * 75, 65];
      allies.push(al);
    }

    walls = buildHouses();
    spawnInfantry();
    // Recorte suave de infantería inicial para fluidez (refuerzos llegan poco a poco)
    if (infantry.length > 18) infantry = infantry.slice(0, 18);

    aim = me.t = me.a;
    prevAim = aim;
    prevHullA = me.a;
    turretStabilized = true;
    turretIdleFrames = 0;
    elAim = me.el = 0;
    wrecks = [];
    shots = [];
    tracers = [];
    sparks = [];
    flashes = [];
    hatchOpen = false;
    zoomView = false;
    binocularView = false;
    binocularTarget = null;
    intercomAlerts = [];
    intercomCheckTimer = 0;
    banterTimer = 460;
    pendingCheckTimer = 0;
    drive = 0;
    turnRem = 0;
    freeCam = false;
    battleMapVisible = false;
    driverGoal = null;
    driverRoute = null;
    mapHoverCell = null;
    driverStuck = 0;
    driverAvoid = 0;
    ammoType = 'AP';
    rangeSet = 0;
    over = false;

    mode = level % 2 ? 'attack' : 'defend';
    // Oleada inicial equilibrada (9 carros enemigos; refuerzos graduales durante los 12 min para evitar lag)
    const foeTankCount = 9;
    const fPerpX = -Math.sin(foeSpawn.a);
    const fPerpY = Math.cos(foeSpawn.a);
    foes = Array.from({ length: foeTankCount }, (_, i) => {
      const gId = i % GROUP_DEFS.length;
      const br = bridges.find((b) => b.id === GROUP_DEFS[gId].defaultBridge) || bridges[1];
      const slotInGrp = Math.floor(i / GROUP_DEFS.length);
      const spread = (gId - 2) * 320 + (slotInGrp - 0.5) * 90;
      const depth = -160 - (slotInGrp % 2) * 110;
      let fx = foeSpawn.x + fPerpX * spread - Math.cos(foeSpawn.a) * depth;
      let fy = foeSpawn.y + fPerpY * spread - Math.sin(foeSpawn.a) * depth;
      fx = Math.max(260, Math.min(MAP_W - 260, fx));
      fy = Math.max(260, Math.min(MAP_H - 260, fy));
      for (let k = 0; k < 10 && (blocked(fx, fy, 22) || isImpassableRiver(fx, fy, bridges)); k++) {
        fx += Math.cos(foeSpawn.a) * 28;
        fy += Math.sin(foeSpawn.a) * 28;
      }
      const fIdx = pickTheaterTankModel(!allySide, i);
      const fSpec = T[fIdx];
      const f = createTank(
        fx,
        fy,
        foeSpawn.a,
        fSpec.c,
        mapDef.theater === 'east' ? Math.max(2, fSpec.hp) : allySide ? Math.max(2, fSpec.hp - 1) : Math.min(3, fSpec.hp),
        false
      );
      f.modelIdx = fIdx;
      f.cool = 55 + (i % 5) * 22;
      f.groupId = gId;
      f.groupOff = [((slotInGrp % 3) - 1) * 75, slotInGrp % 2 ? 65 : -65];
      f.ambushSpot = null;
      f.ambushHold = 0;
      f.goalZone = { id: br.id === 'N' ? 'C' : br.id === 'S' ? 'D' : 'B', x: br.x, y: br.y, r: 220, owner: 0, prog: 0 };
      if (mode === 'defend') f.riders = 2;
      return f;
    });

    // Cañones antitanque emplazados en la ribera enemiga vigilando los 3 puentes
    for (let bi = 0; bi < bridges.length; bi++) {
      const br = bridges[bi];
      const bankSign = allySide ? 1 : -1;
      const ca = br.angle + (bankSign > 0 ? 0 : Math.PI);
      const lat = (bi - 1) * 145;
      let px = br.x + Math.cos(ca) * 340 - Math.sin(ca) * lat;
      let py = br.y + Math.sin(ca) * 340 + Math.cos(ca) * lat;
      for (let k = 0; k < 10 && (blocked(px, py, 22) || isImpassableRiver(px, py, bridges)); k++) {
        px += Math.cos(ca) * 26;
        py += Math.sin(ca) * 26;
      }
      const at = createTank(px, py, ca + Math.PI, e.c, 1, false);
      at.at = true;
      at.modelIdx = foeDefaultIdx;
      at.maxHp = 1;
      at.cool = 65 + bi * 20;
      at.groupId = bi;
      foes.push(at);
    }

    // Defensas fijas (3 cañones AT + nidos de ametralladora) protegiendo ambos campamentos de spawn
    for (const campIdx of [0, 1] as const) {
      const cp = camps[campIdx];
      const isMyCamp = (campIdx === 0 && allySide) || (campIdx === 1 && !allySide);
      const exitA = cp.german ? Math.PI * 0.75 : -Math.PI / 4;
      const defModelIdx = cp.german ? 1 : 0;
      const defColor = T[defModelIdx].c;
      for (const angOff of [-0.62, -0.26, 0.42]) {
        const da = exitA + angOff;
        let px = cp.x + Math.cos(da) * 305;
        let py = cp.y + Math.sin(da) * 305;
        px = Math.max(220, Math.min(MAP_W - 220, px));
        py = Math.max(220, Math.min(MAP_H - 220, py));
        const baseAt = createTank(px, py, da, defColor, 2, isMyCamp);
        baseAt.at = true;
        baseAt.isBaseDefense = true;
        baseAt.modelIdx = defModelIdx;
        baseAt.maxHp = 2;
        baseAt.cool = 35;
        if (isMyCamp) allies.push(baseAt);
        else foes.push(baseAt);
      }
    }

    if (mode === 'attack') allies.forEach((a) => (a.riders = 2));
    issueRadioOrder(false);
    msg =
      side === null
        ? { t: '', c: '#fff', l: 0 }
        : {
            t: L(
              `📻 ${radioOrder.title} · Controla el Frente (M) · 45:00 · O motor · V vivac`,
              `📻 ${radioOrder.title} · Open Front Map (M) · 45:00 · O engine · V bivouac`
            ),
            c: '#ffd166',
            l: 230,
          };
  }

  function enterCamp() {
    if (photoMode) togglePhotoMode(true);
    releasePointerLock();
    start();
    camp = { t: 0, job: null, left: 0 };
    campMsg = msg;
    msg = { t: '', c: '#fff', l: 0 };
    emitSnapshot();
  }

  function leaveCamp() {
    if (!camp) return;
    camp = null;
    if (campMsg) msg = campMsg;
    campMsg = null;
    me.speed = 0;
    issueRadioOrder(true);
    emitSnapshot();
  }

  function selectMap(nextId: OperationMapId) {
    if (!OPERATION_MAPS[nextId]) return;
    mapId = nextId;
    applyOperationMapLayout(mapId);
    walls = buildHouses();
    bridges = createInitialBridges();
    sectors = createInitialInvasionGrid();
    menuBgDrawn = false;
    emitSnapshot();
  }

  function toggleEngine() {
    if (!me || me.dead || camp || over || baseRepairPhase !== 'none') return;
    if (bivouacActive) {
      bivouacActive = false;
      bivouacTick = 0;
      engineOff = false;
      snd('reload2', me.x, me.y);
      msg = { t: L('⛺ Vivac levantado · Motores encendidos, ¡en marcha!', '⛺ Bivouac packed · Engines started, move out!'), c: '#7ae582', l: 120 };
      emitSnapshot();
      return;
    }
    engineOff = !engineOff;
    if (engineOff) {
      drive = 0;
      turnRem = 0;
      driverGoal = null;
      driverRoute = null;
      snd('reload0', me.x, me.y);
      msg = {
        t: L(
          '🔇 Motor apagado · Silencio térmico y ahorro de combustible (O para encender · V para acampar)',
          '🔇 Engine off · Silent standby & saving fuel (O to start · V to camp)'
        ),
        c: '#fde68a',
        l: 135,
      };
    } else {
      snd('reload2', me.x, me.y);
      msg = { t: L('⚙ Motor encendido · Listos para avanzar', '⚙ Engine running · Ready to roll'), c: '#7ae582', l: 95 };
    }
    emitSnapshot();
  }

  function toggleBivouac() {
    if (!me || me.dead || camp || over || photoMode || baseRepairPhase !== 'none') return;
    if (bivouacActive) {
      bivouacActive = false;
      bivouacTick = 0;
      engineOff = false;
      snd('reload2', me.x, me.y);
      msg = { t: L('⛺ Levantamos el campamento · ¡A los puestos y motores en marcha!', '⛺ Breaking camp · Battle stations & engines on!'), c: '#7ae582', l: 120 };
      emitSnapshot();
      return;
    }
    const nearFoe = foes.some((f) => !f.dead && !f.at && Math.hypot(f.x - me.x, f.y - me.y) < 920);
    if (nearFoe) {
      msg = {
        t: L('⚠ Enemigos demasiado cerca para acampar — aléjate o despeja el sector', '⚠ Enemies too close to set up camp — pull back or clear the sector'),
        c: '#f87171',
        l: 125,
      };
      emitSnapshot();
      return;
    }
    bivouacActive = true;
    bivouacTick = 0;
    engineOff = true;
    me.speed = 0;
    drive = 0;
    turnRem = 0;
    driverGoal = null;
    driverRoute = null;
    fieldRepairing = false;
    zoomView = false;
    binocularView = false;
    hatchOpen = true;
    battleMapVisible = false;
    snd('reload0', me.x, me.y);
    msg = {
      t: L(
        '⛺ Vivac establecido con aliados · Restableciendo combustible, munición y tripulación (V o W para partir)',
        '⛺ Bivouac pitched with allies · Restoring fuel, ammo & crew morale (V or W to depart)'
      ),
      c: '#fcd34d',
      l: 185,
    };
    emitSnapshot();
  }

  function setStation(st: CrewStation) {
    if (!me || me.dead || camp || over) return;
    activeStation = st;
    if (st !== 'commander') {
      binocularView = false;
    }
    if (st === 'gunner') {
      zoomView = false;
    }
    const info = getLang() === 'en' ? STATION_INFO_EN[st] : STATION_INFO[st];
    const mate = crewRoster.find((c) => c.role === st);
    msg = {
      t: `[Z] ${info.label.toUpperCase()}${mate ? ` (${mate.name})` : ''} · ${info.advantage}`,
      c: '#fde68a',
      l: 115,
    };
    snd('reload0', me.x, me.y);
    emitSnapshot();
  }

  function cycleStation() {
    const idx = STATION_ORDER.indexOf(activeStation);
    const nextSt = STATION_ORDER[(idx + 1) % STATION_ORDER.length];
    setStation(nextSt);
  }

  function pick(sideIndex: number, chosenMapId?: OperationMapId) {
    sound.init();
    side = sideIndex;
    if (chosenMapId && OPERATION_MAPS[chosenMapId]) {
      mapId = chosenMapId;
    } else if (sideIndex >= 4) {
      mapId = 'kursk_steppe';
    } else {
      mapId = 'normandy_vire';
    }
    level = 1;
    menuHidden = true;
    veh = freshVehicle();
    initPlatoonAndCrew(sideIndex);
    enterCamp();
    sound.warmup(sideIndex);
  }

  function continueNextMap() {
    const curDef = OPERATION_MAPS[mapId] || OPERATION_MAPS.normandy_vire;
    mapId = curDef.nextMapId;
    if (me.hp > 0) {
      level++;
      // Reforzar vínculo de los compañeros que sobrevivieron juntos
      platoonRoster.forEach((m) => {
        if (m.alive) m.bond = Math.min(100, m.bond + 7);
      });
      crewRoster.forEach((c) => {
        if (c.alive) c.bond = Math.min(100, c.bond + 6);
      });
    } else {
      level = 1;
      veh = freshVehicle();
      initPlatoonAndCrew(side || 0);
    }
    over = false;
    postBattleSummary = null;
    enterCamp();
  }

  function openMenu() {
    if (photoMode) togglePhotoMode(true);
    releasePointerLock();
    menuHidden = false;
    emitSnapshot();
  }

  function startJob(key: JobKey) {
    if (!camp || camp.job) return;
    camp.job = key;
    camp.left = 150;
    sound.init();
    snd('reload1', me.x, me.y);
    emitSnapshot();
  }

  function setDeco(patch: Partial<TankDeco>) {
    Object.assign(deco, patch);
    emitSnapshot();
  }

  function spotting() {
    const binoc = hatchOpen && (me.hatch || 0) > 0.95 && !me.dead;
    me.concealed = computeConcealment(me.x, me.y);
    for (const f of foes) {
      if ((f.spot || 0) > 0) f.spot!--;
      const conceal = computeConcealment(f.x, f.y);
      f.concealed = conceal;
      const firing = (f.rec || 0) > 0.35;
      const moving = Math.abs(f.speed || 0) >= 0.08;
      const stealthMult = firing ? 1.15 : 1 - Math.min(0.46, conceal * 0.72) * (moving ? 0.35 : 1);

      const d = Math.hypot(f.x - me.x, f.y - me.y);
      const viewYaw = resolveActiveViewYaw({ freeCam, rightLook, aim, lookA });
      const off = Math.abs(
        Math.atan2(
          Math.sin(Math.atan2(f.y - me.y, f.x - me.x) - viewYaw),
          Math.cos(Math.atan2(f.y - me.y, f.x - me.x) - viewYaw)
        )
      );
      const mine =
        (binoc && d < SIGHT_BINOC * stealthMult && off < 0.4) ||
        d < SIGHT_CLOSE * Math.max(0.65, stealthMult) ||
        (firing && d < 2850);
      const ally = allies.some(
        (a) => a.hp > 0 && Math.hypot(f.x - a.x, f.y - a.y) < SIGHT_ALLY * stealthMult && sees(a, f)
      );
      if ((mine && sees(me, f)) || ally) {
        f.spot = Math.max(f.spot || 0, 480);
      }
    }
  }

  function setDriverDestination(dest: MapDestination) {
    if (!me || me.dead || camp || over) return;
    const points = planRoadRoute(me.x, me.y, dest.x, dest.y, bridges);
    driverRoute = {
      label: dest.label,
      short: dest.short || dest.label,
      cell: dest.cell || worldToCell(dest.x, dest.y),
      target: { x: dest.x, y: dest.y },
      points,
      index: 0,
    };
    driverGoal = points[0];
    mouseDrive = false;
    drive = 1;
    turnRem = 0;
    driverStuck = 0;
    driverAvoid = 0;
    const usesRoad = points.some((p) => p.onRoad);
    const crewReply =
      getFaction(side) === 0 ? `Driver, route to ${dest.short || dest.label}!` : `Panzer, Kurs ${dest.short || dest.label}!`;
    sound.say(crewReply, side, 'commander');
    msg = {
      t: usesRoad
        ? L(
            `PILOTO IA: RUMBO A ${dest.label.toUpperCase()} POR CAMINOS Y PUENTES`,
            `AI DRIVER: HEADING TO ${dest.label.toUpperCase()} VIA ROADS & BRIDGES`
          )
        : L(
            `PILOTO IA: RUMBO DIRECTO A ${dest.label.toUpperCase()}`,
            `AI DRIVER: DIRECT COURSE TO ${dest.label.toUpperCase()}`
          ),
      c: '#a3e635',
      l: 130,
    };
    emitSnapshot();
  }

  function commandCell(col: number, row: number) {
    if (col < 0 || col >= MAP_COLS || row < 0 || row >= MAP_ROWS) return;
    const pos = cellToWorld(col, row);
    const dest: MapDestination = {
      x: pos.x,
      y: pos.y,
      cell: { col, row },
      label: formatCellLabel(col, row),
      short: `${GRID_NAMES[col]} ${row + 1}`,
    };
    setDriverDestination(dest);
  }

  function commandMapDestination(raw: string): boolean {
    const parsed = parseMapOrder(raw, side);
    if (!parsed) {
      msg = {
        t: L('Destino no válido · Usa ej: Alpha 4, Puente Central o Base', 'Invalid destination · e.g. Alpha 4, Center Bridge or Base'),
        c: '#ff9a4a',
        l: 120,
      };
      emitSnapshot();
      return false;
    }
    setDriverDestination(parsed);
    return true;
  }

  function cancelPlayerRoute() {
    driverGoal = null;
    driverRoute = null;
    drive = 0;
    turnRem = 0;
    driverStuck = 0;
    driverAvoid = 0;
    msg = { t: L('Piloto IA: alto en posición', 'AI Driver: holding position'), c: '#ffd166', l: 80 };
    emitSnapshot();
  }

  function triggerFieldRepair() {
    if (!me || me.dead || camp || over || !menuHidden || fieldRepairing) return;
    const dmg = categorizeVehicleDamage(veh, me.hp, me.maxHp, T[side || 0]);
    if (!dmg.canFieldRepair) {
      msg = {
        t: dmg.needsBaseResupply
          ? L('Daño irreparable en campaña: regresa a tu base para reparar', 'Critical damage: return to your base for repairs')
          : L('Sin averías reparables en campaña', 'No field-repairable damage'),
        c: dmg.needsBaseResupply ? '#f87171' : '#a3e635',
        l: 110,
      };
      emitSnapshot();
      return;
    }
    if (Math.abs(me.speed || 0) >= 0.08 || drive !== 0) {
      msg = { t: L('Detén el tanque por completo (6) para reparar en campaña', 'Bring the tank to a full stop (6) to field repair'), c: '#fbbf24', l: 105 };
      emitSnapshot();
      return;
    }
    fieldRepairing = true;
    fieldRepairTicks = 140;
    snd('reload1', me.x, me.y);
    msg = { t: L('Tripulación realizando reparaciones de campaña…', 'Crew carrying out field repairs…'), c: '#38bdf8', l: 130 };
    emitSnapshot();
  }

  function toggleBattleMap() {
    if (!me || me.dead || camp || !menuHidden || photoMode) return;
    battleMapVisible = !battleMapVisible;
    if (battleMapVisible) {
      binocularView = false;
      releasePointerLock();
    } else if (document.activeElement && document.activeElement.tagName === 'INPUT') {
      (document.activeElement as HTMLElement).blur();
    }
    emitSnapshot();
  }

  function applyLocalFormation(orderType: 6 | 7) {
    if (!me || me.dead || camp || over) return;
    if (localEscortTanks.size > 0 && localFormationOrder === orderType) {
      localEscortTanks.clear();
      msg = { t: L('Tanques cercanos liberados a órdenes del sector', 'Nearby tanks released back to sector orders'), c: '#94a3b8', l: 100 };
      emitSnapshot();
      return;
    }
    localFormationOrder = orderType;
    localEscortTanks.clear();
    const nearby = allies
      .filter((a) => a && a.hp > 0 && !a.dead && Math.hypot(a.x - me.x, a.y - me.y) <= 950)
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))
      .slice(0, 6);
    if (!nearby.length) {
      msg = { t: L('No hay tanques aliados cerca (≤ 950 m) para formar', 'No friendly tanks nearby (≤ 950 m) to form up'), c: '#ff9a4a', l: 105 };
      emitSnapshot();
      return;
    }
    const lineLats = [-100, 100, -200, 200, -300, 300];
    nearby.forEach((al, n) => {
      localEscortTanks.add(al);
      al.ambushSpot = null;
      al.ambushHold = 0;
      al.slot =
        orderType === 6
          ? [90 * (n + 1), 0]
          : [0, lineLats[n] ?? (n % 2 ? 1 : -1) * (Math.floor(n / 2) + 1) * 100];
    });
    const shape =
      orderType === 6
        ? L('FORMACIÓN FILA (CERCA)', 'COLUMN FORMATION (NEARBY)')
        : L('FORMACIÓN LÍNEA (CERCA)', 'LINE FORMATION (NEARBY)');
    msg = {
      t: L(`${nearby.length} tanques cercanos en ${shape}`, `${nearby.length} nearby tanks in ${shape}`),
      c: '#ffd166',
      l: 120,
    };
    emitSnapshot();
  }

  function order(i: number) {
    if (!me || me.dead || camp || over || !menuHidden) return;
    const text = ORDERS[i][getFaction(side) === 0 ? 1 : 2];
    sound.say(text, side, 'commander');
    msg = { t: `«${text}»`, c: '#a3e635', l: 110 };
    if (i <= 5) {
      mouseDrive = false;
      driverGoal = null;
      driverRoute = null;
      driverStuck = 0;
      driverAvoid = 0;
    }
    if (i === 0) {
      drive = 1;
      turnRem = 0;
    }
    if (i === 1) {
      drive = -1;
      turnRem = 0;
    }
    if (i === 2) turnRem = Math.PI / 4;
    if (i === 3) turnRem = -Math.PI / 4;
    if (i === 4) {
      const f = [...foes].sort((p, q) => Math.hypot(p.x - me.x, p.y - me.y) - Math.hypot(q.x - me.x, q.y - me.y))[0];
      if (!f) return;
      const d = Math.atan2(f.y - me.y, f.x - me.x) + Math.PI / 6 - me.a;
      turnRem = Math.atan2(Math.sin(d), Math.cos(d));
      drive = 0;
    }
    if (i === 5) {
      drive = 0;
      turnRem = 0;
    }
    if (i === 8) {
      if (infantry.some((m) => m.escort >= 0 && !m.dead)) {
        infantry.forEach((m) => {
          m.escort = -1;
          m.escortTank = -1;
          m.escortSlot = -1;
        });
        msg = { t: L('Infantería cercana: vuelven a sus objetivos', 'Nearby infantry: returning to objectives'), c: '#a3e635', l: 100 };
        emitSnapshot();
        return;
      }
      const near = infantry
        .filter((m) => m.ally && !m.dead && Math.hypot(m.x - me.x, m.y - me.y) <= 650)
        .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))
        .slice(0, 12);
      near.forEach((m, idx) => {
        m.escortTank = 0;
        m.escortSlot = idx;
        m.escort = idx;
      });
      if (!near.length) msg = { t: L('No hay infantería aliada cerca de tu tanque (≤ 650 m)', 'No friendly infantry near your tank (≤ 650 m)'), c: '#ff9a4a', l: 95 };
      else msg = { t: L(`${near.length} infantes cercanos cubriéndose tras tu tanque`, `${near.length} nearby infantry taking cover behind your tank`), c: '#a3e635', l: 110 };
    }
    if (i === 6 || i === 7) {
      applyLocalFormation(i);
      return;
    }
    emitSnapshot();
  }

  function toggleCam() {
    if (!me || me.dead || camp) return;
    freeCam = !freeCam;
    if (freeCam) {
      zoomView = false;
      lookA = aim;
      lookP = 0;
    } else {
      lookP = 0;
    }
    msg = {
      t: freeCam ? L('Cámara libre: la torreta no se mueve', 'Free look: turret locked') : L('Controlando la torreta', 'Controlling the turret'),
      c: '#ffd166',
      l: 80,
    };
    emitSnapshot();
  }

  function toggleHatch() {
    if (!me || me.dead || camp || baseRepairPhase === 'exiting' || baseRepairPhase === 'repairing' || baseRepairPhase === 'reboarding') return;
    hatchOpen = !hatchOpen;
    binocularView = false;
    snd('reload2', me.x, me.y);
    if (hatchOpen) zoomView = false;
    emitSnapshot();
  }

  function toggleBinoculars() {
    if (!me || me.dead || camp || !menuHidden || baseRepairPhase === 'exiting' || baseRepairPhase === 'repairing' || baseRepairPhase === 'reboarding') return;
    if (binocularView) {
      binocularView = false;
      msg = {
        t: freeCam ? L('Prismáticos guardados · Torreta desactivada', 'Binoculars stowed · Turret disengaged') : L('Prismáticos guardados', 'Binoculars stowed'),
        c: '#ffd166',
        l: 80,
      };
      emitSnapshot();
      return;
    }
    if (!canUseBinoculars(hatchOpen, me.hatch || 0, Boolean(me.dead), zoomView, Boolean(camp))) {
      msg = {
        t: L('Escotilla cerrada: abre la escotilla (H) para sacar los prismáticos', 'Hatch closed: open the hatch (H) to use binoculars'),
        c: '#fbbf24',
        l: 105,
      };
      emitSnapshot();
      return;
    }
    binocularView = true;
    zoomView = false;
    if (!freeCam && !rightLook) {
      lookA = aim;
    }
    lookP = 0;
    msg = {
      t: freeCam
        ? L('Prismáticos (torreta fija): gira libremente 360° y haz clic para marcar', 'Binoculars (turret locked): pan 360° and click to spot')
        : L('Prismáticos: clic sobre objetivo para marcar a escoltas', 'Binoculars: click a target to mark for escorts'),
      c: '#ffd166',
      l: 95,
    };
    emitSnapshot();
  }

  function toggleZoom() {
    if (!me || me.dead || camp || baseRepairPhase === 'exiting' || baseRepairPhase === 'repairing' || baseRepairPhase === 'reboarding') return;
    if (freeCam) {
      freeCam = false;
    }
    zoomView = !zoomView;
    binocularView = false;
    if (zoomView) hatchOpen = false;
    emitSnapshot();
  }

  function switchAmmo() {
    if (!me || me.dead || camp) return;
    ammoType = ammoType === 'AP' ? 'HE' : 'AP';
    setRange(0);
    me.cool = T[side || 0].cool;
    me.maxCool = me.cool;
    me.reloadSnd = 1;
    snd('reload0', me.x, me.y);
    crew(ammoType === 'HE' ? 'he' : 'ap', true);
    emitSnapshot();
  }

  function resetPhotoCam() {
    if (!me) return;
    const back = 165;
    photoCam = {
      x: me.x - Math.cos(me.t) * back,
      y: me.y - Math.sin(me.t) * back,
      z: 68,
      a: me.t,
      p: -0.18,
      fov: 640,
    };
  }

  function togglePhotoMode(forceOff = false) {
    if (!photoMode && (forceOff || camp || !me || !menuHidden)) return;
    photoMode = forceOff ? false : !photoMode;
    if (photoMode) {
      photoPaused = true;
      photoCleanHud = false;
      photoFrozenT = Date.now() * 0.000018;
      battleMapVisible = false;
      zoomView = false;
      binocularView = false;
      if (document.activeElement && document.activeElement.tagName === 'INPUT') {
        (document.activeElement as HTMLElement).blur();
      }
      if (lastCamView) {
        photoCam = {
          x: lastCamView.x,
          y: lastCamView.y,
          z: Math.max(8, Math.min(900, lastCamView.h || 68)),
          a: lastCamView.a,
          p: lookP || 0,
          fov: Math.max(360, Math.min(1000, lastCamView.fov || 640)),
        };
      } else {
        resetPhotoCam();
      }
      for (const k of ['w', 'W', 'a', 'A', 's', 'S', 'd', 'D', 'f', 'F', 'g', 'G', ' ']) K[k] = false;
    } else {
      photoCleanHud = false;
      releasePointerLock();
    }
    emitSnapshot();
  }

  function togglePhotoPause() {
    if (!photoMode) return;
    photoPaused = !photoPaused;
    if (photoPaused) photoFrozenT = Date.now() * 0.000018;
    emitSnapshot();
  }

  function togglePhotoCleanHud() {
    if (!photoMode) return;
    photoCleanHud = !photoCleanHud;
    emitSnapshot();
  }

  function stepPhotoCam(dt: number) {
    if (!photoMode) return;
    const f = (K.w || K.W || K.ArrowUp ? 1 : 0) - (K.s || K.S || K.ArrowDown ? 1 : 0);
    const s = (K.d || K.D || K.ArrowRight ? 1 : 0) - (K.a || K.A || K.ArrowLeft ? 1 : 0);
    const v = (K.e || K.E || K.PageUp ? 1 : 0) - (K.q || K.Q || K.c || K.C || K.PageDown ? 1 : 0);
    if (!f && !s && !v) return;
    const mult = K.Shift ? 2.8 : 1;
    const stepSz = 7.5 * mult * Math.min(2.5, dt / 16);
    const cosP = Math.cos(photoCam.p);
    const sinP = Math.sin(photoCam.p);
    photoCam.x = Math.max(-400, Math.min(MAP_W + 400, photoCam.x + (Math.cos(photoCam.a) * cosP * f - Math.sin(photoCam.a) * s) * stepSz));
    photoCam.y = Math.max(-400, Math.min(MAP_H + 400, photoCam.y + (Math.sin(photoCam.a) * cosP * f + Math.cos(photoCam.a) * s) * stepSz));
    photoCam.z = Math.max(3, Math.min(950, photoCam.z + (sinP * f + v * 0.85) * stepSz));
  }

  function alarm(x: number, y: number, ally: boolean) {
    for (const m of infantry) {
      if (m.dead || m.ally !== ally || Math.hypot(m.x - x, m.y - y) > 80) continue;
      if (!m.down) {
        m.run = 25 + Math.random() * 30;
        m.flee = Math.atan2(m.y - y, m.x - x) + (Math.random() - 0.5) * 2.4;
      }
      m.down = 260;
    }
  }

  function walk(m: Soldier, a: number, v: number) {
    const wading = isImpassableRiver(m.x, m.y, bridges);
    const stepV = wading ? v * 0.48 : v;
    const x = m.x + Math.cos(a) * stepV;
    const y = m.y + Math.sin(a) * stepV;
    if (!blocked(x, y, 4)) {
      m.x = x;
      m.y = y;
      m.step += stepV * 0.35;
      m.a = a;
      return;
    }
    const sx = m.x - Math.sin(a) * stepV;
    const sy = m.y + Math.cos(a) * stepV;
    if (!blocked(sx, sy, 4)) {
      m.x = sx;
      m.y = sy;
    }
  }

  function stepInfantry() {
    const alive = infantry.filter((s) => !s.dead);
    for (const s of alive) {
      const tanks = s.ally ? foes : [me, ...allies];
      if (tanks.some((t) => t.hp > 0 && Math.hypot(t.x - s.x, t.y - s.y) < 20)) {
        s.dead = true;
        continue;
      }
      if (s.down > 0) {
        s.down--;
        if (s.run > 0) {
          s.run--;
          walk(s, s.flee, 1.1);
          continue;
        }
      }
      let enemy: Soldier | null = null;
      let best = 420;
      for (const e of alive) {
        if (e.ally !== s.ally && !e.dead) {
          const d = Math.hypot(e.x - s.x, e.y - s.y);
          if (d < best) {
            best = d;
            enemy = e;
          }
        }
      }
      if (enemy) {
        if (--s.cool <= 0) {
          s.cool = 90 + Math.random() * 90;
          s.a = Math.atan2(enemy.y - s.y, enemy.x - s.x);
          flashes.push({
            x: s.x + Math.cos(s.a) * 6,
            y: s.y + Math.sin(s.a) * 6,
            z: s.down ? 3 : 9,
            r: 3,
            life: 4,
            maxLife: 4,
            color: '#ffea79',
          });
          if (sees(s, enemy)) {
            if (Math.random() < (enemy.down ? 0.08 : 0.2)) enemy.dead = true;
            alarm(enemy.x, enemy.y, enemy.ally);
          }
        }
      }
      if (!s.down) {
        let tt: Tank | null = null;
        let td = s.at ? 640 : 340;
        for (const t of s.ally ? foes : [me, ...allies]) {
          if (t.hp > 0 && !t.at) {
            const d = Math.hypot(t.x - s.x, t.y - s.y);
            if (d < td) {
              td = d;
              tt = t;
            }
          }
        }
        if (tt) {
          s.a = Math.atan2(tt.y - s.y, tt.x - s.x);
          s.tcool = (s.tcool ?? 40 + Math.random() * 120) - 1;
          if (s.tcool <= 0 && sees(s, tt)) {
            const ex = tt.x - Math.cos(s.a) * 8;
            const ey = tt.y - Math.sin(s.a) * 8;
            if (s.at && td > 55) {
              const sp = 8;
              const tm = td / sp;
              const ax = s.a + (Math.random() - 0.5) * 0.025;
              const z0Abs = ground(s.x, s.y) + 10;
              const tzAbs = ground(tt.x, tt.y) + 10;
              snd('rocket', s.x, s.y);
              flashes.push({
                x: s.x - Math.cos(s.a) * 5,
                y: s.y - Math.sin(s.a) * 5,
                z: 9,
                r: 16,
                life: 8,
                maxLife: 8,
                color: '#ffb347',
              });
              for (let i = 0; i < 8; i++) {
                sparks.push({
                  x: s.x,
                  y: s.y,
                  z: 9,
                  vx: -Math.cos(s.a) * (1 + Math.random() * 3),
                  vy: -Math.sin(s.a) * (1 + Math.random() * 3),
                  vz: Math.random(),
                  life: 18,
                  smoke: true,
                });
              }
              shots.push({
                z: z0Abs,
                vz: (tzAbs - z0Abs) / Math.max(tm, 1) + (G_GRAV * tm) / 2,
                x: s.x,
                y: s.y,
                px: s.x,
                py: s.y,
                pz: z0Abs,
                vx: Math.cos(ax) * sp,
                vy: Math.sin(ax) * sp,
                mine: s.ally,
                run: 0,
                me: false,
                skip: null,
                type: 'AP',
                pen: 80,
                rocket: true,
                bounces: 0,
              });
              s.tcool = 420;
            } else if (td < 70) {
              snd('gren', tt.x, tt.y);
              flashes.push({ x: ex, y: ey, z: 14, r: 22, life: 9, maxLife: 9, color: '#ffcf6a' });
              for (let i = 0; i < 10; i++) {
                sparks.push({
                  x: ex,
                  y: ey,
                  z: 12,
                  vx: (Math.random() - 0.5) * 5,
                  vy: (Math.random() - 0.5) * 5,
                  vz: Math.random() * 3,
                  life: 16,
                  smoke: i % 2 === 0,
                });
              }
              if (tt === me) {
                veh.tracks = Math.max(0, veh.tracks - 12);
                if (hatchOpen) {
                  hatchOpen = false;
                  emitSnapshot();
                }
              }
              tt.stun = Math.max(tt.stun || 0, 50);
              tt.riders = 0;
              tt.hatch = 0;
              if (Math.random() < 0.3) s.dead = true;
              s.tcool = 280;
            } else if (!s.at) {
              snd('rifle', s.x, s.y);
              flashes.push({
                x: s.x + Math.cos(s.a) * 6,
                y: s.y + Math.sin(s.a) * 6,
                z: 9,
                r: 4,
                life: 3,
                maxLife: 3,
                color: '#ffea79',
              });
              sparks.push({
                x: ex,
                y: ey,
                z: 14 + Math.random() * 8,
                vx: (Math.random() - 0.5) * 2,
                vy: (Math.random() - 0.5) * 2,
                vz: 1.5,
                life: 8,
                smoke: false,
              });
              if ((tt.hatch || 0) > 0.3 && Math.random() < 0.22) {
                tt.hatch = 0;
                tt.stun = Math.max(tt.stun || 0, 30);
                if (tt === me) {
                  hatchOpen = false;
                  msg = { t: L('¡Fuego de fusil! Escotilla cerrada', 'Rifle fire! Hatch slammed shut'), c: '#ff9a4a', l: 90 };
                  emitSnapshot();
                }
              }
              s.tcool = 55 + Math.random() * 40;
            } else {
              s.tcool = 60;
            }
          }
        }
      }
      if (s.down > 0) continue;
      if (s.escort >= 0 && me.hp > 0) {
        const slot = Math.max(0, s.escortSlot ?? s.escort);
        const back = 42 + Math.floor(slot / 3) * 18;
        const lat = ((slot % 3) - 1) * 17;
        const tx = me.x - Math.cos(me.a) * back - Math.sin(me.a) * lat;
        const ty = me.y - Math.sin(me.a) * back + Math.cos(me.a) * lat;
        const d = Math.hypot(tx - s.x, ty - s.y);
        if (d > 3) walk(s, Math.atan2(ty - s.y, tx - s.x), Math.min(d, 1.35));
        else if (!enemy) s.a = me.a;
      } else {
        // Demolición de puentes exclusiva de infantería
        let demolishing = false;
        const playerIsAllied = getFaction(side) === 0;
        const soldierIsAlliedFaction = s.ally === playerIsAllied;
        for (const br of bridges) {
          if (br.destroyed) continue;
          const db = Math.hypot(br.x - s.x, br.y - s.y);
          if (db < 105) {
            const enemyClose = (s.ally ? foes : [me, ...allies]).some(
              (t) => t && t.hp > 0 && !t.dead && Math.hypot(t.x - br.x, t.y - br.y) < 120
            );
            const shouldDemo = !enemyClose && (s.squad % 3 === 0 || db < 65);
            if (shouldDemo) {
              demolishing = true;
              br.demoBy = soldierIsAlliedFaction ? 'allies' : 'axis';
              br.demoProg = Math.min(100, br.demoProg + 0.24);
              if (Math.random() < 0.08) {
                sparks.push({ x: br.x, y: br.y, z: 6, vx: (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 2, vz: 1.5, life: 12, smoke: false });
              }
              if (br.demoProg >= 100) {
                br.destroyed = true;
                br.hp = 0;
                snd('he_boom', br.x, br.y);
                flashes.push({ x: br.x, y: br.y, z: 16, r: 58, life: 22, maxLife: 22, color: '#ff7b1c' });
                for (let p = 0; p < 36; p++) {
                  sparks.push({
                    x: br.x + (Math.random() - 0.5) * 80,
                    y: br.y + (Math.random() - 0.5) * 80,
                    z: 8 + Math.random() * 14,
                    vx: (Math.random() - 0.5) * 6,
                    vy: (Math.random() - 0.5) * 6,
                    vz: Math.random() * 6 + 2,
                    life: 36,
                    smoke: p % 2 === 0,
                  });
                }
                for (const tk of [me, ...allies, ...foes]) {
                  if (tk && !tk.dead && tk.hp > 0 && isOnBridgeSpec(tk.x, tk.y, [br], true)) {
                    tk.hp = 0;
                  }
                }
                pushIntercom(
                  'loss',
                  L(`${br.name} destruido`, `${br.name} destroyed`),
                  L(
                    `Infantería ${soldierIsAlliedFaction ? 'aliada' : 'del Eje'} voló el puente`,
                    `${soldierIsAlliedFaction ? 'Allied' : 'Axis'} infantry blew the bridge`
                  ),
                  undefined,
                  'crit'
                );
                msg = {
                  t: L(`💥 ¡${br.name.toUpperCase()} VOLADO POR INFANTERÍA!`, `💥 ${br.name.toUpperCase()} BLOWN BY INFANTRY!`),
                  c: '#ff7b1c',
                  l: 170,
                };
                if (driverRoute) {
                  const pts = planRoadRoute(me.x, me.y, driverRoute.target.x, driverRoute.target.y, bridges);
                  driverRoute.points = pts;
                  driverRoute.index = 0;
                  driverGoal = pts[0];
                }
                emitSnapshot(true);
              }
              break;
            }
          }
        }
        if (!demolishing) {
          const grp = s.ally && s.groupId >= 0 ? allyGroups[s.groupId] : null;
          const obj = grp && grp.goal ? grp.goal : s.goal;
          if (obj) {
            const offA = (s.step % 8) * (Math.PI / 4) + (s.squad % 2) * 0.4;
            const gx = obj.x + Math.cos(offA) * (42 + (s.step % 4) * 14);
            const gy = obj.y + Math.sin(offA) * (42 + (s.step % 4) * 14);
            const gd = Math.hypot(gx - s.x, gy - s.y);
            if (gd > 26) {
              walk(s, Math.atan2(gy - s.y, gx - s.x), enemy ? 0.45 : 0.95);
            }
          }
        }
      }
    }
  }

  function canTankStep(t: Tank, x: number, y: number): boolean {
    if (blocked(x, y, 24)) return false;
    if (isImpassableRiver(x, y, bridges)) return false;
    if (
      solids.some(
        ([ox, oy, r]) =>
          Math.hypot(ox - x, oy - y) < r + 15 && Math.hypot(ox - x, oy - y) < Math.hypot(ox - t.x, oy - t.y)
      )
    ) {
      return false;
    }
    const others = [me, ...allies, ...foes].filter((o) => o && o !== t && !o.dead && o.hp > 0);
    return !others.some(
      (o) => Math.hypot(o.x - x, o.y - y) < 46 && Math.hypot(o.x - x, o.y - y) < Math.hypot(o.x - t.x, o.y - t.y)
    );
  }

  function move(t: Tank, v: number): boolean {
    const x = t.x + Math.cos(t.a) * v;
    const y = t.y + Math.sin(t.a) * v;
    if (!canTankStep(t, x, y)) {
      if (t === me) {
        if (driverGoal && !mouseDrive) return false;
        if (drive) {
          msg = { t: L('Conductor: ¡obstáculo delante!', 'Driver: obstacle ahead!'), c: '#ff9a4a', l: 70 };
          drive = 0;
        }
        return false;
      }
      const targetA = Number.isFinite(t.navTargetA) ? (t.navTargetA as number) : t.a;
      const offsets = [0.45, -0.45, 0.8, -0.8, 1.15, -1.15, 1.6, -1.6, 2.15, -2.15, 2.7, -2.7, Math.PI];
      const candidates = offsets
        .map((off) => t.a + off)
        .filter((a) => {
          const probe = Math.max(Math.abs(v), 1.2) * (v < 0 ? -1 : 1);
          const tx = t.x + Math.cos(a) * probe;
          const ty = t.y + Math.sin(a) * probe;
          return canTankStep(t, tx, ty) && canTankStep(t, tx + Math.cos(a) * 55, ty + Math.sin(a) * 55);
        })
        .sort(
          (a, b) =>
            Math.abs(Math.atan2(Math.sin(a - targetA), Math.cos(a - targetA))) -
            Math.abs(Math.atan2(Math.sin(b - targetA), Math.cos(b - targetA)))
        );
      if (!candidates.length) return false;
      t.navAngle = candidates[0];
      const turn = Math.atan2(Math.sin(t.navAngle - t.a), Math.cos(t.navAngle - t.a));
      t.a += Math.max(-0.035, Math.min(0.035, turn));
      const sx = t.x + Math.cos(t.a) * v;
      const sy = t.y + Math.sin(t.a) * v;
      if (!canTankStep(t, sx, sy)) return false;
      t.x = sx;
      t.y = sy;
      return true;
    }
    t.x = x;
    t.y = y;
    return true;
  }

  function fire(t: Tank) {
    if (t.cool > 0) return;
    if (t === me) {
      const key = ammoType.toLowerCase() as 'ap' | 'he';
      if (veh[key] <= 0) {
        msg = { t: L(`Sin munición ${ammoType} (R para cambiar)`, `Out of ${ammoType} ammo (R to switch)`), c: '#ff6a4a', l: 60 };
        return;
      }
      veh[key]--;
    }
    const mine = t.isAlly;
    const mIdx = getModelIdx(t);
    const k = T[mIdx];
    const type = t === me ? ammoType : t.ammo;
    const spread = t === me ? 0 : (Math.random() - 0.5) * 0.022;
    t.cool = k.cool * (t === me ? 2 - veh.gun / 100 : 1.15);
    t.maxCool = t.cool;
    t.reloadSnd = 0;
    snd('fire', t.x, t.y);
    t.rec = 1;
    if (t === me) {
      recoilHaze = 1;
      sound.fireFx(me.hatch || 0);
      crew('fire');
      schedule(() => crew('load'), 1500);

      // Escort allies synchronize fire onto marked or player-aimed target
      const aimTarget =
        (binocularTarget && binocularTarget.timer > 0
          ? foes.find((f) => f.hp > 0 && !f.dead && Math.hypot(f.x - binocularTarget!.x, f.y - binocularTarget!.y) < 42)
          : null) ||
        foes
          .filter((f) => f.hp > 0 && !f.dead)
          .sort((a, b) => {
            const da = Math.abs(Math.atan2(Math.sin(Math.atan2(a.y - me.y, a.x - me.x) - aim), Math.cos(Math.atan2(a.y - me.y, a.x - me.x) - aim)));
            const db = Math.abs(Math.atan2(Math.sin(Math.atan2(b.y - me.y, b.x - me.x) - aim), Math.cos(Math.atan2(b.y - me.y, b.x - me.x) - aim)));
            return da - db;
          })
          .find((f) => Math.abs(Math.atan2(Math.sin(Math.atan2(f.y - me.y, f.x - me.x) - aim), Math.cos(Math.atan2(f.y - me.y, f.x - me.x) - aim))) < 0.35);

      allies.forEach((al, idx) => {
        if (!al || al.dead || al.hp <= 0) return;
        const isEscort = localEscortTanks.has(al) || Math.hypot(al.x - me.x, al.y - me.y) < 550;
        if (!isEscort) return;
        if (aimTarget) {
          al.priorityFoe = aimTarget;
          al.priorityUntil = 320;
        }
        if (al.cool <= 20) {
          al.syncFireDelay = 5 + (idx % 4) * 4;
        }
      });
    }

    const barrelLen = (k.barrelReach ?? 25) * 1.35;
    const mx = t.x + Math.cos(t.t) * barrelLen;
    const my = t.y + Math.sin(t.t) * barrelLen;
    const mzLocal = (k.gunHeight ?? 23) + (barrelLen - 11) * Math.tan(t.el);
    const mzAbs = ground(mx, my) + mzLocal;

    flashes.push({ x: mx, y: my, z: mzLocal, r: 38, life: 11, maxLife: 11, color: '#ffc45a' });
    flashes.push({ x: mx + Math.cos(t.t) * 9, y: my + Math.sin(t.t) * 9, z: mzLocal, r: 20, life: 6, maxLife: 6, color: '#fff7d0' });
    for (let i = 0; i < 10; i++) {
      sparks.push({
        x: mx,
        y: my,
        z: mzLocal,
        vx: Math.cos(t.t + (Math.random() - 0.5) * 0.6) * (2 + Math.random() * 4),
        vy: Math.sin(t.t + (Math.random() - 0.5) * 0.6) * (2 + Math.random() * 4),
        vz: (Math.random() - 0.3) * 2,
        life: 14 + Math.random() * 10,
        smoke: i > 4,
      });
    }

    const speedMult = type === 'HE' ? 0.82 : 1.0;
    shots.push({
      z: mzAbs,
      vz: Math.tan(t.el) * k.shell * speedMult,
      x: mx,
      y: my,
      px: mx,
      py: my,
      pz: mzAbs,
      vx: Math.cos(t.t + spread) * k.shell * speedMult,
      vy: Math.sin(t.t + spread) * k.shell * speedMult,
      mine,
      run: 0,
      me: t === me,
      skip: null,
      shooter: t,
      type,
      bounces: 0,
    });
  }

  function fireMG(t: Tank, isHull = false) {
    if (isHull) {
      if (t.hullMgCool > 0) return;
      t.hullMgCool = 7;
    } else {
      if (t.mgCool > 0) return;
      t.mgCool = 6;
    }
    if (t === me) {
      if (veh.mg <= 0) return;
      veh.mg--;
    }
    snd('mg', t.x, t.y);

    const ang = isHull ? t.a + (Math.random() - 0.5) * 0.12 : t.t + (Math.random() - 0.5) * 0.06;
    const el = isHull ? 0.01 : t.el + (Math.random() - 0.5) * 0.015;
    const dist = (isHull ? 19 : 14) * 1.35;
    const sideOff = (isHull ? 5 : 2.5) * 1.35;
    const mx = t.x + Math.cos(ang) * dist - Math.sin(ang) * sideOff;
    const my = t.y + Math.sin(ang) * dist + Math.cos(ang) * sideOff;
    const mIdx = getModelIdx(t);
    const mzLocal = isHull ? 15 : T[mIdx].gunHeight ?? 23;
    const mzAbs = ground(mx, my) + mzLocal;

    flashes.push({ x: mx, y: my, z: mzLocal, r: 7, life: 3, maxLife: 3, color: '#b8ff7a' });
    const spd = 16;
    tracers.push({
      x: mx,
      y: my,
      z: mzAbs,
      px: mx,
      py: my,
      pz: mzAbs,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      vz: Math.tan(el) * spd,
      mine: t.isAlly,
      life: 58,
      isHull,
      bounces: 0,
      shooter: t,
    });
  }

  function fireM2(t: Tank) {
    if ((t.m2Cool || 0) > 0) return;
    t.m2Cool = 9;
    t.m2Rec = 1;
    if (t === me) {
      if (veh.mg <= 0) {
        if (msg.l < 25) msg = { t: L('Sin munición M2 .50 cal', 'Out of M2 .50 cal ammo'), c: '#ff6a4a', l: 60 };
        return;
      }
      veh.mg--;
    }
    snd('hmg', t.x, t.y);

    const yawBase = t.m2Yaw ?? t.t;
    const elBase = t.m2El ?? 0;
    const ang = yawBase + (Math.random() - 0.5) * 0.032;
    const el = elBase + (Math.random() - 0.5) * 0.012;
    const px = t.x + (-0.15 * Math.cos(t.t) - 0.36 * Math.sin(t.t)) * SC;
    const py = t.y + (-0.15 * Math.sin(t.t) + 0.36 * Math.cos(t.t)) * SC;
    const mx = px + Math.cos(ang) * 11;
    const my = py + Math.sin(ang) * 11;
    const mzLocal = 25.0 + 9 * Math.tan(el);
    const mzAbs = ground(mx, my) + mzLocal;

    flashes.push({ x: mx, y: my, z: mzLocal, r: 10, life: 4, maxLife: 4, color: '#ffd36b' });
    const spd = 23;
    tracers.push({
      x: mx,
      y: my,
      z: mzAbs,
      px: mx,
      py: my,
      pz: mzAbs,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      vz: Math.tan(el) * spd,
      mine: t.isAlly,
      life: 72,
      cal50: true,
      bounces: 0,
      shooter: t,
    });
  }

  function explodeHE(x: number, y: number, z: number, isMe: boolean, shooter: Tank | null = null) {
    const house = houseAt(x, y, 16);
    if (house && --house.hp <= 0) {
      msg = { t: L('¡Casa destruida!', 'Building destroyed!'), c: '#ffd166', l: 80 };
      for (let i = 0; i < 40; i++) {
        sparks.push({
          x: house[0] + Math.random() * house[2],
          y: house[1] + Math.random() * house[3],
          z: Math.random() * 30 + 4,
          vx: (Math.random() - 0.5) * 3,
          vy: (Math.random() - 0.5) * 3,
          vz: Math.random() * 2,
          life: 50,
          smoke: true,
        });
      }
    }
    snd('he_boom', x, y);
    infantry.forEach((s) => {
      if (Math.hypot(s.x - x, s.y - y) < (s.down ? 35 : 55)) s.dead = true;
    });
    alarm(x, y, true);
    alarm(x, y, false);
    flashes.push({ x, y, z: Math.max(z, 6), r: 34, life: 16, maxLife: 16, color: '#ff6a00' });
    for (let i = 0; i < 24; i++) {
      sparks.push({
        x,
        y,
        z: Math.max(z, 5),
        vx: (Math.random() - 0.5) * 7,
        vy: (Math.random() - 0.5) * 7,
        vz: Math.random() * 5 + 1.5,
        life: 25 + Math.random() * 12,
        smoke: i % 2 === 0,
      });
    }
    for (const t of [me, ...allies, ...foes]) {
      if (!t || t.dead || t.hp <= 0) continue;
      const d = Math.hypot(t.x - x, t.y - y);
      if (d < 125) {
        alertTankToAttacker(t, shooter, 560);
      }
      if (d < 68) {
        const intensity = Math.round(125 * (1 - d / 68));
        t.stun = Math.max(t.stun || 0, t === me ? intensity : Math.min(48, intensity));
        const wasOpen = t === me && hatchOpen;
        if (t === me) {
          snd('ring', 0, 0);
          veh.optics = Math.max(18, veh.optics - 18);
          if (d < 44) veh.tracks = Math.max(15, veh.tracks - 22);
          if (wasOpen) t.hp--;
          if (t.hp > 0) pendingCheckTimer = 90;
        }
        if (t.at && d < 48) t.hp = 0;
        if (d < 40) t.riders = 0;
        if (d < 24) {
          t.hp--;
          if (isMe) msg = { t: L('¡Impacto directo HE!', 'Direct HE hit!'), c: '#ff8c42', l: 85 };
        } else if (isMe && t !== me) {
          msg = { t: L('¡Onda HE aturde enemigo!', 'HE blast stuns enemy!'), c: '#ffd166', l: 75 };
        }
        if (t === me && t.hp <= 0) {
          const outcome = evaluateFatalHitOutcome({
            face: 0,
            pen: 82,
            effArm: 60,
            isHE: true,
            heDirect: d < 24,
            hatchOpen: wasOpen,
          });
          me.exploded = outcome === 'explode';
          if (wasOpen) me.diedHatchOpen = true;
        } else if (t === me && wasOpen) {
          hatchOpen = false;
          emitSnapshot();
        }
      }
    }
  }

  function impact(s: Shot, t: Tank): boolean {
    const localZ = Math.max(4, s.z - ground(s.x, s.y));
    const attacker = s.shooter ?? (s.me ? me : null);
    alertTankToAttacker(t, attacker, 560);
    if (t === me) {
      crew('hit');
      pendingCheckTimer = 85;
    }
    if (s.type === 'HE') {
      explodeHE(s.x, s.y, localZ, s.me, attacker);
      return false;
    }

    if (t.at) {
      for (let i = 0; i < 10; i++) {
        sparks.push({
          x: s.x,
          y: s.y,
          z: localZ,
          vx: (Math.random() - 0.5) * 4,
          vy: (Math.random() - 0.5) * 4,
          vz: Math.random() * 3 + 1,
          life: 16,
          smoke: false,
        });
      }
      snd('bounce', t.x, t.y);
      if (s.me) msg = { t: L('Antitanque: solo cae con HE', 'AT gun: use HE shells'), c: '#ffe27a', l: 80 };
      return false;
    }

    const ti = getModelIdx(t) as 0 | 1 | 2 | 3;
    const shooterIdx = s.shooter ? getModelIdx(s.shooter) : t.isAlly ? (getFaction(side) === 0 ? 1 : 0) : side || 0;
    const k = T[shooterIdx];
    const dir = Math.atan2(s.vy, s.vx);
    const rel = Math.abs(Math.atan2(Math.sin(dir - t.a), Math.cos(dir - t.a)));
    let face: 0 | 1 | 2;
    let th: number;
    let normalAngle: number;
    if (rel > 2.356) {
      face = 0;
      th = Math.PI - rel;
      normalAngle = t.a;
    } else if (rel < 0.785) {
      face = 2;
      th = rel;
      normalAngle = t.a + Math.PI;
    } else {
      face = 1;
      th = Math.abs(rel - 1.571);
      const sideSign = Math.sin(dir - t.a) > 0 ? -1 : 1;
      normalAngle = t.a + sideSign * (Math.PI / 2);
    }

    const exposedPenalty = t === me && hatchOpen ? 0.45 : 1;
    const pen = (s.pen || k.pen) * (1 - s.run / 4500) * (0.9 + Math.random() * 0.2);
    const eff = (ARM[ti][face] * exposedPenalty) / Math.max(Math.cos(th), 0.1);

    let out: 'bounce' | 'pen' | 'ric' = eff > pen ? 'bounce' : 'pen';
    if (!(t === me && hatchOpen) && th > 0.82 && Math.random() < (th - 0.82) / 0.45) out = 'ric';

    flashes.push({
      x: s.x,
      y: s.y,
      z: localZ,
      r: out === 'pen' ? 18 : 11,
      life: out === 'pen' ? 12 : 7,
      maxLife: out === 'pen' ? 12 : 7,
      color: out === 'pen' ? '#ff551a' : '#7fd4ff',
    });

    if (s.me || t === me) {
      let text = {
        pen: t === me ? L('¡Te penetraron!', 'We are penetrated!') : L('¡Penetró!', 'Penetration!'),
        bounce: t === me ? L('Impacto sin penetrar', 'Hit — no penetration') : L('Sin penetrar', 'No penetration'),
        ric: L('¡Ricochet!', 'Ricochet!'),
      }[out];
      if (t === me && hatchOpen && out === 'pen') text = L('¡Comandante herido! (Escotilla abierta)', 'Commander hit! (Hatch open)');
      msg = {
        t: text,
        c: out === 'pen' ? '#ff6a4a' : out === 'ric' ? '#7fd4ff' : '#ffe27a',
        l: 90,
      };
    }

    snd(out, t.x, t.y);
    const impactStun =
      t === me
        ? out === 'pen'
          ? 110
          : out === 'bounce'
            ? 80
            : 50
        : out === 'pen'
          ? 70
          : out === 'bounce'
            ? 28
            : 20;
    t.stun = Math.max(t.stun || 0, impactStun);

    const wasHatchOpen = t === me && hatchOpen;
    if (t === me) snd('ring', 0, 0);

    if (out === 'pen') {
      t.hp--;
      t.riders = 0;
      if (t === me) {
        const parts: ('tracks' | 'engine' | 'gun' | 'optics')[] = ['tracks', 'optics', 'engine', 'gun'];
        const part = parts[Math.floor(Math.random() * parts.length)];
        const dmgRoll = part === 'tracks' || part === 'optics' ? 42 + Math.floor(Math.random() * 24) : 34;
        veh[part] = Math.max(12, veh[part] - dmgRoll);
        if (part === 'optics') {
          veh.optics = Math.min(veh.optics, 36);
          msg = { t: L('¡Visores de cúpula destrozados! Regresa a la base', 'Cupola optics shattered! Return to base'), c: '#f87171', l: 120 };
        } else if (part === 'tracks' && veh.tracks < 25) {
          msg = { t: L('¡Oruga partida (irreparable)! Vuelve a la base', 'Track snapped (critical)! Return to base'), c: '#f87171', l: 120 };
        }
      }
      for (let i = 0; i < 16; i++) {
        sparks.push({
          x: s.x,
          y: s.y,
          z: localZ,
          vx: (Math.random() - 0.5) * 5,
          vy: (Math.random() - 0.5) * 5,
          vz: Math.random() * 4 + 1,
          life: 22,
          smoke: i % 3 === 0,
        });
      }
      if (t === me && t.hp <= 0) {
        const outcome = evaluateFatalHitOutcome({
          face,
          pen,
          effArm: eff,
          isHE: false,
          heDirect: false,
          hatchOpen: wasHatchOpen,
        });
        me.exploded = outcome === 'explode';
        if (wasHatchOpen) me.diedHatchOpen = true;
      } else if (t === me && wasHatchOpen) {
        hatchOpen = false;
        emitSnapshot();
      }
      return false;
    }
    if (t === me) {
      if (localZ > 18) {
        veh.optics = Math.max(42, veh.optics - 18);
      } else if (face === 1) {
        veh.tracks = Math.max(28, veh.tracks - 16);
      }
    }
    if (t === me && wasHatchOpen) {
      hatchOpen = false;
      emitSnapshot();
    }

    for (let i = 0; i < 12; i++) {
      sparks.push({
        x: s.x,
        y: s.y,
        z: localZ,
        vx: (Math.random() - 0.5) * 4.5,
        vy: (Math.random() - 0.5) * 4.5,
        vz: Math.random() * 3.5 + 1,
        life: 18,
        smoke: false,
      });
    }
    if (out === 'bounce') return false;

    const nx = Math.cos(normalAngle);
    const ny = Math.sin(normalAngle);
    const dot = s.vx * nx + s.vy * ny;
    const rx = s.vx - 2 * dot * nx;
    const ry = s.vy - 2 * dot * ny;
    const reflAngle = Math.atan2(ry, rx) + (Math.random() - 0.5) * 0.45;
    const sp = Math.hypot(s.vx, s.vy) * 0.78;

    s.vx = Math.cos(reflAngle) * sp;
    s.vy = Math.sin(reflAngle) * sp;
    s.vz = Math.abs(s.vz) * 0.5 + 1.4 + Math.random() * 1.8;
    s.skip = t;
    s.mine = !s.mine;
    s.bounces = (s.bounces || 0) + 1;
    s.run += 300;
    return true;
  }

  function destroy(t: Tank) {
    if (t.dead) return;
    t.dead = true;
    const ti = getModelIdx(t);
    const uniform = isSovietVehicle(ti) ? '#706745' : getFaction(ti) === 1 ? '#24272c' : '#7b6d47';
    const hatchExits = computeBailoutHatchExits(ti, t.x, t.y, t.a, t.t);
    const crewMembers: WreckCrew[] = t.at
      ? []
      : hatchExits.map((ex) => ({
          a: ex.runAngle,
          x: ex.vaultX,
          y: ex.vaultY,
          wait: ex.wait,
          run: 0,
          uniform,
          hatchKey: ex.hatchKey,
          exitX: ex.exitX,
          exitY: ex.exitY,
          exitZ: ex.exitZ,
          vaultX: ex.vaultX,
          vaultY: ex.vaultY,
        }));

    if (t !== me) {
      crew(t.isAlly ? 'lost' : 'kill', true);
      if (!t.isAlly) {
        playerKillsThisBattle++;
        const meEntry = platoonRoster.find((m) => m.isPlayer);
        if (meEntry) meEntry.kills++;
      } else {
        const gInfo = (t.groupId ?? -1) >= 0 ? allyGroups[t.groupId as number] : null;
        const cell = worldToCell(t.x, t.y);
        if (t.platoonId) {
          const mate = platoonRoster.find((m) => m.id === t.platoonId);
          if (mate && mate.alive) {
            mate.alive = false;
            const curMapObj = OPERATION_MAPS[mapId];
            mate.fallenMap = curMapObj ? L(curMapObj.name, MAP_TEXT_EN[curMapObj.id].name) : L('El Frente', 'The Front');
            const griefList = getLang() === 'en' ? CREW_LOSS_GRIEF_EN : CREW_LOSS_GRIEF;
            const tpl = griefList[Math.floor(Math.random() * griefList.length)];
            const griefLine = tpl.replace('{callsign}', mate.callsign).replace('{name}', mate.commanderName);
            msg = { t: griefLine, c: '#fca5a5', l: 175 };
            pushIntercom(
              'loss',
              L(`¡Compañero caído: ${mate.callsign}!`, `Wingman lost: ${mate.callsign}!`),
              L(
                `${mate.commanderName} no logró salir en ${GRID_NAMES[cell.col]} ${cell.row + 1}`,
                `${mate.commanderName} did not get out at ${GRID_NAMES[cell.col]} ${cell.row + 1}`
              ),
              undefined,
              'crit'
            );
            emitSnapshot();
          }
        } else {
          pushIntercom(
            'loss',
            L('Tanque aliado perdido', 'Friendly tank lost'),
            L(
              `${gInfo ? `${gInfo.code} ${gInfo.name}` : 'Escolta'} caído en ${GRID_NAMES[cell.col]} ${cell.row + 1}`,
              `${gInfo ? `${gInfo.code} ${gInfo.name}` : 'Escort'} lost at ${GRID_NAMES[cell.col]} ${cell.row + 1}`
            ),
            undefined,
            'crit'
          );
        }
      }
      wrecks.push({ t, age: 0, crew: crewMembers });
      return;
    }
    binocularView = false;
    zoomView = false;
    battleMapVisible = false;
    fieldRepairing = false;
    baseRepairPhase = 'none';
    baseRepairCam = null;
    if (isPointerLocked()) releasePointerLock();
    if (me.exploded || me.diedHatchOpen || hatchOpen) {
      if (me.exploded) {
        wrecks.push({ t: { ...me, dead: true, allHatchesOpen: 1 }, age: 0, crew: [] });
        deathAnim = { type: 'blackout', age: 0, maxAge: 170, exploded: true, canRespawn: false };
        flashes.push({ x: me.x, y: me.y, z: 24, r: 74, life: 32, maxLife: 32, color: '#ff661a' });
        snd('he_boom', me.x, me.y);
        for (let i = 0; i < 42; i++) {
          sparks.push({
            x: me.x,
            y: me.y,
            z: 20 + Math.random() * 14,
            vx: (Math.random() - 0.5) * 9,
            vy: (Math.random() - 0.5) * 9,
            vz: Math.random() * 7 + 2,
            life: 36 + Math.random() * 14,
            smoke: i % 3 === 0,
          });
        }
      } else {
        wrecks.push({ t: { ...me, dead: true, allHatchesOpen: 1 }, age: 0, crew: crewMembers.slice(1) });
        me.diedHatchOpen = true;
        deathAnim = { type: 'blackout', age: 0, maxAge: 165, exploded: false, canRespawn: false };
        snd('pen', me.x, me.y);
      }
      over = true;
    } else {
      const wreckTank: Tank = { ...me, dead: true, allHatchesOpen: 1, hatch: 1 };
      wrecks.push({ t: wreckTank, age: 0, crew: crewMembers });
      hatchOpen = true;
      me.hatch = 1;
      me.allHatchesOpen = 1;
      const camAng = me.a + 2.35;
      const camDist = 168;
      const camX = me.x + Math.cos(camAng) * camDist;
      const camY = me.y + Math.sin(camAng) * camDist;
      const camA = Math.atan2(me.y - camY, me.x - camX);
      deathAnim = {
        type: 'bailout',
        age: 0,
        maxAge: 280,
        exploded: false,
        canRespawn: true,
        tankX: me.x,
        tankY: me.y,
        tankA: me.a,
        tankT: me.t,
        runA: camAng,
        camX,
        camY,
        camZ: 58,
        camA,
        camP: -0.18,
      };
      snd('reload2', me.x, me.y);
      for (let i = 0; i < 20; i++) {
        sparks.push({
          x: me.x,
          y: me.y,
          z: 24 + Math.random() * 8,
          vx: (Math.random() - 0.5) * 4.2,
          vy: (Math.random() - 0.5) * 4.2,
          vz: Math.random() * 3.8 + 1,
          life: 28,
          smoke: i % 2 === 0,
        });
      }
    }
    emitSnapshot();
  }

  function finishBaseRepair() {
    if (baseRepairPhase !== 'exiting' && baseRepairPhase !== 'repairing') return;
    baseRepairPhase = 'reboarding';
    baseRepairTick = 0;
    msg = { t: L('Tripulación cerrando herramientas y subiendo al carro…', 'Crew stowing tools and boarding the tank…'), c: '#7ae582', l: 65 };
    emitSnapshot();
  }

  function bailOut() {
    if (
      !me ||
      me.dead ||
      camp ||
      over ||
      !menuHidden ||
      baseRepairPhase === 'exiting' ||
      baseRepairPhase === 'repairing' ||
      baseRepairPhase === 'reboarding'
    ) {
      return;
    }
    sound.init();
    me.exploded = false;
    me.diedHatchOpen = false;
    hatchOpen = false;
    me.hp = 0;
    msg = { t: L('🚪 ¡ABANDONAD EL CARRO! Tripulación escapando viva hacia el spawn…', '🚪 BAIL OUT! Crew escaping alive toward friendly base…'), c: '#fde68a', l: 165 };
    destroy(me);
  }

  function respawnPlayerAtBase() {
    if (side === null || over) return;
    const allySide = getFaction(side) === 0;
    const cp = camps[allySide ? 0 : 1];
    const spawnA = allySide ? -Math.PI / 4 : Math.PI * 0.75;
    let sx = cp.x + Math.cos(spawnA) * 28;
    let sy = cp.y + Math.sin(spawnA) * 28;
    for (let k = 0; k < 8 && (blocked(sx, sy, 22) || allies.some((a) => !a.dead && Math.hypot(a.x - sx, a.y - sy) < 42)); k++) {
      sx += Math.cos(spawnA) * 30;
      sy += Math.sin(spawnA) * 30;
    }
    const spec = T[side];
    veh = freshVehicle();
    me = createTank(sx, sy, spawnA, spec.c, spec.hp, true);
    me.modelIdx = side;
    me.cool = 0;
    me.speed = 0;
    me.diedHatchOpen = false;
    me.exploded = false;
    me.allHatchesOpen = 0;
    deathAnim = null;
    aim = me.t = me.a;
    prevAim = aim;
    prevHullA = me.a;
    elAim = me.el = 0;
    hatchOpen = false;
    zoomView = false;
    binocularView = false;
    freeCam = false;
    rightLook = false;
    lookP = 0;
    drive = 0;
    turnRem = 0;
    driverGoal = null;
    driverRoute = null;
    baseRepairPhase = 'none';
    baseRepairCam = null;
    baseRepairDoneCooldown = 220;
    snd('reload2', me.x, me.y);
    msg = { t: L('🔄 Tripulación a salvo · Nuevo carro operativo en la base', '🔄 Crew safe · Replacement tank operational at base'), c: '#7ae582', l: 170 };
    emitSnapshot(true);
  }

  function stepDeathAnim() {
    if (!deathAnim) return;
    deathAnim.age++;
    if (deathAnim.type === 'bailout') {
      me.hatch = 1;
      const orbitAng = (deathAnim.runA ?? me.a + 2.35) + Math.min(0.45, deathAnim.age * 0.0022);
      const camDist = 166 + Math.min(34, deathAnim.age * 0.18);
      const tx = deathAnim.tankX ?? me.x;
      const ty = deathAnim.tankY ?? me.y;
      const camX = tx + Math.cos(orbitAng) * camDist;
      const camY = ty + Math.sin(orbitAng) * camDist;
      deathAnim.camX = camX;
      deathAnim.camY = camY;
      deathAnim.camZ = 56 + Math.min(18, deathAnim.age * 0.08);
      deathAnim.camA = Math.atan2(ty - camY, tx - camX);
      deathAnim.camP = -0.18;
    }
  }

  function animate() {
    for (const w of wrecks) {
      w.age++;
      for (const c of w.crew) {
        if (w.age < c.wait) continue;
        c.run++;
        if (c.run < 44 || c.run > 290) continue;
        const x = c.x + Math.cos(c.a) * 0.95;
        const y = c.y + Math.sin(c.a) * 0.95;
        if (blocked(x, y, 5)) c.a += 1.25;
        else {
          c.x = x;
          c.y = y;
        }
      }
    }
    if (deathAnim) {
      stepDeathAnim();
      if (over) {
        sparks = sparks.filter((p) => {
          p.x += p.vx;
          p.y += p.vy;
          p.z += p.vz;
          if (!p.smoke) p.vz -= 0.35;
          return --p.life > 0 && p.z > 0;
        });
        flashes = flashes.filter((f) => --f.life > 0);
      }
    }
  }

  function step() {
    if (me.rec) me.rec = me.rec < 0.01 ? 0 : me.rec * 0.9;
    if (me.m2Rec) me.m2Rec = me.m2Rec < 0.01 ? 0 : me.m2Rec * 0.82;
    for (let i = 0; i < allies.length; i++) {
      const t = allies[i];
      if (t.rec) t.rec = t.rec < 0.01 ? 0 : t.rec * 0.9;
      if (t.m2Rec) t.m2Rec = t.m2Rec < 0.01 ? 0 : t.m2Rec * 0.82;
    }
    for (let i = 0; i < foes.length; i++) {
      const t = foes[i];
      if (t.rec) t.rec = t.rec < 0.01 ? 0 : t.rec * 0.9;
      if (t.m2Rec) t.m2Rec = t.m2Rec < 0.01 ? 0 : t.m2Rec * 0.82;
    }
    recoilHaze *= 0.975;
    if (camp) {
      camp.t++;
      if (camp.job && --camp.left <= 0) {
        jobs[camp.job][1]();
        camp.job = null;
        snd('reload2', me.x, me.y);
        emitSnapshot();
      }
      return;
    }
    animate();
    sound.updateAmbience(
      Boolean(!me.dead && side !== null && !camp && !over && menuHidden && !engineOff && !bivouacActive),
      engineOff || bivouacActive ? 0 : me.speed || 0,
      side,
      engineOff || bivouacActive ? 0 : drive,
      me.hatch || 0
    );
    if (over) {
      if (postBattleSummary) postBattleSummary.ceremonyTick++;
      return;
    }
    if (side === null || !menuHidden) return;
    if (msg.l > 0) msg.l--;
    if (engineOffToastCool > 0) engineOffToastCool--;
    if (baseRepairDoneCooldown > 0) baseRepairDoneCooldown--;

    // Avance del ciclo día / atardecer / noche / amanecer (14× más rápido en vivac)
    timeOfDay = (timeOfDay + (bivouacActive ? 0.0034 : 0.00024)) % 24;

    if (bivouacActive && !me.dead) {
      bivouacTick++;
      me.speed = 0;
      drive = 0;
      turnRem = 0;
      me.hatch = Math.min(1, (me.hatch || 0) + 0.04);
      const spec = T[side || 0];
      veh.fuel = Math.min(100, veh.fuel + 0.18);
      veh.ap = Math.min(spec.apMax, veh.ap + 0.05);
      veh.he = Math.min(spec.heMax, veh.he + 0.04);
      veh.mg = Math.min(3000, veh.mg + 4);
      veh.tracks = Math.min(100, veh.tracks + 0.22);
      veh.engine = Math.min(100, veh.engine + 0.22);
      veh.gun = Math.min(100, veh.gun + 0.2);
      veh.optics = Math.min(100, veh.optics + 0.24);
      if (bivouacTick % 90 === 0 && me.hp < me.maxHp) {
        me.hp = Math.min(me.maxHp, me.hp + 1);
      }
      if (bivouacTick % 180 === 0) {
        platoonRoster.forEach((m) => {
          if (m.alive) m.bond = Math.min(100, m.bond + 1);
        });
        crewRoster.forEach((c) => {
          if (c.alive) c.bond = Math.min(100, c.bond + 1);
        });
      }
      for (const a of allies) {
        if (!a.dead && !a.at && Math.hypot(a.x - me.x, a.y - me.y) < 760) {
          a.speed = 0;
          a.hatch = Math.min(1, (a.hatch || 0) + 0.04);
          if (bivouacTick % 110 === 0 && a.hp < a.maxHp) {
            a.hp = Math.min(a.maxHp, a.hp + 1);
          }
        }
      }
      const intruder = foes.some((f) => !f.dead && !f.at && Math.hypot(f.x - me.x, f.y - me.y) < 820);
      if (intruder) {
        bivouacActive = false;
        bivouacTick = 0;
        engineOff = false;
        snd('reload2', me.x, me.y);
        msg = { t: L('🚨 ¡ALARMA! Enemigos aproximándose al vivac — ¡A los puestos!', '🚨 ALARM! Enemies approaching the bivouac — Battle stations!'), c: '#f87171', l: 170 };
        emitSnapshot();
      }
    }

    if (me.dead && deathAnim?.canRespawn) {
      if (deathAnim.age >= deathAnim.maxAge) {
        respawnPlayerAtBase();
      }
    }

    const inBaseRepairActive =
      !me.dead && (baseRepairPhase === 'exiting' || baseRepairPhase === 'repairing' || baseRepairPhase === 'reboarding');

    if (inBaseRepairActive) {
      me.speed = 0;
      drive = 0;
      turnRem = 0;
      baseRepairTick++;
      const lookDx = (K.ArrowRight ? 1 : 0) - (K.ArrowLeft ? 1 : 0) + (K.d || K.D ? 1 : 0) - (K.a || K.A ? 1 : 0);
      const lookDy = (K.ArrowUp ? 1 : 0) - (K.ArrowDown ? 1 : 0);
      lookA += lookDx * 0.024;
      lookP = Math.max(-0.85, Math.min(0.65, lookP + lookDy * 0.014));

      if (baseRepairPhase === 'exiting') {
        me.allHatchesOpen = Math.min(1, (me.allHatchesOpen || 0) + 0.045);
        if (baseRepairTick >= 28) {
          baseRepairPhase = 'repairing';
          baseRepairTick = 0;
          msg = {
            t: L('🔧 Tripulación fuera reparando el tanque · Mueve el ratón para mirar', '🔧 Crew outside repairing the tank · Move mouse to look around'),
            c: '#7ae582',
            l: 110,
          };
          emitSnapshot();
        }
      } else if (baseRepairPhase === 'repairing') {
        me.allHatchesOpen = 1;
        if (baseRepairTick % 14 === 0) {
          const spec = T[side || 0];
          let changed = false;
          if (veh.tracks < 100) { veh.tracks = Math.min(100, veh.tracks + 7); changed = true; }
          if (veh.engine < 100) { veh.engine = Math.min(100, veh.engine + 7); changed = true; }
          if (veh.gun < 100) { veh.gun = Math.min(100, veh.gun + 7); changed = true; }
          if (veh.optics < 100) { veh.optics = Math.min(100, veh.optics + 8); changed = true; }
          if (veh.fuel < 100) { veh.fuel = Math.min(100, veh.fuel + 8); changed = true; }
          if (veh.ap < spec.apMax) { veh.ap = Math.min(spec.apMax, veh.ap + 3); changed = true; }
          if (veh.he < spec.heMax) { veh.he = Math.min(spec.heMax, veh.he + 2); changed = true; }
          if (veh.mg < 3000) { veh.mg = Math.min(3000, veh.mg + 220); changed = true; }
          if (me.hp < me.maxHp) { me.hp = Math.min(me.maxHp, me.hp + 1); changed = true; }
          if (changed) {
            snd('reload0', me.x, me.y);
            // Welding/repair sparks around the tank hull
            for (let k = 0; k < 6; k++) {
              sparks.push({
                x: me.x + (Math.random() - 0.5) * 28,
                y: me.y + (Math.random() - 0.5) * 28,
                z: 10 + Math.random() * 14,
                vx: (Math.random() - 0.5) * 2.4,
                vy: (Math.random() - 0.5) * 2.4,
                vz: Math.random() * 2.5 + 0.8,
                life: 14,
                smoke: false,
              });
            }
          } else {
            baseRepairPhase = 'reboarding';
            baseRepairTick = 0;
            snd('reload2', me.x, me.y);
            msg = { t: L('Reparación completa · Tripulación subiendo al carro…', 'Repair complete · Crew climbing back in…'), c: '#7ae582', l: 80 };
            emitSnapshot();
          }
        }
      } else if (baseRepairPhase === 'reboarding') {
        me.allHatchesOpen = Math.max(0, (me.allHatchesOpen || 0) - 0.055);
        if (me.allHatchesOpen <= 0.001) {
          me.allHatchesOpen = 0;
          baseRepairPhase = 'none';
          baseRepairCam = null;
          baseRepairTick = 0;
          baseRepairDoneCooldown = 260;
          lookP = 0;
          snd('reload2', me.x, me.y);
          msg = { t: L('Tripulación a bordo · Tanque reparado y listo para volver al frente', 'Crew aboard · Tank repaired and ready for the front'), c: '#7ae582', l: 120 };
          emitSnapshot();
        }
      }
    } else if (!me.dead) {
      const st = me.stun > 0 ? 0.45 : 1;
      const sBonus = getStationBonuses(activeStation);
      if (hullMgRec > 0) hullMgRec = hullMgRec < 0.02 ? 0 : hullMgRec * 0.78;
      if (me.stun > 0) me.stun--;

      if (me.cool > 0) {
        me.cool -= st * sBonus.reloadMult;
        const ratio = 1 - me.cool / (me.maxCool || 100);
        if (ratio > 0.12 && me.reloadSnd === 0) {
          me.reloadSnd = 1;
          snd('reload0', me.x, me.y);
        }
        if (ratio > 0.48 && me.reloadSnd === 1) {
          me.reloadSnd = 2;
          snd('reload1', me.x, me.y);
        }
        if (ratio > 0.88 && me.reloadSnd === 2) {
          me.reloadSnd = 3;
          snd('reload2', me.x, me.y);
          crew('ready');
        }
      }
      if (me.mgCool > 0) me.mgCool--;
      if (me.hullMgCool > 0) me.hullMgCool--;
      if ((me.m2Cool || 0) > 0) me.m2Cool!--;

      if (driverGoal && !mouseDrive) {
        let gd = Math.hypot(driverGoal.x - me.x, driverGoal.y - me.y);
        while (driverRoute && driverRoute.index < driverRoute.points.length - 1 && gd < 145) {
          driverRoute.index++;
          driverGoal = driverRoute.points[driverRoute.index];
          gd = Math.hypot(driverGoal.x - me.x, driverGoal.y - me.y);
        }
        if (gd < 95 && (!driverRoute || driverRoute.index >= driverRoute.points.length - 1)) {
          const arrived = driverRoute ? driverRoute.label : L('destino', 'destination');
          driverGoal = null;
          driverRoute = null;
          drive = 0;
          turnRem = 0;
          driverStuck = 0;
          driverAvoid = 0;
          msg = { t: L(`Conductor: posición alcanzada (${arrived})`, `Driver: arrived at (${arrived})`), c: '#a3e635', l: 105 };
          emitSnapshot();
        } else {
          let ga = Math.atan2(driverGoal.y - me.y, driverGoal.x - me.x);
          const stepBlocked = (a: number) =>
            !canTankStep(me, me.x + Math.cos(a) * 14, me.y + Math.sin(a) * 14) ||
            !canTankStep(me, me.x + Math.cos(a) * 38, me.y + Math.sin(a) * 38) ||
            !canTankStep(me, me.x + Math.cos(a) * 74, me.y + Math.sin(a) * 74);
          if (driverAvoid > 0) {
            driverAvoid--;
            if (driverAvoid > 85) {
              drive = -1;
              turnRem = driverAvoidSign * 0.65;
            } else {
              if (stepBlocked(driverAvoidAngle)) {
                const offsets = [0.45, -0.45, 0.9, -0.9, 1.35, -1.35, 1.85, -1.85];
                const clear = offsets.map((o) => me.a + o).find((a) => !stepBlocked(a));
                if (clear !== undefined) driverAvoidAngle = clear;
              }
              const diff = Math.atan2(Math.sin(driverAvoidAngle - me.a), Math.cos(driverAvoidAngle - me.a));
              turnRem = Math.max(-0.8, Math.min(0.8, diff));
              drive = Math.abs(diff) > 1.15 ? 0.25 : 1;
            }
          } else {
            if (stepBlocked(ga) || stepBlocked(me.a)) {
              const offsets = [0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.45, -1.45, 1.9, -1.9, 2.35, -2.35];
              const clear = offsets.map((o) => ga + o).find((a) => !stepBlocked(a));
              if (clear !== undefined) ga = clear;
            }
            const diff = Math.atan2(Math.sin(ga - me.a), Math.cos(ga - me.a));
            turnRem = Math.max(-0.8, Math.min(0.8, diff));
            drive = Math.abs(diff) > 1.15 ? 0.25 : 1;
          }
        }
      }

      const effectiveDirectDrive = mouseDrive || sBonus.directDriveForced;
      const turnRate = engineOff || bivouacActive ? 0 : 0.0085 * (0.4 + (0.6 * veh.tracks) / 100) * st * sBonus.hullTurnMult;
      const turn = Math.sign(turnRem) * Math.min(Math.abs(turnRem), turnRate);
      me.a += turn;
      me.t += turn;
      turnRem -= turn;
      steerVal += ((turn > 0.0005 ? 1 : turn < -0.0005 ? -1 : 0) - steerVal) * 0.25;

      if (!photoMode) {
        if (effectiveDirectDrive) {
          if (engineOff || bivouacActive) {
            drive = 0;
            turnRem = 0;
            if ((K.w || K.W || K.s || K.S) && engineOffToastCool <= 0 && !bivouacActive) {
              engineOffToastCool = 90;
              msg = { t: L('🔇 Motor apagado — pulsa O para encender el motor', '🔇 Engine off — press O to start engine'), c: '#fde68a', l: 85 };
            }
          } else {
            drive = K.w || K.W ? 1 : K.s || K.S ? -1 : 0;
            turnRem = (K.d || K.D ? 0.3 : 0) - (K.a || K.A ? 0.3 : 0);
          }
        }
        const dx = (effectiveDirectDrive ? 0 : (K.d || K.D ? 1 : 0) - (K.a || K.A ? 1 : 0)) + (K.ArrowRight ? 1 : 0) - (K.ArrowLeft ? 1 : 0);
        const dy = (effectiveDirectDrive ? 0 : (K.w || K.W ? 1 : 0) - (K.s || K.S ? 1 : 0)) + (K.ArrowUp ? 1 : 0) - (K.ArrowDown ? 1 : 0);
        if (freeCam || rightLook) {
          lookA += dx * (binocularView ? 0.011 : 0.025);
          lookP = Math.max(-1.1, Math.min(0.55, lookP + dy * (binocularView ? 0.008 : 0.014)));
        } else if (binocularView) {
          aim += dx * 0.011;
          lookP = Math.max(-1.0, Math.min(0.55, lookP + dy * 0.008));
        } else {
          aim += dx * (zoomView ? 0.004 : 0.012);
          elAim += dy * (zoomView ? 0.0018 : 0.005);
        }
      }

      elAim = Math.max(-0.17, Math.min(0.38, elAim));
      me.el += Math.max(-0.011, Math.min(0.011, elAim - me.el));

      const playerSpec = T[side || 0];
      const turretTurn = playerSpec.trav * st * sBonus.travMult;
      if (Math.abs(aim - prevAim) > 0.001 || freeCam || binocularView) {
        turretIdleFrames = 0;
      } else {
        turretIdleFrames++;
      }
      prevAim = aim;
      const hullDelta = Math.atan2(Math.sin(me.a - prevHullA), Math.cos(me.a - prevHullA));
      prevHullA = me.a;
      const stabRes = stepTurretStabilizer({
        aim,
        hullA: me.a,
        hullDelta,
        turretIdleFrames,
        crewViewingOutsideTurret: Boolean(freeCam || rightLook || binocularView),
        isMovingOrTurning: Math.abs(me.speed || 0) > 0.05 || Math.abs(turn) > 0.001,
        travRate: turretTurn,
      });
      aim = stabRes.aim;
      turretStabilized = stabRes.stabilized;

      if (playerSpec.casemate && playerSpec.maxTraverseArc) {
        const arc = playerSpec.maxTraverseArc;
        const relAim = Math.atan2(Math.sin(aim - me.a), Math.cos(aim - me.a));
        if (!effectiveDirectDrive && !driverGoal && !freeCam && !binocularView && Math.abs(relAim) > 0.14) {
          const hullStep = Math.sign(relAim) * Math.min(Math.abs(relAim) - 0.12, turnRate * 0.85);
          me.a += hullStep;
          me.t += hullStep;
        }
        const clampedTargetT = me.a + Math.max(-arc, Math.min(arc, Math.atan2(Math.sin(aim - me.a), Math.cos(aim - me.a))));
        const dt = Math.atan2(Math.sin(clampedTargetT - me.t), Math.cos(clampedTargetT - me.t));
        me.t += Math.max(-turretTurn, Math.min(turretTurn, dt));
      } else {
        const dt = Math.atan2(Math.sin(aim - me.t), Math.cos(aim - me.t));
        me.t += Math.max(-turretTurn, Math.min(turretTurn, dt));
      }

      const health = (0.35 + (0.65 * veh.engine) / 100) * (0.35 + (0.65 * veh.tracks) / 100);
      const fuelMult = veh.fuel > 0 ? 1 : 0.22;
      const top = T[side ?? 0].v * (isRoad(me.x, me.y) ? 1 : 0.72) * health * st * fuelMult * sBonus.speedMult;
      const wanted = engineOff || bivouacActive ? 0 : drive > 0 ? top : drive < 0 ? -0.32 * health * fuelMult : 0;
      me.speed = (me.speed || 0) + Math.max(-0.015, Math.min(0.0048, wanted - (me.speed || 0)));
      if (engineOff && Math.abs(me.speed) < 0.01) me.speed = 0;
      const moved = move(me, me.speed);
      if (!moved) {
        me.speed = 0;
        if (driverGoal && !mouseDrive && driverAvoid <= 0) {
          if (++driverStuck > 14) {
            driverStuck = 0;
            driverAvoid = 120;
            const ga = Math.atan2(driverGoal.y - me.y, driverGoal.x - me.x);
            const clear = [0.95, -0.95, 1.4, -1.4, 1.9, -1.9]
              .map((o) => ga + o)
              .find((a) => canTankStep(me, me.x + Math.cos(a) * 55, me.y + Math.sin(a) * 55));
            driverAvoidAngle = clear !== undefined ? clear : me.a + 1.25;
            const diff = Math.atan2(Math.sin(driverAvoidAngle - me.a), Math.cos(driverAvoidAngle - me.a));
            driverAvoidSign = diff >= 0 ? 1 : -1;
          }
        }
      } else {
        driverStuck = 0;
      }

      if (!engineOff && !bivouacActive && Math.abs(me.speed || 0) > 0.03) {
        const prevFuel = veh.fuel;
        veh.fuel = Math.max(0, veh.fuel - Math.abs(me.speed || 0) * (isRoad(me.x, me.y) ? 0.0018 : 0.0026));
        if (prevFuel > 0 && veh.fuel <= 0) {
          msg = { t: L('⛽ ¡Sin combustible! Acampa con V o regresa a tu base', '⛽ Out of fuel! Set up bivouac (V) or return to base'), c: '#f87171', l: 130 };
        }
      }

      if (fieldRepairing) {
        if (Math.abs(me.speed || 0) >= 0.08 || drive !== 0) {
          fieldRepairing = false;
          fieldRepairTicks = 0;
          msg = { t: L('Reparación de campaña cancelada por movimiento', 'Field repair cancelled by movement'), c: '#fbbf24', l: 85 };
        } else if (--fieldRepairTicks <= 0) {
          fieldRepairing = false;
          if (veh.tracks >= 25 && veh.tracks < 85) veh.tracks = 88;
          if (veh.optics >= 40 && veh.optics < 85) veh.optics = 88;
          if (veh.engine >= 30 && veh.engine < 85) veh.engine = 88;
          if (veh.gun >= 35 && veh.gun < 85) veh.gun = 88;
          snd('reload2', me.x, me.y);
          const postDmg = categorizeVehicleDamage(veh, me.hp, me.maxHp, T[side || 0]);
          msg = {
            t: postDmg.needsBaseResupply
              ? L('Reparación de campaña lista · Daño crítico restante requiere ir a base', 'Field repair done · Remaining critical damage requires base')
              : L('Reparación de campaña completada', 'Field repairs complete'),
            c: '#7ae582',
            l: 120,
          };
          emitSnapshot();
        }
      }

      const myBaseCamp = camps[getFaction(side) === 0 ? 0 : 1];
      atBaseResupply = Math.hypot(me.x - myBaseCamp.x, me.y - myBaseCamp.y) < 420 && me.hp > 0 && !me.dead;
      const spec = T[side || 0];
      const needsService =
        veh.tracks < 99 ||
        veh.engine < 99 ||
        veh.gun < 99 ||
        veh.optics < 99 ||
        veh.fuel < 98 ||
        veh.ap < spec.apMax ||
        veh.he < spec.heMax ||
        veh.mg < 2900 ||
        me.hp < me.maxHp;

      if (atBaseResupply && needsService && baseRepairDoneCooldown <= 0) {
        const stopped = Math.abs(me.speed || 0) < 0.05 && drive === 0;
        if (!stopped) {
          if (baseRepairPhase !== 'need_stop') {
            baseRepairPhase = 'need_stop';
            msg = {
              t: L('🛑 En base propia: frena por completo (6) para que salga la tripulación a reparar', '🛑 At friendly base: full stop (6) so crew can dismount to repair'),
              c: '#fde68a',
              l: 110,
            };
            emitSnapshot();
          }
        } else {
          baseRepairPhase = 'exiting';
          baseRepairTick = 0;
          const sideAng = me.a - Math.PI * 0.48;
          const camX = me.x + Math.cos(sideAng) * 66;
          const camY = me.y + Math.sin(sideAng) * 66;
          baseRepairCam = { x: camX, y: camY };
          lookA = Math.atan2(me.y - camY, me.x - camX);
          lookP = -0.06;
          zoomView = false;
          binocularView = false;
          hatchOpen = false;
          battleMapVisible = false;
          fieldRepairing = false;
          driverGoal = null;
          driverRoute = null;
          me.speed = 0;
          snd('reload2', me.x, me.y);
          msg = { t: L('🔧 Freno aplicado · Tripulación abriendo escotillas y saliendo a reparar…', '🔧 Brakes set · Crew opening hatches and dismounting to repair…'), c: '#7ae582', l: 110 };
          emitSnapshot();
        }
      } else if (!atBaseResupply && baseRepairPhase === 'need_stop') {
        baseRepairPhase = 'none';
      }

      me.hatch = Math.max(0, Math.min(1, (me.hatch || 0) + (hatchOpen ? 0.04 : -0.045)));
      if (!freeCam && !rightLook && !binocularView && lookP !== 0) {
        lookP *= 0.85;
        if (Math.abs(lookP) < 0.002) lookP = 0;
      }
      if (binocularView && !canUseBinoculars(hatchOpen, me.hatch || 0, Boolean(me.dead), zoomView, Boolean(camp))) {
        binocularView = false;
      }
      if (side === 2) {
        const wantM2Yaw = resolveActiveViewYaw({ freeCam, rightLook, aim, lookA });
        const wantM2El = freeCam || rightLook || binocularView
          ? Math.max(-0.22, Math.min(0.45, lookP))
          : Math.max(-0.18, Math.min(0.38, elAim));
        const curM2Yaw = me.m2Yaw ?? me.t;
        const m2Diff = Math.atan2(Math.sin(wantM2Yaw - curM2Yaw), Math.cos(wantM2Yaw - curM2Yaw));
        me.m2Yaw = curM2Yaw + Math.max(-0.095, Math.min(0.095, m2Diff));
        const curM2El = me.m2El ?? 0;
        me.m2El = curM2El + Math.max(-0.06, Math.min(0.06, wantM2El - curM2El));
      }

      spotting();
      if (sBonus.autoMapIntel) {
        for (const f of foes) {
          if (!f.dead && Math.hypot(f.x - me.x, f.y - me.y) < 1280) {
            f.spot = Math.max(f.spot || 0, 90);
          }
        }
      }
      if (!photoMode) {
        if (sBonus.hullMgManual && (K.f || K.F || K.g || K.G)) {
          fireMG(me, true);
          hullMgRec = 1;
        } else {
          if (K[' '] || K.f || K.F) fire(me);
          if (K.g || K.G) {
            if (side === 2) fireM2(me);
            else fireMG(me, false);
          }
        }
      }

      if (side !== 2) {
        const frontFoe = foes.find((f) => {
          const d = Math.hypot(f.x - me.x, f.y - me.y);
          const angDiff = Math.abs(
            Math.atan2(
              Math.sin(Math.atan2(f.y - me.y, f.x - me.x) - me.a),
              Math.cos(Math.atan2(f.y - me.y, f.x - me.x) - me.a)
            )
          );
          return d < 460 && angDiff < 0.38;
        });
        if (frontFoe || (!photoMode && (K.g || K.G))) {
          fireMG(me, true);
          if (activeStation === 'radio') hullMgRec = 1;
        }
      }
    }

    if (binocularTarget && binocularTarget.timer > 0) {
      binocularTarget.timer--;
      if (binocularTarget.timer <= 0) binocularTarget = null;
    }
    const speakerToRole = (speaker: string): CrewRole => {
      if (speaker === 'Artillero') return 'gunner';
      if (speaker === 'Cargador') return 'loader';
      if (speaker === 'Conductor') return 'driver';
      return 'commander';
    };
    const speakerLocalized = (speaker: string): string => {
      if (speaker === 'Artillero') return L('Artillero', 'Gunner');
      if (speaker === 'Cargador') return L('Cargador', 'Loader');
      if (speaker === 'Conductor') return L('Conductor', 'Driver');
      return L('Comandante', 'Commander');
    };

    if (pendingCheckTimer > 0) {
      pendingCheckTimer--;
      if (pendingCheckTimer === 0 && msg.l < 35 && !me.dead) {
        const line = CREW_CHECK_BANTER[banterIndex % CREW_CHECK_BANTER.length];
        banterIndex++;
        const voiceTxt = getFaction(side) === 0 ? line.en : line.de;
        sound.say(voiceTxt, side, speakerToRole(line.speaker));
        msg = { t: `${speakerLocalized(line.speaker)}: «${L(line.es, line.en)}»`, c: '#d9f99d', l: 115 };
      }
    }
    if (--banterTimer <= 0) {
      banterTimer = 580 + Math.floor(Math.random() * 340);
      if (msg.l <= 0 && !me.dead) {
        const line = CREW_IDLE_BANTER[banterIndex % CREW_IDLE_BANTER.length];
        banterIndex++;
        const voiceTxt = getFaction(side) === 0 ? line.en : line.de;
        sound.say(voiceTxt, side, speakerToRole(line.speaker));
        msg = { t: `${speakerLocalized(line.speaker)}: «${L(line.es, line.en)}»`, c: '#e2e8f0', l: 120 };
      }
    }
    if (++radioOrderTimer >= 2200) {
      radioOrderTimer = 0;
      issueRadioOrder(true);
    }

    if (++intercomCheckTimer >= 210) {
      intercomCheckTimer = 0;
      for (const br of bridges) {
        if (br.destroyed) continue;
        const aCount = [me, ...allies].filter((t) => t && t.hp > 0 && Math.hypot(t.x - br.x, t.y - br.y) < 340).length;
        const fCount = foes.filter((f) => f.hp > 0 && Math.hypot(f.x - br.x, f.y - br.y) < 340).length;
        if (fCount > aCount) {
          pushIntercom(
            'help',
            L(`${br.name} bajo presión`, `${br.name} under pressure`),
            L(`${fCount} blindados hostiles frente a ${aCount || 'guarnición'}`, `${fCount} hostile armor vs ${aCount || 'garrison'}`),
            br.id,
            'warn'
          );
        }
      }
    }

    const activeAllies = allies.filter((a) => a.hp > 0);
    const allUnits = [...foes, ...activeAllies];
    for (let uIdx = 0; uIdx < allUnits.length; uIdx++) {
      const f = allUnits[uIdx];
      if (f.cool > 0) {
        f.cool--;
        if (!f.at) {
          const aiRatio = 1 - f.cool / (f.maxCool || 100);
          const nearAudio = Math.hypot(f.x - me.x, f.y - me.y) < 420;
          if (aiRatio > 0.12 && f.reloadSnd === 0) {
            f.reloadSnd = 1;
            if (nearAudio) snd('reload0', f.x, f.y);
          } else if (aiRatio > 0.48 && f.reloadSnd === 1) {
            f.reloadSnd = 2;
            if (nearAudio) snd('reload1', f.x, f.y);
          } else if (aiRatio > 0.88 && f.reloadSnd === 2) {
            f.reloadSnd = 3;
            if (nearAudio) snd('reload2', f.x, f.y);
          }
        }
      }
      if (f.mgCool > 0) f.mgCool--;
      if (f.hullMgCool > 0) f.hullMgCool--;
      if ((f.m2Cool || 0) > 0) f.m2Cool!--;
      if ((f.priorityUntil || 0) > 0) f.priorityUntil!--;
      else f.priorityFoe = null;
      if ((f.ambushHold || 0) > 0) f.ambushHold!--;

      f.concealed = computeConcealment(f.x, f.y);
      {
        let nd = 9999;
        for (const e of f.isAlly ? foes : [me, ...activeAllies]) {
          if (e.hp > 0) nd = Math.min(nd, Math.hypot(e.x - f.x, e.y - f.y));
        }
        const duckForStealth = (f.concealed || 0) > 0.22 && nd < 1650;
        const safeOutOfCombat = nd > 1320 && !duckForStealth && !f.stun && !f.at && (f.rec || 0) < 0.08;
        const closeCombatDanger = nd < 1220 || f.stun > 0 || (f.rec || 0) >= 0.08;
        const deltaH = safeOutOfCombat ? 0.015 : closeCombatDanger ? -0.065 : -0.02;
        f.hatch = Math.max(0, Math.min(1, (f.hatch || 0) + deltaH));
      }
      if (f.stun > 0) {
        f.stun--;
        continue;
      }

      const enemyDetectionDist = (target: Tank): number => {
        const conceal = target.concealed ?? computeConcealment(target.x, target.y);
        const firing = (target.rec || 0) > 0.35;
        if (firing) return 2650;
        const moving = Math.abs(target.speed || 0) >= 0.08;
        const mult = 1 - Math.min(0.46, conceal * 0.72) * (moving ? 0.35 : 1);
        return 1900 * mult;
      };

      const enemiesList = f.isAlly
        ? foes.filter((e) => (e.spot || 0) > 0 || (Math.hypot(e.x - f.x, e.y - f.y) < enemyDetectionDist(e) && sees(f, e)))
        : [me, ...activeAllies].filter(
            (t) => t.hp > 0 && (f.at || (Math.hypot(t.x - f.x, t.y - f.y) < enemyDetectionDist(t) && sees(f, t)))
          );
      const priorityTarget =
        f.priorityFoe && f.priorityFoe.hp > 0 && !f.priorityFoe.dead && (f.priorityUntil || 0) > 0
          ? f.priorityFoe
          : null;
      const goal =
        priorityTarget ||
        enemiesList.sort((p, q) => Math.hypot(p.x - f.x, p.y - f.y) - Math.hypot(q.x - f.x, q.y - f.y))[0] || {
          x: f.x + Math.cos(f.a) * 9999,
          y: f.y + Math.sin(f.a) * 9999,
        };
      const hasCombatTarget = Boolean(priorityTarget || enemiesList.length);
      const isRetaliating = Boolean(priorityTarget && goal === priorityTarget);

      const dist = Math.hypot(goal.x - f.x, goal.y - f.y);
      const brg = Math.atan2(goal.y - f.y, goal.x - f.x);

      let targetX = goal.x;
      let targetY = goal.y;
      const grp = f.isAlly && (f.groupId ?? -1) >= 0 ? allyGroups[f.groupId as number] : null;
      const follow = f.isAlly && me.hp > 0 && localEscortTanks.has(f);
      const squadmates = f.isAlly ? activeAllies : foes;
      const divBridge = bridges.find((b) => b.id === GROUP_DEFS[(f.groupId ?? 1) % GROUP_DEFS.length].defaultBridge) || bridges[1];
      const radioAnchor = cellToWorld(radioOrder.targetCol, radioOrder.targetRow);
      const anchor = f.isAlly
        ? grp && grp.goal
          ? grp.goal
          : radioAnchor
        : f.goalZone || { x: divBridge.x, y: divBridge.y };
      const foeApproachCamp = camps[getFaction(side) === 0 ? 0 : 1];
      const allyApproachCamp = camps[getFaction(side) === 0 ? 1 : 0];
      const threatRefX = hasCombatTarget ? goal.x : f.isAlly ? allyApproachCamp.x : foeApproachCamp.x;
      const threatRefY = hasCombatTarget ? goal.y : f.isAlly ? allyApproachCamp.y : foeApproachCamp.y;

      const underPressure = isRetaliating && (f.priorityUntil || 0) > 515 && f.cool > 90;
      if (!f.at && !follow && (!f.ambushSpot || (f.ambushHold || 0) <= 0 || underPressure || (hasCombatTarget && dist < 290))) {
        const spotAnchorX = hasCombatTarget && dist < 1100 ? (f.x + anchor.x) * 0.5 : anchor.x;
        const spotAnchorY = hasCombatTarget && dist < 1100 ? (f.y + anchor.y) * 0.5 : anchor.y;
        const found = findStrategicCoverSpot({
          unit: f,
          anchorX: spotAnchorX,
          anchorY: spotAnchorY,
          threatX: threatRefX,
          threatY: threatRefY,
          walls,
          squadmates,
          bridges,
          seed: uIdx + level * 13,
        });
        if (found) {
          f.ambushSpot = { x: found.x, y: found.y };
          f.ambushHold = 360 + (uIdx % 5) * 65;
        } else {
          f.ambushHold = 160;
        }
      }

      let movingToObjective = false;
      let holdingAmbush = false;
      if (follow && f.slot) {
        const [back, lat] = f.slot;
        targetX = me.x - Math.cos(me.a) * back - Math.sin(me.a) * lat;
        targetY = me.y - Math.sin(me.a) * back + Math.cos(me.a) * lat;
      } else if (!f.at && f.ambushSpot) {
        const coverDist = Math.hypot(f.ambushSpot.x - f.x, f.ambushSpot.y - f.y);
        const canHoldCover =
          coverDist < 85 && (!hasCombatTarget || (dist > 310 && dist < 1950 && sees(f, goal)));
        if (canHoldCover) {
          holdingAmbush = true;
          targetX = threatRefX;
          targetY = threatRefY;
        } else if (!hasCombatTarget || dist > 950 || underPressure || coverDist < 420) {
          targetX = f.ambushSpot.x;
          targetY = f.ambushSpot.y;
          movingToObjective = true;
        }
      } else if (f.isAlly && grp && grp.goal && (!hasCombatTarget || dist > 1150)) {
        const [ox, oy] = f.groupOff || [0, 0];
        targetX = grp.goal.x + ox;
        targetY = grp.goal.y + oy;
        movingToObjective = true;
      } else if (!f.isAlly && (!hasCombatTarget || (dist > 1150 && !isRetaliating))) {
        const [ox, oy] = f.groupOff || [0, 90];
        targetX = anchor.x + ox;
        targetY = anchor.y + oy;
        movingToObjective = true;
      }

      // Si el destino queda en la orilla opuesta del río, dirigir hacia el puente intacto más cercano
      const fRiverSide = Math.sign(riverSignedOffset(f.x, f.y));
      const tRiverSide = Math.sign(riverSignedOffset(targetX, targetY));
      if (!follow && fRiverSide !== 0 && tRiverSide !== 0 && fRiverSide !== tRiverSide) {
        const intactBridges = bridges.filter((b) => !b.destroyed);
        if (intactBridges.length) {
          const nearestBr = intactBridges.sort(
            (a, b) => Math.hypot(a.x - f.x, a.y - f.y) - Math.hypot(b.x - f.x, b.y - f.y)
          )[0];
          if (Math.hypot(nearestBr.x - f.x, nearestBr.y - f.y) > 75) {
            targetX = nearestBr.x;
            targetY = nearestBr.y;
            movingToObjective = true;
          }
        }
      }

      const moveBrg = Math.atan2(targetY - f.y, targetX - f.x);
      f.navTargetA = moveBrg;
      if (f.navAngle != null) {
        const directX = f.x + Math.cos(moveBrg) * 90;
        const directY = f.y + Math.sin(moveBrg) * 90;
        if (canTankStep(f, directX, directY)) f.navAngle = null;
      }
      const aiIdx = getModelIdx(f);
      const aiSpec = T[aiIdx];
      let desiredHull = moveBrg;
      let formationCmd: { speed: number; targetAngle: number; reversing: boolean } | null = null;
      if (follow) {
        formationCmd = computeFormationDrive({
          tankX: f.x,
          tankY: f.y,
          tankA: f.a,
          slotX: targetX,
          slotY: targetY,
          leaderA: me.a,
          leaderSpeed: me.speed || 0,
          maxSpeed: aiSpec.v,
        });
        desiredHull = formationCmd.targetAngle;
      }
      const armorAngle = f.cool > 25 ? 0.52 : 0.28;
      const want =
        f.navAngle != null
          ? f.navAngle
          : follow && formationCmd
            ? desiredHull
            : holdingAmbush
              ? Math.atan2(threatRefY - f.y, threatRefX - f.x) +
                (aiSpec.casemate ? Math.sin((f.cool || 0) * 0.02) * 0.06 : (f.ang >= 0 ? 0.42 : -0.42))
              : aiSpec.casemate && hasCombatTarget && dist < 1750 && !movingToObjective
                ? brg + (f.turn > 0 ? 1.2 : Math.sin((f.cool || 0) * 0.02) * 0.08)
                : desiredHull + (f.turn > 0 ? 1.5 : dist < 440 ? f.ang + armorAngle : 0);
      const d = Math.atan2(Math.sin(want - f.a), Math.cos(want - f.a));
      if (!f.at) {
        const turnCap = follow ? 0.016 : 0.0105;
        f.a += Math.max(-turnCap, Math.min(turnCap, d));
        if (aiSpec.casemate) f.t += Math.max(-turnCap, Math.min(turnCap, d));
      }
      f.turn--;

      let spd = dist > 620 ? aiSpec.v * 0.72 : dist < 300 ? -0.32 : hasCombatTarget && sees(f, goal) && f.cool <= 35 ? 0 : 0.25;
      if (holdingAmbush) {
        spd = 0;
      } else if (follow && formationCmd) {
        spd = formationCmd.speed;
      } else if (movingToObjective) {
        const objDist = Math.hypot(targetX - f.x, targetY - f.y);
        const roadBoost = isRoad(f.x, f.y) ? 0.92 : 0.76;
        spd = objDist < 75 ? 0 : aiSpec.v * roadBoost;
      }
      if (f.at) spd = 0;
      f.speed = spd;
      if (spd && !move(f, spd) && !(f.turn > 0)) {
        f.navAngle = moveBrg + (Math.random() < 0.5 ? 0.9 : -0.9);
        f.turn = 35;
      }

      const aiSpeed = aiSpec.shell * (f.ammo === 'HE' ? 0.82 : 1);
      const desiredEl = Math.min(
        f.at ? 0.45 : 0.25,
        Math.max(-0.05, dropAngle(dist, aiSpeed) + (ground(goal.x, goal.y) - ground(f.x, f.y) - 4) / Math.max(dist, 80))
      );
      f.el += (desiredEl - f.el) * 0.08;
      let targetTurret = brg;
      if (aiSpec.casemate && aiSpec.maxTraverseArc) {
        const relBrg = Math.atan2(Math.sin(brg - f.a), Math.cos(brg - f.a));
        targetTurret = f.a + Math.max(-aiSpec.maxTraverseArc, Math.min(aiSpec.maxTraverseArc, relBrg));
      }
      const dt2 = Math.atan2(Math.sin(targetTurret - f.t), Math.cos(targetTurret - f.t));
      const trav = aiSpec.trav;
      f.t += Math.max(-trav, Math.min(trav, dt2));

      if ((f.syncFireDelay || 0) > 0) {
        f.syncFireDelay!--;
        if (f.syncFireDelay === 0 && f.cool <= 0 && hasCombatTarget && Math.abs(dt2) < 0.25 && dist < 2350 && sees(f, goal)) {
          f.ammo = goal.at || (dist > 650 && Math.random() < 0.3) ? 'HE' : 'AP';
          fire(f);
        }
      }
      const fireRange = isRetaliating || f.at ? 2750 : 1950;
      if (hasCombatTarget && Math.abs(dt2) < 0.045 && dist < fireRange && sees(f, goal)) {
        f.ammo = goal.at || (dist > 650 && Math.random() < 0.35) ? 'HE' : 'AP';
        fire(f);
      }
      if (f.isBaseDefense && hasCombatTarget && dist < 1450 && Math.abs(dt2) < 0.18 && sees(f, goal) && Math.random() < 0.38) {
        fireMG(f, false);
      }
      if (!f.at && hasCombatTarget && dist < (isRetaliating ? 920 : 760) && Math.random() < 0.25) {
        if (aiIdx === 2) {
          const curM2 = f.m2Yaw ?? f.t;
          const m2d = Math.atan2(Math.sin(brg - curM2), Math.cos(brg - curM2));
          f.m2Yaw = curM2 + Math.max(-0.08, Math.min(0.08, m2d));
          f.m2El = Math.max(-0.1, Math.min(0.25, (ground(goal.x, goal.y) - ground(f.x, f.y)) / Math.max(dist, 90)));
          if (Math.abs(m2d) < 0.22 && sees(f, goal)) fireM2(f);
        } else if (Math.abs(dt2) < 0.16) {
          fireMG(f, false);
        }
      }
      const hullDiff = Math.abs(Math.atan2(Math.sin(brg - f.a), Math.cos(brg - f.a)));
      if (!f.at && aiIdx !== 2 && hasCombatTarget && hullDiff < 0.35 && dist < (isRetaliating ? 780 : 680) && Math.random() < 0.25) {
        fireMG(f, true);
      }
      let it: Soldier | null = null;
      let id2 = 720 * 720;
      for (let idx = 0; idx < infantry.length; idx++) {
        const m = infantry[idx];
        if (!m.dead && m.ally !== f.isAlly) {
          const dxm = m.x - f.x;
          const dym = m.y - f.y;
          const md2 = dxm * dxm + dym * dym;
          if (md2 < id2) {
            id2 = md2;
            it = m;
          }
        }
      }
      const id = it ? Math.sqrt(id2) : 720;
      if (it && (!hasCombatTarget || dist > 850)) {
        const ib = Math.atan2(it.y - f.y, it.x - f.x);
        if (aiIdx === 2) {
          const curM2 = f.m2Yaw ?? f.t;
          const m2d = Math.atan2(Math.sin(ib - curM2), Math.cos(ib - curM2));
          f.m2Yaw = curM2 + Math.max(-0.085, Math.min(0.085, m2d));
          f.m2El = 0;
          if (Math.abs(m2d) < 0.16 && sees(f, it)) fireM2(f);
        }
        const idt = Math.atan2(Math.sin(ib - f.t), Math.cos(ib - f.t));
        f.t += Math.max(-trav, Math.min(trav, idt));
        f.el += (0 - f.el) * 0.1;
        if (Math.abs(idt) < 0.08 && sees(f, it)) {
          if (aiIdx !== 2) fireMG(f, false);
          if (id > 130 && f.cool <= 0 && Math.random() < 0.015) {
            f.ammo = 'HE';
            fire(f);
          }
        }
      } else if (!hasCombatTarget && aiIdx === 2) {
        const curM2 = f.m2Yaw ?? f.t;
        const restDiff = Math.atan2(Math.sin(f.t - curM2), Math.cos(f.t - curM2));
        f.m2Yaw = curM2 + Math.max(-0.04, Math.min(0.04, restDiff));
        f.m2El = 0;
      }
    }

    stepInfantry();

    shots = shots.filter((s) => {
      if (s.run > 3400) return false;
      s.px = s.x;
      s.py = s.y;
      s.pz = s.z;
      s.x += s.vx;
      s.y += s.vy;
      s.z += s.vz;
      s.vz -= G_GRAV;
      s.run += Math.hypot(s.vx, s.vy);

      const gz = ground(s.x, s.y);
      if (Math.random() < 0.75) {
        sparks.push({
          x: s.x,
          y: s.y,
          z: Math.max(1.5, s.z - gz),
          vx: (Math.random() - 0.5) * 0.5,
          vy: (Math.random() - 0.5) * 0.5,
          vz: 0.2,
          life: 7,
          smoke: true,
        });
      }

      if (s.z < gz) {
        if (s.type === 'AP' && !s.rocket && (s.bounces || 0) < 2) {
          const ric = computeGroundRicochet(s.vx, s.vy, s.vz, 0.55);
          if (ric.bounced) {
            s.x = s.px;
            s.y = s.py;
            s.z = ground(s.px, s.py) + 1.2;
            s.vx = ric.vx;
            s.vy = ric.vy;
            s.vz = ric.vz;
            s.bounces = (s.bounces || 0) + 1;
            snd('bounce', s.x, s.y);
            for (let i = 0; i < 6; i++) {
              sparks.push({
                x: s.x,
                y: s.y,
                z: 2,
                vx: (Math.random() - 0.5) * 3.5,
                vy: (Math.random() - 0.5) * 3.5,
                vz: Math.random() * 2.5 + 1,
                life: 11,
                smoke: i % 2 === 0,
              });
            }
            return true;
          }
        }
        const shellAttacker = s.shooter ?? (s.me ? me : null);
        if (s.type === 'HE') {
          explodeHE(s.x, s.y, 2, s.me, shellAttacker);
        } else {
          for (const tk of s.mine ? foes : [me, ...allies]) {
            if (tk && tk.hp > 0 && !tk.dead && Math.hypot(tk.x - s.x, tk.y - s.y) < 145) {
              alertTankToAttacker(tk, shellAttacker, 420);
            }
          }
          for (let i = 0; i < 6; i++) {
            sparks.push({
              x: s.x,
              y: s.y,
              z: 2,
              vx: (Math.random() - 0.5) * 2.5,
              vy: (Math.random() - 0.5) * 2.5,
              vz: Math.random() * 2 + 0.8,
              life: 10,
              smoke: true,
            });
          }
        }
        return false;
      }

      if (s.z > gz + 500 || (s.z < gz + 38 && blocked(s.x, s.y, 3))) {
        const localZ = Math.max(2, s.z - gz);
        const shellAttacker = s.shooter ?? (s.me ? me : null);
        if (s.type === 'HE') {
          explodeHE(s.x, s.y, localZ, s.me, shellAttacker);
        } else if (s.z < gz + 38 && blocked(s.x, s.y, 3)) {
          for (const tk of s.mine ? foes : [me, ...allies]) {
            if (tk && tk.hp > 0 && !tk.dead && Math.hypot(tk.x - s.x, tk.y - s.y) < 145) {
              alertTankToAttacker(tk, shellAttacker, 420);
            }
          }
          flashes.push({ x: s.x, y: s.y, z: localZ, r: 9, life: 6, maxLife: 6, color: '#ffd27a' });
          for (let i = 0; i < 6; i++) {
            sparks.push({
              x: s.x,
              y: s.y,
              z: localZ,
              vx: (Math.random() - 0.5) * 3,
              vy: (Math.random() - 0.5) * 3,
              vz: Math.random() * 2 + 1,
              life: 12,
              smoke: true,
            });
          }
        }
        return false;
      }
      const allTargets = [me, ...allies, ...foes].filter((t) => t && t.hp > 0);
      const targets = s.skip
        ? allTargets.filter((t) => t !== s.skip)
        : s.mine
          ? foes
          : [me, ...allies].filter((t) => t.hp > 0);
      const hit = targets.find((t) => {
        const tz = ground(t.x, t.y);
        return s.z >= tz - 6 && s.z < tz + 40 && Math.hypot(t.x - s.x, t.y - s.y) < 22;
      });
      return hit ? impact(s, hit) : true;
    });

    tracers = tracers.filter((tr) => {
      tr.px = tr.x;
      tr.py = tr.y;
      tr.pz = tr.z;
      tr.x += tr.vx;
      tr.y += tr.vy;
      tr.z += tr.vz;
      tr.vz -= G_GRAV;
      const gz = ground(tr.x, tr.y);
      if (tr.z < gz) {
        if ((tr.bounces || 0) < 2) {
          const ric = computeGroundRicochet(tr.vx, tr.vy, tr.vz, 0.72);
          if (ric.bounced) {
            tr.x = tr.px;
            tr.y = tr.py;
            tr.z = ground(tr.px, tr.py) + 1.2;
            tr.vx = ric.vx;
            tr.vy = ric.vy;
            tr.vz = ric.vz;
            tr.bounces = (tr.bounces || 0) + 1;
            tr.life = Math.max(tr.life, 28);
            sparks.push({
              x: tr.x,
              y: tr.y,
              z: 1.5,
              vx: (Math.random() - 0.5) * 2.4,
              vy: (Math.random() - 0.5) * 2.4,
              vz: 1.8,
              life: 7,
              smoke: false,
            });
            return true;
          }
        }
        return false;
      }
      if (--tr.life <= 0 || (tr.z < gz + 38 && blocked(tr.x, tr.y, 2))) {
        if (tr.z < gz + 38 && blocked(tr.x, tr.y, 2)) {
          sparks.push({
            x: tr.x,
            y: tr.y,
            z: Math.max(1.5, tr.z - gz),
            vx: (Math.random() - 0.5) * 2,
            vy: (Math.random() - 0.5) * 2,
            vz: 1.5,
            life: 6,
            smoke: false,
          });
        }
        return false;
      }
      const man =
        tr.z < gz + 30 &&
        infantry.find((s) => !s.dead && s.ally !== tr.mine && Math.hypot(s.x - tr.x, s.y - tr.y) < 11);
      if (man) {
        if (tr.cal50 || !man.down || Math.random() < 0.35) man.dead = true;
        alarm(man.x, man.y, man.ally);
        return false;
      }
      const targets = tr.mine ? foes : [me, ...allies].filter((t) => t.hp > 0);
      const hit = targets.find((t) => {
        const tz = ground(t.x, t.y);
        return tr.z >= tz - 5 && tr.z < tz + 38 && Math.hypot(t.x - tr.x, t.y - tr.y) < 21;
      });
      if (hit) {
        alertTankToAttacker(hit, tr.shooter ?? null, 420);
        hit.stun =
          hit === me
            ? Math.min(75, Math.max(hit.stun || 0, tr.cal50 ? 36 : 26) + (tr.cal50 ? 12 : 8))
            : Math.min(34, Math.max(hit.stun || 0, tr.cal50 ? 16 : 10) + (tr.cal50 ? 7 : 4));

        if (tr.cal50) {
          if (hit.at) {
            hit.hmgHits = (hit.hmgHits || 0) + 1;
            if (hit.hmgHits >= 5) {
              hit.hp = 0;
              if (tr.shooter === me) msg = { t: L('¡M2 .50 cal neutraliza cañón antitanque!', 'M2 .50 cal knocked out AT gun!'), c: '#ffd166', l: 85 };
            }
          } else {
            const hitIdx = getModelIdx(hit) as 0 | 1 | 2 | 3;
            const dir = Math.atan2(tr.vy, tr.vx);
            const rel = Math.abs(Math.atan2(Math.sin(dir - hit.a), Math.cos(dir - hit.a)));
            const face: 0 | 1 | 2 = rel > 2.356 ? 0 : rel < 0.785 ? 2 : 1;
            const th = face === 0 ? Math.PI - rel : face === 2 ? rel : Math.abs(rel - 1.571);
            const effArm = ARM[hitIdx][face] / Math.max(Math.cos(th), 0.2);
            const distRun = tr.shooter ? Math.hypot(hit.x - tr.shooter.x, hit.y - tr.shooter.y) : 500;
            const cal50Pen = 27 * Math.max(0.25, 1 - distRun / 2600);
            if (cal50Pen >= effArm) {
              hit.hmgHits = (hit.hmgHits || 0) + 1;
              flashes.push({ x: tr.x, y: tr.y, z: Math.max(2, tr.z - gz), r: 7, life: 5, maxLife: 5, color: '#ff9d3b' });
              if (hit.hmgHits >= 4) {
                hit.hmgHits = 0;
                hit.hp--;
                if (tr.shooter === me) msg = { t: L('¡M2 .50 cal perfora blindaje ligero!', 'M2 .50 cal pierced light armor!'), c: '#ffd166', l: 80 };
                if (hit === me) snd('pen', hit.x, hit.y);
              }
            }
          }
        }

        sparks.push({
          x: tr.x,
          y: tr.y,
          z: Math.max(2, tr.z - gz),
          vx: (Math.random() - 0.5) * (tr.cal50 ? 4.2 : 3),
          vy: (Math.random() - 0.5) * (tr.cal50 ? 4.2 : 3),
          vz: tr.cal50 ? 2.6 : 2,
          life: tr.cal50 ? 11 : 8,
          smoke: false,
        });
        if ((tr.bounces || 0) < 2 && Math.random() < 0.6) {
          const scatterA = Math.atan2(tr.vy, tr.vx) + (Math.random() - 0.5) * 2.4;
          const sp = Math.hypot(tr.vx, tr.vy) * 0.72;
          tr.vx = Math.cos(scatterA) * sp;
          tr.vy = Math.sin(scatterA) * sp;
          tr.vz = 1.6 + Math.random() * 2.5;
          tr.bounces = (tr.bounces || 0) + 1;
          tr.life = Math.max(tr.life, 24);
          return true;
        }
        return false;
      }
      return true;
    });

    sparks = sparks.filter((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.z += p.vz;
      if (!p.smoke) p.vz -= 0.35;
      return --p.life > 0 && p.z > 0;
    });

    flashes = flashes.filter((f) => --f.life > 0);

    [me, ...allies, ...foes].forEach((t) => {
      if (t && t.hp <= 0) destroy(t);
    });
    allies = allies.filter((a) => a.hp > 0);
    foes = foes.filter((f) => f.hp > 0);

    // Progreso de invasión de las 49 cuadrículas del mapa (7×7)
    const { flipped } = stepInvasionGrid(sectors, allies, foes, infantry, side, me, 0.25);
    if (flipped.length) {
      const playerIsAllied = getFaction(side) === 0;
      const firstFlip = flipped[0];
      const ours = (firstFlip.owner === 1 && playerIsAllied) || (firstFlip.owner === -1 && !playerIsAllied);
      if (!ours) {
        pushIntercom(
          'help',
          L(`Sector ${firstFlip.code} perdido`, `Sector ${firstFlip.code} lost`),
          L(`${firstFlip.name} cayó bajo control enemigo`, `${firstFlip.name} fell under enemy control`),
          firstFlip.code,
          'warn'
        );
      } else if (msg.l < 25) {
        msg = { t: L(`Sector ${firstFlip.name} (${firstFlip.code}) asegurado`, `Sector ${firstFlip.name} (${firstFlip.code}) secured`), c: '#60a5fa', l: 85 };
      }
    }

    // Refuerzos graduales escalonados cada ~22s (evita acumulación y lag)
    if (matchTimeLeft > 1200 && ++reinforcementTimer >= 1320) {
      reinforcementTimer = 0;
      const allySide = getFaction(side) === 0;
      const aliveAllies = allies.filter((a) => !a.dead && a.hp > 0).length;
      const aliveFoeTanks = foes.filter((f) => !f.at && !f.dead && f.hp > 0).length;
      if (aliveAllies < 10) {
        const cp = camps[allySide ? 0 : 1];
        const waveCount = Math.min(2, 10 - aliveAllies);
        for (let w = 0; w < waveCount; w++) {
          const gId = (allies.length + w) % GROUP_DEFS.length;
          const spIdx = pickTheaterTankModel(allySide, allies.length + w);
          const al = createTank(
            cp.x + (Math.random() - 0.5) * 160,
            cp.y + (Math.random() - 0.5) * 160,
            allySide ? -Math.PI / 4 : Math.PI * 0.75,
            T[spIdx].c,
            Math.min(4, T[spIdx].hp),
            true
          );
          al.modelIdx = spIdx;
          al.groupId = gId;
          allies.push(al);
        }
      }
      if (aliveFoeTanks < 12) {
        const cp = camps[allySide ? 1 : 0];
        const waveCount = Math.min(2, 12 - aliveFoeTanks);
        for (let w = 0; w < waveCount; w++) {
          const gId = (foes.length + w) % GROUP_DEFS.length;
          const spIdx = pickTheaterTankModel(!allySide, foes.length + w);
          const fo = createTank(
            cp.x + (Math.random() - 0.5) * 160,
            cp.y + (Math.random() - 0.5) * 160,
            allySide ? Math.PI * 0.75 : -Math.PI / 4,
            T[spIdx].c,
            Math.max(2, T[spIdx].hp - 1),
            false
          );
          fo.modelIdx = spIdx;
          fo.groupId = gId;
          foes.push(fo);
        }
      }
      // Reponer pequeños pelotones de infantería sin saturar el rendimiento
      const aliveInf = infantry.filter((m) => !m.dead).length;
      if (aliveInf < 20) {
        for (const isAl of [true, false]) {
          const cp = camps[(isAl === allySide) ? 0 : 1];
          for (let k = 0; k < 2; k++) {
            infantry.push({
              x: cp.x + (Math.random() - 0.5) * 180,
              y: cp.y + (Math.random() - 0.5) * 180,
              a: isAl === allySide ? -Math.PI / 4 : Math.PI * 0.75,
              ally: isAl,
              squad: 1,
              groupId: k % GROUP_DEFS.length,
              cool: 40,
              goal: null,
              at: k === 1,
              dead: false,
              step: 0,
              escort: 0,
              run: 0,
              down: 0,
              flee: 0,
            });
          }
        }
      }
      // Breve mensaje de camaradería del pelotón si nadie habla
      if (msg.l <= 0 && !me.dead) {
        const aliveMates = platoonRoster.filter((m) => !m.isPlayer && m.alive);
        if (aliveMates.length) {
          const mate = aliveMates[Math.floor(Math.random() * aliveMates.length)];
          const banterList = getLang() === 'en' ? CREW_BOND_BANTER_EN : CREW_BOND_BANTER;
          const line = banterList[Math.floor(Math.random() * banterList.length)].replace(
            '{callsign}',
            mate.callsign
          );
          msg = { t: `${mate.commanderName}: ${line}`, c: '#d9f99d', l: 120 };
        }
      }
    }

    if (matchTimeLeft > 0) matchTimeLeft--;

    if ((me.hp <= 0 && !deathAnim?.canRespawn) || matchTimeLeft <= 0) {
      over = true;
      fieldRepairing = false;
      baseRepairPhase = 'none';
      baseRepairCam = null;
      const secCounts = countSectorOwnership(sectors);
      const playerIsAllied = getFaction(side) === 0;
      const mySectors = playerIsAllied ? secCounts.allied : secCounts.axis;
      const enemySectors = playerIsAllied ? secCounts.axis : secCounts.allied;
      const outcome: 'victory' | 'defeat' | 'draw' =
        me.hp <= 0 ? 'defeat' : mySectors > enemySectors ? 'victory' : mySectors < enemySectors ? 'defeat' : 'draw';
      const curMapDef = OPERATION_MAPS[mapId] || OPERATION_MAPS.normandy_vire;
      const nextMapDef = OPERATION_MAPS[curMapDef.nextMapId] || curMapDef;
      const fallenThisBattle = platoonRoster.filter((m) => !m.isPlayer && !m.alive && !battleStartFallenIds.has(m.id));
      const survivedMembers = platoonRoster.filter((m) => m.alive);
      const totalFallen = platoonRoster.filter((m) => !m.alive);
      const platoonKills = platoonRoster.reduce((acc, m) => acc + m.kills, 0);
      const headline =
        outcome === 'victory'
          ? fallenThisBattle.length > 0
            ? L('VICTORIA AMARGA · SECTOR ASEGURADO', 'BITTER VICTORY · SECTOR SECURED')
            : L('VICTORIA DEL PELOTÓN · TODOS A SALVO', 'PLATOON VICTORY · ALL HANDS SAFE')
          : outcome === 'defeat'
            ? L('DERROTA EN EL SECTOR', 'DEFEAT IN THE SECTOR')
            : L('EMPATE EN EL FRENTE', 'STALEMATE ON THE FRONT');
      const narrative =
        fallenThisBattle.length > 0
          ? L(
              `La batalla terminó, pero el silencio en la radio pesa. ${fallenThisBattle.map((m) => `${m.callsign} (${m.commanderName})`).join(', ')} no regresarán al campamento esta noche.`,
              `The battle is over, yet the radio silence weighs heavy. ${fallenThisBattle.map((m) => `${m.callsign} (${m.commanderName})`).join(', ')} will not return to camp tonight.`
            )
          : outcome === 'victory'
            ? L(
                'Tu sección de 5 carros resistió unida hasta el último minuto. La tripulación celebra desde las escotillas antes de marchar al siguiente sector.',
                'Your 5-tank section held together to the very last minute. The crew cheers from the hatches before rolling out to the next sector.'
              )
            : L(
                'La línea retrocede bajo presión enemiga, pero los supervivientes reagrupan sus carros para contraatacar.',
                'The line pulls back under enemy pressure, yet the survivors rally their tanks for a counterattack.'
              );
      postBattleSummary = {
        outcome,
        headline,
        narrative,
        mapId,
        mapName: L(curMapDef.name, MAP_TEXT_EN[curMapDef.id].name),
        nextMapId: nextMapDef.id,
        nextMapName: L(nextMapDef.name, MAP_TEXT_EN[nextMapDef.id].name),
        alliedSectors: secCounts.allied,
        axisSectors: secCounts.axis,
        playerKills: playerKillsThisBattle,
        platoonKills,
        survivedMembers,
        fallenThisBattle,
        totalFallen,
        ceremonyTick: 0,
      };
      if (isPointerLocked()) releasePointerLock();
      emitSnapshot();
    }
  }

  function next() {
    if (!ready()) return;
    if (me.hp > 0) level++;
    else {
      level = 1;
      veh = freshVehicle();
    }
    enterCamp();
  }

  // Event listeners
  const onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && target.tagName === 'INPUT') return;
    sound.init();
    if (e.key === ' ' || e.key.startsWith('Arrow')) e.preventDefault();
    K[e.key] = true;

    if (!menuHidden) {
      if ((e.key === 'Enter' || e.key === ' ') && (!target || target.tagName !== 'BUTTON')) {
        pick(0);
      }
      return;
    }

    if (camp) {
      if (e.key === 'Enter' && (!target || target.tagName !== 'BUTTON')) {
        leaveCamp();
        return;
      }
      if (e.key === 'Escape') {
        openMenu();
        return;
      }
      return;
    }

    if ((e.key === 'p' || e.key === 'P') && !e.repeat && me && !camp && menuHidden) {
      togglePhotoMode();
      return;
    }
    if (photoMode) {
      if (e.key === ' ' && !e.repeat) togglePhotoPause();
      if ((e.key === 'v' || e.key === 'V') && !e.repeat) togglePhotoCleanHud();
      if (e.key === 'Escape') togglePhotoMode(true);
      return;
    }
    if (baseRepairPhase === 'exiting' || baseRepairPhase === 'repairing' || baseRepairPhase === 'reboarding') {
      if ((e.key === 'Enter' || e.key === 'w' || e.key === 'W') && !e.repeat) {
        finishBaseRepair();
      }
      if (e.key === 'Escape') openMenu();
      return;
    }
    if (e.key === 'Enter') {
      if (over) continueNextMap();
      else next();
    }
    if ((e.key === 'z' || e.key === 'Z') && !e.repeat && me && !me.dead && !camp && !over) {
      cycleStation();
      return;
    }
    if ((e.key === 'k' || e.key === 'K') && !e.repeat) {
      bailOut();
      return;
    }
    if (e.key === 'h' || e.key === 'H') toggleHatch();
    if ((e.key === 'b' || e.key === 'B') && !e.repeat && me && !me.dead && !camp) {
      toggleBinoculars();
    }
    if ((e.key === 'y' || e.key === 'Y') && !e.repeat && me && !me.dead && !camp) {
      mouseDrive = !mouseDrive;
      drive = 0;
      turnRem = 0;
      if (mouseDrive) {
        driverGoal = null;
        driverRoute = null;
      }
      msg = {
        t: mouseDrive
          ? L('CONDUCCIÓN DIRECTA · WASD', 'DIRECT DRIVING · WASD')
          : L(
              'CONDUCCIÓN A ÓRDENES · ABRE EL FRENTE (M) PARA ENVIAR AL PILOTO IA',
              'COMMAND DRIVING · OPEN FRONT MAP (M) TO ASSIGN AI DRIVER'
            ),
        c: '#a3e635',
        l: 120,
      };
      emitSnapshot();
    }
    if ((e.key === 'o' || e.key === 'O') && !e.repeat && me && !me.dead && !camp && !over) {
      toggleEngine();
      return;
    }
    if ((e.key === 'v' || e.key === 'V') && !e.repeat && me && !me.dead && !camp && !over) {
      toggleBivouac();
      return;
    }
    if (bivouacActive && (e.key === 'w' || e.key === 'W' || e.key === 's' || e.key === 'S') && !e.repeat) {
      toggleBivouac();
    }
    if (e.key === 'e' || e.key === 'E' || e.key === 'Shift') toggleZoom();
    if (e.key === 'r' || e.key === 'R') switchAmmo();
    if (e.key === 'u' || e.key === 'U') triggerFieldRepair();
    if (e.key === 'c' || e.key === 'C') {
      setRange(-1);
      emitSnapshot();
    }
    if (e.key === 'x' || e.key === 'X') {
      setRange(1);
      emitSnapshot();
    }
    if (e.key === 't' || e.key === 'T') fast = !fast;
    if ((e.key === 'm' || e.key === 'M') && !e.repeat && me && !me.dead && !camp) toggleBattleMap();
    if ((e.key === 'j' || e.key === 'J') && !e.repeat) toggleCam();
    if (/^[1-9]$/.test(e.key) && !e.repeat) order(Number(e.key) - 1);
    if (e.key === 'Escape') {
      if (battleMapVisible) {
        battleMapVisible = false;
        emitSnapshot();
      } else {
        openMenu();
      }
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    K[e.key] = false;
    K[e.key.toLowerCase()] = false;
    K[e.key.toUpperCase()] = false;
  };

  const onBlur = () => {
    for (const k of Object.keys(K)) K[k] = false;
    rightLook = false;
    binoClickStart = null;
    binoDragDist = 0;
  };

  const onPointerLockChange = () => {
    drag = null;
    skipNextPointerMove = 2;
    if (isPointerLocked() && !canLockPointer()) {
      releasePointerLock();
    }
  };

  const onPointerLockError = () => {
    pointerLockBlocked = true;
    drag = null;
  };

  const onContextMenu = (e: MouseEvent) => e.preventDefault();

  const onPointerDown = (e: PointerEvent) => {
    sound.init();
    if (document.activeElement && document.activeElement.tagName === 'INPUT') {
      (document.activeElement as HTMLElement).blur();
    }
    if (ready() && !photoMode) {
      releasePointerLock();
      next();
      return;
    }
    const rect = cv.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const sx = ((e.clientX - rect.left) / rect.width) * W_CV;
    const sy = ((e.clientY - rect.top) / rect.height) * H_CV;

    if (battleMapVisible && !camp && me && !me.dead) {
      const { mapW, mapH, mapX, mapY } = renderer.battleMapBounds();
      if (sx >= mapX && sx <= mapX + mapW && sy >= mapY && sy <= mapY + mapH) {
        const hitBridge = bridges.find((br) => {
          const bx = mapX + (br.x / MAP_W) * mapW;
          const by = mapY + (br.y / MAP_H) * mapH;
          return Math.hypot(sx - bx, sy - by) <= 14;
        });
        if (hitBridge) {
          commandMapDestination(hitBridge.name);
        } else {
          const col = Math.max(0, Math.min(MAP_COLS - 1, Math.floor((sx - mapX) / (mapW / MAP_COLS))));
          const row = Math.max(0, Math.min(MAP_ROWS - 1, Math.floor((sy - mapY) / (mapH / MAP_ROWS))));
          commandCell(col, row);
        }
        drag = null;
        return;
      }
    }

    if (binocularView && hatchOpen && !camp && me && !me.dead && menuHidden && e.button === 0) {
      binoClickStart = [e.clientX, e.clientY];
      binoDragDist = 0;
    } else {
      binoClickStart = null;
      binoDragDist = 0;
    }

    const wasLocked = isPointerLocked();
    if (e.button === 2 && !binocularView && !zoomView && !photoMode && !battleMapVisible && canLockPointer()) {
      if (!rightLook && !freeCam) lookA = aim;
      rightLook = true;
    }
    if (canLockPointer() && !wasLocked && e.pointerType !== 'touch') {
      requestGamePointerLock();
    }

    if (!wasLocked) {
      drag = [e.clientX, e.clientY];
      try {
        cv.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    if (battleMapVisible && !camp && me && !me.dead) {
      const rect = cv.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const sx = ((e.clientX - rect.left) / rect.width) * W_CV;
      const sy = ((e.clientY - rect.top) / rect.height) * H_CV;
      const { mapW, mapH, mapX, mapY } = renderer.battleMapBounds();
      if (sx >= mapX && sx <= mapX + mapW && sy >= mapY && sy <= mapY + mapH) {
        mapHoverCell = {
          col: Math.max(0, Math.min(MAP_COLS - 1, Math.floor((sx - mapX) / (mapW / MAP_COLS)))),
          row: Math.max(0, Math.min(MAP_ROWS - 1, Math.floor((sy - mapY) / (mapH / MAP_ROWS)))),
        };
        cv.style.cursor = 'crosshair';
      } else {
        mapHoverCell = null;
        cv.style.cursor = '';
      }
      return;
    } else {
      mapHoverCell = null;
      cv.style.cursor = '';
    }
    if (!canLockPointer()) return;

    const locked = isPointerLocked();
    if (!locked && drag === null) return;

    if (locked && skipNextPointerMove > 0) {
      skipNextPointerMove--;
      return;
    }

    const dx = locked ? e.movementX || 0 : e.clientX - drag![0];
    const dy = locked ? e.movementY || 0 : e.clientY - drag![1];
    if (drag) drag = [e.clientX, e.clientY];

    if (Math.abs(dx) > 260 || Math.abs(dy) > 260) return;
    if (binoClickStart) binoDragDist += Math.hypot(dx, dy);

    if (photoMode) {
      photoCam.a += dx * 0.0045;
      photoCam.p = Math.max(-1.35, Math.min(1.25, photoCam.p - dy * 0.0038));
      return;
    }
    if (baseRepairPhase === 'exiting' || baseRepairPhase === 'repairing' || baseRepairPhase === 'reboarding') {
      lookA += dx * 0.005;
      lookP = Math.max(-0.85, Math.min(0.65, lookP - dy * 0.0032));
      return;
    }
    const sens = binocularView ? 0.0036 : zoomView ? 0.0018 : 0.004;
    const elSens = binocularView ? 0.0025 : zoomView ? 0.001 : 0.0025;
    if (!zoomView && (freeCam || rightLook || (e.buttons & 2) !== 0)) {
      if (!freeCam && !rightLook) {
        lookA = aim;
        rightLook = true;
      }
      lookA += dx * (binocularView ? sens : 0.005);
      lookP = Math.max(-1.0, Math.min(0.55, lookP - dy * (binocularView ? elSens : 0.003)));
    } else if (binocularView) {
      aim += dx * sens;
      lookP = Math.max(-1.0, Math.min(0.55, lookP - dy * elSens));
    } else {
      aim += dx * sens;
      elAim = Math.max(-0.17, Math.min(0.38, elAim - dy * elSens));
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    drag = null;
    if ((e.buttons & 2) === 0) rightLook = false;
    if (
      binoClickStart &&
      e.button === 0 &&
      binoDragDist < 12 &&
      binocularView &&
      hatchOpen &&
      !camp &&
      me &&
      !me.dead &&
      menuHidden
    ) {
      const camZAbs = ground(me.x, me.y) + CUP[side || 0].top * SC + 1 + (side === 2 ? 4.8 : 9) * (me.hatch || 0);
      const binoYaw = resolveActiveViewYaw({ freeCam, rightLook, aim, lookA });
      const match = resolveBinocularClick(me.x, me.y, camZAbs, binoYaw, lookP, foes);
      binocularTarget = {
        x: match.x,
        y: match.y,
        z: match.z,
        label: match.label,
        isTank: match.kind === 'tank',
        timer: 320,
      };
      if (match.kind === 'tank') {
        const markedFoe = foes[match.tankIndex];
        markedFoe.spot = Math.max(markedFoe.spot || 0, 900);
        allies.forEach((al) => {
          if (!al || al.dead || al.hp <= 0) return;
          if (localEscortTanks.has(al) || Math.hypot(al.x - me.x, al.y - me.y) < 600) {
            al.priorityFoe = markedFoe;
            al.priorityUntil = 420;
          }
        });
        crew('spot_binoc', true);
        msg = { t: L(`OBJETIVO MARCADO A ESCOLTA: ${match.label.toUpperCase()}`, `TARGET MARKED FOR ESCORTS: ${match.label.toUpperCase()}`), c: '#facc15', l: 120 };
      } else {
        foes.forEach((f) => {
          if (!f.dead && Math.hypot(f.x - match.x, f.y - match.y) < 240) {
            f.spot = Math.max(f.spot || 0, 480);
          }
        });
        msg = { t: L(`SECTOR DESIGNADO (${match.label}): ESCOLTA OBSERVANDO`, `SECTOR DESIGNATED (${match.label}): ESCORTS WATCHING`), c: '#38bdf8', l: 105 };
      }
    }
    binoClickStart = null;
    binoDragDist = 0;
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (photoMode) {
      photoCam.fov = Math.max(280, Math.min(1650, photoCam.fov - Math.sign(e.deltaY) * 55));
      return;
    }
    switchAmmo();
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  document.addEventListener('pointerlockchange', onPointerLockChange);
  document.addEventListener('pointerlockerror', onPointerLockError);
  cv.addEventListener('contextmenu', onContextMenu);
  cv.addEventListener('pointerdown', onPointerDown);
  cv.addEventListener('pointermove', onPointerMove);
  cv.addEventListener('pointerup', onPointerUp);
  cv.addEventListener('pointercancel', onPointerUp);
  cv.addEventListener('wheel', onWheel, { passive: false });

  syncDocumentMeta();
  start();

  // Optional automated test start (?autostart=1&side=0..3)
  const autoParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  if (autoParams?.get('autostart') === '1') {
    const sParam = Number(autoParams.get('side') ?? '0');
    side = Number.isInteger(sParam) && sParam >= 0 && sParam < T.length ? sParam : 0;
    const mParam = autoParams.get('map') as OperationMapId | null;
    if (mParam && OPERATION_MAPS[mParam]) mapId = mParam;
    else if (side >= 4) mapId = 'kursk_steppe';
    level = 1;
    menuHidden = true;
    veh = freshVehicle();
    initPlatoonAndCrew(side);
    start();
    camp = null;
    me.speed = 0;
  }

  emitSnapshot(true);

  let last = 0;
  let acc = 0;
  let menuBgDrawn = false;
  let lastPausedPhotoKey = '';
  let paceTimerId = 0;

  const scheduleNextFrame = () => {
    if (disposed) return;
    if (!menuHidden) {
      paceTimerId = window.setTimeout(() => {
        if (!disposed) rafId = requestAnimationFrame(loop);
      }, 250);
      return;
    }
    if (interior3d?.isSoftwareGl) {
      paceTimerId = window.setTimeout(() => {
        if (!disposed) rafId = requestAnimationFrame(loop);
      }, 48);
    } else {
      rafId = requestAnimationFrame(loop);
    }
  };

  const loop = (t: number) => {
    if (disposed) return;
    if (!last) last = t;
    const frameDt = Math.max(0, Math.min(t - last, 100));
    last = t;
    try {
      if (!menuHidden) {
        lastPausedPhotoKey = '';
        if (!menuBgDrawn) {
          const rs: RenderState = {
            side,
            mapId,
            activeStation,
            steerVal,
            hullMgRec,
            postBattleSummary,
            me,
            allies,
            foes,
            walls,
            bridges,
            sectors,
            matchTimeLeft,
            radioOrder,
            fieldRepairing,
            atBaseResupply,
            damageSummary: categorizeVehicleDamage(veh, me.hp, me.maxHp, T[side || 0]),
            infantry,
            wrecks,
            shots,
            tracers,
            sparks,
            flashes,
            camp,
            deco,
            veh,
            ammoType,
            rangeSet,
            aim,
            elAim,
            hatchOpen,
            zoomView,
            binocularView,
            freeCam,
            rightLook,
            lookA,
            lookP,
            baseRepairPhase,
            baseRepairTick,
            baseRepairCam,
            respawnCountdownSec: 0,
            photoMode,
            photoPaused,
            photoFrozenT,
            photoCam,
            recoilHaze,
            deathAnim,
            over,
            ready: ready(),
            fast,
            battleMapVisible,
            mapHoverCell,
            driverRoute,
            allyGroups,
            binocularTarget,
            msg,
            canLockPointer: canLockPointer(),
            isPointerLocked: isPointerLocked(),
            pointerLockBlocked,
            timeOfDay,
            nightFactor: computeNightFactor(timeOfDay),
            engineOff,
            bivouacActive,
            bivouacTick,
          };
          lastCamView = renderer.renderFrame(rs);
          menuBgDrawn = true;
        }
        scheduleNextFrame();
        return;
      }
      menuBgDrawn = false;

      if (photoMode) stepPhotoCam(frameDt);
      if (photoMode && photoPaused) {
        acc = 0;
        const pKey = `${photoCam.x.toFixed(2)}|${photoCam.y.toFixed(2)}|${photoCam.z.toFixed(2)}|${photoCam.a.toFixed(3)}|${photoCam.p.toFixed(3)}|${photoCam.fov}|${photoCleanHud}`;
        if (pKey === lastPausedPhotoKey) {
          emitSnapshot(false);
          scheduleNextFrame();
          return;
        }
        lastPausedPhotoKey = pKey;
      } else {
        lastPausedPhotoKey = '';
        acc += frameDt;
        let subSteps = 0;
        while (acc >= 16 && subSteps < 3) {
          const sub = fast && !camp && !foes.some((f) => (f.spot || 0) > 0) ? 4 : 1;
          for (let i = 0; i < sub; i++) step();
          acc -= 16;
          subSteps++;
        }
        if (acc > 48) acc = 48;
      }

      if (!canLockPointer() && isPointerLocked()) {
        releasePointerLock();
      }

      const respawnCountdownSec =
        deathAnim && deathAnim.type === 'bailout' && deathAnim.canRespawn && !over
          ? Math.max(0, Math.ceil((deathAnim.maxAge - deathAnim.age) / 60))
          : 0;

      const rs: RenderState = {
        side,
        mapId,
        activeStation,
        steerVal,
        hullMgRec,
        postBattleSummary,
        me,
        allies,
        foes,
        walls,
        bridges,
        sectors,
        matchTimeLeft,
        radioOrder,
        fieldRepairing,
        atBaseResupply,
        damageSummary: categorizeVehicleDamage(veh, me.hp, me.maxHp, T[side || 0]),
        infantry,
        wrecks,
        shots,
        tracers,
        sparks,
        flashes,
        camp,
        deco,
        veh,
        ammoType,
        rangeSet,
        aim,
        elAim,
        hatchOpen,
        zoomView,
        binocularView,
        freeCam,
        rightLook,
        lookA,
        lookP,
        baseRepairPhase,
        baseRepairTick,
        baseRepairCam,
        respawnCountdownSec,
        photoMode,
        photoPaused,
        photoFrozenT,
        photoCam,
        recoilHaze,
        deathAnim,
        over,
        ready: ready(),
        fast,
        battleMapVisible,
        mapHoverCell,
        driverRoute,
        allyGroups,
        binocularTarget,
        msg,
        canLockPointer: canLockPointer(),
        isPointerLocked: isPointerLocked(),
        pointerLockBlocked,
        timeOfDay,
        nightFactor: computeNightFactor(timeOfDay),
        engineOff,
        bivouacActive,
        bivouacTick,
      };
      lastCamView = renderer.renderFrame(rs);
      emitSnapshot(false);
    } catch (err) {
      console.error('Error en ciclo de juego:', err);
    }
    scheduleNextFrame();
  };
  rafId = requestAnimationFrame(loop);

  function setLang(nextLang: Lang) {
    setGlobalLang(nextLang);
    bridges = bridges.map((b, idx) => {
      const fresh = createInitialBridges()[idx];
      return fresh ? { ...b, name: fresh.name } : b;
    });
    const playerIdx = side ?? 0;
    const mapDef = OPERATION_MAPS[mapId] || OPERATION_MAPS.normandy_vire;
    const isEast = mapDef.theater === 'east';
    const presetKey = isSovietVehicle(playerIdx)
      ? 'soviet'
      : getFaction(playerIdx) === 1
        ? isEast
          ? 'german_east'
          : 'german_west'
        : 'us';
    if (platoonRoster.length) {
      const esList = PLATOON_PRESETS[presetKey];
      const enList = PLATOON_EN[presetKey];
      platoonRoster = platoonRoster.map((m, idx) => {
        const esItem = esList[idx];
        const enItem = enList[idx];
        if (!esItem || !enItem) return m;
        return {
          ...m,
          callsign: L(esItem.callsign, enItem.callsign),
          commanderName: L(esItem.commanderName, enItem.commanderName),
          bio: L(esItem.bio, enItem.bio),
        };
      });
    }
    if (crewRoster.length) {
      const cn = nextLang === 'en' ? CREW_NAMES_EN[presetKey] : CREW_NAMES[presetKey];
      crewRoster = crewRoster.map((c) => {
        if (c.role === 'commander') return { ...c, roleLabel: L('Comandante', 'Commander'), name: cn.commander, trait: L('Cúpula 360°', '360° Cupola') };
        if (c.role === 'gunner') return { ...c, roleLabel: L('Artillero', 'Gunner'), name: cn.gunner, trait: L('+35% giro torreta', '+35% turret traverse') };
        if (c.role === 'loader') return { ...c, roleLabel: L('Cargador', 'Loader'), name: cn.loader, trait: L('+32% recarga', '+32% reload') };
        if (c.role === 'driver') return { ...c, roleLabel: L('Conductor', 'Driver'), name: cn.driver, trait: L('+18% velocidad', '+18% speed') };
        return { ...c, roleLabel: L('Radio', 'Radio Op'), name: cn.radio, trait: L('MG frontal + radar', 'Bow MG + intel') };
      });
    }
    issueRadioOrder(false);
    menuBgDrawn = false;
    emitSnapshot(true);
  }

  return {
    setLang,
    pick,
    selectMap,
    cycleStation,
    setStation,
    continueNextMap,
    openMenu,
    startJob,
    leaveCamp,
    setDeco,
    order,
    commandMapDestination,
    cancelPlayerRoute,
    triggerFieldRepair,
    finishBaseRepair,
    bailOut,
    toggleBattleMap,
    toggleCam,
    toggleHatch,
    toggleBinoculars,
    toggleZoom,
    toggleEngine,
    toggleBivouac,
    switchAmmo,
    setRange: (delta: number) => {
      setRange(delta);
      emitSnapshot();
    },
    setKeyHold: (key: string, down: boolean) => {
      if (down) sound.init();
      K[key] = down;
    },
    togglePhotoMode,
    togglePhotoPause,
    togglePhotoCleanHud,
    resetPhotoCam,
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (paceTimerId) clearTimeout(paceTimerId);
      timers.forEach((id) => clearTimeout(id));
      timers.clear();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('pointerlockerror', onPointerLockError);
      cv.removeEventListener('contextmenu', onContextMenu);
      cv.removeEventListener('pointerdown', onPointerDown);
      cv.removeEventListener('pointermove', onPointerMove);
      cv.removeEventListener('pointerup', onPointerUp);
      cv.removeEventListener('pointercancel', onPointerUp);
      cv.removeEventListener('wheel', onWheel);
      releasePointerLock();
      sound.dispose();
      interior3d?.dispose();
    },
  };
}
