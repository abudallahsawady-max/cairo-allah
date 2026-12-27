import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BIG_HIT_SEVERITY_THRESHOLD,
  canEnterVehicle,
  computeGearLabel,
  formatClock24h,
  getCompassHeadingDeg,
  MAX_BIG_HITS_BEFORE_EXPLODE,
  resolvePedestrianTrafficCollision,
  resolveTrafficCollisions,
  resolveWorldCollisions,
  stepVehiclePhysics,
  VEHICLE_CATALOG,
  type KinematicActor,
} from './physics';
import { CAIRO_BUILDINGS, CAIRO_LANDMARKS, PLAYER_SPAWN } from './cairoMap';

test('vehicle accelerates smoothly under forward throttle and shifts gears', () => {
  const coupe = VEHICLE_CATALOG[0];
  const state = {
    x: PLAYER_SPAWN.x,
    y: 0,
    z: PLAYER_SPAWN.z,
    yaw: PLAYER_SPAWN.yaw,
    speed: 0,
    steerAngle: 0,
    pitch: 0,
    roll: 0,
    wheelSpin: 0,
  };

  assert.equal(computeGearLabel(state.speed, coupe.maxSpeedKmh), 'N');

  for (let i = 0; i < 60; i++) {
    stepVehiclePhysics(state, { throttle: 1, steer: 0, boost: false, handbrake: false }, coupe, 0.03);
  }
  assert.ok(state.speed > 15, 'Vehicle should accelerate past 15 m/s');
  assert.ok(state.wheelSpin > 0, 'Wheels should rotate forward');
  assert.match(computeGearLabel(state.speed, coupe.maxSpeedKmh), /^D[1-6]$/);
});

test('vehicle stops safely and enters reverse with negative throttle', () => {
  const taxi = VEHICLE_CATALOG[1];
  const state = {
    x: PLAYER_SPAWN.x,
    y: 0,
    z: PLAYER_SPAWN.z,
    yaw: PLAYER_SPAWN.yaw,
    speed: 0,
    steerAngle: 0,
    pitch: 0,
    roll: 0,
    wheelSpin: 0,
  };
  for (let i = 0; i < 30; i++) {
    stepVehiclePhysics(state, { throttle: -1, steer: 0, boost: false, handbrake: false }, taxi, 0.03);
  }
  assert.ok(state.speed < -2);
  assert.equal(computeGearLabel(state.speed, taxi.maxSpeedKmh), 'R');
});

test('vehicle entry proximity, clock formatting, and compass heading helpers work correctly', () => {
  assert.equal(canEnterVehicle(10, 10, 12, 12), true);
  assert.equal(canEnterVehicle(10, 10, 20, 20), false);
  assert.equal(formatClock24h(51), '00:51');
  assert.equal(formatClock24h(19 * 60 + 45), '19:45');
  assert.equal(formatClock24h(-10), '23:50');
  // Facing north (-Z) corresponds to yaw = PI -> heading 0 deg
  assert.ok(Math.abs(getCompassHeadingDeg(Math.PI)) < 1 || Math.abs(getCompassHeadingDeg(Math.PI) - 360) < 1);
  assert.equal(MAX_BIG_HITS_BEFORE_EXPLODE, 3);
  assert.ok(BIG_HIT_SEVERITY_THRESHOLD > 0 && BIG_HIT_SEVERITY_THRESHOLD < 1);
});

test('high-speed vehicle cannot phase through buildings or rectangular landmarks', () => {
  const coupe = VEHICLE_CATALOG[0];
  const b = CAIRO_BUILDINGS.find((item) => !item.noCollide && item.width >= 10 && item.depth >= 10);
  assert.ok(b, 'Expected at least one solid building');

  const startX = b!.x;
  const startZ = b!.z + b!.depth * 0.5 + 4;
  const state = {
    x: startX,
    y: 0,
    z: startZ,
    yaw: Math.PI, // Facing directly -Z into building center
    speed: 72, // ~260 km/h
    steerAngle: 0,
    pitch: 0,
    roll: 0,
    wheelSpin: 0,
  };
  const res = stepVehiclePhysics(state, { throttle: 1, steer: 0, boost: true, handbrake: false }, coupe, 0.05);
  assert.equal(res.hit, true, 'High-speed ram into building must register hit');
  assert.ok(state.z >= b!.z + b!.depth * 0.5 + coupe.width * 0.65, 'Car must not tunnel inside building');

  const museum = CAIRO_LANDMARKS.find((lm) => lm.kind === 'museum');
  assert.ok(museum, 'Expected Egyptian Museum landmark');
  const col = resolveWorldCollisions(
    museum!.x + museum!.width * 0.42,
    0,
    museum!.z,
    1.4,
    museum!.x + museum!.width * 0.65,
    museum!.z,
  );
  assert.equal(col.hit, true, 'Wide rectangular landmark edge must collide solidly');
  assert.ok(col.x >= museum!.x + museum!.width * 0.5 + 1.4, 'Vehicle must be pushed cleanly outside museum edge');
});

test('bumper-to-bumper car collision detects long hood contact and knocks back traffic cars', () => {
  const coupe = VEHICLE_CATALOG[0];
  const player = {
    x: 100,
    y: 0,
    z: 100,
    yaw: 0, // Facing +Z
    speed: 24,
    steerAngle: 0,
    pitch: 0,
    roll: 0,
    wheelSpin: 0,
  };
  const traffic = [
    {
      x: 100,
      y: 0,
      z: 105.6, // Front bumper overlaps AI car rear bumper even though centers are 5.6m apart!
      yaw: 0,
      radius: 1.85,
      length: 6.4,
      width: 2.35,
      currentSpeed: 6,
      knockVx: 0,
      knockVz: 0,
      yawKick: 0,
      hitTimer: 0,
    },
  ];
  const impact = resolveTrafficCollisions(player, coupe.width, coupe.length, traffic);
  assert.equal(impact.hit, true, 'Front bumper hit should trigger solid collision');
  assert.ok(impact.severity > 0.2, 'Collision should report meaningful severity');
  assert.ok((traffic[0].knockVz ?? 0) > 2, 'Hit AI car must receive forward knockback impulse');
  assert.ok(player.z < 100, 'Player car must be pushed back cleanly');

  const ped = { x: 100, y: 0, z: 105.6 };
  const pedHit = resolvePedestrianTrafficCollision(ped, 0.55, traffic);
  assert.equal(pedHit, true, 'Walking pedestrian must collide with car body');
});

test('suspension mechanics simulate brake dive, cornering roll, and 4-wheel compression', () => {
  const coupe = VEHICLE_CATALOG[0];
  const state: KinematicActor = {
    x: PLAYER_SPAWN.x,
    y: 0,
    z: PLAYER_SPAWN.z,
    yaw: PLAYER_SPAWN.yaw,
    speed: 26,
    steerAngle: 0,
    pitch: 0,
    roll: 0,
    wheelSpin: 0,
    wheelCompression: [0, 0, 0, 0],
  };

  // Hard cornering to the left (+steer) under braking (-throttle)
  for (let i = 0; i < 12; i++) {
    stepVehiclePhysics(
      state,
      { throttle: -0.9, steer: 1.0, boost: false, handbrake: false, driveMode: 'sport', surfaceGrip: 0.88 },
      coupe,
      0.025,
    );
  }
  assert.equal(state.absActive, true, 'Hard braking on damp/snowy surface should engage ABS');
  assert.ok(Math.abs(state.roll) > 0.004, 'Hard steering at speed should induce chassis roll');
  assert.ok((state.wheelCompression ?? []).some((w) => Math.abs(w) > 0.001), '4-corner suspension compression should respond dynamically');
});

test('drift mode increases slip angle while comfort mode holds tighter tire grip', () => {
  const coupe = VEHICLE_CATALOG[0];
  const driftState: KinematicActor = {
    x: 42,
    y: 0,
    z: -40,
    yaw: Math.PI,
    speed: 24,
    steerAngle: 0,
    pitch: 0,
    roll: 0,
    wheelSpin: 0,
  };
  const comfortState: KinematicActor = { ...driftState };

  for (let i = 0; i < 18; i++) {
    stepVehiclePhysics(
      driftState,
      { throttle: 1, steer: 1, boost: false, handbrake: true, driveMode: 'drift', surfaceGrip: 0.88 },
      coupe,
      0.025,
    );
    stepVehiclePhysics(
      comfortState,
      { throttle: 1, steer: 1, boost: false, handbrake: false, driveMode: 'comfort', surfaceGrip: 0.88 },
      coupe,
      0.025,
    );
  }

  assert.ok(
    (driftState.slipAngleDeg ?? 0) > (comfortState.slipAngleDeg ?? 0),
    'Drift mode + handbrake should produce wider lateral slip angle than Comfort mode',
  );
  assert.equal(driftState.isDrifting, true, 'Sustained high slip in Drift mode should trigger drifting state');
});

test('bridge parapet guardrail keeps vehicles solidly on elevated bridge decks without falling through', () => {
  // Middle of Qasr El Nil Bridge (z = 16, elevated ~2.95m, halfWidth = 11.5m -> guardrail at ~26.45)
  const col = resolveWorldCollisions(-12, 2.95, 29, 1.4, -12, 2.95);
  assert.equal(col.hit, true, 'Bridge side guardrail must block vehicle from sliding off elevated span');
  assert.ok(col.z < 27.5, 'Vehicle should be clamped cleanly inside bridge parapet');
});

test('front wheels turn crisply toward the exact side the player steers even from standstill', () => {
  const coupe = VEHICLE_CATALOG[0];
  const base: KinematicActor = {
    x: 42,
    y: 0,
    z: 80,
    yaw: Math.PI,
    speed: 0,
    steerAngle: 0,
    pitch: 0,
    roll: 0,
    wheelSpin: 0,
  };

  // Left steer (+1) from 0 km/h
  const leftParked = { ...base };
  for (let i = 0; i < 8; i++) {
    stepVehiclePhysics(leftParked, { throttle: 0, steer: 1, boost: false, handbrake: false }, coupe, 0.03);
  }
  assert.ok(leftParked.steerAngle > 0.55, 'Steer left should angle front wheels positively (+X left)');

  // Right steer (-1) while rolling forward decreases yaw (turns right) and angles front wheels negatively
  const rightMoving = { ...base, speed: 12 };
  for (let i = 0; i < 8; i++) {
    stepVehiclePhysics(rightMoving, { throttle: 0.4, steer: -1, boost: false, handbrake: false }, coupe, 0.03);
  }
  assert.ok(rightMoving.steerAngle < -0.45, 'Steer right should angle front wheels negatively (-X right)');
  assert.ok(rightMoving.yaw < base.yaw - 0.1, 'Right steer must turn heading right');
});

test('realistic braking builds hydraulic pressure, stops to 0 before reverse, and increases stopping distance on snow', () => {
  const coupe = VEHICLE_CATALOG[0];
  const dryCar: KinematicActor = {
    x: 42,
    y: 0,
    z: 40,
    yaw: Math.PI,
    speed: 30, // 108 km/h
    steerAngle: 0,
    pitch: 0,
    roll: 0,
    wheelSpin: 0,
  };
  const snowCar: KinematicActor = { ...dryCar };

  let dryDist = 0;
  let snowDist = 0;
  let sawBrakePressure = false;
  let sawAbsOnSnow = false;

  for (let i = 0; i < 120; i++) {
    const dryPrevZ = dryCar.z;
    stepVehiclePhysics(dryCar, { throttle: -1, steer: 0, boost: false, handbrake: false, surfaceGrip: 1.0 }, coupe, 0.025);
    if (dryCar.speed > 0) dryDist += dryPrevZ - dryCar.z;
    if ((dryCar.brakePressure ?? 0) > 0.5 && dryCar.isBraking) sawBrakePressure = true;

    const snowPrevZ = snowCar.z;
    stepVehiclePhysics(snowCar, { throttle: -1, steer: 0, boost: false, handbrake: false, surfaceGrip: 0.82 }, coupe, 0.025);
    if (snowCar.speed > 0) snowDist += snowPrevZ - snowCar.z;
    if (snowCar.absActive) sawAbsOnSnow = true;
  }

  assert.equal(sawBrakePressure, true, 'Service braking should build hydraulic brake pressure');
  assert.equal(sawAbsOnSnow, true, 'Panic braking on snow/low grip should trigger ABS modulation');
  assert.ok(snowDist > dryDist * 1.1, 'Lower surface grip must lengthen real braking distance');

  // Verify immediate stop-hold transition prevents instant jump into reverse while moving fast
  const quickBrake: KinematicActor = { ...dryCar, speed: 5, x: 42, z: 40, brakePressure: 0 };
  for (let i = 0; i < 16; i++) {
    stepVehiclePhysics(quickBrake, { throttle: -1, steer: 0, boost: false, handbrake: false, surfaceGrip: 1.0 }, coupe, 0.025);
  }
  assert.equal(quickBrake.speed, 0, 'Stopping from forward speed should hold cleanly at 0 before reversing');

  // Verify handbrake locks rear axle at speed
  const hbCar: KinematicActor = { ...dryCar, speed: 18 };
  stepVehiclePhysics(hbCar, { throttle: 0, steer: 0.5, boost: false, handbrake: true, surfaceGrip: 0.95 }, coupe, 0.025);
  assert.equal(hbCar.rearLock, true, 'Pulling handbrake at speed should lock rear axle');
});


