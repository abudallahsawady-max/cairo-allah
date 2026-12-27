import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAIRO_BUILDINGS,
  CAIRO_LANDMARKS,
  CAIRO_ROADS,
  findNearestLandmark,
  getDistrictAt,
  isOnGeziraIsland,
  isPointInWater,
  latLonToWorld,
  PLAYER_SPAWN,
  sampleRoadElevation,
  TRAFFIC_ROUTES,
  worldToLatLon,
} from './cairoMap';

test('latLonToWorld and worldToLatLon round-trip accurately', () => {
  const sample = { lat: 30.0459, lon: 31.2243 }; // Cairo Tower area
  const world = latLonToWorld(sample.lat, sample.lon);
  const back = worldToLatLon(world.x, world.z);
  assert.ok(Math.abs(back.lat - sample.lat) < 1e-5);
  assert.ok(Math.abs(back.lon - sample.lon) < 1e-5);
});

test('Nile River and Gezira Island geometry classify water vs land properly', () => {
  // Cairo Tower sits on Gezira Island (dry land)
  const tower = CAIRO_LANDMARKS.find((l) => l.id === 'cairo_tower')!;
  assert.equal(isOnGeziraIsland(tower.x, tower.z), true);
  assert.equal(isPointInWater(tower.x, tower.z), false);
  assert.equal(getDistrictAt(tower.x, tower.z), 'zamalek');

  // Midpoint of east Nile channel between Corniche and Zamalek is water
  assert.equal(isPointInWater(-20, 16), true);
  // Midpoint of west Nile channel between Zamalek and Dokki is water
  assert.equal(isPointInWater(-205, 16), true);

  // Player spawns on dry Corniche pavement looking north toward Qasr El Nil
  assert.equal(isPointInWater(PLAYER_SPAWN.x, PLAYER_SPAWN.z), false);
});

test('Cairo map includes iconic landmarks, dense crowded buildings, and multi-lane traffic routes', () => {
  assert.ok(CAIRO_LANDMARKS.length >= 10);
  assert.ok(CAIRO_ROADS.length >= 24);
  assert.ok(CAIRO_BUILDINGS.length >= 380, `Expected crowded skyline, got ${CAIRO_BUILDINGS.length}`);
  assert.ok(TRAFFIC_ROUTES.length >= 40);

  const ids = new Set(CAIRO_LANDMARKS.map((l) => l.id));
  for (const required of ['cairo_tower', 'tahrir_obelisk', 'egyptian_museum', 'nile_city', 'maspero', 'diagrid_tower']) {
    assert.ok(ids.has(required), `Missing required Cairo landmark: ${required}`);
  }
});

test('Bridge elevation sampling lifts vehicles over water without snapping ground cars to elevated flyover', () => {
  // Center of Qasr El Nil Bridge above East Nile channel
  const qasr = sampleRoadElevation(-5, 16, 2.0);
  assert.equal(qasr.onBridge, true);
  assert.ok(qasr.height > 1.5);

  // Underneath 6th of October Flyover on ground Corniche road: ground car stays at y=0
  const groundUnder = sampleRoadElevation(42, -110, 0);
  assert.equal(groundUnder.height, 0);

  // Vehicle driving up on 6th of October Flyover stays elevated
  const flyoverTop = sampleRoadElevation(42, -110, 12.2);
  assert.equal(flyoverTop.onBridge, true);
  assert.ok(flyoverTop.height > 11);
});

test('findNearestLandmark returns Cairo Tower when near Zamalek center', () => {
  const res = findNearestLandmark(-105, 72);
  assert.equal(res.landmark.id, 'cairo_tower');
  assert.ok(res.distance < 10);
});
