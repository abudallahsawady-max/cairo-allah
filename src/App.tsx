import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Car,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CloudSnow,
  Gauge,
  LogOut,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Settings as SettingsIcon,
  SlidersHorizontal,
  SunMoon,
  User,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  CairoEngine,
  DEFAULT_OPTIMIZATION_SETTINGS,
  type CameraPresetId,
  type GraphicsPreset,
  type HudSnapshot,
  type OptimizationSettings,
  type VirtualControlKey,
} from './game/CairoEngine';
import { drawCairoMinimap } from './game/minimap';
import { VEHICLE_CATALOG, type DriveMode } from './game/physics';
import { PLAYER_APPEARANCE } from './game/models/character';
import { CairoAtlasModal } from './components/CairoAtlasModal';

const INITIAL_HUD: HudSnapshot = {
  mode: 'title',
  inCar: true,
  canEnterCar: false,
  speedKmh: 0,
  maxSpeedKmh: VEHICLE_CATALOG[0].maxSpeedKmh,
  gearLabel: 'N',
  rpm: 880,
  redlineRpm: VEHICLE_CATALOG[0].redlineRpm,
  impactFlash: 0,
  clockText: '18:25',
  clockMinutes: 18 * 60 + 25,
  cyclePlaying: true,
  timePreset: 'twilight',
  cameraPreset: 'chase',
  vehicleIndex: 0,
  vehicleName: VEHICLE_CATALOG[0].name,
  drivetrain: VEHICLE_CATALOG[0].drivetrain,
  driveMode: 'sport',
  tireGrip: 1.0,
  slipAngleDeg: 0,
  absActive: false,
  tcsActive: false,
  isDrifting: false,
  isBraking: false,
  brakePressure: 0,
  lateralG: 0,
  longitudinalG: 0,
  wheelCompression: [0, 0, 0, 0],
  snowEnabled: true,
  optimization: { ...DEFAULT_OPTIMIZATION_SETTINGS },
  vehicleCustom: {
    paintColor: undefined,
    rimStyle: 'chrome',
    spoiler: true,
    stance: 'stock',
    underglowColor: null,
  },
  humanCustom: { ...PLAYER_APPEARANCE },
  districtLabel: 'Corniche El Nil',
  nearestLandmark: 'Qasr El Nil Bridge',
  nearestLandmarkDist: 66,
  waypointLandmarkId: null,
  headingDeg: 0,
  distanceDrivenKm: 0,
  topSpeedKmh: 0,
  onBridgeName: null,
  muted: false,
  playerX: 40,
  playerZ: 82,
  playerYaw: Math.PI,
  bigHits: 0,
  maxBigHits: 3,
  wrecked: false,
  respawnCountdown: 0,
  flyMode: false,
};

const QUICK_TIMES: Array<{ label: string; min: number }> = [
  { label: 'Dawn', min: 6 * 60 + 15 },
  { label: 'Day', min: 13 * 60 + 15 },
  { label: 'Dusk', min: 18 * 60 + 35 },
  { label: 'Night', min: 0 * 60 + 51 },
];

const CAM_OPTIONS: Array<{ id: CameraPresetId; label: string }> = [
  { id: 'chase', label: 'Chase' },
  { id: 'close', label: 'Close' },
  { id: 'hood', label: 'Hood' },
  { id: 'skyline', label: 'Low' },
];

const DRIVE_MODES: Array<{ id: DriveMode; label: string }> = [
  { id: 'comfort', label: 'Comfort' },
  { id: 'sport', label: 'Sport' },
  { id: 'drift', label: 'Drift' },
];

const PAINT_SWATCHES: Array<{ label: string; hex: number; css: string }> = [
  { label: 'Rosso', hex: 0xff1e2a, css: '#ff1e2a' },
  { label: 'Glacier', hex: 0xf8fafc, css: '#f8fafc' },
  { label: 'Cobalt', hex: 0x2563eb, css: '#2563eb' },
  { label: 'Solar', hex: 0xf59e0b, css: '#f59e0b' },
  { label: 'Emerald', hex: 0x10b981, css: '#10b981' },
  { label: 'Skyline', hex: 0x0ea5e9, css: '#0ea5e9' },
  { label: 'Onyx', hex: 0x181c24, css: '#181c24' },
];

const COAT_SWATCHES: Array<{ label: string; hex: number; css: string }> = [
  { label: 'Crimson', hex: 0xc81e2b, css: '#c81e2b' },
  { label: 'Cobalt', hex: 0x2563eb, css: '#2563eb' },
  { label: 'Emerald', hex: 0x15803d, css: '#15803d' },
  { label: 'Camel', hex: 0xd9a86c, css: '#d9a86c' },
  { label: 'Cyan', hex: 0x0284c7, css: '#0284c7' },
  { label: 'Slate', hex: 0x334155, css: '#334155' },
];

const SCARF_OPTIONS: Array<{ label: string; hex: number | null; css: string }> = [
  { label: 'Snow', hex: 0xe2e8f0, css: '#e2e8f0' },
  { label: 'Ruby', hex: 0xb91c1c, css: '#b91c1c' },
  { label: 'Amber', hex: 0xfbbf24, css: '#fbbf24' },
  { label: 'Off', hex: null, css: 'transparent' },
];

type DrawerTab = 'drive' | 'garage' | 'style' | 'optimize' | 'settings';

function describeArc(cx: number, cy: number, r: number, startAngleDeg: number, endAngleDeg: number): string {
  const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(rad(startAngleDeg));
  const y1 = cy + r * Math.sin(rad(startAngleDeg));
  const x2 = cx + r * Math.cos(rad(endAngleDeg));
  const y2 = cy + r * Math.sin(rad(endAngleDeg));
  const large = endAngleDeg - startAngleDeg <= 180 ? '0' : '1';
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<CairoEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [mapOpen, setMapOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('drive');
  const [speedoVisible, setSpeedoVisible] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('cairo_speedo_visible');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const mapOpenRef = useRef(false);
  mapOpenRef.current = mapOpen;

  useEffect(() => {
    try {
      window.localStorage.setItem('cairo_speedo_visible', String(speedoVisible));
    } catch {
      // ignore storage errors
    }
  }, [speedoVisible]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const autostart = new URLSearchParams(window.location.search).get('autostart') === '1';

    const engine = new CairoEngine(
      mount,
      (snap) => setHud(snap),
      minimapCanvasRef,
      drawCairoMinimap,
      autostart,
    );
    engineRef.current = engine;

    try {
      const savedOptRaw = window.localStorage.getItem('cairo_optimization_prefs');
      if (savedOptRaw) {
        const parsed = JSON.parse(savedOptRaw) as Partial<OptimizationSettings>;
        engine.applyOptimizationSettings(parsed);
      }
    } catch {
      // ignore corrupted optimization cache
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyM' && engineRef.current) {
        if (document.body.dataset.state === 'playing' || mapOpenRef.current) {
          setMapOpen((prev) => !prev);
          setControlsOpen(false);
        }
      } else if (e.code === 'KeyV' && document.body.dataset.state === 'playing') {
        setSpeedoVisible((prev) => !prev);
      } else if (e.code === 'Escape' && mapOpenRef.current) {
        e.stopPropagation();
        setMapOpen(false);
      }
    };
    const onFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement));
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('fullscreenchange', onFullscreen);

    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.removeEventListener('fullscreenchange', onFullscreen);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    engineRef.current?.startGame();
  };

  const applyOpt = (
    partial: Partial<OptimizationSettings>,
    presetOverride?: Exclude<GraphicsPreset, 'custom'>,
  ) => {
    engineRef.current?.applyOptimizationSettings(partial, presetOverride);
    const merged: OptimizationSettings = presetOverride
      ? {
          ...DEFAULT_OPTIMIZATION_SETTINGS,
          ...(presetOverride === 'balanced'
            ? { preset: 'balanced', renderScale: 0.85, shadows: true, bloom: false, viewDistance: 'medium', crowdDensity: 'medium', snowDensity: 'light' }
            : presetOverride === 'performance'
              ? { preset: 'performance', renderScale: 0.65, shadows: false, bloom: false, viewDistance: 'near', crowdDensity: 'low', snowDensity: 'off' }
              : {}),
        }
      : { ...hud.optimization, ...partial, preset: partial.preset ?? 'custom' };
    try {
      window.localStorage.setItem('cairo_optimization_prefs', JSON.stringify(merged));
    } catch {
      // ignore storage errors
    }
  };

  const toggleFullscreen = (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  const bindHold = (key: VirtualControlKey) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      engineRef.current?.setVirtualControl(key, true);
    },
    onPointerUp: () => engineRef.current?.setVirtualControl(key, false),
    onPointerCancel: () => engineRef.current?.setVirtualControl(key, false),
    onPointerLeave: () => engineRef.current?.setVirtualControl(key, false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  // Automotive radial cockpit sweep (-128 deg to +128 deg = 256 deg sweep)
  const rpmNorm = hud.inCar
    ? Math.max(0, Math.min(1, (hud.rpm - 750) / Math.max(1200, hud.redlineRpm - 750)))
    : Math.max(0, Math.min(1, hud.speedKmh / 48));
  const startAngle = -128;
  const sweepDeg = 256;
  const needleAngle = startAngle + rpmNorm * sweepDeg;
  const arcBgPath = describeArc(78, 72, 58, startAngle, startAngle + sweepDeg);
  const arcFillPath = rpmNorm > 0.01 ? describeArc(78, 72, 58, startAngle, needleAngle) : '';
  const redlineStart = startAngle + sweepDeg * 0.82;
  const redlinePath = describeArc(78, 72, 58, redlineStart, startAngle + sweepDeg);
  const gripPct = Math.round(Math.max(0, Math.min(100, hud.tireGrip * 100)));
  const activePaintHex = hud.vehicleCustom.paintColor ?? VEHICLE_CATALOG[hud.vehicleIndex].bodyColor;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0e131b]">
      {/* Isolated Full-Viewport WebGL Container */}
      <div ref={mountRef} className="h-full w-full" />

      {/* Subtle directional red-amber edge flash on hard impacts */}
      {hud.impactFlash > 0.04 && (
        <div
          className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-75"
          style={{
            opacity: hud.impactFlash * 0.65,
            boxShadow: 'inset 0 0 110px 28px rgba(239, 68, 68, 0.85)',
          }}
        />
      )}

      {/* Wrecked Explosion Respawn Banner */}
      {hud.mode === 'playing' && hud.wrecked && (
        <div className="pointer-events-none fixed inset-x-0 top-1/3 z-20 flex justify-center px-4">
          <div
            className="rounded-xl border border-red-400/50 px-6 py-3 text-center shadow-2xl"
            style={{ backgroundColor: 'rgba(18, 10, 10, 0.88)' }}
          >
            <div className="font-display text-2xl font-bold tracking-wide text-red-400">
              WRECKED
            </div>
            <div className="mt-0.5 text-xs font-medium text-stone-200 tabular-nums">
              Respawning in {hud.respawnCountdown.toFixed(1)}s
            </div>
          </div>
        </div>
      )}

      {/* TITLE SCREEN OVERLAY */}
      {hud.mode === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-8 md:p-12">
          <div
            className="pointer-events-none fixed inset-0"
            style={{
              background:
                'linear-gradient(120deg, rgba(10,13,20,0.68) 0%, rgba(10,13,20,0.18) 42%, rgba(10,13,20,0) 72%)',
            }}
          />

          <div className="relative z-10 max-w-md pt-4">
            <svg
              viewBox="0 0 360 88"
              className="w-72 md:w-[340px]"
              role="img"
              aria-label="Cairo Drive"
            >
              <g fill="none" stroke="#f59e0b" strokeWidth="2.4">
                <path d="M12 64 L12 36 L18 16 L24 36 L24 64" />
                <path d="M10 38 L26 38" />
                <path d="M6 64 L30 64" />
              </g>
              <text
                x="42"
                y="46"
                fill="#f8f5ef"
                fontFamily="Outfit, sans-serif"
                fontWeight="700"
                fontSize="40"
                letterSpacing="2"
              >
                CAIRO DRIVE
              </text>
              <text
                x="44"
                y="68"
                fill="#d6c8b0"
                fontFamily="Plus Jakarta Sans, sans-serif"
                fontWeight="500"
                fontSize="13"
                letterSpacing="3"
              >
                NILE CORNICHE · ZAMALEK · TAHRIR
              </text>
            </svg>

            <div className="pointer-events-auto mt-6 flex items-center gap-3">
              <button
                type="button"
                data-start="true"
                onClick={handleStart}
                className="flex items-center gap-2 rounded-lg bg-amber-500 px-6 py-3 text-sm font-semibold text-stone-950 shadow-lg transition hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
              >
                <Play className="h-4 w-4 fill-current" />
                Start Driving
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.cycleTimePreset()}
                aria-label="Cycle time of day"
                className="flex items-center gap-2 rounded-lg border border-white/20 px-4 py-3 text-sm font-medium text-stone-100 transition hover:bg-white/10"
                style={{ backgroundColor: 'rgba(15, 20, 28, 0.58)' }}
              >
                <SunMoon className="h-4 w-4" />
                <span className="tabular-nums">{hud.clockText}</span>
              </button>
            </div>
          </div>

          <div
            className="relative z-10 -mx-8 -mb-8 flex items-center px-8 pt-6 pb-6 text-xs font-medium text-stone-200 md:-mx-12 md:-mb-12 md:px-12"
            style={{
              background: 'linear-gradient(to top, rgba(10, 14, 20, 0.85) 0%, rgba(10, 14, 20, 0) 100%)',
            }}
          >
            <span>
              WASD Move · Space Handbrake · Shift Boost · G Drive Mode · X Enter / Exit · V Speedo · M Map · C Camera · T Time
            </span>
          </div>
        </div>
      )}

      {/* MINIMAL, ULTRA-CLEAN PLAYING HUD */}
      {hud.mode === 'playing' && (
        <div className="pointer-events-none fixed inset-0 z-10">
          {/* Quiet single-line district indicator */}
          <div className="absolute top-4 left-4 text-xs font-medium text-stone-200/95 drop-shadow md:top-5 md:left-5">
            <span className="font-display text-sm font-semibold text-white">
              {hud.onBridgeName ?? hud.districtLabel}
            </span>
            <span aria-hidden="true" className="mx-1.5 text-stone-300">·</span>
            <span>{hud.nearestLandmark}</span>
          </div>

          {/* Spread top-right bar: Snow, Camera, Map, Settings/Tune, Fullscreen, Pause */}
          <div className="pointer-events-auto absolute top-4 right-4 flex items-center gap-2.5 md:top-5 md:right-5">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                engineRef.current?.setSnowEnabled(!hud.snowEnabled);
              }}
              title={`Snowfall: ${hud.snowEnabled ? 'On' : 'Off'}`}
              aria-label={`Toggle snowfall (${hud.snowEnabled ? 'on' : 'off'})`}
              className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${
                hud.snowEnabled
                  ? 'border-sky-300/60 text-sky-200'
                  : 'border-white/10 text-stone-300 hover:bg-white/15'
              }`}
              style={{ backgroundColor: hud.snowEnabled ? 'rgba(14, 38, 62, 0.8)' : 'rgba(14, 18, 26, 0.75)' }}
            >
              <CloudSnow className="h-4 w-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                engineRef.current?.cycleCamera();
              }}
              title={`Camera View: ${hud.cameraPreset} (C)`}
              aria-label={`Change camera view (${hud.cameraPreset})`}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-xs font-medium text-stone-100 transition hover:bg-white/15"
              style={{ backgroundColor: 'rgba(14, 18, 26, 0.75)' }}
            >
              <Camera className="h-4 w-4" />
              <span className="hidden capitalize sm:inline">{hud.cameraPreset === 'skyline' ? 'Low' : hud.cameraPreset}</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                setMapOpen((prev) => !prev);
                setControlsOpen(false);
              }}
              title="Cairo Map (M)"
              aria-label="Open Cairo Map"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-stone-100 transition hover:bg-white/15"
              style={{ backgroundColor: 'rgba(14, 18, 26, 0.75)' }}
            >
              <MapIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                setControlsOpen((prev) => !prev);
              }}
              title="Settings, Garage & Style"
              aria-label="Open settings and customization"
              aria-expanded={controlsOpen}
              className={`flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition ${
                controlsOpen
                  ? 'border-amber-300 bg-amber-500 text-stone-950 shadow-lg'
                  : 'border-white/10 text-stone-100 hover:bg-white/15'
              }`}
              style={controlsOpen ? undefined : { backgroundColor: 'rgba(14, 18, 26, 0.75)' }}
            >
              <SettingsIcon className="h-4 w-4" />
              <span className="hidden sm:inline">Settings</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={toggleFullscreen}
              title="Fullscreen"
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-stone-100 transition hover:bg-white/15"
              style={{ backgroundColor: 'rgba(14, 18, 26, 0.75)' }}
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                engineRef.current?.setPaused(true);
              }}
              title="Pause (Esc)"
              aria-label="Pause game"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-stone-100 transition hover:bg-white/15"
              style={{ backgroundColor: 'rgba(14, 18, 26, 0.75)' }}
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>

          {/* Collapsible 5-Tab Settings, Garage, Style & Optimization Drawer */}
          {controlsOpen && (
            <div
              className="pointer-events-auto absolute top-16 right-4 w-[332px] rounded-xl border border-white/15 p-3.5 text-xs shadow-2xl md:top-17 md:right-5"
              style={{ backgroundColor: 'rgba(14, 18, 26, 0.94)' }}
              role="region"
              aria-label="Driving controls, car garage, character style, optimization, and settings"
            >
              {/* Drawer Tabs */}
              <div className="mb-3 grid grid-cols-5 gap-1 rounded-lg bg-black/35 p-1">
                {(
                  [
                    { id: 'drive', label: 'Drive', Icon: Gauge },
                    { id: 'garage', label: 'Garage', Icon: Wrench },
                    { id: 'style', label: 'Style', Icon: User },
                    { id: 'optimize', label: 'Opt', Icon: SlidersHorizontal },
                    { id: 'settings', label: 'Setup', Icon: SettingsIcon },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDrawerTab(id)}
                    className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-[10px] font-semibold transition ${
                      drawerTab === id
                        ? 'bg-amber-500 text-stone-950'
                        : 'text-stone-300 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    {label}
                  </button>
                ))}
              </div>

              {drawerTab === 'drive' && (
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-stone-200">Day &amp; Night</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-amber-300">{hud.clockText}</span>
                      <button
                        type="button"
                        onClick={() => engineRef.current?.setCyclePlaying(!hud.cyclePlaying)}
                        aria-label={hud.cyclePlaying ? 'Pause day-night cycle' : 'Play day-night cycle'}
                        className="flex h-6 w-6 items-center justify-center rounded border border-white/15 text-stone-200 hover:bg-white/10"
                      >
                        {hud.cyclePlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3 fill-current" />}
                      </button>
                    </div>
                  </div>

                  <input
                    type="range"
                    min={0}
                    max={1439}
                    value={Math.floor(hud.clockMinutes)}
                    aria-label="Time of day"
                    onChange={(e) => engineRef.current?.setClockMinutes(Number(e.target.value))}
                    className="mt-2.5 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-white/15 accent-amber-400"
                  />

                  <div className="mt-2 grid grid-cols-4 gap-1">
                    {QUICK_TIMES.map((q) => (
                      <button
                        key={q.label}
                        type="button"
                        onClick={() => engineRef.current?.setClockMinutes(q.min)}
                        className="rounded border border-white/10 py-1 text-[11px] font-medium text-stone-200 transition hover:bg-white/10"
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>

                  <div className="mt-3 border-t border-white/10 pt-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-stone-300">Handling Mode (G)</span>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                        {hud.drivetrain}
                      </span>
                    </div>
                    <div className="mt-1.5 grid grid-cols-3 gap-1">
                      {DRIVE_MODES.map((dm) => (
                        <button
                          key={dm.id}
                          type="button"
                          onClick={() => engineRef.current?.setDriveMode(dm.id)}
                          className={`rounded py-1 text-[11px] font-semibold transition ${
                            hud.driveMode === dm.id
                              ? 'bg-sky-400 text-stone-950'
                              : 'border border-white/10 text-stone-200 hover:bg-white/10'
                          }`}
                        >
                          {dm.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="mt-3 border-t border-white/10 pt-2.5">
                    <span className="font-medium text-stone-300">Camera</span>
                    <div className="mt-1.5 grid grid-cols-4 gap-1">
                      {CAM_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => engineRef.current?.setCameraPreset(opt.id)}
                          className={`rounded py-1 text-[11px] font-medium transition ${
                            hud.cameraPreset === opt.id
                              ? 'bg-amber-500 text-stone-950'
                              : 'border border-white/10 text-stone-200 hover:bg-white/10'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {drawerTab === 'garage' && (
                <div className="space-y-3">
                  <div>
                    <span className="font-medium text-stone-300">Vehicle Model</span>
                    <div className="mt-1.5 grid grid-cols-2 gap-1">
                      {VEHICLE_CATALOG.map((v, idx) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => engineRef.current?.cycleVehicle(idx)}
                          className={`truncate rounded px-2 py-1.5 text-left text-[11px] font-medium transition ${
                            hud.vehicleIndex === idx
                              ? 'bg-amber-500 text-stone-950'
                              : 'border border-white/10 text-stone-200 hover:bg-white/10'
                          }`}
                        >
                          {v.name.replace('Modern ', '')}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-stone-300">Gloss Clearcoat Paint</span>
                      <Palette className="h-3.5 w-3.5 text-stone-400" />
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      {PAINT_SWATCHES.map((swatch) => {
                        const selected = activePaintHex === swatch.hex;
                        return (
                          <button
                            key={swatch.label}
                            type="button"
                            title={swatch.label}
                            aria-label={`Paint ${swatch.label}`}
                            onClick={() =>
                              engineRef.current?.updateVehicleCustomization({ paintColor: swatch.hex })
                            }
                            className={`h-6 w-6 rounded-full border-2 transition ${
                              selected ? 'scale-110 border-amber-400' : 'border-white/25 hover:scale-105'
                            }`}
                            style={{ backgroundColor: swatch.css }}
                          />
                        );
                      })}
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-2.5">
                    <span className="font-medium text-stone-300">Alloy Rims</span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1">
                      {(['chrome', 'black', 'gold'] as const).map((rim) => (
                        <button
                          key={rim}
                          type="button"
                          onClick={() => engineRef.current?.updateVehicleCustomization({ rimStyle: rim })}
                          className={`rounded py-1 text-[11px] font-medium capitalize transition ${
                            (hud.vehicleCustom.rimStyle ?? 'chrome') === rim
                              ? 'bg-amber-500 text-stone-950'
                              : 'border border-white/10 text-stone-200 hover:bg-white/10'
                          }`}
                        >
                          {rim}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-2.5">
                    <span className="font-medium text-stone-300">Suspension Stance</span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1">
                      {(['low', 'stock', 'lifted'] as const).map((stance) => (
                        <button
                          key={stance}
                          type="button"
                          onClick={() => engineRef.current?.updateVehicleCustomization({ stance })}
                          className={`rounded py-1 text-[11px] font-medium capitalize transition ${
                            (hud.vehicleCustom.stance ?? 'stock') === stance
                              ? 'bg-sky-400 text-stone-950'
                              : 'border border-white/10 text-stone-200 hover:bg-white/10'
                          }`}
                        >
                          {stance}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
                    <span className="font-medium text-stone-300">Rear Aero Wing</span>
                    <button
                      type="button"
                      onClick={() =>
                        engineRef.current?.updateVehicleCustomization({
                          spoiler: hud.vehicleCustom.spoiler === false,
                        })
                      }
                      className={`rounded px-3 py-1 text-[11px] font-semibold transition ${
                        hud.vehicleCustom.spoiler !== false
                          ? 'bg-emerald-500 text-stone-950'
                          : 'border border-white/15 text-stone-300 hover:bg-white/10'
                      }`}
                    >
                      {hud.vehicleCustom.spoiler !== false ? 'Installed' : 'Removed'}
                    </button>
                  </div>
                </div>
              )}

              {drawerTab === 'style' && (
                <div className="space-y-3">
                  <div>
                    <span className="font-medium text-stone-300">Outfit Color</span>
                    <div className="mt-2 flex items-center gap-2">
                      {COAT_SWATCHES.map((swatch) => (
                        <button
                          key={swatch.label}
                          type="button"
                          title={swatch.label}
                          aria-label={`Coat ${swatch.label}`}
                          onClick={() =>
                            engineRef.current?.updateCharacterCustomization({ jacketColor: swatch.hex })
                          }
                          className={`h-6 w-6 rounded-full border-2 transition ${
                            hud.humanCustom.jacketColor === swatch.hex
                              ? 'scale-110 border-amber-400'
                              : 'border-white/25 hover:scale-105'
                          }`}
                          style={{ backgroundColor: swatch.css }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-2.5">
                    <span className="font-medium text-stone-300">Clothing Style</span>
                    <div className="mt-1.5 grid grid-cols-4 gap-1">
                      {(
                        [
                          { id: 'jacket', label: 'Jacket' },
                          { id: 'hoodie', label: 'Hoodie' },
                          { id: 'shirt', label: 'Shirt' },
                          { id: 'puffer', label: 'Puffer' },
                        ] as const
                      ).map((fit) => (
                        <button
                          key={fit.id}
                          type="button"
                          onClick={() =>
                            engineRef.current?.updateCharacterCustomization({
                              outfitStyle: fit.id,
                              quilted: fit.id === 'puffer',
                            })
                          }
                          className={`rounded py-1 text-[11px] font-medium transition ${
                            (hud.humanCustom.outfitStyle ?? 'jacket') === fit.id
                              ? 'bg-amber-500 text-stone-950'
                              : 'border border-white/10 text-stone-200 hover:bg-white/10'
                          }`}
                        >
                          {fit.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-2.5">
                    <span className="font-medium text-stone-300">Headwear</span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'beanie', label: 'Beanie' },
                          { id: 'cap', label: 'Cap' },
                          { id: 'none', label: 'Hair' },
                        ] as const
                      ).map((hat) => (
                        <button
                          key={hat.id}
                          type="button"
                          onClick={() =>
                            engineRef.current?.updateCharacterCustomization({
                              hatStyle: hat.id,
                              beanie: hat.id === 'beanie',
                            })
                          }
                          className={`rounded py-1 text-[11px] font-medium transition ${
                            (hud.humanCustom.hatStyle ?? 'beanie') === hat.id
                              ? 'bg-amber-500 text-stone-950'
                              : 'border border-white/10 text-stone-200 hover:bg-white/10'
                          }`}
                        >
                          {hat.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-2.5">
                    <span className="font-medium text-stone-300">Winter Scarf</span>
                    <div className="mt-1.5 grid grid-cols-4 gap-1">
                      {SCARF_OPTIONS.map((sc) => (
                        <button
                          key={sc.label}
                          type="button"
                          onClick={() =>
                            engineRef.current?.updateCharacterCustomization({ scarfColor: sc.hex })
                          }
                          className={`rounded py-1 text-[11px] font-medium transition ${
                            hud.humanCustom.scarfColor === sc.hex
                              ? 'bg-amber-500 text-stone-950'
                              : 'border border-white/10 text-stone-200 hover:bg-white/10'
                          }`}
                        >
                          {sc.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 border-t border-white/10 pt-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        engineRef.current?.updateCharacterCustomization({
                          glasses: !hud.humanCustom.glasses,
                        })
                      }
                      className={`rounded py-1.5 text-[11px] font-semibold transition ${
                        hud.humanCustom.glasses
                          ? 'bg-sky-400 text-stone-950'
                          : 'border border-white/15 text-stone-300 hover:bg-white/10'
                      }`}
                    >
                      Shades: {hud.humanCustom.glasses ? 'On' : 'Off'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        engineRef.current?.updateCharacterCustomization({
                          backpack: !hud.humanCustom.backpack,
                        })
                      }
                      className={`rounded py-1.5 text-[11px] font-semibold transition ${
                        hud.humanCustom.backpack
                          ? 'bg-sky-400 text-stone-950'
                          : 'border border-white/15 text-stone-300 hover:bg-white/10'
                      }`}
                    >
                      Pack: {hud.humanCustom.backpack ? 'On' : 'Off'}
                    </button>
                  </div>
                </div>
              )}

              {drawerTab === 'optimize' && (
                <div className="space-y-2.5" data-testid="optimization-panel">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-stone-200">Quality Preset</span>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                        {hud.optimization.preset}
                      </span>
                    </div>
                    <div className="mt-1.5 grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'ultra', label: 'Ultra' },
                          { id: 'balanced', label: 'Balanced' },
                          { id: 'performance', label: 'Fast FPS' },
                        ] as const
                      ).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => applyOpt({}, p.id)}
                          className={`rounded py-1.5 text-[11px] font-semibold transition ${
                            hud.optimization.preset === p.id
                              ? 'bg-amber-500 text-stone-950'
                              : 'border border-white/10 text-stone-200 hover:bg-white/10'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-2.5">
                    <span className="font-medium text-stone-300">Render Resolution</span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1">
                      {(
                        [
                          { val: 0.65, label: '65%' },
                          { val: 0.85, label: '85%' },
                          { val: 1.0, label: '100%' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => applyOpt({ renderScale: opt.val })}
                          className={`rounded py-1 text-[11px] font-medium transition ${
                            hud.optimization.renderScale === opt.val
                              ? 'bg-sky-400 text-stone-950 font-semibold'
                              : 'border border-white/10 text-stone-200 hover:bg-white/10'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-2.5">
                    <span className="font-medium text-stone-300">View Distance</span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'near', label: 'Near' },
                          { id: 'medium', label: 'Med' },
                          { id: 'far', label: 'Far' },
                        ] as const
                      ).map((vd) => (
                        <button
                          key={vd.id}
                          type="button"
                          onClick={() => applyOpt({ viewDistance: vd.id })}
                          className={`rounded py-1 text-[11px] font-medium transition ${
                            hud.optimization.viewDistance === vd.id
                              ? 'bg-amber-500 text-stone-950 font-semibold'
                              : 'border border-white/10 text-stone-200 hover:bg-white/10'
                          }`}
                        >
                          {vd.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-2.5">
                    <span className="font-medium text-stone-300">Traffic &amp; Pedestrians</span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'low', label: 'Low' },
                          { id: 'medium', label: 'Med' },
                          { id: 'full', label: 'Full' },
                        ] as const
                      ).map((cd) => (
                        <button
                          key={cd.id}
                          type="button"
                          onClick={() => applyOpt({ crowdDensity: cd.id })}
                          className={`rounded py-1 text-[11px] font-medium transition ${
                            hud.optimization.crowdDensity === cd.id
                              ? 'bg-amber-500 text-stone-950 font-semibold'
                              : 'border border-white/10 text-stone-200 hover:bg-white/10'
                          }`}
                        >
                          {cd.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-2.5">
                    <span className="font-medium text-stone-300">Snowfall Particles</span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'off', label: 'Off' },
                          { id: 'light', label: 'Light' },
                          { id: 'full', label: 'Full' },
                        ] as const
                      ).map((sd) => (
                        <button
                          key={sd.id}
                          type="button"
                          onClick={() => applyOpt({ snowDensity: sd.id })}
                          className={`rounded py-1 text-[11px] font-medium transition ${
                            hud.optimization.snowDensity === sd.id
                              ? 'bg-sky-400 text-stone-950 font-semibold'
                              : 'border border-white/10 text-stone-200 hover:bg-white/10'
                          }`}
                        >
                          {sd.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 border-t border-white/10 pt-2.5">
                    <button
                      type="button"
                      onClick={() => applyOpt({ shadows: !hud.optimization.shadows })}
                      className={`rounded py-1.5 text-[11px] font-semibold transition ${
                        hud.optimization.shadows
                          ? 'bg-emerald-500 text-stone-950'
                          : 'border border-white/15 text-stone-300 hover:bg-white/10'
                      }`}
                    >
                      Shadows: {hud.optimization.shadows ? 'On' : 'Off'}
                    </button>
                    <button
                      type="button"
                      onClick={() => applyOpt({ bloom: !hud.optimization.bloom })}
                      className={`rounded py-1.5 text-[11px] font-semibold transition ${
                        hud.optimization.bloom
                          ? 'bg-emerald-500 text-stone-950'
                          : 'border border-white/15 text-stone-300 hover:bg-white/10'
                      }`}
                    >
                      Glow FX: {hud.optimization.bloom ? 'On' : 'Off'}
                    </button>
                  </div>
                </div>
              )}

              {drawerTab === 'settings' && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-stone-200">Speedometer HUD (V)</span>
                    <button
                      type="button"
                      onClick={() => setSpeedoVisible((prev) => !prev)}
                      className={`rounded px-3 py-1 text-[11px] font-semibold transition ${
                        speedoVisible
                          ? 'bg-emerald-500 text-stone-950'
                          : 'border border-white/15 text-stone-300 hover:bg-white/10'
                      }`}
                    >
                      {speedoVisible ? 'Shown' : 'Closed'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
                    <span className="font-medium text-stone-200">Flying / Hover Mode (Up)</span>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.toggleFlyMode()}
                      className={`rounded px-3 py-1 text-[11px] font-semibold transition ${
                        hud.flyMode
                          ? 'bg-amber-400 text-stone-950'
                          : 'border border-white/15 text-stone-300 hover:bg-white/10'
                      }`}
                    >
                      {hud.flyMode ? 'Active (Up)' : 'Off'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
                    <span className="font-medium text-stone-200">Snowfall Weather</span>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.setSnowEnabled(!hud.snowEnabled)}
                      className={`flex items-center gap-1 rounded px-3 py-1 text-[11px] font-semibold transition ${
                        hud.snowEnabled
                          ? 'bg-sky-400 text-stone-950'
                          : 'border border-white/15 text-stone-300 hover:bg-white/10'
                      }`}
                    >
                      <CloudSnow className="h-3.5 w-3.5" />
                      {hud.snowEnabled ? 'On' : 'Off'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
                    <span className="font-medium text-stone-200">Sound &amp; Engine Audio</span>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.toggleMute()}
                      aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                      className={`flex items-center gap-1 rounded px-3 py-1 text-[11px] font-semibold transition ${
                        !hud.muted
                          ? 'bg-amber-500 text-stone-950'
                          : 'border border-white/15 text-stone-300 hover:bg-white/10'
                      }`}
                    >
                      {hud.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                      {hud.muted ? 'Muted' : 'On'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
                    <span className="font-medium text-stone-200">Auto Day &amp; Night</span>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.setCyclePlaying(!hud.cyclePlaying)}
                      className={`rounded px-3 py-1 text-[11px] font-semibold transition ${
                        hud.cyclePlaying
                          ? 'bg-sky-400 text-stone-950'
                          : 'border border-white/15 text-stone-300 hover:bg-white/10'
                      }`}
                    >
                      {hud.cyclePlaying ? 'Playing' : 'Paused'}
                    </button>
                  </div>

                  <div className="border-t border-white/10 pt-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        engineRef.current?.resetToCorniche();
                        setControlsOpen(false);
                      }}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/15 py-1.5 text-[11px] font-semibold text-stone-200 transition hover:bg-white/10"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset Vehicle to Corniche
                    </button>
                  </div>

                  <div className="rounded-lg bg-black/35 px-2.5 py-2 text-[10px] leading-relaxed text-stone-400">
                    WASD Drive/Walk · Shift Boost/Sprint · Space Brake · G Mode · X Exit/Enter · V Speedometer · C Camera · T Time · M Map
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Bottom-left Circular Radar Minimap */}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              setMapOpen(true);
            }}
            aria-label="Open full Cairo map"
            className="pointer-events-auto absolute bottom-5 left-5 overflow-hidden rounded-full shadow-2xl transition hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-amber-400"
            style={{ width: 146, height: 146 }}
          >
            <canvas
              ref={minimapCanvasRef}
              width={200}
              height={200}
              className="h-full w-full"
            />
          </button>

          {/* Spread On-Screen Steering Controls (comfortable gap from minimap) */}
          <div className="pointer-events-auto absolute bottom-5 left-[192px] flex items-center gap-4">
            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.inCar ? 'Steer left' : 'Turn left'}
              {...bindHold('left')}
              className="flex h-13 w-13 touch-none select-none items-center justify-center rounded-xl border border-white/15 text-stone-100 shadow-lg transition active:scale-95 active:border-amber-400 active:bg-amber-500/30"
              style={{ backgroundColor: 'rgba(14, 18, 26, 0.8)' }}
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.inCar ? 'Steer right' : 'Turn right'}
              {...bindHold('right')}
              className="flex h-13 w-13 touch-none select-none items-center justify-center rounded-xl border border-white/15 text-stone-100 shadow-lg transition active:scale-95 active:border-amber-400 active:bg-amber-500/30"
              style={{ backgroundColor: 'rgba(14, 18, 26, 0.8)' }}
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          </div>

          {/* Spread Exit / Enter Car button */}
          {(hud.inCar || hud.canEnterCar) && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                engineRef.current?.toggleInOutCar();
              }}
              aria-label={hud.inCar ? 'Exit car' : 'Enter car'}
              className={`pointer-events-auto absolute bottom-5 left-[340px] flex h-13 items-center gap-2 rounded-xl border px-4 text-sm font-semibold shadow-xl transition active:scale-95 ${
                hud.inCar
                  ? 'border-white/20 text-stone-100 hover:bg-white/15'
                  : 'border-amber-400/70 bg-amber-500 text-stone-950 hover:bg-amber-400'
              }`}
              style={hud.inCar ? { backgroundColor: 'rgba(14, 18, 26, 0.82)' } : undefined}
            >
              {hud.inCar ? (
                <>
                  <LogOut className="h-4 w-4" />
                  <span>Exit Car</span>
                </>
              ) : (
                <>
                  <Car className="h-4 w-4" />
                  <span>Enter Car</span>
                </>
              )}
            </button>
          )}

          {/* Spread On-Screen Gas / Brake / Boost Controls (adjusts smoothly when speedometer closes) */}
          <div
            className={`pointer-events-auto absolute bottom-5 flex items-center gap-3.5 transition-all duration-150 ${
              speedoVisible ? 'right-[286px]' : 'right-[134px]'
            }`}
          >
            {hud.flyMode && (
              <>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Fly Up (R)"
                  {...bindHold('up')}
                  className="flex h-13 w-13 touch-none select-none flex-col items-center justify-center rounded-xl border border-amber-400 text-amber-300 shadow-lg transition active:scale-95 active:bg-amber-400 active:text-stone-950"
                  style={{ backgroundColor: 'rgba(20, 24, 34, 0.88)' }}
                >
                  <ChevronUp className="h-5 w-5" />
                  <span className="text-[9px] font-bold uppercase tracking-wide leading-none">UP</span>
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Fly Down (F)"
                  {...bindHold('down')}
                  className="flex h-13 w-13 touch-none select-none flex-col items-center justify-center rounded-xl border border-sky-400 text-sky-300 shadow-lg transition active:scale-95 active:bg-sky-400 active:text-stone-950"
                  style={{ backgroundColor: 'rgba(20, 24, 34, 0.88)' }}
                >
                  <ChevronDown className="h-5 w-5" />
                  <span className="text-[9px] font-bold uppercase tracking-wide leading-none">DOWN</span>
                </button>
              </>
            )}
            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.inCar ? 'Boost' : 'Sprint'}
              {...bindHold('boost')}
              className="flex h-13 w-13 touch-none select-none items-center justify-center rounded-xl border border-sky-400/35 text-sky-300 shadow-lg transition active:scale-95 active:border-sky-300 active:bg-sky-500/35"
              style={{ backgroundColor: 'rgba(14, 18, 26, 0.82)' }}
            >
              <Zap className="h-5 w-5" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.inCar ? 'Brake and reverse' : 'Walk backward'}
              {...bindHold('backward')}
              className="flex h-13 w-13 touch-none select-none flex-col items-center justify-center rounded-xl border border-red-400/35 text-red-200 shadow-lg transition active:scale-95 active:border-red-400 active:bg-red-500/35"
              style={{ backgroundColor: 'rgba(14, 18, 26, 0.82)' }}
            >
              <ChevronDown className="h-5 w-5" />
              <span className="text-[9px] font-semibold uppercase tracking-wide leading-none">
                {hud.inCar ? 'Brk' : 'Back'}
              </span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.inCar ? 'Accelerate' : 'Walk forward'}
              {...bindHold('forward')}
              className="flex h-14 w-14 touch-none select-none flex-col items-center justify-center rounded-xl border border-amber-400/60 text-amber-300 shadow-lg transition active:scale-95 active:bg-amber-500 active:text-stone-950"
              style={{ backgroundColor: 'rgba(20, 24, 34, 0.88)' }}
            >
              <ChevronUp className="h-6 w-6" />
              <span className="text-[10px] font-bold uppercase tracking-wide leading-none">
                {hud.inCar ? 'Gas' : 'Walk'}
              </span>
            </button>
          </div>

          {/* Closeable Automotive Radial Cockpit Speedometer + Tachometer Cluster */}
          {speedoVisible ? (
            <div
              className="pointer-events-auto absolute right-5 bottom-5 w-[240px] rounded-2xl border border-white/14 px-3.5 pt-2.5 pb-3 shadow-2xl"
              style={{ backgroundColor: 'rgba(12, 16, 24, 0.86)' }}
              data-testid="speedometer-panel"
            >
              {/* Top micro-bar: Drive Mode switcher, Assist badges, and Close button */}
              <div className="mb-1 flex items-center justify-between gap-1">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    engineRef.current?.cycleDriveMode();
                  }}
                  title="Cycle Drive Mode (G)"
                  className="flex items-center gap-1 rounded-md border border-white/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300 transition hover:bg-white/10"
                  style={{ backgroundColor: 'rgba(255,255,255,0.05)' }}
                >
                  <span>{hud.driveMode}</span>
                  <span className="text-stone-400">·</span>
                  <span className="text-sky-300">{hud.drivetrain}</span>
                </button>

                <div className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wider">
                  {hud.isBraking && (
                    <span className="rounded bg-rose-500/25 px-1.5 py-0.5 text-rose-300">BRK</span>
                  )}
                  {hud.isDrifting && (
                    <span className="rounded bg-amber-500/25 px-1.5 py-0.5 text-amber-300">DRIFT</span>
                  )}
                  {hud.absActive && (
                    <span className="rounded bg-red-500/25 px-1.5 py-0.5 text-red-300">ABS</span>
                  )}
                  {hud.tcsActive && (
                    <span className="rounded bg-sky-500/25 px-1.5 py-0.5 text-sky-300">TCS</span>
                  )}
                  {!hud.isBraking && !hud.isDrifting && !hud.absActive && !hud.tcsActive && (
                    <span className="font-mono-num text-stone-400">{hud.clockText}</span>
                  )}
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setSpeedoVisible(false);
                    }}
                    title="Close Speedometer (V)"
                    aria-label="Close speedometer"
                    className="flex h-5 w-5 items-center justify-center rounded border border-white/12 text-stone-300 transition hover:bg-white/15 hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {/* Radial SVG Gauge + Hero Readout + 4-Wheel Suspension Load */}
              <div className="relative flex items-center justify-between">
                <div className="relative h-[112px] w-[154px]">
                  <svg viewBox="0 0 156 118" className="h-full w-full overflow-visible" aria-hidden="true">
                    <path
                      d={arcBgPath}
                      fill="none"
                      stroke="rgba(255,255,255,0.10)"
                      strokeWidth="9"
                      strokeLinecap="round"
                    />
                    <path
                      d={redlinePath}
                      fill="none"
                      stroke="rgba(239,68,68,0.45)"
                      strokeWidth="9"
                      strokeLinecap="round"
                    />
                    {arcFillPath && (
                      <path
                        d={arcFillPath}
                        fill="none"
                        stroke={rpmNorm > 0.82 ? '#ef4444' : rpmNorm > 0.6 ? '#f59e0b' : '#38bdf8'}
                        strokeWidth="9"
                        strokeLinecap="round"
                      />
                    )}
                    <g transform={`rotate(${needleAngle} 78 72)`}>
                      <line
                        x1="78"
                        y1="8"
                        x2="78"
                        y2="24"
                        stroke="#ffffff"
                        strokeWidth="3"
                        strokeLinecap="round"
                      />
                      <circle cx="78" cy="14" r="3.2" fill="#f59e0b" />
                    </g>
                  </svg>

                  <div className="pointer-events-none absolute inset-x-0 bottom-3.5 flex flex-col items-center">
                    <span
                      className="font-mono-num text-[34px] font-bold leading-none tracking-tight text-white"
                      data-testid="speedometer-value"
                    >
                      {hud.speedKmh}
                    </span>
                    <div className="mt-1 flex items-center gap-1.5 text-[10px] font-semibold">
                      <span className="text-stone-400">KM/H</span>
                      <span className="rounded bg-white/12 px-1.5 py-0.5 text-amber-300 leading-none">
                        {hud.gearLabel}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 4-Wheel Suspension Load & G-Meter Mini Telemetry */}
                <div className="flex w-[54px] flex-col items-end gap-1.5 pr-0.5">
                  <div className="grid grid-cols-2 gap-1" title="4-Wheel Suspension Load">
                    {hud.wheelCompression.map((comp, idx) => {
                      const fill = Math.min(100, Math.max(18, 45 + comp * 380));
                      return (
                        <div
                          key={idx}
                          className="relative h-5 w-2.5 overflow-hidden rounded-sm bg-white/10"
                        >
                          <div
                            className="absolute inset-x-0 bottom-0 transition-all duration-75"
                            style={{
                              height: `${fill}%`,
                              backgroundColor: fill > 78 ? '#f59e0b' : '#38bdf8',
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <div className="font-mono-num text-[10px] font-medium text-stone-300">
                    {hud.inCar ? `${(hud.rpm / 1000).toFixed(1)}k` : 'WALK'}
                  </div>
                  <div className="font-mono-num text-[9px] text-stone-400">
                    {Math.abs(hud.lateralG).toFixed(1)}G
                  </div>
                </div>
              </div>

              {/* Bottom telemetry footer: Tire Grip bar + Hull Integrity pips */}
              <div className="mt-1 flex items-center justify-between gap-2 border-t border-white/10 pt-2 text-[10px]">
                <div className="flex flex-1 items-center gap-1.5">
                  <span className="font-semibold text-stone-400">GRIP</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full transition-all duration-100"
                      style={{
                        width: `${gripPct}%`,
                        backgroundColor:
                          gripPct > 72 ? '#22c55e' : gripPct > 45 ? '#f59e0b' : '#ef4444',
                      }}
                    />
                  </div>
                  <span className="font-mono-num w-7 text-right font-semibold text-stone-200">
                    {gripPct}%
                  </span>
                </div>

                <div
                  className="flex items-center gap-1"
                  aria-label={`Hull integrity: ${Math.max(0, hud.maxBigHits - hud.bigHits)} of ${hud.maxBigHits} hits remaining`}
                  title={`Big hits taken: ${hud.bigHits}/${hud.maxBigHits}`}
                >
                  {Array.from({ length: hud.maxBigHits }).map((_, idx) => {
                    const intact = idx < Math.max(0, hud.maxBigHits - hud.bigHits);
                    const danger = hud.bigHits >= hud.maxBigHits;
                    return (
                      <span
                        key={idx}
                        className="h-2 w-2.5 rounded-sm transition-colors"
                        style={{
                          backgroundColor: !intact
                            ? 'rgba(255,255,255,0.12)'
                            : danger
                              ? '#ef4444'
                              : hud.bigHits >= 1
                                ? '#f59e0b'
                                : '#22c55e',
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                setSpeedoVisible(true);
              }}
              aria-label="Open speedometer"
              title="Open Speedometer (V)"
              className="pointer-events-auto absolute right-5 bottom-5 flex h-13 items-center gap-2 rounded-xl border border-white/15 px-3.5 text-xs font-semibold text-stone-100 shadow-xl transition hover:bg-white/15"
              style={{ backgroundColor: 'rgba(12, 16, 24, 0.84)' }}
            >
              <Gauge className="h-4 w-4 text-amber-400" />
              <span className="font-mono-num">{hud.speedKmh}</span>
            </button>
          )}
        </div>
      )}

      {/* PAUSE MODAL */}
      {hud.mode === 'paused' && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(10, 14, 20, 0.76)' }}
          role="dialog"
          aria-label="Game Paused"
        >
          <div
            className="w-full max-w-sm rounded-xl border border-white/10 p-6 shadow-2xl"
            style={{ backgroundColor: '#161b24' }}
          >
            <h2 className="font-display text-2xl font-semibold text-stone-100">Paused</h2>
            <p className="mt-0.5 text-xs text-stone-400">
              {hud.districtLabel} · {hud.nearestLandmark}
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border border-white/10 bg-black/25 p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-stone-400">Distance</div>
                <div className="font-mono-num mt-1 text-base font-semibold text-stone-100">
                  {hud.distanceDrivenKm.toFixed(2)} km
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/25 p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-stone-400">Top Speed</div>
                <div className="font-mono-num mt-1 text-base font-semibold text-amber-400">
                  {hud.topSpeedKmh}
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/25 p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-stone-400">Clock</div>
                <div className="font-mono-num mt-1 text-base font-semibold text-stone-100">
                  {hud.clockText}
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.setPaused(false)}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-stone-950 transition hover:bg-amber-400"
              >
                <Play className="h-4 w-4 fill-current" />
                Resume
              </button>
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.setPaused(false);
                  setMapOpen(true);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-4 py-2.5 text-sm font-medium text-stone-100 transition hover:bg-white/10"
              >
                <MapIcon className="h-4 w-4" />
                Open Cairo Map
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.resetToCorniche()}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-4 py-2.5 text-sm font-medium text-stone-300 transition hover:bg-white/10 hover:text-white"
              >
                <RotateCcw className="h-4 w-4" />
                Reset to Corniche
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INTERACTIVE FULL CAIRO ATLAS MODAL */}
      {mapOpen && (
        <CairoAtlasModal
          playerX={hud.playerX}
          playerZ={hud.playerZ}
          waypointId={hud.waypointLandmarkId}
          onClose={() => setMapOpen(false)}
          onSetWaypoint={(id) => engineRef.current?.setWaypoint(id)}
          onFastTravel={(id) => {
            setMapOpen(false);
            engineRef.current?.fastTravelToLandmark(id);
          }}
        />
      )}
    </div>
  );
}
