import type { GroupDef, HouseWall, Zone } from './constants.ts';
import type { Lang } from './i18n.ts';
import type { MapDestination, RoutePoint } from './navigation.ts';

export type GamePhase = 'title' | 'camp' | 'playing' | 'photo' | 'gameover';

export type CrewStation = 'commander' | 'gunner' | 'loader' | 'driver' | 'radio';

export type TheaterId = 'west' | 'east';

export type OperationMapId = 'normandy_vire' | 'carentan_marshes' | 'kursk_steppe' | 'kharkov_winter';

export interface PlatoonMember {
  id: string;
  callsign: string;
  commanderName: string;
  tankModelIdx: number;
  alive: boolean;
  kills: number;
  bond: number;
  fallenMap?: string;
  bio: string;
  isPlayer?: boolean;
}

export interface CrewMate {
  role: CrewStation;
  roleLabel: string;
  name: string;
  bond: number;
  alive: boolean;
  trait: string;
}

export interface PostBattleSummary {
  outcome: 'victory' | 'defeat' | 'draw';
  headline: string;
  narrative: string;
  mapId: OperationMapId;
  mapName: string;
  nextMapId: OperationMapId;
  nextMapName: string;
  alliedSectors: number;
  axisSectors: number;
  playerKills: number;
  platoonKills: number;
  survivedMembers: PlatoonMember[];
  fallenThisBattle: PlatoonMember[];
  totalFallen: PlatoonMember[];
  ceremonyTick: number;
}

export interface Tank {
  x: number;
  y: number;
  a: number;
  c: string;
  hp: number;
  maxHp: number;
  cool: number;
  maxCool: number;
  mgCool: number;
  hullMgCool: number;
  t: number;
  el: number;
  stun: number;
  isAlly: boolean;
  modelIdx?: number;
  ammo: 'AP' | 'HE';
  reloadSnd: number;
  ang: number;
  turn: number;
  formOffset: number;
  speed?: number;
  rec?: number;
  hatch?: number;
  allHatchesOpen?: number;
  dead?: boolean;
  diedHatchOpen?: boolean;
  exploded?: boolean;
  isBaseDefense?: boolean;
  spot?: number;
  at?: boolean;
  riders?: number;
  slot?: [number, number];
  groupId?: number;
  groupOff?: [number, number];
  goalZone?: Zone;
  navTargetA?: number;
  navAngle?: number | null;
  priorityFoe?: Tank | null;
  priorityUntil?: number;
  syncFireDelay?: number;
  m2Cool?: number;
  m2Rec?: number;
  m2Yaw?: number;
  m2El?: number;
  hmgHits?: number;
  ambushSpot?: { x: number; y: number } | null;
  ambushHold?: number;
  concealed?: number;
  platoonId?: string;
  callsign?: string;
  kills?: number;
}

export interface Soldier {
  x: number;
  y: number;
  a: number;
  ally: boolean;
  squad: number;
  groupId: number;
  cool: number;
  tcool?: number;
  goal: { x: number; y: number } | null;
  at: boolean;
  dead: boolean;
  step: number;
  escort: number;
  escortTank?: number;
  escortSlot?: number;
  run: number;
  down: number;
  flee: number;
}

export interface Shot {
  z: number;
  vz: number;
  x: number;
  y: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  mine: boolean;
  run: number;
  me: boolean;
  skip: Tank | null;
  shooter?: Tank | null;
  type: 'AP' | 'HE';
  pen?: number;
  rocket?: boolean;
  bounces?: number;
}

export interface Tracer {
  x: number;
  y: number;
  z: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  mine: boolean;
  life: number;
  isHull?: boolean;
  cal50?: boolean;
  bounces?: number;
  shooter?: Tank | null;
}

export interface Spark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  smoke: boolean;
}

export interface Flash {
  x: number;
  y: number;
  z: number;
  r: number;
  life: number;
  maxLife: number;
  color: string;
}

export type HatchRole = 'hatchL' | 'hatchR' | 'cupola' | 'loader';

export interface WreckCrew {
  a: number;
  x: number;
  y: number;
  wait: number;
  run: number;
  uniform: string;
  hatchKey?: HatchRole;
  exitX?: number;
  exitY?: number;
  exitZ?: number;
  vaultX?: number;
  vaultY?: number;
}

export interface Wreck {
  t: Tank;
  age: number;
  crew: WreckCrew[];
}

export interface Bridge {
  id: 'N' | 'C' | 'S';
  name: string;
  x: number;
  y: number;
  angle: number;
  length: number;
  width: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  demoProg: number;
  demoBy: 'allies' | 'axis' | null;
}

export interface InvasionSector {
  col: number;
  row: number;
  code: string;
  name: string;
  x: number;
  y: number;
  owner: -1 | 0 | 1;
  prog: number;
}

export interface RadioOrder {
  id: number;
  title: string;
  detail: string;
  targetCol: number;
  targetRow: number;
  targetLabel: string;
  bridgeId?: 'N' | 'C' | 'S';
  issuedAtFrame: number;
}

export interface AllyGroup extends GroupDef {
  mode: 'target' | 'follow';
  zoneId: null;
  goal: MapDestination | null;
  prevGoal?: MapDestination | null;
}

export type JobKey = 'tracks' | 'engine' | 'gun' | 'optics' | 'fuel' | 'ap' | 'he' | 'mg';

export type DamageCategory = 'none' | 'field' | 'base';

export interface VehicleStats {
  tracks: number;
  engine: number;
  gun: number;
  optics: number;
  fuel: number;
  ap: number;
  he: number;
  mg: number;
}

export interface DamageSummary {
  category: DamageCategory;
  fieldIssues: string[];
  baseIssues: string[];
  canFieldRepair: boolean;
  needsBaseResupply: boolean;
}

export interface CampState {
  t: number;
  job: JobKey | null;
  left: number;
}

export interface DriverRoute {
  label: string;
  short: string;
  cell: { col: number; row: number };
  target: { x: number; y: number };
  points: RoutePoint[];
  index: number;
}

export type BaseRepairPhase = 'none' | 'need_stop' | 'exiting' | 'repairing' | 'reboarding';

export interface DeathAnim {
  type: 'blackout' | 'bailout';
  age: number;
  maxAge: number;
  exploded?: boolean;
  canRespawn?: boolean;
  tankX?: number;
  tankY?: number;
  tankA?: number;
  tankT?: number;
  runA?: number;
  camX?: number;
  camY?: number;
  camZ?: number;
  camA?: number;
  camP?: number;
}

export interface BinocularDesignation {
  x: number;
  y: number;
  z: number;
  label: string;
  isTank: boolean;
  timer: number;
}

export interface IntercomAlert {
  id: number;
  kind: 'loss' | 'help';
  title: string;
  detail: string;
  sector?: string;
  severity: 'warn' | 'crit';
}

export interface PhotoCam {
  x: number;
  y: number;
  z: number;
  a: number;
  p: number;
  fov: number;
}

export interface TankDeco {
  name: string;
  logs: boolean;
  tracks: boolean;
  wheels: boolean;
}

export interface GroupUiItem {
  idx: number;
  code: string;
  name: string;
  shortDiv: string;
  color: string;
  tankCount: number;
  infCount: number;
  status: string;
}

export interface CampJobUi {
  key: JobKey;
  name: string;
  working: boolean;
  disabled: boolean;
  progressLabel: string;
}

export interface GameSnapshot {
  lang: Lang;
  phase: GamePhase;
  menuHidden: boolean;
  side: number | null;
  theater: TheaterId;
  mapId: OperationMapId;
  mapName: string;
  activeStation: CrewStation;
  level: number;
  mode: 'attack' | 'defend';
  infoText: string;
  inCamp: boolean;
  campMissionText: string;
  campJobs: CampJobUi[];
  deco: TankDeco;
  ordersVisible: boolean;
  orderStateText: string;
  hatchOpen: boolean;
  zoomView: boolean;
  binocularView: boolean;
  ammoType: 'AP' | 'HE';
  rangeSet: number;
  freeCam: boolean;
  turretStabilized: boolean;
  battleMapVisible: boolean;
  groupUi: GroupUiItem[];
  hqStatus: string;
  mapRouteStateText: string;
  radioOrderText: string;
  radioOrderTarget: string;
  timerText: string;
  alliedSectors: number;
  axisSectors: number;
  fuelPct: number;
  opticsPct: number;
  tracksPct: number;
  damageCategory: DamageCategory;
  damageNote: string;
  fieldRepairing: boolean;
  atBaseResupply: boolean;
  baseRepairPhase: BaseRepairPhase;
  respawnCountdownSec: number;
  canBailOut: boolean;
  photoMode: boolean;
  photoPaused: boolean;
  photoCleanHud: boolean;
  photoBarVisible: boolean;
  intercomAlerts: IntercomAlert[];
  intercomVisible: boolean;
  platoonRoster: PlatoonMember[];
  crewRoster: CrewMate[];
  postBattleSummary: PostBattleSummary | null;
  timeOfDay: number;
  timeOfDayText: string;
  nightFactor: number;
  engineOff: boolean;
  bivouacActive: boolean;
  bivouacHint: string;
  meDead: boolean;
  over: boolean;
}

export interface GameController {
  setLang: (lang: Lang) => void;
  pick: (sideIndex: number, mapId?: OperationMapId) => void;
  selectMap: (mapId: OperationMapId) => void;
  cycleStation: () => void;
  setStation: (station: CrewStation) => void;
  continueNextMap: () => void;
  openMenu: () => void;
  startJob: (key: JobKey) => void;
  leaveCamp: () => void;
  setDeco: (patch: Partial<TankDeco>) => void;
  order: (index: number) => void;
  commandMapDestination: (raw: string) => boolean;
  cancelPlayerRoute: () => void;
  triggerFieldRepair: () => void;
  finishBaseRepair: () => void;
  bailOut: () => void;
  toggleEngine: () => void;
  toggleBivouac: () => void;
  toggleBattleMap: () => void;
  toggleCam: () => void;
  toggleHatch: () => void;
  toggleBinoculars: () => void;
  toggleZoom: () => void;
  switchAmmo: () => void;
  setRange: (delta: number) => void;
  setKeyHold: (key: string, down: boolean) => void;
  togglePhotoMode: (forceOff?: boolean) => void;
  togglePhotoPause: () => void;
  togglePhotoCleanHud: () => void;
  resetPhotoCam: () => void;
  dispose: () => void;
}
