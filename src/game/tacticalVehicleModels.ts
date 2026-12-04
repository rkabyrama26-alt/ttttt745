import * as THREE from 'three';
import { getSharedPbrNormals } from './pbrMaterials';

export interface PickupTechnicalRig {
  group: THREE.Group;
  lod: THREE.LOD;
  turretYawPivot: THREE.Group;
  gunPitchPivot: THREE.Group;
  gunRecoilGroup: THREE.Group;
  gunMuzzle: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
  gunnerTorso: THREE.Group;
  driverGroup: THREE.Group;
  coDriverGroup: THREE.Group;
  wheels: THREE.Mesh[];
  cargoSeats: THREE.Vector3[];
}

export interface MrapApcRig {
  group: THREE.Group;
  lod: THREE.LOD;
  turretYawPivot: THREE.Group;
  turretPitchPivot: THREE.Group;
  gunMuzzle: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
  sidePortMuzzles: THREE.Object3D[];
  sideDoorLPivot: THREE.Group;
  sideDoorRPivot: THREE.Group;
  rearDoorLPivot: THREE.Group;
  rearDoorRPivot: THREE.Group;
  wheels: THREE.Mesh[];
}

let _mrapCamoTex: THREE.CanvasTexture | null = null;
let _pickupOliveMat: THREE.MeshStandardMaterial | null = null;
let _pickupBedMat: THREE.MeshStandardMaterial | null = null;
let _mrapCamoMat: THREE.MeshStandardMaterial | null = null;
let _mrapTanTrimMat: THREE.MeshStandardMaterial | null = null;
let _vehicleDarkSteelMat: THREE.MeshStandardMaterial | null = null;
let _vehicleGlassMat: THREE.MeshStandardMaterial | null = null;
let _vehicleTireMat: THREE.MeshStandardMaterial | null = null;
let _vehicleUniformSandMat: THREE.MeshStandardMaterial | null = null;
let _vehicleHelmetMat: THREE.MeshStandardMaterial | null = null;
let _vehicleSkinMat: THREE.MeshStandardMaterial | null = null;
let _muzzleFlashMat: THREE.MeshBasicMaterial | null = null;
let _headlightMat: THREE.MeshBasicMaterial | null = null;
let _taillightMat: THREE.MeshBasicMaterial | null = null;
let _amberLampMat: THREE.MeshBasicMaterial | null = null;

export function getMrapCamoTexture(): THREE.CanvasTexture {
  if (_mrapCamoTex) return _mrapCamoTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Sand-tan desert base matching Reference Image 1 (Kirpi-style MRAP)
  ctx.fillStyle = '#cbb17e';
  ctx.fillRect(0, 0, 256, 256);

  // Organic olive-green camouflage blotches & vertical bands
  const patches: Array<[number, number, number, number, number, string]> = [
    [34, 48, 42, 68, 0.2, '#4a5c39'],
    [136, 38, 46, 54, -0.35, '#435334'],
    [215, 92, 38, 64, 0.15, '#4a5c39'],
    [82, 165, 52, 62, -0.18, '#3f4f31'],
    [186, 198, 44, 52, 0.28, '#4a5c39'],
    [22, 212, 36, 44, -0.25, '#3b4a2e'],
    [142, 130, 32, 42, 0.42, '#536541'],
  ];
  for (const [x, y, rx, ry, rot, col] of patches) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle sand speckle highlights
  ctx.fillStyle = 'rgba(222, 198, 150, 0.28)';
  for (let i = 0; i < 48; i++) {
    const px = ((i * 53) % 240) + 8;
    const py = ((i * 97) % 240) + 8;
    ctx.fillRect(px, py, 6, 4);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  _mrapCamoTex = tex;
  return tex;
}

function ensureVehicleSharedMaterials() {
  const pbr = getSharedPbrNormals();
  if (!_pickupOliveMat) {
    _pickupOliveMat = new THREE.MeshStandardMaterial({
      color: 0x11151c,
      roughness: 0.34,
      metalness: 0.48,
      normalMap: pbr.metalBrushedNormal,
      normalScale: new THREE.Vector2(0.42, 0.42),
    });
  }
  if (!_pickupBedMat) {
    _pickupBedMat = new THREE.MeshStandardMaterial({
      color: 0x0b0e14,
      roughness: 0.62,
      metalness: 0.32,
      normalMap: pbr.armorPlateNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
    });
  }
  if (!_mrapCamoMat) {
    _mrapCamoMat = new THREE.MeshStandardMaterial({
      map: getMrapCamoTexture(),
      color: 0xffffff,
      roughness: 0.62,
      metalness: 0.22,
      normalMap: pbr.armorPlateNormal,
      normalScale: new THREE.Vector2(0.65, 0.65),
    });
  }
  if (!_mrapTanTrimMat) {
    _mrapTanTrimMat = new THREE.MeshStandardMaterial({
      color: 0xc2a874,
      roughness: 0.6,
      metalness: 0.24,
      normalMap: pbr.armorPlateNormal,
      normalScale: new THREE.Vector2(0.5, 0.5),
    });
  }
  if (!_vehicleDarkSteelMat) {
    _vehicleDarkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x1b2028,
      roughness: 0.38,
      metalness: 0.76,
      normalMap: pbr.metalBrushedNormal,
      normalScale: new THREE.Vector2(0.5, 0.5),
    });
  }
  if (!_vehicleGlassMat) {
    _vehicleGlassMat = new THREE.MeshStandardMaterial({
      color: 0x122230,
      roughness: 0.1,
      metalness: 0.8,
      transparent: true,
      opacity: 0.64,
    });
  }
  if (!_vehicleTireMat) {
    _vehicleTireMat = new THREE.MeshStandardMaterial({
      color: 0x15181c,
      roughness: 0.88,
      metalness: 0.08,
      normalMap: pbr.tireTreadNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
    });
  }
  if (!_vehicleUniformSandMat) {
    _vehicleUniformSandMat = new THREE.MeshStandardMaterial({
      color: 0xa69473,
      roughness: 0.8,
      metalness: 0.08,
    });
  }
  if (!_vehicleHelmetMat) {
    _vehicleHelmetMat = new THREE.MeshStandardMaterial({
      color: 0x5c6449,
      roughness: 0.62,
      metalness: 0.22,
    });
  }
  if (!_vehicleSkinMat) {
    _vehicleSkinMat = new THREE.MeshStandardMaterial({
      color: 0xbd8d6b,
      roughness: 0.75,
      metalness: 0.05,
    });
  }
  if (!_muzzleFlashMat) {
    _muzzleFlashMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
  }
  if (!_headlightMat) {
    _headlightMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
  }
  if (!_taillightMat) {
    _taillightMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
  }
  if (!_amberLampMat) {
    _amberLampMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  }
  return {
    oliveMat: _pickupOliveMat,
    bedMat: _pickupBedMat,
    mrapCamoMat: _mrapCamoMat,
    tanTrimMat: _mrapTanTrimMat,
    darkSteelMat: _vehicleDarkSteelMat,
    glassMat: _vehicleGlassMat,
    tireMat: _vehicleTireMat,
    uniformSandMat: _vehicleUniformSandMat,
    helmetMat: _vehicleHelmetMat,
    skinMat: _vehicleSkinMat,
    muzzleFlashMat: _muzzleFlashMat,
    headlightMat: _headlightMat,
    taillightMat: _taillightMat,
    amberLampMat: _amberLampMat,
  };
}

let _pickupTireGeo: THREE.BufferGeometry | null = null;
let _pickupHubGeo: THREE.BufferGeometry | null = null;
let _mrapTireGeo: THREE.BufferGeometry | null = null;
let _mrapHubGeo: THREE.BufferGeometry | null = null;

function buildSimpleSeatedCrew(
  mats: ReturnType<typeof ensureVehicleSharedMaterials>,
  withArmsForward = true,
): THREE.Group {
  const crew = new THREE.Group();
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.145, 0.44, 9).scale(1.1, 1.0, 0.72),
    mats.uniformSandMat,
  );
  torso.position.y = 0.22;
  crew.add(torso);

  const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.155, 0.32, 8).scale(1.08, 1.0, 0.78), mats.helmetMat);
  vest.position.y = 0.24;
  crew.add(vest);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.08, 7), mats.skinMat);
  neck.position.y = 0.46;
  crew.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8).scale(0.92, 1.06, 0.96), mats.skinMat);
  head.position.y = 0.55;
  crew.add(head);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.135, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58),
    mats.helmetMat,
  );
  helmet.position.y = 0.575;
  crew.add(helmet);

  if (withArmsForward) {
    for (const ax of [-0.21, 0.21]) {
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.064, 7, 6), mats.uniformSandMat);
      shoulder.position.set(ax, 0.38, 0);
      crew.add(shoulder);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.2, 7), mats.uniformSandMat);
      upper.position.set(ax, 0.31, -0.06);
      upper.rotation.x = 0.65;
      crew.add(upper);
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.034, 0.2, 7), mats.uniformSandMat);
      fore.position.set(ax * 0.85, 0.27, -0.19);
      fore.rotation.x = 1.35;
      crew.add(fore);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 5), mats.skinMat);
      hand.position.set(ax * 0.8, 0.27, -0.29);
      crew.add(hand);
    }
  }
  return crew;
}

/**
 * 1. Black 4-Door Double-Cab Land Cruiser 70 Armed Pickup with Bullbar Winch, Snorkel, Rear Rollbar & Bed Heavy MG
 *    Matches Reference Photo (Black Double-Cab 4x4 Tactical Technical)
 */
export function buildMilitaryPickupRig(iraqiFlagTex?: THREE.Texture): PickupTechnicalRig {
  const mats = ensureVehicleSharedMaterials();
  const group = new THREE.Group();
  const lod = new THREE.LOD();
  const hiRes = new THREE.Group();
  const wheels: THREE.Mesh[] = [];

  if (!_pickupTireGeo) {
    _pickupTireGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.32, 14).rotateZ(Math.PI / 2);
  }
  if (!_pickupHubGeo) {
    _pickupHubGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.35, 10).rotateZ(Math.PI / 2);
  }

  // Heavy ladder chassis frame
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.3, 5.15), mats.darkSteelMat);
  frame.position.set(0, 0.58, 0);
  hiRes.add(frame);

  // Jet-black Land Cruiser 70 hood & sculpted front fenders
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.6, 1.48), mats.oliveMat);
  hood.position.set(0, 1.08, -1.78);
  hiRes.add(hood);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.4, 0.1), mats.darkSteelMat);
  grille.position.set(0, 1.09, -2.52);
  hiRes.add(grille);

  // Square Land Cruiser 70 headlamps + amber corners + front bumper LED bar + silver winch
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.08), mats.headlightMat);
    hl.position.set(sx * 0.68, 1.1, -2.53);
    hiRes.add(hl);

    const amber = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.09), mats.amberLampMat);
    amber.position.set(sx * 0.89, 1.09, -2.51);
    hiRes.add(amber);

    // Flared black wheel-arch fenders + side running boards
    for (const fz of [-1.52, 1.56]) {
      const flare = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.96), mats.bedMat);
      flare.position.set(sx * 0.98, 0.94, fz);
      hiRes.add(flare);
    }

    const step = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 2.05), mats.darkSteelMat);
    step.position.set(sx * 1.01, 0.58, -0.02);
    hiRes.add(step);

    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.09), mats.bedMat);
    mirror.position.set(sx * 1.05, 1.56, -0.96);
    hiRes.add(mirror);

    // Front + Rear black door handles
    for (const hz of [-0.46, 0.42]) {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.16), mats.darkSteelMat);
      handle.position.set(sx * 0.96, 1.24, hz);
      hiRes.add(handle);
    }
  }

  // Heavy Matte-Black Steel Bullbar, Central Silver Winch Fairlead & Horizontal Bumper LED Lightbar
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.26, 0.28), mats.bedMat);
  frontBumper.position.set(0, 0.74, -2.66);
  hiRes.add(frontBumper);
  const winchFairlead = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.24), mats.tanTrimMat);
  winchFairlead.position.set(0, 0.76, -2.74);
  hiRes.add(winchFairlead);
  const ledBar = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.09, 0.1), mats.headlightMat);
  ledBar.position.set(0, 0.94, -2.72);
  hiRes.add(ledBar);

  const bullTopBar = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.065, 0.075), mats.bedMat);
  bullTopBar.position.set(0, 1.26, -2.72);
  hiRes.add(bullTopBar);
  const bullMidBar = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.055, 0.075), mats.bedMat);
  bullMidBar.position.set(0, 1.02, -2.72);
  hiRes.add(bullMidBar);
  for (const bx of [-0.95, -0.44, 0.44, 0.95]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.56, 0.075), mats.bedMat);
    post.position.set(bx, 1.0, -2.72);
    hiRes.add(post);
  }

  // Black Snorkel Air-Intake rising cleanly on right A-pillar (x = +0.99)
  const snorkelPipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 1.02, 8),
    mats.bedMat,
  );
  snorkelPipe.rotation.x = -0.3;
  snorkelPipe.position.set(0.99, 1.72, -1.04);
  hiRes.add(snorkelPipe);
  const snorkelHead = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.072, 0.18, 8),
    mats.bedMat,
  );
  snorkelHead.position.set(0.99, 2.18, -0.88);
  hiRes.add(snorkelHead);

  // 4-Door Double-Cab Body (front + rear doors, roof, B/C pillars, dark tinted windows)
  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.64, 2.02), mats.oliveMat);
  cabFloor.position.set(0, 1.08, -0.05);
  hiRes.add(cabFloor);

  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.11, 1.88), mats.oliveMat);
  cabRoof.position.set(0, 2.08, 0.02);
  hiRes.add(cabRoof);

  const cabBackWall = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.72, 0.12), mats.oliveMat);
  cabBackWall.position.set(0, 1.72, 0.9);
  hiRes.add(cabBackWall);

  for (const px of [-0.86, 0.86]) {
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.76, 0.095), mats.oliveMat);
    aPillar.rotation.x = -0.32;
    aPillar.position.set(px, 1.72, -0.94);
    hiRes.add(aPillar);

    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.74, 0.11), mats.oliveMat);
    bPillar.position.set(px, 1.72, -0.04);
    hiRes.add(bPillar);

    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.76, 0.14), mats.oliveMat);
    cPillar.position.set(px, 1.72, 0.88);
    hiRes.add(cPillar);

    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.58, 1.62), mats.glassMat);
    sideWin.position.set(px * 1.03, 1.72, -0.02);
    hiRes.add(sideWin);
  }

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.64, 0.05), mats.glassMat);
  windshield.rotation.x = -0.32;
  windshield.position.set(0, 1.72, -0.92);
  hiRes.add(windshield);

  // Driver & Passenger visible inside cab (toggleable so staged pickups start empty!)
  const driverGroup = buildSimpleSeatedCrew(mats, true);
  driverGroup.position.set(-0.42, 1.2, -0.34);
  hiRes.add(driverGroup);
  const coDriverGroup = buildSimpleSeatedCrew(mats, false);
  coDriverGroup.position.set(0.42, 1.2, -0.34);
  hiRes.add(coDriverGroup);

  // Rear Cargo Bed + Black Tubular Rear Rollbar Hoop behind Double-Cab
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 1.68), mats.bedMat);
  bedFloor.position.set(0, 0.98, 1.76);
  hiRes.add(bedFloor);

  for (const sx of [-0.91, 0.91]) {
    const bedSide = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.68, 1.7), mats.oliveMat);
    bedSide.position.set(sx, 1.32, 1.76);
    hiRes.add(bedSide);

    const tailLamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.08), mats.taillightMat);
    tailLamp.position.set(sx * 0.94, 1.15, 2.62);
    hiRes.add(tailLamp);

    // Rollbar vertical posts + rear angled brace
    const rbPost = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.72, 8), mats.bedMat);
    rbPost.position.set(sx * 0.88, 1.76, 1.08);
    hiRes.add(rbPost);
    const rbBrace = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.72, 7), mats.bedMat);
    rbBrace.rotation.x = 0.62;
    rbBrace.position.set(sx * 0.88, 1.66, 1.32);
    hiRes.add(rbBrace);
  }
  const rbCross = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 1.62, 8).rotateZ(Math.PI / 2),
    mats.bedMat,
  );
  rbCross.position.set(0, 2.1, 1.08);
  hiRes.add(rbCross);

  const tailgate = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.62, 0.1), mats.oliveMat);
  tailgate.position.set(0, 1.28, 2.58);
  hiRes.add(tailgate);

  // Pedestal Tripod Heavy Machine Gun + Standing Bed Gunner (rotates 360°)
  const turretYawPivot = new THREE.Group();
  turretYawPivot.position.set(0, 1.06, 1.56);

  const tripodPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.22, 8), mats.darkSteelMat);
  tripodPost.position.set(0, 0.61, -0.15);
  turretYawPivot.add(tripodPost);

  for (const [lx, lz] of [
    [-0.36, 0.22],
    [0.36, 0.22],
    [0, -0.45],
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.72, 6), mats.darkSteelMat);
    leg.position.set(lx * 0.5, 0.28, -0.15 + lz * 0.5);
    leg.lookAt(new THREE.Vector3(0, 0.72, -0.15));
    turretYawPivot.add(leg);
  }

  const gunPitchPivot = new THREE.Group();
  gunPitchPivot.position.set(0, 1.28, -0.15);

  const gunRecoilGroup = new THREE.Group();

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.66), mats.darkSteelMat);
  receiver.position.set(0, 0, -0.2);
  gunRecoilGroup.add(receiver);

  const ammoCan = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.28), mats.bedMat);
  ammoCan.position.set(-0.18, -0.04, -0.12);
  gunRecoilGroup.add(ammoCan);

  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.042, 1.18, 8).rotateX(Math.PI / 2),
    mats.darkSteelMat,
  );
  barrel.position.set(0, 0.02, -0.98);
  gunRecoilGroup.add(barrel);

  const gunMuzzle = new THREE.Object3D();
  gunMuzzle.position.set(0, 0.02, -1.62);
  gunRecoilGroup.add(gunMuzzle);

  const muzzleFlash = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.62, 6).rotateX(-Math.PI / 2),
    mats.muzzleFlashMat,
  );
  muzzleFlash.position.set(0, 0.02, -1.85);
  muzzleFlash.visible = false;
  gunRecoilGroup.add(muzzleFlash);

  gunPitchPivot.add(gunRecoilGroup);
  turretYawPivot.add(gunPitchPivot);

  // Standing bed gunner behind the heavy MG
  const gunnerTorso = new THREE.Group();
  gunnerTorso.position.set(0, 0.0, 0.42);
  const gLegs = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.62, 0.22), mats.uniformSandMat);
  gLegs.position.y = 0.31;
  gunnerTorso.add(gLegs);
  const gUpper = buildSimpleSeatedCrew(mats, true);
  gUpper.position.y = 0.62;
  gunnerTorso.add(gUpper);
  turretYawPivot.add(gunnerTorso);

  hiRes.add(turretYawPivot);

  // 4 Heavy Offroad Tires
  for (const wz of [-1.52, 1.56]) {
    for (const wx of [-0.98, 0.98]) {
      const tire = new THREE.Mesh(_pickupTireGeo, mats.tireMat);
      tire.position.set(wx, 0.46, wz);
      hiRes.add(tire);
      wheels.push(tire);

      const hub = new THREE.Mesh(_pickupHubGeo, mats.darkSteelMat);
      hub.position.set(wx, 0.46, wz);
      hiRes.add(hub);
    }
  }

  if (iraqiFlagTex) {
    const fl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 0.38),
      new THREE.MeshStandardMaterial({ map: iraqiFlagTex, roughness: 0.5, side: THREE.DoubleSide }),
    );
    fl.position.set(-0.62, 2.38, 2.5);
    hiRes.add(fl);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.15, 5), mats.darkSteelMat);
    pole.position.set(-0.92, 1.98, 2.5);
    hiRes.add(pole);
  }

  // LOD distant proxy (>= 175m)
  const lowRes = new THREE.Group();
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(1.96, 1.55, 5.15), mats.oliveMat);
  proxy.position.y = 1.05;
  lowRes.add(proxy);

  lod.addLevel(hiRes, 0);
  lod.addLevel(lowRes, 175);
  group.add(lod);

  return {
    group,
    lod,
    turretYawPivot,
    gunPitchPivot,
    gunRecoilGroup,
    gunMuzzle,
    muzzleFlash,
    gunnerTorso,
    driverGroup,
    coDriverGroup,
    wheels,
    cargoSeats: [
      new THREE.Vector3(-0.42, 0.9, -0.34),
      new THREE.Vector3(0.42, 0.9, -0.34),
      new THREE.Vector3(0, 1.06, 1.82),
      new THREE.Vector3(0.45, 1.06, 1.96),
    ],
  };
}

/**
 * 2. Camouflaged Sand/Olive 4x4 Armored MRAP APC with Articulated Doors, Slatted Windows & Roof Turret
 *    Matches Reference Photo 1 (Kirpi-style Desert/Olive Camo MRAP)
 */
export function buildCamoMrapApcRig(iraqiFlagTex?: THREE.Texture): MrapApcRig {
  const mats = ensureVehicleSharedMaterials();
  const group = new THREE.Group();
  const lod = new THREE.LOD();
  const hiRes = new THREE.Group();
  const wheels: THREE.Mesh[] = [];
  const sidePortMuzzles: THREE.Object3D[] = [];

  if (!_mrapTireGeo) {
    _mrapTireGeo = new THREE.CylinderGeometry(0.64, 0.64, 0.44, 14).rotateZ(Math.PI / 2);
  }
  if (!_mrapHubGeo) {
    _mrapHubGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.47, 10).rotateZ(Math.PI / 2);
  }

  // Mine-resistant high-clearance V-hull lower belly & frame
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.78, 5.9), mats.mrapCamoMat);
  lowerHull.position.set(0, 1.04, 0);
  hiRes.add(lowerHull);

  // Sloped armored engine hood + front grille + heavy bumper & dual mirrors
  const engineHood = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.88, 1.85), mats.mrapCamoMat);
  engineHood.position.set(0, 1.54, -2.05);
  hiRes.add(engineHood);

  const hoodSlope = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.56, 0.85), mats.mrapCamoMat);
  hoodSlope.rotation.x = 0.22;
  hoodSlope.position.set(0, 1.68, -2.75);
  hiRes.add(hoodSlope);

  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.36, 0.34), mats.darkSteelMat);
  frontBumper.position.set(0, 0.94, -3.14);
  hiRes.add(frontBumper);

  const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.42, 0.14), mats.darkSteelMat);
  frontGrille.position.set(0, 1.38, -3.02);
  hiRes.add(frontGrille);

  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.1), mats.headlightMat);
    hl.position.set(sx * 0.92, 1.24, -3.02);
    hiRes.add(hl);

    // Tall vertical armored mirrors on twin arms
    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.2), mats.darkSteelMat);
    mirrorArm.position.set(sx * 1.26, 2.02, -2.18);
    hiRes.add(mirrorArm);
    const mirrorPod = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.46, 0.16), mats.darkSteelMat);
    mirrorPod.position.set(sx * 1.34, 2.16, -2.26);
    hiRes.add(mirrorPod);
  }

  // Hollow Armored Crew Cabin Shell (roof + floor + dark interior compartment + pillars + benches)
  const cabinFloor = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.18, 4.05), mats.darkSteelMat);
  cabinFloor.position.set(0, 1.26, 0.72);
  hiRes.add(cabinFloor);

  const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.24, 4.1), mats.mrapCamoMat);
  cabinRoof.position.set(0, 2.86, 0.7);
  hiRes.add(cabinRoof);

  // Dark cabin interior lining + seated squad silhouettes visible when doors swing open
  const interiorBack = new THREE.Mesh(new THREE.BoxGeometry(2.14, 1.38, 0.12), mats.darkSteelMat);
  interiorBack.position.set(0, 2.06, -1.14);
  hiRes.add(interiorBack);
  for (const bx of [-0.82, 0.82]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 3.1), mats.darkSteelMat);
    bench.position.set(bx, 1.48, 0.72);
    hiRes.add(bench);
    for (const sz of [-0.35, 0.65, 1.65]) {
      const seatedTroop = buildSimpleSeatedCrew(mats, false);
      seatedTroop.position.set(bx * 0.85, 1.56, sz);
      seatedTroop.rotation.y = bx > 0 ? Math.PI / 2 : -Math.PI / 2;
      hiRes.add(seatedTroop);
    }
  }

  // Sloped ballistic windshield + corner pillars
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.68, 0.12), mats.glassMat);
  windshield.rotation.x = -0.36;
  windshield.position.set(0, 2.38, -1.25);
  hiRes.add(windshield);

  // Armored side cabin walls with recessed meshed windows & firing ports
  for (const sx of [-1, 1]) {
    // Upper/lower side armor panels leaving door opening at z = -0.35..0.55
    const rearSideWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.46, 2.18), mats.mrapCamoMat);
    rearSideWall.position.set(sx * 1.18, 2.06, 1.66);
    hiRes.add(rearSideWall);

    const frontSideWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.46, 0.72), mats.mrapCamoMat);
    frontSideWall.position.set(sx * 1.18, 2.06, -0.78);
    hiRes.add(frontSideWall);

    // 3 Armored Slatted Side Windows per side (glass + steel cross-mesh bars) + firing ports
    for (const wz of [-0.62, 0.96, 1.88]) {
      const wGlass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.4, 0.62), mats.glassMat);
      wGlass.position.set(sx * 1.24, 2.36, wz);
      hiRes.add(wGlass);

      for (const barOff of [-0.12, 0, 0.12]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.64), mats.darkSteelMat);
        bar.position.set(sx * 1.28, 2.36 + barOff, wz);
        hiRes.add(bar);
      }

      // Firing port hatch below armored window + muzzle
      const port = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.22), mats.darkSteelMat);
      port.position.set(sx * 1.28, 1.92, wz);
      hiRes.add(port);

      const sMuz = new THREE.Object3D();
      sMuz.position.set(sx * 1.38, 1.92, wz);
      hiRes.add(sMuz);
      sidePortMuzzles.push(sMuz);
    }
  }

  // Hinged Armored Crew Side Doors (swing realistically on Y-hinges when boarding/unloading!)
  const sideDoorLPivot = new THREE.Group();
  sideDoorLPivot.position.set(-1.22, 2.04, -0.34);
  const sDoorL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.44, 0.86), mats.mrapCamoMat);
  sDoorL.position.set(0, 0, 0.43);
  sideDoorLPivot.add(sDoorL);
  const sWinL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.54), mats.glassMat);
  sWinL.position.set(0, 0.34, 0.43);
  sideDoorLPivot.add(sWinL);
  hiRes.add(sideDoorLPivot);

  const sideDoorRPivot = new THREE.Group();
  sideDoorRPivot.position.set(1.22, 2.04, -0.34);
  const sDoorR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.44, 0.86), mats.mrapCamoMat);
  sDoorR.position.set(0, 0, 0.43);
  sideDoorRPivot.add(sDoorR);
  const sWinR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.54), mats.glassMat);
  sWinR.position.set(0, 0.34, 0.43);
  sideDoorRPivot.add(sWinR);
  hiRes.add(sideDoorRPivot);

  // Twin Hinged Rear Armored Troop Doors + Rear Spare Tire mounted on left rear door
  const rearDoorLPivot = new THREE.Group();
  rearDoorLPivot.position.set(-1.12, 2.04, 2.75);
  const rDoorL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.44, 0.16), mats.mrapCamoMat);
  rDoorL.position.set(0.55, 0, 0);
  rearDoorLPivot.add(rDoorL);
  const spareTire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.56, 0.38, 12).rotateX(Math.PI / 2),
    mats.tireMat,
  );
  spareTire.position.set(0.55, -0.1, 0.24);
  rearDoorLPivot.add(spareTire);
  hiRes.add(rearDoorLPivot);

  const rearDoorRPivot = new THREE.Group();
  rearDoorRPivot.position.set(1.12, 2.04, 2.75);
  const rDoorR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.44, 0.16), mats.mrapCamoMat);
  rDoorR.position.set(-0.55, 0, 0);
  rearDoorRPivot.add(rDoorR);
  hiRes.add(rearDoorRPivot);

  // Roof Stowage Boxes + Tall Rear Whip Radio Antenna
  const roofBox = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.26, 1.15), mats.tanTrimMat);
  roofBox.position.set(0, 3.08, 1.25);
  hiRes.add(roofBox);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 2.15, 5), mats.darkSteelMat);
  antenna.position.set(-1.05, 3.9, 2.55);
  hiRes.add(antenna);

  // Overhead Remote Weapon Station (RWS Turret with armor shield, optics & heavy MG)
  const turretYawPivot = new THREE.Group();
  turretYawPivot.position.set(0, 2.98, -0.18);

  const turretRing = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.58, 0.22, 12), mats.tanTrimMat);
  turretYawPivot.add(turretRing);

  const turretPitchPivot = new THREE.Group();
  turretPitchPivot.position.set(0, 0.34, 0);

  const rwsShield = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.44, 0.72), mats.tanTrimMat);
  rwsShield.position.set(0, 0.08, 0.05);
  turretPitchPivot.add(rwsShield);

  const opticsBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.32), mats.darkSteelMat);
  opticsBox.position.set(0.32, 0.12, -0.22);
  turretPitchPivot.add(opticsBox);

  const ammoDrum = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.34), mats.mrapCamoMat);
  ammoDrum.position.set(-0.34, 0.06, -0.05);
  turretPitchPivot.add(ammoDrum);

  const gunReceiver = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.74), mats.darkSteelMat);
  gunReceiver.position.set(0, 0.14, -0.38);
  turretPitchPivot.add(gunReceiver);

  const gunBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.048, 1.38, 8).rotateX(Math.PI / 2),
    mats.darkSteelMat,
  );
  gunBarrel.position.set(0, 0.14, -1.24);
  turretPitchPivot.add(gunBarrel);

  const gunMuzzle = new THREE.Object3D();
  gunMuzzle.position.set(0, 0.14, -1.96);
  turretPitchPivot.add(gunMuzzle);

  const muzzleFlash = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.68, 6).rotateX(-Math.PI / 2),
    mats.muzzleFlashMat,
  );
  muzzleFlash.position.set(0, 0.14, -2.22);
  muzzleFlash.visible = false;
  turretPitchPivot.add(muzzleFlash);

  turretYawPivot.add(turretPitchPivot);
  hiRes.add(turretYawPivot);

  // 4 High-Clearance Off-Road Armored Wheels with Sand-Tan Hubs
  for (const wz of [-1.88, 1.64]) {
    for (const wx of [-1.22, 1.22]) {
      const wheel = new THREE.Mesh(_mrapTireGeo, mats.tireMat);
      wheel.position.set(wx, 0.64, wz);
      hiRes.add(wheel);
      wheels.push(wheel);

      const hub = new THREE.Mesh(_mrapHubGeo, mats.tanTrimMat);
      hub.position.set(wx, 0.64, wz);
      hiRes.add(hub);
    }
  }

  if (iraqiFlagTex) {
    const fl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.76, 0.42),
      new THREE.MeshStandardMaterial({ map: iraqiFlagTex, roughness: 0.5, side: THREE.DoubleSide }),
    );
    fl.position.set(-0.74, 4.45, 2.55);
    hiRes.add(fl);
  }

  // LOD Proxy at >= 185m
  const lowRes = new THREE.Group();
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.45, 6.0), mats.mrapCamoMat);
  proxy.position.y = 1.65;
  lowRes.add(proxy);

  lod.addLevel(hiRes, 0);
  lod.addLevel(lowRes, 185);
  group.add(lod);

  return {
    group,
    lod,
    turretYawPivot,
    turretPitchPivot,
    gunMuzzle,
    muzzleFlash,
    sidePortMuzzles,
    sideDoorLPivot,
    sideDoorRPivot,
    rearDoorLPivot,
    rearDoorRPivot,
    wheels,
  };
}
