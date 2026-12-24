import * as THREE from 'three';
import { getPitTerrainHeight } from '../../simulation/engine';
import type { EquipmentUnit, MaterialType } from '../../types/mine';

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
  catYellow: THREE.MeshStandardMaterial;
  catYellowDark: THREE.MeshStandardMaterial;
  catYellowDusty: THREE.MeshStandardMaterial;
  steelDark: THREE.MeshStandardMaterial;
  steelMid: THREE.MeshStandardMaterial;
  steelRust: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  cabGlass: THREE.MeshStandardMaterial;
  headlight: THREE.MeshStandardMaterial;
  headlightCone: THREE.MeshBasicMaterial;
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
  tankWhite: THREE.MeshStandardMaterial;
  oreHigh: THREE.MeshStandardMaterial;
  oreLow: THREE.MeshStandardMaterial;
  overburden: THREE.MeshStandardMaterial;
  topsoil: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  selectionRing: THREE.MeshBasicMaterial;
}

export function createSharedMaterials(
  shadowTex: THREE.CanvasTexture,
  hazardTex: THREE.CanvasTexture,
): SharedEquipmentMaterials {
  return {
    catYellow: new THREE.MeshStandardMaterial({ color: 0xe2a01b, roughness: 0.44, metalness: 0.28 }),
    catYellowDark: new THREE.MeshStandardMaterial({ color: 0xa47111, roughness: 0.58, metalness: 0.22 }),
    catYellowDusty: new THREE.MeshStandardMaterial({ color: 0xbd8e32, roughness: 0.72, metalness: 0.16 }),
    steelDark: new THREE.MeshStandardMaterial({ color: 0x1e2630, roughness: 0.54, metalness: 0.72 }),
    steelMid: new THREE.MeshStandardMaterial({ color: 0x4b5866, roughness: 0.4, metalness: 0.75 }),
    steelRust: new THREE.MeshStandardMaterial({ color: 0x5c4334, roughness: 0.85, metalness: 0.32 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.14, metalness: 0.94 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x171b20, roughness: 0.94, metalness: 0.04 }),
    cabGlass: new THREE.MeshStandardMaterial({ color: 0x122233, roughness: 0.09, metalness: 0.86 }),
    headlight: new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfef08a, emissiveIntensity: 2.0, roughness: 0.15 }),
    headlightCone: new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    taillight: new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0x991b1b, emissiveIntensity: 0.65, roughness: 0.35 }),
    brakeLight: new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xef4444, emissiveIntensity: 2.6, roughness: 0.2 }),
    beaconAmber: new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 2.2, roughness: 0.2 }),
    beaconBlue: new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x2563eb, emissiveIntensity: 2.0, roughness: 0.2 }),
    beaconRed: new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 2.2, roughness: 0.2 }),
    hazardStripe: new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.6, metalness: 0.18 }),
    concrete: new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.9, metalness: 0.04 }),
    haulRoad: new THREE.MeshStandardMaterial({ color: 0x4a4239, roughness: 0.95, metalness: 0.03 }),
    bermDirt: new THREE.MeshStandardMaterial({ color: 0x625444, roughness: 0.96, metalness: 0.02 }),
    roofMetal: new THREE.MeshStandardMaterial({ color: 0x2c3642, roughness: 0.52, metalness: 0.56 }),
    tankWhite: new THREE.MeshStandardMaterial({ color: 0xaab8c7, roughness: 0.44, metalness: 0.38 }),
    oreHigh: new THREE.MeshStandardMaterial({ color: 0x3d3830, roughness: 0.95, metalness: 0.08 }),
    oreLow: new THREE.MeshStandardMaterial({ color: 0x5c5446, roughness: 0.95, metalness: 0.04 }),
    overburden: new THREE.MeshStandardMaterial({ color: 0x766147, roughness: 0.96, metalness: 0.02 }),
    topsoil: new THREE.MeshStandardMaterial({ color: 0x524432, roughness: 0.96, metalness: 0.02 }),
    contactShadow: new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.65, depthWrite: false }),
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

// Helper: heavy mining wheel with tread band, rim, and hub cap
function addMiningWheel(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  radius: number,
  width: number,
  mats: SharedEquipmentMaterials,
) {
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, mats.rubber);
  tire.position.set(x, y, z);
  tire.castShadow = true;
  parent.add(tire);

  const rimGeo = new THREE.CylinderGeometry(radius * 0.54, radius * 0.54, width + 0.04, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, mats.catYellowDark);
  rim.position.set(x, y, z);
  parent.add(rim);

  const hubGeo = new THREE.CylinderGeometry(radius * 0.25, radius * 0.25, width + 0.08, 10);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, mats.steelDark);
  hub.position.set(x, y, z);
  parent.add(hub);
}

// Composite Brutal-Detail Haul Truck (CAT 793F / Komatsu 930E class, faces +Z)
export function createHaulTruckMesh(
  unit: EquipmentUnit,
  mats: SharedEquipmentMaterials,
): THREE.Group {
  const group = new THREE.Group();
  group.name = unit.id;
  group.userData = { entityType: 'equipment', entityId: unit.id };

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(3.45, 22), mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  group.add(shadow);

  const ring = new THREE.Mesh(new THREE.RingGeometry(3.35, 3.82, 36), mats.selectionRing);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.09;
  ring.visible = false;
  group.add(ring);

  // 6 heavy mining wheels (front 2 + dual rear 4)
  addMiningWheel(group, -1.48, 0.94, 1.9, 0.94, 0.72, mats);
  addMiningWheel(group, 1.48, 0.94, 1.9, 0.94, 0.72, mats);
  addMiningWheel(group, -1.68, 0.94, -1.35, 0.94, 0.68, mats);
  addMiningWheel(group, 1.68, 0.94, -1.35, 0.94, 0.68, mats);
  addMiningWheel(group, -1.06, 0.94, -1.35, 0.94, 0.64, mats);
  addMiningWheel(group, 1.06, 0.94, -1.35, 0.94, 0.64, mats);

  // Twin frame rails + fuel tank + air tank mounted between axles
  [-0.78, 0.78].forEach((fx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.62, 5.2), mats.steelDark);
    rail.position.set(fx, 1.08, 0.25);
    rail.castShadow = true;
    group.add(rail);
  });
  const fuelTank = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.65, 10), mats.steelMid);
  fuelTank.rotation.x = Math.PI / 2;
  fuelTank.position.set(1.38, 1.05, 0.35);
  group.add(fuelTank);

  // Rear differential & axle housing + mudflaps
  const rearAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 3.0, 10), mats.steelDark);
  rearAxle.rotation.z = Math.PI / 2;
  rearAxle.position.set(0, 0.94, -1.35);
  group.add(rearAxle);

  [-1.38, 1.38].forEach((mx) => {
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.58, 0.08), mats.rubber);
    flap.position.set(mx, 0.75, -2.18);
    group.add(flap);
  });

  // Heavy front bumper with hazard chevron strip & tow hooks
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.62, 0.52), mats.steelDark);
  bumper.position.set(0, 1.06, 2.86);
  group.add(bumper);
  const bumperStrip = new THREE.Mesh(new THREE.BoxGeometry(3.46, 0.18, 0.06), mats.hazardStripe);
  bumperStrip.position.set(0, 0.92, 3.12);
  group.add(bumperStrip);

  // Engine hood, radiator grille louvers, front deck & handrails
  const hood = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.18, 1.98), mats.catYellow);
  hood.position.set(0, 1.92, 1.84);
  hood.castShadow = true;
  group.add(hood);

  const grilleFrame = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.92, 0.16), mats.steelDark);
  grilleFrame.position.set(0, 1.92, 2.82);
  group.add(grilleFrame);
  for (let i = 0; i < 4; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.08, 0.06), mats.steelMid);
    slat.position.set(0, 1.62 + i * 0.2, 2.91);
    group.add(slat);
  }

  // Front catwalk deck + safety handrails + diagonal boarding ladder
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.48, 0.14, 0.85), mats.steelMid);
  deck.position.set(0, 2.46, 2.66);
  group.add(deck);
  const railBar = new THREE.Mesh(new THREE.BoxGeometry(3.48, 0.08, 0.08), mats.catYellow);
  railBar.position.set(0, 2.92, 3.04);
  group.add(railBar);
  [-1.68, -0.8, 0.8, 1.68].forEach((px) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.48, 0.07), mats.catYellow);
    post.position.set(px, 2.7, 3.04);
    group.add(post);
  });
  const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.55, 0.08), mats.steelMid);
  ladder.position.set(1.22, 1.72, 2.95);
  ladder.rotation.z = -0.35;
  group.add(ladder);

  // Headlights + volumetric additive headlight cones pointing forward (+Z)
  const headGeo = new THREE.BoxGeometry(0.36, 0.2, 0.08);
  const coneGeo = new THREE.ConeGeometry(1.45, 9.6, 14, 1, true);
  coneGeo.rotateX(-Math.PI / 2);
  coneGeo.translate(0, 0, 4.8);
  const headlightCones: THREE.Mesh[] = [];
  const brakeLights: THREE.Mesh[] = [];

  [-1.2, 1.2].forEach((hx) => {
    const hl = new THREE.Mesh(headGeo, mats.headlight);
    hl.position.set(hx, 1.18, 3.12);
    group.add(hl);

    const cone = new THREE.Mesh(coneGeo, mats.headlightCone);
    cone.position.set(hx, 1.15, 3.16);
    cone.rotation.x = 0.09; // angled gently toward road surface
    group.add(cone);
    headlightCones.push(cone);

    const tl = new THREE.Mesh(headGeo, mats.taillight.clone());
    tl.position.set(hx, 1.12, -2.38);
    group.add(tl);
    brakeLights.push(tl);
  });

  // Offset ROPS operator cab, reflective glass, side mirrors & flashing amber beacon
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.22, 1.12, 1.38), mats.catYellow);
  cab.position.set(-0.68, 3.02, 1.82);
  cab.castShadow = true;
  group.add(cab);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.6, 1.42), mats.cabGlass);
  windshield.position.set(-0.68, 3.08, 1.83);
  group.add(windshield);

  // Side mirror booms
  [-1.42, 1.42].forEach((mx) => {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.08), mats.steelDark);
    mirror.position.set(mx, 2.88, 2.65);
    group.add(mirror);
  });

  // Roof amber safety beacon + telemetry whip antenna
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.24, 10), mats.beaconAmber);
  beacon.position.set(-0.68, 3.7, 1.82);
  group.add(beacon);

  const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 1.8, 6), mats.chrome);
  whip.position.set(1.55, 3.4, 2.5);
  group.add(whip);

  // Twin vertical exhaust stacks with curved tips
  const stackGeo = new THREE.CylinderGeometry(0.09, 0.1, 1.45, 8);
  [-1.02, 1.02].forEach((sx) => {
    const st = new THREE.Mesh(stackGeo, mats.steelMid);
    st.position.set(sx, 2.88, 0.92);
    group.add(st);
  });

  // Dual telescoping hydraulic hoist cylinders (animated with bed tilt!)
  const hoistGeo = new THREE.CylinderGeometry(0.13, 0.15, 1.8, 8);
  const hoists: THREE.Mesh[] = [];
  [-0.75, 0.75].forEach((hx) => {
    const cyl = new THREE.Mesh(hoistGeo, mats.chrome);
    cyl.position.set(hx, 1.85, 0.65);
    cyl.rotation.x = 0.22;
    group.add(cyl);
    hoists.push(cyl);
  });

  // Articulated ribbed dump bed (pivots at rear axle)
  const bedPivot = new THREE.Group();
  bedPivot.position.set(0, 1.4, -1.92);

  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(3.48, 0.36, 4.48), mats.catYellowDusty);
  bedFloor.position.set(0, 0.25, 1.5);
  bedFloor.castShadow = true;
  bedPivot.add(bedFloor);

  // Sloped tailgate chute
  const chute = new THREE.Mesh(new THREE.BoxGeometry(3.42, 0.28, 0.85), mats.steelDark);
  chute.position.set(0, 0.42, -0.82);
  chute.rotation.x = -0.35;
  bedPivot.add(chute);

  // Heavy side walls + 5 external structural vertical stiffener ribs each side
  const sideGeo = new THREE.BoxGeometry(0.28, 1.52, 4.38);
  const ribGeo = new THREE.BoxGeometry(0.12, 1.42, 0.2);
  [-1.6, 1.6].forEach((sx) => {
    const side = new THREE.Mesh(sideGeo, mats.catYellow);
    side.position.set(sx, 1.04, 1.48);
    side.castShadow = true;
    bedPivot.add(side);
    const dir = sx > 0 ? 0.18 : -0.18;
    for (let r = 0; r < 5; r++) {
      const rib = new THREE.Mesh(ribGeo, mats.catYellowDark);
      rib.position.set(sx + dir, 1.02, -0.2 + r * 0.84);
      bedPivot.add(rib);
    }
  });

  // Headboard + reinforced cab canopy visor
  const headboard = new THREE.Mesh(new THREE.BoxGeometry(3.48, 1.98, 0.32), mats.catYellow);
  headboard.position.set(0, 1.24, 3.64);
  bedPivot.add(headboard);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.52, 0.2, 1.65), mats.catYellow);
  canopy.position.set(0, 2.3, 4.3);
  canopy.rotation.x = -0.07;
  bedPivot.add(canopy);

  // Rear bed numeric unit marker band
  const bedBand = new THREE.Mesh(new THREE.BoxGeometry(3.56, 0.2, 0.65), mats.steelDark);
  bedBand.position.set(0, 1.38, -0.45);
  bedPivot.add(bedBand);

  // Payload ore mound inside bed (scales smoothly during shovel loading passes!)
  const payloadGeo = new THREE.DodecahedronGeometry(1.55, 1);
  payloadGeo.scale(1.02, 0.56, 1.48);
  const payload = new THREE.Mesh(payloadGeo, getPayloadMat(mats, unit.material));
  payload.position.set(0, 1.35, 1.48);
  bedPivot.add(payload);

  group.add(bedPivot);

  group.userData = {
    ...group.userData,
    bedPivot,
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

// Composite Hydraulic Mining Shovel / Excavator (PC2000 / EX2600 class, faces +Z)
export function createExcavatorMesh(
  unit: EquipmentUnit,
  mats: SharedEquipmentMaterials,
): THREE.Group {
  const group = new THREE.Group();
  group.name = unit.id;
  group.userData = { entityType: 'equipment', entityId: unit.id };

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(4.6, 24), mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  group.add(shadow);

  const ring = new THREE.Mesh(new THREE.RingGeometry(4.35, 4.85, 36), mats.selectionRing);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.09;
  ring.visible = false;
  group.add(ring);

  // Twin heavy crawler tracks with front idler & rear sprocket wheels
  const trackGeo = new THREE.BoxGeometry(1.12, 1.18, 5.65);
  const sprocketGeo = new THREE.CylinderGeometry(0.58, 0.58, 1.16, 12);
  sprocketGeo.rotateZ(Math.PI / 2);
  [-1.82, 1.82].forEach((tx) => {
    const track = new THREE.Mesh(trackGeo, mats.rubber);
    track.position.set(tx, 0.59, 0);
    track.castShadow = true;
    group.add(track);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.78, 5.0), mats.steelDark);
    frame.position.set(tx, 0.59, 0);
    group.add(frame);
    [-2.55, 2.55].forEach((sz) => {
      const sp = new THREE.Mesh(sprocketGeo, mats.steelMid);
      sp.position.set(tx, 0.59, sz);
      group.add(sp);
    });
  });

  // Carbody & slew ring
  const carbody = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.68, 3.2), mats.steelDark);
  carbody.position.set(0, 0.92, 0);
  group.add(carbody);
  const slewRing = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.52, 0.48, 20), mats.steelMid);
  slewRing.position.set(0, 1.4, 0);
  group.add(slewRing);

  // Slewing upper house turret
  const turret = new THREE.Group();
  turret.position.set(0, 1.62, 0);

  const body = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.02, 5.05), mats.catYellow);
  body.position.set(0, 1.01, -0.5);
  body.castShadow = true;
  turret.add(body);

  // Chamfered heavy counterweight with hazard stripe band
  const counterweight = new THREE.Mesh(new THREE.BoxGeometry(3.72, 1.68, 1.25), mats.steelDark);
  counterweight.position.set(0, 0.92, -3.25);
  counterweight.castShadow = true;
  turret.add(counterweight);
  const cwStripe = new THREE.Mesh(new THREE.BoxGeometry(3.74, 0.24, 0.08), mats.hazardStripe);
  cwStripe.position.set(0, 0.58, -3.88);
  turret.add(cwStripe);

  // Side radiator louvers + exhaust stacks + roof AC module
  [-1.83, 1.83].forEach((lx) => {
    const louver = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.82, 2.2), mats.steelMid);
    louver.position.set(lx, 1.08, -1.25);
    turret.add(louver);
  });
  [-0.75, 0.75].forEach((ex) => {
    const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.85, 8), mats.steelDark);
    exh.position.set(ex, 2.4, -1.8);
    turret.add(exh);
  });
  const acUnit = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.35, 0.9), mats.tankWhite);
  acUnit.position.set(0.75, 2.2, -0.35);
  turret.add(acUnit);

  // Catwalk railing along upper deck
  const catRail = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.07, 0.07), mats.catYellowDark);
  catRail.position.set(0, 2.38, -2.85);
  turret.add(catRail);

  // Elevated operator cab with glass & guard cage
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.85, 1.88), mats.catYellow);
  cab.position.set(-1.22, 2.28, 1.42);
  cab.castShadow = true;
  turret.add(cab);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.12, 1.92), mats.cabGlass);
  glass.position.set(-1.22, 2.46, 1.44);
  turret.add(glass);

  // Boom pivot
  const boom = new THREE.Group();
  boom.position.set(0.38, 1.42, 1.25);

  const boomArm = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.24, 6.4), mats.catYellow);
  boomArm.position.set(0, 1.95, 2.65);
  boomArm.rotation.x = -0.62;
  boomArm.castShadow = true;
  boom.add(boomArm);

  // Dual chrome hydraulic boom lift cylinders
  const cylGeo = new THREE.CylinderGeometry(0.15, 0.16, 3.2, 8);
  [-0.58, 0.58].forEach((cx) => {
    const cyl = new THREE.Mesh(cylGeo, mats.chrome);
    cyl.position.set(cx, 0.92, 1.48);
    cyl.rotation.x = -0.58;
    boom.add(cyl);
  });

  // Stick pivot + hydraulic ram
  const stick = new THREE.Group();
  stick.position.set(0, 3.72, 5.25);

  const stickArm = new THREE.Mesh(new THREE.BoxGeometry(0.8, 4.25, 0.9), mats.catYellowDark);
  stickArm.position.set(0, -1.7, 0.62);
  stickArm.rotation.x = -0.32;
  stickArm.castShadow = true;
  stick.add(stickArm);

  const stickCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.2, 8), mats.chrome);
  stickCyl.position.set(0, -0.35, -0.15);
  stickCyl.rotation.x = -0.42;
  stick.add(stickCyl);

  // Heavy digging bucket with lip & 5 teeth
  const bucket = new THREE.Group();
  bucket.position.set(0, -3.55, 1.22);

  const bucketBody = new THREE.Mesh(new THREE.BoxGeometry(2.08, 1.32, 1.65), mats.steelDark);
  bucketBody.position.set(0, -0.36, 0.58);
  bucketBody.castShadow = true;
  bucket.add(bucketBody);

  const lip = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.24, 0.62), mats.steelMid);
  lip.position.set(0, -0.88, 1.3);
  bucket.add(lip);

  for (let t = -2; t <= 2; t++) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.42, 6), mats.chrome);
    tooth.rotation.x = Math.PI / 2;
    tooth.position.set(t * 0.4, -0.88, 1.72);
    bucket.add(tooth);
  }

  stick.add(bucket);
  boom.add(stick);
  turret.add(boom);

  // Top rotating beacon + forward work lights
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.26, 10), mats.beaconBlue);
  beacon.position.set(-1.22, 3.32, 1.42);
  turret.add(beacon);

  const wl = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.12), mats.headlight);
  wl.position.set(-1.22, 3.12, 2.38);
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

// Composite Track Dozer (D10T / D155 class)
export function createDozerMesh(unit: EquipmentUnit, mats: SharedEquipmentMaterials): THREE.Group {
  const group = new THREE.Group();
  group.name = unit.id;
  group.userData = { entityType: 'equipment', entityId: unit.id };

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(2.8, 18), mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  group.add(shadow);

  const ring = new THREE.Mesh(new THREE.RingGeometry(2.6, 2.98, 28), mats.selectionRing);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  ring.visible = false;
  group.add(ring);

  [-1.08, 1.08].forEach((tx) => {
    const track = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.94, 3.75), mats.rubber);
    track.position.set(tx, 0.47, 0);
    track.castShadow = true;
    group.add(track);
  });

  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.56, 1.28, 2.48), mats.catYellow);
  hood.position.set(0, 1.18, 0.35);
  hood.castShadow = true;
  group.add(hood);

  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.1, 8), mats.steelDark);
  exhaust.position.set(0.45, 2.25, 0.85);
  group.add(exhaust);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.18, 1.28), mats.steelDark);
  cab.position.set(0, 1.94, -0.75);
  group.add(cab);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.74, 1.32), mats.cabGlass);
  glass.position.set(0, 1.96, -0.75);
  group.add(glass);

  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.18, 8), mats.beaconAmber);
  beacon.position.set(0, 2.62, -0.75);
  group.add(beacon);

  // Rear single-shank ripper
  const ripperFrame = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.25, 0.85), mats.steelDark);
  ripperFrame.position.set(0, 0.88, -2.05);
  group.add(ripperFrame);
  const shank = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.88, 0.26), mats.steelMid);
  shank.position.set(0, 0.52, -2.35);
  shank.rotation.x = 0.22;
  group.add(shank);

  // Push arms + angled blade + lift cylinders
  [-1.28, 1.28].forEach((ax) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 2.15), mats.steelDark);
    arm.position.set(ax, 0.55, 1.48);
    group.add(arm);
  });
  [-0.55, 0.55].forEach((cx) => {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.5, 6), mats.chrome);
    cyl.position.set(cx, 1.15, 1.85);
    cyl.rotation.x = 0.55;
    group.add(cyl);
  });
  const blade = new THREE.Mesh(new THREE.BoxGeometry(3.65, 1.3, 0.34), mats.catYellowDark);
  blade.position.set(0, 0.74, 2.52);
  blade.rotation.x = 0.14;
  blade.castShadow = true;
  group.add(blade);

  group.userData = { ...group.userData, selectionRing: ring, beacon };
  group.scale.setScalar(1.06);
  return group;
}

// Composite Motor Grader (Cat 16M class)
export function createGraderMesh(unit: EquipmentUnit, mats: SharedEquipmentMaterials): THREE.Group {
  const group = new THREE.Group();
  group.name = unit.id;
  group.userData = { entityType: 'equipment', entityId: unit.id };

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(2.9, 18), mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  group.add(shadow);

  const ring = new THREE.Mesh(new THREE.RingGeometry(2.75, 3.12, 28), mats.selectionRing);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  ring.visible = false;
  group.add(ring);

  const wPos: [number, number, number][] = [
    [-0.95, 0.56, 2.3], [0.95, 0.56, 2.3],
    [-1.04, 0.56, -0.88], [1.04, 0.56, -0.88],
    [-1.04, 0.56, -2.08], [1.04, 0.56, -2.08],
  ];
  for (const [wx, wy, wz] of wPos) addMiningWheel(group, wx, wy, wz, 0.56, 0.4, mats);

  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.52, 4.75), mats.catYellow);
  spine.position.set(0, 1.38, 0.25);
  group.add(spine);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.48, 1.38), mats.cabGlass);
  cab.position.set(0, 1.98, -0.4);
  group.add(cab);

  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.18, 8), mats.beaconAmber);
  beacon.position.set(0, 2.82, -0.4);
  group.add(beacon);

  const engine = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.12, 1.94), mats.catYellow);
  engine.position.set(0, 1.32, -1.88);
  group.add(engine);

  const circle = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.16, 12), mats.steelDark);
  circle.position.set(0, 0.85, 0.75);
  group.add(circle);

  const blade = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.54, 0.2), mats.steelMid);
  blade.position.set(0, 0.48, 0.72);
  blade.rotation.y = 0.28;
  group.add(blade);

  group.userData = { ...group.userData, selectionRing: ring, beacon };
  group.scale.setScalar(1.06);
  return group;
}

// Composite Water / Support Tanker Truck
export function createSupportTankerMesh(unit: EquipmentUnit, mats: SharedEquipmentMaterials): THREE.Group {
  const group = new THREE.Group();
  group.name = unit.id;
  group.userData = { entityType: 'equipment', entityId: unit.id };

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(2.8, 18), mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  group.add(shadow);

  const ring = new THREE.Mesh(new THREE.RingGeometry(2.65, 3.02, 28), mats.selectionRing);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  ring.visible = false;
  group.add(ring);

  [[-1.2, 0.7, 1.55], [1.2, 0.7, 1.55], [-1.2, 0.7, -1.35], [1.2, 0.7, -1.35]].forEach(([x, y, z]) =>
    addMiningWheel(group, x, y, z, 0.7, 0.54, mats),
  );

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.42, 4.55), mats.steelDark);
  chassis.position.set(0, 0.88, 0.0);
  group.add(chassis);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.86, 1.18, 1.38), mats.tankWhite);
  cab.position.set(0, 1.58, 1.58);
  group.add(cab);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.54, 1.42), mats.cabGlass);
  windshield.position.set(0, 1.7, 1.58);
  group.add(windshield);

  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.08, 3.2, 18), mats.tankWhite);
  tank.rotation.x = Math.PI / 2;
  tank.position.set(0, 1.94, -0.78);
  tank.castShadow = true;
  group.add(tank);

  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.11, 1.11, 0.44, 18), mats.beaconBlue);
  stripe.rotation.x = Math.PI / 2;
  stripe.position.set(0, 1.94, -0.78);
  group.add(stripe);

  // Rear dust suppression spray bar
  const sprayBar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.8, 8), mats.steelMid);
  sprayBar.rotation.z = Math.PI / 2;
  sprayBar.position.set(0, 0.65, -2.55);
  group.add(sprayBar);

  group.userData = { ...group.userData, selectionRing: ring };
  group.scale.setScalar(1.06);
  return group;
}

// Industrial mine infrastructure: Crusher + Conveyor w/ Ore Lumps + Workshop + Fuel Farm + Control Tower + Drill & Blast Bench + Light Masts
export function createMineInfrastructure(
  mats: SharedEquipmentMaterials,
  benchCount = 6,
): { group: THREE.Group; conveyorLumps: THREE.Mesh[]; lampHeads: THREE.Mesh[]; radarDish: THREE.Object3D } {
  const infra = new THREE.Group();
  const conveyorLumps: THREE.Mesh[] = [];
  const lampHeads: THREE.Mesh[] = [];

  // 1. Primary Gyratory Crusher & Overland Conveyor at (64, 14, -34)
  const crusherGroup = new THREE.Group();
  crusherGroup.position.set(64, 14.0, -34);

  const pad = new THREE.Mesh(new THREE.BoxGeometry(22, 0.55, 20), mats.concrete);
  pad.position.y = 0.25;
  pad.receiveShadow = true;
  crusherGroup.add(pad);

  // Hazard retaining dump wall around hopper
  const dumpWall = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.35, 0.55), mats.hazardStripe);
  dumpWall.position.set(-2, 0.9, 4.4);
  crusherGroup.add(dumpWall);

  const hopper = new THREE.Mesh(new THREE.CylinderGeometry(5.1, 2.6, 4.8, 8), mats.steelMid);
  hopper.position.set(-2, 2.9, 0);
  hopper.castShadow = true;
  crusherGroup.add(hopper);

  const crusherHouse = new THREE.Mesh(new THREE.BoxGeometry(7.6, 6.5, 6.5), mats.steelDark);
  crusherHouse.position.set(4.8, 3.25, 0);
  crusherHouse.castShadow = true;
  crusherGroup.add(crusherHouse);

  const dustHood = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 4.2), mats.roofMetal);
  dustHood.position.set(-2, 6.2, 0);
  crusherGroup.add(dustHood);

  // Inclined overland conveyor truss + animated ore lumps
  const convPivot = new THREE.Group();
  convPivot.position.set(6.5, 3.5, 0);
  convPivot.rotation.y = 0.22;
  convPivot.rotation.z = 0.22;

  const conveyorGallery = new THREE.Mesh(new THREE.BoxGeometry(22, 1.4, 2.0), mats.steelMid);
  conveyorGallery.position.set(10.5, 0, 0);
  convPivot.add(conveyorGallery);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(21.6, 0.16, 1.25), mats.rubber);
  belt.position.set(10.5, 0.78, 0);
  convPivot.add(belt);

  const lumpGeo = new THREE.DodecahedronGeometry(0.45, 0);
  for (let i = 0; i < 6; i++) {
    const lump = new THREE.Mesh(lumpGeo, mats.oreHigh);
    lump.position.set(i * 3.4, 1.05, 0);
    lump.userData = { t: i / 6 };
    convPivot.add(lump);
    conveyorLumps.push(lump);
  }
  crusherGroup.add(convPivot);

  // Surge silo + radial stacker
  const silo = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 4.0, 13.0, 18), mats.tankWhite);
  silo.position.set(27.5, 6.7, -5.0);
  silo.castShadow = true;
  crusherGroup.add(silo);
  const siloRoof = new THREE.Mesh(new THREE.ConeGeometry(4.3, 2.4, 18), mats.roofMetal);
  siloRoof.position.set(27.5, 14.3, -5.0);
  crusherGroup.add(siloRoof);

  infra.add(crusherGroup);

  // 2. Maintenance Workshop & Fuel Farm at (-68, 14.0, -32)
  const wsGroup = new THREE.Group();
  wsGroup.position.set(-68, 14.0, -32);

  const wsPad = new THREE.Mesh(new THREE.BoxGeometry(32, 0.55, 25), mats.concrete);
  wsPad.position.y = 0.25;
  wsPad.receiveShadow = true;
  wsGroup.add(wsPad);

  const hangar = new THREE.Mesh(new THREE.BoxGeometry(16.5, 6.8, 11.4), mats.steelDark);
  hangar.position.set(-3.2, 3.6, -2.0);
  hangar.castShadow = true;
  wsGroup.add(hangar);

  const hangarRoof = new THREE.Mesh(new THREE.BoxGeometry(17.4, 0.65, 12.2), mats.roofMetal);
  hangarRoof.position.set(-3.2, 7.2, -2.0);
  wsGroup.add(hangarRoof);

  [-7.2, -3.2, 0.8].forEach((bx) => {
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.9, 4.5, 0.22), mats.steelMid);
    door.position.set(bx, 2.45, 3.72);
    wsGroup.add(door);
    const doorHead = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.35, 0.25), mats.hazardStripe);
    doorHead.position.set(bx, 4.88, 3.72);
    wsGroup.add(doorHead);
  });

  // Fuel farm with bund containment wall
  const bund = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.85, 6.2), mats.concrete);
  bund.position.set(10.2, 0.65, -4.0);
  wsGroup.add(bund);
  [8.2, 11.8].forEach((tx, idx) => {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 5.2 + idx * 0.6, 16), mats.tankWhite);
    tank.position.set(tx, 3.2 + idx * 0.3, -4.0);
    tank.castShadow = true;
    wsGroup.add(tank);
  });

  // Dispatch control tower with rotating radar dish
  const towerStem = new THREE.Mesh(new THREE.BoxGeometry(3.4, 8.6, 3.4), mats.concrete);
  towerStem.position.set(9.8, 4.3, 6.2);
  towerStem.castShadow = true;
  wsGroup.add(towerStem);
  const towerCab = new THREE.Mesh(new THREE.BoxGeometry(5.0, 2.7, 5.0), mats.cabGlass);
  towerCab.position.set(9.8, 9.6, 6.2);
  wsGroup.add(towerCab);
  const towerCap = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.48, 5.5), mats.roofMetal);
  towerCap.position.set(9.8, 11.15, 6.2);
  wsGroup.add(towerCap);
  const towerMast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.4, 6), mats.chrome);
  towerMast.position.set(9.8, 13.0, 6.2);
  wsGroup.add(towerMast);
  const towerBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 10), mats.beaconRed);
  towerBeacon.position.set(9.8, 14.8, 6.2);
  wsGroup.add(towerBeacon);

  const radarDish = new THREE.Group();
  radarDish.position.set(11.3, 11.9, 6.2);
  const dish = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.25, 0.28), mats.chrome);
  radarDish.add(dish);
  wsGroup.add(radarDish);

  infra.add(wsGroup);

  // 3. Perimeter ROM & Waste Stockpile Mounds
  const pileA = new THREE.Mesh(new THREE.ConeGeometry(8.8, 4.8, 12), mats.oreLow);
  pileA.position.set(-74, 15.8, 30);
  pileA.scale.set(1.18, 0.85, 1.0);
  infra.add(pileA);

  const pileB = new THREE.Mesh(new THREE.ConeGeometry(9.8, 5.2, 12), mats.overburden);
  pileB.position.set(82, 16.5, 22);
  pileB.scale.set(1.18, 0.8, 1.08);
  infra.add(pileB);

  const pileC = new THREE.Mesh(new THREE.ConeGeometry(7.2, 4.0, 10), mats.oreHigh);
  pileC.position.set(58, 15.6, -50);
  infra.add(pileC);

  // 4. Rotary Blast Hole Drill Rig near North-West Upper Bench
  const drX = -26;
  const drZ = -26;
  const drY = getPitTerrainHeight(drX, drZ, benchCount);
  const drillGroup = new THREE.Group();
  drillGroup.position.set(drX, drY, drZ);
  const drBase = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 5.0), mats.catYellow);
  drBase.position.y = 1.0;
  drBase.castShadow = true;
  drillGroup.add(drBase);
  const drCab = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.5), mats.cabGlass);
  drCab.position.set(-0.6, 2.2, 1.1);
  drillGroup.add(drCab);
  const drMast = new THREE.Mesh(new THREE.BoxGeometry(0.65, 11.5, 0.65), mats.steelMid);
  drMast.position.set(0.4, 6.2, -1.6);
  drMast.castShadow = true;
  drillGroup.add(drMast);
  const drTopLight = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), mats.beaconAmber);
  drTopLight.position.set(0.4, 12.1, -1.6);
  drillGroup.add(drTopLight);
  infra.add(drillGroup);

  // 5. Perimeter site floodlight masts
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
  for (const [mx, my, mz] of mastCoords) {
    const pole = new THREE.Mesh(poleGeo, mats.steelMid);
    pole.position.set(mx, my + 4.6, mz);
    infra.add(pole);
    const lamp = new THREE.Mesh(lampGeo, mats.headlight);
    lamp.position.set(mx, my + 9.3, mz);
    infra.add(lamp);
    lampHeads.push(lamp);
  }

  return { group: infra, conveyorLumps, lampHeads, radarDish };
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
