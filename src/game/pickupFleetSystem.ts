import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  PICKUP_FLEET_COUNT,
  computePickupFormationSlot,
  computePickupStagingSlot,
  getWalkableElevationAt,
  shouldUnitEngageHostileTarget,
} from './rules';
import { buildMilitaryPickupRig, type PickupTechnicalRig } from './tacticalVehicleModels';
import type { PickupDriverOrder } from './types';

export interface PickupHostileTarget {
  id: string;
  x: number;
  y: number;
  z: number;
  isActiveThreat: boolean;
  hp: number;
}

export interface PickupUnitState {
  index: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  wheelAngle: number;
  turretYaw: number;
  turretPitch: number;
  phase: 'empty' | 'boarding' | 'driving' | 'formed';
  boardProgress: number;
  crewBoarded: boolean;
  fireCooldown: number;
  flashTimer: number;
  targetX: number;
  targetZ: number;
}

export class PickupFleetSystem {
  public readonly root = new THREE.Group();
  public readonly units: PickupUnitState[] = [];
  public summoned = false;
  public driverOrder: PickupDriverOrder = 'escort';
  public mountedIndex: number | null = null;

  private readonly bodyInst: THREE.InstancedMesh;
  private readonly trimInst: THREE.InstancedMesh;
  private readonly lightsInst: THREE.InstancedMesh;
  private readonly tireInst: THREE.InstancedMesh;
  private readonly turretInst: THREE.InstancedMesh;
  private readonly driverInst: THREE.InstancedMesh;
  private readonly gunnerInst: THREE.InstancedMesh;
  private readonly boardWalkInst: THREE.InstancedMesh;
  private readonly dustInst: THREE.InstancedMesh;
  private readonly flashInst: THREE.InstancedMesh;

  private readonly detailRigs: PickupTechnicalRig[] = [];
  private readonly dustParticles: Array<{
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    maxLife: number;
    scale: number;
  }> = [];
  private dustCursor = 0;

  private readonly _dummy = new THREE.Object3D();
  private readonly _mat4 = new THREE.Matrix4();
  private readonly _quat = new THREE.Quaternion();
  private readonly _euler = new THREE.Euler();
  private readonly _pos = new THREE.Vector3();
  private readonly _scale = new THREE.Vector3();
  private readonly _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

  private anchorX = 0;
  private anchorZ = 0;
  private playerGunnerCooldown = 0;
  private playerGunnerFlashTimer = 0;
  public playerRecoil = 0;

  constructor(iraqiFlagTex?: THREE.Texture) {
    const count = PICKUP_FLEET_COUNT;

    // 1. Jet-black Double-Cab Land Cruiser 70 body (hood + 4-door cab + rear bed)
    const bodyGeo = mergeGeometries([
      new THREE.BoxGeometry(1.9, 0.6, 1.48).translate(0, 1.08, -1.78),
      new THREE.BoxGeometry(1.9, 0.64, 2.02).translate(0, 1.08, -0.05),
      new THREE.BoxGeometry(1.82, 0.12, 1.88).translate(0, 2.08, 0.02),
      new THREE.BoxGeometry(1.84, 0.72, 0.14).translate(0, 1.72, 0.9),
      new THREE.BoxGeometry(0.1, 0.74, 1.74).translate(-0.86, 1.72, -0.02),
      new THREE.BoxGeometry(0.1, 0.74, 1.74).translate(0.86, 1.72, -0.02),
      new THREE.BoxGeometry(0.1, 0.68, 1.7).translate(-0.91, 1.32, 1.76),
      new THREE.BoxGeometry(0.1, 0.68, 1.7).translate(0.91, 1.32, 1.76),
      new THREE.BoxGeometry(1.84, 0.62, 0.1).translate(0, 1.28, 2.58),
    ])!;
    const blackPaintMat = new THREE.MeshStandardMaterial({
      color: 0x11151c,
      roughness: 0.34,
      metalness: 0.48,
    });
    this.bodyInst = new THREE.InstancedMesh(bodyGeo, blackPaintMat, count);

    // 2. Matte-black tubular bullbar, winch bumper, snorkel, flared arches & rear rollbar hoop
    const trimGeo = mergeGeometries([
      new THREE.BoxGeometry(1.8, 0.28, 5.15).translate(0, 0.58, 0),
      new THREE.BoxGeometry(2.08, 0.26, 0.28).translate(0, 0.74, -2.66),
      new THREE.BoxGeometry(1.98, 0.07, 0.08).translate(0, 1.26, -2.72),
      new THREE.BoxGeometry(1.98, 0.06, 0.08).translate(0, 1.02, -2.72),
      new THREE.BoxGeometry(0.07, 0.56, 0.08).translate(-0.95, 1.0, -2.72),
      new THREE.BoxGeometry(0.07, 0.56, 0.08).translate(-0.44, 1.0, -2.72),
      new THREE.BoxGeometry(0.07, 0.56, 0.08).translate(0.44, 1.0, -2.72),
      new THREE.BoxGeometry(0.07, 0.56, 0.08).translate(0.95, 1.0, -2.72),
      // Right A-pillar snorkel
      new THREE.CylinderGeometry(0.055, 0.055, 1.05, 7).rotateX(-0.3).translate(0.99, 1.74, -1.04),
      new THREE.CylinderGeometry(0.095, 0.075, 0.18, 7).translate(0.99, 2.18, -0.88),
      // Flared fenders
      new THREE.BoxGeometry(0.16, 0.24, 0.96).translate(-0.98, 0.94, -1.52),
      new THREE.BoxGeometry(0.16, 0.24, 0.96).translate(0.98, 0.94, -1.52),
      new THREE.BoxGeometry(0.16, 0.24, 0.96).translate(-0.98, 0.94, 1.56),
      new THREE.BoxGeometry(0.16, 0.24, 0.96).translate(0.98, 0.94, 1.56),
      // Rear bed rollbar hoop
      new THREE.CylinderGeometry(0.045, 0.045, 0.72, 7).translate(-0.8, 1.76, 1.08),
      new THREE.CylinderGeometry(0.045, 0.045, 0.72, 7).translate(0.8, 1.76, 1.08),
      new THREE.CylinderGeometry(0.045, 0.045, 1.62, 7).rotateZ(Math.PI * 0.5).translate(0, 2.1, 1.08),
      // Tinted windshield & bed floor
      new THREE.BoxGeometry(1.66, 0.62, 0.06).rotateX(-0.32).translate(0, 1.72, -0.92),
      new THREE.BoxGeometry(1.9, 0.16, 1.68).translate(0, 0.98, 1.76),
    ])!;
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x0b0e14,
      roughness: 0.62,
      metalness: 0.36,
    });
    this.trimInst = new THREE.InstancedMesh(trimGeo, trimMat, count);

    // 3. Headlights + Bumper LED Lightbar + Silver Winch
    const lightsGeo = mergeGeometries([
      new THREE.BoxGeometry(0.32, 0.22, 0.08).translate(-0.68, 1.1, -2.53),
      new THREE.BoxGeometry(0.32, 0.22, 0.08).translate(0.68, 1.1, -2.53),
      new THREE.BoxGeometry(0.86, 0.09, 0.1).translate(0, 0.94, -2.73),
      new THREE.BoxGeometry(0.44, 0.18, 0.22).translate(0, 0.76, -2.74),
    ])!;
    this.lightsInst = new THREE.InstancedMesh(
      lightsGeo,
      new THREE.MeshBasicMaterial({ color: 0xfef3c7 }),
      count,
    );

    // 4. Spinning Offroad Tires (400 instances)
    const tireGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.32, 12).rotateZ(Math.PI * 0.5);
    this.tireInst = new THREE.InstancedMesh(
      tireGeo,
      new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.9, metalness: 0.08 }),
      count * 4,
    );

    // 5. Rear Pedestal Heavy DShK Turret (yaw-animated independently)
    const turretGeo = mergeGeometries([
      new THREE.CylinderGeometry(0.06, 0.09, 1.22, 7).translate(0, 0.61, -0.12),
      new THREE.BoxGeometry(0.16, 0.2, 0.66).translate(0, 1.28, -0.32),
      new THREE.CylinderGeometry(0.032, 0.042, 1.18, 7).rotateX(Math.PI * 0.5).translate(0, 1.3, -1.08),
      new THREE.BoxGeometry(0.22, 0.22, 0.28).translate(-0.18, 1.22, -0.24),
    ])!;
    this.turretInst = new THREE.InstancedMesh(
      turretGeo,
      new THREE.MeshStandardMaterial({ color: 0x1e242d, roughness: 0.4, metalness: 0.74 }),
      count,
    );

    // 6. Cab Driver + 7. Bed Gunner (scaled to 0 when parked empty at Mega-Base!)
    const crewSeatedGeo = mergeGeometries([
      new THREE.BoxGeometry(0.38, 0.46, 0.24).translate(0, 0.23, 0),
      new THREE.SphereGeometry(0.13, 8, 7).translate(0, 0.56, 0),
    ])!;
    const crewStandingGeo = mergeGeometries([
      new THREE.BoxGeometry(0.36, 0.64, 0.24).translate(0, 0.32, 0),
      new THREE.BoxGeometry(0.4, 0.48, 0.26).translate(0, 0.88, 0),
      new THREE.SphereGeometry(0.14, 8, 7).translate(0, 1.24, 0),
    ])!;
    const soldierMat = new THREE.MeshStandardMaterial({ color: 0x8f7d5e, roughness: 0.78 });
    this.driverInst = new THREE.InstancedMesh(crewSeatedGeo, soldierMat, count);
    this.gunnerInst = new THREE.InstancedMesh(crewStandingGeo, soldierMat, count);

    // 8. 200 Boarding Crew Soldiers (walk from barracks to empty pickups when summoned)
    this.boardWalkInst = new THREE.InstancedMesh(crewStandingGeo, soldierMat, count * 2);

    // 9. Pooled Tire Dust & Muzzle Flashes
    this.dustInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(0.45, 0),
      new THREE.MeshBasicMaterial({ color: 0xc2a87a, transparent: true, opacity: 0.45, depthWrite: false }),
      160,
    );
    this.flashInst = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.18, 0.72, 6).rotateX(-Math.PI * 0.5),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      24,
    );

    for (const inst of [
      this.bodyInst,
      this.trimInst,
      this.lightsInst,
      this.tireInst,
      this.turretInst,
      this.driverInst,
      this.gunnerInst,
      this.boardWalkInst,
      this.dustInst,
      this.flashInst,
    ]) {
      inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      inst.frustumCulled = false;
      this.root.add(inst);
    }

    // Two detailed THREE.LOD technical rigs for close-up / player-mounted rear MG gunning
    for (let r = 0; r < 2; r++) {
      const rig = buildMilitaryPickupRig(iraqiFlagTex);
      rig.group.visible = false;
      this.root.add(rig.group);
      this.detailRigs.push(rig);
    }

    for (let i = 0; i < 160; i++) {
      this.dustParticles.push({
        x: 0,
        y: -20,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 0,
      });
    }

    this.resetToStagedEmpty();
  }

  public resetToStagedEmpty(): void {
    this.units.length = 0;
    this.summoned = false;
    this.mountedIndex = null;
    this.driverOrder = 'escort';
    for (let i = 0; i < PICKUP_FLEET_COUNT; i++) {
      const slot = computePickupStagingSlot(i);
      const sy = getWalkableElevationAt(slot.x, slot.z, 0);
      this.units.push({
        index: i,
        x: slot.x,
        y: sy,
        z: slot.z,
        yaw: slot.yaw,
        speed: 0,
        wheelAngle: 0,
        turretYaw: slot.yaw,
        turretPitch: 0.04,
        phase: 'empty',
        boardProgress: 0,
        crewBoarded: false,
        fireCooldown: (i % 5) * 0.09,
        flashTimer: 0,
        targetX: slot.x,
        targetZ: slot.z,
      });
    }
    this.syncInstances(0);
  }

  public summonFleet(anchorX: number, anchorZ: number): void {
    this.anchorX = anchorX;
    this.anchorZ = anchorZ;
    this.summoned = true;
    this.driverOrder = 'escort';
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (u.phase === 'empty') {
        u.phase = 'boarding';
        u.boardProgress = 0;
        u.crewBoarded = false;
      } else {
        u.phase = 'driving';
      }
      const fSlot = computePickupFormationSlot({
        index: i,
        anchorX,
        anchorZ,
        order: 'escort',
        headingYaw: 0,
      });
      u.targetX = fSlot.x;
      u.targetZ = fSlot.z;
    }
  }

  public setDriverOrder(order: PickupDriverOrder, anchorX: number, anchorZ: number): void {
    this.driverOrder = order;
    this.anchorX = anchorX;
    this.anchorZ = anchorZ;
    if (!this.summoned) {
      this.summonFleet(anchorX, anchorZ);
      return;
    }
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (u.phase === 'empty') {
        u.phase = 'boarding';
        u.boardProgress = 0;
      } else if (u.phase === 'formed' && order !== 'stop') {
        u.phase = 'driving';
      }
      const fSlot = computePickupFormationSlot({
        index: i,
        anchorX,
        anchorZ,
        order,
        headingYaw: 0,
      });
      u.targetX = fSlot.x;
      u.targetZ = fSlot.z;
    }
  }

  public getNearestPickupIndex(x: number, z: number, maxDist = 14): number | null {
    let bestIdx: number | null = null;
    let bestD = maxDist;
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      const d = Math.hypot(u.x - x, u.z - z);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  public mountGunner(index: number): boolean {
    const u = this.units[index];
    if (!u) return false;
    u.crewBoarded = true;
    if (u.phase === 'empty') u.phase = 'formed';
    this.mountedIndex = index;
    return true;
  }

  public dismountGunner(): { x: number; y: number; z: number } | null {
    if (this.mountedIndex === null) return null;
    const u = this.units[this.mountedIndex];
    this.mountedIndex = null;
    if (!u) return null;
    return {
      x: u.x - Math.cos(u.yaw) * 2.4,
      y: u.y,
      z: u.z + Math.sin(u.yaw) * 2.4,
    };
  }

  public getGunnerCameraPose(
    aimYaw: number,
    aimPitch: number,
    outEye: THREE.Vector3,
    outLook: THREE.Vector3,
  ): boolean {
    if (this.mountedIndex === null) return false;
    const u = this.units[this.mountedIndex];
    if (!u) return false;
    u.turretYaw = aimYaw;
    u.turretPitch = Math.max(-0.28, Math.min(0.65, aimPitch));
    const rearSin = Math.sin(u.yaw);
    const rearCos = Math.cos(u.yaw);
    const turretX = u.x + rearSin * 1.52;
    const turretZ = u.z + rearCos * 1.52;
    const gunY = u.y + 2.38;
    const camBack = 1.65;
    outEye.set(
      turretX + Math.sin(aimYaw) * camBack,
      gunY + 0.48 - Math.sin(u.turretPitch) * 0.25,
      turretZ + Math.cos(aimYaw) * camBack,
    );
    outLook.set(
      turretX - Math.sin(aimYaw) * 45,
      gunY + Math.sin(u.turretPitch) * 45,
      turretZ - Math.cos(aimYaw) * 45,
    );
    return true;
  }

  public getDriverCameraPose(
    aimYaw: number,
    aimPitch: number,
    outEye: THREE.Vector3,
    outLook: THREE.Vector3,
  ): boolean {
    if (this.mountedIndex === null) return false;
    const u = this.units[this.mountedIndex];
    if (!u) return false;
    u.turretYaw = aimYaw;
    u.turretPitch = Math.max(-0.28, Math.min(0.65, aimPitch));
    const camDist = 9.4;
    const orbitPitch = Math.max(-0.14, Math.min(0.32, aimPitch * 0.42));
    const px = u.x;
    const py = u.y + 2.25;
    const pz = u.z;
    const shoulder = 1.65;
    outEye.set(
      px + Math.sin(aimYaw) * Math.cos(orbitPitch) * camDist + Math.cos(aimYaw) * shoulder,
      Math.max(u.y + 1.85, py + 1.75 - Math.sin(orbitPitch) * camDist * 0.5),
      pz + Math.cos(aimYaw) * Math.cos(orbitPitch) * camDist - Math.sin(aimYaw) * shoulder,
    );
    const cp = Math.cos(aimPitch);
    outLook.set(
      px - Math.sin(aimYaw) * cp * 26,
      py + 0.35 + Math.sin(aimPitch) * 26,
      pz - Math.cos(aimYaw) * cp * 26,
    );
    return true;
  }

  public driveMountedPickup(throttle: number, steer: number, dt: number): void {
    if (this.mountedIndex === null) return;
    const u = this.units[this.mountedIndex];
    if (!u) return;
    const targetSpeed = Math.max(-12, Math.min(24, throttle * 23));
    u.speed += (targetSpeed - u.speed) * Math.min(1, dt * 4.8);
    if (Math.abs(steer) > 0.04) {
      const steerDir = Math.abs(u.speed) > 1.2 ? Math.sign(u.speed) : 1;
      u.yaw -= steer * 1.65 * steerDir * dt;
    }
    if (Math.abs(u.speed) > 0.2) {
      const step = u.speed * dt;
      u.x = Math.max(-3900, Math.min(3900, u.x - Math.sin(u.yaw) * step));
      u.z = Math.max(-3900, Math.min(3900, u.z - Math.cos(u.yaw) * step));
      u.y = getWalkableElevationAt(u.x, u.z, u.y);
      u.wheelAngle += step * 2.15;
      if (Math.abs(u.speed) > 5 && Math.random() < dt * 8) {
        this.emitDust(u.x + Math.sin(u.yaw) * 2.2, u.y, u.z + Math.cos(u.yaw) * 2.2, Math.abs(u.speed));
      }
      u.phase = 'driving';
    } else {
      u.phase = 'formed';
    }
  }

  public firePlayerMountedMg(
    aimYaw: number,
    aimPitch: number,
    outMuzzle: THREE.Vector3,
    outDir: THREE.Vector3,
  ): boolean {
    if (this.mountedIndex === null || this.playerGunnerCooldown > 0) return false;
    const u = this.units[this.mountedIndex];
    if (!u) return false;
    this.playerGunnerCooldown = 0.085;
    this.playerGunnerFlashTimer = 0.06;
    this.playerRecoil = 1.0;
    u.flashTimer = 0.06;
    const rearSin = Math.sin(u.yaw);
    const rearCos = Math.cos(u.yaw);
    const baseTurretX = u.x + rearSin * 1.52;
    const baseTurretZ = u.z + rearCos * 1.52;
    const cp = Math.cos(aimPitch);
    outDir.set(-Math.sin(aimYaw) * cp, Math.sin(aimPitch), -Math.cos(aimYaw) * cp).normalize();
    outMuzzle.set(
      baseTurretX + outDir.x * 1.4,
      u.y + 2.34 + outDir.y * 1.4,
      baseTurretZ + outDir.z * 1.4,
    );
    return true;
  }

  private emitDust(x: number, y: number, z: number, speed: number): void {
    const p = this.dustParticles[this.dustCursor];
    this.dustCursor = (this.dustCursor + 1) % this.dustParticles.length;
    p.x = x + (Math.random() - 0.5) * 0.9;
    p.y = y + 0.22;
    p.z = z + (Math.random() - 0.5) * 0.9;
    p.vx = (Math.random() - 0.5) * 1.4;
    p.vy = 0.8 + Math.random() * 1.2;
    p.vz = (Math.random() - 0.5) * 1.4;
    p.maxLife = 0.55 + Math.random() * 0.35;
    p.life = p.maxLife;
    p.scale = Math.min(1.8, 0.5 + speed * 0.06);
  }

  public tick(
    dt: number,
    elapsedSec: number,
    playerX: number,
    playerZ: number,
    warDeclared: boolean,
    hostiles: ReadonlyArray<PickupHostileTarget>,
    onTracerShot?: (
      sx: number,
      sy: number,
      sz: number,
      target: PickupHostileTarget,
      damage: number,
    ) => void,
  ): void {
    this.playerGunnerCooldown = Math.max(0, this.playerGunnerCooldown - dt);
    this.playerGunnerFlashTimer = Math.max(0, this.playerGunnerFlashTimer - dt);
    this.playerRecoil = Math.max(0, this.playerRecoil - dt * 8.5);

    if (this.summoned && this.driverOrder === 'escort') {
      this.anchorX += (playerX - this.anchorX) * Math.min(1, dt * 1.6);
      this.anchorZ += (playerZ - this.anchorZ) * Math.min(1, dt * 1.6);
    }

    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      u.flashTimer = Math.max(0, u.flashTimer - dt);
      u.fireCooldown = Math.max(0, u.fireCooldown - dt);

      if (this.mountedIndex === i) {
        u.crewBoarded = true;
        continue;
      }

      if (u.phase === 'boarding') {
        u.boardProgress = Math.min(1, u.boardProgress + dt * 0.48);
        if (u.boardProgress >= 1) {
          u.crewBoarded = true;
          u.phase = 'driving';
        }
      } else if (u.phase === 'driving' || (this.summoned && this.driverOrder !== 'stop')) {
        if (this.driverOrder === 'stop') {
          u.speed = Math.max(0, u.speed - dt * 26);
        } else {
          const fSlot = computePickupFormationSlot({
            index: i,
            anchorX: this.anchorX,
            anchorZ: this.anchorZ,
            order: this.driverOrder,
            headingYaw: elapsedSec * 0.15,
          });
          const fx = fSlot.x;
          const fz = fSlot.z;
          u.targetX = fx;
          u.targetZ = fz;
          const dx = fx - u.x;
          const dz = fz - u.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 2.2) {
            const desiredYaw = Math.atan2(-dx, -dz);
            let yawDiff = desiredYaw - u.yaw;
            while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
            while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
            u.yaw += Math.max(-dt * 2.5, Math.min(dt * 2.5, yawDiff));
            const targetSpeed = Math.min(24, 6 + dist * 0.45);
            u.speed += (targetSpeed - u.speed) * Math.min(1, dt * 3.8);
            const step = Math.min(dist, u.speed * dt);
            u.x += -Math.sin(u.yaw) * step;
            u.z += -Math.cos(u.yaw) * step;
            u.y = getWalkableElevationAt(u.x, u.z, u.y);
            u.wheelAngle += step * 2.15;
            if ((i + Math.floor(elapsedSec * 12)) % 9 === 0 && u.speed > 5) {
              this.emitDust(u.x + Math.sin(u.yaw) * 2.2, u.y, u.z + Math.cos(u.yaw) * 2.2, u.speed);
            }
            u.phase = 'driving';
          } else {
            u.speed = Math.max(0, u.speed - dt * 22);
            u.phase = 'formed';
          }
        }
      } else {
        u.speed = Math.max(0, u.speed - dt * 20);
      }

      // Defensive gunnery ONLY against verified active threats outside Iraq homeland (ZERO random shooting!)
      if (this.mountedIndex !== i && u.crewBoarded && hostiles.length > 0) {
        let nearestTarget: PickupHostileTarget | null = null;
        let bestDist = 145;
        for (let h = 0; h < hostiles.length; h++) {
          const tgt = hostiles[h];
          if (tgt.hp <= 0) continue;
          if (
            !shouldUnitEngageHostileTarget({
              shooterFaction: 'ally',
              targetExists: tgt.isActiveThreat,
              targetX: tgt.x,
              targetZ: tgt.z,
              warActiveOrOrdered: warDeclared || tgt.isActiveThreat,
            })
          ) {
            continue;
          }
          const d = Math.hypot(tgt.x - u.x, tgt.z - u.z);
          if (d < bestDist) {
            bestDist = d;
            nearestTarget = tgt;
          }
        }
        if (nearestTarget) {
          const tdx = nearestTarget.x - u.x;
          const tdz = nearestTarget.z - u.z;
          u.turretYaw = Math.atan2(-tdx, -tdz);
          if (u.fireCooldown <= 0 && onTracerShot) {
            u.fireCooldown = 0.42 + (i % 4) * 0.08;
            u.flashTimer = 0.06;
            const rearX = u.x + Math.sin(u.yaw) * 1.4;
            const rearZ = u.z + Math.cos(u.yaw) * 1.4;
            onTracerShot(rearX, u.y + 2.35, rearZ, nearestTarget, 9);
          }
        } else {
          u.turretYaw = u.yaw;
        }
      } else if (this.mountedIndex !== i) {
        u.turretYaw = u.yaw;
      }
    }

    for (let p = 0; p < this.dustParticles.length; p++) {
      const dp = this.dustParticles[p];
      if (dp.life > 0) {
        dp.life = Math.max(0, dp.life - dt);
        dp.x += dp.vx * dt;
        dp.y += dp.vy * dt;
        dp.z += dp.vz * dt;
        dp.scale += dt * 1.4;
      }
    }

    this.syncInstances(elapsedSec, playerX, playerZ);
  }

  private syncInstances(elapsedSec: number, playerX = 0, playerZ = 0): void {
    // Pick up to 2 pickups to render with full high-detail THREE.LOD rig (mounted pickup + closest pickup)
    const detailIndices = new Set<number>();
    if (this.mountedIndex !== null) {
      detailIndices.add(this.mountedIndex);
    }
    let closestIdx = -1;
    let closestDist = 36;
    for (let i = 0; i < this.units.length; i++) {
      if (detailIndices.has(i)) continue;
      const d = Math.hypot(this.units[i].x - playerX, this.units[i].z - playerZ);
      if (d < closestDist) {
        closestDist = d;
        closestIdx = i;
      }
    }
    if (closestIdx >= 0) detailIndices.add(closestIdx);

    const detailArr = Array.from(detailIndices);
    for (let r = 0; r < this.detailRigs.length; r++) {
      const rig = this.detailRigs[r];
      const uIdx = detailArr[r];
      if (uIdx === undefined) {
        rig.group.visible = false;
        continue;
      }
      const u = this.units[uIdx];
      rig.group.visible = true;
      rig.group.position.set(u.x, u.y, u.z);
      rig.group.rotation.set(0, u.yaw, 0);
      rig.driverGroup.visible = u.crewBoarded;
      rig.coDriverGroup.visible = u.crewBoarded;
      rig.gunnerTorso.visible = u.crewBoarded;
      rig.turretYawPivot.rotation.y = u.turretYaw - u.yaw;
      rig.gunPitchPivot.rotation.x = u.turretPitch;
      rig.gunRecoilGroup.position.z = uIdx === this.mountedIndex ? this.playerRecoil * 0.14 : 0;
      rig.muzzleFlash.visible = u.flashTimer > 0 || (uIdx === this.mountedIndex && this.playerGunnerFlashTimer > 0);
      for (const w of rig.wheels) w.rotation.x = -u.wheelAngle;
    }

    let flashCursor = 0;
    const wheelOffsets: ReadonlyArray<readonly [number, number]> = [
      [-0.98, -1.52],
      [0.98, -1.52],
      [-0.98, 1.56],
      [0.98, 1.56],
    ];

    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      const useDetail = detailIndices.has(i);
      const sYaw = Math.sin(u.yaw);
      const cYaw = Math.cos(u.yaw);

      if (useDetail) {
        this.bodyInst.setMatrixAt(i, this._zeroMat);
        this.trimInst.setMatrixAt(i, this._zeroMat);
        this.lightsInst.setMatrixAt(i, this._zeroMat);
        this.turretInst.setMatrixAt(i, this._zeroMat);
        this.driverInst.setMatrixAt(i, this._zeroMat);
        this.gunnerInst.setMatrixAt(i, this._zeroMat);
        for (let w = 0; w < 4; w++) {
          this.tireInst.setMatrixAt(i * 4 + w, this._zeroMat);
        }
      } else {
        this._pos.set(u.x, u.y, u.z);
        this._euler.set(0, u.yaw, 0);
        this._quat.setFromEuler(this._euler);
        this._scale.set(1, 1, 1);
        this._mat4.compose(this._pos, this._quat, this._scale);
        this.bodyInst.setMatrixAt(i, this._mat4);
        this.trimInst.setMatrixAt(i, this._mat4);
        this.lightsInst.setMatrixAt(i, this._mat4);

        // 4 spinning tires
        for (let w = 0; w < 4; w++) {
          const [wx, wz] = wheelOffsets[w];
          this._dummy.position.set(
            u.x + wx * cYaw + wz * sYaw,
            u.y + 0.46,
            u.z - wx * sYaw + wz * cYaw,
          );
          this._dummy.rotation.set(0, u.yaw, 0);
          this._dummy.rotateX(-u.wheelAngle);
          this._dummy.scale.set(1, 1, 1);
          this._dummy.updateMatrix();
          this.tireInst.setMatrixAt(i * 4 + w, this._dummy.matrix);
        }

        // Rear MG Turret
        const turX = u.x + sYaw * 1.52;
        const turZ = u.z + cYaw * 1.52;
        this._dummy.position.set(turX, u.y + 1.06, turZ);
        this._dummy.rotation.set(0, u.turretYaw, 0);
        this._dummy.scale.set(1, 1, 1);
        this._dummy.updateMatrix();
        this.turretInst.setMatrixAt(i, this._dummy.matrix);

        if (u.crewBoarded) {
          this._dummy.position.set(
            u.x + -0.42 * cYaw + -0.34 * sYaw,
            u.y + 1.2,
            u.z - -0.42 * sYaw + -0.34 * cYaw,
          );
          this._dummy.rotation.set(0, u.yaw, 0);
          this._dummy.scale.set(1, 1, 1);
          this._dummy.updateMatrix();
          this.driverInst.setMatrixAt(i, this._dummy.matrix);

          this._dummy.position.set(
            turX + Math.sin(u.turretYaw) * 0.44,
            u.y + 1.06,
            turZ + Math.cos(u.turretYaw) * 0.44,
          );
          this._dummy.rotation.set(0, u.turretYaw, 0);
          this._dummy.scale.set(1, 1, 1);
          this._dummy.updateMatrix();
          this.gunnerInst.setMatrixAt(i, this._dummy.matrix);
        } else {
          this.driverInst.setMatrixAt(i, this._zeroMat);
          this.gunnerInst.setMatrixAt(i, this._zeroMat);
        }
      }

      // Boarding crew walk animation (2 soldiers per pickup)
      if (u.phase === 'boarding' && !u.crewBoarded) {
        const p = u.boardProgress;
        for (let c = 0; c < 2; c++) {
          const sideSign = c === 0 ? -1 : 1;
          const startX = u.x + sideSign * (11 + (i % 5) * 1.4);
          const startZ = u.z + 8;
          const endX = c === 0 ? u.x - 0.9 * cYaw : u.x + sYaw * 2.3;
          const endZ = c === 0 ? u.z + 0.9 * sYaw : u.z + cYaw * 2.3;
          const wx = startX + (endX - startX) * p;
          const wz = startZ + (endZ - startZ) * p;
          this._dummy.position.set(wx, u.y + Math.abs(Math.sin(elapsedSec * 9 + i + c)) * 0.08, wz);
          this._dummy.rotation.set(0, Math.atan2(-(endX - startX), -(endZ - startZ)), 0);
          this._dummy.scale.set(1, 1, 1);
          this._dummy.updateMatrix();
          this.boardWalkInst.setMatrixAt(i * 2 + c, this._dummy.matrix);
        }
      } else {
        this.boardWalkInst.setMatrixAt(i * 2, this._zeroMat);
        this.boardWalkInst.setMatrixAt(i * 2 + 1, this._zeroMat);
      }

      if (u.flashTimer > 0 && flashCursor < 24 && !useDetail) {
        const rearX = u.x + sYaw * 1.52 - Math.sin(u.turretYaw) * 1.7;
        const rearZ = u.z + cYaw * 1.52 - Math.cos(u.turretYaw) * 1.7;
        this._dummy.position.set(rearX, u.y + 2.36, rearZ);
        this._dummy.rotation.set(0, u.turretYaw, 0);
        this._dummy.scale.set(1, 1, 1);
        this._dummy.updateMatrix();
        this.flashInst.setMatrixAt(flashCursor++, this._dummy.matrix);
      }
    }

    while (flashCursor < 24) {
      this.flashInst.setMatrixAt(flashCursor++, this._zeroMat);
    }

    for (let p = 0; p < this.dustParticles.length; p++) {
      const dp = this.dustParticles[p];
      if (dp.life > 0) {
        const s = dp.scale * (dp.life / dp.maxLife);
        this._dummy.position.set(dp.x, dp.y, dp.z);
        this._dummy.rotation.set(dp.life * 2, dp.scale, 0);
        this._dummy.scale.set(s, s, s);
        this._dummy.updateMatrix();
        this.dustInst.setMatrixAt(p, this._dummy.matrix);
      } else {
        this.dustInst.setMatrixAt(p, this._zeroMat);
      }
    }

    this.bodyInst.instanceMatrix.needsUpdate = true;
    this.trimInst.instanceMatrix.needsUpdate = true;
    this.lightsInst.instanceMatrix.needsUpdate = true;
    this.tireInst.instanceMatrix.needsUpdate = true;
    this.turretInst.instanceMatrix.needsUpdate = true;
    this.driverInst.instanceMatrix.needsUpdate = true;
    this.gunnerInst.instanceMatrix.needsUpdate = true;
    this.boardWalkInst.instanceMatrix.needsUpdate = true;
    this.dustInst.instanceMatrix.needsUpdate = true;
    this.flashInst.instanceMatrix.needsUpdate = true;
  }
}
