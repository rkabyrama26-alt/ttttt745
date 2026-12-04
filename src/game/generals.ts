import * as THREE from 'three';
import type { GeneralOrderKind, NationId, SoldierRole } from './types';
import { NATION_SPECS } from './nations';
import { computeRoleDispersedSlot, SEPARATE_PARADE_BASE } from './spaceAndForestLogic';

export interface AlliedGeneralSpec {
  id: string;
  nameAr: string;
  rankAr: string;
  axis: 'north' | 'east' | 'west' | 'south' | 'parade';
  homePos: [number, number, number];
  defaultFacingYaw: number;
}

export const ALLIED_GENERAL_SPECS: ReadonlyArray<AlliedGeneralSpec> = [
  {
    id: 'gen_north_spearhead',
    nameAr: 'اللواء قائد المحور الشمالي',
    rankAr: 'فريق ركن',
    axis: 'north',
    homePos: [-12, 0.04, -36],
    defaultFacingYaw: 0,
  },
  {
    id: 'gen_west_shield',
    nameAr: 'اللواء قائد قاطع الغرب',
    rankAr: 'لواء ركن',
    axis: 'west',
    homePos: [-135, 0.04, -44],
    defaultFacingYaw: Math.PI * 0.5,
  },
  {
    id: 'gen_reserve_mega',
    nameAr: 'اللواء قائد الاحتياط والمدرعات',
    rankAr: 'فريق ركن',
    axis: 'south',
    homePos: [-205, 0.04, 474],
    defaultFacingYaw: 0,
  },
  {
    id: 'gen_parade_separate',
    nameAr: 'اللواء قائد قاعدة الاستعراض المستقلة',
    rankAr: 'لواء ركن',
    axis: 'parade',
    homePos: [SEPARATE_PARADE_BASE.centerX, 0.04, SEPARATE_PARADE_BASE.standZ - 14],
    defaultFacingYaw: 0,
  },
];

export interface GeneralAxisDirective {
  generalId: string;
  targetX: number;
  targetZ: number;
  pointYaw: number;
  order: GeneralOrderKind;
  axisWaypoints: Array<{ x: number; z: number }>;
}

/**
 * Pure Multi-Axis General Command Planner:
 * Instead of random clumping, each General directs troops onto explicit
 * tactical axes (advance, defense perimeter, cover barriers, or flanking pins).
 */
export function planAlliedGeneralDirective(params: {
  general: AlliedGeneralSpec;
  order: GeneralOrderKind;
  designatedX: number | null;
  designatedZ: number | null;
  activeWarNationCenter: { x: number; z: number } | null;
}): GeneralAxisDirective {
  const { general, order, designatedX, designatedZ, activeWarNationCenter } = params;
  const fallbackX = activeWarNationCenter?.x ?? general.homePos[0];
  const fallbackZ = activeWarNationCenter?.z ?? (general.axis === 'north' ? -180 : general.homePos[2] - 48);

  const anchorX = designatedX ?? fallbackX;
  const anchorZ = designatedZ ?? fallbackZ;

  let tx = general.homePos[0];
  let tz = general.homePos[2];
  const axisWaypoints: Array<{ x: number; z: number }> = [];

  if (order === 'advance') {
    tx = anchorX;
    tz = anchorZ;
    axisWaypoints.push(
      { x: anchorX - 28, z: anchorZ + 16 },
      { x: anchorX, z: anchorZ },
      { x: anchorX + 28, z: anchorZ + 16 },
    );
  } else if (order === 'defend') {
    tx = general.homePos[0];
    tz = general.homePos[2] - 12;
    axisWaypoints.push(
      { x: tx - 24, z: tz },
      { x: tx, z: tz - 10 },
      { x: tx + 24, z: tz },
    );
  } else if (order === 'cover') {
    tx = general.homePos[0];
    tz = general.homePos[2] - 18;
    axisWaypoints.push(
      { x: tx - 18, z: tz + 4 },
      { x: tx + 18, z: tz + 4 },
      { x: tx, z: tz - 8 },
    );
  } else {
    // flank_axes
    const flankOffset = general.axis === 'west' ? -42 : general.axis === 'south' ? 42 : 0;
    tx = anchorX + flankOffset;
    tz = anchorZ + 22;
    axisWaypoints.push(
      { x: anchorX - 48, z: anchorZ + 12 },
      { x: anchorX + 48, z: anchorZ + 12 },
      { x: anchorX, z: anchorZ - 18 },
    );
  }

  const dx = tx - general.homePos[0];
  const dz = tz - general.homePos[2];
  const pointYaw = Math.hypot(dx, dz) > 1 ? Math.atan2(-dx, -dz) : general.defaultFacingYaw;

  return {
    generalId: general.id,
    targetX: tx,
    targetZ: tz,
    pointYaw,
    order,
    axisWaypoints,
  };
}

/**
 * Enemy Nation General AI: activates only when war is declared (`atWar = true`),
 * organizes realistic multi-axis counter-attacks or defense lines while never hitting own assets.
 */
export function evaluateEnemyNationGeneralCommand(params: {
  nationId: NationId;
  atWar: boolean;
  palaceHpRatio: number;
  alliedPressurePos: { x: number; z: number } | null;
}): {
  active: boolean;
  order: GeneralOrderKind;
  gatherX: number;
  gatherZ: number;
  flankX: number;
  flankZ: number;
  pointYaw: number;
} {
  const spec = NATION_SPECS.find((n) => n.id === params.nationId) ?? NATION_SPECS[0];
  const [px, , pz] = spec.palacePos;
  if (!params.atWar) {
    return {
      active: false,
      order: 'defend',
      gatherX: px,
      gatherZ: pz + 32,
      flankX: px + 44,
      flankZ: pz + 24,
      pointYaw: 0,
    };
  }

  const pressureX = params.alliedPressurePos?.x ?? spec.borderPos[0];
  const pressureZ = params.alliedPressurePos?.z ?? spec.borderPos[2];
  const order: GeneralOrderKind =
    params.palaceHpRatio < 0.65 ? 'defend' : params.palaceHpRatio < 0.85 ? 'cover' : 'flank_axes';

  const dirX = pressureX - px;
  const dirZ = pressureZ - pz;
  const dist = Math.max(1, Math.hypot(dirX, dirZ));
  const stepOut = order === 'defend' ? 52 : 98;
  const gatherX = px + (dirX / dist) * stepOut;
  const gatherZ = pz + (dirZ / dist) * stepOut;
  const perpX = -dirZ / dist;
  const perpZ = dirX / dist;
  const flankX = gatherX + perpX * 48;
  const flankZ = gatherZ + perpZ * 48;

  return {
    active: true,
    order,
    gatherX,
    gatherZ,
    flankX,
    flankZ,
    pointYaw: Math.atan2(-dirX, -dirZ),
  };
}

/**
 * Generates clean separated deployment plans for a specific soldier role.
 */
export function buildRoleSeparatedDeploymentSlots(params: {
  role: SoldierRole;
  count: number;
  targetX: number;
  targetZ: number;
  facingYaw?: number;
}): Array<{ x: number; z: number; role: SoldierRole }> {
  const count = Math.max(1, Math.min(50, Math.round(params.count)));
  const out: Array<{ x: number; z: number; role: SoldierRole }> = [];
  for (let i = 0; i < count; i++) {
    const slot = computeRoleDispersedSlot({
      role: params.role,
      index: i,
      total: count,
      anchorX: params.targetX,
      anchorZ: params.targetZ,
      facingYaw: params.facingYaw ?? 0,
    });
    out.push({ x: slot.x, z: slot.z, role: params.role });
  }
  return out;
}

export interface GeneralVisualRig {
  group: THREE.Group;
  rightArmPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  headGroup: THREE.Group;
  commandRing: THREE.Mesh;
}

export function buildGeneralOfficerRig(
  faction: 'ally' | 'enemy',
  accentHex = 0x15803d,
): GeneralVisualRig {
  const group = new THREE.Group();
  const uniformMat = new THREE.MeshStandardMaterial({
    color: faction === 'ally' ? 0x3b4832 : accentHex,
    roughness: 0.72,
    metalness: 0.14,
  });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.8 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xdba980, roughness: 0.72 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.28, metalness: 0.85 });
  const sashMat = new THREE.MeshStandardMaterial({
    color: faction === 'ally' ? 0xce1126 : 0x991b1b,
    roughness: 0.55,
  });

  // Articulated Knees + Boots + Legs
  for (const lx of [-0.14, 0.14]) {
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.082, 0.5, 9), uniformMat);
    thigh.position.set(lx, 0.76, 0);
    thigh.castShadow = true;
    group.add(thigh);
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.064, 0.46, 9), uniformMat);
    calf.position.set(lx, 0.34, 0);
    group.add(calf);
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.15, 5, 8).rotateX(Math.PI / 2), bootMat);
    boot.position.set(lx, 0.08, -0.04);
    group.add(boot);
  }

  // Sculpted Officer Tunic + Collar + Red Command Sash + Gold Belt
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.21, 0.76, 12), uniformMat);
  torso.scale.set(1.12, 1.0, 0.72);
  torso.position.y = 1.38;
  torso.castShadow = true;
  group.add(torso);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.135, 0.11, 10), uniformMat);
  collar.position.y = 1.77;
  group.add(collar);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.12, 9), skinMat);
  neck.position.y = 1.83;
  group.add(neck);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.09, 12), bootMat);
  belt.scale.set(1.1, 1.0, 0.76);
  belt.position.y = 1.02;
  group.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.05), goldMat);
  buckle.position.set(0, 1.02, -0.185);
  group.add(buckle);

  const sash = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.72, 0.35), sashMat);
  sash.rotation.z = 0.38;
  sash.position.set(0, 1.38, 0);
  group.add(sash);

  // Gold Shoulder Epaulettes (distinct 4-star General rank insignia)
  for (const ex of [-0.26, 0.26]) {
    const ep = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.13), goldMat);
    ep.position.set(ex, 1.74, 0);
    group.add(ep);
  }

  // Head + Facial Features + Gold-Braided Officer Peaked Cap
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.97, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.168, 12, 10), skinMat);
  head.scale.set(0.92, 1.08, 0.98);
  headGroup.add(head);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.06, 6).rotateX(-Math.PI * 0.45), skinMat);
  nose.position.set(0, -0.01, -0.16);
  headGroup.add(nose);
  for (const ex of [-0.055, 0.055]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), bootMat);
    eye.position.set(ex, 0.03, -0.15);
    headGroup.add(eye);
  }
  const mustache = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.065, 4, 6).rotateZ(Math.PI / 2), bootMat);
  mustache.position.set(0, -0.045, -0.155);
  headGroup.add(mustache);

  const capCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.168, 0.13, 12), uniformMat);
  capCrown.position.set(0, 0.17, 0.01);
  headGroup.add(capCrown);
  const capBand = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.045, 12), sashMat);
  capBand.position.set(0, 0.1, 0);
  headGroup.add(capBand);
  const capVisor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.028, 0.14), bootMat);
  capVisor.rotation.x = 0.22;
  capVisor.position.set(0, 0.09, -0.17);
  headGroup.add(capVisor);
  const capCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), goldMat);
  capCrest.position.set(0, 0.16, -0.18);
  headGroup.add(capCrest);
  group.add(headGroup);

  // Articulated Left Arm (bent elbow at hip) + Right Pointing Arm (shoulders + forearm + baton)
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.31, 1.66, 0);
  leftArmPivot.add(new THREE.Mesh(new THREE.SphereGeometry(0.082, 8, 6), uniformMat));
  const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.054, 0.3, 8), uniformMat);
  lUpper.position.set(0, -0.14, 0);
  leftArmPivot.add(lUpper);
  const lFore = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.042, 0.28, 8), uniformMat);
  lFore.position.set(0, -0.34, -0.08);
  lFore.rotation.x = 0.55;
  leftArmPivot.add(lFore);
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 6), skinMat);
  lHand.position.set(0, -0.45, -0.16);
  leftArmPivot.add(lHand);
  group.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.31, 1.66, 0);
  rightArmPivot.add(new THREE.Mesh(new THREE.SphereGeometry(0.082, 8, 6), uniformMat));
  const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.054, 0.3, 8), uniformMat);
  rUpper.position.set(0, -0.14, 0);
  rightArmPivot.add(rUpper);
  const rFore = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.042, 0.3, 8), uniformMat);
  rFore.position.set(0, -0.36, -0.09);
  rFore.rotation.x = 0.58;
  rightArmPivot.add(rFore);
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), skinMat);
  rHand.position.set(0, -0.48, -0.18);
  rightArmPivot.add(rHand);
  const baton = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 6), goldMat);
  baton.rotation.x = Math.PI / 2;
  baton.position.set(0, -0.48, -0.34);
  rightArmPivot.add(baton);
  group.add(rightArmPivot);

  // Subtle Ground Command Aura Ring (zero text, clean tactical identification)
  const commandRing = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.42, 24),
    new THREE.MeshBasicMaterial({
      color: faction === 'ally' ? 0xfacc15 : 0xef4444,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    }),
  );
  commandRing.rotation.x = -Math.PI / 2;
  commandRing.position.y = 0.06;
  group.add(commandRing);

  return { group, rightArmPivot, leftArmPivot, headGroup, commandRing };
}
