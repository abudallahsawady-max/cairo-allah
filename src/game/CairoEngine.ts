import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  CAIRO_LANDMARKS,
  DISTRICT_LABELS,
  findNearestLandmark,
  getDistrictAt,
  getNileEastBankX,
  getNileWestBankX,
  isPointInWater,
  PLAYER_SPAWN,
  TRAFFIC_ROUTES,
  type CairoLandmark,
  type DistrictId,
  type TrafficRoute,
} from './cairoMap';
import {
  BIG_HIT_SEVERITY_THRESHOLD,
  canEnterVehicle,
  computeGearInfo,
  formatClock24h,
  getCompassHeadingDeg,
  MAX_BIG_HITS_BEFORE_EXPLODE,
  resolvePedestrianTrafficCollision,
  resolveTrafficCollisions,
  resolveWorldCollisions,
  speedMsToKmh,
  stepVehiclePhysics,
  VEHICLE_CATALOG,
  type DriveMode,
  type Drivetrain,
  type KinematicActor,
  type VehicleConfig,
} from './physics';
import { createCairoTextures, type CairoTexturePack } from './textures';
import { buildCairoCity, type CairoCityBuild } from './models/cairoCity';
import {
  buildPlayerVehicle,
  buildTrafficVehicle,
  type BuiltVehicle,
  type TrafficArchetype,
  type VehicleCustomization,
} from './models/vehicles';
import {
  buildHumanCharacter,
  CAIRO_PEDESTRIAN_PALETTES,
  PLAYER_APPEARANCE,
  updateHumanAnimation,
  type BuiltHuman,
  type HumanAppearance,
} from './models/character';
import { CairoAudio } from './audio';

export type GameMode = 'title' | 'playing' | 'paused';
export type TimePresetId = 'twilight' | 'night' | 'golden' | 'day';
export type CameraPresetId = 'chase' | 'close' | 'hood' | 'skyline';
export type VirtualControlKey = 'forward' | 'backward' | 'left' | 'right' | 'boost' | 'handbrake' | 'up' | 'down';
export type GraphicsPreset = 'ultra' | 'balanced' | 'performance' | 'custom';
export type ViewDistanceTier = 'far' | 'medium' | 'near';
export type CrowdDensityTier = 'full' | 'medium' | 'low';
export type SnowDensityTier = 'full' | 'light' | 'off';

export interface OptimizationSettings {
  preset: GraphicsPreset;
  renderScale: 0.65 | 0.85 | 1.0;
  shadows: boolean;
  bloom: boolean;
  viewDistance: ViewDistanceTier;
  crowdDensity: CrowdDensityTier;
  snowDensity: SnowDensityTier;
}

export const OPTIMIZATION_PRESETS: Record<Exclude<GraphicsPreset, 'custom'>, OptimizationSettings> = {
  ultra: {
    preset: 'ultra',
    renderScale: 1.0,
    shadows: true,
    bloom: true,
    viewDistance: 'far',
    crowdDensity: 'full',
    snowDensity: 'full',
  },
  balanced: {
    preset: 'balanced',
    renderScale: 0.85,
    shadows: true,
    bloom: false,
    viewDistance: 'medium',
    crowdDensity: 'medium',
    snowDensity: 'light',
  },
  performance: {
    preset: 'performance',
    renderScale: 0.65,
    shadows: false,
    bloom: false,
    viewDistance: 'near',
    crowdDensity: 'low',
    snowDensity: 'off',
  },
};

export const DEFAULT_OPTIMIZATION_SETTINGS: OptimizationSettings = { ...OPTIMIZATION_PRESETS.ultra };

const ROAD_TOP_OFFSET = 0.125;
const BRIDGE_TOP_OFFSET = 0.14;

export interface HudSnapshot {
  mode: GameMode;
  inCar: boolean;
  canEnterCar: boolean;
  speedKmh: number;
  maxSpeedKmh: number;
  gearLabel: string;
  rpm: number;
  redlineRpm: number;
  impactFlash: number;
  clockText: string;
  clockMinutes: number;
  cyclePlaying: boolean;
  timePreset: TimePresetId;
  cameraPreset: CameraPresetId;
  vehicleIndex: number;
  vehicleName: string;
  drivetrain: Drivetrain;
  driveMode: DriveMode;
  tireGrip: number;
  slipAngleDeg: number;
  absActive: boolean;
  tcsActive: boolean;
  isDrifting: boolean;
  isBraking: boolean;
  brakePressure: number;
  lateralG: number;
  longitudinalG: number;
  wheelCompression: [number, number, number, number];
  snowEnabled: boolean;
  optimization: OptimizationSettings;
  vehicleCustom: VehicleCustomization;
  humanCustom: HumanAppearance;
  districtLabel: string;
  nearestLandmark: string;
  nearestLandmarkDist: number;
  waypointLandmarkId: string | null;
  headingDeg: number;
  distanceDrivenKm: number;
  topSpeedKmh: number;
  onBridgeName: string | null;
  muted: boolean;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  bigHits: number;
  maxBigHits: number;
  wrecked: boolean;
  respawnCountdown: number;
  flyMode: boolean;
}

export interface MinimapDynamicState {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  carX: number;
  carZ: number;
  inCar: boolean;
  traffic: Array<{ x: number; z: number; yaw: number }>;
  waypoint: { x: number; z: number; name: string } | null;
}

interface TrafficAgent {
  route: TrafficRoute;
  distAlong: number;
  segLengths: number[];
  totalLen: number;
  baseSpeed: number;
  currentSpeed: number;
  mesh: BuiltVehicle;
  x: number;
  y: number;
  z: number;
  yaw: number;
  radius: number;
  length: number;
  width: number;
  knockX: number;
  knockZ: number;
  knockVx: number;
  knockVz: number;
  yawKick: number;
  hitTimer: number;
}

interface PedestrianAgent {
  human: BuiltHuman;
  x: number;
  z: number;
  axis: 'z' | 'x';
  startPos: number;
  endPos: number;
  speed: number;
  dir: 1 | -1;
}

const TIME_CONFIGS: Record<
  TimePresetId,
  {
    clockMin: number;
    skyColor: number;
    fogColor: number;
    fogDensity: number;
    keyColor: number;
    keyIntensity: number;
    keyPos: [number, number, number];
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    exposure: number;
    facadeEmissive: number;
    lampColor: number;
    waterColor: number;
    headlightOpacity: number;
  }
> = {
  twilight: {
    clockMin: 18 * 60 + 25,
    skyColor: 0x3b3337,
    fogColor: 0x443a3c,
    fogDensity: 0.00145,
    keyColor: 0xffbc80,
    keyIntensity: 1.05,
    keyPos: [-180, 75, 110],
    hemiSky: 0x7b7589,
    hemiGround: 0x463a30,
    hemiIntensity: 0.68,
    exposure: 0.96,
    facadeEmissive: 0.92,
    lampColor: 0xffe4a8,
    waterColor: 0x1d3444,
    headlightOpacity: 0.72,
  },
  night: {
    clockMin: 0 * 60 + 51,
    skyColor: 0x11131a,
    fogColor: 0x14161e,
    fogDensity: 0.0016,
    keyColor: 0x8ea4d2,
    keyIntensity: 0.72,
    keyPos: [-120, 140, 80],
    hemiSky: 0x3b4868,
    hemiGround: 0x28211b,
    hemiIntensity: 0.72,
    exposure: 1.05,
    facadeEmissive: 1.35,
    lampColor: 0xffdf99,
    waterColor: 0x10202e,
    headlightOpacity: 0.88,
  },
  golden: {
    clockMin: 17 * 60 + 10,
    skyColor: 0xd99b6a,
    fogColor: 0xd09a6e,
    fogDensity: 0.0012,
    keyColor: 0xffbe7a,
    keyIntensity: 2.35,
    keyPos: [-220, 82, 95],
    hemiSky: 0xf4c89b,
    hemiGround: 0x6e5a47,
    hemiIntensity: 1.15,
    exposure: 1.12,
    facadeEmissive: 0.42,
    lampColor: 0xffebd0,
    waterColor: 0x3b6374,
    headlightOpacity: 0.25,
  },
  day: {
    clockMin: 13 * 60 + 15,
    skyColor: 0x89b7df,
    fogColor: 0xbdd1de,
    fogDensity: 0.00095,
    keyColor: 0xfff5e0,
    keyIntensity: 2.55,
    keyPos: [150, 210, 120],
    hemiSky: 0xc2def4,
    hemiGround: 0x8c7c66,
    hemiIntensity: 1.28,
    exposure: 1.08,
    facadeEmissive: 0.06,
    lampColor: 0x9aa2ab,
    waterColor: 0x266c8c,
    headlightOpacity: 0.0,
  },
};

function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class CairoEngine {
  private mount: HTMLElement;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private minimapCanvasRef: { current: HTMLCanvasElement | null };

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: CairoTexturePack;
  private city: CairoCityBuild;
  private audio = new CairoAudio();

  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;
  private skyDome: THREE.Mesh;
  private skyUniforms: {
    uZenith: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uGround: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uNightMix: { value: number };
    uTime: { value: number };
  };
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private dustPoints: THREE.Points;
  private snowPoints: THREE.Points;
  private snowPos: Float32Array;
  private snowVel: Float32Array;
  private snowCount = 1600;
  private activeSnowCount = 1600;
  private snowEnabled = true;
  private optimization: OptimizationSettings = { ...DEFAULT_OPTIMIZATION_SETTINGS };
  private activeTrafficCount = 88;
  private activePedCount = 120;
  private cloudDome: THREE.Mesh;
  private waypointBeam: THREE.Group;

  private playerCar: BuiltVehicle;
  private playerHuman: BuiltHuman;
  private vehicleIndex = 0;
  private driveMode: DriveMode = 'sport';
  private vehicleCustom: VehicleCustomization = {
    paintColor: undefined,
    rimStyle: 'chrome',
    spoiler: true,
    stance: 'stock',
    underglowColor: null,
  };
  private humanCustom: HumanAppearance = { ...PLAYER_APPEARANCE };
  private carState: KinematicActor;
  private humanState = { x: PLAYER_SPAWN.x + 2.5, y: 0, z: PLAYER_SPAWN.z, yaw: PLAYER_SPAWN.yaw, speed: 0 };

  private trafficAgents: TrafficAgent[] = [];
  private pedestrians: PedestrianAgent[] = [];

  private mode: GameMode = 'title';
  private inCar = true;
  private timePreset: TimePresetId = 'twilight';
  private cameraPreset: CameraPresetId = 'chase';
  private clockMinutes = TIME_CONFIGS.twilight.clockMin;
  private cyclePlaying = true;
  private _cSky = new THREE.Color();
  private _cFog = new THREE.Color();
  private _cKey = new THREE.Color();
  private _cHemiSky = new THREE.Color();
  private _cHemiGround = new THREE.Color();
  private _cWater = new THREE.Color();
  private _cLamp = new THREE.Color();
  private _cTmp = new THREE.Color();
  private waypointLandmark: CairoLandmark | null = null;
  private currentBridgeName: string | null = null;
  private distanceDrivenM = 0;
  private topSpeedKmh = 0;

  private keys = new Set<string>();
  private virtualControls = new Set<VirtualControlKey>();
  private dragActive = false;
  private dragLastX = 0;
  private dragLastY = 0;
  private camYawOffset = 0;
  private camPitchOffset = 0;

  private frameId = 0;
  private disposed = false;
  private lastTs = 0;
  private elapsed = 0;
  private hudTimer = 0;
  private footstepTimer = 0;
  private trauma = 0;
  private impactFlash = 0;
  private bigHits = 0;
  private hitCooldown = 0;
  private wrecked = false;
  private respawnTimer = 0;
  private explosionAge = 0;
  private explosionActive = false;
  private fireballMesh: THREE.Mesh;
  private shockwaveMesh: THREE.Mesh;
  private smokePoints: THREE.Points;
  private smokePos: Float32Array;
  private smokeVel: Float32Array;
  private smokeLife: Float32Array;
  private smokeMax = 48;
  private smokeEmitTimer = 0;
  private sparkPoints: THREE.Points;
  private sparkPos: Float32Array;
  private sparkVel: Float32Array;
  private sparkLife: Float32Array;
  private sparkMax = 80;

  // Scratch vectors to avoid per-frame allocations
  private _camTarget = new THREE.Vector3();
  private _camPos = new THREE.Vector3();
  private _camLook = new THREE.Vector3();

  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onResizeBound: () => void;
  private onBlurBound: () => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: () => void;
  private minimapRenderer: ((canvas: HTMLCanvasElement, state: MinimapDynamicState) => void) | null = null;

  constructor(
    mount: HTMLElement,
    onHudUpdate: (snap: HudSnapshot) => void,
    minimapCanvasRef: { current: HTMLCanvasElement | null },
    minimapRenderer: (canvas: HTMLCanvasElement, state: MinimapDynamicState) => void,
    startInPlayMode = false,
  ) {
    this.mount = mount;
    this.onHudUpdate = onHudUpdate;
    this.minimapCanvasRef = minimapCanvasRef;
    this.minimapRenderer = minimapRenderer;
    this.isSoftwareGl = detectSoftwareGl();

    // Renderer configured cleanly for both GPU & software WebGL
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(mount.clientWidth || window.innerWidth, mount.clientHeight || window.innerHeight);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'cairo-canvas');
    mount.appendChild(this.renderer.domElement);

    // Scene, Fog, Environment reflections
    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(TIME_CONFIGS.twilight.fogColor, TIME_CONFIGS.twilight.fogDensity);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(TIME_CONFIGS.twilight.skyColor);

    // Procedural outdoor Cairo skybox PMREM (vivid sky, bright horizon + crisp softbox bands for glossy clearcoat car reflections!)
    const envScene = new THREE.Scene();
    const envSkyGeo = new THREE.SphereGeometry(20, 24, 16);
    const envSkyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        void main() {
          float y = clamp(vDir.y, -1.0, 1.0);
          vec3 zenith = vec3(0.22, 0.48, 0.88);
          vec3 horizon = vec3(0.95, 0.84, 0.72);
          vec3 ground = vec3(0.22, 0.21, 0.20);
          vec3 col = y >= 0.0
            ? mix(horizon, zenith, pow(max(y, 0.0001), 0.52))
            : mix(horizon, ground, pow(max(-y, 0.0001), 0.5));
          float sunGlow = pow(max(dot(vDir, normalize(vec3(-0.6, 0.35, 0.5))), 0.0001), 16.0);
          float rimGlow = pow(max(dot(vDir, normalize(vec3(0.6, 0.45, -0.5))), 0.0001), 20.0);
          col += vec3(1.0, 0.92, 0.78) * sunGlow * 2.1;
          col += vec3(0.75, 0.9, 1.0) * rimGlow * 1.3;
          // Crisp overhead light strips for sharp glossy clearcoat hood/roof reflections
          float strip = smoothstep(0.55, 0.72, y) * smoothstep(0.25, 0.02, abs(vDir.x));
          col += vec3(0.85, 0.92, 1.0) * strip * 0.95;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    envScene.add(new THREE.Mesh(envSkyGeo, envSkyMat));
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(envScene, 0.03).texture;
    envSkyGeo.dispose();
    envSkyMat.dispose();
    pmrem.dispose();

    const vw = mount.clientWidth || window.innerWidth;
    const vh = Math.max(1, mount.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(56, vw / vh, 0.3, 2400);

    // Conditional GPU post-processing Bloom pipeline (skip on software WebGL for crisp speed)
    if (!this.isSoftwareGl) {
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(vw, vh), 0.32, 0.45, 0.86);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloom;
    }

    // Bright Multi-Directional 3-Light Rig (key shadow caster + cool opposite bounce fill + vivid hemisphere sky fill)
    this.hemiLight = new THREE.HemisphereLight(0xb2d4ff, 0x7e6b58, 1.32);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffdfb8, 2.2);
    this.keyLight.position.set(-180, 95, 110);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 20;
    this.keyLight.shadow.camera.far = 480;
    const d = 145;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.03;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(0xaad6ff, 0.85);
    this.fillLight.position.set(170, 125, -130);
    this.scene.add(this.fillLight);

    // Textures & Modern Cairo City
    this.textures = createCairoTextures(this.renderer);
    this.city = buildCairoCity(this.textures);
    this.scene.add(this.city.group);

    // Subtle floating dust / light motes echoing twilight atmosphere
    const moteCount = 260;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 420;
      motePos[i * 3 + 1] = 2 + Math.random() * 56;
      motePos[i * 3 + 2] = (Math.random() - 0.5) * 420;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0xf4ead8,
      map: this.textures.lampGlowSprite,
      size: 0.55,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(moteGeo, moteMat);
    this.scene.add(this.dustPoints);

    // Crystalline Cairo Snowfall Particle System (1,600 gently swirling flakes tracking player volume)
    this.snowPos = new Float32Array(this.snowCount * 3);
    this.snowVel = new Float32Array(this.snowCount * 3);
    for (let i = 0; i < this.snowCount; i++) {
      this.snowPos[i * 3] = PLAYER_SPAWN.x + (Math.random() - 0.5) * 220;
      this.snowPos[i * 3 + 1] = Math.random() * 68;
      this.snowPos[i * 3 + 2] = PLAYER_SPAWN.z + (Math.random() - 0.5) * 220;
      this.snowVel[i * 3] = (Math.random() - 0.5) * 2.4;
      this.snowVel[i * 3 + 1] = 5.4 + Math.random() * 4.6;
      this.snowVel[i * 3 + 2] = (Math.random() - 0.5) * 2.4;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPos, 3));
    const snowMat = new THREE.PointsMaterial({
      color: 0xf6fbff,
      map: this.textures.snowflakeSprite,
      size: 0.72,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.snowPoints = new THREE.Points(snowGeo, snowMat);
    this.snowPoints.frustumCulled = false;
    this.scene.add(this.snowPoints);

    // 3D Spark particle pool for realistic vehicle/wall impact bursts
    this.sparkPos = new Float32Array(this.sparkMax * 3);
    this.sparkVel = new Float32Array(this.sparkMax * 3);
    this.sparkLife = new Float32Array(this.sparkMax);
    for (let i = 0; i < this.sparkMax; i++) this.sparkPos[i * 3 + 1] = -999;
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
    const sparkMat = new THREE.PointsMaterial({
      color: 0xffc84a,
      size: 0.42,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    this.scene.add(this.sparkPoints);

    // Engine damage smoke particle pool (emits thick dark smoke when bigHits >= 2)
    this.smokePos = new Float32Array(this.smokeMax * 3);
    this.smokeVel = new Float32Array(this.smokeMax * 3);
    this.smokeLife = new Float32Array(this.smokeMax);
    for (let i = 0; i < this.smokeMax; i++) this.smokePos[i * 3 + 1] = -999;
    const smokeGeo = new THREE.BufferGeometry();
    smokeGeo.setAttribute('position', new THREE.BufferAttribute(this.smokePos, 3));
    const smokeMat = new THREE.PointsMaterial({
      color: 0x262930,
      size: 1.9,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.smokePoints = new THREE.Points(smokeGeo, smokeMat);
    this.scene.add(this.smokePoints);

    // 3D Explosion Fireball & Shockwave Ring
    this.fireballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 20, 16),
      new THREE.MeshBasicMaterial({
        color: 0xff6b1a,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.fireballMesh.visible = false;
    this.scene.add(this.fireballMesh);

    this.shockwaveMesh = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.14, 10, 36),
      new THREE.MeshBasicMaterial({
        color: 0xffd07a,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.shockwaveMesh.rotation.x = Math.PI / 2;
    this.shockwaveMesh.visible = false;
    this.scene.add(this.shockwaveMesh);

    // Procedural Rayleigh/Mie Sky Dome GLSL Shader (stars strictly gated to night uNightMix > 0.62!)
    this.skyUniforms = {
      uZenith: { value: new THREE.Color(0x1b2b52) },
      uHorizon: { value: new THREE.Color(0x6e4738) },
      uGround: { value: new THREE.Color(0x1a1e28) },
      uSunDir: { value: new THREE.Vector3(-0.7, 0.25, 0.4).normalize() },
      uSunColor: { value: new THREE.Color(0xffb673) },
      uNightMix: { value: 0.45 },
      uTime: { value: 0 },
    };
    const skyDomeGeo = new THREE.SphereGeometry(1950, 32, 20);
    const skyDomeMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uGround;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uNightMix;
        uniform float uTime;
        varying vec3 vWorldDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float up = max(dir.y, 0.0);
          float horizonBand = pow(max(1.0 - up, 0.0001), 5.2);
          vec3 col = dir.y >= 0.0
            ? mix(uZenith, uHorizon, horizonBand)
            : mix(uHorizon, uGround, clamp(-dir.y * 4.0, 0.0, 1.0));

          // Crisp atmospheric sun/moon glow + solar disc
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0001);
          col += uSunColor * pow(sunDot, 12.0) * 0.28 * (1.0 - uNightMix * 0.65);
          col += uSunColor * smoothstep(0.9965, 0.9992, sunDot) * 1.4;

          // Crisp pinpoint twinkling stars strictly visible ONLY in true night (zero stars in day or golden hour!)
          float starGate = smoothstep(0.62, 0.95, uNightMix) * smoothstep(0.08, 0.42, dir.y);
          if (starGate > 0.01) {
            vec2 starUv = vec2(atan(dir.z, dir.x) * 34.0, asin(clamp(dir.y, -1.0, 1.0)) * 46.0);
            vec2 grid = floor(starUv);
            vec2 gv = fract(starUv) - 0.5;
            float h = hash21(grid);
            if (h > 0.935) {
              vec2 jitter = (vec2(hash21(grid + 17.3), hash21(grid + 43.7)) - 0.5) * 0.56;
              float dist = length(gv - jitter);
              float starRadius = mix(0.035, 0.068, fract(h * 97.1));
              float point = smoothstep(starRadius, starRadius * 0.18, dist);
              float twinkle = 0.65 + 0.35 * sin(uTime * 2.4 + h * 180.0);
              vec3 starTint = mix(vec3(0.86, 0.92, 1.0), vec3(1.0, 0.93, 0.82), fract(h * 31.7));
              col += starTint * point * starGate * twinkle * 1.15;
            }
          }

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyDomeGeo, skyDomeMat);
    this.scene.add(this.skyDome);

    // Overhead Moody Drifting Cloud Dome (enhances dramatic night & dusk upward views!)
    const cloudGeo = new THREE.SphereGeometry(1420, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.48);
    const cloudMat = new THREE.MeshBasicMaterial({
      map: this.textures.cloudDomeMap,
      transparent: true,
      opacity: 0.34,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.cloudDome = new THREE.Mesh(cloudGeo, cloudMat);
    this.scene.add(this.cloudDome);

    // GPS Landmark Waypoint Beacon
    this.waypointBeam = new THREE.Group();
    const beamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 2.2, 160, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    beamMesh.position.y = 80;
    const beamRing = new THREE.Mesh(
      new THREE.TorusGeometry(6.5, 0.35, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
    );
    beamRing.rotation.x = Math.PI / 2;
    beamRing.position.y = 0.5;
    this.waypointBeam.add(beamMesh, beamRing);
    this.waypointBeam.visible = false;
    this.scene.add(this.waypointBeam);

    // Player Car & Realistic Human Driver (grounded strictly flush on road top surface!)
    this.carState = {
      x: PLAYER_SPAWN.x,
      y: 0,
      z: PLAYER_SPAWN.z,
      yaw: PLAYER_SPAWN.yaw,
      speed: 0,
      steerAngle: 0,
      pitch: 0,
      roll: 0,
      wheelSpin: 0,
      lateralSpeed: 0,
      yawRate: 0,
      heave: 0,
      heaveVel: 0,
      pitchVel: 0,
      rollVel: 0,
      wheelCompression: [0, 0, 0, 0],
      tireGrip: 1.0,
      slipAngleDeg: 0,
      absActive: false,
      tcsActive: false,
      isDrifting: false,
      lateralG: 0,
      longitudinalG: 0,
    };
    this.playerCar = buildPlayerVehicle(VEHICLE_CATALOG[this.vehicleIndex], this.textures, this.vehicleCustom);
    this.playerCar.root.position.set(this.carState.x, this.carState.y + ROAD_TOP_OFFSET, this.carState.z);
    this.playerCar.root.rotation.y = this.carState.yaw;
    this.scene.add(this.playerCar.root);

    this.playerHuman = buildHumanCharacter(this.humanCustom, this.textures);
    this.playerHuman.root.visible = false;
    this.scene.add(this.playerHuman.root);

    // Spawn Dense Authentic Cairo Traffic + Walking Pedestrians
    this.spawnTraffic();
    this.spawnPedestrians();
    this.applyTimePreset('twilight');

    if (startInPlayMode) {
      this.mode = 'playing';
      document.body.dataset.state = 'playing';
    } else {
      this.mode = 'title';
      document.body.dataset.state = 'title';
    }

    // Snap initial camera cleanly
    this.updateCamera(1.0);

    // Compile shaders upfront on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Input Listeners
    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onResizeBound = this.handleResize.bind(this);
    this.onBlurBound = () => {
      this.keys.clear();
      this.virtualControls.clear();
    };
    this.onPointerDownBound = this.handlePointerDown.bind(this);
    this.onPointerMoveBound = this.handlePointerMove.bind(this);
    this.onPointerUpBound = () => {
      this.dragActive = false;
    };

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('blur', this.onBlurBound);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);

    this.emitHud();
    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  private spawnTraffic(): void {
    const archetypes: TrafficArchetype[] = ['taxi', 'taxi', 'sedan', 'microbus', 'suv', 'sedan', 'coupe', 'bus'];
    const sedanColors = [0x2563eb, 0xf1f5f9, 0xdc2626, 0x0891b2, 0xf59e0b, 0x16a34a, 0xe11d48, 0x3b82f6];
    const suvColors = [0x1e3a5f, 0xf8fafc, 0x0f766e, 0x991b1b];

    let idx = 0;
    for (const route of TRAFFIC_ROUTES) {
      const segLengths: number[] = [];
      let totalLen = 0;
      for (let i = 0; i < route.points.length - 1; i++) {
        const len = Math.hypot(
          route.points[i + 1].x - route.points[i].x,
          route.points[i + 1].z - route.points[i].z,
        );
        segLengths.push(len);
        totalLen += len;
      }
      if (totalLen < 30) continue;

      const count = route.isElevated ? 3 : totalLen > 380 ? 5 : totalLen > 140 ? 3 : 2;
      for (let k = 0; k < count && this.trafficAgents.length < 88; k++) {
        const arch = route.isElevated && k === 0 ? 'taxi' : archetypes[idx % archetypes.length];
        const color =
          arch === 'taxi'
            ? 0xfcfcf8
            : arch === 'microbus'
              ? 0xf6efe2
              : arch === 'bus'
                ? 0x2563eb
                : arch === 'suv'
                  ? suvColors[idx % suvColors.length]
                  : arch === 'coupe'
                    ? 0xe11d2a
                    : sedanColors[idx % sedanColors.length];

        const mesh = buildTrafficVehicle(arch, color, this.textures);
        this.scene.add(mesh.root);

        const distAlong = ((k + 0.35) / count) * totalLen;
        const speedBase = (route.speedLimitKmh / 3.6) * (0.68 + ((idx * 19) % 10) * 0.032);
        const radius = arch === 'bus' ? 3.2 : arch === 'suv' ? 2.2 : arch === 'microbus' ? 2.15 : 1.95;
        const length = arch === 'bus' ? 10.2 : arch === 'microbus' ? 7.2 : arch === 'suv' ? 6.8 : 6.45;
        const width = arch === 'bus' ? 2.9 : arch === 'suv' ? 2.55 : arch === 'microbus' ? 2.45 : 2.32;
        const agent: TrafficAgent = {
          route,
          distAlong,
          segLengths,
          totalLen,
          baseSpeed: speedBase,
          currentSpeed: speedBase,
          mesh,
          x: 0,
          y: 0,
          z: 0,
          yaw: 0,
          radius,
          length,
          width,
          knockX: 0,
          knockZ: 0,
          knockVx: 0,
          knockVz: 0,
          yawKick: 0,
          hitTimer: 0,
        };
        this.positionTrafficAgent(agent);
        // Never park or spawn an AI vehicle right beside the player's starting showcase car
        if (Math.hypot(agent.x - PLAYER_SPAWN.x, agent.z - PLAYER_SPAWN.z) < 22) {
          agent.distAlong = (agent.distAlong + 34) % totalLen;
          this.positionTrafficAgent(agent);
        }
        this.trafficAgents.push(agent);
        idx++;
      }
    }
  }

  private positionTrafficAgent(a: TrafficAgent): void {
    const d = ((a.distAlong % a.totalLen) + a.totalLen) % a.totalLen;
    let rem = d;
    let seg = 0;
    while (seg < a.segLengths.length - 1 && rem > a.segLengths[seg]) {
      rem -= a.segLengths[seg];
      seg++;
    }
    const p0 = a.route.points[seg];
    const p1 = a.route.points[seg + 1] ?? p0;
    const e0 = a.route.elevations[seg] ?? 0;
    const e1 = a.route.elevations[seg + 1] ?? e0;
    const len = a.segLengths[seg] || 1;
    const t = Math.max(0, Math.min(1, rem / len));
    const dx = p1.x - p0.x;
    const dz = p1.z - p0.z;
    const yaw = Math.atan2(dx, dz);
    const rx = -(dz / len);
    const rz = dx / len;
    a.x = p0.x + dx * t + rx * a.route.laneOffset + a.knockX;
    a.z = p0.z + dz * t + rz * a.route.laneOffset + a.knockZ;
    a.y = e0 + (e1 - e0) * t;
    a.yaw = yaw + a.yawKick;
    const roadTop = a.y > 0.05 || a.route.isElevated ? BRIDGE_TOP_OFFSET : ROAD_TOP_OFFSET;
    a.mesh.root.position.set(a.x, a.y + roadTop, a.z);
    a.mesh.root.rotation.y = a.yaw;
  }

  private spawnPedestrians(): void {
    const spots: Array<{ x: number; z: number; axis: 'z' | 'x'; span: number }> = [];
    // Bustling Corniche East riverside café & promenade crowd (around spawn & Qasr El Nil)
    for (let i = 0; i < 28; i++) {
      const z = -260 + i * 19;
      spots.push({ x: getNileEastBankX(z) + 5.2 + (i % 3) * 0.95, z, axis: 'z', span: 28 });
    }
    // Inland Corniche sidewalk near skyscrapers & cafes
    for (let i = 0; i < 16; i++) {
      const z = -210 + i * 27;
      spots.push({ x: getNileEastBankX(z) + 43.0 + (i % 2) * 0.8, z, axis: 'z', span: 24 });
    }
    // Downtown Sherif Pasha / Ramses / Tahrir bustling sidewalks
    for (let i = 0; i < 14; i++) {
      const z = -140 + i * 22;
      spots.push({ x: i % 2 === 0 ? 182.2 : 205.5, z, axis: 'z', span: 26 });
    }
    for (let i = 0; i < 10; i++) {
      const x = 165 + i * 22;
      spots.push({ x, z: i % 2 === 0 ? 24.4 : 0.2, axis: 'x', span: 22 });
    }
    // Zamalek & West Bank Agouza Corniche strollers
    for (let i = 0; i < 14; i++) {
      const z = -190 + i * 28;
      const onZamalek = i < 6;
      spots.push({
        x: onZamalek ? -97.5 + (i % 2) * 1.4 : getNileWestBankX(z) - 5.4,
        z,
        axis: 'z',
        span: 24,
      });
    }

    spots.forEach((sp, i) => {
      const palette = CAIRO_PEDESTRIAN_PALETTES[i % CAIRO_PEDESTRIAN_PALETTES.length];
      const human = buildHumanCharacter(palette, this.textures);
      human.root.position.set(sp.x, 0.29, sp.z);
      this.scene.add(human.root);
      const center = sp.axis === 'z' ? sp.z : sp.x;
      this.pedestrians.push({
        human,
        x: sp.x,
        z: sp.z,
        axis: sp.axis,
        startPos: center - sp.span,
        endPos: center + sp.span,
        speed: 1.7 + (i % 5) * 0.36,
        dir: i % 2 === 0 ? 1 : -1,
      });
    });
  }

  private spawnImpactSparks(x: number, y: number, z: number, count = 18): void {
    let spawned = 0;
    for (let i = 0; i < this.sparkMax && spawned < count; i++) {
      if (this.sparkLife[i] <= 0) {
        this.sparkLife[i] = 0.28 + Math.random() * 0.35;
        this.sparkPos[i * 3] = x + (Math.random() - 0.5) * 0.4;
        this.sparkPos[i * 3 + 1] = y + (Math.random() - 0.5) * 0.3;
        this.sparkPos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.4;
        const ang = Math.random() * Math.PI * 2;
        const spd = 4 + Math.random() * 10;
        this.sparkVel[i * 3] = Math.cos(ang) * spd;
        this.sparkVel[i * 3 + 1] = 2.5 + Math.random() * 5.5;
        this.sparkVel[i * 3 + 2] = Math.sin(ang) * spd;
        spawned++;
      }
    }
  }

  // Public Controls wired to React Shell
  public startGame(): void {
    this.audio.unlock();
    this.mode = 'playing';
    document.body.dataset.state = 'playing';
    this.keys.clear();
    this.virtualControls.clear();
    this.camYawOffset = 0;
    this.camPitchOffset = 0;
    this.emitHud();
  }

  public setVirtualControl(key: VirtualControlKey, active: boolean): void {
    if (active) {
      this.audio.unlock();
      this.virtualControls.add(key);
    } else {
      this.virtualControls.delete(key);
    }
  }

  public toggleFlyMode(): void {
    this.carState.flyMode = !this.carState.flyMode;
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    if (this.mode === 'title') return;
    this.mode = paused ? 'paused' : 'playing';
    document.body.dataset.state = this.mode;
    if (paused) {
      this.keys.clear();
      this.virtualControls.clear();
    }
    this.emitHud();
  }

  public resetToCorniche(): void {
    this.carState = {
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
    this.bigHits = 0;
    this.hitCooldown = 0;
    this.wrecked = false;
    this.respawnTimer = 0;
    this.explosionActive = false;
    this.fireballMesh.visible = false;
    this.shockwaveMesh.visible = false;
    this.playerCar.root.visible = true;
    for (let i = 0; i < this.smokeMax; i++) {
      this.smokeLife[i] = 0;
      this.smokePos[i * 3 + 1] = -999;
    }
    (this.smokePoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    this.inCar = true;
    this.playerHuman.root.visible = false;
    this.camYawOffset = 0;
    this.camPitchOffset = 0;
    this.mode = 'playing';
    document.body.dataset.state = 'playing';
    this.emitHud();
  }

  private spawnSmokePuff(x: number, y: number, z: number): void {
    for (let i = 0; i < this.smokeMax; i++) {
      if (this.smokeLife[i] <= 0) {
        this.smokeLife[i] = 0.85 + Math.random() * 0.8;
        this.smokePos[i * 3] = x + (Math.random() - 0.5) * 0.7;
        this.smokePos[i * 3 + 1] = y + (Math.random() - 0.5) * 0.25;
        this.smokePos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.7;
        this.smokeVel[i * 3] = (Math.random() - 0.5) * 1.4;
        this.smokeVel[i * 3 + 1] = 3.2 + Math.random() * 2.4;
        this.smokeVel[i * 3 + 2] = (Math.random() - 0.5) * 1.4;
        return;
      }
    }
  }

  private triggerCarExplosion(): void {
    this.wrecked = true;
    this.respawnTimer = 2.3;
    this.explosionActive = true;
    this.explosionAge = 0;
    this.carState.speed = 0;
    this.playerCar.root.visible = false;

    const ex = this.carState.x;
    const ey = this.carState.y + 1.05;
    const ez = this.carState.z;
    this.fireballMesh.position.set(ex, ey, ez);
    this.fireballMesh.scale.setScalar(1.2);
    this.fireballMesh.visible = true;
    this.shockwaveMesh.position.set(ex, this.carState.y + 0.5, ez);
    this.shockwaveMesh.scale.setScalar(1.0);
    this.shockwaveMesh.visible = true;

    this.spawnImpactSparks(ex, ey, ez, 55);
    for (let i = 0; i < 16; i++) this.spawnSmokePuff(ex, ey + 0.6, ez);
    this.trauma = 1.0;
    this.impactFlash = 1.0;
    this.audio.playExplosion();
    this.emitHud();
  }

  public toggleInOutCar(): void {
    if (this.mode !== 'playing') return;
    this.audio.unlock();
    if (this.inCar) {
      // Exit vehicle beside driver door (left side relative to car forward)
      const leftX = Math.cos(this.carState.yaw);
      const leftZ = -Math.sin(this.carState.yaw);
      this.humanState.x = this.carState.x + leftX * 2.4;
      this.humanState.z = this.carState.z + leftZ * 2.4;
      this.humanState.y = this.carState.y;
      this.humanState.yaw = this.carState.yaw + 0.28;
      this.humanState.speed = 0;
      this.carState.speed = 0;
      this.carState.lateralSpeed = 0;
      this.carState.yawRate = 0;
      this.inCar = false;
      this.playerHuman.root.visible = true;
      this.playerHuman.root.position.set(
        this.humanState.x,
        this.humanState.y + (this.currentBridgeName ? BRIDGE_TOP_OFFSET : ROAD_TOP_OFFSET),
        this.humanState.z,
      );
      this.playerHuman.root.rotation.y = this.humanState.yaw;
      this.camYawOffset = 0;
      this.camPitchOffset = 0.08;
      this.audio.playDoorClick();
    } else if (canEnterVehicle(this.humanState.x, this.humanState.z, this.carState.x, this.carState.z, 6.0)) {
      this.inCar = true;
      this.playerHuman.root.visible = false;
      this.camYawOffset = 0;
      this.camPitchOffset = 0;
      this.audio.playDoorClick();
    }
    this.emitHud();
  }

  public setDriveMode(mode: DriveMode): void {
    this.driveMode = mode;
    this.emitHud();
  }

  public cycleDriveMode(): void {
    const order: DriveMode[] = ['comfort', 'sport', 'drift'];
    this.driveMode = order[(order.indexOf(this.driveMode) + 1) % order.length];
    this.emitHud();
  }

  public setSnowEnabled(enabled: boolean): void {
    this.snowEnabled = enabled;
    const nextDensity: SnowDensityTier = enabled
      ? this.optimization.snowDensity === 'off'
        ? 'light'
        : this.optimization.snowDensity
      : 'off';
    this.applyOptimizationSettings({ snowDensity: nextDensity });
  }

  public applyOptimizationSettings(
    partial: Partial<OptimizationSettings>,
    presetOverride?: Exclude<GraphicsPreset, 'custom'>,
  ): void {
    const next: OptimizationSettings = presetOverride
      ? { ...OPTIMIZATION_PRESETS[presetOverride] }
      : { ...this.optimization, ...partial, preset: partial.preset ?? 'custom' };
    this.optimization = next;

    // 1. Dynamic resolution pixel ratio scaling (immediate GPU fill-rate relief)
    const baseDpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const targetPr = Math.max(0.5, baseDpr * next.renderScale);
    if (Math.abs(this.renderer.getPixelRatio() - targetPr) > 0.01) {
      this.renderer.setPixelRatio(targetPr);
      this.handleResize();
    }

    // 2. Real-time directional shadow map toggle
    const allowShadows = next.shadows && !this.isSoftwareGl;
    if (this.renderer.shadowMap.enabled !== allowShadows) {
      this.renderer.shadowMap.enabled = allowShadows;
      this.keyLight.castShadow = allowShadows;
      this.renderer.shadowMap.needsUpdate = true;
    }

    // 3. View / draw distance & atmospheric fog horizon scale (keep skyDome/cloudDome cleanly inside far clip)
    const farDist = next.viewDistance === 'far' ? 2400 : next.viewDistance === 'medium' ? 1350 : 880;
    this.camera.far = farDist;
    this.camera.updateProjectionMatrix();
    const domeScale = Math.min(1, (farDist * 0.88) / 1950);
    this.skyDome.scale.setScalar(domeScale);
    this.cloudDome.scale.setScalar(domeScale);
    this.applyContinuousTimeOfDay(this.clockMinutes);

    // 4. Active traffic vehicles & sidewalk pedestrians density culling
    const trafficRatio = next.crowdDensity === 'full' ? 1 : next.crowdDensity === 'medium' ? 0.55 : 0.25;
    const pedRatio = next.crowdDensity === 'full' ? 1 : next.crowdDensity === 'medium' ? 0.5 : 0.2;
    this.activeTrafficCount = Math.max(4, Math.round(this.trafficAgents.length * trafficRatio));
    for (let i = 0; i < this.trafficAgents.length; i++) {
      this.trafficAgents[i].mesh.root.visible = i < this.activeTrafficCount;
    }
    this.activePedCount = Math.max(6, Math.round(this.pedestrians.length * pedRatio));
    for (let i = 0; i < this.pedestrians.length; i++) {
      this.pedestrians[i].human.root.visible = i < this.activePedCount;
    }

    // 5. Snow particle draw budget
    this.activeSnowCount = next.snowDensity === 'full' ? this.snowCount : next.snowDensity === 'light' ? 500 : 0;
    this.snowEnabled = this.activeSnowCount > 0;
    this.snowPoints.visible = this.snowEnabled;
    this.snowPoints.geometry.setDrawRange(0, this.activeSnowCount);

    this.emitHud();
  }

  public updateVehicleCustomization(partial: Partial<VehicleCustomization>): void {
    this.vehicleCustom = { ...this.vehicleCustom, ...partial };
    this.rebuildPlayerCar();
    this.emitHud();
  }

  public updateCharacterCustomization(partial: Partial<HumanAppearance>): void {
    this.humanCustom = { ...this.humanCustom, ...partial };
    const wasVisible = this.playerHuman.root.visible;
    this.scene.remove(this.playerHuman.root);
    this.playerHuman = buildHumanCharacter(this.humanCustom, this.textures);
    this.playerHuman.root.visible = wasVisible;
    this.playerHuman.root.position.set(
      this.humanState.x,
      this.humanState.y + (this.currentBridgeName ? BRIDGE_TOP_OFFSET : ROAD_TOP_OFFSET),
      this.humanState.z,
    );
    this.playerHuman.root.rotation.y = this.humanState.yaw;
    this.scene.add(this.playerHuman.root);
    this.emitHud();
  }

  private rebuildPlayerCar(): void {
    this.scene.remove(this.playerCar.root);
    this.playerCar = buildPlayerVehicle(VEHICLE_CATALOG[this.vehicleIndex], this.textures, this.vehicleCustom);
    this.playerCar.root.visible = !this.wrecked;
    this.playerCar.root.position.set(
      this.carState.x,
      this.carState.y + (this.currentBridgeName ? BRIDGE_TOP_OFFSET : ROAD_TOP_OFFSET),
      this.carState.z,
    );
    this.playerCar.root.rotation.y = this.carState.yaw;
    this.scene.add(this.playerCar.root);
    this.applyContinuousTimeOfDay(this.clockMinutes);
  }

  public cycleVehicle(nextIndex?: number): void {
    this.vehicleIndex =
      typeof nextIndex === 'number'
        ? ((nextIndex % VEHICLE_CATALOG.length) + VEHICLE_CATALOG.length) % VEHICLE_CATALOG.length
        : (this.vehicleIndex + 1) % VEHICLE_CATALOG.length;
    this.vehicleCustom = { ...this.vehicleCustom, paintColor: undefined };
    this.rebuildPlayerCar();
    this.emitHud();
  }

  public cycleCamera(): void {
    const order: CameraPresetId[] = ['chase', 'close', 'hood', 'skyline'];
    this.cameraPreset = order[(order.indexOf(this.cameraPreset) + 1) % order.length];
    this.camYawOffset = 0;
    this.camPitchOffset = this.cameraPreset === 'skyline' ? -0.45 : 0;
    this.emitHud();
  }

  public setCameraPreset(preset: CameraPresetId): void {
    this.cameraPreset = preset;
    this.camYawOffset = 0;
    this.camPitchOffset = preset === 'skyline' ? -0.45 : 0;
    this.emitHud();
  }

  public cycleTimePreset(preset?: TimePresetId): void {
    const order: TimePresetId[] = ['twilight', 'night', 'golden', 'day'];
    const target = preset ?? order[(order.indexOf(this.timePreset) + 1) % order.length];
    this.applyTimePreset(target);
    this.emitHud();
  }

  public setCyclePlaying(playing: boolean): void {
    this.cyclePlaying = playing;
    this.emitHud();
  }

  public setClockMinutes(minutes: number): void {
    this.clockMinutes = ((minutes % 1440) + 1440) % 1440;
    this.applyContinuousTimeOfDay(this.clockMinutes);
    this.emitHud();
  }

  private applyTimePreset(preset: TimePresetId): void {
    this.timePreset = preset;
    const cfg = TIME_CONFIGS[preset];
    this.clockMinutes = cfg.clockMin;
    this.applyContinuousTimeOfDay(this.clockMinutes);
  }

  /**
   * Smoothly interpolates sky, fog, sun/moon position & color, clouds, Nile water,
   * streetlamps, headlights, and glowing skyscraper windows across the full 24h cycle.
   */
  private applyContinuousTimeOfDay(minutes: number): void {
    const m = ((minutes % 1440) + 1440) % 1440;
    const h = m / 60;

    // Bright, crisp, vibrant 24h Cairo lighting & sky with clear visibility + rich snowy atmospheric fog!
    const keys = [
      { h: 0, sky: 0x162752, fog: 0x1f335c, key: 0xbcd8ff, ki: 1.05, fill: 0.72, hs: 0x5c7cb8, hg: 0x42362d, hi: 0.96, exp: 1.22, win: 1.65, wtr: 0x123e68, hl: 0.95, cloud: 0.5, halo: 0.94 },
      { h: 4.8, sky: 0x243668, fog: 0x3b4172, key: 0xc2d8ff, ki: 1.02, fill: 0.72, hs: 0x6f84bc, hg: 0x483830, hi: 0.95, exp: 1.2, win: 1.48, wtr: 0x164470, hl: 0.88, cloud: 0.48, halo: 0.86 },
      { h: 6.1, sky: 0xf48b78, fog: 0xf4aa90, key: 0xffbc7e, ki: 1.95, fill: 0.78, hs: 0xffbfa4, hg: 0x7b5d4c, hi: 1.18, exp: 1.18, win: 0.88, wtr: 0x2a668d, hl: 0.48, cloud: 0.44, halo: 0.52 },
      { h: 8.2, sky: 0x64bfff, fog: 0xdcf0ff, key: 0xfff0cc, ki: 2.75, fill: 0.92, hs: 0xd6eeff, hg: 0x9b866d, hi: 1.42, exp: 1.16, win: 0.16, wtr: 0x2292c4, hl: 0.05, cloud: 0.34, halo: 0.06 },
      { h: 12.8, sky: 0x44abff, fog: 0xc8e8ff, key: 0xfffdf2, ki: 2.95, fill: 0.98, hs: 0xc2e6ff, hg: 0xa8957c, hi: 1.54, exp: 1.15, win: 0.04, wtr: 0x1ea0d6, hl: 0.0, cloud: 0.28, halo: 0.0 },
      { h: 16.8, sky: 0xff985a, fog: 0xf2a67a, key: 0xffb65e, ki: 2.65, fill: 0.86, hs: 0xffc69a, hg: 0x7e604c, hi: 1.24, exp: 1.18, win: 0.78, wtr: 0x2e76a0, hl: 0.44, cloud: 0.46, halo: 0.45 },
      { h: 18.4, sky: 0x4d3c84, fog: 0x785086, key: 0xffaa74, ki: 1.62, fill: 0.78, hs: 0x9480c4, hg: 0x58443d, hi: 1.05, exp: 1.2, win: 1.42, wtr: 0x1e4e7a, hl: 0.84, cloud: 0.48, halo: 0.82 },
      { h: 20.0, sky: 0x182a58, fog: 0x223664, key: 0xbcd8ff, ki: 1.06, fill: 0.72, hs: 0x5c7cb8, hg: 0x42362d, hi: 0.96, exp: 1.22, win: 1.62, wtr: 0x123e68, hl: 0.95, cloud: 0.5, halo: 0.94 },
      { h: 24, sky: 0x162752, fog: 0x1f335c, key: 0xbcd8ff, ki: 1.05, fill: 0.72, hs: 0x5c7cb8, hg: 0x42362d, hi: 0.96, exp: 1.22, win: 1.65, wtr: 0x123e68, hl: 0.95, cloud: 0.5, halo: 0.94 },
    ];

    let a = keys[0];
    let b = keys[1];
    for (let i = 0; i < keys.length - 1; i++) {
      if (h >= keys[i].h && h <= keys[i + 1].h) {
        a = keys[i];
        b = keys[i + 1];
        break;
      }
    }
    const span = Math.max(0.01, b.h - a.h);
    const t = Math.max(0, Math.min(1, (h - a.h) / span));

    this._cSky.setHex(a.sky).lerp(this._cTmp.setHex(b.sky), t);
    this._cFog.setHex(a.fog).lerp(this._cTmp.setHex(b.fog), t);
    this._cKey.setHex(a.key).lerp(this._cTmp.setHex(b.key), t);
    this._cHemiSky.setHex(a.hs).lerp(this._cTmp.setHex(b.hs), t);
    this._cHemiGround.setHex(a.hg).lerp(this._cTmp.setHex(b.hg), t);
    this._cWater.setHex(a.wtr).lerp(this._cTmp.setHex(b.wtr), t);

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(this._cSky);
    } else {
      this.scene.background = this._cSky.clone();
    }
    this.fog.color.copy(this._cFog);
    const dayFactor = Math.max(0, Math.min(1, 1 - Math.abs(h - 12.5) / 7.5));
    const fogMult =
      this.optimization.viewDistance === 'near'
        ? 1.52
        : this.optimization.viewDistance === 'medium'
          ? 1.22
          : 1.0;
    // Noticeable crisp atmospheric fog haze that keeps foreground crystal clear & blends distant towers cleanly
    this.fog.density = (0.00215 - dayFactor * 0.00058) * fogMult;

    this.keyLight.color.copy(this._cKey);
    this.keyLight.intensity = a.ki + (b.ki - a.ki) * t;
    this.fillLight.intensity = a.fill + (b.fill - a.fill) * t;
    // Continuous 24h orbital sun/moon arc so shadows & sky disc glide seamlessly during the 30-second cycle
    if (h >= 5.5 && h <= 18.8) {
      const sunAngle = ((h - 5.5) / 13.3) * Math.PI;
      this.keyLight.position.set(Math.cos(sunAngle) * 240, Math.max(28, Math.sin(sunAngle) * 225), 95);
    } else {
      const nightElapsed = h > 18.8 ? h - 18.8 : h + (24 - 18.8);
      const moonAngle = (nightElapsed / 10.7) * Math.PI;
      this.keyLight.position.set(-Math.cos(moonAngle) * 190, Math.max(48, Math.sin(moonAngle) * 165), -85);
    }

    this.hemiLight.color.copy(this._cHemiSky);
    this.hemiLight.groundColor.copy(this._cHemiGround);
    this.hemiLight.intensity = a.hi + (b.hi - a.hi) * t;
    this.renderer.toneMappingExposure = a.exp + (b.exp - a.exp) * t;

    const winGlow = a.win + (b.win - a.win) * t;
    for (const mat of this.city.emissiveFacadeMaterials) {
      mat.emissiveIntensity = winGlow;
    }
    for (const mat of this.city.apartmentGlowMaterials) {
      mat.emissiveIntensity = 0.52 + winGlow * 0.72;
    }

    const nightMix = h >= 19.6 || h < 5.2 ? 1.0 : h > 17.6 ? (h - 17.6) / 2.0 : h < 6.8 ? 1.0 - (h - 5.2) / 1.6 : 0.0;
    this.skyUniforms.uZenith.value.copy(this._cSky);
    this.skyUniforms.uHorizon.value.copy(this._cFog).lerp(this._cKey, 0.28);
    this.skyUniforms.uGround.value.copy(this._cHemiGround);
    this.skyUniforms.uSunDir.value.copy(this.keyLight.position).normalize();
    this.skyUniforms.uSunColor.value.copy(this._cKey);
    this.skyUniforms.uNightMix.value = nightMix;

    const wu = this.city.waterMaterial.uniforms;
    wu.uDeepColor.value.copy(this._cWater);
    wu.uSkyColor.value.copy(this._cSky);
    wu.uHorizonColor.value.copy(this.skyUniforms.uHorizon.value);
    wu.uSunDir.value.copy(this.skyUniforms.uSunDir.value);
    wu.uSunColor.value.copy(this._cKey);
    wu.uFogColor.value.copy(this._cFog);
    wu.uFogDensity.value = this.fog.density;

    this._cLamp.setHex(winGlow > 0.35 ? 0xffe2a2 : 0x9aa2ab);
    this.city.lampBulbMaterial.color.copy(this._cLamp);
    this.city.lampHaloMaterial.opacity = a.halo + (b.halo - a.halo) * t;
    (this.dustPoints.material as THREE.PointsMaterial).opacity = nightMix * 0.14;
    (this.cloudDome.material as THREE.MeshBasicMaterial).opacity = a.cloud + (b.cloud - a.cloud) * t;

    if (this.playerCar.headlightGlow) {
      (this.playerCar.headlightGlow.material as THREE.MeshBasicMaterial).opacity = a.hl + (b.hl - a.hl) * t;
    }

    if (h >= 19.5 || h < 5.5) this.timePreset = 'night';
    else if (h >= 17.8) this.timePreset = 'twilight';
    else if (h >= 16.0 || h < 7.5) this.timePreset = 'golden';
    else this.timePreset = 'day';
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHud();
  }

  public setWaypoint(landmarkId: string | null): void {
    if (!landmarkId) {
      this.waypointLandmark = null;
      this.waypointBeam.visible = false;
    } else {
      const lm = CAIRO_LANDMARKS.find((l) => l.id === landmarkId) ?? null;
      this.waypointLandmark = lm;
      if (lm) {
        this.waypointBeam.position.set(lm.x, 0, lm.z);
        this.waypointBeam.visible = true;
      }
    }
    this.emitHud();
  }

  public fastTravelToLandmark(landmarkId: string): void {
    const lm = CAIRO_LANDMARKS.find((l) => l.id === landmarkId);
    if (!lm) return;
    this.carState.x = lm.fastTravel.x;
    this.carState.z = lm.fastTravel.z;
    this.carState.y = lm.fastTravel.elevated ? 12.6 : 0;
    this.carState.yaw = lm.fastTravel.yaw;
    this.carState.speed = 0;
    this.inCar = true;
    this.playerHuman.root.visible = false;
    this.setWaypoint(landmarkId);
    this.camYawOffset = 0;
    this.camPitchOffset = 0;
    this.playerCar.root.position.set(this.carState.x, this.carState.y, this.carState.z);
    this.playerCar.root.rotation.set(0, this.carState.yaw, 0);
    const fx = Math.sin(this.carState.yaw);
    const fz = Math.cos(this.carState.yaw);
    this.camera.position.set(this.carState.x - fx * 9.3, this.carState.y + 3.22, this.carState.z - fz * 9.3);
    this._camTarget.set(this.carState.x + fx * 15, this.carState.y + 1.55, this.carState.z + fz * 15);
    this.camera.lookAt(this._camTarget);
    this.keyLight.target.position.set(this.carState.x, 0, this.carState.z);
    this.keyLight.target.updateMatrixWorld();
    this.mode = 'playing';
    document.body.dataset.state = 'playing';
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.emitHud();
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    if (this.mode === 'title' && (code === 'Enter' || code === 'Space')) {
      this.startGame();
      return;
    }
    if (e.repeat) {
      this.keys.add(code);
      return;
    }
    this.keys.add(code);

    if (code === 'Escape' || code === 'KeyP') {
      if (this.mode === 'playing') this.setPaused(true);
      else if (this.mode === 'paused') this.setPaused(false);
    } else if (code === 'KeyX' || code === 'KeyF') {
      this.toggleInOutCar();
    } else if (code === 'KeyC') {
      this.cycleCamera();
    } else if (code === 'KeyT') {
      this.cycleTimePreset();
    } else if (code === 'KeyV') {
      this.cycleVehicle();
    } else if (code === 'KeyG') {
      this.cycleDriveMode();
    } else if (code === 'KeyH') {
      this.audio.unlock();
      this.audio.playHorn();
    } else if (code === 'KeyU') {
      this.toggleMute();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handlePointerDown(e: PointerEvent): void {
    this.dragActive = true;
    this.dragLastX = e.clientX;
    this.dragLastY = e.clientY;
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.dragActive || this.mode !== 'playing') return;
    const dx = e.clientX - this.dragLastX;
    const dy = e.clientY - this.dragLastY;
    this.dragLastX = e.clientX;
    this.dragLastY = e.clientY;
    this.camYawOffset -= dx * 0.006;
    this.camPitchOffset = Math.max(-0.95, Math.min(0.65, this.camPitchOffset + dy * 0.005));
  }

  private renderCurrentFrame(): void {
    if (this.composer && this.optimization.bloom) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private handleResize(): void {
    const w = this.mount.clientWidth || window.innerWidth;
    const h = Math.max(1, this.mount.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) this.composer.setSize(w, h);
    if (this.bloomPass) this.bloomPass.setSize(w, h);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (st === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private loop(ts: number): void {
    if (this.disposed) return;
    const rawDt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsed += dt;

    if (this.mode !== 'paused') {
      this.tickSimulation(dt);
    }

    this.renderCurrentFrame();

    // Update circular vector minimap canvas directly (zero React re-render overhead!)
    const mmCanvas = this.minimapCanvasRef.current;
    if (mmCanvas && this.minimapRenderer && this.mode !== 'title') {
      this.minimapRenderer(mmCanvas, {
        playerX: this.inCar ? this.carState.x : this.humanState.x,
        playerZ: this.inCar ? this.carState.z : this.humanState.z,
        playerYaw: this.inCar ? this.carState.yaw : this.humanState.yaw,
        carX: this.carState.x,
        carZ: this.carState.z,
        inCar: this.inCar,
        traffic: this.trafficAgents.map((a) => ({ x: a.x, z: a.z, yaw: a.yaw })),
        waypoint: this.waypointLandmark
          ? { x: this.waypointLandmark.x, z: this.waypointLandmark.z, name: this.waypointLandmark.name }
          : null,
      });
    }

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.loop(performance.now()));
    } else {
      this.frameId = requestAnimationFrame((nextTs) => this.loop(nextTs));
    }
  }

  private tickSimulation(dt: number): void {
    // Advance GLSL Nile water shader, GLSL sky twinkling stars, clouds, motes & aviation beacons
    this.city.waterMaterial.uniforms.uTime.value = this.elapsed;
    this.skyUniforms.uTime.value = this.elapsed;
    this.textures.cloudDomeMap.offset.x += dt * 0.004;
    this.dustPoints.position.y = Math.sin(this.elapsed * 0.3) * 1.4;
    this.skyDome.position.copy(this.camera.position);
    this.cloudDome.position.copy(this.camera.position);
    if (this.cyclePlaying && this.mode === 'playing') {
      // Exact 0.5-minute (30 real seconds) full 24h day-night cycle: 1440 game min / 30s = 48 min/s!
      this.clockMinutes = (this.clockMinutes + dt * 48) % 1440;
      this.applyContinuousTimeOfDay(this.clockMinutes);
    }

    // Update falling snow crystals centered in a 220m box around camera
    if (this.snowEnabled && this.activeSnowCount > 0) {
      const cx = this.camera.position.x;
      const cz = this.camera.position.z;
      for (let i = 0; i < this.activeSnowCount; i++) {
        const i3 = i * 3;
        this.snowPos[i3] += (this.snowVel[i3] + Math.sin(this.elapsed * 1.3 + i) * 1.2) * dt;
        this.snowPos[i3 + 1] -= this.snowVel[i3 + 1] * dt;
        this.snowPos[i3 + 2] += (this.snowVel[i3 + 2] + Math.cos(this.elapsed * 1.1 + i * 0.7) * 1.1) * dt;

        if (this.snowPos[i3 + 1] < 0.15) {
          this.snowPos[i3 + 1] = 64 + Math.random() * 8;
          this.snowPos[i3] = cx + (Math.random() - 0.5) * 220;
          this.snowPos[i3 + 2] = cz + (Math.random() - 0.5) * 220;
        } else {
          if (this.snowPos[i3] - cx > 110) this.snowPos[i3] -= 220;
          else if (this.snowPos[i3] - cx < -110) this.snowPos[i3] += 220;
          if (this.snowPos[i3 + 2] - cz > 110) this.snowPos[i3 + 2] -= 220;
          else if (this.snowPos[i3 + 2] - cz < -110) this.snowPos[i3 + 2] += 220;
        }
      }
      (this.snowPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    const beaconOn = Math.sin(this.elapsed * 2.8) > 0.25;
    for (const bc of this.city.beacons) bc.visible = beaconOn;

    // Cycle intersection traffic lights smoothly (Green -> Amber -> Red)
    for (const sig of this.city.trafficSignalGroups) {
      const cyc = (this.elapsed * 0.45 + sig.phase) % 10;
      const isGreen = cyc < 4.5;
      const isAmber = cyc >= 4.5 && cyc < 5.5;
      const isRed = cyc >= 5.5;
      (sig.green.material as THREE.MeshBasicMaterial).color.setHex(isGreen ? 0x22c55e : 0x0b3a1d);
      (sig.amber.material as THREE.MeshBasicMaterial).color.setHex(isAmber ? 0xf59e0b : 0x3b2c0a);
      (sig.red.material as THREE.MeshBasicMaterial).color.setHex(isRed ? 0xff2b2b : 0x3d0d0d);
    }

    // Advance 3D spark particles with gravity
    let sparksDirty = false;
    for (let i = 0; i < this.sparkMax; i++) {
      if (this.sparkLife[i] > 0) {
        this.sparkLife[i] -= dt;
        this.sparkVel[i * 3 + 1] -= 18 * dt;
        this.sparkPos[i * 3] += this.sparkVel[i * 3] * dt;
        this.sparkPos[i * 3 + 1] += this.sparkVel[i * 3 + 1] * dt;
        this.sparkPos[i * 3 + 2] += this.sparkVel[i * 3 + 2] * dt;
        if (this.sparkLife[i] <= 0 || this.sparkPos[i * 3 + 1] < 0) {
          this.sparkLife[i] = 0;
          this.sparkPos[i * 3 + 1] = -999;
        }
        sparksDirty = true;
      }
    }
    if (sparksDirty) {
      (this.sparkPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // Advance rising dark smoke particles
    let smokeDirty = false;
    for (let i = 0; i < this.smokeMax; i++) {
      if (this.smokeLife[i] > 0) {
        this.smokeLife[i] -= dt;
        this.smokePos[i * 3] += this.smokeVel[i * 3] * dt;
        this.smokePos[i * 3 + 1] += this.smokeVel[i * 3 + 1] * dt;
        this.smokePos[i * 3 + 2] += this.smokeVel[i * 3 + 2] * dt;
        if (this.smokeLife[i] <= 0) {
          this.smokeLife[i] = 0;
          this.smokePos[i * 3 + 1] = -999;
        }
        smokeDirty = true;
      }
    }
    if (smokeDirty) {
      (this.smokePoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // Advance explosion fireball & shockwave ring animation
    if (this.explosionActive) {
      this.explosionAge += dt;
      const t = Math.min(1, this.explosionAge / 1.15);
      this.fireballMesh.scale.setScalar(1.2 + t * 9.5);
      (this.fireballMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - t) * 0.92);
      this.shockwaveMesh.scale.setScalar(1.0 + t * 18.0);
      (this.shockwaveMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - t) * 0.85);
      if (t >= 1) {
        this.explosionActive = false;
        this.fireballMesh.visible = false;
        this.shockwaveMesh.visible = false;
      }
    }

    this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    this.impactFlash = Math.max(0, this.impactFlash - dt * 2.2);

    for (const b of this.city.boats) {
      b.mesh.position.z += b.speed * b.direction * dt;
      if (b.direction === 1 && b.mesh.position.z > b.maxZ) b.mesh.position.z = b.minZ;
      if (b.direction === -1 && b.mesh.position.z < b.minZ) b.mesh.position.z = b.maxZ;
      b.mesh.rotation.z = Math.sin(this.elapsed * 1.4 + b.bobPhase) * 0.03;
    }

    // Update dense autonomous Cairo traffic with lane spacing + knockback physics recovery
    const px = this.inCar ? this.carState.x : this.humanState.x;
    const pz = this.inCar ? this.carState.z : this.humanState.z;
    const trafficLimit = Math.min(this.activeTrafficCount, this.trafficAgents.length);
    for (let i = 0; i < trafficLimit; i++) {
      const a = this.trafficAgents[i];
      let blocked = false;
      const fx = Math.sin(a.yaw);
      const fz = Math.cos(a.yaw);
      const distPlayer = Math.hypot(a.x - px, a.z - pz);
      if (distPlayer < 13.5 && Math.abs(a.y - (this.inCar ? this.carState.y : this.humanState.y)) < 2.5) {
        const dot = (px - a.x) * fx + (pz - a.z) * fz;
        const lat = Math.abs((px - a.x) * fz - (pz - a.z) * fx);
        if (dot > 0 && lat < 3.6) blocked = true;
      }
      if (!blocked) {
        for (let j = 0; j < trafficLimit; j++) {
          if (i === j) continue;
          const b = this.trafficAgents[j];
          if (Math.abs(a.y - b.y) > 2.4) continue;
          const d = Math.hypot(b.x - a.x, b.z - a.z);
          if (d < 11.5) {
            const dot = (b.x - a.x) * fx + (b.z - a.z) * fz;
            const lat = Math.abs((b.x - a.x) * fz - (b.z - a.z) * fx);
            if (dot > 0 && lat < 2.4) {
              blocked = true;
              break;
            }
          }
        }
      }
      // Integrate knockback velocity & smooth lane recovery after crashes
      if (a.hitTimer > 0) {
        a.hitTimer = Math.max(0, a.hitTimer - dt);
        a.knockX += a.knockVx * dt;
        a.knockZ += a.knockVz * dt;
        const drag = Math.exp(-4.5 * dt);
        a.knockVx *= drag;
        a.knockVz *= drag;
      } else {
        const rec = Math.exp(-2.8 * dt);
        a.knockX *= rec;
        a.knockZ *= rec;
        a.knockVx *= rec;
        a.knockVz *= rec;
        a.yawKick *= rec;
      }
      const targetSpd = blocked || a.hitTimer > 0.25 ? 0 : a.baseSpeed;
      a.currentSpeed += (targetSpd - a.currentSpeed) * (1 - Math.exp(-5 * dt));
      a.distAlong += a.currentSpeed * dt;
      this.positionTrafficAgent(a);
      for (const wm of a.mesh.wheelMeshes) {
        wm.rotation.x += (a.currentSpeed * dt) / 0.36;
      }
    }

    // Animate wheeling Cairo sky birds overhead
    for (const bird of this.city.birds) {
      const ang = this.elapsed * bird.speed + bird.phase;
      const bx = bird.centerX + Math.cos(ang) * bird.radius;
      const bz = bird.centerZ + Math.sin(ang) * bird.radius;
      const by = bird.altitude + Math.sin(this.elapsed * 1.4 + bird.phase) * 2.2;
      bird.root.position.set(bx, by, bz);
      bird.root.rotation.y = -ang;
      const flap = Math.sin(this.elapsed * 9.5 + bird.phase) * 0.52;
      bird.leftWing.rotation.z = flap;
      bird.rightWing.rotation.z = -flap;
    }

    // Update bustling walking pedestrians across all Cairo sidewalks
    const pedLimit = Math.min(this.activePedCount, this.pedestrians.length);
    for (let pi = 0; pi < pedLimit; pi++) {
      const ped = this.pedestrians[pi];
      if (ped.axis === 'z') {
        ped.z += ped.speed * ped.dir * dt;
        if (ped.z > ped.endPos) ped.dir = -1;
        if (ped.z < ped.startPos) ped.dir = 1;
        ped.human.root.rotation.y = ped.dir === 1 ? 0 : Math.PI;
      } else {
        ped.x += ped.speed * ped.dir * dt;
        if (ped.x > ped.endPos) ped.dir = -1;
        if (ped.x < ped.startPos) ped.dir = 1;
        ped.human.root.rotation.y = ped.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      }
      ped.human.root.position.set(ped.x, 0.29, ped.z);
      updateHumanAnimation(ped.human, ped.speed, dt, this.elapsed);
    }

    if (this.waypointBeam.visible) {
      this.waypointBeam.rotation.y += dt * 0.8;
    }

    if (this.mode === 'playing') {
      const fwd =
        (this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.virtualControls.has('forward') ? 1 : 0) -
        (this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.virtualControls.has('backward') ? 1 : 0);
      const steer =
        (this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.virtualControls.has('left') ? 1 : 0) -
        (this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.virtualControls.has('right') ? 1 : 0);
      const boost = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.virtualControls.has('boost');
      const handbrake = this.keys.has('Space') || this.virtualControls.has('handbrake');

      const flyUp = this.keys.has('KeyR') || this.keys.has('PageUp') || this.virtualControls.has('up');
      const flyDown = this.keys.has('KeyF') || this.keys.has('PageDown') || this.virtualControls.has('down');

      if (this.inCar) {
        if (this.wrecked) {
          this.respawnTimer -= dt;
          this.audio.updateEngine(false, 0, 0, false);
          if (this.respawnTimer <= 0) {
            this.resetToCorniche();
          }
        } else {
          const cfg: VehicleConfig = VEHICLE_CATALOG[this.vehicleIndex];
          const prevX = this.carState.x;
          const prevZ = this.carState.z;
          const res = stepVehiclePhysics(
            this.carState,
            {
              throttle: fwd,
              steer,
              boost,
              handbrake,
              flyUp,
              flyDown,
              driveMode: this.driveMode,
              surfaceGrip: this.snowEnabled ? 0.87 : 0.98,
            },
            cfg,
            dt,
          );
          const trafficHit = resolveTrafficCollisions(this.carState, cfg.width, cfg.length, this.trafficAgents);
          this.currentBridgeName = res.bridgeName;
          this.distanceDrivenM += Math.hypot(this.carState.x - prevX, this.carState.z - prevZ);
          const kmh = speedMsToKmh(this.carState.speed);
          if (kmh > this.topSpeedKmh) this.topSpeedKmh = kmh;

          if ((res.hit && res.severity > 0.14) || (trafficHit.hit && trafficHit.severity > 0.08)) {
            const sev = Math.max(res.severity, trafficHit.severity);
            this.trauma = Math.min(1, this.trauma + 0.35 + sev * 0.55);
            this.impactFlash = Math.min(1, Math.max(this.impactFlash, sev * 0.88));
            const pt = trafficHit.hit ? { x: trafficHit.hitX, y: trafficHit.hitY, z: trafficHit.hitZ } : res.impactPoint;
            if (pt) this.spawnImpactSparks(pt.x, pt.y, pt.z, Math.round(10 + sev * 18));
            this.audio.playImpact(Math.max(0.25, sev));

            // 3-big-hit hull integrity: > 3 big hits (4th big hit) explodes & auto-respawns!
            if (sev >= BIG_HIT_SEVERITY_THRESHOLD && this.hitCooldown <= 0) {
              this.hitCooldown = 0.75;
              this.bigHits += 1;
              if (this.bigHits > MAX_BIG_HITS_BEFORE_EXPLODE) {
                this.triggerCarExplosion();
              } else {
                this.emitHud();
              }
            }
          }

          // Emit rising engine hood smoke once car has taken 2+ big hits
          if (this.bigHits >= 2 && !this.wrecked) {
            this.smokeEmitTimer += dt;
            if (this.smokeEmitTimer > 0.09) {
              this.smokeEmitTimer = 0;
              const fx = Math.sin(this.carState.yaw);
              const fz = Math.cos(this.carState.yaw);
              this.spawnSmokePuff(this.carState.x + fx * 1.9, this.carState.y + 1.15, this.carState.z + fz * 1.9);
            }
          }

          const roadTop = this.currentBridgeName ? BRIDGE_TOP_OFFSET : ROAD_TOP_OFFSET;
          const stanceOffset =
            this.vehicleCustom.stance === 'low' ? -0.045 : this.vehicleCustom.stance === 'lifted' ? 0.075 : 0;
          this.playerCar.root.position.set(this.carState.x, this.carState.y + roadTop, this.carState.z);
          this.playerCar.root.rotation.y = this.carState.yaw;
          this.playerCar.bodyTilt.position.y = stanceOffset + (this.carState.heave ?? 0);
          this.playerCar.bodyTilt.rotation.z = this.carState.roll;
          this.playerCar.bodyTilt.rotation.x = this.carState.pitch;
          // True Ackermann front-wheel steering: inner tire cuts slightly sharper than outer tire
          const steerRad = this.carState.steerAngle;
          if (this.playerCar.frontWheelPivots.length >= 2) {
            const innerMult = 1.08;
            const outerMult = 0.92;
            const rightScale = steerRad < 0 ? innerMult : outerMult; // pivot[0] is FR (-X right)
            const leftScale = steerRad > 0 ? innerMult : outerMult; // pivot[1] is FL (+X left)
            this.playerCar.frontWheelPivots[0].rotation.y = steerRad * rightScale;
            this.playerCar.frontWheelPivots[1].rotation.y = steerRad * leftScale;
          } else {
            for (const p of this.playerCar.frontWheelPivots) p.rotation.y = steerRad;
          }
          for (let wi = 0; wi < this.playerCar.wheelMeshes.length; wi++) {
            // Handbrake locks rear wheels stationary while front wheels still roll smoothly
            if (wi >= 2 && this.carState.rearLock) continue;
            this.playerCar.wheelMeshes[wi].rotation.x = this.carState.wheelSpin;
          }
          if (this.playerCar.steeringWheel) {
            this.playerCar.steeringWheel.rotation.z = -steerRad * 2.3;
          }
          // Independent 4-wheel suspension travel (pivots are [FR, FL, RR, RL], physics is [FL, FR, RL, RR])
          const wc = this.carState.wheelCompression ?? [0, 0, 0, 0];
          const wcMap = [wc[1], wc[0], wc[3], wc[2]];
          for (let wi = 0; wi < this.playerCar.wheelPivots.length; wi++) {
            const baseY = this.playerCar.wheelBaseY[wi] ?? 0.365;
            this.playerCar.wheelPivots[wi].position.y = baseY + Math.max(0, -(wcMap[wi] ?? 0) * 0.48);
          }

          // Dynamic brake lamps (intense glow + crisp ABS pulse modulation) & heavy-braking tire scrub
          const braking = Boolean(this.carState.isBraking) || handbrake;
          const absPulseBright =
            this.carState.absActive && Math.sin(this.elapsed * 44) > 0 ? 0xff6b6b : 0xff3b3b;
          for (const bl of this.playerCar.brakeLights) {
            (bl.material as THREE.MeshBasicMaterial).color.setHex(braking ? absPulseBright : 0xb91c1c);
          }
          const scrubIntensity =
            this.carState.rearLock || (this.carState.absActive && kmh > 22)
              ? Math.min(1, kmh / 80)
              : 0;
          if (scrubIntensity > 0.25 && Math.random() < 0.45) {
            const fx = Math.sin(this.carState.yaw);
            const fz = Math.cos(this.carState.yaw);
            const rx = -fz;
            const rz = fx;
            const side = Math.random() < 0.5 ? -1.15 : 1.15;
            this.spawnSmokePuff(
              this.carState.x - fx * 1.9 + rx * side,
              this.carState.y + 0.22,
              this.carState.z - fz * 1.9 + rz * side,
            );
          }
          this.audio.updateEngine(true, kmh, fwd, boost);
          this.audio.updateBraking(scrubIntensity, Boolean(this.carState.absActive));
        }
      } else {
        // Fast, responsive on-foot walking & athletic sprint + solid car collisions
        const walkSpeed = boost ? 13.8 : 7.8;
        if (steer !== 0) {
          this.humanState.yaw += steer * 3.15 * dt;
        }
        const moveMag = Math.abs(fwd);
        const prevX = this.humanState.x;
        const prevZ = this.humanState.z;
        if (moveMag > 0.01) {
          const nextX = this.humanState.x + Math.sin(this.humanState.yaw) * fwd * walkSpeed * dt;
          const nextZ = this.humanState.z + Math.cos(this.humanState.yaw) * fwd * walkSpeed * dt;
          const col = resolveWorldCollisions(nextX, this.humanState.y, nextZ, 0.48, prevX, prevZ);
          this.humanState.x = col.x;
          this.humanState.z = col.z;
          this.humanState.y = col.y;
          this.currentBridgeName = col.bridgeName;
          this.humanState.speed = walkSpeed;
          this.footstepTimer += dt * (boost ? 1.5 : 1.0);
          if (this.footstepTimer > 0.44) {
            this.footstepTimer = 0;
            this.audio.playFootstep();
          }
        } else {
          this.humanState.speed = 0;
        }
        resolvePedestrianTrafficCollision(this.humanState, 0.52, this.trafficAgents);
        const roadTop = this.currentBridgeName ? BRIDGE_TOP_OFFSET : ROAD_TOP_OFFSET;
        this.playerHuman.root.position.set(this.humanState.x, this.humanState.y + roadTop, this.humanState.z);
        this.playerHuman.root.rotation.y = this.humanState.yaw;
        updateHumanAnimation(this.playerHuman, this.humanState.speed, dt, this.elapsed);
        this.audio.updateEngine(false, 0, 0, false);
        this.audio.updateBraking(0, false);
      }
    }

    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    this.updateCamera(dt);

    // Keep shadow frustum anchored near player
    this.keyLight.target.position.set(px, 0, pz);
    this.keyLight.target.updateMatrixWorld();

    // Auto-clear waypoint when arriving close
    if (
      this.waypointLandmark &&
      Math.hypot(px - this.waypointLandmark.x, pz - this.waypointLandmark.z) < 28
    ) {
      this.setWaypoint(null);
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 0.1) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private updateCamera(dt: number): void {
    const damp = 1 - Math.exp(-7.5 * dt);

    if (this.mode === 'title') {
      // Sweeping live Cairo twilight showcase framing the red GT Coupe, Corniche, Qasr El Nil Bridge & glowing skyline!
      const sway = Math.sin(this.elapsed * 0.22) * 3.8;
      this._camPos.set(
        this.carState.x + 8.6 + sway * 0.6,
        this.carState.y + 3.4 + Math.sin(this.elapsed * 0.18) * 0.4,
        this.carState.z + 10.5,
      );
      this._camLook.set(
        this.carState.x - 16,
        this.carState.y + 4.8,
        this.carState.z - 28,
      );
      this.camera.position.lerp(this._camPos, Math.min(1, dt * 3));
      this.camera.lookAt(this._camLook);
      return;
    }

    const shake = this.trauma * this.trauma * 0.25;
    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake;

    if (this.inCar) {
      const cfg = VEHICLE_CATALOG[this.vehicleIndex];
      const yaw = this.carState.yaw + this.camYawOffset;
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const speedNorm = Math.min(1, speedMsToKmh(this.carState.speed) / cfg.maxSpeedKmh);
      const targetFov = 55 + speedNorm * 13;
      this.camera.fov += (targetFov - this.camera.fov) * damp;
      this.camera.updateProjectionMatrix();

      if (this.cameraPreset === 'hood') {
        this._camPos.set(this.carState.x + fx * 0.45, this.carState.y + 1.48, this.carState.z + fz * 0.45);
        this._camLook.set(this.carState.x + fx * 30, this.carState.y + 1.38, this.carState.z + fz * 30);
      } else if (this.cameraPreset === 'close') {
        this._camPos.set(
          this.carState.x - fx * 5.2,
          this.carState.y + 1.95 + Math.max(0, this.camPitchOffset * 3),
          this.carState.z - fz * 5.2,
        );
        this._camLook.set(this.carState.x + fx * 12, this.carState.y + 1.25 - this.camPitchOffset * 8, this.carState.z + fz * 12);
      } else if (this.cameraPreset === 'skyline') {
        this._camPos.set(
          this.carState.x - fx * 8.2 + Math.cos(yaw) * 3.2,
          this.carState.y + 1.75,
          this.carState.z - fz * 8.2 - Math.sin(yaw) * 3.2,
        );
        this._camLook.set(this.carState.x + fx * 18, this.carState.y + 8.5, this.carState.z + fz * 18);
      } else {
        this._camPos.set(
          this.carState.x - fx * 9.3,
          this.carState.y + 3.22 + Math.max(0, this.camPitchOffset * 4.5),
          this.carState.z - fz * 9.3,
        );
        this._camLook.set(
          this.carState.x + fx * 15,
          this.carState.y + 1.55 - this.camPitchOffset * 10,
          this.carState.z + fz * 15,
        );
      }
      this.camera.position.lerp(this._camPos, damp);
      this.camera.position.x += sx;
      this.camera.position.y += sy;
      this._camTarget.lerp(this._camLook, damp);
      this.camera.lookAt(this._camTarget);
    } else {
      // On-foot third-person camera supporting upward skyscraper gazing like Screenshot 2!
      const yaw = this.humanState.yaw + this.camYawOffset;
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      if (this.cameraPreset === 'skyline') {
        this._camPos.set(this.humanState.x - fx * 2.5, this.humanState.y + 0.95, this.humanState.z - fz * 2.5);
        this._camLook.set(this.humanState.x + fx * 12, this.humanState.y + 11.5, this.humanState.z + fz * 12);
      } else {
        this._camPos.set(
          this.humanState.x - fx * 3.9,
          this.humanState.y + 2.0 + this.camPitchOffset * 2.2,
          this.humanState.z - fz * 3.9,
        );
        this._camLook.set(
          this.humanState.x + fx * 8,
          this.humanState.y + 1.55 - this.camPitchOffset * 6.5,
          this.humanState.z + fz * 8,
        );
      }
      this.camera.position.lerp(this._camPos, damp);
      this._camTarget.lerp(this._camLook, damp);
      this.camera.lookAt(this._camTarget);
    }
  }

  private emitHud(): void {
    const px = this.inCar ? this.carState.x : this.humanState.x;
    const pz = this.inCar ? this.carState.z : this.humanState.z;
    const pyaw = this.inCar ? this.carState.yaw : this.humanState.yaw;
    const district: DistrictId = getDistrictAt(px, pz);
    const nearest = findNearestLandmark(px, pz);
    const cfg = VEHICLE_CATALOG[this.vehicleIndex];
    const kmh = this.inCar ? speedMsToKmh(this.carState.speed) : this.humanState.speed * 3.6;

    const gearInfo = computeGearInfo(this.carState.speed, cfg.maxSpeedKmh, cfg.gears, cfg.redlineRpm);
    this.onHudUpdate({
      mode: this.mode,
      inCar: this.inCar,
      canEnterCar: !this.inCar && canEnterVehicle(this.humanState.x, this.humanState.z, this.carState.x, this.carState.z, 6.0),
      speedKmh: Math.round(kmh),
      maxSpeedKmh: cfg.maxSpeedKmh,
      gearLabel: this.inCar ? gearInfo.label : 'On foot',
      rpm: this.inCar ? gearInfo.rpm : 0,
      redlineRpm: cfg.redlineRpm,
      impactFlash: Number(this.impactFlash.toFixed(2)),
      clockText: formatClock24h(this.clockMinutes),
      clockMinutes: this.clockMinutes,
      cyclePlaying: this.cyclePlaying,
      timePreset: this.timePreset,
      cameraPreset: this.cameraPreset,
      vehicleIndex: this.vehicleIndex,
      vehicleName: cfg.name,
      drivetrain: cfg.drivetrain,
      driveMode: this.driveMode,
      tireGrip: this.carState.tireGrip ?? 1.0,
      slipAngleDeg: this.carState.slipAngleDeg ?? 0,
      absActive: Boolean(this.carState.absActive),
      tcsActive: Boolean(this.carState.tcsActive),
      isDrifting: Boolean(this.carState.isDrifting),
      isBraking: Boolean(this.carState.isBraking),
      brakePressure: this.carState.brakePressure ?? 0,
      lateralG: this.carState.lateralG ?? 0,
      longitudinalG: this.carState.longitudinalG ?? 0,
      wheelCompression: this.carState.wheelCompression ?? [0, 0, 0, 0],
      snowEnabled: this.snowEnabled,
      optimization: { ...this.optimization },
      vehicleCustom: this.vehicleCustom,
      humanCustom: this.humanCustom,
      districtLabel: DISTRICT_LABELS[district],
      nearestLandmark: nearest.landmark.name,
      nearestLandmarkDist: Math.round(nearest.distance),
      waypointLandmarkId: this.waypointLandmark?.id ?? null,
      headingDeg: Math.round(getCompassHeadingDeg(pyaw)),
      distanceDrivenKm: Number((this.distanceDrivenM / 1000).toFixed(2)),
      topSpeedKmh: Math.round(this.topSpeedKmh),
      onBridgeName: this.currentBridgeName,
      muted: this.audio.isMuted(),
      playerX: Math.round(px),
      playerZ: Math.round(pz),
      playerYaw: pyaw,
      bigHits: Math.min(this.bigHits, MAX_BIG_HITS_BEFORE_EXPLODE + 1),
      maxBigHits: MAX_BIG_HITS_BEFORE_EXPLODE,
      wrecked: this.wrecked,
      respawnCountdown: this.wrecked ? Math.max(0, Number(this.respawnTimer.toFixed(1))) : 0,
      flyMode: Boolean(this.carState.flyMode),
    });
  }

  public getWaterDebugCheck(): boolean {
    return isPointInWater(-20, 16);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('blur', this.onBlurBound);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    this.city.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.mount) {
      this.mount.removeChild(this.renderer.domElement);
    }
  }
}
