import * as THREE from 'three';
import { NATION_SPECS } from './nations';
import { ALL_AIRPORT_SPECS, GREAT_INTEL_HALL } from './rules';
import type { AirspaceTrack, NationStatus } from './types';

interface AnalystAnimationItem {
  group: THREE.Group;
  head: THREE.Mesh;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  phase: number;
}

const WORLD_LANDMASS_POLYS: ReadonlyArray<ReadonlyArray<[number, number]>> = [
  // North America
  [
    [0.06, 0.22], [0.16, 0.16], [0.28, 0.18], [0.31, 0.29], [0.24, 0.39], [0.18, 0.45], [0.12, 0.35],
  ],
  // South America
  [
    [0.24, 0.49], [0.32, 0.54], [0.34, 0.68], [0.27, 0.84], [0.23, 0.72], [0.21, 0.56],
  ],
  // Europe
  [
    [0.44, 0.18], [0.54, 0.16], [0.58, 0.25], [0.51, 0.32], [0.43, 0.31],
  ],
  // Africa
  [
    [0.44, 0.36], [0.55, 0.36], [0.60, 0.49], [0.56, 0.72], [0.49, 0.76], [0.44, 0.56], [0.41, 0.44],
  ],
  // Middle East & Asia
  [
    [0.57, 0.33], [0.66, 0.21], [0.85, 0.19], [0.91, 0.31], [0.84, 0.46], [0.76, 0.51], [0.67, 0.48], [0.60, 0.41],
  ],
  // Australia
  [
    [0.79, 0.61], [0.89, 0.60], [0.91, 0.74], [0.81, 0.76],
  ],
];

const WORLD_HUBS: ReadonlyArray<[number, number]> = [
  [0.21, 0.28], // North Atlantic Hub
  [0.48, 0.25], // Europe
  [0.58, 0.38], // Baghdad / Middle East Central Hub
  [0.64, 0.41], // Gulf
  [0.75, 0.36], // East Asia
  [0.86, 0.31], // Pacific Rim
  [0.52, 0.52], // East Africa
  [0.29, 0.61], // South America
];

export function renderWorldAirCorridorsCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tracks: ReadonlyArray<AirspaceTrack>,
  timeSec: number,
): void {
  // Deep electric-blue atmospheric background matching Reference Image 2
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#021530');
  bg.addColorStop(0.55, '#042754');
  bg.addColorStop(1, '#02183a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle lat/lon telemetry grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= w; gx += 64) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let gy = 0; gy <= h; gy += 48) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }

  // Bright illuminated icy-cyan continents (exact glow feel of Image 2)
  ctx.save();
  ctx.shadowColor = 'rgba(56, 189, 248, 0.7)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = 'rgba(186, 230, 253, 0.86)';
  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 1.6;
  for (const poly of WORLD_LANDMASS_POLYS) {
    ctx.beginPath();
    for (let i = 0; i < poly.length; i++) {
      const px = poly[i][0] * w;
      const py = poly[i][1] * h;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Sweeping international airway arcs anchored cleanly on Middle East / Baghdad hub [2]
  const [hx, hy] = WORLD_HUBS[2];
  for (let i = 0; i < WORLD_HUBS.length; i++) {
    if (i === 2) continue;
    const [tx, ty] = WORLD_HUBS[i];
    const cx = ((hx + tx) * 0.5) * w;
    const cy = (Math.min(hy, ty) - 0.1) * h;

    ctx.strokeStyle = 'rgba(103, 232, 249, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(hx * w, hy * h);
    ctx.quadraticCurveTo(cx, cy, tx * w, ty * h);
    ctx.stroke();

    // Animated moving pulse bead along international air corridor
    const t = ((timeSec * 0.14 + i * 0.19) % 1 + 1) % 1;
    const omt = 1 - t;
    const px = omt * omt * (hx * w) + 2 * omt * t * cx + t * t * (tx * w);
    const py = omt * omt * (hy * h) + 2 * omt * t * cy + t * t * (ty * h);
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(px, py, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Project live simulation airspace tracks onto regional sector inset (Right panel of display)
  const mapX0 = w * 0.52;
  const mapY0 = h * 0.24;
  const mapW = w * 0.16;
  const mapH = h * 0.28;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.strokeRect(mapX0, mapY0, mapW, mapH);

  for (let i = 0; i < tracks.length; i++) {
    const tr = tracks[i];
    const nx = Math.max(0, Math.min(1, (tr.x + 1200) / 1500));
    const nz = Math.max(0, Math.min(1, (tr.z + 1800) / 3150));
    const sx = mapX0 + nx * mapW;
    const sy = mapY0 + nz * mapH;
    ctx.fillStyle =
      tr.iff === 'hostile'
        ? '#f43f5e'
        : tr.iff === 'civilian'
          ? '#fef08a'
          : '#34d399';
    ctx.beginPath();
    ctx.arc(sx, sy, tr.iff === 'hostile' ? 3.2 : 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function renderRegionalTacticalAirspaceCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tracks: ReadonlyArray<AirspaceTrack>,
  nations: ReadonlyArray<NationStatus>,
  timeSec: number,
): void {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#021229');
  bg.addColorStop(1, '#05244d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Crisp radar coordinate grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= w; gx += 64) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let gy = 0; gy <= h; gy += 64) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }

  const toX = (wx: number) => Math.max(12, Math.min(w - 12, ((wx + 1250) / 1550) * w));
  const toY = (wz: number) => Math.max(12, Math.min(h - 12, ((wz + 1850) / 3200) * h));

  // Sweeping radar beam centered on Iraq HQ
  const hqX = toX(0);
  const hqY = toY(24);
  const sweepAng = (timeSec * 0.85) % (Math.PI * 2);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(hqX, hqY);
  ctx.lineTo(hqX + Math.cos(sweepAng) * 260, hqY + Math.sin(sweepAng) * 260);
  ctx.stroke();
  for (const r of [60, 120, 190]) {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.beginPath();
    ctx.arc(hqX, hqY, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Iraq Sovereign Airspace Boundary Box
  ctx.fillStyle = 'rgba(14, 165, 233, 0.14)';
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
  ctx.lineWidth = 1.6;
  const iqMinX = toX(-515);
  const iqMaxX = toX(130);
  const iqMinY = toY(-455);
  const iqMaxY = toY(975);
  ctx.fillRect(iqMinX, iqMinY, iqMaxX - iqMinX, iqMaxY - iqMinY);
  ctx.strokeRect(iqMinX, iqMinY, iqMaxX - iqMinX, iqMaxY - iqMinY);

  // Neighboring Nations & Diplomatic Status Nodes
  for (let i = 0; i < NATION_SPECS.length; i++) {
    const spec = NATION_SPECS[i];
    const st = nations.find((n) => n.id === spec.id);
    const nx = toX(spec.palacePos[0]);
    const ny = toY(spec.palacePos[2]);
    ctx.fillStyle = st?.atWar ? 'rgba(244, 63, 94, 0.25)' : 'rgba(56, 189, 248, 0.16)';
    ctx.strokeStyle = st?.atWar ? '#f43f5e' : '#38bdf8';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(nx, ny, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Airport hubs
  ctx.fillStyle = '#bae6fd';
  for (let i = 0; i < ALL_AIRPORT_SPECS.length; i++) {
    const ap = ALL_AIRPORT_SPECS[i];
    ctx.fillRect(toX(ap.apronPos[0]) - 2, toY(ap.apronPos[2]) - 2, 4, 4);
  }

  // Draw live active airline corridors & flight vector tracks (100% live tracks!)
  for (let i = 0; i < tracks.length; i++) {
    const tr = tracks[i];
    const sx = toX(tr.x);
    const sy = toY(tr.z);

    if (
      tr.originX !== undefined &&
      tr.originZ !== undefined &&
      tr.destX !== undefined &&
      tr.destZ !== undefined
    ) {
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.28)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(toX(tr.originX), toY(tr.originZ));
      ctx.lineTo(toX(tr.destX), toY(tr.destZ));
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const fwdX = -Math.sin(tr.yaw);
    const fwdY = -Math.cos(tr.yaw);
    const perpX = -fwdY;
    const perpY = fwdX;

    ctx.fillStyle =
      tr.iff === 'hostile'
        ? '#f43f5e'
        : tr.iff === 'civilian'
          ? '#fde047'
          : tr.kind === 'uav_drone'
            ? '#38bdf8'
            : '#34d399';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;

    // Directional crisp chevron / radar blip
    const sz = tr.kind === 'civilian_airliner' ? 6.5 : tr.iff === 'hostile' ? 6.5 : 5.2;
    ctx.beginPath();
    ctx.moveTo(sx + fwdX * sz, sy + fwdY * sz);
    ctx.lineTo(sx - fwdX * sz * 0.65 + perpX * sz * 0.65, sy - fwdY * sz * 0.65 + perpY * sz * 0.65);
    ctx.lineTo(sx - fwdX * sz * 0.25, sy - fwdY * sz * 0.25);
    ctx.lineTo(sx - fwdX * sz * 0.65 - perpX * sz * 0.65, sy - fwdY * sz * 0.65 - perpY * sz * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Velocity leader vector line
    ctx.strokeStyle = ctx.fillStyle;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + fwdX * 14, sy + fwdY * 14);
    ctx.stroke();
  }
}

export class GreatIntelHallSystem {
  public readonly group = new THREE.Group();
  public readonly worldMapCanvas: HTMLCanvasElement;
  public readonly worldMapCtx: CanvasRenderingContext2D;
  public readonly worldMapTex: THREE.CanvasTexture;

  public readonly tacticalMapCanvas: HTMLCanvasElement;
  public readonly tacticalMapCtx: CanvasRenderingContext2D;
  public readonly tacticalMapTex: THREE.CanvasTexture;

  private readonly analysts: AnalystAnimationItem[] = [];
  private lastScreenRefresh = 0;

  constructor(
    intelScreenMat: THREE.MeshStandardMaterial,
    droneFeedMat: THREE.MeshStandardMaterial,
    liveMapMat: THREE.MeshStandardMaterial,
  ) {
    this.worldMapCanvas = document.createElement('canvas');
    this.worldMapCanvas.width = 1024;
    this.worldMapCanvas.height = 384;
    this.worldMapCtx = this.worldMapCanvas.getContext('2d')!;
    this.worldMapTex = new THREE.CanvasTexture(this.worldMapCanvas);
    this.worldMapTex.colorSpace = THREE.SRGBColorSpace;

    this.tacticalMapCanvas = document.createElement('canvas');
    this.tacticalMapCanvas.width = 1024;
    this.tacticalMapCanvas.height = 384;
    this.tacticalMapCtx = this.tacticalMapCanvas.getContext('2d')!;
    this.tacticalMapTex = new THREE.CanvasTexture(this.tacticalMapCanvas);
    this.tacticalMapTex.colorSpace = THREE.SRGBColorSpace;

    // Seed crisp initial maps right away
    renderWorldAirCorridorsCanvas(this.worldMapCtx, 1024, 384, [], 0);
    renderRegionalTacticalAirspaceCanvas(this.tacticalMapCtx, 1024, 384, [], [], 0);
    this.worldMapTex.needsUpdate = true;
    this.tacticalMapTex.needsUpdate = true;

    const { minX, maxX, minZ, maxZ, floorY, ceilingY, centerX, centerZ } = GREAT_INTEL_HALL;
    const width = maxX - minX; // 56m
    const depth = maxZ - minZ; // 44m
    const wallHeight = ceilingY - floorY; // 6.7m
    const wallMidY = floorY + wallHeight * 0.5;

    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x0f1f3a,
      roughness: 0.45,
      metalness: 0.25,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      color: 0x09162d,
      roughness: 0.5,
      metalness: 0.35,
    });
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x162b4a,
      roughness: 0.24,
      metalness: 0.38,
    });
    const deskTopMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.32,
      metalness: 0.14,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.42,
      metalness: 0.65,
    });
    const ledBlueMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const ledWhiteBlueMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });

    const worldMapMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.worldMapTex,
      emissive: 0x38bdf8,
      emissiveMap: this.worldMapTex,
      emissiveIntensity: 0.92,
      roughness: 0.14,
    });
    const tacticalAirMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.tacticalMapTex,
      emissive: 0x0ea5e9,
      emissiveMap: this.tacticalMapTex,
      emissiveIntensity: 0.94,
      roughness: 0.14,
    });

    // 1. Structural Hall Envelope (Floor, Ceiling, Perimeter Walls — tucked cleanly under y=-0.5)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(width, 0.2, depth), floorMat);
    floor.position.set(centerX, floorY - 0.1, centerZ);
    floor.receiveShadow = true;
    this.group.add(floor);

    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(width, 0.25, depth), ceilingMat);
    ceiling.position.set(centerX, ceilingY + 0.12, centerZ);
    this.group.add(ceiling);

    const northWall = new THREE.Mesh(new THREE.BoxGeometry(width, wallHeight, 0.35), wallMat);
    northWall.position.set(centerX, wallMidY, minZ);
    this.group.add(northWall);
    const southWall = new THREE.Mesh(new THREE.BoxGeometry(width, wallHeight, 0.35), wallMat);
    southWall.position.set(centerX, wallMidY, maxZ);
    this.group.add(southWall);
    const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, wallHeight, depth), wallMat);
    westWall.position.set(minX, wallMidY, centerZ);
    this.group.add(westWall);
    const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, wallHeight, depth), wallMat);
    eastWall.position.set(maxX, wallMidY, centerZ);
    this.group.add(eastWall);

    // 2. Electric-Blue Ceiling Linear LED Grid & Overhead Track Projectors (InstancedMesh matching Image 2)
    const dummy = new THREE.Object3D();
    const stripXs = [-21, -14, -7, 0, 7, 14, 21];
    const stripInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.28, 0.08, depth - 3),
      ledBlueMat,
      stripXs.length,
    );
    stripXs.forEach((sx, idx) => {
      dummy.position.set(sx, ceilingY - 0.06, centerZ);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      stripInst.setMatrixAt(idx, dummy.matrix);
    });
    stripInst.instanceMatrix.needsUpdate = true;
    this.group.add(stripInst);

    // Main Bright Center Overhead Light Bars & Hanging Truss Spotlight Canisters
    const trussZs = [20, 30, 40, 50];
    const mainBarInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(width - 6, 0.14, 0.42),
      ledWhiteBlueMat,
      trussZs.length,
    );
    trussZs.forEach((tz, idx) => {
      dummy.position.set(centerX, ceilingY - 0.24, tz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mainBarInst.setMatrixAt(idx, dummy.matrix);
    });
    mainBarInst.instanceMatrix.needsUpdate = true;
    this.group.add(mainBarInst);

    const spotInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.18, 0.24, 0.52, 8),
      darkMetalMat,
      16,
    );
    let spIdx = 0;
    for (const tz of trussZs) {
      for (const sx of [-18, -6, 6, 18]) {
        dummy.position.set(sx, ceilingY - 0.56, tz);
        dummy.rotation.set(0.2, 0, 0);
        dummy.updateMatrix();
        spotInst.setMatrixAt(spIdx++, dummy.matrix);
      }
    }
    spotInst.instanceMatrix.needsUpdate = true;
    this.group.add(spotInst);

    // Glowing floor corridor trim strips
    for (const fx of [-26.2, 26.2]) {
      const floorStrip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, depth - 4), ledBlueMat);
      floorStrip.position.set(fx, floorY + 0.02, centerZ);
      this.group.add(floorStrip);
    }

    // 3. Two Colossal Panoramic Glowing Map Walls (North World Corridors Wall & East Tactical Airspace Wall)
    const northBezel = new THREE.Mesh(new THREE.BoxGeometry(44.6, 5.5, 0.24), darkMetalMat);
    northBezel.position.set(centerX, floorY + 3.65, minZ + 0.32);
    this.group.add(northBezel);
    const northScreen = new THREE.Mesh(new THREE.PlaneGeometry(43.8, 5.15), worldMapMat);
    northScreen.position.set(centerX, floorY + 3.65, minZ + 0.46);
    this.group.add(northScreen);

    const eastBezel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 5.5, 36.6), darkMetalMat);
    eastBezel.position.set(maxX - 0.32, floorY + 3.65, centerZ);
    this.group.add(eastBezel);
    const eastScreen = new THREE.Mesh(new THREE.PlaneGeometry(35.8, 5.15), tacticalAirMat);
    eastScreen.position.set(maxX - 0.46, floorY + 3.65, centerZ);
    eastScreen.rotation.y = -Math.PI / 2;
    this.group.add(eastScreen);

    // West Wall Dual Live Drone & Situation Video Screens (100% live simulation video!)
    for (const [wz, wMat] of [
      [25, droneFeedMat],
      [43, liveMapMat],
    ] as Array<[number, THREE.MeshStandardMaterial]>) {
      const wBezel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.8, 13.6), darkMetalMat);
      wBezel.position.set(minX + 0.32, floorY + 3.4, wz);
      this.group.add(wBezel);
      const wScr = new THREE.Mesh(new THREE.PlaneGeometry(13.0, 4.4), wMat);
      wScr.position.set(minX + 0.46, floorY + 3.4, wz);
      wScr.rotation.y = Math.PI / 2;
      this.group.add(wScr);
    }

    // Glowing Exit Return Portal Pad at South-West Corner (walk near or click HUD button to ascend back up)
    const exitPad = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.05, 0.14, 18), ledBlueMat);
    exitPad.position.set(-22, floorY + 0.08, 51);
    this.group.add(exitPad);

    // 4. Multi-Row Light-Grey/White Long Analyst Consoles + Multi-Monitors + Swivel Chairs + 20 Seated Analysts
    const rowZs = [19.5, 27.5, 35.5, 43.5];
    const analystXs = [-18.5, -10.5, -2.5, 6.5, 14.5];
    const totalStations = rowZs.length * analystXs.length; // 20 stations

    const deskSlabInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(40.0, 0.12, 1.45),
      deskTopMat,
      rowZs.length,
    );
    rowZs.forEach((rz, rIdx) => {
      dummy.position.set(-2.0, floorY + 0.84, rz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      deskSlabInst.setMatrixAt(rIdx, dummy.matrix);
    });
    deskSlabInst.instanceMatrix.needsUpdate = true;
    this.group.add(deskSlabInst);

    const pedInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.62, 0.78, 1.25),
      darkMetalMat,
      totalStations,
    );
    const chairSeatInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.66, 0.12, 0.62),
      darkMetalMat,
      totalStations,
    );
    const chairBackInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.62, 0.82, 0.12),
      darkMetalMat,
      totalStations,
    );
    const chairBaseInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.32, 0.42, 0.42, 6),
      darkMetalMat,
      totalStations,
    );

    const monLeftInst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1.18, 0.66),
      tacticalAirMat,
      totalStations,
    );
    const monMidInst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1.18, 0.66),
      worldMapMat,
      totalStations,
    );
    const monRightInst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1.05, 0.62),
      intelScreenMat,
      totalStations,
    );

    const uniformMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.62, metalness: 0.12 });
    const collarMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.72, metalness: 0.05 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a78b, roughness: 0.74, metalness: 0.04 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85, metalness: 0.05 });
    const headsetMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.36, metalness: 0.68 });

    const torsoGeo = new THREE.CylinderGeometry(0.21, 0.165, 0.54, 10).scale(1.12, 1.0, 0.68);
    const collarGeo = new THREE.CylinderGeometry(0.085, 0.11, 0.09, 10);
    const neckGeo = new THREE.CylinderGeometry(0.056, 0.066, 0.1, 8);
    const headGeo = new THREE.SphereGeometry(0.145, 12, 10).scale(0.92, 1.08, 0.98);
    const hairGeo = new THREE.SphereGeometry(0.156, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56);
    const noseGeo = new THREE.ConeGeometry(0.015, 0.05, 6).rotateX(Math.PI * 0.45);
    const headsetGeo = new THREE.TorusGeometry(0.154, 0.016, 6, 12, Math.PI);
    const shoulderGeo = new THREE.SphereGeometry(0.078, 8, 6);
    const upperArmGeo = new THREE.CylinderGeometry(0.052, 0.046, 0.24, 8);
    const forearmGeo = new THREE.CylinderGeometry(0.044, 0.036, 0.24, 8);
    const handGeo = new THREE.SphereGeometry(0.04, 7, 6).scale(0.95, 0.68, 1.25);
    const thighGeo = new THREE.CylinderGeometry(0.078, 0.068, 0.38, 8).rotateX(Math.PI * 0.46);

    let idx = 0;
    for (let r = 0; r < rowZs.length; r++) {
      const rz = rowZs[r];
      for (let c = 0; c < analystXs.length; c++) {
        const ax = analystXs[c];

        // Desk cabinet pedestal
        dummy.position.set(ax + 1.9, floorY + 0.4, rz);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        pedInst.setMatrixAt(idx, dummy.matrix);

        // Ergonomic swivel chair facing North (-Z toward giant world map screen)
        const chairZ = rz + 0.98;
        dummy.position.set(ax, floorY + 0.22, chairZ);
        dummy.updateMatrix();
        chairBaseInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(ax, floorY + 0.52, chairZ);
        dummy.updateMatrix();
        chairSeatInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(ax, floorY + 0.96, chairZ + 0.26);
        dummy.updateMatrix();
        chairBackInst.setMatrixAt(idx, dummy.matrix);

        // Triple widescreen glowing blue monitors per station (facing South toward analyst)
        const monY = floorY + 1.28;
        const monZ = rz - 0.36;
        dummy.position.set(ax - 1.25, monY, monZ + 0.08);
        dummy.rotation.set(0, 0.16, 0);
        dummy.updateMatrix();
        monLeftInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(ax, monY, monZ);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        monMidInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(ax + 1.22, monY, monZ + 0.08);
        dummy.rotation.set(0, -0.16, 0);
        dummy.updateMatrix();
        monRightInst.setMatrixAt(idx, dummy.matrix);

        // Seated Contoured Analyst facing North (-Z -> rotation.y = Math.PI)
        const ag = new THREE.Group();
        ag.position.set(ax, floorY + 0.88, rz + 0.86);
        ag.rotation.y = Math.PI;
        ag.add(new THREE.Mesh(torsoGeo, uniformMat));

        const collar = new THREE.Mesh(collarGeo, collarMat);
        collar.position.set(0, 0.27, 0);
        ag.add(collar);
        const neck = new THREE.Mesh(neckGeo, skinMat);
        neck.position.set(0, 0.33, 0.01);
        ag.add(neck);

        for (const lx of [-0.11, 0.11]) {
          const thigh = new THREE.Mesh(thighGeo, uniformMat);
          thigh.position.set(lx, -0.25, 0.18);
          ag.add(thigh);
        }

        const head = new THREE.Mesh(headGeo, skinMat);
        head.position.set(0, 0.44, 0.02);
        const hair = new THREE.Mesh(hairGeo, hairMat);
        hair.position.set(0, 0.016, -0.016);
        head.add(hair);
        const nose = new THREE.Mesh(noseGeo, skinMat);
        nose.position.set(0, -0.01, 0.14);
        head.add(nose);
        const hs = new THREE.Mesh(headsetGeo, headsetMat);
        hs.position.set(0, 0.02, 0);
        head.add(hs);
        ag.add(head);

        const buildAnalystArm = (side: -1 | 1) => {
          const armPivot = new THREE.Group();
          armPivot.position.set(side * 0.22, 0.19, 0);
          armPivot.add(new THREE.Mesh(shoulderGeo, uniformMat));
          const upper = new THREE.Mesh(upperArmGeo, uniformMat);
          upper.position.set(0, -0.09, 0.06);
          upper.rotation.x = -0.52;
          armPivot.add(upper);
          const fore = new THREE.Mesh(forearmGeo, uniformMat);
          fore.position.set(-side * 0.03, -0.17, 0.21);
          fore.rotation.x = -1.26;
          armPivot.add(fore);
          const hand = new THREE.Mesh(handGeo, skinMat);
          hand.position.set(-side * 0.04, -0.19, 0.34);
          armPivot.add(hand);
          ag.add(armPivot);
          return armPivot as unknown as THREE.Mesh;
        };

        const armL = buildAnalystArm(-1);
        const armR = buildAnalystArm(1);

        this.group.add(ag);
        this.analysts.push({
          group: ag,
          head,
          armL,
          armR,
          phase: (r * 5 + c) * 0.72,
        });
        idx++;
      }
    }

    pedInst.instanceMatrix.needsUpdate = true;
    chairSeatInst.instanceMatrix.needsUpdate = true;
    chairBackInst.instanceMatrix.needsUpdate = true;
    chairBaseInst.instanceMatrix.needsUpdate = true;
    monLeftInst.instanceMatrix.needsUpdate = true;
    monMidInst.instanceMatrix.needsUpdate = true;
    monRightInst.instanceMatrix.needsUpdate = true;

    this.group.add(
      pedInst,
      chairBaseInst,
      chairSeatInst,
      chairBackInst,
      monLeftInst,
      monMidInst,
      monRightInst,
    );
  }

  public update(
    elapsedTime: number,
    activeInHall: boolean,
    tracks: ReadonlyArray<AirspaceTrack>,
    nations: ReadonlyArray<NationStatus>,
  ): void {
    // Only animate analysts and refresh giant 1024x384 textures when player is inside/visiting the hall (60 FPS budget!)
    if (!activeInHall) return;

    for (let i = 0; i < this.analysts.length; i++) {
      const a = this.analysts[i];
      const t = elapsedTime * 2.4 + a.phase;
      a.group.rotation.x = 0.04 + Math.sin(elapsedTime * 1.9 + a.phase) * 0.025;
      a.head.rotation.y = Math.sin(t * 0.5) * 0.22;
      a.head.rotation.x = 0.08 + Math.sin(t * 0.8) * 0.06;
      a.armL.rotation.x = Math.sin(t * 3.1) * 0.12;
      a.armR.rotation.x = Math.cos(t * 3.3) * 0.12;
    }

    if (elapsedTime - this.lastScreenRefresh >= 0.34) {
      this.lastScreenRefresh = elapsedTime;
      renderWorldAirCorridorsCanvas(this.worldMapCtx, 1024, 384, tracks, elapsedTime);
      this.worldMapTex.needsUpdate = true;

      renderRegionalTacticalAirspaceCanvas(this.tacticalMapCtx, 1024, 384, tracks, nations, elapsedTime);
      this.tacticalMapTex.needsUpdate = true;
    }
  }
}
