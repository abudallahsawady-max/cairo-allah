/**
 * Authentic modern Cairo geographic map system, projected from real-world
 * coordinates centered on Tahrir Square / Qasr El Nil Bridge (30.0444 N, 31.2357 E).
 *
 * World coordinate convention (meters, right-handed Three.js):
 *   +X = East (Downtown Cairo, Tahrir, New Cairo horizon)
 *   -X = West (Gezira / Zamalek, Agouza, Dokki, Giza Pyramids horizon)
 *   +Z = South (Garden City, Cairo Opera, Maadi)
 *   -Z = North (Maspero, Bulaq, Nile City Towers, Ramses)
 */

export interface Vec2 {
  x: number;
  z: number;
}

export interface LatLon {
  lat: number;
  lon: number;
}

export type DistrictId =
  | 'corniche'
  | 'tahrir'
  | 'downtown'
  | 'zamalek'
  | 'maspero'
  | 'garden_city'
  | 'dokki'
  | 'bulaq'
  | 'nile';

export type LandmarkKind =
  | 'cairo_tower'
  | 'diagrid_tower'
  | 'nile_city'
  | 'maspero'
  | 'obelisk'
  | 'museum'
  | 'mogamma'
  | 'opera'
  | 'st_regis'
  | 'ritz'
  | 'four_seasons'
  | 'wtc'
  | 'bridge_qasr'
  | 'bridge_october'
  | 'park';

export interface CairoLandmark {
  id: string;
  name: string;
  arabicName: string;
  district: DistrictId;
  category: 'Monument' | 'Skyscraper' | 'Culture' | 'Bridge' | 'District';
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  rotation?: number;
  kind: LandmarkKind;
  description: string;
  fastTravel: {
    x: number;
    z: number;
    yaw: number;
    elevated?: boolean;
  };
}

export interface CairoBuilding {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  rotation: number;
  style: 'glass_modern' | 'sandstone_classic' | 'concrete_cairo' | 'residential_warm' | 'hotel_tower';
  colorHex: number;
  accentHex?: number;
  district: DistrictId;
  setback?: boolean;
  curved?: boolean;
  noCollide?: boolean;
}

export interface RoadPolyline {
  id: string;
  name: string;
  width: number;
  lanes: number;
  points: Vec2[];
  /** Optional elevated profile (e.g. 6th of October Flyover). */
  elevations?: number[];
  isBridge?: boolean;
  isHighway?: boolean;
  isRoundabout?: boolean;
  bidirectional?: boolean;
  trafficDensity: number; // number of AI vehicles assigned to this corridor
}

export interface ParkPolygon {
  id: string;
  name: string;
  points: Vec2[];
}

export interface TrafficRoute {
  id: string;
  name: string;
  points: Vec2[];
  elevations: number[];
  speedLimitKmh: number;
  laneOffset: number;
  isElevated: boolean;
  loop: boolean;
}

// Geographic reference origin: Qasr El Nil / Tahrir Bridge approach
export const CAIRO_ORIGIN: LatLon = {
  lat: 30.0444,
  lon: 31.2300,
};

// Compressed readable scale so major Cairo districts sit within an exciting ~1.1km x 1.2km playable core
const METERS_PER_DEG_LAT = 110852 * 0.28;
const METERS_PER_DEG_LON = 96486 * 0.28;

export function latLonToWorld(lat: number, lon: number): Vec2 {
  return {
    x: (lon - CAIRO_ORIGIN.lon) * METERS_PER_DEG_LON,
    z: -(lat - CAIRO_ORIGIN.lat) * METERS_PER_DEG_LAT,
  };
}

export function worldToLatLon(x: number, z: number): LatLon {
  return {
    lat: CAIRO_ORIGIN.lat - z / METERS_PER_DEG_LAT,
    lon: CAIRO_ORIGIN.lon + x / METERS_PER_DEG_LON,
  };
}

export const WORLD_HALF_EXTENT = 540;
export const WATER_LEVEL = -2.2;
export const GROUND_LEVEL = 0.0;

/**
 * Nile River East & West channel boundaries (in world meters, X as a function of Z).
 * The Nile flows gently S->N through Cairo, curving subtly westward to the north
 * and wrapping around Gezira Island (Zamalek).
 */
export function getNileEastBankX(z: number): number {
  const bend = Math.sin(z * 0.0052) * 26 + Math.cos(z * 0.0024 + 0.5) * 14;
  return 16 + bend;
}

export function getNileWestBankX(z: number): number {
  const bend = Math.sin(z * 0.0050 + 0.25) * 24 + Math.cos(z * 0.0024 + 0.5) * 14;
  return -240 + bend;
}

/**
 * Returns true if point (x, z) lies on Gezira Island (Zamalek & Cairo Opera).
 * Gezira is an elongated natural island dividing the Nile into its East & West channels.
 */
export function isOnGeziraIsland(x: number, z: number): boolean {
  if (z < -265 || z > 215) return false;
  const centerZ = -25;
  const normZ = (z - centerZ) / 240;
  if (Math.abs(normZ) >= 1) return false;
  const halfWidth = 66 * Math.pow(Math.max(0, 1 - normZ * normZ), 0.55);
  const islandCenterX = -108 + Math.sin(z * 0.0052) * 22;
  return Math.abs(x - islandCenterX) <= halfWidth;
}

export function isPointInWater(x: number, z: number): boolean {
  if (isOnGeziraIsland(x, z)) return false;
  const east = getNileEastBankX(z);
  const west = getNileWestBankX(z);
  return x < east && x > west;
}

export function getGeziraCenterX(z: number): number {
  return -108 + Math.sin(z * 0.0052) * 22;
}

export function getGeziraHalfWidth(z: number): number {
  if (z < -265 || z > 215) return 0;
  const normZ = (z - -25) / 240;
  if (Math.abs(normZ) >= 1) return 0;
  return 66 * Math.pow(Math.max(0, 1 - normZ * normZ), 0.55);
}

/** Sampled polygons for drawing the Nile River and Gezira Island on minimap & world meshes. */
export function getNileChannelPolygon(): Vec2[] {
  const east: Vec2[] = [];
  const west: Vec2[] = [];
  for (let z = -660; z <= 660; z += 24) {
    east.push({ x: getNileEastBankX(z), z });
    west.push({ x: getNileWestBankX(z), z });
  }
  return [...east, ...west.reverse()];
}

export function getGeziraPolygon(): Vec2[] {
  const east: Vec2[] = [];
  const west: Vec2[] = [];
  for (let z = -260; z <= 210; z += 14) {
    const cx = getGeziraCenterX(z);
    const hw = getGeziraHalfWidth(z);
    if (hw < 2) continue;
    east.push({ x: cx + hw, z });
    west.push({ x: cx - hw, z });
  }
  return [...east, ...west.reverse()];
}

export const DISTRICT_LABELS: Record<DistrictId, string> = {
  corniche: 'Corniche El Nil',
  tahrir: 'Tahrir Square',
  downtown: 'Downtown Cairo',
  zamalek: 'Zamalek · Gezira',
  maspero: 'Maspero',
  garden_city: 'Garden City',
  dokki: 'Agouza · Dokki',
  bulaq: 'Bulaq · Nile City',
  nile: 'Nile River',
};

export function getDistrictAt(x: number, z: number): DistrictId {
  if (isPointInWater(x, z)) return 'nile';
  if (isOnGeziraIsland(x, z)) return 'zamalek';
  const westBank = getNileWestBankX(z);
  if (x <= westBank) return 'dokki';
  const eastBank = getNileEastBankX(z);
  if (Math.hypot(x - 122, z - 12) < 62) return 'tahrir';
  if (x < eastBank + 46) {
    if (z < -175) return 'bulaq';
    if (z < -40) return 'maspero';
    if (z > 105) return 'garden_city';
    return 'corniche';
  }
  if (z < -165) return 'bulaq';
  if (z > 115) return 'garden_city';
  return 'downtown';
}

// Parks & Green Spaces (Al-Andalus, Gezira Club, Orman/Giza edge, Tahrir gardens)
export const CAIRO_PARKS: ParkPolygon[] = [
  {
    id: 'al_andalus',
    name: 'Al-Andalus Park',
    points: [
      { x: -72, z: -20 },
      { x: -50, z: 4 },
      { x: -52, z: 48 },
      { x: -84, z: 48 },
      { x: -88, z: -4 },
    ],
  },
  {
    id: 'gezira_club',
    name: 'Gezira Sporting Club',
    points: [
      { x: -138, z: -78 },
      { x: -86, z: -76 },
      { x: -90, z: 18 },
      { x: -144, z: 16 },
    ],
  },
  {
    id: 'aquarium_grotto',
    name: 'Aquarium Grotto Garden',
    points: [
      { x: -136, z: -182 },
      { x: -92, z: -182 },
      { x: -92, z: -120 },
      { x: -138, z: -120 },
    ],
  },
  {
    id: 'tahrir_north_garden',
    name: 'Egyptian Museum Gardens',
    points: [
      { x: 64, z: -116 },
      { x: 168, z: -116 },
      { x: 168, z: -38 },
      { x: 64, z: -38 },
    ],
  },
  {
    id: 'dokki_corniche_park',
    name: 'Agouza Promenade',
    points: [
      { x: -302, z: -170 },
      { x: -246, z: -170 },
      { x: -252, z: 145 },
      { x: -308, z: 145 },
    ],
  },
  {
    id: 'garden_city_plaza',
    name: 'Semiramis River Garden',
    points: [
      { x: 48, z: 142 },
      { x: 98, z: 142 },
      { x: 98, z: 224 },
      { x: 48, z: 224 },
    ],
  },
];

// Authentic modern Cairo street network & bridges (grand wide multi-lane boulevards)
const corPoints: Vec2[] = [];
for (let z = -480; z <= 480; z += 40) {
  corPoints.push({ x: getNileEastBankX(z) + 25, z });
}

const westCorPoints: Vec2[] = [];
for (let z = -480; z <= 480; z += 40) {
  westCorPoints.push({ x: getNileWestBankX(z) - 22, z });
}

// 6th of October Elevated Flyover sweeping over Maspero, Nile, Zamalek, and Agouza
const octoberPoints: Vec2[] = [
  { x: 355, z: -182 },
  { x: 265, z: -156 },
  { x: 185, z: -132 },
  { x: 112, z: -118 },
  { x: 42, z: -110 },
  { x: -28, z: -102 },
  { x: -98, z: -96 },
  { x: -168, z: -94 },
  { x: -236, z: -98 },
  { x: -315, z: -108 },
  { x: -395, z: -120 },
  { x: -465, z: -134 },
];
const octoberElevs: number[] = [0.05, 0.2, 5.2, 9.8, 12.6, 13.8, 13.4, 12.2, 9.5, 4.8, 0.2, 0.05];

// Qasr El Nil Bridge: starts flush on East Corniche bank -> arches gracefully over East Nile channel -> flush on Gezira Island
const qasrBridgePoints: Vec2[] = [
  { x: getNileEastBankX(16) + 12, z: 16 },
  { x: getNileEastBankX(16) - 6, z: 16 },
  { x: -12, z: 16 },
  { x: -42, z: 16 },
  { x: -64, z: 16 },
];
const qasrBridgeElevs: number[] = [0.08, 1.35, 2.95, 1.35, 0.08];

// East connector linking Tahrir Square roundabout cleanly to Corniche El Nil (ground level, zero clipping!)
const tahrirEastLinkPoints: Vec2[] = [
  { x: 84, z: 16 },
  { x: getNileEastBankX(16) + 18, z: 16 },
];

// Al-Galaa / Western extension from Zamalek Opera to Dokki (flush on both banks, arches over West Nile channel)
const galaaBridgePoints: Vec2[] = [
  { x: -158, z: 16 },
  { x: -176, z: 16 },
  { x: -206, z: 16 },
  { x: -234, z: 16 },
  { x: -252, z: 16 },
];
const galaaBridgeElevs: number[] = [0.08, 1.3, 2.75, 1.3, 0.08];

// 15th of May Bridge (north crossing connecting Bulaq / Nile City corridor to Zamalek & Mohandessin)
const mayBridgePoints: Vec2[] = [
  { x: getNileEastBankX(-222) + 16, z: -222 },
  { x: getNileEastBankX(-222) - 8, z: -222 },
  { x: -34, z: -222 },
  { x: -96, z: -222 },
  { x: -168, z: -222 },
  { x: getNileWestBankX(-222) + 8, z: -222 },
  { x: getNileWestBankX(-222) - 16, z: -222 },
];
const mayBridgeElevs: number[] = [0.08, 1.8, 3.8, 0.14, 3.8, 1.8, 0.08];

// University / Garden City South Bridge (flush at both Corniches, graceful low arch over water)
const southBridgePoints: Vec2[] = [
  { x: getNileEastBankX(185) + 16, z: 185 },
  { x: getNileEastBankX(185) - 6, z: 185 },
  { x: -30, z: 185 },
  { x: -86, z: 185 },
  { x: -156, z: 185 },
  { x: getNileWestBankX(185) + 6, z: 185 },
  { x: getNileWestBankX(185) - 16, z: 185 },
];
const southBridgeElevs: number[] = [0.08, 1.35, 3.0, 0.12, 3.0, 1.35, 0.08];

// Tahrir Square Roundabout ring
const tahrirCenter: Vec2 = { x: 122, z: 12 };
const tahrirRadius = 38;
const tahrirPoints: Vec2[] = [];
for (let i = 0; i <= 24; i++) {
  const a = (i / 24) * Math.PI * 2;
  tahrirPoints.push({
    x: tahrirCenter.x + Math.cos(a) * tahrirRadius,
    z: tahrirCenter.z + Math.sin(a) * tahrirRadius,
  });
}

// Cairo Tower Ring Road (landscaped circular plaza encircling the lotus tower on Gezira Island!)
export const CAIRO_TOWER_CENTER: Vec2 = { x: -108, z: 68 };
export const CAIRO_TOWER_RING_RADIUS = 28;
const cairoTowerRingPoints: Vec2[] = [];
for (let i = 0; i <= 28; i++) {
  const a = (i / 28) * Math.PI * 2;
  cairoTowerRingPoints.push({
    x: CAIRO_TOWER_CENTER.x + Math.cos(a) * CAIRO_TOWER_RING_RADIUS,
    z: CAIRO_TOWER_CENTER.z + Math.sin(a) * CAIRO_TOWER_RING_RADIUS,
  });
}

export const TAHRIR_CENTER = tahrirCenter;
export const TAHRIR_RADIUS = tahrirRadius;

/** Key ground-level intersections for crosswalks & traffic signals. */
export const MAJOR_INTERSECTIONS: Vec2[] = [
  { x: getNileEastBankX(16) + 25, z: 16 },
  { x: getNileEastBankX(120) + 25, z: 120 },
  { x: getNileEastBankX(-158) + 25, z: -158 },
  { x: getNileEastBankX(-310) + 25, z: -310 },
  { x: getNileEastBankX(305) + 25, z: 305 },
  { x: 220, z: 12 },
  { x: 220, z: 120 },
  { x: 220, z: -158 },
  { x: 220, z: -310 },
  { x: 220, z: 305 },
  { x: 332, z: 12 },
  { x: 332, z: 120 },
  { x: 332, z: -158 },
  { x: 332, z: -310 },
  { x: 332, z: 305 },
  { x: 435, z: 12 },
  { x: 435, z: 120 },
  { x: 435, z: -158 },
  { x: 435, z: -310 },
  { x: 435, z: 305 },
  { x: -108, z: 16 },
  { x: -260, z: 16 },
  { x: -378, z: 16 },
  { x: -378, z: -138 },
  { x: -378, z: 165 },
  { x: -378, z: -265 },
  { x: -465, z: 16 },
  { x: 122, z: 120 },
  { x: 122, z: 305 },
  // Cairo Tower Ring & Zamalek / Tahrir approaches
  { x: -108, z: CAIRO_TOWER_CENTER.z - CAIRO_TOWER_RING_RADIUS },
  { x: -108, z: CAIRO_TOWER_CENTER.z + CAIRO_TOWER_RING_RADIUS },
  { x: 84, z: 16 },
  { x: 160, z: 12 },
  { x: 122, z: 50 },
  { x: -68, z: 16 },
  { x: -148, z: 16 },
  // New dense Downtown, Zamalek & West Bank cross-street junctions
  { x: 172, z: -158 },
  { x: 172, z: -72 },
  { x: 172, z: 66 },
  { x: 172, z: 120 },
  { x: 172, z: 215 },
  { x: 220, z: -72 },
  { x: 332, z: -72 },
  { x: 435, z: -72 },
  { x: 220, z: 66 },
  { x: 332, z: 66 },
  { x: 435, z: 66 },
  { x: -108, z: -78 },
  { x: -322, z: -265 },
  { x: -322, z: -138 },
  { x: -322, z: -62 },
  { x: -322, z: 16 },
  { x: -322, z: 165 },
  { x: -322, z: 260 },
  { x: -378, z: -62 },
  { x: -378, z: 260 },
  { x: -465, z: -62 },
  { x: -465, z: 260 },
];

export const CAIRO_ROADS: RoadPolyline[] = [
  {
    id: 'corniche_el_nil',
    name: 'Corniche El Nil',
    width: 32,
    lanes: 6,
    points: corPoints,
    bidirectional: true,
    trafficDensity: 6,
  },
  {
    id: 'giza_corniche',
    name: 'El-Nil Street (Agouza)',
    width: 26,
    lanes: 6,
    points: westCorPoints,
    bidirectional: true,
    trafficDensity: 4,
  },
  {
    id: 'tahrir_corniche_link',
    name: 'Qasr El Nil Approach',
    width: 22,
    lanes: 4,
    points: tahrirEastLinkPoints,
    bidirectional: true,
    trafficDensity: 2,
  },
  {
    id: 'qasr_el_nil_bridge',
    name: 'Qasr El Nil Bridge',
    width: 22,
    lanes: 4,
    points: qasrBridgePoints,
    elevations: qasrBridgeElevs,
    isBridge: true,
    bidirectional: true,
    trafficDensity: 4,
  },
  {
    id: 'al_galaa_bridge',
    name: 'El-Galaa Bridge',
    width: 22,
    lanes: 4,
    points: galaaBridgePoints,
    elevations: galaaBridgeElevs,
    isBridge: true,
    bidirectional: true,
    trafficDensity: 3,
  },
  {
    id: 'october_bridge',
    name: '6th of October Bridge',
    width: 28,
    lanes: 6,
    points: octoberPoints,
    elevations: octoberElevs,
    isBridge: true,
    isHighway: true,
    bidirectional: true,
    trafficDensity: 5,
  },
  {
    id: 'may_15_bridge',
    name: '15th of May Bridge',
    width: 22,
    lanes: 4,
    points: mayBridgePoints,
    elevations: mayBridgeElevs,
    isBridge: true,
    isHighway: true,
    bidirectional: true,
    trafficDensity: 3,
  },
  {
    id: 'garden_city_bridge',
    name: 'El-Gammaa Bridge',
    width: 20,
    lanes: 4,
    points: southBridgePoints,
    elevations: southBridgeElevs,
    isBridge: true,
    bidirectional: true,
    trafficDensity: 2,
  },
  {
    id: 'tahrir_roundabout',
    name: 'Tahrir Square',
    width: 22,
    lanes: 4,
    points: tahrirPoints,
    isRoundabout: true,
    bidirectional: false,
    trafficDensity: 4,
  },
  {
    id: 'cairo_tower_ring',
    name: 'Cairo Tower Ring',
    width: 18,
    lanes: 3,
    points: cairoTowerRingPoints,
    isRoundabout: true,
    bidirectional: false,
    trafficDensity: 3,
  },
  // Downtown Cairo radial avenues
  {
    id: 'qasr_el_nil_st',
    name: 'Qasr El Nil Street',
    width: 21,
    lanes: 4,
    points: [
      { x: 160, z: 12 },
      { x: 280, z: 12 },
      { x: 420, z: 12 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  {
    id: 'talaat_harb_st',
    name: 'Talaat Harb Street',
    width: 20,
    lanes: 4,
    points: [
      { x: 150, z: -12 },
      { x: 240, z: -78 },
      { x: 350, z: -160 },
      { x: 440, z: -230 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  {
    id: 'champollion_ramses',
    name: 'Ramses Street',
    width: 26,
    lanes: 6,
    points: [
      { x: 220, z: -420 },
      { x: 220, z: -240 },
      { x: 220, z: -60 },
      { x: 220, z: 120 },
      { x: 220, z: 340 },
    ],
    bidirectional: true,
    trafficDensity: 3,
  },
  {
    id: 'bostan_street',
    name: 'El-Bostan Street',
    width: 20,
    lanes: 4,
    points: [
      { x: getNileEastBankX(120) + 25, z: 120 },
      { x: 220, z: 120 },
      { x: 420, z: 120 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  {
    id: 'julius_26',
    name: '26th of July Street',
    width: 23,
    lanes: 4,
    points: [
      { x: getNileEastBankX(-158) + 25, z: -158 },
      { x: 220, z: -158 },
      { x: 420, z: -158 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  {
    id: 'sheikh_rihan',
    name: 'Qasr El Aini Street',
    width: 22,
    lanes: 4,
    points: [
      { x: 122, z: 50 },
      { x: 122, z: 185 },
      { x: 122, z: 420 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  {
    id: 'east_avenue',
    name: 'Al-Gomhouria Street',
    width: 20,
    lanes: 4,
    points: [
      { x: 332, z: -380 },
      { x: 332, z: -120 },
      { x: 332, z: 120 },
      { x: 332, z: 360 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  // Zamalek / Gezira avenues (connect cleanly into Qasr El Nil / El-Galaa & Cairo Tower Ring — zero road cutting through Cairo Tower!)
  {
    id: 'gezira_central_link',
    name: 'El-Tahrir / Gezira Avenue',
    width: 20,
    lanes: 4,
    points: [
      { x: -64, z: 16 },
      { x: -108, z: 16 },
      { x: -158, z: 16 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  {
    id: 'zamalek_north_spine',
    name: 'Hassan Sabry Street',
    width: 19,
    lanes: 4,
    points: [
      { x: -102, z: -222 },
      { x: -108, z: -120 },
      { x: -108, z: -20 },
      { x: -108, z: 16 },
      { x: -108, z: CAIRO_TOWER_CENTER.z - CAIRO_TOWER_RING_RADIUS },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  {
    id: 'zamalek_south_link',
    name: 'Gezira Opera Boulevard',
    width: 18,
    lanes: 4,
    points: [
      { x: -108, z: CAIRO_TOWER_CENTER.z + CAIRO_TOWER_RING_RADIUS },
      { x: -108, z: 122 },
      { x: -144, z: 122 },
      { x: -144, z: 185 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  {
    id: 'zamalek_cross',
    name: 'Brazil Street',
    width: 17,
    lanes: 2,
    points: [
      { x: -150, z: -145 },
      { x: -64, z: -145 },
    ],
    bidirectional: true,
    trafficDensity: 1,
  },
  {
    id: 'zamalek_east_bypass',
    name: 'Gezira Corniche East',
    width: 17,
    lanes: 2,
    points: [
      { x: -68, z: 16 },
      { x: -68, z: 68 },
      { x: -72, z: 122 },
      { x: -108, z: 122 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  {
    id: 'zamalek_west_bypass',
    name: 'Gezira Corniche West',
    width: 17,
    lanes: 2,
    points: [
      { x: -148, z: 16 },
      { x: -148, z: 68 },
      { x: -144, z: 122 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  // Dokki / Mohandessin west bank grid
  {
    id: 'gameat_el_dewal',
    name: 'Gameat El-Dewal',
    width: 26,
    lanes: 6,
    points: [
      { x: -378, z: -380 },
      { x: -378, z: -120 },
      { x: -378, z: 120 },
      { x: -378, z: 360 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  {
    id: 'tahrir_dokki',
    name: 'Dokki / El-Tahrir St',
    width: 23,
    lanes: 4,
    points: [
      { x: getNileWestBankX(16) - 18, z: 16 },
      { x: -460, z: 16 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  {
    id: 'batal_ahmed',
    name: 'El-Batal Ahmed St',
    width: 20,
    lanes: 4,
    points: [
      { x: getNileWestBankX(-138) - 18, z: -138 },
      { x: -480, z: -138 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  // Expanded Modern Cairo Outer Avenues & Ring Boulevards
  {
    id: 'bulaq_north_ave',
    name: 'Rod El-Farag Boulevard',
    width: 24,
    lanes: 6,
    points: [
      { x: getNileEastBankX(-310) + 25, z: -310 },
      { x: 220, z: -310 },
      { x: 332, z: -310 },
      { x: 470, z: -310 },
    ],
    bidirectional: true,
    trafficDensity: 3,
  },
  {
    id: 'maadi_south_ave',
    name: 'Garden City South Ave',
    width: 24,
    lanes: 6,
    points: [
      { x: getNileEastBankX(305) + 25, z: 305 },
      { x: 220, z: 305 },
      { x: 332, z: 305 },
      { x: 470, z: 305 },
    ],
    bidirectional: true,
    trafficDensity: 3,
  },
  {
    id: 'east_ring_blvd',
    name: 'Salah Salem Ring Blvd',
    width: 26,
    lanes: 6,
    points: [
      { x: 435, z: -475 },
      { x: 435, z: -310 },
      { x: 435, z: -158 },
      { x: 435, z: 12 },
      { x: 435, z: 120 },
      { x: 435, z: 305 },
      { x: 435, z: 475 },
    ],
    bidirectional: true,
    trafficDensity: 4,
  },
  {
    id: 'west_ring_blvd',
    name: 'Mohandessin Ring Blvd',
    width: 26,
    lanes: 6,
    points: [
      { x: -465, z: -475 },
      { x: -465, z: -265 },
      { x: -465, z: -138 },
      { x: -465, z: 16 },
      { x: -465, z: 165 },
      { x: -465, z: 475 },
    ],
    bidirectional: true,
    trafficDensity: 3,
  },
  {
    id: 'dokki_south_cross',
    name: 'Mossadak Street',
    width: 20,
    lanes: 4,
    points: [
      { x: getNileWestBankX(165) - 18, z: 165 },
      { x: -378, z: 165 },
      { x: -465, z: 165 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  {
    id: 'agouza_north_cross',
    name: 'Arab League Street',
    width: 23,
    lanes: 4,
    points: [
      { x: getNileWestBankX(-265) - 18, z: -265 },
      { x: -378, z: -265 },
      { x: -465, z: -265 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  {
    id: 'maspero_east_cross',
    name: 'Galaa Cross Avenue',
    width: 20,
    lanes: 4,
    points: [
      { x: getNileEastBankX(-245) + 25, z: -245 },
      { x: 220, z: -245 },
      { x: 332, z: -245 },
      { x: 435, z: -245 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  {
    id: 'kasr_south_cross',
    name: 'Falaki Street',
    width: 20,
    lanes: 4,
    points: [
      { x: 122, z: 215 },
      { x: 220, z: 215 },
      { x: 332, z: 215 },
      { x: 435, z: 215 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  // Dense Cairo Cross-Streets, Feeder Boulevards & Side Avenues
  {
    id: 'sherif_pasha_st',
    name: 'Sherif Pasha Street',
    width: 17,
    lanes: 4,
    points: [
      { x: 172, z: -380 },
      { x: 172, z: -158 },
      { x: 172, z: 12 },
      { x: 172, z: 120 },
      { x: 172, z: 340 },
    ],
    bidirectional: true,
    trafficDensity: 3,
  },
  {
    id: 'adly_street',
    name: 'Adly Street',
    width: 17,
    lanes: 4,
    points: [
      { x: 172, z: -72 },
      { x: 220, z: -72 },
      { x: 332, z: -72 },
      { x: 435, z: -72 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  {
    id: 'hoda_shaarawy_st',
    name: 'Hoda Shaarawy Street',
    width: 17,
    lanes: 4,
    points: [
      { x: 122, z: 66 },
      { x: 220, z: 66 },
      { x: 332, z: 66 },
      { x: 435, z: 66 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  {
    id: 'bulaq_north_link',
    name: 'Corniche Bulaq Cross',
    width: 19,
    lanes: 4,
    points: [
      { x: getNileEastBankX(-385) + 25, z: -385 },
      { x: 220, z: -385 },
      { x: 332, z: -385 },
      { x: 435, z: -385 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  {
    id: 'garden_city_crescent',
    name: 'Garden City Crescent',
    width: 19,
    lanes: 4,
    points: [
      { x: getNileEastBankX(380) + 25, z: 380 },
      { x: 220, z: 380 },
      { x: 332, z: 380 },
      { x: 435, z: 380 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  {
    id: 'zamalek_26_july',
    name: '26th July Zamalek',
    width: 16,
    lanes: 2,
    points: [
      { x: -156, z: -78 },
      { x: -108, z: -78 },
      { x: -58, z: -78 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  {
    id: 'dokki_mohi_el_din',
    name: 'Mohi El-Din Abou El-Ezz',
    width: 19,
    lanes: 4,
    points: [
      { x: -322, z: -360 },
      { x: -322, z: -138 },
      { x: -322, z: 16 },
      { x: -322, z: 340 },
    ],
    bidirectional: true,
    trafficDensity: 3,
  },
  {
    id: 'agouza_west_cross',
    name: 'Nawal Street (Agouza)',
    width: 18,
    lanes: 4,
    points: [
      { x: getNileWestBankX(-62) - 18, z: -62 },
      { x: -322, z: -62 },
      { x: -378, z: -62 },
      { x: -465, z: -62 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
  {
    id: 'dokki_south_ave',
    name: 'Sudan Street South',
    width: 19,
    lanes: 4,
    points: [
      { x: getNileWestBankX(260) - 18, z: 260 },
      { x: -378, z: 260 },
      { x: -465, z: 260 },
    ],
    bidirectional: true,
    trafficDensity: 2,
  },
];

// Iconic Modern Cairo Landmarks
export const CAIRO_LANDMARKS: CairoLandmark[] = [
  {
    id: 'cairo_tower',
    name: 'Cairo Tower',
    arabicName: 'برج القاهرة',
    district: 'zamalek',
    category: 'Monument',
    x: -108,
    z: 68,
    width: 22,
    depth: 22,
    height: 144,
    kind: 'cairo_tower',
    description: '187m lotus-lattice concrete tower rising above Gezira Island.',
    fastTravel: { x: -102, z: 100, yaw: Math.PI + 0.16 },
  },
  {
    id: 'diagrid_tower',
    name: 'Nile Diagrid Tower',
    arabicName: 'برج النيل المائل',
    district: 'corniche',
    category: 'Skyscraper',
    x: 84,
    z: -132,
    width: 34,
    depth: 26,
    height: 148,
    rotation: 0.14,
    kind: 'diagrid_tower',
    description: 'Curved dark glass curtain-wall skyscraper with diamond steel exoskeleton.',
    fastTravel: { x: 46, z: -120, yaw: 0.55 },
  },
  {
    id: 'nile_city',
    name: 'Nile City Towers',
    arabicName: 'أبراج نايل سيتي',
    district: 'bulaq',
    category: 'Skyscraper',
    x: 78,
    z: -308,
    width: 48,
    depth: 28,
    height: 138,
    rotation: -0.06,
    kind: 'nile_city',
    description: 'Twin iconic curved glass corporate towers crowned with a riverfront sky-bridge.',
    fastTravel: { x: 38, z: -260, yaw: 0.25 },
  },
  {
    id: 'maspero',
    name: 'Maspero TV Building',
    arabicName: 'مبنى ماسبيرو',
    district: 'maspero',
    category: 'Culture',
    x: 78,
    z: -186,
    width: 34,
    depth: 34,
    height: 76,
    kind: 'maspero',
    description: 'Historic cylindrical modernist headquarters on the Nile Corniche.',
    fastTravel: { x: 38, z: -180, yaw: 0 },
  },
  {
    id: 'tahrir_obelisk',
    name: 'Tahrir Square Obelisk',
    arabicName: 'ميدان التحرير',
    district: 'tahrir',
    category: 'Monument',
    x: 122,
    z: 12,
    width: 14,
    depth: 14,
    height: 32,
    kind: 'obelisk',
    description: 'Historic heart of modern Cairo centered around Ramses II obelisk.',
    fastTravel: { x: 86, z: 36, yaw: -0.95 },
  },
  {
    id: 'egyptian_museum',
    name: 'Egyptian Museum',
    arabicName: 'المتحف المصري',
    district: 'tahrir',
    category: 'Culture',
    x: 124,
    z: -74,
    width: 64,
    depth: 38,
    height: 24,
    kind: 'museum',
    description: 'Iconic terracotta neoclassical museum facing Tahrir gardens.',
    fastTravel: { x: 78, z: -36, yaw: -0.7 },
  },
  {
    id: 'mogamma',
    name: 'Mogamma El-Tahrir',
    arabicName: 'مجمع التحرير',
    district: 'tahrir',
    category: 'District',
    x: 146,
    z: 86,
    width: 58,
    depth: 22,
    height: 44,
    rotation: 0.16,
    kind: 'mogamma',
    description: 'Sweeping curved limestone civic landmark anchoring southern Tahrir.',
    fastTravel: { x: 108, z: 68, yaw: -0.4 },
  },
  {
    id: 'opera_house',
    name: 'Cairo Opera House',
    arabicName: 'دار الأوبرا المصرية',
    district: 'zamalek',
    category: 'Culture',
    x: -98,
    z: 146,
    width: 44,
    depth: 34,
    height: 30,
    kind: 'opera',
    description: 'Contemporary sandstone and domed cultural complex on southern Gezira.',
    fastTravel: { x: -136, z: 126, yaw: -1.1 },
  },
  {
    id: 'st_regis',
    name: 'The St. Regis Cairo',
    arabicName: 'سانت ريجيس القاهرة',
    district: 'bulaq',
    category: 'Skyscraper',
    x: 78,
    z: -380,
    width: 34,
    depth: 26,
    height: 132,
    kind: 'st_regis',
    description: 'Twin tapered glass luxury towers on the northern Corniche.',
    fastTravel: { x: 36, z: -348, yaw: 0.2 },
  },
  {
    id: 'nile_ritz',
    name: 'Nile Ritz-Carlton',
    arabicName: 'النيل ريتز كارلتون',
    district: 'corniche',
    category: 'Skyscraper',
    x: 68,
    z: -16,
    width: 24,
    depth: 42,
    height: 76,
    kind: 'ritz',
    description: 'Prestigious riverfront hotel tower bridging Tahrir and the Nile.',
    fastTravel: { x: 40, z: -48, yaw: -0.15 },
  },
  {
    id: 'four_seasons',
    name: 'Nile Plaza Towers',
    arabicName: 'نايل بلازا',
    district: 'garden_city',
    category: 'Skyscraper',
    x: 78,
    z: 278,
    width: 32,
    depth: 32,
    height: 118,
    kind: 'four_seasons',
    description: 'Garden City luxury high-rise overlooking the southern Nile curve.',
    fastTravel: { x: 40, z: 244, yaw: -0.1 },
  },
  {
    id: 'qasr_bridge_landmark',
    name: 'Qasr El Nil Bridge',
    arabicName: 'كوبري قصر النيل',
    district: 'corniche',
    category: 'Bridge',
    x: -10,
    z: 16,
    width: 90,
    depth: 16,
    height: 12,
    kind: 'bridge_qasr',
    description: 'Historic arched bridge guarded by four bronze lions at its portals.',
    fastTravel: { x: 58, z: 19, yaw: Math.PI / 2 },
  },
  {
    id: 'october_flyover',
    name: '6th of October Skyway',
    arabicName: 'كوبري 6 أكتوبر',
    district: 'maspero',
    category: 'Bridge',
    x: -28,
    z: -102,
    width: 280,
    depth: 19,
    height: 16,
    kind: 'bridge_october',
    description: 'Elevated multi-lane expressway soaring over the Nile and Zamalek.',
    fastTravel: { x: 22, z: -106, yaw: Math.PI / 2 + 0.12, elevated: true },
  },
];

// Deterministic PRNG for repeatable Cairo urban blocks
function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function distToRoadSegment(px: number, pz: number, a: Vec2, b: Vec2): number {
  const vx = b.x - a.x;
  const vz = b.z - a.z;
  const lenSq = vx * vx + vz * vz;
  if (lenSq === 0) return Math.hypot(px - a.x, pz - a.z);
  const t = Math.max(0, Math.min(1, ((px - a.x) * vx + (pz - a.z) * vz) / lenSq));
  return Math.hypot(px - (a.x + t * vx), pz - (a.z + t * vz));
}

export function isNearAnyRoad(x: number, z: number, extraMargin = 4): boolean {
  for (const road of CAIRO_ROADS) {
    if (road.isBridge) continue;
    const minDist = road.width * 0.5 + extraMargin;
    for (let i = 0; i < road.points.length - 1; i++) {
      if (distToRoadSegment(x, z, road.points[i], road.points[i + 1]) < minDist) {
        return true;
      }
    }
  }
  return false;
}

export function isPointInPolygon(x: number, z: number, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-6) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function buildCairoBuildings(): CairoBuilding[] {
  const rng = createRng(20261227);
  const buildings: CairoBuilding[] = [];

  const warmColors = [0xe4cfa8, 0xd9bc92, 0xecd8b8, 0xcca880, 0xdfbf96, 0xf0dec0];
  const modernGlassColors = [0x3c5878, 0x324b68, 0x466688, 0x35475c, 0x3e5e7a];
  const hotelColors = [0xaa967e, 0x899aa8, 0xb8a690, 0x6f8498];

  const isOrientedBoxNearRoad = (
    x: number,
    z: number,
    width: number,
    depth: number,
    rotation: number,
    extraMargin: number,
  ): boolean => {
    const hw = width * 0.5;
    const hd = depth * 0.5;
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    // Test center, 4 corners, and 4 edge midpoints (9 exact footprint samples)
    const samples: Array<[number, number]> = [
      [0, 0],
      [-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd],
      [0, -hd], [0, hd], [-hw, 0], [hw, 0],
    ];
    for (const [lx, lz] of samples) {
      const wx = x + lx * cos - lz * sin;
      const wz = z + lx * sin + lz * cos;
      if (isNearAnyRoad(wx, wz, extraMargin)) return true;
    }
    return false;
  };

  const overlapsLandmark = (x: number, z: number, width: number, depth: number): boolean => {
    const br = Math.max(width, depth) * 0.52;
    for (const lm of CAIRO_LANDMARKS) {
      if (lm.kind === 'bridge_qasr' || lm.kind === 'bridge_october') continue;
      const lr = Math.max(lm.width, lm.depth) * 0.55 + br + 2.5;
      if (Math.hypot(x - lm.x, z - lm.z) < lr) return true;
    }
    if (Math.hypot(x - tahrirCenter.x, z - tahrirCenter.z) < tahrirRadius + 14 + br) return true;
    if (Math.hypot(x - CAIRO_TOWER_CENTER.x, z - CAIRO_TOWER_CENTER.z) < CAIRO_TOWER_RING_RADIUS + 13.8 + br) return true;
    return false;
  };

  const overlapsPark = (x: number, z: number, width = 0, depth = 0): boolean => {
    const hw = width * 0.5;
    const hd = depth * 0.5;
    const pts: Array<[number, number]> = [
      [x, z],
      [x - hw, z - hd],
      [x + hw, z - hd],
      [x + hw, z + hd],
      [x - hw, z + hd],
    ];
    for (const park of CAIRO_PARKS) {
      for (const [px, pz] of pts) {
        if (isPointInPolygon(px, pz, park.points)) return true;
      }
    }
    return false;
  };

  const overlapsBridgeFootprint = (x: number, z: number, margin: number): boolean => {
    for (const road of CAIRO_ROADS) {
      if (!road.isBridge) continue;
      for (let i = 0; i < road.points.length - 1; i++) {
        if (distToRoadSegment(x, z, road.points[i], road.points[i + 1]) < road.width * 0.55 + margin) {
          return true;
        }
      }
    }
    return false;
  };

  const tryPlace = (
    id: string,
    x: number,
    z: number,
    width: number,
    depth: number,
    height: number,
    rotation: number,
    district: DistrictId,
    forceStyle?: CairoBuilding['style'],
    roadMargin = 3.0,
    buildingGap = 1.0,
  ): boolean => {
    const halfSpan = Math.max(width, depth) * 0.5;
    if (isPointInWater(x, z)) return false;
    // Keep edges clear of riverbanks & Nile channel
    if (district !== 'zamalek') {
      const east = getNileEastBankX(z);
      const west = getNileWestBankX(z);
      if (x >= west - 30 && x <= east + 35) return false;
    } else {
      const cx = getGeziraCenterX(z);
      const hw = getGeziraHalfWidth(z);
      if (Math.abs(x - cx) + halfSpan > hw - 3.6) return false;
    }
    if (isOrientedBoxNearRoad(x, z, width, depth, rotation, roadMargin)) return false;
    if (overlapsLandmark(x, z, width, depth)) return false;
    if (overlapsPark(x, z, width, depth)) return false;
    if (overlapsBridgeFootprint(x, z, halfSpan + 1.8)) return false;

    // Pack towers wall-to-wall with ultra-tight Cairo urban alley clearance
    for (const b of buildings) {
      const minX = (width + b.width) * 0.5 + buildingGap;
      const minZ = (depth + b.depth) * 0.5 + buildingGap;
      if (Math.abs(x - b.x) < minX && Math.abs(z - b.z) < minZ) {
        return false;
      }
    }

    let style: CairoBuilding['style'] = forceStyle ?? 'sandstone_classic';
    let colorHex = warmColors[Math.floor(rng() * warmColors.length)];
    if (!forceStyle) {
      const pick = rng();
      if (district === 'bulaq' || district === 'maspero' || district === 'garden_city') {
        if (pick < 0.48) {
          style = 'glass_modern';
          colorHex = modernGlassColors[Math.floor(rng() * modernGlassColors.length)];
        } else if (pick < 0.74) {
          style = 'hotel_tower';
          colorHex = hotelColors[Math.floor(rng() * hotelColors.length)];
        } else {
          style = 'residential_warm';
        }
      } else if (district === 'downtown') {
        style = pick < 0.42 ? 'sandstone_classic' : pick < 0.78 ? 'residential_warm' : 'hotel_tower';
        if (style === 'hotel_tower') colorHex = hotelColors[Math.floor(rng() * hotelColors.length)];
      } else if (district === 'zamalek') {
        style = pick < 0.35 ? 'glass_modern' : pick < 0.75 ? 'residential_warm' : 'sandstone_classic';
        if (style === 'glass_modern') colorHex = modernGlassColors[Math.floor(rng() * modernGlassColors.length)];
      } else {
        style = pick < 0.36 ? 'glass_modern' : pick < 0.78 ? 'residential_warm' : 'sandstone_classic';
        if (style === 'glass_modern') colorHex = modernGlassColors[Math.floor(rng() * modernGlassColors.length)];
      }
    } else if (forceStyle === 'glass_modern') {
      colorHex = modernGlassColors[Math.floor(rng() * modernGlassColors.length)];
    } else if (forceStyle === 'hotel_tower') {
      colorHex = hotelColors[Math.floor(rng() * hotelColors.length)];
    }

    buildings.push({
      id,
      x,
      z,
      width,
      depth,
      height,
      rotation,
      style,
      colorHex,
      district,
      setback: height > 38 && rng() > 0.35,
      curved: style === 'glass_modern' && height > 52 && rng() > 0.68,
    });
    return true;
  };

  // Place dramatic supertall skyscrapers FIRST so they claim prime skyline plots!
  const skylineAnchors: Array<[number, number, number, number, number]> = [
    [94, -248, 26, 22, 146],
    [96, 58, 26, 22, 132],
    [94, 228, 26, 22, 138],
    [96, 146, 24, 20, 118],
    [194, -192, 28, 24, 158],
    [255, -242, 30, 22, 148],
    [275, -80, 26, 22, 136],
    [278, 62, 26, 22, 128],
    [278, 172, 26, 22, 124],
    [382, -210, 28, 24, 146],
    [382, -55, 28, 24, 164],
    [382, 68, 26, 22, 134],
    [382, 262, 28, 24, 144],
    [168, 262, 24, 22, 118],
    [172, -372, 28, 24, 152],
    [278, -372, 28, 22, 146],
    [382, -372, 30, 24, 166],
    [172, 372, 26, 22, 132],
    [278, 372, 28, 24, 148],
    [382, 372, 28, 22, 130],
    [-312, -25, 26, 22, 134],
    [-315, -175, 26, 22, 142],
    [-318, 92, 26, 22, 126],
    [-320, 248, 26, 22, 136],
    [-295, -280, 26, 22, 144],
    [-315, -365, 28, 22, 152],
    [-318, 365, 26, 22, 136],
    [-422, -198, 26, 24, 148],
    [-422, -55, 26, 22, 132],
    [-422, 85, 26, 22, 140],
    [-422, 240, 26, 22, 128],
    [156, 210, 24, 22, 116],
    [260, 68, 26, 22, 126],
    [88, 12, 22, 20, 122],
    [102, 290, 24, 22, 134],
  ];
  for (let i = 0; i < skylineAnchors.length; i++) {
    const [ax, az, aw, ad, ah] = skylineAnchors[i];
    if (!tryPlace(`b_sky_${i}`, ax, az, aw, ad, ah, 0, getDistrictAt(ax, az), i % 2 === 0 ? 'glass_modern' : 'hotel_tower', 3.2, 1.1)) {
      for (const [ox, oz] of [[10, 0], [-10, 0], [0, 10], [0, -10], [16, 10], [-16, -10]]) {
        if (tryPlace(`b_sky_${i}`, ax + ox, az + oz, aw, ad, ah, 0, getDistrictAt(ax + ox, az + oz), i % 2 === 0 ? 'glass_modern' : 'hotel_tower', 3.2, 1.1)) {
          break;
        }
      }
    }
  }

  let idx = 0;

  // 1. Dedicated Waterfront Skyscraper Rows hugging BOTH Corniche sidewalks tightly!
  for (let z = -470; z <= 470; z += 22) {
    const wE = 18 + rng() * 5;
    const dE = 17 + rng() * 4;
    const ex = getNileEastBankX(z) + 25 + 16 + 3.4 + wE * 0.5;
    const hE = 82 + rng() * 88;
    const eStyle: CairoBuilding['style'] =
      idx % 3 === 0 ? 'glass_modern' : idx % 3 === 1 ? 'residential_warm' : 'hotel_tower';
    tryPlace(`b_cf_e_${idx++}`, ex, z, wE, dE, hE, 0, getDistrictAt(ex, z), eStyle, 3.0, 0.9);

    const wW = 18 + rng() * 5;
    const dW = 17 + rng() * 4;
    const wx = getNileWestBankX(z) - 22 - 13 - 3.4 - wW * 0.5;
    const hW = 76 + rng() * 84;
    const wStyle: CairoBuilding['style'] =
      idx % 3 === 0 ? 'residential_warm' : idx % 3 === 1 ? 'glass_modern' : 'hotel_tower';
    tryPlace(`b_cf_w_${idx++}`, wx, z, wW, dW, hW, 0, 'dokki', wStyle, 3.0, 0.9);
  }

  // 2. Pass 1 Primary High-Rise Grid across East Bank, Zamalek & West Bank (tight wall-to-wall spacing!)
  for (let x = 56; x <= 504; x += 20) {
    for (let z = -485; z <= 480; z += 20) {
      const jx = x + (rng() - 0.5) * 3.0;
      const jz = z + (rng() - 0.5) * 3.0;
      const district = getDistrictAt(jx, jz);
      if (district === 'nile' || district === 'dokki' || district === 'zamalek') continue;
      const waterfront = jx - getNileEastBankX(jz) < 150;
      const w = 16.5 + rng() * 7.5;
      const d = 16.5 + rng() * 7.5;
      const baseH = waterfront
        ? 78 + rng() * 98
        : district === 'downtown'
          ? 52 + rng() * 82
          : 64 + rng() * 94;
      tryPlace(`b_e_${idx++}`, jx, jz, w, d, baseH, (rng() - 0.5) * 0.04, district, undefined, 2.8, 0.9);
    }
  }

  for (let z = -255; z <= 200; z += 17) {
    const cx = getGeziraCenterX(z);
    for (let dx = -62; dx <= 62; dx += 16) {
      const jx = cx + dx + (rng() - 0.5) * 2.5;
      const jz = z + (rng() - 0.5) * 2.5;
      if (!isOnGeziraIsland(jx, jz)) continue;
      const w = 13 + rng() * 5;
      const d = 13 + rng() * 5;
      const h = 48 + rng() * 78;
      tryPlace(`b_z_${idx++}`, jx, jz, w, d, h, (rng() - 0.5) * 0.05, 'zamalek', undefined, 2.7, 0.85);
    }
  }

  for (let x = -504; x <= -266; x += 21) {
    for (let z = -475; z <= 470; z += 21) {
      const jx = x + (rng() - 0.5) * 3.0;
      const jz = z + (rng() - 0.5) * 3.0;
      const waterfront = getNileWestBankX(jz) - jx < 140;
      const w = 16.5 + rng() * 7;
      const d = 16.5 + rng() * 7;
      const h = waterfront ? 70 + rng() * 92 : 52 + rng() * 82;
      tryPlace(`b_w_${idx++}`, jx, jz, w, d, h, (rng() - 0.5) * 0.04, 'dokki', undefined, 2.8, 0.9);
    }
  }

  // 3. Pass 2 Ultra-Dense Infill Pass: packs mid-rise & slim apartment towers into EVERY remaining gap so zero blocks look sparse!
  for (let x = 52; x <= 508; x += 12) {
    for (let z = -485; z <= 485; z += 12) {
      const district = getDistrictAt(x, z);
      if (district === 'nile' || district === 'dokki' || district === 'zamalek') continue;
      const w = 10.5 + rng() * 3.8;
      const d = 10.5 + rng() * 3.8;
      const h = 34 + rng() * 68;
      tryPlace(`b_in_e_${idx++}`, x, z, w, d, h, 0, district, undefined, 2.55, 0.72);
    }
  }

  for (let z = -255; z <= 200; z += 11) {
    const cx = getGeziraCenterX(z);
    for (let dx = -62; dx <= 62; dx += 11) {
      const jx = cx + dx;
      if (!isOnGeziraIsland(jx, z)) continue;
      const w = 9.8 + rng() * 3.2;
      const d = 9.8 + rng() * 3.2;
      const h = 30 + rng() * 54;
      tryPlace(`b_in_z_${idx++}`, jx, z, w, d, h, 0, 'zamalek', undefined, 2.45, 0.68);
    }
  }

  for (let x = -508; x <= -264; x += 13) {
    for (let z = -480; z <= 480; z += 13) {
      const w = 10.8 + rng() * 3.8;
      const d = 10.8 + rng() * 3.8;
      const h = 32 + rng() * 62;
      tryPlace(`b_in_w_${idx++}`, x, z, w, d, h, 0, 'dokki', undefined, 2.55, 0.72);
    }
  }

  return buildings;
}

export const CAIRO_BUILDINGS: CairoBuilding[] = buildCairoBuildings();

/** Pre-built traffic splines across bridges, Corniche, Tahrir, Zamalek, and Dokki. */
function buildTrafficRoutes(): TrafficRoute[] {
  const routes: TrafficRoute[] = [];

  for (const road of CAIRO_ROADS) {
    if (road.trafficDensity <= 0 || road.points.length < 2) continue;
    const elevs = road.elevations ?? road.points.map(() => 0);

    if (road.isRoundabout) {
      routes.push({
        id: `${road.id}_ccw`,
        name: road.name,
        points: road.points,
        elevations: elevs,
        speedLimitKmh: 38,
        laneOffset: 0,
        isElevated: false,
        loop: true,
      });
      continue;
    }

    // Forward lane (right-hand drive in Egypt)
    routes.push({
      id: `${road.id}_fwd`,
      name: road.name,
      points: road.points,
      elevations: elevs,
      speedLimitKmh: road.isHighway ? 88 : road.isBridge ? 66 : 52,
      laneOffset: Math.min(7.2, road.width * 0.25),
      isElevated: Boolean(road.isHighway && elevs.some((e) => e > 6)),
      loop: false,
    });

    if (road.bidirectional) {
      routes.push({
        id: `${road.id}_rev`,
        name: road.name,
        points: [...road.points].reverse(),
        elevations: [...elevs].reverse(),
        speedLimitKmh: road.isHighway ? 88 : road.isBridge ? 66 : 52,
        laneOffset: Math.min(7.2, road.width * 0.25),
        isElevated: Boolean(road.isHighway && elevs.some((e) => e > 6)),
        loop: false,
      });
    }
  }

  return routes;
}

export const TRAFFIC_ROUTES: TrafficRoute[] = buildTrafficRoutes();

/**
 * Computes exact surface elevation (Y) under position (x, z), supporting both
 * ground roads and the elevated 6th of October Flyover without snapping ground
 * cars up to the flyover when driving underneath it. Also returns bridge center
 * & half-width metadata for solid guardrail parapet collision on elevated decks.
 */
export function sampleRoadElevation(
  x: number,
  z: number,
  currentY: number,
): {
  height: number;
  onBridge: boolean;
  bridgeName: string | null;
  clampX?: number;
  clampZ?: number;
  guardNormalX?: number;
  guardNormalZ?: number;
} {
  let bestHeight = 0;
  let onBridge = false;
  let bridgeName: string | null = null;
  let bestDiff = Infinity;
  let clampX: number | undefined;
  let clampZ: number | undefined;
  let guardNormalX: number | undefined;
  let guardNormalZ: number | undefined;

  for (const road of CAIRO_ROADS) {
    if (!road.isBridge || !road.elevations) continue;
    const halfW = road.width * 0.5;
    const latchW = halfW + (currentY > 1.15 ? 4.5 : 1.4);
    const startsLow = road.elevations[0] < 1.2 || road.elevations[road.elevations.length - 1] < 1.2;

    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i];
      const b = road.points[i + 1];
      const vx = b.x - a.x;
      const vz = b.z - a.z;
      const lenSq = vx * vx + vz * vz;
      if (lenSq < 1e-4) continue;
      const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / lenSq));
      const cx = a.x + vx * t;
      const cz = a.z + vz * t;
      const d = Math.hypot(x - cx, z - cz);
      if (d <= latchW) {
        const y = road.elevations[i] + (road.elevations[i + 1] - road.elevations[i]) * t;
        const diff = Math.abs(y - currentY);
        const segLow = road.elevations[i] < 1.5 || road.elevations[i + 1] < 1.5;
        // Seamless latching along ramps (never fall through bridge approaches) without snapping ground cars up to high flyover
        const allowLatch =
          y <= 3.6 ||
          (startsLow && segLow && currentY >= -0.2 && y <= 5.5) ||
          currentY >= y - 4.4 ||
          (isPointInWater(x, z) && y > 0);
        if (allowLatch && diff < bestDiff) {
          bestDiff = diff;
          bestHeight = y;
          onBridge = true;
          bridgeName = road.name;

          // Compute exact inner guardrail boundary along elevated bridge span
          const maxSafeHalf = halfW - 1.05;
          if (y > 1.15 && d > maxSafeHalf && d > 0.001) {
            const outX = (x - cx) / d;
            const outZ = (z - cz) / d;
            clampX = cx + outX * maxSafeHalf;
            clampZ = cz + outZ * maxSafeHalf;
            guardNormalX = -outX;
            guardNormalZ = -outZ;
          } else {
            clampX = undefined;
            clampZ = undefined;
            guardNormalX = undefined;
            guardNormalZ = undefined;
          }
        }
      }
    }
  }

  return { height: bestHeight, onBridge, bridgeName, clampX, clampZ, guardNormalX, guardNormalZ };
}

/** Finds the closest landmark to a given world coordinate. */
export function findNearestLandmark(x: number, z: number): { landmark: CairoLandmark; distance: number } {
  let best = CAIRO_LANDMARKS[0];
  let bestDist = Infinity;
  for (const lm of CAIRO_LANDMARKS) {
    const d = Math.hypot(x - lm.x, z - lm.z);
    if (d < bestDist) {
      bestDist = d;
      best = lm;
    }
  }
  return { landmark: best, distance: bestDist };
}

/** Default player spawn in the open right-hand northbound lane of wide 32m Corniche El Nil. */
export const PLAYER_SPAWN = {
  x: getNileEastBankX(86) + 25 + 8.0,
  z: 86,
  yaw: Math.PI + 0.14, // Facing north-northwest toward Qasr El Nil Bridge, Cairo Tower & curved diagrid skyscraper
};

/** Pre-compute river polyline helper for smooth Three.js extrusion/ribbons. */
export const BRIDGE_ROADS = CAIRO_ROADS.filter((r) => r.isBridge);
export const SURFACE_ROADS = CAIRO_ROADS.filter((r) => !r.isBridge);
