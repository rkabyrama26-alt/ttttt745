import type {
  NationAlertStage,
  NationArchitecturalTier,
  NationArsenalSpec,
  NationId,
  NationStatus,
} from './types';

export const NATION_BASE_GARRISON_SOLDIERS = 150;

export type NationGeoShape =
  | 'massive_continental'
  | 'regional_shield'
  | 'peninsula'
  | 'archipelago'
  | 'corridor_compact';

export type NationTerrainBiome = 'alpine' | 'temperate' | 'desert' | 'coastal';

export function computeNationGarrisonSpec(militaryPower: number): NationArsenalSpec & {
  soldierCount: number;
  enemyHpMult: number;
  samSalvoCount: number;
  manpowerPool: number;
  strategicMissilesReady: number;
  ballisticSiloCount: number;
  heavyArtilleryCount: number;
  radarNetworkCount: number;
  armoredColumnSize: number;
  secretBunkerCount: number;
} {
  const clamped = Math.max(1.0, Math.min(2.5, militaryPower));
  const isSuperpower = clamped >= 2.2;
  const isMajorRegional = clamped >= 1.7;
  const tankCount = isSuperpower ? 18 : clamped >= 1.85 ? 11 : clamped >= 1.65 ? 8 : clamped >= 1.45 ? 5 : 4;
  const apcCount = isSuperpower ? 22 : clamped >= 1.8 ? 14 : clamped >= 1.55 ? 10 : 8;
  const mlrsCount = isSuperpower ? 8 : clamped >= 1.75 ? 5 : clamped >= 1.5 ? 4 : 3;
  const samBatteryCount = isSuperpower ? 8 : clamped >= 1.7 ? 5 : clamped >= 1.45 ? 4 : 3;
  const aircraftCount = isSuperpower ? 16 : clamped >= 1.85 ? 10 : clamped >= 1.6 ? 7 : clamped >= 1.4 ? 5 : 4;
  const ballisticSiloCount = isSuperpower ? 6 : isMajorRegional ? 4 : 2;
  const heavyArtilleryCount = isSuperpower ? 10 : isMajorRegional ? 6 : 4;
  const radarNetworkCount = isSuperpower ? 5 : isMajorRegional ? 3 : 2;
  const armoredColumnSize = isSuperpower ? 24 : isMajorRegional ? 14 : 9;
  const secretBunkerCount = isSuperpower ? 4 : isMajorRegional ? 3 : 2;
  const manpowerPool = isSuperpower ? 1_000_000 : Math.round(180_000 + clamped * 65_000);
  const strategicMissilesReady = isSuperpower ? 96 : Math.round(18 + clamped * 10);
  const arsenalPower = Math.round(
    (isSuperpower ? 640 : NATION_BASE_GARRISON_SOLDIERS * 1.45) +
      tankCount * 48 +
      apcCount * 24 +
      mlrsCount * 62 +
      samBatteryCount * 58 +
      aircraftCount * 82 +
      ballisticSiloCount * 140 +
      heavyArtilleryCount * 55 +
      radarNetworkCount * 45 +
      armoredColumnSize * 38 +
      secretBunkerCount * 120 +
      (isSuperpower ? strategicMissilesReady * 18 : 0),
  );
  return {
    baseGarrisonSoldiers: NATION_BASE_GARRISON_SOLDIERS,
    soldierCount: NATION_BASE_GARRISON_SOLDIERS,
    tankCount,
    apcCount,
    mlrsCount,
    samBatteryCount,
    aircraftCount,
    arsenalPower,
    manpowerPool,
    strategicMissilesReady,
    ballisticSiloCount,
    heavyArtilleryCount,
    radarNetworkCount,
    armoredColumnSize,
    secretBunkerCount,
    enemyHpMult: Number(Math.min(2.1, 0.92 + clamped * 0.36).toFixed(2)),
    samSalvoCount: isSuperpower ? 6 : clamped >= 1.7 ? 4 : 3,
  };
}

export interface NationSpec {
  id: NationId;
  nameAr: string;
  code: string;
  tier: NationArchitecturalTier;
  /** Realistic half-width & half-depth of each country's compound/territory (differentiates superpowers vs compact states) */
  halfW: number;
  halfD: number;
  shapeKind: NationGeoShape;
  biome: NationTerrainBiome;
  coastSide: 'east' | 'south' | 'west' | 'island' | null;
  mountainIntensity: number; // 0..1
  palacePos: [number, number, number];
  welcomeGatePos: [number, number, number];
  borderPos: [number, number, number];
  borderRotationY: number;
  samPos: [number, number, number];
  accentHex: number;
  secondaryHex: number;
  towerHeightScale: number;
  palaceMaxHp: number;
  militaryPower: number; // Relative to player (1.40 - 2.45; superpowers 2.25 - 2.45)
  flagColors: [string, string, string];
  flagStyle:
    | 'tricolor_h'
    | 'tricolor_v'
    | 'bicolor_crescent'
    | 'stripes_canton'
    | 'eu_stars'
    | 'israel'
    | 'saudi'
    | 'uae'
    | 'iraq_style'
    | 'china'
    | 'qatar'
    | 'bahrain'
    | 'russia'
    | 'north_korea';
}

/**
 * 15 distinct fortified nations with realistic relative geographic footprints & shapes:
 * - Superpowers (US, RU, CN, KP): 400m x 350m continental territories with dual bases, alpine/temperate ranges & heavy highways
 * - Major regional states (SA, IR, EG, AF, EU): 280m-330m territories with distinct desert/alpine/coastal terrain
 * - Compact & coastal Gulf/Levant states (AE, SY, KW, QA, IL, BH): realistically compact footprints, peninsulas & islands
 * All spaced >= 500m from every neighboring nation and from Iraq's homeland.
 */
export const NATION_SPECS: ReadonlyArray<NationSpec> = [
  // NORTH ROW 1 (z = -1080) — Regional & European Perimeter
  {
    id: 'ir',
    nameAr: 'إيران',
    code: 'IR',
    tier: 'historic_imperial',
    halfW: 158,
    halfD: 138,
    shapeKind: 'regional_shield',
    biome: 'alpine',
    coastSide: 'south',
    mountainIntensity: 0.92,
    palacePos: [0, 0, -1080],
    welcomeGatePos: [0, 0.04, -1036],
    borderPos: [0, 0.04, -520],
    borderRotationY: 0,
    samPos: [82, 0.04, -1028],
    accentHex: 0x0d9488,
    secondaryHex: 0xd97706,
    towerHeightScale: 0.96,
    palaceMaxHp: 2100,
    militaryPower: 1.65,
    flagColors: ['#239f40', '#ffffff', '#da0000'],
    flagStyle: 'tricolor_h',
  },
  {
    id: 'sy',
    nameAr: 'سوريا',
    code: 'SY',
    tier: 'historic_imperial',
    halfW: 112,
    halfD: 102,
    shapeKind: 'corridor_compact',
    biome: 'desert',
    coastSide: 'west',
    mountainIntensity: 0.45,
    palacePos: [-800, 0, -1080],
    welcomeGatePos: [-800, 0.04, -1036],
    borderPos: [-800, 0.04, -520],
    borderRotationY: 0,
    samPos: [-738, 0.04, -1032],
    accentHex: 0xc2b280,
    secondaryHex: 0x991b1b,
    towerHeightScale: 0.82,
    palaceMaxHp: 1750,
    militaryPower: 1.4,
    flagColors: ['#ce1126', '#ffffff', '#111827'],
    flagStyle: 'tricolor_h',
  },
  {
    id: 'il',
    nameAr: 'إسرائيل',
    code: 'IL',
    tier: 'luxury_modern',
    halfW: 86,
    halfD: 94,
    shapeKind: 'corridor_compact',
    biome: 'coastal',
    coastSide: 'west',
    mountainIntensity: 0.35,
    palacePos: [-1600, 0, -1080],
    welcomeGatePos: [-1600, 0.04, -1036],
    borderPos: [-1440, 0.04, -760],
    borderRotationY: Math.PI * 0.25,
    samPos: [-1544, 0.04, -1034],
    accentHex: 0x0284c7,
    secondaryHex: 0xf1f5f9,
    towerHeightScale: 1.22,
    palaceMaxHp: 2350,
    militaryPower: 1.88,
    flagColors: ['#ffffff', '#0038b8', '#ffffff'],
    flagStyle: 'israel',
  },
  {
    id: 'eu',
    nameAr: 'أوروبا',
    code: 'EU',
    tier: 'luxury_modern',
    halfW: 162,
    halfD: 142,
    shapeKind: 'regional_shield',
    biome: 'temperate',
    coastSide: 'west',
    mountainIntensity: 0.65,
    palacePos: [-2440, 0, -1080],
    welcomeGatePos: [-2440, 0.04, -1036],
    borderPos: [-2220, 0.04, -760],
    borderRotationY: Math.PI * 0.22,
    samPos: [-2358, 0.04, -1028],
    accentHex: 0x1d4ed8,
    secondaryHex: 0xe2e8f0,
    towerHeightScale: 1.32,
    palaceMaxHp: 2200,
    militaryPower: 1.78,
    flagColors: ['#003399', '#ffcc00', '#1e40af'],
    flagStyle: 'eu_stars',
  },

  // NORTH ROW 2 (z = -1960) — Continental Superpowers (920m X spacing guarantees >=520m clearance)
  {
    id: 'cn',
    nameAr: 'الصين',
    code: 'CN',
    tier: 'superpower',
    halfW: 200,
    halfD: 175,
    shapeKind: 'massive_continental',
    biome: 'temperate',
    coastSide: 'east',
    mountainIntensity: 0.78,
    palacePos: [0, 0, -1960],
    welcomeGatePos: [0, 0.04, -1916],
    borderPos: [0, 0.04, -1580],
    borderRotationY: 0,
    samPos: [98, 0.04, -1895],
    accentHex: 0xb91c1c,
    secondaryHex: 0xfbbf24,
    towerHeightScale: 1.78,
    palaceMaxHp: 4200,
    militaryPower: 2.35,
    flagColors: ['#de2910', '#ffde00', '#de2910'],
    flagStyle: 'china',
  },
  {
    id: 'us',
    nameAr: 'أمريكا',
    code: 'US',
    tier: 'superpower',
    halfW: 200,
    halfD: 175,
    shapeKind: 'massive_continental',
    biome: 'temperate',
    coastSide: 'west',
    mountainIntensity: 0.68,
    palacePos: [-920, 0, -1960],
    welcomeGatePos: [-920, 0.04, -1916],
    borderPos: [-920, 0.04, -1580],
    borderRotationY: 0,
    samPos: [-822, 0.04, -1895],
    accentHex: 0x2563eb,
    secondaryHex: 0xf8fafc,
    towerHeightScale: 1.88,
    palaceMaxHp: 4400,
    militaryPower: 2.45,
    flagColors: ['#b22234', '#ffffff', '#3c3b6e'],
    flagStyle: 'stripes_canton',
  },
  {
    id: 'ru',
    nameAr: 'روسيا',
    code: 'RU',
    tier: 'superpower',
    halfW: 205,
    halfD: 175,
    shapeKind: 'massive_continental',
    biome: 'alpine',
    coastSide: null,
    mountainIntensity: 0.85,
    palacePos: [-1840, 0, -1960],
    welcomeGatePos: [-1840, 0.04, -1916],
    borderPos: [-1840, 0.04, -1580],
    borderRotationY: 0,
    samPos: [-1742, 0.04, -1895],
    accentHex: 0x1e3a8a,
    secondaryHex: 0xdc2626,
    towerHeightScale: 1.82,
    palaceMaxHp: 4300,
    militaryPower: 2.4,
    flagColors: ['#ffffff', '#0039a6', '#d52b1e'],
    flagStyle: 'russia',
  },
  {
    id: 'kp',
    nameAr: 'كوريا الشمالية',
    code: 'KP',
    tier: 'superpower',
    halfW: 168,
    halfD: 152,
    shapeKind: 'regional_shield',
    biome: 'alpine',
    coastSide: 'east',
    mountainIntensity: 0.9,
    palacePos: [-2760, 0, -1960],
    welcomeGatePos: [-2760, 0.04, -1916],
    borderPos: [-2760, 0.04, -1580],
    borderRotationY: 0,
    samPos: [-2674, 0.04, -1904],
    accentHex: 0x991b1b,
    secondaryHex: 0x1d4ed8,
    towerHeightScale: 1.7,
    palaceMaxHp: 4100,
    militaryPower: 2.25,
    flagColors: ['#024fa2', '#ffffff', '#ed1c27'],
    flagStyle: 'north_korea',
  },

  // WEST CORRIDOR — >= 510m west of Iraq City & Desert Mega-Base
  {
    id: 'eg',
    nameAr: 'مصر',
    code: 'EG',
    tier: 'historic_imperial',
    halfW: 150,
    halfD: 134,
    shapeKind: 'regional_shield',
    biome: 'desert',
    coastSide: 'east',
    mountainIntensity: 0.25,
    palacePos: [-1180, 0, -240],
    welcomeGatePos: [-1180, 0.04, -196],
    borderPos: [-580, 0.04, -240],
    borderRotationY: Math.PI / 2,
    samPos: [-1102, 0.04, -190],
    accentHex: 0xd4a359,
    secondaryHex: 0xf3e8d2,
    towerHeightScale: 0.94,
    palaceMaxHp: 1950,
    militaryPower: 1.55,
    flagColors: ['#ce1126', '#ffffff', '#111827'],
    flagStyle: 'tricolor_h',
  },
  {
    id: 'af',
    nameAr: 'أفريقيا',
    code: 'AF',
    tier: 'historic_imperial',
    halfW: 154,
    halfD: 138,
    shapeKind: 'regional_shield',
    biome: 'desert',
    coastSide: null,
    mountainIntensity: 0.55,
    palacePos: [-1180, 0, 560],
    welcomeGatePos: [-1180, 0.04, 604],
    borderPos: [-580, 0.04, 560],
    borderRotationY: Math.PI / 2,
    samPos: [-1102, 0.04, 610],
    accentHex: 0xb45309,
    secondaryHex: 0x15803d,
    towerHeightScale: 0.88,
    palaceMaxHp: 1850,
    militaryPower: 1.48,
    flagColors: ['#007a4d', '#ffb612', '#de3831'],
    flagStyle: 'tricolor_h',
  },
  {
    id: 'sa',
    nameAr: 'السعودية',
    code: 'SA',
    tier: 'luxury_modern',
    halfW: 176,
    halfD: 156,
    shapeKind: 'massive_continental',
    biome: 'desert',
    coastSide: 'east',
    mountainIntensity: 0.4,
    palacePos: [-2020, 0, 160],
    welcomeGatePos: [-2020, 0.04, 204],
    borderPos: [-1560, 0.04, 160],
    borderRotationY: Math.PI / 2,
    samPos: [-1932, 0.04, 214],
    accentHex: 0x15803d,
    secondaryHex: 0xfef3c7,
    towerHeightScale: 1.46,
    palaceMaxHp: 2300,
    militaryPower: 1.82,
    flagColors: ['#006c35', '#ffffff', '#006c35'],
    flagStyle: 'saudi',
  },

  // SOUTH GULF CORRIDOR — Realistic Compact Gulf States + Peninsulas/Islands
  {
    id: 'kw',
    nameAr: 'الكويت',
    code: 'KW',
    tier: 'historic_imperial',
    halfW: 88,
    halfD: 84,
    shapeKind: 'corridor_compact',
    biome: 'coastal',
    coastSide: 'east',
    mountainIntensity: 0.08,
    palacePos: [0, 0, 1600],
    welcomeGatePos: [0, 0.04, 1644],
    borderPos: [0, 0.04, 1140],
    borderRotationY: 0,
    samPos: [56, 0.04, 1638],
    accentHex: 0x0f766e,
    secondaryHex: 0xe7dcc8,
    towerHeightScale: 1.0,
    palaceMaxHp: 1800,
    militaryPower: 1.5,
    flagColors: ['#007a3d', '#ffffff', '#ce1126'],
    flagStyle: 'tricolor_h',
  },
  {
    id: 'bh',
    nameAr: 'البحرين',
    code: 'BH',
    tier: 'historic_imperial',
    halfW: 72,
    halfD: 72,
    shapeKind: 'archipelago',
    biome: 'coastal',
    coastSide: 'island',
    mountainIntensity: 0.05,
    palacePos: [-800, 0, 1600],
    welcomeGatePos: [-800, 0.04, 1644],
    borderPos: [-800, 0.04, 1140],
    borderRotationY: 0,
    samPos: [-752, 0.04, 1634],
    accentHex: 0xbe123c,
    secondaryHex: 0xfef2f2,
    towerHeightScale: 0.96,
    palaceMaxHp: 1780,
    militaryPower: 1.46,
    flagColors: ['#ffffff', '#ce1126', '#ce1126'],
    flagStyle: 'bahrain',
  },
  {
    id: 'ae',
    nameAr: 'الإمارات',
    code: 'AE',
    tier: 'luxury_modern',
    halfW: 118,
    halfD: 106,
    shapeKind: 'peninsula',
    biome: 'coastal',
    coastSide: 'east',
    mountainIntensity: 0.28,
    palacePos: [-1600, 0, 1600],
    welcomeGatePos: [-1600, 0.04, 1644],
    borderPos: [-1440, 0.04, 1220],
    borderRotationY: -Math.PI * 0.22,
    samPos: [-1534, 0.04, 1646],
    accentHex: 0xd97706,
    secondaryHex: 0xf8fafc,
    towerHeightScale: 1.58,
    palaceMaxHp: 2350,
    militaryPower: 1.84,
    flagColors: ['#00732f', '#ffffff', '#111827'],
    flagStyle: 'uae',
  },
  {
    id: 'qa',
    nameAr: 'قطر',
    code: 'QA',
    tier: 'luxury_modern',
    halfW: 84,
    halfD: 92,
    shapeKind: 'peninsula',
    biome: 'coastal',
    coastSide: 'island',
    mountainIntensity: 0.06,
    palacePos: [0, 0, 2380],
    welcomeGatePos: [0, 0.04, 2424],
    borderPos: [0, 0.04, 2040],
    borderRotationY: 0,
    samPos: [54, 0.04, 2420],
    accentHex: 0x881337,
    secondaryHex: 0xf8fafc,
    towerHeightScale: 1.36,
    palaceMaxHp: 2150,
    militaryPower: 1.7,
    flagColors: ['#ffffff', '#8a1538', '#8a1538'],
    flagStyle: 'qatar',
  },
];

export function computeAlertStageFromEscalation(level: number): NationAlertStage {
  if (level >= 100) return 'total_war';
  if (level >= 70) return 'skirmish';
  if (level >= 35) return 'alert';
  return 'peace';
}

export function createInitialNations(): NationStatus[] {
  return NATION_SPECS.map((s) => {
    const spec = computeNationGarrisonSpec(s.militaryPower);
    return {
      id: s.id,
      nameAr: s.nameAr,
      code: s.code,
      tier: s.tier,
      atWar: false,
      escalationLevel: 0,
      alertStage: 'peace',
      allied: false,
      securityCoordinated: false,
      wallsIntact: 16,
      wallsTotal: 16,
      palaceHp: s.palaceMaxHp,
      palaceMaxHp: s.palaceMaxHp,
      militaryPower: s.militaryPower,
      presidentWelcoming: false,
      manpowerPool: spec.manpowerPool,
      strategicMissilesReady: spec.strategicMissilesReady,
      arsenal: {
        baseGarrisonSoldiers: spec.baseGarrisonSoldiers,
        tankCount: spec.tankCount,
        apcCount: spec.apcCount,
        mlrsCount: spec.mlrsCount,
        samBatteryCount: spec.samBatteryCount,
        aircraftCount: spec.aircraftCount,
        arsenalPower: spec.arsenalPower,
        manpowerPool: spec.manpowerPool,
        strategicMissilesReady: spec.strategicMissilesReady,
        ballisticSiloCount: spec.ballisticSiloCount,
        heavyArtilleryCount: spec.heavyArtilleryCount,
        radarNetworkCount: spec.radarNetworkCount,
        armoredColumnSize: spec.armoredColumnSize,
        secretBunkerCount: spec.secretBunkerCount,
      },
    };
  });
}

export function getNationSpec(id: NationId): NationSpec {
  return NATION_SPECS.find((n) => n.id === id) ?? NATION_SPECS[0];
}

export function setNationWarState(
  nations: NationStatus[],
  nationId: NationId,
  atWar: boolean,
): NationStatus[] {
  return nations.map((n) =>
    n.id === nationId
      ? {
          ...n,
          atWar,
          escalationLevel: atWar ? 100 : 0,
          alertStage: atWar ? 'total_war' : 'peace',
          allied: atWar ? false : n.allied,
          securityCoordinated: atWar ? false : n.securityCoordinated,
          presidentWelcoming: atWar ? false : n.presidentWelcoming,
        }
      : n,
  );
}

/**
 * Applies limited-strike / intelligence-action escalation without immediately forcing Total War.
 * Escalates smoothly: peace (<35) -> alert (35..69) -> localized skirmish (70..99) -> total_war (100).
 */
export function applyNationLimitedStrikeEscalation(
  nations: NationStatus[],
  nationId: NationId,
  deltaEscalation: number,
): {
  nextNations: NationStatus[];
  becameAlert: boolean;
  becameSkirmish: boolean;
  becameTotalWar: boolean;
  nation: NationStatus | null;
} {
  let becameAlert = false;
  let becameSkirmish = false;
  let becameTotalWar = false;
  let updated: NationStatus | null = null;
  const delta = Math.max(0, Math.round(deltaEscalation));

  const nextNations = nations.map((n) => {
    if (n.id !== nationId) return n;
    const prevStage = n.alertStage ?? (n.atWar ? 'total_war' : 'peace');
    const prevLevel = n.atWar ? 100 : (n.escalationLevel ?? 0);
    const nextLevel = Math.min(100, prevLevel + delta);
    const nextStage = computeAlertStageFromEscalation(nextLevel);
    const nextWar = n.atWar || nextStage === 'total_war';

    if (prevStage === 'peace' && nextStage === 'alert') becameAlert = true;
    if ((prevStage === 'peace' || prevStage === 'alert') && nextStage === 'skirmish') {
      becameSkirmish = true;
    }
    if (!n.atWar && nextWar) becameTotalWar = true;

    const next: NationStatus = {
      ...n,
      atWar: nextWar,
      escalationLevel: nextWar ? 100 : nextLevel,
      alertStage: nextWar ? 'total_war' : nextStage,
      allied: nextStage === 'skirmish' || nextWar ? false : n.allied,
      securityCoordinated: nextStage !== 'peace' ? false : n.securityCoordinated,
      presidentWelcoming: nextStage !== 'peace' ? false : n.presidentWelcoming,
    };
    updated = next;
    return next;
  });

  return {
    nextNations,
    becameAlert,
    becameSkirmish,
    becameTotalWar,
    nation: updated,
  };
}

export function coordinateNationSecurity(
  nations: NationStatus[],
  nationId: NationId,
): {
  nextNations: NationStatus[];
  newlyCoordinated: boolean;
  targetNation: NationStatus | null;
} {
  let newlyCoordinated = false;
  let targetNation: NationStatus | null = null;
  const nextNations = nations.map((n) => {
    if (n.id !== nationId) return n;
    if (n.atWar) {
      targetNation = n;
      return n;
    }
    if (!n.securityCoordinated) {
      newlyCoordinated = true;
    }
    const updated: NationStatus = {
      ...n,
      allied: true,
      securityCoordinated: true,
    };
    targetNation = updated;
    return updated;
  });
  return { nextNations, newlyCoordinated, targetNation };
}

export function canLaunchDiplomaticConvoy(
  nations: ReadonlyArray<NationStatus>,
  dest: NationId | 'home',
): boolean {
  if (dest === 'home') return true;
  const target = nations.find((n) => n.id === dest);
  return Boolean(target && !target.atWar);
}

/**
 * Peace-time upgrade discount: upgrading arsenal & forces during peace costs 20% less.
 */
export function getPeaceUpgradeCostMultiplier(anyWarDeclared: boolean): number {
  return anyWarDeclared ? 1.0 : 0.8;
}
