import * as THREE from 'three';
import type { CairoTexturePack } from '../textures';
import type { VehicleConfig } from '../physics';

export interface VehicleCustomization {
  paintColor?: number;
  rimStyle?: 'chrome' | 'black' | 'gold';
  spoiler?: boolean;
  stance?: 'low' | 'stock' | 'lifted';
  underglowColor?: number | null;
}

export interface BuiltVehicle {
  root: THREE.Group;
  bodyTilt: THREE.Group;
  frontWheelPivots: THREE.Group[];
  wheelPivots: THREE.Group[];
  wheelBaseY: number[];
  wheelMeshes: THREE.Object3D[];
  steeringWheel: THREE.Object3D | null;
  brakeLights: THREE.Mesh[];
  headlightGlow: THREE.Mesh | null;
  dispose?: () => void;
}

export type TrafficArchetype = 'taxi' | 'microbus' | 'sedan' | 'suv' | 'bus' | 'coupe';

// Shared ultra-smooth high-detail wheel geometries (rotated so cylinder axis aligns with X for rolling around rotation.x)
const _sharedTireTreadGeo = new THREE.CylinderGeometry(0.365, 0.365, 0.25, 36, 1, true);
_sharedTireTreadGeo.rotateZ(Math.PI / 2);
const _sharedTireSidewallGeo = new THREE.TorusGeometry(0.305, 0.068, 16, 36);
_sharedTireSidewallGeo.rotateY(Math.PI / 2);
const _sharedWheelWellGeo = new THREE.CylinderGeometry(0.415, 0.415, 0.34, 24, 1, true, 0, Math.PI);
_sharedWheelWellGeo.rotateZ(Math.PI / 2);

const _sharedRimBarrelGeo = new THREE.CylinderGeometry(0.248, 0.248, 0.265, 28, 1, true);
_sharedRimBarrelGeo.rotateZ(Math.PI / 2);
const _sharedRimLipGeo = new THREE.TorusGeometry(0.242, 0.018, 12, 32);
_sharedRimLipGeo.rotateY(Math.PI / 2);
const _sharedRotorGeo = new THREE.CylinderGeometry(0.195, 0.195, 0.045, 24);
_sharedRotorGeo.rotateZ(Math.PI / 2);
const _sharedHubCapGeo = new THREE.CylinderGeometry(0.056, 0.056, 0.065, 18);
_sharedHubCapGeo.rotateZ(Math.PI / 2);
const _sharedLugGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.05, 8);
_sharedLugGeo.rotateZ(Math.PI / 2);
const _sharedCaliperGeo = new THREE.BoxGeometry(0.11, 0.2, 0.13);
const _sharedArchGeo = new THREE.TorusGeometry(0.425, 0.054, 12, 30, Math.PI);
_sharedArchGeo.rotateY(Math.PI / 2);

const _rimMat = new THREE.MeshStandardMaterial({ color: 0x1e222a, roughness: 0.14, metalness: 0.92, envMapIntensity: 1.55 });
const _silverRimMat = new THREE.MeshStandardMaterial({ color: 0xe6ecf5, roughness: 0.08, metalness: 0.97, envMapIntensity: 1.85 });
const _goldRimMat = new THREE.MeshStandardMaterial({ color: 0xf4b942, roughness: 0.12, metalness: 0.94, envMapIntensity: 1.75 });
const _rotorMat = new THREE.MeshStandardMaterial({ color: 0x8a93a2, roughness: 0.25, metalness: 0.92, envMapIntensity: 1.35 });
const _caliperRedMat = new THREE.MeshStandardMaterial({ color: 0xff2222, roughness: 0.18, metalness: 0.45 });
const _caliperGoldMat = new THREE.MeshStandardMaterial({ color: 0xf5a623, roughness: 0.2, metalness: 0.58 });
const _sidewallMat = new THREE.MeshStandardMaterial({ color: 0x1a1c22, roughness: 0.72, metalness: 0.06 });
const _wellMat = new THREE.MeshStandardMaterial({ color: 0x0a0b0e, roughness: 0.92, side: THREE.DoubleSide });
const _trimDarkMat = new THREE.MeshPhysicalMaterial({ color: 0x161920, roughness: 0.18, metalness: 0.55, clearcoat: 0.85, clearcoatRoughness: 0.06, envMapIntensity: 1.3 });
const _chromeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.08, metalness: 0.98, envMapIntensity: 1.85 });
const _strutSpringMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.3, metalness: 0.4 });
const _glassMat = new THREE.MeshPhysicalMaterial({
  color: 0x060b14,
  roughness: 0.04,
  metalness: 0.2,
  transparent: true,
  opacity: 0.88,
  clearcoat: 1.0,
  clearcoatRoughness: 0.03,
  envMapIntensity: 1.05,
});
const _smokedLensMat = new THREE.MeshStandardMaterial({ color: 0x11131a, roughness: 0.14, metalness: 0.5 });
const _headlightMat = new THREE.MeshBasicMaterial({ color: 0xfff8e6 });
const _drlMat = new THREE.MeshBasicMaterial({ color: 0xdcf0ff });
const _amberMat = new THREE.MeshBasicMaterial({ color: 0xffa62b });
const _taillightMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
const _interiorMat = new THREE.MeshStandardMaterial({ color: 0x191a20, roughness: 0.86, metalness: 0.02 });
const _exhaustHoleMat = new THREE.MeshBasicMaterial({ color: 0x060608 });

// Cache one tire tread material per texture pack to avoid leaking duplicate materials
const _treadMatCache = new WeakMap<CairoTexturePack, THREE.MeshStandardMaterial>();
function getTireTreadMat(textures: CairoTexturePack): THREE.MeshStandardMaterial {
  let mat = _treadMatCache.get(textures);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.tireTreadMap,
      bumpMap: textures.tireTreadBump,
      bumpScale: 0.045,
      roughness: 0.82,
      metalness: 0.04,
    });
    _treadMatCache.set(textures, mat);
  }
  return mat;
}

/**
 * Builds a realistic rolling tire + curved sidewalls + 5-split-spoke machined alloy rim +
 * center lock cap + chrome lug nuts + ventilated brake rotor + fixed painted Brembo caliper.
 */
function makeWheelAssembly(
  textures: CairoTexturePack,
  rimStyle: 'chrome' | 'black' | 'gold',
  isRightSide: boolean,
  radiusScale = 1,
  withCaliper = true,
  isSportCaliper = true,
): { pivot: THREE.Group; spinGroup: THREE.Group } {
  const pivot = new THREE.Group();
  const spinGroup = new THREE.Group();
  spinGroup.scale.setScalar(radiusScale);
  const faceSign = isRightSide ? 1 : -1;

  // Grooved rubber tread band (visibly spins when driving!)
  const tread = new THREE.Mesh(_sharedTireTreadGeo, getTireTreadMat(textures));
  tread.castShadow = true;
  spinGroup.add(tread);

  // Curved radial tire shoulder sidewalls (front & back)
  for (const side of [-1, 1]) {
    const sw = new THREE.Mesh(_sharedTireSidewallGeo, _sidewallMat);
    sw.position.x = side * 0.095;
    spinGroup.add(sw);
  }

  const rimMat = rimStyle === 'gold' ? _goldRimMat : rimStyle === 'black' ? _rimMat : _silverRimMat;
  const barrel = new THREE.Mesh(_sharedRimBarrelGeo, rimStyle === 'black' ? _rimMat : _silverRimMat);
  spinGroup.add(barrel);
  const lip = new THREE.Mesh(_sharedRimLipGeo, rimStyle === 'gold' ? _goldRimMat : _silverRimMat);
  lip.position.x = faceSign * 0.125;
  spinGroup.add(lip);

  // Subtle white sidewall speed stripe mark so rotational motion reads crystal clear!
  const markGeo = new THREE.BoxGeometry(0.015, 0.035, 0.09);
  const mark = new THREE.Mesh(markGeo, _drlMat);
  mark.position.set(faceSign * 0.145, 0.305, 0);
  spinGroup.add(mark);

  // Distinct 5 split-spoke Y-alloy pattern (rotates vividly!)
  const armGeo = new THREE.BoxGeometry(0.042, 0.21, 0.032);
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    for (const splay of [-0.14, 0.14]) {
      const arm = new THREE.Mesh(armGeo, rimMat);
      const a2 = angle + splay;
      arm.position.set(faceSign * 0.105, Math.cos(a2) * 0.135, Math.sin(a2) * 0.135);
      arm.rotation.x = -(angle + splay * 1.45);
      spinGroup.add(arm);
    }
  }

  // Machined center cap + 5 chrome lug nuts
  const hub = new THREE.Mesh(_sharedHubCapGeo, rimStyle === 'gold' ? _goldRimMat : _chromeMat);
  hub.position.x = faceSign * 0.11;
  spinGroup.add(hub);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const lug = new THREE.Mesh(_sharedLugGeo, _chromeMat);
    lug.position.set(faceSign * 0.115, Math.cos(a) * 0.072, Math.sin(a) * 0.072);
    spinGroup.add(lug);
  }

  // Drilled ventilated brake rotor spinning with wheel
  const rotor = new THREE.Mesh(_sharedRotorGeo, _rotorMat);
  rotor.position.x = faceSign * 0.025;
  spinGroup.add(rotor);

  // Fixed brake caliper + visible coilover strut arm attached to steering pivot
  if (withCaliper) {
    const cal = new THREE.Mesh(_sharedCaliperGeo, isSportCaliper ? _caliperRedMat : _caliperGoldMat);
    cal.position.set(faceSign * 0.03, 0.045, -0.17);
    cal.scale.setScalar(radiusScale);
    pivot.add(cal);

    // Performance coilover shock absorber rising into wheel well
    const strut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.34 * radiusScale, 8),
      _strutSpringMat,
    );
    strut.position.set(-faceSign * 0.12, 0.22 * radiusScale, 0);
    strut.rotation.z = faceSign * 0.18;
    pivot.add(strut);
  }

  pivot.add(spinGroup);
  return { pivot, spinGroup };
}

function addContactShadow(parent: THREE.Group, textures: CairoTexturePack, w: number, l: number): void {
  const geo = new THREE.PlaneGeometry(w * 1.48, l * 1.24);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.64,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(geo, mat);
  shadow.position.y = 0.045;
  parent.add(shadow);
}

function addGroundHeadlightGlow(parent: THREE.Group, zOffset: number, w = 8.4, l = 17.5): THREE.Mesh {
  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 256;
  beamCanvas.height = 256;
  const bctx = beamCanvas.getContext('2d')!;
  const g = bctx.createRadialGradient(128, 22, 8, 128, 124, 148);
  g.addColorStop(0, 'rgba(255, 248, 222, 0.78)');
  g.addColorStop(0.45, 'rgba(255, 236, 185, 0.28)');
  g.addColorStop(1, 'rgba(255, 232, 175, 0.0)');
  bctx.fillStyle = g;
  bctx.fillRect(0, 0, 256, 256);
  const beamTex = new THREE.CanvasTexture(beamCanvas);
  beamTex.colorSpace = THREE.SRGBColorSpace;
  const beamGeo = new THREE.PlaneGeometry(w, l);
  beamGeo.rotateX(-Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    transparent: true,
    opacity: 0.76,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const mesh = new THREE.Mesh(beamGeo, beamMat);
  mesh.position.set(0, 0.06, zOffset);
  parent.add(mesh);
  return mesh;
}

function buildSculptedShell(
  shape: THREE.Shape,
  width: number,
  bevelSize = 0.09,
  bevelThickness = 0.16,
  curveSegments = 32,
): THREE.BufferGeometry {
  const innerDepth = Math.max(0.01, width - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 8,
    curveSegments,
  });
  geo.translate(0, 0, -innerDepth * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an ultra-sleek, longer 5.46m grand-touring exotic GT sports coupe with rolling treaded tires,
 * deep wheel wells, split 5-spoke alloys, red Brembo calipers, sculpted interior cockpit,
 * windshield wipers, flush door handles, shark-fin antenna, dual-projector headlights,
 * hollow-bore quad titanium exhausts, and full-width OLED taillights.
 */
function buildSportsCoupe(
  bodyColor: number,
  textures: CairoTexturePack,
  isPlayer: boolean,
  custom: VehicleCustomization = {},
): BuiltVehicle {
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  const stanceOffset = custom.stance === 'low' ? -0.045 : custom.stance === 'lifted' ? 0.075 : 0;
  bodyTilt.position.y = stanceOffset;
  root.add(bodyTilt);
  addContactShadow(root, textures, 2.08, 5.46);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: custom.paintColor ?? bodyColor,
    metalness: 0.72,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.014,
    iridescence: 0.3,
    iridescenceIOR: 1.48,
    reflectivity: 1.0,
    envMapIntensity: 1.95,
  });

  // Longer, lower, ultra-smooth sculpted wedge GT body (z: -2.72 .. +2.74 -> 5.46m)
  const lowerShape = new THREE.Shape();
  lowerShape.moveTo(-2.68, 0.24);
  lowerShape.quadraticCurveTo(-2.79, 0.56, -2.52, 0.89);
  lowerShape.quadraticCurveTo(-1.92, 0.99, -1.06, 0.94);
  lowerShape.lineTo(1.24, 0.86);
  lowerShape.quadraticCurveTo(2.14, 0.78, 2.63, 0.58);
  lowerShape.quadraticCurveTo(2.79, 0.39, 2.62, 0.23);
  lowerShape.closePath();

  const lowerMesh = new THREE.Mesh(buildSculptedShell(lowerShape, 2.1, 0.09, 0.18, 32), paintMat);
  lowerMesh.castShadow = true;
  lowerMesh.receiveShadow = true;
  bodyTilt.add(lowerMesh);

  // Smooth integrated rear quarter hip haunches tucked flush along fender line
  const haunchGeo = new THREE.CapsuleGeometry(0.18, 1.28, 10, 20);
  haunchGeo.rotateX(Math.PI / 2);
  for (const sx of [-0.88, 0.88]) {
    const haunch = new THREE.Mesh(haunchGeo, paintMat);
    haunch.scale.set(0.62, 0.72, 1.0);
    haunch.position.set(sx, 0.78, -1.62);
    bodyTilt.add(haunch);
  }

  // Smooth integrated rear ducktail spoiler lip blending smoothly from trunk deck
  const ducktail = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 1.78, 8, 16), paintMat);
  ducktail.rotation.z = Math.PI / 2;
  ducktail.position.set(0, 0.9, -2.58);
  bodyTilt.add(ducktail);

  // Smooth sculpted long hood power bulge & dual recessed hood extractor vents
  const hoodCrest = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 1.24, 8, 16), paintMat);
  hoodCrest.scale.set(7.6, 0.55, 1.0);
  hoodCrest.rotation.x = Math.PI / 2 + 0.085;
  hoodCrest.position.set(0, 0.84, 1.72);
  bodyTilt.add(hoodCrest);
  for (const vx of [-0.36, 0.36]) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.036, 0.42), _trimDarkMat);
    vent.position.set(vx, 0.86, 1.82);
    vent.rotation.x = 0.085;
    bodyTilt.add(vent);
  }

  // Ultra-smooth stretched fastback tinted glass canopy
  const canopyShape = new THREE.Shape();
  canopyShape.moveTo(-1.74, 0.85);
  canopyShape.quadraticCurveTo(-1.02, 1.32, -0.08, 1.31);
  canopyShape.quadraticCurveTo(0.76, 1.29, 1.28, 0.83);
  canopyShape.closePath();
  const canopyMesh = new THREE.Mesh(buildSculptedShell(canopyShape, 1.68, 0.075, 0.13, 32), _glassMat);
  canopyMesh.castShadow = true;
  bodyTilt.add(canopyMesh);

  // 4 sculpted carbon rear engine-bay cooling louvers across fastback rear glass
  for (let i = 0; i < 4; i++) {
    const louver = new THREE.Mesh(new THREE.BoxGeometry(1.16 - i * 0.05, 0.024, 0.12), _trimDarkMat);
    louver.position.set(0, 1.18 - i * 0.068, -0.96 - i * 0.2);
    louver.rotation.x = -0.34;
    bodyTilt.add(louver);
  }

  // Painted smooth roof cap + sleek shark-fin GPS antenna
  const roofCapShape = new THREE.Shape();
  roofCapShape.moveTo(-1.04, 1.22);
  roofCapShape.quadraticCurveTo(-0.14, 1.35, 0.62, 1.22);
  roofCapShape.lineTo(0.54, 1.17);
  roofCapShape.quadraticCurveTo(-0.14, 1.25, -0.98, 1.17);
  roofCapShape.closePath();
  const roofCap = new THREE.Mesh(buildSculptedShell(roofCapShape, 1.4, 0.036, 0.06, 26), paintMat);
  bodyTilt.add(roofCap);

  const finAntenna = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 8), _trimDarkMat);
  finAntenna.scale.set(0.45, 1, 1.6);
  finAntenna.position.set(0, 1.34, -0.78);
  finAntenna.rotation.x = -0.35;
  bodyTilt.add(finAntenna);

  // Dark inner wheel-well liners + rounded flared fender arches + wide flush stance
  const wheelCoords: Array<[number, number, boolean]> = [
    [-1.06, 1.72, true],
    [1.06, 1.72, true],
    [-1.065, -1.66, false],
    [1.065, -1.66, false],
  ];
  for (const [ax, az] of wheelCoords) {
    const well = new THREE.Mesh(_sharedWheelWellGeo, _wellMat);
    well.position.set(ax * 0.94, 0.36, az);
    bodyTilt.add(well);
    const arch = new THREE.Mesh(_sharedArchGeo, paintMat);
    arch.position.set(ax * 0.96, 0.365, az);
    bodyTilt.add(arch);
  }

  // Carbon aero splitter + vertical dive-plane winglets
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.08, 0.56), _trimDarkMat);
  splitter.position.set(0, 0.2, 2.58);
  bodyTilt.add(splitter);
  for (const sx of [-1.05, 1.05]) {
    const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.19, 0.34), _trimDarkMat);
    winglet.position.set(sx, 0.27, 2.66);
    bodyTilt.add(winglet);
  }

  // Sculpted carbon side skirts + recessed side intake scoops
  for (const sx of [-1.05, 1.05]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.11, 2.95), _trimDarkMat);
    skirt.position.set(sx, 0.21, 0.03);
    bodyTilt.add(skirt);
    // Side intake aero recess behind front wheel
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.72), _trimDarkMat);
    intake.position.set(sx * 0.985, 0.58, 0.76);
    bodyTilt.add(intake);
    // Flush chrome door handle + door panel shutline
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.22), _chromeMat);
    handle.position.set(sx * 0.995, 0.81, -0.34);
    bodyTilt.add(handle);
    const shut = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.56, 0.015), _wellMat);
    shut.position.set(sx * 0.995, 0.56, -0.58);
    bodyTilt.add(shut);
  }

  // Twin windshield wipers resting on glass base
  for (const wx of [-0.3, 0.25]) {
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.02, 0.025), _trimDarkMat);
    wiper.position.set(wx, 0.89, 1.18);
    wiper.rotation.y = 0.22;
    bodyTilt.add(wiper);
  }

  // Deep front honeycomb grille & twin side intercooler ducts
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.24, 0.14), _wellMat);
  grille.position.set(0, 0.35, 2.74);
  bodyTilt.add(grille);
  const grilleBar = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.035, 0.16), _chromeMat);
  grilleBar.position.set(0, 0.4, 2.745);
  bodyTilt.add(grilleBar);
  for (const dx of [-0.78, 0.78]) {
    const duct = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.12), _wellMat);
    duct.position.set(dx, 0.34, 2.66);
    bodyTilt.add(duct);
  }

  // Detailed cockpit interior visible through tinted canopy
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.22, 0.42), _interiorMat);
  dash.position.set(0, 0.78, 0.72);
  bodyTilt.add(dash);
  const steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 6, 16), _trimDarkMat);
  steeringWheel.position.set(-0.36, 0.88, 0.48);
  steeringWheel.rotation.x = -0.35;
  bodyTilt.add(steeringWheel);
  for (const sx of [-0.36, 0.36]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.34), _interiorMat);
    seat.position.set(sx, 0.68, -0.2);
    seat.rotation.x = -0.22;
    bodyTilt.add(seat);
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.14), _interiorMat);
    headrest.position.set(sx, 0.99, -0.32);
    bodyTilt.add(headrest);
  }
  // Seated human driver silhouette inside left seat
  const driverTorso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.14, 0.22, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.78 }),
  );
  driverTorso.position.set(-0.36, 0.78, -0.1);
  driverTorso.rotation.x = -0.18;
  bodyTilt.add(driverTorso);
  const driverHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.105, 14, 12),
    new THREE.MeshStandardMaterial({ color: 0xdca580, roughness: 0.56 }),
  );
  driverHead.position.set(-0.36, 1.04, -0.09);
  bodyTilt.add(driverHead);
  const driverHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
    new THREE.MeshStandardMaterial({ color: 0x161412, roughness: 0.85 }),
  );
  driverHair.position.set(-0.36, 1.06, -0.1);
  driverHair.rotation.x = -0.2;
  bodyTilt.add(driverHair);

  // Aerodynamic twin-stalk wing mirrors with amber turn LED strips
  const mirrorGeo = new THREE.CapsuleGeometry(0.065, 0.16, 4, 10);
  mirrorGeo.rotateZ(Math.PI / 2);
  for (const sx of [-1.12, 1.12]) {
    const m = new THREE.Mesh(mirrorGeo, paintMat);
    m.position.set(sx, 0.9, 0.68);
    bodyTilt.add(m);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.022, 0.03), _amberMat);
    led.position.set(sx, 0.9, 0.75);
    bodyTilt.add(led);
  }

  // Rear diffuser with 4 vertical aero strakes
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.3, 0.38), _trimDarkMat);
  diffuser.position.set(0, 0.28, -2.62);
  bodyTilt.add(diffuser);
  for (const fx of [-0.42, -0.14, 0.14, 0.42]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.36), _trimDarkMat);
    fin.position.set(fx, 0.23, -2.72);
    bodyTilt.add(fin);
  }

  // Sleek Ferrari-style sculpted active aero rear wing (enabled unless explicitly toggled off)
  if (custom.spoiler !== false) {
    const wingCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.02, -0.04, -0.08),
      new THREE.Vector3(-0.52, 0.01, -0.015),
      new THREE.Vector3(0.0, 0.028, 0.0),
      new THREE.Vector3(0.52, 0.01, -0.015),
      new THREE.Vector3(1.02, -0.04, -0.08),
    ]);
    const wingBladeGeo = new THREE.TubeGeometry(wingCurve, 36, 0.042, 14, false);
    wingBladeGeo.scale(1.0, 0.45, 3.0);
    wingBladeGeo.computeVertexNormals();
    const wingBlade = new THREE.Mesh(wingBladeGeo, _trimDarkMat);
    wingBlade.position.set(0, 1.18, -2.48);
    wingBlade.rotation.x = 0.075;
    wingBlade.castShadow = true;
    bodyTilt.add(wingBlade);

    // Glossy painted top trailing edge accent following the swept Ferrari wing arch
    const wingStripGeo = new THREE.TubeGeometry(wingCurve, 32, 0.018, 10, false);
    wingStripGeo.scale(0.99, 0.35, 1.25);
    wingStripGeo.computeVertexNormals();
    const wingStrip = new THREE.Mesh(wingStripGeo, paintMat);
    wingStrip.position.set(0, 1.195, -2.55);
    wingStrip.rotation.x = 0.075;
    bodyTilt.add(wingStrip);

    // Razor-sleek curved teardrop swan-neck wing pylons
    const pylonShape = new THREE.Shape();
    pylonShape.moveTo(-0.15, 0.0);
    pylonShape.quadraticCurveTo(-0.07, 0.21, 0.06, 0.29);
    pylonShape.quadraticCurveTo(0.13, 0.21, 0.04, 0.0);
    pylonShape.closePath();
    const pylonGeo = buildSculptedShell(pylonShape, 0.032, 0.008, 0.008, 20);
    for (const px of [-0.44, 0.44]) {
      const pylon = new THREE.Mesh(pylonGeo, _trimDarkMat);
      pylon.position.set(px, 0.89, -2.44);
      bodyTilt.add(pylon);
    }

    // Razor-sleek swept Ferrari-style wingtip endplate blades
    const endplateShape = new THREE.Shape();
    endplateShape.moveTo(-0.2, -0.055);
    endplateShape.quadraticCurveTo(-0.23, 0.06, -0.08, 0.115);
    endplateShape.quadraticCurveTo(0.13, 0.12, 0.22, 0.02);
    endplateShape.quadraticCurveTo(0.12, -0.085, -0.2, -0.055);
    endplateShape.closePath();
    const endplateGeo = buildSculptedShell(endplateShape, 0.024, 0.006, 0.006, 22);
    for (const ex of [-1.025, 1.025]) {
      const ep = new THREE.Mesh(endplateGeo, paintMat);
      ep.position.set(ex, 1.14, -2.54);
      ep.rotation.z = ex > 0 ? -0.1 : 0.1;
      bodyTilt.add(ep);
    }
  }

  // Optional neon showroom underglow strip
  if (custom.underglowColor) {
    const ugMat = new THREE.MeshBasicMaterial({
      color: custom.underglowColor,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ug = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 5.8), ugMat);
    ug.rotation.x = -Math.PI / 2;
    ug.position.y = 0.05;
    root.add(ug);
  }

  // Recessed smoked full-width OLED taillight housing + glowing brake segments
  const tailHousing = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.09), _smokedLensMat);
  tailHousing.position.set(0, 0.77, -2.73);
  bodyTilt.add(tailHousing);
  const brakeLights: THREE.Mesh[] = [];
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.058, 0.095), _taillightMat.clone());
  tailBar.position.set(0, 0.77, -2.735);
  bodyTilt.add(tailBar);
  brakeLights.push(tailBar);
  const highBrake = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.038, 0.05), _taillightMat.clone());
  highBrake.position.set(0, 1.18, -1.12);
  bodyTilt.add(highBrake);
  brakeLights.push(highBrake);
  for (const rx of [-0.46, 0.46]) {
    const rv = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.042, 0.1), _drlMat);
    rv.position.set(rx, 0.73, -2.74);
    bodyTilt.add(rv);
  }

  // Egyptian license plates (rear with 3D dark aluminum mounting bezel & front)
  const plateMat = new THREE.MeshBasicMaterial({ map: textures.licensePlate });
  const plateBezel = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.27, 0.045), _trimDarkMat);
  plateBezel.position.set(0, 0.615, -2.768);
  bodyTilt.add(plateBezel);
  const plateRear = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.21), plateMat);
  plateRear.position.set(0, 0.615, -2.794);
  plateRear.rotation.y = Math.PI;
  bodyTilt.add(plateRear);
  const plateFront = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.19), plateMat);
  plateFront.position.set(0, 0.34, 2.82);
  bodyTilt.add(plateFront);

  // Quad hollow-bore titanium exhaust pipes
  const exhaustGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.26, 14);
  exhaustGeo.rotateX(Math.PI / 2);
  const boreGeo = new THREE.CircleGeometry(0.048, 12);
  for (const ex of [-0.66, -0.49, 0.49, 0.66]) {
    const tip = new THREE.Mesh(exhaustGeo, _chromeMat);
    tip.position.set(ex, 0.25, -2.76);
    bodyTilt.add(tip);
    const bore = new THREE.Mesh(boreGeo, _exhaustHoleMat);
    bore.position.set(ex, 0.25, -2.892);
    bore.rotation.y = Math.PI;
    bodyTilt.add(bore);
  }

  // Smoked dual-projector LED headlamps + sharp DRL blades + amber indicators
  for (const hx of [-0.72, 0.72]) {
    const hs = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.13, 0.14), _smokedLensMat);
    hs.position.set(hx, 0.59, 2.66);
    hs.rotation.y = hx > 0 ? 0.18 : -0.18;
    bodyTilt.add(hs);
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.036, 0.15), _drlMat);
    drl.position.set(hx, 0.62, 2.668);
    drl.rotation.y = hx > 0 ? 0.18 : -0.18;
    bodyTilt.add(drl);
    const proj = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.155), _headlightMat);
    proj.position.set(hx, 0.575, 2.668);
    proj.rotation.y = hx > 0 ? 0.18 : -0.18;
    bodyTilt.add(proj);
    const amb = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.15), _amberMat);
    amb.position.set(hx + (hx > 0 ? 0.19 : -0.19), 0.55, 2.64);
    bodyTilt.add(amb);
  }

  const headlightGlow = isPlayer ? addGroundHeadlightGlow(root, 10.6, 8.6, 17.5) : null;

  const frontWheelPivots: THREE.Group[] = [];
  const wheelPivots: THREE.Group[] = [];
  const wheelBaseY: number[] = [];
  const wheelMeshes: THREE.Object3D[] = [];
  const rimStyle = custom.rimStyle ?? 'chrome';
  for (const [wx, wz, isFront] of wheelCoords) {
    const { pivot, spinGroup } = makeWheelAssembly(textures, rimStyle, wx > 0, 1.0, true, true);
    pivot.position.set(wx, 0.365, wz);
    root.add(pivot);
    wheelPivots.push(pivot);
    wheelBaseY.push(0.365);
    wheelMeshes.push(spinGroup);
    if (isFront) frontWheelPivots.push(pivot);
  }

  return {
    root,
    bodyTilt,
    frontWheelPivots,
    wheelPivots,
    wheelBaseY,
    wheelMeshes,
    steeringWheel,
    brakeLights,
    headlightGlow,
  };
}

/**
 * Builds sleek, longer, highly detailed sedans, Cairo taxis, SUVs, microbuses, and CTA buses
 * with rolling treaded tires, split 5-spoke alloys, wheel wells, door handles, chrome beltline trim,
 * smoked headlights, wrap-around taillights, wipers, and wing mirrors.
 */
function buildSculptedUtilityVehicle(
  archetype: TrafficArchetype,
  bodyColor: number,
  textures: CairoTexturePack,
  isPlayer: boolean,
  custom: VehicleCustomization = {},
): BuiltVehicle {
  if (archetype === 'coupe') return buildSportsCoupe(bodyColor, textures, isPlayer, custom);

  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  const stanceOffset = custom.stance === 'low' ? -0.045 : custom.stance === 'lifted' ? 0.075 : 0;
  bodyTilt.position.y = stanceOffset;
  root.add(bodyTilt);

  const lowerShape = new THREE.Shape();
  const glassShape = new THREE.Shape();
  let width = 1.92;
  let length = 5.28;
  let wb = 1.68;
  let rScale = 0.98;
  let tailY = 0.8;
  let headY = 0.67;

  if (archetype === 'bus') {
    width = 2.48;
    length = 10.8;
    wb = 3.56;
    rScale = 1.32;
    tailY = 1.08;
    headY = 0.96;
    lowerShape.moveTo(-5.36, 0.42);
    lowerShape.quadraticCurveTo(-5.42, 1.4, -5.32, 2.75);
    lowerShape.quadraticCurveTo(-5.1, 2.98, -4.3, 3.0);
    lowerShape.lineTo(4.45, 3.0);
    lowerShape.quadraticCurveTo(5.2, 2.94, 5.34, 2.35);
    lowerShape.quadraticCurveTo(5.42, 1.4, 5.34, 0.42);
    lowerShape.closePath();

    glassShape.moveTo(-5.2, 1.56);
    glassShape.lineTo(-5.14, 2.6);
    glassShape.lineTo(5.05, 2.6);
    glassShape.quadraticCurveTo(5.28, 2.5, 5.3, 1.58);
    glassShape.closePath();
  } else if (archetype === 'microbus') {
    width = 1.98;
    length = 5.65;
    wb = 1.88;
    rScale = 0.98;
    tailY = 0.9;
    headY = 0.78;
    lowerShape.moveTo(-2.8, 0.36);
    lowerShape.quadraticCurveTo(-2.86, 1.35, -2.7, 2.15);
    lowerShape.quadraticCurveTo(-2.45, 2.36, -1.9, 2.38);
    lowerShape.lineTo(1.5, 2.36);
    lowerShape.quadraticCurveTo(2.2, 2.28, 2.58, 1.35);
    lowerShape.quadraticCurveTo(2.85, 1.15, 2.82, 0.42);
    lowerShape.closePath();

    glassShape.moveTo(-2.64, 1.24);
    glassShape.lineTo(-2.54, 2.08);
    glassShape.lineTo(1.66, 2.08);
    glassShape.lineTo(2.48, 1.3);
    glassShape.closePath();
  } else if (archetype === 'suv') {
    width = 2.12;
    length = 5.65;
    wb = 1.84;
    rScale = 1.16;
    tailY = 0.96;
    headY = 0.89;
    lowerShape.moveTo(-2.78, 0.4);
    lowerShape.quadraticCurveTo(-2.86, 0.92, -2.68, 1.2);
    lowerShape.lineTo(-1.3, 1.22);
    lowerShape.lineTo(1.42, 1.16);
    lowerShape.quadraticCurveTo(2.5, 1.1, 2.78, 0.92);
    lowerShape.quadraticCurveTo(2.86, 0.6, 2.76, 0.4);
    lowerShape.closePath();

    glassShape.moveTo(-2.54, 1.16);
    glassShape.quadraticCurveTo(-2.44, 1.9, -1.86, 1.94);
    glassShape.lineTo(0.55, 1.94);
    glassShape.quadraticCurveTo(1.12, 1.9, 1.56, 1.14);
    glassShape.closePath();
  } else {
    // Sleek longer executive sedan / modern Cairo taxi (5.28m)
    width = 1.92;
    length = 5.28;
    wb = 1.68;
    rScale = 0.98;
    tailY = 0.78;
    headY = 0.66;
    lowerShape.moveTo(-2.6, 0.3);
    lowerShape.quadraticCurveTo(-2.68, 0.66, -2.48, 0.92);
    lowerShape.lineTo(-1.66, 0.98);
    lowerShape.lineTo(1.24, 0.92);
    lowerShape.quadraticCurveTo(2.22, 0.85, 2.6, 0.65);
    lowerShape.quadraticCurveTo(2.7, 0.44, 2.58, 0.3);
    lowerShape.closePath();

    glassShape.moveTo(-1.72, 0.92);
    glassShape.quadraticCurveTo(-1.14, 1.46, -0.4, 1.48);
    glassShape.lineTo(0.42, 1.48);
    glassShape.quadraticCurveTo(1.02, 1.44, 1.46, 0.88);
    glassShape.closePath();
  }

  addContactShadow(root, textures, width, length);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: custom.paintColor ?? bodyColor,
    metalness: archetype === 'bus' || archetype === 'microbus' ? 0.32 : 0.64,
    roughness: archetype === 'bus' ? 0.14 : 0.07,
    clearcoat: 1.0,
    clearcoatRoughness: 0.016,
    reflectivity: 1.0,
    envMapIntensity: 1.85,
  });

  const bodyMesh = new THREE.Mesh(
    buildSculptedShell(lowerShape, width, 0.085, 0.16, 28),
    paintMat,
  );
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyTilt.add(bodyMesh);

  // Smooth curved glass cabin canopy
  const glassW = archetype === 'bus' || archetype === 'microbus' ? width + 0.04 : width * 0.84;
  const glassMesh = new THREE.Mesh(
    buildSculptedShell(glassShape, glassW, 0.05, 0.1, 28),
    _glassMat,
  );
  bodyTilt.add(glassMesh);

  // Painted roof cap & shark-fin antenna seated flush on sedan/taxi/SUV greenhouse
  if (archetype === 'sedan' || archetype === 'taxi' || archetype === 'suv') {
    const capH = archetype === 'suv' ? 0.065 : 0.055;
    const capY = archetype === 'suv' ? 1.91 : 1.445;
    const capL = archetype === 'suv' ? 2.45 : 1.32;
    const capZ = archetype === 'suv' ? -0.66 : -0.02;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(width * 0.66, capH, capL), paintMat);
    cap.position.set(0, capY, capZ);
    bodyTilt.add(cap);
    const ant = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.15, 4), _trimDarkMat);
    ant.position.set(0, capY + 0.085, capZ - capL * 0.36);
    ant.scale.set(0.45, 1, 1.5);
    bodyTilt.add(ant);
  }

  // Chrome door handles & window beltline molding on sedan/taxi/SUV
  if (archetype === 'sedan' || archetype === 'taxi' || archetype === 'suv') {
    for (const sx of [-width * 0.505, width * 0.505]) {
      for (const hz of [0.22, -0.82]) {
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.04, 0.2), _chromeMat);
        handle.position.set(sx, archetype === 'suv' ? 1.06 : 0.84, hz);
        bodyTilt.add(handle);
      }
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.032, length * 0.54), _chromeMat);
      trim.position.set(sx * 0.92, archetype === 'suv' ? 1.18 : 0.92, -0.18);
      bodyTilt.add(trim);
    }
  }

  // Modern Cairo white & black taxi livery + illuminated roof lamp
  if (archetype === 'taxi') {
    const band = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.15, length * 0.92), _trimDarkMat);
    band.position.y = 0.66;
    bodyTilt.add(band);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.74, 0.19, 0.26),
      new THREE.MeshBasicMaterial({ color: 0xffd166 }),
    );
    sign.position.set(0, 1.6, 0.05);
    bodyTilt.add(sign);
  }

  // Microbus iconic blue Cairo stripe + chrome roof luggage rack
  if (archetype === 'microbus') {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.05, 0.22, length * 0.94),
      new THREE.MeshStandardMaterial({ color: 0x1d4e89, roughness: 0.42 }),
    );
    stripe.position.y = 0.92;
    bodyTilt.add(stripe);
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.07, 3.2), _chromeMat);
    rack.position.set(0, 2.46, -0.35);
    bodyTilt.add(rack);
  }

  // Cairo CTA bus blue stripe + twin roof AC pods + glowing destination sign
  if (archetype === 'bus') {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.05, 0.44, length * 0.96),
      new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.46 }),
    );
    stripe.position.y = 1.15;
    bodyTilt.add(stripe);
    for (const acz of [-1.8, 1.6]) {
      const ac = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.26, 1.8), _silverRimMat);
      ac.position.set(0, 3.12, acz);
      bodyTilt.add(ac);
    }
    const dest = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, 0.08), _amberMat);
    dest.position.set(0, 2.74, length * 0.5 + 0.04);
    bodyTilt.add(dest);
  }

  // SUV chrome roof rails + crossbars + side running boards + rear spoiler
  if (archetype === 'suv') {
    for (const rx of [-0.68, 0.68]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.07, 2.85), _chromeMat);
      rail.position.set(rx, 2.02, -0.66);
      bodyTilt.add(rail);
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 2.85), _trimDarkMat);
      step.position.set(rx * 1.56, 0.34, 0);
      bodyTilt.add(step);
    }
    const spoilerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.84, -0.02, -0.04),
      new THREE.Vector3(0.0, 0.015, 0.0),
      new THREE.Vector3(0.84, -0.02, -0.04),
    ]);
    const suvWingGeo = new THREE.TubeGeometry(spoilerCurve, 18, 0.042, 10, false);
    suvWingGeo.scale(1.0, 0.48, 2.4);
    suvWingGeo.computeVertexNormals();
    const spoiler = new THREE.Mesh(suvWingGeo, paintMat);
    spoiler.position.set(0, 1.94, -2.48);
    bodyTilt.add(spoiler);
  }

  // Wing mirrors
  if (archetype !== 'bus') {
    const mirrorGeo = new THREE.CapsuleGeometry(0.055, 0.14, 4, 8);
    mirrorGeo.rotateZ(Math.PI / 2);
    for (const sx of [-(width * 0.55), width * 0.55]) {
      const m = new THREE.Mesh(mirrorGeo, paintMat);
      m.position.set(sx, archetype === 'suv' ? 1.2 : 0.94, archetype === 'microbus' ? 1.88 : 0.85);
      bodyTilt.add(m);
    }
  }

  // Chrome-barred grille, dual-element headlights, smoked taillight bar & dual exhausts
  const grille = new THREE.Mesh(new THREE.BoxGeometry(width * 0.58, 0.24, 0.12), _wellMat);
  grille.position.set(0, headY - 0.1, length * 0.5 + 0.02);
  bodyTilt.add(grille);
  const gBar = new THREE.Mesh(new THREE.BoxGeometry(width * 0.56, 0.04, 0.14), _chromeMat);
  gBar.position.set(0, headY - 0.06, length * 0.5 + 0.03);
  bodyTilt.add(gBar);

  for (const hx of [-width * 0.35, width * 0.35]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.08), _headlightMat);
    hl.position.set(hx, headY, length * 0.5 + 0.03);
    bodyTilt.add(hl);
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.03, 0.09), _drlMat);
    drl.position.set(hx, headY + 0.06, length * 0.5 + 0.035);
    bodyTilt.add(drl);
  }

  const brakeLights: THREE.Mesh[] = [];
  for (const tx of [-width * 0.34, width * 0.34]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.08), _taillightMat.clone());
    tl.position.set(tx, tailY, -length * 0.5 - 0.02);
    bodyTilt.add(tl);
    brakeLights.push(tl);
  }

  if (archetype !== 'bus') {
    const exGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.2, 10);
    exGeo.rotateX(Math.PI / 2);
    for (const ex of [-width * 0.3, width * 0.3]) {
      const tip = new THREE.Mesh(exGeo, _chromeMat);
      tip.position.set(ex, 0.26, -length * 0.5 - 0.03);
      bodyTilt.add(tip);
    }
  }

  if (isPlayer) {
    const plateMat = new THREE.MeshBasicMaterial({ map: textures.licensePlate });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.2), plateMat);
    plate.position.set(0, 0.55, -length * 0.5 - 0.05);
    plate.rotation.y = Math.PI;
    bodyTilt.add(plate);
  }

  const headlightGlow = isPlayer ? addGroundHeadlightGlow(root, length * 0.5 + 7.6, 8.0, 16.0) : null;

  if (custom.underglowColor) {
    const ugMat = new THREE.MeshBasicMaterial({
      color: custom.underglowColor,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ug = new THREE.Mesh(new THREE.PlaneGeometry(width * 1.15, length * 1.05), ugMat);
    ug.rotation.x = -Math.PI / 2;
    ug.position.y = 0.05;
    root.add(ug);
  }

  const frontWheelPivots: THREE.Group[] = [];
  const wheelPivots: THREE.Group[] = [];
  const wheelBaseY: number[] = [];
  const wheelMeshes: THREE.Object3D[] = [];
  const wxOff = width * 0.495;
  const wyOff = 0.365 * rScale;
  const wheelCoords: Array<[number, number, boolean]> = [
    [-wxOff, wb, true],
    [wxOff, wb, true],
    [-wxOff, -wb, false],
    [wxOff, -wb, false],
  ];
  const rimStyle = custom.rimStyle ?? (archetype === 'suv' ? 'black' : 'chrome');
  for (const [wx, wz, isFront] of wheelCoords) {
    const well = new THREE.Mesh(_sharedWheelWellGeo, _wellMat);
    well.position.set(wx * 0.96, wyOff, wz);
    well.scale.setScalar(rScale);
    bodyTilt.add(well);
    const { pivot, spinGroup } = makeWheelAssembly(
      textures,
      rimStyle,
      wx > 0,
      rScale,
      isPlayer,
      false,
    );
    pivot.position.set(wx, wyOff, wz);
    root.add(pivot);
    wheelPivots.push(pivot);
    wheelBaseY.push(wyOff);
    wheelMeshes.push(spinGroup);
    if (isFront) frontWheelPivots.push(pivot);
  }

  return {
    root,
    bodyTilt,
    frontWheelPivots,
    wheelPivots,
    wheelBaseY,
    wheelMeshes,
    steeringWheel: null,
    brakeLights,
    headlightGlow,
  };
}

export function buildPlayerVehicle(
  config: VehicleConfig,
  textures: CairoTexturePack,
  custom?: VehicleCustomization,
): BuiltVehicle {
  const map: Record<VehicleConfig['id'], TrafficArchetype> = {
    gt_coupe: 'coupe',
    cairo_taxi: 'taxi',
    nile_suv: 'suv',
    city_sedan: 'sedan',
  };
  const v = buildSculptedUtilityVehicle(map[config.id], config.bodyColor, textures, true, custom);
  v.root.scale.setScalar(1.28);
  return v;
}

export function buildTrafficVehicle(
  archetype: TrafficArchetype,
  bodyColor: number,
  textures: CairoTexturePack,
): BuiltVehicle {
  const v = buildSculptedUtilityVehicle(archetype, bodyColor, textures, false);
  v.root.scale.setScalar(archetype === 'bus' ? 1.12 : 1.22);
  return v;
}
