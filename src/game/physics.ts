import {
  CAIRO_BUILDINGS,
  CAIRO_LANDMARKS,
  isPointInWater,
  sampleRoadElevation,
  TAHRIR_CENTER,
  WORLD_HALF_EXTENT,
} from './cairoMap';

export const MAX_BIG_HITS_BEFORE_EXPLODE = 3;
export const BIG_HIT_SEVERITY_THRESHOLD = 0.34;

export type DriveMode = 'comfort' | 'sport' | 'drift';
export type Drivetrain = 'RWD' | 'AWD' | 'FWD';

export interface VehicleConfig {
  id: 'gt_coupe' | 'cairo_taxi' | 'nile_suv' | 'city_sedan';
  name: string;
  bodyColor: number;
  accentColor: number;
  maxSpeedKmh: number;
  accel: number;
  brakeDecel: number;
  turnRate: number;
  length: number;
  width: number;
  height: number;
  gears: number;
  massKg: number;
  redlineRpm: number;
  dragCoeff: number;
  drivetrain: Drivetrain;
  suspensionStiffness: number;
  suspensionDamping: number;
  peakGripG: number;
}

export const VEHICLE_CATALOG: VehicleConfig[] = [
  {
    id: 'gt_coupe',
    name: 'Cairo GT Coupe',
    bodyColor: 0xff1e2a,
    accentColor: 0x16171c,
    maxSpeedKmh: 282,
    accel: 17.5,
    brakeDecel: 27,
    turnRate: 2.45,
    length: 6.95,
    width: 2.62,
    height: 1.56,
    gears: 7,
    massKg: 1460,
    redlineRpm: 7800,
    dragCoeff: 0.0044,
    drivetrain: 'RWD',
    suspensionStiffness: 92,
    suspensionDamping: 11.5,
    peakGripG: 1.18,
  },
  {
    id: 'cairo_taxi',
    name: 'Modern Cairo Taxi',
    bodyColor: 0xffffff,
    accentColor: 0x111317,
    maxSpeedKmh: 178,
    accel: 9.8,
    brakeDecel: 20,
    turnRate: 2.48,
    length: 6.68,
    width: 2.42,
    height: 1.88,
    gears: 5,
    massKg: 1340,
    redlineRpm: 6200,
    dragCoeff: 0.006,
    drivetrain: 'FWD',
    suspensionStiffness: 68,
    suspensionDamping: 9.4,
    peakGripG: 0.94,
  },
  {
    id: 'nile_suv',
    name: 'Nile Executive SUV',
    bodyColor: 0x2563eb,
    accentColor: 0xdbeafe,
    maxSpeedKmh: 218,
    accel: 12.2,
    brakeDecel: 21,
    turnRate: 2.08,
    length: 7.15,
    width: 2.66,
    height: 2.28,
    gears: 6,
    massKg: 2210,
    redlineRpm: 6400,
    dragCoeff: 0.0072,
    drivetrain: 'AWD',
    suspensionStiffness: 64,
    suspensionDamping: 9.0,
    peakGripG: 1.04,
  },
  {
    id: 'city_sedan',
    name: 'Downtown Sedan',
    bodyColor: 0x0ea5e9,
    accentColor: 0x22262e,
    maxSpeedKmh: 208,
    accel: 11.2,
    brakeDecel: 22,
    turnRate: 2.34,
    length: 6.76,
    width: 2.46,
    height: 1.82,
    gears: 6,
    massKg: 1550,
    redlineRpm: 6600,
    dragCoeff: 0.0054,
    drivetrain: 'AWD',
    suspensionStiffness: 76,
    suspensionDamping: 10.2,
    peakGripG: 1.02,
  },
];

export function speedMsToKmh(speedMs: number): number {
  return Math.abs(speedMs) * 3.6;
}

const GEAR_SPLIT_FRACTIONS: Record<number, number[]> = {
  5: [0, 0.24, 0.44, 0.65, 0.84, 1.0],
  6: [0, 0.19, 0.35, 0.52, 0.69, 0.86, 1.0],
  7: [0, 0.16, 0.3, 0.45, 0.6, 0.74, 0.88, 1.0],
};

export function computeGearInfo(
  speedMs: number,
  maxSpeedKmh: number,
  gears = 6,
  redlineRpm = 6800,
): { label: string; gearIndex: number; rpm: number } {
  const kmh = speedMsToKmh(speedMs);
  if (kmh < 1.2) return { label: 'N', gearIndex: 0, rpm: 880 };
  if (speedMs < -0.6) {
    const revNorm = Math.min(1, kmh / 45);
    return { label: 'R', gearIndex: -1, rpm: Math.round(950 + revNorm * (redlineRpm * 0.68)) };
  }
  const splits = GEAR_SPLIT_FRACTIONS[gears] ?? GEAR_SPLIT_FRACTIONS[6];
  const speedRatio = Math.min(0.999, kmh / Math.max(40, maxSpeedKmh));
  let g = 1;
  for (let i = 1; i < splits.length; i++) {
    if (speedRatio >= splits[i - 1]) g = i;
  }
  const low = splits[g - 1];
  const high = splits[g];
  const inGearNorm = Math.max(0, Math.min(1, (speedRatio - low) / Math.max(0.05, high - low)));
  const rpm = Math.round(Math.max(1200, (0.34 + inGearNorm * 0.64) * redlineRpm));
  return { label: `D${g}`, gearIndex: g, rpm };
}

export function computeGearLabel(speedMs: number, maxSpeedKmh: number, gears = 6): string {
  return computeGearInfo(speedMs, maxSpeedKmh, gears).label;
}

export interface StepInput {
  throttle: number; // -1..1
  steer: number; // -1..1 (+1 left, -1 right in Three.js yaw)
  boost: boolean;
  handbrake: boolean;
  driveMode?: DriveMode;
  surfaceGrip?: number; // 1.0 dry asphalt, ~0.86 snowy/damp road
  flyUp?: boolean;
  flyDown?: boolean;
}

export interface KinematicActor {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number; // m/s signed along forward vector (sin(yaw), cos(yaw))
  steerAngle: number;
  pitch: number;
  roll: number;
  wheelSpin: number;
  // Advanced dynamic simulation state (optional for backward compatibility, populated by stepVehiclePhysics)
  lateralSpeed?: number; // m/s perpendicular right-hand lateral slip velocity
  yawRate?: number;
  heave?: number;
  heaveVel?: number;
  pitchVel?: number;
  rollVel?: number;
  wheelCompression?: [number, number, number, number]; // [FL, FR, RL, RR] vertical suspension offset in meters
  tireGrip?: number; // 0..1 normalized remaining lateral tire grip
  slipAngleDeg?: number;
  absActive?: boolean;
  tcsActive?: boolean;
  isDrifting?: boolean;
  isBraking?: boolean;
  brakePressure?: number; // 0..1 hydraulic caliper line pressure
  rearLock?: boolean;
  reverseHoldTimer?: number;
  lateralG?: number;
  longitudinalG?: number;
  flyMode?: boolean;
  verticalSpeed?: number;
}

export interface ImpactInfo {
  hit: boolean;
  severity: number; // 0..1 normalized impact intensity
  hitX: number;
  hitY: number;
  hitZ: number;
  normalX: number;
  normalZ: number;
}

/**
 * Resolves circle vs oriented building footprint, landmarks, Cairo Tower plaza curb, & Nile quay bounds.
 * Returns adjusted (x, z), impact normal, and whether a collision occurred.
 */
export function resolveWorldCollisions(
  x: number,
  y: number,
  z: number,
  radius: number,
  prevX: number,
  prevZ: number,
): {
  x: number;
  y: number;
  z: number;
  hit: boolean;
  normalX: number;
  normalZ: number;
  onBridge: boolean;
  bridgeName: string | null;
} {
  let nx = Math.max(-WORLD_HALF_EXTENT + 20, Math.min(WORLD_HALF_EXTENT - 20, x));
  let nz = Math.max(-WORLD_HALF_EXTENT + 20, Math.min(WORLD_HALF_EXTENT - 20, z));
  let hit = nx !== x || nz !== z;
  let normalX = nx !== x ? Math.sign(nx - x) : 0;
  let normalZ = nz !== z ? Math.sign(nz - z) : 0;

  const elev = sampleRoadElevation(nx, nz, y);
  let ny = elev.height;

  // Solid concrete parapet guardrails on elevated bridges/flyover (prevents phasing through bridge edges!)
  if (
    elev.onBridge &&
    elev.clampX !== undefined &&
    elev.clampZ !== undefined &&
    elev.guardNormalX !== undefined &&
    elev.guardNormalZ !== undefined
  ) {
    nx = elev.clampX;
    nz = elev.clampZ;
    normalX = elev.guardNormalX;
    normalZ = elev.guardNormalZ;
    hit = true;
  }

  // Prevent driving/walking straight into the Nile River when NOT on a bridge deck
  if (!elev.onBridge && isPointInWater(nx, nz)) {
    const prevElev = sampleRoadElevation(prevX, prevZ, y);
    if (prevElev.onBridge) {
      nx = prevX;
      nz = prevZ;
      ny = prevElev.height;
    } else if (!isPointInWater(prevX, prevZ)) {
      const dx = prevX - nx;
      const dz = prevZ - nz;
      const len = Math.hypot(dx, dz) || 1;
      normalX = dx / len;
      normalZ = dz / len;
      nx = prevX;
      nz = prevZ;
    }
    hit = true;
  }

  // Only collide with buildings when near ground level (elevated highway clears podium edges)
  if (ny < 6) {
    // 2-iteration resolution prevents wedging or pushing through an adjacent wall on tight corners
    for (let iter = 0; iter < 2; iter++) {
      let iterHit = false;
      for (const b of CAIRO_BUILDINGS) {
        if (b.noCollide) continue;
        const dx = nx - b.x;
        const dz = nz - b.z;
        const maxR = (b.width + b.depth) * 0.55 + radius;
        if (Math.abs(dx) > maxR || Math.abs(dz) > maxR) continue;

        const cos = Math.cos(-b.rotation);
        const sin = Math.sin(-b.rotation);
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        const hw = b.width * 0.5 + radius;
        const hd = b.depth * 0.5 + radius;

        if (Math.abs(lx) < hw && Math.abs(lz) < hd) {
          const penX = hw - Math.abs(lx);
          const penZ = hd - Math.abs(lz);
          let plx = lx;
          let plz = lz;
          let lnx = 0;
          let lnz = 0;
          if (penX < penZ) {
            plx = lx >= 0 ? hw : -hw;
            lnx = lx >= 0 ? 1 : -1;
          } else {
            plz = lz >= 0 ? hd : -hd;
            lnz = lz >= 0 ? 1 : -1;
          }
          const cosB = Math.cos(b.rotation);
          const sinB = Math.sin(b.rotation);
          nx = b.x + (plx * cosB - plz * sinB);
          nz = b.z + (plx * sinB + plz * cosB);
          normalX = lnx * cosB - lnz * sinB;
          normalZ = lnx * sinB + lnz * cosB;
          hit = true;
          iterHit = true;
        }
      }

      // Landmark collisions: oriented box for rectangular buildings, exact cylinder for circular monuments
      for (const lm of CAIRO_LANDMARKS) {
        if (lm.kind === 'bridge_qasr' || lm.kind === 'bridge_october' || lm.kind === 'park') continue;
        const isRectLandmark =
          lm.kind === 'museum' ||
          lm.kind === 'mogamma' ||
          lm.kind === 'opera' ||
          lm.kind === 'ritz' ||
          lm.kind === 'nile_city' ||
          lm.kind === 'st_regis' ||
          lm.kind === 'four_seasons' ||
          lm.kind === 'diagrid_tower';

        if (isRectLandmark) {
          const rot = lm.rotation ?? 0;
          const dx = nx - lm.x;
          const dz = nz - lm.z;
          const extra = lm.kind === 'st_regis' || lm.kind === 'ritz' || lm.kind === 'four_seasons' ? 1.5 : 0.6;
          const hw = lm.width * 0.5 + extra + radius;
          const hd = lm.depth * 0.5 + extra + radius;
          const maxR = Math.hypot(hw, hd) + 1;
          if (Math.abs(dx) > maxR || Math.abs(dz) > maxR) continue;

          const cos = Math.cos(-rot);
          const sin = Math.sin(-rot);
          const lx = dx * cos - dz * sin;
          const lz = dx * sin + dz * cos;
          if (Math.abs(lx) < hw && Math.abs(lz) < hd) {
            const penX = hw - Math.abs(lx);
            const penZ = hd - Math.abs(lz);
            let plx = lx;
            let plz = lz;
            let lnx = 0;
            let lnz = 0;
            if (penX < penZ) {
              plx = lx >= 0 ? hw : -hw;
              lnx = lx >= 0 ? 1 : -1;
            } else {
              plz = lz >= 0 ? hd : -hd;
              lnz = lz >= 0 ? 1 : -1;
            }
            const cosB = Math.cos(rot);
            const sinB = Math.sin(rot);
            nx = lm.x + (plx * cosB - plz * sinB);
            nz = lm.z + (plx * sinB + plz * cosB);
            normalX = lnx * cosB - lnz * sinB;
            normalZ = lnx * sinB + lnz * cosB;
            hit = true;
            iterHit = true;
          }
        } else {
          const r =
            lm.kind === 'cairo_tower'
              ? 18.8 + radius
              : lm.kind === 'maspero'
                ? 18.4 + radius
                : lm.kind === 'obelisk'
                  ? 15.6 + radius
                  : Math.min(lm.width, lm.depth) * 0.5 + radius;
          const dx = nx - lm.x;
          const dz = nz - lm.z;
          const d = Math.hypot(dx, dz);
          if (d < r && d > 0.001) {
            normalX = dx / d;
            normalZ = dz / d;
            nx = lm.x + normalX * r;
            nz = lm.z + normalZ * r;
            hit = true;
            iterHit = true;
          }
        }
      }

      // Tahrir central monument island curb
      const tdx = nx - TAHRIR_CENTER.x;
      const tdz = nz - TAHRIR_CENTER.z;
      const td = Math.hypot(tdx, tdz);
      const minTahrir = 16.0 + radius;
      if (td < minTahrir && td > 0.001) {
        normalX = tdx / td;
        normalZ = tdz / td;
        nx = TAHRIR_CENTER.x + normalX * minTahrir;
        nz = TAHRIR_CENTER.z + normalZ * minTahrir;
        hit = true;
        iterHit = true;
      }

      if (!iterHit) break;
    }
  }

  return { x: nx, y: ny, z: nz, hit, normalX, normalZ, onBridge: elev.onBridge, bridgeName: elev.bridgeName };
}

export interface TrafficCollider {
  x: number;
  y: number;
  z: number;
  yaw: number;
  radius: number;
  length?: number;
  width?: number;
  currentSpeed: number;
  knockVx?: number;
  knockVz?: number;
  yawKick?: number;
  hitTimer?: number;
}

/**
 * Resolves solid bumper-to-bumper oriented 3-sphere collision between the player vehicle and AI traffic cars.
 * Covers full hood, cabin, and rear bumper lengths so cars never clip corners or phase through each other,
 * applying mutual separation, knockback impulse, and yaw spin onto hit AI cars.
 */
export function resolveTrafficCollisions(
  state: KinematicActor,
  playerWidth: number,
  playerLength: number,
  traffic: TrafficCollider[],
): ImpactInfo {
  let hit = false;
  let severity = 0;
  let hitX = state.x;
  let hitY = state.y + 0.85;
  let hitZ = state.z;
  let normalX = 0;
  let normalZ = 0;

  const pfx = Math.sin(state.yaw);
  const pfz = Math.cos(state.yaw);
  const pR = playerWidth * 0.52;
  const pSpan = Math.max(0.5, playerLength * 0.5 - pR * 0.78);
  const pOffsets = [-pSpan, 0, pSpan];

  for (const agent of traffic) {
    if (Math.abs(agent.y - state.y) > 2.6) continue;
    const tLen = agent.length ?? agent.radius * 2.9;
    const tWid = agent.width ?? agent.radius * 1.4;
    if (Math.hypot(state.x - agent.x, state.z - agent.z) > (playerLength + tLen) * 0.75) continue;

    const tfx = Math.sin(agent.yaw);
    const tfz = Math.cos(agent.yaw);
    const tR = tWid * 0.52;
    const tSpan = Math.max(0.5, tLen * 0.5 - tR * 0.78);
    const tOffsets = [-tSpan, 0, tSpan];

    let maxOverlap = 0;
    let bestNx = 0;
    let bestNz = 0;
    let bestContactX = agent.x;
    let bestContactZ = agent.z;
    let bestAgentOff = 0;

    for (const po of pOffsets) {
      const px = state.x + pfx * po;
      const pz = state.z + pfz * po;
      for (const to of tOffsets) {
        const tx = agent.x + tfx * to;
        const tz = agent.z + tfz * to;
        const dx = px - tx;
        const dz = pz - tz;
        const minDist = pR + tR;
        const d = Math.hypot(dx, dz);
        if (d < minDist && d > 0.0005) {
          const ov = minDist - d;
          if (ov > maxOverlap) {
            maxOverlap = ov;
            bestNx = dx / d;
            bestNz = dz / d;
            bestContactX = tx + bestNx * tR;
            bestContactZ = tz + bestNz * tR;
            bestAgentOff = to;
          }
        }
      }
    }

    if (maxOverlap > 0) {
      // Mutual physical separation (player pushed clear, AI car knocked visibly sideways/forward)
      const pPush = maxOverlap * 0.68 + 0.06;
      const tPush = maxOverlap * 0.34;
      state.x += bestNx * pPush;
      state.z += bestNz * pPush;
      agent.x -= bestNx * tPush;
      agent.z -= bestNz * tPush;

      const pvx = pfx * state.speed;
      const pvz = pfz * state.speed;
      const tvx = tfx * agent.currentSpeed + (agent.knockVx ?? 0);
      const tvz = tfz * agent.currentSpeed + (agent.knockVz ?? 0);
      const relAlongN = (pvx - tvx) * bestNx + (pvz - tvz) * bestNz;

      const closingSpd = Math.max(Math.abs(relAlongN), Math.abs(state.speed) * 0.32);
      const curSev = Math.min(1, closingSpd / 26);
      if (curSev > severity) {
        severity = curSev;
        hitX = bestContactX;
        hitY = state.y + 0.85;
        hitZ = bestContactZ;
        normalX = bestNx;
        normalZ = bestNz;
      }

      if (relAlongN < -0.25) {
        const knockImpulse = Math.min(18, Math.abs(relAlongN) * 0.72);
        agent.knockVx = (agent.knockVx ?? 0) - bestNx * knockImpulse;
        agent.knockVz = (agent.knockVz ?? 0) - bestNz * knockImpulse;
        // Torque around AI car center: hitting front bumper or rear quarter spins its nose realistically
        const torqueCross = (tfx * bestNz - tfz * bestNx) * (bestAgentOff >= 0 ? 1 : -1);
        agent.yawKick = (agent.yawKick ?? 0) + torqueCross * Math.min(0.45, knockImpulse * 0.028);
        agent.hitTimer = 1.25;
        agent.currentSpeed = Math.max(0, agent.currentSpeed * 0.25);

        const alignment = Math.abs(pfx * bestNx + pfz * bestNz);
        if (relAlongN < -9 && alignment > 0.55) {
          state.speed *= -0.24;
        } else {
          state.speed *= 0.45;
        }
      }
      hit = true;
    }
  }

  return { hit, severity, hitX, hitY, hitZ, normalX, normalZ };
}

/** Keeps on-foot pedestrians cleanly outside oncoming traffic car hulls along their full length. */
export function resolvePedestrianTrafficCollision(
  human: { x: number; y: number; z: number },
  humanRadius: number,
  traffic: TrafficCollider[],
): boolean {
  let collided = false;
  for (const agent of traffic) {
    if (Math.abs(agent.y - human.y) > 2.4) continue;
    const tLen = agent.length ?? agent.radius * 2.9;
    const tWid = agent.width ?? agent.radius * 1.4;
    if (Math.hypot(human.x - agent.x, human.z - agent.z) > tLen * 0.75 + humanRadius) continue;

    const tfx = Math.sin(agent.yaw);
    const tfz = Math.cos(agent.yaw);
    const tR = tWid * 0.52;
    const tSpan = Math.max(0.5, tLen * 0.5 - tR * 0.75);
    for (const to of [-tSpan, 0, tSpan]) {
      const tx = agent.x + tfx * to;
      const tz = agent.z + tfz * to;
      const dx = human.x - tx;
      const dz = human.z - tz;
      const minDist = humanRadius + tR;
      const d = Math.hypot(dx, dz);
      if (d < minDist && d > 0.0005) {
        const nx = dx / d;
        const nz = dz / d;
        human.x = tx + nx * (minDist + 0.04);
        human.z = tz + nz * (minDist + 0.04);
        collided = true;
      }
    }
  }
  return collided;
}

/**
 * Advances vehicle physics by clamped dt (<= 0.05s) using progressive torque curve,
 * multi-gear acceleration, lateral tire grip / Pacejka slip simulation, 4-corner spring-damper
 * suspension weight transfer (squat/dive/roll/heave), ABS/TCS mechanics, and swept solid collisions.
 */
export function stepVehiclePhysics(
  state: KinematicActor,
  input: StepInput,
  config: VehicleConfig,
  rawDt: number,
): { hit: boolean; severity: number; bridgeName: string | null; impactPoint: { x: number; y: number; z: number } | null } {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  const driveMode: DriveMode = input.driveMode ?? 'sport';
  const surfaceGrip = Math.max(0.55, Math.min(1.1, input.surfaceGrip ?? 0.92));

  let latSpeed = state.lateralSpeed ?? 0;
  let yawRate = state.yawRate ?? 0;
  let heave = state.heave ?? 0;
  let heaveVel = state.heaveVel ?? 0;
  let pitchVel = state.pitchVel ?? 0;
  let rollVel = state.rollVel ?? 0;
  let brakePressure = state.brakePressure ?? 0;
  let reverseHoldTimer = state.reverseHoldTimer ?? 0;

  const maxSpeedMs = (config.maxSpeedKmh / 3.6) * (input.boost ? 1.18 : 1.0);
  const reverseMaxMs = 13.5;

  const prevSpeed = state.speed;
  const speedAbs = Math.abs(state.speed);
  const gearInfo = computeGearInfo(state.speed, config.maxSpeedKmh, config.gears, config.redlineRpm);
  const rpmNorm = Math.max(0, Math.min(1, (gearInfo.rpm - 880) / Math.max(1000, config.redlineRpm - 880)));
  const torqueCurve = 0.78 + Math.sin(rpmNorm * Math.PI * 0.85) * 0.42;
  const gearMult = gearInfo.gearIndex <= 0 ? 1.15 : 1.38 / (1 + (gearInfo.gearIndex - 1) * 0.2);

  // Aero drag + rolling resistance + cornering scrub resistance
  const aeroDrag = config.dragCoeff * speedAbs * speedAbs;
  const rollResist = 0.95 + speedAbs * 0.04 + Math.abs(latSpeed) * 0.14;

  // Traction control limits wheelspin when cornering hard under full boost/throttle in Comfort/Sport
  const slipRatioEst = Math.abs(latSpeed) / Math.max(4, speedAbs);
  const tcsEngage =
    driveMode !== 'drift' &&
    input.throttle > 0.4 &&
    speedAbs > 5 &&
    slipRatioEst > (driveMode === 'comfort' ? 0.14 : 0.24) / surfaceGrip;
  const tcsCut = tcsEngage ? (driveMode === 'comfort' ? 0.68 : 0.85) : 1.0;

  // Detect service braking (opposing motion direction) vs shifting into Reverse
  const forwardBraking = state.speed > 0.22 && input.throttle < -0.04;
  const reverseBraking = state.speed < -0.22 && input.throttle > 0.04;
  const isServiceBraking = forwardBraking || reverseBraking;
  const isHandbraking = input.handbrake && speedAbs > 0.22;
  const isBraking = isServiceBraking || isHandbraking;

  // Progressive hydraulic brake pressure buildup (simulates master cylinder & caliper pad clamp)
  const targetBrakePressure = isServiceBraking
    ? Math.min(1, Math.abs(input.throttle) * 1.05)
    : input.handbrake
      ? 0.92
      : 0;
  if (targetBrakePressure > brakePressure) {
    brakePressure = Math.min(targetBrakePressure, brakePressure + 11.5 * dt);
  } else {
    brakePressure = Math.max(targetBrakePressure, brakePressure - 16.5 * dt);
  }

  // Combined traction-circle tire limit for braking + cornering + ABS modulation
  const modeBrakeGripMult = driveMode === 'comfort' ? 1.03 : driveMode === 'drift' ? 0.9 : 1.0;
  const peakTireAccel = config.peakGripG * surfaceGrip * modeBrakeGripMult * 9.81;
  const approxLatG = Math.abs(yawRate * state.speed) / 9.81;
  const reqBrakeDecel = config.brakeDecel * Math.max(0.28, brakePressure);
  const combinedLoadRatio =
    Math.hypot(reqBrakeDecel / 9.81, approxLatG * 0.72) / Math.max(0.45, config.peakGripG * surfaceGrip);

  let absActive = false;
  if (isServiceBraking && speedAbs > 3.8 && (combinedLoadRatio > 0.84 || (surfaceGrip < 0.94 && brakePressure > 0.6))) {
    absActive = true;
  }

  // High-frequency ABS hydraulic cadence preserves ~88-98% peak stopping bite while keeping steering alive
  const absPulse = absActive ? 0.87 + 0.11 * (0.5 + 0.5 * Math.sin(state.wheelSpin * 2.9)) : 1.0;

  if (forwardBraking) {
    // Realistic service brakes slow forward momentum down to 0 before Reverse can engage
    const tireLimitedDecel = Math.min(reqBrakeDecel, peakTireAccel * 1.18) * absPulse;
    const totalStopDecel = tireLimitedDecel + aeroDrag + rollResist;
    reverseHoldTimer = 0.22; // Brief stop-hold before shifting into Reverse
    if (state.speed <= totalStopDecel * dt) {
      state.speed = 0;
    } else {
      state.speed -= totalStopDecel * dt;
    }
  } else if (reverseBraking) {
    const tireLimitedDecel = Math.min(reqBrakeDecel, peakTireAccel * 1.12) * absPulse;
    const totalStopDecel = tireLimitedDecel + aeroDrag + rollResist;
    if (Math.abs(state.speed) <= totalStopDecel * dt) {
      state.speed = 0;
    } else {
      state.speed += totalStopDecel * dt;
    }
  } else if (input.throttle > 0.01) {
    reverseHoldTimer = 0;
    const accelBoost = input.boost ? 1.32 : 1.0;
    const driveForce = config.accel * torqueCurve * gearMult * accelBoost * tcsCut;
    state.speed += (driveForce * input.throttle - Math.sign(state.speed) * (aeroDrag + rollResist)) * dt;
  } else if (input.throttle < -0.01) {
    if (state.speed >= -0.05 && reverseHoldTimer > 0) {
      // Hold stopped cleanly under footbrake momentarily before engaging Reverse gear
      reverseHoldTimer = Math.max(0, reverseHoldTimer - dt);
      state.speed = 0;
    } else {
      const revAccel = config.accel * 0.56;
      state.speed += (revAccel * input.throttle - Math.sign(state.speed) * (aeroDrag + rollResist)) * dt;
    }
  } else {
    reverseHoldTimer = 0;
    const coastDrag = aeroDrag + rollResist + 1.55;
    if (speedAbs <= coastDrag * dt) {
      state.speed = 0;
    } else {
      state.speed -= Math.sign(state.speed) * coastDrag * dt;
    }
  }

  // Handbrake clamps rear drums solidly (~68% of 4-wheel braking capacity) and locks rear axle at speed
  const rearLock = input.handbrake && speedAbs > 3.2;
  if (input.handbrake) {
    const hbDrag = Math.min(config.brakeDecel * 0.72, peakTireAccel * 0.88) + 2.5;
    if (Math.abs(state.speed) <= hbDrag * dt) state.speed = 0;
    else state.speed -= Math.sign(state.speed) * hbDrag * dt;
  }

  state.speed = Math.max(-reverseMaxMs, Math.min(maxSpeedMs, state.speed));
  const longAccel = (state.speed - prevSpeed) / Math.max(0.005, dt);

  // Realistic vehicle steering rack & bicycle model kinematics
  const maxSteerRad = driveMode === 'drift' ? 0.78 : driveMode === 'comfort' ? 0.65 : 0.72;
  const speedSteerDamp = 1 / (1 + speedAbs * 0.016);
  const targetSteerAngle = input.steer * maxSteerRad * (0.55 + 0.45 * speedSteerDamp);
  const steerReturnRate = input.steer === 0 ? 24 : 18;
  state.steerAngle += (targetSteerAngle - state.steerAngle) * (1 - Math.exp(-steerReturnRate * dt));

  // Tire grip & bicycle lateral slip simulation
  const fwdAbs = Math.abs(state.speed);
  const slipAngleRad = Math.atan2(latSpeed, Math.max(2.2, fwdAbs));
  const slipAngleDeg = Math.min(48, Math.abs((slipAngleRad * 180) / Math.PI));

  // Dynamic front/rear weight transfer + brake bias affects cornering traction
  const modeGripMult = driveMode === 'comfort' ? 1.08 : driveMode === 'drift' ? 0.72 : 0.96;
  const handbrakeRearCut = input.handbrake ? 0.34 : 1.0;
  // Trail-braking slightly sharpens front bite while lightening rear stability under heavy braking
  const trailBrakePenalty = isServiceBraking && Math.abs(input.steer) > 0.35 && combinedLoadRatio > 0.92 ? 0.88 : 1.0;
  const rwdThrottleOversteer =
    config.drivetrain === 'RWD' && input.throttle > 0.65 && Math.abs(input.steer) > 0.35
      ? driveMode === 'drift'
        ? 0.68
        : 0.88
      : 1.0;
  const effectiveGrip =
    config.peakGripG * surfaceGrip * modeGripMult * handbrakeRearCut * rwdThrottleOversteer * trailBrakePenalty;

  let targetYawRate = 0;
  if (fwdAbs > 0.2) {
    // Accurate bicycle model: omega = (v / wheelbase) * tan(delta)
    const wheelbase = Math.max(2.2, config.length * 0.74);
    const bicycleOmega = (state.speed / wheelbase) * Math.tan(state.steerAngle);
    const highSpeedStability = 1 / (1 + fwdAbs * 0.015);
    const absSteerAuth = absActive ? 0.88 : 1.0;
    const driftBonus = input.handbrake ? 1.48 : driveMode === 'drift' ? 1.25 : 1.0;
    targetYawRate = bicycleOmega * highSpeedStability * absSteerAuth * driftBonus;
  }
  const yawStiff = input.handbrake ? 8.5 : driveMode === 'drift' ? 10.5 : 15.0;
  yawRate += (targetYawRate - yawRate) * (1 - Math.exp(-yawStiff * dt));
  state.yaw += yawRate * dt;

  // Centrifugal lateral force kicks out tail smoothly when speed/steer exceeds tire grip threshold
  const centrifugal = -yawRate * state.speed;
  const tireMaxLatAccel = effectiveGrip * 9.81;
  const lateralRecoveryRate = Math.min(16, (tireMaxLatAccel / Math.max(4, fwdAbs + 3.5)) * 4.8);

  if (Math.abs(centrifugal) > tireMaxLatAccel * 0.72 || input.handbrake || driveMode === 'drift') {
    const excessRatio = Math.max(0, (Math.abs(centrifugal) - tireMaxLatAccel * 0.62) / 9.81);
    const kick = (input.handbrake ? 0.58 : driveMode === 'drift' ? 0.42 : 0.24) + excessRatio * 0.35;
    latSpeed += centrifugal * Math.min(0.85, kick) * dt;
  }
  latSpeed *= Math.exp(-lateralRecoveryRate * dt);
  if (fwdAbs < 0.35 && Math.abs(latSpeed) < 0.15) latSpeed = 0;
  latSpeed = Math.max(-22, Math.min(22, latSpeed));

  // Normalized tire grip & drift detection
  const totalDemandG = Math.hypot(longAccel, centrifugal) / 9.81;
  const gripUtilization = totalDemandG / Math.max(0.4, effectiveGrip);
  const rawGrip = Math.max(0.18, Math.min(1.0, 1.08 - gripUtilization * 0.42 - (slipAngleDeg / 55) * 0.35));
  const tireGrip = fwdAbs < 0.6 && Math.abs(latSpeed) < 0.35 ? 1.0 : rawGrip;
  const isDrifting = fwdAbs > 7.5 && (slipAngleDeg > 8.5 || (input.handbrake && Math.abs(input.steer) > 0.2));

  // Integrated world velocity vector (forward + lateral slip perpendicular right vector)
  const fx = Math.sin(state.yaw);
  const fz = Math.cos(state.yaw);
  const rx = -fz;
  const rz = fx;
  const vx = fx * state.speed + rx * latSpeed;
  const vz = fz * state.speed + rz * latSpeed;

  const totalDist = Math.hypot(vx * dt, vz * dt);
  const radius = config.width * 0.68;
  const subSteps = Math.max(1, Math.ceil(totalDist / 0.8));
  const stepX = (vx * dt) / subSteps;
  const stepZ = (vz * dt) / subSteps;

  let anyHit = false;
  let lastNormalX = 0;
  let lastNormalZ = 0;
  let lastBridgeName: string | null = null;
  let targetY = state.y;

  for (let s = 0; s < subSteps; s++) {
    const prevX = state.x;
    const prevZ = state.z;
    const nextX = state.x + stepX;
    const nextZ = state.z + stepZ;
    const col = resolveWorldCollisions(nextX, state.y, nextZ, radius, prevX, prevZ);
    state.x = col.x;
    state.z = col.z;
    targetY = col.y;
    lastBridgeName = col.bridgeName;
    if (col.hit) {
      anyHit = true;
      lastNormalX = col.normalX;
      lastNormalZ = col.normalZ;
      break;
    }
  }

  const flyMode = Boolean(input.flyUp || input.flyDown || state.flyMode);
  state.flyMode = flyMode;

  if (flyMode) {
    const verticalAccel = (input.flyUp ? 24 : 0) - (input.flyDown ? 24 : 0);
    state.verticalSpeed = (state.verticalSpeed ?? 0) + verticalAccel * dt;
    state.verticalSpeed *= Math.exp(-4.5 * dt);
    state.y += state.verticalSpeed * dt;
    state.y = Math.max(targetY, Math.min(320, state.y));
  } else {
    state.verticalSpeed = 0;
    // Road contact clamping: tires never sink through rising bridge/flyover ramps; downhill settles smoothly
    const elevDelta = targetY - state.y;
    if (elevDelta > 0) {
      if (elevDelta > 0.04 && fwdAbs > 6) {
        heaveVel -= Math.min(0.65, elevDelta * 1.9);
      }
      state.y = targetY;
    } else {
      state.y += elevDelta * (1 - Math.exp(-22 * dt));
      if (Math.abs(targetY - state.y) < 0.01) state.y = targetY;
    }
  }

  let severity = 0;
  let impactPoint: { x: number; y: number; z: number } | null = null;
  if (anyHit) {
    const approach = Math.abs(fx * lastNormalX + fz * lastNormalZ) * Math.abs(state.speed);
    severity = Math.min(1, approach / 26);
    impactPoint = {
      x: state.x - lastNormalX * (radius * 0.9),
      y: state.y + 0.72,
      z: state.z - lastNormalZ * (radius * 0.9),
    };
    heaveVel += severity * 0.85;
    pitchVel -= severity * 0.65;
    latSpeed *= 0.35;
    if (approach > 7) {
      state.speed *= -0.22;
    } else {
      state.speed *= 0.62;
    }
  }

  // 2nd-order Spring-Damper Suspension Mechanics (Heave + Squat/Brake-Dive Pitch + Cornering Roll)
  const kSpring = config.suspensionStiffness;
  const cDamper = config.suspensionDamping;
  const softMult = driveMode === 'comfort' ? 1.28 : driveMode === 'drift' ? 0.78 : 1.0;

  // Noticeable authentic nose dive under hard braking (negative longAccel -> positive +X nose-down pitch)
  const diveGain = longAccel < -1 ? 172 : 215;
  const targetPitch = Math.max(-0.088, Math.min(0.088, (-longAccel / diveGain) * softMult));
  const latAccelG = centrifugal / 9.81;
  const targetRoll = Math.max(
    -0.095,
    Math.min(0.095, (latAccelG * 0.044 - input.steer * Math.min(1, fwdAbs / 24) * 0.018) * softMult),
  );

  // Road micro-undulation & bridge expansion bumps excite suspension slightly at speed
  const roadRipple =
    fwdAbs > 2
      ? Math.sin(state.x * 0.42 + state.z * 0.42) * Math.min(0.012, fwdAbs * 0.00038)
      : 0;

  const heaveAcc = (roadRipple - heave) * kSpring * 0.75 - heaveVel * cDamper;
  heaveVel += heaveAcc * dt;
  heave = Math.max(-0.11, Math.min(0.11, heave + heaveVel * dt));

  const pitchAcc = (targetPitch - state.pitch) * kSpring - pitchVel * cDamper;
  pitchVel += pitchAcc * dt;
  state.pitch = Math.max(-0.11, Math.min(0.11, state.pitch + pitchVel * dt));

  const rollAcc = (targetRoll - state.roll) * kSpring - rollVel * cDamper;
  rollVel += rollAcc * dt;
  state.roll = Math.max(-0.12, Math.min(0.12, state.roll + rollVel * dt));

  // Independent 4-corner wheel travel (FL, FR, RL, RR) responding to pitch, roll & heave
  const pitchComp = state.pitch * 0.9;
  const rollComp = state.roll * 0.85;
  const fl = Math.max(-0.09, Math.min(0.09, -heave + pitchComp + rollComp));
  const fr = Math.max(-0.09, Math.min(0.09, -heave + pitchComp - rollComp));
  const rl = Math.max(-0.09, Math.min(0.09, -heave - pitchComp + rollComp));
  const rr = Math.max(-0.09, Math.min(0.09, -heave - pitchComp - rollComp));

  state.wheelSpin += (state.speed * dt) / 0.36;
  state.lateralSpeed = latSpeed;
  state.yawRate = yawRate;
  state.heave = heave;
  state.heaveVel = heaveVel;
  state.pitchVel = pitchVel;
  state.rollVel = rollVel;
  state.wheelCompression = [fl, fr, rl, rr];
  state.tireGrip = Number(tireGrip.toFixed(2));
  state.slipAngleDeg = Number(slipAngleDeg.toFixed(1));
  state.absActive = absActive;
  state.tcsActive = tcsEngage;
  state.isDrifting = isDrifting;
  state.isBraking = isBraking;
  state.brakePressure = Number(brakePressure.toFixed(2));
  state.rearLock = rearLock;
  state.reverseHoldTimer = reverseHoldTimer;
  state.lateralG = Number(latAccelG.toFixed(2));
  state.longitudinalG = Number((longAccel / 9.81).toFixed(2));

  return { hit: anyHit, severity, bridgeName: lastBridgeName, impactPoint };
}

export function formatClock24h(minutesFromMidnight: number): string {
  const total = ((Math.floor(minutesFromMidnight) % 1440) + 1440) % 1440;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function canEnterVehicle(px: number, pz: number, cx: number, cz: number, maxDist = 4.6): boolean {
  return Math.hypot(px - cx, pz - cz) <= maxDist;
}

export function getCompassHeadingDeg(yaw: number): number {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const rad = Math.atan2(fx, -fz);
  return ((rad * 180) / Math.PI + 360) % 360;
}
