import * as THREE from 'three';
import { OVERVIEW_CAMERA, STAGE_FOCAL_POINT, VENUE_SECTIONS } from '../data/concerts';
import type {
  CameraMode,
  ConcertEvent,
  LightingPreset,
  Seat,
  SectionId,
  ZoomLens,
} from '../types/venue';

export interface VenueEngineCallbacks {
  onHoverSeat: (seat: Seat | null, pointer?: { x: number; y: number }) => void;
  onSelectSeat: (seat: Seat) => void;
  onFpsSample: (fps: number, drawCalls: number) => void;
  onWebGLError: (message: string) => void;
}

const ZOOM_FOV: Record<ZoomLens, number> = {
  '1x': 64,
  '2x': 35,
  '5x': 16,
};

const COLOR_AVAILABLE_PRIME = new THREE.Color('#4B74D4');
const COLOR_AVAILABLE_STANDARD = new THREE.Color('#3F65BF');
const COLOR_AVAILABLE_VALUE = new THREE.Color('#395AA6');
const COLOR_VIP = new THREE.Color('#D95F76');
const COLOR_SELECTED = new THREE.Color('#F2B84B');
const COLOR_HOVERED = new THREE.Color('#FFF0C2');
const COLOR_TAKEN = new THREE.Color('#222A3D');
const COLOR_FILTERED_OUT = new THREE.Color('#182030');

export class Venue3DEngine {
  private container: HTMLElement;
  private callbacks: VenueEngineCallbacks;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;

  private seats: Seat[] = [];
  private selectedSeatIds: Set<string> = new Set();
  private matchingSeatIds: Set<string> = new Set();
  private hoveredSeatIndex: number = -1;
  private povSeatId: string | null = null;

  private seatCushionMesh: THREE.InstancedMesh | null = null;
  private seatBackMesh: THREE.InstancedMesh | null = null;
  private seatGroup: THREE.Group;

  // Dynamic lighting & animated stage screen
  private ambientLight!: THREE.HemisphereLight;
  private hallFillLight!: THREE.DirectionalLight;
  private stageSpotLight!: THREE.PointLight;
  private stageRimLight!: THREE.PointLight;
  private beamMeshes: THREE.Mesh[] = [];
  private stageScreenCanvas!: HTMLCanvasElement;
  private stageScreenCtx!: CanvasRenderingContext2D;
  private stageScreenTexture!: THREE.CanvasTexture;
  private currentEvent: ConcertEvent;
  private lightingPreset: LightingPreset = 'showtime';

  // Camera state (zero allocations per frame)
  private cameraMode: CameraMode = 'overview';
  private zoomLens: ZoomLens = '1x';
  private currentFov = 50;
  private targetFov = 50;

  // Orbit spherical state
  private orbitTarget = new THREE.Vector3(
    OVERVIEW_CAMERA.target.x,
    OVERVIEW_CAMERA.target.y,
    OVERVIEW_CAMERA.target.z
  );
  private desiredOrbitTarget = new THREE.Vector3(
    OVERVIEW_CAMERA.target.x,
    OVERVIEW_CAMERA.target.y,
    OVERVIEW_CAMERA.target.z
  );
  private currentCamPos = new THREE.Vector3(
    OVERVIEW_CAMERA.position.x,
    OVERVIEW_CAMERA.position.y,
    OVERVIEW_CAMERA.position.z
  );
  private desiredCamPos = new THREE.Vector3(
    OVERVIEW_CAMERA.position.x,
    OVERVIEW_CAMERA.position.y,
    OVERVIEW_CAMERA.position.z
  );

  // Orbit drag spherical coords
  private spherical = new THREE.Spherical();
  private desiredSpherical = new THREE.Spherical();

  // POV look offsets
  private povBasePos = new THREE.Vector3();
  private povBaseYaw = 0;
  private povBasePitch = 0;
  private povYawOffset = 0;
  private povPitchOffset = 0;
  private desiredPovYawOffset = 0;
  private desiredPovPitchOffset = 0;

  // Scratch vectors (reused every frame)
  private readonly _lookVec = new THREE.Vector3();
  private readonly _raycaster = new THREE.Raycaster();
  private readonly _pointerNdc = new THREE.Vector2();
  private readonly _tmpColor = new THREE.Color();
  private readonly _tmpMatrix = new THREE.Matrix4();
  private readonly _tmpPos = new THREE.Vector3();
  private readonly _tmpQuat = new THREE.Quaternion();
  private readonly _tmpScale = new THREE.Vector3(1, 1, 1);
  private readonly _upVec = new THREE.Vector3(0, 1, 0);

  // Pointer interaction state
  private isDragging = false;
  private pointerDownPos = { x: 0, y: 0 };
  private lastPointerPos = { x: 0, y: 0 };
  private dragMoved = false;
  private pendingHoverEvent: PointerEvent | null = null;
  private lastHoverRaycastTime = 0;

  // Loop & performance tracking
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private elapsedSeconds = 0;
  private lastScreenDrawTime = 0;
  private fpsFrames = 0;
  private fpsWindowStart = 0;
  private disposed = false;
  private reducedMotion = false;
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, event: ConcertEvent, callbacks: VenueEngineCallbacks) {
    this.container = container;
    this.currentEvent = event;
    this.callbacks = callbacks;
    this.seatGroup = new THREE.Group();
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    try {
      this.initRenderer();
      this.initScene();
      this.buildArchitecture();
      this.initCameraSpherical();
      this.bindEvents();
      this.startLoop();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to initialize WebGL 3D context.';
      this.callbacks.onWebGLError(msg);
    }
  }

  private initRenderer(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(width, height, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = false;

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    canvas.setAttribute('aria-label', 'Interactive 3D Meridian Concert Hall seat view');
    this.container.appendChild(canvas);

    this.camera = new THREE.PerspectiveCamera(50, width / height, 0.2, 160);
    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.orbitTarget);
  }

  private initScene(): void {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#090D16');
    this.scene.fog = new THREE.FogExp2('#090D16', 0.0085);

    this.ambientLight = new THREE.HemisphereLight(0xa3bef7, 0x1e2842, 1.15);
    this.scene.add(this.ambientLight);

    this.hallFillLight = new THREE.DirectionalLight(0xdbe6ff, 0.95);
    this.hallFillLight.position.set(14, 28, 22);
    this.scene.add(this.hallFillLight);

    const counterFill = new THREE.DirectionalLight(0xf2c879, 0.42);
    counterFill.position.set(-16, 18, -10);
    this.scene.add(counterFill);

    this.stageSpotLight = new THREE.PointLight(this.currentEvent.stagePalette.beamHex, 95, 58, 1.35);
    this.stageSpotLight.position.set(0, 11.2, -13.5);
    this.scene.add(this.stageSpotLight);

    this.stageRimLight = new THREE.PointLight(this.currentEvent.stagePalette.accentHex, 55, 48, 1.45);
    this.stageRimLight.position.set(0, 6.8, -19.5);
    this.scene.add(this.stageRimLight);

    this.scene.add(this.seatGroup);
  }

  private buildArchitecture(): void {
    const hallMat = new THREE.MeshStandardMaterial({
      color: 0x161f33,
      roughness: 0.82,
      metalness: 0.14,
    });
    const woodStageMat = new THREE.MeshStandardMaterial({
      color: 0x3b2c21,
      roughness: 0.52,
      metalness: 0.14,
    });
    const brassTrimMat = new THREE.MeshBasicMaterial({
      color: 0xd9a13b,
    });
    const subtleLedMat = new THREE.MeshBasicMaterial({
      color: 0x456cc4,
    });

    // Main hall floor slab
    const floor = new THREE.Mesh(new THREE.BoxGeometry(46, 0.6, 62), hallMat);
    floor.position.set(0, -0.35, 2);
    this.scene.add(floor);

    // Orchestra raked deck (under Orchestra Center/Left/Right)
    const orchDeck = new THREE.Mesh(new THREE.BoxGeometry(36, 0.6, 15.5), hallMat);
    orchDeck.position.set(0, 1.55, 6.2);
    orchDeck.rotation.x = -0.21;
    this.scene.add(orchDeck);

    // Single-sided inward-facing outer concert hall walls:
    // Enclosed & architectural from Seat POV inside the hall,
    // automatically cutaway/transparent when orbiting from outside!
    const inwardWallMat = new THREE.MeshStandardMaterial({
      color: 0x121a2e,
      roughness: 0.88,
      metalness: 0.1,
      side: THREE.FrontSide,
    });

    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(62, 25), inwardWallMat);
    leftWall.position.set(-22.2, 12, 2);
    leftWall.rotation.y = Math.PI / 2;
    this.scene.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(62, 25), inwardWallMat);
    rightWall.position.set(22.2, 12, 2);
    rightWall.rotation.y = -Math.PI / 2;
    this.scene.add(rightWall);

    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(45, 25), inwardWallMat);
    backWall.position.set(0, 12.2, 33.2);
    backWall.rotation.y = Math.PI;
    this.scene.add(backWall);

    const stageBackWall = new THREE.Mesh(new THREE.PlaneGeometry(45, 25), inwardWallMat);
    stageBackWall.position.set(0, 12, -26.2);
    this.scene.add(stageBackWall);

    // Vertical acoustic timber/slate ribs along both side walls
    const ribGeo = new THREE.BoxGeometry(0.45, 18, 0.55);
    const ribMat = new THREE.MeshStandardMaterial({
      color: 0x1a2235,
      roughness: 0.72,
      metalness: 0.15,
    });
    for (let i = 0; i < 11; i++) {
      const z = -20 + i * 4.7;
      const ribL = new THREE.Mesh(ribGeo, ribMat);
      ribL.position.set(-21.6, 10.5, z);
      this.scene.add(ribL);

      const ribR = new THREE.Mesh(ribGeo, ribMat);
      ribR.position.set(21.6, 10.5, z);
      this.scene.add(ribR);
    }

    // MAIN STAGE DECK
    const mainStage = new THREE.Mesh(new THREE.BoxGeometry(25, 1.35, 12.5), woodStageMat);
    mainStage.position.set(0, 0.675, -18.2);
    this.scene.add(mainStage);

    // Stage front brass edge lip
    const stageLip = new THREE.Mesh(new THREE.BoxGeometry(25.1, 0.11, 0.14), brassTrimMat);
    stageLip.position.set(0, 1.36, -11.95);
    this.scene.add(stageLip);

    // THRUST RUNWAY / CATWALK into the Floor Pit
    const runway = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.22, 6.6), woodStageMat);
    runway.position.set(0, 0.61, -8.7);
    this.scene.add(runway);

    const runwayEdgeL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 6.6), brassTrimMat);
    runwayEdgeL.position.set(-1.82, 1.23, -8.7);
    this.scene.add(runwayEdgeL);

    const runwayEdgeR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 6.6), brassTrimMat);
    runwayEdgeR.position.set(1.82, 1.23, -8.7);
    this.scene.add(runwayEdgeR);

    const runwayTip = new THREE.Mesh(new THREE.BoxGeometry(3.72, 0.08, 0.1), brassTrimMat);
    runwayTip.position.set(0, 1.23, -5.4);
    this.scene.add(runwayTip);

    // STAGE SCALE PROPS: Grand Piano, Conductor Podium, Speaker Arrays & Performer Reference
    const propMat = new THREE.MeshStandardMaterial({
      color: 0x0c0f17,
      roughness: 0.35,
      metalness: 0.5,
    });
    const glowAccentMat = new THREE.MeshBasicMaterial({ color: 0xf2c15a });

    // Concert grand piano silhouette on stage left-center
    const pianoBody = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.85, 2.7), propMat);
    pianoBody.position.set(-3.2, 2.05, -15.8);
    pianoBody.rotation.y = 0.25;
    this.scene.add(pianoBody);

    // Central stage podium + microphone/performer scale marker (1.75m tall reference!)
    const podium = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.32, 20), propMat);
    podium.position.set(0, 1.52, -15.8);
    this.scene.add(podium);

    const performerTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.85, 6, 12), propMat);
    performerTorso.position.set(0, 2.52, -15.8);
    this.scene.add(performerTorso);

    const performerHead = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 12), propMat);
    performerHead.position.set(0, 3.24, -15.8);
    this.scene.add(performerHead);

    // Subtle orchestra music stands arc for depth & realism
    const standGeo = new THREE.BoxGeometry(0.45, 0.8, 0.08);
    for (let i = -4; i <= 4; i++) {
      if (i === 0) continue;
      const angle = i * 0.22;
      const stand = new THREE.Mesh(standGeo, propMat);
      stand.position.set(Math.sin(angle) * 6.5, 1.85, -18.5 + Math.cos(angle) * 2.1);
      stand.rotation.y = -angle;
      this.scene.add(stand);

      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.06), glowAccentMat);
      lamp.position.set(stand.position.x, 2.26, stand.position.z + 0.04);
      lamp.rotation.y = -angle;
      this.scene.add(lamp);
    }

    // Proscenium Line-Array Speakers flanking stage
    const speakerGeo = new THREE.BoxGeometry(1.1, 4.4, 1.2);
    const spkL = new THREE.Mesh(speakerGeo, propMat);
    spkL.position.set(-12.4, 7.2, -13.2);
    spkL.rotation.y = 0.22;
    this.scene.add(spkL);

    const spkR = new THREE.Mesh(speakerGeo, propMat);
    spkR.position.set(12.4, 7.2, -13.2);
    spkR.rotation.y = -0.22;
    this.scene.add(spkR);

    // LIVE ANIMATED PANORAMIC LED STAGE SCREEN
    this.stageScreenCanvas = document.createElement('canvas');
    this.stageScreenCanvas.width = 512;
    this.stageScreenCanvas.height = 256;
    const ctx = this.stageScreenCanvas.getContext('2d');
    if (ctx) {
      this.stageScreenCtx = ctx;
      this.drawStageScreen(0);
    }
    this.stageScreenTexture = new THREE.CanvasTexture(this.stageScreenCanvas);
    this.stageScreenTexture.colorSpace = THREE.SRGBColorSpace;
    // Flip horizontal UV so text reads forward on the inner BackSide of the curved screen
    this.stageScreenTexture.wrapS = THREE.RepeatWrapping;
    this.stageScreenTexture.repeat.x = -1;
    this.stageScreenTexture.offset.x = 1;

    const screenGeo = new THREE.CylinderGeometry(28, 28, 9.6, 32, 1, true, Math.PI * 0.87, Math.PI * 0.26);
    const screenMat = new THREE.MeshBasicMaterial({
      map: this.stageScreenTexture,
      side: THREE.BackSide,
    });
    const ledWall = new THREE.Mesh(screenGeo, screenMat);
    ledWall.position.set(0, 6.7, 4.3);
    this.scene.add(ledWall);

    // SIDE ACOUSTIC BOXES DECKS & BALUSTRADES
    for (const dir of [-1, 1]) {
      for (let b = 0; b < 4; b++) {
        const z = -7.2 + b * 4.4;
        const y = 5.15 + b * 0.28;
        const deck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.55, 3.85), hallMat);
        deck.position.set(dir * 18.2, y, z);
        this.scene.add(deck);

        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.88, 3.85), ribMat);
        rail.position.set(dir * 16.52, y + 0.62, z);
        this.scene.add(rail);

        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 3.85), brassTrimMat);
        trim.position.set(dir * 16.5, y + 1.07, z);
        this.scene.add(trim);
      }
    }

    // CURVED MEZZANINE DRESS CIRCLE BALCONY STRUCTURE
    const mezzFasciaGeo = new THREE.CylinderGeometry(
      28.4,
      28.4,
      1.15,
      40,
      1,
      true,
      -0.61,
      1.22
    );
    const mezzFascia = new THREE.Mesh(mezzFasciaGeo, ribMat);
    mezzFascia.material = new THREE.MeshStandardMaterial({
      color: 0x161f33,
      roughness: 0.72,
      metalness: 0.18,
      side: THREE.DoubleSide,
    });
    mezzFascia.position.set(0, 6.25, -15.5);
    this.scene.add(mezzFascia);

    const mezzTrimGeo = new THREE.CylinderGeometry(28.35, 28.35, 0.1, 40, 1, true, -0.61, 1.22);
    const mezzTrim = new THREE.Mesh(mezzTrimGeo, brassTrimMat);
    mezzTrim.material = new THREE.MeshBasicMaterial({ color: 0xd9a13b, side: THREE.DoubleSide });
    mezzTrim.position.set(0, 6.84, -15.5);
    this.scene.add(mezzTrim);

    // Mezzanine under-deck slab
    const mezzDeck = new THREE.Mesh(new THREE.BoxGeometry(38, 0.55, 11.5), hallMat);
    mezzDeck.position.set(0, 7.45, 17.5);
    mezzDeck.rotation.x = -0.4;
    this.scene.add(mezzDeck);

    // CURVED GRAND BALCONY UPPER TIER STRUCTURE
    const balcFasciaGeo = new THREE.CylinderGeometry(
      34.8,
      34.8,
      1.2,
      44,
      1,
      true,
      -0.59,
      1.18
    );
    const balcFascia = new THREE.Mesh(
      balcFasciaGeo,
      new THREE.MeshStandardMaterial({
        color: 0x151d30,
        roughness: 0.75,
        metalness: 0.15,
        side: THREE.DoubleSide,
      })
    );
    balcFascia.position.set(0, 11.35, -16.2);
    this.scene.add(balcFascia);

    const balcTrimGeo = new THREE.CylinderGeometry(34.75, 34.75, 0.1, 44, 1, true, -0.59, 1.18);
    const balcTrim = new THREE.Mesh(
      balcTrimGeo,
      new THREE.MeshBasicMaterial({ color: 0x5c82d6, side: THREE.DoubleSide })
    );
    balcTrim.position.set(0, 11.96, -16.2);
    this.scene.add(balcTrim);

    const balcDeck = new THREE.Mesh(new THREE.BoxGeometry(40, 0.6, 10.5), hallMat);
    balcDeck.position.set(0, 12.8, 23.6);
    balcDeck.rotation.x = -0.48;
    this.scene.add(balcDeck);

    // ACOUSTIC CEILING CANOPY CLOUDS & LIGHTING TRUSS
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0x121929,
      roughness: 0.85,
      metalness: 0.12,
    });
    for (let i = 0; i < 4; i++) {
      const cloud = new THREE.Mesh(new THREE.BoxGeometry(28 - i * 1.4, 0.35, 4.2), cloudMat);
      cloud.position.set(0, 18.8 + i * 0.8, -10 + i * 9.5);
      cloud.rotation.x = 0.08;
      this.scene.add(cloud);

      const strip = new THREE.Mesh(new THREE.BoxGeometry(26 - i * 1.4, 0.06, 0.08), subtleLedMat);
      strip.position.set(0, 18.6 + i * 0.8, -8 + i * 9.5);
      this.scene.add(strip);
    }

    // Overhead Stage Lighting Truss
    const truss = new THREE.Mesh(new THREE.BoxGeometry(21, 0.45, 0.45), propMat);
    truss.position.set(0, 13.8, -14.2);
    this.scene.add(truss);

    // VOLUMETRIC STAGE SPOTLIGHT CONES (lightweight additive geometry, zero shadow overhead)
    const beamGeo = new THREE.ConeGeometry(2.6, 15.2, 20, 1, true);
    beamGeo.translate(0, -7.6, 0);

    const beamPositions = [-8.5, -5.2, -2.1, 0, 2.1, 5.2, 8.5];
    beamPositions.forEach((bx, idx) => {
      const isPrimary = idx % 2 === 0;
      const beamMat = new THREE.MeshBasicMaterial({
        color: isPrimary
          ? this.currentEvent.stagePalette.beamHex
          : this.currentEvent.stagePalette.accentHex,
        transparent: true,
        opacity: 0.085,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(bx, 13.6, -14.2);
      beam.rotation.z = -bx * 0.032;
      beam.rotation.x = 0.14;
      beam.userData = { baseRotZ: -bx * 0.032, phase: idx * 0.9, isPrimary };
      this.beamMeshes.push(beam);
      this.scene.add(beam);
    });
  }

  private drawStageScreen(timeSec: number): void {
    const ctx = this.stageScreenCtx;
    if (!ctx) return;

    const w = this.stageScreenCanvas.width;
    const h = this.stageScreenCanvas.height;
    const { primary, secondary, accent } = this.currentEvent.stagePalette;
    const mode = this.currentEvent.stageVisualMode;

    // Deep hue-locked stage backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, '#090F1E');
    bgGrad.addColorStop(0.55, '#111B33');
    bgGrad.addColorStop(1, '#090E1B');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle atmospheric central glow
    const rad = ctx.createRadialGradient(w * 0.5, h * 0.46, 14, w * 0.5, h * 0.46, w * 0.48);
    rad.addColorStop(0, `${primary}55`);
    rad.addColorStop(0.5, `${secondary}24`);
    rad.addColorStop(1, 'rgba(9, 13, 22, 0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, w, h);

    if (mode === 'symphony') {
      // Flowing golden harmonic waveforms
      for (let layer = 0; layer < 4; layer++) {
        ctx.beginPath();
        const amp = 14 + layer * 8;
        const freq = 0.014 + layer * 0.004;
        const yBase = h * 0.54 + (layer - 1.5) * 18;
        for (let x = 0; x <= w; x += 8) {
          const y =
            yBase +
            Math.sin(x * freq + timeSec * (1.1 + layer * 0.25) + layer) *
              amp *
              Math.sin((x / w) * Math.PI);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = layer % 2 === 0 ? `${primary}AA` : `${secondary}88`;
        ctx.lineWidth = layer === 0 ? 2.6 : 1.6;
        ctx.stroke();
      }
    } else if (mode === 'aurora') {
      // Sweeping vertical aurora curtains
      for (let i = 0; i < 18; i++) {
        const x = (i / 17) * w;
        const wave = Math.sin(timeSec * 0.9 + i * 0.55) * 28;
        const barGrad = ctx.createLinearGradient(x, 20 + wave, x, h - 20);
        barGrad.addColorStop(0, 'rgba(92, 141, 246, 0)');
        barGrad.addColorStop(0.45, i % 3 === 0 ? `${secondary}66` : `${primary}77`);
        barGrad.addColorStop(1, 'rgba(9, 13, 22, 0)');
        ctx.fillStyle = barGrad;
        ctx.fillRect(x - 16, 12, 32, h - 24);
      }
    } else {
      // Warm acoustic concentric resonance rings
      for (let r = 0; r < 6; r++) {
        const radius = ((r * 38 + timeSec * 16) % 210) + 18;
        const alpha = Math.max(0, 1 - radius / 225);
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.52, radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(232, 165, 89, ${(alpha * 0.55).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    // Minimal typographic concert crest centered on stage backdrop
    ctx.textAlign = 'center';
    ctx.fillStyle = `${accent}D9`;
    ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(this.currentEvent.artist.toUpperCase(), w * 0.5, h * 0.43);

    ctx.fillStyle = '#F3F6FC';
    ctx.font = 'italic 34px "Instrument Serif", Georgia, serif';
    ctx.fillText(this.currentEvent.title, w * 0.5, h * 0.58);

    ctx.fillStyle = 'rgba(210, 222, 245, 0.55)';
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.fillText('MERIDIAN CONCERT HALL · LIVE', w * 0.5, h * 0.72);
  }

  public setEvent(event: ConcertEvent): void {
    this.currentEvent = event;
    this.stageSpotLight.color.setHex(event.stagePalette.beamHex);
    this.stageRimLight.color.setHex(event.stagePalette.accentHex);

    for (const beam of this.beamMeshes) {
      const mat = beam.material as THREE.MeshBasicMaterial;
      const isPrimary = Boolean(beam.userData.isPrimary);
      mat.color.setHex(isPrimary ? event.stagePalette.beamHex : event.stagePalette.accentHex);
    }

    this.drawStageScreen(this.elapsedSeconds);
    if (this.stageScreenTexture) {
      this.stageScreenTexture.needsUpdate = true;
    }
  }

  public setSeats(
    seats: Seat[],
    selectedIds: ReadonlySet<string>,
    matchingIds: ReadonlySet<string>
  ): void {
    const geometryChanged = this.seats.length !== seats.length;
    this.seats = seats;
    this.selectedSeatIds = new Set(selectedIds);
    this.matchingSeatIds = new Set(matchingIds);

    if (geometryChanged || !this.seatCushionMesh || !this.seatBackMesh) {
      this.rebuildSeatInstancedMeshes();
    } else {
      this.refreshSeatColors();
    }
  }

  private rebuildSeatInstancedMeshes(): void {
    if (this.seatCushionMesh) {
      this.seatGroup.remove(this.seatCushionMesh);
      this.seatCushionMesh.geometry.dispose();
      (this.seatCushionMesh.material as THREE.Material).dispose();
    }
    if (this.seatBackMesh) {
      this.seatGroup.remove(this.seatBackMesh);
      this.seatBackMesh.geometry.dispose();
      (this.seatBackMesh.material as THREE.Material).dispose();
    }

    const count = this.seats.length;
    if (count === 0) return;

    const cushionGeo = new THREE.BoxGeometry(0.56, 0.14, 0.52);
    const backGeo = new THREE.BoxGeometry(0.56, 0.58, 0.13);

    const seatMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.62,
      metalness: 0.12,
    });
    const backMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.55,
      metalness: 0.14,
    });

    this.seatCushionMesh = new THREE.InstancedMesh(cushionGeo, seatMat, count);
    this.seatBackMesh = new THREE.InstancedMesh(backGeo, backMat, count);

    const backOffset = new THREE.Vector3();
    const tiltQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.14);

    for (let i = 0; i < count; i++) {
      const seat = this.seats[i]!;
      // Seat cushion
      this._tmpQuat.setFromAxisAngle(this._upVec, seat.rotationY);
      this._tmpPos.set(seat.position.x, seat.position.y + 0.34, seat.position.z);
      this._tmpMatrix.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
      this.seatCushionMesh.setMatrixAt(i, this._tmpMatrix);

      // Seat backrest slightly behind cushion
      backOffset.set(0, 0.31, -0.22).applyQuaternion(this._tmpQuat);
      this._tmpPos.set(
        seat.position.x + backOffset.x,
        seat.position.y + 0.34 + backOffset.y,
        seat.position.z + backOffset.z
      );
      this._tmpQuat.multiply(tiltQuat);
      this._tmpMatrix.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
      this.seatBackMesh.setMatrixAt(i, this._tmpMatrix);
    }

    this.seatCushionMesh.instanceMatrix.needsUpdate = true;
    this.seatBackMesh.instanceMatrix.needsUpdate = true;
    this.seatCushionMesh.computeBoundingSphere();
    this.seatBackMesh.computeBoundingSphere();

    this.seatGroup.add(this.seatCushionMesh);
    this.seatGroup.add(this.seatBackMesh);

    this.refreshSeatColors();
  }

  public updateSelectionAndFilters(
    selectedIds: ReadonlySet<string>,
    matchingIds: ReadonlySet<string>,
    povSeatId: string | null
  ): void {
    this.selectedSeatIds = new Set(selectedIds);
    this.matchingSeatIds = new Set(matchingIds);
    this.povSeatId = povSeatId;
    this.refreshSeatColors();
  }

  private getSeatColor(seat: Seat, index: number): THREE.Color {
    if (index === this.hoveredSeatIndex && seat.status === 'available') {
      return COLOR_HOVERED;
    }
    if (this.selectedSeatIds.has(seat.id) || this.povSeatId === seat.id) {
      return COLOR_SELECTED;
    }
    if (seat.status === 'taken') {
      return COLOR_TAKEN;
    }
    if (!this.matchingSeatIds.has(seat.id)) {
      return COLOR_FILTERED_OUT;
    }
    if (seat.tier === 'vip') return COLOR_VIP;
    if (seat.tier === 'prime') return COLOR_AVAILABLE_PRIME;
    if (seat.tier === 'value') return COLOR_AVAILABLE_VALUE;
    return COLOR_AVAILABLE_STANDARD;
  }

  private refreshSeatColors(): void {
    if (!this.seatCushionMesh || !this.seatBackMesh) return;
    for (let i = 0; i < this.seats.length; i++) {
      const seat = this.seats[i]!;
      const c = this.getSeatColor(seat, i);
      this.seatCushionMesh.setColorAt(i, c);
      // Slight contrast lift on backrest so row rhythm reads crisply
      this._tmpColor.copy(c).multiplyScalar(1.08);
      this.seatBackMesh.setColorAt(i, this._tmpColor);
    }
    if (this.seatCushionMesh.instanceColor) {
      this.seatCushionMesh.instanceColor.needsUpdate = true;
    }
    if (this.seatBackMesh.instanceColor) {
      this.seatBackMesh.instanceColor.needsUpdate = true;
    }
  }

  private initCameraSpherical(): void {
    const offset = this.desiredCamPos.clone().sub(this.desiredOrbitTarget);
    this.spherical.setFromVector3(offset);
    this.desiredSpherical.copy(this.spherical);
  }

  public setLightingPreset(preset: LightingPreset): void {
    this.lightingPreset = preset;
    if (preset === 'house') {
      this.ambientLight.intensity = 1.95;
      this.hallFillLight.intensity = 1.45;
      this.stageSpotLight.intensity = 45;
      this.scene.background = new THREE.Color('#131B2E');
      (this.scene.fog as THREE.FogExp2).color.set('#131B2E');
      for (const beam of this.beamMeshes) {
        (beam.material as THREE.MeshBasicMaterial).opacity = 0.03;
      }
    } else {
      this.ambientLight.intensity = 1.15;
      this.hallFillLight.intensity = 0.95;
      this.stageSpotLight.intensity = 95;
      this.scene.background = new THREE.Color('#090D16');
      (this.scene.fog as THREE.FogExp2).color.set('#090D16');
      for (const beam of this.beamMeshes) {
        (beam.material as THREE.MeshBasicMaterial).opacity = 0.11;
      }
    }
  }

  public setZoomLens(lens: ZoomLens): void {
    this.zoomLens = lens;
    if (this.cameraMode === 'pov') {
      this.targetFov = ZOOM_FOV[lens];
    }
  }

  public focusOverview(): void {
    this.cameraMode = 'overview';
    this.povSeatId = null;
    this.targetFov = 50;
    this.desiredOrbitTarget.set(
      OVERVIEW_CAMERA.target.x,
      OVERVIEW_CAMERA.target.y,
      OVERVIEW_CAMERA.target.z
    );
    const offset = new THREE.Vector3(
      OVERVIEW_CAMERA.position.x - OVERVIEW_CAMERA.target.x,
      OVERVIEW_CAMERA.position.y - OVERVIEW_CAMERA.target.y,
      OVERVIEW_CAMERA.position.z - OVERVIEW_CAMERA.target.z
    );
    this.desiredSpherical.setFromVector3(offset);
    this.refreshSeatColors();
  }

  public focusSection(sectionId: SectionId): void {
    const meta = VENUE_SECTIONS[sectionId];
    this.cameraMode = 'section';
    this.povSeatId = null;
    this.targetFov = 48;
    this.desiredOrbitTarget.set(meta.cameraTarget.x, meta.cameraTarget.y, meta.cameraTarget.z);
    const offset = new THREE.Vector3(
      meta.cameraPosition.x - meta.cameraTarget.x,
      meta.cameraPosition.y - meta.cameraTarget.y,
      meta.cameraPosition.z - meta.cameraTarget.z
    );
    this.desiredSpherical.setFromVector3(offset);
    this.refreshSeatColors();
  }

  public enterSeatPov(seat: Seat): void {
    this.cameraMode = 'pov';
    this.povSeatId = seat.id;
    this.povBasePos.set(seat.eyePosition.x, seat.eyePosition.y, seat.eyePosition.z);

    // Compute direct yaw & pitch toward stage focal point
    const dx = STAGE_FOCAL_POINT.x - seat.eyePosition.x;
    const dy = STAGE_FOCAL_POINT.y - seat.eyePosition.y;
    const dz = STAGE_FOCAL_POINT.z - seat.eyePosition.z;
    const horizDist = Math.hypot(dx, dz);

    this.povBaseYaw = Math.atan2(dx, dz);
    this.povBasePitch = Math.atan2(dy, horizDist);
    this.povYawOffset = 0;
    this.povPitchOffset = 0;
    this.desiredPovYawOffset = 0;
    this.desiredPovPitchOffset = 0;
    this.targetFov = ZOOM_FOV[this.zoomLens];

    // If entering POV immediately on initial load (e.g. deep-link ?seat=...), snap cleanly
    if (this.elapsedSeconds < 0.35) {
      this.currentCamPos.copy(this.povBasePos);
      this.currentFov = this.targetFov;
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    this.refreshSeatColors();
  }

  private bindEvents(): void {
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    el.addEventListener('pointerleave', this.handlePointerLeave);
    el.addEventListener('wheel', this.handleWheel, { passive: false });

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.isDragging = true;
    this.dragMoved = false;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.lastPointerPos = { x: e.clientX, y: e.clientY };
    this.renderer.domElement.style.cursor = 'grabbing';
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.isDragging) {
      const dx = e.clientX - this.lastPointerPos.x;
      const dy = e.clientY - this.lastPointerPos.y;
      this.lastPointerPos = { x: e.clientX, y: e.clientY };

      if (
        Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y) > 5
      ) {
        this.dragMoved = true;
      }

      if (this.cameraMode === 'pov') {
        // Gentle head-turn look-around in seat POV
        this.desiredPovYawOffset = THREE.MathUtils.clamp(
          this.desiredPovYawOffset + dx * 0.0042,
          -0.78,
          0.78
        );
        this.desiredPovPitchOffset = THREE.MathUtils.clamp(
          this.desiredPovPitchOffset + dy * 0.0032,
          -0.32,
          0.38
        );
      } else {
        // Orbit around concert hall smoothly
        this.desiredSpherical.theta -= dx * 0.0062;
        this.desiredSpherical.phi = THREE.MathUtils.clamp(
          this.desiredSpherical.phi - dy * 0.0052,
          0.32,
          1.34
        );
      }
      return;
    }

    // Only raycast hover if pointer is inside canvas and not in POV mode
    if (this.cameraMode !== 'pov' && e.target === this.renderer.domElement) {
      this.pendingHoverEvent = e;
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    this.isDragging = false;
    this.renderer.domElement.style.cursor = this.cameraMode === 'pov' ? 'grab' : 'pointer';

    if (!this.dragMoved && this.cameraMode !== 'pov' && e.target === this.renderer.domElement) {
      const hitIndex = this.raycastSeatAt(e.clientX, e.clientY);
      if (hitIndex !== -1) {
        const seat = this.seats[hitIndex];
        if (seat) {
          this.callbacks.onSelectSeat(seat);
        }
      }
    }
  };

  private handlePointerLeave = (): void => {
    this.pendingHoverEvent = null;
    if (this.hoveredSeatIndex !== -1) {
      this.hoveredSeatIndex = -1;
      this.refreshSeatColors();
      this.callbacks.onHoverSeat(null);
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    e.preventDefault();
    if (this.cameraMode === 'pov') {
      this.targetFov = THREE.MathUtils.clamp(this.targetFov + e.deltaY * 0.025, 14, 65);
    } else {
      const factor = 1 + Math.sign(e.deltaY) * 0.09;
      this.desiredSpherical.radius = THREE.MathUtils.clamp(
        this.desiredSpherical.radius * factor,
        11,
        52
      );
    }
  };

  private raycastSeatAt(clientX: number, clientY: number): number {
    if (!this.seatCushionMesh || !this.seatBackMesh) return -1;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return -1;

    this._pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this._pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this._raycaster.setFromCamera(this._pointerNdc, this.camera);

    const hits = this._raycaster.intersectObjects([this.seatCushionMesh, this.seatBackMesh], false);
    const first = hits[0];
    if (first && typeof first.instanceId === 'number') {
      return first.instanceId;
    }
    return -1;
  }

  private startLoop(): void {
    this.lastFrameTime = performance.now();
    this.fpsWindowStart = this.lastFrameTime;

    const tick = (now: number) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);

      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;
      this.elapsedSeconds += dt;

      // 1. Throttled hover raycast (at most ~30Hz, zero waste when mouse idle)
      if (this.pendingHoverEvent && now - this.lastHoverRaycastTime > 32) {
        const ev = this.pendingHoverEvent;
        this.pendingHoverEvent = null;
        this.lastHoverRaycastTime = now;

        const hitIdx = this.raycastSeatAt(ev.clientX, ev.clientY);
        if (hitIdx !== this.hoveredSeatIndex) {
          this.hoveredSeatIndex = hitIdx;
          this.refreshSeatColors();
          const seat = hitIdx >= 0 ? (this.seats[hitIdx] ?? null) : null;
          this.renderer.domElement.style.cursor = seat ? 'pointer' : 'grab';
          this.callbacks.onHoverSeat(seat, { x: ev.clientX, y: ev.clientY });
        } else if (hitIdx >= 0) {
          const seat = this.seats[hitIdx] ?? null;
          if (seat) {
            this.callbacks.onHoverSeat(seat, { x: ev.clientX, y: ev.clientY });
          }
        }
      }

      // 2. Critically damped smooth camera motion
      const lerpAlpha = this.reducedMotion ? 1 : 1 - Math.exp(-7.5 * dt);

      if (this.cameraMode === 'pov') {
        this.currentCamPos.lerp(this.povBasePos, lerpAlpha);
        this.povYawOffset += (this.desiredPovYawOffset - this.povYawOffset) * lerpAlpha;
        this.povPitchOffset += (this.desiredPovPitchOffset - this.povPitchOffset) * lerpAlpha;

        const yaw = this.povBaseYaw + this.povYawOffset;
        const pitch = this.povBasePitch + this.povPitchOffset;
        const cosPitch = Math.cos(pitch);
        this._lookVec.set(
          this.currentCamPos.x + Math.sin(yaw) * cosPitch * 12,
          this.currentCamPos.y + Math.sin(pitch) * 12,
          this.currentCamPos.z + Math.cos(yaw) * cosPitch * 12
        );
        this.camera.position.copy(this.currentCamPos);
        this.camera.lookAt(this._lookVec);
      } else {
        this.orbitTarget.lerp(this.desiredOrbitTarget, lerpAlpha);
        this.spherical.radius += (this.desiredSpherical.radius - this.spherical.radius) * lerpAlpha;
        this.spherical.theta += (this.desiredSpherical.theta - this.spherical.theta) * lerpAlpha;
        this.spherical.phi += (this.desiredSpherical.phi - this.spherical.phi) * lerpAlpha;

        this.desiredCamPos.setFromSpherical(this.spherical).add(this.orbitTarget);
        this.currentCamPos.lerp(this.desiredCamPos, lerpAlpha);

        this.camera.position.copy(this.currentCamPos);
        this.camera.lookAt(this.orbitTarget);
      }

      if (Math.abs(this.targetFov - this.currentFov) > 0.05) {
        this.currentFov += (this.targetFov - this.currentFov) * lerpAlpha;
        this.camera.fov = this.currentFov;
        this.camera.updateProjectionMatrix();
      }

      // 3. Subtle volumetric stage beam breathing (paused when reduced motion)
      if (!this.reducedMotion && this.lightingPreset === 'showtime') {
        for (let i = 0; i < this.beamMeshes.length; i++) {
          const beam = this.beamMeshes[i]!;
          const baseZ = (beam.userData.baseRotZ as number) || 0;
          const phase = (beam.userData.phase as number) || 0;
          beam.rotation.z = baseZ + Math.sin(this.elapsedSeconds * 0.45 + phase) * 0.055;
        }
      }

      // 4. Throttled live stage LED screen animation (~18Hz = ultra low CPU overhead)
      if (!this.reducedMotion && now - this.lastScreenDrawTime > 55) {
        this.lastScreenDrawTime = now;
        this.drawStageScreen(this.elapsedSeconds);
        this.stageScreenTexture.needsUpdate = true;
      }

      // 5. Render frame
      this.renderer.render(this.scene, this.camera);

      // 6. Report live FPS & draw calls once per second
      this.fpsFrames++;
      const fpsElapsed = now - this.fpsWindowStart;
      if (fpsElapsed >= 900) {
        const fps = Math.round((this.fpsFrames * 1000) / fpsElapsed);
        this.callbacks.onFpsSample(fps, this.renderer.info.render.calls);
        this.fpsFrames = 0;
        this.fpsWindowStart = now;
      }
    };

    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
    }
    this.resizeObserver?.disconnect();

    const el = this.renderer?.domElement;
    if (el) {
      el.removeEventListener('pointerdown', this.handlePointerDown);
      el.removeEventListener('pointerleave', this.handlePointerLeave);
      el.removeEventListener('wheel', this.handleWheel);
    }
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);

    this.stageScreenTexture?.dispose();
    this.renderer?.dispose();
    if (el && el.parentElement === this.container) {
      this.container.removeChild(el);
    }
  }
}
