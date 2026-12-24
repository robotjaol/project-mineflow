import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { stepTruckSpacing, type RouteTruckState } from '../../simulation/dispatch';
import { getPitTerrainHeight } from '../../simulation/engine';
import {
  HAZARD_PRESETS,
  WEATHER_EFFECTS,
  computeSegmentSpeedMultiplier,
} from '../../simulation/operations';
import type {
  CameraMode,
  EquipmentUnit,
  GraphicsQuality,
  HaulRoute,
  HaulSegmentInfo,
  LightingMode,
  OperationalZone,
  SegmentHazard,
  SpatialLayerState,
  WeatherMode,
} from '../../types/mine';
import {
  createContactShadowTexture,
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
  createTerrainTextures,
} from './mineGeometry';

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
    bg: 0x4c6b8c,
    fogDensity: 0.0024,
    hemiSky: 0xf0f7ff,
    hemiGround: 0x6b5c49,
    hemiInt: 1.45,
    sunColor: 0xfff8eb,
    sunInt: 2.85,
    sunPos: [110, 145, 72],
    rimColor: 0x93c5fd,
    rimInt: 0.65,
    exposure: 1.24,
    envInt: 0.95,
    coneOpacity: 0,
    lampEmissive: 0.25,
  },
  dusk: {
    bg: 0x16202e,
    fogDensity: 0.0038,
    hemiSky: 0x8bb0e0,
    hemiGround: 0x33241a,
    hemiInt: 0.62,
    sunColor: 0xffb978,
    sunInt: 1.65,
    sunPos: [96, 42, 74],
    rimColor: 0x4f8ee6,
    rimInt: 0.72,
    exposure: 1.0,
    envInt: 0.34,
    coneOpacity: 0.1,
    lampEmissive: 1.75,
  },
  night: {
    bg: 0x050910,
    fogDensity: 0.0052,
    hemiSky: 0x26416b,
    hemiGround: 0x0b0e12,
    hemiInt: 0.24,
    sunColor: 0x7ba4e0,
    sunInt: 0.42,
    sunPos: [-65, 95, -55],
    rimColor: 0x2563eb,
    rimInt: 0.32,
    exposure: 0.82,
    envInt: 0.08,
    coneOpacity: 0.24,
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
  layers: SpatialLayerState;
  graphicsQuality: GraphicsQuality;
  showLabels3D?: boolean;
  heldUnitIds?: string[];
  selectedEquipmentId: string | null;
  selectedZoneId: string | null;
  onSelectEquipment: (id: string | null) => void;
  onSelectZone: (id: string | null) => void;
  onSelectSegment?: (seg: HaulSegmentInfo | null) => void;
  onSimTick?: (deltaMinutes: number) => void;
  compact?: boolean;
  onReady?: () => void;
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
  const layerGroupsRef = useRef<Record<keyof SpatialLayerState, THREE.Group> | null>(null);

  useEffect(() => {
    if (lastCameraModeRef.current !== props.cameraMode) {
      lastCameraModeRef.current = props.cameraMode;
      const preset = CAMERA_PRESETS[props.cameraMode];
      camGoalRef.current.pos.set(...preset.pos);
      camGoalRef.current.target.set(...preset.target);
      camGoalRef.current.active = true;
    }
  }, [props.cameraMode]);

  useEffect(() => {
    const groups = layerGroupsRef.current;
    if (!groups) return;
    (Object.keys(props.layers) as (keyof SpatialLayerState)[]).forEach((k) => {
      if (groups[k]) groups[k].visible = props.layers[k];
    });
  }, [props.layers]);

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
    const scene = new THREE.Scene();
    const bgColor = new THREE.Color(initLight.bg);
    scene.background = bgColor;
    const fog = new THREE.FogExp2(initLight.bg, initLight.fogDensity);
    scene.fog = fog;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = initLight.envInt;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 680);
    const initPreset = propsRef.current.compact
      ? { pos: [96, 72, 102] as [number, number, number], target: [2, -5, 0] as [number, number, number] }
      : CAMERA_PRESETS[propsRef.current.cameraMode];
    camera.position.set(...initPreset.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initPreset.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minDistance = 10;
    controls.maxDistance = 265;
    controls.update();

    const onControlStart = () => { camGoalRef.current.active = false; };
    controls.addEventListener('start', onControlStart);

    // Dynamic Day / Dusk / Night lighting rig
    const hemi = new THREE.HemisphereLight(initLight.hemiSky, initLight.hemiGround, initLight.hemiInt);
    scene.add(hemi);

    const sunKey = new THREE.DirectionalLight(initLight.sunColor, initLight.sunInt);
    sunKey.position.set(...initLight.sunPos);
    sunKey.castShadow = !isSoftwareGl;
    sunKey.shadow.mapSize.width = 1024;
    sunKey.shadow.mapSize.height = 1024;
    sunKey.shadow.camera.near = 20;
    sunKey.shadow.camera.far = 320;
    const d = 112;
    sunKey.shadow.camera.left = -d;
    sunKey.shadow.camera.right = d;
    sunKey.shadow.camera.top = d;
    sunKey.shadow.camera.bottom = -d;
    sunKey.shadow.bias = -0.0005;
    sunKey.shadow.normalBias = 0.03;
    scene.add(sunKey);

    const rimLight = new THREE.DirectionalLight(initLight.rimColor, initLight.rimInt);
    rimLight.position.set(-100, 52, -85);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const { bumpMap, roughnessMap, dustTex, hazardTex } = createTerrainTextures(maxAniso);
    const shadowTex = createContactShadowTexture();
    const mats = createSharedMaterials(shadowTex, hazardTex);
    mats.headlightCone.opacity = initLight.coneOpacity;
    mats.headlightCone.visible = initLight.coneOpacity > 0.01;

    // 1. Terraced open-pit terrain mesh with geological strata vertex colors
    const terrainSize = 315;
    const segs = 136;
    const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);

    const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(posAttr.count * 3);
    const cTemp = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const vy = getPitTerrainHeight(vx, vz, propsRef.current.benchCount);
      posAttr.setY(i, vy);

      const rNorm = Math.hypot(vx * 0.9, vz * 1.12);
      if (vy < -15.8) {
        cTemp.setHex(0x28313a); // deep shale floor
      } else if (vy < -7) {
        const stripe = Math.sin(vy * 2.1) * 0.04;
        cTemp.setHex(0x52483e).offsetHSL(0, 0, stripe); // coal/ore benches
      } else if (vy < 4) {
        const stripe = Math.sin(vy * 1.7) * 0.045;
        cTemp.setHex(0x6c5a46).offsetHSL(0, 0, stripe); // mid sandstone/overburden
      } else if (rNorm < 74) {
        cTemp.setHex(0x5a4e3f); // upper terrace
      } else {
        const fade = Math.min(1, (rNorm - 74) / 68);
        cTemp.setHex(0x3a413a).lerp(new THREE.Color(0x1a2026), fade * 0.72);
      }
      colors[i * 3] = cTemp.r;
      colors[i * 3 + 1] = cTemp.g;
      colors[i * 3 + 2] = cTemp.b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.04,
      bumpMap,
      bumpScale: 0.42,
      roughnessMap,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    scene.add(terrainMesh);

    const datumGrid = new THREE.GridHelper(320, 32, 0x263240, 0x1a232d);
    datumGrid.position.y = -18.2;
    (datumGrid.material as THREE.Material).transparent = true;
    (datumGrid.material as THREE.Material).opacity = 0.24;
    scene.add(datumGrid);

    // 2. Pit floor dewatering sump pond
    const sumpMat = new THREE.MeshPhysicalMaterial({
      color: 0x1d4e68,
      roughness: 0.14,
      metalness: 0.15,
      transparent: true,
      opacity: 0.88,
      clearcoat: 0.9,
    });
    const sumpMesh = new THREE.Mesh(new THREE.CircleGeometry(10.8, 30), sumpMat);
    sumpMesh.rotation.x = -Math.PI / 2;
    sumpMesh.position.set(3, -17.65, -2);
    scene.add(sumpMesh);

    // 3. Instanced perimeter rocks & bench boulders
    const rockGeo = new THREE.DodecahedronGeometry(1.1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x5c5347, roughness: 0.94, metalness: 0.03 });
    const rockCount = 92;
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    const dummy = new THREE.Object3D();
    let rSeed = 9001;
    const rRand = () => {
      rSeed = (rSeed * 16807) % 2147483647;
      return (rSeed - 1) / 2147483646;
    };
    const tint = new THREE.Color();
    for (let i = 0; i < rockCount; i++) {
      const ang = (i / rockCount) * Math.PI * 2 + rRand() * 0.25;
      const dist = 50 + rRand() * 62;
      const rx = Math.cos(ang) * dist;
      const rz = Math.sin(ang) * dist;
      const ry = getPitTerrainHeight(rx, rz, propsRef.current.benchCount);
      const s = 0.65 + rRand() * 1.45;
      dummy.position.set(rx, ry + s * 0.35, rz);
      dummy.rotation.set(rRand() * Math.PI, rRand() * Math.PI, 0);
      dummy.scale.set(s * (0.9 + rRand() * 0.3), s * 0.62, s * (0.85 + rRand() * 0.35));
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.08, 0.14, 0.26 + rRand() * 0.18);
      rocks.setColorAt(i, tint);
    }
    rocks.instanceMatrix.needsUpdate = true;
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    scene.add(rocks);

    // 4. Industrial facilities + animated conveyor ore lumps + light masts + radar dish
    const infra = createMineInfrastructure(mats, propsRef.current.benchCount);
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

      // Terrain-hugging compacted haul road ribbon mesh (flat cross-section following bench slopes)
      const roadSegs = 128;
      const halfW = 2.6;
      const positions = new Float32Array((roadSegs + 1) * 2 * 3);
      const indices: number[] = [];
      const pCur = new THREE.Vector3();
      const pNext = new THREE.Vector3();
      const side = new THREE.Vector3();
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
        if (i < roadSegs) {
          const v = i * 2;
          indices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
        }
      }
      const roadGeo = new THREE.BufferGeometry();
      roadGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      roadGeo.setIndex(indices);
      roadGeo.computeVertexNormals();
      const roadMat = mats.haulRoad.clone();
      roadMat.side = THREE.DoubleSide;
      roadMats.push(roadMat);
      const roadMesh = new THREE.Mesh(roadGeo, roadMat);
      roadMesh.receiveShadow = true;
      scene.add(roadMesh);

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
    };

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
      layerGroups[k].visible = propsRef.current.layers[k];
      scene.add(layerGroups[k]);
    });
    layerGroupsRef.current = layerGroups;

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

      group.position.set(unit.position[0], unit.position[1], unit.position[2]);
      group.rotation.y = unit.headingRad;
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
            return;
          }
          obj = obj.parent;
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const nw = Math.max(200, container.clientWidth);
      const nh = Math.max(180, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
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

      // Apply Day / Dusk / Night lighting transitions cleanly
      if (cur.lightingMode !== lastLightingMode) {
        lastLightingMode = cur.lightingMode;
        const lp = LIGHTING_PRESETS[cur.lightingMode];
        bgColor.setHex(lp.bg);
        fog.color.setHex(lp.bg);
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
        mats.headlight.emissiveIntensity = lp.lampEmissive;
      }

      // Dynamic Weather (fog, road wetness sheen, rain streaks, dust suppression)
      const wMode: WeatherMode = cur.weatherMode ?? 'clear';
      const wEff = WEATHER_EFFECTS[wMode];
      const baseFog = LIGHTING_PRESETS[cur.lightingMode].fogDensity;
      fog.density = THREE.MathUtils.damp(fog.density, baseFog * wEff.fogMultiplier, 3.0, Math.max(dt, 0.016));
      dustMat.opacity = 0.38 * wEff.dustMultiplier;
      for (let m = 0; m < roadMats.length; m++) {
        const rm = roadMats[m];
        const targetRough = THREE.MathUtils.lerp(0.95, 0.24, wEff.roadWetness);
        const targetMetal = THREE.MathUtils.lerp(0.03, 0.38, wEff.roadWetness);
        rm.roughness = targetRough;
        rm.metalness = targetMetal;
        rm.color.setHex(wEff.roadWetness > 0.5 ? 0x26282b : wEff.roadWetness > 0.15 ? 0x3b3630 : 0x4a4239);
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

      // Animate conveyor ore lumps & dispatch tower radar
      infra.radarDish.rotation.y += dt * 1.4;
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

      // True truck-to-shovel queue spacing physics per route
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
        const activeEntries = entries.filter((e) => !heldSet.has(e.unit.id));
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
            speedFactor: e.speedFactor * multiplier,
            pausedState: e.pausedState,
          };
        });
        const nextStates = stepTruckSpacing(stateInput, simDt, 0.0155, 0.078);
        const byId = new Map(nextStates.map((s) => [s.id, s]));
        entries.forEach((e) => {
          if (heldSet.has(e.unit.id)) {
            e.pausedState = 'queued';
          } else {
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

      // Update vehicle transforms, articulated hydraulics, brake lights, beacons & dust
      const cw = renderer.domElement.clientWidth;
      const ch = renderer.domElement.clientHeight;
      const showLabels = !cur.compact && cur.showLabels3D !== false;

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
            curve.getPointAt(entry.progress, _v1);
            curve.getPointAt((entry.progress + 0.014) % 1, _v2);
            const groundY = getPitTerrainHeight(_v1.x, _v1.z, cur.benchCount);
            entry.group.position.set(_v1.x, Math.max(groundY, _v1.y - 0.14), _v1.z);
            entry.group.rotation.y = Math.atan2(_v2.x - _v1.x, _v2.z - _v1.z);

            const bedPivot = entry.group.userData.bedPivot as THREE.Group | undefined;
            const payload = entry.group.userData.payloadMesh as THREE.Mesh | undefined;
            const hoists = entry.group.userData.hoists as THREE.Mesh[] | undefined;
            const brakeLights = entry.group.userData.brakeLights as THREE.Mesh[] | undefined;

            const isDumping = entry.pausedState === 'dumping' || (entry.progress >= 0.5 && entry.progress < 0.56);
            const isLoading = entry.pausedState === 'loading' || (entry.progress >= 0.0 && entry.progress < 0.045);
            const isStopped = entry.pausedState === 'queued' || isDumping || isLoading;

            if (bedPivot) {
              const targetTilt = isDumping ? -0.62 : 0;
              bedPivot.rotation.x = THREE.MathUtils.damp(bedPivot.rotation.x, targetTilt, 4.2, Math.max(dt, 0.016));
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
          const patrol = elapsedTotal * 0.22 + i * 1.2;
          const nx = entry.unit.position[0] + Math.sin(patrol) * 4.2;
          const nz = entry.unit.position[2] + Math.cos(patrol) * 2.8;
          entry.group.position.set(nx, getPitTerrainHeight(nx, nz, cur.benchCount), nz);
          entry.group.rotation.y = Math.atan2(Math.cos(patrol) * 4.2, -Math.sin(patrol) * 2.8);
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

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    renderer.render(scene, camera);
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
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      envTex.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
      dustTex.dispose();
      hazardTex.dispose();
      shadowTex.dispose();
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
        data-equipment-count={props.fleet.length}
        className="w-full h-full"
      />
      {/* 3D Floating Unit ID Overlay (direct DOM transform updates, zero 60Hz React renders) */}
      {!props.compact && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden z-[5]">
          {props.fleet.map((u) => (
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
              }}
              style={{ display: 'none' }}
              className="pointer-events-auto absolute top-0 left-0 items-center gap-1 px-1.5 py-0.5 rounded-[4px] bg-[#11161C]/88 border border-[#303B47] text-[10px] font-mono text-[#EDF2F7] hover:border-[#3B82F6] hover:bg-[#1E293B] cursor-pointer whitespace-nowrap data-[selected=true]:bg-[#2563EB] data-[selected=true]:border-[#60A5FA] data-[selected=true]:text-white data-[state=queued]:border-[#F59E0B]"
            >
              <span>{u.id}</span>
              {u.type === 'excavator' && <span className="text-[#93C5FD] text-[9px]">SHV</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
