import * as THREE from 'three';
import {
  CAIRO_BUILDINGS,
  CAIRO_LANDMARKS,
  CAIRO_PARKS,
  CAIRO_ROADS,
  CAIRO_TOWER_CENTER,
  CAIRO_TOWER_RING_RADIUS,
  getGeziraPolygon,
  getNileEastBankX,
  getNileWestBankX,
  isOnGeziraIsland,
  isPointInWater,
  MAJOR_INTERSECTIONS,
  TAHRIR_CENTER,
  WATER_LEVEL,
  type CairoLandmark,
  type RoadPolyline,
  type Vec2,
} from '../cairoMap';
import type { CairoTexturePack } from '../textures';

export interface AnimatedBoat {
  mesh: THREE.Group;
  laneX: number;
  speed: number;
  direction: 1 | -1;
  minZ: number;
  maxZ: number;
  bobPhase: number;
}

export interface AnimatedBird {
  root: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  centerX: number;
  centerZ: number;
  radius: number;
  altitude: number;
  speed: number;
  phase: number;
}

export interface CairoCityBuild {
  group: THREE.Group;
  waterMesh: THREE.Mesh;
  waterMaterial: THREE.ShaderMaterial;
  emissiveFacadeMaterials: THREE.MeshStandardMaterial[];
  apartmentGlowMaterials: THREE.MeshStandardMaterial[];
  lampBulbMaterial: THREE.MeshBasicMaterial;
  lampHaloMaterial: THREE.PointsMaterial;
  trafficSignalGroups: Array<{ red: THREE.Mesh; amber: THREE.Mesh; green: THREE.Mesh; phase: number }>;
  boats: AnimatedBoat[];
  birds: AnimatedBird[];
  beacons: THREE.Mesh[];
  dispose: () => void;
}

function buildExtrudedPoly(points: Vec2[], height: number, yBase: number, material: THREE.Material): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(points[0].x, -points[0].z);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i].x, -points[i].z);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = yBase;
  mesh.receiveShadow = true;
  return mesh;
}

/** Builds a smooth ribbon mesh following a road/bridge polyline with dark realistic concrete girders, parapets & LED strips. */
function buildRoadRibbon(
  road: RoadPolyline,
  material: THREE.Material,
  yOffset: number,
  extraSideWalls = false,
  accentStripMat?: THREE.MeshBasicMaterial,
): THREE.Group {
  const g = new THREE.Group();
  const pts = road.points;
  const elevs = road.elevations ?? pts.map(() => 0);
  const hw = road.width * 0.5;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  let accumDist = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const tLen = Math.hypot(tx, tz) || 1;
    tx /= tLen;
    tz /= tLen;
    const rx = -tz;
    const rz = tx;

    if (i > 0) {
      accumDist += Math.hypot(p.x - prev.x, p.z - prev.z);
    }

    const y = elevs[i] + yOffset;
    positions.push(p.x - rx * hw, y, p.z - rz * hw);
    positions.push(p.x + rx * hw, y, p.z + rz * hw);
    normals.push(0, 1, 0, 0, 1, 0);
    const vCoord = accumDist / Math.max(12, road.width * 1.15);
    uvs.push(0, vCoord, 1, vCoord);

    if (i < pts.length - 1) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2);
      indices.push(a + 1, a + 3, a + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const deck = new THREE.Mesh(geo, material);
  deck.receiveShadow = true;
  g.add(deck);

  if (extraSideWalls) {
    // Weathered dark concrete girders & steel-capped parapets (no blinding white ribbons!)
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x52555c, roughness: 0.88, metalness: 0.08 });
    const girderMat = new THREE.MeshStandardMaterial({ color: 0x363940, roughness: 0.84, metalness: 0.14 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x5f6268, roughness: 0.62, metalness: 0.32 });
    const steelTopMat = new THREE.MeshStandardMaterial({ color: 0x262a32, roughness: 0.42, metalness: 0.68 });

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const ya = elevs[i];
      const yb = elevs[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dy = yb - ya;
      const horizLen = Math.hypot(dx, dz);
      const fullLen = Math.hypot(horizLen, dy);
      const mx = (a.x + b.x) * 0.5;
      const my = (ya + yb) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      const yaw = Math.atan2(dx, dz);
      const pitch = -Math.atan2(dy, horizLen);

      const segGroup = new THREE.Group();
      segGroup.position.set(mx, my, mz);
      segGroup.rotation.order = 'YXZ';
      segGroup.rotation.y = yaw;
      segGroup.rotation.x = pitch;

      const girder = new THREE.Mesh(new THREE.BoxGeometry(road.width + 0.8, 1.35, fullLen + 0.5), girderMat);
      girder.position.y = -0.68;
      girder.castShadow = true;
      girder.receiveShadow = true;
      segGroup.add(girder);

      for (const sx of [-(hw + 0.38), hw + 0.38]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.88, fullLen + 0.35), railMat);
        wall.position.set(sx, 0.44, 0);
        segGroup.add(wall);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, fullLen + 0.35), steelTopMat);
        cap.position.set(sx, 0.92, 0);
        segGroup.add(cap);

        if (accentStripMat) {
          const strip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, fullLen + 0.1), accentStripMat);
          strip.position.set(sx + (sx > 0 ? -0.34 : 0.34), 0.72, 0);
          segGroup.add(strip);
        }
      }
      g.add(segGroup);

      if (i > 0 && ya > 1.3) {
        const pierH = ya - WATER_LEVEL + 1.0;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(road.width * 0.86, 1.15, 2.2), concreteMat);
        cap.position.set(a.x, ya - 1.5, a.z);
        cap.rotation.y = yaw;
        g.add(cap);

        for (const offset of [-hw * 0.42, hw * 0.42]) {
          const px = a.x + Math.cos(yaw) * offset;
          const pz = a.z - Math.sin(yaw) * offset;
          const col = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.34, pierH, 12), concreteMat);
          col.position.set(px, WATER_LEVEL + pierH * 0.5 - 0.8, pz);
          col.castShadow = true;
          col.receiveShadow = true;
          g.add(col);
        }
      }
    }
  }

  return g;
}

/** Sculpted bronze lion statue flanking Qasr El Nil Bridge portals. */
function buildBridgeLion(): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8f7d65, roughness: 0.82 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x2f261c, roughness: 0.34, metalness: 0.78 });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.1, 4.2), stoneMat);
  plinth.position.y = 1.05;
  plinth.castShadow = true;
  g.add(plinth);
  const plinthCap = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.28, 4.5), stoneMat);
  plinthCap.position.y = 2.22;
  g.add(plinthCap);

  // Curved reclining lion body
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.56, 1.55, 6, 12), bronzeMat);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 2.86, -0.1);
  g.add(body);

  const mane = new THREE.Mesh(new THREE.SphereGeometry(0.64, 14, 12), bronzeMat);
  mane.scale.set(0.95, 1.05, 1.08);
  mane.position.set(0, 3.22, 0.92);
  g.add(mane);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), bronzeMat);
  head.scale.set(0.9, 0.95, 1.25);
  head.position.set(0, 3.16, 1.38);
  g.add(head);

  // Extended bronze forepaws
  for (const px of [-0.34, 0.34]) {
    const paw = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.9, 4, 8), bronzeMat);
    paw.rotation.x = Math.PI / 2;
    paw.position.set(px, 2.52, 1.15);
    g.add(paw);
  }

  return g;
}

/** Distance squared from point (px, pz) to segment (ax, az)-(bx, bz). */
function distToSeg2D(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq)) : 0;
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

/** True if (x, z) lies inside any solid building footprint, water channel, or landmark pedestal. */
function isBlockedByStructure(x: number, z: number, pad = 1.1): boolean {
  if (isPointInWater(x, z)) return true;
  for (const b of CAIRO_BUILDINGS) {
    if (b.noCollide) continue;
    const dx = x - b.x;
    const dz = z - b.z;
    if (Math.abs(dx) > b.width * 0.65 + pad || Math.abs(dz) > b.depth * 0.65 + pad) continue;
    const c = Math.cos(-b.rotation);
    const s = Math.sin(-b.rotation);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    if (Math.abs(lx) < b.width * 0.5 + pad && Math.abs(lz) < b.depth * 0.5 + pad) return true;
  }
  return false;
}

/** True if (x, z) lies within any other ground-level road's asphalt carriageway. */
function isInsideOtherRoad(x: number, z: number, selfId: string, pad = 0.35): boolean {
  for (const other of CAIRO_ROADS) {
    if (other.id === selfId || other.isBridge) continue;
    const hw = other.width * 0.5 + pad;
    const pts = other.points;
    for (let k = 0; k < pts.length - 1; k++) {
      if (distToSeg2D(x, z, pts[k].x, pts[k].z, pts[k + 1].x, pts[k + 1].z) < hw) return true;
    }
  }
  return false;
}

/** 2D segment-segment intersection test returning contact point if segments cross or meet. */
function segIntersect2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number,
): { x: number; z: number } | null {
  const rX = bx - ax;
  const rZ = bz - az;
  const sX = dx - cx;
  const sZ = dz - cz;
  const denom = rX * sZ - rZ * sX;
  if (Math.abs(denom) < 1e-4) return null;
  const qpx = cx - ax;
  const qpz = cz - az;
  const t = (qpx * sZ - qpz * sX) / denom;
  const u = (qpx * rZ - qpz * rX) / denom;
  if (t >= -0.02 && t <= 1.02 && u >= -0.02 && u <= 1.02) {
    return { x: ax + t * rX, z: az + t * rZ };
  }
  return null;
}

/** Collects MAJOR_INTERSECTIONS plus every auto-detected ground road crossing so zero lane lines bleed across junctions. */
function computeAllGroundJunctions(): Array<{ x: number; z: number; radius: number; isMajor: boolean }> {
  const out: Array<{ x: number; z: number; radius: number; isMajor: boolean }> = [];
  for (const ix of MAJOR_INTERSECTIONS) {
    const isTahrir = Math.hypot(ix.x - TAHRIR_CENTER.x, ix.z - TAHRIR_CENTER.z) < 30;
    out.push({ x: ix.x, z: ix.z, radius: isTahrir ? 21.5 : 17.8, isMajor: true });
  }
  const addUnique = (x: number, z: number, radius: number) => {
    for (const existing of out) {
      if (Math.hypot(existing.x - x, existing.z - z) < 14) {
        existing.radius = Math.max(existing.radius, radius);
        return;
      }
    }
    out.push({ x, z, radius, isMajor: false });
  };
  const groundRoads = CAIRO_ROADS.filter((r) => !r.isBridge);
  for (let i = 0; i < groundRoads.length; i++) {
    const rA = groundRoads[i];
    for (let j = i + 1; j < groundRoads.length; j++) {
      const rB = groundRoads[j];
      const rad = Math.max(rA.width, rB.width) * 0.58;
      for (let a = 0; a < rA.points.length - 1; a++) {
        for (let b = 0; b < rB.points.length - 1; b++) {
          const hit = segIntersect2D(
            rA.points[a].x,
            rA.points[a].z,
            rA.points[a + 1].x,
            rA.points[a + 1].z,
            rB.points[b].x,
            rB.points[b].z,
            rB.points[b + 1].x,
            rB.points[b + 1].z,
          );
          if (hit) addUnique(hit.x, hit.z, rad);
        }
      }
      // Also catch T-junction endpoints landing cleanly on another road ribbon
      for (const ep of [rA.points[0], rA.points[rA.points.length - 1]]) {
        for (let b = 0; b < rB.points.length - 1; b++) {
          if (distToSeg2D(ep.x, ep.z, rB.points[b].x, rB.points[b].z, rB.points[b + 1].x, rB.points[b + 1].z) < rB.width * 0.52) {
            addUnique(ep.x, ep.z, Math.max(rA.width, rB.width) * 0.56);
          }
        }
      }
    }
  }
  return out;
}

/** Attaches protruding 3D cantilevered balconies + dark sliding-glass alcoves + railings + corbels onto landmark facades. */
function addLandmarkBoxBalconies(
  parent: THREE.Group,
  w: number,
  d: number,
  startY: number,
  endY: number,
  floors: number,
  slabMat: THREE.Material,
  railMat: THREE.Material,
  alcoveMat: THREE.Material,
): void {
  const bDepth = 2.65;
  const colsZ = Math.max(2, Math.min(4, Math.floor(w / 9)));
  const colsX = Math.max(1, Math.min(3, Math.floor(d / 9)));
  const slabGeoZ = new THREE.BoxGeometry(Math.min(5.8, (w * 0.72) / colsZ), 0.5, bDepth);
  const railGeoZ = new THREE.BoxGeometry(Math.min(5.8, (w * 0.72) / colsZ), 1.05, 0.18);
  const alcoveGeoZ = new THREE.BoxGeometry(Math.min(5.8, (w * 0.72) / colsZ) * 0.8, 2.3, 0.3);
  const bwX = Math.min(5.4, (d * 0.72) / colsX);
  const slabGeoX = new THREE.BoxGeometry(bDepth, 0.5, bwX);
  const railGeoX = new THREE.BoxGeometry(0.18, 1.05, bwX);
  const alcoveGeoX = new THREE.BoxGeometry(0.3, 2.3, bwX * 0.8);
  const corbelGeo = new THREE.BoxGeometry(0.42, 0.88, 1.45);

  for (let f = 0; f < floors; f++) {
    const by = startY + (f / Math.max(1, floors - 1)) * (endY - startY);
    for (let c = 0; c < colsZ; c++) {
      const lx = ((c + 0.5) / colsZ - 0.5) * (w * 0.8);
      for (const side of [-1, 1]) {
        const zOut = side * (d * 0.5 + bDepth * 0.5);
        const slab = new THREE.Mesh(slabGeoZ, slabMat);
        slab.position.set(lx, by, zOut);
        const alcove = new THREE.Mesh(alcoveGeoZ, alcoveMat);
        alcove.position.set(lx, by + 1.35, side * (d * 0.5 + 0.14));
        const rail = new THREE.Mesh(railGeoZ, railMat);
        rail.position.set(lx, by + 0.78, side * (d * 0.5 + bDepth - 0.12));
        const corb = new THREE.Mesh(corbelGeo, slabMat);
        corb.position.set(lx, by - 0.52, side * (d * 0.5 + bDepth * 0.3));
        parent.add(slab, alcove, rail, corb);
      }
    }
    for (let c = 0; c < colsX; c++) {
      const lz = ((c + 0.5) / colsX - 0.5) * (d * 0.8);
      for (const side of [-1, 1]) {
        const xOut = side * (w * 0.5 + bDepth * 0.5);
        const slab = new THREE.Mesh(slabGeoX, slabMat);
        slab.position.set(xOut, by, lz);
        const alcove = new THREE.Mesh(alcoveGeoX, alcoveMat);
        alcove.position.set(side * (w * 0.5 + 0.14), by + 1.35, lz);
        const rail = new THREE.Mesh(railGeoX, railMat);
        rail.position.set(side * (w * 0.5 + bDepth - 0.12), by + 0.78, lz);
        parent.add(slab, alcove, rail);
      }
    }
  }
}

/** Attaches protruding 3D wrap-around curved balcony rings & railings around cylindrical or curved landmarks. */
function addLandmarkRingBalconies(
  parent: THREE.Group,
  rx: number,
  rz: number,
  cx: number,
  cz: number,
  startY: number,
  endY: number,
  rings: number,
  slabMat: THREE.Material,
  railMat: THREE.Material,
): void {
  const slabGeo = new THREE.CylinderGeometry(1, 1, 0.58, 28);
  const railGeo = new THREE.CylinderGeometry(1, 1, 0.88, 28, 1, true);
  for (let i = 0; i < rings; i++) {
    const by = startY + (i / Math.max(1, rings - 1)) * (endY - startY);
    const slab = new THREE.Mesh(slabGeo, slabMat);
    slab.scale.set(rx, 1, rz);
    slab.position.set(cx, by, cz);
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.scale.set(rx * 1.015, 1, rz * 1.015);
    rail.position.set(cx, by + 0.65, cz);
    parent.add(slab, rail);
  }
}

export interface SidewalkBuildResult {
  group: THREE.Group;
  benchSlots: Array<{ x: number; z: number; yaw: number }>;
  trashSlots: Array<{ x: number; z: number; yaw: number }>;
}

/**
 * Builds wide raised 3D stone sidewalks on both sides of a ground-level road with
 * prominent 3D raised granite curbs dropping down to the asphalt channel, cleanly
 * clipped wherever another ground road or roundabout intersects, plus sidewalk prop slots.
 */
function buildSidewalkRibbon(
  road: RoadPolyline,
  deckMat: THREE.Material,
  curbMat: THREE.Material,
  sidewalkWidth = 6.4,
  deckY = 0.29,
  curbBottomY = 0.04,
): SidewalkBuildResult {
  const g = new THREE.Group();
  const benchSlots: Array<{ x: number; z: number; yaw: number }> = [];
  const trashSlots: Array<{ x: number; z: number; yaw: number }> = [];
  const rawPts = road.points;
  const hw = road.width * 0.5;
  const curbW = 0.46;
  const curbTopY = deckY + 0.065; // Prominent raised 3D stone curb standing proud of pavement
  const outerW = hw + sidewalkWidth;

  // Subdivide straight spans into ~4.5m steps so sidewalk clipping hugs junctions tightly
  const pts: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < rawPts.length - 1; i++) {
    const a = rawPts[i];
    const b = rawPts[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(segLen / 4.5));
    for (let s = 0; s < steps; s++) {
      const f = s / steps;
      pts.push({ x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f });
    }
  }
  pts.push(rawPts[rawPts.length - 1]);

  for (const side of [-1, 1]) {
    const deckPos: number[] = [];
    const deckNorm: number[] = [];
    const deckUv: number[] = [];
    const deckIdx: number[] = [];

    const curbPos: number[] = [];
    const curbNorm: number[] = [];
    const curbUv: number[] = [];
    const curbIdx: number[] = [];

    const innerPts: Array<{ x: number; z: number }> = [];
    const curbTopInnerPts: Array<{ x: number; z: number }> = [];
    const outerPts: Array<{ x: number; z: number }> = [];
    const norms: Array<{ x: number; z: number }> = [];
    const tangs: Array<{ tx: number; tz: number; rx: number; rz: number }> = [];
    const accums: number[] = [];
    let accum = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      let tx = next.x - prev.x;
      let tz = next.z - prev.z;
      const tLen = Math.hypot(tx, tz) || 1;
      tx /= tLen;
      tz /= tLen;
      const rx = -tz;
      const rz = tx;
      if (i > 0) accum += Math.hypot(p.x - prev.x, p.z - prev.z);

      innerPts.push({ x: p.x + rx * hw * side, z: p.z + rz * hw * side });
      curbTopInnerPts.push({ x: p.x + rx * (hw + curbW) * side, z: p.z + rz * (hw + curbW) * side });
      outerPts.push({ x: p.x + rx * outerW * side, z: p.z + rz * outerW * side });
      norms.push({ x: -rx * side, z: -rz * side });
      tangs.push({ tx, tz, rx, rz });
      accums.push(accum);
    }

    let nextPropDist = 11;
    for (let i = 0; i < pts.length - 1; i++) {
      const i0 = innerPts[i];
      const i1 = innerPts[i + 1];
      const c0 = curbTopInnerPts[i];
      const c1 = curbTopInnerPts[i + 1];
      const o0 = outerPts[i];
      const o1 = outerPts[i + 1];
      const midX = (i0.x + i1.x + o0.x + o1.x) * 0.25;
      const midZ = (i0.z + i1.z + o0.z + o1.z) * 0.25;
      const inMidX = (i0.x + i1.x) * 0.5;
      const inMidZ = (i0.z + i1.z) * 0.5;
      // Skip any sidewalk quad whose midpoint or edges intrude into another road or roundabout carriageway
      if (
        isInsideOtherRoad(midX, midZ, road.id, 0.55) ||
        isInsideOtherRoad(inMidX, inMidZ, road.id, 0.45) ||
        isInsideOtherRoad(i0.x, i0.z, road.id, 0.35) ||
        isInsideOtherRoad(i1.x, i1.z, road.id, 0.35)
      ) {
        continue;
      }

      const u0 = accums[i] * 0.14;
      const u1 = accums[i + 1] * 0.14;
      const baseD = deckPos.length / 3;
      deckPos.push(
        c0.x, deckY, c0.z,
        o0.x, deckY, o0.z,
        c1.x, deckY, c1.z,
        o1.x, deckY, o1.z,
      );
      deckNorm.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      deckUv.push(0, u0, 1.4, u0, 0, u1, 1.4, u1);
      deckIdx.push(baseD, baseD + 1, baseD + 2, baseD + 1, baseD + 3, baseD + 2);

      const n0 = norms[i];
      const n1 = norms[i + 1];
      const cu0 = accums[i] * 0.24;
      const cu1 = accums[i + 1] * 0.24;

      // 1) Road-facing vertical stone curb face (curbBottomY -> curbTopY)
      const baseC1 = curbPos.length / 3;
      curbPos.push(
        i0.x, curbBottomY, i0.z,
        i0.x, curbTopY, i0.z,
        i1.x, curbBottomY, i1.z,
        i1.x, curbTopY, i1.z,
      );
      curbNorm.push(n0.x, 0, n0.z, n0.x, 0, n0.z, n1.x, 0, n1.z, n1.x, 0, n1.z);
      curbUv.push(cu0, 0, cu0, 1, cu1, 0, cu1, 1);
      curbIdx.push(baseC1, baseC1 + 1, baseC1 + 2, baseC1 + 1, baseC1 + 3, baseC1 + 2);

      // 2) Top flat granite kerb stone cap (0.46m wide at curbTopY)
      const baseC2 = curbPos.length / 3;
      curbPos.push(
        i0.x, curbTopY, i0.z,
        c0.x, curbTopY, c0.z,
        i1.x, curbTopY, i1.z,
        c1.x, curbTopY, c1.z,
      );
      curbNorm.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      curbUv.push(cu0, 0, cu0, 1, cu1, 0, cu1, 1);
      curbIdx.push(baseC2, baseC2 + 1, baseC2 + 2, baseC2 + 1, baseC2 + 3, baseC2 + 2);

      // 3) Inner drop from curb top back down to paved sidewalk surface (curbTopY -> deckY)
      const baseC3 = curbPos.length / 3;
      curbPos.push(
        c0.x, curbTopY, c0.z,
        c0.x, deckY, c0.z,
        c1.x, curbTopY, c1.z,
        c1.x, deckY, c1.z,
      );
      curbNorm.push(-n0.x, 0, -n0.z, -n0.x, 0, -n0.z, -n1.x, 0, -n1.z, -n1.x, 0, -n1.z);
      curbUv.push(cu0, 0, cu0, 1, cu1, 0, cu1, 1);
      curbIdx.push(baseC3, baseC3 + 1, baseC3 + 2, baseC3 + 1, baseC3 + 3, baseC3 + 2);

      // Place benches & trash cans along every clear ~14m stretch of sidewalk
      if (accums[i] >= nextPropDist) {
        nextPropDist = accums[i] + 14.0;
        const pMid = { x: (pts[i].x + pts[i + 1].x) * 0.5, z: (pts[i].z + pts[i + 1].z) * 0.5 };
        const { rx, rz } = tangs[i];
        const benchX = pMid.x + rx * (hw + 2.45) * side;
        const benchZ = pMid.z + rz * (hw + 2.45) * side;
        const trashX = pMid.x + rx * (hw + 1.25) * side;
        const trashZ = pMid.z + rz * (hw + 1.25) * side;
        // Face toward the road (-rx*side, -rz*side)
        const faceYaw = Math.atan2(-rx * side, -rz * side);
        if (
          !isInsideOtherRoad(benchX, benchZ, road.id, 1.4) &&
          !isBlockedByStructure(benchX, benchZ, 1.2)
        ) {
          benchSlots.push({ x: benchX, z: benchZ, yaw: faceYaw });
        }
        if (
          !isInsideOtherRoad(trashX, trashZ, road.id, 1.2) &&
          !isBlockedByStructure(trashX, trashZ, 0.9)
        ) {
          trashSlots.push({ x: trashX, z: trashZ, yaw: faceYaw });
        }
      }
    }

    if (deckIdx.length === 0) continue;

    const dGeo = new THREE.BufferGeometry();
    dGeo.setAttribute('position', new THREE.Float32BufferAttribute(deckPos, 3));
    dGeo.setAttribute('normal', new THREE.Float32BufferAttribute(deckNorm, 3));
    dGeo.setAttribute('uv', new THREE.Float32BufferAttribute(deckUv, 2));
    dGeo.setIndex(deckIdx);
    const dMesh = new THREE.Mesh(dGeo, deckMat);
    dMesh.receiveShadow = true;
    g.add(dMesh);

    const cGeo = new THREE.BufferGeometry();
    cGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
    cGeo.setAttribute('normal', new THREE.Float32BufferAttribute(curbNorm, 3));
    cGeo.setAttribute('uv', new THREE.Float32BufferAttribute(curbUv, 2));
    cGeo.setIndex(curbIdx);
    const cMesh = new THREE.Mesh(cGeo, curbMat);
    cMesh.receiveShadow = true;
    g.add(cMesh);
  }

  return { group: g, benchSlots, trashSlots };
}

/** Real-world inspired Cairo Hero Landmarks with rich bulging 3D architectural details. */
function buildLandmarkMesh(
  lm: CairoLandmark,
  textures: CairoTexturePack,
  emissiveMaterials: THREE.MeshStandardMaterial[],
  beacons: THREE.Mesh[],
): THREE.Group | null {
  const g = new THREE.Group();
  g.position.set(lm.x, 0, lm.z);
  if (lm.rotation) g.rotation.y = lm.rotation;

  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  const addBeacon = (y: number, x = 0, z = 0) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.72, 10, 10), beaconMat);
    b.position.set(x, y, z);
    g.add(b);
    beacons.push(b);
  };

  if (lm.kind === 'cairo_tower') {
    const concreteMat = new THREE.MeshStandardMaterial({
      color: 0xd0c2a8,
      map: textures.cairoTowerLattice,
      roughness: 0.72,
      metalness: 0.08,
    });
    const darkCoreMat = new THREE.MeshStandardMaterial({ color: 0x2c2824, roughness: 0.88 });
    const ribMat = new THREE.MeshStandardMaterial({ color: 0xe3d6be, roughness: 0.58 });
    const deckGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffe4b3,
      emissive: 0xffc668,
      emissiveIntensity: 1.5,
      roughness: 0.22,
    });
    emissiveMaterials.push(deckGlowMat);

    // Wide tiered dark granite podium + vertical architectural ribs + recessed glowing entrance arches
    const step1 = new THREE.Mesh(
      new THREE.CylinderGeometry(18.6, 19.4, 1.2, 36),
      new THREE.MeshStandardMaterial({ color: 0x5c5347, roughness: 0.88 }),
    );
    step1.position.y = 0.6;
    g.add(step1);
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(14.5, 14.5, 7.6, 36),
      new THREE.MeshStandardMaterial({ color: 0x695d4e, roughness: 0.86 }),
    );
    base.position.y = 4.6;
    g.add(base);
    // Vertical architectural stone buttress fins wrapping the podium flush
    const finMat = new THREE.MeshStandardMaterial({ color: 0x857662, roughness: 0.82 });
    const frameBronzeMat = new THREE.MeshStandardMaterial({ color: 0x2a241e, roughness: 0.5, metalness: 0.65 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.85, 7.6, 1.35), finMat);
      fin.position.set(Math.cos(a) * 14.65, 4.6, Math.sin(a) * 14.65);
      fin.rotation.y = -a + Math.PI / 2;
      g.add(fin);
    }
    // Framed glowing gallery entrance windows flush on podium wall (no slope clipping)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 16;
      const winGroup = new THREE.Group();
      winGroup.position.set(Math.cos(a) * 14.52, 3.25, Math.sin(a) * 14.52);
      winGroup.rotation.y = -a + Math.PI / 2;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(3.0, 4.2, 0.28), frameBronzeMat);
      winGroup.add(frame);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(2.55, 3.7, 0.32), deckGlowMat);
      winGroup.add(glass);
      // Thin vertical & horizontal mullions
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.8, 0.36), frameBronzeMat);
      winGroup.add(vBar);
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.14, 0.36), frameBronzeMat);
      hBar.position.y = 0.55;
      winGroup.add(hBar);
      g.add(winGroup);
    }
    // Architectural stone parapet cap + warm uplight collar ring
    const baseCap = new THREE.Mesh(
      new THREE.CylinderGeometry(15.2, 15.0, 0.85, 36),
      finMat,
    );
    baseCap.position.y = 8.55;
    g.add(baseCap);

    // Inner dark concrete shaft (tall 144m silhouette)
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 7.8, 120, 24), darkCoreMat);
    inner.position.y = 66;
    g.add(inner);

    // Iconic waisted lotus-lattice hyperboloid shell scaled to landmark height (~144m)
    const pts = [
      new THREE.Vector2(9.1, 6),
      new THREE.Vector2(7.6, 34),
      new THREE.Vector2(6.6, 66),
      new THREE.Vector2(7.5, 96),
      new THREE.Vector2(11.1, 122),
      new THREE.Vector2(13.8, 131),
      new THREE.Vector2(12.8, 135),
    ];
    const shell = new THREE.Mesh(new THREE.LatheGeometry(pts, 36), concreteMat);
    shell.castShadow = true;
    g.add(shell);

    // Curved diamond hyperboloid lattice ribs following the EXACT waist curve (zero rods sticking out!)
    const latticeMat = new THREE.MeshStandardMaterial({ color: 0xe6dac3, roughness: 0.56, metalness: 0.14 });
    const radiusAtY = (y: number): number => {
      for (let k = 0; k < pts.length - 1; k++) {
        if (y >= pts[k].y && y <= pts[k + 1].y) {
          const t = (y - pts[k].y) / (pts[k + 1].y - pts[k].y);
          return pts[k].x + (pts[k + 1].x - pts[k].x) * t;
        }
      }
      return pts[pts.length - 1].x;
    };
    const strandCount = 14;
    for (let s = 0; s < strandCount; s++) {
      const baseAngle = (s / strandCount) * Math.PI * 2;
      for (const dir of [-1, 1]) {
        const curvePts: THREE.Vector3[] = [];
        for (let step = 0; step <= 14; step++) {
          const frac = step / 14;
          const cy = 7 + frac * 119;
          const cr = radiusAtY(cy) + 0.14;
          const ang = baseAngle + dir * frac * 1.12;
          curvePts.push(new THREE.Vector3(Math.cos(ang) * cr, cy, Math.sin(ang) * cr));
        }
        const curve = new THREE.CatmullRomCurve3(curvePts);
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.22, 6, false), latticeMat);
        g.add(tube);
      }
    }

    // 16 sculptural blooming lotus petal ribs fanning flush around the observation crown
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const petalCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 10.2, 118, Math.sin(a) * 10.2),
        new THREE.Vector3(Math.cos(a) * 12.6, 125.5, Math.sin(a) * 12.6),
        new THREE.Vector3(Math.cos(a) * 13.9, 131.5, Math.sin(a) * 13.9),
      ]);
      const petal = new THREE.Mesh(new THREE.TubeGeometry(petalCurve, 10, 0.42, 6, false), ribMat);
      g.add(petal);
    }

    // Glowing revolving restaurant deck + dark observation glass band
    const glassRing = new THREE.Mesh(
      new THREE.CylinderGeometry(12.6, 11.9, 2.8, 36),
      new THREE.MeshStandardMaterial({ color: 0x0b1622, roughness: 0.12, metalness: 0.68 }),
    );
    glassRing.position.y = 131;
    g.add(glassRing);

    const glowRing = new THREE.Mesh(new THREE.CylinderGeometry(12.9, 12.3, 2.4, 36), deckGlowMat);
    glowRing.position.y = 133.9;
    g.add(glowRing);

    const roof = new THREE.Mesh(new THREE.CylinderGeometry(7.4, 12.8, 4.4, 32), ribMat);
    roof.position.y = 137.0;
    g.add(roof);

    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.72, 18, 12),
      new THREE.MeshStandardMaterial({ color: 0xd0d4da, metalness: 0.85, roughness: 0.22 }),
    );
    mast.position.y = 148;
    g.add(mast);
    addBeacon(157);
    return g;
  }

  if (lm.kind === 'diagrid_tower') {
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.diagridFacade,
      emissive: 0xffd28a,
      emissiveMap: textures.diagridEmissive,
      emissiveIntensity: 1.05,
      roughness: 0.14,
      metalness: 0.52,
      envMapIntensity: 0.85,
    });
    emissiveMaterials.push(glassMat);

    const ribMat = new THREE.MeshStandardMaterial({ color: 0xd7cbb8, roughness: 0.42, metalness: 0.4 });
    const shape = new THREE.Shape();
    shape.moveTo(-16, -8);
    shape.quadraticCurveTo(0, -15, 16, -8);
    shape.quadraticCurveTo(22, 2, 15, 11);
    shape.quadraticCurveTo(0, 6, -15, 11);
    shape.quadraticCurveTo(-22, 2, -16, -8);

    const extrude = new THREE.ExtrudeGeometry(shape, { depth: lm.height, bevelEnabled: false, curveSegments: 20 });
    extrude.rotateX(-Math.PI / 2);
    const tower = new THREE.Mesh(extrude, glassMat);
    tower.castShadow = true;
    tower.receiveShadow = true;
    g.add(tower);

    // Deep cantilevered balcony terraces hugging the curved Diagrid facade
    const balcExtrude = new THREE.ExtrudeGeometry(shape, { depth: 0.68, bevelEnabled: false, curveSegments: 24 });
    balcExtrude.rotateX(-Math.PI / 2);
    const balcMat = new THREE.MeshStandardMaterial({ color: 0xe6dac4, roughness: 0.54, metalness: 0.18 });
    const diagridRailMat = new THREE.MeshStandardMaterial({ color: 0x1c222e, roughness: 0.35, metalness: 0.7 });
    const ringExtrude = new THREE.ExtrudeGeometry(shape, { depth: 0.36, bevelEnabled: false, curveSegments: 24 });
    ringExtrude.rotateX(-Math.PI / 2);
    const bandCount = 12;
    for (let k = 1; k <= bandCount; k++) {
      const band = new THREE.Mesh(balcExtrude, balcMat);
      band.position.y = (k / (bandCount + 0.4)) * (lm.height - 2);
      band.scale.set(1.09, 1.0, 1.12);
      g.add(band);
      const railBand = new THREE.Mesh(ringExtrude, diagridRailMat);
      railBand.position.y = band.position.y - 0.18;
      railBand.scale.set(1.096, 1.0, 1.126);
      g.add(railBand);
    }
    // Crisp sculpted vertical perimeter pilasters placed flush on the curved contour
    const contourPts = shape.getSpacedPoints(18);
    for (let i = 0; i < contourPts.length - 1; i++) {
      const cp = contourPts[i];
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.46, lm.height, 0.46), ribMat);
      pil.position.set(cp.x * 1.01, lm.height * 0.5, -cp.y * 1.01);
      g.add(pil);
    }

    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(11.5, 15, 6, 20),
      new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.35, metalness: 0.6 }),
    );
    crown.scale.set(1.25, 1, 0.78);
    crown.position.y = lm.height + 2.5;
    g.add(crown);
    addBeacon(lm.height + 7.2, 0, 0);
    return g;
  }

  if (lm.kind === 'nile_city') {
    const facadeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.glassFacadeWarm,
      emissive: 0xffd28a,
      emissiveMap: textures.glassFacadeEmissive,
      emissiveIntensity: 1.05,
      roughness: 0.16,
      metalness: 0.5,
      envMapIntensity: 0.8,
    });
    emissiveMaterials.push(facadeMat);
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x8f887d, roughness: 0.54, metalness: 0.32 });

    const podium = new THREE.Mesh(new THREE.BoxGeometry(50, 14, 28), frameMat);
    podium.position.y = 7;
    g.add(podium);

    const nileBalcMat = new THREE.MeshStandardMaterial({ color: 0xdccbb2, roughness: 0.58, metalness: 0.16 });
    const nileRailMat = new THREE.MeshStandardMaterial({ color: 0x1d2330, roughness: 0.38, metalness: 0.68, side: THREE.DoubleSide });
    for (const sx of [-13.5, 13.5]) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 11.4, lm.height, 24), facadeMat);
      t.scale.set(1.0, 1.0, 0.85);
      t.position.set(sx, lm.height * 0.5, 0);
      t.castShadow = true;
      g.add(t);
      // Wrap-around bulging sky balconies & dark rails on both Nile City Towers
      addLandmarkRingBalconies(g, 12.6, 10.9, sx, 0, 18, lm.height - 6, 10, nileBalcMat, nileRailMat);

      // Crown neon purple LED halo echoing Nile City Towers at night
      const crownMat = new THREE.MeshStandardMaterial({
        color: 0xa78bfa,
        emissive: 0x8b5cf6,
        emissiveIntensity: 1.35,
        roughness: 0.25,
      });
      emissiveMaterials.push(crownMat);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(10.8, 10.8, 3.2, 24), crownMat);
      crown.scale.set(1.0, 1.0, 0.85);
      crown.position.set(sx, lm.height + 1.4, 0);
      g.add(crown);
      addBeacon(lm.height + 4.8, sx, 0);
    }

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(20, 4.5, 7), frameMat);
    bridge.position.set(0, lm.height * 0.72, 0);
    g.add(bridge);
    return g;
  }

  if (lm.kind === 'maspero') {
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xc2b094, roughness: 0.72 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.38, metalness: 0.65, side: THREE.DoubleSide });
    const facadeMat = new THREE.MeshStandardMaterial({
      color: 0xf4e8d4,
      map: textures.sandstoneFacade,
      emissive: 0xffd088,
      emissiveMap: textures.sandstoneEmissive,
      emissiveIntensity: 0.85,
      roughness: 0.54,
    });
    emissiveMaterials.push(facadeMat);

    const drum = new THREE.Mesh(new THREE.CylinderGeometry(17.5, 18.2, 22, 32), facadeMat);
    drum.position.y = 11;
    drum.castShadow = true;
    g.add(drum);
    addLandmarkRingBalconies(g, 19.8, 19.8, 0, 0, 7, 19, 3, stoneMat, railMat);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(17.8, 0.9, 10, 36), stoneMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 22.5;
    g.add(ring);

    const tower = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 10.6, lm.height - 16, 28), facadeMat);
    tower.position.y = 22 + (lm.height - 16) * 0.5;
    tower.castShadow = true;
    g.add(tower);
    addLandmarkRingBalconies(g, 12.1, 12.1, 0, 0, 28, lm.height + 2, 7, stoneMat, railMat);

    const antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.7, 14, 10),
      new THREE.MeshStandardMaterial({ color: 0xc8ccd4, metalness: 0.8 }),
    );
    antenna.position.y = lm.height + 12;
    g.add(antenna);
    addBeacon(lm.height + 19);
    return g;
  }

  if (lm.kind === 'obelisk') {
    const graniteMat = new THREE.MeshStandardMaterial({ color: 0x9f6e52, roughness: 0.62 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xe6b44c, roughness: 0.2, metalness: 0.88, emissive: 0x5c3d0c, emissiveIntensity: 0.4 });
    const stoneRing = new THREE.Mesh(new THREE.CylinderGeometry(15.2, 15.8, 0.85, 36), new THREE.MeshStandardMaterial({ color: 0x7a7060, roughness: 0.85 }));
    stoneRing.position.y = 0.42;
    g.add(stoneRing);
    // 4 sculpted corner sphinx pedestals encircling Tahrir Square obelisk!
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const ped = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 4.2), new THREE.MeshStandardMaterial({ color: 0xb09c7e, roughness: 0.78 }));
      ped.position.set(Math.cos(a) * 9.5, 1.1, Math.sin(a) * 9.5);
      ped.rotation.y = -a + Math.PI / 2;
      g.add(ped);
      const sphinx = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 1.8, 5, 10), graniteMat);
      sphinx.rotation.x = Math.PI / 2;
      sphinx.rotation.z = -a + Math.PI / 2;
      sphinx.position.set(Math.cos(a) * 9.5, 2.35, Math.sin(a) * 9.5);
      g.add(sphinx);
    }
    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.2, 5.6), new THREE.MeshStandardMaterial({ color: 0xa6947c, roughness: 0.74 }));
    pedestal.position.y = 2.6;
    g.add(pedestal);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 2.0, 21, 4), graniteMat);
    shaft.rotation.y = Math.PI / 4;
    shaft.position.y = 14.9;
    shaft.castShadow = true;
    g.add(shaft);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3.0, 4), goldMat);
    cap.rotation.y = Math.PI / 4;
    cap.position.y = 26.8;
    g.add(cap);
    return g;
  }

  if (lm.kind === 'museum') {
    // Authentic neoclassical Egyptian Museum in Tahrir (ochre-terracotta walls, colonnade, pediment, ribbed dome, pool!)
    const wallMat = new THREE.MeshStandardMaterial({
      map: textures.museumFacade,
      roughness: 0.78,
      metalness: 0.04,
      emissive: 0x3b2110,
      emissiveIntensity: 0.45,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xc2b08e, roughness: 0.72 });
    const domeMat = new THREE.MeshStandardMaterial({ color: 0x566c65, roughness: 0.45, metalness: 0.25 });
    const darkPortalMat = new THREE.MeshBasicMaterial({ color: 0xffe0a2 });
    emissiveMaterials.push(wallMat);

    const body = new THREE.Mesh(new THREE.BoxGeometry(lm.width, 13.5, lm.depth), wallMat);
    body.position.y = 6.75;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Projecting neoclassical stone cornice & rooftop balustrade parapet
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(lm.width + 2.2, 1.4, lm.depth + 2.2), trimMat);
    cornice.position.y = 14.0;
    g.add(cornice);
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(lm.width + 1.2, 1.2, lm.depth + 1.2), new THREE.MeshStandardMaterial({ color: 0x9b8970, roughness: 0.8 }));
    parapet.position.y = 15.2;
    g.add(parapet);

    // Grand south Ionic entrance portico: 8 fluted columns + recessed glowing archway + triangular pediment
    const porticoBase = new THREE.Mesh(new THREE.BoxGeometry(26, 1.2, 7.6), trimMat);
    porticoBase.position.set(0, 0.6, lm.depth * 0.5 + 3.2);
    g.add(porticoBase);

    const colGeo = new THREE.CylinderGeometry(0.55, 0.65, 11.2, 12);
    for (let i = 0; i < 8; i++) {
      const cx = -10.5 + i * 3.0;
      const col = new THREE.Mesh(colGeo, trimMat);
      col.position.set(cx, 6.8, lm.depth * 0.5 + 5.8);
      col.castShadow = true;
      g.add(col);
    }

    const archGlow = new THREE.Mesh(new THREE.BoxGeometry(10, 8.2, 1.0), darkPortalMat);
    archGlow.position.set(0, 5.2, lm.depth * 0.5 + 0.15);
    g.add(archGlow);

    const entablature = new THREE.Mesh(new THREE.BoxGeometry(26.8, 1.6, 7.6), trimMat);
    entablature.position.set(0, 12.8, lm.depth * 0.5 + 3.4);
    g.add(entablature);

    const pedShape = new THREE.Shape();
    pedShape.moveTo(-13.4, 0);
    pedShape.lineTo(13.4, 0);
    pedShape.lineTo(0, 4.4);
    pedShape.closePath();
    const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 7.2, bevelEnabled: false });
    const ped = new THREE.Mesh(pedGeo, trimMat);
    ped.position.set(0, 13.6, lm.depth * 0.5 - 0.2);
    g.add(ped);

    // Central ribbed dome + flanking corner domes
    const dome = new THREE.Mesh(new THREE.SphereGeometry(8.2, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), domeMat);
    dome.position.y = 15.2;
    g.add(dome);
    for (const dx of [-22, 22]) {
      const sd = new THREE.Mesh(new THREE.SphereGeometry(4.4, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), domeMat);
      sd.position.set(dx, 15.2, 0);
      g.add(sd);
    }

    // Courtyard lotus reflecting pool in front of the portico
    const poolFrame = new THREE.Mesh(new THREE.BoxGeometry(22, 0.5, 9), trimMat);
    poolFrame.position.set(0, 0.25, lm.depth * 0.5 + 14);
    g.add(poolFrame);
    const poolWater = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 7),
      new THREE.MeshStandardMaterial({ color: 0x22718f, roughness: 0.14, metalness: 0.65 }),
    );
    poolWater.rotation.x = -Math.PI / 2;
    poolWater.position.set(0, 0.54, lm.depth * 0.5 + 14);
    g.add(poolWater);
    return g;
  }

  if (lm.kind === 'mogamma') {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xf4e4cc,
      map: textures.sandstoneFacade,
      emissive: 0xffd08c,
      emissiveMap: textures.sandstoneEmissive,
      emissiveIntensity: 0.72,
      roughness: 0.68,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xc8b89e, roughness: 0.7 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x1d2330, roughness: 0.38, metalness: 0.68 });
    const alcoveMat = new THREE.MeshStandardMaterial({ color: 0x101824, roughness: 0.28, metalness: 0.6 });
    emissiveMaterials.push(mat);

    // Curved monumental Tahrir arc silhouette
    const curveShape = new THREE.Shape();
    curveShape.moveTo(-lm.width * 0.5, -lm.depth * 0.5);
    curveShape.quadraticCurveTo(0, -lm.depth * 0.95, lm.width * 0.5, -lm.depth * 0.5);
    curveShape.lineTo(lm.width * 0.5, lm.depth * 0.35);
    curveShape.quadraticCurveTo(0, -lm.depth * 0.12, -lm.width * 0.5, lm.depth * 0.35);
    curveShape.closePath();
    const ext = new THREE.ExtrudeGeometry(curveShape, { depth: lm.height, bevelEnabled: false, curveSegments: 18 });
    ext.rotateX(-Math.PI / 2);
    const body = new THREE.Mesh(ext, mat);
    body.castShadow = true;
    g.add(body);

    // Projecting horizontal stringcourses & cantilevered balconies facing Tahrir plaza
    for (const ly of [8, 16, 24, 32, lm.height - 0.5]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(lm.width + 2.2, 0.95, lm.depth * 0.84), trimMat);
      band.position.set(0, ly, -3.5);
      g.add(band);
    }
    addLandmarkBoxBalconies(g, lm.width * 0.92, lm.depth * 0.76, 8, lm.height - 5, 5, trimMat, railMat, alcoveMat);
    return g;
  }

  if (lm.kind === 'opera') {
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe4d2b4, roughness: 0.68 });
    const domeMat = new THREE.MeshStandardMaterial({ color: 0xd0b07e, roughness: 0.48 });
    const main = new THREE.Mesh(new THREE.CylinderGeometry(lm.width * 0.56, lm.width * 0.58, 15.5, 8), stoneMat);
    main.position.y = 7.75;
    main.castShadow = true;
    g.add(main);
    const cornice = new THREE.Mesh(new THREE.CylinderGeometry(lm.width * 0.6, lm.width * 0.6, 1.4, 8), new THREE.MeshStandardMaterial({ color: 0xbfa888, roughness: 0.7 }));
    cornice.position.y = 15.6;
    g.add(cornice);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(10.8, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.54), domeMat);
    dome.position.y = 16.0;
    g.add(dome);
    // Warm glowing foyer arch arcade
    const archGlow = new THREE.Mesh(
      new THREE.BoxGeometry(22, 7.2, 1.2),
      new THREE.MeshBasicMaterial({ color: 0xffd27a }),
    );
    archGlow.position.set(0, 4.4, lm.depth * 0.52);
    g.add(archGlow);
    return g;
  }

  if (lm.kind === 'st_regis' || lm.kind === 'ritz' || lm.kind === 'four_seasons') {
    // Bright blue-slate architectural glass reflecting sky + bulging balconies + glowing crown
    const facadeMat = new THREE.MeshStandardMaterial({
      color: 0x89a6c8,
      map: lm.kind === 'ritz' ? textures.hotelFacade : textures.glassFacadeWarm,
      emissive: 0xffc670,
      emissiveMap: lm.kind === 'ritz' ? textures.hotelEmissive : textures.glassFacadeEmissive,
      emissiveIntensity: 0.92,
      roughness: 0.16,
      metalness: 0.44,
      envMapIntensity: 1.15,
    });
    emissiveMaterials.push(facadeMat);
    const finMat = new THREE.MeshStandardMaterial({ color: 0xcab69c, roughness: 0.46, metalness: 0.24 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.36, metalness: 0.7 });
    const alcoveMat = new THREE.MeshStandardMaterial({ color: 0x101824, roughness: 0.28, metalness: 0.62 });
    const crownGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffe4b3,
      emissive: lm.kind === 'st_regis' ? 0x60a5fa : 0xffbe68,
      emissiveIntensity: 1.2,
      roughness: 0.2,
    });
    emissiveMaterials.push(crownGlowMat);

    // Detailed granite colonnaded podium + glowing recessed lobby bays + entrance canopy!
    const darkStoneMat = new THREE.MeshStandardMaterial({ color: 0x564c42, roughness: 0.8 });
    const lobbyGlassMat = new THREE.MeshStandardMaterial({
      color: 0x2a241d,
      emissive: 0xffc670,
      emissiveIntensity: 0.72,
      roughness: 0.25,
    });
    emissiveMaterials.push(lobbyGlassMat);
    const podium = new THREE.Mesh(new THREE.BoxGeometry(lm.width + 2.8, 7.6, lm.depth + 2.8), darkStoneMat);
    podium.position.y = 3.8;
    g.add(podium);
    const lobbyBand = new THREE.Mesh(new THREE.BoxGeometry(lm.width + 3.0, 4.4, lm.depth + 3.0), lobbyGlassMat);
    lobbyBand.position.y = 2.6;
    g.add(lobbyBand);
    // Exterior marble lobby colonnade piers & cantilevered entrance awning
    for (let p = 0; p < 5; p++) {
      const px = -lm.width * 0.44 + (p / 4) * lm.width * 0.88;
      for (const sz of [-1, 1]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(1.4, 7.6, 1.4), finMat);
        pier.position.set(px, 3.8, sz * (lm.depth * 0.5 + 1.75));
        g.add(pier);
      }
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(lm.width + 4.4, 0.85, lm.depth + 4.8), finMat);
    canopy.position.y = 6.2;
    g.add(canopy);

    const body = new THREE.Mesh(new THREE.BoxGeometry(lm.width, lm.height, lm.depth), facadeMat);
    body.position.y = lm.height * 0.5;
    body.castShadow = true;
    g.add(body);

    // Bulging 3D cantilevered balconies + alcoves + railings on ALL 4 facades of St. Regis, Nile Ritz & Four Seasons!
    addLandmarkBoxBalconies(g, lm.width, lm.depth, 12, lm.height - 6, Math.min(11, Math.max(5, Math.floor(lm.height / 11))), finMat, railMat, alcoveMat);

    // Bulging horizontal stone cornice bands & full-width vertical facade fins
    for (let k = 1; k <= 6; k++) {
      const ly = (k / 6) * lm.height;
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(lm.width + 1.6, 0.92, lm.depth + 1.6), finMat);
      ledge.position.y = ly;
      g.add(ledge);
    }
    for (let v = 0; v < 4; v++) {
      const vx = -lm.width * 0.42 + (v / 3) * lm.width * 0.84;
      for (const sz of [-1, 1]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.95, lm.height, 1.1), finMat);
        rib.position.set(vx, lm.height * 0.5, sz * (lm.depth * 0.5 + 0.35));
        g.add(rib);
      }
    }

    const upper = new THREE.Mesh(new THREE.BoxGeometry(lm.width * 0.74, lm.height * 0.2, lm.depth * 0.74), facadeMat);
    upper.position.y = lm.height + lm.height * 0.09;
    g.add(upper);

    const crownGlow = new THREE.Mesh(new THREE.BoxGeometry(lm.width * 0.78, 1.1, lm.depth * 0.78), crownGlowMat);
    crownGlow.position.y = lm.height + lm.height * 0.19;
    g.add(crownGlow);

    for (const fx of [-lm.width * 0.51, lm.width * 0.51]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(1.0, lm.height * 1.12, 1.4), finMat);
      fin.position.set(fx, lm.height * 0.56, 0);
      g.add(fin);
    }
    addBeacon(lm.height + lm.height * 0.22 + 1.5);
    return g;
  }

  return null;
}

/** Builds an animated glowing Nile river cruise boat or white-sailed felucca. */
function buildNileBoat(isCruise: boolean): THREE.Group {
  const g = new THREE.Group();
  if (isCruise) {
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 2.2, 24),
      new THREE.MeshStandardMaterial({ color: 0xf0ede6, roughness: 0.45 }),
    );
    hull.position.y = 1.1;
    g.add(hull);
    const deck1 = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.1, 19), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
    deck1.position.y = 3.2;
    g.add(deck1);
    const deck2 = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 1.8, 13),
      new THREE.MeshStandardMaterial({ color: 0x243447, roughness: 0.35 }),
    );
    deck2.position.y = 5.1;
    g.add(deck2);
    const topGlow = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.35, 13.4), new THREE.MeshBasicMaterial({ color: 0xffe4a8 }));
    topGlow.position.y = 6.1;
    g.add(topGlow);
  } else {
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.65, 6.2),
      new THREE.MeshStandardMaterial({ color: 0x6e472c, roughness: 0.85 }),
    );
    hull.position.y = 0.35;
    g.add(hull);
    const sailShape = new THREE.Shape();
    sailShape.moveTo(0, 0);
    sailShape.lineTo(0, 7.6);
    sailShape.lineTo(4.2, 1.1);
    sailShape.closePath();
    const sail = new THREE.Mesh(
      new THREE.ShapeGeometry(sailShape),
      new THREE.MeshStandardMaterial({ color: 0xf7f2e7, roughness: 0.82, side: THREE.DoubleSide }),
    );
    sail.rotation.y = Math.PI / 2;
    sail.position.set(0, 0.7, 1.8);
    g.add(sail);
  }
  return g;
}

export function buildCairoCity(textures: CairoTexturePack): CairoCityBuild {
  const group = new THREE.Group();
  const emissiveFacadeMaterials: THREE.MeshStandardMaterial[] = [];
  const apartmentGlowMaterials: THREE.MeshStandardMaterial[] = [];
  const beacons: THREE.Mesh[] = [];
  const boats: AnimatedBoat[] = [];
  const birds: AnimatedBird[] = [];
  const trafficSignalGroups: Array<{ red: THREE.Mesh; amber: THREE.Mesh; green: THREE.Mesh; phase: number }> = [];
  const toDisposeGeo: THREE.BufferGeometry[] = [];
  const toDisposeMat: THREE.Material[] = [];

  // 1. Ground Landmasses (brighter warm sandstone/paving tint)
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xd4c8b0,
    map: textures.sidewalkMap,
    bumpMap: textures.sidewalkBump,
    bumpScale: 0.08,
    roughness: 0.9,
    metalness: 0.02,
  });
  const applyPlanarUVs = (mesh: THREE.Mesh, tileMeters = 28) => {
    const pos = mesh.geometry.attributes.position;
    const uvs = mesh.geometry.attributes.uv;
    if (!pos || !uvs) return;
    for (let i = 0; i < pos.count; i++) {
      uvs.setXY(i, pos.getX(i) / tileMeters, pos.getZ(i) / tileMeters);
    }
    uvs.needsUpdate = true;
  };
  const eastGroundGeo = new THREE.PlaneGeometry(3600, 3600);
  eastGroundGeo.rotateX(-Math.PI / 2);
  const riverBed = new THREE.Mesh(
    eastGroundGeo,
    new THREE.MeshStandardMaterial({ color: 0x0d1722, roughness: 0.95 }),
  );
  riverBed.position.y = WATER_LEVEL - 1.5;
  group.add(riverBed);

  const eastPoly: Vec2[] = [];
  for (let z = -1800; z <= 1800; z += 40) eastPoly.push({ x: getNileEastBankX(z), z });
  eastPoly.push({ x: 1800, z: 1800 }, { x: 1800, z: -1800 });
  const eastMesh = buildExtrudedPoly(eastPoly, 2.2, WATER_LEVEL, groundMat);
  applyPlanarUVs(eastMesh);
  group.add(eastMesh);

  const westPoly: Vec2[] = [];
  for (let z = -1800; z <= 1800; z += 40) westPoly.push({ x: getNileWestBankX(z), z });
  westPoly.push({ x: -1800, z: 1800 }, { x: -1800, z: -1800 });
  const westMesh = buildExtrudedPoly(westPoly, 2.2, WATER_LEVEL, groundMat);
  applyPlanarUVs(westMesh);
  group.add(westMesh);

  const geziraMesh = buildExtrudedPoly(getGeziraPolygon(), 2.2, WATER_LEVEL, groundMat);
  applyPlanarUVs(geziraMesh);
  group.add(geziraMesh);

  // Stone Nile Quay Caps & Wrought-Iron Corniche Promenade Railings
  const quayCapMat = new THREE.MeshStandardMaterial({ color: 0x6c6358, roughness: 0.86 });
  const ironRailMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.5, metalness: 0.65 });
  for (let z = -540; z <= 540; z += 18) {
    const ex = getNileEastBankX(z);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.72, 18.6), quayCapMat);
    cap.position.set(ex + 0.5, 0.36, z);
    group.add(cap);
    if (Math.abs(z - 16) > 12 && Math.abs(z + 222) > 12 && Math.abs(z - 185) > 12) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.68, 18.0), ironRailMat);
      rail.position.set(ex + 0.7, 1.05, z);
      group.add(rail);
    }

    const wx = getNileWestBankX(z);
    const wcap = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.65, 18.6), quayCapMat);
    wcap.position.set(wx - 0.5, 0.32, z);
    group.add(wcap);
  }

  // 2. Animated Fresnel GLSL Nile River Water Shader (NaN-safe pow + tonemapping & colorspace!)
  const waterMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color(0x0b2a42) },
      uSkyColor: { value: new THREE.Color(0x4798e0) },
      uHorizonColor: { value: new THREE.Color(0xd99b6a) },
      uSunDir: { value: new THREE.Vector3(-0.7, 0.35, 0.4).normalize() },
      uSunColor: { value: new THREE.Color(0xffc988) },
      uFogColor: { value: new THREE.Color(0x443a3c) },
      uFogDensity: { value: 0.0012 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uDeepColor;
      uniform vec3 uSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec3 vWorldPos;

      float waveHeight(vec2 p) {
        float w = 0.0;
        w += sin(p.x * 0.19 + uTime * 1.15) * 0.35;
        w += sin(p.y * 0.14 - uTime * 1.55) * 0.32;
        w += sin((p.x * 0.27 - p.y * 0.21) + uTime * 1.9) * 0.22;
        w += sin((p.x * 0.51 + p.y * 0.43) - uTime * 2.4) * 0.12;
        w += sin((p.x * 0.92 - p.y * 0.78) + uTime * 3.1) * 0.06;
        return w;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float eps = 0.25;
        float h = waveHeight(p);
        float hx = waveHeight(p + vec2(eps, 0.0));
        float hz = waveHeight(p + vec2(0.0, eps));
        vec3 N = normalize(vec3((h - hx) * 0.48, 1.0, (h - hz) * 0.48));

        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndotv = max(dot(N, V), 0.0001);
        float fresnel = 0.04 + 0.96 * pow(max(1.0 - ndotv, 0.0001), 4.0);

        vec3 R = reflect(-V, N);
        float reflUp = clamp(R.y, 0.0, 1.0);
        vec3 skyRefl = mix(uHorizonColor, uSkyColor, pow(max(reflUp, 0.0001), 0.55));

        vec3 H = normalize(uSunDir + V);
        float spec = pow(max(dot(N, H), 0.0001), 96.0);
        float specWide = pow(max(dot(N, H), 0.0001), 16.0);

        vec3 waterCol = mix(uDeepColor, skyRefl, fresnel * 0.88);
        waterCol += uSunColor * (spec * 1.65 + specWide * 0.22);

        // Subtle sunlit ripple crest sparkle
        waterCol += skyRefl * smoothstep(0.55, 1.0, h) * 0.08;

        // Exponential squared fog matching scene.fog
        float dist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        gl_FragColor = vec4(mix(waterCol, uFogColor, clamp(fogFactor, 0.0, 1.0)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const waterGeo = new THREE.PlaneGeometry(520, 3600, 1, 1);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMesh = new THREE.Mesh(waterGeo, waterMaterial);
  waterMesh.position.set(-115, WATER_LEVEL, 0);
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  // 3. Vibrant Lush Green Parks & Gardens
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x3a8c44, roughness: 0.9, metalness: 0.02 });
  for (const park of CAIRO_PARKS) {
    group.add(buildExtrudedPoly(park.points, 0.12, 0.02, grassMat));
  }

  // 4. Glitch-Free Street Network: Stratified ground Y-offsets (zero coplanar Z-fighting!), seamless junction aprons, & Bridges
  const surfaceRoadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.asphaltMap,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.07,
    roughnessMap: textures.asphaltRoughness,
    roughness: 0.9,
    metalness: 0.06,
  });
  const intersectionApronMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.intersectionAsphalt,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.06,
    roughnessMap: textures.asphaltRoughness,
    roughness: 0.91,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const bridgeRoadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.bridgeDeckMap,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.07,
    roughnessMap: textures.asphaltRoughness,
    roughness: 0.89,
    metalness: 0.08,
  });
  const bridgeLedMat = new THREE.MeshBasicMaterial({ color: 0xffd07a });

  const sidewalkDeckMat = new THREE.MeshStandardMaterial({
    color: 0xd0c2a8,
    map: textures.sidewalkMap,
    bumpMap: textures.sidewalkBump,
    bumpScale: 0.08,
    roughness: 0.88,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const sidewalkCurbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.sidewalkCurbMap,
    roughness: 0.84,
    metalness: 0.04,
  });

  const allJunctions = computeAllGroundJunctions();

  // Recessed amber & white cat's-eye reflector studs lining wider boulevards (skip inside intersections!)
  const studPositions: Array<[number, number, number, boolean]> = [];
  const allBenchSlots: Array<{ x: number; z: number; yaw: number }> = [];
  const allTrashSlots: Array<{ x: number; z: number; yaw: number }> = [];
  let groundRoadIdx = 0;
  for (const road of CAIRO_ROADS) {
    if (road.isBridge) {
      group.add(buildRoadRibbon(road, bridgeRoadMat, 0.14, true, bridgeLedMat));
    } else {
      // Deterministic tiny vertical stratification eliminates crossing coplanar road Z-fighting completely
      const roadY = 0.1 + (groundRoadIdx % 14) * 0.0018;
      groundRoadIdx++;
      group.add(buildRoadRibbon(road, surfaceRoadMat, roadY, false));
      const sw = buildSidewalkRibbon(road, sidewalkDeckMat, sidewalkCurbMat, 6.4, 0.29, 0.04);
      group.add(sw.group);
      allBenchSlots.push(...sw.benchSlots);
      allTrashSlots.push(...sw.trashSlots);
      for (let i = 0; i < road.points.length - 1; i++) {
        const a = road.points[i];
        const b = road.points[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const segLen = Math.hypot(dx, dz);
        const yaw = Math.atan2(dx, dz);
        const rx = -(dz / (segLen || 1));
        const rz = dx / (segLen || 1);
        const count = Math.floor(segLen / 16);
        for (let s = 1; s < count; s++) {
          const frac = s / count;
          const cx = a.x + dx * frac;
          const cz = a.z + dz * frac;
          if (allJunctions.some((j) => Math.hypot(cx - j.x, cz - j.z) < j.radius + 2)) continue;
          studPositions.push([cx, cz, yaw, true]);
          if (road.width >= 24) {
            const laneOff = road.width * 0.165;
            studPositions.push([cx + rx * laneOff, cz + rz * laneOff, yaw, false]);
            studPositions.push([cx - rx * laneOff, cz - rz * laneOff, yaw, false]);
          }
        }
      }
    }
  }
  if (studPositions.length > 0) {
    const studGeo = new THREE.BoxGeometry(0.12, 0.036, 0.2);
    const studAmberMat = new THREE.MeshBasicMaterial({ color: 0xffb340 });
    const studWhiteMat = new THREE.MeshBasicMaterial({ color: 0xf4f0e4 });
    const amberStuds = studPositions.filter((s) => s[3]);
    const whiteStuds = studPositions.filter((s) => !s[3]);
    const sObj = new THREE.Object3D();
    if (amberStuds.length > 0) {
      const instA = new THREE.InstancedMesh(studGeo, studAmberMat, amberStuds.length);
      amberStuds.forEach(([sx, sz, syaw], i) => {
        sObj.position.set(sx, 0.145, sz);
        sObj.rotation.set(0, syaw, 0);
        sObj.updateMatrix();
        instA.setMatrixAt(i, sObj.matrix);
      });
      instA.computeBoundingSphere();
      group.add(instA);
    }
    if (whiteStuds.length > 0) {
      const instW = new THREE.InstancedMesh(studGeo, studWhiteMat, whiteStuds.length);
      whiteStuds.forEach(([sx, sz, syaw], i) => {
        sObj.position.set(sx, 0.145, sz);
        sObj.rotation.set(0, syaw, 0);
        sObj.updateMatrix();
        instW.setMatrixAt(i, sObj.matrix);
      });
      instW.computeBoundingSphere();
      group.add(instW);
    }
    toDisposeGeo.push(studGeo);
    toDisposeMat.push(studAmberMat, studWhiteMat);
  }

  // Sleek low granite-curbed planted median islands along straight Corniche El Nil stretches (clear of junctions!)
  const medianStoneMat = new THREE.MeshStandardMaterial({ color: 0x7c7468, roughness: 0.82 });
  const medianClearZones = [16, 120, -158, -310, 305, -222, 185, -110, -245];
  for (let z = -340; z <= 340; z += 40) {
    if (medianClearZones.some((cz) => Math.abs(z - cz) < 28)) continue;
    const mx0 = getNileEastBankX(z - 12) + 25;
    const mx1 = getNileEastBankX(z + 12) + 25;
    const midX = (mx0 + mx1) * 0.5;
    const yaw = Math.atan2(mx1 - mx0, 24);
    const med = new THREE.Group();
    med.position.set(midX, 0.1, z);
    med.rotation.y = yaw;
    const curb = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.24, 22), medianStoneMat);
    curb.position.y = 0.12;
    const turf = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.28, 21.2), grassMat);
    turf.position.y = 0.14;
    med.add(curb, turf);
    group.add(med);
  }

  // Hyper-Realistic Engineering: Concrete Jersey Center Dividers & Curb Storm Drain Grates on Major Boulevards
  const jerseyMatrices: THREE.Matrix4[] = [];
  const jerseyDelinMatrices: THREE.Matrix4[] = [];
  const drainMatrices: THREE.Matrix4[] = [];
  const jObj = new THREE.Object3D();
  const centerBarrierRoads = new Set([
    'champollion_ramses',
    'julius_26',
    'east_ring_blvd',
    'west_ring_blvd',
    'gameat_el_dewal',
    'bulaq_north_ave',
    'maadi_south_ave',
  ]);
  for (const road of CAIRO_ROADS) {
    if (road.isBridge || road.isRoundabout) continue;
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i];
      const b = road.points[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const segLen = Math.hypot(dx, dz);
      const yaw = Math.atan2(dx, dz);
      const rx = -(dz / (segLen || 1));
      const rz = dx / (segLen || 1);

      // Curb storm-drain grates inset cleanly along road shoulders
      const drainStep = 34;
      const dCount = Math.floor(segLen / drainStep);
      for (let s = 1; s < dCount; s++) {
        const cx = a.x + dx * (s / dCount);
        const cz = a.z + dz * (s / dCount);
        if (allJunctions.some((j) => Math.hypot(cx - j.x, cz - j.z) < j.radius + 4)) continue;
        for (const side of [-1, 1]) {
          jObj.position.set(cx + rx * (road.width * 0.5 - 0.55) * side, 0.135, cz + rz * (road.width * 0.5 - 0.55) * side);
          jObj.rotation.set(0, yaw, 0);
          jObj.scale.set(0.68, 0.04, 1.15);
          jObj.updateMatrix();
          drainMatrices.push(jObj.matrix.clone());
        }
      }

      if (!centerBarrierRoads.has(road.id)) continue;
      const barStep = 7.2;
      const bCount = Math.floor(segLen / barStep);
      for (let s = 2; s < bCount - 1; s++) {
        const cx = a.x + dx * (s / bCount);
        const cz = a.z + dz * (s / bCount);
        if (allJunctions.some((j) => Math.hypot(cx - j.x, cz - j.z) < j.radius + 6)) continue;
        jObj.position.set(cx, 0.5, cz);
        jObj.rotation.set(0, yaw, 0);
        jObj.scale.set(0.76, 0.82, 6.4);
        jObj.updateMatrix();
        jerseyMatrices.push(jObj.matrix.clone());

        jObj.position.set(cx, 0.94, cz);
        jObj.scale.set(0.24, 0.1, 0.65);
        jObj.updateMatrix();
        jerseyDelinMatrices.push(jObj.matrix.clone());
      }
    }
  }
  const roadPropBox = new THREE.BoxGeometry(1, 1, 1);
  toDisposeGeo.push(roadPropBox);
  if (jerseyMatrices.length > 0) {
    const jMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.86 });
    const jdMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const jInst = new THREE.InstancedMesh(roadPropBox, jMat, jerseyMatrices.length);
    const jdInst = new THREE.InstancedMesh(roadPropBox, jdMat, jerseyDelinMatrices.length);
    jerseyMatrices.forEach((m, i) => jInst.setMatrixAt(i, m));
    jerseyDelinMatrices.forEach((m, i) => jdInst.setMatrixAt(i, m));
    jInst.computeBoundingSphere();
    jdInst.computeBoundingSphere();
    group.add(jInst, jdInst);
    toDisposeMat.push(jMat, jdMat);
  }
  if (drainMatrices.length > 0) {
    const drMat = new THREE.MeshStandardMaterial({ color: 0x1d2026, roughness: 0.5, metalness: 0.72 });
    const drInst = new THREE.InstancedMesh(roadPropBox, drMat, drainMatrices.length);
    drainMatrices.forEach((m, i) => drInst.setMatrixAt(i, m));
    drInst.computeBoundingSphere();
    group.add(drInst);
    toDisposeMat.push(drMat);
  }

  // Overhead Bilingual Steel Highway Directional Gantries across Major Boulevards & Skyway!
  const gantrySteelMat = new THREE.MeshStandardMaterial({ color: 0x76808e, roughness: 0.44, metalness: 0.62 });
  const gantrySignMat = new THREE.MeshStandardMaterial({
    map: textures.highwaySignGantryTex,
    emissive: 0x265c42,
    emissiveMap: textures.highwaySignGantryTex,
    emissiveIntensity: 0.55,
    roughness: 0.35,
  });
  emissiveFacadeMaterials.push(gantrySignMat);
  const gantrySpots: Array<{ x: number; z: number; y: number; yaw: number; span: number }> = [
    { x: getNileEastBankX(120) + 25, z: 68, y: 0, yaw: -0.08, span: 34 },
    { x: getNileEastBankX(-80) + 25, z: -80, y: 0, yaw: 0.14, span: 34 },
    { x: getNileEastBankX(-240) + 25, z: -240, y: 0, yaw: -0.1, span: 34 },
    { x: getNileEastBankX(240) + 25, z: 240, y: 0, yaw: 0.08, span: 34 },
    { x: 220, z: -200, y: 0, yaw: 0, span: 28 },
    { x: 220, z: 165, y: 0, yaw: 0, span: 28 },
    { x: 270, z: -158, y: 0, yaw: Math.PI / 2, span: 25 },
    { x: 435, z: -85, y: 0, yaw: 0, span: 28 },
    { x: -378, z: -190, y: 0, yaw: 0, span: 28 },
    { x: getNileWestBankX(-95) - 22, z: -95, y: 0, yaw: 0.12, span: 28 },
    { x: 42, z: -110, y: 12.6, yaw: Math.PI / 2 + 0.11, span: 29 },
    { x: -168, z: -94, y: 12.2, yaw: Math.PI / 2 - 0.04, span: 29 },
  ];
  for (const gs of gantrySpots) {
    const gan = new THREE.Group();
    gan.position.set(gs.x, gs.y, gs.z);
    gan.rotation.y = gs.yaw;
    const hw = gs.span * 0.5;
    for (const sx of [-hw, hw]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 8.2, 8), gantrySteelMat);
      col.position.set(sx, 4.1, 0);
      gan.add(col);
    }
    const truss = new THREE.Mesh(new THREE.BoxGeometry(gs.span + 0.8, 0.56, 0.52), gantrySteelMat);
    truss.position.set(0, 7.9, 0);
    gan.add(truss);
    for (const sz of [-0.36, 0.36]) {
      const board = new THREE.Mesh(new THREE.BoxGeometry(Math.min(18.5, gs.span * 0.62), 3.1, 0.14), gantrySignMat);
      board.position.set(0, 7.55, sz);
      if (sz < 0) board.rotation.y = Math.PI;
      gan.add(board);
    }
    group.add(gan);
  }

  // Iconic Qasr El Nil Bridge Bronze Lions flanking the East & West bridge portals (outside widened 22m deck & Corniche!)
  const qasrEastX = getNileEastBankX(16) + 3.8;
  const lionPositions: Array<[number, number, number]> = [
    [qasrEastX, 2.6, -Math.PI / 2],
    [qasrEastX, 29.4, -Math.PI / 2],
    [-64, 2.6, Math.PI / 2],
    [-64, 29.4, Math.PI / 2],
  ];
  for (const [lx, lz, lrot] of lionPositions) {
    const lion = buildBridgeLion();
    lion.position.set(lx, 0, lz);
    lion.rotation.y = lrot;
    group.add(lion);
  }

  // Tahrir Square central garden lawn ring
  const tahrirGrass = new THREE.Mesh(new THREE.CylinderGeometry(16.8, 16.8, 0.42, 36), grassMat);
  tahrirGrass.position.set(TAHRIR_CENTER.x, 0.21, TAHRIR_CENTER.z);
  group.add(tahrirGrass);

  // Cairo Tower Landscaped Circular Ring Plaza (sized inside the widened 18m ring road!)
  const plazaCurb = new THREE.Mesh(
    new THREE.CylinderGeometry(CAIRO_TOWER_RING_RADIUS - 10.8, CAIRO_TOWER_RING_RADIUS - 10.4, 0.48, 40),
    new THREE.MeshStandardMaterial({ color: 0x8f8372, roughness: 0.84 }),
  );
  plazaCurb.position.set(CAIRO_TOWER_CENTER.x, 0.24, CAIRO_TOWER_CENTER.z);
  group.add(plazaCurb);
  const plazaLawn = new THREE.Mesh(
    new THREE.CylinderGeometry(CAIRO_TOWER_RING_RADIUS - 11.5, CAIRO_TOWER_RING_RADIUS - 11.5, 0.56, 40),
    grassMat,
  );
  plazaLawn.position.set(CAIRO_TOWER_CENTER.x, 0.28, CAIRO_TOWER_CENTER.z);
  group.add(plazaLawn);
  // Natural sculpted green hedge ring & low multi-colored flower shrub clusters around Cairo Tower garden
  const hedgeRing = new THREE.Mesh(
    new THREE.TorusGeometry(CAIRO_TOWER_RING_RADIUS - 12.4, 0.55, 7, 40),
    new THREE.MeshStandardMaterial({ color: 0x244c26, roughness: 0.96, flatShading: true }),
  );
  hedgeRing.rotation.x = Math.PI / 2;
  hedgeRing.scale.set(1, 1, 0.7);
  hedgeRing.position.set(CAIRO_TOWER_CENTER.x, 0.65, CAIRO_TOWER_CENTER.z);
  group.add(hedgeRing);
  const shrubGeo = new THREE.DodecahedronGeometry(0.68, 0);
  const shrubColors = [0x9e2a47, 0xd48b26, 0x2f6331, 0x6f4391];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const sh = new THREE.Mesh(
      shrubGeo,
      new THREE.MeshStandardMaterial({ color: shrubColors[i % shrubColors.length], roughness: 0.94, flatShading: true }),
    );
    sh.scale.set(1.15, 0.72, 1.15);
    sh.position.set(
      CAIRO_TOWER_CENTER.x + Math.cos(a) * (CAIRO_TOWER_RING_RADIUS - 12.0),
      0.85,
      CAIRO_TOWER_CENTER.z + Math.sin(a) * (CAIRO_TOWER_RING_RADIUS - 12.0),
    );
    sh.rotation.y = i * 0.8;
    group.add(sh);
  }

  // Blended plain-asphalt Intersection Aprons covering EVERY road junction cleanly (zero crossing stripe bleed!), Zebra Crosswalks & Signals
  const apronGeo = new THREE.CylinderGeometry(1, 1, 0.032, 32);
  toDisposeGeo.push(apronGeo);
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf5f1e6 });
  const poleDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e2126, roughness: 0.45, metalness: 0.65 });
  for (let i = 0; i < allJunctions.length; i++) {
    const ix = allJunctions[i];
    // Seamless plain-asphalt junction apron sitting cleanly above all ground road ribbons (0.10..0.1234)
    const apron = new THREE.Mesh(apronGeo, intersectionApronMat);
    apron.scale.set(ix.radius, 1, ix.radius);
    apron.position.set(ix.x, 0.142, ix.z);
    apron.receiveShadow = true;
    group.add(apron);

    if (!ix.isMajor) continue;
    const cwOff = ix.radius + 0.6;
    // Wide crisp Zebra stripes spanning cleanly outside apron circle
    for (let s = -6; s <= 6; s += 2) {
      const z1 = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 4.4), stripeMat);
      z1.rotation.x = -Math.PI / 2;
      z1.position.set(ix.x + s * 1.35, 0.168, ix.z + cwOff);
      group.add(z1);

      const z2 = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 0.95), stripeMat);
      z2.rotation.x = -Math.PI / 2;
      z2.position.set(ix.x + cwOff, 0.168, ix.z + s * 1.35);
      group.add(z2);
    }

    // Crisp wide white stop bars just ahead of crosswalk approaches
    const sb1 = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 0.55), stripeMat);
    sb1.rotation.x = -Math.PI / 2;
    sb1.position.set(ix.x + 6.2, 0.168, ix.z + cwOff + 3.4);
    const sb2 = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 11.5), stripeMat);
    sb2.rotation.x = -Math.PI / 2;
    sb2.position.set(ix.x + cwOff + 3.4, 0.168, ix.z - 6.2);
    group.add(sb1, sb2);

    // Overhead Traffic Signal Gantry (place cleanly outside wider curbs)
    if (i < 18) {
      const gantry = new THREE.Group();
      gantry.position.set(ix.x + ix.radius + 1.2, 0, ix.z + ix.radius + 1.2);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 7.0, 8), poleDarkMat);
      pole.position.y = 3.5;
      gantry.add(pole);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.2, 0.2), poleDarkMat);
      arm.position.set(-3.2, 6.7, 0);
      gantry.add(arm);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.42, 0.44), poleDarkMat);
      box.position.set(-5.3, 6.25, 0);
      gantry.add(box);

      const red = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff2b2b }));
      red.position.set(-5.3, 6.65, 0.24);
      const amber = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), new THREE.MeshBasicMaterial({ color: 0x3b2c0a }));
      amber.position.set(-5.3, 6.25, 0.24);
      const green = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), new THREE.MeshBasicMaterial({ color: 0x0b3a1d }));
      green.position.set(-5.3, 5.85, 0.24);
      gantry.add(red, amber, green);
      group.add(gantry);
      trafficSignalGroups.push({ red, amber, green, phase: i * 1.7 });
    }
  }

  // 5. Dense Glowing City-Wide Boulevard Streetlamps across Corniche, Downtown, Zamalek & West Bank!
  const lampCoords: Array<[number, number, number]> = [];
  for (let z = -390; z <= 370; z += 22) {
    lampCoords.push([getNileEastBankX(z) + 7.2, 0, z]);
    lampCoords.push([getNileEastBankX(z) + 43.2, 0, z]);
    if (Math.abs(z) % 44 === 0) {
      lampCoords.push([getNileWestBankX(z) - 6.8, 0, z]);
    }
  }
  // Ring lamps around Cairo Tower Plaza (on inner promenade clear of 18m ring lanes)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    lampCoords.push([
      CAIRO_TOWER_CENTER.x + Math.cos(a) * (CAIRO_TOWER_RING_RADIUS - 10.2),
      0,
      CAIRO_TOWER_CENTER.z + Math.sin(a) * (CAIRO_TOWER_RING_RADIUS - 10.2),
    ]);
  }
  // Ring lamps around Tahrir Square
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    lampCoords.push([TAHRIR_CENTER.x + Math.cos(a) * 18.2, 0, TAHRIR_CENTER.z + Math.sin(a) * 18.2]);
  }
  // Downtown Cairo avenues (N-S & E-W)
  for (let z = -260; z <= 260; z += 36) {
    lampCoords.push([122 + 12, 0, z], [220 - 13, 0, z], [220 + 13, 0, z], [332 - 12, 0, z]);
  }
  for (let x = 70; x <= 380; x += 38) {
    lampCoords.push([x, 0, 16 - 14], [x, 0, 120 + 13], [x, 0, -158 - 13]);
  }
  // Zamalek spine + Mohandessin/Dokki avenues
  for (let z = -240; z <= 240; z += 40) {
    if (Math.hypot(-108 - CAIRO_TOWER_CENTER.x, z - CAIRO_TOWER_CENTER.z) > CAIRO_TOWER_RING_RADIUS + 10) {
      lampCoords.push([-108 + 11, 0, z]);
    }
    lampCoords.push([-270 + 12, 0, z], [-378 - 12, 0, z]);
  }

  const poleGeo = new THREE.CylinderGeometry(0.11, 0.17, 6.9, 8);
  const poleInst = new THREE.InstancedMesh(poleGeo, poleDarkMat, lampCoords.length);
  const bulbGeo = new THREE.SphereGeometry(0.42, 8, 8);
  const lampBulbMaterial = new THREE.MeshBasicMaterial({ color: 0xffe4a0 });
  const bulbInst = new THREE.InstancedMesh(bulbGeo, lampBulbMaterial, lampCoords.length);

  // Single batched glowing halo Points draw-call lighting ALL ~310 streetlamps across Cairo!
  const haloPositions = new Float32Array(lampCoords.length * 3);
  const lampHaloMaterial = new THREE.PointsMaterial({
    map: textures.lampGlowSprite,
    color: 0xffd27d,
    size: 14.5,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const dummy = new THREE.Object3D();
  lampCoords.forEach(([x, y, z], i) => {
    dummy.position.set(x, y + 3.45, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, y + 7.05, z);
    dummy.updateMatrix();
    bulbInst.setMatrixAt(i, dummy.matrix);

    haloPositions[i * 3] = x;
    haloPositions[i * 3 + 1] = y + 7.05;
    haloPositions[i * 3 + 2] = z;
  });
  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute('position', new THREE.BufferAttribute(haloPositions, 3));
  const lampHalos = new THREE.Points(haloGeo, lampHaloMaterial);
  poleInst.computeBoundingSphere();
  bulbInst.computeBoundingSphere();
  group.add(poleInst, bulbInst, lampHalos);
  toDisposeGeo.push(poleGeo, bulbGeo, haloGeo);
  toDisposeMat.push(lampBulbMaterial, lampHaloMaterial);

  // 6. Realistic Lush Trees: Multi-Tier Date Palms + Vibrant Blooming Jacaranda & Ficus Boulevard Trees!
  const palmCoords: Array<[number, number, number]> = [];
  const leafTreeCoords: Array<[number, number, number, boolean]> = []; // [x,y,z,isJacaranda]

  for (let z = -340; z <= 340; z += 26) {
    const px = getNileEastBankX(z) + 5.6;
    if (Math.abs(z - 16) > 18 && Math.abs(z + 222) > 18 && Math.abs(z - 185) > 18) {
      palmCoords.push([px, 0, z]);
      if (Math.abs(z) % 52 === 0) leafTreeCoords.push([px + 39.8, 0, z + 10, (Math.abs(z) / 52) % 2 === 0]);
    }
    const wx = getNileWestBankX(z) - 6.0;
    if (Math.abs(z - 16) > 18 && Math.abs(z + 222) > 18 && Math.abs(z - 185) > 18) {
      palmCoords.push([wx, 0, z]);
    }
  }
  // Lush gardens around Cairo Tower ring & Zamalek parks (clear of widened 18m ring + 4.2m sidewalks!)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    palmCoords.push([
      CAIRO_TOWER_CENTER.x + Math.cos(a) * (CAIRO_TOWER_RING_RADIUS + 14.4),
      0,
      CAIRO_TOWER_CENTER.z + Math.sin(a) * (CAIRO_TOWER_RING_RADIUS + 14.4),
    ]);
    leafTreeCoords.push([
      CAIRO_TOWER_CENTER.x + Math.cos(a + 0.35) * (CAIRO_TOWER_RING_RADIUS + 15.4),
      0,
      CAIRO_TOWER_CENTER.z + Math.sin(a + 0.35) * (CAIRO_TOWER_RING_RADIUS + 15.4),
      i % 2 === 0,
    ]);
  }
  for (let i = 0; i < 55; i++) {
    const tz = -195 + (i % 11) * 32;
    const tx = -142 + Math.floor(i / 11) * 20;
    if (
      !isPointInWater(tx, tz) &&
      isOnGeziraIsland(tx, tz) &&
      Math.hypot(tx - CAIRO_TOWER_CENTER.x, tz - CAIRO_TOWER_CENTER.z) > CAIRO_TOWER_RING_RADIUS + 13.8 &&
      Math.abs(tz - 16) > 16
    ) {
      if (i % 3 === 0) leafTreeCoords.push([tx, 0, tz, i % 6 === 0]);
      else palmCoords.push([tx, 0, tz]);
    }
  }

  // Tapered ringed palm trunks + 18 curved alpha-cutout feathery pinnate fronds + hanging amber date clusters
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.36, 9.6, 10);
  const palmBarkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.palmBarkMap,
    bumpMap: textures.palmBarkMap,
    bumpScale: 0.09,
    roughness: 0.94,
  });
  const trunkInst = new THREE.InstancedMesh(trunkGeo, palmBarkMat, palmCoords.length);

  // Curved arched palm frond strip (bends downward gracefully toward tip!)
  const frondGeo = new THREE.PlaneGeometry(1.45, 4.4, 2, 7);
  const fPos = frondGeo.attributes.position as THREE.BufferAttribute;
  for (let vi = 0; vi < fPos.count; vi++) {
    const py = fPos.getY(vi);
    const t = (py + 2.2) / 4.4; // 0 at base, 1 at tip
    fPos.setZ(vi, Math.sin(t * Math.PI * 0.92) * 0.55 - t * t * 0.95);
    fPos.setY(vi, t * 4.4);
  }
  frondGeo.computeVertexNormals();
  frondGeo.rotateX(Math.PI * 0.42);
  const frondMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.palmFrondCard,
    alphaTest: 0.34,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });

  const frondsPerPalm = 18;
  const frondInst = new THREE.InstancedMesh(frondGeo, frondMat, palmCoords.length * frondsPerPalm);
  const dateGeo = new THREE.CylinderGeometry(0.08, 0.16, 0.58, 6);
  const dateInst = new THREE.InstancedMesh(
    dateGeo,
    new THREE.MeshStandardMaterial({ color: 0x9c621d, roughness: 0.78 }),
    palmCoords.length * 3,
  );

  const tint = new THREE.Color();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const posV = new THREE.Vector3();
  const sclV = new THREE.Vector3();
  const mat4 = new THREE.Matrix4();

  let fi = 0;
  let di = 0;
  palmCoords.forEach(([x, y, z], i) => {
    const sc = (0.96 + ((i * 37) % 10) * 0.044);
    const leanX = ((i % 3) - 1) * 0.06;
    const leanZ = (((i * 7) % 3) - 1) * 0.05;
    dummy.position.set(x, y + 4.8 * sc, z);
    dummy.rotation.set(leanZ, (i * 1.1) % Math.PI, leanX);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    const crownTopX = x - Math.sin(leanX) * 4.8 * sc;
    const crownTopZ = z + Math.sin(leanZ) * 4.8 * sc;
    const crownTopY = y + 9.25 * sc;

    for (let d = 0; d < 3; d++) {
      const da = (d / 3) * Math.PI * 2 + i * 0.5;
      dummy.position.set(crownTopX + Math.cos(da) * 0.36, crownTopY - 0.58, crownTopZ + Math.sin(da) * 0.36);
      dummy.rotation.set(0.24 * Math.sin(da), da, 0.24 * Math.cos(da));
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      dateInst.setMatrixAt(di++, dummy.matrix);
    }

    for (let k = 0; k < frondsPerPalm; k++) {
      const tier = k % 3;
      const az = (k / frondsPerPalm) * Math.PI * 2 + (i % 5) * 0.25;
      const droop = tier === 0 ? 0.08 : tier === 1 ? 0.36 : 0.66;
      euler.set(droop, az, 0, 'YXZ');
      quat.setFromEuler(euler);
      posV.set(crownTopX, crownTopY - tier * 0.16, crownTopZ);
      const fs = sc * (0.86 + (k % 3) * 0.14);
      sclV.set(fs, fs, fs);
      mat4.compose(posV, quat, sclV);
      frondInst.setMatrixAt(fi, mat4);
      tint.setHSL(0.28 + ((i + k) % 5) * 0.012, 0.35, tier === 0 ? 0.92 : tier === 1 ? 0.78 : 0.64, THREE.SRGBColorSpace);
      frondInst.setColorAt(fi, tint);
      fi++;
    }
  });
  trunkInst.computeBoundingSphere();
  frondInst.computeBoundingSphere();
  dateInst.computeBoundingSphere();
  if (frondInst.instanceColor) frondInst.instanceColor.needsUpdate = true;
  group.add(trunkInst, frondInst, dateInst);

  // Realistic Branching Ficus & Blooming Purple Jacaranda Trees (forked bark limbs + alpha-cutout botanical leaf cards!)
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x4b3828, roughness: 0.95 });
  const lTrunkGeo = new THREE.CylinderGeometry(0.18, 0.36, 4.4, 8);
  const lBranchGeo = new THREE.CylinderGeometry(0.08, 0.16, 2.5, 6);
  const ficusCount = leafTreeCoords.filter((t) => !t[3]).length;
  const jacCount = leafTreeCoords.length - ficusCount;

  const lTrunkInst = new THREE.InstancedMesh(lTrunkGeo, barkMat, leafTreeCoords.length);
  const lBranchInst = new THREE.InstancedMesh(lBranchGeo, barkMat, leafTreeCoords.length * 4);

  const leafCardGeo = new THREE.PlaneGeometry(3.5, 3.5);
  const ficusMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.ficusLeafCard,
    alphaTest: 0.36,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const jacMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.jacarandaLeafCard,
    alphaTest: 0.36,
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const cardsPerTree = 14;
  const ficusCardInst = new THREE.InstancedMesh(leafCardGeo, ficusMat, Math.max(1, ficusCount * cardsPerTree));
  const jacCardInst = new THREE.InstancedMesh(leafCardGeo, jacMat, Math.max(1, jacCount * cardsPerTree));

  let bi = 0;
  let fci = 0;
  let jci = 0;
  const cardOffsets: Array<[number, number, number, number]> = [
    [0, 5.5, 0, 1.15],
    [1.3, 4.7, 0.6, 0.92],
    [-1.25, 4.65, -0.55, 0.92],
    [0.5, 4.85, -1.2, 0.9],
    [-0.6, 4.85, 1.2, 0.9],
    [0.95, 5.4, -0.75, 0.84],
    [-0.9, 5.3, 0.7, 0.84],
    [0.05, 6.2, 0.05, 0.88],
    [1.6, 4.2, -0.35, 0.76],
    [-1.55, 4.25, 0.4, 0.76],
    [0.2, 4.2, 1.4, 0.78],
    [-0.25, 4.3, -1.35, 0.78],
    [0.85, 5.9, 0.85, 0.72],
    [-0.85, 5.85, -0.8, 0.72],
  ];

  leafTreeCoords.forEach(([x, y, z, isJacaranda], i) => {
    const sc = 0.96 + (i % 4) * 0.125;
    dummy.position.set(x, y + 2.2 * sc, z);
    dummy.rotation.set(((i % 3) - 1) * 0.03, i * 0.9, (((i * 3) % 3) - 1) * 0.03);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    lTrunkInst.setMatrixAt(i, dummy.matrix);

    // 4 forked woody primary limbs rising into the canopy
    for (let b = 0; b < 4; b++) {
      const ba = (b / 4) * Math.PI * 2 + i * 0.6;
      dummy.position.set(
        x + Math.cos(ba) * 0.72 * sc,
        y + 4.05 * sc,
        z + Math.sin(ba) * 0.72 * sc,
      );
      dummy.rotation.set(Math.sin(ba) * 0.68, ba, -Math.cos(ba) * 0.68);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      lBranchInst.setMatrixAt(bi++, dummy.matrix);
    }

    for (let c = 0; c < cardsPerTree; c++) {
      const [ox, oy, oz, r] = cardOffsets[c];
      dummy.position.set(x + ox * sc, y + oy * sc, z + oz * sc);
      dummy.scale.setScalar(sc * r);
      dummy.rotation.set((c % 3 - 1) * 0.42, (c / cardsPerTree) * Math.PI * 2 + i * 0.7, (c % 2 ? 0.25 : -0.25));
      dummy.updateMatrix();
      const shade = 0.74 + (c % 4) * 0.09;
      tint.setRGB(shade, shade, shade);
      if (isJacaranda) {
        jacCardInst.setMatrixAt(jci, dummy.matrix);
        jacCardInst.setColorAt(jci, tint);
        jci++;
      } else {
        ficusCardInst.setMatrixAt(fci, dummy.matrix);
        ficusCardInst.setColorAt(fci, tint);
        fci++;
      }
    }
  });
  lTrunkInst.computeBoundingSphere();
  lBranchInst.computeBoundingSphere();
  ficusCardInst.computeBoundingSphere();
  jacCardInst.computeBoundingSphere();
  if (ficusCardInst.instanceColor) ficusCardInst.instanceColor.needsUpdate = true;
  if (jacCardInst.instanceColor) jacCardInst.instanceColor.needsUpdate = true;
  group.add(lTrunkInst, lBranchInst);
  if (ficusCount > 0) group.add(ficusCardInst);
  if (jacCount > 0) group.add(jacCardInst);

  // 7. Street Life Props: Lively Egyptian Café Umbrellas, Patio Tables, Benches, Cast-Iron Bollards & Kiosks!
  const umbrellaColors = [0xd93838, 0x1d7a8a, 0xe8a331, 0xf2ede4, 0x2f855a];
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x6c472d, roughness: 0.84 });
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0x1b1f26, roughness: 0.4, metalness: 0.72 });
  const cafeLampMat = new THREE.MeshBasicMaterial({ color: 0xffe4a2 });
  const shelterGlassMat = new THREE.MeshStandardMaterial({
    color: 0x7cb8d9,
    transparent: true,
    opacity: 0.34,
    roughness: 0.12,
    metalness: 0.3,
  });
  const bollardCoords: Array<[number, number]> = [];
  const addCafeCluster = (cx: number, cz: number, colHex: number) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.5, 6), poleDarkMat);
    pole.position.set(cx, 1.45, cz);
    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(1.75, 0.7, 8),
      new THREE.MeshStandardMaterial({ color: colHex, roughness: 0.72 }),
    );
    canopy.position.set(cx, 2.75, cz);
    const table = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.12, 10), benchMat);
    table.position.set(cx, 1.02, cz);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), cafeLampMat);
    lantern.position.set(cx, 1.2, cz);
    group.add(pole, canopy, table, lantern);
  };
  for (let z = -220; z <= 220; z += 22) {
    if (Math.abs(z - 16) < 20) continue;
    const ex = getNileEastBankX(z) + 5.8;
    const uCol = umbrellaColors[Math.abs(Math.round(z / 22)) % umbrellaColors.length];
    addCafeCluster(ex, z, uCol);

    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 2.2), benchMat);
    bench.position.set(ex - 2.3, 0.5, z + 6);
    group.add(bench);

    // Sidewalk bollards cleanly along outer edge of raised sidewalk
    bollardCoords.push([ex + 2.6, z - 6], [ex + 2.6, z + 6]);
  }
  // Downtown Qasr El Nil & Zamalek outdoor café plazas
  for (let x = 185; x <= 395; x += 26) {
    if (Math.abs(x - 220) < 18 || Math.abs(x - 332) < 18) continue;
    addCafeCluster(x, 24.5, umbrellaColors[(x >> 2) % umbrellaColors.length]);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addCafeCluster(
      CAIRO_TOWER_CENTER.x + Math.cos(a) * (CAIRO_TOWER_RING_RADIUS - 8.8),
      CAIRO_TOWER_CENTER.z + Math.sin(a) * (CAIRO_TOWER_RING_RADIUS - 8.8),
      umbrellaColors[i % umbrellaColors.length],
    );
  }
  const bollardGeo = new THREE.CylinderGeometry(0.1, 0.12, 0.92, 8);
  const bollardInst = new THREE.InstancedMesh(bollardGeo, bollardMat, bollardCoords.length);
  bollardCoords.forEach(([bx, bz], i) => {
    dummy.position.set(bx, 0.72, bz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    bollardInst.setMatrixAt(i, dummy.matrix);
  });
  bollardInst.computeBoundingSphere();
  group.add(bollardInst);

  // Citywide Instanced Street Benches & Trash Cans lining EVERY Cairo sidewalk cleanly!
  if (allBenchSlots.length > 0) {
    const benchWoodMat = new THREE.MeshStandardMaterial({ color: 0x945b32, roughness: 0.78 });
    const benchIronMat = new THREE.MeshStandardMaterial({ color: 0x1b2029, roughness: 0.36, metalness: 0.75 });
    const seatInst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.15, 0.1, 0.62), benchWoodMat, allBenchSlots.length);
    const backInst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.15, 0.44, 0.09), benchWoodMat, allBenchSlots.length);
    const legLInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.82, 0.66), benchIronMat, allBenchSlots.length);
    const legRInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.82, 0.66), benchIronMat, allBenchSlots.length);
    seatInst.castShadow = true;
    backInst.castShadow = true;

    const swY = 0.29;
    allBenchSlots.forEach((slot, i) => {
      const cos = Math.cos(slot.yaw);
      const sin = Math.sin(slot.yaw);
      // Seat slab
      dummy.position.set(slot.x, swY + 0.46, slot.z);
      dummy.rotation.set(0, slot.yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      seatInst.setMatrixAt(i, dummy.matrix);

      // Slanted wooden backrest (behind seat local -Z)
      dummy.position.set(slot.x - sin * 0.27, swY + 0.74, slot.z - cos * 0.27);
      dummy.rotation.set(-0.18, slot.yaw, 0);
      dummy.updateMatrix();
      backInst.setMatrixAt(i, dummy.matrix);

      // Left & Right cast-iron side frame legs & armrests
      dummy.position.set(slot.x - cos * 0.92, swY + 0.42, slot.z + sin * 0.92);
      dummy.rotation.set(0, slot.yaw, 0);
      dummy.updateMatrix();
      legLInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(slot.x + cos * 0.92, swY + 0.42, slot.z - sin * 0.92);
      dummy.rotation.set(0, slot.yaw, 0);
      dummy.updateMatrix();
      legRInst.setMatrixAt(i, dummy.matrix);
    });
    for (const im of [seatInst, backInst, legLInst, legRInst]) {
      im.computeBoundingSphere();
      group.add(im);
    }
  }

  if (allTrashSlots.length > 0) {
    const binBodyMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.45, metalness: 0.35 });
    const binTopMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.25, metalness: 0.85 });
    const binBaseMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82 });
    const binBodyInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.25, 0.78, 14), binBodyMat, allTrashSlots.length);
    const binDomeInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.29, 0.22, 14), binTopMat, allTrashSlots.length);
    const binBaseInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.32, 0.34, 0.1, 14), binBaseMat, allTrashSlots.length);
    binBodyInst.castShadow = true;

    const swY = 0.29;
    allTrashSlots.forEach((slot, i) => {
      dummy.rotation.set(0, slot.yaw, 0);
      dummy.scale.setScalar(1);

      dummy.position.set(slot.x, swY + 0.05, slot.z);
      dummy.updateMatrix();
      binBaseInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(slot.x, swY + 0.49, slot.z);
      dummy.updateMatrix();
      binBodyInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(slot.x, swY + 0.96, slot.z);
      dummy.updateMatrix();
      binDomeInst.setMatrixAt(i, dummy.matrix);
    });
    for (const im of [binBodyInst, binDomeInst, binBaseInst]) {
      im.computeBoundingSphere();
      group.add(im);
    }
  }

  // Glass Cairo bus-stop shelters cleanly outside wider Corniche El Nil inland curb (+41m)
  for (const bz of [-64, 58, 128]) {
    const bx = getNileEastBankX(bz) + 43.2;
    const sh = new THREE.Group();
    sh.position.set(bx, 0.29, bz);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 5.2), bollardMat);
    roof.position.y = 2.65;
    sh.add(roof);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.5, 4.9), shelterGlassMat);
    back.position.set(0.95, 1.35, 0);
    sh.add(back);
    for (const pz of [-2.35, 2.35]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.65, 0.12), bollardMat);
      post.position.set(0.92, 1.32, pz);
      sh.add(post);
      const sideG = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.4, 0.08), shelterGlassMat);
      sideG.position.set(0, 1.35, pz);
      sh.add(sideG);
    }
    const adPanel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.7, 1.15), lampBulbMaterial);
    adPanel.position.set(0, 1.25, -2.25);
    sh.add(adPanel);
    const sBench = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 3.2), benchMat);
    sBench.position.set(0.55, 0.45, 0);
    sh.add(sBench);
    group.add(sh);
  }

  // 8. Hero Modern Cairo Landmarks
  for (const lm of CAIRO_LANDMARKS) {
    const mesh = buildLandmarkMesh(lm, textures, emissiveFacadeMaterials, beacons);
    if (mesh) group.add(mesh);
  }

  // 9. Brighter Colorful Cairo Skyline Buildings with bulging 3D details, colorful storefront glow bands & rooftop HVAC/tanks!
  const matGlass = new THREE.MeshStandardMaterial({
    color: 0x8cb0d4,
    map: textures.glassFacadeWarm,
    emissive: 0xffc970,
    emissiveMap: textures.glassFacadeEmissive,
    emissiveIntensity: 0.95,
    roughness: 0.15,
    metalness: 0.42,
    envMapIntensity: 1.15,
  });
  const matSand = new THREE.MeshStandardMaterial({
    color: 0xdec4a2,
    map: textures.sandstoneFacade,
    emissive: 0xffc06a,
    emissiveMap: textures.sandstoneEmissive,
    emissiveIntensity: 0.76,
    roughness: 0.72,
    metalness: 0.04,
  });
  const matRes = new THREE.MeshStandardMaterial({
    color: 0xd0b494,
    map: textures.residentialFacade,
    emissive: 0xffb85c,
    emissiveMap: textures.residentialEmissive,
    emissiveIntensity: 0.72,
    roughness: 0.74,
    metalness: 0.04,
  });
  const matHotel = new THREE.MeshStandardMaterial({
    color: 0x90aecb,
    map: textures.hotelFacade,
    emissive: 0xffca7a,
    emissiveMap: textures.hotelEmissive,
    emissiveIntensity: 0.88,
    roughness: 0.16,
    metalness: 0.4,
    envMapIntensity: 1.1,
  });
  const matRoof = new THREE.MeshStandardMaterial({ color: 0x353b47, roughness: 0.76, metalness: 0.22 });
  const matTrim = new THREE.MeshStandardMaterial({ color: 0xc2b098, roughness: 0.56, metalness: 0.24 });
  const matSteelTrim = new THREE.MeshStandardMaterial({ color: 0x929ead, roughness: 0.36, metalness: 0.56 });
  const matCrownGlow = new THREE.MeshStandardMaterial({
    color: 0xffe4b3,
    emissive: 0xffbe68,
    emissiveIntensity: 1.0,
    roughness: 0.2,
  });
  const matStorefrontGlow = new THREE.MeshStandardMaterial({
    color: 0xffe0a6,
    emissive: 0xffb347,
    emissiveIntensity: 1.15,
    roughness: 0.3,
  });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  emissiveFacadeMaterials.push(matGlass, matSand, matRes, matHotel, matCrownGlow, matStorefrontGlow);

  // 9. Dense Ultra-Detailed Cairo Buildings: 3D Bulging Podiums, Balconies, Cornices, Facade Ribs, Awnings & Rooftop Clutter!
  const matPodium = new THREE.MeshStandardMaterial({ color: 0x8d7d6b, roughness: 0.82, metalness: 0.06 });
  const matAwning = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.awningStripeMap, roughness: 0.76 });
  const matBalcony = new THREE.MeshStandardMaterial({ color: 0xdfd0b8, roughness: 0.66, metalness: 0.16 });
  const matRail = new THREE.MeshStandardMaterial({ color: 0x1d222c, roughness: 0.38, metalness: 0.7 });
  const matTank = new THREE.MeshStandardMaterial({ color: 0x6b7888, roughness: 0.52, metalness: 0.42 });

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cylGeo = new THREE.CylinderGeometry(0.5, 0.52, 1, 20);
  const beaconGeo = new THREE.SphereGeometry(0.55, 6, 6);
  const dishGeo = new THREE.ConeGeometry(0.65, 0.35, 8);
  toDisposeGeo.push(boxGeo, cylGeo, beaconGeo, dishGeo);

  const matAlcove = new THREE.MeshStandardMaterial({ color: 0x101822, roughness: 0.28, metalness: 0.62 });
  const matAcUnit = new THREE.MeshStandardMaterial({ color: 0xbac0c8, roughness: 0.62, metalness: 0.35 });
  // Bulging Bay Windows + Visible 3D Furnished Apartments Inside!
  const matBayFrame = new THREE.MeshStandardMaterial({ color: 0x2f2a26, roughness: 0.38, metalness: 0.56 });
  const matBayGlass = new THREE.MeshStandardMaterial({
    color: 0xbce2ff,
    transparent: true,
    opacity: 0.16,
    roughness: 0.05,
    metalness: 0.7,
    envMapIntensity: 1.35,
    depthWrite: false,
  });
  const matAptWarm = new THREE.MeshStandardMaterial({
    color: 0xfff2d6,
    emissive: 0xffc168,
    emissiveIntensity: 0.92,
    roughness: 0.62,
  });
  const matAptCool = new THREE.MeshStandardMaterial({
    color: 0xe6f5ff,
    emissive: 0x99d6ff,
    emissiveIntensity: 0.78,
    roughness: 0.62,
  });
  const matAptFurn = new THREE.MeshStandardMaterial({ color: 0x3b2318, roughness: 0.76 });
  const matAptSofa = new THREE.MeshStandardMaterial({ color: 0x8a3d2b, roughness: 0.84 });
  const matAptCurtain = new THREE.MeshStandardMaterial({ color: 0x245266, roughness: 0.86 });
  const matAptLamp = new THREE.MeshBasicMaterial({ color: 0xfff2bd });
  apartmentGlowMaterials.push(matAptWarm, matAptCool);

  const podiumMatrices: THREE.Matrix4[] = [];
  const corniceMatrices: THREE.Matrix4[] = [];
  const pilasterMatrices: THREE.Matrix4[] = [];
  const balconyMatrices: THREE.Matrix4[] = [];
  const balconyRailMatrices: THREE.Matrix4[] = [];
  const curvedBalconyMatrices: THREE.Matrix4[] = [];
  const curvedRailMatrices: THREE.Matrix4[] = [];
  const balconyAlcoveMatrices: THREE.Matrix4[] = [];
  const balconyCorbelMatrices: THREE.Matrix4[] = [];
  const acUnitMatrices: THREE.Matrix4[] = [];
  const awningMatrices: THREE.Matrix4[] = [];
  const hvacMatrices: THREE.Matrix4[] = [];
  const tankMatrices: THREE.Matrix4[] = [];
  const dishMatrices: THREE.Matrix4[] = [];
  const storefrontMatrices: THREE.Matrix4[] = [];
  const bayFrameMatrices: THREE.Matrix4[] = [];
  const bayGlassMatrices: THREE.Matrix4[] = [];
  const aptWarmMatrices: THREE.Matrix4[] = [];
  const aptCoolMatrices: THREE.Matrix4[] = [];
  const aptFurnMatrices: THREE.Matrix4[] = [];
  const aptSofaMatrices: THREE.Matrix4[] = [];
  const aptCurtainMatrices: THREE.Matrix4[] = [];
  const aptLampMatrices: THREE.Matrix4[] = [];
  const tmpObj = new THREE.Object3D();

  for (const b of CAIRO_BUILDINGS) {
    const mat =
      b.style === 'glass_modern'
        ? matGlass
        : b.style === 'hotel_tower'
          ? matHotel
          : b.style === 'residential_warm'
            ? matRes
            : matSand;

    const mesh = new THREE.Mesh(b.curved ? cylGeo : boxGeo, mat);
    mesh.scale.set(b.width, b.height, b.depth);
    mesh.position.set(b.x, b.height * 0.5, b.z);
    mesh.rotation.y = b.rotation;
    mesh.receiveShadow = true;
    group.add(mesh);

    const cos = Math.cos(b.rotation);
    const sin = Math.sin(b.rotation);
    const toWorld = (lx: number, ly: number, lz: number): [number, number, number] => [
      b.x + lx * cos + lz * sin,
      ly,
      b.z - lx * sin + lz * cos,
    ];

    // Heavy stepped ground-floor architectural podium plinth on EVERY building
    tmpObj.position.set(b.x, 2.4, b.z);
    tmpObj.rotation.set(0, b.rotation, 0);
    tmpObj.scale.set(b.width + 1.65, 4.8, b.depth + 1.65);
    tmpObj.updateMatrix();
    podiumMatrices.push(tmpObj.matrix.clone());

    // Warm lit ground-floor storefront band + projecting striped Cairo awnings
    tmpObj.position.set(b.x, 3.1, b.z);
    tmpObj.rotation.set(0, b.rotation, 0);
    tmpObj.scale.set(b.width + 1.85, 0.76, b.depth + 1.85);
    tmpObj.updateMatrix();
    storefrontMatrices.push(tmpObj.matrix.clone());

    if (!b.curved && b.width > 8) {
      for (const side of [-1, 1]) {
        const [ax, ay, az] = toWorld(0, 4.45, side * (b.depth * 0.5 + 1.25));
        tmpObj.position.set(ax, ay, az);
        tmpObj.rotation.set(side * 0.28, b.rotation, 0);
        tmpObj.scale.set(b.width * 0.86, 0.22, 1.55);
        tmpObj.updateMatrix();
        awningMatrices.push(tmpObj.matrix.clone());
      }
    }

    // Dense floor-by-floor bulging 3D cornice slab ledges wrapping EVERY building
    const slabStep = b.style === 'residential_warm' || b.style === 'sandstone_classic' ? 5.8 : 8.2;
    const ledgeCount = Math.max(2, Math.min(9, Math.floor(b.height / slabStep)));
    for (let l = 1; l <= ledgeCount; l++) {
      const ly = (l / (ledgeCount + 0.35)) * b.height;
      tmpObj.position.set(b.x, ly, b.z);
      tmpObj.rotation.set(0, b.rotation, 0);
      tmpObj.scale.set(b.width + 1.4, 0.82, b.depth + 1.4);
      tmpObj.updateMatrix();
      corniceMatrices.push(tmpObj.matrix.clone());
    }
    // Deep roof parapet rim cornice
    tmpObj.position.set(b.x, b.height - 0.55, b.z);
    tmpObj.rotation.set(0, b.rotation, 0);
    tmpObj.scale.set(b.width + 1.75, 1.5, b.depth + 1.75);
    tmpObj.updateMatrix();
    corniceMatrices.push(tmpObj.matrix.clone());

    // Vertical structural facade ribs / stone mullions spanning FULL facade width
    if (!b.curved) {
      const cols = Math.max(2, Math.min(5, Math.round(b.width / 6.5)));
      for (let c = 0; c <= cols; c++) {
        const lx = -b.width * 0.5 + (c / cols) * b.width;
        for (const sz of [-0.5, 0.5]) {
          const [px, py, pz] = toWorld(lx, b.height * 0.5, sz * (b.depth + 0.72));
          tmpObj.position.set(px, py, pz);
          tmpObj.rotation.set(0, b.rotation, 0);
          tmpObj.scale.set(0.88, b.height + 0.7, 0.92);
          tmpObj.updateMatrix();
          pilasterMatrices.push(tmpObj.matrix.clone());
        }
      }
      const sideCols = Math.max(1, Math.min(3, Math.round(b.depth / 8)));
      for (let c = 1; c < sideCols; c++) {
        const lz = -b.depth * 0.5 + (c / sideCols) * b.depth;
        for (const sx of [-0.5, 0.5]) {
          const [px, py, pz] = toWorld(sx * (b.width + 0.72), b.height * 0.5, lz);
          tmpObj.position.set(px, py, pz);
          tmpObj.rotation.set(0, b.rotation, 0);
          tmpObj.scale.set(0.92, b.height + 0.7, 0.88);
          tmpObj.updateMatrix();
          pilasterMatrices.push(tmpObj.matrix.clone());
        }
      }

      // Prominent 3D Bulging Bay Windows with Visible Furnished Apartments Inside (deep 1.55m protrusion!)
      const pushBulgingAptBay = (
        faceAxis: 'z' | 'x',
        side: -1 | 1,
        alongPos: number,
        bayY: number,
        bayW: number,
        warm: boolean,
        floorSeed: number,
      ) => {
        const bulge = 1.55;
        const bayH = 3.35;
        const wallFace = side * (faceAxis === 'z' ? b.depth * 0.5 : b.width * 0.5);
        const placeBayPart = (offAlong: number, offY: number, offOut: number, sw: number, sh: number, sd: number, target: THREE.Matrix4[]) => {
          const lx = faceAxis === 'z' ? alongPos + offAlong : wallFace + side * offOut;
          const lz = faceAxis === 'z' ? wallFace + side * offOut : alongPos + offAlong;
          const [wx, wy, wz] = toWorld(lx, bayY + offY, lz);
          tmpObj.position.set(wx, wy, wz);
          tmpObj.rotation.set(0, b.rotation, 0);
          tmpObj.scale.set(faceAxis === 'z' ? sw : sd, sh, faceAxis === 'z' ? sd : sw);
          tmpObj.updateMatrix();
          target.push(tmpObj.matrix.clone());
        };

        // Top lintel + bottom heavy sill + left/right cheeks forming a bold protruding 3D bay casing
        placeBayPart(0, bayH * 0.5 + 0.14, bulge * 0.5, bayW + 0.34, 0.28, bulge + 0.18, bayFrameMatrices);
        placeBayPart(0, -bayH * 0.5 - 0.14, bulge * 0.54, bayW + 0.42, 0.3, bulge + 0.24, bayFrameMatrices);
        placeBayPart(-bayW * 0.5, 0, bulge * 0.5, 0.22, bayH, bulge + 0.12, bayFrameMatrices);
        placeBayPart(bayW * 0.5, 0, bulge * 0.5, 0.22, bayH, bulge + 0.12, bayFrameMatrices);
        // Slim center mullion framing two panoramic bay panes
        placeBayPart(0, 0, bulge - 0.04, 0.1, bayH, 0.1, bayFrameMatrices);

        // Glowing illuminated apartment interior back wall inside the bay
        placeBayPart(0, 0, 0.12, bayW - 0.22, bayH - 0.18, 0.14, warm ? aptWarmMatrices : aptCoolMatrices);

        // 3D Furnished Apartment Room INSIDE the bay: terracotta sofa, wooden coffee table/cabinet, fabric curtains & warm ceiling lamp!
        const dirSign = floorSeed % 2 === 0 ? 1 : -1;
        placeBayPart(-dirSign * bayW * 0.18, -bayH * 0.26, 0.62, bayW * 0.38, 0.88, 0.64, aptSofaMatrices);
        placeBayPart(dirSign * bayW * 0.2, -bayH * 0.32, 0.72, bayW * 0.26, 0.58, 0.48, aptFurnMatrices);
        placeBayPart(-bayW * 0.38, 0, 0.88, bayW * 0.14, bayH - 0.24, 0.2, aptCurtainMatrices);
        placeBayPart(bayW * 0.38, 0, 0.88, bayW * 0.14, bayH - 0.24, 0.2, aptCurtainMatrices);
        placeBayPart(dirSign * bayW * 0.14, bayH * 0.28, 0.74, 0.48, 0.32, 0.42, aptLampMatrices);

        // Crystal-clear reflective bulging glass front pane
        placeBayPart(0, 0, bulge - 0.02, bayW - 0.18, bayH - 0.12, 0.05, bayGlassMatrices);
      };

      // Stagger vertical floor tiers cleanly: Bulging Apartment Bays on 7..76m, Cantilevered Balconies offset between bay floors!
      const tierStep = 9.2;
      const tierCount = Math.min(8, Math.max(2, Math.floor((b.height - 7) / tierStep)));
      const zCols = Math.max(2, Math.min(3, Math.floor(b.width / 6.4)));
      const xCols = Math.max(2, Math.min(3, Math.floor(b.depth / 6.4)));
      const bDepth = b.style === 'glass_modern' ? 2.1 : 2.3;

      for (let t = 0; t < tierCount; t++) {
        const bayY = 7.6 + t * tierStep;
        if (bayY + 2.2 > b.height) break;
        const balcY = bayY + 4.6;
        const drawBalc = balcY + 2.6 < b.height;

        // Place Bulging Furnished Apartment Bay Windows on alternating bays, and Cantilevered Balconies on staggered height/columns!
        for (let c = 0; c < zCols; c++) {
          const lx = ((c + 0.5) / zCols - 0.5) * (b.width * 0.78);
          const bayW = Math.min(4.6, (b.width * 0.66) / zCols);
          const warm = (t + c + Math.round(b.x)) % 3 !== 0;
          if ((t + c) % 2 === 0 || t < 3) {
            pushBulgingAptBay('z', 1, lx, bayY, bayW, warm, t + c);
            pushBulgingAptBay('z', -1, lx, bayY, bayW, !warm || t % 2 === 0, t + c + 1);
          }

          if (drawBalc) {
            const bw = Math.min(4.8, (b.width * 0.66) / zCols);
            for (const side of [-1, 1]) {
              const outBase = side * (b.depth * 0.5);
              const [bx, bwy, bz] = toWorld(lx, balcY, outBase + side * (bDepth * 0.5));
              tmpObj.position.set(bx, bwy, bz);
              tmpObj.rotation.set(0, b.rotation, 0);
              tmpObj.scale.set(bw, 0.46, bDepth);
              tmpObj.updateMatrix();
              balconyMatrices.push(tmpObj.matrix.clone());

              const [ax, ay, az] = toWorld(lx, balcY + 1.3, outBase + side * 0.14);
              tmpObj.position.set(ax, ay, az);
              tmpObj.scale.set(bw * 0.78, 2.22, 0.28);
              tmpObj.updateMatrix();
              balconyAlcoveMatrices.push(tmpObj.matrix.clone());

              const [rx, ry, rz] = toWorld(lx, balcY + 0.8, outBase + side * (bDepth - 0.12));
              tmpObj.position.set(rx, ry, rz);
              tmpObj.scale.set(bw, 1.04, 0.18);
              tmpObj.updateMatrix();
              balconyRailMatrices.push(tmpObj.matrix.clone());

              for (const endS of [-1, 1]) {
                const [sx, sy, sz] = toWorld(lx + endS * (bw * 0.5 - 0.09), balcY + 0.8, outBase + side * (bDepth * 0.5));
                tmpObj.position.set(sx, sy, sz);
                tmpObj.scale.set(0.18, 1.04, bDepth);
                tmpObj.updateMatrix();
                balconyRailMatrices.push(tmpObj.matrix.clone());

                const [cx, cy, cz] = toWorld(lx + endS * (bw * 0.36), balcY - 0.5, outBase + side * (bDepth * 0.34));
                tmpObj.position.set(cx, cy, cz);
                tmpObj.scale.set(0.34, 0.8, bDepth * 0.65);
                tmpObj.updateMatrix();
                balconyCorbelMatrices.push(tmpObj.matrix.clone());
              }
            }
          }
        }

        for (let c = 0; c < xCols; c++) {
          const lz = ((c + 0.5) / xCols - 0.5) * (b.depth * 0.78);
          const bayW = Math.min(4.6, (b.depth * 0.66) / xCols);
          const warm = (t + c + Math.round(b.z)) % 3 !== 0;
          if ((t + c) % 2 === 0 || t < 3) {
            pushBulgingAptBay('x', 1, lz, bayY, bayW, warm, t + c);
            pushBulgingAptBay('x', -1, lz, bayY, bayW, true, t + c + 1);
          }

          if (drawBalc) {
            const bw = Math.min(4.8, (b.depth * 0.66) / xCols);
            for (const side of [-1, 1]) {
              const outBase = side * (b.width * 0.5);
              const [bx, bwy, bz] = toWorld(outBase + side * (bDepth * 0.5), balcY, lz);
              tmpObj.position.set(bx, bwy, bz);
              tmpObj.rotation.set(0, b.rotation, 0);
              tmpObj.scale.set(bDepth, 0.46, bw);
              tmpObj.updateMatrix();
              balconyMatrices.push(tmpObj.matrix.clone());

              const [ax, ay, az] = toWorld(outBase + side * 0.14, balcY + 1.3, lz);
              tmpObj.position.set(ax, ay, az);
              tmpObj.scale.set(0.28, 2.22, bw * 0.78);
              tmpObj.updateMatrix();
              balconyAlcoveMatrices.push(tmpObj.matrix.clone());

              const [rx, ry, rz] = toWorld(outBase + side * (bDepth - 0.12), balcY + 0.8, lz);
              tmpObj.position.set(rx, ry, rz);
              tmpObj.scale.set(0.18, 1.04, bw);
              tmpObj.updateMatrix();
              balconyRailMatrices.push(tmpObj.matrix.clone());

              for (const endS of [-1, 1]) {
                const [sx, sy, sz] = toWorld(outBase + side * (bDepth * 0.5), balcY + 0.8, lz + endS * (bw * 0.5 - 0.09));
                tmpObj.position.set(sx, sy, sz);
                tmpObj.scale.set(bDepth, 1.04, 0.18);
                tmpObj.updateMatrix();
                balconyRailMatrices.push(tmpObj.matrix.clone());

                const [cx, cy, cz] = toWorld(outBase + side * (bDepth * 0.34), balcY - 0.5, lz + endS * (bw * 0.36));
                tmpObj.position.set(cx, cy, cz);
                tmpObj.scale.set(bDepth * 0.65, 0.8, 0.34);
                tmpObj.updateMatrix();
                balconyCorbelMatrices.push(tmpObj.matrix.clone());
              }
            }
          }
        }
      }
    } else {
      // Radial vertical structural fins + projecting curved balcony rings wrapping cylindrical towers
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        tmpObj.position.set(b.x + Math.cos(a) * b.width * 0.5, b.height * 0.5, b.z + Math.sin(a) * b.depth * 0.5);
        tmpObj.rotation.set(0, -a, 0);
        tmpObj.scale.set(0.85, b.height + 0.8, 0.85);
        tmpObj.updateMatrix();
        pilasterMatrices.push(tmpObj.matrix.clone());
      }
      const ringCount = Math.min(7, Math.max(3, Math.floor(b.height / 16)));
      for (let r = 1; r <= ringCount; r++) {
        const ry = (r / (ringCount + 0.6)) * b.height;
        tmpObj.position.set(b.x, ry, b.z);
        tmpObj.rotation.set(0, 0, 0);
        tmpObj.scale.set(b.width * 1.14, 0.56, b.depth * 1.14);
        tmpObj.updateMatrix();
        curvedBalconyMatrices.push(tmpObj.matrix.clone());
        tmpObj.position.set(b.x, ry + 0.56, b.z);
        tmpObj.scale.set(b.width * 1.16, 0.72, b.depth * 1.16);
        tmpObj.updateMatrix();
        curvedRailMatrices.push(tmpObj.matrix.clone());
      }
    }

    // Rich Cairo rooftop silhouette on EVERY building: setback core + AC chillers + water tank + satellite dish!
    if (b.setback) {
      const cap = new THREE.Mesh(b.curved ? cylGeo : boxGeo, matRoof);
      cap.scale.set(b.width * 0.68, 4.8, b.depth * 0.68);
      cap.position.set(b.x, b.height + 2.4, b.z);
      cap.rotation.y = b.rotation;
      group.add(cap);

      if (b.height > 54) {
        const glowBand = new THREE.Mesh(b.curved ? cylGeo : boxGeo, matCrownGlow);
        glowBand.scale.set(b.width * 0.74, 0.95, b.depth * 0.74);
        glowBand.position.set(b.x, b.height + 5.0, b.z);
        glowBand.rotation.y = b.rotation;
        group.add(glowBand);
      }
    } else {
      const [hx, hy, hz] = toWorld(b.width * 0.16, b.height + 1.2, -b.depth * 0.12);
      tmpObj.position.set(hx, hy, hz);
      tmpObj.rotation.set(0, b.rotation, 0);
      tmpObj.scale.set(Math.min(4.6, b.width * 0.34), 2.4, Math.min(3.8, b.depth * 0.32));
      tmpObj.updateMatrix();
      hvacMatrices.push(tmpObj.matrix.clone());

      // Classic rooftop cylindrical water tank
      const [tx, ty, tz] = toWorld(-b.width * 0.22, b.height + 1.35, b.depth * 0.16);
      tmpObj.position.set(tx, ty, tz);
      tmpObj.rotation.set(0, 0, 0);
      tmpObj.scale.set(2.1, 2.5, 2.1);
      tmpObj.updateMatrix();
      tankMatrices.push(tmpObj.matrix.clone());

      // Rooftop satellite dish
      const [dx, dy, dz] = toWorld(b.width * 0.24, b.height + 0.9, b.depth * 0.22);
      tmpObj.position.set(dx, dy, dz);
      tmpObj.rotation.set(0.65, b.rotation + 0.7, 0);
      tmpObj.scale.setScalar(1.2);
      tmpObj.updateMatrix();
      dishMatrices.push(tmpObj.matrix.clone());
    }

    if (b.height > 74) {
      const bc = new THREE.Mesh(beaconGeo, beaconMat);
      bc.position.set(b.x, b.height + 5.9, b.z);
      group.add(bc);
      beacons.push(bc);
    }
  }

  const pushInst = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[]) => {
    if (list.length === 0) return;
    const inst = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.computeBoundingSphere();
    group.add(inst);
  };
  pushInst(boxGeo, matPodium, podiumMatrices);
  pushInst(boxGeo, matTrim, corniceMatrices);
  pushInst(boxGeo, matSteelTrim, pilasterMatrices);
  pushInst(boxGeo, matBalcony, balconyMatrices);
  pushInst(boxGeo, matRail, balconyRailMatrices);
  pushInst(cylGeo, matBalcony, curvedBalconyMatrices);
  pushInst(cylGeo, matRail, curvedRailMatrices);
  pushInst(boxGeo, matAlcove, balconyAlcoveMatrices);
  pushInst(boxGeo, matPodium, balconyCorbelMatrices);
  pushInst(boxGeo, matAcUnit, acUnitMatrices);
  pushInst(boxGeo, matAwning, awningMatrices);
  pushInst(boxGeo, matRoof, hvacMatrices);
  pushInst(cylGeo, matTank, tankMatrices);
  pushInst(dishGeo, matSteelTrim, dishMatrices);
  pushInst(boxGeo, matStorefrontGlow, storefrontMatrices);
  pushInst(boxGeo, matAptWarm, aptWarmMatrices);
  pushInst(boxGeo, matAptCool, aptCoolMatrices);
  pushInst(boxGeo, matAptFurn, aptFurnMatrices);
  pushInst(boxGeo, matAptSofa, aptSofaMatrices);
  pushInst(boxGeo, matAptCurtain, aptCurtainMatrices);
  pushInst(boxGeo, matAptLamp, aptLampMatrices);
  pushInst(boxGeo, matBayFrame, bayFrameMatrices);
  pushInst(boxGeo, matBayGlass, bayGlassMatrices);
  toDisposeMat.push(matBayFrame, matBayGlass, matAptWarm, matAptCool, matAptFurn, matAptSofa, matAptCurtain, matAptLamp);

  // 10. Seamless End-of-Map Cure: Outer Ring Highway Barrier, 360+ Distant Cairo Towers, Mokattam Cliffs & Pyramids!
  const barrierMat = new THREE.MeshStandardMaterial({ color: 0x676b73, roughness: 0.78, metalness: 0.22 });
  const barrierCapMat = new THREE.MeshBasicMaterial({ color: 0xffc668 });
  const bBound = 524;
  // Continuous perimeter retaining wall wrapping North, South, East, West edges (open over Nile channel)
  for (const bz of [-bBound, bBound]) {
    const eastSeg = new THREE.Mesh(new THREE.BoxGeometry(bBound + 10, 2.2, 1.8), barrierMat);
    eastSeg.position.set((bBound + 25) * 0.5, 1.1, bz);
    const westSeg = new THREE.Mesh(new THREE.BoxGeometry(bBound - 230, 2.2, 1.8), barrierMat);
    westSeg.position.set((-bBound - 255) * 0.5, 1.1, bz);
    const capE = new THREE.Mesh(new THREE.BoxGeometry(bBound + 10, 0.22, 0.3), barrierCapMat);
    capE.position.set((bBound + 25) * 0.5, 2.32, bz);
    group.add(eastSeg, westSeg, capE);
  }
  for (const bx of [-bBound, bBound]) {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.2, bBound * 2), barrierMat);
    sideWall.position.set(bx, 1.1, 0);
    const capS = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, bBound * 2), barrierCapMat);
    capS.position.set(bx, 2.32, 0);
    group.add(sideWall, capS);
  }

  // 360+ Instanced Distant Metropolis Skyline Towers ringing the entire horizon so no road leads to emptiness!
  const distTowerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.glassFacadeWarm,
    emissive: 0xffc66a,
    emissiveMap: textures.glassFacadeEmissive,
    emissiveIntensity: 0.72,
    roughness: 0.48,
    metalness: 0.32,
  });
  emissiveFacadeMaterials.push(distTowerMat);
  const distMatrices: THREE.Matrix4[] = [];
  const distColors: THREE.Color[] = [];
  const dcPalette = [0x6e7885, 0x8f7e68, 0x566475, 0x9b8870, 0x3b495c, 0x7a6c5a];
  let seed = 42429;
  const drng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 420; i++) {
    const ang = (i / 420) * Math.PI * 2 + (drng() - 0.5) * 0.08;
    const ring = 560 + Math.pow(drng(), 0.78) * 520;
    const tx = Math.cos(ang) * ring;
    const tz = Math.sin(ang) * ring;
    // Keep the Nile channel open to the horizon!
    if (tx > getNileWestBankX(tz) - 24 && tx < getNileEastBankX(tz) + 24) continue;
    const w = 18 + drng() * 28;
    const d = 18 + drng() * 28;
    const isSupertall = drng() > 0.84;
    const h = isSupertall ? 82 + drng() * 98 : 22 + drng() * 58;
    tmpObj.position.set(tx, h * 0.5 - 1, tz);
    tmpObj.rotation.set(0, drng() * Math.PI, 0);
    tmpObj.scale.set(w, h, d);
    tmpObj.updateMatrix();
    distMatrices.push(tmpObj.matrix.clone());
    distColors.push(new THREE.Color(dcPalette[i % dcPalette.length]));
  }
  const distInst = new THREE.InstancedMesh(boxGeo, distTowerMat, distMatrices.length);
  distMatrices.forEach((m, i) => {
    distInst.setMatrixAt(i, m);
    distInst.setColorAt(i, distColors[i]);
  });
  distInst.computeBoundingSphere();
  if (distInst.instanceColor) distInst.instanceColor.needsUpdate = true;
  group.add(distInst);

  // Mokattam Plateau Limestone Cliffs framing the far Eastern horizon behind Downtown Cairo
  const cliffMat = new THREE.MeshStandardMaterial({ color: 0xc2a478, roughness: 0.92, flatShading: true });
  for (let i = 0; i < 16; i++) {
    const cz = -920 + i * 125;
    const cx = 960 + Math.sin(i * 1.4) * 90;
    const cw = 160 + (i % 3) * 55;
    const ch = 68 + (i % 4) * 26;
    const cliff = new THREE.Mesh(new THREE.DodecahedronGeometry(cw * 0.65, 0), cliffMat);
    cliff.scale.set(1.25, ch / (cw * 0.65), 1.8);
    cliff.position.set(cx, ch * 0.25, cz);
    cliff.rotation.y = i * 0.7;
    group.add(cliff);
  }

  // Giza Pyramids (far West) & New Capital Iconic Tower (far East)
  const pyramidMat = new THREE.MeshStandardMaterial({ color: 0xc6a26f, roughness: 0.9, fog: true });
  const pyramidSpecs: Array<[number, number, number, number]> = [
    [-860, -130, 108, 114],
    [-910, 35, 92, 98],
    [-925, 165, 58, 62],
  ];
  for (const [px, pz, rad, ph] of pyramidSpecs) {
    const pyr = new THREE.Mesh(new THREE.ConeGeometry(rad, ph, 4), pyramidMat);
    pyr.rotation.y = Math.PI / 4;
    pyr.position.set(px, ph * 0.5 - 2, pz);
    group.add(pyr);
  }

  const iconic = new THREE.Mesh(
    new THREE.CylinderGeometry(13, 25, 290, 8),
    new THREE.MeshStandardMaterial({
      color: 0x243447,
      emissive: 0x60a5fa,
      emissiveIntensity: 0.4,
      roughness: 0.22,
      metalness: 0.65,
    }),
  );
  iconic.position.set(740, 144, -140);
  group.add(iconic);

  // 11. Animated Nile Cruise Boats & White-Sailed Feluccas (11 river vessels!)
  const boatConfigs: Array<[number, boolean, number, 1 | -1, number, number]> = [
    [-16, true, 7.5, -1, -360, 360],
    [-34, false, 4.2, 1, -340, 340],
    [-22, false, 3.8, -1, -320, 300],
    [-28, true, 6.4, 1, -360, 360],
    [-12, false, 3.5, 1, -320, 320],
    [-204, true, 6.8, 1, -360, 360],
    [-196, false, 3.6, -1, -300, 320],
    [-212, false, 4.1, 1, -320, 320],
    [-188, true, 6.2, -1, -340, 340],
    [-25, false, 3.2, -1, -280, 280],
    [-200, false, 3.9, 1, -300, 300],
  ];
  for (const [lx, isCruise, spd, dir, minZ, maxZ] of boatConfigs) {
    const boatMesh = buildNileBoat(isCruise);
    const startZ = minZ + ((maxZ - minZ) * (boats.length * 0.19 + 0.08)) % (maxZ - minZ);
    boatMesh.position.set(lx, WATER_LEVEL + 0.05, startZ);
    boatMesh.rotation.y = dir === 1 ? 0 : Math.PI;
    group.add(boatMesh);
    boats.push({ mesh: boatMesh, laneX: lx, speed: spd, direction: dir, minZ, maxZ, bobPhase: boats.length * 1.4 });
  }

  // 12. Wheeling Cairo Sky Birds / Nile Egrets circling above Tahrir, Corniche & Qasr El Nil
  const birdMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.72, side: THREE.DoubleSide });
  const birdBodyGeo = new THREE.ConeGeometry(0.14, 0.72, 5);
  birdBodyGeo.rotateX(Math.PI / 2);
  const wingGeo = new THREE.BoxGeometry(0.75, 0.05, 0.28);
  toDisposeGeo.push(birdBodyGeo, wingGeo);
  toDisposeMat.push(birdMat);
  const flockCenters: Array<[number, number, number]> = [
    [-10, 18, 42],
    [122, 12, 48],
    [40, -110, 56],
    [-108, 68, 64],
  ];
  for (let i = 0; i < 32; i++) {
    const fc = flockCenters[i % flockCenters.length];
    const bGroup = new THREE.Group();
    const body = new THREE.Mesh(birdBodyGeo, birdMat);
    const leftWing = new THREE.Mesh(wingGeo, birdMat);
    leftWing.position.set(-0.38, 0, 0);
    const rightWing = new THREE.Mesh(wingGeo, birdMat);
    rightWing.position.set(0.38, 0, 0);
    bGroup.add(body, leftWing, rightWing);
    group.add(bGroup);
    birds.push({
      root: bGroup,
      leftWing,
      rightWing,
      centerX: fc[0],
      centerZ: fc[1],
      radius: 26 + (i % 7) * 9,
      altitude: fc[2] + (i % 5) * 6,
      speed: 0.22 + (i % 4) * 0.05,
      phase: i * 0.85,
    });
  }

  return {
    group,
    waterMesh,
    waterMaterial,
    emissiveFacadeMaterials,
    apartmentGlowMaterials,
    lampBulbMaterial,
    lampHaloMaterial,
    trafficSignalGroups,
    boats,
    birds,
    beacons,
    dispose: () => {
      for (const g of toDisposeGeo) g.dispose();
      for (const m of toDisposeMat) m.dispose();
    },
  };
}
