import * as THREE from 'three';
import { getPitTerrainHeight } from '../../simulation/engine';
import type { EquipmentUnit, MaterialType } from '../../types/mine';
import {
  addHandrailRun,
  addHydraulicHose,
  addSteelColumn,
  createBeveledPlateGeometry,
  createDetailedCrawlerTrack,
  createDetailedMiningWheel,
  createSiteStorytellingProps,
  createUnitDecalTexture,
} from './aaaAssets';
import { createVolumetricShaftMaterial, type PbrTextureSuite } from './proceduralPbr';

// Procedural geological bump/roughness canvas texture for open-pit terrain
export function createTerrainTextures(maxAnisotropy: number): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dustTex: THREE.CanvasTexture;
  hazardTex: THREE.CanvasTexture;
} {
  const size = 256;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Horizontal sedimentary rock strata lines + fracture seams
  for (let y = 0; y < size; y++) {
    const band = Math.sin(y * 0.16) * 24 + Math.cos(y * 0.055) * 12 + Math.sin(y * 0.48) * 6;
    const tone = Math.max(0, Math.min(255, Math.round(128 + band)));
    bCtx.fillStyle = `rgb(${tone},${tone},${tone})`;
    bCtx.fillRect(0, y, size, 1);
  }
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 8500; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const v = Math.round(80 + rand() * 90);
    bCtx.fillStyle = `rgba(${v},${v},${v},0.45)`;
    bCtx.fillRect(x, y, 2 + Math.floor(rand() * 3), 1);
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(8, 8);
  bumpMap.anisotropy = maxAnisotropy;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, size, size);
  for (let i = 0; i < 5000; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const v = Math.round(175 + rand() * 75);
    rCtx.fillStyle = `rgb(${v},${v},${v})`;
    rCtx.fillRect(x, y, 3, 2);
  }
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(8, 8);
  roughnessMap.anisotropy = maxAnisotropy;

  // Radial soft dust plume alpha texture
  const dustCanvas = document.createElement('canvas');
  dustCanvas.width = 64;
  dustCanvas.height = 64;
  const dCtx = dustCanvas.getContext('2d')!;
  const dGrad = dCtx.createRadialGradient(32, 32, 3, 32, 32, 31);
  dGrad.addColorStop(0, 'rgba(202, 178, 144, 0.72)');
  dGrad.addColorStop(0.45, 'rgba(176, 152, 120, 0.36)');
  dGrad.addColorStop(1, 'rgba(140, 120, 96, 0)');
  dCtx.fillStyle = dGrad;
  dCtx.fillRect(0, 0, 64, 64);
  const dustTex = new THREE.CanvasTexture(dustCanvas);
  dustTex.colorSpace = THREE.SRGBColorSpace;

  // Industrial chevron hazard stripe texture for crusher walls & safety bumpers
  const hCanvas = document.createElement('canvas');
  hCanvas.width = 128;
  hCanvas.height = 32;
  const hCtx = hCanvas.getContext('2d')!;
  hCtx.fillStyle = '#eab308';
  hCtx.fillRect(0, 0, 128, 32);
  hCtx.fillStyle = '#181c20';
  for (let x = -32; x < 160; x += 24) {
    hCtx.beginPath();
    hCtx.moveTo(x, 0);
    hCtx.lineTo(x + 12, 0);
    hCtx.lineTo(x + 2, 32);
    hCtx.lineTo(x - 10, 32);
    hCtx.closePath();
    hCtx.fill();
  }
  const hazardTex = new THREE.CanvasTexture(hCanvas);
  hazardTex.colorSpace = THREE.SRGBColorSpace;
  hazardTex.wrapS = hazardTex.wrapT = THREE.RepeatWrapping;

  return { bumpMap, roughnessMap, dustTex, hazardTex };
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.72)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.36)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface SharedEquipmentMaterials {
  catYellow: THREE.MeshPhysicalMaterial;
  catYellowDark: THREE.MeshPhysicalMaterial;
  catYellowDusty: THREE.MeshStandardMaterial;
  steelDark: THREE.MeshStandardMaterial;
  steelMid: THREE.MeshStandardMaterial;
  steelRust: THREE.MeshStandardMaterial;
  chrome: THREE.MeshPhysicalMaterial;
  rubber: THREE.MeshStandardMaterial;
  cabGlass: THREE.MeshPhysicalMaterial;
  interiorGlass: THREE.MeshStandardMaterial;
  headlight: THREE.MeshStandardMaterial;
  headlightCone: THREE.MeshBasicMaterial;
  floodlightCone: THREE.ShaderMaterial;
  taillight: THREE.MeshStandardMaterial;
  brakeLight: THREE.MeshStandardMaterial;
  beaconAmber: THREE.MeshStandardMaterial;
  beaconBlue: THREE.MeshStandardMaterial;
  beaconRed: THREE.MeshStandardMaterial;
  hazardStripe: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  haulRoad: THREE.MeshStandardMaterial;
  bermDirt: THREE.MeshStandardMaterial;
  roofMetal: THREE.MeshStandardMaterial;
  tankWhite: THREE.MeshPhysicalMaterial;
  oreHigh: THREE.MeshStandardMaterial;
  oreLow: THREE.MeshStandardMaterial;
  overburden: THREE.MeshStandardMaterial;
  topsoil: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  selectionRing: THREE.MeshBasicMaterial;
}

export function createSharedMaterials(pbr: PbrTextureSuite): SharedEquipmentMaterials {
  return {
    catYellow: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: pbr.paintYellow.map,
      normalMap: pbr.paintYellow.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: pbr.paintYellow.roughnessMap,
      roughness: 0.72,
      metalness: 0.28,
      clearcoat: 0.42,
      clearcoatRoughness: 0.28,
      envMapIntensity: 1.05,
    }),
    catYellowDark: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: pbr.paintDarkYellow.map,
      normalMap: pbr.paintDarkYellow.normalMap,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughnessMap: pbr.paintDarkYellow.roughnessMap,
      roughness: 0.82,
      metalness: 0.24,
      clearcoat: 0.25,
      clearcoatRoughness: 0.4,
    }),
    catYellowDusty: new THREE.MeshStandardMaterial({
      color: 0xccb072,
      map: pbr.paintYellow.map,
      normalMap: pbr.paintYellow.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: pbr.paintYellow.roughnessMap,
      roughness: 0.92,
      metalness: 0.14,
    }),
    steelDark: new THREE.MeshStandardMaterial({
      color: 0x5c6875,
      map: pbr.weatheredSteel.map,
      normalMap: pbr.weatheredSteel.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: pbr.weatheredSteel.roughnessMap,
      roughness: 0.85,
      metalness: 0.72,
      envMapIntensity: 1.1,
    }),
    steelMid: new THREE.MeshStandardMaterial({
      color: 0xaab6c2,
      map: pbr.weatheredSteel.map,
      normalMap: pbr.weatheredSteel.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: pbr.weatheredSteel.roughnessMap,
      roughness: 0.72,
      metalness: 0.78,
      envMapIntensity: 1.15,
    }),
    steelRust: new THREE.MeshStandardMaterial({
      color: 0x8a6450,
      map: pbr.weatheredSteel.map,
      normalMap: pbr.weatheredSteel.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: pbr.weatheredSteel.roughnessMap,
      roughness: 0.98,
      metalness: 0.34,
    }),
    chrome: new THREE.MeshPhysicalMaterial({
      color: 0xe6edf5,
      roughness: 0.12,
      metalness: 0.96,
      clearcoat: 0.6,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.35,
    }),
    rubber: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbr.rubberTread.map,
      normalMap: pbr.rubberTread.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: pbr.rubberTread.roughnessMap,
      roughness: 0.98,
      metalness: 0.04,
    }),
    cabGlass: new THREE.MeshPhysicalMaterial({
      color: 0x162b3f,
      roughness: 0.06,
      metalness: 0.18,
      reflectivity: 1.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.65,
    }),
    interiorGlass: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbr.interiorWindow.map,
      emissive: 0xffffff,
      emissiveMap: pbr.interiorWindow.emissiveMap,
      emissiveIntensity: 0.45,
      roughness: 0.1,
      metalness: 0.72,
      envMapIntensity: 1.45,
    }),
    headlight: new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfef08a, emissiveIntensity: 2.0, roughness: 0.15 }),
    headlightCone: new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    floodlightCone: createVolumetricShaftMaterial(),
    taillight: new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0x991b1b, emissiveIntensity: 0.65, roughness: 0.35 }),
    brakeLight: new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xef4444, emissiveIntensity: 2.6, roughness: 0.2 }),
    beaconAmber: new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 2.2, roughness: 0.2 }),
    beaconBlue: new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x2563eb, emissiveIntensity: 2.0, roughness: 0.2 }),
    beaconRed: new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 2.2, roughness: 0.2 }),
    hazardStripe: new THREE.MeshStandardMaterial({ map: pbr.hazardTex, roughness: 0.58, metalness: 0.18 }),
    concrete: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbr.concrete.map,
      normalMap: pbr.concrete.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: pbr.concrete.roughnessMap,
      roughness: 0.96,
      metalness: 0.04,
    }),
    haulRoad: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbr.haulRoad.map,
      normalMap: pbr.haulRoad.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: pbr.haulRoad.roughnessMap,
      roughness: 0.98,
      metalness: 0.03,
    }),
    bermDirt: new THREE.MeshStandardMaterial({ color: 0x625444, roughness: 0.96, metalness: 0.02 }),
    roofMetal: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbr.corrugatedRoof.map,
      normalMap: pbr.corrugatedRoof.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: pbr.corrugatedRoof.roughnessMap,
      roughness: 0.82,
      metalness: 0.58,
    }),
    tankWhite: new THREE.MeshPhysicalMaterial({
      color: 0xc2ccd6,
      normalMap: pbr.weatheredSteel.normalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughness: 0.36,
      metalness: 0.42,
      clearcoat: 0.35,
      clearcoatRoughness: 0.32,
    }),
    oreHigh: new THREE.MeshStandardMaterial({
      color: 0x5c5347,
      normalMap: pbr.terrain.normalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.94,
      metalness: 0.08,
    }),
    oreLow: new THREE.MeshStandardMaterial({
      color: 0x766c5c,
      normalMap: pbr.terrain.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.95,
      metalness: 0.04,
    }),
    overburden: new THREE.MeshStandardMaterial({
      color: 0x877258,
      normalMap: pbr.terrain.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.96,
      metalness: 0.02,
    }),
    topsoil: new THREE.MeshStandardMaterial({
      color: 0x5f503c,
      normalMap: pbr.terrain.normalMap,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.96,
      metalness: 0.02,
    }),
    contactShadow: new THREE.MeshBasicMaterial({ map: pbr.shadowTex, transparent: true, opacity: 0.68, depthWrite: false }),
    selectionRing: new THREE.MeshBasicMaterial({ color: 0x3b82f6, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false }),
  };
}

function getPayloadMat(mats: SharedEquipmentMaterials, matType: MaterialType) {
  switch (matType) {
    case 'high_grade_ore':
      return mats.oreHigh;
    case 'low_grade_ore':
      return mats.oreLow;
    case 'topsoil':
      return mats.topsoil;
    default:
      return mats.overburden;
  }
}

// AAA Engineering-Grade Heavy Haul Truck (CAT 793F / Komatsu 930E class, faces +Z)
export function createHaulTruckMesh(
  unit: EquipmentUnit,
  mats: SharedEquipmentMaterials,
): THREE.Group {
  const group = new THREE.Group();
  group.name = unit.id;
  group.userData = { entityType: 'equipment', entityId: unit.id };

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(3.65, 24), mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  group.add(shadow);

  const ring = new THREE.Mesh(new THREE.RingGeometry(3.45, 3.92, 36), mats.selectionRing);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.09;
  ring.visible = false;
  group.add(ring);

  // Wheels & front steering knuckle assemblies (wired to live physics in MineScene3D!)
  const wheels: THREE.Group[] = [];
  const steerPivots: THREE.Group[] = [];

  // Front steerable wheels
  [-1.48, 1.48].forEach((fx) => {
    const steer = new THREE.Group();
    steer.position.set(fx, 0.96, 1.92);
    const { mount, spinGroup } = createDetailedMiningWheel(0.96, 0.72, mats, false);
    steer.add(mount);
    group.add(steer);
    steerPivots.push(steer);
    wheels.push(spinGroup);
  });

  // Rear dual-wheel drive axles (4 heavy OTR tires)
  const rearCoords: [number, boolean][] = [
    [-1.72, true],
    [-1.08, false],
    [1.08, false],
    [1.72, true],
  ];
  rearCoords.forEach(([rx, isOuter]) => {
    const { mount, spinGroup } = createDetailedMiningWheel(0.96, 0.64, mats, isOuter);
    mount.position.set(rx, 0.96, -1.36);
    group.add(mount);
    wheels.push(spinGroup);
  });

  // Rear differential housing, axle tube & rock-ejector bars between dual tires
  const rearAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 3.2, 12), mats.steelDark);
  rearAxle.rotation.z = Math.PI / 2;
  rearAxle.position.set(0, 0.96, -1.36);
  group.add(rearAxle);
  const diffPumpkin = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 10), mats.steelDark);
  diffPumpkin.position.set(0, 0.96, -1.36);
  group.add(diffPumpkin);
  [-1.4, 1.4].forEach((mx) => {
    const ejector = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.14), mats.steelMid);
    ejector.position.set(mx, 0.9, -2.05);
    group.add(ejector);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.62, 0.08), mats.rubber);
    flap.position.set(mx, 0.72, -2.26);
    group.add(flap);
  });

  // Front nitrogen/oil suspension struts (connecting axle to sprung chassis)
  [-1.02, 1.02].forEach((sx) => {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.72, 10), mats.steelDark);
    barrel.position.set(sx, 1.32, 1.92);
    group.add(barrel);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.56, 8), mats.chrome);
    rod.position.set(sx, 1.02, 1.92);
    group.add(rod);
  });

  // Sprung chassis assembly (receives live suspension pitch/roll/squat!)
  const chassisPivot = new THREE.Group();
  group.add(chassisPivot);

  // Heavy box-section ladder frame rails + structural cross-members
  [-0.78, 0.78].forEach((fx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.64, 5.45), mats.steelDark);
    rail.position.set(fx, 1.24, 0.25);
    rail.castShadow = true;
    chassisPivot.add(rail);
  });
  [-1.9, -0.5, 0.85, 2.15].forEach((cz) => {
    const xm = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.42, 0.28), mats.steelDark);
    xm.position.set(0, 1.2, cz);
    chassisPivot.add(xm);
  });

  // Side-mounted cylindrical fuel tank (right) & hydraulic oil reservoir (left) with steel straps
  const fuelTank = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.72, 14), mats.steelMid);
  fuelTank.rotation.x = Math.PI / 2;
  fuelTank.position.set(1.38, 1.18, 0.36);
  fuelTank.castShadow = true;
  chassisPivot.add(fuelTank);
  [-0.45, 0.45].forEach((so) => {
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.08, 14), mats.steelDark);
    strap.rotation.x = Math.PI / 2;
    strap.position.set(1.38, 1.18, 0.36 + so);
    chassisPivot.add(strap);
  });
  const hydTank = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 1.38), mats.steelDark);
  hydTank.position.set(-1.32, 1.18, 0.36);
  chassisPivot.add(hydTank);
  const batteryBox = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.48, 0.62), mats.steelMid);
  batteryBox.position.set(1.22, 1.72, 1.48);
  chassisPivot.add(batteryBox);

  // Heavy beveled front bumper with hazard chevron strip, tow hooks & fog lamps
  const bumper = new THREE.Mesh(createBeveledPlateGeometry(3.54, 0.64, 0.56, 0.06), mats.steelDark);
  bumper.position.set(0, 1.12, 2.9);
  bumper.castShadow = true;
  chassisPivot.add(bumper);
  const bumperStrip = new THREE.Mesh(new THREE.BoxGeometry(3.48, 0.18, 0.06), mats.hazardStripe);
  bumperStrip.position.set(0, 0.96, 3.18);
  chassisPivot.add(bumperStrip);
  [-0.62, 0.62].forEach((tx) => {
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.26), mats.catYellow);
    hook.position.set(tx, 1.0, 3.22);
    chassisPivot.add(hook);
  });

  // Beveled engine hood compartment, recessed radiator louver grille & air-cleaner canisters
  const hood = new THREE.Mesh(createBeveledPlateGeometry(2.42, 1.24, 2.02, 0.09), mats.catYellow);
  hood.position.set(0, 1.96, 1.88);
  hood.castShadow = true;
  chassisPivot.add(hood);

  const grilleFrame = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.96, 0.18), mats.steelDark);
  grilleFrame.position.set(0, 1.96, 2.86);
  chassisPivot.add(grilleFrame);
  for (let i = 0; i < 6; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.06, 0.07), mats.steelMid);
    slat.position.set(0, 1.58 + i * 0.15, 2.96);
    chassisPivot.add(slat);
  }
  // Dual engine air intake filter canisters on right fender
  [-0.82, -0.32].forEach((ox) => {
    const ac = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.42, 10), mats.steelDark);
    ac.position.set(0.95 + ox * 0.2, 2.7, 1.48 + ox * 0.4);
    chassisPivot.add(ac);
  });

  // Front service catwalk deck + tubular safety handrails + angled boarding ladder with rungs
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.56, 0.12, 0.88), mats.steelMid);
  deck.position.set(0, 2.52, 2.68);
  chassisPivot.add(deck);
  addHandrailRun(chassisPivot, [-1.72, 2.58, 3.08], [1.72, 2.58, 3.08], 0.56, 5, mats.catYellow, 0.032);
  addHandrailRun(chassisPivot, [-1.72, 2.58, 2.28], [-1.72, 2.58, 3.08], 0.56, 2, mats.catYellow, 0.032);
  addHandrailRun(chassisPivot, [1.72, 2.58, 2.28], [1.72, 2.58, 3.08], 0.56, 2, mats.catYellow, 0.032);

  // Diagonal boarding ladder across grille with individual steel rungs
  const ladGrp = new THREE.Group();
  ladGrp.position.set(1.18, 1.78, 3.02);
  ladGrp.rotation.z = -0.38;
  [-0.2, 0.2].forEach((lx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.68, 0.08), mats.steelMid);
    rail.position.x = lx;
    ladGrp.add(rail);
  });
  for (let r = -3; r <= 3; r++) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.06), mats.catYellow);
    rung.position.y = r * 0.22;
    ladGrp.add(rung);
  }
  chassisPivot.add(ladGrp);

  // Headlights + soft forward volumetric headlight cones (+Z)
  const headGeo = new THREE.BoxGeometry(0.36, 0.18, 0.08);
  const coneGeo = new THREE.ConeGeometry(1.45, 9.6, 14, 1, true);
  coneGeo.rotateX(-Math.PI / 2);
  coneGeo.translate(0, 0, 4.8);
  const headlightCones: THREE.Mesh[] = [];
  const brakeLights: THREE.Mesh[] = [];

  [-1.24, 1.24].forEach((hx) => {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.26, 0.1), mats.steelDark);
    bezel.position.set(hx, 1.24, 3.16);
    chassisPivot.add(bezel);
    const hl = new THREE.Mesh(headGeo, mats.headlight);
    hl.position.set(hx, 1.24, 3.2);
    chassisPivot.add(hl);

    const cone = new THREE.Mesh(coneGeo, mats.headlightCone);
    cone.position.set(hx, 1.2, 3.24);
    cone.rotation.x = 0.09;
    chassisPivot.add(cone);
    headlightCones.push(cone);

    const tl = new THREE.Mesh(headGeo, mats.taillight.clone());
    tl.position.set(hx, 1.18, -2.44);
    chassisPivot.add(tl);
    brakeLights.push(tl);
  });

  // Offset ROPS operator cab with interior dashboard, operator seat, wipers, mirrors & beacon
  const cab = new THREE.Mesh(createBeveledPlateGeometry(1.28, 1.18, 1.44, 0.07), mats.catYellow);
  cab.position.set(-0.72, 3.08, 1.84);
  cab.castShadow = true;
  chassisPivot.add(cab);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.64, 1.48), mats.cabGlass);
  windshield.position.set(-0.72, 3.16, 1.85);
  chassisPivot.add(windshield);
  // Subtle interior seat silhouette behind glass
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.42), mats.steelDark);
  seat.position.set(-0.72, 2.95, 1.75);
  chassisPivot.add(seat);
  // Windshield wiper blade
  const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.44, 0.04), mats.steelDark);
  wiper.position.set(-0.78, 3.14, 2.6);
  wiper.rotation.z = 0.25;
  chassisPivot.add(wiper);

  // Side mirror brackets + mirrors
  [-1.5, 1.5].forEach((mx) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.04), mats.steelDark);
    arm.position.set(mx * 0.92, 2.96, 2.66);
    chassisPivot.add(arm);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.46, 0.08), mats.steelDark);
    mirror.position.set(mx, 2.96, 2.66);
    chassisPivot.add(mirror);
  });

  // Roof amber safety beacon + twin telemetry whip antennas
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.24, 10), mats.beaconAmber);
  beacon.position.set(-0.72, 3.78, 1.84);
  chassisPivot.add(beacon);

  const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 1.9, 6), mats.chrome);
  whip.position.set(1.56, 3.5, 2.5);
  chassisPivot.add(whip);

  // Twin vertical exhaust stacks with curved angled rain tips
  [-1.04, 1.04].forEach((sx) => {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 1.48, 8), mats.steelMid);
    st.position.set(sx, 2.96, 0.92);
    chassisPivot.add(st);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.28, 8), mats.steelDark);
    tip.position.set(sx, 3.72, 0.85);
    tip.rotation.x = -0.45;
    chassisPivot.add(tip);
  });

  // Dual multi-stage telescoping hydraulic hoist cylinders + flexible feed hoses
  const hoistGeo = new THREE.CylinderGeometry(0.13, 0.16, 1.82, 10);
  const hoists: THREE.Mesh[] = [];
  [-0.78, 0.78].forEach((hx) => {
    const cyl = new THREE.Mesh(hoistGeo, mats.chrome);
    cyl.position.set(hx, 1.88, 0.65);
    cyl.rotation.x = 0.22;
    chassisPivot.add(cyl);
    hoists.push(cyl);
    addHydraulicHose(
      chassisPivot,
      [hx, 1.45, 0.4],
      [hx * 1.15, 1.65, 0.82],
      [hx, 1.98, 0.72],
      0.032,
      mats.rubber,
    );
  });

  // Structurally accurate ribbed dump body with V-stiffeners, wear liner, serial badge & visor canopy
  const bedPivot = new THREE.Group();
  bedPivot.position.set(0, 1.48, -1.94);

  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(3.56, 0.34, 4.58), mats.catYellowDusty);
  bedFloor.position.set(0, 0.25, 1.5);
  bedFloor.castShadow = true;
  bedFloor.receiveShadow = true;
  bedPivot.add(bedFloor);

  // Dark AR400 steel internal wear liner plate
  const wearLiner = new THREE.Mesh(new THREE.BoxGeometry(3.06, 0.08, 4.24), mats.steelDark);
  wearLiner.position.set(0, 0.44, 1.5);
  bedPivot.add(wearLiner);

  // Sloped tailgate rock chute
  const chute = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.28, 0.92), mats.steelDark);
  chute.position.set(0, 0.44, -0.86);
  chute.rotation.x = -0.35;
  bedPivot.add(chute);

  // Side walls + 6 angled exterior structural stiffener ribs + crisp serial badge decal
  const sideGeo = createBeveledPlateGeometry(0.28, 1.56, 4.46, 0.04);
  const ribGeo = new THREE.BoxGeometry(0.14, 1.48, 0.22);
  const decalMat = new THREE.MeshStandardMaterial({
    map: createUnitDecalTexture(unit.id, '#1e242c'),
    roughness: 0.45,
    metalness: 0.2,
  });
  [-1.64, 1.64].forEach((sx) => {
    const side = new THREE.Mesh(sideGeo, mats.catYellow);
    side.position.set(sx, 1.06, 1.48);
    side.castShadow = true;
    side.receiveShadow = true;
    bedPivot.add(side);
    const dir = sx > 0 ? 0.18 : -0.18;
    for (let r = 0; r < 6; r++) {
      const rib = new THREE.Mesh(ribGeo, mats.catYellowDark);
      rib.position.set(sx + dir, 1.04, -0.32 + r * 0.72);
      bedPivot.add(rib);
    }
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 1.68), decalMat);
    badge.position.set(sx + dir * 1.38, 1.38, 1.48);
    bedPivot.add(badge);
  });

  // Reinforced headboard + cab-protector beveled visor canopy
  const headboard = new THREE.Mesh(createBeveledPlateGeometry(3.56, 2.04, 0.34, 0.05), mats.catYellow);
  headboard.position.set(0, 1.26, 3.66);
  bedPivot.add(headboard);

  const canopy = new THREE.Mesh(createBeveledPlateGeometry(3.62, 0.2, 1.72, 0.04), mats.catYellow);
  canopy.position.set(0, 2.34, 4.32);
  canopy.rotation.x = -0.07;
  canopy.castShadow = true;
  bedPivot.add(canopy);

  // Payload ore mound inside bed (scales smoothly during shovel loading passes!)
  const payloadGeo = new THREE.DodecahedronGeometry(1.56, 1);
  payloadGeo.scale(1.02, 0.56, 1.48);
  const payload = new THREE.Mesh(payloadGeo, getPayloadMat(mats, unit.material));
  payload.position.set(0, 1.38, 1.48);
  bedPivot.add(payload);

  chassisPivot.add(bedPivot);

  group.userData = {
    ...group.userData,
    bedPivot,
    chassisPivot,
    wheels,
    steerPivots,
    payloadMesh: payload,
    selectionRing: ring,
    headlightCones,
    brakeLights,
    hoists,
    beacon,
  };

  group.scale.setScalar(1.08);
  return group;
}

// AAA Engineering-Grade Hydraulic Mining Shovel / Excavator (EX2600 / PC2000 class, faces +Z)
export function createExcavatorMesh(
  unit: EquipmentUnit,
  mats: SharedEquipmentMaterials,
): THREE.Group {
  const group = new THREE.Group();
  group.name = unit.id;
  group.userData = { entityType: 'equipment', entityId: unit.id };

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(4.85, 24), mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  group.add(shadow);

  const ring = new THREE.Mesh(new THREE.RingGeometry(4.5, 5.0, 36), mats.selectionRing);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.09;
  ring.visible = false;
  group.add(ring);

  // Complete dual articulated crawler tracks with individual grouser track shoes, sprockets, idlers & rollers
  [-1.85, 1.85].forEach((tx) => {
    const tr = createDetailedCrawlerTrack(5.85, 1.24, 1.12, mats, false);
    tr.position.set(tx, 0, 0);
    group.add(tr);
  });

  // H-frame carbody, travel motor guards & stepped slew ring bearing
  const carbody = new THREE.Mesh(createBeveledPlateGeometry(3.05, 0.72, 3.3, 0.06), mats.steelDark);
  carbody.position.set(0, 0.94, 0);
  carbody.castShadow = true;
  group.add(carbody);
  const slewRing = new THREE.Mesh(new THREE.CylinderGeometry(1.56, 1.56, 0.5, 24), mats.steelMid);
  slewRing.position.set(0, 1.42, 0);
  group.add(slewRing);

  // Rotating upper house turret
  const turret = new THREE.Group();
  turret.position.set(0, 1.66, 0);

  const body = new THREE.Mesh(createBeveledPlateGeometry(3.68, 2.08, 5.15, 0.1), mats.catYellow);
  body.position.set(0, 1.04, -0.52);
  body.castShadow = true;
  turret.add(body);

  // Serial badge on house sides
  const exBadgeMat = new THREE.MeshStandardMaterial({
    map: createUnitDecalTexture(unit.id, '#1e242c'),
    roughness: 0.45,
    metalness: 0.2,
  });
  [-1.86, 1.86].forEach((bx) => {
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.52, 1.9), exBadgeMat);
    badge.position.set(bx, 1.25, -1.05);
    turret.add(badge);
  });

  // Massive beveled counterweight with hazard stripe band & lifting eyes
  const counterweight = new THREE.Mesh(createBeveledPlateGeometry(3.82, 1.76, 1.32, 0.14), mats.steelDark);
  counterweight.position.set(0, 0.94, -3.32);
  counterweight.castShadow = true;
  turret.add(counterweight);
  const cwStripe = new THREE.Mesh(new THREE.BoxGeometry(3.78, 0.26, 0.08), mats.hazardStripe);
  cwStripe.position.set(0, 0.58, -3.99);
  turret.add(cwStripe);
  [-1.2, 1.2].forEach((lx) => {
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.045, 6, 12), mats.catYellowDark);
    eye.position.set(lx, 1.9, -3.35);
    turret.add(eye);
  });

  // Radiator louver bays, twin exhaust stacks & HVAC module
  [-1.86, 1.86].forEach((lx) => {
    for (let s = 0; s < 4; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.45), mats.steelDark);
      slat.position.set(lx, 0.65 + s * 0.16, -2.42);
      turret.add(slat);
    }
  });
  [-0.75, 0.75].forEach((ex) => {
    const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.92, 10), mats.steelDark);
    exh.position.set(ex, 2.48, -1.8);
    turret.add(exh);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.22, 10), mats.steelMid);
    cap.position.set(ex, 2.98, -1.88);
    cap.rotation.x = -0.5;
    turret.add(cap);
  });
  const acUnit = new THREE.Mesh(createBeveledPlateGeometry(1.12, 0.36, 0.94, 0.04), mats.tankWhite);
  acUnit.position.set(0.75, 2.24, -0.35);
  turret.add(acUnit);

  // Full perimeter catwalk tubular handrails along upper deck
  addHandrailRun(turret, [-1.8, 2.08, -3.1], [1.8, 2.08, -3.1], 0.58, 5, mats.catYellowDark, 0.032);
  addHandrailRun(turret, [1.8, 2.08, -3.1], [1.8, 2.08, 1.6], 0.58, 5, mats.catYellowDark, 0.032);
  addHandrailRun(turret, [-1.8, 2.08, -3.1], [-1.8, 2.08, 0.4], 0.58, 4, mats.catYellowDark, 0.032);

  // Elevated ROPS operator cab with glass, interior console/seat, guard cage & work lights
  const cab = new THREE.Mesh(createBeveledPlateGeometry(1.36, 1.92, 1.94, 0.08), mats.catYellow);
  cab.position.set(-1.24, 2.3, 1.44);
  cab.castShadow = true;
  turret.add(cab);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.22, 1.18, 1.98), mats.cabGlass);
  glass.position.set(-1.24, 2.48, 1.46);
  turret.add(glass);
  const cabSeat = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 0.45), mats.steelDark);
  cabSeat.position.set(-1.24, 2.22, 1.32);
  turret.add(cabSeat);
  // Roof debris guard bars
  for (let g = -2; g <= 2; g++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 1.78), mats.steelDark);
    bar.position.set(-1.24 + g * 0.24, 3.3, 1.44);
    turret.add(bar);
  }

  // Curved Extruded Goose-neck Boom pivot with twin chrome hydraulic lift cylinders & real curved hoses
  const boom = new THREE.Group();
  boom.position.set(0.38, 1.44, 1.25);

  const boomShape = new THREE.Shape();
  boomShape.moveTo(-0.3, -0.45);
  boomShape.lineTo(2.4, 1.85);
  boomShape.lineTo(5.6, 3.35);
  boomShape.lineTo(5.4, 4.1);
  boomShape.lineTo(2.0, 2.95);
  boomShape.lineTo(-0.55, 0.65);
  boomShape.closePath();
  const boomGeo = new THREE.ExtrudeGeometry(boomShape, {
    depth: 0.96,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  boomGeo.rotateY(-Math.PI / 2);
  boomGeo.translate(0.48, 0, 0);
  const boomArm = new THREE.Mesh(boomGeo, mats.catYellow);
  boomArm.castShadow = true;
  boom.add(boomArm);

  // Boom pivot pin boss + twin hydraulic lift rams + sagging hoses
  const pinBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.28, 12), mats.steelDark);
  pinBoss.rotation.z = Math.PI / 2;
  pinBoss.position.set(0, 0.05, 0);
  boom.add(pinBoss);

  [-0.64, 0.64].forEach((cx) => {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.9, 10), mats.steelDark);
    barrel.position.set(cx, 0.52, 0.95);
    barrel.rotation.x = -0.58;
    boom.add(barrel);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.85, 10), mats.chrome);
    rod.position.set(cx, 1.38, 1.88);
    rod.rotation.x = -0.58;
    boom.add(rod);
    addHydraulicHose(boom, [cx, 0.15, 0.1], [cx * 1.15, 1.45, 0.65], [cx, 2.35, 2.0], 0.042, mats.rubber);
  });

  // Tapered Stick (Arm) pivot + crowd hydraulic cylinder + bucket curl dog-bone linkage
  const stick = new THREE.Group();
  stick.position.set(0, 3.72, 5.35);

  const stickShape = new THREE.Shape();
  stickShape.moveTo(-0.35, 0.72);
  stickShape.lineTo(0.45, 0.45);
  stickShape.lineTo(1.45, -3.55);
  stickShape.lineTo(1.02, -3.72);
  stickShape.lineTo(-0.42, 0.05);
  stickShape.closePath();
  const stickGeo = new THREE.ExtrudeGeometry(stickShape, {
    depth: 0.76,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  stickGeo.rotateY(-Math.PI / 2);
  stickGeo.translate(0.38, 0, 0);
  const stickArm = new THREE.Mesh(stickGeo, mats.catYellowDark);
  stickArm.castShadow = true;
  stick.add(stickArm);

  const stickCylBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.75, 10), mats.steelDark);
  stickCylBarrel.position.set(0, -0.55, -0.22);
  stickCylBarrel.rotation.x = -0.35;
  stick.add(stickCylBarrel);
  const stickCylRod = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1.55, 8), mats.chrome);
  stickCylRod.position.set(0, -1.75, 0.25);
  stickCylRod.rotation.x = -0.35;
  stick.add(stickCylRod);

  // Articulated C-profile Heavy Rock Bucket with side cutters, wear plates & 5 stepped teeth + adapters
  const bucket = new THREE.Group();
  bucket.position.set(0, -3.56, 1.24);

  const bkShape = new THREE.Shape();
  bkShape.moveTo(-0.1, 0.25);
  bkShape.quadraticCurveTo(-1.15, -0.25, -0.82, -1.15);
  bkShape.lineTo(1.25, -1.15);
  bkShape.lineTo(1.25, -0.92);
  bkShape.lineTo(-0.55, -0.9);
  bkShape.quadraticCurveTo(-0.72, -0.32, 0.15, 0.12);
  bkShape.closePath();
  const bkGeo = new THREE.ExtrudeGeometry(bkShape, {
    depth: 2.16,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  bkGeo.rotateY(-Math.PI / 2);
  bkGeo.translate(1.08, 0, 0);
  const bucketBody = new THREE.Mesh(bkGeo, mats.steelDark);
  bucketBody.castShadow = true;
  bucket.add(bucketBody);

  // Side cheek wear plates & thick hardened cutting lip
  [-1.08, 1.08].forEach((sx) => {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.15, 1.55), mats.steelMid);
    cheek.position.set(sx, -0.45, 0.3);
    bucket.add(cheek);
  });
  const lip = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.22, 0.48), mats.steelMid);
  lip.position.set(0, -1.04, 1.25);
  bucket.add(lip);
  for (let t = -2; t <= 2; t++) {
    const adapter = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.28), mats.steelDark);
    adapter.position.set(t * 0.42, -1.04, 1.56);
    bucket.add(adapter);
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.48, 6), mats.chrome);
    tooth.rotation.x = Math.PI / 2;
    tooth.position.set(t * 0.42, -1.04, 1.88);
    bucket.add(tooth);
  }

  stick.add(bucket);
  boom.add(stick);
  turret.add(boom);

  // Top rotating beacon + forward work lights
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.26, 10), mats.beaconBlue);
  beacon.position.set(-1.24, 3.44, 1.44);
  turret.add(beacon);

  const wl = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.18, 0.12), mats.headlight);
  wl.position.set(-1.24, 3.16, 2.42);
  turret.add(wl);

  group.add(turret);

  group.userData = {
    ...group.userData,
    turret,
    boom,
    stick,
    bucket,
    selectionRing: ring,
    beacon,
  };

  group.scale.setScalar(1.25);
  return group;
}

// AAA Track Dozer (CAT D10T high-drive sprocket class)
export function createDozerMesh(unit: EquipmentUnit, mats: SharedEquipmentMaterials): THREE.Group {
  const group = new THREE.Group();
  group.name = unit.id;
  group.userData = { entityType: 'equipment', entityId: unit.id };

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(2.9, 18), mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  group.add(shadow);

  const ring = new THREE.Mesh(new THREE.RingGeometry(2.65, 3.04, 28), mats.selectionRing);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  ring.visible = false;
  group.add(ring);

  [-1.12, 1.12].forEach((tx) => {
    const tr = createDetailedCrawlerTrack(3.9, 0.92, 0.72, mats, true);
    tr.position.set(tx, 0, 0);
    group.add(tr);
  });

  const hood = new THREE.Mesh(createBeveledPlateGeometry(1.6, 1.32, 2.55, 0.08), mats.catYellow);
  hood.position.set(0, 1.24, 0.35);
  hood.castShadow = true;
  group.add(hood);

  // Front radiator guard grille
  const rad = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.98, 0.14), mats.steelDark);
  rad.position.set(0, 1.24, 1.62);
  group.add(rad);

  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.15, 8), mats.steelDark);
  exhaust.position.set(0.45, 2.3, 0.85);
  group.add(exhaust);
  const preClean = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.25, 10), mats.steelMid);
  preClean.position.set(-0.42, 2.02, 1.1);
  group.add(preClean);

  const cab = new THREE.Mesh(createBeveledPlateGeometry(1.4, 1.24, 1.34, 0.06), mats.steelDark);
  cab.position.set(0, 2.0, -0.75);
  cab.castShadow = true;
  group.add(cab);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.76, 1.38), mats.cabGlass);
  glass.position.set(0, 2.02, -0.75);
  group.add(glass);

  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.18, 8), mats.beaconAmber);
  beacon.position.set(0, 2.7, -0.75);
  group.add(beacon);

  // Rear parallelogram single-shank ripper with lift cylinders
  const ripperFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.28, 0.92), mats.steelDark);
  ripperFrame.position.set(0, 0.92, -2.08);
  group.add(ripperFrame);
  const shank = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.98, 0.28), mats.steelMid);
  shank.position.set(0, 0.52, -2.42);
  shank.rotation.x = 0.24;
  group.add(shank);
  [-0.4, 0.4].forEach((cx) => {
    const rCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.95, 8), mats.chrome);
    rCyl.position.set(cx, 1.18, -1.92);
    rCyl.rotation.x = -0.65;
    group.add(rCyl);
  });

  // Push arms + angled hydraulic lift cylinders + curved Semi-U blade w/ end bits
  [-1.32, 1.32].forEach((ax) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 2.2), mats.steelDark);
    arm.position.set(ax, 0.58, 1.48);
    group.add(arm);
  });
  [-0.58, 0.58].forEach((cx) => {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1.56, 8), mats.chrome);
    cyl.position.set(cx, 1.18, 1.85);
    cyl.rotation.x = 0.55;
    group.add(cyl);
  });
  const blShape = new THREE.Shape();
  blShape.moveTo(0, -0.62);
  blShape.quadraticCurveTo(0.42, 0.0, 0.08, 0.72);
  blShape.lineTo(-0.18, 0.72);
  blShape.quadraticCurveTo(0.12, 0.0, -0.26, -0.62);
  blShape.closePath();
  const blGeo = new THREE.ExtrudeGeometry(blShape, { depth: 3.72, bevelEnabled: false });
  blGeo.rotateY(-Math.PI / 2);
  blGeo.translate(1.86, 0, 0);
  const blade = new THREE.Mesh(blGeo, mats.catYellowDark);
  blade.position.set(0, 0.76, 2.58);
  blade.castShadow = true;
  group.add(blade);
  [-1.88, 1.88].forEach((ex) => {
    const bit = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 0.55), mats.steelDark);
    bit.position.set(ex, 0.68, 2.75);
    group.add(bit);
  });

  group.userData = { ...group.userData, selectionRing: ring, beacon };
  group.scale.setScalar(1.06);
  return group;
}

// AAA Motor Grader (CAT 16M class with articulated gooseneck, spinning wheels & moldboard)
export function createGraderMesh(unit: EquipmentUnit, mats: SharedEquipmentMaterials): THREE.Group {
  const group = new THREE.Group();
  group.name = unit.id;
  group.userData = { entityType: 'equipment', entityId: unit.id };

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(3.0, 18), mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  group.add(shadow);

  const ring = new THREE.Mesh(new THREE.RingGeometry(2.8, 3.16, 28), mats.selectionRing);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  ring.visible = false;
  group.add(ring);

  const wheels: THREE.Group[] = [];
  const wPos: [number, number, number][] = [
    [-0.95, 0.56, 2.34], [0.95, 0.56, 2.34],
    [-1.08, 0.56, -0.88], [1.08, 0.56, -0.88],
    [-1.08, 0.56, -2.1], [1.08, 0.56, -2.1],
  ];
  for (const [wx, wy, wz] of wPos) {
    const { mount, spinGroup } = createDetailedMiningWheel(0.56, 0.42, mats, false);
    mount.position.set(wx, wy, wz);
    group.add(mount);
    wheels.push(spinGroup);
  }

  // Curved gooseneck box spine frame
  const spine = new THREE.Mesh(createBeveledPlateGeometry(0.56, 0.52, 4.95, 0.06), mats.catYellow);
  spine.position.set(0, 1.42, 0.25);
  spine.castShadow = true;
  group.add(spine);

  const cab = new THREE.Mesh(createBeveledPlateGeometry(1.42, 1.54, 1.42, 0.06), mats.cabGlass);
  cab.position.set(0, 2.02, -0.4);
  group.add(cab);
  const cabRoof = new THREE.Mesh(createBeveledPlateGeometry(1.52, 0.14, 1.56, 0.03), mats.catYellow);
  cabRoof.position.set(0, 2.82, -0.4);
  group.add(cabRoof);

  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.18, 8), mats.beaconAmber);
  beacon.position.set(0, 2.98, -0.4);
  group.add(beacon);

  const engine = new THREE.Mesh(createBeveledPlateGeometry(1.52, 1.18, 1.98, 0.08), mats.catYellow);
  engine.position.set(0, 1.34, -1.9);
  engine.castShadow = true;
  group.add(engine);

  // Toothed turntable circle + lift rams + curved steel moldboard blade
  const circle = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.16, 16), mats.steelDark);
  circle.position.set(0, 0.86, 0.75);
  group.add(circle);
  [-0.55, 0.55].forEach((cx) => {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.78, 8), mats.chrome);
    cyl.position.set(cx, 1.12, 0.75);
    group.add(cyl);
  });
  const blade = new THREE.Mesh(createBeveledPlateGeometry(3.55, 0.58, 0.22, 0.03), mats.steelMid);
  blade.position.set(0, 0.46, 0.72);
  blade.rotation.y = 0.28;
  blade.castShadow = true;
  group.add(blade);

  group.userData = { ...group.userData, selectionRing: ring, beacon, wheels };
  group.scale.setScalar(1.06);
  return group;
}

// AAA Water / Support Tanker Truck
export function createSupportTankerMesh(unit: EquipmentUnit, mats: SharedEquipmentMaterials): THREE.Group {
  const group = new THREE.Group();
  group.name = unit.id;
  group.userData = { entityType: 'equipment', entityId: unit.id };

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(2.85, 18), mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  group.add(shadow);

  const ring = new THREE.Mesh(new THREE.RingGeometry(2.68, 3.04, 28), mats.selectionRing);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  ring.visible = false;
  group.add(ring);

  const wheels: THREE.Group[] = [];
  [[-1.22, 0.7, 1.56], [1.22, 0.7, 1.56], [-1.22, 0.7, -1.36], [1.22, 0.7, -1.36]].forEach(([x, y, z]) => {
    const { mount, spinGroup } = createDetailedMiningWheel(0.7, 0.56, mats, false);
    mount.position.set(x, y, z);
    group.add(mount);
    wheels.push(spinGroup);
  });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.42, 4.65), mats.steelDark);
  chassis.position.set(0, 0.9, 0.0);
  group.add(chassis);

  const cab = new THREE.Mesh(createBeveledPlateGeometry(1.9, 1.24, 1.44, 0.07), mats.tankWhite);
  cab.position.set(0, 1.6, 1.58);
  cab.castShadow = true;
  group.add(cab);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.56, 1.48), mats.cabGlass);
  windshield.position.set(0, 1.72, 1.58);
  group.add(windshield);
  const bumper = new THREE.Mesh(createBeveledPlateGeometry(2.04, 0.34, 0.28, 0.04), mats.hazardStripe);
  bumper.position.set(0, 1.0, 2.38);
  group.add(bumper);

  // Ribbed water tank shell with baffle reinforcement bands & top catwalk handrails
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 3.25, 22), mats.tankWhite);
  tank.rotation.x = Math.PI / 2;
  tank.position.set(0, 1.98, -0.78);
  tank.castShadow = true;
  group.add(tank);
  [-1.6, -0.78, 0.05].forEach((bz) => {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.13, 1.13, 0.14, 22), mats.steelMid);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 1.98, bz);
    group.add(band);
  });
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, 0.42, 22), mats.beaconBlue);
  stripe.rotation.x = Math.PI / 2;
  stripe.position.set(0, 1.98, -0.78);
  group.add(stripe);
  addHandrailRun(group, [-0.55, 3.06, -2.15], [-0.55, 3.06, 0.58], 0.36, 3, mats.catYellow, 0.025);
  addHandrailRun(group, [0.55, 3.06, -2.15], [0.55, 3.06, 0.58], 0.36, 3, mats.catYellow, 0.025);

  // Rear pressurized dust-suppression spray bar with nozzles
  const sprayBar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.95, 8), mats.steelMid);
  sprayBar.rotation.z = Math.PI / 2;
  sprayBar.position.set(0, 0.65, -2.58);
  group.add(sprayBar);
  [-1.1, -0.36, 0.36, 1.1].forEach((nx) => {
    const noz = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 6), mats.chrome);
    noz.position.set(nx, 0.58, -2.66);
    noz.rotation.x = -0.8;
    group.add(noz);
  });

  group.userData = { ...group.userData, selectionRing: ring, wheels };
  group.scale.setScalar(1.06);
  return group;
}

// Industrial mine infrastructure: Crusher + Open-Truss Conveyor + Workshop + Substation + Fuel Canopy + Control Tower + Lattice Drill Rig + Yard Props
export function createMineInfrastructure(
  mats: SharedEquipmentMaterials,
  benchCount = 6,
): {
  group: THREE.Group;
  conveyorLumps: THREE.Mesh[];
  conveyorRollers: THREE.Mesh[];
  lampHeads: THREE.Mesh[];
  radarDish: THREE.Object3D;
  drillPipe: THREE.Mesh;
} {
  const infra = new THREE.Group();
  const conveyorLumps: THREE.Mesh[] = [];
  const conveyorRollers: THREE.Mesh[] = [];
  const lampHeads: THREE.Mesh[] = [];

  // 1. Primary Gyratory Crusher & Open-Truss Overland Conveyor at (64, 14, -34)
  const crusherGroup = new THREE.Group();
  crusherGroup.position.set(64, 14.0, -34);

  const pad = new THREE.Mesh(new THREE.BoxGeometry(24, 0.6, 22), mats.concrete);
  pad.position.y = 0.25;
  pad.receiveShadow = true;
  crusherGroup.add(pad);

  // Hazard retaining dump wall & bumper blocks around hopper
  const dumpWall = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.45, 0.65), mats.hazardStripe);
  dumpWall.position.set(-2, 0.96, 4.6);
  dumpWall.castShadow = true;
  crusherGroup.add(dumpWall);

  const hopper = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 2.5, 4.9, 8), mats.steelMid);
  hopper.position.set(-2, 2.95, 0);
  hopper.castShadow = true;
  crusherGroup.add(hopper);

  // Exposed structural steel H-beam frame around crusher house
  const crusherHouse = new THREE.Mesh(new THREE.BoxGeometry(7.6, 6.8, 6.6), mats.steelDark);
  crusherHouse.position.set(4.8, 3.65, 0);
  crusherHouse.castShadow = true;
  crusherHouse.receiveShadow = true;
  crusherGroup.add(crusherHouse);
  const cRoof = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.42, 7.2), mats.roofMetal);
  cRoof.position.set(4.8, 7.2, 0);
  crusherGroup.add(cRoof);
  [1.0, 8.6].forEach((cx) => {
    [-3.3, 3.3].forEach((cz) => {
      addSteelColumn(crusherGroup, cx, 0.5, cz, 6.8, 0.32, mats.steelMid);
    });
  });
  addHandrailRun(crusherGroup, [0.9, 7.42, 3.45], [8.7, 7.42, 3.45], 0.95, 5, mats.catYellow, 0.045);

  const dustHood = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.4, 4.4), mats.roofMetal);
  dustHood.position.set(-2, 6.4, 0);
  crusherGroup.add(dustHood);
  const cyclone = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.35, 3.8, 12), mats.tankWhite);
  cyclone.position.set(2.8, 8.8, -1.8);
  crusherGroup.add(cyclone);

  // Open-truss inclined overland conveyor with spinning idler rollers, drive motor & trestle bents
  const convPivot = new THREE.Group();
  convPivot.position.set(6.5, 3.5, 0);
  convPivot.rotation.y = 0.22;
  convPivot.rotation.z = 0.22;

  // Lower & upper truss chords
  [-1.02, 1.02].forEach((cz) => {
    [-0.55, 0.55].forEach((cy) => {
      const chord = new THREE.Mesh(new THREE.BoxGeometry(22.4, 0.16, 0.16), mats.steelMid);
      chord.position.set(10.8, cy, cz);
      convPivot.add(chord);
    });
    for (let k = 0; k < 10; k++) {
      const vert = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.15, 0.1), mats.steelMid);
      vert.position.set(k * 2.2 + 0.8, 0, cz);
      convPivot.add(vert);
      const diag = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.45, 0.08), mats.steelMid);
      diag.position.set(k * 2.2 + 1.9, 0, cz);
      diag.rotation.z = k % 2 === 0 ? 1.05 : -1.05;
      convPivot.add(diag);
    }
  });
  // Side inspection walkway handrail
  addHandrailRun(convPivot, [0.5, 0.55, 1.38], [21.5, 0.55, 1.38], 0.9, 10, mats.catYellow, 0.035);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(22.0, 0.14, 1.3), mats.rubber);
  belt.position.set(10.8, 0.66, 0);
  convPivot.add(belt);

  // 10 spinning rubber idler rollers under the belt
  const rollerGeo = new THREE.CylinderGeometry(0.14, 0.14, 1.5, 8);
  rollerGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < 10; i++) {
    const r = new THREE.Mesh(rollerGeo, mats.steelDark);
    r.position.set(1.2 + i * 2.15, 0.48, 0);
    convPivot.add(r);
    conveyorRollers.push(r);
  }

  // Head drive pulley & gearbox motor housing
  const driveMotor = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 1.2), mats.beaconBlue);
  driveMotor.position.set(21.4, 0.4, -1.4);
  convPivot.add(driveMotor);

  const lumpGeo = new THREE.DodecahedronGeometry(0.45, 0);
  for (let i = 0; i < 7; i++) {
    const lump = new THREE.Mesh(lumpGeo, mats.oreHigh);
    lump.position.set(i * 3.1, 0.96, 0);
    lump.userData = { t: i / 7 };
    convPivot.add(lump);
    conveyorLumps.push(lump);
  }
  crusherGroup.add(convPivot);

  // Grounded steel support trestle bents beneath the inclined conveyor
  [14.5, 20.5].forEach((bx, bi) => {
    const h = 4.6 + bi * 1.4;
    addSteelColumn(crusherGroup, bx, 0.4, -1.5 - bi * 1.2, h, 0.28, mats.steelMid);
    addSteelColumn(crusherGroup, bx, 0.4, -3.5 - bi * 1.2, h, 0.28, mats.steelMid);
  });

  // Ribbed Surge Silo + external stiffener rings + caged ladder + conical roof
  const silo = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 4.1, 13.4, 24), mats.tankWhite);
  silo.position.set(27.5, 6.9, -5.0);
  silo.castShadow = true;
  crusherGroup.add(silo);
  [3.0, 6.2, 9.4, 12.6].forEach((ry) => {
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(4.22, 4.22, 0.22, 24), mats.steelMid);
    rib.position.set(27.5, ry, -5.0);
    crusherGroup.add(rib);
  });
  const siloRoof = new THREE.Mesh(new THREE.ConeGeometry(4.45, 2.5, 24), mats.roofMetal);
  siloRoof.position.set(27.5, 14.8, -5.0);
  crusherGroup.add(siloRoof);
  const siloPent = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.8, 2.8), mats.steelDark);
  siloPent.position.set(27.5, 16.4, -5.0);
  crusherGroup.add(siloPent);

  infra.add(crusherGroup);

  // 2. Maintenance Workshop, Fuel Farm, HV Substation & Dispatch Control Tower at (-68, 14.0, -32)
  const wsGroup = new THREE.Group();
  wsGroup.position.set(-68, 14.0, -32);

  const wsPad = new THREE.Mesh(new THREE.BoxGeometry(36, 0.55, 28), mats.concrete);
  wsPad.position.y = 0.25;
  wsPad.receiveShadow = true;
  wsGroup.add(wsPad);

  // Hangar structural shell + exposed portal I-beam columns + pitched roof vents
  const hangar = new THREE.Mesh(new THREE.BoxGeometry(16.8, 7.0, 11.6), mats.steelDark);
  hangar.position.set(-3.2, 3.7, -2.0);
  hangar.castShadow = true;
  hangar.receiveShadow = true;
  wsGroup.add(hangar);

  [-11.6, -7.4, -3.2, 1.0, 5.2].forEach((cx) => {
    addSteelColumn(wsGroup, cx, 0.5, 3.82, 7.0, 0.34, mats.steelMid);
    addSteelColumn(wsGroup, cx, 0.5, -7.82, 7.0, 0.34, mats.steelMid);
  });

  const hangarRoof = new THREE.Mesh(new THREE.BoxGeometry(17.8, 0.65, 12.6), mats.roofMetal);
  hangarRoof.position.set(-3.2, 7.35, -2.0);
  hangarRoof.castShadow = true;
  wsGroup.add(hangarRoof);
  // Roof ridge skylight / exhaust ventilator monitor
  const monitor = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.88, 2.2), mats.steelMid);
  monitor.position.set(-3.2, 8.05, -2.0);
  wsGroup.add(monitor);

  [-7.2, -3.2, 0.8].forEach((bx, idx) => {
    // Center bay slightly raised revealing glowing interior workshop floor!
    const doorH = idx === 1 ? 2.6 : 4.5;
    const doorY = idx === 1 ? 3.45 : 2.45;
    if (idx === 1) {
      const litBay = new THREE.Mesh(new THREE.BoxGeometry(2.9, 4.4, 0.14), mats.interiorGlass);
      litBay.position.set(bx, 2.45, 3.68);
      wsGroup.add(litBay);
    }
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.9, doorH, 0.22), mats.steelMid);
    door.position.set(bx, doorY, 3.8);
    wsGroup.add(door);
    const doorHead = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.36, 0.28), mats.hazardStripe);
    doorHead.position.set(bx, 4.92, 3.82);
    wsGroup.add(doorHead);
  });

  // Interior-mapped clerestory workshop bay windows
  const clerestoryFront = new THREE.Mesh(new THREE.BoxGeometry(15.2, 1.05, 0.16), mats.interiorGlass);
  clerestoryFront.position.set(-3.2, 6.1, 3.84);
  wsGroup.add(clerestoryFront);
  const clerestoryBack = new THREE.Mesh(new THREE.BoxGeometry(15.2, 1.05, 0.16), mats.interiorGlass);
  clerestoryBack.position.set(-3.2, 6.1, -7.84);
  wsGroup.add(clerestoryBack);

  // Fuel farm with bund containment wall + interconnecting transfer pipes
  const bund = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.85, 6.4), mats.concrete);
  bund.position.set(10.2, 0.65, -4.0);
  wsGroup.add(bund);
  [8.2, 11.8].forEach((tx, idx) => {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 5.4 + idx * 0.6, 18), mats.tankWhite);
    tank.position.set(tx, 3.3 + idx * 0.3, -4.0);
    tank.castShadow = true;
    wsGroup.add(tank);
    const ringBand = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.48, 0.28, 18), mats.hazardStripe);
    ringBand.position.set(tx, 4.5 + idx * 0.3, -4.0);
    wsGroup.add(ringBand);
  });
  addHydraulicHose(wsGroup, [8.2, 1.8, -2.5], [10.0, 1.8, -1.8], [11.8, 1.8, -2.5], 0.12, mats.steelMid);

  // Dispatch control tower with interior-mapped observation cab, handrails, comms dish & radar
  const towerStem = new THREE.Mesh(new THREE.BoxGeometry(3.5, 8.8, 3.5), mats.concrete);
  towerStem.position.set(9.8, 4.4, 6.2);
  towerStem.castShadow = true;
  wsGroup.add(towerStem);
  const towerCab = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.75, 5.2), mats.interiorGlass);
  towerCab.position.set(9.8, 9.75, 6.2);
  wsGroup.add(towerCab);
  const towerDeck = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.28, 5.9), mats.steelDark);
  towerDeck.position.set(9.8, 8.3, 6.2);
  wsGroup.add(towerDeck);
  addHandrailRun(wsGroup, [6.95, 8.44, 9.05], [12.65, 8.44, 9.05], 0.85, 4, mats.catYellow, 0.035);
  const towerCap = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.5, 5.8), mats.roofMetal);
  towerCap.position.set(9.8, 11.35, 6.2);
  wsGroup.add(towerCap);
  const towerMast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.6, 6), mats.chrome);
  towerMast.position.set(9.8, 13.3, 6.2);
  wsGroup.add(towerMast);
  const towerBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 10), mats.beaconRed);
  towerBeacon.position.set(9.8, 15.2, 6.2);
  wsGroup.add(towerBeacon);

  const radarDish = new THREE.Group();
  radarDish.position.set(11.3, 12.1, 6.2);
  const dish = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.25, 0.28), mats.chrome);
  radarDish.add(dish);
  wsGroup.add(radarDish);

  infra.add(wsGroup);

  // 3. Displaced realistic ROM & Waste Stockpile Mounds (irregular rock piles, not smooth cones)
  const makePile = (r: number, h: number, mat: THREE.Material, seed: number) => {
    const geo = new THREE.ConeGeometry(r, h, 20, 4);
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i);
      const py = p.getY(i);
      const pz = p.getZ(i);
      const n = 1.0 + Math.sin(px * 0.45 + seed) * 0.12 + Math.cos(pz * 0.52 - seed) * 0.1;
      p.setXYZ(i, px * n, py, pz * n);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  const pileA = makePile(9.0, 4.9, mats.oreLow, 1.3);
  pileA.position.set(-74, 15.8, 30);
  pileA.scale.set(1.18, 0.85, 1.0);
  infra.add(pileA);

  const pileB = makePile(10.0, 5.4, mats.overburden, 3.7);
  pileB.position.set(82, 16.5, 22);
  pileB.scale.set(1.18, 0.8, 1.08);
  infra.add(pileB);

  const pileC = makePile(7.4, 4.2, mats.oreHigh, 6.1);
  pileC.position.set(58, 15.6, -50);
  infra.add(pileC);

  // 4. Lattice-Mast Rotary Blast Hole Drill Rig (MD6250 class) with crawler tracks & spinning drill string
  const drX = -26;
  const drZ = -26;
  const drY = getPitTerrainHeight(drX, drZ, benchCount);
  const drillGroup = new THREE.Group();
  drillGroup.position.set(drX, drY, drZ);
  [-1.4, 1.4].forEach((tx) => {
    const tr = createDetailedCrawlerTrack(4.6, 0.88, 0.68, mats, false);
    tr.position.set(tx, 0, 0);
    drillGroup.add(tr);
  });
  const drBase = new THREE.Mesh(createBeveledPlateGeometry(3.2, 1.55, 5.2, 0.08), mats.catYellow);
  drBase.position.y = 1.62;
  drBase.castShadow = true;
  drillGroup.add(drBase);
  const drCab = new THREE.Mesh(createBeveledPlateGeometry(1.45, 1.45, 1.55, 0.06), mats.cabGlass);
  drCab.position.set(-0.65, 2.85, 1.25);
  drillGroup.add(drCab);
  // Open 4-chord steel lattice derrick mast with cross-bracing
  [-0.36, 0.36].forEach((mx) => {
    [-0.36, 0.36].forEach((mz) => {
      const ch = new THREE.Mesh(new THREE.BoxGeometry(0.1, 11.4, 0.1), mats.steelMid);
      ch.position.set(0.35 + mx, 6.8, -1.6 + mz);
      ch.castShadow = true;
      drillGroup.add(ch);
    });
  });
  for (let b = 0; b < 6; b++) {
    const ring = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.08, 0.82), mats.steelDark);
    ring.position.set(0.35, 2.2 + b * 1.85, -1.6);
    drillGroup.add(ring);
  }
  const drillPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 12.2, 8), mats.chrome);
  drillPipe.position.set(0.35, 6.2, -1.6);
  drillGroup.add(drillPipe);
  const drTopLight = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), mats.beaconAmber);
  drTopLight.position.set(0.35, 12.6, -1.6);
  drillGroup.add(drTopLight);
  infra.add(drillGroup);

  // 5. Perimeter site floodlight masts with soft-edged volumetric shafts
  const mastCoords: [number, number, number][] = [
    [-46, getPitTerrainHeight(-46, -24, benchCount), -24],
    [46, getPitTerrainHeight(46, -20, benchCount), -20],
    [-42, getPitTerrainHeight(-42, 32, benchCount), 32],
    [46, getPitTerrainHeight(46, 28, benchCount), 28],
    [60, getPitTerrainHeight(60, -22, benchCount), -22],
    [-58, getPitTerrainHeight(-58, -18, benchCount), -18],
  ];
  const poleGeo = new THREE.CylinderGeometry(0.14, 0.24, 9.2, 6);
  const lampGeo = new THREE.BoxGeometry(1.8, 0.5, 0.5);
  const coneGeo = new THREE.ConeGeometry(7.2, 14.5, 14, 1, true);
  for (const [mx, my, mz] of mastCoords) {
    const pole = new THREE.Mesh(poleGeo, mats.steelMid);
    pole.position.set(mx, my + 4.6, mz);
    pole.castShadow = true;
    infra.add(pole);
    const lamp = new THREE.Mesh(lampGeo, mats.headlight);
    lamp.position.set(mx, my + 9.3, mz);
    infra.add(lamp);
    lampHeads.push(lamp);

    const tiltDir = new THREE.Vector3(-mx, -14, -mz).normalize();
    const shaft = new THREE.Mesh(coneGeo, mats.floodlightCone);
    shaft.position.set(
      mx + tiltDir.x * 7.25,
      my + 9.2 + tiltDir.y * 7.25,
      mz + tiltDir.z * 7.25,
    );
    shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), tiltDir);
    infra.add(shaft);
  }

  // 6. Environmental Storytelling Props (ISO containers, spare giant tire rack, fuel canopy, HV substation, cable reels, drum pallets & road signs)
  const siteProps = createSiteStorytellingProps(mats, (x, z) => getPitTerrainHeight(x, z, benchCount));
  infra.add(siteProps);

  return { group: infra, conveyorLumps, conveyorRollers, lampHeads, radarDish, drillPipe };
}

// Build GIS blasthole pattern group (toggleable layer)
export function createDrillBlastLayer(benchCount: number): THREE.Group {
  const grp = new THREE.Group();
  const coneGeo = new THREE.ConeGeometry(0.32, 0.9, 6);
  const coneMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const flagPoleGeo = new THREE.CylinderGeometry(0.05, 0.05, 2.2, 5);
  const flagMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const flagGeo = new THREE.BoxGeometry(0.8, 0.45, 0.06);

  const originX = -32;
  const originZ = -30;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 6; c++) {
      const bx = originX + c * 2.7;
      const bz = originZ + r * 2.7;
      const by = getPitTerrainHeight(bx, bz, benchCount);
      const collar = new THREE.Mesh(coneGeo, coneMat);
      collar.position.set(bx, by + 0.45, bz);
      grp.add(collar);
    }
  }
  // Corner blast perimeter flags
  const corners = [
    [originX - 1.5, originZ - 1.5],
    [originX + 15, originZ - 1.5],
    [originX - 1.5, originZ + 12.5],
    [originX + 15, originZ + 12.5],
  ];
  corners.forEach(([cx, cz]) => {
    const cy = getPitTerrainHeight(cx, cz, benchCount);
    const pole = new THREE.Mesh(flagPoleGeo, matsFallbackPole());
    pole.position.set(cx, cy + 1.1, cz);
    grp.add(pole);
    const flag = new THREE.Mesh(flagGeo, flagMat);
    flag.position.set(cx + 0.4, cy + 2.0, cz);
    grp.add(flag);
  });

  return grp;
}

function matsFallbackPole() {
  return new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
}

// Build GIS UTM/Elevation Survey Coordinate Grid + North Arrow triad
export function createGisGridLayer(benchCount: number): THREE.Group {
  const grp = new THREE.Group();
  const matLine = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.24 });

  // Draped North-South & East-West UTM survey lines every 30m
  const bounds = [-90, -60, -30, 0, 30, 60, 90];
  bounds.forEach((coord) => {
    const nsPts: THREE.Vector3[] = [];
    const ewPts: THREE.Vector3[] = [];
    for (let s = -96; s <= 96; s += 8) {
      nsPts.push(new THREE.Vector3(coord, getPitTerrainHeight(coord, s, benchCount) + 0.35, s));
      ewPts.push(new THREE.Vector3(s, getPitTerrainHeight(s, coord, benchCount) + 0.35, coord));
    }
    grp.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(nsPts), matLine));
    grp.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ewPts), matLine));
  });

  // High-visibility North arrow compass triad at rim edge (0, +15, -96)
  const ny = getPitTerrainHeight(0, -96, benchCount);
  const arrow = new THREE.Mesh(
    new THREE.ConeGeometry(2.2, 6.2, 4),
    new THREE.MeshBasicMaterial({ color: 0xef4444 }),
  );
  arrow.rotation.x = -Math.PI / 2;
  arrow.position.set(0, ny + 2.6, -96);
  grp.add(arrow);

  return grp;
}

// Build Slope Stability Heatmap overlay draped over highwall batters
export function createSlopeHeatmapLayer(benchCount: number): THREE.Group {
  const grp = new THREE.Group();
  const geo = new THREE.PlaneGeometry(170, 170, 56, 56);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = getPitTerrainHeight(x, z, benchCount);
    pos.setY(i, h + 0.32);

    const dx = getPitTerrainHeight(x + 2, z, benchCount) - getPitTerrainHeight(x - 2, z, benchCount);
    const dz = getPitTerrainHeight(x, z + 2, benchCount) - getPitTerrainHeight(x, z - 2, benchCount);
    const slope = Math.hypot(dx, dz) / 4;

    if (slope > 0.65) tmpColor.setHex(0xef4444); // steep batter high risk
    else if (slope > 0.38) tmpColor.setHex(0xf59e0b); // moderate
    else tmpColor.setHex(0x10b981); // flat safe bench
    cols[i * 3] = tmpColor.r;
    cols[i * 3 + 1] = tmpColor.g;
    cols[i * 3 + 2] = tmpColor.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }),
  );
  grp.add(mesh);
  return grp;
}
