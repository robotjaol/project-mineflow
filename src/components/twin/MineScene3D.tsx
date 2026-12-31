import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { stepTruckSpacing, type RouteTruckState } from '../../simulation/dispatch';
import { getPitTerrainHeight } from '../../simulation/engine';
import {
  AHS_PROFILES,
  HAZARD_PRESETS,
  WEATHER_EFFECTS,
  classifyOreBlock,
  computeSegmentSpeedMultiplier,
  computeTruckTkphAnalysis,
  generateOreBlockModel,
} from '../../simulation/operations';
import type {
  BayDetourTarget,
  CameraMode,
  EquipmentUnit,
  GraphicsQuality,
  HaulRoute,
  HaulSegmentInfo,
  LightingMode,
  OperationalZone,
  OreBlockCell,
  SegmentHazard,
  SpatialLayerState,
  WeatherMode,
} from '../../types/mine';
import {
  createDozerMesh,
  createDrillBlastLayer,
  createExcavatorMesh,
  createGisGridLayer,
  createGraderMesh,
  createHaulTruckMesh,
  createMineInfrastructure,
  createSharedMaterials,
  createSlopeHeatmapLayer,
  createSupportTankerMesh,
} from './mineGeometry';
import {
  applyTerrainTriplanarPatch,
  createAtmosphericSkyDome,
  createPbrTextureSuite,
  createSumpWaterSurface,
} from './proceduralPbr';

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _zeroScale = new THREE.Vector3(0, 0, 0);

const CAMERA_PRESETS: Record<CameraMode, { pos: [number, number, number]; target: [number, number, number] }> = {
  orbit: { pos: [88, 62, 92], target: [2, -4, 0] },
  topdown: { pos: [0, 165, 6], target: [0, -6, 0] },
  firstperson: { pos: [-16, -6.5, 22], target: [28, -4, -12] },
  tracking: { pos: [42, 26, 48], target: [0, -8, 0] },
  cinematic: { pos: [115, 42, -74], target: [4, -4, 6] },
  rim: { pos: [-84, 34, 68], target: [8, -8, -4] },
};

const LIGHTING_PRESETS: Record<
  LightingMode,
  {
    bg: number;
    fogDensity: number;
    hemiSky: number;
    hemiGround: number;
    hemiInt: number;
    sunColor: number;
    sunInt: number;
    sunPos: [number, number, number];
    rimColor: number;
    rimInt: number;
    exposure: number;
    envInt: number;
    coneOpacity: number;
    lampEmissive: number;
  }
> = {
  day: {
    bg: 0x9ab8d8,
    fogDensity: 0.0021,
    hemiSky: 0xdff0ff,
    hemiGround: 0x5c4f3d,
    hemiInt: 0.88,
    sunColor: 0xfff5e0,
    sunInt: 2.35,
    sunPos: [120, 138, 76],
    rimColor: 0x8cc2ff,
    rimInt: 0.48,
    exposure: 0.96,
    envInt: 0.62,
    coneOpacity: 0,
    lampEmissive: 0.3,
  },
  dusk: {
    bg: 0x4f3d44,
    fogDensity: 0.0033,
    hemiSky: 0x9db0d6,
    hemiGround: 0x36241a,
    hemiInt: 0.56,
    sunColor: 0xffa65c,
    sunInt: 2.0,
    sunPos: [135, 36, 72],
    rimColor: 0x4f8ee6,
    rimInt: 0.72,
    exposure: 0.96,
    envInt: 0.32,
    coneOpacity: 0.14,
    lampEmissive: 2.1,
  },
  night: {
    bg: 0x0a1422,
    fogDensity: 0.0045,
    hemiSky: 0x2d4e7a,
    hemiGround: 0x0d1218,
    hemiInt: 0.28,
    sunColor: 0x84aee8,
    sunInt: 0.48,
    sunPos: [-75, 105, -62],
    rimColor: 0x2563eb,
    rimInt: 0.34,
    exposure: 0.9,
    envInt: 0.12,
    coneOpacity: 0.28,
    lampEmissive: 3.4,
  },
};

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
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

export interface MineScene3DProps {
  fleet: EquipmentUnit[];
  routes: HaulRoute[];
  zones: OperationalZone[];
  benchCount: number;
  isPlaying: boolean;
  simSpeed: number;
  cameraMode: CameraMode;
  lightingMode: LightingMode;
  weatherMode?: WeatherMode;
  segmentHazards?: Record<string, SegmentHazard>;
  ahsMode?: boolean;
  oreCutoffGrade?: number;
  ambientTempC?: number;
  rollingResistancePct?: number;
  tkphGovernorEnabled?: boolean;
  detourUnits?: Record<string, BayDetourTarget>;
  layers: SpatialLayerState;
  graphicsQuality: GraphicsQuality;
  showLabels3D?: boolean;
  heldUnitIds?: string[];
  selectedEquipmentId: string | null;
  selectedZoneId: string | null;
  onSelectEquipment: (id: string | null) => void;
  onSelectZone: (id: string | null) => void;
  onSelectSegment?: (seg: HaulSegmentInfo | null) => void;
  onSelectBlock?: (block: OreBlockCell | null) => void;
  onSimTick?: (deltaMinutes: number) => void;
  compact?: boolean;
  onReady?: () => void;
  dragMode?: 'orbit' | 'pan';
  onReleaseCameraMode?: () => void;
  boundaryVertices?: { x: number; y: number; elevationM?: number }[];
  customNodes?: { id: string; name: string; kind: string; x: number; y: number; elevationM?: number }[];
  isBlankSandbox?: boolean;
  placementMode?: boolean;
  onPlaceNode?: (pt: { x: number; y: number; elevationM: number }) => void;
}

export function MineScene3D(props: MineScene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelElsRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  const [contextLost, setContextLost] = useState(false);

  const propsRef = useRef(props);
  propsRef.current = props;

  const camGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; active: boolean }>({
    pos: new THREE.Vector3(...CAMERA_PRESETS[props.cameraMode].pos),
    target: new THREE.Vector3(...CAMERA_PRESETS[props.cameraMode].target),
    active: false,
  });

  const lastCameraModeRef = useRef<CameraMode>(props.cameraMode);
  const skipNextPresetRef = useRef(false);
  const controlsRef = useRef<OrbitControls | null>(null);
  const layerGroupsRef = useRef<Record<keyof SpatialLayerState, THREE.Group> | null>(null);
  const boundaryGroupRef = useRef<THREE.Group | null>(null);
  const customNodesGroupRef = useRef<THREE.Group | null>(null);
  const sceneReadyVersionRef = useRef(0);
  const [sceneMountTick, setSceneMountTick] = useState(0);

  useEffect(() => {
    if (lastCameraModeRef.current !== props.cameraMode) {
      lastCameraModeRef.current = props.cameraMode;
      if (skipNextPresetRef.current) {
        skipNextPresetRef.current = false;
        return;
      }
      const preset = CAMERA_PRESETS[props.cameraMode];
      camGoalRef.current.pos.set(...preset.pos);
      camGoalRef.current.target.set(...preset.target);
      camGoalRef.current.active = true;
    }
  }, [props.cameraMode]);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    const isPan = props.dragMode === 'pan';
    controls.mouseButtons = isPan
      ? { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }
      : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    controls.touches = isPan
      ? { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }
      : { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  }, [props.dragMode]);

  useEffect(() => {
    const groups = layerGroupsRef.current;
    if (!groups) return;
    const blank = Boolean(props.isBlankSandbox);
    (Object.keys(props.layers) as (keyof SpatialLayerState)[]).forEach((k) => {
      if (!groups[k]) return;
      if (blank && (k === 'drillBlast' || k === 'blockModel' || k === 'trolleyRamp' || k === 'slopeHeatmap' || k === 'elevation')) {
        groups[k].visible = false;
      } else {
        groups[k].visible = props.layers[k];
      }
    });
  }, [props.layers, props.isBlankSandbox, sceneMountTick]);

  // Dynamically sync custom site boundary ribbon + corner survey posts
  useEffect(() => {
    const group = boundaryGroupRef.current;
    if (!group) return;
    while (group.children.length > 0) {
      const child = group.children.pop()!;
      if ((child as THREE.Mesh).geometry) (child as THREE.Mesh).geometry.dispose();
      const mat = (child as THREE.Mesh).material;
      if (mat && !Array.isArray(mat)) mat.dispose();
    }
    const verts = props.boundaryVertices ?? [];
    if (verts.length < 3) return;
    const blank = Boolean(props.isBlankSandbox);
    const benches = props.benchCount;
    const pts = verts.map((v) => {
      const gy = blank ? 0.25 : getPitTerrainHeight(v.x, v.y, benches) + 1.4;
      return new THREE.Vector3(v.x, gy, v.y);
    });
    const closedPts = [...pts, pts[0].clone()];
    const lineGeo = new THREE.BufferGeometry().setFromPoints(closedPts);
    const lineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.95 });
    group.add(new THREE.Line(lineGeo, lineMat));

    const postGeo = new THREE.CylinderGeometry(0.32, 0.32, 3.2, 6);
    const postMat = new THREE.MeshBasicMaterial({ color: 0x0ea5e9 });
    pts.forEach((p) => {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(p.x, p.y + 0.8, p.z);
      group.add(post);
    });
  }, [props.boundaryVertices, props.isBlankSandbox, props.benchCount, sceneMountTick]);

  // Dynamically sync custom placed SpatialNodes inside 3D viewport
  useEffect(() => {
    const group = customNodesGroupRef.current;
    if (!group) return;
    while (group.children.length > 0) {
      const child = group.children.pop()!;
      if ((child as THREE.Mesh).geometry) (child as THREE.Mesh).geometry.dispose();
      const mat = (child as THREE.Mesh).material;
      if (mat && !Array.isArray(mat)) mat.dispose();
    }
    const nodes = props.customNodes ?? [];
    if (nodes.length === 0) return;
    const blank = Boolean(props.isBlankSandbox);
    const benches = props.benchCount;
    const colorMap: Record<string, number> = {
      pit: 0x0071e3,
      loading: 0x2563eb,
      crusher: 0x10b981,
      processing: 0x10b981,
      dump: 0xd97706,
      stockpile: 0xf59e0b,
      workshop: 0x64748b,
      fuel: 0x06b6d4,
      office: 0x6366f1,
      utilities: 0x8b5cf6,
    };
    nodes.forEach((n) => {
      const gy = blank ? 0 : getPitTerrainHeight(n.x, n.y, benches);
      const col = colorMap[n.kind] ?? 0x0071e3;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(2.1, 2.7, 24),
        new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(n.x, gy + 0.22, n.y);
      group.add(ring);

      const mast = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.35, 4.6, 6),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.6, roughness: 0.4 }),
      );
      mast.position.set(n.x, gy + 2.3, n.y);
      group.add(mast);

      const beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.95, 0),
        new THREE.MeshBasicMaterial({ color: col }),
      );
      beacon.position.set(n.x, gy + 5.2, n.y);
      group.add(beacon);
    });
  }, [props.customNodes, props.isBlankSandbox, props.benchCount, sceneMountTick]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = Math.max(300, container.clientWidth);
    const height = Math.max(200, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = LIGHTING_PRESETS[propsRef.current.lightingMode].exposure;
    const basePixelRatio = isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, propsRef.current.graphicsQuality === 'low' ? 1 : 2);
    renderer.setPixelRatio(basePixelRatio);
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl && propsRef.current.graphicsQuality !== 'low';
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('aria-label', '3D Open-Pit Mine Digital Twin Canvas');

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const initLight = LIGHTING_PRESETS[propsRef.current.lightingMode];
    const initWeather: WeatherMode = propsRef.current.weatherMode ?? 'clear';
    const scene = new THREE.Scene();

    // Atmospheric Rayleigh/Mie sky dome with procedural FBM clouds & night stars
    const skyDome = createAtmosphericSkyDome();
    const initHorizonHex = skyDome.update(propsRef.current.lightingMode, initWeather, initLight.sunPos, 0);
    scene.add(skyDome.mesh);

    const bgColor = new THREE.Color(initHorizonHex);
    scene.background = bgColor;
    const fog = new THREE.FogExp2(initHorizonHex, initLight.fogDensity);
    scene.fog = fog;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = initLight.envInt;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 920);
    const initPreset = propsRef.current.compact
      ? { pos: [96, 72, 102] as [number, number, number], target: [2, -5, 0] as [number, number, number] }
      : CAMERA_PRESETS[propsRef.current.cameraMode];
    camera.position.set(...initPreset.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controlsRef.current = controls;
    controls.target.set(...initPreset.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = true;
    controls.enableRotate = true;
    controls.enableZoom = true;
    // Ground-plane panning & cursor-centered zoom let users maneuver anywhere off-center
    controls.screenSpacePanning = false;
    controls.zoomToCursor = true;
    controls.panSpeed = 1.25;
    controls.rotateSpeed = 0.85;
    controls.zoomSpeed = 1.15;
    controls.minPolarAngle = 0.05;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minDistance = 4;
    controls.maxDistance = 420;
    const initPan = propsRef.current.dragMode === 'pan';
    controls.mouseButtons = initPan
      ? { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }
      : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    controls.touches = initPan
      ? { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }
      : { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    controls.update();

    const releaseAutoCamera = () => {
      camGoalRef.current.active = false;
      const mode = propsRef.current.cameraMode;
      if ((mode === 'cinematic' || mode === 'tracking') && !propsRef.current.compact) {
        skipNextPresetRef.current = true;
        propsRef.current.onReleaseCameraMode?.();
      }
    };
    const onControlStart = () => {
      releaseAutoCamera();
    };
    controls.addEventListener('start', onControlStart);

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('contextmenu', onContextMenu);

    // Free-roam keyboard movement (WASD / Arrows / Q / E) for non-compact Digital Twin
    const heldKeys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      if (propsRef.current.compact) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const code = e.code;
      if (
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code === 'KeyQ' ||
        code === 'KeyE' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        if (code.startsWith('Arrow')) e.preventDefault();
        heldKeys.add(code);
        releaseAutoCamera();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      heldKeys.delete(e.code);
    };
    const onWindowBlur = () => {
      heldKeys.clear();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);

    // Optional GPU post-processing pipeline (strictly skipped on software GL / non-high quality)
    const useBloom = !isSoftwareGl && propsRef.current.graphicsQuality === 'high';
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (useBloom) {
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(basePixelRatio);
      composer.setSize(width, height);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.18, 0.36, 0.96);
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }

    // Dynamic Day / Dusk / Night lighting rig
    const hemi = new THREE.HemisphereLight(initLight.hemiSky, initLight.hemiGround, initLight.hemiInt);
    scene.add(hemi);

    const sunKey = new THREE.DirectionalLight(initLight.sunColor, initLight.sunInt);
    sunKey.position.set(...initLight.sunPos);
    sunKey.castShadow = !isSoftwareGl && propsRef.current.graphicsQuality !== 'low';
    sunKey.shadow.mapSize.width = 2048;
    sunKey.shadow.mapSize.height = 2048;
    sunKey.shadow.camera.near = 20;
    sunKey.shadow.camera.far = 360;
    sunKey.shadow.radius = 3.0;
    const d = 108;
    sunKey.shadow.camera.left = -d;
    sunKey.shadow.camera.right = d;
    sunKey.shadow.camera.top = d;
    sunKey.shadow.camera.bottom = -d;
    sunKey.shadow.bias = -0.00045;
    sunKey.shadow.normalBias = 0.04;
    scene.add(sunKey);

    const rimLight = new THREE.DirectionalLight(initLight.rimColor, initLight.rimInt);
    rimLight.position.set(-100, 52, -85);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const pbr = createPbrTextureSuite(maxAniso);
    const { dustTex } = pbr;
    const mats = createSharedMaterials(pbr);
    mats.headlightCone.opacity = initLight.coneOpacity;
    mats.headlightCone.visible = initLight.coneOpacity > 0.01;
    const initFloodOp =
      propsRef.current.lightingMode === 'night' ? 0.22 : propsRef.current.lightingMode === 'dusk' ? 0.1 : 0;
    mats.floodlightCone.uniforms.uOpacity.value = initFloodOp;
    mats.floodlightCone.visible = initFloodOp > 0.005;
    mats.interiorGlass.emissiveIntensity =
      propsRef.current.lightingMode === 'night' ? 1.55 : propsRef.current.lightingMode === 'dusk' ? 0.95 : 0.25;

    // 1. Terraced open-pit terrain mesh with hydraulic-inspired outer relief, crevice AO & triplanar rock strata
    const outerHillOffset = (vx: number, vz: number) => {
      const rNorm = Math.hypot(vx * 0.9, vz * 1.12);
      if (rNorm <= 78) return 0;
      const blend = Math.min(1, (rNorm - 78) / 28);
      // Avoid distorting workshop (-68,-32), crusher (68,0), and stockpile footprints
      const nearWs = Math.hypot(vx + 68, vz + 32) < 22 ? 0 : 1;
      const nearCr = Math.hypot(vx - 68, vz) < 24 ? 0 : 1;
      const ang = Math.atan2(vz, vx);
      const ridge =
        Math.sin(vx * 0.065) * Math.cos(vz * 0.058) * 3.4 +
        Math.sin(ang * 11 + rNorm * 0.06) * 1.15 +
        Math.sin(vx * 0.16 + vz * 0.13) * 0.85;
      return Math.max(-1.4, ridge + 1.8) * blend * blend * nearWs * nearCr;
    };

    const getSceneSurfaceY = (vx: number, vz: number) =>
      getPitTerrainHeight(vx, vz, propsRef.current.benchCount) + outerHillOffset(vx, vz);

    const terrainSize = 350;
    const segs = 148;
    const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);

    const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
    const uvAttr = terrainGeo.attributes.uv as THREE.BufferAttribute;
    terrainGeo.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array(uvAttr.array), 2));
    const colors = new Float32Array(posAttr.count * 3);
    const cTemp = new THREE.Color();
    const benchN = propsRef.current.benchCount;

    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const vy = getSceneSurfaceY(vx, vz);
      posAttr.setY(i, vy);

      // Compute vertex crevice ambient occlusion (darkens concave bench toes, highlights crests)
      const hAvg =
        (getSceneSurfaceY(vx + 2.8, vz) +
          getSceneSurfaceY(vx - 2.8, vz) +
          getSceneSurfaceY(vx, vz + 2.8) +
          getSceneSurfaceY(vx, vz - 2.8)) *
        0.25;
      const cavity = hAvg - vy; // positive inside concave bench toes/gullies
      const aoFactor = Math.max(0.58, Math.min(1.08, 1.0 - cavity * 0.16));

      const rNorm = Math.hypot(vx * 0.9, vz * 1.12);
      if (vy < -15.8) {
        cTemp.setHex(0x313a43); // deep damp shale floor
      } else if (vy < -7) {
        const stripe = Math.sin(vy * 2.1) * 0.04;
        cTemp.setHex(0x635547).offsetHSL(0, 0, stripe); // lower ore benches
      } else if (vy < 4) {
        const stripe = Math.sin(vy * 1.7) * 0.045;
        cTemp.setHex(0x826950).offsetHSL(0, 0, stripe); // mid sandstone/overburden
      } else if (rNorm < 74) {
        cTemp.setHex(0x73624d); // upper bench terrace
      } else {
        const fade = Math.min(1, (rNorm - 74) / 72);
        // Transition cleanly from dry overburden into rich olive-pine rim hillside
        cTemp.setHex(0x645945).lerp(new THREE.Color(0x2f412a), fade * 0.9);
      }
      cTemp.multiplyScalar(aoFactor);
      colors[i * 3] = cTemp.r;
      colors[i * 3 + 1] = cTemp.g;
      colors[i * 3 + 2] = cTemp.b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainUniforms = { uWetness: { value: WEATHER_EFFECTS[initWeather].roadWetness } };
    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: pbr.terrain.map,
      normalMap: pbr.terrain.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: pbr.terrain.roughnessMap,
      aoMap: pbr.terrain.aoMap,
      aoMapIntensity: 0.72,
      roughness: 0.94,
      metalness: 0.03,
    });
    applyTerrainTriplanarPatch(terrainMat, terrainUniforms);
    const isBlank = Boolean(propsRef.current.isBlankSandbox);
    if (isBlank) {
      const posArr = terrainGeo.attributes.position as THREE.BufferAttribute;
      const colArr = terrainGeo.attributes.color as THREE.BufferAttribute;
      for (let i = 0; i < posArr.count; i++) {
        posArr.setY(i, 0);
        colArr.setXYZ(i, 0.36, 0.39, 0.42);
      }
      posArr.needsUpdate = true;
      colArr.needsUpdate = true;
      terrainGeo.computeVertexNormals();
    }
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    scene.add(terrainMesh);

    const datumGrid = new THREE.GridHelper(320, 32, isBlank ? 0x38bdf8 : 0x263240, isBlank ? 0x334155 : 0x1a232d);
    datumGrid.position.y = isBlank ? 0.08 : -18.2;
    (datumGrid.material as THREE.Material).transparent = true;
    (datumGrid.material as THREE.Material).opacity = isBlank ? 0.55 : 0.2;
    scene.add(datumGrid);

    const boundaryGroup = new THREE.Group();
    scene.add(boundaryGroup);
    boundaryGroupRef.current = boundaryGroup;

    const customNodesGroup = new THREE.Group();
    scene.add(customNodesGroup);
    customNodesGroupRef.current = customNodesGroup;

    // 2. Animated GLSL dewatering sump pond (hidden in blank sandbox mode)
    const sumpWater = createSumpWaterSurface();
    sumpWater.mesh.visible = !isBlank;
    scene.add(sumpWater.mesh);

    // 3. Context-aware procedural asset scattering: fractured talus boulders, outer-rim trees/scrub
    const rockGeo = new THREE.IcosahedronGeometry(1.0, 1);
    const rPos = rockGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < rPos.count; i++) {
      const rx = rPos.getX(i);
      const ry = rPos.getY(i);
      const rz = rPos.getZ(i);
      const n = 1.0 + Math.sin(rx * 3.7 + ry * 2.1) * 0.16 + Math.cos(rz * 4.3 - rx * 1.9) * 0.14;
      rPos.setXYZ(i, rx * n, ry * n * 0.72, rz * n);
    }
    rockGeo.computeVertexNormals();
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbr.terrain.map,
      normalMap: pbr.terrain.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: pbr.terrain.roughnessMap,
      roughness: 0.94,
      metalness: 0.04,
    });
    const rockCount = 210;
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    const dummy = new THREE.Object3D();
    let rSeed = 9001;
    const rRand = () => {
      rSeed = (rSeed * 16807) % 2147483647;
      return (rSeed - 1) / 2147483646;
    };
    const tint = new THREE.Color();
    for (let i = 0; i < rockCount; i++) {
      const isTalus = i < 120;
      const ang = rRand() * Math.PI * 2;
      const dist = isTalus ? 24 + rRand() * 44 : 62 + rRand() * 78;
      const rx = Math.cos(ang) * dist * 1.08;
      const rz = Math.sin(ang) * dist * 0.92;
      const ry = getSceneSurfaceY(rx, rz);
      const s = isTalus ? 0.42 + rRand() * 0.78 : 0.68 + rRand() * 1.55;
      dummy.position.set(rx, ry + s * 0.06, rz);
      dummy.rotation.set(rRand() * Math.PI, rRand() * Math.PI, rRand() * 0.6);
      dummy.scale.set(s * (0.9 + rRand() * 0.4), s * (0.62 + rRand() * 0.3), s * (0.85 + rRand() * 0.4));
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.08 + (rRand() - 0.5) * 0.03, 0.16, 0.32 + rRand() * 0.16, THREE.SRGBColorSpace);
      rocks.setColorAt(i, tint);
    }
    rocks.instanceMatrix.needsUpdate = true;
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    rocks.computeBoundingSphere();
    rocks.visible = !isBlank;
    scene.add(rocks);

    // Outer-rim multi-tier conifer pine groves (avoiding crusher, workshop, and stockpiles)
    const trunkGeo = new THREE.CylinderGeometry(0.14, 0.25, 2.0, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2d21, roughness: 0.96, envMapIntensity: 0.25 });
    const crownLowGeo = new THREE.ConeGeometry(1.55, 2.6, 7);
    const crownHighGeo = new THREE.ConeGeometry(1.08, 2.4, 7);
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      normalMap: pbr.terrain.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.28,
    });
    const treeCount = 135;
    const treeTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const treeLow = new THREE.InstancedMesh(crownLowGeo, crownMat, treeCount);
    const treeHigh = new THREE.InstancedMesh(crownHighGeo, crownMat, treeCount);
    treeLow.castShadow = true;
    treeLow.receiveShadow = true;
    treeHigh.castShadow = true;
    treeHigh.receiveShadow = true;
    let placedTrees = 0;
    for (let attempt = 0; attempt < 600 && placedTrees < treeCount; attempt++) {
      const ang = rRand() * Math.PI * 2;
      const dist = 84 + rRand() * 68;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
      // Keep clear of facilities & stockpiles
      if (Math.hypot(tx + 68, tz + 32) < 28) continue;
      if (Math.hypot(tx - 68, tz) < 28) continue;
      if (Math.hypot(tx + 74, tz - 30) < 17) continue;
      if (Math.hypot(tx - 82, tz - 22) < 17) continue;
      if (Math.hypot(tx - 58, tz + 50) < 16) continue;
      const ty = getSceneSurfaceY(tx, tz);
      const sc = 0.68 + rRand() * 0.92;
      const yaw = rRand() * Math.PI * 2;

      dummy.position.set(tx, ty + 0.85 * sc, tz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      treeTrunks.setMatrixAt(placedTrees, dummy.matrix);

      dummy.position.set(tx, ty + 2.25 * sc, tz);
      dummy.rotation.set(0, yaw + 0.4, 0);
      dummy.scale.set(sc * (0.9 + rRand() * 0.25), sc * (0.9 + rRand() * 0.3), sc * (0.9 + rRand() * 0.25));
      dummy.updateMatrix();
      treeLow.setMatrixAt(placedTrees, dummy.matrix);

      dummy.position.set(tx, ty + 3.65 * sc, tz);
      dummy.rotation.set(0, yaw + 1.1, 0);
      dummy.scale.set(sc * (0.85 + rRand() * 0.22), sc * (0.88 + rRand() * 0.28), sc * (0.85 + rRand() * 0.22));
      dummy.updateMatrix();
      treeHigh.setMatrixAt(placedTrees, dummy.matrix);

      tint.setHSL(0.32 + (rRand() - 0.5) * 0.06, 0.34 + rRand() * 0.14, 0.19 + rRand() * 0.09, THREE.SRGBColorSpace);
      treeLow.setColorAt(placedTrees, tint);
      tint.offsetHSL(0.01, 0.02, 0.04);
      treeHigh.setColorAt(placedTrees, tint);
      placedTrees++;
    }
    treeTrunks.count = placedTrees;
    treeLow.count = placedTrees;
    treeHigh.count = placedTrees;
    treeTrunks.instanceMatrix.needsUpdate = true;
    treeLow.instanceMatrix.needsUpdate = true;
    treeHigh.instanceMatrix.needsUpdate = true;
    if (treeLow.instanceColor) treeLow.instanceColor.needsUpdate = true;
    if (treeHigh.instanceColor) treeHigh.instanceColor.needsUpdate = true;
    treeTrunks.computeBoundingSphere();
    treeLow.computeBoundingSphere();
    treeHigh.computeBoundingSphere();
    treeTrunks.visible = !isBlank;
    treeLow.visible = !isBlank;
    treeHigh.visible = !isBlank;
    scene.add(treeTrunks);
    scene.add(treeLow);
    scene.add(treeHigh);
    void benchN;

    // 4. Industrial facilities + animated conveyor ore lumps + light masts + radar dish
    const infra = createMineInfrastructure(mats, propsRef.current.benchCount);
    infra.group.visible = !isBlank;
    scene.add(infra.group);

    // 5. Spline curves for haul routes + clickable Haul Road Segments + Hazard Beacons + Spatial Layers
    const routeCurves = new Map<string, THREE.CatmullRomCurve3>();
    const interactables: THREE.Object3D[] = [];
    const roadMats: THREE.MeshStandardMaterial[] = [];
    const hazardMarkers = new Map<string, { group: THREE.Group; diamond: THREE.Mesh; ring: THREE.Mesh }>();

    propsRef.current.routes.forEach((rt) => {
      const rawPts = rt.waypoints.map(([x, y, z]) => new THREE.Vector3(x, y, z));
      const rawCurve = new THREE.CatmullRomCurve3(rawPts, true, 'catmullrom', 0.45);
      // Sample and snap every curve point onto the actual terraced pit terrain so roads & trucks never float
      const snapSamples = 48;
      const snappedPts: THREE.Vector3[] = [];
      for (let i = 0; i < snapSamples; i++) {
        const p = rawCurve.getPointAt(i / snapSamples);
        const gy = getPitTerrainHeight(p.x, p.z, propsRef.current.benchCount);
        snappedPts.push(new THREE.Vector3(p.x, gy + 0.14, p.z));
      }
      const curve = new THREE.CatmullRomCurve3(snappedPts, true, 'catmullrom', 0.35);
      routeCurves.set(rt.id, curve);

      // Terrain-hugging compacted haul road ribbon mesh with UVs for dual tire-track PBR texture
      const roadSegs = 128;
      const halfW = 2.6;
      const positions = new Float32Array((roadSegs + 1) * 2 * 3);
      const roadUvs = new Float32Array((roadSegs + 1) * 2 * 2);
      const indices: number[] = [];
      const pCur = new THREE.Vector3();
      const pNext = new THREE.Vector3();
      const side = new THREE.Vector3();
      const bollardMatrices: THREE.Matrix4[] = [];
      for (let i = 0; i <= roadSegs; i++) {
        const t = (i % roadSegs) / roadSegs;
        curve.getPointAt(t, pCur);
        curve.getPointAt((t + 0.008) % 1, pNext);
        side.subVectors(pNext, pCur).setY(0).normalize();
        const nx = -side.z;
        const nz = side.x;
        const lx = pCur.x + nx * halfW;
        const lz = pCur.z + nz * halfW;
        const rx = pCur.x - nx * halfW;
        const rz = pCur.z - nz * halfW;
        const ly = getPitTerrainHeight(lx, lz, propsRef.current.benchCount) + 0.18;
        const ry = getPitTerrainHeight(rx, rz, propsRef.current.benchCount) + 0.18;
        const base = i * 6;
        positions[base] = lx;
        positions[base + 1] = ly;
        positions[base + 2] = lz;
        positions[base + 3] = rx;
        positions[base + 4] = ry;
        positions[base + 5] = rz;

        const uvBase = i * 4;
        const vCoord = i / roadSegs;
        roadUvs[uvBase] = 0;
        roadUvs[uvBase + 1] = vCoord;
        roadUvs[uvBase + 2] = 1;
        roadUvs[uvBase + 3] = vCoord;

        if (i < roadSegs) {
          const v = i * 2;
          indices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
        }
        // Place reflective roadside delineator bollards every 8 segments on outer berm
        if (i < roadSegs && i % 8 === 0) {
          const bx = pCur.x + nx * (halfW + 0.48);
          const bz = pCur.z + nz * (halfW + 0.48);
          const by = getPitTerrainHeight(bx, bz, propsRef.current.benchCount);
          dummy.position.set(bx, by + 0.55, bz);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          bollardMatrices.push(dummy.matrix.clone());
        }
      }
      const roadGeo = new THREE.BufferGeometry();
      roadGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      roadGeo.setAttribute('uv', new THREE.BufferAttribute(roadUvs, 2));
      roadGeo.setIndex(indices);
      roadGeo.computeVertexNormals();
      const roadMat = mats.haulRoad.clone();
      roadMat.side = THREE.DoubleSide;
      roadMats.push(roadMat);
      const roadMesh = new THREE.Mesh(roadGeo, roadMat);
      roadMesh.receiveShadow = true;
      scene.add(roadMesh);

      if (bollardMatrices.length > 0) {
        const postGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.0, 6);
        const posts = new THREE.InstancedMesh(postGeo, mats.steelMid, bollardMatrices.length);
        const capGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.2, 6);
        const caps = new THREE.InstancedMesh(capGeo, mats.beaconAmber, bollardMatrices.length);
        for (let b = 0; b < bollardMatrices.length; b++) {
          posts.setMatrixAt(b, bollardMatrices[b]);
          _mat4.copy(bollardMatrices[b]);
          _mat4.elements[13] += 0.52;
          caps.setMatrixAt(b, _mat4);
        }
        posts.instanceMatrix.needsUpdate = true;
        caps.instanceMatrix.needsUpdate = true;
        posts.computeBoundingSphere();
        caps.computeBoundingSphere();
        scene.add(posts);
        scene.add(caps);
      }

      // Clickable segment markers (6 discrete engineering segments per haul loop) + hazard beacon groups
      const segCount = 6;
      for (let s = 0; s < segCount; s++) {
        const t0 = s / segCount;
        const t1 = (s + 1) / segCount;
        const pMid = curve.getPointAt((t0 + t1) / 2);
        const p0 = curve.getPointAt(t0);
        const p1 = curve.getPointAt(t1);
        const el0 = getPitTerrainHeight(p0.x, p0.z, propsRef.current.benchCount);
        const el1 = getPitTerrainHeight(p1.x, p1.z, propsRef.current.benchCount);
        const lenM = Math.round((rt.distanceKm * 1000) / segCount);
        const rawGrade = ((el1 - el0) / Math.max(25, lenM)) * 100;
        const gradePct = Number(Math.max(-12.5, Math.min(12.5, rawGrade)).toFixed(1));
        const rrPct = Number((rt.roadCondition === 'Degraded' ? 5.2 : rt.roadCondition === 'Fair' ? 3.6 : 2.5).toFixed(1));
        const segId = `${rt.id}-S${s + 1}`;

        const segInfo: HaulSegmentInfo = {
          id: segId,
          routeId: rt.id,
          routeName: rt.name,
          index: s + 1,
          lengthM: lenM,
          gradePct,
          elevationStartM: Number(el0.toFixed(1)),
          elevationEndM: Number(el1.toFixed(1)),
          rollingResistancePct: rrPct,
          speedLimitKmh: Math.abs(gradePct) > 7.5 ? 25 : rt.roadCondition === 'Degraded' ? 28 : 40,
          surfaceIri: Number((rt.roadCondition === 'Degraded' ? 6.4 : rt.roadCondition === 'Fair' ? 4.2 : 2.6).toFixed(1)),
          trafficCount: rt.trafficDensity,
          riskLevel: Math.abs(gradePct) > 8 || rt.roadCondition === 'Degraded' ? 'High' : Math.abs(gradePct) > 5 ? 'Moderate' : 'Low',
          utmStart: `E ${Math.round(542300 + p0.x * 4)} · N ${Math.round(9912300 - p0.z * 4)}`,
          utmEnd: `E ${Math.round(542300 + p1.x * 4)} · N ${Math.round(9912300 - p1.z * 4)}`,
        };

        const midY = Math.max(getPitTerrainHeight(pMid.x, pMid.z, propsRef.current.benchCount), pMid.y);
        const hitNode = new THREE.Mesh(
          new THREE.SphereGeometry(2.8, 8, 8),
          new THREE.MeshBasicMaterial({ visible: false }),
        );
        hitNode.position.set(pMid.x, midY + 0.6, pMid.z);
        hitNode.userData = { entityType: 'segment', segmentInfo: segInfo };
        scene.add(hitNode);
        interactables.push(hitNode);

        // Pre-allocated interactive road hazard beacon marker
        const hzGroup = new THREE.Group();
        hzGroup.position.set(pMid.x, midY + 0.2, pMid.z);
        hzGroup.visible = false;
        const hzRing = new THREE.Mesh(
          new THREE.RingGeometry(2.1, 2.85, 24),
          new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.78, depthWrite: false }),
        );
        hzRing.rotation.x = -Math.PI / 2;
        hzRing.position.y = 0.08;
        hzGroup.add(hzRing);
        const hzDiamond = new THREE.Mesh(
          new THREE.OctahedronGeometry(1.15, 0),
          new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.5, roughness: 0.3 }),
        );
        hzDiamond.position.y = 4.2;
        hzGroup.add(hzDiamond);
        const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 });
        [[-1.6, -1.0], [1.6, 1.0]].forEach(([cx, cz]) => {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.35, 8), coneMat);
          cone.position.set(cx, 0.68, cz);
          hzGroup.add(cone);
        });
        scene.add(hzGroup);
        hazardMarkers.set(segId, { group: hzGroup, diamond: hzDiamond, ring: hzRing });
      }
    });

    // Dynamic 3D Rain Streak System (toggled cleanly by weatherMode)
    const RAIN_COUNT = 520;
    const rainPositions = new Float32Array(RAIN_COUNT * 2 * 3);
    const rainSeeds = new Float32Array(RAIN_COUNT);
    for (let i = 0; i < RAIN_COUNT; i++) {
      const rx = (Math.random() - 0.5) * 190;
      const ry = Math.random() * 78 - 10;
      const rz = (Math.random() - 0.5) * 190;
      const idx = i * 6;
      rainPositions[idx] = rx;
      rainPositions[idx + 1] = ry;
      rainPositions[idx + 2] = rz;
      rainPositions[idx + 3] = rx - 0.85;
      rainPositions[idx + 4] = ry - 4.4;
      rainPositions[idx + 5] = rz + 0.4;
      rainSeeds[i] = 36 + Math.random() * 16;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const rainLines = new THREE.LineSegments(rainGeo, rainMat);
    rainLines.visible = false;
    scene.add(rainLines);

    // Pooled Ore-Drop Particle System (loading & dumping animations)
    const ORE_COUNT = 72;
    const oreGeo = new THREE.DodecahedronGeometry(0.32, 0);
    const oreMat = new THREE.MeshStandardMaterial({ color: 0x5c4a38, roughness: 0.94, metalness: 0.05 });
    const oreMesh = new THREE.InstancedMesh(oreGeo, oreMat, ORE_COUNT);
    const oreLife = new Float32Array(ORE_COUNT);
    const orePos = Array.from({ length: ORE_COUNT }, () => new THREE.Vector3(0, -100, 0));
    const oreVel = Array.from({ length: ORE_COUNT }, () => new THREE.Vector3());
    let oreCursor = 0;
    let oreSpawnAccum = 0;
    for (let i = 0; i < ORE_COUNT; i++) {
      _mat4.compose(orePos[i], _quat, _zeroScale);
      oreMesh.setMatrixAt(i, _mat4);
    }
    scene.add(oreMesh);

    const layerGroups: Record<keyof SpatialLayerState, THREE.Group> = {
      routes: new THREE.Group(),
      traffic: new THREE.Group(),
      production: new THREE.Group(),
      elevation: new THREE.Group(),
      roadConditions: new THREE.Group(),
      queueCongestion: new THREE.Group(),
      operationalRisk: new THREE.Group(),
      gisGrid: createGisGridLayer(propsRef.current.benchCount),
      slopeHeatmap: createSlopeHeatmapLayer(propsRef.current.benchCount),
      drillBlast: createDrillBlastLayer(propsRef.current.benchCount),
      blockModel: new THREE.Group(),
      trolleyRamp: new THREE.Group(),
    };

    // Layer: Overhead Trolley-Assist Catenary Ramp along primary uphill haul RT-01
    {
      const trolleyRoute = propsRef.current.routes.find((r) => r.id === 'RT-01') ?? propsRef.current.routes[0];
      if (trolleyRoute && trolleyRoute.waypoints.length >= 2) {
        const benches = propsRef.current.benchCount;
        const pts = trolleyRoute.waypoints.map((w) => {
          const gy = getPitTerrainHeight(w[0], w[2], benches);
          return new THREE.Vector3(w[0], Math.max(gy, w[1]), w[2]);
        });
        const tCurve = new THREE.CatmullRomCurve3(pts, true);
        const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.72 });
        const footingMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9, metalness: 0.05 });
        const wireMat = new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xd97706,
          emissiveIntensity: 1.4,
          roughness: 0.25,
          metalness: 0.85,
        });
        const insMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.8, roughness: 0.2 });

        const wireLeftPts: THREE.Vector3[] = [];
        const wireRightPts: THREE.Vector3[] = [];
        const tStart = 0.07;
        const tEnd = 0.46;
        const mastCount = 7;

        for (let m = 0; m < mastCount; m++) {
          const t = tStart + (tEnd - tStart) * (m / (mastCount - 1));
          const p = tCurve.getPointAt(t);
          const pNext = tCurve.getPointAt((t + 0.01) % 1);
          const gy = getPitTerrainHeight(p.x, p.z, benches);
          p.y = Math.max(gy, p.y);
          const dir = _v3.subVectors(pNext, p).setY(0).normalize();
          const right = new THREE.Vector3(-dir.z, 0, dir.x);
          const halfSpan = 3.8;
          const wireHeight = 7.4;

          const mastGroup = new THREE.Group();
          mastGroup.position.copy(p);
          mastGroup.rotation.y = Math.atan2(dir.x, dir.z);

          // Twin portal H-masts with concrete footings
          [-halfSpan, halfSpan].forEach((side) => {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, wireHeight + 0.9, 6), steelMat);
            pole.position.set(side, (wireHeight + 0.9) * 0.5, 0);
            mastGroup.add(pole);
            const footing = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.9), footingMat);
            footing.position.set(side, 0.25, 0);
            mastGroup.add(footing);
          });

          // Overhead cross-arm & energized insulator pins
          const beam = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2 + 0.8, 0.24, 0.24), steelMat);
          beam.position.set(0, wireHeight + 0.55, 0);
          mastGroup.add(beam);

          [-1.25, 1.25].forEach((wx) => {
            const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.52, 6), insMat);
            ins.position.set(wx, wireHeight + 0.2, 0);
            mastGroup.add(ins);
          });
          layerGroups.trolleyRamp.add(mastGroup);

          wireLeftPts.push(new THREE.Vector3(p.x, p.y + wireHeight, p.z).addScaledVector(right, -1.25));
          wireRightPts.push(new THREE.Vector3(p.x, p.y + wireHeight, p.z).addScaledVector(right, 1.25));
        }

        // Energized twin overhead catenary contact lines
        [wireLeftPts, wireRightPts].forEach((wPts) => {
          const wCurve = new THREE.CatmullRomCurve3(wPts, false);
          const wireMesh = new THREE.Mesh(new THREE.TubeGeometry(wCurve, 40, 0.085, 6, false), wireMat);
          layerGroups.trolleyRamp.add(wireMesh);
        });

        // Compact Rectifier Substation Kiosk beside start of ramp
        const subP = tCurve.getPointAt(tStart);
        const subGy = getPitTerrainHeight(subP.x + 7.5, subP.z - 2.0, benches);
        const subGroup = new THREE.Group();
        subGroup.position.set(subP.x + 7.5, subGy, subP.z - 2.0);
        const kiosk = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.8, 3.0), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.45 }));
        kiosk.position.y = 1.4;
        subGroup.add(kiosk);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.35, 3.1), wireMat);
        stripe.position.y = 2.4;
        subGroup.add(stripe);
        layerGroups.trolleyRamp.add(subGroup);
      }
    }

    // Layer: Interactive 3D Geological Ore Grade Block Model (muted earth-to-gold gradient)
    const oreBlocks = generateOreBlockModel(propsRef.current.benchCount);
    const blockH = 4.4;
    const blockGeo = new THREE.BoxGeometry(9.4, blockH, 9.4);
    const blockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.14,
      transparent: true,
      opacity: 0.86,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const blockInst = new THREE.InstancedMesh(blockGeo, blockMat, Math.max(1, oreBlocks.length));
    blockInst.castShadow = false;
    blockInst.receiveShadow = true;
    blockInst.renderOrder = 2;
    blockInst.userData = { entityType: 'blockModel', blocks: oreBlocks };
    const _blkColor = new THREE.Color();
    const _blkScale = new THREE.Vector3();
    let lastCutoffApplied = -1;
    const syncBlockColors = (cutoffGt: number) => {
      const benches = propsRef.current.benchCount;
      for (let i = 0; i < oreBlocks.length; i++) {
        const b = oreBlocks[i];
        const cls = classifyOreBlock(b.gradeGt, cutoffGt);
        _blkColor.setHex(cls.colorHex);
        blockInst.setColorAt(i, _blkColor);
        const sY = cls.isOre ? 0.58 + Math.min(0.95, Math.max(0, b.gradeGt - cutoffGt) * 0.75) : 0.22;
        const sXZ = cls.isOre ? 0.96 : 0.68;
        const groundY = getPitTerrainHeight(b.x, b.z, benches);
        _blkScale.set(sXZ, sY, sXZ);
        _v1.set(b.x, groundY + (blockH * sY) * 0.5 + 0.12, b.z);
        _mat4.compose(_v1, _quat, _blkScale);
        blockInst.setMatrixAt(i, _mat4);
      }
      if (blockInst.instanceColor) blockInst.instanceColor.needsUpdate = true;
      blockInst.instanceMatrix.needsUpdate = true;
    };
    syncBlockColors(propsRef.current.oreCutoffGrade ?? 0.75);
    lastCutoffApplied = propsRef.current.oreCutoffGrade ?? 0.75;
    layerGroups.blockModel.add(blockInst);
    interactables.push(blockInst);

    // Pre-allocated live detour route line for trucks routed to Fuel/Workshop Bay
    const DETOUR_MAX_VERTS = 24;
    const detourLineGeo = new THREE.BufferGeometry();
    const detourPositions = new Float32Array(DETOUR_MAX_VERTS * 3);
    detourLineGeo.setAttribute('position', new THREE.BufferAttribute(detourPositions, 3));
    const detourLineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });
    const detourLines = new THREE.LineSegments(detourLineGeo, detourLineMat);
    detourLines.visible = false;
    scene.add(detourLines);

    // Layer: Routes + Animated flow chevron arrows
    const arrowCountPerRoute = 5;
    const totalArrows = propsRef.current.routes.length * arrowCountPerRoute;
    const arrowGeo = new THREE.ConeGeometry(0.68, 1.9, 4);
    arrowGeo.rotateX(Math.PI / 2);
    const arrowMat = new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.9 });
    const flowArrows = new THREE.InstancedMesh(arrowGeo, arrowMat, Math.max(1, totalArrows));
    layerGroups.routes.add(flowArrows);

    propsRef.current.routes.forEach((rt) => {
      const curve = routeCurves.get(rt.id)!;
      const tubeGeo = new THREE.TubeGeometry(curve, 96, 0.36, 6, true);
      const color = rt.material === 'high_grade_ore' ? 0x3b82f6 : rt.material === 'low_grade_ore' ? 0x60a5fa : 0xd97706;
      const mesh = new THREE.Mesh(tubeGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72 }));
      mesh.position.y = 0.24;
      layerGroups.routes.add(mesh);
    });

    // Layer: Traffic density
    propsRef.current.routes.forEach((rt) => {
      const curve = routeCurves.get(rt.id)!;
      const radius = 0.65 + Math.min(1.2, rt.trafficDensity * 0.2);
      const color = rt.trafficDensity >= 5 ? 0xf59e0b : rt.trafficDensity >= 4 ? 0x3b82f6 : 0x22c55e;
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 72, radius, 6, true),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.48, depthWrite: false }),
      );
      tube.position.y = 0.36;
      layerGroups.traffic.add(tube);
    });

    // Layer: Production rings
    propsRef.current.zones.forEach((z) => {
      if (z.throughputTph <= 0) return;
      const gy = getPitTerrainHeight(z.position[0], z.position[2], propsRef.current.benchCount);
      const radius = Math.min(16, Math.max(5, z.throughputTph / 180));
      const disc = new THREE.Mesh(
        new THREE.RingGeometry(radius * 0.78, radius, 32),
        new THREE.MeshBasicMaterial({
          color: z.kind === 'loading' ? 0x2563eb : 0x22c55e,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.56,
          depthWrite: false,
        }),
      );
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(z.position[0], gy + 0.42, z.position[2]);
      layerGroups.production.add(disc);
    });

    // Layer: Elevation topographic contour rings
    const levels = [-15, -10, -5, 0, 5, 10, 13.5];
    levels.forEach((lv, idx) => {
      const r = 16 + idx * 7.6;
      const geo = new THREE.RingGeometry(r - 0.16, r + 0.16, 72);
      geo.scale(1.11, 0.89, 1);
      const ring = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          color: idx % 2 === 0 ? 0x60a5fa : 0x38bdf8,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: idx % 2 === 0 ? 0.38 : 0.22,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = lv + 0.2;
      layerGroups.elevation.add(ring);
    });

    // Layer: Road conditions
    propsRef.current.routes.forEach((rt) => {
      const curve = routeCurves.get(rt.id)!;
      const color = rt.roadCondition === 'Good' ? 0x22c55e : rt.roadCondition === 'Fair' ? 0xf59e0b : 0xef4444;
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 80, 0.82, 6, true),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.56, depthWrite: false }),
      );
      tube.position.y = 0.3;
      layerGroups.roadConditions.add(tube);
    });

    // Layer: Queue congestion halos
    propsRef.current.zones.forEach((z) => {
      if (z.kind !== 'loading' && z.kind !== 'dumping') return;
      if (z.avgWaitMin < 0.7) return;
      const gy = getPitTerrainHeight(z.position[0], z.position[2], propsRef.current.benchCount);
      const isHigh = z.status === 'congested';
      const halo = new THREE.Mesh(
        new THREE.CircleGeometry(isHigh ? 10.5 : 7.0, 28),
        new THREE.MeshBasicMaterial({
          color: isHigh ? 0xf59e0b : 0x3b82f6,
          transparent: true,
          opacity: isHigh ? 0.26 : 0.14,
          depthWrite: false,
        }),
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.set(z.position[0], gy + 0.34, z.position[2]);
      layerGroups.queueCongestion.add(halo);
    });

    // Layer: Operational risk markers
    propsRef.current.routes.forEach((rt) => {
      if (rt.riskScore < 45) return;
      const curve = routeCurves.get(rt.id)!;
      const color = rt.riskScore >= 60 ? 0xef4444 : 0xf59e0b;
      [0.22, 0.72].forEach((t) => {
        const pt = curve.getPointAt(t);
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(1.5, 4.4, 4),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8 }),
        );
        cone.position.set(pt.x, pt.y + 4.8, pt.z);
        cone.rotation.x = Math.PI;
        layerGroups.operationalRisk.add(cone);
      });
    });

    (Object.keys(layerGroups) as (keyof SpatialLayerState)[]).forEach((k) => {
      if (isBlank && (k === 'drillBlast' || k === 'blockModel' || k === 'trolleyRamp' || k === 'slopeHeatmap' || k === 'elevation')) {
        layerGroups[k].visible = false;
      } else {
        layerGroups[k].visible = propsRef.current.layers[k];
      }
      scene.add(layerGroups[k]);
    });
    layerGroupsRef.current = layerGroups;
    sceneReadyVersionRef.current += 1;
    setSceneMountTick(sceneReadyVersionRef.current);

    // 6. Clickable Operational Zone markers
    propsRef.current.zones.forEach((z) => {
      const gy = getPitTerrainHeight(z.position[0], z.position[2], propsRef.current.benchCount);
      const marker = new THREE.Mesh(
        new THREE.RingGeometry(z.radius * 0.85, z.radius * 0.92, 32),
        new THREE.MeshBasicMaterial({
          color: z.kind === 'loading' ? 0x3b82f6 : z.kind === 'dumping' ? 0xd99b1e : 0x64748b,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.3,
          depthWrite: false,
        }),
      );
      marker.rotation.x = -Math.PI / 2;
      marker.position.set(z.position[0], gy + 0.14, z.position[2]);
      marker.userData = { entityType: 'zone', entityId: z.id };
      scene.add(marker);
      interactables.push(marker);
    });

    // 7. Build pooled trailing dust plume system (InstancedMesh, zero GC)
    const DUST_COUNT = 56;
    const dustGeo = new THREE.PlaneGeometry(3.2, 3.2);
    const dustMat = new THREE.MeshBasicMaterial({
      map: dustTex,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const dustMesh = new THREE.InstancedMesh(dustGeo, dustMat, DUST_COUNT);
    const dustLife = new Float32Array(DUST_COUNT);
    const dustPos = Array.from({ length: DUST_COUNT }, () => new THREE.Vector3(0, -100, 0));
    const dustScale = new Float32Array(DUST_COUNT);
    let dustCursor = 0;
    let dustSpawnAccum = 0;
    for (let i = 0; i < DUST_COUNT; i++) {
      _mat4.compose(dustPos[i], _quat, _zeroScale);
      dustMesh.setMatrixAt(i, _mat4);
    }
    scene.add(dustMesh);

    // 8. Build composite fleet 3D meshes
    interface VehicleEntry {
      unit: EquipmentUnit;
      group: THREE.Group;
      progress: number;
      routeId: string | null;
      speedFactor: number;
      pausedState: 'driving' | 'loading' | 'dumping' | 'queued';
    }
    const vehicleEntries: VehicleEntry[] = [];
    propsRef.current.fleet.forEach((unit, idx) => {
      let group: THREE.Group;
      if (unit.type === 'truck') group = createHaulTruckMesh(unit, mats);
      else if (unit.type === 'excavator') group = createExcavatorMesh(unit, mats);
      else if (unit.type === 'dozer') group = createDozerMesh(unit, mats);
      else if (unit.type === 'grader') group = createGraderMesh(unit, mats);
      else group = createSupportTankerMesh(unit, mats);

      // Proportional visual scaling based on configured unit payload capacity
      if (unit.type === 'truck' && unit.capacityTonnes > 0) {
        const s = THREE.MathUtils.clamp(Math.cbrt(unit.capacityTonnes / 220), 0.76, 1.18);
        group.scale.setScalar(s);
      } else if (unit.type === 'excavator' && unit.capacityTonnes > 0) {
        const s = THREE.MathUtils.clamp(Math.cbrt(unit.capacityTonnes / 40), 0.8, 1.18);
        group.scale.setScalar(s);
      }

      group.position.set(unit.position[0], unit.position[1], unit.position[2]);
      group.rotation.y = unit.headingRad;

      // Attach TKPH tire thermal glow halo & trolley pantograph collector to haul trucks
      if (unit.type === 'truck') {
        const tkphHaloMat = new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          transparent: true,
          opacity: 0.0,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const tkphHalo = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.7, 28), tkphHaloMat);
        tkphHalo.rotation.x = -Math.PI / 2;
        tkphHalo.position.y = 0.28;
        tkphHalo.visible = false;
        group.add(tkphHalo);
        group.userData.tkphHalo = tkphHalo;

        const pantoMat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x38bdf8,
          emissiveIntensity: 2.0,
          roughness: 0.2,
          metalness: 0.7,
        });
        const panto = new THREE.Group();
        const pArmL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.7, 5), pantoMat);
        pArmL.position.set(-0.9, 1.3, 0);
        const pArmR = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.7, 5), pantoMat);
        pArmR.position.set(0.9, 1.3, 0);
        const pBar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 0.18), pantoMat);
        pBar.position.set(0, 2.65, 0);
        panto.add(pArmL, pArmR, pBar);
        panto.position.set(0, 4.5, 1.1);
        panto.visible = false;
        group.add(panto);
        group.userData.pantograph = panto;
      }

      scene.add(group);
      interactables.push(group);

      vehicleEntries.push({
        unit,
        group,
        progress: unit.routeProgress,
        routeId: unit.routeId,
        speedFactor: 0.88 + (idx % 5) * 0.06,
        pausedState: 'driving',
      });
    });

    // Cached live TKPH thermal status map per truck (recomputed only on input change)
    let lastTkphKey = '';
    const tkphRiskMap = new Map<string, 'Safe' | 'Watch' | 'Over-Limit'>();

    // Raycasting for equipment, zones, and haul road segments
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      if (propsRef.current.placementMode && propsRef.current.onPlaceNode) {
        const terrainHits = raycaster.intersectObject(terrainMesh, false);
        if (terrainHits.length > 0) {
          const p = terrainHits[0].point;
          propsRef.current.onPlaceNode({
            x: Math.round(p.x),
            y: Math.round(p.z),
            elevationM: Math.round(p.y),
          });
        }
        return;
      }
      const hits = raycaster.intersectObjects(interactables, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj) {
          if (obj.userData?.entityType === 'equipment') {
            propsRef.current.onSelectEquipment(obj.userData.entityId);
            propsRef.current.onSelectZone(null);
            propsRef.current.onSelectSegment?.(null);
            return;
          }
          if (obj.userData?.entityType === 'zone') {
            propsRef.current.onSelectZone(obj.userData.entityId);
            propsRef.current.onSelectEquipment(null);
            propsRef.current.onSelectSegment?.(null);
            return;
          }
          if (obj.userData?.entityType === 'segment') {
            propsRef.current.onSelectSegment?.(obj.userData.segmentInfo);
            propsRef.current.onSelectEquipment(null);
            propsRef.current.onSelectZone(null);
            propsRef.current.onSelectBlock?.(null);
            return;
          }
          if (obj.userData?.entityType === 'blockModel' && obj.visible && layerGroups.blockModel.visible) {
            const idx = hits[0].instanceId;
            if (typeof idx === 'number' && obj.userData.blocks[idx]) {
              propsRef.current.onSelectBlock?.(obj.userData.blocks[idx] as OreBlockCell);
              propsRef.current.onSelectEquipment(null);
              propsRef.current.onSelectZone(null);
              propsRef.current.onSelectSegment?.(null);
              return;
            }
          }
          obj = obj.parent;
        }
      }
    };
    // Double-click anywhere on terrain, road, or fleet to shift the orbit pivot to that spot
    const onDoubleClick = (e: MouseEvent) => {
      if (propsRef.current.compact) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const targets: THREE.Object3D[] = [terrainMesh, ...interactables];
      const hits = raycaster.intersectObjects(targets, true).filter((h) => {
        let o: THREE.Object3D | null = h.object;
        while (o) {
          if (!o.visible) return false;
          o = o.parent;
        }
        return true;
      });
      if (hits.length > 0) {
        const hitPt = hits[0].point;
        const delta = hitPt.clone().sub(controls.target);
        camGoalRef.current.target.set(
          THREE.MathUtils.clamp(hitPt.x, -240, 240),
          THREE.MathUtils.clamp(hitPt.y, -35, 70),
          THREE.MathUtils.clamp(hitPt.z, -240, 240),
        );
        camGoalRef.current.pos.copy(camera.position).add(delta);
        releaseAutoCamera();
        camGoalRef.current.active = true;
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('dblclick', onDoubleClick);

    const onResize = () => {
      if (!container) return;
      const nw = Math.max(200, container.clientWidth);
      const nh = Math.max(180, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      if (composer) composer.setSize(nw, nh);
      if (bloomPass) bloomPass.resolution.set(nw, nh);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsedTotal = 0;
    let simNotifyAccum = 0;
    let lastLightingMode: LightingMode = propsRef.current.lightingMode;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl && gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.12, (now - lastTime) / 1000);
      lastTime = now;

      const cur = propsRef.current;
      const simDt = cur.isPlaying ? dt * cur.simSpeed : 0;
      elapsedTotal += simDt;

      const lp = LIGHTING_PRESETS[cur.lightingMode];
      const wMode: WeatherMode = cur.weatherMode ?? 'clear';
      const wEff = WEATHER_EFFECTS[wMode];

      // Sync atmospheric Rayleigh/Mie sky dome, fog horizon color & sump water every frame
      const skyHorizonHex = skyDome.update(cur.lightingMode, wMode, lp.sunPos, now * 0.001);
      sumpWater.update(now * 0.001, lp.sunPos, lp.sunColor, skyHorizonHex, wEff.rainOpacity, cur.lightingMode);
      bgColor.setHex(skyHorizonHex);
      fog.color.setHex(skyHorizonHex);
      terrainUniforms.uWetness.value = THREE.MathUtils.damp(
        terrainUniforms.uWetness.value,
        wEff.roadWetness,
        3.0,
        Math.max(dt, 0.016),
      );

      // Apply Day / Dusk / Night lighting transitions cleanly
      if (cur.lightingMode !== lastLightingMode) {
        lastLightingMode = cur.lightingMode;
        fog.density = lp.fogDensity;
        hemi.color.setHex(lp.hemiSky);
        hemi.groundColor.setHex(lp.hemiGround);
        hemi.intensity = lp.hemiInt;
        sunKey.color.setHex(lp.sunColor);
        sunKey.intensity = lp.sunInt;
        sunKey.position.set(...lp.sunPos);
        rimLight.color.setHex(lp.rimColor);
        rimLight.intensity = lp.rimInt;
        renderer.toneMappingExposure = lp.exposure;
        scene.environmentIntensity = lp.envInt;
        mats.headlightCone.opacity = lp.coneOpacity;
        mats.headlightCone.visible = lp.coneOpacity > 0.01;
        const nextFloodOp =
          cur.lightingMode === 'night' ? 0.22 : cur.lightingMode === 'dusk' ? 0.1 : 0;
        mats.floodlightCone.uniforms.uOpacity.value = nextFloodOp;
        mats.floodlightCone.visible = nextFloodOp > 0.005;
        mats.headlight.emissiveIntensity = lp.lampEmissive;
        mats.interiorGlass.emissiveIntensity =
          cur.lightingMode === 'night' ? 1.55 : cur.lightingMode === 'dusk' ? 0.95 : 0.25;
      }

      // Dynamic Weather (fog, road wetness sheen, rain streaks, dust suppression)
      const baseFog = lp.fogDensity;
      fog.density = THREE.MathUtils.damp(fog.density, baseFog * wEff.fogMultiplier, 3.0, Math.max(dt, 0.016));
      dustMat.opacity = 0.38 * wEff.dustMultiplier;
      for (let m = 0; m < roadMats.length; m++) {
        const rm = roadMats[m];
        const targetRough = THREE.MathUtils.lerp(0.96, 0.22, wEff.roadWetness);
        const targetMetal = THREE.MathUtils.lerp(0.03, 0.36, wEff.roadWetness);
        rm.roughness = targetRough;
        rm.metalness = targetMetal;
        rm.color.setHex(wEff.roadWetness > 0.5 ? 0x52575e : wEff.roadWetness > 0.15 ? 0x878178 : 0xb5ada1);
      }
      if (wEff.rainOpacity > 0.01) {
        rainLines.visible = true;
        rainMat.opacity = wEff.rainOpacity;
        const rp = rainGeo.attributes.position as THREE.BufferAttribute;
        const speedMult = wMode === 'storm' ? 1.45 : 1.0;
        for (let i = 0; i < RAIN_COUNT; i++) {
          const idx = i * 2;
          let y0 = rp.getY(idx) - rainSeeds[i] * speedMult * dt;
          let x0 = rp.getX(idx) - (wMode === 'storm' ? 6.5 : 2.2) * dt;
          if (y0 < -20) {
            y0 = 66 + (i % 13);
            x0 = ((i * 37) % 190) - 95;
          }
          rp.setXY(idx, x0, y0);
          rp.setXY(idx + 1, x0 - (wMode === 'storm' ? 1.4 : 0.75), y0 - (wMode === 'storm' ? 5.8 : 4.2));
        }
        rp.needsUpdate = true;
      } else {
        rainLines.visible = false;
      }

      // Sync interactive haul road hazard beacon markers
      const activeHazards = cur.segmentHazards ?? {};
      hazardMarkers.forEach((m, segId) => {
        const hz = activeHazards[segId];
        if (!hz) {
          m.group.visible = false;
        } else {
          m.group.visible = true;
          const preset = HAZARD_PRESETS[hz.kind];
          const dm = m.diamond.material as THREE.MeshStandardMaterial;
          dm.color.setHex(preset.colorHex);
          dm.emissive.setHex(preset.colorHex);
          (m.ring.material as THREE.MeshBasicMaterial).color.setHex(preset.colorHex);
          m.diamond.rotation.y += dt * 1.8;
          m.diamond.position.y = 4.2 + Math.sin(now * 0.004) * 0.45;
        }
      });

      if (cur.isPlaying && cur.onSimTick) {
        simNotifyAccum += simDt * 0.45;
        if (simNotifyAccum >= 0.45) {
          cur.onSimTick(simNotifyAccum);
          simNotifyAccum = 0;
        }
      }

      // Animate conveyor ore lumps, idler rollers, drill pipe & dispatch tower radar
      infra.radarDish.rotation.y += dt * 1.4;
      infra.drillPipe.rotation.y += simDt * 6.5;
      for (let i = 0; i < infra.conveyorRollers.length; i++) {
        infra.conveyorRollers[i].rotation.z -= simDt * 3.8;
      }
      for (let i = 0; i < infra.conveyorLumps.length; i++) {
        const lump = infra.conveyorLumps[i];
        const t = ((lump.userData.t as number) + simDt * 0.22) % 1;
        lump.userData.t = t;
        lump.position.x = t * 21.0;
      }

      // Animate route flow arrows along splines
      if (cur.layers.routes) {
        let aIdx = 0;
        cur.routes.forEach((rt, rIdx) => {
          const curve = routeCurves.get(rt.id);
          if (!curve) return;
          for (let k = 0; k < arrowCountPerRoute; k++) {
            const t = ((k / arrowCountPerRoute) + elapsedTotal * 0.045 + rIdx * 0.08) % 1;
            curve.getPointAt(t, _v1);
            curve.getPointAt((t + 0.015) % 1, _v2);
            const gy = getPitTerrainHeight(_v1.x, _v1.z, cur.benchCount);
            _v1.y = Math.max(gy + 0.65, _v1.y + 0.55);
            _v2.y = _v1.y;
            dummy.position.copy(_v1);
            dummy.lookAt(_v2);
            dummy.scale.setScalar(1.0);
            dummy.updateMatrix();
            if (aIdx < totalArrows) flowArrows.setMatrixAt(aIdx++, dummy.matrix);
          }
        });
        flowArrows.instanceMatrix.needsUpdate = true;
      }

      // Sync ore grade cutoff colors cleanly when user drags slider
      const targetCutoff = cur.oreCutoffGrade ?? 0.75;
      if (Math.abs(targetCutoff - lastCutoffApplied) > 0.005) {
        lastCutoffApplied = targetCutoff;
        syncBlockColors(targetCutoff);
      }

      const ahsProfile = cur.ahsMode ? AHS_PROFILES.autonomous : AHS_PROFILES.manned;
      const detourMap = cur.detourUnits ?? {};

      // True truck-to-shovel queue spacing physics per route (tighter convoy headway in AHS mode)
      const trucksByRoute = new Map<string, VehicleEntry[]>();
      vehicleEntries.forEach((entry) => {
        if (entry.unit.type === 'truck' && entry.routeId && entry.unit.status !== 'maintenance') {
          const arr = trucksByRoute.get(entry.routeId) ?? [];
          arr.push(entry);
          trucksByRoute.set(entry.routeId, arr);
        }
      });

      const heldSet = new Set(cur.heldUnitIds ?? []);
      trucksByRoute.forEach((entries, routeId) => {
        const activeEntries = entries.filter((e) => !heldSet.has(e.unit.id) && !detourMap[e.unit.id]);
        const stateInput: RouteTruckState[] = activeEntries.map((e) => {
          const { multiplier } = computeSegmentSpeedMultiplier(
            e.progress,
            6,
            routeId,
            activeHazards,
            wMode,
          );
          return {
            id: e.unit.id,
            progress: e.progress,
            speedFactor: e.speedFactor * multiplier * ahsProfile.speedMultiplier,
            pausedState: e.pausedState,
          };
        });
        const nextStates = stepTruckSpacing(stateInput, simDt, 0.0155, 0.078 * ahsProfile.queueHeadwayScale);
        const byId = new Map(nextStates.map((s) => [s.id, s]));
        entries.forEach((e) => {
          if (heldSet.has(e.unit.id)) {
            e.pausedState = 'queued';
          } else if (!detourMap[e.unit.id]) {
            const ns = byId.get(e.unit.id);
            if (ns) {
              e.progress = ns.progress;
              e.pausedState = ns.pausedState;
            }
          }
        });
      });

      // Spawn dust puffs behind moving haul trucks (suppressed by rain)
      dustSpawnAccum += simDt;
      const shouldSpawn = dustSpawnAccum > 0.14 && wEff.dustMultiplier > 0.15;
      if (dustSpawnAccum > 0.14) dustSpawnAccum = 0;
      oreSpawnAccum += simDt;
      const shouldSpawnOre = oreSpawnAccum > 0.08 && cur.isPlaying;
      if (oreSpawnAccum > 0.08) oreSpawnAccum = 0;

      // Update live TKPH tire thermal risk map only when environmental inputs change
      const curTkphKey = `${cur.ambientTempC ?? 41}|${cur.rollingResistancePct ?? 3.0}|${cur.ahsMode ? 1 : 0}|${cur.weatherMode ?? 'clear'}|${cur.tkphGovernorEnabled ? 1 : 0}`;
      if (curTkphKey !== lastTkphKey) {
        lastTkphKey = curTkphKey;
        const analysis = computeTruckTkphAnalysis({
          fleet: cur.fleet,
          routes: cur.routes,
          ambientTempC: cur.ambientTempC ?? 41,
          rollingResistancePct: cur.rollingResistancePct ?? 3.0,
          ahsMode: Boolean(cur.ahsMode),
          weatherMode: cur.weatherMode ?? 'clear',
          tkphGovernorEnabled: Boolean(cur.tkphGovernorEnabled),
        });
        tkphRiskMap.clear();
        analysis.trucks.forEach((t) => tkphRiskMap.set(t.unitId, t.riskLevel));
      }

      // Update vehicle transforms, articulated hydraulics, brake lights, beacons, TKPH glow & dust
      const cw = renderer.domElement.clientWidth;
      const ch = renderer.domElement.clientHeight;
      const showLabels = !cur.compact && cur.showLabels3D !== false;
      let detourVertIdx = 0;

      for (let i = 0; i < vehicleEntries.length; i++) {
        const entry = vehicleEntries[i];
        const ring = entry.group.userData.selectionRing as THREE.Mesh | undefined;
        if (ring) {
          const isSel = cur.selectedEquipmentId === entry.unit.id;
          ring.visible = isSel;
          if (isSel) {
            const pulse = 1 + Math.sin(now * 0.006) * 0.05;
            ring.scale.set(pulse, pulse, 1);
          }
        }

        const beacon = entry.group.userData.beacon as THREE.Mesh | undefined;
        if (beacon) {
          const flash = Math.sin(now * 0.009 + i * 1.4) > 0.2;
          beacon.scale.setScalar(flash ? 1.2 : 0.85);
        }

        if (entry.unit.type === 'truck' && entry.routeId) {
          const curve = routeCurves.get(entry.routeId);
          if (curve && entry.unit.status !== 'maintenance') {
            const prevPosX = entry.group.position.x;
            const prevPosZ = entry.group.position.z;
            const prevHeading = typeof entry.group.userData.prevHeading === 'number'
              ? (entry.group.userData.prevHeading as number)
              : entry.group.rotation.y;

            const detourTarget = detourMap[entry.unit.id];
            if (detourTarget) {
              const bx = detourTarget === 'fuel' ? -63 : -72;
              const bz = detourTarget === 'fuel' ? -27 : -35;
              const by = Math.max(getPitTerrainHeight(bx, bz, cur.benchCount), 14.2);
              _v1.set(bx, by, bz);
              const dx = bx - prevPosX;
              const dz = bz - prevPosZ;
              const dist = Math.hypot(dx, dz);
              if (dist > 1.2) {
                const moveStep = Math.min(dist, dt * 15);
                const nx = prevPosX + (dx / dist) * moveStep;
                const nz = prevPosZ + (dz / dist) * moveStep;
                const ny = getPitTerrainHeight(nx, nz, cur.benchCount);
                entry.group.position.set(nx, ny, nz);
                entry.group.rotation.y = Math.atan2(dx, dz);
              } else {
                entry.group.position.set(bx, by, bz);
              }
              if (detourVertIdx + 1 < DETOUR_MAX_VERTS) {
                const dp = detourLineGeo.attributes.position as THREE.BufferAttribute;
                dp.setXYZ(detourVertIdx, entry.group.position.x, entry.group.position.y + 3.2, entry.group.position.z);
                dp.setXYZ(detourVertIdx + 1, bx, by + 3.2, bz);
                dp.needsUpdate = true;
                detourLines.visible = true;
                detourVertIdx += 2;
              }
            } else {
              curve.getPointAt(entry.progress, _v1);
              curve.getPointAt((entry.progress + 0.014) % 1, _v2);
              const groundY = getPitTerrainHeight(_v1.x, _v1.z, cur.benchCount);
              entry.group.position.set(_v1.x, Math.max(groundY, _v1.y - 0.14), _v1.z);
              entry.group.rotation.y = Math.atan2(_v2.x - _v1.x, _v2.z - _v1.z);
            }

            const movedDist = Math.hypot(entry.group.position.x - prevPosX, entry.group.position.z - prevPosZ);
            let hDelta = entry.group.rotation.y - prevHeading;
            if (hDelta > Math.PI) hDelta -= Math.PI * 2;
            if (hDelta < -Math.PI) hDelta += Math.PI * 2;
            entry.group.userData.prevHeading = entry.group.rotation.y;

            const safeDt = Math.max(dt, 0.016);
            const rawSteer = movedDist > 0.005 ? THREE.MathUtils.clamp((hDelta / safeDt) * 0.45, -0.42, 0.42) : 0;
            const curSteer = typeof entry.group.userData.steerAngle === 'number'
              ? (entry.group.userData.steerAngle as number)
              : 0;
            const nextSteer = THREE.MathUtils.damp(curSteer, rawSteer, 6.0, safeDt);
            entry.group.userData.steerAngle = nextSteer;

            const steerPivots = entry.group.userData.steerPivots as THREE.Group[] | undefined;
            if (steerPivots) {
              for (let k = 0; k < steerPivots.length; k++) {
                steerPivots[k].rotation.y = nextSteer;
              }
            }

            const wheels = entry.group.userData.wheels as THREE.Group[] | undefined;
            if (wheels && movedDist > 0.001 && movedDist < 8.0) {
              const dAngle = movedDist / 0.96;
              for (let k = 0; k < wheels.length; k++) {
                wheels[k].rotation.x += dAngle;
              }
            }

            const chassisPivot = entry.group.userData.chassisPivot as THREE.Group | undefined;
            const bedPivot = entry.group.userData.bedPivot as THREE.Group | undefined;
            const payload = entry.group.userData.payloadMesh as THREE.Mesh | undefined;
            const hoists = entry.group.userData.hoists as THREE.Mesh[] | undefined;
            const brakeLights = entry.group.userData.brakeLights as THREE.Mesh[] | undefined;

            const isDumping = entry.pausedState === 'dumping' || (entry.progress >= 0.5 && entry.progress < 0.56);
            const isLoading = entry.pausedState === 'loading' || (entry.progress >= 0.0 && entry.progress < 0.045);
            const isStopped = entry.pausedState === 'queued' || isDumping || isLoading;

            if (chassisPivot) {
              const loaded = Boolean(payload && payload.visible);
              const targetY = loaded ? -0.075 : 0;
              const targetPitch = isDumping ? 0.045 : isStopped ? 0.022 : 0;
              const targetRoll = -nextSteer * 0.14;
              chassisPivot.position.y = THREE.MathUtils.damp(chassisPivot.position.y, targetY, 4.5, safeDt);
              chassisPivot.rotation.x = THREE.MathUtils.damp(chassisPivot.rotation.x, targetPitch, 4.5, safeDt);
              chassisPivot.rotation.z = THREE.MathUtils.damp(chassisPivot.rotation.z, targetRoll, 5.0, safeDt);
            }

            if (bedPivot) {
              const targetTilt = isDumping ? -0.62 : 0;
              bedPivot.rotation.x = THREE.MathUtils.damp(bedPivot.rotation.x, targetTilt, 4.2, safeDt);
              if (hoists) {
                const ext = 1 + Math.abs(bedPivot.rotation.x) * 1.45;
                hoists.forEach((cyl) => {
                  cyl.scale.y = ext;
                  cyl.position.y = 1.85 + Math.abs(bedPivot.rotation.x) * 0.9;
                });
              }
            }
            if (payload) {
              // Grow payload smoothly during loading pass zone, shrink during dumping
              if (entry.progress >= 0.0 && entry.progress < 0.05) {
                payload.visible = true;
                const fill = Math.max(0.2, Math.min(1, entry.progress / 0.045));
                payload.scale.set(0.75 + fill * 0.27, 0.25 + fill * 0.31, 0.9 + fill * 0.58);
              } else if (entry.progress >= 0.05 && entry.progress < 0.53) {
                payload.visible = true;
                payload.scale.set(1.02, 0.56, 1.48);
              } else {
                payload.visible = false;
              }
            }
            if (brakeLights) {
              brakeLights.forEach((bl) => {
                const mat = bl.material as THREE.MeshStandardMaterial;
                mat.emissiveIntensity = isStopped ? 3.2 : 0.55;
                mat.emissive.setHex(isStopped ? 0xff2222 : 0x7f1d1d);
              });
            }

            // Live TKPH tire heat thermal halo
            const tkphHalo = entry.group.userData.tkphHalo as THREE.Mesh | undefined;
            if (tkphHalo) {
              const risk = tkphRiskMap.get(entry.unit.id) ?? 'Safe';
              const hMat = tkphHalo.material as THREE.MeshBasicMaterial;
              if (risk === 'Over-Limit') {
                tkphHalo.visible = true;
                const pulse = 0.5 + 0.5 * Math.sin(now * 0.008 + i);
                hMat.color.setHex(pulse > 0.5 ? 0xef4444 : 0xf97316);
                hMat.opacity = 0.45 + pulse * 0.35;
                const sc = 0.96 + pulse * 0.14;
                tkphHalo.scale.set(sc, sc, 1);
              } else if (risk === 'Watch') {
                tkphHalo.visible = true;
                hMat.color.setHex(0xf59e0b);
                hMat.opacity = 0.28;
                tkphHalo.scale.set(1, 1, 1);
              } else {
                tkphHalo.visible = false;
              }
            }

            // Overhead trolley-assist pantograph lift & glow when climbing RT-01 catenary
            const pantograph = entry.group.userData.pantograph as THREE.Group | undefined;
            if (pantograph) {
              const onTrolley =
                Boolean(cur.layers.trolleyRamp) &&
                entry.routeId === 'RT-01' &&
                !detourTarget &&
                entry.progress >= 0.07 &&
                entry.progress <= 0.46;
              pantograph.visible = onTrolley;
            }

            if (shouldSpawn && entry.pausedState === 'driving' && cur.isPlaying) {
              dustPos[dustCursor].set(_v1.x, entry.group.position.y + 0.95, _v1.z);
              dustLife[dustCursor] = 1.0;
              dustScale[dustCursor] = 0.7;
              dustCursor = (dustCursor + 1) % DUST_COUNT;
            }
            if (shouldSpawnOre && (isLoading || isDumping)) {
              orePos[oreCursor].set(
                _v1.x + (Math.random() - 0.5) * 1.6,
                entry.group.position.y + (isLoading ? 5.6 : 2.9),
                _v1.z + (Math.random() - 0.5) * 1.6,
              );
              oreVel[oreCursor].set(
                (Math.random() - 0.5) * 1.8,
                isLoading ? -3.4 : -1.2,
                (Math.random() - 0.5) * 1.8,
              );
              oreLife[oreCursor] = 1.0;
              oreCursor = (oreCursor + 1) % ORE_COUNT;
            }
          }
        } else if (entry.unit.type === 'excavator') {
          const turret = entry.group.userData.turret as THREE.Group | undefined;
          const boom = entry.group.userData.boom as THREE.Group | undefined;
          const stick = entry.group.userData.stick as THREE.Group | undefined;
          const bucket = entry.group.userData.bucket as THREE.Group | undefined;
          const phase = elapsedTotal * 0.85 + i * 1.7;
          if (turret) turret.rotation.y = Math.sin(phase) * 0.78;
          if (boom) boom.rotation.x = -0.06 + Math.sin(phase * 1.4) * 0.14;
          if (stick) stick.rotation.x = Math.cos(phase * 1.4) * 0.25;
          if (bucket) bucket.rotation.x = Math.sin(phase * 2.0) * 0.35;
        } else if (entry.unit.type === 'grader' || entry.unit.type === 'support') {
          const prevX = entry.group.position.x;
          const prevZ = entry.group.position.z;
          const patrol = elapsedTotal * 0.22 + i * 1.2;
          const nx = entry.unit.position[0] + Math.sin(patrol) * 4.2;
          const nz = entry.unit.position[2] + Math.cos(patrol) * 2.8;
          entry.group.position.set(nx, getPitTerrainHeight(nx, nz, cur.benchCount), nz);
          entry.group.rotation.y = Math.atan2(Math.cos(patrol) * 4.2, -Math.sin(patrol) * 2.8);
          const wheels = entry.group.userData.wheels as THREE.Group[] | undefined;
          const moveDist = Math.hypot(nx - prevX, nz - prevZ);
          if (wheels && moveDist > 0.001 && moveDist < 4.0) {
            const wAngle = moveDist / 0.65;
            for (let k = 0; k < wheels.length; k++) {
              wheels[k].rotation.x += wAngle;
            }
          }
        }

        // Direct DOM transform update for floating 3D unit ID label (zero React re-renders!)
        const el = labelElsRef.current.get(entry.unit.id);
        if (el) {
          if (!showLabels) {
            el.style.display = 'none';
          } else {
            _proj.copy(entry.group.position);
            _proj.y += entry.unit.type === 'excavator' ? 9.4 : 4.2;
            _proj.project(camera);
            if (_proj.z > 1 || _proj.z < -1) {
              el.style.display = 'none';
            } else {
              const sx = (_proj.x * 0.5 + 0.5) * cw;
              const sy = (-_proj.y * 0.5 + 0.5) * ch;
              if (sx < -40 || sx > cw + 40 || sy < -30 || sy > ch + 30) {
                el.style.display = 'none';
              } else {
                el.style.display = 'flex';
                el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
                const isSel = cur.selectedEquipmentId === entry.unit.id;
                el.dataset.selected = isSel ? 'true' : 'false';
                el.dataset.state = entry.pausedState;
              }
            }
          }
        }
      }
      detourLineGeo.setDrawRange(0, detourVertIdx);
      detourLines.visible = detourVertIdx > 0;

      // Advance dust puffs rising & expanding
      for (let i = 0; i < DUST_COUNT; i++) {
        if (dustLife[i] > 0) {
          dustLife[i] -= dt * 0.55;
          dustPos[i].y += dt * 1.45;
          dustScale[i] += dt * 2.1;
          const s = dustLife[i] > 0 ? dustScale[i] * dustLife[i] : 0;
          dummy.position.copy(dustPos[i]);
          dummy.quaternion.copy(camera.quaternion);
          dummy.scale.setScalar(s);
          dummy.updateMatrix();
          dustMesh.setMatrixAt(i, dummy.matrix);
        }
      }
      dustMesh.instanceMatrix.needsUpdate = true;

      // Advance falling ore-drop particles during loading & dumping
      for (let i = 0; i < ORE_COUNT; i++) {
        if (oreLife[i] > 0) {
          oreLife[i] -= dt * 1.35;
          oreVel[i].y -= 9.5 * dt;
          orePos[i].addScaledVector(oreVel[i], dt);
          const s = oreLife[i] > 0 ? Math.min(1.2, oreLife[i] * 1.5) : 0;
          dummy.position.copy(orePos[i]);
          dummy.rotation.set(oreLife[i] * 5, oreLife[i] * 3, 0);
          dummy.scale.setScalar(s);
          dummy.updateMatrix();
          oreMesh.setMatrixAt(i, dummy.matrix);
        }
      }
      oreMesh.instanceMatrix.needsUpdate = true;

      // Free-roam keyboard pan (WASD / Arrows / Q / E)
      if (!cur.compact && heldKeys.size > 0) {
        const dist = camera.position.distanceTo(controls.target);
        const moveSpeed = Math.max(24, dist * 0.9) * dt;
        const forward = _v3;
        camera.getWorldDirection(forward);
        forward.y = 0;
        if (forward.lengthSq() > 1e-6) forward.normalize();
        const rightX = -forward.z;
        const rightZ = forward.x;
        let dx = 0;
        let dy = 0;
        let dz = 0;
        if (heldKeys.has('KeyW') || heldKeys.has('ArrowUp')) { dx += forward.x * moveSpeed; dz += forward.z * moveSpeed; }
        if (heldKeys.has('KeyS') || heldKeys.has('ArrowDown')) { dx -= forward.x * moveSpeed; dz -= forward.z * moveSpeed; }
        if (heldKeys.has('KeyD') || heldKeys.has('ArrowRight')) { dx += rightX * moveSpeed; dz += rightZ * moveSpeed; }
        if (heldKeys.has('KeyA') || heldKeys.has('ArrowLeft')) { dx -= rightX * moveSpeed; dz -= rightZ * moveSpeed; }
        if (heldKeys.has('KeyE')) dy += moveSpeed * 0.7;
        if (heldKeys.has('KeyQ')) dy -= moveSpeed * 0.7;
        camera.position.x += dx;
        camera.position.y += dy;
        camera.position.z += dz;
        controls.target.x += dx;
        controls.target.y += dy;
        controls.target.z += dz;
      }

      // Camera choreography
      if (cur.cameraMode === 'cinematic' && !cur.compact && !camGoalRef.current.active) {
        const ang = now * 0.00012;
        camera.position.x = Math.cos(ang) * 124;
        camera.position.z = Math.sin(ang) * 124;
        camera.position.y = 48 + Math.sin(ang * 2) * 8;
        camera.lookAt(0, -5, 0);
      } else if (cur.cameraMode === 'tracking' && cur.selectedEquipmentId) {
        const found = vehicleEntries.find((v) => v.unit.id === cur.selectedEquipmentId);
        if (found) {
          _v3.copy(found.group.position);
          controls.target.lerp(_v3, 1 - Math.exp(-3.5 * dt));
        }
      } else if (camGoalRef.current.active) {
        const k = 1 - Math.exp(-4.2 * dt);
        camera.position.lerp(camGoalRef.current.pos, k);
        controls.target.lerp(camGoalRef.current.target, k);
        if (
          camera.position.distanceTo(camGoalRef.current.pos) < 0.8 &&
          controls.target.distanceTo(camGoalRef.current.target) < 0.5
        ) {
          camGoalRef.current.active = false;
        }
      }

      // Soft world bounds so free panning stays within the mine basin & hills
      const clampedX = THREE.MathUtils.clamp(controls.target.x, -240, 240);
      const clampedY = THREE.MathUtils.clamp(controls.target.y, -35, 70);
      const clampedZ = THREE.MathUtils.clamp(controls.target.z, -240, 240);
      if (clampedX !== controls.target.x || clampedY !== controls.target.y || clampedZ !== controls.target.z) {
        camera.position.x += clampedX - controls.target.x;
        camera.position.y += clampedY - controls.target.y;
        camera.position.z += clampedZ - controls.target.z;
        controls.target.set(clampedX, clampedY, clampedZ);
      }

      controls.update();
      if (composer) composer.render();
      else renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    if (composer) composer.render();
    else renderer.render(scene, camera);
    propsRef.current.onReady?.();

    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);

    void _up;

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      controlsRef.current = null;
      boundaryGroupRef.current = null;
      customNodesGroupRef.current = null;
      controls.dispose();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('dblclick', onDoubleClick);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      envTex.dispose();
      skyDome.dispose();
      sumpWater.dispose();
      pbr.dispose();
      bloomPass?.dispose();
      composer?.dispose();
      renderer.dispose();
    };
  }, []);

  if (contextLost) {
    return (
      <div className="w-full h-full bg-[#11161C] text-[#EDF2F7] flex flex-col items-center justify-center p-6 text-center">
        <div className="text-[14px] font-semibold">3D WebGL context suspended</div>
        <p className="text-[12px] text-[#A8B3BF] mt-1 max-w-sm">
          The browser temporarily reclaimed graphics memory. Switch modules or reload to reinitialize the open-pit terrain renderer.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full h-full relative bg-[#11161C] overflow-hidden">
      <div
        ref={mountRef}
        data-testid="mine-3d-canvas"
        data-camera-mode={props.cameraMode}
        data-lighting-mode={props.lightingMode}
        data-weather-mode={props.weatherMode ?? 'clear'}
        data-hazard-count={Object.keys(props.segmentHazards ?? {}).length}
        data-ahs-mode={props.ahsMode ? 'true' : 'false'}
        data-trolley-ramp={props.layers.trolleyRamp ? 'true' : 'false'}
        data-cutoff-grade={(props.oreCutoffGrade ?? 0.75).toFixed(2)}
        data-detour-count={Object.keys(props.detourUnits ?? {}).length}
        data-equipment-count={props.fleet.length}
        data-drag-mode={props.dragMode ?? 'orbit'}
        data-blank-sandbox={props.isBlankSandbox ? 'true' : 'false'}
        data-placement-mode={props.placementMode ? 'true' : 'false'}
        className={`w-full h-full ${
          props.placementMode
            ? 'cursor-crosshair'
            : props.dragMode === 'pan'
              ? 'cursor-move'
              : 'cursor-grab active:cursor-grabbing'
        }`}
      />
      {/* 3D Floating Unit ID Overlay (direct DOM transform updates, zero 60Hz React renders) */}
      {!props.compact && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden z-[5]">
          {(() => {
            const tkphMap = new Map<string, 'Safe' | 'Watch' | 'Over-Limit'>();
            computeTruckTkphAnalysis({
              fleet: props.fleet,
              routes: props.routes,
              ambientTempC: props.ambientTempC ?? 41,
              rollingResistancePct: props.rollingResistancePct ?? 3.0,
              ahsMode: Boolean(props.ahsMode),
              weatherMode: props.weatherMode ?? 'clear',
              tkphGovernorEnabled: Boolean(props.tkphGovernorEnabled),
            }).trucks.forEach((t) => tkphMap.set(t.unitId, t.riskLevel));

            return props.fleet.map((u) => {
              const isDetoured = Boolean(props.detourUnits?.[u.id]);
              const tkphRisk = u.type === 'truck' ? tkphMap.get(u.id) : 'Safe';
              const isHot = tkphRisk === 'Over-Limit';
              const onTrolley = Boolean(props.layers.trolleyRamp && u.type === 'truck' && u.routeId === 'RT-01');
              return (
                <button
                  key={u.id}
                  type="button"
                  ref={(el) => {
                    if (el) labelElsRef.current.set(u.id, el);
                    else labelElsRef.current.delete(u.id);
                  }}
                  onClick={() => {
                    props.onSelectEquipment(u.id);
                    props.onSelectZone(null);
                    props.onSelectSegment?.(null);
                    props.onSelectBlock?.(null);
                  }}
                  style={{ display: 'none' }}
                  className={`pointer-events-auto absolute top-0 left-0 items-center gap-1 px-1.5 py-0.5 rounded-[4px] bg-[#11161C]/88 border text-[10px] font-mono text-[#EDF2F7] hover:border-[#3B82F6] hover:bg-[#1E293B] cursor-pointer whitespace-nowrap data-[selected=true]:bg-[#2563EB] data-[selected=true]:border-[#60A5FA] data-[selected=true]:text-white data-[state=queued]:border-[#F59E0B] ${
                    isHot ? 'border-[#EF4444]' : 'border-[#303B47]'
                  }`}
                >
                  {props.ahsMode && u.type === 'truck' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA]" aria-hidden="true" />
                  )}
                  <span>{u.id}</span>
                  {u.type === 'excavator' && <span className="text-[#93C5FD] text-[9px]">SHV</span>}
                  {onTrolley && <span className="text-[#38BDF8] text-[9px]">TA</span>}
                  {isHot && <span className="text-[#F87171] text-[9px] font-semibold">TKPH</span>}
                  {isDetoured && <span className="text-[#FBBF24] text-[9px]">BAY</span>}
                </button>
              );
            });
          })()}
        </div>
      )}
    </div>
  );
}
