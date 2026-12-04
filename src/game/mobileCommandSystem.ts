import * as THREE from 'three';
import { getWalkableElevationAt, resolveSweptCircleObstacleStep, type ObstacleBox } from './rules';

export interface MobileCommandOperatorRig {
  group: THREE.Group;
  head: THREE.Mesh;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  phase: number;
}

export interface MobileCommandOutriggerRig {
  armPivot: THREE.Group;
  footMesh: THREE.Mesh;
  side: -1 | 1;
}

export interface MobileCommandRig {
  group: THREE.Group;
  tractorGroup: THREE.Group;
  trailerGroup: THREE.Group;
  lod: THREE.LOD;
  wheels: THREE.Mesh[];
  outriggers: MobileCommandOutriggerRig[];
  leftBayDoorL: THREE.Group;
  leftBayDoorR: THREE.Group;
  rightBayDoorL: THREE.Group;
  rightBayDoorR: THREE.Group;
  leftPlatform: THREE.Mesh;
  rightPlatform: THREE.Mesh;
  satcomDishPivot: THREE.Group;
  interiorGlowMat: THREE.MeshBasicMaterial;
  operators: MobileCommandOperatorRig[];
  screenWallMeshes: THREE.Mesh[];
}

const _mcVecA = new THREE.Vector3();
const _mcVecB = new THREE.Vector3();

function createStenciledDecalTexture(label: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#c4b189';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = 'rgba(42, 46, 38, 0.72)';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 240, 112);
    ctx.fillStyle = '#242921';
    ctx.font = 'bold 28px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, 128, 54);
    ctx.beginPath();
    ctx.moveTo(74, 82);
    ctx.lineTo(128, 64);
    ctx.lineTo(182, 82);
    ctx.lineTo(128, 102);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCommandScreenTexture(variant: 'tactical' | 'telemetry'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#06131f';
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = variant === 'tactical' ? '#22d3ee' : '#34d399';
    ctx.lineWidth = 1.5;
    for (let gx = 16; gx < 256; gx += 32) {
      ctx.beginPath();
      ctx.moveTo(gx, 8);
      ctx.lineTo(gx, 152);
      ctx.stroke();
    }
    for (let gy = 16; gy < 160; gy += 32) {
      ctx.beginPath();
      ctx.moveTo(8, gy);
      ctx.lineTo(248, gy);
      ctx.stroke();
    }
    if (variant === 'tactical') {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(128, 80, 44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(24, 118);
      ctx.lineTo(84, 72);
      ctx.lineTo(156, 92);
      ctx.lineTo(226, 46);
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(122, 74, 12, 12);
    } else {
      ctx.fillStyle = '#10b981';
      for (let i = 0; i < 12; i++) {
        const bh = 24 + ((i * 29) % 74);
        ctx.fillRect(16 + i * 19, 140 - bh, 12, bh);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildHeadsetOperator(
  uniformMat: THREE.Material,
  skinMat: THREE.Material,
  darkMat: THREE.Material,
  phase: number,
): MobileCommandOperatorRig {
  const group = new THREE.Group();
  for (const lx of [-0.11, 0.11]) {
    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.082, 0.068, 0.42, 8).rotateX(Math.PI * 0.45),
      uniformMat,
    );
    thigh.position.set(lx, 0.42, 0.16);
    group.add(thigh);
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.055, 0.42, 8), uniformMat);
    calf.position.set(lx, 0.21, 0.34);
    group.add(calf);
  }

  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.21, 0.165, 0.54, 10).scale(1.1, 1.0, 0.7),
    uniformMat,
  );
  torso.position.set(0, 0.73, -0.02);
  group.add(torso);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.1, 8), skinMat);
  neck.position.set(0, 1.02, -0.01);
  group.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.142, 12, 10), skinMat);
  head.scale.set(0.92, 1.06, 0.98);
  head.position.set(0, 1.15, 0);
  group.add(head);

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.54),
    darkMat,
  );
  hairCap.position.set(0, 0.015, -0.015);
  head.add(hairCap);

  // Tactical Headset Band, Earcups & Boom Mic
  const headband = new THREE.Mesh(
    new THREE.TorusGeometry(0.155, 0.02, 6, 12, Math.PI),
    darkMat,
  );
  headband.position.set(0, 0.02, 0);
  head.add(headband);
  for (const sx of [-1, 1]) {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.05, 8).rotateZ(Math.PI / 2),
      darkMat,
    );
    cup.position.set(sx * 0.15, 0, 0);
    head.add(cup);
  }
  const boomMic = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.16), darkMat);
  boomMic.position.set(-0.12, -0.05, 0.11);
  boomMic.rotation.y = 0.42;
  head.add(boomMic);

  const buildOpArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.24, 0.92, -0.01);
    pivot.add(new THREE.Mesh(new THREE.SphereGeometry(0.072, 7, 6), uniformMat));
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.24, 8), uniformMat);
    upper.position.set(0, -0.09, 0.06);
    upper.rotation.x = -0.55;
    pivot.add(upper);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.036, 0.24, 8), uniformMat);
    fore.position.set(-side * 0.02, -0.17, 0.21);
    fore.rotation.x = -1.28;
    pivot.add(fore);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 5), skinMat);
    hand.position.set(-side * 0.03, -0.18, 0.34);
    pivot.add(hand);
    group.add(pivot);
    return pivot as unknown as THREE.Mesh;
  };

  const leftArm = buildOpArm(-1);
  const rightArm = buildOpArm(1);

  return { group, head, leftArm, rightArm, phase };
}

export function buildMobileCommandTrailerRig(
  droneFeedMat?: THREE.Material,
  liveMapMat?: THREE.Material,
  iraqiFlagTex?: THREE.Texture,
): MobileCommandRig {
  const group = new THREE.Group();
  const tractorGroup = new THREE.Group();
  const trailerGroup = new THREE.Group();
  group.add(tractorGroup);
  group.add(trailerGroup);

  const lod = new THREE.LOD();
  const hiResTractor = new THREE.Group();
  const wheels: THREE.Mesh[] = [];

  const desertTanMat = new THREE.MeshStandardMaterial({
    color: 0xc2af86,
    roughness: 0.62,
    metalness: 0.22,
  });
  const oliveTrimMat = new THREE.MeshStandardMaterial({
    color: 0x5c6348,
    roughness: 0.68,
    metalness: 0.2,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x1e242c,
    roughness: 0.45,
    metalness: 0.72,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f2536,
    roughness: 0.14,
    metalness: 0.78,
    transparent: true,
    opacity: 0.72,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x15181c,
    roughness: 0.9,
    metalness: 0.08,
  });
  const camoUniformMat = new THREE.MeshStandardMaterial({
    color: 0x626b47,
    roughness: 0.78,
    metalness: 0.08,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc49574, roughness: 0.76 });
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const redMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const interiorGlowMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });

  const decalMat = new THREE.MeshStandardMaterial({
    map: createStenciledDecalTexture('CMD-HQ'),
    roughness: 0.65,
    metalness: 0.18,
  });
  const fallbackScreenA = new THREE.MeshBasicMaterial({
    map: createCommandScreenTexture('tactical'),
  });
  const fallbackScreenB = new THREE.MeshBasicMaterial({
    map: createCommandScreenTexture('telemetry'),
  });
  const screenMatA = droneFeedMat ?? fallbackScreenA;
  const screenMatB = liveMapMat ?? fallbackScreenB;

  const tireGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.44, 16).rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.47, 10).rotateZ(Math.PI / 2);

  // ---- 1. 6x6 HEAVY MILITARY TRACTOR (Origin z = -4.2 to +1.8) ----
  const tractorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.44, 7.6), darkSteelMat);
  tractorFrame.position.set(0, 0.88, -1.6);
  hiResTractor.add(tractorFrame);

  // Armored flat-nose Oshkosh-style cab
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(2.75, 1.75, 2.75), desertTanMat);
  cabBody.position.set(0, 2.02, -4.05);
  hiResTractor.add(cabBody);

  const cabNoseLower = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.72, 0.56), desertTanMat);
  cabNoseLower.position.set(0, 1.48, -5.52);
  cabNoseLower.rotation.x = 0.25;
  hiResTractor.add(cabNoseLower);

  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.42, 0.36), darkSteelMat);
  frontBumper.position.set(0, 0.96, -5.72);
  hiResTractor.add(frontBumper);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.52, 0.08), darkSteelMat);
  grille.position.set(0, 1.46, -5.58);
  hiResTractor.add(grille);

  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.08), headlightMat);
    hl.position.set(sx * 1.04, 1.0, -5.88);
    hiResTractor.add(hl);
    const turnAmber = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.08), amberMat);
    turnAmber.position.set(sx * 1.28, 1.0, -5.88);
    hiResTractor.add(turnAmber);
    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.68, 1.15), glassMat);
    sideWin.position.set(sx * 1.38, 2.28, -4.1);
    hiResTractor.add(sideWin);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.1), darkSteelMat);
    mirror.position.set(sx * 1.54, 2.22, -4.92);
    hiResTractor.add(mirror);
  }
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.72, 0.08), glassMat);
  windshield.position.set(0, 2.34, -5.42);
  windshield.rotation.x = -0.18;
  hiResTractor.add(windshield);
  const cabRoofHatch = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 0.9), oliveTrimMat);
  cabRoofHatch.position.set(0.4, 2.98, -4.05);
  hiResTractor.add(cabRoofHatch);

  // Generator & Hydraulic Power-Pack module behind tractor cab
  const powerPack = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.65, 2.05), desertTanMat);
  powerPack.position.set(0, 1.95, -1.55);
  hiResTractor.add(powerPack);
  const exhaustStack = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.25, 8), darkSteelMat);
  exhaustStack.position.set(-1.32, 2.35, -2.55);
  hiResTractor.add(exhaustStack);
  const fifthWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.92, 0.24, 12), darkSteelMat);
  fifthWheel.position.set(0, 1.24, 0.75);
  hiResTractor.add(fifthWheel);

  // Tractor 3 axles (6x6)
  for (const wz of [-4.1, -0.35, 1.35]) {
    for (const wx of [-1.24, 1.24]) {
      const t = new THREE.Mesh(tireGeo, tireMat);
      t.position.set(wx, 0.68, wz);
      hiResTractor.add(t);
      wheels.push(t);
      const r = new THREE.Mesh(rimGeo, oliveTrimMat);
      r.position.set(wx, 0.68, wz);
      hiResTractor.add(r);
    }
  }

  const lowResTractor = new THREE.Mesh(new THREE.BoxGeometry(2.75, 2.4, 7.6), desertTanMat);
  lowResTractor.position.set(0, 1.5, -1.8);
  lod.addLevel(hiResTractor, 0);
  lod.addLevel(lowResTractor, 220);
  tractorGroup.add(lod);

  // ---- 2. ARTICULATED SEMI-TRAILER COMMAND SHELTER (Hitch at z = 0.75, length = 9.4m) ----
  trailerGroup.position.set(0, 0, 0.75);
  const trailerUnderframe = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.52, 8.8), darkSteelMat);
  trailerUnderframe.position.set(0, 1.38, 4.35);
  trailerGroup.add(trailerUnderframe);

  // Tandem rear trailer axles
  for (const twz of [6.45, 7.95]) {
    for (const wx of [-1.24, 1.24]) {
      const t = new THREE.Mesh(tireGeo, tireMat);
      t.position.set(wx, 0.68, twz);
      trailerGroup.add(t);
      wheels.push(t);
      const r = new THREE.Mesh(rimGeo, oliveTrimMat);
      r.position.set(wx, 0.68, twz);
      trailerGroup.add(r);
    }
  }

  // 4 Hydraulic Outrigger Stabilizer Legs (matching Reference Image 1)
  const outriggers: MobileCommandOutriggerRig[] = [];
  for (const [ox, oz] of [
    [-1.25, 2.25],
    [1.25, 2.25],
    [-1.25, 5.15],
    [1.25, 5.15],
  ] as Array<[-1 | 1 extends number ? number : number, number]>) {
    const side: -1 | 1 = ox < 0 ? -1 : 1;
    const armPivot = new THREE.Group();
    armPivot.position.set(ox, 1.36, oz);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.68, 0.26), desertTanMat);
    strut.position.set(side * 0.42, -0.64, 0);
    strut.rotation.z = side * 0.56;
    armPivot.add(strut);
    const ram = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.32, 8), darkSteelMat);
    ram.position.set(side * 0.25, -0.58, 0);
    ram.rotation.z = side * 0.35;
    armPivot.add(ram);
    const footMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.1, 10), darkSteelMat);
    footMesh.position.set(side * 0.86, -1.29, 0);
    armPivot.add(footMesh);
    trailerGroup.add(armPivot);
    outriggers.push({ armPivot, footMesh, side });
  }

  // Main Insulated Command Container Shelter (y = 1.66 to 4.46, z = 0.0 to 8.9)
  const shelterFloor = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.18, 8.9), darkSteelMat);
  shelterFloor.position.set(0, 1.72, 4.45);
  trailerGroup.add(shelterFloor);

  const shelterRoof = new THREE.Mesh(new THREE.BoxGeometry(3.22, 0.22, 9.0), desertTanMat);
  shelterRoof.position.set(0, 4.44, 4.45);
  trailerGroup.add(shelterRoof);

  const frontWall = new THREE.Mesh(new THREE.BoxGeometry(3.12, 2.62, 0.16), desertTanMat);
  frontWall.position.set(0, 3.06, 0.05);
  trailerGroup.add(frontWall);

  const rearWall = new THREE.Mesh(new THREE.BoxGeometry(3.12, 2.62, 0.16), desertTanMat);
  rearWall.position.set(0, 3.06, 8.88);
  trailerGroup.add(rearWall);

  for (const sx of [-1.2, 1.2]) {
    const tailLamp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.08), redMat);
    tailLamp.position.set(sx, 1.44, 8.98);
    trailerGroup.add(tailLamp);
  }

  // Structural corner & center bay mullions + Command Stencil Panels
  for (const sx of [-1.52, 1.52]) {
    for (const pz of [0.18, 4.45, 8.72]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.62, 0.32), desertTanMat);
      post.position.set(sx, 3.06, pz);
      trailerGroup.add(post);
    }
    const stencilPlate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 1.45), decalMat);
    stencilPlate.position.set(sx + (sx > 0 ? 0.04 : -0.04), 3.72, 4.45);
    trailerGroup.add(stencilPlate);
  }

  // 4 Opening Hinged Bay Doors + Fold-down Side Deck Platforms (matching Image 1)
  const makeBayDoor = (
    hingeX: number,
    hingeZ: number,
    doorSpanZ: number,
    swingDir: number,
  ): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, 3.06, hingeZ);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.48, doorSpanZ), desertTanMat);
    panel.position.set(0, 0, swingDir * doorSpanZ * 0.5);
    pivot.add(panel);
    const rackBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 1.45, doorSpanZ * 0.72),
      oliveTrimMat,
    );
    rackBox.position.set(hingeX < 0 ? 0.06 : -0.06, 0.06, swingDir * doorSpanZ * 0.5);
    pivot.add(rackBox);
    const doorLed = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.42), screenMatB);
    doorLed.position.set(hingeX < 0 ? 0.08 : -0.08, 0.52, swingDir * doorSpanZ * 0.5);
    pivot.add(doorLed);
    trailerGroup.add(pivot);
    return pivot;
  };

  // Front bay (z 0.34..3.85) & Rear bay (z 4.82..8.56) doors on both sides
  const leftBayDoorL = makeBayDoor(-1.52, 0.36, 1.72, 1);
  const leftBayDoorR = makeBayDoor(-1.52, 3.84, 1.72, -1);
  const rightBayDoorL = makeBayDoor(1.52, 4.84, 1.84, 1);
  const rightBayDoorR = makeBayDoor(1.52, 8.54, 1.84, -1);

  // Opposite fixed side sections so interior stays sheltered while bay doors open cleanly
  const leftRearWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.6, 3.9), desertTanMat);
  leftRearWall.position.set(-1.5, 3.06, 6.72);
  trailerGroup.add(leftRearWall);
  const rightFrontWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.6, 3.9), desertTanMat);
  rightFrontWall.position.set(1.5, 3.06, 2.12);
  trailerGroup.add(rightFrontWall);

  const leftPlatform = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.08, 3.45), oliveTrimMat);
  leftPlatform.position.set(-1.56, 1.74, 2.1);
  trailerGroup.add(leftPlatform);
  const rightPlatform = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.08, 3.65), oliveTrimMat);
  rightPlatform.position.set(1.56, 1.74, 6.68);
  trailerGroup.add(rightPlatform);

  // ---- 3. ILLUMINATED INTERIOR WORKSTATIONS, MULTI-SCREEN WALL & HEADSET OPERATORS ----
  const interiorLightStrip = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 7.6), interiorGlowMat);
  interiorLightStrip.position.set(0, 4.28, 4.45);
  trailerGroup.add(interiorLightStrip);

  const screenWallMeshes: THREE.Mesh[] = [];
  // Central Spine Back-to-Back Monitor Consoles inside trailer
  for (const deskZ of [2.1, 6.65]) {
    const deskBase = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.86, 3.1), darkSteelMat);
    deskBase.position.set(deskZ < 4 ? 0.65 : -0.65, 2.22, deskZ);
    trailerGroup.add(deskBase);

    const wallPanel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.38, 3.15), darkSteelMat);
    wallPanel.position.set(deskZ < 4 ? 0.98 : -0.98, 3.18, deskZ);
    trailerGroup.add(wallPanel);

    const faceDir = deskZ < 4 ? -1 : 1;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        const scr = new THREE.Mesh(
          new THREE.PlaneGeometry(0.88, 0.56),
          (r + c) % 2 === 0 ? screenMatA : screenMatB,
        );
        scr.position.set(
          (deskZ < 4 ? 0.89 : -0.89),
          2.84 + r * 0.62,
          deskZ - 0.96 + c * 0.96,
        );
        scr.rotation.y = faceDir > 0 ? Math.PI / 2 : -Math.PI / 2;
        trailerGroup.add(scr);
        screenWallMeshes.push(scr);
      }
    }
  }

  // 2 Seated Headset Operators working inside Command Shelter
  const operators: MobileCommandOperatorRig[] = [];
  const opA = buildHeadsetOperator(camoUniformMat, skinMat, darkSteelMat, 0.4);
  opA.group.position.set(0.05, 1.82, 2.1);
  opA.group.rotation.y = Math.PI / 2;
  trailerGroup.add(opA.group);
  operators.push(opA);

  const opB = buildHeadsetOperator(camoUniformMat, skinMat, darkSteelMat, 2.1);
  opB.group.position.set(-0.05, 1.82, 6.65);
  opB.group.rotation.y = -Math.PI / 2;
  trailerGroup.add(opB.group);
  operators.push(opB);

  // ---- 4. ROOFTOP SATCOM DISH, HVAC PODS & COMMS ANTENNAS ----
  for (const hz of [1.25, 6.95]) {
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.56, 1.45), desertTanMat);
    hvac.position.set(0, 4.8, hz);
    trailerGroup.add(hvac);
  }

  const satcomDishPivot = new THREE.Group();
  satcomDishPivot.position.set(0.2, 4.55, 3.85);
  const dishPed = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.65, 10), darkSteelMat);
  dishPed.position.y = 0.32;
  satcomDishPivot.add(dishPed);
  const dishCup = new THREE.Mesh(
    new THREE.SphereGeometry(1.18, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.38),
    desertTanMat,
  );
  dishCup.position.set(0, 1.15, 0);
  dishCup.rotation.x = Math.PI * 0.65;
  satcomDishPivot.add(dishCup);
  const dishFeed = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.72, 8), darkSteelMat);
  dishFeed.position.set(0, 1.38, -0.34);
  dishFeed.rotation.x = -0.65;
  satcomDishPivot.add(dishFeed);
  trailerGroup.add(satcomDishPivot);

  for (const [ax, az, ah] of [
    [-1.18, 8.35, 3.8],
    [1.18, 8.35, 2.75],
    [1.15, 5.4, 2.1],
  ]) {
    const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.045, ah, 6), darkSteelMat);
    whip.position.set(ax, 4.55 + ah * 0.5, az);
    trailerGroup.add(whip);
  }
  const roofBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), amberMat);
  roofBeacon.position.set(-1.18, 4.62, 0.45);
  trailerGroup.add(roofBeacon);

  if (iraqiFlagTex) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.85, 6), darkSteelMat);
    pole.position.set(-1.35, 5.42, 0.6);
    trailerGroup.add(pole);
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.65),
      new THREE.MeshStandardMaterial({ map: iraqiFlagTex, roughness: 0.48, side: THREE.DoubleSide }),
    );
    flag.position.set(-0.8, 6.0, 0.6);
    trailerGroup.add(flag);
  }

  return {
    group,
    tractorGroup,
    trailerGroup,
    lod,
    wheels,
    outriggers,
    leftBayDoorL,
    leftBayDoorR,
    rightBayDoorL,
    rightBayDoorR,
    leftPlatform,
    rightPlatform,
    satcomDishPivot,
    interiorGlowMat,
    operators,
    screenWallMeshes,
  };
}

export class MobileCommandTruckController {
  public rig: MobileCommandRig;
  public deployed = false;
  public x = 0;
  public y = 0.04;
  public z = 0;
  public yaw = 0;
  public trailerRelYaw = 0;
  public speed = 0;
  public wheelAngle = 0;
  public doorsOpen = false;
  public doorProgress = 0;
  public interiorX = -0.35;
  public interiorZ = 4.4;

  constructor(rig: MobileCommandRig) {
    this.rig = rig;
    this.rig.group.visible = false;
  }

  public summon(px: number, pz: number, aimYaw: number): void {
    const fwdX = -Math.sin(aimYaw);
    const fwdZ = -Math.cos(aimYaw);
    const rightX = Math.cos(aimYaw);
    const rightZ = -Math.sin(aimYaw);
    this.x = Math.max(-3850, Math.min(3850, px + fwdX * 14 + rightX * 8));
    this.z = Math.max(-3850, Math.min(3850, pz + fwdZ * 14 + rightZ * 8));
    this.y = getWalkableElevationAt(this.x, this.z, 0.04);
    this.yaw = aimYaw + Math.PI * 0.35;
    this.trailerRelYaw = 0;
    this.speed = 0;
    this.deployed = true;
    this.doorsOpen = true;
    this.doorProgress = 0.05;
    this.rig.group.visible = true;
    this.syncRig(0);
  }

  public drive(throttle: number, steer: number, dt: number, obstacles: ObstacleBox[]): void {
    const maxSpeed = 16.5;
    const targetSpeed = Math.max(-8.5, Math.min(maxSpeed, throttle * maxSpeed));
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 3.8);
    if (Math.abs(this.speed) > 1.8 && this.doorsOpen) {
      this.doorsOpen = false;
    }
    if (Math.abs(steer) > 0.04) {
      const sSign = Math.abs(this.speed) > 1.0 ? Math.sign(this.speed) : 1;
      const dYaw = steer * 1.15 * sSign * dt;
      this.yaw -= dYaw;
      this.trailerRelYaw = THREE.MathUtils.clamp(this.trailerRelYaw + dYaw * 0.65, -0.45, 0.45);
    } else {
      this.trailerRelYaw = THREE.MathUtils.lerp(this.trailerRelYaw, 0, Math.min(1, dt * 2.8));
    }

    if (Math.abs(this.speed) > 0.15) {
      const nextX = THREE.MathUtils.clamp(this.x - Math.sin(this.yaw) * this.speed * dt, -3850, 3850);
      const nextZ = THREE.MathUtils.clamp(this.z - Math.cos(this.yaw) * this.speed * dt, -3850, 3850);
      const safe = resolveSweptCircleObstacleStep(this.x, this.z, nextX, nextZ, 3.1, obstacles);
      this.x = safe.x;
      this.z = safe.z;
      this.y = getWalkableElevationAt(this.x, this.z, this.y);
      this.wheelAngle += this.speed * dt * 1.35;
    }
  }

  public walkInside(moveFwd: number, moveStrafe: number, aimYaw: number, dt: number): void {
    const mag = Math.hypot(moveFwd, moveStrafe);
    if (mag > 0.05) {
      const nf = mag > 1 ? moveFwd / mag : moveFwd;
      const ns = mag > 1 ? moveStrafe / mag : moveStrafe;
      const sinY = Math.sin(aimYaw - (this.yaw + this.trailerRelYaw));
      const cosY = Math.cos(aimYaw - (this.yaw + this.trailerRelYaw));
      this.interiorX = THREE.MathUtils.clamp(
        this.interiorX + (-sinY * nf + cosY * ns) * 4.2 * dt,
        -1.22,
        1.22,
      );
      this.interiorZ = THREE.MathUtils.clamp(
        this.interiorZ + (-cosY * nf - sinY * ns) * 4.2 * dt,
        0.55,
        8.25,
      );
    }
  }

  public getInteriorEyeWorld(outPos: THREE.Vector3): THREE.Vector3 {
    const totalYaw = this.yaw + this.trailerRelYaw;
    const s = Math.sin(totalYaw);
    const c = Math.cos(totalYaw);
    // Trailer origin sits at local (0, 0, +0.75) rotated by this.yaw
    const hitchX = this.x + Math.sin(this.yaw) * 0.75;
    const hitchZ = this.z + Math.cos(this.yaw) * 0.75;
    outPos.set(
      hitchX + this.interiorX * c + this.interiorZ * s,
      this.y + 3.45,
      hitchZ - this.interiorX * s + this.interiorZ * c,
    );
    return outPos;
  }

  public getTrailerCommandCenterWorld(outPos: THREE.Vector3): THREE.Vector3 {
    const hitchX = this.x + Math.sin(this.yaw) * 0.75;
    const hitchZ = this.z + Math.cos(this.yaw) * 0.75;
    const totalYaw = this.yaw + this.trailerRelYaw;
    outPos.set(
      hitchX + Math.sin(totalYaw) * 4.45,
      this.y + 2.5,
      hitchZ + Math.cos(totalYaw) * 4.45,
    );
    return outPos;
  }

  public tick(dt: number, elapsedSec: number): void {
    if (!this.deployed) return;
    const targetDoor = this.doorsOpen ? 1 : 0;
    const step = dt * 1.45;
    if (this.doorProgress < targetDoor) {
      this.doorProgress = Math.min(targetDoor, this.doorProgress + step);
    } else if (this.doorProgress > targetDoor) {
      this.doorProgress = Math.max(targetDoor, this.doorProgress - step);
    }
    this.syncRig(elapsedSec);
  }

  private syncRig(elapsedSec: number): void {
    this.rig.group.position.set(this.x, this.y, this.z);
    this.rig.group.rotation.set(0, this.yaw, 0);
    this.rig.trailerGroup.rotation.y = this.trailerRelYaw;

    for (const w of this.rig.wheels) {
      w.rotation.x = -this.wheelAngle;
    }

    const dp = this.doorProgress;
    // Hinged doors swing open outward smoothly (~115 deg)
    const swing = dp * 1.98;
    this.rig.leftBayDoorL.rotation.y = swing;
    this.rig.leftBayDoorR.rotation.y = -swing;
    this.rig.rightBayDoorL.rotation.y = -swing;
    this.rig.rightBayDoorR.rotation.y = swing;
    this.rig.leftPlatform.position.x = -1.56 - dp * 0.45;
    this.rig.rightPlatform.position.x = 1.56 + dp * 0.45;
    this.rig.leftPlatform.visible = dp > 0.12;
    this.rig.rightPlatform.visible = dp > 0.12;

    // Outriggers extend cleanly downward & outward when deployed/open
    const outDeploy = this.doorsOpen || dp > 0.08 ? Math.min(1, dp * 1.35 + 0.1) : 0;
    for (const out of this.rig.outriggers) {
      out.armPivot.rotation.z = out.side * (1 - outDeploy) * 0.58;
      out.armPivot.position.y = 1.36 + (1 - outDeploy) * 0.45;
      out.footMesh.visible = outDeploy > 0.35;
    }

    // Rooftop SATCOM dish slow scanning + operators typing
    this.rig.satcomDishPivot.rotation.y = Math.sin(elapsedSec * 0.45) * 0.9;
    for (const op of this.rig.operators) {
      op.head.rotation.y = Math.sin(elapsedSec * 1.15 + op.phase) * 0.24;
      op.leftArm.rotation.x = Math.sin(elapsedSec * 6.5 + op.phase) * 0.08;
      op.rightArm.rotation.x = Math.cos(elapsedSec * 6.2 + op.phase) * 0.08;
    }
    void _mcVecA;
    void _mcVecB;
  }
}
