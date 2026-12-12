export const W_CV = 960;
export const H_CV = 540;
export const CX = W_CV / 2;
export const CY = H_CV / 2;

export const MAP_W = 36000;
export const MAP_H = 36000;
export const NS = 9.5;
export const MAP_CX = MAP_W / 2;
export const MAP_CY = MAP_H / 2;
export const nx = (x: number): number => MAP_CX + x * NS;
export const ny = (z: number): number => MAP_CY + z * NS;

export const MAP_COLS = 7;
export const MAP_ROWS = 7;
export const GRID_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'] as const;
export const GRID_NAMES = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf'] as const;

export const G_GRAV = 0.052;
export const SCALE_M = 3;
export const SIGHT_BINOC = 3100;
export const SIGHT_ALLY = 1700;
export const SIGHT_CLOSE = 680;

export const KM = 7.8;
export const SC = 1.35 * KM;
export const CUP = [
  { x: -0.33, y: 0.45, top: 2.74 },
  { x: -0.5, y: 0, top: 2.68 },
  { x: -0.25, y: 0.35, top: 1.96 },
  { x: -0.55, y: -0.34, top: 2.02 },
  { x: -0.42, y: -0.46, top: 2.86 }, // Tiger Ausf. H1 drum cupola
  { x: -0.18, y: 0.16, top: 2.38 },  // T-34/76 hexagonal turret hatch
  { x: -0.42, y: 0.08, top: 2.64 },  // KV-1 heavy turret cupola
] as const;

export interface TankSpec {
  faction: 0 | 1;
  theater?: 'west' | 'east' | 'both';
  soviet?: boolean;
  n: string;
  c: string;
  hp: number;
  v: number;
  trav: number;
  cool: number;
  apMax: number;
  heMax: number;
  shell: number;
  pen: number;
  openTop?: boolean;
  casemate?: boolean;
  maxTraverseArc?: number;
  barrelReach?: number;
  gunHeight?: number;
}

export const getFaction = (side: number | null): 0 | 1 => (side === 1 || side === 3 || side === 4 ? 1 : 0);
export const isSovietVehicle = (side: number | null): boolean => side === 5 || side === 6;

export const T: readonly TankSpec[] = [
  {
    faction: 0,
    theater: 'west',
    n: 'Sherman 75',
    c: '#59622f',
    hp: 3,
    v: 1.15,
    trav: 0.0072,
    cool: 300,
    apMax: 55,
    heMax: 35,
    shell: 34,
    pen: 68,
    barrelReach: 25,
    gunHeight: 23,
  },
  {
    faction: 1,
    theater: 'both',
    n: 'Panzer IV',
    c: '#b09a5c',
    hp: 4,
    v: 1.05,
    trav: 0.0048,
    cool: 360,
    apMax: 52,
    heMax: 35,
    shell: 42,
    pen: 78,
    barrelReach: 38,
    gunHeight: 22,
  },
  {
    faction: 0,
    theater: 'west',
    n: 'M18 Hellcat',
    c: '#525b2e',
    hp: 2,
    v: 1.72,
    trav: 0.0095,
    cool: 270,
    apMax: 45,
    heMax: 25,
    shell: 44,
    pen: 86,
    openTop: true,
    barrelReach: 33,
    gunHeight: 20,
  },
  {
    faction: 1,
    theater: 'both',
    n: 'StuG III G',
    c: '#ab9558',
    hp: 4,
    v: 1.16,
    trav: 0.0042,
    cool: 315,
    apMax: 54,
    heMax: 30,
    shell: 42,
    pen: 82,
    casemate: true,
    maxTraverseArc: 0.21,
    barrelReach: 35,
    gunHeight: 16,
  },
  {
    faction: 1,
    theater: 'east',
    n: 'Tiger Ausf. H1',
    c: '#9e8e5c',
    hp: 5,
    v: 0.94,
    trav: 0.0043,
    cool: 390,
    apMax: 58,
    heMax: 34,
    shell: 48,
    pen: 128,
    barrelReach: 44,
    gunHeight: 24,
  },
  {
    faction: 0,
    theater: 'east',
    soviet: true,
    n: 'T-34/76',
    c: '#495a36',
    hp: 3,
    v: 1.38,
    trav: 0.0068,
    cool: 315,
    apMax: 52,
    heMax: 30,
    shell: 38,
    pen: 76,
    barrelReach: 30,
    gunHeight: 21,
  },
  {
    faction: 0,
    theater: 'east',
    soviet: true,
    n: 'KV-1',
    c: '#455433',
    hp: 5,
    v: 0.88,
    trav: 0.0046,
    cool: 360,
    apMax: 54,
    heMax: 36,
    shell: 37,
    pen: 74,
    barrelReach: 31,
    gunHeight: 23,
  },
];

export const ARM: readonly (readonly [number, number, number])[] = [
  [48, 36, 34],   // Sherman 75
  [55, 30, 22],   // Panzer IV
  [22, 16, 14],   // M18 Hellcat
  [66, 36, 26],   // StuG III G
  [100, 80, 80],  // Tiger Ausf. H1
  [64, 48, 42],   // T-34/76 (blindaje inclinado efectivo)
  [84, 75, 70],   // KV-1 pesado
];

export const MATCH_DURATION_FRAMES = 2700 * 60; // 45 minutos de operación completa con ciclo día/noche y vivac

export interface OperationMapDef {
  id: 'normandy_vire' | 'carentan_marshes' | 'kursk_steppe' | 'kharkov_winter';
  theater: 'west' | 'east';
  name: string;
  subtitle: string;
  dateLabel: string;
  storyBrief: string;
  nextMapId: 'normandy_vire' | 'carentan_marshes' | 'kursk_steppe' | 'kharkov_winter';
  winter?: boolean;
  skyTop: string;
  skyMid: string;
  skyLow: string;
  groundTop: string;
  groundMid: string;
  groundLow: string;
  hazeRgb: string;
  hillFar: string;
  hillNear: string;
  groundPalette: readonly string[];
  riverWater: string;
  riverBank: string;
  roadColor: string;
  treeLeafDark: string;
  treeLeafLight: string;
  houseWall: string;
  houseRoof: string;
}

export const OPERATION_MAPS: Record<OperationMapDef['id'], OperationMapDef> = {
  normandy_vire: {
    id: 'normandy_vire',
    theater: 'west',
    name: 'Valle del Vire · Normandía',
    subtitle: 'Setos del bocage y puentes de piedra',
    dateLabel: 'Julio 1944 · Frente Occidental',
    storyBrief: 'Tu pelotón de 5 tanques debe abrir brecha sobre el río Vire y mantener unidos a los compañeros entre los setos.',
    nextMapId: 'carentan_marshes',
    skyTop: '#5a666d',
    skyMid: '#7d888d',
    skyLow: '#adb4b4',
    groundTop: '#5a6042',
    groundMid: '#4c5231',
    groundLow: '#393e23',
    hazeRgb: '173,180,180',
    hillFar: '#7f8987',
    hillNear: '#606d58',
    groundPalette: ['#525e34', '#4d5830', '#586238', '#4a552f', '#555d35', '#4f5732'],
    riverWater: '#2d4b58',
    riverBank: '#5c553b',
    roadColor: '#7a7058',
    treeLeafDark: '#2c3c20',
    treeLeafLight: '#495f34',
    houseWall: '#b2a68d',
    houseRoof: '#6e4535',
  },
  carentan_marshes: {
    id: 'carentan_marshes',
    theater: 'west',
    name: 'Pantanos de Carentan',
    subtitle: 'Calzadas brumosas y emboscadas al alba',
    dateLabel: 'Agosto 1944 · Frente Occidental',
    storyBrief: 'Niebla húmeda sobre las marismas francesas. Los puentes son cuellos de botella mortales; nadie se queda atrás.',
    nextMapId: 'normandy_vire',
    skyTop: '#4c5963',
    skyMid: '#717f86',
    skyLow: '#a5b0b2',
    groundTop: '#4e5841',
    groundMid: '#3f4a33',
    groundLow: '#2f3825',
    hazeRgb: '162,175,178',
    hillFar: '#6e7c7d',
    hillNear: '#4d5e4e',
    groundPalette: ['#485536', '#3f4c31', '#505b3c', '#3d492d', '#495439', '#434d33'],
    riverWater: '#25424c',
    riverBank: '#514d38',
    roadColor: '#6d6755',
    treeLeafDark: '#24351e',
    treeLeafLight: '#3c522f',
    houseWall: '#a39c88',
    houseRoof: '#58483c',
  },
  kursk_steppe: {
    id: 'kursk_steppe',
    theater: 'east',
    name: 'Estepa de Kursk · Ciudadela',
    subtitle: 'Praderas abiertas de verano · Tiger H1 vs T-34 y KV-1',
    dateLabel: 'Julio 1943 · Frente Oriental',
    storyBrief: 'Nueva historia en el Frente Oriental: tu Tiger Ausf. H1 lidera una sección pesada contra oleadas de T-34 y KV-1 en el saliente de Kursk.',
    nextMapId: 'kharkov_winter',
    skyTop: '#566d80',
    skyMid: '#8a9ba3',
    skyLow: '#cabda2',
    groundTop: '#766b41',
    groundMid: '#645b35',
    groundLow: '#4e4728',
    hazeRgb: '201,188,162',
    hillFar: '#9a937c',
    hillNear: '#79724e',
    groundPalette: ['#71683d', '#686037', '#7b7143', '#615932', '#6f663b', '#756b40'],
    riverWater: '#2e515c',
    riverBank: '#746343',
    roadColor: '#8d7b58',
    treeLeafDark: '#384623',
    treeLeafLight: '#5a6a35',
    houseWall: '#a6967a',
    houseRoof: '#5c4b39',
  },
  kharkov_winter: {
    id: 'kharkov_winter',
    theater: 'east',
    name: 'Río Donets · Járkov Invierno',
    subtitle: 'Nieve helada, bosques de abedul y acero congelado',
    dateLabel: 'Febrero 1943 · Frente Oriental',
    storyBrief: 'El invierno ruso cala hasta los huesos. Protege a tu sección entre la nieve y cruza el Donets frente a blindados soviéticos.',
    nextMapId: 'kursk_steppe',
    winter: true,
    skyTop: '#64727d',
    skyMid: '#96a2ab',
    skyLow: '#cdd5da',
    groundTop: '#c4ccd0',
    groundMid: '#adb7bc',
    groundLow: '#8e999f',
    hazeRgb: '204,212,218',
    hillFar: '#9faab0',
    hillNear: '#859197',
    groundPalette: ['#c8d0d4', '#bcc6cb', '#cfd6d9', '#b5c0c6', '#c2cbd0', '#aeb8be'],
    riverWater: '#344c59',
    riverBank: '#8a8f8c',
    roadColor: '#7a776c',
    treeLeafDark: '#2b392c',
    treeLeafLight: '#5a695c',
    houseWall: '#8f8779',
    houseRoof: '#b8c1c6',
  },
};

export const STATION_ORDER = ['commander', 'gunner', 'loader', 'driver', 'radio'] as const;

export const STATION_INFO: Record<
  (typeof STATION_ORDER)[number],
  { label: string; short: string; advantage: string }
> = {
  commander: {
    label: 'Comandante',
    short: 'CMD',
    advantage: 'Cúpula 360°, binoculares (B), escotilla (H) y +20% detección',
  },
  gunner: {
    label: 'Artillero',
    short: 'ART',
    advantage: '+35% giro de torreta, mira óptica precisa y menor dispersión',
  },
  loader: {
    label: 'Cargador',
    short: 'CRG',
    advantage: '+32% velocidad de recarga y cambio rápido AP/HE (R)',
  },
  driver: {
    label: 'Conductor',
    short: 'CND',
    advantage: 'Conducción WASD directa, +18% velocidad y giro ágil del chasis',
  },
  radio: {
    label: 'Radio Operador',
    short: 'RAD',
    advantage: 'Ametralladora frontal (F/G) y detección aliada en Mapa del Frente',
  },
};

export const PLATOON_PRESETS = {
  us: [
    { id: 'p0', callsign: 'Águila-1', commanderName: 'Sgto. Miller (Tú)', bio: 'Líder de sección blindada', isPlayer: true },
    { id: 'p1', callsign: 'Águila-2', commanderName: 'Cabo Cole', bio: 'Veterano de África, siempre cubre tu flanco izquierdo' },
    { id: 'p2', callsign: 'Águila-3', commanderName: 'Sgto. Kowalski', bio: 'Bromea en cada descanso, pulso de acero bajo fuego' },
    { id: 'p3', callsign: 'Águila-4', commanderName: 'Cabo Morales', bio: 'Mecánico obsesivo; lleva fotos de su familia en el visor' },
    { id: 'p4', callsign: 'Águila-5', commanderName: 'Sgto. Ward', bio: 'El más joven del pelotón, dispara antes que nadie' },
  ],
  german_west: [
    { id: 'p0', callsign: 'Lobo-1', commanderName: 'Fw. Brandt (Tú)', bio: 'Comandante de sección Panzer', isPlayer: true },
    { id: 'p1', callsign: 'Lobo-2', commanderName: 'Uffz. Richter', bio: 'Sereno y metódico, nunca abandona la formación' },
    { id: 'p2', callsign: 'Lobo-3', commanderName: 'Fw. Bauer', bio: 'Viejo amigo de instrucción; protege tu retaguardia' },
    { id: 'p3', callsign: 'Lobo-4', commanderName: 'Gefr. Weber', bio: 'Apunta a larga distancia con calma absoluta' },
    { id: 'p4', callsign: 'Lobo-5', commanderName: 'Uffz. Hoffmann', bio: 'Recién casado antes del despliegue; siempre optimista' },
  ],
  german_east: [
    { id: 'p0', callsign: 'Tiger-101', commanderName: 'Lt. Falke (Tú)', bio: 'Comandante de Tiger Ausf. H1 · s.Pz.Abt. 503', isPlayer: true },
    { id: 'p1', callsign: 'Tiger-102', commanderName: 'Fw. Becker', bio: 'Tu hombre de confianza desde Járkov; blindaje hermano' },
    { id: 'p2', callsign: 'Tiger-103', commanderName: 'Uffz. Lindner', bio: 'Silencioso y leal, siempre flanquea junto a ti' },
    { id: 'p3', callsign: 'Tiger-104', commanderName: 'Fw. Krüger', bio: 'Experto contra KV-1; comparte su café en cada vivac' },
    { id: 'p4', callsign: 'Tiger-105', commanderName: 'Uffz. Vogel', bio: 'El benjamín de la compañía, admira a toda la sección' },
  ],
  soviet: [
    { id: 'p0', callsign: 'Estrella-1', commanderName: 'Tte. Volkov (Tú)', bio: 'Jefe de pelotón de la Guardia', isPlayer: true },
    { id: 'p1', callsign: 'Estrella-2', commanderName: 'Sgto. Morozov', bio: 'Herrero de los Urales, empuja sin miedo al frente' },
    { id: 'p2', callsign: 'Estrella-3', commanderName: 'Sgto. Orlov', bio: 'Toca el acordeón en el campamento tras cada combate' },
    { id: 'p3', callsign: 'Estrella-4', commanderName: 'Cabo Petrov', bio: 'Conduce su T-34 al límite para salvar a los heridos' },
    { id: 'p4', callsign: 'Estrella-5', commanderName: 'Sgto. Sokolov', bio: 'Hermano menor de un tanquista caído en Stalingrado' },
  ],
} as const;

export const CREW_NAMES = {
  us: { commander: 'Sgto. Miller', gunner: 'Cabo Davis', loader: 'Sold. Brooks', driver: 'Cabo Reed', radio: 'Sold. Ortiz' },
  german_west: { commander: 'Fw. Brandt', gunner: 'Uffz. Keller', loader: 'Gefr. Klein', driver: 'Gefr. Schulz', radio: 'Funk. Weiss' },
  german_east: { commander: 'Lt. Falke', gunner: 'Uffz. Meier', loader: 'Gefr. Braun', driver: 'Uffz. König', radio: 'Funk. Stein' },
  soviet: { commander: 'Tte. Volkov', gunner: 'Sgto. Ivanov', loader: 'Sold. Kozlov', driver: 'Cabo Smirnov', radio: 'Sold. Lebedev' },
} as const;

export const CREW_LOSS_GRIEF: readonly string[] = [
  '¡No! {callsign} ha caído... {name} no logró salir.',
  'Maldita sea... perdimos a {callsign}. ¡Manténganse juntos por {name}!',
  '{callsign} está ardiendo... silencio en la radio. No olvidaremos a {name}.',
  '¡Han destruido a {callsign}! Reagrupen la sección, que no caiga nadie más.',
];

export const CREW_BOND_BANTER: readonly string[] = [
  '«Mientras el pelotón siga unido, volveremos a casa todos.»',
  '«Buen avance, jefe. {callsign} cubre tu flanco.»',
  '«La tripulación confía en ti. Mantengamos la velocidad de columna.»',
  '«Si ves humo al horizonte, avisa por radio antes de cruzar el puente.»',
];

export const ORDERS: readonly [string, string, string][] = [
  ['▲ ADELANTE', 'Driver, move out!', 'Panzer, marsch!'],
  ['▼ ATRÁS / RETROCEDE', 'Driver, reverse!', 'Rückwärts!'],
  ['↷ GIRA DERECHA', 'Driver, right!', 'Nach rechts!'],
  ['↶ GIRA IZQUIERDA', 'Driver, left!', 'Nach links!'],
  ['◇ ANGULA EL TANQUE', 'Angle the tank!', 'Panzer anwinkeln!'],
  ['⏹️ PARA / ALTO', 'Stop, stop!', 'Halt! Halt!'],
  ['▤ FORMACIÓN FILA (CERCA)', 'Nearby tanks, column on me!', 'Panzer in der Nähe, Reihe!'],
  ['═ FORMACIÓN LÍNEA (CERCA)', 'Nearby tanks, line abreast!', 'Panzer in der Nähe, Linie!'],
  ['🪖 INFANTERÍA CERCA', 'Nearby infantry, cover my tank!', 'Infanterie hier, hinter den Panzer!'],
];

export const CREW: Record<string, [string[], string[]]> = {
  fire: [
    ['Fire!', 'On the way!', 'Send it!'],
    ['Feuer!', 'Abgeschossen!', 'Schuss!'],
  ],
  load: [
    ['Loading!', 'Next round up!', 'Reloading!'],
    ['Lade!', 'Nachladen!', 'Nächste Granate!'],
  ],
  ready: [
    ['Up!', 'Ready to fire!', 'Loaded and ready!'],
    ['Fertig!', 'Geladen!', 'Rohr frei!'],
  ],
  ap: [['AP, loading!', 'Armor piercing up!'], ['Panzergranate, laden!', 'Pzgr geladen!']],
  he: [['HE, loading!', 'High explosive up!'], ['Sprenggranate, laden!', 'Sprgr geladen!']],
  kill: [
    ['Target destroyed!', 'Got him, he is burning!', 'Scratch one enemy tank!'],
    ['Ziel vernichtet!', 'Treffer, er brennt!', 'Ausgeschaltet!'],
  ],
  hit: [
    ['We are hit!', 'Contact! That shook us!', 'Armor held, stay sharp!'],
    ['Wir sind getroffen!', 'Treffer am Turm!', 'Achtung, Einschlag!'],
  ],
  lost: [
    ['Tank down!', 'We lost one on our flank!', 'Friendly tank hit!'],
    ['Kamerad getroffen!', 'Panzer ausgefallen!', 'Verlust auf der Flanke!'],
  ],
  spot_binoc: [
    ['Target marked! Wingmen, engage!', 'Escorts, light up that target!'],
    ['Ziel markiert! Begleitschutz, Feuer!', 'Anvisiert, alle Rohre dorthin!'],
  ],
};

export interface CrewBanterLine {
  speaker: string;
  en: string;
  de: string;
  es: string;
}

export const CREW_CHECK_BANTER: readonly CrewBanterLine[] = [
  {
    speaker: 'Comandante',
    en: 'Everyone still in one piece down there? Sound off!',
    de: 'Alles in Ordnung da unten? Meldung!',
    es: '¿Todos enteros ahí abajo? ¡Reportad!',
  },
  {
    speaker: 'Artillero',
    en: 'Still breathing, boss. Sight is dusty, turret rings clean.',
    de: 'Alles klar, Herr Leutnant. Optik sauber, Turm dreht.',
    es: 'Todo en orden, jefe. Mira intacta y torreta operativa.',
  },
  {
    speaker: 'Cargador',
    en: 'Bruised my knuckles on the breech, but I can still sling shells!',
    de: 'Etwas Staub geschluckt, aber die Granaten sitzen noch!',
    es: 'Me raspé un nudillo, pero sigo cargando proyectiles.',
  },
  {
    speaker: 'Conductor',
    en: 'Teeth rattled a bit, clutch is fine—say the word and I floor it.',
    de: 'Motor brummt weiter, Kupplung hält. Bereit für Ihren Befehl.',
    es: 'El motor ruge bien; dime cuándo y pisamos a fondo.',
  },
];

export const CREW_IDLE_BANTER: readonly CrewBanterLine[] = [
  {
    speaker: 'Cargador',
    en: 'Does anyone have dry cigarettes or just warm canteen water?',
    de: 'Hat jemand noch echten Kaffee oder nur warmes Feldflaschenwasser?',
    es: '¿Alguien tiene café decente o solo agua tibia de cantimplora?',
  },
  {
    speaker: 'Conductor',
    en: 'Keep it moving—every hedgerow in Normandy hides something.',
    de: 'Augen auf, hinter jeder Hecke könnte eine Pak stehen.',
    es: 'Ojos abiertos, detrás de cada seto puede haber un antitanque.',
  },
  {
    speaker: 'Artillero',
    en: 'Remember, loader: brass end goes to the rear, pointy end to the enemy.',
    de: 'Merke, Ladeschütze: die Spitze zeigt nach vorn zum Feind.',
    es: 'Recuerda, cargador: la punta va hacia el enemigo, no al revés.',
  },
  {
    speaker: 'Comandante',
    en: 'All quiet for a second—check optics and keep the radio clear.',
    de: 'Kurz ruhig hier—Optik prüfen und Funkdisziplin halten.',
    es: 'Un segundo de calma: revisad miras y mantened libre la radio.',
  },
  {
    speaker: 'Cargador',
    en: 'Next bridge we cross, the driver owes us hot stew.',
    de: 'Nach der nächsten Brücke schuldet uns der Fahrer eine warme Suppe.',
    es: 'Tras cruzar el próximo puente, el conductor invita la cena.',
  },
  {
    speaker: 'Conductor',
    en: 'You buy the fuel for this beast and I will buy the stew!',
    de: 'Wenn du den Sprit für diesen Stahlkoloss besorgst, abgemacht!',
    es: '¡Si consigues combustible para esta bestia, trato hecho!',
  },
];

export interface GroupDef {
  id: 'ALPHA' | 'BRAVO' | 'CHARLIE' | 'DELTA' | 'ECHO';
  name: string;
  div: string;
  shortDiv: string;
  germanDiv: string;
  germanShortDiv: string;
  sovietDiv: string;
  sovietShortDiv: string;
  code: string;
  shape: 'shield' | 'diamond' | 'circle';
  color: string;
  fill: string;
  accent: string;
  defaultBridge: 'N' | 'C' | 'S';
}

export const GROUP_DEFS: readonly GroupDef[] = [
  {
    id: 'ALPHA',
    name: 'Alpha',
    div: '2nd Armored "Hell on Wheels"',
    shortDiv: '2nd Armd',
    germanDiv: 'Panzer-Lehr-Division',
    germanShortDiv: 'Pz.Lehr',
    sovietDiv: '1st Guards Tank Army',
    sovietShortDiv: '1st Gds',
    code: '1A',
    shape: 'shield',
    color: '#2563eb',
    fill: '#1e3a8a',
    accent: '#facc15',
    defaultBridge: 'N',
  },
  {
    id: 'BRAVO',
    name: 'Bravo',
    div: '3rd Armored "Spearhead"',
    shortDiv: '3rd Armd',
    germanDiv: '21. Panzer-Division',
    germanShortDiv: '21. Pz',
    sovietDiv: '5th Guards Tank Army',
    sovietShortDiv: '5th Gds',
    code: '2B',
    shape: 'diamond',
    color: '#16a34a',
    fill: '#14532d',
    accent: '#f8fafc',
    defaultBridge: 'C',
  },
  {
    id: 'CHARLIE',
    name: 'Charlie',
    div: '1st Infantry "Big Red One"',
    shortDiv: '1st Inf',
    germanDiv: '2. Panzer-Division',
    germanShortDiv: '2. Pz',
    sovietDiv: '2nd Guards "Tatsinskaya"',
    sovietShortDiv: '2nd Gds',
    code: '3C',
    shape: 'circle',
    color: '#d97706',
    fill: '#78350f',
    accent: '#fef08a',
    defaultBridge: 'S',
  },
  {
    id: 'DELTA',
    name: 'Delta',
    div: '4th Armored "Breakthrough"',
    shortDiv: '4th Armd',
    germanDiv: '116. Panzer-Division',
    germanShortDiv: '116. Pz',
    sovietDiv: '29th Tank Corps',
    sovietShortDiv: '29th Tk',
    code: '4D',
    shape: 'shield',
    color: '#9333ea',
    fill: '#581c87',
    accent: '#e9d5ff',
    defaultBridge: 'C',
  },
  {
    id: 'ECHO',
    name: 'Echo',
    div: '29th Infantry "Blue & Gray"',
    shortDiv: '29th Inf',
    germanDiv: '12. SS-Panzer "HJ"',
    germanShortDiv: '12. Pz',
    sovietDiv: '18th Tank Corps',
    sovietShortDiv: '18th Tk',
    code: '5E',
    shape: 'diamond',
    color: '#0891b2',
    fill: '#164e63',
    accent: '#cffafe',
    defaultBridge: 'N',
  },
];

// Legacy Zone interface preserved for compatibility
export interface Zone {
  id: 'C' | 'B' | 'D';
  x: number;
  y: number;
  r: number;
  owner: number;
  prog: number;
  mgCool?: number;
  garrison?: number;
}

export const camps = [
  { x: 2400, y: 33600, german: false },
  { x: 33600, y: 2400, german: true },
] as const;

// Río central diagonal (NO -> SE) parametrizado por mapa para que cada operación tenga su propia geografía
export const RIVER_HALF_W = 140;

interface RiverProfile {
  amp1: number;
  freq1: number;
  amp2: number;
  freq2: number;
  phase: number;
  bridgeS: readonly [number, number, number];
  bridgeNames: readonly [string, string, string];
  hillScale: number;
  hillFreq: number;
  treeDensity: number;
  hedgeDensity: number;
  foliageTones: readonly string[];
}

const MAP_PROFILES: Record<OperationMapDef['id'], RiverProfile> = {
  normandy_vire: {
    amp1: 1050,
    freq1: 0.00038,
    amp2: 520,
    freq2: 0.00017,
    phase: 0,
    bridgeS: [8800, 18000, 27200],
    bridgeNames: ['Puente Norte (Vire)', 'Puente Central', 'Puente Sur'],
    hillScale: 3.6,
    hillFreq: 1.0,
    treeDensity: 1.0,
    hedgeDensity: 1.0,
    foliageTones: ['#233618', '#2b401c', '#324820', '#1f3015', '#384d25'],
  },
  carentan_marshes: {
    amp1: 1580,
    freq1: 0.00028,
    amp2: 860,
    freq2: 0.00014,
    phase: 1.25,
    bridgeS: [7400, 17400, 28600],
    bridgeNames: ['Calzada Norte', 'Puente de Carentan', 'Calzada Sur'],
    hillScale: 1.8,
    hillFreq: 0.82,
    treeDensity: 0.85,
    hedgeDensity: 1.12,
    foliageTones: ['#1f311a', '#263a20', '#2d4225', '#1b2b16', '#334828'],
  },
  kursk_steppe: {
    amp1: 680,
    freq1: 0.00024,
    amp2: 390,
    freq2: 0.00011,
    phase: 2.2,
    bridgeS: [9600, 16800, 26400],
    bridgeNames: ['Vado Norte (Psel)', 'Puente Prokhorovka', 'Puente Sur'],
    hillScale: 4.3,
    hillFreq: 0.68,
    treeDensity: 0.42,
    hedgeDensity: 0.35,
    foliageTones: ['#3b4922', '#4a5728', '#5c6430', '#33401e', '#656936'],
  },
  kharkov_winter: {
    amp1: 1680,
    freq1: 0.00044,
    amp2: 640,
    freq2: 0.00021,
    phase: -0.85,
    bridgeS: [8000, 19200, 27600],
    bridgeNames: ['Puente Donets Norte', 'Avenida Járkov', 'Puente Donets Sur'],
    hillScale: 4.1,
    hillFreq: 1.15,
    treeDensity: 0.82,
    hedgeDensity: 0.62,
    foliageTones: ['#2b3a2e', '#36463a', '#485a4e', '#243127', '#89989e'],
  },
};

let activeMapLayoutId: OperationMapDef['id'] = 'normandy_vire';
let activeProfile: RiverProfile = MAP_PROFILES.normandy_vire;

export const getActiveMapLayoutId = (): OperationMapDef['id'] => activeMapLayoutId;

export const riverMeander = (s: number): number =>
  Math.sin(s * activeProfile.freq1 + activeProfile.phase) * activeProfile.amp1 +
  Math.cos(s * activeProfile.freq2 - activeProfile.phase * 0.5) * activeProfile.amp2;

export const riverSignedOffset = (x: number, y: number): number =>
  (x - y + riverMeander((x + y) * 0.5)) / Math.SQRT2;

export const riverCenterAt = (s: number): { x: number; y: number; angle: number } => {
  const m = riverMeander(s);
  const dm =
    activeProfile.amp1 * activeProfile.freq1 * Math.cos(s * activeProfile.freq1 + activeProfile.phase) -
    activeProfile.amp2 * activeProfile.freq2 * Math.sin(s * activeProfile.freq2 - activeProfile.phase * 0.5);
  const tangAngle = Math.atan2(1 + 0.5 * dm, 1 - 0.5 * dm);
  return {
    x: s - m * 0.5,
    y: s + m * 0.5,
    angle: tangAngle - Math.PI / 2,
  };
};

export interface BridgeSpec {
  id: 'N' | 'C' | 'S';
  name: string;
  s: number;
  x: number;
  y: number;
  angle: number;
  length: number;
  width: number;
}

export const BRIDGE_SPECS: BridgeSpec[] = [];

export function isOnBridgeSpec(
  x: number,
  y: number,
  bridges?: readonly { id: string; x: number; y: number; angle: number; length: number; width: number; destroyed: boolean }[],
  allowDestroyed = false
): boolean {
  const list = bridges || BRIDGE_SPECS.map((b) => ({ ...b, destroyed: false }));
  for (const b of list) {
    if (!allowDestroyed && b.destroyed) continue;
    const dx = x - b.x;
    const dy = y - b.y;
    const ca = Math.cos(b.angle);
    const sa = Math.sin(b.angle);
    const lx = dx * ca + dy * sa;
    const ly = -dx * sa + dy * ca;
    if (Math.abs(lx) <= b.length * 0.5 + 16 && Math.abs(ly) <= b.width * 0.5 + 10) {
      return true;
    }
  }
  return false;
}

export function isImpassableRiver(
  x: number,
  y: number,
  bridges?: readonly { id: string; x: number; y: number; angle: number; length: number; width: number; destroyed: boolean }[]
): boolean {
  if (Math.abs(riverSignedOffset(x, y)) >= RIVER_HALF_W) return false;
  return !isOnBridgeSpec(x, y, bridges, false);
}

const bridgeApproach = (idx: number, dist: number): [number, number] => {
  const b = BRIDGE_SPECS[idx];
  return [b.x + Math.cos(b.angle) * dist, b.y + Math.sin(b.angle) * dist];
};

export type RoadPoint = [number, number];

export const roads: RoadPoint[][] = [];

export const segDistRaw = (x: number, y: number, [ax, ay]: RoadPoint, [bx, by]: RoadPoint): number => {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(x - ax, y - ay);
  const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / lenSq));
  return Math.hypot(x - ax - dx * k, y - ay - dy * k);
};

export function nearestRoadInfo(x: number, y: number): { dist: number; nx: number; ny: number } {
  let bestDist = Infinity;
  let awayX = 1;
  let awayY = 0;
  for (const rd of roads) {
    for (let i = 1; i < rd.length; i++) {
      const [ax, ay] = rd[i - 1];
      const [bx, by] = rd[i];
      const dx = bx - ax;
      const dy = by - ay;
      const lenSq = dx * dx + dy * dy;
      const k = lenSq > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / lenSq)) : 0;
      const px = ax + dx * k;
      const py = ay + dy * k;
      const d = Math.hypot(x - px, y - py);
      if (d < bestDist) {
        bestDist = d;
        if (d > 0.001) {
          awayX = (x - px) / d;
          awayY = (y - py) / d;
        } else {
          const segLen = Math.hypot(dx, dy) || 1;
          awayX = -dy / segLen;
          awayY = dx / segLen;
        }
      }
    }
  }
  return { dist: bestDist, nx: awayX, ny: awayY };
}

export function minRoadDist(x: number, y: number): number {
  return nearestRoadInfo(x, y).dist;
}

const RAW_HOUSES_BY_MAP: Record<OperationMapDef['id'], readonly [number, number, number, number, number, number][]> = {
  normandy_vire: [
    [-340, 140, 8.6, 5.2, 10.4, 0.1],
    [-280, 210, 9.0, 5.5, 10.0, -0.15],
    [-410, 250, 8.2, 4.8, 9.6, 0.2],
    [280, -210, 9.4, 5.4, 10.8, -0.1],
    [350, -140, 8.2, 5.0, 9.2, 0.25],
    [410, -250, 8.8, 5.2, 9.8, -0.2],
    [-1180, -820, 8.8, 5.1, 9.8, 0.12],
    [-1120, -740, 8.4, 4.9, 9.4, -0.15],
    [-740, -1180, 9.0, 5.2, 10.0, 0.08],
    [-810, -1250, 8.5, 4.9, 9.5, -0.2],
    [740, 1180, 8.8, 5.2, 9.8, -0.12],
    [820, 1250, 9.1, 5.4, 10.2, 0.15],
    [1160, 780, 8.4, 4.8, 9.4, -0.18],
    [1240, 860, 8.9, 5.1, 9.9, 0.1],
    [-920, 620, 9.0, 5.1, 10.0, 0.14],
    [-960, 920, 8.6, 5.0, 9.5, -0.22],
    [-620, 1120, 8.8, 5.1, 9.8, 0.18],
    [-1240, 420, 9.2, 5.3, 10.0, -0.15],
    [-440, 740, 9.0, 5.2, 9.8, 0.2],
    [-1380, 1140, 8.8, 5.1, 9.6, 0.12],
    [620, -1120, 8.6, 5.0, 9.6, -0.18],
    [920, -620, 9.1, 5.2, 10.0, 0.12],
    [960, -920, 8.5, 4.9, 9.4, -0.2],
    [1240, -420, 9.0, 5.2, 10.0, 0.08],
    [440, -740, 8.5, 4.9, 9.4, -0.12],
    [1380, -1140, 9.4, 5.4, 10.2, 0.05],
    [-520, -120, 8.8, 5.1, 9.6, -0.1],
    [520, 120, 8.9, 5.1, 9.8, 0.14],
    [-180, 520, 8.4, 4.8, 9.2, -0.18],
    [180, -520, 8.7, 5.0, 9.6, -0.14],
  ],
  carentan_marshes: [
    // Pueblo compacto junto a la calzada central de Carentan
    [-390, 90, 9.2, 5.4, 10.2, 0.08],
    [-310, 165, 9.6, 5.8, 10.6, -0.05],
    [-450, 210, 8.5, 5.0, 9.4, 0.18],
    [-260, 290, 8.8, 5.2, 9.8, -0.14],
    [250, -170, 9.5, 5.6, 10.4, -0.08],
    [340, -240, 9.0, 5.2, 9.8, 0.12],
    [430, -120, 8.6, 5.0, 9.4, -0.16],
    [190, -310, 8.8, 5.1, 9.6, 0.06],
    // Granjas elevadas en diques de marisma
    [-1320, -680, 9.0, 5.2, 10.0, 0.2],
    [-1240, -600, 8.4, 4.8, 9.2, -0.1],
    [-820, -1280, 9.1, 5.3, 9.9, 0.12],
    [-1080, 320, 8.9, 5.1, 9.8, -0.22],
    [-1160, 840, 9.4, 5.4, 10.2, 0.15],
    [-760, 1240, 8.6, 5.0, 9.5, -0.08],
    [-540, 860, 8.8, 5.1, 9.6, 0.24],
    [840, 1260, 9.0, 5.2, 10.0, -0.12],
    [1260, 680, 8.5, 4.9, 9.4, 0.18],
    [1340, 760, 9.2, 5.3, 10.1, -0.06],
    [760, -1240, 8.8, 5.0, 9.8, 0.14],
    [1160, -820, 9.3, 5.4, 10.2, -0.18],
    [1080, -320, 8.6, 4.9, 9.4, 0.1],
    [540, -860, 9.0, 5.1, 9.8, -0.15],
    [-1420, 1280, 8.7, 5.0, 9.6, 0.08],
    [1420, -1280, 9.1, 5.2, 10.0, -0.08],
  ],
  kursk_steppe: [
    // Aldea soviética de Prokhorovka / isbas dispersas en la estepa abierta
    [-460, 220, 8.0, 4.4, 9.6, 0.05],
    [-520, 300, 7.8, 4.3, 9.2, -0.12],
    [-380, 340, 8.4, 4.6, 9.8, 0.14],
    [380, -320, 8.6, 4.6, 10.0, -0.1],
    [470, -240, 8.0, 4.4, 9.2, 0.16],
    [530, -350, 8.2, 4.5, 9.6, -0.06],
    // Koljoses / granjas colectivas en las crestas de la estepa
    [-1120, 780, 10.8, 5.0, 12.2, 0.08],
    [-1020, 860, 8.2, 4.4, 9.4, -0.1],
    [-820, 1260, 9.6, 4.8, 11.0, 0.12],
    [1120, -780, 10.8, 5.0, 12.2, -0.08],
    [1020, -860, 8.2, 4.4, 9.4, 0.1],
    [820, -1260, 9.6, 4.8, 11.0, -0.12],
    // Puestos en flancos norte y sur
    [-1240, -680, 8.4, 4.5, 9.6, 0.18],
    [-680, -1240, 8.6, 4.6, 9.8, -0.14],
    [680, 1240, 8.6, 4.6, 9.8, 0.14],
    [1240, 680, 8.4, 4.5, 9.6, -0.18],
    [-640, -180, 8.2, 4.4, 9.2, 0.08],
    [640, 180, 8.2, 4.4, 9.2, -0.08],
  ],
  kharkov_winter: [
    // Suburbio industrial de Járkov (bloques grandes nevados junto a la avenida central)
    [-360, 180, 11.2, 6.8, 12.0, 0.04],
    [-250, 260, 10.4, 6.4, 11.4, -0.04],
    [-460, 280, 9.8, 5.9, 10.6, 0.08],
    [-330, 380, 9.4, 5.6, 10.2, -0.08],
    [-540, 170, 9.2, 5.5, 10.0, 0.12],
    [260, -240, 11.4, 7.0, 12.2, -0.04],
    [370, -160, 10.2, 6.2, 11.2, 0.06],
    [460, -280, 9.8, 5.8, 10.8, -0.1],
    [320, -370, 9.4, 5.6, 10.4, 0.08],
    [540, -180, 9.0, 5.4, 9.8, -0.12],
    // Aldea nevada Donets Norte
    [-1160, -840, 9.2, 5.4, 10.0, 0.1],
    [-1060, -760, 8.6, 5.0, 9.6, -0.12],
    [-860, -1180, 9.0, 5.2, 9.8, 0.06],
    [-760, -1260, 8.8, 5.1, 9.6, -0.14],
    // Aldea nevada Donets Sur
    [860, 1180, 9.2, 5.4, 10.0, -0.1],
    [760, 1260, 8.6, 5.0, 9.6, 0.12],
    [1160, 840, 9.0, 5.2, 9.8, -0.06],
    [1060, 760, 8.8, 5.1, 9.6, 0.14],
    // Depósitos ferroviarios y cabañas en el bosque de abedules
    [-980, 520, 10.6, 5.6, 11.6, 0.08],
    [-860, 1040, 9.0, 5.2, 10.0, -0.16],
    [-1340, 980, 9.4, 5.4, 10.4, 0.12],
    [980, -520, 10.6, 5.6, 11.6, -0.08],
    [860, -1040, 9.0, 5.2, 10.0, 0.16],
    [1340, -980, 9.4, 5.4, 10.4, -0.12],
    [-580, 640, 8.8, 5.0, 9.6, 0.18],
    [580, -640, 8.8, 5.0, 9.6, -0.18],
  ],
};

export const HOUSE_BLUEPRINTS: [number, number, number, number, number, number][] = [];

export type HouseWall = [number, number, number, number] & { hp: number };

export function buildHouses(): HouseWall[] {
  return HOUSE_BLUEPRINTS.map(([x, z, w, _tall, d]) => {
    const h = [nx(x) - (w * NS) / 2, ny(z) - (d * NS) / 2, w * NS, d * NS] as HouseWall;
    h.hp = 2;
    return h;
  });
}

const isInsideHouse = (wx: number, wy: number, pad = 28): boolean =>
  HOUSE_BLUEPRINTS.some(([hx, hz, w, , d]) => {
    const cx = nx(hx);
    const cy = ny(hz);
    return Math.abs(wx - cx) < (w * NS) / 2 + pad && Math.abs(wy - cy) < (d * NS) / 2 + pad;
  });

export function ground(x: number, y: number): number {
  const mx = ((x - MAP_CX) / NS) * activeProfile.hillFreq;
  const mz = ((y - MAP_CY) / NS) * activeProfile.hillFreq;
  const campDist0 = Math.hypot(x - camps[0].x, y - camps[0].y) / 720;
  const campDist1 = Math.hypot(x - camps[1].x, y - camps[1].y) / 720;
  let bridgeFlat = 1;
  for (const br of BRIDGE_SPECS) {
    bridgeFlat = Math.min(bridgeFlat, Math.hypot(x - br.x, y - br.y) / 420);
  }
  const flat = Math.min(1, campDist0, campDist1, bridgeFlat);
  const ph = activeProfile.phase;
  const baseH =
    (Math.sin(mx * 0.0062 + ph) * Math.cos(mz * 0.0062 - ph * 0.6) * 8.2 +
      Math.sin((mx + mz) * 0.0115 + ph * 0.4) * 3.1 +
      Math.cos((mx - mz) * 0.0042 - ph * 0.3) * 5.4) *
    (0.18 + 0.82 * flat) *
    activeProfile.hillScale;

  // Cauce hundido suavemente bajo el río (excepto sobre la calzada de los puentes)
  const rDist = Math.abs(riverSignedOffset(x, y));
  if (rDist < RIVER_HALF_W + 55 && !isOnBridgeSpec(x, y, undefined, true)) {
    const t = Math.max(0, Math.min(1, (RIVER_HALF_W + 55 - rDist) / 95));
    return baseH - t * 14;
  }
  return baseH;
}

export interface TreeProp {
  x: number;
  y: number;
  h: number;
  birch?: boolean;
}

export interface SnowDrift {
  x: number;
  y: number;
  r: number;
  h: number;
}

const WOODLAND_GROVES_BY_MAP: Record<OperationMapDef['id'], readonly [number, number, number, number][]> = {
  normandy_vire: [
    [-620, -340, 1450, 70],
    [-480, 320, 1300, 62],
    [-1280, -280, 1500, 74],
    [-1220, 480, 1400, 68],
    [-240, -640, 1450, 68],
    [260, -680, 1350, 64],
    [-280, 680, 1350, 64],
    [290, 650, 1450, 68],
    [540, -310, 1300, 62],
    [640, 340, 1450, 70],
    [1260, -450, 1450, 70],
    [1240, 310, 1450, 70],
    [-740, -1180, 1400, 62],
    [180, -1240, 1450, 64],
    [820, -1220, 1400, 62],
    [-820, 1220, 1400, 62],
    [-140, 1240, 1450, 64],
    [760, 1180, 1400, 62],
    [-1280, -960, 1350, 58],
    [1280, 960, 1350, 58],
  ],
  carentan_marshes: [
    [-840, -120, 1550, 64],
    [-580, 540, 1480, 58],
    [-1360, 260, 1400, 62],
    [-1020, 1080, 1500, 60],
    [-180, -820, 1400, 56],
    [480, -560, 1500, 62],
    [980, -1080, 1450, 58],
    [1360, -240, 1400, 62],
    [820, 180, 1550, 64],
    [260, 920, 1450, 56],
    [-920, -1040, 1380, 54],
    [920, 1040, 1380, 54],
    [-360, 1360, 1300, 50],
    [360, -1360, 1300, 50],
  ],
  kursk_steppe: [
    // Bosquecillos dispersos en la estepa abierta de Kursk (gran línea de tiro para 88mm y T-34)
    [-980, 420, 1050, 32],
    [-420, 980, 1000, 28],
    [980, -420, 1050, 32],
    [420, -980, 1000, 28],
    [-1260, -520, 1100, 30],
    [1260, 520, 1100, 30],
    [-640, -1120, 950, 26],
    [640, 1120, 950, 26],
    [-220, -580, 820, 22],
    [220, 580, 820, 22],
  ],
  kharkov_winter: [
    // Densos bosques de abedules y pinos nevados rodeando Járkov y el río Donets
    [-760, -240, 1480, 66],
    [-620, 460, 1420, 62],
    [-1260, 140, 1500, 68],
    [-1180, 740, 1440, 62],
    [-340, -760, 1400, 58],
    [340, 760, 1400, 58],
    [760, 240, 1480, 66],
    [620, -460, 1420, 62],
    [1260, -140, 1500, 68],
    [1180, -740, 1440, 62],
    [-880, -1120, 1380, 56],
    [880, 1120, 1380, 56],
    [-220, 1280, 1360, 54],
    [220, -1280, 1360, 54],
  ],
};

const canPlaceFlora = (x: number, y: number, roadPad: number): boolean => {
  if (x < 220 || y < 220 || x > MAP_W - 220 || y > MAP_H - 220) return false;
  if (Math.abs(riverSignedOffset(x, y)) < RIVER_HALF_W + 78) return false;
  if (minRoadDist(x, y) < roadPad) return false;
  if (camps.some((c) => Math.hypot(x - c.x, y - c.y) < 360)) return false;
  if (BRIDGE_SPECS.some((b) => Math.hypot(x - b.x, y - b.y) < 250)) return false;
  if (isInsideHouse(x, y, 30)) return false;
  return true;
};

export const trees: TreeProp[] = [];
export const snowDrifts: SnowDrift[] = [];

export interface GreeneryProp {
  x: number;
  y: number;
  a: number;
  l: number;
  w: number;
  h: number;
  c: string;
}

export const greenery: GreeneryProp[] = [];

function clearObstaclesFromRoads<T extends [number, number, ...unknown[]]>(
  list: T[],
  minRoadClearance = 74
): T[] {
  for (const o of list) {
    let wx = nx(o[0]);
    let wy = ny(o[1]);
    for (let iter = 0; iter < 36; iter++) {
      let moved = false;
      const rInfo = nearestRoadInfo(wx, wy);
      if (rInfo.dist < minRoadClearance) {
        const push = minRoadClearance - rInfo.dist + 8;
        wx += rInfo.nx * push;
        wy += rInfo.ny * push;
        moved = true;
      }
      const rOff = riverSignedOffset(wx, wy);
      if (Math.abs(rOff) < RIVER_HALF_W + 90) {
        const sign = rOff >= 0 ? 1 : -1;
        const push = RIVER_HALF_W + 90 - Math.abs(rOff) + 12;
        wx += sign * Math.SQRT1_2 * push;
        wy -= sign * Math.SQRT1_2 * push;
        moved = true;
      }
      for (const cp of camps) {
        const cd = Math.hypot(wx - cp.x, wy - cp.y);
        if (cd < 380) {
          const ang = cd > 1 ? Math.atan2(wy - cp.y, wx - cp.x) : 0.7;
          wx += Math.cos(ang) * (380 - cd + 8);
          wy += Math.sin(ang) * (380 - cd + 8);
          moved = true;
        }
      }
      for (const br of BRIDGE_SPECS) {
        const bd = Math.hypot(wx - br.x, wy - br.y);
        if (bd < 250) {
          const ang = bd > 1 ? Math.atan2(wy - br.y, wx - br.x) : 0.9;
          wx += Math.cos(ang) * (250 - bd + 8);
          wy += Math.sin(ang) * (250 - bd + 8);
          moved = true;
        }
      }
      if (isInsideHouse(wx, wy, 48)) {
        wx += 58;
        wy += 42;
        moved = true;
      }
      wx = Math.max(400, Math.min(MAP_W - 400, wx));
      wy = Math.max(400, Math.min(MAP_H - 400, wy));
      if (!moved) break;
    }
    o[0] = (wx - MAP_CX) / NS;
    o[1] = (wy - MAP_CY) / NS;
  }
  return list;
}

export const hedgehogs: [number, number, number][] = [];
export const traps: [number, number, number][] = [];
export const barricades: [number, number, number][] = [];
export const trenches: [number, number, number][] = [];
export const hulks: [number, number, number, boolean][] = [];
export const solids: [number, number, number][] = [];

function buildRoadsForMap(mapId: OperationMapDef['id']): RoadPoint[][] {
  if (mapId === 'carentan_marshes') {
    // Calzadas sobre marismas con lazos elevados y desvíos hacia los 3 pasos
    return [
      [
        [camps[0].x, camps[0].y],
        [7200, 29400],
        [12400, 24200],
        bridgeApproach(1, -260),
        [BRIDGE_SPECS[1].x, BRIDGE_SPECS[1].y],
        bridgeApproach(1, 260),
        [23600, 11800],
        [28800, 6600],
        [camps[1].x, camps[1].y],
      ],
      [
        [camps[0].x, camps[0].y],
        [2600, 21800],
        [4400, 11600],
        bridgeApproach(0, -280),
        [BRIDGE_SPECS[0].x, BRIDGE_SPECS[0].y],
        bridgeApproach(0, 280),
        [16400, 2600],
        [camps[1].x, camps[1].y],
      ],
      [
        [camps[0].x, camps[0].y],
        [14600, 33800],
        [24800, 31600],
        bridgeApproach(2, -280),
        [BRIDGE_SPECS[2].x, BRIDGE_SPECS[2].y],
        bridgeApproach(2, 280),
        [33400, 20600],
        [camps[1].x, camps[1].y],
      ],
      [
        [4400, 11600],
        [12400, 24200],
        [24800, 31600],
      ],
      [
        [16400, 2600],
        [23600, 11800],
        [33400, 20600],
      ],
    ];
  }
  if (mapId === 'kursk_steppe') {
    // Autopista recta de tanques en la estepa + amplias rutas de flanqueo blindado
    return [
      [
        [camps[0].x, camps[0].y],
        [10800, 25200],
        bridgeApproach(1, -260),
        [BRIDGE_SPECS[1].x, BRIDGE_SPECS[1].y],
        bridgeApproach(1, 260),
        [25200, 10800],
        [camps[1].x, camps[1].y],
      ],
      [
        [camps[0].x, camps[0].y],
        [5400, 24600],
        [6200, 13400],
        bridgeApproach(0, -280),
        [BRIDGE_SPECS[0].x, BRIDGE_SPECS[0].y],
        bridgeApproach(0, 280),
        [13400, 6200],
        [24600, 5400],
        [camps[1].x, camps[1].y],
      ],
      [
        [camps[0].x, camps[0].y],
        [11400, 30600],
        [22600, 29800],
        bridgeApproach(2, -280),
        [BRIDGE_SPECS[2].x, BRIDGE_SPECS[2].y],
        bridgeApproach(2, 280),
        [29800, 22600],
        [30600, 11400],
        [camps[1].x, camps[1].y],
      ],
      [
        [6200, 13400],
        [10800, 25200],
        [22600, 29800],
      ],
      [
        [13400, 6200],
        [25200, 10800],
        [29800, 22600],
      ],
    ];
  }
  if (mapId === 'kharkov_winter') {
    // Avenida invernal hacia Járkov con circunvalaciones y pasos congelados sobre el Donets
    return [
      [
        [camps[0].x, camps[0].y],
        [8600, 27400],
        [14200, 23600],
        bridgeApproach(1, -260),
        [BRIDGE_SPECS[1].x, BRIDGE_SPECS[1].y],
        bridgeApproach(1, 260),
        [22800, 13400],
        [27400, 8600],
        [camps[1].x, camps[1].y],
      ],
      [
        [camps[0].x, camps[0].y],
        [3800, 26000],
        [3200, 15200],
        bridgeApproach(0, -280),
        [BRIDGE_SPECS[0].x, BRIDGE_SPECS[0].y],
        bridgeApproach(0, 280),
        [11800, 3800],
        [23200, 2800],
        [camps[1].x, camps[1].y],
      ],
      [
        [camps[0].x, camps[0].y],
        [12800, 32600],
        [23800, 32800],
        bridgeApproach(2, -280),
        [BRIDGE_SPECS[2].x, BRIDGE_SPECS[2].y],
        bridgeApproach(2, 280),
        [32800, 23600],
        [32200, 11800],
        [camps[1].x, camps[1].y],
      ],
      [
        [3200, 15200],
        [8600, 27400],
        [23800, 32800],
      ],
      [
        [11800, 3800],
        [27400, 8600],
        [32800, 23600],
      ],
      [
        [8600, 27400],
        bridgeApproach(0, -280),
      ],
      [
        [27400, 8600],
        bridgeApproach(2, 280),
      ],
    ];
  }
  // Default: normandy_vire
  return [
    [
      [camps[0].x, camps[0].y],
      [9200, 26800],
      bridgeApproach(1, -260),
      [BRIDGE_SPECS[1].x, BRIDGE_SPECS[1].y],
      bridgeApproach(1, 260),
      [26800, 9200],
      [camps[1].x, camps[1].y],
    ],
    [
      [2800, 13800],
      bridgeApproach(0, -280),
      [9200, 26800],
      bridgeApproach(2, -280),
      [22600, 33200],
    ],
    [
      [camps[0].x, camps[0].y],
      [3400, 23200],
      [2800, 13800],
    ],
    [
      [camps[0].x, camps[0].y],
      [13600, 33400],
      [22600, 33200],
    ],
    [
      [13400, 2800],
      bridgeApproach(0, 280),
      [26800, 9200],
      bridgeApproach(2, 280),
      [33200, 22200],
    ],
    [
      [camps[1].x, camps[1].y],
      [22600, 2600],
      [13400, 2800],
    ],
    [
      [camps[1].x, camps[1].y],
      [32600, 12800],
      [33200, 22200],
    ],
    [
      bridgeApproach(0, -280),
      [BRIDGE_SPECS[0].x, BRIDGE_SPECS[0].y],
      bridgeApproach(0, 280),
    ],
    [
      bridgeApproach(2, -280),
      [BRIDGE_SPECS[2].x, BRIDGE_SPECS[2].y],
      bridgeApproach(2, 280),
    ],
  ];
}

export function applyOperationMapLayout(mapId: OperationMapDef['id']): void {
  activeMapLayoutId = mapId;
  activeProfile = MAP_PROFILES[mapId] || MAP_PROFILES.normandy_vire;
  const mapSeed =
    mapId === 'normandy_vire' ? 1 : mapId === 'carentan_marshes' ? 2 : mapId === 'kursk_steppe' ? 3 : 4;
  const isWinter = Boolean(OPERATION_MAPS[mapId]?.winter);
  const frac = (v: number) => v - Math.floor(v);

  // 1. Rebuild bridges along the map's unique river meander
  const ids: readonly ('N' | 'C' | 'S')[] = ['N', 'C', 'S'];
  const nextBridges: BridgeSpec[] = ids.map((id, i) => {
    const s = activeProfile.bridgeS[i];
    const pos = riverCenterAt(s);
    return {
      id,
      name: activeProfile.bridgeNames[i],
      s,
      x: pos.x,
      y: pos.y,
      angle: pos.angle,
      length: 340,
      width: 96,
    };
  });
  BRIDGE_SPECS.splice(0, BRIDGE_SPECS.length, ...nextBridges);

  // 2. Rebuild distinct road network
  const nextRoads = buildRoadsForMap(mapId);
  roads.splice(0, roads.length, ...nextRoads);

  // 3. Place map-specific villages & buildings clear of roads, river & bridges
  const rawHouses = RAW_HOUSES_BY_MAP[mapId] || RAW_HOUSES_BY_MAP.normandy_vire;
  const placedHouses: [number, number, number, number, number, number][] = [];
  for (const [bx, bz, w, tall, d, rot] of rawHouses) {
    let wx = nx(bx);
    let wy = ny(bz);
    const hw = (w * NS) / 2;
    const hd = (d * NS) / 2;
    const halfDiag = Math.hypot(hw, hd);
    const roadReq = 54 + halfDiag;

    for (let iter = 0; iter < 40; iter++) {
      let moved = false;
      const rInfo = nearestRoadInfo(wx, wy);
      if (rInfo.dist < roadReq) {
        const push = roadReq - rInfo.dist + 8;
        wx += rInfo.nx * push;
        wy += rInfo.ny * push;
        moved = true;
      }
      const rOff = riverSignedOffset(wx, wy);
      const minRiver = RIVER_HALF_W + 90 + halfDiag;
      if (Math.abs(rOff) < minRiver) {
        const sign = rOff >= 0 ? 1 : -1;
        const push = minRiver - Math.abs(rOff) + 12;
        wx += sign * Math.SQRT1_2 * push;
        wy -= sign * Math.SQRT1_2 * push;
        moved = true;
      }
      for (const cp of camps) {
        const cd = Math.hypot(wx - cp.x, wy - cp.y);
        const minC = 420 + halfDiag;
        if (cd < minC) {
          const ang = cd > 1 ? Math.atan2(wy - cp.y, wx - cp.x) : 0.7;
          wx += Math.cos(ang) * (minC - cd + 10);
          wy += Math.sin(ang) * (minC - cd + 10);
          moved = true;
        }
      }
      for (const br of BRIDGE_SPECS) {
        const bd = Math.hypot(wx - br.x, wy - br.y);
        if (bd < 280 + halfDiag) {
          const ang = bd > 1 ? Math.atan2(wy - br.y, wx - br.x) : 0.8;
          wx += Math.cos(ang) * (280 + halfDiag - bd + 10);
          wy += Math.sin(ang) * (280 + halfDiag - bd + 10);
          moved = true;
        }
      }
      for (const [ox, oz, ow, , od] of placedHouses) {
        const oxw = nx(ox);
        const ozw = ny(oz);
        const minDx = hw + (ow * NS) / 2 + 28;
        const minDy = hd + (od * NS) / 2 + 28;
        if (Math.abs(wx - oxw) < minDx && Math.abs(wy - ozw) < minDy) {
          const ang = Math.atan2(wy - ozw || 1, wx - oxw || 1);
          wx += Math.cos(ang) * 45;
          wy += Math.sin(ang) * 45;
          moved = true;
        }
      }
      wx = Math.max(600, Math.min(MAP_W - 600, wx));
      wy = Math.max(600, Math.min(MAP_H - 600, wy));
      if (!moved) break;
    }

    placedHouses.push([(wx - MAP_CX) / NS, (wy - MAP_CY) / NS, w, tall, d, rot]);
  }
  HOUSE_BLUEPRINTS.splice(0, HOUSE_BLUEPRINTS.length, ...placedHouses);

  // 4. Rebuild woodlands & Russian birch/winter forests
  const nextTrees: TreeProp[] = [];
  const groves = WOODLAND_GROVES_BY_MAP[mapId] || WOODLAND_GROVES_BY_MAP.normandy_vire;
  groves.forEach(([gmx, gmz, radius, count], gIdx) => {
    const cx = nx(gmx);
    const cy = ny(gmz);
    for (let i = 0; i < count; i++) {
      const seed = mapSeed * 1301 + gIdx * 197 + i + 1;
      const ang = frac(Math.sin(seed * 19.31) * 43758.5453) * Math.PI * 2;
      const rad = Math.sqrt(frac(Math.sin(seed * 73.17) * 24634.6345)) * radius;
      const x = cx + Math.cos(ang) * rad;
      const y = cy + Math.sin(ang) * rad;
      if (!canPlaceFlora(x, y, 60)) continue;
      nextTrees.push({
        x,
        y,
        h: 36 + (seed % 4) * 7,
        birch: (isWinter || mapId === 'kursk_steppe') && seed % 3 !== 0,
      });
    }
  });
  const scatterCount = Math.round(1250 * activeProfile.treeDensity);
  for (let i = 0; i < scatterCount; i++) {
    const s = i + 1 + mapSeed * 409;
    const x = nx(frac(Math.sin(s * 12.9898) * 43758.5453) * 3360 - 1680);
    const y = ny(frac(Math.sin(s * 78.233) * 19341.123) * 3360 - 1680);
    if (!canPlaceFlora(x, y, 60)) continue;
    nextTrees.push({
      x,
      y,
      h: 34 + (s % 4) * 8,
      birch: (isWinter || mapId === 'kursk_steppe') && s % 2 === 0,
    });
  }
  trees.splice(0, trees.length, ...nextTrees);

  // 5. Rebuild hedgerows, brush, and winter snowbanks
  const nextGreenery: GreeneryProp[] = [];
  const tones = activeProfile.foliageTones;
  const roadStep = Math.round(210 / Math.max(0.35, activeProfile.hedgeDensity));
  roads.forEach((rd, rIdx) => {
    for (let k = 1; k < rd.length; k++) {
      const [ax, ay] = rd[k - 1];
      const [bx, by] = rd[k];
      const len = Math.hypot(bx - ax, by - ay);
      const ang = Math.atan2(by - ay, bx - ax);
      const nxx = -Math.sin(ang);
      const nyy = Math.cos(ang);
      for (let d = 140; d < len - 140; d += roadStep) {
        const seed = mapSeed * 997 + rIdx * 503 + k * 79 + Math.round(d);
        if (frac(Math.sin(seed * 17.13) * 15731.743) < 0.28) continue;
        const sideSign = frac(Math.sin(seed * 41.7) * 9187.31) > 0.5 ? 1 : -1;
        const off = sideSign * (62 + frac(Math.sin(seed * 11.9) * 5113.1) * 18);
        const px = ax + ((bx - ax) * d) / len + nxx * off;
        const py = ay + ((by - ay) * d) / len + nyy * off;
        if (!canPlaceFlora(px, py, 56)) continue;
        nextGreenery.push({
          x: px,
          y: py,
          a: ang,
          l: 54 + (seed % 3) * 12,
          w: 12 + (seed % 2) * 3,
          h: 10 + (seed % 3) * 2,
          c: tones[seed % tones.length],
        });
      }
    }
  });
  trees.forEach((tr, idx) => {
    if (idx % 2 === 1) return;
    const ang = frac(Math.sin((idx + 7 + mapSeed * 19) * 31.7) * 12983.1) * Math.PI * 2;
    const px = tr.x + Math.cos(ang) * 22;
    const py = tr.y + Math.sin(ang) * 22;
    if (!canPlaceFlora(px, py, 54)) return;
    nextGreenery.push({
      x: px,
      y: py,
      a: ang,
      l: 18 + (idx % 3) * 5,
      w: 13 + (idx % 2) * 3,
      h: 7 + (idx % 3) * 2,
      c: tones[(idx + 1) % tones.length],
    });
  });
  const bushCount = Math.round(1850 * activeProfile.hedgeDensity);
  for (let i = 0; i < bushCount; i++) {
    const s = i + 1 + mapSeed * 719;
    const x = nx(frac(Math.sin(s * 12.9898) * 43758.5453) * 3360 - 1680);
    const y = ny(frac(Math.sin(s * 78.233) * 19341.123) * 3360 - 1680);
    if (i % 3 === 0) {
      const px = x + 22;
      const py = y;
      if (!canPlaceFlora(px, py, 58)) continue;
      nextGreenery.push({
        x: px,
        y: py,
        a: ((s % 6) * Math.PI) / 6,
        l: 58 + (s % 3) * 8,
        w: 13,
        h: 11 + (s % 2) * 2,
        c: tones[s % tones.length],
      });
    } else {
      const px = x - 16;
      const py = y + 10;
      if (!canPlaceFlora(px, py, 56)) continue;
      nextGreenery.push({
        x: px,
        y: py,
        a: s * 0.7,
        l: 14 + (s % 3) * 3,
        w: 12,
        h: 6 + (s % 3),
        c: tones[(s + 2) % tones.length],
      });
    }
  }
  greenery.splice(0, greenery.length, ...nextGreenery);

  // 6. Winter snowdrifts (Kharkov Winter)
  const nextDrifts: SnowDrift[] = [];
  if (isWinter) {
    for (let i = 0; i < 420; i++) {
      const s = i + 1 + 911;
      const x = nx(frac(Math.sin(s * 23.11) * 41231.5) * 3360 - 1680);
      const y = ny(frac(Math.sin(s * 67.83) * 28411.7) * 3360 - 1680);
      if (!canPlaceFlora(x, y, 48)) continue;
      nextDrifts.push({ x, y, r: 24 + (i % 5) * 11, h: 4 + (i % 3) * 2.5 });
    }
  }
  snowDrifts.splice(0, snowDrifts.length, ...nextDrifts);

  // 7. Fortifications, AT obstacles, trenches & knocked-out tank hulks per map
  const nextHedgehogs: [number, number, number][] = [];
  const hhShift = mapId === 'kursk_steppe' ? 140 : mapId === 'kharkov_winter' ? -90 : 0;
  for (let row = 0; row < 4; row++) {
    for (let k = -4; k <= 4; k++) {
      const o = -170 + row * 115 + hhShift;
      nextHedgehogs.push([o + k * 11, -o + k * 5.5 + 260, (k + row) * 0.45]);
    }
  }
  clearObstaclesFromRoads(nextHedgehogs, 72);
  hedgehogs.splice(0, hedgehogs.length, ...nextHedgehogs);

  const nextTraps: [number, number, number][] =
    mapId === 'kursk_steppe'
      ? [
          [-420, 180, -0.72],
          [-260, 320, -0.78],
          [260, -320, -0.78],
          [420, -180, -0.72],
          [-920, -680, 0.3],
          [920, 680, 0.3],
          [-680, 620, -0.5],
          [680, -620, -0.5],
        ]
      : [
          [-340, 120, -0.78],
          [-250, 260, -0.78],
          [250, -260, -0.78],
          [340, -120, -0.78],
          [-980, -760, 0.25],
          [980, 760, 0.25],
        ];
  clearObstaclesFromRoads(nextTraps, 76);
  traps.splice(0, traps.length, ...nextTraps);

  const nextBarricades: [number, number, number][] = [
    [-380 - hhShift * 0.5, 180, 0.75],
    [-240, 280 + hhShift * 0.4, 0.35],
    [240, -280 - hhShift * 0.4, -0.45],
    [380 + hhShift * 0.5, -180, 0.75],
    [-1120, -820, 1.1],
    [1120, 820, -0.8],
    [-780, -1120, 0.3],
    [780, 1120, -0.3],
  ];
  clearObstaclesFromRoads(nextBarricades, 74);
  barricades.splice(0, barricades.length, ...nextBarricades);

  const nextTrenches: [number, number, number][] = [
    [-290, 240, -0.55],
    [-220, 160, 0.85],
    [220, -160, 0.85],
    [290, -240, -0.55],
    [-410, 420, -0.25],
    [-1080, -720, 0.4],
    [1080, 720, -0.4],
    ...(mapId === 'kursk_steppe' || mapId === 'kharkov_winter'
      ? ([
          [-640, 260, -0.65],
          [640, -260, -0.65],
        ] as [number, number, number][])
      : []),
  ];
  clearObstaclesFromRoads(nextTrenches, 76);
  trenches.splice(0, trenches.length, ...nextTrenches);

  const nextHulks: [number, number, number, boolean][] = [
    [-350, 210, 0.6, false],
    [-230, 120, -0.9, true],
    [230, -120, 1.2, false],
    [350, -210, -0.5, false],
    [-380, 390, 0.4, true],
    [380, -390, 2.1, true],
    [-1160, -860, 0.8, false],
    [1160, 860, -0.7, true],
  ];
  clearObstaclesFromRoads(nextHulks, 76);
  hulks.splice(0, hulks.length, ...nextHulks);

  const nextSolids: [number, number, number][] = [
    ...hedgehogs.map(([x, z]) => [nx(x), ny(z), 7] as [number, number, number]),
    ...traps.map(([x, z]) => [nx(x), ny(z), 19] as [number, number, number]),
    ...barricades.map(([x, z]) => [nx(x), ny(z), 15] as [number, number, number]),
    ...hulks.map(([x, z]) => [nx(x), ny(z), 15] as [number, number, number]),
    ...camps.flatMap((c) => [
      ...(
        [
          [-24, -20],
          [24, 20],
          [-34, -8],
          [8, 34],
        ] as [number, number][]
      ).map(([x, y]) => [c.x + x * NS, c.y + y * NS, 22] as [number, number, number]),
      [c.x + (c.german ? 26 : -26) * NS, c.y + (c.german ? -24 : 24) * NS, 10] as [number, number, number],
    ]),
  ];
  solids.splice(0, solids.length, ...nextSolids);
}

// Initialize default map layout at module load
applyOperationMapLayout('normandy_vire');
