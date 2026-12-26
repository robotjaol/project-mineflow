import * as THREE from 'three';
import type { SharedEquipmentMaterials } from './mineGeometry';

// Shared geometry cache so instanced/reused sub-assemblies keep draw memory tight
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitCyl8 = new THREE.CylinderGeometry(1, 1, 1, 8);
const unitCyl12 = new THREE.CylinderGeometry(1, 1, 1, 12);

// Create crisp painted serial/decal badge texture for heavy equipment sides
export function createUnitDecalTexture(unitId: string, accent = '#181c22'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 256, 64);
  // Subtle industrial amber trim border
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 256, 6);
  ctx.fillRect(0, 58, 256, 6);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(unitId, 128, 33);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Create industrial road/safety sign texture
export function createSignTexture(line1: string, line2: string, bg: string, fg: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 112, 112);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 36px sans-serif';
  ctx.fillText(line1, 64, 48);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(line2, 64, 86);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Rounded extruded plate along Z (thickness centered) with true beveled edges
export function createBeveledPlateGeometry(
  width: number,
  height: number,
  depth: number,
  bevel = 0.04,
): THREE.ExtrudeGeometry {
  const hw = width * 0.5 - bevel;
  const hh = height * 0.5 - bevel;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, depth - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

// High-detail lathe-profiled mining wheel with individual tread blocks, stepped rim, lug nuts & planetary hub
// Returns a pivot group whose local X-axis is the axle; rotate `spinGroup.rotation.x` for forward rolling!
export function createDetailedMiningWheel(
  radius: number,
  width: number,
  mats: SharedEquipmentMaterials,
  isDualOuter = false,
): { mount: THREE.Group; spinGroup: THREE.Group } {
  const mount = new THREE.Group();
  const spinGroup = new THREE.Group();

  // Lathe tire cross-section with bulged realistic sidewalls and flat tread crown
  const hw = width * 0.5;
  const rimR = radius * 0.54;
  const profile = [
    new THREE.Vector2(rimR, -hw * 0.84),
    new THREE.Vector2(radius * 0.72, -hw * 0.99),
    new THREE.Vector2(radius * 0.91, -hw * 0.96),
    new THREE.Vector2(radius * 0.985, -hw * 0.8),
    new THREE.Vector2(radius * 0.985, hw * 0.8),
    new THREE.Vector2(radius * 0.91, hw * 0.96),
    new THREE.Vector2(radius * 0.72, hw * 0.99),
    new THREE.Vector2(rimR, hw * 0.84),
  ];
  const tireGeo = new THREE.LatheGeometry(profile, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, mats.rubber);
  tire.castShadow = true;
  tire.receiveShadow = true;
  spinGroup.add(tire);

  // Raised individual radial tire tread lugs (chunky OTR mining lug geometry)
  const lugCount = radius >= 0.75 ? 16 : 12;
  const lugGeo = new THREE.BoxGeometry(width * 0.42, radius * 0.055, radius * 0.14);
  const lugs = new THREE.InstancedMesh(lugGeo, mats.rubber, lugCount * 2);
  const d = new THREE.Object3D();
  let idx = 0;
  for (let i = 0; i < lugCount; i++) {
    const a = (i / lugCount) * Math.PI * 2;
    const aOff = a + 0.11;
    // Left chevron lug
    d.position.set(-width * 0.21, Math.cos(a) * radius * 0.985, Math.sin(a) * radius * 0.985);
    d.rotation.set(-a, 0.28, 0);
    d.updateMatrix();
    lugs.setMatrixAt(idx++, d.matrix);
    // Right chevron lug (staggered)
    d.position.set(width * 0.21, Math.cos(aOff) * radius * 0.985, Math.sin(aOff) * radius * 0.985);
    d.rotation.set(-aOff, -0.28, 0);
    d.updateMatrix();
    lugs.setMatrixAt(idx++, d.matrix);
  }
  lugs.instanceMatrix.needsUpdate = true;
  lugs.computeBoundingSphere();
  spinGroup.add(lugs);

  // Stepped steel wheel rim bead flange
  const rimOuter = new THREE.Mesh(unitCyl12, mats.catYellowDark);
  rimOuter.scale.set(rimR * 1.03, width * 0.88, rimR * 1.03);
  rimOuter.rotation.z = Math.PI / 2;
  spinGroup.add(rimOuter);

  const beadRing = new THREE.Mesh(new THREE.TorusGeometry(rimR * 0.98, radius * 0.032, 6, 18), mats.steelMid);
  beadRing.rotation.y = Math.PI / 2;
  beadRing.position.x = isDualOuter ? width * 0.42 : width * 0.41;
  spinGroup.add(beadRing);
  const beadRingIn = beadRing.clone();
  beadRingIn.position.x = -width * 0.41;
  spinGroup.add(beadRingIn);

  // Recessed dark dish & planetary final-drive hub cap
  const dish = new THREE.Mesh(unitCyl12, mats.steelDark);
  dish.scale.set(rimR * 0.78, width * 0.72, rimR * 0.78);
  dish.rotation.z = Math.PI / 2;
  spinGroup.add(dish);

  const hub = new THREE.Mesh(unitCyl12, mats.steelDark);
  hub.scale.set(radius * 0.26, width * 0.98, radius * 0.26);
  hub.rotation.z = Math.PI / 2;
  spinGroup.add(hub);

  const hubCap = new THREE.Mesh(unitCyl8, mats.steelMid);
  hubCap.scale.set(radius * 0.16, width * 1.05, radius * 0.16);
  hubCap.rotation.z = Math.PI / 2;
  spinGroup.add(hubCap);

  // 10 chrome wheel lug nuts on outer rim circle
  const lugNutGeo = new THREE.CylinderGeometry(radius * 0.026, radius * 0.026, radius * 0.07, 6);
  lugNutGeo.rotateZ(Math.PI / 2);
  const nuts = new THREE.InstancedMesh(lugNutGeo, mats.chrome, 10);
  const nutX = (isDualOuter ? 1 : 1) * width * 0.45;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    d.position.set(nutX, Math.cos(a) * rimR * 0.68, Math.sin(a) * rimR * 0.68);
    d.rotation.set(0, 0, 0);
    d.scale.set(1, 1, 1);
    d.updateMatrix();
    nuts.setMatrixAt(i, d.matrix);
  }
  nuts.instanceMatrix.needsUpdate = true;
  nuts.computeBoundingSphere();
  spinGroup.add(nuts);

  mount.add(spinGroup);
  return { mount, spinGroup };
}

// Complete engineering-grade crawler track assembly with individual grouser track shoes, sprockets, idlers & rollers
export function createDetailedCrawlerTrack(
  length: number,
  height: number,
  width: number,
  mats: SharedEquipmentMaterials,
  highDrive = false,
): THREE.Group {
  const grp = new THREE.Group();
  const halfL = length * 0.5;
  const r = height * 0.46;
  const straightHalf = halfL - r;

  // Inner structural track frame beam with recessed side guard
  const frame = new THREE.Mesh(unitBox, mats.steelDark);
  frame.scale.set(width * 0.66, height * 0.52, length - r * 1.4);
  frame.position.y = height * 0.48;
  frame.castShadow = true;
  grp.add(frame);

  // Side rock-guard wear strip
  const guard = new THREE.Mesh(unitBox, mats.catYellowDark);
  guard.scale.set(width * 0.74, height * 0.14, length - r * 1.8);
  guard.position.y = height * 0.56;
  grp.add(guard);

  // Track tensioner cylinder inside front frame
  const tens = new THREE.Mesh(unitCyl8, mats.chrome);
  tens.rotation.x = Math.PI / 2;
  tens.scale.set(width * 0.11, r * 0.9, width * 0.11);
  tens.position.set(0, height * 0.52, straightHalf * 0.55);
  grp.add(tens);

  // Front idler wheel & rear drive sprocket (with teeth!)
  const wheelY = r + 0.04;
  [straightHalf, -straightHalf].forEach((wz, idx) => {
    const wh = new THREE.Mesh(unitCyl12, idx === 1 ? mats.steelDark : mats.steelMid);
    wh.rotation.z = Math.PI / 2;
    wh.scale.set(r * 0.86, width * 0.8, r * 0.86);
    wh.position.set(0, wheelY, wz);
    grp.add(wh);

    const hub = new THREE.Mesh(unitCyl8, mats.catYellowDark);
    hub.rotation.z = Math.PI / 2;
    hub.scale.set(r * 0.42, width * 0.92, r * 0.42);
    hub.position.set(0, wheelY, wz);
    grp.add(hub);
  });

  // Elevated CAT D10T style high-drive sprocket triangle!
  if (highDrive) {
    const hd = new THREE.Mesh(unitCyl12, mats.steelDark);
    hd.rotation.z = Math.PI / 2;
    hd.scale.set(r * 0.78, width * 0.84, r * 0.78);
    hd.position.set(0, height * 1.15, -length * 0.08);
    hd.castShadow = true;
    grp.add(hd);
    const hdHub = new THREE.Mesh(unitCyl8, mats.catYellowDark);
    hdHub.rotation.z = Math.PI / 2;
    hdHub.scale.set(r * 0.44, width * 0.98, r * 0.44);
    hdHub.position.set(0, height * 1.15, -length * 0.08);
    grp.add(hdHub);
  }

  // 5 bottom track rollers + 2 top carrier rollers
  const rollerR = r * 0.34;
  for (let i = 0; i < 5; i++) {
    const rz = -straightHalf * 0.76 + (i / 4) * straightHalf * 1.52;
    const rl = new THREE.Mesh(unitCyl8, mats.steelMid);
    rl.rotation.z = Math.PI / 2;
    rl.scale.set(rollerR, width * 0.82, rollerR);
    rl.position.set(0, rollerR + 0.08, rz);
    grp.add(rl);
  }
  if (!highDrive) {
    [-straightHalf * 0.45, straightHalf * 0.45].forEach((rz) => {
      const cr = new THREE.Mesh(unitCyl8, mats.steelMid);
      cr.rotation.z = Math.PI / 2;
      cr.scale.set(rollerR * 0.8, width * 0.78, rollerR * 0.8);
      cr.position.set(0, height - rollerR * 0.9, rz);
      grp.add(cr);
    });
  }

  // Individual instanced grouser track shoes wrapped cleanly around the track path
  const shoeGeo = new THREE.BoxGeometry(width, 0.075, 0.24);
  const pathPts: THREE.Vector3[] = [];
  if (highDrive) {
    pathPts.push(
      new THREE.Vector3(0, 0.04, straightHalf),
      new THREE.Vector3(0, 0.04, -straightHalf),
      new THREE.Vector3(0, wheelY, -halfL),
      new THREE.Vector3(0, height * 1.52, -length * 0.08),
      new THREE.Vector3(0, wheelY, halfL),
    );
  } else {
    pathPts.push(
      new THREE.Vector3(0, 0.04, straightHalf),
      new THREE.Vector3(0, 0.04, -straightHalf),
      new THREE.Vector3(0, wheelY, -halfL),
      new THREE.Vector3(0, height - 0.04, -straightHalf),
      new THREE.Vector3(0, height - 0.04, straightHalf),
      new THREE.Vector3(0, wheelY, halfL),
    );
  }
  const curve = new THREE.CatmullRomCurve3(pathPts, true, 'catmullrom', 0.28);
  const shoeCount = Math.max(26, Math.round(curve.getLength() / 0.3));
  const shoes = new THREE.InstancedMesh(shoeGeo, mats.steelDark, shoeCount);
  shoes.castShadow = true;
  shoes.receiveShadow = true;
  const d = new THREE.Object3D();
  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();
  for (let i = 0; i < shoeCount; i++) {
    const t = i / shoeCount;
    curve.getPointAt(t, p);
    curve.getTangentAt(t, tan);
    d.position.copy(p);
    d.rotation.set(Math.atan2(-tan.y, tan.z), 0, 0);
    d.scale.set(1, 1, 1);
    d.updateMatrix();
    shoes.setMatrixAt(i, d.matrix);
  }
  shoes.instanceMatrix.needsUpdate = true;
  shoes.computeBoundingSphere();
  grp.add(shoes);

  return grp;
}

// Curved flexible hydraulic hose tube between two points with natural gravity sag
export function addHydraulicHose(
  parent: THREE.Object3D,
  from: [number, number, number],
  mid: [number, number, number],
  to: [number, number, number],
  radius: number,
  mat: THREE.Material,
): void {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(...from),
    new THREE.Vector3(...mid),
    new THREE.Vector3(...to),
  ]);
  const geo = new THREE.TubeGeometry(curve, 10, radius, 5, false);
  const mesh = new THREE.Mesh(geo, mat);
  parent.add(mesh);
}

// Tubular safety handrail run between two 3D points (posts, top rail, mid rail)
export function addHandrailRun(
  parent: THREE.Object3D,
  p1: [number, number, number],
  p2: [number, number, number],
  height: number,
  posts: number,
  mat: THREE.Material,
  radius = 0.032,
): void {
  const a = new THREE.Vector3(...p1);
  const b = new THREE.Vector3(...p2);
  const len = a.distanceTo(b);
  if (len < 0.05) return;

  const mid = a.clone().add(b).multiplyScalar(0.5);
  const dir = b.clone().sub(a).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

  [height, height * 0.52].forEach((hy) => {
    const bar = new THREE.Mesh(unitCyl8, mat);
    bar.scale.set(radius, len, radius);
    bar.position.set(mid.x, mid.y + hy, mid.z);
    bar.quaternion.copy(q);
    parent.add(bar);
  });

  const pCount = Math.max(2, posts);
  for (let i = 0; i < pCount; i++) {
    const t = i / (pCount - 1);
    const px = THREE.MathUtils.lerp(a.x, b.x, t);
    const py = THREE.MathUtils.lerp(a.y, b.y, t);
    const pz = THREE.MathUtils.lerp(a.z, b.z, t);
    const post = new THREE.Mesh(unitCyl8, mat);
    post.scale.set(radius, height, radius);
    post.position.set(px, py + height * 0.5, pz);
    parent.add(post);
  }
}

// Structural steel H-beam vertical column
export function addSteelColumn(
  parent: THREE.Object3D,
  x: number,
  yBottom: number,
  z: number,
  height: number,
  size: number,
  mat: THREE.Material,
): void {
  const col = new THREE.Mesh(unitBox, mat);
  col.scale.set(size, height, size);
  col.position.set(x, yBottom + height * 0.5, z);
  col.castShadow = true;
  col.receiveShadow = true;
  parent.add(col);
}

// Create ribbed ISO shipping container for maintenance yard storytelling
function createShippingContainer(
  colorHex: number,
  length: number,
  width: number,
  height: number,
  mats: SharedEquipmentMaterials,
): THREE.Group {
  const grp = new THREE.Group();
  const shellMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    map: mats.roofMetal.map,
    normalMap: mats.roofMetal.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.62,
    metalness: 0.42,
  });
  const body = new THREE.Mesh(unitBox, shellMat);
  body.scale.set(length, height, width);
  body.position.y = height * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  grp.add(body);

  // Corner steel frame trim bars
  const trim = new THREE.Mesh(unitBox, mats.steelDark);
  trim.scale.set(length + 0.08, 0.14, width + 0.08);
  trim.position.y = height;
  grp.add(trim);
  const baseTrim = trim.clone();
  baseTrim.position.y = 0.07;
  grp.add(baseTrim);

  // Double door vertical locking bars on +X end
  [-0.55, -0.25, 0.25, 0.55].forEach((dz) => {
    const bar = new THREE.Mesh(unitCyl8, mats.chrome);
    bar.scale.set(0.03, height * 0.88, 0.03);
    bar.position.set(length * 0.5 + 0.04, height * 0.5, dz);
    grp.add(bar);
  });

  return grp;
}

// Populate workshop apron, substation, spare tire rack, fuel canopy, cable reels, pallets & road signs
export function createSiteStorytellingProps(
  mats: SharedEquipmentMaterials,
  getGroundY: (x: number, z: number) => number,
): THREE.Group {
  const props = new THREE.Group();

  // Workshop yard origin (-68, 14.0, -32)
  const yardY = 14.52;
  const yardX = -68;
  const yardZ = -32;

  // 1. ISO Shipping Containers (parts store + oil/lube store)
  const c1 = createShippingContainer(0x1f5f78, 6.2, 2.5, 2.6, mats);
  c1.position.set(yardX - 12.2, yardY, yardZ + 6.5);
  c1.rotation.y = Math.PI * 0.5;
  props.add(c1);

  const c2 = createShippingContainer(0x9b3a2e, 6.2, 2.5, 2.6, mats);
  c2.position.set(yardX - 9.1, yardY, yardZ + 6.5);
  c2.rotation.y = Math.PI * 0.5;
  props.add(c2);

  // 2. Spare Giant OTR Mining Tire Rack beside workshop
  const rackX = yardX + 1.5;
  const rackZ = yardZ + 9.2;
  const rackBase = new THREE.Mesh(unitBox, mats.steelDark);
  rackBase.scale.set(6.4, 0.25, 1.8);
  rackBase.position.set(rackX, yardY + 0.12, rackZ);
  props.add(rackBase);
  for (let i = 0; i < 3; i++) {
    const { mount } = createDetailedMiningWheel(1.02, 0.72, mats, true);
    mount.position.set(rackX - 2.0 + i * 2.0, yardY + 1.12, rackZ);
    mount.rotation.y = Math.PI * 0.5;
    props.add(mount);
  }

  // 3. Covered Fuel Dispenser Canopy Island
  const fcX = yardX + 10.2;
  const fcZ = yardZ + 0.9;
  [-2.6, 2.6].forEach((ox) => {
    addSteelColumn(props, fcX + ox, yardY, fcZ - 1.2, 4.1, 0.26, mats.steelMid);
    addSteelColumn(props, fcX + ox, yardY, fcZ + 1.2, 4.1, 0.26, mats.steelMid);
    // Yellow safety bollards protecting dispensers
    const b1 = new THREE.Mesh(unitCyl8, mats.catYellow);
    b1.scale.set(0.11, 1.1, 0.11);
    b1.position.set(fcX + ox * 0.85, yardY + 0.55, fcZ + 1.75);
    props.add(b1);
  });
  const canopyRoof = new THREE.Mesh(unitBox, mats.roofMetal);
  canopyRoof.scale.set(7.4, 0.34, 4.4);
  canopyRoof.position.set(fcX, yardY + 4.2, fcZ);
  canopyRoof.castShadow = true;
  props.add(canopyRoof);
  const canopyTrim = new THREE.Mesh(unitBox, mats.hazardStripe);
  canopyTrim.scale.set(7.46, 0.2, 4.46);
  canopyTrim.position.set(fcX, yardY + 4.02, fcZ);
  props.add(canopyTrim);
  // Twin fuel pumps
  [-1.2, 1.2].forEach((px) => {
    const pump = new THREE.Mesh(unitBox, mats.tankWhite);
    pump.scale.set(0.75, 1.55, 0.55);
    pump.position.set(fcX + px, yardY + 0.78, fcZ);
    props.add(pump);
    const pTop = new THREE.Mesh(unitBox, mats.beaconRed);
    pTop.scale.set(0.78, 0.22, 0.58);
    pTop.position.set(fcX + px, yardY + 1.62, fcZ);
    props.add(pTop);
  });

  // 4. HV Electrical Substation Yard (east of workshop)
  const subX = yardX + 16.5;
  const subZ = yardZ - 3.5;
  const subPad = new THREE.Mesh(unitBox, mats.concrete);
  subPad.scale.set(7.5, 0.4, 8.2);
  subPad.position.set(subX, yardY - 0.1, subZ);
  subPad.receiveShadow = true;
  props.add(subPad);

  // Two finned oil-cooled HV transformers + ceramic bushings
  [-1.6, 1.6].forEach((tz) => {
    const tx = new THREE.Mesh(unitBox, mats.steelMid);
    tx.scale.set(1.9, 2.2, 1.5);
    tx.position.set(subX - 1.2, yardY + 1.2, subZ + tz);
    tx.castShadow = true;
    props.add(tx);
    // Top HV ceramic insulator bushings
    [-0.5, 0, 0.5].forEach((bx) => {
      const ins = new THREE.Mesh(unitCyl8, mats.tankWhite);
      ins.scale.set(0.11, 0.9, 0.11);
      ins.position.set(subX - 1.2 + bx, yardY + 2.75, subZ + tz);
      props.add(ins);
    });
  });
  // Switchgear cabinet
  const swg = new THREE.Mesh(unitBox, mats.steelDark);
  swg.scale.set(1.4, 2.4, 5.2);
  swg.position.set(subX + 2.1, yardY + 1.3, subZ);
  swg.castShadow = true;
  props.add(swg);
  // Overhead steel gantry frame
  addSteelColumn(props, subX - 1.2, yardY, subZ - 3.2, 4.6, 0.2, mats.steelMid);
  addSteelColumn(props, subX - 1.2, yardY, subZ + 3.2, 4.6, 0.2, mats.steelMid);
  const crossArm = new THREE.Mesh(unitBox, mats.steelMid);
  crossArm.scale.set(0.22, 0.24, 6.8);
  crossArm.position.set(subX - 1.2, yardY + 4.5, subZ);
  props.add(crossArm);

  // 5. Lube Oil Drum Pallets & HV Cable Reels
  const reelMat = new THREE.MeshStandardMaterial({ color: 0xb98b4f, roughness: 0.9 });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.6 });
  [
    [yardX - 12.6, yardZ - 6.8],
    [yardX - 12.6, yardZ - 4.8],
  ].forEach(([rx, rz]) => {
    const fl = new THREE.Mesh(unitCyl12, reelMat);
    fl.rotation.z = Math.PI / 2;
    fl.scale.set(0.75, 0.12, 0.75);
    fl.position.set(rx - 0.35, yardY + 0.75, rz);
    props.add(fl);
    const fl2 = fl.clone();
    fl2.position.x = rx + 0.35;
    props.add(fl2);
    const spool = new THREE.Mesh(unitCyl12, cableMat);
    spool.rotation.z = Math.PI / 2;
    spool.scale.set(0.58, 0.62, 0.58);
    spool.position.set(rx, yardY + 0.75, rz);
    props.add(spool);
  });

  // Stacked 55-gallon lube drums on pallet
  const drumColors = [0x2563eb, 0xdc2626, 0xeab308, 0x2563eb];
  const palletX = yardX + 5.0;
  const palletZ = yardZ + 8.5;
  const pallet = new THREE.Mesh(unitBox, reelMat);
  pallet.scale.set(1.8, 0.16, 1.8);
  pallet.position.set(palletX, yardY + 0.08, palletZ);
  props.add(pallet);
  drumColors.forEach((col, i) => {
    const ox = i % 2 === 0 ? -0.4 : 0.4;
    const oz = i < 2 ? -0.4 : 0.4;
    const drum = new THREE.Mesh(unitCyl12, new THREE.MeshStandardMaterial({ color: col, roughness: 0.48, metalness: 0.55 }));
    drum.scale.set(0.32, 0.96, 0.32);
    drum.position.set(palletX + ox, yardY + 0.64, palletZ + oz);
    drum.castShadow = true;
    props.add(drum);
  });

  // 6. Haul-Road Safety Warning & Speed Limit Signposts
  const speedTex = createSignTexture('40', 'KM/H', '#f8fafc', '#dc2626');
  const haulTex = createSignTexture('HAUL', 'ROUTE', '#f59e0b', '#181c22');
  const stopTex = createSignTexture('STOP', 'YIELD', '#dc2626', '#f8fafc');
  const signDefs: [number, number, number, THREE.CanvasTexture][] = [
    [-46, -12, 0.7, speedTex],
    [42, -26, -0.6, haulTex],
    [54, -22, -1.2, stopTex],
    [-40, 26, 1.9, speedTex],
    [36, 22, -2.1, haulTex],
  ];
  signDefs.forEach(([sx, sz, yaw, tex]) => {
    const sy = getGroundY(sx, sz);
    const sg = new THREE.Group();
    sg.position.set(sx, sy, sz);
    sg.rotation.y = yaw;
    const pole = new THREE.Mesh(unitCyl8, mats.steelMid);
    pole.scale.set(0.08, 2.8, 0.08);
    pole.position.y = 1.4;
    sg.add(pole);
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 1.15, 0.08),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.1 }),
    );
    plate.position.y = 2.65;
    plate.castShadow = true;
    sg.add(plate);
    props.add(sg);
  });

  return props;
}
