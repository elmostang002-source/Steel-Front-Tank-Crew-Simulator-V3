export type Lang = 'es' | 'en';

const STORAGE_KEY = 'steel_front_lang';

function detectInitialLang(): Lang {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'es') return saved;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') {
      if (navigator.language.toLowerCase().startsWith('en')) return 'en';
    }
  } catch {
    // ignore storage/navigator errors in tests or restricted iframes
  }
  return 'es';
}

let currentLang: Lang = detectInitialLang();

export function getLang(): Lang {
  return currentLang;
}

export function setLang(next: Lang): Lang {
  currentLang = next === 'en' ? 'en' : 'es';
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, currentLang);
    }
  } catch {
    // ignore
  }
  syncDocumentMeta(currentLang);
  return currentLang;
}

export function syncDocumentMeta(lang: Lang = currentLang): void {
  try {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
      document.title =
        lang === 'en'
          ? 'Steel Front - Tactical Armored Combat Simulator'
          : 'Steel Front - Simulador Táctico de Combate Blindado';
    }
  } catch {
    // ignore
  }
}

export function L<T = string>(es: T, en: T): T {
  return currentLang === 'en' ? en : es;
}

export const MAP_TEXT_EN = {
  normandy_vire: {
    name: 'Vire Valley · Normandy',
    subtitle: 'Bocage hedgerows and stone bridges',
    dateLabel: 'July 1944 · Western Front',
    storyBrief:
      'Your 5-tank platoon must punch across the Vire River and keep your crewmates together through the hedgerows.',
    bridgeNames: ['North Bridge (Vire)', 'Center Bridge', 'South Bridge'] as const,
  },
  carentan_marshes: {
    name: 'Carentan Marshes',
    subtitle: 'Misty causeways and dawn ambushes',
    dateLabel: 'August 1944 · Western Front',
    storyBrief:
      'Damp mist hangs over the French marshes. Bridges are deadly bottlenecks; leave no tank behind.',
    bridgeNames: ['North Causeway', 'Carentan Bridge', 'South Causeway'] as const,
  },
  kursk_steppe: {
    name: 'Kursk Steppe · Citadel',
    subtitle: 'Open summer steppe · Tiger H1 vs T-34 & KV-1',
    dateLabel: 'July 1943 · Eastern Front',
    storyBrief:
      'New Eastern Front campaign: your Tiger Ausf. H1 leads a heavy section against waves of T-34s and KV-1s in the Kursk salient.',
    bridgeNames: ['North Ford (Psel)', 'Prokhorovka Bridge', 'South Bridge'] as const,
  },
  kharkov_winter: {
    name: 'Donets River · Kharkov Winter',
    subtitle: 'Frozen snowdrifts, birch woods & cold steel',
    dateLabel: 'February 1943 · Eastern Front',
    storyBrief:
      'The Russian winter cuts to the bone. Protect your section across the snow and cross the Donets against Soviet armor.',
    bridgeNames: ['North Donets Bridge', 'Kharkov Avenue', 'South Donets Bridge'] as const,
  },
} as const;

export const STATION_INFO_EN = {
  commander: {
    label: 'Commander',
    short: 'CMD',
    advantage: '360° cupola, binoculars (B), hatch (H) & +20% spotting',
  },
  gunner: {
    label: 'Gunner',
    short: 'GUN',
    advantage: '+35% turret traverse, precision gunsight & tighter dispersion',
  },
  loader: {
    label: 'Loader',
    short: 'LDR',
    advantage: '+32% reload speed & rapid AP/HE shell swap (R)',
  },
  driver: {
    label: 'Driver',
    short: 'DRV',
    advantage: 'Direct WASD driving, +18% top speed & agile hull steering',
  },
  radio: {
    label: 'Radio Operator',
    short: 'RAD',
    advantage: 'Bow hull MG (F/G) & friendly intel on Front Map',
  },
} as const;

export const ORDERS_EN: readonly string[] = [
  '▲ FORWARD',
  '▼ REVERSE',
  '↷ TURN RIGHT',
  '↶ TURN LEFT',
  '◇ ANGLE HULL',
  '⏹️ HALT / STOP',
  '▤ COLUMN NEARBY (7)',
  '═ LINE NEARBY (8)',
  '🪖 INFANTRY NEARBY (9)',
];

export const PLATOON_EN = {
  us: [
    { callsign: 'Eagle-1', commanderName: 'Sgt. Miller (You)', bio: 'Armored section leader' },
    { callsign: 'Eagle-2', commanderName: 'Cpl. Cole', bio: 'North Africa veteran, always covers your left flank' },
    { callsign: 'Eagle-3', commanderName: 'Sgt. Kowalski', bio: 'Jokes at every halt, nerves of steel under fire' },
    { callsign: 'Eagle-4', commanderName: 'Cpl. Morales', bio: 'Obsessive mechanic; keeps family photos in the periscope' },
    { callsign: 'Eagle-5', commanderName: 'Sgt. Ward', bio: 'Youngest in the platoon, quickest on the trigger' },
  ],
  german_west: [
    { callsign: 'Wolf-1', commanderName: 'Fw. Brandt (You)', bio: 'Panzer section commander' },
    { callsign: 'Wolf-2', commanderName: 'Uffz. Richter', bio: 'Calm and methodical, never breaks formation' },
    { callsign: 'Wolf-3', commanderName: 'Fw. Bauer', bio: 'Old training buddy; guards your rear' },
    { callsign: 'Wolf-4', commanderName: 'Gefr. Weber', bio: 'Long-range marksman with steady hands' },
    { callsign: 'Wolf-5', commanderName: 'Uffz. Hoffmann', bio: 'Newlywed before deployment; always optimistic' },
  ],
  german_east: [
    { callsign: 'Tiger-101', commanderName: 'Lt. Falke (You)', bio: 'Tiger Ausf. H1 Commander · s.Pz.Abt. 503' },
    { callsign: 'Tiger-102', commanderName: 'Fw. Becker', bio: 'Trusted wingman since Kharkov; brother-in-armor' },
    { callsign: 'Tiger-103', commanderName: 'Uffz. Lindner', bio: 'Quiet and loyal, always flanks alongside you' },
    { callsign: 'Tiger-104', commanderName: 'Fw. Krüger', bio: 'KV-1 hunter; shares his coffee at every bivouac' },
    { callsign: 'Tiger-105', commanderName: 'Uffz. Vogel', bio: 'Youngest in the company, looks up to the section' },
  ],
  soviet: [
    { callsign: 'Star-1', commanderName: 'Lt. Volkov (You)', bio: 'Guards Tank Platoon Leader' },
    { callsign: 'Star-2', commanderName: 'Sgt. Morozov', bio: 'Blacksmith from the Urals, fearless at the spearhead' },
    { callsign: 'Star-3', commanderName: 'Sgt. Orlov', bio: 'Plays the accordion at camp after every battle' },
    { callsign: 'Star-4', commanderName: 'Cpl. Petrov', bio: 'Pushes his T-34 to the limit to save the wounded' },
    { callsign: 'Star-5', commanderName: 'Sgt. Sokolov', bio: 'Younger brother of a tanker fallen at Stalingrad' },
  ],
} as const;

export const CREW_NAMES_EN = {
  us: { commander: 'Sgt. Miller', gunner: 'Cpl. Davis', loader: 'Pvt. Brooks', driver: 'Cpl. Reed', radio: 'Pvt. Ortiz' },
  german_west: { commander: 'Fw. Brandt', gunner: 'Uffz. Keller', loader: 'Gefr. Klein', driver: 'Gefr. Schulz', radio: 'Funk. Weiss' },
  german_east: { commander: 'Lt. Falke', gunner: 'Uffz. Meier', loader: 'Gefr. Braun', driver: 'Uffz. König', radio: 'Funk. Stein' },
  soviet: { commander: 'Lt. Volkov', gunner: 'Sgt. Ivanov', loader: 'Pvt. Kozlov', driver: 'Cpl. Smirnov', radio: 'Pvt. Lebedev' },
} as const;

export const CREW_LOSS_GRIEF_EN: readonly string[] = [
  'No! {callsign} is knocked out... {name} did not make it out.',
  'Damn it... we lost {callsign}. Stay tight for {name}!',
  '{callsign} is burning... radio silence. We will remember {name}.',
  '{callsign} has been destroyed! Close formation—no one else falls today.',
];

export const CREW_BOND_BANTER_EN: readonly string[] = [
  '"As long as the platoon sticks together, we all make it home."',
  '"Good push, boss. {callsign} has your flank covered."',
  '"The crew trusts your lead. Keep the column speed steady."',
  '"See smoke on the horizon? Call it out before crossing the bridge."',
];
