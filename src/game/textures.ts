import * as THREE from 'three';

export interface CairoTexturePack {
  asphaltMap: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  intersectionAsphalt: THREE.CanvasTexture;
  bridgeDeckMap: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  sidewalkBump: THREE.CanvasTexture;
  glassFacadeWarm: THREE.CanvasTexture;
  glassFacadeEmissive: THREE.CanvasTexture;
  diagridFacade: THREE.CanvasTexture;
  diagridEmissive: THREE.CanvasTexture;
  sandstoneFacade: THREE.CanvasTexture;
  sandstoneEmissive: THREE.CanvasTexture;
  residentialFacade: THREE.CanvasTexture;
  residentialEmissive: THREE.CanvasTexture;
  hotelFacade: THREE.CanvasTexture;
  hotelEmissive: THREE.CanvasTexture;
  cairoTowerLattice: THREE.CanvasTexture;
  licensePlate: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  jacketQuiltBump: THREE.CanvasTexture;
  cloudDomeMap: THREE.CanvasTexture;
  lampGlowSprite: THREE.CanvasTexture;
  museumFacade: THREE.CanvasTexture;
  tireTreadMap: THREE.CanvasTexture;
  tireTreadBump: THREE.CanvasTexture;
  sidewalkCurbMap: THREE.CanvasTexture;
  ficusLeafCard: THREE.CanvasTexture;
  jacarandaLeafCard: THREE.CanvasTexture;
  palmFrondCard: THREE.CanvasTexture;
  palmBarkMap: THREE.CanvasTexture;
  awningStripeMap: THREE.CanvasTexture;
  highwaySignGantryTex: THREE.CanvasTexture;
  snowflakeSprite: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createCairoTextures(renderer: THREE.WebGLRenderer): CairoTexturePack {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const created: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };

  // Seeded pseudo-random for deterministic crisp textures
  let seed = 918273;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // 1. High-Res 1024x512 Silky 6-Lane Dark Charcoal Cairo Boulevard Tarmac + Satin Roughness + Plain Intersection Blend Map
  const [asphC, actx] = makeCanvas(1024, 512);
  const [asphRC, arctx] = makeCanvas(1024, 512);
  actx.fillStyle = '#232730';
  actx.fillRect(0, 0, 1024, 512);
  arctx.fillStyle = '#d4d4d4';
  arctx.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 42000; i++) {
    const v = 25 + Math.floor(rand() * 24);
    actx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    actx.fillRect(rand() * 1024, rand() * 512, 2, 2);
  }
  // Save seamless un-striped asphalt for intersection aprons & smooth street blending
  const [intC, ictx] = makeCanvas(512, 512);
  ictx.drawImage(asphC, 0, 0, 512, 512, 0, 0, 512, 512);
  const intersectionAsphalt = track(finalizeTexture(intC, maxAniso, true, 1, 1));

  // Soft feathered tire-wear bands centered down all 6 wide driving lanes
  for (const laneCenter of [102, 260, 418, 606, 764, 922]) {
    const gTrack = actx.createLinearGradient(laneCenter - 42, 0, laneCenter + 42, 0);
    gTrack.addColorStop(0, 'rgba(12,14,18,0)');
    gTrack.addColorStop(0.5, 'rgba(10,12,16,0.22)');
    gTrack.addColorStop(1, 'rgba(12,14,18,0)');
    actx.fillStyle = gTrack;
    actx.fillRect(laneCenter - 42, 0, 84, 512);

    const gRough = arctx.createLinearGradient(laneCenter - 42, 0, laneCenter + 42, 0);
    gRough.addColorStop(0, 'rgba(212,212,212,0)');
    gRough.addColorStop(0.5, 'rgba(148,148,148,0.48)');
    gRough.addColorStop(1, 'rgba(212,212,212,0)');
    arctx.fillStyle = gRough;
    arctx.fillRect(laneCenter - 42, 0, 84, 512);
  }
  // Slight darkening along crisp paved shoulders
  for (const sx of [0, 994]) {
    actx.fillStyle = 'rgba(14, 17, 22, 0.34)';
    actx.fillRect(sx, 0, 30, 512);
  }
  // Crisp solid white outer shoulder lines
  actx.fillStyle = 'rgba(236, 230, 214, 0.85)';
  actx.fillRect(28, 0, 9, 512);
  actx.fillRect(987, 0, 9, 512);
  // Crisp double golden-amber center dividing lines
  actx.fillStyle = 'rgba(244, 188, 56, 0.94)';
  actx.fillRect(498, 0, 10, 512);
  actx.fillRect(516, 0, 10, 512);
  // Crisp dashed white lane dividers creating 3 generous lanes per direction!
  actx.fillStyle = 'rgba(244, 242, 236, 0.86)';
  for (let y = 16; y < 512; y += 102) {
    actx.fillRect(178, y, 8, 54);
    actx.fillRect(336, y, 8, 54);
    actx.fillRect(680, y, 8, 54);
    actx.fillRect(838, y, 8, 54);
  }
  // Directional white painted lane arrows (right-hand drive: right side points forward/up, left side opposite/down)
  const drawLaneArrow = (cx: number, cy: number, pointUp: boolean) => {
    actx.save();
    actx.translate(cx, cy);
    if (!pointUp) actx.rotate(Math.PI);
    actx.fillStyle = 'rgba(238, 236, 228, 0.78)';
    actx.beginPath();
    actx.moveTo(0, -34);
    actx.lineTo(18, -8);
    actx.lineTo(7, -8);
    actx.lineTo(7, 30);
    actx.lineTo(-7, 30);
    actx.lineTo(-7, -8);
    actx.lineTo(-18, -8);
    actx.closePath();
    actx.fill();
    actx.restore();
  };
  for (const lx of [102, 260, 418]) drawLaneArrow(lx, 256, false);
  for (const rx of [606, 764, 922]) drawLaneArrow(rx, 256, true);
  // Subtle dark tar hairline maintenance seams & micro asphalt aggregate patches for hyper-realism
  actx.strokeStyle = 'rgba(8, 10, 14, 0.56)';
  actx.lineWidth = 2.2;
  for (let s = 0; s < 7; s++) {
    let sx = 60 + rand() * 900;
    let sy = rand() * 512;
    actx.beginPath();
    actx.moveTo(sx, sy);
    for (let k = 0; k < 5; k++) {
      sx += (rand() - 0.5) * 46;
      sy += 24 + rand() * 28;
      actx.lineTo(sx, sy);
    }
    actx.stroke();
  }
  // White shoulder edge rumble ticks
  actx.fillStyle = 'rgba(220, 215, 200, 0.25)';
  for (let y = 0; y < 512; y += 24) {
    actx.fillRect(10, y, 14, 8);
    actx.fillRect(1000, y, 14, 8);
  }
  const asphaltMap = track(finalizeTexture(asphC, maxAniso, true, 1, 1));
  const asphaltRoughness = track(finalizeTexture(asphRC, maxAniso, false, 1, 1));

  const [asphBC, abctx] = makeCanvas(256, 256);
  abctx.fillStyle = '#808080';
  abctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8000; i++) {
    const v = 90 + Math.floor(rand() * 80);
    abctx.fillStyle = `rgb(${v},${v},${v})`;
    abctx.fillRect(rand() * 256, rand() * 256, 2, 2);
  }
  const asphaltBump = track(finalizeTexture(asphBC, maxAniso, false, 1, 1));

  // Wide bridge deck asphalt (weathered charcoal concrete shoulders + crisp amber/obsidian Cairo curbs)
  const [brC, brctx] = makeCanvas(1024, 512);
  brctx.drawImage(asphC, 0, 0);
  brctx.fillStyle = '#3b3e46';
  brctx.fillRect(0, 0, 44, 512);
  brctx.fillRect(980, 0, 44, 512);
  for (let y = 0; y < 512; y += 48) {
    brctx.fillStyle = (y / 48) % 2 === 0 ? '#dca838' : '#181a20';
    brctx.fillRect(36, y, 12, 48);
    brctx.fillRect(976, y, 12, 48);
  }
  const bridgeDeckMap = track(finalizeTexture(brC, maxAniso, true, 1, 1));

  // 2. Cairo Terracotta / Clay Brick Paver Sidewalk Texture
  const [swC, sctx] = makeCanvas(512, 512);
  sctx.fillStyle = '#6b4431';
  sctx.fillRect(0, 0, 512, 512);
  const brickW = 64;
  const brickH = 32;
  for (let y = 0; y < 512; y += brickH) {
    const shift = (y / brickH) % 2 === 0 ? 0 : brickW * 0.5;
    for (let x = -brickW; x < 512 + brickW; x += brickW) {
      const rx = (x + shift) % 512;
      const rVal = 135 + Math.floor(rand() * 45);
      const gVal = Math.floor(rVal * 0.55);
      const bVal = Math.floor(rVal * 0.35);
      sctx.fillStyle = `rgb(${rVal},${gVal},${bVal})`;
      sctx.fillRect(rx + 2, y + 2, brickW - 4, brickH - 4);
      // Dark mortar joint bevel
      sctx.strokeStyle = '#2d1a12';
      sctx.lineWidth = 2;
      sctx.strokeRect(rx + 2, y + 2, brickW - 4, brickH - 4);
    }
  }
  for (let i = 0; i < 5000; i++) {
    sctx.fillStyle = rand() > 0.5 ? 'rgba(255,230,200,0.06)' : 'rgba(20,10,5,0.14)';
    sctx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }
  const sidewalkMap = track(finalizeTexture(swC, maxAniso, true, 16, 16));

  const [swBC, sbctx] = makeCanvas(256, 256);
  sbctx.fillStyle = '#808080';
  sbctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const shift = (y / 16) % 2 === 0 ? 0 : 16;
    for (let x = 0; x < 256; x += 32) {
      sbctx.fillStyle = '#e2e2e2';
      sbctx.fillRect(((x + shift) % 256) + 1, y + 1, 30, 14);
      sbctx.fillStyle = '#222222';
      sbctx.strokeRect(((x + shift) % 256) + 1, y + 1, 30, 14);
    }
  }
  const sidewalkBump = track(finalizeTexture(swBC, maxAniso, false, 42, 42));

  // Helper to paint architectural facade albedo + emissive window maps
  function buildFacadePair(
    bgHex: string,
    frameHex: string,
    cols: number,
    rows: number,
    litChance: number,
    warmHue: [number, number, number],
    coolHue: [number, number, number],
    diagridOverlay = false,
  ): [THREE.CanvasTexture, THREE.CanvasTexture] {
    const [aC, a] = makeCanvas(512, 512);
    const [eC, e] = makeCanvas(512, 512);
    a.fillStyle = bgHex;
    a.fillRect(0, 0, 512, 512);
    e.fillStyle = '#000000';
    e.fillRect(0, 0, 512, 512);

    const cw = 512 / cols;
    const rh = 512 / rows;

    for (let r = 0; r < rows; r++) {
      // Subtle floor spandrel bands
      a.fillStyle = frameHex;
      a.fillRect(0, r * rh, 512, Math.max(3, rh * 0.22));
      const bandLit = rand() < 0.22; // occasional lit office floor band

      for (let c = 0; c < cols; c++) {
        const px = c * cw + cw * 0.14;
        const py = r * rh + rh * 0.26;
        const pw = cw * 0.72;
        const ph = rh * 0.62;
        const lit = bandLit ? rand() < 0.75 : rand() < litChance;
        if (lit) {
          const isWarm = rand() < 0.72;
          const base = isWarm ? warmHue : coolHue;
          const bright = 0.62 + rand() * 0.38;
          const rr = Math.floor(base[0] * bright);
          const gg = Math.floor(base[1] * bright);
          const bb = Math.floor(base[2] * bright);
          a.fillStyle = `rgb(${rr},${gg},${bb})`;
          a.fillRect(px, py, pw, ph);
          e.fillStyle = `rgb(${rr},${gg},${bb})`;
          e.fillRect(px, py, pw, ph);
          // subtle interior blind/desk shadow line
          e.fillStyle = 'rgba(0,0,0,0.26)';
          e.fillRect(px, py + ph * 0.58, pw, ph * 0.18);
        } else {
          // Deep crisp reflective architectural sky-tinted sapphire glass (reads rich in daylight!)
          const d = 24 + Math.floor(rand() * 20);
          const gg = a.createLinearGradient(px, py, px, py + ph);
          gg.addColorStop(0, `rgb(${d + 36},${d + 58},${d + 88})`);
          gg.addColorStop(0.55, `rgb(${d + 10},${d + 28},${d + 52})`);
          gg.addColorStop(1, `rgb(${d + 14},${d + 24},${d + 40})`);
          a.fillStyle = gg;
          a.fillRect(px, py, pw, ph);
          a.fillStyle = 'rgba(195, 226, 255, 0.14)';
          a.beginPath();
          a.moveTo(px, py + ph * 0.42);
          a.lineTo(px + pw, py);
          a.lineTo(px + pw, py + ph * 0.26);
          a.lineTo(px, py + ph * 0.66);
          a.closePath();
          a.fill();
        }
        // window mullion highlight
        a.fillStyle = 'rgba(255,255,255,0.06)';
        a.fillRect(px, py, 1.5, ph);
      }
    }

    if (diagridOverlay) {
      a.strokeStyle = 'rgba(218, 210, 198, 0.78)';
      a.lineWidth = 4.5;
      const step = 64;
      for (let i = -512; i < 1024; i += step) {
        a.beginPath();
        a.moveTo(i, 0);
        a.lineTo(i + 512, 512);
        a.stroke();

        a.beginPath();
        a.moveTo(i + 512, 0);
        a.lineTo(i, 512);
        a.stroke();
      }
    }

    return [
      track(finalizeTexture(aC, maxAniso, true, 1, 1)),
      track(finalizeTexture(eC, maxAniso, true, 1, 1)),
    ];
  }

  const [glassFacadeWarm, glassFacadeEmissive] = buildFacadePair(
    '#182330',
    '#273545',
    12,
    18,
    0.28,
    [255, 224, 165],
    [205, 228, 255],
    false,
  );
  const [diagridFacade, diagridEmissive] = buildFacadePair(
    '#10151c',
    '#1f2730',
    14,
    20,
    0.34,
    [255, 220, 152],
    [220, 232, 248],
    true,
  );
  const [sandstoneFacade, sandstoneEmissive] = buildFacadePair(
    '#6a5c49',
    '#524738',
    8,
    12,
    0.34,
    [255, 206, 130],
    [224, 210, 180],
    false,
  );
  const [residentialFacade, residentialEmissive] = buildFacadePair(
    '#5e5040',
    '#493e32',
    7,
    14,
    0.38,
    [255, 198, 120],
    [214, 206, 190],
    false,
  );
  const [hotelFacade, hotelEmissive] = buildFacadePair(
    '#272e38',
    '#39424f',
    10,
    16,
    0.42,
    [255, 220, 148],
    [205, 226, 248],
    false,
  );

  // 3. Cairo Tower Lotus Diamond Lattice Texture
  const [ctC, ct] = makeCanvas(512, 512);
  ct.fillStyle = '#3d3935';
  ct.fillRect(0, 0, 512, 512);
  ct.strokeStyle = '#d4c3a4';
  ct.lineWidth = 10;
  for (let i = -512; i <= 1024; i += 64) {
    ct.beginPath();
    ct.moveTo(i, 0);
    ct.lineTo(i + 512, 512);
    ct.stroke();
    ct.beginPath();
    ct.moveTo(i + 512, 0);
    ct.lineTo(i, 512);
    ct.stroke();
  }
  const cairoTowerLattice = track(finalizeTexture(ctC, maxAniso, true, 2, 4));

  // 4. Egyptian License Plate (authentic Cairo blue top bar + Arabic/Latin digits)
  const [lpC, lp] = makeCanvas(256, 96);
  lp.fillStyle = '#f2f3f5';
  lp.fillRect(0, 0, 256, 96);
  lp.fillStyle = '#1b64a8';
  lp.fillRect(0, 0, 256, 26);
  lp.fillStyle = '#ffffff';
  lp.font = 'bold 16px sans-serif';
  lp.textAlign = 'center';
  lp.fillText('EGYPT   مصر', 128, 19);
  lp.strokeStyle = '#1d2228';
  lp.lineWidth = 4;
  lp.strokeRect(3, 3, 250, 90);
  lp.fillStyle = '#15181c';
  lp.font = 'bold 42px monospace';
  lp.fillText('ق هـ ٨٤١', 128, 72);
  const licensePlate = track(finalizeTexture(lpC, maxAniso, true, 1, 1));
  licensePlate.wrapS = THREE.ClampToEdgeWrapping;
  licensePlate.wrapT = THREE.ClampToEdgeWrapping;

  // 5. Soft Radial Contact Shadow Disc
  const [csC, cs] = makeCanvas(128, 128);
  const grad = cs.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.34)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  cs.fillStyle = grad;
  cs.fillRect(0, 0, 128, 128);
  const contactShadow = track(finalizeTexture(csC, maxAniso, true, 1, 1));
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  // 6. Nile Water Ripple Bump Texture
  const [wnC, wn] = makeCanvas(256, 256);
  wn.fillStyle = '#808080';
  wn.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const w = 18 + rand() * 44;
    const h = 3 + rand() * 8;
    const lum = 92 + Math.floor(rand() * 76);
    wn.fillStyle = `rgba(${lum},${lum},${lum},0.28)`;
    wn.beginPath();
    wn.ellipse(x, y, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
    wn.fill();
  }
  const waterNormal = track(finalizeTexture(wnC, maxAniso, false, 10, 24));

  // 7. Quilted jacket bump map (gives realistic puffer jacket seams on player character!)
  const [jqC, jq] = makeCanvas(256, 256);
  jq.fillStyle = '#909090';
  jq.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 36) {
    const g = jq.createLinearGradient(0, y, 0, y + 36);
    g.addColorStop(0, '#444444');
    g.addColorStop(0.25, '#dcdcdc');
    g.addColorStop(0.5, '#f0f0f0');
    g.addColorStop(0.75, '#dcdcdc');
    g.addColorStop(1, '#444444');
    jq.fillStyle = g;
    jq.fillRect(0, y, 256, 36);
  }
  // center zipper seam
  jq.fillStyle = '#252525';
  jq.fillRect(124, 0, 8, 256);
  const jacketQuiltBump = track(finalizeTexture(jqC, maxAniso, false, 1, 1));

  // 8. Moody Drifting Sky Cloud Texture (creates cinematic cloud cover overhead when gazing up!)
  const [clC, cl] = makeCanvas(512, 512);
  cl.clearRect(0, 0, 512, 512);
  for (let i = 0; i < 65; i++) {
    const cx = rand() * 512;
    const cy = rand() * 512;
    const rad = 36 + rand() * 88;
    const gradC = cl.createRadialGradient(cx, cy, 4, cx, cy, rad);
    const a = 0.08 + rand() * 0.18;
    gradC.addColorStop(0, `rgba(195, 200, 212, ${a})`);
    gradC.addColorStop(0.55, `rgba(140, 146, 162, ${a * 0.55})`);
    gradC.addColorStop(1, 'rgba(110, 118, 134, 0)');
    cl.fillStyle = gradC;
    cl.beginPath();
    cl.arc(cx, cy, rad, 0, Math.PI * 2);
    cl.fill();
  }
  const cloudDomeMap = track(finalizeTexture(clC, maxAniso, true, 3, 2));

  // 9. Warm Radial Glow Sprite for streetlamps, bridge lights, and beacons
  const [lgC, lg] = makeCanvas(128, 128);
  const lgg = lg.createRadialGradient(64, 64, 3, 64, 64, 62);
  lgg.addColorStop(0, 'rgba(255, 240, 200, 0.92)');
  lgg.addColorStop(0.28, 'rgba(255, 198, 108, 0.52)');
  lgg.addColorStop(0.65, 'rgba(255, 160, 72, 0.14)');
  lgg.addColorStop(1, 'rgba(255, 140, 50, 0)');
  lg.fillStyle = lgg;
  lg.fillRect(0, 0, 128, 128);
  const lampGlowSprite = track(finalizeTexture(lgC, maxAniso, true, 1, 1));
  lampGlowSprite.wrapS = THREE.ClampToEdgeWrapping;
  lampGlowSprite.wrapT = THREE.ClampToEdgeWrapping;

  // 10. Neoclassical Egyptian Museum arched terracotta & stone facade
  const [muC, mu] = makeCanvas(512, 256);
  mu.fillStyle = '#8b4331';
  mu.fillRect(0, 0, 512, 256);
  // Subtle masonry horizontal courses
  mu.fillStyle = 'rgba(255, 224, 185, 0.08)';
  for (let y = 0; y < 256; y += 18) mu.fillRect(0, y, 512, 2);
  // Stone cornice top & dado base
  mu.fillStyle = '#c6b08e';
  mu.fillRect(0, 0, 512, 28);
  mu.fillRect(0, 212, 512, 44);
  // Rhythmic recessed arched gallery windows
  for (let x = 22; x < 500; x += 62) {
    mu.fillStyle = '#c9b492';
    mu.fillRect(x - 6, 56, 46, 134);
    mu.fillStyle = '#251c1a';
    mu.fillRect(x, 82, 34, 98);
    mu.beginPath();
    mu.arc(x + 17, 82, 17, Math.PI, 0);
    mu.fill();
    // Subtle warm gallery glow inside
    mu.fillStyle = 'rgba(255, 206, 130, 0.42)';
    mu.fillRect(x + 5, 92, 24, 82);
  }
  const museumFacade = track(finalizeTexture(muC, maxAniso, true, 2, 1));

  // 11. Grooved Radial Tire Tread + Bump (makes spinning tires clearly visible!)
  const [trC, tr] = makeCanvas(256, 256);
  const [trBC, trb] = makeCanvas(256, 256);
  tr.fillStyle = '#1b1e23';
  tr.fillRect(0, 0, 256, 256);
  trb.fillStyle = '#404040';
  trb.fillRect(0, 0, 256, 256);
  // Circumferential rain grooves
  tr.fillStyle = '#0c0d10';
  trb.fillStyle = '#181818';
  for (const gx of [46, 98, 152, 204]) {
    tr.fillRect(gx, 0, 10, 256);
    trb.fillRect(gx, 0, 10, 256);
  }
  // Angled shoulder tread blocks & sipes around the tire circumference
  for (let y = 0; y < 256; y += 22) {
    tr.fillStyle = '#2b3038';
    trb.fillStyle = '#e4e4e4';
    // Left shoulder lug
    tr.fillRect(6, y, 36, 14);
    trb.fillRect(6, y, 36, 14);
    // Center ribs
    tr.fillRect(60, (y + 6) % 256, 34, 15);
    trb.fillRect(60, (y + 6) % 256, 34, 15);
    tr.fillRect(112, y, 36, 15);
    trb.fillRect(112, y, 36, 15);
    tr.fillRect(166, (y + 8) % 256, 34, 15);
    trb.fillRect(166, (y + 8) % 256, 34, 15);
    // Right shoulder lug
    tr.fillRect(218, y, 32, 14);
    trb.fillRect(218, y, 32, 14);
    // Subtle lighter dust highlight across sipes so rolling is super crisp
    tr.fillStyle = 'rgba(135, 130, 122, 0.24)';
    tr.fillRect(6, y + 14, 244, 3);
  }
  const tireTreadMap = track(finalizeTexture(trC, maxAniso, true, 1, 3));
  const tireTreadBump = track(finalizeTexture(trBC, maxAniso, false, 1, 3));

  // 12. Authentic Cairo Painted Street Curbstone Strip (amber/charcoal granite kerb blocks)
  const [cbC, cb] = makeCanvas(512, 64);
  for (let x = 0; x < 512; x += 64) {
    const isAmber = (x / 64) % 2 === 0;
    cb.fillStyle = isAmber ? '#c99a3a' : '#2e3136';
    cb.fillRect(x, 0, 62, 64);
    cb.fillStyle = '#181a1e';
    cb.fillRect(x + 62, 0, 2, 64);
    // Stone speckle weathering
    for (let i = 0; i < 45; i++) {
      cb.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.16)';
      cb.fillRect(x + rand() * 60, rand() * 64, 3, 3);
    }
  }
  cb.fillStyle = 'rgba(255,255,255,0.14)';
  cb.fillRect(0, 0, 512, 5);
  const sidewalkCurbMap = track(finalizeTexture(cbC, maxAniso, true, 1, 1));

  // 13. Botanical Alpha-Cutout Ficus Leaf Cluster Card (replaces blocky rock trees!)
  const [flC, fl] = makeCanvas(256, 256);
  fl.clearRect(0, 0, 256, 256);
  // Subtle dark inner twigs
  fl.strokeStyle = '#3b2b1d';
  fl.lineWidth = 4;
  fl.beginPath();
  fl.moveTo(128, 224);
  fl.lineTo(128, 128);
  fl.lineTo(74, 80);
  fl.moveTo(128, 148);
  fl.lineTo(182, 92);
  fl.stroke();
  for (let i = 0; i < 110; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand()) * 94;
    const lx = 128 + Math.cos(ang) * rad;
    const ly = 126 + Math.sin(ang) * rad * 0.92;
    const depthNorm = rad / 94;
    const lw = 11 + rand() * 14;
    const lh = 18 + rand() * 18;
    const green = Math.floor(66 + depthNorm * 52 + rand() * 34);
    const red = Math.floor(green * (0.42 + rand() * 0.16));
    const blue = Math.floor(green * (0.30 + rand() * 0.1));
    fl.save();
    fl.translate(lx, ly);
    fl.rotate(ang + (rand() - 0.5) * 1.4);
    fl.fillStyle = `rgb(${red},${green},${blue})`;
    fl.beginPath();
    fl.ellipse(0, 0, lw * 0.5, lh * 0.5, 0, 0, Math.PI * 2);
    fl.fill();
    // Leaf midrib highlight
    fl.strokeStyle = `rgba(180, 215, 130, 0.25)`;
    fl.lineWidth = 1.2;
    fl.beginPath();
    fl.moveTo(0, -lh * 0.4);
    fl.lineTo(0, lh * 0.4);
    fl.stroke();
    fl.restore();
  }
  const ficusLeafCard = track(finalizeTexture(flC, maxAniso, true, 1, 1));
  ficusLeafCard.wrapS = THREE.ClampToEdgeWrapping;
  ficusLeafCard.wrapT = THREE.ClampToEdgeWrapping;

  // 14. Botanical Alpha-Cutout Cairo Purple Jacaranda Blossom Spray Card
  const [jlC, jl] = makeCanvas(256, 256);
  jl.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 120; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand()) * 96;
    const lx = 128 + Math.cos(ang) * rad;
    const ly = 126 + Math.sin(ang) * rad * 0.9;
    const isPetal = rand() < 0.84;
    jl.save();
    jl.translate(lx, ly);
    jl.rotate(rand() * Math.PI * 2);
    if (isPetal) {
      const lum = 0.72 + (rad / 96) * 0.32 + rand() * 0.16;
      const rr = Math.min(255, Math.floor(132 * lum));
      const gg = Math.min(255, Math.floor(72 * lum));
      const bb = Math.min(255, Math.floor(204 * lum));
      jl.fillStyle = `rgb(${rr},${gg},${bb})`;
      jl.beginPath();
      jl.ellipse(0, 0, 7 + rand() * 8, 10 + rand() * 11, 0, 0, Math.PI * 2);
      jl.fill();
    } else {
      jl.fillStyle = `rgb(48, ${96 + Math.floor(rand() * 34)}, 44)`;
      jl.beginPath();
      jl.ellipse(0, 0, 5, 13, 0, 0, Math.PI * 2);
      jl.fill();
    }
    jl.restore();
  }
  const jacarandaLeafCard = track(finalizeTexture(jlC, maxAniso, true, 1, 1));
  jacarandaLeafCard.wrapS = THREE.ClampToEdgeWrapping;
  jacarandaLeafCard.wrapT = THREE.ClampToEdgeWrapping;

  // 15. Feathery Pinnate Date Palm Frond Alpha-Cutout Texture
  const [pfC, pf] = makeCanvas(192, 512);
  pf.clearRect(0, 0, 192, 512);
  // Central woody green-brown stem spine
  pf.strokeStyle = '#4e5a2f';
  pf.lineWidth = 7;
  pf.beginPath();
  pf.moveTo(96, 510);
  pf.lineTo(96, 18);
  pf.stroke();
  // Individual sharp pinnate leaflets fanning symmetrically along stem
  for (let y = 32; y < 480; y += 11) {
    const t = (y - 32) / 448;
    const widthScale = Math.sin(Math.pow(1 - t, 0.72) * Math.PI * 0.92);
    const leafLen = Math.max(12, 84 * widthScale);
    const gVal = Math.floor(82 + (1 - t) * 44 + rand() * 24);
    const rVal = Math.floor(gVal * 0.46);
    const bVal = Math.floor(gVal * 0.28);
    pf.fillStyle = `rgb(${rVal},${gVal},${bVal})`;
    for (const side of [-1, 1]) {
      pf.beginPath();
      pf.moveTo(96, y);
      pf.quadraticCurveTo(96 + side * leafLen * 0.55, y - 16, 96 + side * leafLen, y - 28 + (rand() - 0.5) * 6);
      pf.quadraticCurveTo(96 + side * leafLen * 0.5, y - 5, 96, y + 6);
      pf.closePath();
      pf.fill();
    }
  }
  const palmFrondCard = track(finalizeTexture(pfC, maxAniso, true, 1, 1));
  palmFrondCard.wrapS = THREE.ClampToEdgeWrapping;
  palmFrondCard.wrapT = THREE.ClampToEdgeWrapping;

  // 16. Ringed Fibrous Date Palm Trunk Bark
  const [pbC, pb] = makeCanvas(128, 256);
  pb.fillStyle = '#5a412a';
  pb.fillRect(0, 0, 128, 256);
  for (let y = 0; y < 256; y += 14) {
    pb.fillStyle = '#3f2b19';
    pb.fillRect(0, y, 128, 4);
    pb.fillStyle = '#755638';
    pb.fillRect(0, y + 4, 128, 4);
    for (let x = 0; x < 128; x += 16) {
      pb.fillStyle = rand() > 0.5 ? '#684c32' : '#4a3320';
      pb.fillRect((x + ((y / 14) % 2) * 8) % 128, y + 4, 14, 9);
    }
  }
  const palmBarkMap = track(finalizeTexture(pbC, maxAniso, true, 1, 3));

  // 17. Striped Cairo Shopfront Awning Texture
  const [awC, aw] = makeCanvas(256, 64);
  const stripePalette = ['#9e2a2b', '#efe6d5'];
  for (let x = 0; x < 256; x += 24) {
    aw.fillStyle = stripePalette[(x / 24) % 2];
    aw.fillRect(x, 0, 24, 64);
  }
  aw.fillStyle = 'rgba(0,0,0,0.22)';
  aw.fillRect(0, 52, 256, 12);
  const awningStripeMap = track(finalizeTexture(awC, maxAniso, true, 2, 1));

  // 18. Cairo Overhead Highway Gantry Directional Signboard (bilingual Arabic + English)
  const [hgC, hg] = makeCanvas(512, 160);
  hg.fillStyle = '#0c5b3e';
  hg.fillRect(0, 0, 512, 160);
  hg.strokeStyle = '#f2f4f7';
  hg.lineWidth = 6;
  hg.strokeRect(6, 6, 500, 148);
  // Center lane divider line on board
  hg.fillStyle = '#e2e8f0';
  hg.fillRect(254, 14, 4, 132);
  // Left panel (Corniche / Zamalek)
  hg.fillStyle = '#ffffff';
  hg.textAlign = 'center';
  hg.font = 'bold 26px sans-serif';
  hg.fillText('الزمالك  •  التحرير', 128, 46);
  hg.font = 'bold 20px sans-serif';
  hg.fillStyle = '#fde68a';
  hg.fillText('ZAMALEK · TAHRIR', 128, 82);
  hg.fillStyle = '#ffffff';
  hg.font = 'bold 30px sans-serif';
  hg.fillText('↓   ↓', 128, 128);
  // Right panel (6th Oct Skyway / Downtown)
  hg.fillStyle = '#0f4c81';
  hg.fillRect(258, 10, 244, 140);
  hg.fillStyle = '#ffffff';
  hg.font = 'bold 26px sans-serif';
  hg.fillText('وسط البلد  •  6 أكتوبر', 380, 46);
  hg.font = 'bold 20px sans-serif';
  hg.fillStyle = '#fde68a';
  hg.fillText('DOWNTOWN · 6 OCT', 380, 82);
  hg.fillStyle = '#ffffff';
  hg.font = 'bold 30px sans-serif';
  hg.fillText('↓   ↓', 380, 128);
  const highwaySignGantryTex = track(finalizeTexture(hgC, maxAniso, true, 1, 1));
  highwaySignGantryTex.wrapS = THREE.ClampToEdgeWrapping;
  highwaySignGantryTex.wrapT = THREE.ClampToEdgeWrapping;

  // 19. Soft Crystalline Winter Snowflake Sprite Texture
  const [snC, sn] = makeCanvas(64, 64);
  const snGrad = sn.createRadialGradient(32, 32, 2, 32, 32, 30);
  snGrad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  snGrad.addColorStop(0.38, 'rgba(236, 246, 255, 0.88)');
  snGrad.addColorStop(0.72, 'rgba(210, 232, 255, 0.32)');
  snGrad.addColorStop(1, 'rgba(200, 226, 255, 0.0)');
  sn.fillStyle = snGrad;
  sn.fillRect(0, 0, 64, 64);
  // Crisp subtle 6-point crystal glint
  sn.strokeStyle = 'rgba(255, 255, 255, 0.58)';
  sn.lineWidth = 1.6;
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3;
    sn.beginPath();
    sn.moveTo(32 - Math.cos(a) * 20, 32 - Math.sin(a) * 20);
    sn.lineTo(32 + Math.cos(a) * 20, 32 + Math.sin(a) * 20);
    sn.stroke();
  }
  const snowflakeSprite = track(finalizeTexture(snC, maxAniso, true, 1, 1));
  snowflakeSprite.wrapS = THREE.ClampToEdgeWrapping;
  snowflakeSprite.wrapT = THREE.ClampToEdgeWrapping;

  return {
    asphaltMap,
    asphaltBump,
    asphaltRoughness,
    intersectionAsphalt,
    bridgeDeckMap,
    sidewalkMap,
    sidewalkBump,
    glassFacadeWarm,
    glassFacadeEmissive,
    diagridFacade,
    diagridEmissive,
    sandstoneFacade,
    sandstoneEmissive,
    residentialFacade,
    residentialEmissive,
    hotelFacade,
    hotelEmissive,
    cairoTowerLattice,
    licensePlate,
    contactShadow,
    waterNormal,
    jacketQuiltBump,
    cloudDomeMap,
    lampGlowSprite,
    museumFacade,
    tireTreadMap,
    tireTreadBump,
    sidewalkCurbMap,
    ficusLeafCard,
    jacarandaLeafCard,
    palmFrondCard,
    palmBarkMap,
    awningStripeMap,
    highwaySignGantryTex,
    snowflakeSprite,
    dispose: () => {
      for (const t of created) t.dispose();
    },
  };
}
