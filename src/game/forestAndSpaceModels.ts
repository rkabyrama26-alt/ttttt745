import * as THREE from 'three';
import {
  CONCRETE_FACILITY_WALL_OBSTACLES,
  SEPARATE_PARADE_BASE,
  SEPARATE_PARADE_WALL_OBSTACLES,
} from './spaceAndForestLogic';
import { buildChinookTransportHelicopterRig } from './arsenalAndAirModels';
import { mergeStaticMeshesByMaterial } from './meshOptimizer';

export interface TransportHelicopterRig {
  group: THREE.Group;
  lod: THREE.LOD;
  mainRotorPivot: THREE.Group;
  tailRotorPivot: THREE.Group;
  rearRotorPivot?: THREE.Group;
  cabinDoorMesh: THREE.Mesh;
  rocketPods: THREE.Group;
  searchlight: THREE.Mesh;
}

export interface SeparateParadeBaseHandle {
  group: THREE.Group;
  concreteWallsGroup: THREE.Group;
  updateParade: (elapsedSec: number) => void;
}

const _tmpObj = new THREE.Object3D();

export function createIraqiFlagCanvasTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Red stripe
    ctx.fillStyle = '#ce1126';
    ctx.fillRect(0, 0, 512, 106);
    // White stripe
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 106, 512, 108);
    // Black stripe
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 214, 512, 106);
    // Green Takbir emblem ("الله أكبر")
    ctx.fillStyle = '#007a3d';
    ctx.font = 'bold 58px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('الله أكبر', 256, 162);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}



export function buildTransportHelicopterRig(flagTex: THREE.Texture): TransportHelicopterRig {
  return buildChinookTransportHelicopterRig(flagTex);
}

export function buildSeparateParadeBaseGroup(flagTex: THREE.Texture): SeparateParadeBaseHandle {
  const group = new THREE.Group();
  const concreteWallsGroup = new THREE.Group();

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9 });
  const plazaMat = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.85 });
  const marbleMat = new THREE.MeshStandardMaterial({ color: 0xe7e0d3, roughness: 0.55 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35, metalness: 0.7 });
  const redCarpetMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.85 });
  const flagMat = new THREE.MeshStandardMaterial({ map: flagTex, roughness: 0.55, side: THREE.DoubleSide });

  // 1. Concrete Blast Perimeter Walls for Separate Parade Base & Key Iraqi Facilities
  for (const w of SEPARATE_PARADE_WALL_OBSTACLES) {
    const ww = w.maxX - w.minX;
    const wd = w.maxZ - w.minZ;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(ww, 7.6, wd), wallMat);
    mesh.position.set((w.minX + w.maxX) * 0.5, 3.8, (w.minZ + w.maxZ) * 0.5);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  for (const w of CONCRETE_FACILITY_WALL_OBSTACLES) {
    const ww = w.maxX - w.minX;
    const wd = w.maxZ - w.minZ;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(ww, 5.2, wd), wallMat);
    mesh.position.set((w.minX + w.maxX) * 0.5, 2.6, (w.minZ + w.maxZ) * 0.5);
    concreteWallsGroup.add(mesh);
  }

  // 2. Separate Parade Base Interior Asphalt Plaza & Reviewing Grandstand
  const cx = SEPARATE_PARADE_BASE.centerX;
  const cz = SEPARATE_PARADE_BASE.centerZ;
  const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(285, 225), plazaMat);
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.set(cx, 0.03, cz);
  group.add(asphalt);

  const stand = new THREE.Mesh(
    new THREE.BoxGeometry(SEPARATE_PARADE_BASE.standWidth, SEPARATE_PARADE_BASE.standHeight, SEPARATE_PARADE_BASE.standDepth),
    marbleMat,
  );
  stand.position.set(cx, SEPARATE_PARADE_BASE.standHeight * 0.5, SEPARATE_PARADE_BASE.standZ);
  group.add(stand);

  const carpet = new THREE.Mesh(new THREE.BoxGeometry(SEPARATE_PARADE_BASE.standWidth - 4, 0.06, 6.2), redCarpetMat);
  carpet.position.set(cx, SEPARATE_PARADE_BASE.standHeight + 0.03, SEPARATE_PARADE_BASE.standZ);
  group.add(carpet);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(SEPARATE_PARADE_BASE.standWidth + 2, 0.45, 11.5), goldMat);
  canopy.position.set(cx, SEPARATE_PARADE_BASE.standHeight + 4.4, SEPARATE_PARADE_BASE.standZ);
  group.add(canopy);

  // Two Giant Iraqi Flag Masts Flanking Separate Parade Plaza
  for (const fx of [-26, 26]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 18, 8), goldMat);
    pole.position.set(cx + fx, 9, SEPARATE_PARADE_BASE.standZ - 4);
    group.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 4.4), flagMat);
    flag.position.set(cx + fx + 3.6, 15.5, SEPARATE_PARADE_BASE.standZ - 4);
    group.add(flag);
  }

  // Instanced Ceremonial Parade Soldiers inside the Separate Parade Base (48 marching honor guards - 1 draw call!)
  const guardCount = 48;
  const guardBodyInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.24, 0.22, 1.55, 7),
    new THREE.MeshStandardMaterial({ color: 0x3b4832, roughness: 0.72 }),
    guardCount,
  );
  const guardHelmInst = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.22, 7, 6),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 }),
    guardCount,
  );
  guardBodyInst.frustumCulled = false;
  guardHelmInst.frustumCulled = false;
  group.add(guardBodyInst, guardHelmInst);

  const updateParade = (elapsedSec: number) => {
    const cycle = (elapsedSec * 4.5) % 180;
    for (let i = 0; i < guardCount; i++) {
      const col = i % 8;
      const row = Math.floor(i / 8);
      const rawX = cx - 90 + ((cycle + row * 12) % 180);
      const gz = SEPARATE_PARADE_BASE.paradeAvenueCenterZ + (col - 3.5) * 3.4;
      const stepBob = Math.abs(Math.sin(elapsedSec * 6.5 + row * 0.5)) * 0.08;
      _tmpObj.position.set(rawX, 0.8 + stepBob, gz);
      _tmpObj.rotation.set(0, -Math.PI * 0.5, 0);
      _tmpObj.scale.set(1, 1, 1);
      _tmpObj.updateMatrix();
      guardBodyInst.setMatrixAt(i, _tmpObj.matrix);

      _tmpObj.position.set(rawX, 1.72 + stepBob, gz);
      _tmpObj.updateMatrix();
      guardHelmInst.setMatrixAt(i, _tmpObj.matrix);
    }
    guardBodyInst.instanceMatrix.needsUpdate = true;
    guardHelmInst.instanceMatrix.needsUpdate = true;
  };
  updateParade(0);
  mergeStaticMeshesByMaterial(group);
  mergeStaticMeshesByMaterial(concreteWallsGroup);

  return { group, concreteWallsGroup, updateParade };
}
