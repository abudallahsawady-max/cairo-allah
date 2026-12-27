import * as THREE from 'three';
import type { CairoTexturePack } from '../textures';

export interface BuiltHuman {
  root: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  torsoGroup: THREE.Group;
  gaitPhase: number;
}

export interface HumanAppearance {
  skinColor: number;
  jacketColor: number;
  pantsColor: number;
  shoeColor: number;
  hairColor: number;
  gloveColor?: number | null;
  beanie?: boolean;
  hatStyle?: 'beanie' | 'cap' | 'hijab' | 'none';
  hairStyle?: 'short' | 'wavy' | 'bob' | 'curly';
  facialHair?: 'none' | 'stubble' | 'beard';
  outfitStyle?: 'puffer' | 'jacket' | 'hoodie' | 'shirt';
  scarfColor?: number | null;
  glasses?: boolean;
  backpack?: boolean;
  backpackColor?: number;
  quilted?: boolean;
  longCoat?: boolean;
  heightScale?: number;
  buildScale?: number;
  bareHands?: boolean;
}

export const PLAYER_APPEARANCE: HumanAppearance = {
  skinColor: 0xe6b28c,
  jacketColor: 0xc81e2b, // Bright crimson tailored jacket
  pantsColor: 0x1e3f6b,
  shoeColor: 0x181a20,
  hairColor: 0x14161e,
  gloveColor: null,
  bareHands: true,
  beanie: true,
  hatStyle: 'beanie',
  hairStyle: 'short',
  facialHair: 'stubble',
  outfitStyle: 'jacket',
  scarfColor: 0xe2e8f0,
  glasses: true,
  backpack: true,
  backpackColor: 0x1e2430,
  quilted: true,
  longCoat: false,
  heightScale: 1.0,
  buildScale: 1.0,
};

export const CAIRO_PEDESTRIAN_PALETTES: HumanAppearance[] = [
  // Everyday Cairo commuters, university students, businesspeople, tourists & locals
  {
    skinColor: 0xdca580,
    jacketColor: 0x1e3a5f,
    pantsColor: 0x262c38,
    shoeColor: 0xf1f5f9,
    hairColor: 0x181412,
    outfitStyle: 'jacket',
    hairStyle: 'short',
    facialHair: 'stubble',
    hatStyle: 'none',
    bareHands: true,
    heightScale: 1.02,
    buildScale: 1.02,
  },
  {
    skinColor: 0xd49a74,
    jacketColor: 0xf1f5f9,
    pantsColor: 0x1e293b,
    shoeColor: 0x3b2f26,
    hairColor: 0x161210,
    outfitStyle: 'shirt',
    hairStyle: 'wavy',
    facialHair: 'none',
    hatStyle: 'hijab',
    scarfColor: 0x991b1b,
    bareHands: true,
    heightScale: 0.94,
    buildScale: 0.92,
  },
  {
    skinColor: 0xc98b63,
    jacketColor: 0xd97706,
    pantsColor: 0x1f242e,
    shoeColor: 0x1c1d22,
    hairColor: 0x121010,
    outfitStyle: 'hoodie',
    hairStyle: 'curly',
    facialHair: 'beard',
    hatStyle: 'none',
    backpack: true,
    backpackColor: 0x1e242e,
    bareHands: true,
    heightScale: 1.04,
    buildScale: 1.05,
  },
  {
    skinColor: 0xe8bc98,
    jacketColor: 0x0284c7,
    pantsColor: 0x334155,
    shoeColor: 0xe2e8f0,
    hairColor: 0x3d281a,
    outfitStyle: 'shirt',
    hairStyle: 'bob',
    hatStyle: 'none',
    glasses: true,
    bareHands: true,
    heightScale: 0.95,
    buildScale: 0.92,
  },
  {
    skinColor: 0xc4825a,
    jacketColor: 0x334155,
    pantsColor: 0x141820,
    shoeColor: 0x241d18,
    hairColor: 0x141210,
    outfitStyle: 'jacket',
    hairStyle: 'short',
    facialHair: 'beard',
    hatStyle: 'cap',
    bareHands: true,
    heightScale: 1.05,
    buildScale: 1.06,
  },
  {
    skinColor: 0xe2af8b,
    jacketColor: 0xbe123c,
    pantsColor: 0x1e293b,
    shoeColor: 0x181a20,
    hairColor: 0x241812,
    outfitStyle: 'puffer',
    longCoat: true,
    quilted: true,
    hatStyle: 'hijab',
    scarfColor: 0xf8fafc,
    bareHands: true,
    heightScale: 0.93,
    buildScale: 0.94,
  },
  {
    skinColor: 0xcf946e,
    jacketColor: 0x15803d,
    pantsColor: 0x4b463e,
    shoeColor: 0xeae6de,
    hairColor: 0x161310,
    outfitStyle: 'hoodie',
    hairStyle: 'short',
    facialHair: 'stubble',
    hatStyle: 'none',
    backpack: true,
    backpackColor: 0x272c38,
    bareHands: true,
    heightScale: 0.99,
    buildScale: 0.98,
  },
  {
    skinColor: 0xdca47f,
    jacketColor: 0xd6bfa2,
    pantsColor: 0x232934,
    shoeColor: 0x423022,
    hairColor: 0x1c1512,
    outfitStyle: 'jacket',
    longCoat: true,
    hairStyle: 'wavy',
    hatStyle: 'none',
    glasses: true,
    scarfColor: 0x1e293b,
    bareHands: true,
    heightScale: 1.01,
    buildScale: 0.97,
  },
  {
    skinColor: 0xb97852,
    jacketColor: 0x2563eb,
    pantsColor: 0x1e2636,
    shoeColor: 0xf4f4f0,
    hairColor: 0x121010,
    outfitStyle: 'shirt',
    hairStyle: 'curly',
    facialHair: 'beard',
    hatStyle: 'none',
    bareHands: true,
    heightScale: 1.03,
    buildScale: 1.04,
  },
  {
    skinColor: 0xe5b794,
    jacketColor: 0x0f766e,
    pantsColor: 0x1f2530,
    shoeColor: 0x1c1e24,
    hairColor: 0x2e1f16,
    outfitStyle: 'hoodie',
    hairStyle: 'bob',
    hatStyle: 'beanie',
    backpack: true,
    backpackColor: 0x1c2028,
    bareHands: true,
    heightScale: 0.96,
    buildScale: 0.93,
  },
  {
    skinColor: 0xd29770,
    jacketColor: 0x475569,
    pantsColor: 0x1c212b,
    shoeColor: 0x2b211a,
    hairColor: 0x151210,
    outfitStyle: 'shirt',
    hairStyle: 'short',
    facialHair: 'stubble',
    glasses: true,
    hatStyle: 'none',
    bareHands: true,
    heightScale: 1.0,
    buildScale: 1.02,
  },
  {
    skinColor: 0xdeaa85,
    jacketColor: 0x9333ea,
    pantsColor: 0x242c3b,
    shoeColor: 0xeceae4,
    hairColor: 0x1a1310,
    outfitStyle: 'jacket',
    hairStyle: 'wavy',
    hatStyle: 'none',
    scarfColor: 0xfef3c7,
    bareHands: true,
    heightScale: 0.95,
    buildScale: 0.94,
  },
];

/**
 * Generates an anatomical human torso LatheGeometry tailored to everyday shirts,
 * blazers/jackets, hoodies, or longer winter coats with realistic ribcage-to-waist taper.
 */
function buildTorsoGeometry(outfitStyle: 'puffer' | 'jacket' | 'hoodie' | 'shirt', longCoat: boolean): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  if (longCoat) {
    pts.push(new THREE.Vector2(0.11, -0.2));
    pts.push(new THREE.Vector2(0.225, -0.19));
    pts.push(new THREE.Vector2(0.245, -0.12));
    const bands = [
      [-0.08, 0.24],
      [-0.01, 0.225],
      [0.06, 0.214],
      [0.14, 0.205],
      [0.22, 0.21],
      [0.31, 0.224],
      [0.41, 0.232],
    ];
    for (let i = 0; i < bands.length; i++) {
      const [y, r] = bands[i];
      const baffle = outfitStyle === 'puffer' ? 0.01 : 0.002;
      pts.push(new THREE.Vector2(r + baffle, y));
      pts.push(new THREE.Vector2(r - baffle * 0.4, y + 0.036));
    }
    pts.push(new THREE.Vector2(0.205, 0.505));
    pts.push(new THREE.Vector2(0.15, 0.55));
    pts.push(new THREE.Vector2(0.088, 0.57));
  } else {
    // Natural human waist -> ribcage -> broad shoulders -> collar
    const chestScale = outfitStyle === 'puffer' ? 0.018 : outfitStyle === 'shirt' ? -0.012 : 0.004;
    pts.push(new THREE.Vector2(0.09, -0.02));
    pts.push(new THREE.Vector2(0.195 + chestScale, -0.01));
    pts.push(new THREE.Vector2(0.192 + chestScale, 0.09)); // waist
    pts.push(new THREE.Vector2(0.186 + chestScale, 0.19)); // lower ribcage
    pts.push(new THREE.Vector2(0.205 + chestScale, 0.31)); // chest
    pts.push(new THREE.Vector2(0.222 + chestScale, 0.42)); // upper pectorals / lats
    pts.push(new THREE.Vector2(0.196 + chestScale, 0.505)); // shoulder trapezius
    pts.push(new THREE.Vector2(0.132, 0.55));
    pts.push(new THREE.Vector2(0.078, 0.575));
  }
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.scale(0.92, 1.04, 0.66);
  geo.computeVertexNormals();
  return geo;
}

/** Smooth upper-arm sleeve geometry pivoting at shoulder (0,0,0) down to elbow (y = -0.29). */
function buildUpperArmGeometry(isShirt: boolean): THREE.BufferGeometry {
  const rTop = isShirt ? 0.064 : 0.076;
  const rMid = isShirt ? 0.056 : 0.068;
  const rElb = isShirt ? 0.052 : 0.063;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.004, 0.055),
    new THREE.Vector2(rTop * 0.78, 0.048),
    new THREE.Vector2(rTop, 0.01),
    new THREE.Vector2(rMid, -0.14),
    new THREE.Vector2(rElb, -0.285),
    new THREE.Vector2(0.01, -0.29),
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.scale(0.84, 1.0, 0.84);
  geo.computeVertexNormals();
  return geo;
}

/** Smooth tapered forearm geometry pivoting at elbow (0,0,0) down to wrist (y = -0.27). */
function buildForearmGeometry(isShirt: boolean): THREE.BufferGeometry {
  const rTop = isShirt ? 0.048 : 0.06;
  const rCuff = isShirt ? 0.033 : 0.044;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.006, 0.02),
    new THREE.Vector2(rTop, 0.0),
    new THREE.Vector2(rTop * 0.94, -0.1),
    new THREE.Vector2(rCuff * 1.08, -0.22),
    new THREE.Vector2(rCuff, -0.27),
    new THREE.Vector2(0.006, -0.272),
  ];
  const geo = new THREE.LatheGeometry(pts, 16);
  geo.scale(0.84, 1.0, 0.84);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an organic textured human face map with warm cheek shading, soft eyebrows,
 * natural lips, subtle under-jaw contour, and optional stubble or full trimmed beard.
 */
function createFaceTexture(
  skinHex: number,
  facialHair: 'none' | 'stubble' | 'beard',
  hairHex: number,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const col = new THREE.Color(skinHex);
  const r = Math.floor(col.r * 255);
  const g = Math.floor(col.g * 255);
  const b = Math.floor(col.b * 255);

  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, 256, 256);

  const addBlush = (x: number, y: number, rad: number, alpha: number) => {
    const gr = ctx.createRadialGradient(x, y, 2, x, y, rad);
    gr.addColorStop(0, `rgba(182, 90, 74, ${alpha})`);
    gr.addColorStop(1, 'rgba(182, 90, 74, 0)');
    ctx.fillStyle = gr;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  };
  addBlush(96, 146, 30, 0.22);
  addBlush(160, 146, 30, 0.22);
  addBlush(128, 136, 15, 0.14);

  if (facialHair === 'stubble' || facialHair === 'beard') {
    const hCol = new THREE.Color(hairHex);
    const hr = Math.floor(hCol.r * 255);
    const hg = Math.floor(hCol.g * 255);
    const hb = Math.floor(hCol.b * 255);
    const beardAlpha = facialHair === 'beard' ? 0.72 : 0.26;
    const gr = ctx.createRadialGradient(128, 188, 8, 128, 186, 54);
    gr.addColorStop(0, `rgba(${hr}, ${hg}, ${hb}, ${beardAlpha})`);
    gr.addColorStop(0.68, `rgba(${hr}, ${hg}, ${hb}, ${beardAlpha * 0.78})`);
    gr.addColorStop(1, `rgba(${hr}, ${hg}, ${hb}, 0)`);
    ctx.fillStyle = gr;
    ctx.fillRect(70, 148, 116, 86);
  }

  // Soft natural under-jaw shadow
  const jawGrad = ctx.createLinearGradient(0, 182, 0, 256);
  jawGrad.addColorStop(0, 'rgba(38, 22, 16, 0)');
  jawGrad.addColorStop(1, 'rgba(38, 22, 16, 0.24)');
  ctx.fillStyle = jawGrad;
  ctx.fillRect(0, 182, 256, 74);

  // Lips & mouth crease
  ctx.fillStyle = `rgba(${Math.max(0, r - 48)}, ${Math.max(0, g - 62)}, ${Math.max(0, b - 58)}, 0.86)`;
  ctx.beginPath();
  ctx.ellipse(128, 173, 15, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(72, 34, 28, 0.52)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(114, 173);
  ctx.quadraticCurveTo(128, 176, 142, 173);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a lifelike articulated human figure with realistic natural proportions (~1.72–1.84m),
 * multi-jointed elbows and knees, varied hairstyles/hijabs/headwear, natural faces,
 * bare skin forearms/hands or gloves, and everyday street clothing.
 */
export function buildHumanCharacter(
  appearance: HumanAppearance,
  textures: CairoTexturePack,
): BuiltHuman {
  const root = new THREE.Group();
  const outfitStyle = appearance.outfitStyle ?? (appearance.quilted ? 'puffer' : 'jacket');
  const isBareHands = appearance.bareHands ?? !appearance.gloveColor;

  // Ground contact shadow disc
  const shadowGeo = new THREE.CircleGeometry(0.42, 24);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMesh = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
    }),
  );
  shadowMesh.position.y = 0.03;
  root.add(shadowMesh);

  const faceTex = createFaceTexture(
    appearance.skinColor,
    appearance.facialHair ?? 'none',
    appearance.hairColor,
  );
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.54,
    metalness: 0.02,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: appearance.skinColor,
    roughness: 0.55,
    metalness: 0.02,
  });
  const jacketMat = new THREE.MeshPhysicalMaterial({
    color: appearance.jacketColor,
    roughness: outfitStyle === 'puffer' ? 0.65 : 0.78,
    metalness: 0.02,
    sheen: 0.24,
    sheenRoughness: 0.75,
    sheenColor: new THREE.Color(appearance.jacketColor).offsetHSL(0, -0.08, 0.1),
    bumpMap: outfitStyle === 'puffer' && appearance.quilted ? textures.jacketQuiltBump : null,
    bumpScale: outfitStyle === 'puffer' && appearance.quilted ? 0.01 : 0,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: appearance.pantsColor,
    roughness: 0.85,
    metalness: 0.02,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: appearance.shoeColor,
    roughness: 0.52,
    metalness: 0.08,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: 0xe6e4de,
    roughness: 0.78,
  });
  const handMat = isBareHands
    ? skinMat
    : new THREE.MeshStandardMaterial({
        color: appearance.gloveColor ?? 0x2a1014,
        roughness: 0.68,
        metalness: 0.04,
      });
  const hairMat = new THREE.MeshStandardMaterial({
    color: appearance.hairColor,
    roughness: 0.82,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: 0x181c24,
    roughness: 0.9,
  });

  // Hip pelvis pivot at y = 0.96 (realistic ~1.76m human waist height)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.96;
  root.add(torsoGroup);

  // Anatomical hip & pelvis bridge
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.138, 0.14, 18), pantsMat);
  pelvis.scale.set(1.06, 1.0, 0.72);
  pelvis.position.y = -0.04;
  torsoGroup.add(pelvis);

  // Sculpted tailored torso (shirt, hoodie, jacket, or coat)
  const coatGeo = buildTorsoGeometry(outfitStyle, Boolean(appearance.longCoat));
  const coatMesh = new THREE.Mesh(coatGeo, jacketMat);
  coatMesh.castShadow = true;
  coatMesh.receiveShadow = true;
  torsoGroup.add(coatMesh);

  if (outfitStyle === 'jacket' || outfitStyle === 'puffer') {
    const zip = new THREE.Mesh(
      new THREE.BoxGeometry(0.015, appearance.longCoat ? 0.72 : 0.54, 0.018),
      new THREE.MeshStandardMaterial({ color: 0x16171c, roughness: 0.35, metalness: 0.5 }),
    );
    zip.position.set(0, appearance.longCoat ? 0.18 : 0.28, 0.145);
    torsoGroup.add(zip);
  }

  // Optional hoodie hood draped around collar back
  if (outfitStyle === 'hoodie') {
    const hood = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.042, 10, 20), jacketMat);
    hood.rotation.x = Math.PI / 2 + 0.28;
    hood.position.set(0, 0.54, -0.038);
    torsoGroup.add(hood);
  }

  // Optional knit scarf
  if (appearance.scarfColor) {
    const scarfMat = new THREE.MeshStandardMaterial({ color: appearance.scarfColor, roughness: 0.88 });
    const collarWrap = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.034, 12, 24), scarfMat);
    collarWrap.rotation.x = Math.PI / 2;
    collarWrap.position.set(0, 0.585, 0.008);
    torsoGroup.add(collarWrap);
    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.24, 0.025), scarfMat);
    scarfTail.position.set(0.038, 0.42, 0.155);
    scarfTail.rotation.x = -0.06;
    scarfTail.rotation.z = -0.08;
    torsoGroup.add(scarfTail);
  }

  // Optional commuter backpack
  if (appearance.backpack) {
    const bpMat = new THREE.MeshStandardMaterial({
      color: appearance.backpackColor ?? 0x1c212c,
      roughness: 0.72,
      metalness: 0.12,
    });
    const bpMain = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.34, 0.13), bpMat);
    bpMain.position.set(0, 0.29, -0.175);
    bpMain.castShadow = true;
    torsoGroup.add(bpMain);
    const bpTop = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.13, 14), bpMat);
    bpTop.rotation.x = Math.PI / 2;
    bpTop.position.set(0, 0.44, -0.175);
    torsoGroup.add(bpTop);
    const bpPocket = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.16, 0.045),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 }),
    );
    bpPocket.position.set(0, 0.2, -0.245);
    torsoGroup.add(bpPocket);
  }

  // Natural anatomical human neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.12, 16), skinMat);
  neck.position.set(0, 0.61, 0.005);
  torsoGroup.add(neck);

  // Proportional human head group (cranial height ~0.23m)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.745, 0.012);
  torsoGroup.add(headGroup);

  const headGeo = new THREE.SphereGeometry(0.112, 28, 24);
  headGeo.rotateY(-Math.PI / 2);
  headGeo.scale(0.86, 1.08, 0.96);
  const headMesh = new THREE.Mesh(headGeo, faceMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Sculpted jawline & chin
  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 14), skinMat);
  chin.scale.set(0.95, 0.82, 1.02);
  chin.position.set(0, -0.068, 0.042);
  headGroup.add(chin);

  // Sculpted 3D beard contour if bearded
  if (appearance.facialHair === 'beard') {
    const beard = new THREE.Mesh(new THREE.SphereGeometry(0.082, 16, 12, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), hairMat);
    beard.scale.set(0.88, 0.95, 0.94);
    beard.position.set(0, -0.036, 0.022);
    headGroup.add(beard);
  }

  // Nose bridge & tip
  const noseBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.017, 0.048, 10), skinMat);
  noseBridge.position.set(0, 0.005, 0.1);
  noseBridge.rotation.x = -0.34;
  headGroup.add(noseBridge);
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 10, 10), skinMat);
  noseTip.scale.set(1.05, 0.82, 0.92);
  noseTip.position.set(0, -0.015, 0.112);
  headGroup.add(noseTip);

  // Ears
  const earGeo = new THREE.SphereGeometry(0.021, 10, 10);
  for (const ex of [-0.094, 0.094]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.scale.set(0.45, 1.18, 0.78);
    ear.position.set(ex, 0.003, -0.006);
    headGroup.add(ear);
  }

  // Realistic Eyes & Eyebrows
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ed, roughness: 0.22 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x261a12, roughness: 0.16 });
  for (const ex of [-0.034, 0.034]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0138, 12, 10), eyeWhiteMat);
    eye.scale.set(1.05, 0.78, 0.65);
    eye.position.set(ex, 0.02, 0.089);
    headGroup.add(eye);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0078, 10, 8), irisMat);
    iris.position.set(ex, 0.019, 0.098);
    headGroup.add(iris);

    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0052, 0.026, 4, 8), hairMat);
    brow.rotation.z = Math.PI / 2 + (ex < 0 ? 0.12 : -0.12);
    brow.position.set(ex, 0.045, 0.092);
    headGroup.add(brow);
  }

  if (appearance.glasses) {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x14171f, roughness: 0.16, metalness: 0.85 });
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: 0x0a1322,
      roughness: 0.05,
      metalness: 0.3,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 1.6,
    });
    for (const gx of [-0.034, 0.034]) {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.026, 0.014), lensMat);
      lens.position.set(gx, 0.019, 0.108);
      headGroup.add(lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.008, 0.012), frameMat);
    bridge.position.set(0, 0.026, 0.108);
    headGroup.add(bridge);
  }

  // Realistic Hairstyles, Hijabs, Caps & Beanies
  const resolvedHat = appearance.hatStyle ?? (appearance.beanie ? 'beanie' : 'none');
  const hairStyle = appearance.hairStyle ?? 'short';
  if (resolvedHat === 'beanie') {
    const beanie = new THREE.Mesh(
      new THREE.SphereGeometry(0.118, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
      capMat,
    );
    beanie.scale.set(0.9, 1.07, 1.02);
    beanie.position.set(0, 0.026, -0.01);
    beanie.rotation.x = -0.22;
    headGroup.add(beanie);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.102, 0.018, 10, 26), capMat);
    cuff.scale.set(0.92, 1.04, 1.0);
    cuff.rotation.x = Math.PI / 2 - 0.22;
    cuff.position.set(0, 0.034, -0.006);
    headGroup.add(cuff);
  } else if (resolvedHat === 'cap') {
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.118, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.54),
      capMat,
    );
    crown.scale.set(0.9, 1.04, 1.02);
    crown.position.set(0, 0.024, -0.006);
    headGroup.add(crown);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.114, 0.013, 18, 1, false, -0.8, 1.6), capMat);
    brim.position.set(0, 0.036, 0.074);
    brim.rotation.x = 0.12;
    headGroup.add(brim);
  } else if (resolvedHat === 'hijab') {
    const hijabMat = new THREE.MeshPhysicalMaterial({
      color: appearance.scarfColor ?? 0xd6bfa2,
      roughness: 0.78,
      sheen: 0.3,
    });
    const wrap = new THREE.Mesh(
      new THREE.SphereGeometry(0.122, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.74),
      hijabMat,
    );
    wrap.scale.set(0.92, 1.08, 1.04);
    wrap.position.set(0, 0.004, -0.014);
    wrap.rotation.x = -0.35;
    headGroup.add(wrap);
    const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.125, 0.2, 16), hijabMat);
    drape.position.set(0, -0.1, -0.015);
    headGroup.add(drape);
  } else {
    // Natural layered human hair
    const topCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.116, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.6),
      hairMat,
    );
    topCap.scale.set(0.9, 1.07, 1.04);
    topCap.position.set(0, 0.022, -0.012);
    topCap.rotation.x = -0.24;
    headGroup.add(topCap);

    if (hairStyle === 'wavy' || hairStyle === 'bob') {
      const backHair = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.095, hairStyle === 'bob' ? 0.12 : 0.08, 6, 12),
        hairMat,
      );
      backHair.position.set(0, -0.035, -0.042);
      headGroup.add(backHair);
    } else if (hairStyle === 'curly') {
      for (const [cx, cy, cz] of [
        [-0.05, 0.095, 0.03],
        [0.05, 0.095, 0.03],
        [0, 0.105, 0.01],
        [-0.075, 0.06, -0.02],
        [0.075, 0.06, -0.02],
      ]) {
        const curl = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), hairMat);
        curl.position.set(cx, cy, cz);
        headGroup.add(curl);
      }
    }
  }

  // Articulated Multi-Jointed Arms (Shoulder + Elbow Forearm + Human Hand)
  const isShortSleeveShirt = outfitStyle === 'shirt';
  const upperGeo = buildUpperArmGeometry(isShortSleeveShirt);
  const forearmGeo = buildForearmGeometry(isShortSleeveShirt);
  const forearmMat = isShortSleeveShirt ? skinMat : jacketMat;

  function buildArm(side: -1 | 1): { shoulder: THREE.Group; forearm: THREE.Group } {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.215, 0.49, 0.0);
    shoulder.rotation.z = side * 0.08;

    const upperMesh = new THREE.Mesh(upperGeo, jacketMat);
    upperMesh.castShadow = true;
    shoulder.add(upperMesh);

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.28, 0);
    forearm.rotation.x = -0.14;
    shoulder.add(forearm);

    const lowerMesh = new THREE.Mesh(forearmGeo, forearmMat);
    lowerMesh.castShadow = true;
    forearm.add(lowerMesh);

    // Wrist & natural bare human hand (or winter glove)
    const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.058, 6, 10), handMat);
    palm.scale.set(0.68, 1.0, 1.05);
    palm.position.set(0, -0.31, 0.012);
    palm.rotation.x = -0.12;
    forearm.add(palm);

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.036, 4, 8), handMat);
    thumb.position.set(-side * 0.018, -0.295, 0.042);
    thumb.rotation.x = -0.5;
    thumb.rotation.z = -side * 0.25;
    forearm.add(thumb);

    return { shoulder, forearm };
  }

  const leftArmBuilt = buildArm(-1);
  const rightArmBuilt = buildArm(1);
  torsoGroup.add(leftArmBuilt.shoulder, rightArmBuilt.shoulder);

  // Articulated Multi-Jointed Legs (Hip Thigh + Knee Shin + Natural Footwear)
  function buildLeg(side: -1 | 1): { hip: THREE.Group; knee: THREE.Group } {
    const hip = new THREE.Group();
    hip.position.set(side * 0.095, 0.94, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.46, 16), pantsMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.45, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.044, 0.44, 16), pantsMat);
    shin.position.y = -0.22;
    shin.castShadow = true;
    knee.add(shin);

    const shoeUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.125, 6, 12), shoeMat);
    shoeUpper.rotation.x = Math.PI / 2;
    shoeUpper.scale.set(0.95, 1.0, 0.72);
    shoeUpper.position.set(0, -0.448, 0.046);
    shoeUpper.castShadow = true;
    knee.add(shoeUpper);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.024, 0.215), soleMat);
    sole.position.set(0, -0.486, 0.044);
    knee.add(sole);

    return { hip, knee };
  }

  const leftLegBuilt = buildLeg(-1);
  const rightLegBuilt = buildLeg(1);
  root.add(leftLegBuilt.hip, rightLegBuilt.hip);

  // Realistic human stature (~1.72m–1.86m) with natural build variation
  const hScale = appearance.heightScale ?? 1.0;
  const bScale = appearance.buildScale ?? 1.0;
  root.scale.set(0.96 * bScale, 1.0 * hScale, 0.96 * bScale);

  return {
    root,
    headGroup,
    leftArm: leftArmBuilt.shoulder,
    rightArm: rightArmBuilt.shoulder,
    leftForearm: leftArmBuilt.forearm,
    rightForearm: rightArmBuilt.forearm,
    leftLeg: leftLegBuilt.hip,
    rightLeg: rightLegBuilt.hip,
    leftKnee: leftLegBuilt.knee,
    rightKnee: rightLegBuilt.knee,
    torsoGroup,
    gaitPhase: 0,
  };
}

/** Updates articulated elbow + knee gait animation synced smoothly to distance traveled. */
export function updateHumanAnimation(
  human: BuiltHuman,
  speedMs: number,
  dt: number,
  elapsed: number,
): void {
  const moving = speedMs > 0.2;
  if (moving) {
    human.gaitPhase += speedMs * dt * 1.45;
    const isSprinting = speedMs > 8.5;
    const strideAmp = Math.min(0.76, speedMs * 0.115);
    const swing = Math.sin(human.gaitPhase) * strideAmp;
    const oppSwing = -swing;

    human.leftLeg.rotation.x = swing;
    human.rightLeg.rotation.x = oppSwing;

    // Realistic knee bend on leg lift & recovery
    human.leftKnee.rotation.x = Math.max(0.04, -Math.cos(human.gaitPhase) * 0.45 + (isSprinting ? 0.35 : 0.18));
    human.rightKnee.rotation.x = Math.max(0.04, Math.cos(human.gaitPhase) * 0.45 + (isSprinting ? 0.35 : 0.18));

    // Arm counter-swing + natural forward elbow flexion
    human.leftArm.rotation.x = oppSwing * 0.78;
    human.rightArm.rotation.x = swing * 0.78;
    human.leftForearm.rotation.x = -(isSprinting ? 0.95 : 0.32) - Math.max(0, oppSwing) * 0.35;
    human.rightForearm.rotation.x = -(isSprinting ? 0.95 : 0.32) - Math.max(0, swing) * 0.35;
    human.leftArm.rotation.z = -0.07;
    human.rightArm.rotation.z = 0.07;

    human.torsoGroup.position.y = 0.96 + Math.abs(Math.cos(human.gaitPhase)) * (isSprinting ? 0.05 : 0.025);
    human.torsoGroup.rotation.x = Math.min(0.18, speedMs * 0.014);
  } else {
    const damp = 1 - Math.exp(-10 * dt);
    human.leftLeg.rotation.x *= 1 - damp;
    human.rightLeg.rotation.x *= 1 - damp;
    human.leftKnee.rotation.x *= 1 - damp;
    human.rightKnee.rotation.x *= 1 - damp;
    human.leftArm.rotation.x *= 1 - damp;
    human.rightArm.rotation.x *= 1 - damp;
    human.leftForearm.rotation.x += (-0.14 - human.leftForearm.rotation.x) * damp;
    human.rightForearm.rotation.x += (-0.14 - human.rightForearm.rotation.x) * damp;
    human.leftArm.rotation.z += (-0.08 - human.leftArm.rotation.z) * damp;
    human.rightArm.rotation.z += (0.08 - human.rightArm.rotation.z) * damp;
    human.torsoGroup.position.y = 0.96 + Math.sin(elapsed * 2.1) * 0.006;
    human.torsoGroup.rotation.x *= 1 - damp;
  }
}
