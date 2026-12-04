import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  ALLIED_MLRS_STATIONS,
  CITY_AIR_DEFENSE_ENABLED,
  CITY_BUILDING_SPECS,
  INTEL_BASE_FORTIFICATION,
  IRAQ_AIRPORT_SPEC,
  IRAQ_BORDER_PERIMETER,
  IRAQ_BORDER_WALL_OBSTACLES,
  MOSQUE_SPECS,
  OUR_HQ_COMPLEX,
  OUR_MINISTRY_OF_DEFENSE,
  REAR_BASE_MISSILE_CAVE,
  RESIDENTIAL_HOUSE_SPECS,
  RUNWAY_STEALTH_BOMBER_POS,
  SECRET_SITE_SPECS,
  SECRET_UNDERGROUND_TUNNEL,
  STRATEGIC_SAM_POSITIONS,
  TRAINING_CENTER_SPECS,
  stepHumanGaitBiomechanics,
  type HumanGaitPose,
} from './rules';
import { createIraqiFlagCanvasTexture } from './forestAndSpaceModels';
import { buildStealthBomberB2Rig } from './arsenalAndAirModels';
import type {
  AlliedForceBranch,
  EnemyCaptureStatus,
  EnemyType,
  EnemyUnitProfile,
  FirearmId,
  IntelUpgradeKey,
  PlayerJetType,
  SoldierRole,
} from './types';
import {
  buildIntelTransportVehicleRig,
  buildWorldExtensions,
  createBranchFlagTexture,
  upgradeInstancedWithSketchfab,
  type WorldExtensionsBundle,
} from './worldExtensions';
import { ATTACK_DRONE_LOCAL_GLB_URL, SKETCHFAB_MODELS, type SketchfabSlotId } from './sketchfabCatalog';
import type { SketchfabModelRegistry } from './sketchfabLoader';
import { mergeStaticMeshesByMaterial } from './meshOptimizer';

export interface ProceduralTextures {
  skyDome: THREE.CanvasTexture;
  cloudLayer: THREE.CanvasTexture;
  envSkyTex: THREE.CanvasTexture;
  tarmacGround: THREE.CanvasTexture;
  tarmacNormal: THREE.CanvasTexture;
  tarmacRoughness: THREE.CanvasTexture;
  desertGround: THREE.CanvasTexture;
  desertNormal: THREE.CanvasTexture;
  desertRoughness: THREE.CanvasTexture;
  cityFacadeTex: THREE.CanvasTexture;
  cityFacadeNormal: THREE.CanvasTexture;
  cityWindowEmissiveTex: THREE.CanvasTexture;
  camoArmorTex: THREE.CanvasTexture;
  iraqiFlagTex: THREE.CanvasTexture;
  usFlagTex: THREE.CanvasTexture;
  ruFlagTex: THREE.CanvasTexture;
  cnFlagTex: THREE.CanvasTexture;
  blackFlagTex: THREE.CanvasTexture;
  oceanWaveNormal: THREE.CanvasTexture;
  foliageTex: THREE.CanvasTexture;
  barkTex: THREE.CanvasTexture;
  armorBump: THREE.CanvasTexture;
  armorNormal: THREE.CanvasTexture;
  fabricWeaveNormal: THREE.CanvasTexture;
  tireTreadNormal: THREE.CanvasTexture;
  metalBrushedNormal: THREE.CanvasTexture;
  rockStrataNormal: THREE.CanvasTexture;
  hescoTex: THREE.CanvasTexture;
  sandbagTex: THREE.CanvasTexture;
  sandbagNormal: THREE.CanvasTexture;
  radarGrid: THREE.CanvasTexture;
  radomePanels: THREE.CanvasTexture;
  grassTuft: THREE.CanvasTexture;
}

/**
 * Generates a real Tangent-Space Normal Map from any procedural Canvas height pattern
 * so PBR materials catch crisp directional sun & specular highlights like Poly Haven maps.
 */
function createNormalMapFromCanvas(
  source: HTMLCanvasElement,
  strength = 2.2,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const w = source.width;
  const h = source.height;
  const srcCtx = source.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sampleLuma = (x: number, y: number) => {
    const cx = ((x % w) + w) % w;
    const cy = ((y % h) + h) % h;
    const idx = (cy * w + cx) * 4;
    return (srcData[idx] * 0.299 + srcData[idx + 1] * 0.587 + srcData[idx + 2] * 0.114) / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sampleLuma(x + 1, y) - sampleLuma(x - 1, y)) * strength;
      const dy = (sampleLuma(x, y + 1) - sampleLuma(x, y - 1)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      const idx = (y * w + x) * 4;
      dst[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);

  const normalTex = new THREE.CanvasTexture(outCanvas);
  normalTex.colorSpace = THREE.NoColorSpace;
  normalTex.wrapS = THREE.RepeatWrapping;
  normalTex.wrapT = THREE.RepeatWrapping;
  normalTex.repeat.set(repeatX, repeatY);
  return normalTex;
}

function createRoughnessMapFromCanvas(
  source: HTMLCanvasElement,
  minRough: number,
  maxRough: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const w = source.width;
  const h = source.height;
  const srcCtx = source.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  for (let i = 0; i < w * h; i++) {
    const idx = i * 4;
    const luma = (srcData[idx] * 0.299 + srcData[idx + 1] * 0.587 + srcData[idx + 2] * 0.114) / 255;
    const r = Math.round((minRough + (1 - luma) * (maxRough - minRough)) * 255);
    dst[idx] = r;
    dst[idx + 1] = r;
    dst[idx + 2] = r;
    dst[idx + 3] = 255;
  }
  outCtx.putImageData(outImg, 0, 0);

  const roughTex = new THREE.CanvasTexture(outCanvas);
  roughTex.colorSpace = THREE.NoColorSpace;
  roughTex.wrapS = THREE.RepeatWrapping;
  roughTex.wrapT = THREE.RepeatWrapping;
  roughTex.repeat.set(repeatX, repeatY);
  return roughTex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  // 1. Crisp High-Detail Daylight Sky Dome (2048x1024 HDRI-inspired gradient + volumetric cumulus clusters)
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 2048;
  skyCanvas.height = 1024;
  const sCtx = skyCanvas.getContext('2d')!;
  const skyGrad = sCtx.createLinearGradient(0, 0, 0, 1024);
  skyGrad.addColorStop(0.0, '#133b94');
  skyGrad.addColorStop(0.24, '#2460c8');
  skyGrad.addColorStop(0.46, '#569cf0');
  skyGrad.addColorStop(0.64, '#a6d4fa');
  skyGrad.addColorStop(0.73, '#e2f1fd');
  skyGrad.addColorStop(0.84, '#929b75');
  skyGrad.addColorStop(1.0, '#545c40');
  sCtx.fillStyle = skyGrad;
  sCtx.fillRect(0, 0, 2048, 1024);

  // Subtle warm sun halo on upper-right sky
  const domeSun = sCtx.createRadialGradient(1420, 310, 8, 1420, 310, 280);
  domeSun.addColorStop(0.0, 'rgba(255, 252, 236, 0.95)');
  domeSun.addColorStop(0.18, 'rgba(255, 240, 200, 0.42)');
  domeSun.addColorStop(1.0, 'rgba(255, 240, 200, 0)');
  sCtx.fillStyle = domeSun;
  sCtx.beginPath();
  sCtx.arc(1420, 310, 280, 0, Math.PI * 2);
  sCtx.fill();

  // High-altitude wispy cirrus streaks
  for (let i = 0; i < 36; i++) {
    const cx = Math.random() * 2048;
    const cy = 95 + Math.random() * 210;
    const w = 90 + Math.random() * 140;
    const h = 6 + Math.random() * 10;
    for (const offset of [-2048, 0, 2048]) {
      const dx = cx + offset;
      if (dx + w < 0 || dx - w > 2048) continue;
      const g = sCtx.createRadialGradient(dx, cy, 2, dx, cy, w);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      sCtx.fillStyle = g;
      sCtx.beginPath();
      sCtx.ellipse(dx, cy, w, h, -0.04, 0, Math.PI * 2);
      sCtx.fill();
    }
  }

  // Natural Multi-Puff Cumulus Cloud Banks (no ribbon bands, seamless wrap)
  for (let bank = 0; bank < 68; bank++) {
    const bx = Math.random() * 2048;
    const by = 270 + Math.random() * 310;
    const bankWidth = 65 + Math.random() * 110;
    const puffCount = 8 + Math.floor(Math.random() * 7);
    for (let p = 0; p < puffCount; p++) {
      const px = bx + (Math.random() - 0.5) * bankWidth;
      const py = by + (Math.random() - 0.5) * 26 - (1 - Math.abs(px - bx) / (bankWidth * 0.65)) * 16;
      const rad = 18 + Math.random() * 32;
      for (const offset of [-2048, 0, 2048]) {
        const drawX = px + offset;
        if (drawX + rad < 0 || drawX - rad > 2048) continue;

        const baseG = sCtx.createRadialGradient(drawX, py + rad * 0.25, 2, drawX, py + rad * 0.25, rad);
        baseG.addColorStop(0, 'rgba(176, 194, 214, 0.36)');
        baseG.addColorStop(1, 'rgba(196, 212, 228, 0)');
        sCtx.fillStyle = baseG;
        sCtx.beginPath();
        sCtx.arc(drawX, py + rad * 0.22, rad, 0, Math.PI * 2);
        sCtx.fill();

        const topG = sCtx.createRadialGradient(drawX - rad * 0.14, py - rad * 0.18, 2, drawX, py, rad * 0.95);
        topG.addColorStop(0, 'rgba(255, 255, 252, 0.72)');
        topG.addColorStop(0.55, 'rgba(246, 250, 255, 0.35)');
        topG.addColorStop(1, 'rgba(232, 240, 248, 0)');
        sCtx.fillStyle = topG;
        sCtx.beginPath();
        sCtx.arc(drawX, py - rad * 0.08, rad * 0.95, 0, Math.PI * 2);
        sCtx.fill();
      }
    }
  }

  // Periodic Distant Golden-Tan Desert Ridge Horizon Silhouette
  sCtx.fillStyle = 'rgba(158, 134, 98, 0.56)';
  sCtx.beginPath();
  sCtx.moveTo(0, 792);
  for (let x = 0; x <= 2048; x += 16) {
    const t = (x / 2048) * Math.PI * 2;
    const h = 730 + Math.sin(t * 3) * 26 + Math.cos(t * 7) * 14 + Math.sin(t * 13) * 6;
    sCtx.lineTo(x, h);
  }
  sCtx.lineTo(2048, 860);
  sCtx.lineTo(0, 860);
  sCtx.closePath();
  sCtx.fill();

  const skyDome = new THREE.CanvasTexture(skyCanvas);
  skyDome.colorSpace = THREE.SRGBColorSpace;
  skyDome.anisotropy = maxAnisotropy;

  // 2. Warm Weathered Concrete Airbase Apron (512x512 + Normal + Roughness)
  const tCanvas = document.createElement('canvas');
  tCanvas.width = 512;
  tCanvas.height = 512;
  const tCtx = tCanvas.getContext('2d', { willReadFrequently: true })!;
  tCtx.fillStyle = '#6c6a61';
  tCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9500; i++) {
    const v = 86 + Math.floor(Math.random() * 48);
    tCtx.fillStyle = `rgba(${v + 4},${v + 2},${v - 6},0.34)`;
    tCtx.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 3, 2);
  }
  for (let i = 0; i < 20; i++) {
    const ox = Math.random() * 512;
    const oy = Math.random() * 512;
    const og = tCtx.createRadialGradient(ox, oy, 2, ox, oy, 18 + Math.random() * 24);
    og.addColorStop(0, 'rgba(56, 52, 44, 0.24)');
    og.addColorStop(1, 'rgba(56, 52, 44, 0)');
    tCtx.fillStyle = og;
    tCtx.beginPath();
    tCtx.arc(ox, oy, 42, 0, Math.PI * 2);
    tCtx.fill();
  }
  tCtx.strokeStyle = 'rgba(42, 40, 36, 0.32)';
  tCtx.lineWidth = 2;
  for (let g = 0; g <= 512; g += 64) {
    tCtx.beginPath();
    tCtx.moveTo(g, 0);
    tCtx.lineTo(g, 512);
    tCtx.stroke();
    tCtx.beginPath();
    tCtx.moveTo(0, g);
    tCtx.lineTo(512, g);
    tCtx.stroke();
  }
  tCtx.strokeStyle = 'rgba(208, 158, 48, 0.62)';
  tCtx.lineWidth = 3;
  tCtx.beginPath();
  tCtx.moveTo(0, 256);
  tCtx.lineTo(512, 256);
  tCtx.stroke();

  const tarmacGround = new THREE.CanvasTexture(tCanvas);
  tarmacGround.colorSpace = THREE.SRGBColorSpace;
  tarmacGround.wrapS = THREE.RepeatWrapping;
  tarmacGround.wrapT = THREE.RepeatWrapping;
  tarmacGround.repeat.set(8, 8);
  tarmacGround.anisotropy = maxAnisotropy;

  // 3. Realistic 1K PBR Sunlit Golden-Tan Desert Ground Texture (Sand, Tire-Track Earth, Desert Scrub)
  const dCanvas = document.createElement('canvas');
  dCanvas.width = 1024;
  dCanvas.height = 1024;
  const dCtx = dCanvas.getContext('2d', { willReadFrequently: true })!;
  dCtx.fillStyle = '#cbb082';
  dCtx.fillRect(0, 0, 1024, 1024);

  // Organic sunlit sand drifts, compacted earth & faint desert scrub patches
  for (let i = 0; i < 95; i++) {
    const px = Math.random() * 1024;
    const py = Math.random() * 1024;
    const rad = 45 + Math.random() * 95;
    const kind = i % 3;
    const col =
      kind === 0
        ? 'rgba(218, 192, 146, 0.36)' // sunlit golden sand drift
        : kind === 1
        ? 'rgba(176, 147, 104, 0.34)' // compacted ochre earth
        : 'rgba(154, 138, 96, 0.28)'; // dry desert scrub sand
    for (const ox of [-1024, 0, 1024]) {
      for (const oy of [-1024, 0, 1024]) {
        if (px + ox + rad < 0 || px + ox - rad > 1024 || py + oy + rad < 0 || py + oy - rad > 1024) continue;
        const g = dCtx.createRadialGradient(px + ox, py + oy, 4, px + ox, py + oy, rad);
        g.addColorStop(0, col);
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        dCtx.fillStyle = g;
        dCtx.beginPath();
        dCtx.arc(px + ox, py + oy, rad, 0, Math.PI * 2);
        dCtx.fill();
      }
    }
  }
  // Micro sand ripple, pebble & gravel grain
  for (let i = 0; i < 28000; i++) {
    const shade = 152 + Math.floor(Math.random() * 68);
    const isDarker = Math.random() < 0.28;
    dCtx.fillStyle = isDarker
      ? `rgba(${shade - 22},${shade - 36},${shade - 56},0.34)`
      : `rgba(${Math.min(245, shade + 18)},${shade + 4},${shade - 24},0.34)`;
    dCtx.fillRect(Math.random() * 1024, Math.random() * 1024, 2 + Math.random() * 4, 2 + Math.random() * 3);
  }
  const desertGround = new THREE.CanvasTexture(dCanvas);
  desertGround.colorSpace = THREE.SRGBColorSpace;
  desertGround.wrapS = THREE.RepeatWrapping;
  desertGround.wrapT = THREE.RepeatWrapping;
  desertGround.repeat.set(46, 46);
  desertGround.anisotropy = maxAnisotropy;

  // 4. Weathered Armor / Concrete Bump Texture (panel seams + rivets)
  const bCanvas = document.createElement('canvas');
  bCanvas.width = 256;
  bCanvas.height = 256;
  const bCtx = bCanvas.getContext('2d', { willReadFrequently: true })!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const v = 90 + Math.floor(Math.random() * 75);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  bCtx.strokeStyle = '#383838';
  bCtx.lineWidth = 2;
  for (let k = 0; k <= 256; k += 64) {
    bCtx.strokeRect(k, 0, 64, 128);
    bCtx.strokeRect(k, 128, 64, 128);
  }
  const armorBump = new THREE.CanvasTexture(bCanvas);
  armorBump.wrapS = THREE.RepeatWrapping;
  armorBump.wrapT = THREE.RepeatWrapping;
  armorBump.repeat.set(2, 2);

  // 5. Hesco Bastion Wire-Mesh Gravel Basket Texture (natural tan fill, subtle mesh)
  const hCanvas = document.createElement('canvas');
  hCanvas.width = 256;
  hCanvas.height = 256;
  const hCtx = hCanvas.getContext('2d')!;
  hCtx.fillStyle = '#97876d';
  hCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const s = 112 + Math.floor(Math.random() * 48);
    hCtx.fillStyle = `rgb(${s + 14},${s + 4},${s - 12})`;
    hCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  hCtx.strokeStyle = 'rgba(56, 58, 62, 0.28)';
  hCtx.lineWidth = 1.5;
  for (let g = 0; g <= 256; g += 32) {
    hCtx.beginPath();
    hCtx.moveTo(g, 0);
    hCtx.lineTo(g, 256);
    hCtx.stroke();
    hCtx.beginPath();
    hCtx.moveTo(0, g);
    hCtx.lineTo(256, g);
    hCtx.stroke();
  }
  const hescoTex = new THREE.CanvasTexture(hCanvas);
  hescoTex.colorSpace = THREE.SRGBColorSpace;
  hescoTex.wrapS = THREE.RepeatWrapping;
  hescoTex.wrapT = THREE.RepeatWrapping;
  hescoTex.anisotropy = maxAnisotropy;

  // 6. Natural Woven Burlap Sandbag Texture (subtle natural grain, no harsh dark grid)
  const sbCanvas = document.createElement('canvas');
  sbCanvas.width = 256;
  sbCanvas.height = 256;
  const sbCtx = sbCanvas.getContext('2d', { willReadFrequently: true })!;
  sbCtx.fillStyle = '#927e62';
  sbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    const s = 118 + Math.floor(Math.random() * 42);
    sbCtx.fillStyle = `rgba(${s + 14},${s + 2},${s - 18},0.35)`;
    sbCtx.fillRect(Math.random() * 256, Math.random() * 256, 4, 2);
  }
  sbCtx.strokeStyle = 'rgba(72, 58, 38, 0.14)';
  sbCtx.lineWidth = 1;
  for (let k = 0; k < 256; k += 10) {
    sbCtx.beginPath();
    sbCtx.moveTo(0, k);
    sbCtx.lineTo(256, k);
    sbCtx.stroke();
    sbCtx.beginPath();
    sbCtx.moveTo(k, 0);
    sbCtx.lineTo(k, 256);
    sbCtx.stroke();
  }
  const sandbagTex = new THREE.CanvasTexture(sbCanvas);
  sandbagTex.colorSpace = THREE.SRGBColorSpace;
  sandbagTex.wrapS = THREE.RepeatWrapping;
  sandbagTex.wrapT = THREE.RepeatWrapping;
  sandbagTex.anisotropy = maxAnisotropy;

  // 7. Phased-Array Radar Emitter Grid
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 256;
  rCanvas.height = 256;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#53584f';
  rCtx.fillRect(0, 0, 256, 256);
  rCtx.strokeStyle = '#1d221e';
  rCtx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 16) {
    rCtx.beginPath();
    rCtx.moveTo(i, 0);
    rCtx.lineTo(i, 256);
    rCtx.stroke();
    rCtx.beginPath();
    rCtx.moveTo(0, i);
    rCtx.lineTo(256, i);
    rCtx.stroke();
  }
  rCtx.strokeStyle = '#c2a661';
  rCtx.lineWidth = 4;
  rCtx.strokeRect(4, 4, 248, 248);
  const radarGrid = new THREE.CanvasTexture(rCanvas);
  radarGrid.colorSpace = THREE.SRGBColorSpace;
  radarGrid.anisotropy = maxAnisotropy;

  // 8. Geodesic Radome Panels
  const gCanvas = document.createElement('canvas');
  gCanvas.width = 256;
  gCanvas.height = 256;
  const gCtx = gCanvas.getContext('2d')!;
  gCtx.fillStyle = '#dde3ea';
  gCtx.fillRect(0, 0, 256, 256);
  gCtx.strokeStyle = '#94a3b8';
  gCtx.lineWidth = 2;
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      gCtx.beginPath();
      gCtx.moveTo(x, y);
      gCtx.lineTo(x + 32, y);
      gCtx.lineTo(x + 16, y + 32);
      gCtx.closePath();
      gCtx.stroke();
    }
  }
  const radomePanels = new THREE.CanvasTexture(gCanvas);
  radomePanels.colorSpace = THREE.SRGBColorSpace;

  // 9. Cutout Natural Meadow Grass-Blade Tuft Card
  const grCanvas = document.createElement('canvas');
  grCanvas.width = 128;
  grCanvas.height = 128;
  const grCtx = grCanvas.getContext('2d')!;
  grCtx.clearRect(0, 0, 128, 128);
  for (let b = 0; b < 13; b++) {
    const bx = 14 + b * 8.2 + (Math.random() - 0.5) * 4;
    const lean = (b - 6) * 3.8 + (Math.random() - 0.5) * 8;
    const h = 58 + Math.random() * 52;
    const gShade = 72 + Math.floor(Math.random() * 34);
    grCtx.fillStyle = `rgb(${gShade - 14}, ${gShade}, ${Math.floor(gShade * 0.44)})`;
    grCtx.beginPath();
    grCtx.moveTo(bx - 3.2, 128);
    grCtx.quadraticCurveTo(bx + lean * 0.45, 128 - h * 0.55, bx + lean, 128 - h);
    grCtx.quadraticCurveTo(bx + lean * 0.45 + 3.5, 128 - h * 0.55, bx + 3.2, 128);
    grCtx.closePath();
    grCtx.fill();
  }
  const grassTuft = new THREE.CanvasTexture(grCanvas);
  grassTuft.colorSpace = THREE.SRGBColorSpace;

  // 10. Equirectangular Outdoor Daylight HDRI-style Sky Reflection Map (1024x512 for PMREM PBR)
  const envCanvas = document.createElement('canvas');
  envCanvas.width = 1024;
  envCanvas.height = 512;
  const eCtx = envCanvas.getContext('2d')!;
  const envGrad = eCtx.createLinearGradient(0, 0, 0, 512);
  envGrad.addColorStop(0.0, '#16429c');
  envGrad.addColorStop(0.35, '#4b96f2');
  envGrad.addColorStop(0.49, '#dff1ff');
  envGrad.addColorStop(0.53, '#728050');
  envGrad.addColorStop(1.0, '#363e24');
  eCtx.fillStyle = envGrad;
  eCtx.fillRect(0, 0, 1024, 512);
  const sunGlow = eCtx.createRadialGradient(690, 146, 6, 690, 146, 138);
  sunGlow.addColorStop(0, 'rgba(255, 254, 240, 1.0)');
  sunGlow.addColorStop(0.24, 'rgba(255, 238, 196, 0.78)');
  sunGlow.addColorStop(1, 'rgba(255, 238, 196, 0)');
  eCtx.fillStyle = sunGlow;
  eCtx.beginPath();
  eCtx.arc(690, 146, 138, 0, Math.PI * 2);
  eCtx.fill();

  const envSkyTex = new THREE.CanvasTexture(envCanvas);
  envSkyTex.colorSpace = THREE.SRGBColorSpace;
  envSkyTex.mapping = THREE.EquirectangularReflectionMapping;

  const tarmacNormal = createNormalMapFromCanvas(tCanvas, 1.9, 9, 9);
  const tarmacRoughness = createRoughnessMapFromCanvas(tCanvas, 0.72, 0.94, 9, 9);
  const desertNormal = createNormalMapFromCanvas(dCanvas, 2.2, 46, 46);
  const desertRoughness = createRoughnessMapFromCanvas(dCanvas, 0.84, 0.98, 46, 46);
  const armorNormal = createNormalMapFromCanvas(bCanvas, 2.2, 2, 2);
  const sandbagNormal = createNormalMapFromCanvas(sbCanvas, 2.6, 1, 1);

  // 10b. Micro-Fabric Ripstop Uniform Weave Normal Map
  const fwCanvas = document.createElement('canvas');
  fwCanvas.width = 64;
  fwCanvas.height = 64;
  const fwCtx = fwCanvas.getContext('2d')!;
  fwCtx.fillStyle = '#808080';
  fwCtx.fillRect(0, 0, 64, 64);
  for (let fy = 0; fy < 64; fy += 2) {
    for (let fx = 0; fx < 64; fx += 2) {
      const weave = ((fx + fy) % 4 === 0 ? 156 : 104) + ((fx % 8 === 0 || fy % 8 === 0) ? 24 : 0);
      fwCtx.fillStyle = `rgb(${weave},${weave},${weave})`;
      fwCtx.fillRect(fx, fy, 2, 2);
    }
  }
  const fabricWeaveNormal = createNormalMapFromCanvas(fwCanvas, 1.35, 6, 6);
  fabricWeaveNormal.anisotropy = maxAnisotropy;

  // 10c. Heavy Off-Road Tire Lug Tread Normal Map
  const trCanvas = document.createElement('canvas');
  trCanvas.width = 128;
  trCanvas.height = 128;
  const trCtx = trCanvas.getContext('2d')!;
  trCtx.fillStyle = '#585858';
  trCtx.fillRect(0, 0, 128, 128);
  trCtx.fillStyle = '#d4d4d4';
  for (let ty = 0; ty < 128; ty += 16) {
    trCtx.fillRect(4, ty + 2, 54, 10);
    trCtx.fillRect(70, ty + 8, 54, 10);
  }
  const tireTreadNormal = createNormalMapFromCanvas(trCanvas, 2.6, 4, 2);
  tireTreadNormal.anisotropy = maxAnisotropy;

  // 10d. Brushed Forged Steel & Alloy Normal Map
  const msCanvas = document.createElement('canvas');
  msCanvas.width = 128;
  msCanvas.height = 128;
  const msCtx = msCanvas.getContext('2d')!;
  msCtx.fillStyle = '#808080';
  msCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 160; i++) {
    const shade = 104 + ((i * 37) % 48);
    msCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    msCtx.fillRect(0, (i * 19) % 128, 128, 1);
  }
  const metalBrushedNormal = createNormalMapFromCanvas(msCanvas, 1.4, 2, 2);
  metalBrushedNormal.anisotropy = maxAnisotropy;

  // 10e. Stratified Mountain & Cliff Rock Normal Map
  const rkCanvas = document.createElement('canvas');
  rkCanvas.width = 256;
  rkCanvas.height = 256;
  const rkCtx = rkCanvas.getContext('2d')!;
  rkCtx.fillStyle = '#7e7e7e';
  rkCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 6) {
    const strata = 96 + Math.round(Math.sin(y * 0.14) * 34 + Math.cos(y * 0.37) * 20);
    rkCtx.fillStyle = `rgb(${strata},${strata},${strata})`;
    rkCtx.fillRect(0, y, 256, 6);
  }
  for (let i = 0; i < 700; i++) {
    const g = 65 + ((i * 53) % 125);
    rkCtx.fillStyle = `rgba(${g},${g},${g},0.42)`;
    rkCtx.fillRect((i * 73) % 252, (i * 139) % 252, 5 + (i % 7), 3 + (i % 5));
  }
  const rockStrataNormal = createNormalMapFromCanvas(rkCanvas, 2.5, 4, 4);
  rockStrataNormal.anisotropy = maxAnisotropy;

  // 11. Volumetric Alpha Cloud Layer Texture (2048x1024 seamless sky overlay)
  const clCanvas = document.createElement('canvas');
  clCanvas.width = 2048;
  clCanvas.height = 1024;
  const clCtx = clCanvas.getContext('2d')!;
  clCtx.clearRect(0, 0, 2048, 1024);
  for (let i = 0; i < 42; i++) {
    const cx = Math.random() * 2048;
    const cy = 90 + Math.random() * 220;
    const w = 95 + Math.random() * 145;
    const h = 8 + Math.random() * 12;
    for (const off of [-2048, 0, 2048]) {
      const dx = cx + off;
      if (dx + w < 0 || dx - w > 2048) continue;
      const g = clCtx.createRadialGradient(dx, cy, 2, dx, cy, w);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      clCtx.fillStyle = g;
      clCtx.beginPath();
      clCtx.ellipse(dx, cy, w, h, -0.04, 0, Math.PI * 2);
      clCtx.fill();
    }
  }
  for (let bank = 0; bank < 76; bank++) {
    const bx = Math.random() * 2048;
    const by = 220 + Math.random() * 265;
    const bankW = 70 + Math.random() * 115;
    const puffs = 8 + Math.floor(Math.random() * 8);
    for (let p = 0; p < puffs; p++) {
      const px = bx + (Math.random() - 0.5) * bankW;
      const py = by + (Math.random() - 0.5) * 26 - (1 - Math.abs(px - bx) / (bankW * 0.65)) * 16;
      const rad = 20 + Math.random() * 34;
      for (const off of [-2048, 0, 2048]) {
        const dx = px + off;
        if (dx + rad < 0 || dx - rad > 2048) continue;
        const g = clCtx.createRadialGradient(dx - rad * 0.14, py - rad * 0.14, 2, dx, py, rad);
        g.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
        g.addColorStop(0.55, 'rgba(232, 240, 248, 0.32)');
        g.addColorStop(1, 'rgba(220, 230, 242, 0)');
        clCtx.fillStyle = g;
        clCtx.beginPath();
        clCtx.arc(dx, py, rad, 0, Math.PI * 2);
        clCtx.fill();
      }
    }
  }
  const cloudLayer = new THREE.CanvasTexture(clCanvas);
  cloudLayer.colorSpace = THREE.SRGBColorSpace;
  cloudLayer.wrapS = THREE.RepeatWrapping;
  cloudLayer.anisotropy = maxAnisotropy;

  // 12. High-Resolution 1024px Architectural Multi-Story Curtain-Wall + Warm Night-Illuminated Office Windows
  const fCanvas = document.createElement('canvas');
  fCanvas.width = 1024;
  fCanvas.height = 1024;
  const fCtx = fCanvas.getContext('2d', { willReadFrequently: true })!;
  const feCanvas = document.createElement('canvas');
  feCanvas.width = 1024;
  feCanvas.height = 1024;
  const feCtx = feCanvas.getContext('2d')!;

  fCtx.fillStyle = '#5a636e';
  fCtx.fillRect(0, 0, 1024, 1024);
  feCtx.fillStyle = '#000000';
  feCtx.fillRect(0, 0, 1024, 1024);

  const cols = 10;
  const rows = 16;
  const cw = 1024 / cols;
  const rh = 1024 / rows;
  for (let r = 0; r < rows; r++) {
    // Concrete floor spandrel & recessed sill shadow per story
    fCtx.fillStyle = '#8b9096';
    fCtx.fillRect(0, r * rh, 1024, 14);
    fCtx.fillStyle = '#333b45';
    fCtx.fillRect(0, r * rh + 14, 1024, 4);

    // Occasional continuous illuminated office band like realistic skyline towers
    const bandLit = r % 5 === 1 || r % 7 === 3;
    for (let c = 0; c < cols; c++) {
      const wx = c * cw + 5;
      const wy = r * rh + 19;
      const ww = cw - 10;
      const wh = rh - 22;
      const tint = (r * 7 + c * 11) % 12;
      const isLit = bandLit ? (r + c) % 4 !== 0 : (r * 13 + c * 7) % 5 === 0;
      const warm = (r * 3 + c) % 3 !== 0;

      const grad = fCtx.createLinearGradient(wx, wy, wx, wy + wh);
      if (isLit) {
        grad.addColorStop(0, warm ? '#fef08a' : '#bae6fd');
        grad.addColorStop(0.55, warm ? '#fde68a' : '#7dd3fc');
        grad.addColorStop(1, '#334155');
      } else {
        grad.addColorStop(0, `rgb(${32 + tint}, ${48 + tint}, ${68 + tint})`);
        grad.addColorStop(0.6, `rgb(${22 + tint}, ${36 + tint}, ${54 + tint})`);
        grad.addColorStop(1, `rgb(${15 + tint}, ${25 + tint}, ${40 + tint})`);
      }
      fCtx.fillStyle = grad;
      fCtx.fillRect(wx, wy, ww, wh);

      // Glass glare streak + inner mullion
      fCtx.fillStyle = 'rgba(200, 230, 255, 0.16)';
      fCtx.fillRect(wx + 2, wy + 2, ww * 0.36, wh - 4);
      fCtx.fillStyle = '#2d3540';
      fCtx.fillRect(wx + ww * 0.5 - 1.5, wy, 3, wh);

      if (isLit) {
        feCtx.fillStyle = warm ? 'rgba(254, 224, 138, 0.92)' : 'rgba(186, 230, 253, 0.78)';
        feCtx.fillRect(wx + 3, wy + 3, ww - 6, wh - 6);
        // Subtle interior ceiling strip & partition shadow inside lit room
        feCtx.fillStyle = 'rgba(255, 250, 235, 0.96)';
        feCtx.fillRect(wx + 6, wy + 4, ww - 12, Math.max(4, wh * 0.22));
      }
    }
  }
  const cityFacadeTex = new THREE.CanvasTexture(fCanvas);
  cityFacadeTex.colorSpace = THREE.SRGBColorSpace;
  cityFacadeTex.wrapS = THREE.RepeatWrapping;
  cityFacadeTex.wrapT = THREE.RepeatWrapping;
  cityFacadeTex.repeat.set(1, 2);
  cityFacadeTex.anisotropy = maxAnisotropy;

  const cityFacadeNormal = createNormalMapFromCanvas(fCanvas, 2.2, 1, 2);
  const cityWindowEmissiveTex = new THREE.CanvasTexture(feCanvas);
  cityWindowEmissiveTex.colorSpace = THREE.SRGBColorSpace;
  cityWindowEmissiveTex.wrapS = THREE.RepeatWrapping;
  cityWindowEmissiveTex.wrapT = THREE.RepeatWrapping;
  cityWindowEmissiveTex.repeat.set(1, 2);

  // 13. High-Resolution Digital Military Armor Camouflage & Panel Rivets (Tanks & Vehicles)
  const caCanvas = document.createElement('canvas');
  caCanvas.width = 512;
  caCanvas.height = 512;
  const caCtx = caCanvas.getContext('2d')!;
  caCtx.fillStyle = '#a89979';
  caCtx.fillRect(0, 0, 512, 512);
  const camoShades = ['#887b5e', '#bfb091', '#6d654d', '#9b8d6e'];
  for (let i = 0; i < 650; i++) {
    caCtx.fillStyle = camoShades[i % camoShades.length];
    const px = Math.floor((Math.random() * 512) / 10) * 10;
    const py = Math.floor((Math.random() * 512) / 10) * 10;
    caCtx.fillRect(px, py, 10 + (i % 4) * 10, 10 + ((i + 1) % 3) * 10);
  }
  caCtx.strokeStyle = 'rgba(26, 30, 24, 0.28)';
  caCtx.lineWidth = 3;
  for (let p = 0; p < 512; p += 128) {
    caCtx.strokeRect(p + 2, 2, 124, 508);
    caCtx.strokeRect(2, p + 2, 508, 124);
  }
  const camoArmorTex = new THREE.CanvasTexture(caCanvas);
  camoArmorTex.colorSpace = THREE.SRGBColorSpace;
  camoArmorTex.wrapS = THREE.RepeatWrapping;
  camoArmorTex.wrapT = THREE.RepeatWrapping;
  camoArmorTex.anisotropy = maxAnisotropy;

  // 13b. Official Republic of Iraq Flag Texture (Red, White with Green Takbir, Black)
  const iqCanvas = document.createElement('canvas');
  iqCanvas.width = 512;
  iqCanvas.height = 256;
  const iqCtx = iqCanvas.getContext('2d')!;
  iqCtx.fillStyle = '#ce1126';
  iqCtx.fillRect(0, 0, 512, 86);
  iqCtx.fillStyle = '#f8fafc';
  iqCtx.fillRect(0, 86, 512, 84);
  iqCtx.fillStyle = '#111827';
  iqCtx.fillRect(0, 170, 512, 86);
  iqCtx.fillStyle = '#007a3d';
  iqCtx.font = 'bold 42px Tahoma, Arial, sans-serif';
  iqCtx.textAlign = 'center';
  iqCtx.textBaseline = 'middle';
  iqCtx.fillText('الله أكبر', 256, 128);
  const iraqiFlagTex = new THREE.CanvasTexture(iqCanvas);
  iraqiFlagTex.colorSpace = THREE.SRGBColorSpace;
  iraqiFlagTex.anisotropy = maxAnisotropy;

  // 13b-2. United States Flag Texture (512x256)
  const usCanvas = document.createElement('canvas');
  usCanvas.width = 512;
  usCanvas.height = 256;
  const usCtx = usCanvas.getContext('2d')!;
  const stripeH = 256 / 13;
  for (let s = 0; s < 13; s++) {
    usCtx.fillStyle = s % 2 === 0 ? '#b22234' : '#f8fafc';
    usCtx.fillRect(0, s * stripeH, 512, stripeH + 1);
  }
  usCtx.fillStyle = '#243b6b';
  usCtx.fillRect(0, 0, 212, stripeH * 7);
  const drawUsStar = (cx: number, cy: number, outerR: number) => {
    usCtx.fillStyle = '#ffffff';
    usCtx.beginPath();
    for (let p = 0; p < 10; p++) {
      const r = p % 2 === 0 ? outerR : outerR * 0.4;
      const a = (p * Math.PI) / 5 - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (p === 0) usCtx.moveTo(px, py);
      else usCtx.lineTo(px, py);
    }
    usCtx.closePath();
    usCtx.fill();
  };
  for (let row = 0; row < 9; row++) {
    const count = row % 2 === 0 ? 6 : 5;
    const xStart = row % 2 === 0 ? 18 : 35.5;
    for (let col = 0; col < count; col++) {
      drawUsStar(xStart + col * 35, 13 + row * 14.2, 5.2);
    }
  }
  const usFlagTex = new THREE.CanvasTexture(usCanvas);
  usFlagTex.colorSpace = THREE.SRGBColorSpace;
  usFlagTex.anisotropy = maxAnisotropy;

  // 13b-3. Russian Federation Flag Texture (512x256)
  const ruCanvas = document.createElement('canvas');
  ruCanvas.width = 512;
  ruCanvas.height = 256;
  const ruCtx = ruCanvas.getContext('2d')!;
  ruCtx.fillStyle = '#f8fafc';
  ruCtx.fillRect(0, 0, 512, 86);
  ruCtx.fillStyle = '#0039a6';
  ruCtx.fillRect(0, 86, 512, 84);
  ruCtx.fillStyle = '#d52b1e';
  ruCtx.fillRect(0, 170, 512, 86);
  const ruFlagTex = new THREE.CanvasTexture(ruCanvas);
  ruFlagTex.colorSpace = THREE.SRGBColorSpace;
  ruFlagTex.anisotropy = maxAnisotropy;

  // 13b-4. People's Republic of China Flag Texture (512x256)
  const cnCanvas = document.createElement('canvas');
  cnCanvas.width = 512;
  cnCanvas.height = 256;
  const cnCtx = cnCanvas.getContext('2d')!;
  cnCtx.fillStyle = '#de2910';
  cnCtx.fillRect(0, 0, 512, 256);
  const drawStar = (cx: number, cy: number, outerR: number, rot = 0) => {
    cnCtx.fillStyle = '#ffde00';
    cnCtx.beginPath();
    for (let p = 0; p < 10; p++) {
      const r = p % 2 === 0 ? outerR : outerR * 0.4;
      const a = rot + (p * Math.PI) / 5 - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (p === 0) cnCtx.moveTo(px, py);
      else cnCtx.lineTo(px, py);
    }
    cnCtx.closePath();
    cnCtx.fill();
  };
  drawStar(74, 72, 32);
  drawStar(132, 34, 11, 0.4);
  drawStar(154, 62, 11, 0.8);
  drawStar(154, 98, 11, 0.1);
  drawStar(132, 124, 11, 0.5);
  const cnFlagTex = new THREE.CanvasTexture(cnCanvas);
  cnFlagTex.colorSpace = THREE.SRGBColorSpace;
  cnFlagTex.anisotropy = maxAnisotropy;

  // 13b-5. Hostile Faction Black Flag Banner (Unified ISIS Banner matching worldExtensions)
  const blkCanvas = document.createElement('canvas');
  blkCanvas.width = 512;
  blkCanvas.height = 320;
  const blkCtx = blkCanvas.getContext('2d')!;
  blkCtx.fillStyle = '#07080a';
  blkCtx.fillRect(0, 0, 512, 320);
  blkCtx.fillStyle = '#f1f5f9';
  blkCtx.fillRect(116, 46, 280, 30);
  blkCtx.beginPath();
  blkCtx.arc(256, 200, 62, 0, Math.PI * 2);
  blkCtx.fill();
  blkCtx.fillStyle = '#07080a';
  blkCtx.fillRect(198, 188, 116, 20);
  const blackFlagTex = new THREE.CanvasTexture(blkCanvas);
  blackFlagTex.colorSpace = THREE.SRGBColorSpace;
  blackFlagTex.anisotropy = maxAnisotropy;

  // 13c. Seamless Animated Ocean Wave Normal Map (Multi-Octave Gerstner Swell)
  const wCanvas = document.createElement('canvas');
  wCanvas.width = 512;
  wCanvas.height = 512;
  const wCtx = wCanvas.getContext('2d', { willReadFrequently: true })!;
  const wImg = wCtx.createImageData(512, 512);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const u = (x / 512) * Math.PI * 2;
      const v = (y / 512) * Math.PI * 2;
      const h =
        Math.sin(u * 3 + v * 2) * 0.35 +
        Math.cos(u * 5 - v * 4) * 0.25 +
        Math.sin(u * 11 + v * 9) * 0.2 +
        Math.cos(u * 19 - v * 15) * 0.12;
      const g = Math.max(0, Math.min(255, Math.round(128 + h * 90)));
      const idx = (y * 512 + x) * 4;
      wImg.data[idx] = g;
      wImg.data[idx + 1] = g;
      wImg.data[idx + 2] = g;
      wImg.data[idx + 3] = 255;
    }
  }
  wCtx.putImageData(wImg, 0, 0);
  const oceanWaveNormal = createNormalMapFromCanvas(wCanvas, 3.2, 26, 44);
  oceanWaveNormal.wrapS = THREE.RepeatWrapping;
  oceanWaveNormal.wrapT = THREE.RepeatWrapping;

  // 14. Tree Bark + Needle/Leaf Cluster Textures
  const bkCanvas = document.createElement('canvas');
  bkCanvas.width = 128;
  bkCanvas.height = 128;
  const bkCtx = bkCanvas.getContext('2d')!;
  bkCtx.fillStyle = '#4a3628';
  bkCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 180; i++) {
    bkCtx.fillStyle = i % 2 === 0 ? '#36261b' : '#5e4635';
    bkCtx.fillRect(Math.random() * 128, Math.random() * 128, 3, 18 + Math.random() * 20);
  }
  const barkTex = new THREE.CanvasTexture(bkCanvas);
  barkTex.colorSpace = THREE.SRGBColorSpace;
  barkTex.wrapS = THREE.RepeatWrapping;
  barkTex.wrapT = THREE.RepeatWrapping;

  const flCanvas = document.createElement('canvas');
  flCanvas.width = 256;
  flCanvas.height = 256;
  const flCtx = flCanvas.getContext('2d')!;
  flCtx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 85; i++) {
    const ang = Math.random() * Math.PI * 2;
    const dist = Math.random() * 88;
    const lx = 128 + Math.cos(ang) * dist;
    const ly = 128 + Math.sin(ang) * dist;
    const gShade = 52 + Math.floor(Math.random() * 44);
    flCtx.fillStyle = `rgb(${gShade - 14}, ${gShade + 22}, ${Math.floor(gShade * 0.45)})`;
    flCtx.beginPath();
    flCtx.ellipse(lx, ly, 16 + Math.random() * 14, 9 + Math.random() * 8, ang, 0, Math.PI * 2);
    flCtx.fill();
  }
  const foliageTex = new THREE.CanvasTexture(flCanvas);
  foliageTex.colorSpace = THREE.SRGBColorSpace;

  return {
    skyDome,
    cloudLayer,
    envSkyTex,
    tarmacGround,
    tarmacNormal,
    tarmacRoughness,
    desertGround,
    desertNormal,
    desertRoughness,
    cityFacadeTex,
    cityFacadeNormal,
    cityWindowEmissiveTex,
    camoArmorTex,
    iraqiFlagTex,
    usFlagTex,
    ruFlagTex,
    cnFlagTex,
    blackFlagTex,
    oceanWaveNormal,
    foliageTex,
    barkTex,
    armorBump,
    armorNormal,
    fabricWeaveNormal,
    tireTreadNormal,
    metalBrushedNormal,
    rockStrataNormal,
    hescoTex,
    sandbagTex,
    sandbagNormal,
    radarGrid,
    radomePanels,
    grassTuft,
  };
}

export interface SkyDomeRig {
  group: THREE.Group;
  sky: Sky;
  cloudMesh: THREE.Mesh;
  cloudMat: THREE.MeshBasicMaterial;
  stars: THREE.Points;
  starsMat: THREE.PointsMaterial;
}

export function buildSkyDome(textures: ProceduralTextures): SkyDomeRig {
  const group = new THREE.Group();

  // 1. Physically Based Atmospheric Scattering Sky Shader
  const sky = new Sky();
  sky.scale.setScalar(4200);
  const uniforms = sky.material.uniforms;
  uniforms['turbidity'].value = 4.2;
  uniforms['rayleigh'].value = 1.65;
  uniforms['mieCoefficient'].value = 0.0045;
  uniforms['mieDirectionalG'].value = 0.82;
  const sunVec = new THREE.Vector3(60, 80, 48).normalize().multiplyScalar(400);
  uniforms['sunPosition'].value.copy(sunVec);
  group.add(sky);

  // 2. Layered Volumetric Cloud Canopy Dome
  const cloudGeo = new THREE.SphereGeometry(2150, 32, 20);
  const cloudMat = new THREE.MeshBasicMaterial({
    map: textures.cloudLayer,
    color: 0xffffff,
    transparent: true,
    opacity: 0.88,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  });
  const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
  cloudMesh.rotation.y = Math.PI / 2;
  group.add(cloudMesh);

  // 3. Starfield Points (faded in during night)
  const starCount = 420;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.15 + Math.random() * 0.85);
    const r = 2050;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starsMat = new THREE.PointsMaterial({
    color: 0xe2e8f0,
    size: 2.2,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
  });
  const stars = new THREE.Points(starGeo, starsMat);
  group.add(stars);

  return { group, sky, cloudMesh, cloudMat, stars, starsMat };
}

export interface MlrsRig {
  group: THREE.Group;
  chassisGroup?: THREE.Group;
  yawGroup: THREE.Group;
  pitchGroup: THREE.Group;
  recoilGroup?: THREE.Group;
  muzzles: THREE.Object3D[];
  railMissiles?: THREE.Object3D[];
  reloadTimers?: number[];
}

export interface SoldierRig {
  group: THREE.Group;
  torso: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  muzzle: THREE.Object3D;
  bodyMat: THREE.MeshStandardMaterial;
  flagBanner?: THREE.Mesh;
}

export interface TankRig {
  group: THREE.Group;
  turret: THREE.Group;
  barrelPivot: THREE.Group;
  barrelRecoilGroup?: THREE.Group;
  muzzle: THREE.Object3D;
  hullMat: THREE.MeshStandardMaterial;
  wheels: THREE.Mesh[];
  bodyMeshes: THREE.Mesh[];
}

export interface HumveeRig {
  group: THREE.Group;
  turret: THREE.Group;
  muzzle: THREE.Object3D;
  hullMat: THREE.MeshStandardMaterial;
  wheels: THREE.Mesh[];
  bodyMeshes: THREE.Mesh[];
}

export interface EmbassyRig {
  id: 'us_embassy' | 'ru_embassy' | 'cn_embassy';
  group: THREE.Group;
  worldPos: THREE.Vector3;
  hitCenter: THREE.Vector3;
  facadeMat: THREE.MeshStandardMaterial;
  flagMesh: THREE.Mesh;
}

export interface PalaceRig {
  id: 'us_embassy' | 'ru_embassy' | 'cn_embassy';
  group: THREE.Group;
  worldPos: THREE.Vector3;
  hitCenter: THREE.Vector3;
  facadeMat: THREE.MeshStandardMaterial;
  presidentGroup: THREE.Group;
  guardPosts: Array<{ pos: [number, number, number]; role: SoldierRole }>;
}

export interface InfraRig {
  id: 'power_plant' | 'comms_radar' | 'fuel_depot' | 'coastal_bridge';
  group: THREE.Group;
  worldPos: THREE.Vector3;
  radius: number;
  bodyMat: THREE.MeshStandardMaterial;
}

export interface IntelOperatorRig {
  torso: THREE.Group;
  head: THREE.Mesh;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  phase: number;
}

export interface EmbassyTurretRig {
  embassyId: 'us_embassy' | 'ru_embassy' | 'cn_embassy';
  yawGroup: THREE.Group;
  muzzle: THREE.Object3D;
}

export interface TrainingCenterRig {
  id: 'west_academy' | 'east_proving';
  worldPos: THREE.Vector3;
  musterPos: THREE.Vector3;
  flagMesh: THREE.Mesh;
}

export interface SecretSiteRig {
  id: string;
  group: THREE.Group;
  beaconMesh: THREE.Mesh;
  dishRotator: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  worldPos: THREE.Vector3;
}

export interface CityDoorRig {
  cx: number;
  cz: number;
  doorZ: number;
  left: THREE.Group;
  right: THREE.Group;
  openAngle: number;
  kind: 'embassy' | 'palace';
}

export interface WorldDefenseBatteries {
  group: THREE.Group;
  radarRotator: THREE.Group;
  s400RadarRotator: THREE.Group;
  navalRadarRotators: THREE.Object3D[];
  navalMuzzles: THREE.Object3D[];
  carrierDeckOrigin: THREE.Vector3;
  oceanMesh: THREE.Mesh;
  cityNightMat: THREE.MeshStandardMaterial;
  cityFacadeMat: THREE.MeshStandardMaterial;
  electricFenceMat: THREE.MeshBasicMaterial;
  nightLightBeams: THREE.Mesh[];
  patriotRack: THREE.Group;
  patriotElevPivot: THREE.Group;
  ciwsTurrets: Array<{
    yawGroup: THREE.Group;
    pitchGroup: THREE.Group;
    barrelCluster: THREE.Group;
    muzzle: THREE.Object3D;
  }>;
  embassyTurrets: EmbassyTurretRig[];
  trainingCenters: TrainingCenterRig[];
  trainingParkedJets: THREE.Group[];
  patriotMuzzles: THREE.Object3D[];
  thaadMuzzles: THREE.Object3D[];
  s400Muzzles: THREE.Object3D[];
  hq9Muzzles: THREE.Object3D[];
  hqSamMuzzles: THREE.Object3D[];
  hqSamRigs: THREE.Group[];
  alliedMlrs: MlrsRig;
  alliedMlrsUnits: MlrsRig[];
  parkedJets: Record<PlayerJetType, THREE.Group>;
  runwayStealthJet: THREE.Group;
  runwayOrigin: THREE.Vector3;
  embassies: EmbassyRig[];
  palaces: PalaceRig[];
  infraRigs: InfraRig[];
  intelOperators: IntelOperatorRig[];
  hqAdvisors: IntelOperatorRig[];
  intelScreenMat: THREE.MeshStandardMaterial;
  intelLiveMapCanvas: HTMLCanvasElement;
  intelLiveMapCtx: CanvasRenderingContext2D;
  intelLiveMapTex: THREE.CanvasTexture;
  advBallisticCanvas: HTMLCanvasElement;
  advBallisticCtx: CanvasRenderingContext2D;
  advBallisticTex: THREE.CanvasTexture;
  droneStandbyTex: THREE.CanvasTexture;
  droneFeedMat: THREE.MeshStandardMaterial;
  hqDoors: {
    frontL: THREE.Group;
    frontR: THREE.Group;
    innerHq: THREE.Group;
  };
  iraqMinistryDoors: {
    left: THREE.Group;
    right: THREE.Group;
  };
  intelBaseGate: {
    leftPivot: THREE.Group;
    rightPivot: THREE.Group;
    barrierArm: THREE.Group;
    openProgress: number;
  };
  cityDoors: CityDoorRig[];
  commanderChair: THREE.Group;
  hqMarbleMat: THREE.MeshStandardMaterial;
  nukeButtonMesh: THREE.Mesh;
  nukeTargetOrigin: THREE.Vector3;
  secretSites: SecretSiteRig[];
  citySkyscrapers: {
    bldgInst: THREE.InstancedMesh;
    crownTowerInst: THREE.InstancedMesh;
    roofInst: THREE.InstancedMesh;
    plinthInst: THREE.InstancedMesh;
    sketchfabLayers?: THREE.InstancedMesh[];
  };
  cityHouses: {
    houseLotPadInst: THREE.InstancedMesh;
    houseWallInst: THREE.InstancedMesh;
    houseUpperInst: THREE.InstancedMesh;
    houseRoofInst: THREE.InstancedMesh;
    housePorchInst: THREE.InstancedMesh;
    houseDoorInst: THREE.InstancedMesh;
    houseDoorFrameInst: THREE.InstancedMesh;
    houseBalconyInst: THREE.InstancedMesh;
    houseAcInst: THREE.InstancedMesh;
    houseWinInst: THREE.InstancedMesh;
  };
  cityMosques: {
    mHallInst: THREE.InstancedMesh;
    mDomeInst: THREE.InstancedMesh;
    mMinaretInst: THREE.InstancedMesh;
    mSpireInst: THREE.InstancedMesh;
    sketchfabLayers: THREE.InstancedMesh[];
  };
  airlinerRig: THREE.Group;
  iraqAirportGroup: THREE.Group;
  bunkerPositions: THREE.Vector3[];
  intelUpgradeMeshes: Record<IntelUpgradeKey, THREE.Group>;
  extensions: WorldExtensionsBundle;
}

function build8x8MilitaryTruckBase(
  chassisMat: THREE.Material,
  cabMat: THREE.Material,
  wheelMat: THREE.Material,
  glassMat: THREE.Material,
  length = 11.2,
): THREE.Group {
  const truck = new THREE.Group();

  const frame = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.9, length), chassisMat);
  frame.position.y = 1.35;
  frame.castShadow = true;
  truck.add(frame);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.0, 2.7), cabMat);
  cab.position.set(0, 2.45, length * 0.5 - 1.45);
  cab.castShadow = true;
  truck.add(cab);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.15, 1.3), cabMat);
  hood.position.set(0, 2.02, length * 0.5 + 0.35);
  truck.add(hood);

  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 0.8), glassMat);
  windshield.position.set(0, 2.85, length * 0.5 - 0.08);
  truck.add(windshield);

  const tireGeo = new THREE.CylinderGeometry(0.76, 0.76, 0.56, 12);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.6, 8);
  rimGeo.rotateZ(Math.PI / 2);
  const wheelZ = [-length * 0.38, -length * 0.14, length * 0.14, length * 0.38];
  for (const wz of wheelZ) {
    for (const wx of [-1.62, 1.62]) {
      const tire = new THREE.Mesh(tireGeo, wheelMat);
      tire.position.set(wx, 0.76, wz);
      truck.add(tire);
      const rim = new THREE.Mesh(rimGeo, cabMat);
      rim.position.set(wx, 0.76, wz);
      truck.add(rim);
    }
  }
  return truck;
}

function createIntelScreenTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#071422';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 512; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(256, 128, 76, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(256, 128, 42, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(140, 108, 12, 12);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(250, 74, 12, 12);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(360, 108, 12, 12);
  ctx.strokeStyle = '#f43f5e';
  ctx.beginPath();
  ctx.arc(256, 40, 14, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDynamicIntelMapTexture(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#06131f';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 512; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas, ctx, tex };
}

function createDroneStandbyTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 288;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#041218';
  ctx.fillRect(0, 0, 512, 288);
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.22)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 512; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 288);
    ctx.stroke();
  }
  for (let y = 0; y <= 288; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(256, 144, 58, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(176, 144);
  ctx.lineTo(222, 144);
  ctx.moveTo(290, 144);
  ctx.lineTo(336, 144);
  ctx.moveTo(256, 68);
  ctx.lineTo(256, 110);
  ctx.moveTo(256, 178);
  ctx.lineTo(256, 220);
  ctx.stroke();
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(252, 140, 8, 8);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDroneZoneWallTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 320;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#071422';
  ctx.fillRect(0, 0, 768, 320);

  // Header bar
  ctx.fillStyle = '#0c2744';
  ctx.fillRect(0, 0, 768, 30);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(12, 8, 88, 14);

  // Top-left Drone Operation Zone sector map
  ctx.fillStyle = '#0a2239';
  ctx.fillRect(14, 40, 410, 152);
  ctx.fillStyle = '#1e4e3a';
  ctx.beginPath();
  ctx.moveTo(40, 62);
  ctx.lineTo(185, 56);
  ctx.lineTo(240, 112);
  ctx.lineTo(212, 178);
  ctx.lineTo(90, 182);
  ctx.lineTo(32, 134);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#475569';
  ctx.fillRect(285, 76, 98, 72);
  // Operation zones
  ctx.fillStyle = 'rgba(245, 158, 11, 0.34)';
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2;
  ctx.fillRect(120, 74, 88, 74);
  ctx.strokeRect(120, 74, 88, 74);
  ctx.fillStyle = 'rgba(139, 92, 246, 0.38)';
  ctx.strokeStyle = '#a78bfa';
  ctx.fillRect(220, 82, 74, 84);
  ctx.strokeRect(220, 82, 74, 84);

  // Top-right UAV patrol silhouette panel
  ctx.fillStyle = '#14304c';
  ctx.fillRect(438, 40, 316, 152);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(448, 48, 110, 10);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(520, 118);
  ctx.lineTo(665, 118);
  ctx.moveTo(592, 86);
  ctx.lineTo(592, 148);
  ctx.stroke();

  // Bottom 3 Counter-UAV Defense tactical tiles
  const tileW = 238;
  for (let i = 0; i < 3; i++) {
    const tx = 14 + i * (tileW + 13);
    ctx.fillStyle = '#0e2438';
    ctx.fillRect(tx, 204, tileW, 102);
    ctx.fillStyle = i === 1 ? '#0284c7' : '#0ea5e9';
    ctx.fillRect(tx, 204, tileW, 18);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(tx + tileW * 0.5, 265, 28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(tx + 24, 274, tileW - 48, 12);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function drawBallisticDefenseWallGraphic(
  ctx: CanvasRenderingContext2D,
  phase = 0,
  activeMissiles = 0,
): void {
  const w = 768;
  const h = 320;
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#040b18');
  bg.addColorStop(0.62, '#071b36');
  bg.addColorStop(1, '#092748');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Curved Earth horizon & upper atmosphere layers
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 2;
  for (let layer = 0; layer < 3; layer++) {
    ctx.beginPath();
    ctx.arc(285, 520, 315 + layer * 44, Math.PI * 1.18, Math.PI * 1.82);
    ctx.stroke();
  }
  const earthGrad = ctx.createRadialGradient(285, 500, 120, 285, 520, 300);
  earthGrad.addColorStop(0, '#16a34a');
  earthGrad.addColorStop(0.55, '#0369a1');
  earthGrad.addColorStop(1, '#0c4a6e');
  ctx.fillStyle = earthGrad;
  ctx.beginPath();
  ctx.arc(285, 520, 290, Math.PI * 1.15, Math.PI * 1.85);
  ctx.fill();

  // Red Ballistic Trajectory Arc
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 4;
  ctx.setLineDash([10, 6]);
  ctx.beginPath();
  ctx.moveTo(95, 274);
  ctx.quadraticCurveTo(265, 36, 485, 92);
  ctx.stroke();
  ctx.setLineDash([]);

  // Moving warhead marker
  const t = (phase % 1 + 1) % 1;
  const inv = 1 - t;
  const wx = inv * inv * 95 + 2 * inv * t * 265 + t * t * 485;
  const wy = inv * inv * 274 + 2 * inv * t * 36 + t * t * 92;
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(wx, wy, activeMissiles > 0 ? 7 : 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fb923c';
  ctx.beginPath();
  ctx.arc(wx - 9, wy + 2, 4, 0, Math.PI * 2);
  ctx.fill();

  // Golden Air Defense Intercept Arc
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(295, 252);
  ctx.quadraticCurveTo(375, 132, 455, 102);
  ctx.stroke();

  // Right-side Multi-Layer Air Defense Legend Panel
  ctx.fillStyle = 'rgba(7, 19, 36, 0.88)';
  ctx.fillRect(554, 18, 198, 284);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(554, 18, 198, 284);

  const layerColors = ['#f97316', '#facc15', '#38bdf8', '#22c55e'];
  for (let i = 0; i < 4; i++) {
    const ly = 36 + i * 64;
    ctx.fillStyle = layerColors[i];
    ctx.fillRect(574, ly, 16, 42);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.fillRect(602, ly + 6, 130, 8);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
    ctx.fillRect(602, ly + 22, 98, 6);
  }
}

function createBallisticDefenseWallTexture(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  drawBallisticDefenseWallGraphic(ctx, 0.68, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas, ctx, tex };
}

function createCommanderCrestTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const bgGrad = ctx.createRadialGradient(256, 256, 30, 256, 256, 250);
  bgGrad.addColorStop(0, '#1e293b');
  bgGrad.addColorStop(0.68, '#0f172a');
  bgGrad.addColorStop(1, '#090d16');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Outer golden ceremonial rings
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(256, 256, 224, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(256, 256, 196, 0, Math.PI * 2);
  ctx.stroke();

  // Laurel wreath arcs
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 6;
  for (let i = 0; i < 14; i++) {
    const ang = Math.PI * 0.22 + i * 0.11;
    for (const side of [-1, 1]) {
      const rx = 256 + side * Math.sin(ang) * 172;
      const ry = 256 + Math.cos(ang) * 172;
      ctx.beginPath();
      ctx.ellipse(rx, ry, 13, 6, side * -ang, 0, Math.PI * 2);
      ctx.fillStyle = '#f59e0b';
      ctx.fill();
    }
  }

  // Iraqi tricolour shield core
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(184, 152, 144, 46);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(184, 198, 144, 54);
  ctx.fillStyle = '#111827';
  ctx.fillRect(184, 252, 144, 46);

  // Golden Eagle Wings flanking shield
  ctx.fillStyle = '#fbbf24';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(256 + side * 48, 190);
    ctx.lineTo(256 + side * 155, 136);
    ctx.lineTo(256 + side * 138, 178);
    ctx.lineTo(256 + side * 148, 212);
    ctx.lineTo(256 + side * 56, 248);
    ctx.closePath();
    ctx.fill();
  }

  // Crown & Stars
  ctx.fillStyle = '#15803d';
  for (const sx of [214, 256, 298]) {
    ctx.beginPath();
    ctx.arc(sx, 225, 11, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crossed Swords below shield
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(154, 344);
  ctx.lineTo(358, 146);
  ctx.moveTo(358, 344);
  ctx.lineTo(154, 146);
  ctx.stroke();

  // Official Command Ribbon Banner
  ctx.fillStyle = '#991b1b';
  ctx.fillRect(88, 362, 336, 56);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 4;
  ctx.strokeRect(88, 362, 336, 56);

  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('القائد العام للقوات المسلحة', 256, 391);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createIntelCrestTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#06121c';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(256, 240, 196, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(256, 240, 174, 0, Math.PI * 2);
  ctx.stroke();

  // Radar Reticle & Falcon Wings
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(256, 232, 112, 0, Math.PI * 2);
  ctx.moveTo(120, 232);
  ctx.lineTo(392, 232);
  ctx.moveTo(256, 98);
  ctx.lineTo(256, 366);
  ctx.stroke();

  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.ellipse(256, 232, 68, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(256, 232, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(256, 232, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0c4a6e';
  ctx.fillRect(92, 392, 328, 56);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.strokeRect(92, 392, 328, 56);

  ctx.fillStyle = '#e0f2fe';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('جهاز الاستخبارات العسكرية', 256, 421);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildAirbaseWorld(
  textures: ProceduralTextures,
  sketchfabRegistry?: SketchfabModelRegistry,
): WorldDefenseBatteries {
  const group = new THREE.Group();

  // 1. Expansive Urban Basin + Southern Desert Mega-Base + 13 Foreign Nation Corridors (>=500m spacing)
  const terrainGeo = new THREE.PlaneGeometry(7600, 7600, 160, 160);
  const posAttr = terrainGeo.attributes.position;
  const uvAttr = terrainGeo.attributes.uv;

  // Snap closest terrain grid X-columns and Y-rows cleanly to SECRET_UNDERGROUND_TUNNEL and REAR_BASE_MISSILE_CAVE
  // shaft edges so opening tunnel ramps & sky roof has razor-sharp rectangular cutouts with zero under-map gaps.
  const tunCut = SECRET_UNDERGROUND_TUNNEL;
  const rcCut = REAR_BASE_MISSILE_CAVE;
  const cols = 161;
  const rows = 161;
  const findClosestIdx = (targets: number[], sampleAt: (i: number) => number, count: number): Map<number, number> => {
    const out = new Map<number, number>();
    const used = new Set<number>();
    for (const target of targets) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < count; i++) {
        if (used.has(i)) continue;
        const d = Math.abs(sampleAt(i) - target);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      used.add(bestIdx);
      out.set(bestIdx, target);
    }
    return out;
  };
  const snapX = findClosestIdx(
    [tunCut.minX, tunCut.maxX, rcCut.centerX - rcCut.portalHalfW, rcCut.centerX + rcCut.portalHalfW],
    (ix) => posAttr.getX(ix),
    cols,
  );
  // Note plane local Y maps to worldZ = -Y -> planeY = -worldZ
  const snapY = findClosestIdx(
    [
      -tunCut.southPortalTopZ,
      -tunCut.southRampEndZ,
      -tunCut.northRampEndZ,
      -tunCut.northPortalTopZ,
      -rcCut.portalTopZ,
      -rcCut.rampEndZ,
    ],
    (iy) => posAttr.getY(iy * cols),
    rows,
  );
  for (let iy = 0; iy < rows; iy++) {
    const snappedY = snapY.get(iy);
    for (let ix = 0; ix < cols; ix++) {
      const idx = iy * cols + ix;
      const snappedX = snapX.get(ix);
      if (snappedX !== undefined) {
        posAttr.setX(idx, snappedX);
        uvAttr.setX(idx, (snappedX + 3800) / 7600);
      }
      if (snappedY !== undefined) {
        posAttr.setY(idx, snappedY);
        uvAttr.setY(idx, (snappedY + 3800) / 7600);
      }
    }
  }

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const worldZ = -y;
    let h = 0;
    // Eastern Coastline Slope dropping cleanly into deep -42m Open Ocean Trench for nuclear submarine dives
    if (x > 134) {
      h = -Math.min(42, (x - 134) * 0.58);
    }
    // Distant Outer Mountain Horizon pushed cleanly outside all 13 foreign nation capitals (z < -2260)
    if (worldZ < -2260 && x <= 155) {
      const mDepth = Math.min(1, (-2260 - worldZ) / 180);
      const ridgeWave =
        0.58 +
        0.42 * Math.sin(x * 0.022) * Math.cos(worldZ * 0.02) +
        0.24 * Math.sin(x * 0.055 + 1.2);
      h = Math.max(h, mDepth * (36 + ridgeWave * 46));
    }
    // Gentle Tigris Riverbed Depression (x=66..90, z=-540..940) so reflective water plane sits crisp
    if (x >= 66 && x <= 90 && worldZ >= -540 && worldZ <= 940) {
      h = Math.min(h, -0.45);
    }
    // Gentle outer dunes far beyond playable borders
    const radial = Math.hypot(x + 900, worldZ);
    if (radial > 2900 && x < 120) {
      h = Math.max(h, Math.min(28, (radial - 2900) * 0.07 * (0.7 + 0.3 * Math.sin(x * 0.025))));
    }
    posAttr.setZ(i, h);
  }

  // Filter triangles whose centroids sit inside the rectangular Secret Tunnel or Rear Missile Cave ramp shafts
  if (terrainGeo.index) {
    const origIdx = terrainGeo.index.array;
    const keptIdx: number[] = [];
    for (let t = 0; t < origIdx.length; t += 3) {
      const a = origIdx[t];
      const b = origIdx[t + 1];
      const c = origIdx[t + 2];
      const cx = (posAttr.getX(a) + posAttr.getX(b) + posAttr.getX(c)) / 3;
      const cz = -(posAttr.getY(a) + posAttr.getY(b) + posAttr.getY(c)) / 3;
      const insideTunnelHole =
        cx > tunCut.minX + 0.2 &&
        cx < tunCut.maxX - 0.2 &&
        cz > tunCut.northPortalTopZ + 0.2 &&
        cz < tunCut.southPortalTopZ - 0.2;
      const insideRearCaveHole =
        cx > rcCut.centerX - rcCut.portalHalfW + 0.2 &&
        cx < rcCut.centerX + rcCut.portalHalfW - 0.2 &&
        cz > rcCut.portalTopZ + 0.2 &&
        cz < rcCut.rampEndZ - 0.2;
      if (!insideTunnelHole && !insideRearCaveHole) {
        keptIdx.push(a, b, c);
      }
    }
    terrainGeo.setIndex(keptIdx);
  }
  terrainGeo.computeVertexNormals();
  const groundMesh = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.desertGround,
      normalMap: textures.desertNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: textures.desertRoughness,
      roughness: 1.0,
      metalness: 0.02,
    }),
  );
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = -0.18;
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // Dedicated Deep Marine Trench Floor (-42.2m) beneath Eastern Ocean so submerged submarine dives never see desert sand
  const oceanFloorMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2400, 7600, 12, 12),
    new THREE.MeshStandardMaterial({
      color: 0x0b2232,
      roughness: 0.94,
      metalness: 0.08,
    }),
  );
  oceanFloorMesh.rotation.x = -Math.PI / 2;
  oceanFloorMesh.position.set(1325, -42.2, 0);
  oceanFloorMesh.receiveShadow = true;
  group.add(oceanFloorMesh);

  // Expansive Reflective Ocean Plane East of Coastline (DoubleSide visible from deep dive below & surface above)
  const oceanMat = new THREE.MeshStandardMaterial({
    color: 0x094872,
    roughness: 0.1,
    metalness: 0.72,
    envMapIntensity: 1.75,
    normalMap: textures.oceanWaveNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    side: THREE.DoubleSide,
    transparent: false,
    opacity: 0.9,
  });
  textures.oceanWaveNormal.repeat.set(44, 68);
  const oceanMesh = new THREE.Mesh(new THREE.PlaneGeometry(2400, 7600, 16, 16), oceanMat);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.set(1325, -0.45, 0);
  oceanMesh.receiveShadow = true;
  group.add(oceanMesh);

  // Underwater Abyssal Seabed Reefs & Volcanic Trench Boulders along Eastern Submarine Basin
  const seabedReefGeo = mergeGeometries([
    new THREE.DodecahedronGeometry(3.2, 1).scale(1.6, 0.55, 1.3),
    new THREE.DodecahedronGeometry(1.9, 1).scale(1.2, 0.75, 1.1).translate(2.4, 0.4, -1.2),
  ])!;
  const seabedReefMat = new THREE.MeshStandardMaterial({
    color: 0x163848,
    roughness: 0.92,
    metalness: 0.06,
  });
  const reefCount = 64;
  const seabedReefInst = new THREE.InstancedMesh(seabedReefGeo, seabedReefMat, reefCount);
  const reefDummy = new THREE.Object3D();
  const reefTint = new THREE.Color();
  for (let ri = 0; ri < reefCount; ri++) {
    const rx = 215 + ((ri * 37) % 240);
    const rz = -560 + ((ri * 83) % 1080);
    const s = 0.85 + (ri % 5) * 0.42;
    reefDummy.position.set(rx, -41.5, rz);
    reefDummy.rotation.set(0, (ri * 1.17) % (Math.PI * 2), 0);
    reefDummy.scale.set(s, s * (0.8 + (ri % 3) * 0.25), s);
    reefDummy.updateMatrix();
    seabedReefInst.setMatrixAt(ri, reefDummy.matrix);
    seabedReefInst.setColorAt(ri, reefTint.setHex(ri % 3 === 0 ? 0x1e4a5f : ri % 3 === 1 ? 0x133544 : 0x24556a));
  }
  seabedReefInst.instanceMatrix.needsUpdate = true;
  if (seabedReefInst.instanceColor) seabedReefInst.instanceColor.needsUpdate = true;
  seabedReefInst.computeBoundingSphere();
  group.add(seabedReefInst);

  // Shared Calibrated PBR Materials
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x9b9589,
    normalMap: textures.armorNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.88,
    metalness: 0.05,
  });
  // Realistic Granular Urban Asphalt Texture + Wheel Wear Tracks
  const roadTexCanvas = document.createElement('canvas');
  roadTexCanvas.width = 512;
  roadTexCanvas.height = 512;
  const roadCtx = roadTexCanvas.getContext('2d')!;
  roadCtx.fillStyle = '#2b3036';
  roadCtx.fillRect(0, 0, 512, 512);
  // Subtle wheel-path tire wear & sunlit stone aggregate grain
  const laneGradL = roadCtx.createLinearGradient(80, 0, 210, 0);
  laneGradL.addColorStop(0, 'rgba(20, 23, 27, 0)');
  laneGradL.addColorStop(0.5, 'rgba(18, 20, 24, 0.34)');
  laneGradL.addColorStop(1, 'rgba(20, 23, 27, 0)');
  roadCtx.fillStyle = laneGradL;
  roadCtx.fillRect(80, 0, 130, 512);
  const laneGradR = roadCtx.createLinearGradient(302, 0, 432, 0);
  laneGradR.addColorStop(0, 'rgba(20, 23, 27, 0)');
  laneGradR.addColorStop(0.5, 'rgba(18, 20, 24, 0.34)');
  laneGradR.addColorStop(1, 'rgba(20, 23, 27, 0)');
  roadCtx.fillStyle = laneGradR;
  roadCtx.fillRect(302, 0, 130, 512);
  for (let i = 0; i < 6500; i++) {
    const shade = 34 + (i * 19) % 30;
    roadCtx.fillStyle = `rgba(${shade}, ${shade + 3}, ${shade + 7}, 0.42)`;
    roadCtx.fillRect((i * 73) % 510, (i * 139) % 510, 2, 2);
  }
  // Crisp white edge shoulder lines baked cleanly along texture flanks
  roadCtx.fillStyle = 'rgba(232, 238, 245, 0.78)';
  roadCtx.fillRect(10, 0, 8, 512);
  roadCtx.fillRect(494, 0, 8, 512);
  const streetAsphaltTex = new THREE.CanvasTexture(roadTexCanvas);
  streetAsphaltTex.colorSpace = THREE.SRGBColorSpace;
  streetAsphaltTex.wrapS = THREE.RepeatWrapping;
  streetAsphaltTex.wrapT = THREE.RepeatWrapping;
  streetAsphaltTex.repeat.set(1, 28);

  const asphaltMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: streetAsphaltTex,
    normalMap: textures.tarmacNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.84,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const usTanMat = new THREE.MeshStandardMaterial({
    color: 0xc2b08d,
    normalMap: textures.armorNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.58,
    metalness: 0.24,
  });
  const ruOliveMat = new THREE.MeshStandardMaterial({
    color: 0x3b4833,
    normalMap: textures.armorNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.54,
    metalness: 0.3,
  });
  const cnOliveMat = new THREE.MeshStandardMaterial({
    color: 0x4b564a,
    normalMap: textures.armorNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.5,
    metalness: 0.34,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x242930,
    normalMap: textures.metalBrushedNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.32,
    metalness: 0.82,
  });
  const whiteDomeMat = new THREE.MeshStandardMaterial({
    color: 0xe6ebf0,
    roughness: 0.26,
    metalness: 0.16,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1a1c20,
    normalMap: textures.tireTreadNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.9,
    metalness: 0.06,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x102233,
    roughness: 0.06,
    metalness: 0.88,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const cityNightMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.0,
    roughness: 0.15,
    metalness: 0.85,
  });
  const mountainRockMat = new THREE.MeshStandardMaterial({
    color: 0xb79b72,
    normalMap: textures.rockStrataNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.94,
    metalness: 0.03,
  });

  // 2. Expanded 600,000 m² City Paved Avenue Grid + Coastal Quay Road + Intersections
  const roadGroup = new THREE.Group();
  const addRoad = (x: number, z: number, w: number, l: number) => {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(w, l), asphaltMat);
    r.rotation.x = -Math.PI / 2;
    r.position.set(x, 0.08, z);
    r.receiveShadow = true;
    roadGroup.add(r);
  };
  // N-S Avenues spanning full 840m north-south urban span (z = -400..+440)
  addRoad(0, 20, 13.5, 840);
  addRoad(-56, 20, 10.5, 840);
  addRoad(56, 20, 10.5, 840);
  addRoad(118, 20, 10.5, 840); // Coastal Quay Avenue
  addRoad(-128, 20, 10.5, 840);
  addRoad(-190, 20, 11.0, 840);
  addRoad(-205, 405, 15.0, 120); // Boulevard directly into Mega-Base North Gate (-205, 460)
  addRoad(-280, 20, 11.0, 840);
  addRoad(-370, 20, 11.0, 840);
  // E-W Boulevards spanning -420..+124 (544m wide) + West Airport Connector Highway
  addRoad(-148, 6, 544, 12);
  addRoad(-470, 28, 108, 12); // West Airport Gate (x=-425, z=28) -> Airport Motorcade Plaza
  addRoad(-526, 30, 14, 24); // Clean motorcade spur flush with apron edge (never overlaps terminal)
  addRoad(-410, 17, 12, 34); // Links z=6 Boulevard to z=28 Airport Gate Boulevard
  for (const rz of [-24, -72, -124, -184, -260, -340, 86, 170, 260, 350]) {
    addRoad(-148, rz, 544, 10.5);
  }
  mergeStaticMeshesByMaterial(roadGroup);
  group.add(roadGroup);

  // Raised Segmented Tile Sidewalks + Stone Curbs + Clean Rounded Intersection Corner Curbs
  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = 256;
  tileCanvas.height = 256;
  const tileCtx = tileCanvas.getContext('2d')!;
  tileCtx.fillStyle = '#cbbca8';
  tileCtx.fillRect(0, 0, 256, 256);
  for (let ty = 0; ty < 256; ty += 32) {
    for (let tx = 0; tx < 256; tx += 32) {
      const v = ((tx * 3 + ty * 5) % 18) - 9;
      tileCtx.fillStyle = `rgb(${204 + v}, ${186 + v}, ${166 + v})`;
      tileCtx.fillRect(tx + 2, ty + 2, 28, 28);
    }
  }
  tileCtx.strokeStyle = 'rgba(92, 82, 72, 0.35)';
  tileCtx.lineWidth = 2;
  for (let g = 0; g <= 256; g += 32) {
    tileCtx.beginPath();
    tileCtx.moveTo(g, 0);
    tileCtx.lineTo(g, 256);
    tileCtx.stroke();
    tileCtx.beginPath();
    tileCtx.moveTo(0, g);
    tileCtx.lineTo(256, g);
    tileCtx.stroke();
  }
  const sidewalkTileTex = new THREE.CanvasTexture(tileCanvas);
  sidewalkTileTex.colorSpace = THREE.SRGBColorSpace;
  sidewalkTileTex.wrapS = THREE.RepeatWrapping;
  sidewalkTileTex.wrapT = THREE.RepeatWrapping;
  sidewalkTileTex.repeat.set(8, 12);

  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: sidewalkTileTex,
    roughness: 0.82,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const curbStoneMat = new THREE.MeshStandardMaterial({
    color: 0x9aa0a6,
    roughness: 0.78,
    metalness: 0.08,
  });
  const sidewalkBlocks: Array<[number, number, number, number]> = [
    [29, 125, 42, 66],
    [87, 125, 44, 66],
    [-87, 125, 44, 66],
    [-155, 125, 48, 66],
    [87, 211, 44, 74],
    [-29, 211, 42, 74],
    [29, 211, 42, 74],
    [-87, 211, 44, 74],
    [-155, 42, 48, 62],
    [-235, 42, 72, 62],
    [-325, 42, 72, 62],
    [-325, -48, 72, 34],
    [-325, -98, 72, 38],
    [-235, 125, 72, 66],
    [-325, 125, 72, 66],
    [-155, 211, 48, 74],
    [-325, 211, 72, 74],
    [-59, 303, 104, 70],
    [59, 303, 104, 70],
    [-200, 303, 144, 70],
    [-235, -220, 72, 54],
    [-325, -220, 72, 54],
    [-235, -300, 72, 54],
    [29, 44, 42, 56],
    [87, 44, 44, 56],
    [-29, -48, 42, 34],
    [29, -48, 42, 34],
    [-87, -48, 44, 34],
    [87, -48, 44, 34],
    [-155, -48, 48, 34],
    [-235, -48, 72, 34],
    [-29, -98, 42, 38],
    [29, -98, 42, 38],
    [-87, -98, 44, 38],
    [87, -98, 44, 38],
    [-155, -98, 48, 38],
    [-235, -98, 72, 38],
    [-29, -152, 42, 38],
    [29, -152, 42, 38],
    [-87, -152, 44, 38],
    [87, -152, 44, 38],
    [-155, -152, 48, 38],
    [-235, -152, 72, 38],
    [-325, -152, 72, 38],
  ];
  const sidewalkPadInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.22, 1), sidewalkMat, sidewalkBlocks.length);
  const curbInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.26, 1), curbStoneMat, sidewalkBlocks.length * 4);
  const cornerCurbInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(1.15, 1.22, 0.27, 10),
    curbStoneMat,
    sidewalkBlocks.length * 4,
  );
  const swDummy = new THREE.Object3D();
  sidewalkBlocks.forEach(([sx, sz, sw, sd], idx) => {
    swDummy.position.set(sx, 0.12, sz);
    swDummy.rotation.set(0, 0, 0);
    swDummy.scale.set(sw, 1, sd);
    swDummy.updateMatrix();
    sidewalkPadInst.setMatrixAt(idx, swDummy.matrix);

    // 4 raised stone perimeter curbs framing each block cleanly above road asphalt
    const curbThick = 0.42;
    const baseC = idx * 4;
    swDummy.position.set(sx, 0.135, sz + sd * 0.5 - curbThick * 0.5);
    swDummy.scale.set(sw, 1, curbThick);
    swDummy.updateMatrix();
    curbInst.setMatrixAt(baseC + 0, swDummy.matrix);

    swDummy.position.set(sx, 0.135, sz - sd * 0.5 + curbThick * 0.5);
    swDummy.scale.set(sw, 1, curbThick);
    swDummy.updateMatrix();
    curbInst.setMatrixAt(baseC + 1, swDummy.matrix);

    swDummy.position.set(sx - sw * 0.5 + curbThick * 0.5, 0.135, sz);
    swDummy.scale.set(curbThick, 1, sd);
    swDummy.updateMatrix();
    curbInst.setMatrixAt(baseC + 2, swDummy.matrix);

    swDummy.position.set(sx + sw * 0.5 - curbThick * 0.5, 0.135, sz);
    swDummy.scale.set(curbThick, 1, sd);
    swDummy.updateMatrix();
    curbInst.setMatrixAt(baseC + 3, swDummy.matrix);

    // 4 clean rounded stone corner curb caps at every intersection corner
    const corners: Array<[number, number]> = [
      [sx - sw * 0.5 + 0.9, sz - sd * 0.5 + 0.9],
      [sx + sw * 0.5 - 0.9, sz - sd * 0.5 + 0.9],
      [sx - sw * 0.5 + 0.9, sz + sd * 0.5 - 0.9],
      [sx + sw * 0.5 - 0.9, sz + sd * 0.5 - 0.9],
    ];
    corners.forEach(([cx, cz], ci) => {
      swDummy.position.set(cx, 0.14, cz);
      swDummy.scale.set(1, 1, 1);
      swDummy.updateMatrix();
      cornerCurbInst.setMatrixAt(baseC + ci, swDummy.matrix);
    });
  });
  sidewalkPadInst.instanceMatrix.needsUpdate = true;
  sidewalkPadInst.computeBoundingSphere();
  sidewalkPadInst.receiveShadow = true;
  curbInst.instanceMatrix.needsUpdate = true;
  curbInst.computeBoundingSphere();
  cornerCurbInst.instanceMatrix.needsUpdate = true;
  cornerCurbInst.computeBoundingSphere();
  group.add(sidewalkPadInst, curbInst, cornerCurbInst);

  // 2b. VERY HIGH 14.5m IMPASSABLE IRAQ NATIONAL BORDER WALLS (الحدود الوطنية المرتفعة)
  {
    const iraqBorderGroup = new THREE.Group();
    const borderConcreteMat = new THREE.MeshStandardMaterial({ color: 0xb7aa92, roughness: 0.88, metalness: 0.05 });
    const borderWireMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.85 });
    const beaconAmberMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const wh = IRAQ_BORDER_PERIMETER.wallHeight;
    for (const bw of IRAQ_BORDER_WALL_OBSTACLES) {
      const w = bw.maxX - bw.minX;
      const d = bw.maxZ - bw.minZ;
      const cx = (bw.minX + bw.maxX) * 0.5;
      const cz = (bw.minZ + bw.maxZ) * 0.5;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, wh, d), borderConcreteMat);
      wall.position.set(cx, wh * 0.5, cz);
      wall.receiveShadow = true;
      iraqBorderGroup.add(wall);

      // Sloped reinforced Jersey barrier footing anchoring wall base cleanly into desert terrain
      const footing = new THREE.Mesh(new THREE.BoxGeometry(w + 1.5, 2.2, d + 1.5), concreteMat);
      footing.position.set(cx, 1.0, cz);
      footing.receiveShadow = true;
      iraqBorderGroup.add(footing);

      const crown = new THREE.Mesh(new THREE.BoxGeometry(w + 0.55, 0.85, d + 0.55), borderWireMat);
      crown.position.set(cx, wh + 0.42, cz);
      iraqBorderGroup.add(crown);

      const alongX = w >= d;
      const span = Math.max(w, d);
      for (let off = -span * 0.5 + 24; off < span * 0.5; off += 48) {
        const rib = new THREE.Mesh(
          new THREE.CylinderGeometry(1.5, 1.85, wh * 0.98, 8),
          concreteMat,
        );
        rib.position.set(alongX ? cx + off : cx, wh * 0.49, alongX ? cz : cz + off);
        iraqBorderGroup.add(rib);
      }
    }
    // Iraq Border Gatehouses & Octagonal Watchtowers at Diplomatic & Airport Highway Crossings
    for (const [gx, gz, rotY] of [
      [0, -455, 0], // North Iran/Syria Diplomatic Crossing
      [-425, -240, Math.PI / 2], // West Egypt/Africa Diplomatic Crossing
      [-425, 28, Math.PI / 2], // West Iraq International Airport Crossing
      [113, 970, 0], // South Gulf Highway Crossing
    ]) {
      const gateFrame = new THREE.Group();
      gateFrame.position.set(gx, 0, gz);
      gateFrame.rotation.y = rotY;
      // Arched highway steel gantry + signal bar + sloped checkpoint canopy
      const beamMain = new THREE.Mesh(new THREE.BoxGeometry(40, 2.2, 4.4), borderWireMat);
      beamMain.position.set(0, wh + 0.4, 0);
      gateFrame.add(beamMain);
      const archCrown = new THREE.Mesh(
        new THREE.CylinderGeometry(17.5, 17.5, 3.6, 16, 1, true, 0, Math.PI),
        borderWireMat,
      );
      archCrown.rotation.z = Math.PI / 2;
      archCrown.rotation.y = Math.PI / 2;
      archCrown.position.set(0, wh * 0.65, 0);
      gateFrame.add(archCrown);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(30, 0.55, 11), darkSteelMat);
      canopy.position.set(0, 7.6, 0);
      gateFrame.add(canopy);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(36, 0.42, 4.6), beaconAmberMat);
      stripe.position.set(0, wh + 1.5, 0);
      gateFrame.add(stripe);
      for (const side of [-19, 19]) {
        const towerBase = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.8, wh + 4.5, 8), borderConcreteMat);
        towerBase.position.set(side, (wh + 4.5) * 0.5, 0);
        gateFrame.add(towerBase);
        const cabin = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 3.4, 3.3, 8), borderWireMat);
        cabin.position.set(side, wh + 6.0, 0);
        gateFrame.add(cabin);
        const dome = new THREE.Mesh(new THREE.ConeGeometry(4.3, 2.2, 8), darkSteelMat);
        dome.position.set(side, wh + 8.7, 0);
        gateFrame.add(dome);
      }
      iraqBorderGroup.add(gateFrame);
    }
    mergeStaticMeshesByMaterial(iraqBorderGroup);
    group.add(iraqBorderGroup);
  }

  const dashMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const dashPositions: Array<[number, number, boolean]> = [];
  for (const ax of [-370, -280, -190, -128, -56, 0, 56, 118]) {
    for (let z = 345; z >= -365; z -= 14) {
      if (ax === 0 && z >= 8 && z <= 32) continue; // skip Our Embassy pad
      dashPositions.push([ax, z, true]);
    }
  }
  for (const rz of [-340, -260, -184, -124, -72, -24, 6, 86, 170, 260, 350]) {
    for (let x = -395; x <= 112; x += 14) {
      if (Math.abs(x) < 8 || Math.abs(x - 56) < 7 || Math.abs(x + 56) < 7) continue;
      if (rz === 6 && x >= -16 && x <= 16) continue;
      dashPositions.push([x, rz, false]);
    }
  }
  // West Airport Gate -> Airport Motorcade Centerlines
  for (let x = -522; x <= -422; x += 14) {
    dashPositions.push([x, 28, false]);
  }
  const roadDashInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.35, 4.4), dashMat, dashPositions.length);
  const dashDummy = new THREE.Object3D();
  dashPositions.forEach(([dx, dz, vertical], idx) => {
    dashDummy.position.set(dx, 0.048, dz);
    dashDummy.rotation.set(-Math.PI / 2, 0, vertical ? 0 : Math.PI / 2);
    dashDummy.scale.set(1, 1, 1);
    dashDummy.updateMatrix();
    roadDashInst.setMatrixAt(idx, dashDummy.matrix);
  });
  roadDashInst.instanceMatrix.needsUpdate = true;
  roadDashInst.computeBoundingSphere();
  group.add(roadDashInst);

  // Crisp White Pedestrian Crosswalk Zebra Stripes across All Urban Intersections (N-S & E-W)
  const crosswalkMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const cwEntries: Array<[number, number, boolean]> = [];
  for (const ax of [-128, -56, 0, 56]) {
    for (const iz of [-184, -124, -72, -24, 86, 170, 260]) {
      for (let sx = -4.5; sx <= 4.5; sx += 1.28) {
        cwEntries.push([ax + sx, iz + 6.4, false]);
        cwEntries.push([ax + sx, iz - 6.4, false]);
      }
      for (let sz = -4.0; sz <= 4.0; sz += 1.32) {
        cwEntries.push([ax + 7.4, iz + sz, true]);
        cwEntries.push([ax - 7.4, iz + sz, true]);
      }
    }
  }
  const crosswalkInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.62, 2.75), crosswalkMat, cwEntries.length);
  cwEntries.forEach(([cx, cz, horiz], idx) => {
    dashDummy.position.set(cx, 0.088, cz);
    dashDummy.rotation.set(-Math.PI / 2, 0, horiz ? Math.PI / 2 : 0);
    dashDummy.scale.set(1, 1, 1);
    dashDummy.updateMatrix();
    crosswalkInst.setMatrixAt(idx, dashDummy.matrix);
  });
  crosswalkInst.instanceMatrix.needsUpdate = true;
  crosswalkInst.computeBoundingSphere();
  group.add(crosswalkInst);

  // 3. Realistic Architectural Skyscrapers (Recessed Curtain-Wall Glass + Concrete Corner Piers + Cornice Setbacks + Rooftops)
  const citySpots = CITY_BUILDING_SPECS;

  const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
  const cityFacadeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.cityFacadeTex,
    normalMap: textures.cityFacadeNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    emissive: 0xffd28a,
    emissiveMap: textures.cityWindowEmissiveTex,
    emissiveIntensity: 0.0,
    roughness: 0.28,
    metalness: 0.45,
    envMapIntensity: 1.35,
  });
  const towerConcreteMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    bumpMap: textures.armorBump,
    bumpScale: 0.14,
    roughness: 0.78,
    metalness: 0.08,
  });
  const bldgInst = new THREE.InstancedMesh(bldgGeo, cityFacadeMat, citySpots.length);
  const crownTowerInst = new THREE.InstancedMesh(bldgGeo, cityFacadeMat, citySpots.length);
  const pierInst = new THREE.InstancedMesh(bldgGeo, towerConcreteMat, citySpots.length * 2);
  const beltInst = new THREE.InstancedMesh(bldgGeo, towerConcreteMat, citySpots.length * 2);
  const roofInst = new THREE.InstancedMesh(bldgGeo, darkSteelMat, citySpots.length * 2);
  const plinthInst = new THREE.InstancedMesh(bldgGeo, towerConcreteMat, citySpots.length);
  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();

  citySpots.forEach((b, idx) => {
    const mainH = b.h * 0.72;
    const crownH = b.h * 0.28;
    // Ground limestone/concrete podium
    dummy.position.set(b.x, 1.8, b.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(b.w + 1.6, 3.6, b.d + 1.6);
    dummy.updateMatrix();
    plinthInst.setMatrixAt(idx, dummy.matrix);
    plinthInst.setColorAt(idx, colorTmp.setHex(b.tone));

    // Recessed glass curtain-wall shaft
    dummy.position.set(b.x, mainH * 0.5, b.z);
    dummy.scale.set(b.w * 0.94, mainH, b.d * 0.94);
    dummy.updateMatrix();
    bldgInst.setMatrixAt(idx, dummy.matrix);
    bldgInst.setColorAt(idx, colorTmp.setHex(b.tone));

    // Crossed exterior concrete structural corner piers (gives real 3D mullions & recessed facade depth)
    dummy.position.set(b.x, mainH * 0.5, b.z);
    dummy.scale.set(b.w + 0.35, mainH, b.d * 0.68);
    dummy.updateMatrix();
    pierInst.setMatrixAt(idx * 2, dummy.matrix);
    pierInst.setColorAt(idx * 2, colorTmp.setHex(b.tone));

    dummy.position.set(b.x, mainH * 0.5, b.z);
    dummy.scale.set(b.w * 0.68, mainH, b.d + 0.35);
    dummy.updateMatrix();
    pierInst.setMatrixAt(idx * 2 + 1, dummy.matrix);
    pierInst.setColorAt(idx * 2 + 1, colorTmp.setHex(b.tone));

    // Mid-tower & roofline architectural cornice ledges
    dummy.position.set(b.x, mainH * 0.54, b.z);
    dummy.scale.set(b.w + 0.7, 0.75, b.d + 0.7);
    dummy.updateMatrix();
    beltInst.setMatrixAt(idx * 2, dummy.matrix);
    beltInst.setColorAt(idx * 2, colorTmp.setHex(b.tone));

    dummy.position.set(b.x, mainH + 0.25, b.z);
    dummy.scale.set(b.w + 0.85, 0.95, b.d + 0.85);
    dummy.updateMatrix();
    beltInst.setMatrixAt(idx * 2 + 1, dummy.matrix);
    beltInst.setColorAt(idx * 2 + 1, colorTmp.setHex(b.tone));

    // Upper architectural setback tier
    dummy.position.set(b.x, mainH + crownH * 0.5, b.z);
    dummy.scale.set(b.w * 0.72, crownH, b.d * 0.72);
    dummy.updateMatrix();
    crownTowerInst.setMatrixAt(idx, dummy.matrix);
    crownTowerInst.setColorAt(idx, colorTmp.setHex(b.tone));

    // Rooftop Mechanical Penthouse + Communications Spire
    dummy.position.set(b.x - 1.1, b.h + 1.0, b.z + 0.7);
    dummy.scale.set(b.w * 0.34, 2.0, b.d * 0.34);
    dummy.updateMatrix();
    roofInst.setMatrixAt(idx * 2, dummy.matrix);

    dummy.position.set(b.x + 1.4, b.h + 2.6, b.z - 0.8);
    dummy.scale.set(0.28, 5.2, 0.28);
    dummy.updateMatrix();
    roofInst.setMatrixAt(idx * 2 + 1, dummy.matrix);
  });
  plinthInst.instanceMatrix.needsUpdate = true;
  if (plinthInst.instanceColor) plinthInst.instanceColor.needsUpdate = true;
  bldgInst.instanceMatrix.needsUpdate = true;
  if (bldgInst.instanceColor) bldgInst.instanceColor.needsUpdate = true;
  pierInst.instanceMatrix.needsUpdate = true;
  if (pierInst.instanceColor) pierInst.instanceColor.needsUpdate = true;
  beltInst.instanceMatrix.needsUpdate = true;
  if (beltInst.instanceColor) beltInst.instanceColor.needsUpdate = true;
  crownTowerInst.instanceMatrix.needsUpdate = true;
  if (crownTowerInst.instanceColor) crownTowerInst.instanceColor.needsUpdate = true;
  roofInst.instanceMatrix.needsUpdate = true;
  plinthInst.computeBoundingSphere();
  bldgInst.computeBoundingSphere();
  pierInst.computeBoundingSphere();
  beltInst.computeBoundingSphere();
  crownTowerInst.computeBoundingSphere();
  roofInst.computeBoundingSphere();
  group.add(plinthInst, bldgInst, pierInst, beltInst, crownTowerInst, roofInst);
  const citySketchfabLayers: THREE.InstancedMesh[] = [];

  // 3b. Batched Realistic Residential Villas & Townhouses (4 Distinct Architectural Styles, Real Framed Doors, Multi-Facade Windows, Balconies & Rooftop Details)
  const houseMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    bumpMap: textures.armorBump,
    bumpScale: 0.16,
    roughness: 0.84,
    metalness: 0.04,
  });
  const houseRoofMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.06,
  });
  const houseWinCanvas = document.createElement('canvas');
  houseWinCanvas.width = 128;
  houseWinCanvas.height = 128;
  const hwCtx = houseWinCanvas.getContext('2d');
  if (hwCtx) {
    hwCtx.fillStyle = '#e5e0d5';
    hwCtx.fillRect(0, 0, 128, 128);
    hwCtx.fillStyle = '#8c867b';
    hwCtx.fillRect(6, 6, 116, 116);
    const glassGrad = hwCtx.createLinearGradient(12, 12, 116, 116);
    glassGrad.addColorStop(0, '#7dd3fc');
    glassGrad.addColorStop(0.45, '#38bdf8');
    glassGrad.addColorStop(0.55, '#1e40af');
    glassGrad.addColorStop(1, '#1e293b');
    hwCtx.fillStyle = glassGrad;
    hwCtx.fillRect(11, 11, 106, 106);
    // Warm sunlit sky reflection streak + crisp window mullions
    hwCtx.fillStyle = 'rgba(255,255,255,0.28)';
    hwCtx.beginPath();
    hwCtx.moveTo(16, 16);
    hwCtx.lineTo(74, 16);
    hwCtx.lineTo(28, 110);
    hwCtx.lineTo(16, 110);
    hwCtx.closePath();
    hwCtx.fill();
    hwCtx.fillStyle = '#f1ece1';
    hwCtx.fillRect(60, 10, 8, 108);
    hwCtx.fillRect(10, 58, 108, 7);
    hwCtx.fillStyle = '#d6d3d1';
    hwCtx.fillRect(0, 116, 128, 12);
  }
  const houseWinTex = new THREE.CanvasTexture(houseWinCanvas);
  houseWinTex.colorSpace = THREE.SRGBColorSpace;
  const houseWindowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: houseWinTex,
    roughness: 0.16,
    metalness: 0.55,
  });
  const houseDoorMat = new THREE.MeshStandardMaterial({
    color: 0x3f2416,
    roughness: 0.56,
    metalness: 0.16,
  });
  const houseTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf1ece1,
    roughness: 0.72,
    metalness: 0.06,
  });
  const houseLotMat = new THREE.MeshStandardMaterial({
    color: 0x5c646d,
    roughness: 0.88,
    metalness: 0.08,
  });
  const houseCount = RESIDENTIAL_HOUSE_SPECS.length;
  const houseLotPadInst = new THREE.InstancedMesh(bldgGeo, houseLotMat, houseCount);
  const houseWallInst = new THREE.InstancedMesh(bldgGeo, houseMat, houseCount);
  const houseUpperInst = new THREE.InstancedMesh(bldgGeo, houseMat, houseCount);
  const houseRoofInst = new THREE.InstancedMesh(bldgGeo, houseRoofMat, houseCount);
  const housePorchInst = new THREE.InstancedMesh(bldgGeo, houseRoofMat, houseCount);
  const houseDoorInst = new THREE.InstancedMesh(bldgGeo, houseDoorMat, houseCount);
  const houseDoorFrameInst = new THREE.InstancedMesh(bldgGeo, houseTrimMat, houseCount);
  const houseBalconyInst = new THREE.InstancedMesh(bldgGeo, houseTrimMat, houseCount);
  const houseAcInst = new THREE.InstancedMesh(bldgGeo, houseTrimMat, houseCount);
  const houseWinInst = new THREE.InstancedMesh(bldgGeo, houseWindowMat, houseCount * 8);

  const localPivot = new THREE.Object3D();
  const localChild = new THREE.Object3D();
  localPivot.add(localChild);
  const setHousePart = (
    inst: THREE.InstancedMesh,
    index: number,
    hx: number,
    hz: number,
    yaw: number,
    lx: number,
    ly: number,
    lz: number,
    sx: number,
    sy: number,
    sz: number,
    colorHex?: number,
  ) => {
    localPivot.position.set(hx, 0, hz);
    localPivot.rotation.set(0, yaw, 0);
    localChild.position.set(lx, ly, lz);
    localChild.rotation.set(0, 0, 0);
    localChild.scale.set(sx, sy, sz);
    localPivot.updateMatrixWorld(true);
    inst.setMatrixAt(index, localChild.matrixWorld);
    if (colorHex !== undefined) {
      inst.setColorAt(index, colorTmp.setHex(colorHex));
    }
  };

  RESIDENTIAL_HOUSE_SPECS.forEach((h, idx) => {
    const yaw = h.yawQuarter * Math.PI * 0.5;
    const style = h.style;
    const baseY = 0.13; // sits neatly atop city sidewalk pads

    // Paved residential courtyard & sidewalk lot pad (crisp contrast in overhead recon view)
    setHousePart(
      houseLotPadInst,
      idx,
      h.x,
      h.z,
      yaw,
      0,
      0.06,
      0,
      h.w + 4.8,
      0.14,
      h.d + 4.8,
      idx % 2 === 0 ? 0x626b75 : 0x565f69,
    );

    // Main villa ground/multi-story body
    setHousePart(houseWallInst, idx, h.x, h.z, yaw, 0, baseY + h.h * 0.5, 0, h.w, h.h, h.d, h.tone);

    // Distinct upper architectural volume per style
    const upperH = style === 1 ? 2.4 : style === 3 ? 2.1 : 1.65;
    const upperW = style === 2 ? h.w * 0.68 : style === 3 ? h.w * 0.58 : h.w * 0.48;
    const upperD = style === 2 ? h.d * 0.62 : style === 3 ? h.d * 0.56 : h.d * 0.46;
    const upperX = style === 0 ? -h.w * 0.16 : style === 3 ? h.w * 0.14 : 0;
    const upperZ = style === 1 ? 0 : -h.d * 0.15;
    setHousePart(
      houseUpperInst,
      idx,
      h.x,
      h.z,
      yaw,
      upperX,
      baseY + h.h + upperH * 0.5,
      upperZ,
      upperW,
      upperH,
      upperD,
      h.tone,
    );

    // Terraced roof parapet ledge
    setHousePart(
      houseRoofInst,
      idx,
      h.x,
      h.z,
      yaw,
      0,
      baseY + h.h + 0.24,
      0,
      h.w + 0.55,
      0.46,
      h.d + 0.55,
      h.roofTone,
    );

    // Front entrance portico canopy
    const porchW = style === 2 ? h.w * 0.52 : h.w * 0.36;
    setHousePart(
      housePorchInst,
      idx,
      h.x,
      h.z,
      yaw,
      0,
      baseY + 2.55,
      h.d * 0.5 + 0.62,
      porchW,
      0.28,
      1.35,
      h.roofTone,
    );

    // Real Framed Entrance Door on Front Facade
    setHousePart(
      houseDoorFrameInst,
      idx,
      h.x,
      h.z,
      yaw,
      0,
      baseY + 1.22,
      h.d * 0.5 + 0.05,
      1.78,
      2.44,
      0.18,
      0xffffff,
    );
    setHousePart(
      houseDoorInst,
      idx,
      h.x,
      h.z,
      yaw,
      0,
      baseY + 1.18,
      h.d * 0.5 + 0.08,
      1.42,
      2.28,
      0.16,
      0xffffff,
    );

    // Balcony / Architectural Cornice Slab (prominent on style 1 & 3, subtle sill on others)
    const balcY = style === 1 ? baseY + h.h * 0.55 : baseY + h.h - 0.12;
    const balcW = style === 1 || style === 3 ? h.w * 0.55 : h.w * 0.3;
    const balcD = style === 1 || style === 3 ? 1.15 : 0.45;
    setHousePart(
      houseBalconyInst,
      idx,
      h.x,
      h.z,
      yaw,
      0,
      balcY,
      h.d * 0.5 + balcD * 0.45,
      balcW,
      0.24,
      balcD,
      0xffffff,
    );

    // Rooftop HVAC / Solar Water Tank unit
    setHousePart(
      houseAcInst,
      idx,
      h.x,
      h.z,
      yaw,
      h.w * 0.22,
      baseY + h.h + 0.72,
      h.d * 0.18,
      1.05,
      0.74,
      0.88,
      0xffffff,
    );

    // 8 Multi-Facade Recessed Dark Windows (2 front flanking door, 2 back, 2 left, 2 right)
    const winBase = idx * 8;
    const winY = style === 1 ? baseY + h.h * 0.72 : baseY + h.h * 0.56;
    const wxOff = h.w * 0.3;
    const wzFace = h.d * 0.5 + 0.06;
    const wxFace = h.w * 0.5 + 0.06;
    const wzOff = h.d * 0.26;
    // Front Left & Front Right (flanking door)
    setHousePart(houseWinInst, winBase + 0, h.x, h.z, yaw, -wxOff, winY, wzFace, 1.35, 1.32, 0.14, 0xffffff);
    setHousePart(houseWinInst, winBase + 1, h.x, h.z, yaw, wxOff, winY, wzFace, 1.35, 1.32, 0.14, 0xffffff);
    // Back Left & Back Right
    setHousePart(houseWinInst, winBase + 2, h.x, h.z, yaw, -wxOff, winY, -wzFace, 1.35, 1.32, 0.14, 0xffffff);
    setHousePart(houseWinInst, winBase + 3, h.x, h.z, yaw, wxOff, winY, -wzFace, 1.35, 1.32, 0.14, 0xffffff);
    // Left Side Windows
    setHousePart(houseWinInst, winBase + 4, h.x, h.z, yaw, -wxFace, winY, -wzOff, 0.14, 1.32, 1.25, 0xffffff);
    setHousePart(houseWinInst, winBase + 5, h.x, h.z, yaw, -wxFace, winY, wzOff, 0.14, 1.32, 1.25, 0xffffff);
    // Right Side Windows
    setHousePart(houseWinInst, winBase + 6, h.x, h.z, yaw, wxFace, winY, -wzOff, 0.14, 1.32, 1.25, 0xffffff);
    setHousePart(houseWinInst, winBase + 7, h.x, h.z, yaw, wxFace, winY, wzOff, 0.14, 1.32, 1.25, 0xffffff);
  });
  for (const inst of [
    houseLotPadInst,
    houseWallInst,
    houseUpperInst,
    houseRoofInst,
    housePorchInst,
    houseDoorInst,
    houseDoorFrameInst,
    houseBalconyInst,
    houseAcInst,
    houseWinInst,
  ]) {
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
  }
  houseLotPadInst.castShadow = false;
  houseLotPadInst.receiveShadow = true;
  houseWallInst.castShadow = false;
  houseWallInst.receiveShadow = true;
  group.add(
    houseLotPadInst,
    houseWallInst,
    houseUpperInst,
    houseRoofInst,
    housePorchInst,
    houseDoorInst,
    houseDoorFrameInst,
    houseBalconyInst,
    houseAcInst,
    houseWinInst,
  );

  // 3c. Batched Grand Mosques (Prayer Hall, Turquoise/Gold Dome, Minaret & Crescent Spire)
  const mosqueWallMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd1, roughness: 0.64, metalness: 0.08 });
  const mosqueDomeMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.28, metalness: 0.42 });
  const mosqueGoldMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.24, metalness: 0.85 });
  const mHallInst = new THREE.InstancedMesh(bldgGeo, mosqueWallMat, MOSQUE_SPECS.length);
  const mDomeInst = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    mosqueDomeMat,
    MOSQUE_SPECS.length,
  );
  const mMinaretInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.1, 1.45, 22, 10), mosqueWallMat, MOSQUE_SPECS.length);
  const mSpireInst = new THREE.InstancedMesh(new THREE.ConeGeometry(1.25, 4.2, 10), mosqueGoldMat, MOSQUE_SPECS.length);
  const mosqueMatrices: THREE.Matrix4[] = [];
  const mTarget = SKETCHFAB_MODELS.mosque_building.targetSize;
  const whiteTint = new THREE.Color(0xffffff);
  MOSQUE_SPECS.forEach((m, idx) => {
    dummy.position.set(m.x, 4.2, m.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(m.w, 8.4, m.d);
    dummy.updateMatrix();
    mHallInst.setMatrixAt(idx, dummy.matrix);
    mHallInst.setColorAt(idx, whiteTint);

    dummy.position.set(m.x, 0, m.z);
    dummy.scale.set(m.w / mTarget[0], 1, m.d / mTarget[2]);
    dummy.updateMatrix();
    mosqueMatrices.push(dummy.matrix.clone());

    dummy.position.set(m.x, 8.3, m.z);
    dummy.scale.set(5.2, 4.8, 5.2);
    dummy.updateMatrix();
    mDomeInst.setMatrixAt(idx, dummy.matrix);
    mDomeInst.setColorAt(idx, whiteTint);

    const mx = m.x + m.w * 0.42;
    const mz = m.z - m.d * 0.42;
    dummy.position.set(mx, 11, mz);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    mMinaretInst.setMatrixAt(idx, dummy.matrix);
    mMinaretInst.setColorAt(idx, whiteTint);

    dummy.position.set(mx, 23.8, mz);
    dummy.updateMatrix();
    mSpireInst.setMatrixAt(idx, dummy.matrix);
    mSpireInst.setColorAt(idx, whiteTint);
  });
  mHallInst.instanceMatrix.needsUpdate = true;
  mDomeInst.instanceMatrix.needsUpdate = true;
  mMinaretInst.instanceMatrix.needsUpdate = true;
  mSpireInst.instanceMatrix.needsUpdate = true;
  if (mHallInst.instanceColor) mHallInst.instanceColor.needsUpdate = true;
  if (mDomeInst.instanceColor) mDomeInst.instanceColor.needsUpdate = true;
  if (mMinaretInst.instanceColor) mMinaretInst.instanceColor.needsUpdate = true;
  if (mSpireInst.instanceColor) mSpireInst.instanceColor.needsUpdate = true;
  mHallInst.computeBoundingSphere();
  mDomeInst.computeBoundingSphere();
  mMinaretInst.computeBoundingSphere();
  mSpireInst.computeBoundingSphere();
  group.add(mHallInst, mDomeInst, mMinaretInst, mSpireInst);
  const mosqueSketchfabLayers: THREE.InstancedMesh[] = [];
  if (sketchfabRegistry) {
    void upgradeInstancedWithSketchfab(
      sketchfabRegistry,
      'mosque_building',
      group,
      mosqueMatrices,
      [mHallInst, mDomeInst, mMinaretInst, mSpireInst],
      2,
    ).then((layers) => {
      mosqueSketchfabLayers.push(...layers);
    });
  }

  // Avenue Streetlight Poles & Warm Lamps along full North-South & South avenues
  const lampZs: number[] = [];
  for (let lz = 260; lz >= -260; lz -= 22) {
    if (lz >= 6 && lz <= 34) continue;
    lampZs.push(lz);
  }
  const lampCount = lampZs.length * 2;
  const lampPostInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.14, 6.8, 8), darkSteelMat, lampCount);
  const lampArmInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.055, 0.065, 1.3, 6), darkSteelMat, lampCount);
  const lampHeadInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.36, 0.18, 8), cityNightMat, lampCount);
  let lIdx = 0;
  for (const lz of lampZs) {
    for (const lx of [-7.6, 7.6]) {
      if (lIdx >= lampCount) break;
      dummy.position.set(lx, 3.4, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lampPostInst.setMatrixAt(lIdx, dummy.matrix);

      dummy.position.set(lx + (lx < 0 ? 0.55 : -0.55), 6.65, lz);
      dummy.rotation.set(0, 0, lx < 0 ? -Math.PI * 0.42 : Math.PI * 0.42);
      dummy.updateMatrix();
      lampArmInst.setMatrixAt(lIdx, dummy.matrix);

      dummy.position.set(lx + (lx < 0 ? 1.1 : -1.1), 6.72, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      lampHeadInst.setMatrixAt(lIdx, dummy.matrix);
      lIdx++;
    }
  }
  lampPostInst.instanceMatrix.needsUpdate = true;
  lampArmInst.instanceMatrix.needsUpdate = true;
  lampHeadInst.instanceMatrix.needsUpdate = true;
  group.add(lampPostInst, lampArmInst, lampHeadInst);

  // Night Searchlight Cones along Base & Coastal Plaza (toggled visible at night!)
  const nightLightBeams: THREE.Mesh[] = [];
  const beamGeo = new THREE.ConeGeometry(4.8, 65, 12, 1, true);
  beamGeo.translate(0, 32.5, 0);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.065,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (const [bx, bz] of [
    [-22, -16],
    [22, -16],
    [0, -96],
  ]) {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(bx, 0.2, bz);
    beam.rotation.z = bx < 0 ? -0.25 : bx > 0 ? 0.25 : 0;
    beam.rotation.x = -0.18;
    beam.visible = false;
    group.add(beam);
    nightLightBeams.push(beam);
  }

  // Realistic Leafy Urban Trees along Sidewalk Curbs (GPU Instanced Bark + Multi-Tier Foliage)
  const treeCoords: Array<[number, number]> = [];
  for (let i = 0; i < 24; i++) {
    const tz = -18 - i * 9.5;
    if (Math.abs(tz - 6) < 9 || Math.abs(tz + 24) < 8 || Math.abs(tz + 72) < 8 || Math.abs(tz + 124) < 8) continue;
    treeCoords.push([-9.4, tz], [9.4, tz]);
  }
  for (const ax of [-56, 56]) {
    for (let i = 0; i < 10; i++) {
      const tz = -160 + i * 32;
      if (Math.abs(tz - 6) < 10) continue;
      treeCoords.push([ax - 7.8, tz], [ax + 7.8, tz]);
    }
  }
  const treeCount = treeCoords.length;
  const trunkInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.14, 0.28, 3.4, 7),
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.barkTex, roughness: 0.94 }),
    treeCount,
  );
  const tierGeo = new THREE.ConeGeometry(1.65, 2.55, 8);
  const tierMat = new THREE.MeshStandardMaterial({
    color: 0x457b32,
    map: textures.foliageTex,
    alphaTest: 0.18,
    roughness: 0.86,
    side: THREE.DoubleSide,
  });
  const crownInst = new THREE.InstancedMesh(tierGeo, tierMat, treeCount * 3);
  treeCoords.forEach(([tx, tz], tIdx) => {
    const sc = 0.92 + (tIdx % 3) * 0.15;
    dummy.position.set(tx, 1.85 * sc, tz);
    dummy.rotation.set(0, tIdx * 0.7, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(tIdx, dummy.matrix);

    for (let tier = 0; tier < 3; tier++) {
      const tierScale = (1.18 - tier * 0.24) * sc;
      dummy.position.set(tx, (3.1 + tier * 1.18) * sc, tz);
      dummy.rotation.set(0, tIdx * 0.9 + tier * 1.1, 0);
      dummy.scale.set(tierScale, (1.0 - tier * 0.08) * sc, tierScale);
      dummy.updateMatrix();
      crownInst.setMatrixAt(tIdx * 3 + tier, dummy.matrix);
    }
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  group.add(trunkInst, crownInst);

  // Continuous Sculpted Rocky Mountain Ridge along Far Northern Horizon (z = -2280)
  const ridgeGeo = new THREE.PlaneGeometry(3800, 220, 72, 18);
  const rPos = ridgeGeo.attributes.position;
  for (let i = 0; i < rPos.count; i++) {
    const rx = rPos.getX(i);
    const ry = rPos.getY(i);
    const env = Math.max(0, 1 - Math.abs(ry) / 110);
    const elev =
      env *
      (42 +
        Math.abs(Math.sin(rx * 0.014 + 0.5)) * 46 +
        Math.sin(rx * 0.036) * 16 +
        Math.cos(ry * 0.06) * 10);
    rPos.setZ(i, elev);
  }
  ridgeGeo.computeVertexNormals();
  const mountainRidge = new THREE.Mesh(ridgeGeo, mountainRockMat);
  mountainRidge.rotation.x = -Math.PI / 2;
  mountainRidge.position.set(-800, -0.5, -2280);
  group.add(mountainRidge);

  // 4. INTELLIGENCE WING (z: 11.5..26.0) + PRIVATE COMMANDER'S HQ (z: 26.0..37.5)
  const embassyGroup = new THREE.Group();
  const hqMarbleMat = new THREE.MeshStandardMaterial({ color: 0xdfd8cb, roughness: 0.45, metalness: 0.08 });
  const hqInteriorAccentMat = new THREE.MeshStandardMaterial({ color: 0x3f623d, roughness: 0.72, metalness: 0.08 });
  const hqStorefrontGlassMat = new THREE.MeshStandardMaterial({
    color: 0x67a9cf,
    roughness: 0.08,
    metalness: 0.35,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });
  const hqWoodCanvas = document.createElement('canvas');
  hqWoodCanvas.width = 256;
  hqWoodCanvas.height = 256;
  const hqWCtx = hqWoodCanvas.getContext('2d')!;
  hqWCtx.fillStyle = '#6f513b';
  hqWCtx.fillRect(0, 0, 256, 256);
  for (let py = 0; py < 256; py += 32) {
    hqWCtx.fillStyle = py % 64 === 0 ? '#785841' : '#654935';
    hqWCtx.fillRect(0, py + 1, 256, 30);
    hqWCtx.fillStyle = 'rgba(30,20,14,0.35)';
    hqWCtx.fillRect(0, py, 256, 2);
    hqWCtx.fillRect((py * 3) % 256, py, 2, 32);
  }
  const hqWoodFloorTex = new THREE.CanvasTexture(hqWoodCanvas);
  hqWoodFloorTex.colorSpace = THREE.SRGBColorSpace;
  hqWoodFloorTex.wrapS = THREE.RepeatWrapping;
  hqWoodFloorTex.wrapT = THREE.RepeatWrapping;
  hqWoodFloorTex.repeat.set(8, 12);
  const floorMat = new THREE.MeshStandardMaterial({ map: hqWoodFloorTex, roughness: 0.38, metalness: 0.14 });
  const hqCarpetMat = new THREE.MeshStandardMaterial({ color: 0x5f131b, roughness: 0.82, metalness: 0.04 });
  const walnutMat = new THREE.MeshStandardMaterial({ color: 0x422518, roughness: 0.42, metalness: 0.14 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x1a1513, roughness: 0.36, metalness: 0.18 });
  const goldTrimMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.84 });

  // Unified Floor spanning z = 11.5..51.5 (centerZ = 31.5, depth = 40.0)
  const embFloor = new THREE.Mesh(new THREE.BoxGeometry(27, 0.25, 40), floorMat);
  embFloor.position.set(0, 0.12, 31.5);
  embFloor.receiveShadow = true;
  embassyGroup.add(embFloor);

  // Executive Crimson Carpet inside Private Commander's HQ (z = 26.3..37.0)
  const hqCarpet = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.04, 10.6), hqCarpetMat);
  hqCarpet.position.set(0, 0.26, 31.7);
  hqCarpet.receiveShadow = true;
  embassyGroup.add(hqCarpet);

  // Exterior Roof & Cornice covering all 3 wings (z = 11.25..51.75)
  const embRoof = new THREE.Mesh(new THREE.BoxGeometry(28.5, 0.65, 41.5), hqMarbleMat);
  embRoof.position.set(0, 6.2, 31.5);
  embassyGroup.add(embRoof);

  // Side Perimeter Walls with Tall Mullioned Glass Storefront Bays in Front Foyer (z = 11.5..26.0)
  for (const sx of [-13.5, 13.5]) {
    const rearWall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 6.0, 25.5), hqMarbleMat);
    rearWall.position.set(sx, 3.0, 38.75);
    embassyGroup.add(rearWall);

    const sideKnee = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.05, 14.5), hqMarbleMat);
    sideKnee.position.set(sx, 0.52, 18.75);
    embassyGroup.add(sideKnee);
    const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.34, 14.5), hqInteriorAccentMat);
    sideStripe.position.set(sx, 1.15, 18.75);
    embassyGroup.add(sideStripe);
    const sideHeader = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.0, 14.5), hqMarbleMat);
    sideHeader.position.set(sx, 5.5, 18.75);
    embassyGroup.add(sideHeader);

    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.9, 14.2), hqStorefrontGlassMat);
    sideGlass.position.set(sx, 3.05, 18.75);
    embassyGroup.add(sideGlass);
    for (let mz = 12.2; mz <= 25.6; mz += 3.35) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.0, 0.2), darkSteelMat);
      mullion.position.set(sx, 3.05, mz);
      embassyGroup.add(mullion);
    }
  }

  // Partition Wall (z = 37.5) with Open Right Doorway (x = 8.5..12.5) into Advisors Council Wing
  const backWallLeft = new THREE.Mesh(new THREE.BoxGeometry(22.0, 6.0, 0.6), hqMarbleMat);
  backWallLeft.position.set(-2.5, 3.0, 37.5);
  embassyGroup.add(backWallLeft);
  const backWallRight = new THREE.Mesh(new THREE.BoxGeometry(1.0, 6.0, 0.6), hqMarbleMat);
  backWallRight.position.set(13.0, 3.0, 37.5);
  embassyGroup.add(backWallRight);
  const advisorsDoorLintel = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.5, 0.68), hqMarbleMat);
  advisorsDoorLintel.position.set(10.5, 5.25, 37.5);
  embassyGroup.add(advisorsDoorLintel);

  // South Perimeter Back Wall closing Advisors Council Wing at z = 51.5
  const southAdvisorsWall = new THREE.Mesh(new THREE.BoxGeometry(27, 6.0, 0.6), hqMarbleMat);
  southAdvisorsWall.position.set(0, 3.0, 51.5);
  embassyGroup.add(southAdvisorsWall);

  // Front North Storefront Facade (z = 11.5) with Tall Panoramic Glass Windows looking out to the street!
  for (const side of [-1, 1]) {
    const cx = side * 8.65;
    const knee = new THREE.Mesh(new THREE.BoxGeometry(9.7, 0.95, 0.6), hqMarbleMat);
    knee.position.set(cx, 0.475, 11.5);
    embassyGroup.add(knee);
    const greenBand = new THREE.Mesh(new THREE.BoxGeometry(9.7, 0.35, 0.64), hqInteriorAccentMat);
    greenBand.position.set(cx, 1.12, 11.5);
    embassyGroup.add(greenBand);
    const topBand = new THREE.Mesh(new THREE.BoxGeometry(9.7, 0.95, 0.6), hqMarbleMat);
    topBand.position.set(cx, 5.52, 11.5);
    embassyGroup.add(topBand);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(9.5, 4.1, 0.14), hqStorefrontGlassMat);
    pane.position.set(cx, 3.1, 11.5);
    embassyGroup.add(pane);
    for (const mx of [side * 4.1, side * 6.4, side * 8.65, side * 10.9, side * 13.1]) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.2, 0.32), darkSteelMat);
      mullion.position.set(mx, 3.1, 11.5);
      embassyGroup.add(mullion);
    }
  }

  // Interior Duty Reception Counter inside Right Foyer looking out through glass to Boulevard
  const dutyCounter = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.05, 1.1), hqMarbleMat);
  dutyCounter.position.set(8.6, 0.62, 18.2);
  embassyGroup.add(dutyCounter);
  const dutyBand = new THREE.Mesh(new THREE.BoxGeometry(5.26, 0.24, 1.14), hqInteriorAccentMat);
  dutyBand.position.set(8.6, 1.05, 18.2);
  embassyGroup.add(dutyBand);

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(7.8, 1.5, 0.8), hqMarbleMat);
  lintel.position.set(0, 5.25, 11.5);
  embassyGroup.add(lintel);

  // Marble Entrance Columns + Overhead Intel Plaque
  for (const cx of [-4.2, 4.2]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 5.8, 12), hqMarbleMat);
    col.position.set(cx, 2.9, 10.6);
    embassyGroup.add(col);
  }
  if (sketchfabRegistry) {
    void sketchfabRegistry.attachToGroup('iraq_palace_facade', embassyGroup, {
      yOffset: 6.5,
      zOffset: 24.5,
    });
    for (const gx of [-5.4, 5.4]) {
      void sketchfabRegistry.attachToGroup('palace_gate_guardian', embassyGroup, {
        xOffset: gx,
        yOffset: 0.2,
        zOffset: 8.4,
      });
    }
  }

  // Swinging Double Armored Front Doors (Hinged at x = ±3.8, z = 11.5)
  const buildArmoredDoorWing = (w: number, h: number, hingeSign: 1 | -1) => {
    const pivot = new THREE.Group();
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.18), darkSteelMat);
    slab.position.set(hingeSign * (w * 0.5), h * 0.5 + 0.15, 0);
    pivot.add(slab);
    const frameTrim = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, h * 0.86, 0.21), goldTrimMat);
    frameTrim.position.set(hingeSign * (w * 0.5), h * 0.5 + 0.15, 0);
    pivot.add(frameTrim);
    const glassSlot = new THREE.Mesh(new THREE.BoxGeometry(w * 0.46, 1.15, 0.24), glassMat);
    glassSlot.position.set(hingeSign * (w * 0.5), h * 0.66, 0);
    pivot.add(glassSlot);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 0.34), goldTrimMat);
    handle.position.set(hingeSign * (w * 0.86), 1.45, 0);
    pivot.add(handle);
    return pivot;
  };
  const frontDoorL = buildArmoredDoorWing(3.7, 4.25, 1);
  frontDoorL.position.set(-3.8, 0.04, 11.5);
  embassyGroup.add(frontDoorL);

  const frontDoorR = buildArmoredDoorWing(3.7, 4.25, -1);
  frontDoorR.position.set(3.8, 0.04, 11.5);
  embassyGroup.add(frontDoorR);

  // Inner Security Partition Wall (z = 26.0) with Central Doorway (x = -2.1..+2.1)
  const partLeftWall = new THREE.Mesh(new THREE.BoxGeometry(11.4, 6.0, 0.55), hqMarbleMat);
  partLeftWall.position.set(-7.8, 3.0, 26.0);
  embassyGroup.add(partLeftWall);

  const partRightWall = new THREE.Mesh(new THREE.BoxGeometry(11.4, 6.0, 0.55), hqMarbleMat);
  partRightWall.position.set(7.8, 3.0, 26.0);
  embassyGroup.add(partRightWall);

  const partLintel = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.55, 0.65), hqMarbleMat);
  partLintel.position.set(0, 5.25, 26.0);
  embassyGroup.add(partLintel);

  const innerHqDoor = buildArmoredDoorWing(4.05, 4.25, 1);
  innerHqDoor.position.set(-2.05, 0.04, 26.0);
  embassyGroup.add(innerHqDoor);

  // Zero-cost emissive ceiling light panels for Intel Room & Private HQ Office
  const intelCeilingGlow = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 0.12, 1.8),
    new THREE.MeshBasicMaterial({ color: 0xbae6fd }),
  );
  intelCeilingGlow.position.set(0, 5.92, 19.2);
  embassyGroup.add(intelCeilingGlow);

  const hqCeilingGlow = new THREE.Mesh(
    new THREE.BoxGeometry(6.0, 0.12, 1.8),
    new THREE.MeshBasicMaterial({ color: 0xfef3c7 }),
  );
  hqCeilingGlow.position.set(0, 5.92, 32.0);
  embassyGroup.add(hqCeilingGlow);

  const intelScreenTex = createIntelScreenTexture();
  const intelScreenMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: intelScreenTex,
    emissive: 0x1e6091,
    emissiveMap: intelScreenTex,
    emissiveIntensity: 0.95,
    roughness: 0.18,
  });

  // Live Interactive Map Texture shared between Central 3D Map Table & Right Intel Wall Display
  const { canvas: intelLiveMapCanvas, ctx: intelLiveMapCtx, tex: intelLiveMapTex } =
    createDynamicIntelMapTexture();
  const liveMapMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: intelLiveMapTex,
    emissive: 0x0ea5e9,
    emissiveMap: intelLiveMapTex,
    emissiveIntensity: 0.72,
    roughness: 0.18,
  });

  // Live Drone Reconnaissance Feed Texture & Screen Material (updated dynamically from airborne UAV WebGLRenderTarget)
  const droneStandbyTex = createDroneStandbyTexture();
  const droneFeedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: droneStandbyTex,
    emissive: 0xffffff,
    emissiveMap: droneStandbyTex,
    emissiveIntensity: 0.78,
    roughness: 0.18,
  });

  // Prominent Military Intelligence Crest (شعار الاستخبارات) on North-facing Partition Wall above Main Screen
  const intelCrestTex = createIntelCrestTexture();
  const intelCrestFrame = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.12, 24).rotateX(Math.PI / 2), goldTrimMat);
  intelCrestFrame.position.set(0, 4.98, 25.64);
  embassyGroup.add(intelCrestFrame);
  const intelCrestFace = new THREE.Mesh(
    new THREE.CircleGeometry(1.04, 24),
    new THREE.MeshStandardMaterial({ map: intelCrestTex, roughness: 0.3, metalness: 0.2 }),
  );
  intelCrestFace.position.set(0, 4.98, 25.56);
  intelCrestFace.rotation.y = Math.PI;
  embassyGroup.add(intelCrestFace);

  // Dual Main Partition Wall Displays + Multi-Row Banked Surveillance Monitor Array (Image 2)
  for (const [sx, mat] of [
    [-7.6, droneFeedMat],
    [7.6, liveMapMat],
  ] as Array<[number, THREE.MeshStandardMaterial]>) {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(8.52, 3.42, 0.16), darkSteelMat);
    bezel.position.set(sx, 3.05, 25.72);
    embassyGroup.add(bezel);
    const mainSideScr = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 3.1), mat);
    mainSideScr.position.set(sx, 3.05, 25.62);
    mainSideScr.rotation.y = Math.PI;
    embassyGroup.add(mainSideScr);
  }

  // Banked Multi-Tier Tactical Surveillance Wall along Partition (3 rows x 5 feeds, matching Image 2)
  const bankOffsets = [-2.55, -1.28, 0, 1.28, 2.55];
  for (let row = 0; row < 2; row++) {
    const rowY = 1.85 + row * 1.15;
    for (let col = 0; col < bankOffsets.length; col++) {
      const bx = bankOffsets[col];
      const mMat =
        (row + col) % 3 === 0 ? droneFeedMat : (row + col) % 2 === 0 ? liveMapMat : intelScreenMat;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.96, 0.12), darkSteelMat);
      frame.position.set(bx, rowY, 25.74);
      embassyGroup.add(frame);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.84), mMat);
      face.position.set(bx, rowY, 25.66);
      face.rotation.y = Math.PI;
      embassyGroup.add(face);
    }
  }

  // Intelligence Wing Architectural Ceiling Baffles & Tactical Cyan Perimeter Floor Trim
  const cyanLedMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const greenLedMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
  for (const tz of [14.2, 18.8, 23.4]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(25.6, 0.26, 0.42), darkSteelMat);
    beam.position.set(0, 5.76, tz);
    embassyGroup.add(beam);
    const lightStrip = new THREE.Mesh(new THREE.BoxGeometry(18.0, 0.06, 0.14), cyanLedMat);
    lightStrip.position.set(0, 5.62, tz);
    embassyGroup.add(lightStrip);
  }
  for (const fx of [-12.6, 12.6]) {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 13.4), cyanLedMat);
    trim.position.set(fx, 0.26, 18.9);
    embassyGroup.add(trim);
  }

  // Encrypted Server & Signal Intercept Racks along East & West Intel Wing Walls
  for (const side of [-1, 1]) {
    for (const rz of [14.0, 16.2, 21.4, 23.6]) {
      const rx = side * 12.45;
      const rack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.75, 1.35), darkSteelMat);
      rack.position.set(rx, 1.5, rz);
      embassyGroup.add(rack);
      const ledA = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.9, 0.12), cyanLedMat);
      ledA.position.set(rx - side * 0.49, 1.55, rz - 0.35);
      embassyGroup.add(ledA);
      const ledB = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.4, 0.12), greenLedMat);
      ledB.position.set(rx - side * 0.49, 1.45, rz + 0.35);
      embassyGroup.add(ledB);
    }
  }

  // Side Wall Intel Screens (x = ±13.12)
  for (const [sx, ry] of [
    [-13.12, Math.PI / 2],
    [13.12, -Math.PI / 2],
  ] as Array<[number, number]>) {
    const wingScr = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.6), intelScreenMat);
    wingScr.position.set(sx, 3.1, 18.8);
    wingScr.rotation.y = ry;
    embassyGroup.add(wingScr);
  }

  // Central 3D Interactive Tactical Map Table at OUR_HQ_COMPLEX.mapTablePos (0, 0.04, 19.6)
  const mapTableGroup = new THREE.Group();
  mapTableGroup.position.set(...OUR_HQ_COMPLEX.mapTablePos);
  const mtPedestal = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.88, 1.8), darkSteelMat);
  mtPedestal.position.y = 0.44;
  mapTableGroup.add(mtPedestal);
  const mtRim = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.14, 2.45), goldTrimMat);
  mtRim.position.y = 0.94;
  mapTableGroup.add(mtRim);
  const mtTopScreen = new THREE.Mesh(new THREE.PlaneGeometry(3.05, 2.18), liveMapMat);
  mtTopScreen.rotation.x = -Math.PI / 2;
  mtTopScreen.position.y = 1.03;
  mapTableGroup.add(mtTopScreen);
  // Subtle miniature 3D holographic relief pins on table corner
  for (const [mx, mz, mh] of [
    [-0.95, -0.5, 0.24],
    [0.85, -0.45, 0.22],
    [0, -0.68, 0.3],
  ]) {
    const pin = new THREE.Mesh(new THREE.BoxGeometry(0.14, mh, 0.14), hqMarbleMat);
    pin.position.set(mx, 1.03 + mh * 0.5, mz);
    mapTableGroup.add(pin);
  }
  embassyGroup.add(mapTableGroup);

  // Computer Consoles (حاسبات), UAV Drone Control Desks & Animated Headset Intelligence Operators (Image 2)
  const intelOperators: IntelOperatorRig[] = [];
  const opUniformMat = new THREE.MeshStandardMaterial({ color: 0x5c6449, roughness: 0.76 });
  const opSkinMat = new THREE.MeshStandardMaterial({ color: 0xd9a78b, roughness: 0.8 });
  const headsetMat = new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.48, metalness: 0.4 });

  for (const [ox, oz] of [
    [-9.2, 21.8],
    [-5.6, 22.6],
    [5.6, 22.6],
    [9.2, 21.8],
    [-9.2, 16.4],
    [9.2, 16.4],
    [-4.2, 14.4],
    [4.2, 14.4],
  ]) {
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.82, 1.1), darkSteelMat);
    desk.position.set(ox, 0.54, oz + 0.95);
    embassyGroup.add(desk);

    const pcMonitor = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.62, 0.08), intelScreenMat);
    pcMonitor.position.set(ox - 0.32, 1.3, oz + 1.15);
    embassyGroup.add(pcMonitor);

    const pcSubMonitor = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.52, 0.08), droneFeedMat);
    pcSubMonitor.position.set(ox + 0.62, 1.26, oz + 1.12);
    pcSubMonitor.rotation.y = -0.18;
    embassyGroup.add(pcSubMonitor);

    const keyboard = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.24), darkSteelMat);
    keyboard.position.set(ox - 0.1, 0.97, oz + 0.72);
    embassyGroup.add(keyboard);

    const pcTower = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.52, 0.48), darkSteelMat);
    pcTower.position.set(ox + 0.98, 1.22, oz + 0.95);
    embassyGroup.add(pcTower);

    const chair = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.95, 0.58), darkSteelMat);
    chair.position.set(ox, 0.55, oz - 0.1);
    embassyGroup.add(chair);

    const torso = new THREE.Group();
    torso.position.set(ox, 1.05, oz);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.28), opUniformMat);
    torso.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), opSkinMat);
    head.position.set(0, 0.42, 0.02);
    torso.add(head);

    // Tactical Comms Headset + Earcups + Boom Mic on Operator Head (Image 2)
    const hBand = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.022, 6, 12, Math.PI), headsetMat);
    hBand.position.set(0, 0.02, 0);
    head.add(hBand);
    for (const hsx of [-1, 1]) {
      const earCup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.062, 0.062, 0.052, 8).rotateZ(Math.PI / 2),
        headsetMat,
      );
      earCup.position.set(hsx * 0.165, 0, 0);
      head.add(earCup);
    }
    const micBoom = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.17), headsetMat);
    micBoom.position.set(-0.13, -0.05, 0.12);
    micBoom.rotation.y = 0.4;
    head.add(micBoom);

    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.14, 0.42), opUniformMat);
    leftArm.position.set(-0.24, 0.08, 0.24);
    torso.add(leftArm);

    const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.14, 0.42), opUniformMat);
    rightArm.position.set(0.24, 0.08, 0.24);
    torso.add(rightArm);

    embassyGroup.add(torso);
    intelOperators.push({
      torso,
      head,
      leftArm,
      rightArm,
      phase: Math.random() * Math.PI * 2,
    });
  }

  // Nuclear Strike Launch Pedestal beside the Central Map Table (x = -3.4, z = 22.8)
  const nukePedestal = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.12, 1.05), darkSteelMat);
  nukePedestal.position.set(-3.4, 0.68, 22.8);
  embassyGroup.add(nukePedestal);
  const nukeButtonMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.28, 0.18, 12),
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.95,
      roughness: 0.2,
    }),
  );
  nukeButtonMesh.position.set(-3.4, 1.32, 22.8);
  embassyGroup.add(nukeButtonMesh);

  // 4 Upgradeable Intelligence Base Hardware Modules inside Intelligence Wing (unlocked progressively)
  const makeIntelUpgradeModule = (
    px: number,
    pz: number,
    accentHex: number,
    variant: IntelUpgradeKey,
  ) => {
    const mod = new THREE.Group();
    mod.position.set(px, 0.24, pz);
    const accentGlowMat = new THREE.MeshBasicMaterial({ color: accentHex });
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.95, 1.1), darkSteelMat);
    base.position.y = 0.48;
    mod.add(base);
    if (variant === 'night_vision_net') {
      const opticHead = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.42, 10).rotateX(Math.PI * 0.5), accentGlowMat);
      opticHead.position.set(0, 1.24, -0.15);
      mod.add(opticHead);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.08), accentGlowMat);
      visor.position.set(0, 1.25, 0.25);
      mod.add(visor);
    } else if (variant === 'signal_decrypt') {
      for (const bx of [-0.42, 0, 0.42]) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.65, 0.72), darkSteelMat);
        blade.position.set(bx, 1.15, 0);
        mod.add(blade);
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.2, 0.05), accentGlowMat);
        led.position.set(bx, 1.18, -0.38);
        mod.add(led);
      }
    } else if (variant === 'border_radar_link') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 8, 20), accentGlowMat);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.y = 1.12;
      mod.add(ring);
      const dish = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.35, 12), goldTrimMat);
      dish.rotation.x = Math.PI;
      dish.position.y = 1.45;
      mod.add(dish);
    } else {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.45, 8), darkSteelMat);
      mast.position.y = 1.4;
      mod.add(mast);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.18, 0.25), darkSteelMat);
      bar.position.y = 2.15;
      mod.add(bar);
      for (const lx of [-0.48, 0, 0.48]) {
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.36, 8).rotateX(Math.PI * 0.5), accentGlowMat);
        lens.position.set(lx, 2.15, -0.18);
        mod.add(lens);
      }
    }
    mod.visible = false;
    embassyGroup.add(mod);
    return mod;
  };
  const intelUpgradeMeshes: Record<IntelUpgradeKey, THREE.Group> = {
    night_vision_net: makeIntelUpgradeModule(-10.8, 13.8, 0x22c55e, 'night_vision_net'),
    signal_decrypt: makeIntelUpgradeModule(10.8, 13.8, 0x38bdf8, 'signal_decrypt'),
    border_radar_link: makeIntelUpgradeModule(3.4, 22.8, 0xf59e0b, 'border_radar_link'),
    command_optics: makeIntelUpgradeModule(0, 15.8, 0x22d3ee, 'command_optics'),
  };

  // ---- PRIVATE COMMANDER'S HQ WING (z: 26.0..37.5) ----
  // Executive Walnut & Gold Desk at OUR_HQ_COMPLEX.deskPos (0, 0.04, 31.6)
  const deskGroup = new THREE.Group();
  deskGroup.position.set(...OUR_HQ_COMPLEX.deskPos);
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.18, 1.8), walnutMat);
  deskTop.position.y = 0.95;
  deskGroup.add(deskTop);
  const deskFrontPanel = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.88, 0.16), walnutMat);
  deskFrontPanel.position.set(0, 0.48, -0.78);
  deskGroup.add(deskFrontPanel);
  for (const px of [-1.85, 1.85]) {
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.88, 1.65), walnutMat);
    ped.position.set(px, 0.48, 0);
    deskGroup.add(ped);
  }
  const deskInlay = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.04, 0.12), goldTrimMat);
  deskInlay.position.set(0, 0.82, -0.86);
  deskGroup.add(deskInlay);
  // Dual Encrypted Hotline Comms Phones & Desk Monitor on Executive Desk
  for (const [hx, colHex] of [
    [-1.45, 0xb91c1c],
    [-0.85, 0x1e293b],
  ] as Array<[number, number]>) {
    const phoneBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.14, 0.26),
      new THREE.MeshStandardMaterial({ color: colHex, roughness: 0.32, metalness: 0.25 }),
    );
    phoneBody.position.set(hx, 1.1, 0.18);
    deskGroup.add(phoneBody);
  }
  const hqDeskScreen = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.56, 0.06), liveMapMat);
  hqDeskScreen.position.set(1.25, 1.32, -0.35);
  hqDeskScreen.rotation.y = -0.32;
  deskGroup.add(hqDeskScreen);
  embassyGroup.add(deskGroup);

  // Detailed Leather & Gold Commander's Chair (كرسي القيادة) at OUR_HQ_COMPLEX.chairPos (0, 0.04, 33.6)
  const commanderChair = new THREE.Group();
  commanderChair.position.set(...OUR_HQ_COMPLEX.chairPos);
  const chairBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.12, 8), goldTrimMat);
  chairBase.position.y = 0.08;
  commanderChair.add(chairBase);
  const chairStem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.42, 8), darkSteelMat);
  chairStem.position.y = 0.34;
  commanderChair.add(chairStem);
  const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.16, 0.88), leatherMat);
  chairSeat.position.y = 0.62;
  commanderChair.add(chairSeat);
  const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.24, 0.16), leatherMat);
  chairBack.position.set(0, 1.28, 0.36);
  commanderChair.add(chairBack);
  const chairHeadrest = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.32, 0.18), goldTrimMat);
  chairHeadrest.position.set(0, 1.88, 0.36);
  commanderChair.add(chairHeadrest);
  for (const ax of [-0.5, 0.5]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.72), leatherMat);
    arm.position.set(ax, 0.92, 0.02);
    commanderChair.add(arm);
    const armPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.1), goldTrimMat);
    armPost.position.set(ax, 0.76, 0.05);
    commanderChair.add(armPost);
  }
  embassyGroup.add(commanderChair);

  // Official Commander-in-Chief Crest (شعار القائد العام للقوات) mounted prominently on South Marble Wall (z = 37.05)
  const commanderCrestTex = createCommanderCrestTexture();
  const cmdCrestBacking = new THREE.Mesh(
    new THREE.CylinderGeometry(1.95, 1.95, 0.16, 28).rotateX(Math.PI / 2),
    goldTrimMat,
  );
  cmdCrestBacking.position.set(0, 3.35, 37.05);
  embassyGroup.add(cmdCrestBacking);
  const cmdCrestFace = new THREE.Mesh(
    new THREE.CircleGeometry(1.82, 28),
    new THREE.MeshStandardMaterial({ map: commanderCrestTex, roughness: 0.28, metalness: 0.25 }),
  );
  cmdCrestFace.position.set(0, 3.35, 36.94);
  cmdCrestFace.rotation.y = Math.PI;
  embassyGroup.add(cmdCrestFace);

  // Twin Standing Ceremonial Iraqi Flags flanking the Commander's Desk
  const hqFlagMat = new THREE.MeshStandardMaterial({
    map: textures.iraqiFlagTex,
    roughness: 0.45,
    side: THREE.DoubleSide,
  });
  for (const fx of [-4.2, 4.2]) {
    const fBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.14, 10), goldTrimMat);
    fBase.position.set(fx, 0.3, 35.8);
    embassyGroup.add(fBase);
    const fPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 3.8, 8), goldTrimMat);
    fPole.position.set(fx, 2.2, 35.8);
    embassyGroup.add(fPole);
    const fCloth = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.05), hqFlagMat);
    fCloth.position.set(fx + (fx < 0 ? 0.7 : -0.7), 3.3, 35.8);
    fCloth.rotation.y = fx < 0 ? 0.28 : -0.28;
    embassyGroup.add(fCloth);
  }

  // Gold Roof Emblem on Our Complex + Exterior Intelligence & Commander-in-Chief Signs + Exterior Flags
  const roofCrest = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.5, 8), goldTrimMat);
  roofCrest.position.set(0, 6.75, 12);
  embassyGroup.add(roofCrest);

  // Exterior North Entrance Military Intelligence Crest Plaque (facing North Avenue z = 11.12)
  const extIntelBacking = new THREE.Mesh(
    new THREE.CylinderGeometry(1.05, 1.05, 0.14, 24).rotateX(Math.PI / 2),
    goldTrimMat,
  );
  extIntelBacking.position.set(0, 5.28, 11.12);
  embassyGroup.add(extIntelBacking);
  const extIntelFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.95, 24),
    new THREE.MeshStandardMaterial({ map: intelCrestTex, roughness: 0.25, metalness: 0.25 }),
  );
  extIntelFace.position.set(0, 5.28, 11.03);
  extIntelFace.rotation.y = Math.PI;
  embassyGroup.add(extIntelFace);

  // ---- ADVISORS COUNCIL & SECRET INTELLIGENCE BRIEFING WING (غرفة القيادة والاستخبارات السرية — z: 37.5..51.5) ----
  const advWallCladMat = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.72, metalness: 0.04 });
  const advFloorMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.42, metalness: 0.08 });
  const advDeskMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.38, metalness: 0.12 });
  const advTableFrameMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.26, metalness: 0.22 });
  const advLedTileMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const advUgvOliveMat = new THREE.MeshStandardMaterial({ color: 0x4b5338, roughness: 0.62, metalness: 0.24 });
  const advDroneTex = createDroneZoneWallTexture();
  const advDroneWallMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: advDroneTex,
    emissive: 0x0ea5e9,
    emissiveMap: advDroneTex,
    emissiveIntensity: 0.68,
    roughness: 0.16,
  });
  const { canvas: advBallisticCanvas, ctx: advBallisticCtx, tex: advBallisticTex } =
    createBallisticDefenseWallTexture();
  const advBallisticWallMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: advBallisticTex,
    emissive: 0x38bdf8,
    emissiveMap: advBallisticTex,
    emissiveIntensity: 0.72,
    roughness: 0.16,
  });

  // Clean Bright Command Room Floor & Studio Wall Cladding
  const advisorsFloor = new THREE.Mesh(new THREE.BoxGeometry(26.2, 0.04, 13.4), advFloorMat);
  advisorsFloor.position.set(0, 0.26, 44.5);
  advisorsFloor.receiveShadow = true;
  embassyGroup.add(advisorsFloor);

  const southClad = new THREE.Mesh(new THREE.BoxGeometry(26.2, 5.7, 0.1), advWallCladMat);
  southClad.position.set(0, 3.1, 51.14);
  embassyGroup.add(southClad);
  const westClad = new THREE.Mesh(new THREE.BoxGeometry(0.1, 5.7, 13.4), advWallCladMat);
  westClad.position.set(-13.14, 3.1, 44.5);
  embassyGroup.add(westClad);
  const eastClad = new THREE.Mesh(new THREE.BoxGeometry(0.1, 5.7, 13.4), advWallCladMat);
  eastClad.position.set(13.14, 3.1, 44.5);
  embassyGroup.add(eastClad);
  const northCladL = new THREE.Mesh(new THREE.BoxGeometry(21.4, 5.7, 0.1), advWallCladMat);
  northCladL.position.set(-2.4, 3.1, 37.84);
  embassyGroup.add(northCladL);

  // Bright Acoustic Studio Ceiling LED Grid (InstancedMesh)
  const ledTileGeo = new THREE.BoxGeometry(2.6, 0.08, 1.15);
  const ledTileInst = new THREE.InstancedMesh(ledTileGeo, advLedTileMat, 12);
  const ledDummy = new THREE.Object3D();
  let ledIdx = 0;
  for (const lz of [40.4, 44.5, 48.6]) {
    for (const lx of [-8.8, -3.0, 3.0, 8.8]) {
      ledDummy.position.set(lx, 5.93, lz);
      ledDummy.updateMatrix();
      ledTileInst.setMatrixAt(ledIdx++, ledDummy.matrix);
    }
  }
  ledTileInst.instanceMatrix.needsUpdate = true;
  embassyGroup.add(ledTileInst);

  // 3 Giant Overhead Panoramic Wall Video Displays (z = 51.02 facing North)
  const wallDisplays: Array<[number, number, number, number, THREE.MeshStandardMaterial]> = [
    [-8.3, 3.75, 7.4, 2.85, advDroneWallMat],
    [0.0, 3.78, 7.4, 2.65, advBallisticWallMat],
    [8.3, 3.75, 7.4, 2.85, droneFeedMat],
  ];
  for (const [sx, sy, sw, sh, mat] of wallDisplays) {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(sw + 0.24, sh + 0.24, 0.12), darkSteelMat);
    bezel.position.set(sx, sy, 51.04);
    embassyGroup.add(bezel);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), mat);
    screen.position.set(sx, sy, 50.96);
    screen.rotation.y = Math.PI;
    embassyGroup.add(screen);
  }

  // Perimeter Workstations along South Wall (z = 49.6) & West Wall (x = -11.9) + Seated Headset Operators
  const deskCounterSouth = new THREE.Mesh(new THREE.BoxGeometry(20.6, 0.78, 0.95), advDeskMat);
  deskCounterSouth.position.set(-1.6, 0.65, 49.85);
  embassyGroup.add(deskCounterSouth);
  const deskCounterWest = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.78, 8.4), advDeskMat);
  deskCounterWest.position.set(-12.2, 0.65, 44.4);
  embassyGroup.add(deskCounterWest);

  const briefMonPositions: Array<[number, number, number, number]> = [
    [-9.4, 1.38, 50.05, Math.PI],
    [-8.1, 1.38, 50.05, Math.PI],
    [-4.8, 1.38, 50.05, Math.PI],
    [-3.5, 1.38, 50.05, Math.PI],
    [-0.4, 1.38, 50.05, Math.PI],
    [0.9, 1.38, 50.05, Math.PI],
    [4.2, 1.38, 50.05, Math.PI],
    [5.5, 1.38, 50.05, Math.PI],
    [-12.3, 1.38, 42.2, Math.PI / 2],
    [-12.3, 1.38, 43.4, Math.PI / 2],
    [-12.3, 1.38, 46.0, Math.PI / 2],
    [-12.3, 1.38, 47.2, Math.PI / 2],
  ];
  for (let i = 0; i < briefMonPositions.length; i++) {
    const [mx, my, mz, ry] = briefMonPositions[i];
    const monFrame = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.58, 0.06), darkSteelMat);
    monFrame.position.set(mx, my, mz);
    monFrame.rotation.y = ry;
    embassyGroup.add(monFrame);
    const monFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.94, 0.5),
      i % 2 === 0 ? intelScreenMat : liveMapMat,
    );
    monFace.position.set(mx + Math.sin(ry) * 0.036, my, mz + Math.cos(ry) * 0.036);
    monFace.rotation.y = ry;
    embassyGroup.add(monFace);
  }

  // Seated Briefing Room Operators with Contoured Human Proportions, Neck, Collar, Bent Arms & Headsets
  const opTorsoGeo = new THREE.CylinderGeometry(0.21, 0.165, 0.52, 10).scale(1.12, 1.0, 0.68);
  const opCollarGeo = new THREE.CylinderGeometry(0.085, 0.11, 0.09, 10);
  const opNeckGeo = new THREE.CylinderGeometry(0.056, 0.066, 0.11, 8);
  const opShoulderGeo = new THREE.SphereGeometry(0.082, 8, 6);
  const opUpperArmGeo = new THREE.CylinderGeometry(0.054, 0.048, 0.25, 8);
  const opForearmGeo = new THREE.CylinderGeometry(0.044, 0.038, 0.25, 8);
  const opHandGeo = new THREE.SphereGeometry(0.042, 7, 6).scale(0.95, 0.68, 1.25);
  const opHairCapGeo = new THREE.SphereGeometry(0.156, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const opHairMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.86 });

  for (const [ox, oz, ry, chairDx, chairDz] of [
    [-8.75, 48.95, 0, 0, -0.18],
    [-4.15, 48.95, 0, 0, -0.18],
    [0.25, 48.95, 0, 0, -0.18],
    [4.85, 48.95, 0, 0, -0.18],
    [-11.25, 42.8, -Math.PI / 2, 0.18, 0],
    [-11.25, 46.6, -Math.PI / 2, 0.18, 0],
  ] as Array<[number, number, number, number, number]>) {
    const opChair = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.92, 0.54), darkSteelMat);
    opChair.position.set(ox + chairDx, 0.56, oz + chairDz);
    opChair.rotation.y = ry;
    embassyGroup.add(opChair);

    const torso = new THREE.Group();
    torso.position.set(ox, 1.06, oz);
    torso.rotation.y = ry;
    torso.add(new THREE.Mesh(opTorsoGeo, opUniformMat));
    const collar = new THREE.Mesh(opCollarGeo, opUniformMat);
    collar.position.set(0, 0.27, 0);
    torso.add(collar);
    const neck = new THREE.Mesh(opNeckGeo, opSkinMat);
    neck.position.set(0, 0.33, 0.01);
    torso.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), opSkinMat);
    head.scale.set(0.92, 1.08, 0.98);
    head.position.set(0, 0.44, 0.02);
    const opHair = new THREE.Mesh(opHairCapGeo, opHairMat);
    opHair.position.set(0, 0.015, -0.015);
    head.add(opHair);
    const opNose = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.055, 6), opSkinMat);
    opNose.rotation.x = Math.PI * 0.45;
    opNose.position.set(0, -0.01, 0.142);
    head.add(opNose);
    const hBand = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.018, 6, 12, Math.PI), headsetMat);
    hBand.position.set(0, 0.02, 0);
    head.add(hBand);
    torso.add(head);

    const buildOpArm = (side: -1 | 1) => {
      const armPivot = new THREE.Group();
      armPivot.position.set(side * 0.23, 0.2, 0);
      const shoulder = new THREE.Mesh(opShoulderGeo, opUniformMat);
      armPivot.add(shoulder);
      const upper = new THREE.Mesh(opUpperArmGeo, opUniformMat);
      upper.position.set(0, -0.1, 0.06);
      upper.rotation.x = -0.52;
      armPivot.add(upper);
      const fore = new THREE.Mesh(opForearmGeo, opUniformMat);
      fore.position.set(-side * 0.03, -0.18, 0.22);
      fore.rotation.x = -1.28;
      armPivot.add(fore);
      const hand = new THREE.Mesh(opHandGeo, opSkinMat);
      hand.position.set(-side * 0.04, -0.2, 0.35);
      armPivot.add(hand);
      torso.add(armPivot);
      return armPivot;
    };

    const leftArm = buildOpArm(-1);
    const rightArm = buildOpArm(1);
    embassyGroup.add(torso);
    intelOperators.push({ torso, head, leftArm, rightArm, phase: Math.random() * Math.PI * 2 });
  }

  // 2 Tactical Antenna UGVs on Right Flank (x = 10.6, z = 43.2 & 46.8)
  for (const [ux, uz, uyaw] of [
    [10.55, 43.1, -0.32],
    [10.75, 46.7, -0.18],
  ] as Array<[number, number, number]>) {
    const ugv = new THREE.Group();
    ugv.position.set(ux, 0.28, uz);
    ugv.rotation.y = uyaw;
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.58, 2.35), advUgvOliveMat);
    hull.position.y = 0.54;
    ugv.add(hull);
    const turret = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.46, 0.85), darkSteelMat);
    turret.position.set(0, 1.06, -0.15);
    ugv.add(turret);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.16, 10).rotateX(Math.PI / 2), cyanLedMat);
    lens.position.set(0, 1.06, -0.6);
    ugv.add(lens);
    const ugvWheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.22, 10);
    ugvWheelGeo.rotateZ(Math.PI / 2);
    for (const wz of [-0.82, 0, 0.82]) {
      for (const wx of [-0.84, 0.84]) {
        const w = new THREE.Mesh(ugvWheelGeo, darkSteelMat);
        w.position.set(wx, 0.28, wz);
        ugv.add(w);
      }
    }
    const antGeo = new THREE.CylinderGeometry(0.015, 0.02, 1.25, 6);
    for (let ai = 0; ai < 6; ai++) {
      const ant = new THREE.Mesh(antGeo, darkSteelMat);
      ant.position.set(-0.55 + ai * 0.22, 1.46, 0.72);
      ugv.add(ant);
    }
    embassyGroup.add(ugv);
  }

  // Large Illuminated Central 4-Panel Interactive Map Table at OUR_HQ_COMPLEX.conferenceTablePos
  const confGroup = new THREE.Group();
  confGroup.position.set(...OUR_HQ_COMPLEX.conferenceTablePos);
  const confBase = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.78, 2.1), darkSteelMat);
  confBase.position.y = 0.62;
  confGroup.add(confBase);
  const confFrame = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.16, 3.2), advTableFrameMat);
  confFrame.position.y = 1.04;
  confGroup.add(confFrame);
  const confBezel = new THREE.Mesh(new THREE.BoxGeometry(5.36, 0.06, 2.82), darkSteelMat);
  confBezel.position.y = 1.11;
  confGroup.add(confBezel);
  const confScreen = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.66), liveMapMat);
  confScreen.rotation.x = -Math.PI / 2;
  confScreen.position.y = 1.15;
  confGroup.add(confScreen);
  // 4-panel quadrant divider mullions on map display
  const divH = new THREE.Mesh(new THREE.BoxGeometry(5.24, 0.02, 0.045), darkSteelMat);
  divH.position.y = 1.16;
  confGroup.add(divH);
  const divV = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.02, 2.7), darkSteelMat);
  divV.position.y = 1.16;
  confGroup.add(divV);
  embassyGroup.add(confGroup);

  // 7 Standing Senior Advisors / Officers with Realistic Anatomical Proportions Around the Map Table
  const hqAdvisors: IntelOperatorRig[] = [];
  const advThighGeo = new THREE.CylinderGeometry(0.088, 0.072, 0.46, 9);
  const advCalfGeo = new THREE.CylinderGeometry(0.07, 0.056, 0.44, 9);
  const advBootGeo = new THREE.CapsuleGeometry(0.062, 0.13, 5, 8).rotateX(Math.PI / 2);
  const advBeltGeo = new THREE.CylinderGeometry(0.185, 0.185, 0.08, 12).scale(1.12, 1.0, 0.72);
  const advChestGeo = new THREE.CylinderGeometry(0.23, 0.175, 0.58, 12).scale(1.12, 1.0, 0.68);
  const advEpauletteGeo = new THREE.BoxGeometry(0.11, 0.028, 0.075);
  const advArmUpperGeo = new THREE.CylinderGeometry(0.058, 0.05, 0.28, 9);
  const advArmForeGeo = new THREE.CylinderGeometry(0.048, 0.04, 0.27, 9);
  for (const [ax, az, rotY, pointArm] of [
    [-3.38, 43.85, Math.PI / 2, true],
    [-3.38, 45.25, Math.PI / 2, false],
    [-1.7, 46.58, Math.PI, true],
    [0.0, 46.62, Math.PI, true],
    [1.7, 46.58, Math.PI, true],
    [3.38, 43.85, -Math.PI / 2, false],
    [3.38, 45.25, -Math.PI / 2, true],
  ] as Array<[number, number, number, boolean]>) {
    // Articulated standing legs + boots rooted at floor y = 0.25
    const legsGroup = new THREE.Group();
    legsGroup.position.set(ax, 0.25, az);
    legsGroup.rotation.y = rotY;
    for (const lx of [-0.115, 0.115]) {
      const thigh = new THREE.Mesh(advThighGeo, opUniformMat);
      thigh.position.set(lx, 0.68, 0);
      legsGroup.add(thigh);
      const calf = new THREE.Mesh(advCalfGeo, opUniformMat);
      calf.position.set(lx, 0.28, -0.01);
      legsGroup.add(calf);
      const boot = new THREE.Mesh(advBootGeo, darkSteelMat);
      boot.position.set(lx, 0.065, 0.05);
      legsGroup.add(boot);
    }
    embassyGroup.add(legsGroup);

    const torso = new THREE.Group();
    torso.position.set(ax, 1.4, az);
    torso.rotation.y = rotY;
    torso.rotation.x = 0.14;
    const belt = new THREE.Mesh(advBeltGeo, darkSteelMat);
    belt.position.set(0, -0.25, 0);
    torso.add(belt);
    const body = new THREE.Mesh(advChestGeo, opUniformMat);
    torso.add(body);
    const collar = new THREE.Mesh(opCollarGeo, opUniformMat);
    collar.position.set(0, 0.3, 0);
    torso.add(collar);
    for (const sx of [-0.2, 0.2]) {
      const ep = new THREE.Mesh(advEpauletteGeo, goldTrimMat);
      ep.position.set(sx, 0.295, 0);
      torso.add(ep);
    }
    const neck = new THREE.Mesh(opNeckGeo, opSkinMat);
    neck.position.set(0, 0.36, 0.01);
    torso.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.148, 12, 10), opSkinMat);
    head.scale.set(0.92, 1.08, 0.98);
    head.position.set(0, 0.47, 0.035);
    head.rotation.x = 0.2;
    const hair = new THREE.Mesh(opHairCapGeo, opHairMat);
    hair.position.set(0, 0.018, -0.018);
    head.add(hair);
    const advNose = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.055, 6), opSkinMat);
    advNose.rotation.x = Math.PI * 0.45;
    advNose.position.set(0, -0.01, 0.145);
    head.add(advNose);
    torso.add(head);

    const buildAdvArm = (side: -1 | 1, reachOut: boolean) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.25, 0.22, 0);
      const shoulder = new THREE.Mesh(opShoulderGeo, opUniformMat);
      pivot.add(shoulder);
      const upper = new THREE.Mesh(advArmUpperGeo, opUniformMat);
      upper.position.set(0, -0.1, reachOut ? 0.1 : 0.05);
      upper.rotation.x = reachOut ? -0.78 : -0.45;
      pivot.add(upper);
      const fore = new THREE.Mesh(advArmForeGeo, opUniformMat);
      fore.position.set(-side * 0.02, reachOut ? -0.16 : -0.21, reachOut ? 0.29 : 0.19);
      fore.rotation.x = reachOut ? -1.42 : -1.05;
      pivot.add(fore);
      const hand = new THREE.Mesh(opHandGeo, opSkinMat);
      hand.position.set(-side * 0.03, reachOut ? -0.16 : -0.26, reachOut ? 0.44 : 0.31);
      pivot.add(hand);
      torso.add(pivot);
      return pivot;
    };

    const leftArm = buildAdvArm(-1, pointArm);
    const rightArm = buildAdvArm(1, !pointArm);
    embassyGroup.add(torso);
    hqAdvisors.push({ torso, head, leftArm, rightArm, phase: Math.random() * Math.PI * 2 });
  }

  // Exterior South Private HQ Wall Commander-in-Chief Golden Crest (shifted south to z = 51.88) + Exterior Flags
  const extHqBacking = new THREE.Mesh(
    new THREE.CylinderGeometry(1.65, 1.65, 0.16, 24).rotateX(Math.PI / 2),
    goldTrimMat,
  );
  extHqBacking.position.set(0, 3.6, 51.88);
  embassyGroup.add(extHqBacking);
  const extHqFace = new THREE.Mesh(
    new THREE.CircleGeometry(1.52, 24),
    new THREE.MeshStandardMaterial({ map: commanderCrestTex, roughness: 0.28, metalness: 0.25 }),
  );
  extHqFace.position.set(0, 3.6, 51.98);
  embassyGroup.add(extHqFace);

  const extFlagGeo = new THREE.PlaneGeometry(3.2, 1.85);
  extFlagGeo.translate(1.6, 0, 0);
  for (const [fx, fz, fy, fh] of [
    [-5.8, 10.2, 0.04, 10.5],
    [5.8, 10.2, 0.04, 10.5],
    [-11.8, 48.5, 6.52, 8.2],
    [11.8, 48.5, 6.52, 8.2],
  ] as Array<[number, number, number, number]>) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, fh, 8), goldTrimMat);
    pole.position.set(fx, fy + fh * 0.5, fz);
    embassyGroup.add(pole);
    const banner = new THREE.Mesh(extFlagGeo, hqFlagMat);
    banner.position.set(fx + 0.04, fy + fh - 1.05, fz);
    embassyGroup.add(banner);
  }

  // Walkable Rooftop Parapet Railings extending along z = 11.5..51.5 (y = 6.55m)
  for (const [rx, rz, rw, rd] of [
    [-13.9, 31.5, 0.45, 40.6],
    [0, 51.7, 28.2, 0.45],
    [0, 11.3, 28.2, 0.45],
  ] as Array<[number, number, number, number]>) {
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.9, rd), hqMarbleMat);
    parapet.position.set(rx, 6.95, rz);
    embassyGroup.add(parapet);
  }

  // Exterior Concrete/Steel Staircase Ramp on East Wall (x = 14.0..18.2, z = 12.0..28.5 -> up to rooftop!)
  const stairLen = Math.hypot(14.5, 6.55);
  const stairAngle = Math.atan2(6.55, 14.5);
  const stairRamp = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.42, stairLen), concreteMat);
  stairRamp.position.set(16.0, 3.25, 19.25);
  stairRamp.rotation.x = -stairAngle;
  stairRamp.castShadow = true;
  stairRamp.receiveShadow = true;
  embassyGroup.add(stairRamp);

  const stairLanding = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.5, 2.8), concreteMat);
  stairLanding.position.set(16.0, 6.3, 27.4);
  embassyGroup.add(stairLanding);

  for (const rx of [14.0, 18.0]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.95, stairLen), darkSteelMat);
    rail.position.set(rx, 3.85, 19.25);
    rail.rotation.x = -stairAngle;
    embassyGroup.add(rail);
  }

  // Grand Republican Palace Portico Upgrade: Marble Steps, 6 Fluted Columns, Classical Pediment Crest & Colonnade Wings (ZERO Domes/Minarets)
  for (const [sy, sz, sw, sd] of [
    [0.08, 7.6, 14.4, 1.8],
    [0.14, 9.0, 13.6, 1.8],
    [0.2, 10.3, 12.8, 1.6],
  ]) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.09, sd), hqMarbleMat);
    step.position.set(0, sy, sz);
    step.receiveShadow = true;
    embassyGroup.add(step);
  }
  for (const cx of [-11.5, -8.5, -4.6, 4.6, 8.5, 11.5]) {
    const pCol = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.48, 6.2, 12), hqMarbleMat);
    pCol.position.set(cx, 3.1, 9.8);
    embassyGroup.add(pCol);
    const pCap = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.34, 1.15), goldTrimMat);
    pCap.position.set(cx, 6.3, 9.8);
    embassyGroup.add(pCap);
  }
  const repArchitrave = new THREE.Mesh(new THREE.BoxGeometry(25.2, 0.72, 2.2), goldTrimMat);
  repArchitrave.position.set(0, 6.72, 10.1);
  embassyGroup.add(repArchitrave);
  const repPediment = new THREE.Mesh(new THREE.ConeGeometry(8.5, 2.5, 4), hqMarbleMat);
  repPediment.rotation.y = Math.PI / 4;
  repPediment.scale.set(1.75, 1.0, 0.42);
  repPediment.position.set(0, 8.2, 10.4);
  embassyGroup.add(repPediment);
  for (const [wx, wd] of [
    [-21.5, 10.0],
    [22.5, 10.0],
  ]) {
    const sidePortico = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.4, wd), hqMarbleMat);
    sidePortico.position.set(wx, 2.2, 24.0);
    embassyGroup.add(sidePortico);
    const sideTrim = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.45, wd + 0.4), goldTrimMat);
    sideTrim.position.set(wx, 4.55, 24.0);
    embassyGroup.add(sideTrim);
  }
  mergeStaticMeshesByMaterial(
    embassyGroup,
    new Set<THREE.Object3D>([
      frontDoorL,
      frontDoorR,
      innerHqDoor,
      commanderChair,
      nukeButtonMesh,
      ...intelOperators.map((o) => o.torso),
      ...hqAdvisors.map((a) => a.torso),
    ]),
  );
  group.add(embassyGroup);

  // 4A. FORTIFIED INTELLIGENCE BASE PERIMETER (تحصين قاعدة الاستخبارات بالكامل)
  const ibf = INTEL_BASE_FORTIFICATION;
  const intelFortGroup = new THREE.Group();
  const intelWallH = ibf.wallHeight;
  const intelWallThick = ibf.wallThick;
  const intelCourtyardFloor = new THREE.Mesh(
    new THREE.BoxGeometry(ibf.maxX - ibf.minX, 0.12, ibf.maxZ - ibf.minZ),
    asphaltMat,
  );
  intelCourtyardFloor.position.set(0, 0.05, (ibf.minZ + ibf.maxZ) * 0.5);
  intelCourtyardFloor.receiveShadow = true;
  intelFortGroup.add(intelCourtyardFloor);

  const addIntelPerimeterWall = (cx: number, cz: number, lenX: number, lenZ: number) => {
    const mainWall = new THREE.Mesh(new THREE.BoxGeometry(lenX, intelWallH, lenZ), concreteMat);
    mainWall.position.set(cx, intelWallH * 0.5, cz);
    mainWall.castShadow = true;
    mainWall.receiveShadow = true;
    intelFortGroup.add(mainWall);

    const parapetCap = new THREE.Mesh(
      new THREE.BoxGeometry(lenX + 0.35, 0.42, lenZ + 0.35),
      darkSteelMat,
    );
    parapetCap.position.set(cx, intelWallH + 0.18, cz);
    intelFortGroup.add(parapetCap);

    const blastSkirt = new THREE.Mesh(
      new THREE.BoxGeometry(lenX + 0.55, 0.9, lenZ + 0.55),
      concreteMat,
    );
    blastSkirt.position.set(cx, 0.45, cz);
    intelFortGroup.add(blastSkirt);
  };

  // North Wall Left & Right leaving x = -5.5..+5.5 open Security Checkpoint Gate
  const northSegW = ibf.maxX - ibf.gateHalfW;
  addIntelPerimeterWall(-(ibf.gateHalfW + northSegW * 0.5), ibf.minZ, northSegW, intelWallThick);
  addIntelPerimeterWall(ibf.gateHalfW + northSegW * 0.5, ibf.minZ, northSegW, intelWallThick);
  // West, East & South Thick Concrete Walls
  const sideLen = ibf.maxZ - ibf.minZ + intelWallThick;
  addIntelPerimeterWall(ibf.minX, (ibf.minZ + ibf.maxZ) * 0.5, intelWallThick, sideLen);
  addIntelPerimeterWall(ibf.maxX, (ibf.minZ + ibf.maxZ) * 0.5, intelWallThick, sideLen);
  addIntelPerimeterWall(0, ibf.maxZ, ibf.maxX - ibf.minX + intelWallThick, intelWallThick);

  // Exterior Reinforced Concrete Buttress Piers along W/E/S Fortification Walls
  const buttressGeo = new THREE.BoxGeometry(1.15, intelWallH * 0.92, 1.35);
  for (let bz = ibf.minZ + 12; bz <= ibf.maxZ - 8; bz += 11) {
    for (const sideX of [-1, 1]) {
      const pier = new THREE.Mesh(buttressGeo, concreteMat);
      pier.position.set(
        sideX < 0 ? ibf.minX - 0.95 : ibf.maxX + 0.95,
        intelWallH * 0.46,
        bz,
      );
      pier.castShadow = true;
      intelFortGroup.add(pier);
    }
  }
  for (let bx = ibf.minX + 10; bx <= ibf.maxX - 10; bx += 10) {
    const southPier = new THREE.Mesh(buttressGeo, concreteMat);
    southPier.position.set(bx, intelWallH * 0.46, ibf.maxZ + 0.95);
    intelFortGroup.add(southPier);
  }

  // 4 Corner Armored Intelligence Watchtowers (x=±31.2, z=4.4 & 57.6) + Searchlights & Radar Dishes
  for (const [wx, wz] of ibf.watchtowers) {
    const wt = new THREE.Group();
    wt.position.set(wx, 0, wz);
    const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 4.4), concreteMat);
    basePlinth.position.y = 1.1;
    basePlinth.castShadow = true;
    wt.add(basePlinth);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(3.4, 5.2, 3.4), concreteMat);
    shaft.position.y = 4.6;
    shaft.castShadow = true;
    wt.add(shaft);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.4, 4.4), darkSteelMat);
    cab.position.y = 8.4;
    cab.castShadow = true;
    wt.add(cab);
    const slitGlass = new THREE.Mesh(new THREE.BoxGeometry(4.52, 0.72, 4.52), glassMat);
    slitGlass.position.y = 8.55;
    wt.add(slitGlass);
    const wtRoof = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.36, 4.8), concreteMat);
    wtRoof.position.y = 9.75;
    wt.add(wtRoof);
    const radarDish = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.28, 0.55, 10),
      darkSteelMat,
    );
    radarDish.position.set(wx > 0 ? -1.1 : 1.1, 10.35, wz > 20 ? 1.0 : -1.0);
    radarDish.rotation.x = wz > 20 ? 0.55 : -0.55;
    wt.add(radarDish);
    const searchLight = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.52, 0.8), darkSteelMat);
    searchLight.position.set(wx > 0 ? 1.1 : -1.1, 10.22, wz > 20 ? 1.2 : -1.2);
    wt.add(searchLight);
    const searchLens = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 8), cyanLedMat);
    searchLens.rotation.x = Math.PI / 2;
    searchLens.position.set(wx > 0 ? 1.1 : -1.1, 10.22, wz > 20 ? 1.62 : -1.62);
    wt.add(searchLens);
    const commsMast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 2.6, 6), darkSteelMat);
    commsMast.position.y = 11.1;
    wt.add(commsMast);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), cyanLedMat);
    beacon.position.y = 12.45;
    wt.add(beacon);
    intelFortGroup.add(wt);
  }

  // Twin Checkpoint Guardhouses + Outer Steel Blast Shields + Anti-Ram HESCO Chicane Bastions
  for (const gx of [-8.0, 8.0]) {
    const booth = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.2, 2.2), concreteMat);
    booth.position.set(gx, 1.6, 5.1);
    booth.castShadow = true;
    intelFortGroup.add(booth);
    const boothWindow = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 2.3), glassMat);
    boothWindow.position.set(gx, 2.15, 5.1);
    intelFortGroup.add(boothWindow);
    const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.28, 2.6), darkSteelMat);
    boothRoof.position.set(gx, 3.35, 5.1);
    intelFortGroup.add(boothRoof);
  }
  const intelHazardMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.35 });
  for (const sideX of [-1, 1]) {
    const outerBlastWall = new THREE.Mesh(new THREE.BoxGeometry(0.75, 3.4, 2.8), darkSteelMat);
    outerBlastWall.position.set(sideX * 6.9, 1.7, 1.1);
    intelFortGroup.add(outerBlastWall);
    const hescoBastion = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.45, 2.1), concreteMat);
    hescoBastion.position.set(sideX * 9.7, 0.72, -0.7);
    hescoBastion.castShadow = true;
    intelFortGroup.add(hescoBastion);
    const hescoStripe = new THREE.Mesh(new THREE.BoxGeometry(5.68, 0.26, 2.18), intelHazardMat);
    hescoStripe.position.set(sideX * 9.7, 1.32, -0.7);
    intelFortGroup.add(hescoStripe);
  }
  // Security Gate Overhead Steel Archway & Crest Plaque
  const intelArchBeam = new THREE.Mesh(new THREE.BoxGeometry(12.2, 1.15, 1.5), darkSteelMat);
  intelArchBeam.position.set(0, 6.2, ibf.gateZ);
  intelFortGroup.add(intelArchBeam);
  for (const px of [-5.8, 5.8]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 6.4, 2.1), concreteMat);
    pillar.position.set(px, 3.2, ibf.gateZ);
    intelFortGroup.add(pillar);
  }
  const intelGateArchCrest = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.72, 1.62), intelHazardMat);
  intelGateArchCrest.position.set(0, 6.2, ibf.gateZ);
  intelFortGroup.add(intelGateArchCrest);

  // Motorized Double-Leaf Armored Gate + Security Boom Arm at z = 3.0
  const buildIntelGateLeaf = (hingeSign: 1 | -1) => {
    const pivot = new THREE.Group();
    pivot.position.set(-hingeSign * ibf.gateHalfW, 0.04, ibf.gateZ);
    const leafW = ibf.gateHalfW - 0.18;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(leafW, 4.4, 0.36), darkSteelMat);
    panel.position.set(hingeSign * leafW * 0.5, 2.25, 0);
    pivot.add(panel);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.3, 0.32, 0.42), intelHazardMat);
    trim.position.set(hingeSign * leafW * 0.5, 2.2, 0);
    pivot.add(trim);
    intelFortGroup.add(pivot);
    return pivot;
  };
  const intelGateL = buildIntelGateLeaf(1);
  const intelGateR = buildIntelGateLeaf(-1);

  const intelBarrierPivot = new THREE.Group();
  intelBarrierPivot.position.set(-ibf.gateHalfW + 0.35, 1.15, ibf.gateZ - 1.35);
  const boomBar = new THREE.Mesh(new THREE.BoxGeometry(ibf.gateHalfW * 1.9, 0.16, 0.16), intelHazardMat);
  boomBar.position.set(ibf.gateHalfW * 0.95, 0, 0);
  intelBarrierPivot.add(boomBar);
  intelFortGroup.add(intelBarrierPivot);

  mergeStaticMeshesByMaterial(
    intelFortGroup,
    new Set<THREE.Object3D>([intelGateL, intelGateR, intelBarrierPivot]),
  );
  group.add(intelFortGroup);

  // 4B. ENTERABLE IRAQ MINISTRY OF DEFENSE (وزارة الدفاع العراقية — x: -105..-75, z: 35..57, North Double Doors at z=35)
  const modGroup = new THREE.Group();
  const modX = OUR_MINISTRY_OF_DEFENSE.cx;
  const modZ = OUR_MINISTRY_OF_DEFENSE.cz;
  const modHW = OUR_MINISTRY_OF_DEFENSE.halfW;
  const modHD = OUR_MINISTRY_OF_DEFENSE.halfD;
  const modH = 7.4;

  const modApron = new THREE.Mesh(new THREE.BoxGeometry(36, 0.16, 46), concreteMat);
  modApron.position.set(modX, 0.08, 35);
  modApron.receiveShadow = true;
  modGroup.add(modApron);

  const modCarpet = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.04, 34), hqCarpetMat);
  modCarpet.position.set(modX, 0.19, 32);
  modGroup.add(modCarpet);

  const modFloor = new THREE.Mesh(new THREE.BoxGeometry(modHW * 2, 0.24, modHD * 2), floorMat);
  modFloor.position.set(modX, 0.12, modZ);
  modFloor.receiveShadow = true;
  modGroup.add(modFloor);

  const modRoof = new THREE.Mesh(new THREE.BoxGeometry(modHW * 2 + 1.2, 0.65, modHD * 2 + 1.2), hqMarbleMat);
  modRoof.position.set(modX, modH + 0.3, modZ);
  modGroup.add(modRoof);

  const modBack = new THREE.Mesh(new THREE.BoxGeometry(modHW * 2, modH, 0.9), hqMarbleMat);
  modBack.position.set(modX, modH * 0.5, modZ + modHD - 0.45);
  modGroup.add(modBack);
  for (const sx of [-modHW + 0.45, modHW - 0.45]) {
    const modSide = new THREE.Mesh(new THREE.BoxGeometry(0.9, modH, modHD * 2), hqMarbleMat);
    modSide.position.set(modX + sx, modH * 0.5, modZ);
    modGroup.add(modSide);
  }
  const jambW = modHW - OUR_MINISTRY_OF_DEFENSE.doorHalfW;
  for (const sign of [-1, 1]) {
    const modFront = new THREE.Mesh(new THREE.BoxGeometry(jambW, modH, 0.9), hqMarbleMat);
    modFront.position.set(modX + sign * (OUR_MINISTRY_OF_DEFENSE.doorHalfW + jambW * 0.5), modH * 0.5, OUR_MINISTRY_OF_DEFENSE.doorZ);
    modGroup.add(modFront);
  }
  const modLintel = new THREE.Mesh(new THREE.BoxGeometry(OUR_MINISTRY_OF_DEFENSE.doorHalfW * 2 + 0.8, 2.2, 1.1), goldTrimMat);
  modLintel.position.set(modX, modH - 1.1, OUR_MINISTRY_OF_DEFENSE.doorZ);
  modGroup.add(modLintel);

  const iraqMinistryDoorL = buildArmoredDoorWing(OUR_MINISTRY_OF_DEFENSE.doorHalfW - 0.1, 4.75, 1);
  iraqMinistryDoorL.position.set(modX - OUR_MINISTRY_OF_DEFENSE.doorHalfW, 0.08, OUR_MINISTRY_OF_DEFENSE.doorZ);
  modGroup.add(iraqMinistryDoorL);
  const iraqMinistryDoorR = buildArmoredDoorWing(OUR_MINISTRY_OF_DEFENSE.doorHalfW - 0.1, 4.75, -1);
  iraqMinistryDoorR.position.set(modX + OUR_MINISTRY_OF_DEFENSE.doorHalfW, 0.08, OUR_MINISTRY_OF_DEFENSE.doorZ);
  modGroup.add(iraqMinistryDoorR);

  // Exterior & Interior Ministry Crests, Tactical War-Room Map Table, Briefing Wall Screens & Rooftop Radar + Helipad
  const modPorticoCols = [-5.2, 5.2];
  for (const cx of modPorticoCols) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 6.2, 10), hqMarbleMat);
    col.position.set(modX + cx, 3.1, OUR_MINISTRY_OF_DEFENSE.doorZ - 1.2);
    modGroup.add(col);
  }
  const modCrestRing = new THREE.Mesh(
    new THREE.CylinderGeometry(1.35, 1.35, 0.16, 24).rotateX(Math.PI / 2),
    goldTrimMat,
  );
  modCrestRing.position.set(modX, 6.2, OUR_MINISTRY_OF_DEFENSE.doorZ - 0.55);
  modGroup.add(modCrestRing);
  const modWarPedestal = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.95, 2.4), darkSteelMat);
  modWarPedestal.position.set(modX, 0.62, modZ);
  modGroup.add(modWarPedestal);
  const modWarTop = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.05), liveMapMat);
  modWarTop.rotation.x = -Math.PI / 2;
  modWarTop.position.set(modX, 1.12, modZ);
  modGroup.add(modWarTop);
  const modBackScreen = new THREE.Mesh(new THREE.PlaneGeometry(11.0, 3.6), intelScreenMat);
  modBackScreen.position.set(modX, 3.5, modZ + modHD - 0.96);
  modBackScreen.rotation.y = Math.PI;
  modGroup.add(modBackScreen);
  const modCeilingGlow = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 0.12, 1.8),
    new THREE.MeshBasicMaterial({ color: 0xbae6fd }),
  );
  modCeilingGlow.position.set(modX, modH - 0.12, modZ);
  modGroup.add(modCeilingGlow);
  const modHelipad = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 4.0, 0.1, 18), goldTrimMat);
  modHelipad.position.set(modX - 7.5, modH + 0.68, modZ);
  modGroup.add(modHelipad);
  const modRadarDome = new THREE.Mesh(new THREE.SphereGeometry(1.8, 12, 8), whiteDomeMat);
  modRadarDome.position.set(modX + 8.5, modH + 1.4, modZ);
  modGroup.add(modRadarDome);
  for (const fx of [modX - 6.5, modX + 6.5]) {
    const mPole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 11.5, 8), goldTrimMat);
    mPole.position.set(fx, 5.75, OUR_MINISTRY_OF_DEFENSE.doorZ - 3.0);
    modGroup.add(mPole);
    const mFlag = new THREE.Mesh(extFlagGeo, hqFlagMat);
    mFlag.position.set(fx + 0.04, 10.6, OUR_MINISTRY_OF_DEFENSE.doorZ - 3.0);
    modGroup.add(mFlag);
  }
  if (sketchfabRegistry) {
    void sketchfabRegistry.attachToGroup('ministry_facade', modGroup, {
      xOffset: modX,
      yOffset: modH + 0.65,
      zOffset: modZ,
    });
  }
  mergeStaticMeshesByMaterial(
    modGroup,
    new Set<THREE.Object3D>([iraqMinistryDoorL, iraqMinistryDoorR]),
  );
  group.add(modGroup);

  // Two Climbable Tactical Observation Watchtowers flanking base (x = ±22, z = -14.5..0.5, y = 6.2m)
  for (const wx of [-22, 22]) {
    const wt = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.48, 6.0), concreteMat);
    deck.position.set(wx, 5.96, -2.5);
    deck.castShadow = true;
    deck.receiveShadow = true;
    wt.add(deck);

    for (const px of [-2.6, 2.6]) {
      for (const pz of [-5.0, 0.0]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 6.0, 0.42), darkSteelMat);
        leg.position.set(wx + px, 3.0, pz);
        wt.add(leg);
        const roofPost = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 2.7, 6), darkSteelMat);
        roofPost.position.set(wx + px, 7.55, pz);
        wt.add(roofPost);
      }
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.25, 6.4), ruOliveMat);
    canopy.position.set(wx, 8.95, -2.5);
    wt.add(canopy);

    // Protective upper parapet walls (leave ramp entry at z=-5.5 open)
    for (const [px, pz, pw, pd] of [
      [wx - 2.9, -2.5, 0.35, 5.6],
      [wx + 2.9, -2.5, 0.35, 5.6],
      [wx, 0.35, 6.0, 0.35],
    ] as Array<[number, number, number, number]>) {
      const pWall = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.95, pd), usTanMat);
      pWall.position.set(px, 6.65, pz);
      wt.add(pWall);
    }

    // Sloped Climbable Ramp (z = -14.5 to -5.5 rising from 0 to 6.2m)
    const rLen = Math.hypot(9.0, 6.2);
    const rAngle = Math.atan2(6.2, 9.0);
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.35, rLen), concreteMat);
    ramp.position.set(wx, 3.05, -10.0);
    ramp.rotation.x = -rAngle;
    ramp.receiveShadow = true;
    wt.add(ramp);

    for (const rx of [-2.75, 2.75]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, rLen), darkSteelMat);
      rail.position.set(wx + rx, 3.6, -10.0);
      rail.rotation.x = -rAngle;
      wt.add(rail);
    }
    if (sketchfabRegistry) {
      void sketchfabRegistry.attachToGroup('watchtower', wt, {
        xOffset: wx,
        yOffset: 8.95,
        zOffset: -2.5,
      });
    }
    group.add(wt);
  }

  // Forward Climbable Sniper Command Berms (x = ±9.2, z = -21.5..-12.5, y = 2.2m)
  for (const bx of [-9.2, 9.2]) {
    const plat = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.2, 5.5), concreteMat);
    plat.position.set(bx, 1.1, -18.75);
    plat.castShadow = true;
    plat.receiveShadow = true;
    group.add(plat);
    const rLen = Math.hypot(3.5, 2.2);
    const rAng = Math.atan2(2.2, 3.5);
    const bRamp = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.32, rLen), concreteMat);
    bRamp.position.set(bx, 1.05, -14.25);
    bRamp.rotation.x = rAng;
    bRamp.receiveShadow = true;
    group.add(bRamp);
  }

  // 5. THREE ENTERABLE FOREIGN EMBASSIES + ENTERABLE ROYAL DIPLOMATIC PALACES + STRATEGIC INFRASTRUCTURE
  const embassies: EmbassyRig[] = [];
  const palaces: PalaceRig[] = [];
  const cityDoors: CityDoorRig[] = [];
  const foreignSpecs: Array<{
    id: 'us_embassy' | 'ru_embassy' | 'cn_embassy';
    x: number;
    z: number;
    px: number;
    pz: number;
    wallHex: number;
    flagHex: number;
  }> = [
    { id: 'us_embassy', x: -56, z: -96, px: -86, pz: -104, wallHex: 0xd8dee9, flagHex: 0x2563eb },
    { id: 'ru_embassy', x: 0, z: -148, px: 0, pz: -184, wallHex: 0xe5d8c8, flagHex: 0xdc2626 },
    { id: 'cn_embassy', x: 56, z: -96, px: 86, pz: -104, wallHex: 0xdccbb4, flagHex: 0xf59e0b },
  ];

  const electricFenceMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.78,
  });
  const barbedWireMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.35,
    metalness: 0.85,
  });
  const fencePostGeo = new THREE.CylinderGeometry(0.08, 0.1, 3.6, 6);
  const insulatorGeo = new THREE.SphereGeometry(0.14, 6, 6);
  const barbedCoilGeo = new THREE.TorusGeometry(0.32, 0.04, 5, 10);
  const embassyTurrets: EmbassyTurretRig[] = [];

  for (const spec of foreignSpecs) {
    // A. Hollow Enterable Foreign Embassy Complex (Fortified with Barbed Wire, Electric Fence, AA Turrets & Swinging Doors)
    const eg = new THREE.Group();
    eg.position.set(spec.x, 0, spec.z);

    const facadeMat = new THREE.MeshStandardMaterial({
      color: spec.wallHex,
      bumpMap: textures.armorBump,
      bumpScale: 0.2,
      roughness: 0.65,
      metalness: 0.12,
    });
    const nationalFlagTex =
      spec.id === 'us_embassy'
        ? textures.usFlagTex
        : spec.id === 'ru_embassy'
        ? textures.ruFlagTex
        : textures.cnFlagTex;

    const eFloor = new THREE.Mesh(new THREE.BoxGeometry(16, 0.22, 11), floorMat);
    eFloor.position.set(0, 0.11, 0);
    eFloor.receiveShadow = true;
    eg.add(eFloor);

    const eRoof = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.55, 11.4), facadeMat);
    eRoof.position.set(0, 9.5, 0);
    eg.add(eRoof);

    const eBackWall = new THREE.Mesh(new THREE.BoxGeometry(16, 9.4, 0.7), facadeMat);
    eBackWall.position.set(0, 4.7, -5.15);
    eg.add(eBackWall);

    for (const sx of [-7.65, 7.65]) {
      const eSide = new THREE.Mesh(new THREE.BoxGeometry(0.7, 9.4, 11), facadeMat);
      eSide.position.set(sx, 4.7, 0);
      eg.add(eSide);
    }

    // Front South Wall (z = +5.15) with Central Walkable Double Doorway (|x| <= 3.0)
    for (const fx of [-5.5, 5.5]) {
      const eFront = new THREE.Mesh(new THREE.BoxGeometry(5.0, 9.4, 0.7), facadeMat);
      eFront.position.set(fx, 4.7, 5.15);
      eg.add(eFront);
    }
    const eLintel = new THREE.Mesh(new THREE.BoxGeometry(6.2, 5.0, 0.8), facadeMat);
    eLintel.position.set(0, 7.0, 5.15);
    eg.add(eLintel);

    const embDoorL = buildArmoredDoorWing(2.9, 4.25, 1);
    embDoorL.position.set(-2.95, 0.08, 5.25);
    eg.add(embDoorL);
    const embDoorR = buildArmoredDoorWing(2.9, 4.25, -1);
    embDoorR.position.set(2.95, 0.08, 5.25);
    eg.add(embDoorR);
    cityDoors.push({
      cx: spec.x,
      cz: spec.z,
      doorZ: spec.z + 5.25,
      left: embDoorL,
      right: embDoorR,
      openAngle: 0,
      kind: 'embassy',
    });

    // Interior Ambassador Reception Desk, National Flag & Warm Lighting
    const eDesk = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.9, 1.3), walnutMat);
    eDesk.position.set(0, 0.65, -2.5);
    eg.add(eDesk);
    const eIntFlag = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 2.8),
      new THREE.MeshStandardMaterial({ map: nationalFlagTex, side: THREE.DoubleSide }),
    );
    eIntFlag.position.set(0, 4.2, -4.7);
    eg.add(eIntFlag);

    // Discrete Architectural Embassy Windows & Upper Stone Cornice
    for (const wx of [-4.6, 4.6]) {
      const embWin = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.5, 11.15), glassMat);
      embWin.position.set(wx, 5.2, 0);
      eg.add(embWin);
    }
    const embCornice = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.5, 11.4), concreteMat);
    embCornice.position.y = 7.6;
    eg.add(embCornice);

    // Perimeter Concrete Blast Wall (24m x 18m) with Open Walkable South Entry Gate (x = -4..+4 at z = +9)
    for (const fx of [-8.0, 8.0]) {
      const secWallF = new THREE.Mesh(new THREE.BoxGeometry(8.0, 2.2, 0.7), concreteMat);
      secWallF.position.set(fx, 1.1, 9);
      eg.add(secWallF);
    }
    const secWallB = new THREE.Mesh(new THREE.BoxGeometry(24, 2.2, 0.7), concreteMat);
    secWallB.position.set(0, 1.1, -9);
    eg.add(secWallB);
    const secWallL = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.2, 18), concreteMat);
    secWallL.position.set(-12, 1.1, 0);
    eg.add(secWallL);
    const secWallR = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.2, 18), concreteMat);
    secWallR.position.set(12, 1.1, 0);
    eg.add(secWallR);

    // Outer High-Voltage Electric Fence + Razor Barbed Wire Coils (x ± 14.5, z ± 11.5) leaving South Gate (|x| <= 4.0) Open
    const hw = 14.5;
    const hd = 11.5;
    for (const px of [-hw, -7.2, -4.1, 4.1, 7.2, hw]) {
      for (const pz of [-hd, hd]) {
        if (pz > 0 && Math.abs(px) < 4.0) continue;
        const post = new THREE.Mesh(fencePostGeo, darkSteelMat);
        post.position.set(px, 1.8, pz);
        eg.add(post);
        const ins = new THREE.Mesh(insulatorGeo, electricFenceMat);
        ins.position.set(px, 3.62, pz);
        eg.add(ins);
      }
    }
    for (const pz of [-5.7, 0, 5.7]) {
      for (const px of [-hw, hw]) {
        const post = new THREE.Mesh(fencePostGeo, darkSteelMat);
        post.position.set(px, 1.8, pz);
        eg.add(post);
        const ins = new THREE.Mesh(insulatorGeo, electricFenceMat);
        ins.position.set(px, 3.62, pz);
        eg.add(ins);
      }
    }
    const gateLintels = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.5, 0.6), darkSteelMat);
    gateLintels.position.set(0, 3.85, hd);
    eg.add(gateLintels);

    for (const wy of [1.2, 1.9, 2.6, 3.25]) {
      const wireN = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.045, 0.045), electricFenceMat);
      wireN.position.set(0, wy, -hd);
      eg.add(wireN);
      const wireSW = new THREE.Mesh(new THREE.BoxGeometry(hw - 4.1, 0.045, 0.045), electricFenceMat);
      wireSW.position.set(-4.1 - (hw - 4.1) * 0.5, wy, hd);
      eg.add(wireSW);
      const wireSE = new THREE.Mesh(new THREE.BoxGeometry(hw - 4.1, 0.045, 0.045), electricFenceMat);
      wireSE.position.set(4.1 + (hw - 4.1) * 0.5, wy, hd);
      eg.add(wireSE);
      const wireW = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, hd * 2), electricFenceMat);
      wireW.position.set(-hw, wy, 0);
      eg.add(wireW);
      const wireE = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, hd * 2), electricFenceMat);
      wireE.position.set(hw, wy, 0);
      eg.add(wireE);
    }

    for (let cx = -hw + 0.8; cx <= hw - 0.8; cx += 1.6) {
      for (const cz of [-hd, hd]) {
        if (cz > 0 && Math.abs(cx) < 4.1) continue;
        const coil = new THREE.Mesh(barbedCoilGeo, barbedWireMat);
        coil.position.set(cx, 3.72, cz);
        coil.rotation.y = Math.PI / 2;
        eg.add(coil);
      }
    }
    for (let cz = -hd + 0.8; cz <= hd - 0.8; cz += 1.6) {
      for (const cx of [-hw, hw]) {
        const coil = new THREE.Mesh(barbedCoilGeo, barbedWireMat);
        coil.position.set(cx, 3.72, cz);
        eg.add(coil);
      }
    }

    const lampFinials: Array<[number, number, number]> = [
      [-5.2, 9.95, 2.2],
      [5.2, 9.95, 2.2],
    ];
    for (const [tx, ty, tz] of lampFinials) {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.7, 8), darkSteelMat);
      ped.position.set(tx, ty, tz);
      eg.add(ped);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }),
      );
      dome.position.set(tx, ty + 0.45, tz);
      eg.add(dome);
    }

    for (const [bx, bz] of [
      [-12.2, -9.2],
      [12.2, -9.2],
      [-12.2, 9.2],
      [12.2, 9.2],
    ]) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(2.4, 5.2, 2.4), concreteMat);
      tower.position.set(bx, 2.6, bz);
      eg.add(tower);
      const pillbox = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.4, 2.8), darkSteelMat);
      pillbox.position.set(bx, 5.8, bz);
      eg.add(pillbox);
    }

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 16.5, 8), darkSteelMat);
    pole.position.set(0, 8.25, 7.2);
    eg.add(pole);

    const flagGeo = new THREE.PlaneGeometry(4.8, 2.5);
    flagGeo.translate(2.4, 0, 0);
    const flagMesh = new THREE.Mesh(
      flagGeo,
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: nationalFlagTex,
        roughness: 0.45,
        metalness: 0.06,
        side: THREE.DoubleSide,
      }),
    );
    flagMesh.position.set(0.05, 14.9, 7.2);
    eg.add(flagMesh);

    if (sketchfabRegistry) {
      const embSlot: SketchfabSlotId =
        spec.id === 'us_embassy'
          ? 'embassy_us'
          : spec.id === 'ru_embassy'
          ? 'embassy_ru'
          : 'embassy_cn';
      void sketchfabRegistry.attachToGroup(embSlot, eg, {
        yOffset: 9.75,
        tintHex: spec.wallHex,
      });
    }

    group.add(eg);
    embassies.push({
      id: spec.id,
      group: eg,
      worldPos: new THREE.Vector3(spec.x, 0, spec.z),
      hitCenter: new THREE.Vector3(spec.x, 5.2, spec.z),
      facadeMat,
      flagMesh,
    });

    // B. Enterable Fortified Diplomatic Palace beside each Embassy (Classical Royal Pediment — ZERO domes!)
    const pg = new THREE.Group();
    pg.position.set(spec.px, 0, spec.pz);

    const palaceMat = new THREE.MeshStandardMaterial({
      color: spec.wallHex,
      bumpMap: textures.armorBump,
      bumpScale: 0.22,
      roughness: 0.55,
      metalness: 0.14,
    });

    // Hollow Enterable Palace Hall (x ± 9, z: -8.5..+3.5, South Doorway |dx| <= 3.0 at z = +3.25)
    const pFloor = new THREE.Mesh(new THREE.BoxGeometry(18, 0.22, 12), floorMat);
    pFloor.position.set(0, 0.11, -2.5);
    pFloor.receiveShadow = true;
    pg.add(pFloor);
    const pCarpet = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.04, 18), hqCarpetMat);
    pCarpet.position.set(0, 0.24, 1.5);
    pg.add(pCarpet);
    const pRoof = new THREE.Mesh(new THREE.BoxGeometry(18.6, 0.65, 12.6), palaceMat);
    pRoof.position.set(0, 10.6, -2.5);
    pg.add(pRoof);
    const pBack = new THREE.Mesh(new THREE.BoxGeometry(18, 10.5, 0.75), palaceMat);
    pBack.position.set(0, 5.25, -8.15);
    pg.add(pBack);
    for (const sx of [-8.65, 8.65]) {
      const pSide = new THREE.Mesh(new THREE.BoxGeometry(0.75, 10.5, 12), palaceMat);
      pSide.position.set(sx, 5.25, -2.5);
      pg.add(pSide);
    }
    for (const fx of [-6.0, 6.0]) {
      const pFront = new THREE.Mesh(new THREE.BoxGeometry(6.0, 10.5, 0.75), palaceMat);
      pFront.position.set(fx, 5.25, 3.15);
      pg.add(pFront);
    }
    const pLintel = new THREE.Mesh(new THREE.BoxGeometry(6.2, 5.8, 0.85), palaceMat);
    pLintel.position.set(0, 7.6, 3.15);
    pg.add(pLintel);
    // Classical Pediment Crown above Roof (NO Dome!)
    const pCornice = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.55, 13.2), goldTrimMat);
    pCornice.position.set(0, 11.1, -2.5);
    pg.add(pCornice);
    const pPediment = new THREE.Mesh(new THREE.ConeGeometry(6.2, 2.3, 4), palaceMat);
    pPediment.rotation.y = Math.PI / 4;
    pPediment.scale.set(1.5, 1.0, 0.44);
    pPediment.position.set(0, 12.4, 2.8);
    pg.add(pPediment);

    const palDoorL = buildArmoredDoorWing(2.9, 4.4, 1);
    palDoorL.position.set(-2.95, 0.08, 3.25);
    pg.add(palDoorL);
    const palDoorR = buildArmoredDoorWing(2.9, 4.4, -1);
    palDoorR.position.set(2.95, 0.08, 3.25);
    pg.add(palDoorR);
    cityDoors.push({
      cx: spec.px,
      cz: spec.pz,
      doorZ: spec.pz + 3.25,
      left: palDoorL,
      right: palDoorR,
      openAngle: 0,
      kind: 'palace',
    });

    const pDesk = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.92, 1.35), walnutMat);
    pDesk.position.set(0, 0.68, -4.5);
    pg.add(pDesk);
    const pWallFlag = new THREE.Mesh(
      new THREE.PlaneGeometry(5.8, 3.2),
      new THREE.MeshStandardMaterial({ map: nationalFlagTex, side: THREE.DoubleSide }),
    );
    pWallFlag.position.set(0, 5.0, -7.65);
    pg.add(pWallFlag);

    for (const cx of [-6.5, -4.2, 4.2, 6.5]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 8.2, 10), palaceMat);
      col.position.set(cx, 4.1, 4.6);
      pg.add(col);
    }

    // High Fortified Perimeter Walls + Gatehouse + 4 Corner Guard Towers
    const pWallL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 4.2, 26), concreteMat);
    pWallL.position.set(-13.5, 2.1, 0);
    pg.add(pWallL);
    const pWallR = new THREE.Mesh(new THREE.BoxGeometry(0.9, 4.2, 26), concreteMat);
    pWallR.position.set(13.5, 2.1, 0);
    pg.add(pWallR);
    const pWallBack = new THREE.Mesh(new THREE.BoxGeometry(27, 4.2, 0.9), concreteMat);
    pWallBack.position.set(0, 2.1, -13);
    pg.add(pWallBack);
    for (const fx of [-8.8, 8.8]) {
      const pFront = new THREE.Mesh(new THREE.BoxGeometry(9.6, 4.2, 0.9), concreteMat);
      pFront.position.set(fx, 2.1, 13);
      pg.add(pFront);
    }
    const gateArch = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.5, 1.4), darkSteelMat);
    gateArch.position.set(0, 4.5, 13);
    pg.add(gateArch);

    for (const [tx, tz] of [
      [-13.5, -13],
      [13.5, -13],
      [-13.5, 13],
      [13.5, 13],
    ]) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(2.6, 7.6, 2.6), concreteMat);
      tower.position.set(tx, 3.8, tz);
      pg.add(tower);
      const booth = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 3.2), darkSteelMat);
      booth.position.set(tx, 8.2, tz);
      pg.add(booth);
    }

    // Protected Diplomatic Representative inside the Enterable Hall behind Desk
    const presGroup = new THREE.Group();
    presGroup.position.set(0, 0.22, -6.2);
    const suitMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65 });
    const sashMat = new THREE.MeshStandardMaterial({ color: spec.flagHex, roughness: 0.45 });
    const presSkin = new THREE.MeshStandardMaterial({ color: 0xd9a78b, roughness: 0.8 });
    const presLegs = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.82, 0.24), suitMat);
    presLegs.position.y = 0.41;
    presGroup.add(presLegs);
    const presTorso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.68, 0.28), suitMat);
    presTorso.position.y = 1.15;
    presGroup.add(presTorso);
    const presSash = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.68, 0.3), sashMat);
    presSash.position.y = 1.15;
    presGroup.add(presSash);
    const presHead = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), presSkin);
    presHead.position.y = 1.66;
    presGroup.add(presHead);
    pg.add(presGroup);
    if (sketchfabRegistry) {
      void sketchfabRegistry.attachToGroup('state_president', presGroup, {
        forceReplace: true,
        tintHex: spec.flagHex,
      });
      void sketchfabRegistry.attachToGroup('foreign_palace_facade', pg, {
        yOffset: 11.4,
        zOffset: -2.5,
        tintHex: spec.wallHex,
      });
    }

    group.add(pg);
    palaces.push({
      id: spec.id,
      group: pg,
      worldPos: new THREE.Vector3(spec.px, 0, spec.pz),
      hitCenter: new THREE.Vector3(spec.px, 5.5, spec.pz),
      facadeMat: palaceMat,
      presidentGroup: presGroup,
      guardPosts: [
        { pos: [spec.px - 4.5, 0.04, spec.pz + 14.5], role: 'infantry' },
        { pos: [spec.px + 4.5, 0.04, spec.pz + 14.5], role: 'infantry' },
        { pos: [spec.px - 10, 0.04, spec.pz + 7], role: 'sniper' },
      ],
    });
  }

  // C. FOUR DESTROYABLE STRATEGIC INFRASTRUCTURE FACILITIES
  const infraRigs: InfraRig[] = [];

  // 1. Power Plant (x=-102, z=-56)
  {
    const g = new THREE.Group();
    g.position.set(-102, 0, -56);
    const mat = new THREE.MeshStandardMaterial({ color: 0x8b8e94, roughness: 0.72 });
    const hall = new THREE.Mesh(new THREE.BoxGeometry(16, 8, 12), mat);
    hall.position.set(0, 4, 0);
    g.add(hall);
    for (const cx of [-4.5, 4.5]) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.2, 16, 12), mat);
      stack.position.set(cx, 8, -4);
      g.add(stack);
    }
    if (sketchfabRegistry) {
      void sketchfabRegistry.attachToGroup('power_plant', g);
    }
    group.add(g);
    infraRigs.push({ id: 'power_plant', group: g, worldPos: g.position.clone(), radius: 14, bodyMat: mat });
  }

  // 2. Strategic Comms & Radar Complex (x=74, z=-166)
  {
    const g = new THREE.Group();
    g.position.set(74, 0, -166);
    const mat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.55 });
    const bunker = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 12), mat);
    bunker.position.y = 3;
    g.add(bunker);
    const dishTower = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.4, 15, 8), darkSteelMat);
    dishTower.position.y = 10.5;
    g.add(dishTower);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(3.4, 14, 10), whiteDomeMat);
    dish.position.y = 18.5;
    g.add(dish);
    if (sketchfabRegistry) {
      void sketchfabRegistry.attachToGroup('comms_radar', g);
    }
    group.add(g);
    infraRigs.push({ id: 'comms_radar', group: g, worldPos: g.position.clone(), radius: 11, bodyMat: mat });
  }

  // 3. Fuel & Munitions Depot (x=-104, z=-152)
  {
    const g = new THREE.Group();
    g.position.set(-104, 0, -152);
    const mat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.45, metalness: 0.35 });
    for (const [fx, fz] of [
      [-4.2, -3.5],
      [4.2, -3.5],
      [-4.2, 3.5],
      [4.2, 3.5],
    ]) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 6.2, 14), mat);
      tank.position.set(fx, 3.1, fz);
      g.add(tank);
    }
    if (sketchfabRegistry) {
      void sketchfabRegistry.attachToGroup('fuel_depot', g);
    }
    group.add(g);
    infraRigs.push({ id: 'fuel_depot', group: g, worldPos: g.position.clone(), radius: 13, bodyMat: mat });
  }

  // 4. Coastal Highway & Port Bridge (x=142, z=-72) + Walkable West Ramp & Carrier Gangway Ramp
  {
    const g = new THREE.Group();
    g.position.set(142, 0, -72);
    const mat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.82 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(36, 1.4, 12), asphaltMat);
    deck.position.y = 4.2;
    g.add(deck);
    for (const px of [-12, 0, 12]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.4, 6.5, 9), mat);
      pier.position.set(px, 1.2, 0);
      g.add(pier);
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.1, 14, 1.1), mat);
      pylon.position.set(px, 11, -5.2);
      g.add(pylon);
    }
    if (sketchfabRegistry) {
      void sketchfabRegistry.attachToGroup('coastal_bridge', g);
    }
    group.add(g);
    infraRigs.push({ id: 'coastal_bridge', group: g, worldPos: g.position.clone(), radius: 15, bodyMat: mat });

    // West Approach Ramp (x=118..126, y=0.04..4.9) connecting Coastal Quay Avenue smoothly to Bridge Deck
    const westRampLen = Math.hypot(8, 4.86);
    const westRampAng = Math.atan2(4.86, 8);
    const westRamp = new THREE.Mesh(new THREE.BoxGeometry(westRampLen, 0.7, 9.2), asphaltMat);
    westRamp.position.set(122, 2.47, -72);
    westRamp.rotation.z = westRampAng;
    westRamp.receiveShadow = true;
    group.add(westRamp);

    // East Coastal Pier + Steel Gangway Ramp (x=160..209, y=4.9..8.3) climbing onto Aircraft Carrier Deck
    const gangLen = Math.hypot(49, 3.4);
    const gangAng = Math.atan2(3.4, 49);
    const gangDeck = new THREE.Mesh(new THREE.BoxGeometry(gangLen, 0.75, 8.6), asphaltMat);
    gangDeck.position.set(184.5, 6.25, -72);
    gangDeck.rotation.z = gangAng;
    gangDeck.receiveShadow = true;
    group.add(gangDeck);
    for (const rz of [-76.0, -68.0]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(gangLen, 0.9, 0.2), darkSteelMat);
      rail.position.set(184.5, 7.05, rz);
      rail.rotation.z = gangAng;
      group.add(rail);
    }
    for (const px of [174, 192]) {
      const seaPiling = new THREE.Mesh(new THREE.BoxGeometry(2.2, 8.5, 7.5), mat);
      seaPiling.position.set(px, 3.0, -72);
      group.add(seaPiling);
    }
  }

  // D. NAVAL FLEET (Aircraft Carrier + 2 Guided-Missile Battleships/Destroyers in Eastern Sea)
  const navalRadarRotators: THREE.Object3D[] = [];
  const navalMuzzles: THREE.Object3D[] = [];
  const navalHullMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.45 });

  // Large Aircraft Carrier (x=226, z=-88) — Sea Base for Unified Flagship Jets (F-IQ22)
  const carrierGroup = new THREE.Group();
  carrierGroup.position.set(226, 0.3, -88);
  const cHull = new THREE.Mesh(new THREE.BoxGeometry(28, 7.6, 108), navalHullMat);
  cHull.position.y = 3.2;
  cHull.castShadow = true;
  cHull.receiveShadow = true;
  carrierGroup.add(cHull);
  const cBow = new THREE.Mesh(
    new THREE.ConeGeometry(14, 18, 4).rotateY(Math.PI / 4).rotateX(-Math.PI / 2),
    navalHullMat,
  );
  cBow.scale.set(1, 0.42, 1);
  cBow.position.set(0, 3.4, -62);
  carrierGroup.add(cBow);
  const cDeck = new THREE.Mesh(new THREE.BoxGeometry(34, 1.2, 114), asphaltMat);
  cDeck.position.y = 7.4;
  cDeck.receiveShadow = true;
  carrierGroup.add(cDeck);
  for (let zd = -48; zd <= 48; zd += 12) {
    const cd = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 5.8), dashMat);
    cd.rotation.x = -Math.PI / 2;
    cd.position.set(-2, 8.05, zd);
    carrierGroup.add(cd);
  }
  const deckAmberMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
  const deckCyanMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  for (let zd = -48; zd <= 48; zd += 16) {
    const portLight = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.25, 1.1), deckAmberMat);
    portLight.position.set(-15.5, 8.1, zd);
    carrierGroup.add(portLight);
    const stbdLight = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.25, 1.1), deckCyanMat);
    stbdLight.position.set(15.5, 8.1, zd);
    carrierGroup.add(stbdLight);
  }
  for (const awz of [-38, -32, -26]) {
    const wire = new THREE.Mesh(new THREE.BoxGeometry(20, 0.12, 0.24), darkSteelMat);
    wire.position.set(-2, 8.06, awz);
    carrierGroup.add(wire);
  }
  const cIsland = new THREE.Mesh(new THREE.BoxGeometry(6.8, 11.5, 22), navalHullMat);
  cIsland.position.set(11.5, 13.8, 6);
  cIsland.castShadow = true;
  carrierGroup.add(cIsland);
  const cBridgeWin = new THREE.Mesh(new THREE.BoxGeometry(7.1, 1.8, 7.6), glassMat);
  cBridgeWin.position.set(11.5, 17.6, 1.5);
  carrierGroup.add(cBridgeWin);
  const cRadar = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.8, 0.6), whiteDomeMat);
  cRadar.position.set(11.5, 21.0, 6);
  carrierGroup.add(cRadar);
  navalRadarRotators.push(cRadar);
  const carrierMast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 7.2, 6), darkSteelMat);
  carrierMast.position.set(11.5, 23.0, 10.5);
  carrierGroup.add(carrierMast);
  const carrierFlagMat = new THREE.MeshStandardMaterial({
    map: textures.iraqiFlagTex,
    roughness: 0.48,
    side: THREE.DoubleSide,
  });
  const carrierFlag = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.2), carrierFlagMat);
  carrierFlag.position.set(11.5, 25.0, 12.6);
  carrierFlag.rotation.y = Math.PI / 2;
  carrierGroup.add(carrierFlag);
  // Carrier CIWS Phalanx Point-Defense Turrets + LSO Control Station + Ordnance Carts
  for (const [px, pz] of [
    [-16.2, -32],
    [16.2, 34],
  ] as Array<[number, number]>) {
    const ciwsBase = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 1.8, 10), darkSteelMat);
    ciwsBase.position.set(px, 8.8, pz);
    carrierGroup.add(ciwsBase);
    const ciwsDome = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 1.9, 10), whiteDomeMat);
    ciwsDome.position.set(px, 10.3, pz);
    carrierGroup.add(ciwsDome);
  }
  const lsoCabin = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 3.6), darkSteelMat);
  lsoCabin.position.set(-15.8, 9.1, 44);
  carrierGroup.add(lsoCabin);

  // Two Parked Assault Transport Helicopters & Two Deck Supply Carts on Aft Carrier Deck
  for (const [hx, hz, hRot] of [
    [-9.5, 22, -0.35],
    [8.2, -18, 0.28],
  ] as Array<[number, number, number]>) {
    const heli = new THREE.Group();
    heli.position.set(hx, 8.05, hz);
    heli.rotation.y = hRot;
    const hBody = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.7, 6.4), darkSteelMat);
    hBody.position.y = 1.05;
    heli.add(hBody);
    const hBoom = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 4.5), darkSteelMat);
    hBoom.position.set(0, 1.25, -4.8);
    heli.add(hBoom);
    const hRotor = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.1, 0.35), concreteMat);
    hRotor.position.set(0, 2.1, 0.2);
    heli.add(hRotor);
    const hRotorCross = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.1, 9.2), concreteMat);
    hRotorCross.position.set(0, 2.1, 0.2);
    heli.add(hRotorCross);
    carrierGroup.add(heli);
  }
  for (const [cx, cz] of [
    [6.5, 28],
    [-11.5, -6],
  ] as Array<[number, number]>) {
    const cart = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.95, 3.8), deckAmberMat);
    cart.position.set(cx, 8.5, cz);
    carrierGroup.add(cart);
  }

  // Boarding Ramp Pad on Port Side of Carrier connected to Coastal Pier Bridge
  const carrierGangPad = new THREE.Mesh(new THREE.BoxGeometry(10, 1.1, 14), concreteMat);
  carrierGangPad.position.set(-18.5, 7.3, 16);
  carrierGroup.add(carrierGangPad);

  if (sketchfabRegistry) {
    void sketchfabRegistry.attachToGroup('aircraft_carrier', carrierGroup, {
      yOffset: 7.4,
    });
  }
  mergeStaticMeshesByMaterial(
    carrierGroup,
    new Set<THREE.Object3D>([cRadar, carrierFlag]),
  );
  group.add(carrierGroup);
  const carrierDeckOrigin = new THREE.Vector3(224, 9.2, -46);

  // Amphibious Troop Landing Barge / Hovercraft (LCAC) moored near Carrier & Pier (x=201, z=-120)
  {
    const lcac = new THREE.Group();
    lcac.position.set(201, 0.35, -120);
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(13.5, 2.1, 24), tireMat);
    skirt.position.y = 0.85;
    lcac.add(skirt);
    const wellDeck = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.6, 21.5), concreteMat);
    wellDeck.position.y = 2.05;
    lcac.add(wellDeck);
    const cabinL = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.6, 9), navalHullMat);
    cabinL.position.set(-4.6, 3.3, 3);
    lcac.add(cabinL);
    const cabinR = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.6, 9), navalHullMat);
    cabinR.position.set(4.6, 3.3, 3);
    lcac.add(cabinR);
    group.add(lcac);
  }

  // Three Guided-Missile Destroyers / Frigates Escorting Carrier Strike Group
  for (const [sx, sz] of [
    [182, -26],
    [188, -154],
    [252, -202],
  ]) {
    const ship = new THREE.Group();
    ship.position.set(sx, 0.1, sz);
    const hull = new THREE.Mesh(new THREE.BoxGeometry(10.5, 4.8, 44), navalHullMat);
    hull.position.y = 2.0;
    ship.add(hull);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(5.2, 12, 4).rotateY(Math.PI / 4).rotateX(-Math.PI / 2), navalHullMat);
    bow.scale.set(1, 0.45, 1);
    bow.position.set(0, 2.2, -27);
    ship.add(bow);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(7.2, 6.2, 14), navalHullMat);
    bridge.position.set(0, 7.2, 2);
    ship.add(bridge);
    const sRad = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.2, 0.5), whiteDomeMat);
    sRad.position.set(0, 11.4, 2);
    ship.add(sRad);
    navalRadarRotators.push(sRad);
    // VLS Missile Launcher Cells
    const shipMuzzles: THREE.Object3D[] = [];
    for (const vz of [-10, -14]) {
      const muzzle = new THREE.Object3D();
      muzzle.position.set(0, 5.2, vz);
      ship.add(muzzle);
      navalMuzzles.push(muzzle);
      shipMuzzles.push(muzzle);
    }
    if (sketchfabRegistry) {
      void sketchfabRegistry.attachToGroup('naval_destroyer', ship, {
        preserveChildren: shipMuzzles,
      });
    }
    group.add(ship);
  }

  // 6. TACTICAL AIR-DEFENSE BATTERIES (Flanking Roads + Behind Mountains)
  const radome = new THREE.Group();
  radome.position.set(-72, 0, -68);
  const rBase = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.9, 13, 10), concreteMat);
  rBase.position.y = 6.5;
  radome.add(rBase);
  const rBall = new THREE.Mesh(
    new THREE.SphereGeometry(3.6, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.radomePanels, roughness: 0.35 }),
  );
  rBall.position.y = 16.5;
  radome.add(rBall);
  if (sketchfabRegistry) {
    void sketchfabRegistry.attachToGroup('comms_radar', radome);
  }
  group.add(radome);

  // Phased-Array Radar Mast
  const radarTower = new THREE.Group();
  radarTower.position.set(66, 0, -148);
  const rtPed = new THREE.Mesh(new THREE.BoxGeometry(5.2, 8.4, 5.2), concreteMat);
  rtPed.position.y = 4.2;
  radarTower.add(rtPed);
  const radarRotator = new THREE.Group();
  radarRotator.position.y = 12.2;
  const rHousing = new THREE.Mesh(new THREE.BoxGeometry(7.2, 5.6, 1.0), cnOliveMat);
  radarRotator.add(rHousing);
  const rFace = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, 4.8),
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.radarGrid, roughness: 0.36 }),
  );
  rFace.position.z = 0.55;
  radarRotator.add(rFace);
  radarTower.add(radarRotator);
  if (sketchfabRegistry) {
    void sketchfabRegistry.attachToGroup('comms_radar', radarTower);
  }
  group.add(radarTower);

  const patriotMuzzles: THREE.Object3D[] = [];
  const patriotRack = new THREE.Group();
  const patriotElevPivot = new THREE.Group();
  const thaadMuzzles: THREE.Object3D[] = [];
  const s400Muzzles: THREE.Object3D[] = [];
  let s400RadarRotator = new THREE.Group();
  const hq9Muzzles: THREE.Object3D[] = [];
  const hqSamMuzzles: THREE.Object3D[] = [];
  const hqSamRigs: THREE.Group[] = [];
  const ciwsTurrets: WorldDefenseBatteries['ciwsTurrets'] = [];

  if (CITY_AIR_DEFENSE_ENABLED) {
    // A. US Patriot Battery
    const patriotGroup = new THREE.Group();
    patriotGroup.position.set(...STRATEGIC_SAM_POSITIONS.patriot);
    patriotGroup.rotation.y = -0.3;
    const trailer = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.7, 9.4), usTanMat);
    trailer.position.y = 1.2;
    patriotGroup.add(trailer);
    patriotRack.position.set(0, 2.4, -0.6);
    patriotElevPivot.rotation.x = 0.62;
    for (const [cx, cy] of [
      [-0.85, 0.6],
      [0.85, 0.6],
      [-0.85, 1.75],
      [0.85, 1.75],
    ]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.92, 6.0), usTanMat);
      box.position.set(cx, cy, -0.4);
      patriotElevPivot.add(box);
      const muzzle = new THREE.Object3D();
      muzzle.position.set(cx, cy, -3.7);
      patriotElevPivot.add(muzzle);
      patriotMuzzles.push(muzzle);
    }
    patriotRack.add(patriotElevPivot);
    patriotGroup.add(patriotRack);
    if (sketchfabRegistry) {
      void sketchfabRegistry.attachToGroup('sam_patriot', patriotGroup, {
        preserveChildren: patriotMuzzles,
      });
    }
    group.add(patriotGroup);

    // B. US THAAD Battery
    const thaad = build8x8MilitaryTruckBase(darkSteelMat, usTanMat, tireMat, glassMat, 11.2);
    thaad.position.set(...STRATEGIC_SAM_POSITIONS.thaad);
    thaad.rotation.y = -0.22;
    const pod = new THREE.Group();
    pod.position.set(0, 2.35, -1.4);
    pod.rotation.x = 0.88;
    for (let col = 0; col < 4; col++) {
      const tx = -1.05 + col * 0.7;
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 6.2, 10).rotateX(Math.PI / 2), usTanMat);
      tube.position.set(tx, 0.85, -0.4);
      pod.add(tube);
      const muzzle = new THREE.Object3D();
      muzzle.position.set(tx, 0.85, -3.8);
      pod.add(muzzle);
      thaadMuzzles.push(muzzle);
    }
    thaad.add(pod);
    if (sketchfabRegistry) {
      void sketchfabRegistry.attachToGroup('sam_patriot', thaad, {
        preserveChildren: thaadMuzzles,
        tintHex: 0xc2b280,
      });
    }
    group.add(thaad);

    // C. Russian S-400 Vertical TEL
    const s400 = build8x8MilitaryTruckBase(darkSteelMat, ruOliveMat, tireMat, glassMat, 12.0);
    s400.position.set(...STRATEGIC_SAM_POSITIONS.s400);
    s400.rotation.y = 0.22;
    const vertFrame = new THREE.Group();
    vertFrame.position.set(0, 2.2, -3.4);
    for (const tx of [-1.05, -0.35, 0.35, 1.05]) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.4, 8.2, 12), ruOliveMat);
      tube.position.set(tx, 4.1, 0);
      vertFrame.add(tube);
      const muzzle = new THREE.Object3D();
      muzzle.position.set(tx, 8.3, 0);
      vertFrame.add(muzzle);
      s400Muzzles.push(muzzle);
    }
    s400.add(vertFrame);
    if (sketchfabRegistry) {
      void sketchfabRegistry.attachToGroup('sam_s400', s400, {
        preserveChildren: s400Muzzles,
      });
    }
    group.add(s400);

    const mast = new THREE.Group();
    mast.position.set(STRATEGIC_SAM_POSITIONS.s400[0] + 7, 0.04, STRATEGIC_SAM_POSITIONS.s400[2] - 4);
    const mTower = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.75, 11, 8), ruOliveMat);
    mTower.position.y = 5.5;
    mast.add(mTower);
    s400RadarRotator = new THREE.Group();
    s400RadarRotator.position.y = 11.4;
    const dish = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.4, 0.5), ruOliveMat);
    s400RadarRotator.add(dish);
    mast.add(s400RadarRotator);
    group.add(mast);

    // D. Chinese HQ-9 Vertical TEL
    const hq9 = build8x8MilitaryTruckBase(darkSteelMat, cnOliveMat, tireMat, glassMat, 11.6);
    hq9.position.set(...STRATEGIC_SAM_POSITIONS.hq9);
    hq9.rotation.y = 0.3;
    const vertRack = new THREE.Group();
    vertRack.position.set(0, 2.15, -3.1);
    for (const [tx, tz] of [
      [-0.75, -0.5],
      [0.75, -0.5],
      [-0.75, 0.5],
      [0.75, 0.5],
    ]) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 7.6, 12), cnOliveMat);
      tube.position.set(tx, 3.8, tz);
      vertRack.add(tube);
      const muzzle = new THREE.Object3D();
      muzzle.position.set(tx, 7.7, tz);
      vertRack.add(muzzle);
      hq9Muzzles.push(muzzle);
    }
    hq9.add(vertRack);
    if (sketchfabRegistry) {
      void sketchfabRegistry.attachToGroup('sam_hq9', hq9, {
        preserveChildren: hq9Muzzles,
      });
    }
    group.add(hq9);

    // D2. HQ SAMs
    for (const [hx, hy, hz] of STRATEGIC_SAM_POSITIONS.hqAirDefense) {
      const samBase = new THREE.Group();
      samBase.position.set(hx, hy, hz);
      const pad = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.6, 4.6), concreteMat);
      pad.position.y = 0.3;
      samBase.add(pad);
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.45, 2.2, 10), darkSteelMat);
      pedestal.position.y = 1.65;
      samBase.add(pedestal);
      const quadPod = new THREE.Group();
      quadPod.position.y = 2.85;
      const podMuzzles: THREE.Object3D[] = [];
      for (const [tx, tz] of [
        [-0.65, -0.65],
        [0.65, -0.65],
        [-0.65, 0.65],
        [0.65, 0.65],
      ]) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 5.2, 10), cnOliveMat);
        tube.position.set(tx, 2.6, tz);
        quadPod.add(tube);
        const muzzle = new THREE.Object3D();
        muzzle.position.set(tx, 5.3, tz);
        quadPod.add(muzzle);
        hqSamMuzzles.push(muzzle);
        podMuzzles.push(muzzle);
      }
      samBase.add(quadPod);
      if (sketchfabRegistry) {
        void sketchfabRegistry.attachToGroup('sam_hq9', samBase, {
          preserveChildren: [pad, ...podMuzzles],
          extraScale: 0.65,
        });
      }
      group.add(samBase);
      hqSamRigs.push(quadPod);
    }

    // E. CIWS Turrets
    for (const [cx, cz] of STRATEGIC_SAM_POSITIONS.ciws.map(([x, , z]) => [x, z] as [number, number])) {
      const base = new THREE.Group();
      base.position.set(cx, 0.04, cz);
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.6, 2.4, 12), concreteMat);
      pedestal.position.y = 1.2;
      base.add(pedestal);

      const yawGroup = new THREE.Group();
      yawGroup.position.y = 2.38;
      const domeBody = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.72, 1.55, 12), whiteDomeMat);
      domeBody.position.y = 0.78;
      yawGroup.add(domeBody);
      const domeCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.66, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
        whiteDomeMat,
      );
      domeCap.position.y = 1.55;
      yawGroup.add(domeCap);

      const pitchGroup = new THREE.Group();
      pitchGroup.position.set(0, 0.82, -0.5);
      const barrelCluster = new THREE.Group();
      barrelCluster.position.set(0, 0, -0.5);
      for (let b = 0; b < 6; b++) {
        const ang = (b / 6) * Math.PI * 2;
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.1, 6), darkSteelMat);
        br.rotation.x = Math.PI / 2;
        br.position.set(Math.cos(ang) * 0.12, Math.sin(ang) * 0.12, -1.05);
        barrelCluster.add(br);
      }
      pitchGroup.add(barrelCluster);
      const muzzle = new THREE.Object3D();
      muzzle.position.set(0, 0, -2.2);
      pitchGroup.add(muzzle);
      yawGroup.add(pitchGroup);
      if (sketchfabRegistry) {
        void sketchfabRegistry.attachToGroup('sam_ciws', yawGroup, {
          preserveChildren: [muzzle],
          yOffset: -0.4,
        });
      }
      base.add(yawGroup);
      group.add(base);
      ciwsTurrets.push({ yawGroup, pitchGroup, barrelCluster, muzzle });
    }
  }

  // 7. AIRBASE RUNWAY & PARKED FLYABLE JETS (Stealth Jet + Russian Fighter)
  const runwayGroup = new THREE.Group();
  const runwayDeck = new THREE.Mesh(new THREE.PlaneGeometry(16, 210), asphaltMat);
  runwayDeck.rotation.x = -Math.PI / 2;
  runwayDeck.position.set(78, 0.04, -72);
  runwayDeck.receiveShadow = true;
  runwayGroup.add(runwayDeck);

  const stripeMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  for (let z = 20; z >= -165; z -= 14) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 6.2), stripeMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(78, 0.06, z);
    runwayGroup.add(dash);
  }
  mergeStaticMeshesByMaterial(runwayGroup);
  group.add(runwayGroup);

  const catapultParked = buildPlayerJetMesh('stealth_jet', textures.iraqiFlagTex, sketchfabRegistry).group;
  catapultParked.position.set(224, 9.05, -46);
  catapultParked.rotation.y = 0;
  catapultParked.scale.setScalar(0.86);
  group.add(catapultParked);

  const deckStandbyParked = buildPlayerJetMesh('stealth_jet', textures.iraqiFlagTex, sketchfabRegistry).group;
  deckStandbyParked.position.set(234, 9.05, -104);
  deckStandbyParked.rotation.y = 0.34;
  deckStandbyParked.scale.setScalar(0.84);
  group.add(deckStandbyParked);

  const deckRearParked = buildPlayerJetMesh('stealth_jet', textures.iraqiFlagTex, sketchfabRegistry).group;
  deckRearParked.position.set(217, 9.05, -118);
  deckRearParked.rotation.y = -0.22;
  deckRearParked.scale.setScalar(0.84);
  group.add(deckRearParked);

  const runwayStealthJet = buildPlayerJetMesh('stealth_jet', textures.iraqiFlagTex, sketchfabRegistry).group;
  runwayStealthJet.position.set(...RUNWAY_STEALTH_BOMBER_POS);
  runwayStealthJet.rotation.y = 0;
  runwayStealthJet.scale.setScalar(0.95);
  group.add(runwayStealthJet);

  const parkedJets: Record<PlayerJetType, THREE.Group> = {
    stealth_jet: catapultParked,
    ru_jet: deckStandbyParked,
  };

  // 7b. IRAQ INTERNATIONAL AIRPORT (مطار العراق الدولي) + FLYABLE 'IRAQ AIR' PASSENGER AIRLINER + WAITING RECEPTION MOTORCADE
  const iraqAirportGroup = new THREE.Group();
  const airlinerRig = new THREE.Group();
  {
    const [rx, , rz] = IRAQ_AIRPORT_SPEC.runwayCenter;
    const [ax, , az] = IRAQ_AIRPORT_SPEC.apronPos;
    const [tx, , tz] = IRAQ_AIRPORT_SPEC.terminalPos;
    const [mx, , mz] = IRAQ_AIRPORT_SPEC.motorcadePos;

    const runwayPad = new THREE.Mesh(
      new THREE.PlaneGeometry(IRAQ_AIRPORT_SPEC.runwayWidth, IRAQ_AIRPORT_SPEC.runwayLength),
      asphaltMat,
    );
    runwayPad.rotation.x = -Math.PI / 2;
    runwayPad.position.set(rx, 0.03, rz);
    runwayPad.receiveShadow = true;
    iraqAirportGroup.add(runwayPad);
    for (let dz = -IRAQ_AIRPORT_SPEC.runwayLength * 0.42; dz <= IRAQ_AIRPORT_SPEC.runwayLength * 0.42; dz += 14) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 6.5), stripeMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(rx, 0.05, rz + dz);
      iraqAirportGroup.add(dash);
    }
    // Runway threshold piano-key bars & edge markers
    for (const endSign of [-1, 1]) {
      const endZ = rz + endSign * (IRAQ_AIRPORT_SPEC.runwayLength * 0.47);
      for (const kx of [-7.2, -4.4, -1.6, 1.6, 4.4, 7.2]) {
        const keyBar = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 5.2), stripeMat);
        keyBar.rotation.x = -Math.PI / 2;
        keyBar.position.set(rx + kx, 0.052, endZ);
        iraqAirportGroup.add(keyBar);
      }
    }

    const iraqApron = new THREE.Mesh(new THREE.PlaneGeometry(58, 44), concreteMat);
    iraqApron.rotation.x = -Math.PI / 2;
    iraqApron.position.set(ax, 0.035, az);
    iraqApron.receiveShadow = true;
    iraqAirportGroup.add(iraqApron);

    const iraqTaxiway = new THREE.Mesh(new THREE.PlaneGeometry(24, 14), asphaltMat);
    iraqTaxiway.rotation.x = -Math.PI / 2;
    iraqTaxiway.position.set((rx + ax) * 0.5, 0.032, az);
    iraqAirportGroup.add(iraqTaxiway);

    // Sculpted Modern International Terminal + Vaulted Concourse Canopy + Side Wings + ATC Radar Tower
    const termBody = new THREE.Mesh(new THREE.BoxGeometry(34, 7.4, 13), concreteMat);
    termBody.position.set(tx, 3.7, tz);
    iraqAirportGroup.add(termBody);
    const termRoof = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 7.2, 36, 12, 1, false, 0, Math.PI),
      darkSteelMat,
    );
    termRoof.rotation.z = Math.PI / 2;
    termRoof.scale.set(0.32, 1, 1.0);
    termRoof.position.set(tx, 7.4, tz);
    iraqAirportGroup.add(termRoof);
    for (const wingSign of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(10, 4.8, 9.5), concreteMat);
      wing.position.set(tx + wingSign * 21.5, 2.4, tz + 1.0);
      iraqAirportGroup.add(wing);
    }
    const termGlass = new THREE.Mesh(new THREE.BoxGeometry(31, 4.8, 0.4), glassMat);
    termGlass.position.set(tx, 3.7, tz - 6.55);
    iraqAirportGroup.add(termGlass);
    const canopyPortico = new THREE.Mesh(new THREE.BoxGeometry(24, 0.55, 5.2), darkSteelMat);
    canopyPortico.position.set(tx, 5.8, tz - 8.6);
    iraqAirportGroup.add(canopyPortico);
    const atcStem = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.3, 17, 10), concreteMat);
    atcStem.position.set(tx + 22, 8.5, tz - 3.5);
    iraqAirportGroup.add(atcStem);
    const atcCab = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 2.6, 3.2, 10), glassMat);
    atcCab.position.set(tx + 22, 17.8, tz - 3.5);
    iraqAirportGroup.add(atcCab);
    const atcRadome = new THREE.Mesh(new THREE.SphereGeometry(1.4, 10, 8), concreteMat);
    atcRadome.position.set(tx + 22, 20.6, tz - 3.5);
    iraqAirportGroup.add(atcRadome);

    // Waiting 3-Vehicle Multi-Part VIP SUV Reception Motorcade (chassis, wheels, tinted cabin, grille, lights)
    for (const [vx, vz, isVip] of [
      [0, 0, true],
      [-7.5, -5.0, false],
      [-7.5, 5.0, false],
    ] as Array<[number, number, boolean]>) {
      const suv = buildAirportVipSuvGroup(isVip ? darkSteelMat : usTanMat, darkSteelMat, glassMat, tireMat);
      suv.position.set(mx + vx, 0.04, mz + vz);
      iraqAirportGroup.add(suv);
    }
    mergeStaticMeshesByMaterial(iraqAirportGroup);
    group.add(iraqAirportGroup);

    // Detailed Contoured Commander Private Executive VIP Jet Rig
    const airBodyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.24, metalness: 0.32 });
    const airAccentMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.32, metalness: 0.35 });
    const airLiveryCanvas = document.createElement('canvas');
    airLiveryCanvas.width = 512;
    airLiveryCanvas.height = 128;
    const actx = airLiveryCanvas.getContext('2d');
    if (actx) {
      actx.fillStyle = '#f8fafc';
      actx.fillRect(0, 0, 512, 128);
      actx.fillStyle = '#0f766e';
      actx.fillRect(0, 82, 512, 16);
      actx.fillStyle = '#d97706';
      actx.fillRect(0, 99, 512, 7);
      actx.fillStyle = '#0f172a';
      actx.font = 'bold 42px sans-serif';
      actx.textAlign = 'center';
      actx.fillText('IRAQ VIP · الرئاسة العراقية', 256, 58);
    }
    const liveryTex = new THREE.CanvasTexture(airLiveryCanvas);
    const builtVip = buildPrivateVipJetMesh(
      airBodyMat,
      airAccentMat,
      darkSteelMat,
      glassMat,
      liveryTex,
    );
    while (builtVip.children.length > 0) {
      airlinerRig.add(builtVip.children[0]);
    }
    airlinerRig.position.set(ax - 8, 0.04, az - 4);
    airlinerRig.rotation.y = Math.PI * 0.5;
    group.add(airlinerRig);
  }

  // Commandable Allied MLRS Rocket Artillery Units stationed in Fortified Training Base Motor Pool
  const alliedMlrsUnits: MlrsRig[] = ALLIED_MLRS_STATIONS.map((st, idx) => {
    const mlrs = buildMlrsLauncherRig(
      false,
      usTanMat,
      darkSteelMat,
      tireMat,
      glassMat,
      textures.iraqiFlagTex,
      sketchfabRegistry,
    );
    mlrs.group.position.set(st[0], st[1], st[2]);
    mlrs.group.rotation.y = idx === 0 ? -0.18 : 0.18;
    group.add(mlrs.group);
    return mlrs;
  });
  const alliedMlrs = alliedMlrsUnits[0];

  // 8. SOUTHERN DESERT MEGA-BASE, 13 NATIONS, COVER BARRIERS, ISIS BLOCKS & HQ DAMAGE RIG
  const worldExtensions = buildWorldExtensions(
    group,
    textures.iraqiFlagTex,
    textures.hescoTex,
    textures.sandbagTex,
    textures.cityFacadeTex,
    () => buildPlayerJetMesh('stealth_jet', textures.iraqiFlagTex, sketchfabRegistry).group,
    sketchfabRegistry,
    textures.oceanWaveNormal,
  );
  const trainingParkedJets = worldExtensions.trainingParkedJets;
  const trainingCenters: TrainingCenterRig[] = [
    {
      id: 'west_academy',
      worldPos: new THREE.Vector3(...TRAINING_CENTER_SPECS[0].position),
      musterPos: new THREE.Vector3(...TRAINING_CENTER_SPECS[0].musterPoint),
      flagMesh: worldExtensions.desertBaseFlag,
    },
    {
      id: 'east_proving',
      worldPos: new THREE.Vector3(...TRAINING_CENTER_SPECS[1].position),
      musterPos: new THREE.Vector3(...TRAINING_CENTER_SPECS[1].musterPoint),
      flagMesh: worldExtensions.desertBaseFlag,
    },
  ];

  // 9. DIVERSE TERRAIN PROPS (Defensive Sandbag Bunkers, Natural Boulders via InstancedMesh)
  const sandbagMat = new THREE.MeshStandardMaterial({
    color: 0xa28c6c,
    map: textures.sandbagTex,
    normalMap: textures.sandbagNormal,
    roughness: 0.9,
  });
  const bunkerGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.44, 0.52, 4.1, 8).rotateZ(Math.PI / 2).translate(0, 0.34, 0.25),
    new THREE.CylinderGeometry(0.44, 0.52, 4.1, 8).rotateZ(Math.PI / 2).translate(0, 0.34, -0.25),
    new THREE.CylinderGeometry(0.4, 0.48, 3.8, 8).rotateZ(Math.PI / 2).translate(0, 0.86, 0),
    new THREE.CylinderGeometry(0.36, 0.44, 1.35, 8).rotateX(Math.PI / 2).translate(-1.85, 0.44, 0.15),
    new THREE.CylinderGeometry(0.36, 0.44, 1.35, 8).rotateX(Math.PI / 2).translate(1.85, 0.44, 0.15),
  ])!;
  const bunkerInst = new THREE.InstancedMesh(bunkerGeo, sandbagMat, 12);
  const bunkerSpots: Array<[number, number, number]> = [
    [-12, -22, 0.15],
    [12, -22, -0.15],
    [-26, -8, 0.35],
    [26, -8, -0.35],
    [-8, -50, 0],
    [8, -50, 0],
    [-46, -42, 0.4],
    [46, -42, -0.4],
    [-84, -36, 0.2],
    [84, -36, -0.2],
    [-34, -82, 0.1],
    [34, -82, -0.1],
  ];
  const bunkerMatrices: THREE.Matrix4[] = [];
  bunkerSpots.forEach(([bx, bz, rot], idx) => {
    dummy.position.set(bx, 0, bz);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bunkerInst.setMatrixAt(idx, dummy.matrix);
    bunkerMatrices.push(dummy.matrix.clone());
  });
  bunkerInst.instanceMatrix.needsUpdate = true;
  bunkerInst.computeBoundingSphere();
  group.add(bunkerInst);
  if (sketchfabRegistry) {
    void upgradeInstancedWithSketchfab(
      sketchfabRegistry,
      'sandbag_barrier',
      group,
      bunkerMatrices,
      [bunkerInst],
      6,
    );
  }

  // Tactical Northern Perimeter Hesco / Concrete Fortifications (replaces random scattered rocks)
  const hescoWallMat = new THREE.MeshStandardMaterial({
    color: 0xb5a485,
    map: textures.hescoTex,
    roughness: 0.88,
  });
  const northPerimeterInst = new THREE.InstancedMesh(new THREE.BoxGeometry(8.5, 1.9, 1.6), hescoWallMat, 12);
  const northMatrices: THREE.Matrix4[] = [];
  const permTarget = SKETCHFAB_MODELS.perimeter_wall.targetSize;
  for (let i = 0; i < 12; i++) {
    const hx = -360 + i * 38;
    const hz = -414 - (i % 2) * 8;
    dummy.position.set(hx, 0.95, hz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    northPerimeterInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(hx, 0, hz);
    dummy.scale.set(8.5 / permTarget[0], 1.9 / permTarget[1], 1.6 / permTarget[2]);
    dummy.updateMatrix();
    northMatrices.push(dummy.matrix.clone());
  }
  northPerimeterInst.instanceMatrix.needsUpdate = true;
  northPerimeterInst.computeBoundingSphere();
  group.add(northPerimeterInst);
  if (sketchfabRegistry) {
    void upgradeInstancedWithSketchfab(
      sketchfabRegistry,
      'perimeter_wall',
      group,
      northMatrices,
      [northPerimeterInst],
      2,
      0xb5a485,
    );
  }

  // 10. HIDDEN SECRET ENEMY BASES & RADAR/COMMAND BUNKERS (المواقع السرية)
  const secretSites: SecretSiteRig[] = SECRET_SITE_SPECS.map((spec) => {
    const sg = new THREE.Group();
    sg.position.set(...spec.position);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x3b3834,
      map: textures.hescoTex,
      roughness: 0.85,
      metalness: 0.15,
    });
    const bunker = new THREE.Mesh(new THREE.BoxGeometry(13, 3.6, 10), bodyMat);
    bunker.position.y = 1.8;
    bunker.castShadow = true;
    bunker.receiveShadow = true;
    sg.add(bunker);

    const camoNet = new THREE.Mesh(
      new THREE.BoxGeometry(14.5, 0.25, 11.4),
      new THREE.MeshStandardMaterial({ color: 0x3f4c35, roughness: 0.9 }),
    );
    camoNet.position.y = 3.72;
    sg.add(camoNet);

    const dishRotator = new THREE.Group();
    dishRotator.position.set(0, 4.1, 0);
    const dishMast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 2.2, 8), darkSteelMat);
    dishMast.position.y = 1.1;
    dishRotator.add(dishMast);
    const dishPlate = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.3, 0.24), darkSteelMat);
    dishPlate.position.y = 2.4;
    dishRotator.add(dishPlate);
    sg.add(dishRotator);

    const beaconMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e }),
    );
    beaconMesh.position.set(0, 7.2, 0);
    beaconMesh.visible = false;
    sg.add(beaconMesh);

    if (sketchfabRegistry) {
      void sketchfabRegistry.attachToGroup('command_base', sg, {
        yOffset: 3.8,
        tintHex: 0x3f4c35,
      });
    }
    group.add(sg);
    return {
      id: spec.id,
      group: sg,
      beaconMesh,
      dishRotator,
      bodyMat,
      worldPos: new THREE.Vector3(...spec.position),
    };
  });

  // 11. BATCHED DESERT & CITY VEGETATION (Palms, Wide Desert Acacias & Scrub Bushes via InstancedMesh)
  {
    const palmSpots: Array<[number, number, number]> = [];
    const hitsCityStructure = (px: number, pz: number) =>
      CITY_BUILDING_SPECS.some((b) => Math.abs(px - b.x) < b.w + 2.5 && Math.abs(pz - b.z) < b.d + 2.5) ||
      MOSQUE_SPECS.some((m) => Math.abs(px - m.x) < m.w + 3 && Math.abs(pz - m.z) < m.d + 3);

    // City Boulevard & Park Palms along every avenue & coastal promenade
    for (let pz = -360; pz <= 360; pz += 32) {
      if (Math.abs(pz - 6) < 28) continue;
      for (const px of [-24, 24, -108, 108, -174, -264, -354]) {
        if (!hitsCityStructure(px, pz)) {
          palmSpots.push([px, pz, 0.92 + (Math.abs(pz) % 4) * 0.1]);
        }
      }
    }
    // Iraq Airport & Coastal Quay Palms
    for (const [px, pz] of [
      [-455, 16],
      [-480, 16],
      [-510, 16],
      [-455, 42],
      [-480, 42],
      [-510, 42],
    ] as Array<[number, number]>) {
      palmSpots.push([px, pz, 1.04]);
    }
    // Outer Desert Dunes & Oasis Groves (strictly clear of Mega-Base structures & runways)
    for (let i = 0; i < 165; i++) {
      const angle = i * 2.39996;
      const dist = 420 + (i % 18) * 34;
      const dx = -205 + Math.cos(angle) * dist * 0.92;
      const dz = 710 + Math.sin(angle) * dist * 0.72;
      if (dx > 92 || dx < -720 || dz < 465 || dz > 1280) continue;
      // Avoid Mega-Base runway/apron (z=840..930) & central base yard
      if (dz >= 840 && dz <= 930 && dx >= -370 && dx <= -50) continue;
      if (Math.abs(dx - -205) < 92 && Math.abs(dz - 680) < 72) continue;
      palmSpots.push([dx, dz, 0.85 + (i % 4) * 0.16]);
    }

    if (palmSpots.length > 0) {
      const pTrunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 5.4, 6);
      const pLeafGeo = new THREE.ConeGeometry(2.45, 2.3, 7);
      const pTrunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4c35, roughness: 0.92 });
      const pLeafMat = new THREE.MeshStandardMaterial({ color: 0x2f7a3e, roughness: 0.82 });
      const pTrunkInst = new THREE.InstancedMesh(pTrunkGeo, pTrunkMat, palmSpots.length);
      const pLeafInst = new THREE.InstancedMesh(pLeafGeo, pLeafMat, palmSpots.length);
      palmSpots.forEach(([x, z, sc], idx) => {
        dummy.position.set(x, 2.7 * sc, z);
        dummy.rotation.set(0, idx * 0.7, 0);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        pTrunkInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(x, 5.8 * sc, z);
        dummy.scale.set(sc * 1.05, sc * 0.9, sc * 1.05);
        dummy.updateMatrix();
        pLeafInst.setMatrixAt(idx, dummy.matrix);
      });
      pTrunkInst.instanceMatrix.needsUpdate = true;
      pLeafInst.instanceMatrix.needsUpdate = true;
      pTrunkInst.computeBoundingSphere();
      pLeafInst.computeBoundingSphere();
      group.add(pTrunkInst, pLeafInst);
    }

    // Desert Wide-Canopy Acacia / Olive Shade Trees across desert plains & nation buffer belts
    const acaciaSpots: Array<[number, number, number]> = [];
    for (let i = 0; i < 150; i++) {
      const ang = i * 2.134;
      const ax = -260 + Math.cos(ang) * (460 + (i % 22) * 38);
      const az = 360 + Math.sin(ang) * (460 + (i % 19) * 42);
      if (ax > 95 || ax < -880) continue;
      if (ax >= -445 && ax <= 130 && az >= -460 && az <= 460) continue;
      if (ax >= -520 && ax <= 105 && az >= 455 && az <= 975) continue;
      if (Math.hypot(ax - IRAQ_AIRPORT_SPEC.runwayCenter[0], az - IRAQ_AIRPORT_SPEC.runwayCenter[2]) < 75) continue;
      acaciaSpots.push([ax, az, 0.85 + (i % 4) * 0.18]);
    }
    if (acaciaSpots.length > 0) {
      const aTrunkGeo = new THREE.CylinderGeometry(0.22, 0.36, 4.0, 6);
      const aCrownGeo = new THREE.CylinderGeometry(3.2, 1.4, 1.5, 7);
      const aTrunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.94 });
      const aCrownMat = new THREE.MeshStandardMaterial({ color: 0x3b6e35, roughness: 0.86 });
      const aTrunkInst = new THREE.InstancedMesh(aTrunkGeo, aTrunkMat, acaciaSpots.length);
      const aCrownInst = new THREE.InstancedMesh(aCrownGeo, aCrownMat, acaciaSpots.length);
      acaciaSpots.forEach(([x, z, sc], idx) => {
        dummy.position.set(x, 2.0 * sc, z);
        dummy.rotation.set(0, idx * 0.55, 0);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        aTrunkInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(x, 4.35 * sc, z);
        dummy.scale.set(sc * 1.15, sc * 0.95, sc * 1.15);
        dummy.updateMatrix();
        aCrownInst.setMatrixAt(idx, dummy.matrix);
      });
      aTrunkInst.instanceMatrix.needsUpdate = true;
      aCrownInst.instanceMatrix.needsUpdate = true;
      aTrunkInst.computeBoundingSphere();
      aCrownInst.computeBoundingSphere();
      group.add(aTrunkInst, aCrownInst);
    }

    // Batched Desert Scrub Bushes & Roadside Greenery Clumps (420 instances in 1 draw call)
    const scrubSpots: Array<[number, number, number]> = [];
    for (let i = 0; i < 420; i++) {
      const ang = i * 1.61803 * Math.PI * 2;
      const sx = -240 + Math.cos(ang) * (240 + (i % 28) * 32);
      const sz = 240 + Math.sin(ang) * (320 + (i % 25) * 38);
      if (sx > 105 || sx < -860) continue;
      if (sx >= -430 && sx <= 125 && sz >= -455 && sz <= 455) continue; // keep out of city asphalt
      if (sx >= -510 && sx <= 100 && sz >= 455 && sz <= 965) continue; // keep out of Mega-Base concrete
      if (Math.hypot(sx - IRAQ_AIRPORT_SPEC.runwayCenter[0], sz - IRAQ_AIRPORT_SPEC.runwayCenter[2]) < 62) continue;
      scrubSpots.push([sx, sz, 0.72 + (i % 5) * 0.22]);
    }
    if (scrubSpots.length > 0) {
      const scrubGeo = new THREE.DodecahedronGeometry(1.15, 0);
      const scrubMat = new THREE.MeshStandardMaterial({ color: 0x5c6b3c, roughness: 0.95 });
      const scrubInst = new THREE.InstancedMesh(scrubGeo, scrubMat, scrubSpots.length);
      scrubSpots.forEach(([x, z, sc], idx) => {
        dummy.position.set(x, 0.45 * sc, z);
        dummy.rotation.set(0, idx * 0.5, 0);
        dummy.scale.set(sc * 1.25, sc * 0.72, sc * 1.25);
        dummy.updateMatrix();
        scrubInst.setMatrixAt(idx, dummy.matrix);
      });
      scrubInst.instanceMatrix.needsUpdate = true;
      scrubInst.computeBoundingSphere();
      group.add(scrubInst);
    }
  }

  return {
    group,
    radarRotator,
    s400RadarRotator,
    navalRadarRotators,
    navalMuzzles,
    carrierDeckOrigin,
    oceanMesh,
    cityNightMat,
    cityFacadeMat,
    electricFenceMat,
    nightLightBeams,
    patriotRack,
    patriotElevPivot,
    ciwsTurrets,
    embassyTurrets,
    trainingCenters,
    trainingParkedJets,
    patriotMuzzles,
    thaadMuzzles,
    s400Muzzles,
    hq9Muzzles,
    hqSamMuzzles,
    hqSamRigs,
    alliedMlrs,
    alliedMlrsUnits,
    parkedJets,
    runwayStealthJet,
    runwayOrigin: carrierDeckOrigin.clone(),
    embassies,
    palaces,
    infraRigs,
    intelOperators,
    hqAdvisors,
    intelScreenMat,
    intelLiveMapCanvas,
    intelLiveMapCtx,
    intelLiveMapTex,
    advBallisticCanvas,
    advBallisticCtx,
    advBallisticTex,
    droneStandbyTex,
    droneFeedMat,
    hqDoors: {
      frontL: frontDoorL,
      frontR: frontDoorR,
      innerHq: innerHqDoor,
    },
    iraqMinistryDoors: {
      left: iraqMinistryDoorL,
      right: iraqMinistryDoorR,
    },
    intelBaseGate: {
      leftPivot: intelGateL,
      rightPivot: intelGateR,
      barrierArm: intelBarrierPivot,
      openProgress: 0,
    },
    cityDoors,
    commanderChair,
    hqMarbleMat,
    nukeButtonMesh,
    nukeTargetOrigin: new THREE.Vector3(0, 2, -330),
    secretSites,
    citySkyscrapers: {
      bldgInst,
      crownTowerInst,
      roofInst,
      plinthInst,
      sketchfabLayers: citySketchfabLayers,
    },
    cityHouses: {
      houseLotPadInst,
      houseWallInst,
      houseUpperInst,
      houseRoofInst,
      housePorchInst,
      houseDoorInst,
      houseDoorFrameInst,
      houseBalconyInst,
      houseAcInst,
      houseWinInst,
    },
    cityMosques: {
      mHallInst,
      mDomeInst,
      mMinaretInst,
      mSpireInst,
      sketchfabLayers: mosqueSketchfabLayers,
    },
    airlinerRig,
    iraqAirportGroup,
    bunkerPositions: bunkerSpots.map(([bx, bz]) => new THREE.Vector3(bx, 0.04, bz)),
    intelUpgradeMeshes,
    extensions: worldExtensions,
  };
}

let _enemyMlrsMats: {
  body: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  tire: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
} | null = null;

export function buildEnemyMlrsUnitRig(sketchfabRegistry?: SketchfabModelRegistry): MlrsRig {
  if (!_enemyMlrsMats) {
    _enemyMlrsMats = {
      body: new THREE.MeshStandardMaterial({ color: 0x3b2824, roughness: 0.62, metalness: 0.3 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x1e1f24, roughness: 0.42, metalness: 0.72 }),
      tire: new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.88 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x102233, roughness: 0.1, metalness: 0.9 }),
    };
  }
  return buildMlrsLauncherRig(
    true,
    _enemyMlrsMats.body,
    _enemyMlrsMats.dark,
    _enemyMlrsMats.tire,
    _enemyMlrsMats.glass,
    undefined,
    sketchfabRegistry,
  );
}

export function buildMlrsLauncherRig(
  isEnemy: boolean,
  bodyMat: THREE.Material,
  darkMat: THREE.Material,
  wheelMat: THREE.Material,
  glassMat: THREE.Material,
  iraqiFlagTex?: THREE.Texture,
  sketchfabRegistry?: SketchfabModelRegistry,
): MlrsRig {
  const group = new THREE.Group();
  const chassisGroup = build8x8MilitaryTruckBase(darkMat, bodyMat, wheelMat, glassMat, 10.2);
  group.add(chassisGroup);

  let flagPoleObj: THREE.Object3D | null = null;
  let flagMeshObj: THREE.Object3D | null = null;
  if (!isEnemy && iraqiFlagTex) {
    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 2.2, 6), darkMat);
    flagPole.position.set(-1.1, 3.85, -3.4);
    chassisGroup.add(flagPole);
    flagPoleObj = flagPole;
    const flagGeo = new THREE.PlaneGeometry(1.15, 0.65);
    flagGeo.translate(0.58, 0, 0);
    const flagMesh = new THREE.Mesh(
      flagGeo,
      new THREE.MeshStandardMaterial({ map: iraqiFlagTex, roughness: 0.45, side: THREE.DoubleSide }),
    );
    flagMesh.position.set(-1.1, 4.65, -3.4);
    chassisGroup.add(flagMesh);
    flagMeshObj = flagMesh;
  }

  const yawGroup = new THREE.Group();
  yawGroup.position.set(0, 2.25, -1.6);

  const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.6, 10), darkMat);
  yawGroup.add(turretBase);

  const pitchGroup = new THREE.Group();
  pitchGroup.position.set(0, 0.65, 0);
  pitchGroup.rotation.x = 0.52;

  const recoilGroup = new THREE.Group();

  const podFrame = new THREE.Mesh(
    new THREE.BoxGeometry(2.35, 1.45, 4.4),
    isEnemy ? darkMat : bodyMat,
  );
  podFrame.position.set(0, 0.45, -0.4);
  recoilGroup.add(podFrame);

  const muzzles: THREE.Object3D[] = [];
  const railMissiles: THREE.Object3D[] = [];
  const rocketCapGeo = new THREE.ConeGeometry(0.145, 0.52, 8).rotateX(-Math.PI / 2);
  const rocketCapMat = new THREE.MeshStandardMaterial({
    color: isEnemy ? 0x991b1b : 0xe2e8f0,
    roughness: 0.35,
    metalness: 0.45,
  });
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const rx = -0.78 + col * 0.52;
      const ry = 0.15 + row * 0.56;
      const tube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.17, 0.18, 4.5, 8).rotateX(Math.PI / 2),
        darkMat,
      );
      tube.position.set(rx, ry, -0.45);
      recoilGroup.add(tube);

      const cap = new THREE.Mesh(rocketCapGeo, rocketCapMat);
      cap.position.set(rx, ry, -2.62);
      recoilGroup.add(cap);
      railMissiles.push(cap);

      const muzzle = new THREE.Object3D();
      muzzle.position.set(rx, ry, -2.85);
      recoilGroup.add(muzzle);
      muzzles.push(muzzle);
    }
  }

  pitchGroup.add(recoilGroup);
  yawGroup.add(pitchGroup);
  chassisGroup.add(yawGroup);
  if (sketchfabRegistry) {
    const preserve = [...muzzles, ...railMissiles];
    if (flagPoleObj) preserve.push(flagPoleObj);
    if (flagMeshObj) preserve.push(flagMeshObj);
    void sketchfabRegistry.attachToGroup('mlrs_launcher', chassisGroup, {
      preserveChildren: preserve,
      tintHex: isEnemy ? 0x452d27 : 0x8f8368,
    });
  }
  return {
    group,
    chassisGroup,
    yawGroup,
    pitchGroup,
    recoilGroup,
    muzzles,
    railMissiles,
    reloadTimers: railMissiles.map(() => 0),
  };
}

let _sharedSoldierAssets: {
  legGeo: THREE.BufferGeometry;
  bootGeo: THREE.BoxGeometry;
  chestGeo: THREE.BufferGeometry;
  plateGeo: THREE.BoxGeometry;
  armGeo: THREE.BufferGeometry;
  headGeo: THREE.SphereGeometry;
  helmetGeo: THREE.SphereGeometry;
  beretGeo: THREE.CylinderGeometry;
  rifleGeo: THREE.BufferGeometry;
  sniperGeo: THREE.BufferGeometry;
  rpgGeo: THREE.BufferGeometry;
  shoulderPatchGeo: THREE.BoxGeometry;
  chestPatchGeo: THREE.PlaneGeometry;
  helmetPatchGeo: THREE.PlaneGeometry;
  flagPoleGeo: THREE.CylinderGeometry;
  flagBannerGeo: THREE.PlaneGeometry;
  allyBodyMat: THREE.MeshStandardMaterial;
  allySniperMat: THREE.MeshStandardMaterial;
  pmfBodyMat: THREE.MeshStandardMaterial;
  ctuBodyMat: THREE.MeshStandardMaterial;
  guardBodyMat: THREE.MeshStandardMaterial;
  commanderBodyMat: THREE.MeshStandardMaterial;
  intlIntelBodyMat: THREE.MeshStandardMaterial;
  enemyBodyMat: THREE.MeshStandardMaterial;
  embassySecBodyMat: THREE.MeshStandardMaterial;
  nationRegBodyMat: THREE.MeshStandardMaterial;
  sleeperBodyMat: THREE.MeshStandardMaterial;
  allyVestMat: THREE.MeshStandardMaterial;
  enemyVestMat: THREE.MeshStandardMaterial;
  sleeperVestMat: THREE.MeshStandardMaterial;
  gearMat: THREE.MeshStandardMaterial;
  skinMat: THREE.MeshStandardMaterial;
  allyHelmetMat: THREE.MeshStandardMaterial;
  ctuHelmetMat: THREE.MeshStandardMaterial;
  guardBeretMat: THREE.MeshStandardMaterial;
  commanderCapMat: THREE.MeshStandardMaterial;
  intlIntelCapMat: THREE.MeshStandardMaterial;
  enemyHelmetMat: THREE.MeshStandardMaterial;
  embassySecCapMat: THREE.MeshStandardMaterial;
  nationRegHelmetMat: THREE.MeshStandardMaterial;
  sleeperBeretMat: THREE.MeshStandardMaterial;
  iraqiFlagMat: THREE.MeshStandardMaterial;
  pmfFlagMat: THREE.MeshStandardMaterial;
  ctuFlagMat: THREE.MeshStandardMaterial;
  intlIntelFlagMat: THREE.MeshStandardMaterial;
  blackFlagMat: THREE.MeshStandardMaterial;
} | null = null;

function getSharedSoldierAssets(
  iraqiFlagTex?: THREE.Texture,
  blackFlagTex?: THREE.Texture,
  fabricNorm?: THREE.Texture,
  metalNorm?: THREE.Texture,
) {
  if (_sharedSoldierAssets) {
    if (iraqiFlagTex && _sharedSoldierAssets.iraqiFlagMat.map !== iraqiFlagTex) {
      _sharedSoldierAssets.iraqiFlagMat.map = iraqiFlagTex;
      _sharedSoldierAssets.iraqiFlagMat.needsUpdate = true;
    }
    if (blackFlagTex && _sharedSoldierAssets.blackFlagMat.map !== blackFlagTex) {
      _sharedSoldierAssets.blackFlagMat.map = blackFlagTex;
      _sharedSoldierAssets.blackFlagMat.needsUpdate = true;
    }
    if (fabricNorm && !_sharedSoldierAssets.allyBodyMat.normalMap) {
      for (const m of [
        _sharedSoldierAssets.allyBodyMat,
        _sharedSoldierAssets.allySniperMat,
        _sharedSoldierAssets.pmfBodyMat,
        _sharedSoldierAssets.ctuBodyMat,
        _sharedSoldierAssets.guardBodyMat,
        _sharedSoldierAssets.commanderBodyMat,
        _sharedSoldierAssets.intlIntelBodyMat,
        _sharedSoldierAssets.enemyBodyMat,
        _sharedSoldierAssets.embassySecBodyMat,
        _sharedSoldierAssets.nationRegBodyMat,
        _sharedSoldierAssets.sleeperBodyMat,
        _sharedSoldierAssets.allyVestMat,
        _sharedSoldierAssets.enemyVestMat,
        _sharedSoldierAssets.sleeperVestMat,
      ]) {
        m.normalMap = fabricNorm;
        m.normalScale.set(0.32, 0.32);
        m.needsUpdate = true;
      }
    }
    if (metalNorm && !_sharedSoldierAssets.gearMat.normalMap) {
      _sharedSoldierAssets.gearMat.normalMap = metalNorm;
      _sharedSoldierAssets.gearMat.normalScale.set(0.3, 0.3);
      _sharedSoldierAssets.gearMat.needsUpdate = true;
    }
    return _sharedSoldierAssets;
  }
  const legGeo = new THREE.CylinderGeometry(0.075, 0.068, 0.74, 8);
  legGeo.translate(0, -0.37, 0);
  const flagBannerGeo = new THREE.PlaneGeometry(0.84, 0.46, 4, 1);
  flagBannerGeo.translate(0.42, 0, 0);
  const soldierChestGeo = new THREE.CylinderGeometry(0.22, 0.18, 0.56, 10);
  soldierChestGeo.scale(1.05, 1.0, 0.65);
  const rifleMerged = mergeGeometries([
    new THREE.BoxGeometry(0.065, 0.12, 0.42).translate(0, 0, 0.12),
    new THREE.BoxGeometry(0.055, 0.14, 0.24).translate(0, -0.04, 0.42),
    new THREE.CylinderGeometry(0.02, 0.024, 0.55, 6).rotateX(Math.PI / 2).translate(0, 0.02, -0.34),
    new THREE.BoxGeometry(0.045, 0.16, 0.08).rotateX(0.25).translate(0, -0.11, -0.05),
    new THREE.CylinderGeometry(0.022, 0.022, 0.16, 6).rotateX(Math.PI / 2).translate(0, 0.085, 0.06),
  ])!;
  const sniperMerged = mergeGeometries([
    new THREE.BoxGeometry(0.07, 0.13, 0.52).translate(0, 0, 0.14),
    new THREE.BoxGeometry(0.055, 0.15, 0.28).translate(0, -0.04, 0.48),
    new THREE.CylinderGeometry(0.018, 0.024, 0.92, 6).rotateX(Math.PI / 2).translate(0, 0.02, -0.54),
    new THREE.CylinderGeometry(0.028, 0.028, 0.26, 6).rotateX(Math.PI / 2).translate(0, 0.095, 0.04),
  ])!;
  const rpgMerged = mergeGeometries([
    // Main RPG-7 launch tube + flared rear exhaust + wooden heat guard + tapered PG-7V warhead
    new THREE.CylinderGeometry(0.042, 0.042, 1.18, 8).rotateX(Math.PI / 2).translate(0, 0.02, 0.05),
    new THREE.CylinderGeometry(0.058, 0.04, 0.22, 8).rotateX(Math.PI / 2).translate(0, 0.02, 0.68),
    new THREE.CylinderGeometry(0.05, 0.05, 0.42, 8).rotateX(Math.PI / 2).translate(0, 0.02, -0.1),
    new THREE.ConeGeometry(0.072, 0.28, 8).rotateX(-Math.PI / 2).translate(0, 0.02, -0.68),
    new THREE.BoxGeometry(0.04, 0.16, 0.06).translate(0, -0.08, -0.12),
  ])!;
  const normScale = new THREE.Vector2(0.32, 0.32);
  const created = {
    legGeo,
    bootGeo: new THREE.BoxGeometry(0.16, 0.16, 0.25),
    chestGeo: soldierChestGeo,
    plateGeo: new THREE.BoxGeometry(0.36, 0.4, 0.28),
    armGeo: new THREE.CylinderGeometry(0.055, 0.048, 0.44, 8).rotateX(Math.PI / 2),
    headGeo: new THREE.SphereGeometry(0.148, 12, 10),
    helmetGeo: new THREE.SphereGeometry(0.172, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
    beretGeo: new THREE.CylinderGeometry(0.17, 0.15, 0.1, 10),
    rifleGeo: rifleMerged,
    sniperGeo: sniperMerged,
    rpgGeo: rpgMerged,
    shoulderPatchGeo: new THREE.BoxGeometry(0.022, 0.1, 0.14),
    chestPatchGeo: new THREE.PlaneGeometry(0.18, 0.1),
    helmetPatchGeo: new THREE.PlaneGeometry(0.11, 0.065),
    flagPoleGeo: new THREE.CylinderGeometry(0.016, 0.02, 1.56, 6),
    flagBannerGeo,
    allyBodyMat: new THREE.MeshStandardMaterial({ color: 0x556046, roughness: 0.78, metalness: 0.1, normalMap: fabricNorm ?? null, normalScale: normScale }),
    allySniperMat: new THREE.MeshStandardMaterial({ color: 0x455237, roughness: 0.78, metalness: 0.1, normalMap: fabricNorm ?? null, normalScale: normScale }),
    pmfBodyMat: new THREE.MeshStandardMaterial({ color: 0x847452, roughness: 0.8, metalness: 0.1, normalMap: fabricNorm ?? null, normalScale: normScale }),
    ctuBodyMat: new THREE.MeshStandardMaterial({ color: 0x14181f, roughness: 0.58, metalness: 0.26, normalMap: fabricNorm ?? null, normalScale: normScale }),
    guardBodyMat: new THREE.MeshStandardMaterial({ color: 0x2c3440, roughness: 0.64, metalness: 0.2, normalMap: fabricNorm ?? null, normalScale: normScale }),
    commanderBodyMat: new THREE.MeshStandardMaterial({ color: 0x34422a, roughness: 0.6, metalness: 0.25, normalMap: fabricNorm ?? null, normalScale: normScale }),
    intlIntelBodyMat: new THREE.MeshStandardMaterial({ color: 0x0f2744, roughness: 0.52, metalness: 0.28, normalMap: fabricNorm ?? null, normalScale: normScale }),
    enemyBodyMat: new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.82, metalness: 0.12, normalMap: fabricNorm ?? null, normalScale: normScale }),
    embassySecBodyMat: new THREE.MeshStandardMaterial({ color: 0x263547, roughness: 0.6, metalness: 0.24, normalMap: fabricNorm ?? null, normalScale: normScale }),
    nationRegBodyMat: new THREE.MeshStandardMaterial({ color: 0x465242, roughness: 0.74, metalness: 0.16, normalMap: fabricNorm ?? null, normalScale: normScale }),
    sleeperBodyMat: new THREE.MeshStandardMaterial({ color: 0x171d26, roughness: 0.72, metalness: 0.22, normalMap: fabricNorm ?? null, normalScale: normScale }),
    allyVestMat: new THREE.MeshStandardMaterial({ color: 0x2f3728, roughness: 0.75, metalness: 0.15, normalMap: fabricNorm ?? null, normalScale: normScale }),
    enemyVestMat: new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.78, metalness: 0.16, normalMap: fabricNorm ?? null, normalScale: normScale }),
    sleeperVestMat: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.68, metalness: 0.28, normalMap: fabricNorm ?? null, normalScale: normScale }),
    gearMat: new THREE.MeshStandardMaterial({ color: 0x1c2128, roughness: 0.34, metalness: 0.76, normalMap: metalNorm ?? null, normalScale: new THREE.Vector2(0.3, 0.3) }),
    skinMat: new THREE.MeshStandardMaterial({ color: 0xcfa184, roughness: 0.72, metalness: 0.04 }),
    allyHelmetMat: new THREE.MeshStandardMaterial({ color: 0x36422e, roughness: 0.68 }),
    ctuHelmetMat: new THREE.MeshStandardMaterial({ color: 0x0e1116, roughness: 0.54, metalness: 0.2 }),
    guardBeretMat: new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.56 }),
    commanderCapMat: new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.42, metalness: 0.55 }),
    intlIntelCapMat: new THREE.MeshStandardMaterial({ color: 0x09192c, roughness: 0.46, metalness: 0.35 }),
    enemyHelmetMat: new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.7 }),
    embassySecCapMat: new THREE.MeshStandardMaterial({ color: 0x16202e, roughness: 0.52, metalness: 0.24 }),
    nationRegHelmetMat: new THREE.MeshStandardMaterial({ color: 0x2f382d, roughness: 0.68 }),
    sleeperBeretMat: new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.62 }),
    iraqiFlagMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iraqiFlagTex ?? null,
      roughness: 0.48,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }),
    pmfFlagMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createBranchFlagTexture('pmf'),
      roughness: 0.48,
      side: THREE.DoubleSide,
    }),
    ctuFlagMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createBranchFlagTexture('ctu'),
      roughness: 0.48,
      side: THREE.DoubleSide,
    }),
    intlIntelFlagMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createBranchFlagTexture('intl_intel'),
      roughness: 0.48,
      side: THREE.DoubleSide,
    }),
    blackFlagMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: blackFlagTex ?? null,
      roughness: 0.55,
      metalness: 0.08,
      side: THREE.DoubleSide,
    }),
  };
  _sharedSoldierAssets = created;
  return created;
}

const _soldierEyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 });
const _soldierPupilMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.2 });
const _soldierBrowHairMat = new THREE.MeshStandardMaterial({ color: 0x1f1916, roughness: 0.85 });

/**
 * High-Performance Shared-Geometry Soldier Rig supporting Iraqi Army, PMF (الحشد), CTU (مكافحة الإرهاب),
 * Presidential Guard, Field Commanders, International Intelligence, Regular Embassy/Nation Security, and ISIS.
 */
export function buildSoldierUnitRig(
  faction: 'ally' | 'enemy',
  role: SoldierRole,
  isSleeper = false,
  iraqiFlagTex?: THREE.Texture,
  carryFlag = false,
  blackFlagTex?: THREE.Texture,
  branch: AlliedForceBranch = 'iraq_army',
  sketchfabRegistry?: SketchfabModelRegistry,
  enemyProfile: EnemyUnitProfile = 'isis',
): SoldierRig {
  const assets = getSharedSoldierAssets(iraqiFlagTex, blackFlagTex);
  const group = new THREE.Group();

  const isCtu = faction === 'ally' && branch === 'ctu';
  const isPmf = faction === 'ally' && branch === 'pmf';
  const isGuard = faction === 'ally' && branch === 'presidential_guard';
  const isCommander = faction === 'ally' && branch === 'commander';
  const isIntlIntel = faction === 'ally' && branch === 'intl_intel';
  const isEmbassySec = faction === 'enemy' && enemyProfile === 'embassy_security';
  const isNationReg = faction === 'enemy' && enemyProfile === 'nation_regular';

  const bodyMat = isSleeper
    ? assets.sleeperBodyMat
    : faction === 'ally'
    ? isCtu
      ? assets.ctuBodyMat
      : isPmf
      ? assets.pmfBodyMat
      : isGuard
      ? assets.guardBodyMat
      : isCommander
      ? assets.commanderBodyMat
      : isIntlIntel
      ? assets.intlIntelBodyMat
      : role === 'sniper'
      ? assets.allySniperMat
      : assets.allyBodyMat
    : isEmbassySec
    ? assets.embassySecBodyMat
    : isNationReg
    ? assets.nationRegBodyMat
    : assets.enemyBodyMat;

  const vestMat = isSleeper
    ? assets.sleeperVestMat
    : faction === 'ally'
    ? isCtu || isIntlIntel
      ? assets.ctuHelmetMat
      : assets.allyVestMat
    : isEmbassySec
    ? assets.embassySecCapMat
    : assets.enemyVestMat;

  const helmetMat = isSleeper
    ? assets.sleeperBeretMat
    : faction === 'ally'
    ? isCtu
      ? assets.ctuHelmetMat
      : isGuard
      ? assets.guardBeretMat
      : isCommander
      ? assets.commanderCapMat
      : isIntlIntel
      ? assets.intlIntelCapMat
      : assets.allyHelmetMat
    : isEmbassySec
    ? assets.embassySecCapMat
    : isNationReg
    ? assets.nationRegHelmetMat
    : assets.enemyHelmetMat;

  const factionFlagMat =
    faction === 'ally'
      ? isPmf
        ? assets.pmfFlagMat
        : isCtu
        ? assets.ctuFlagMat
        : isIntlIntel
        ? assets.intlIntelFlagMat
        : assets.iraqiFlagMat
      : enemyProfile === 'isis'
      ? assets.blackFlagMat
      : assets.embassySecCapMat;

  const leftLeg = new THREE.Mesh(assets.legGeo, bodyMat);
  leftLeg.position.set(-0.16, 0.96, 0);
  leftLeg.scale.set(1.32, 1.32, 1.32);
  const leftBoot = new THREE.Mesh(assets.bootGeo, assets.gearMat);
  leftBoot.position.set(0, -0.68, -0.03);
  leftLeg.add(leftBoot);
  const leftKneePad = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.06), vestMat);
  leftKneePad.position.set(0, -0.18, -0.11);
  leftLeg.add(leftKneePad);
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(assets.legGeo, bodyMat);
  rightLeg.position.set(0.16, 0.96, 0);
  rightLeg.scale.set(1.32, 1.32, 1.32);
  const rightBoot = new THREE.Mesh(assets.bootGeo, assets.gearMat);
  rightBoot.position.set(0, -0.68, -0.03);
  rightLeg.add(rightBoot);
  const rightKneePad = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.06), vestMat);
  rightKneePad.position.set(0, -0.18, -0.11);
  rightLeg.add(rightKneePad);
  group.add(rightLeg);

  const torso = new THREE.Group();
  torso.position.y = 0;

  const proceduralTorsoVisuals = new THREE.Group();
  proceduralTorsoVisuals.position.y = 1.38;
  proceduralTorsoVisuals.scale.set(1.32, 1.32, 1.32);
  torso.add(proceduralTorsoVisuals);

  const chest = new THREE.Mesh(assets.chestGeo, bodyMat);
  proceduralTorsoVisuals.add(chest);
  const plate = new THREE.Mesh(assets.plateGeo, vestMat);
  plate.position.y = 0.04;
  proceduralTorsoVisuals.add(plate);

  // Tactical backpack & ammo belt pouches
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.14), vestMat);
  pack.position.set(0, 0.06, 0.19);
  proceduralTorsoVisuals.add(pack);
  const waistBelt = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.29), assets.gearMat);
  waistBelt.position.set(0, -0.22, 0);
  proceduralTorsoVisuals.add(waistBelt);

  for (const ax of [-0.24, 0.24]) {
    const arm = new THREE.Mesh(assets.armGeo, bodyMat);
    arm.position.set(ax * 0.9, 0.08, -0.2);
    arm.rotation.y = ax < 0 ? -0.32 : 0.2;
    proceduralTorsoVisuals.add(arm);

    const shoulderFlag = new THREE.Mesh(assets.shoulderPatchGeo, factionFlagMat);
    shoulderFlag.position.set(ax * 1.08, 0.13, -0.08);
    proceduralTorsoVisuals.add(shoulderFlag);
  }

  const chestFlag = new THREE.Mesh(assets.chestPatchGeo, factionFlagMat);
  chestFlag.position.set(0, 0.1, -0.145);
  chestFlag.rotation.y = Math.PI;
  proceduralTorsoVisuals.add(chestFlag);

  // Sculpted Anatomical Facial Features (Nose Bridge, Eyes, Brows & Ears — zero boxy cubes)
  const head = new THREE.Mesh(assets.headGeo, assets.skinMat);
  head.position.set(0, 0.41, 0);
  head.scale.set(0.92, 1.08, 0.96);
  proceduralTorsoVisuals.add(head);

  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.06, 6), assets.skinMat);
  nose.position.set(0, 0.405, -0.142);
  nose.rotation.x = -0.22;
  proceduralTorsoVisuals.add(nose);

  const mouth = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.042, 4, 6).rotateZ(Math.PI / 2), _soldierBrowHairMat);
  mouth.position.set(0, 0.34, -0.13);
  proceduralTorsoVisuals.add(mouth);

  for (const ex of [-0.048, 0.048]) {
    const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 5).scale(1.2, 0.72, 0.6), _soldierEyeWhiteMat);
    eyeW.position.set(ex, 0.432, -0.132);
    proceduralTorsoVisuals.add(eyeW);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 5), _soldierPupilMat);
    pupil.position.set(ex, 0.432, -0.138);
    proceduralTorsoVisuals.add(pupil);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.032, 3, 5).rotateZ(Math.PI / 2), _soldierBrowHairMat);
    brow.position.set(ex, 0.456, -0.134);
    proceduralTorsoVisuals.add(brow);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5).scale(0.55, 1.25, 0.85), assets.skinMat);
    ear.position.set(ex * 2.85, 0.41, 0.01);
    proceduralTorsoVisuals.add(ear);
  }

  const useBeret = isSleeper || isGuard || isCommander || isIntlIntel || isEmbassySec;
  const headgear = new THREE.Mesh(useBeret ? assets.beretGeo : assets.helmetGeo, helmetMat);
  headgear.position.set(useBeret ? 0.03 : 0, useBeret ? 0.54 : 0.435, 0.01);
  if (useBeret) headgear.rotation.z = -0.18;
  proceduralTorsoVisuals.add(headgear);

  if (!useBeret) {
    const nvgMount = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.05, 0.04), assets.gearMat);
    nvgMount.position.set(0, 0.51, -0.155);
    proceduralTorsoVisuals.add(nvgMount);

    const helmetFlag = new THREE.Mesh(assets.helmetPatchGeo, factionFlagMat);
    helmetFlag.position.set(0.168, 0.49, 0.01);
    helmetFlag.rotation.y = Math.PI / 2;
    proceduralTorsoVisuals.add(helmetFlag);
  }

  let flagPole: THREE.Mesh | undefined;
  let flagBanner: THREE.Mesh | undefined;
  const allowCarryFlag = carryFlag && (faction === 'ally' || enemyProfile === 'isis');
  if (allowCarryFlag) {
    flagPole = new THREE.Mesh(assets.flagPoleGeo, assets.gearMat);
    flagPole.position.set(-0.26, 1.95, 0.22);
    torso.add(flagPole);

    flagBanner = new THREE.Mesh(assets.flagBannerGeo, factionFlagMat);
    flagBanner.position.set(-0.26, 2.52, 0.22);
    flagBanner.rotation.y = Math.PI * 0.16;
    torso.add(flagBanner);
  }

  const gunLen = role === 'sniper' ? 1.4 : role === 'rpg' ? 1.15 : 0.92;
  const rifle = new THREE.Mesh(
    role === 'sniper' ? assets.sniperGeo : role === 'rpg' ? assets.rpgGeo : assets.rifleGeo,
    assets.gearMat,
  );
  rifle.position.set(role === 'rpg' ? 0.18 : 0.11, role === 'rpg' ? 0.22 : 0.11, -gunLen * 0.44);
  proceduralTorsoVisuals.add(rifle);

  let shoulderLauncherOverlay: THREE.Mesh | undefined;
  if (role === 'rpg') {
    shoulderLauncherOverlay = new THREE.Mesh(
      assets.rpgGeo,
      new THREE.MeshStandardMaterial({ color: 0x3b4d32, roughness: 0.45, metalness: 0.52 }),
    );
    shoulderLauncherOverlay.scale.setScalar(1.32);
    shoulderLauncherOverlay.position.set(0.24, 1.66, -0.18);
    torso.add(shoulderLauncherOverlay);
  } else if (role === 'sniper') {
    shoulderLauncherOverlay = new THREE.Mesh(assets.sniperGeo, assets.gearMat);
    shoulderLauncherOverlay.scale.setScalar(1.32);
    shoulderLauncherOverlay.position.set(0.15, 1.48, -0.78);
    torso.add(shoulderLauncherOverlay);
  }

  const muzzle = new THREE.Object3D();
  muzzle.position.set(
    role === 'rpg' ? 0.24 : 0.15,
    role === 'rpg' ? 1.68 : 1.44,
    role === 'sniper' ? -1.6 : role === 'rpg' ? -1.12 : -1.28,
  );
  torso.add(muzzle);

  group.add(torso);
  if (isCommander) {
    group.scale.setScalar(1.18);
  }
  if (sketchfabRegistry) {
    const slot: SketchfabSlotId = faction === 'ally' ? 'allied_soldier' : 'enemy_soldier';
    const preserve: THREE.Object3D[] = [muzzle];
    if (flagPole) preserve.push(flagPole);
    if (flagBanner) preserve.push(flagBanner);
    if (shoulderLauncherOverlay) preserve.push(shoulderLauncherOverlay);
    const branchTint =
      faction === 'ally'
        ? isCtu
          ? 0x161b22
          : isPmf
          ? 0x8c7b56
          : isGuard
          ? 0x383e4a
          : isCommander
          ? 0xd97706
          : isIntlIntel
          ? 0x0f2744
          : undefined
        : isEmbassySec
        ? 0x263547
        : isNationReg
        ? 0x465242
        : 0x262020;
    void sketchfabRegistry.attachToGroup(slot, group, {
      preserveChildren: preserve,
      tintHex: branchTint,
      onAttached: (instance) => {
        // Hide procedural torso visuals so they never double-render above the GLB soldier
        proceduralTorsoVisuals.visible = false;
        leftBoot.visible = false;
        rightBoot.visible = false;

        // Re-pivot GLB legs around hipY = 0.96 so individual SoldierRig soldiers walk smoothly
        const hipY = 0.96;
        instance.traverse((obj) => {
          if (!(obj as THREE.Mesh).isMesh) return;
          const mesh = obj as THREE.Mesh;
          const nm = (mesh.name || '').toLowerCase();
          const isLeft = nm.includes('left_leg');
          const isRight = nm.includes('right_leg');
          if (!isLeft && !isRight) return;

          const relMatrix = new THREE.Matrix4();
          const chain: THREE.Object3D[] = [];
          let cur: THREE.Object3D | null = mesh;
          while (cur && cur !== group) {
            chain.push(cur);
            cur = cur.parent;
          }
          for (let i = chain.length - 1; i >= 0; i--) {
            chain[i].updateMatrix();
            relMatrix.multiply(chain[i].matrix);
          }
          const legGeo = mesh.geometry.clone();
          legGeo.applyMatrix4(relMatrix);
          legGeo.translate(0, -hipY, 0);
          legGeo.computeBoundingSphere();

          const targetLeg = isLeft ? leftLeg : rightLeg;
          targetLeg.geometry = legGeo;
          targetLeg.material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
          targetLeg.position.set(0, hipY, 0);
          targetLeg.scale.set(1, 1, 1);
          targetLeg.visible = true;
          mesh.visible = false;
        });
      },
    });
  }
  return { group, torso, leftLeg, rightLeg, muzzle, bodyMat, flagBanner };
}

export interface InstancedSoldierBatch {
  group: THREE.Group;
  beginFrame: () => void;
  pushUnit: (
    faction: 'ally' | 'enemy',
    x: number,
    y: number,
    z: number,
    yaw: number,
    collapseProgress: number,
    hasFlag: boolean,
    flagWave: number,
    crouchProgress?: number,
    branch?: AlliedForceBranch,
    captureStatus?: EnemyCaptureStatus,
    roleOrIsSniper?: SoldierRole | boolean,
    enemyProfile?: EnemyUnitProfile,
    isNearDetail?: boolean,
    walkPhase?: number,
    moveWeight?: number,
    elapsedTime?: number,
    phaseOffset?: number,
  ) => void;
  commit: () => void;
}

/**
 * 60-FPS Instanced Battalion Renderer with Articulated Walking Legs, Biomechanical Gait Bob & Torso Twist,
 * Tactile Prone Posture, Distinct Sniper/RPG Weapon Silhouettes, and Contoured Humanoid Far-LOD Silhouettes.
 */
export function createInstancedSoldierBatch(
  maxAllies: number,
  maxEnemies: number,
  textures: ProceduralTextures,
  sketchfabRegistry?: SketchfabModelRegistry,
  lightweightSoldiers = false,
): InstancedSoldierBatch {
  const assets = getSharedSoldierAssets(
    textures.iraqiFlagTex,
    textures.blackFlagTex,
    textures.fabricWeaveNormal,
    textures.metalBrushedNormal,
  );
  const group = new THREE.Group();

  // Articulated Upper Torso + Tactical Vest + Shoulders + Arms + Neck & Head (hip sits at y = 0.72)
  const bodyGeo = mergeGeometries([
    // Sculpted belt, hip pelvis & thigh holster
    new THREE.CylinderGeometry(0.185, 0.175, 0.12, 10).scale(1.08, 1.0, 0.74).translate(0, 0.78, 0),
    new THREE.CylinderGeometry(0.045, 0.04, 0.18, 7).translate(0.2, 0.64, 0.01),
    // Armored plate carrier torso + sculpted shoulders
    new THREE.CylinderGeometry(0.23, 0.175, 0.56, 10).scale(1.08, 1.0, 0.72).translate(0, 1.05, 0),
    new THREE.SphereGeometry(0.095, 8, 6).translate(-0.23, 1.24, 0),
    new THREE.SphereGeometry(0.095, 8, 6).translate(0.23, 1.24, 0),
    // Cylindrical upper arms & bent forearms gripping rifle
    new THREE.CylinderGeometry(0.056, 0.05, 0.28, 8).rotateX(Math.PI * 0.22).translate(-0.22, 1.15, -0.09),
    new THREE.CylinderGeometry(0.056, 0.05, 0.28, 8).rotateX(Math.PI * 0.22).translate(0.22, 1.15, -0.09),
    new THREE.CylinderGeometry(0.048, 0.045, 0.28, 8).rotateX(Math.PI * 0.48).translate(-0.16, 1.11, -0.25),
    new THREE.CylinderGeometry(0.048, 0.045, 0.28, 8).rotateX(Math.PI * 0.48).translate(0.16, 1.11, -0.25),
    // Neck & sculpted head
    new THREE.CylinderGeometry(0.058, 0.068, 0.1, 8).translate(0, 1.36, 0),
    new THREE.SphereGeometry(0.135, 10, 8).scale(0.94, 1.05, 1.0).translate(0, 1.49, 0),
  ])!;

  // Articulated Left & Right Legs pivoted cleanly at Hip Origin (0,0,0 -> local y = -0.68..0)
  const leftLegGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.088, 0.068, 0.68, 9).translate(-0.11, -0.34, 0),
    new THREE.SphereGeometry(0.072, 7, 6).translate(-0.11, -0.32, -0.065),
    new THREE.CylinderGeometry(0.075, 0.088, 0.14, 8).translate(-0.11, -0.65, -0.02),
    new THREE.SphereGeometry(0.072, 7, 6).scale(1.0, 0.72, 1.45).translate(-0.11, -0.67, -0.09),
  ])!;
  const rightLegGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.088, 0.068, 0.68, 9).translate(0.11, -0.34, 0),
    new THREE.SphereGeometry(0.072, 7, 6).translate(0.11, -0.32, -0.065),
    new THREE.CylinderGeometry(0.075, 0.088, 0.14, 8).translate(0.11, -0.65, -0.02),
    new THREE.SphereGeometry(0.072, 7, 6).scale(1.0, 0.72, 1.45).translate(0.11, -0.67, -0.09),
  ])!;

  // Combat helmet with curved ballistic shell, NVG mount, ear comms & rounded tactical pack
  const helmGeo = mergeGeometries([
    new THREE.SphereGeometry(0.168, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62).translate(0, 1.5, 0.01),
    new THREE.CylinderGeometry(0.032, 0.038, 0.06, 7).rotateX(Math.PI / 2).translate(0, 1.56, -0.155),
    new THREE.CylinderGeometry(0.135, 0.125, 0.34, 8).scale(1.15, 1.0, 0.62).translate(0, 1.08, 0.185),
    new THREE.CylinderGeometry(0.13, 0.12, 0.1, 8).scale(1.15, 1.0, 0.55).translate(0, 0.84, -0.13),
  ])!;
  // Standard assault carbine geometry (receiver, stock, optic, curved mag, barrel)
  const gunGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.032, 0.038, 0.46, 8).rotateX(Math.PI / 2).translate(0.12, 1.12, -0.26),
    new THREE.CylinderGeometry(0.022, 0.026, 0.14, 7).rotateX(Math.PI / 2).translate(0.12, 1.19, -0.22),
    new THREE.CylinderGeometry(0.02, 0.022, 0.18, 7).rotateX(0.28).translate(0.12, 0.99, -0.3),
    new THREE.CylinderGeometry(0.018, 0.022, 0.64, 8).rotateX(Math.PI / 2).translate(0.12, 1.13, -0.7),
  ])!;
  // Long-barrel scoped sniper rifle + sniper ghillie cowl silhouette (SVD / M24)
  const sniperGunGeo = mergeGeometries([
    new THREE.ConeGeometry(0.21, 0.46, 8).translate(0, 1.58, 0.06),
    new THREE.CylinderGeometry(0.028, 0.034, 0.6, 8).rotateX(Math.PI / 2).translate(0.12, 1.12, -0.3),
    new THREE.CylinderGeometry(0.024, 0.024, 0.3, 8).rotateX(Math.PI / 2).translate(0.12, 1.2, -0.25),
    new THREE.CylinderGeometry(0.015, 0.02, 1.08, 8).rotateX(Math.PI / 2).translate(0.12, 1.13, -0.96),
    new THREE.CylinderGeometry(0.014, 0.016, 0.15, 6).translate(0.12, 1.03, -0.72),
  ])!;
  // Shoulder-mounted RPG-7 Launcher + tapered PG-7V Rocket Warhead
  const rpgGunGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.044, 0.044, 1.16, 8).rotateX(Math.PI / 2).translate(0.21, 1.32, -0.14),
    new THREE.CylinderGeometry(0.06, 0.042, 0.22, 8).rotateX(Math.PI / 2).translate(0.21, 1.32, 0.48),
    new THREE.CylinderGeometry(0.052, 0.052, 0.4, 8).rotateX(Math.PI / 2).translate(0.21, 1.32, -0.22),
    new THREE.ConeGeometry(0.075, 0.28, 8).rotateX(-Math.PI / 2).translate(0.21, 1.32, -0.82),
    new THREE.BoxGeometry(0.042, 0.16, 0.06).translate(0.21, 1.19, -0.24),
  ])!;
  const emblemGeo = new THREE.BoxGeometry(0.24, 0.16, 0.34);
  emblemGeo.translate(0, 1.18, 0);
  const bannerGeo = new THREE.PlaneGeometry(0.92, 0.52);
  bannerGeo.translate(0.46, 2.38, 0.16);

  // Realistic Contoured Humanoid Far-LOD Silhouettes (zero boxy cubes!)
  const farBodyGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.085, 0.072, 0.72, 6).translate(-0.1, 0.36, 0),
    new THREE.CylinderGeometry(0.085, 0.072, 0.72, 6).translate(0.1, 0.36, 0),
    new THREE.CylinderGeometry(0.22, 0.17, 0.58, 7).scale(1.06, 1.0, 0.72).translate(0, 1.02, 0),
    new THREE.CylinderGeometry(0.055, 0.05, 0.42, 6).rotateX(0.35).translate(-0.22, 1.08, -0.08),
    new THREE.CylinderGeometry(0.055, 0.05, 0.42, 6).rotateX(0.35).translate(0.22, 1.08, -0.08),
    new THREE.SphereGeometry(0.13, 7, 6).translate(0, 1.44, 0),
  ])!;
  const farHelmGeo = mergeGeometries([
    new THREE.SphereGeometry(0.165, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.65).translate(0, 1.47, 0),
    new THREE.CylinderGeometry(0.024, 0.028, 0.76, 6).rotateX(Math.PI * 0.46).translate(0.12, 1.1, -0.4),
  ])!;

  const SOLDIER_HIP_Y = 0.96;
  const PROC_LEG_Y_SCALE = SOLDIER_HIP_Y / 0.68;
  for (const g of [bodyGeo, helmGeo, gunGeo, sniperGunGeo, rpgGunGeo, emblemGeo, farBodyGeo, farHelmGeo]) {
    g.scale(1.32, 1.35, 1.32);
  }
  leftLegGeo.scale(1.32, PROC_LEG_Y_SCALE, 1.32);
  rightLegGeo.scale(1.32, PROC_LEG_Y_SCALE, 1.32);

  const allyBodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    normalMap: textures.fabricWeaveNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.78,
    metalness: 0.12,
  });
  const allyEmblemMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.3 });
  const enemyInstBodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    normalMap: textures.fabricWeaveNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.76,
    metalness: 0.16,
  });
  const enemyInstHelmMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.66, metalness: 0.2 });
  const rpgMat = new THREE.MeshStandardMaterial({
    color: 0x3b4d32,
    normalMap: textures.metalBrushedNormal,
    normalScale: new THREE.Vector2(0.3, 0.3),
    roughness: 0.46,
    metalness: 0.54,
  });

  const allyBodyInst = new THREE.InstancedMesh(bodyGeo, allyBodyMat, maxAllies);
  const allyLeftLegInst = new THREE.InstancedMesh(leftLegGeo, allyBodyMat, maxAllies);
  const allyRightLegInst = new THREE.InstancedMesh(rightLegGeo, allyBodyMat, maxAllies);
  const allyHelmInst = new THREE.InstancedMesh(helmGeo, allyBodyMat, maxAllies);
  const allyEmblemInst = new THREE.InstancedMesh(emblemGeo, allyEmblemMat, maxAllies);
  const allyGunInst = new THREE.InstancedMesh(gunGeo, assets.gearMat, maxAllies);
  const allySniperGunInst = new THREE.InstancedMesh(sniperGunGeo, assets.gearMat, maxAllies);
  const allyRpgInst = new THREE.InstancedMesh(rpgGunGeo, rpgMat, maxAllies);
  const allyFarBodyInst = new THREE.InstancedMesh(farBodyGeo, allyBodyMat, maxAllies);
  const allyFarHelmInst = new THREE.InstancedMesh(farHelmGeo, allyBodyMat, maxAllies);
  const iraqFlagInst = new THREE.InstancedMesh(bannerGeo, assets.iraqiFlagMat, maxAllies);
  const pmfFlagInst = new THREE.InstancedMesh(bannerGeo, assets.pmfFlagMat, maxAllies);
  const ctuFlagInst = new THREE.InstancedMesh(bannerGeo, assets.ctuFlagMat, maxAllies);
  const intlIntelFlagInst = new THREE.InstancedMesh(bannerGeo, assets.intlIntelFlagMat, maxAllies);

  const enemyBodyInst = new THREE.InstancedMesh(bodyGeo, enemyInstBodyMat, maxEnemies);
  const enemyLeftLegInst = new THREE.InstancedMesh(leftLegGeo, enemyInstBodyMat, maxEnemies);
  const enemyRightLegInst = new THREE.InstancedMesh(rightLegGeo, enemyInstBodyMat, maxEnemies);
  const enemyHelmInst = new THREE.InstancedMesh(helmGeo, enemyInstHelmMat, maxEnemies);
  const enemyGunInst = new THREE.InstancedMesh(gunGeo, assets.gearMat, maxEnemies);
  const enemyRpgInst = new THREE.InstancedMesh(rpgGunGeo, rpgMat, maxEnemies);
  const enemyFarBodyInst = new THREE.InstancedMesh(farBodyGeo, enemyInstBodyMat, maxEnemies);
  const enemyFarHelmInst = new THREE.InstancedMesh(farHelmGeo, enemyInstHelmMat, maxEnemies);
  const enemyFlagInst = new THREE.InstancedMesh(bannerGeo, assets.blackFlagMat, maxEnemies);
  const surrenderArmsGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.055, 0.055, 0.56, 6).rotateZ(0.18).translate(-0.26, 1.56, 0.04),
    new THREE.CylinderGeometry(0.055, 0.055, 0.56, 6).rotateZ(-0.18).translate(0.26, 1.56, 0.04),
  ])!.scale(1.32, 1.35, 1.32);
  const surrenderArmsMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.35,
    roughness: 0.6,
  });
  const surrenderArmsInst = new THREE.InstancedMesh(surrenderArmsGeo, surrenderArmsMat, maxEnemies);

  for (const inst of [
    allyBodyInst,
    allyLeftLegInst,
    allyRightLegInst,
    allyHelmInst,
    allyEmblemInst,
    allyGunInst,
    allySniperGunInst,
    allyRpgInst,
    allyFarBodyInst,
    allyFarHelmInst,
    iraqFlagInst,
    pmfFlagInst,
    ctuFlagInst,
    intlIntelFlagInst,
    enemyBodyInst,
    enemyLeftLegInst,
    enemyRightLegInst,
    enemyHelmInst,
    enemyGunInst,
    enemyRpgInst,
    enemyFarBodyInst,
    enemyFarHelmInst,
    enemyFlagInst,
    surrenderArmsInst,
  ]) {
    inst.frustumCulled = false;
    inst.count = 0;
    group.add(inst);
  }

  const sfAllyInsts: Array<{ inst: THREE.InstancedMesh; part: 'torso' | 'left_leg' | 'right_leg' }> = [];
  const sfEnemyInsts: Array<{ inst: THREE.InstancedMesh; part: 'torso' | 'left_leg' | 'right_leg' }> = [];
  const registerSoldierLayers = (
    layers: Array<{ name: string; geometry: THREE.BufferGeometry; material: THREE.Material }>,
    maxCount: number,
    targetList: Array<{ inst: THREE.InstancedMesh; part: 'torso' | 'left_leg' | 'right_leg' }>,
  ) => {
    for (const layer of layers) {
      const isLeftLeg = layer.name.includes('left_leg');
      const isRightLeg = layer.name.includes('right_leg');
      const part: 'torso' | 'left_leg' | 'right_leg' = isLeftLeg
        ? 'left_leg'
        : isRightLeg
        ? 'right_leg'
        : 'torso';
      let geo = layer.geometry;
      if ((isLeftLeg || isRightLeg) && !geo.userData.hipPivoted) {
        geo = geo.clone();
        geo.translate(0, -SOLDIER_HIP_Y, 0);
        geo.computeBoundingSphere();
        geo.userData.hipPivoted = true;
      }
      const inst = new THREE.InstancedMesh(geo, layer.material, maxCount);
      inst.frustumCulled = false;
      inst.count = 0;
      group.add(inst);
      targetList.push({ inst, part });
    }
  };
  if (sketchfabRegistry && !lightweightSoldiers) {
    void sketchfabRegistry.extractInstancingLayers('allied_soldier', 4).then((layers) => {
      if (!layers || layers.length === 0) return;
      registerSoldierLayers(layers, maxAllies, sfAllyInsts);
      allyBodyInst.visible = false;
      allyLeftLegInst.visible = false;
      allyRightLegInst.visible = false;
      allyHelmInst.visible = false;
      allyEmblemInst.visible = false;
      allyGunInst.visible = false;
      // Keep allySniperGunInst & allyRpgInst visible on top of GLB soldiers so heavy specialists stand out clearly
    });
    void sketchfabRegistry.extractInstancingLayers('enemy_soldier', 4).then((layers) => {
      if (!layers || layers.length === 0) return;
      registerSoldierLayers(layers, maxEnemies, sfEnemyInsts);
      enemyBodyInst.visible = false;
      enemyLeftLegInst.visible = false;
      enemyRightLegInst.visible = false;
      enemyHelmInst.visible = false;
      enemyGunInst.visible = false;
    });
  }

  let allyCount = 0;
  let allyFarCount = 0;
  let allyGunCount = 0;
  let allySniperGunCount = 0;
  let allyRpgCount = 0;
  let iraqFlagCount = 0;
  let pmfFlagCount = 0;
  let ctuFlagCount = 0;
  let intlIntelFlagCount = 0;
  let enemyCount = 0;
  let enemyFarCount = 0;
  let enemyGunCount = 0;
  let enemyRpgCount = 0;
  let enemyFlagCount = 0;
  let surrenderCount = 0;
  let colorUploadTick = 0;
  let prevAllyCount = -1;
  let prevAllyFarCount = -1;
  let prevEnemyCount = -1;
  let prevEnemyFarCount = -1;
  let prevSurrenderCount = -1;
  const dummy = new THREE.Object3D();
  const legDummy = new THREE.Object3D();
  const _legLeftMtx = new THREE.Matrix4();
  const branchColor = new THREE.Color();
  const _gaitPose: HumanGaitPose = {
    hipBobY: 0,
    torsoLeanX: 0,
    torsoTwistY: 0,
    torsoRollZ: 0,
    leftLegX: 0,
    rightLegX: 0,
    headScanY: 0,
    headNodX: 0,
  };

  return {
    group,
    beginFrame: () => {
      allyCount = 0;
      allyFarCount = 0;
      allyGunCount = 0;
      allySniperGunCount = 0;
      allyRpgCount = 0;
      iraqFlagCount = 0;
      pmfFlagCount = 0;
      ctuFlagCount = 0;
      intlIntelFlagCount = 0;
      enemyCount = 0;
      enemyFarCount = 0;
      enemyGunCount = 0;
      enemyRpgCount = 0;
      enemyFlagCount = 0;
      surrenderCount = 0;
    },
    pushUnit: (
      faction,
      x,
      y,
      z,
      yaw,
      collapseProgress,
      hasFlag,
      flagWave,
      crouchProgress = 0,
      branch = 'iraq_army',
      captureStatus = 'active',
      roleOrIsSniper = 'infantry',
      enemyProfile = 'isis',
      isNearDetail = true,
      walkPhase = 0,
      moveWeight = 0,
      elapsedTime = 0,
      phaseOffset = 0,
    ) => {
      const unitRole: SoldierRole =
        roleOrIsSniper === true
          ? 'sniper'
          : roleOrIsSniper === false || roleOrIsSniper === undefined
          ? 'infantry'
          : roleOrIsSniper;
      const isSniper = unitRole === 'sniper';
      const isRpg = unitRole === 'rpg';
      const effectiveCrouch = captureStatus === 'active' ? crouchProgress : Math.max(crouchProgress, 0.52);
      const isCommander = faction === 'ally' && branch === 'commander';
      const isProne = effectiveCrouch >= 0.7 && collapseProgress < 0.12;
      const baseScale = isCommander ? 1.18 : 1.0;
      const sy = isProne ? 0.94 : 1 - effectiveCrouch * 0.28;

      if (isNearDetail) {
        stepHumanGaitBiomechanics(
          {
            walkPhase,
            moveWeight,
            crouchProgress: effectiveCrouch,
            isProne,
            collapsed: collapseProgress > 0.1,
            elapsedTime,
            phaseOffset,
          },
          _gaitPose,
        );
      } else {
        _gaitPose.hipBobY = 0;
        _gaitPose.torsoLeanX = 0;
        _gaitPose.torsoTwistY = 0;
        _gaitPose.torsoRollZ = 0;
        _gaitPose.leftLegX = 0;
        _gaitPose.rightLegX = 0;
      }

      const pitchX = isProne
        ? -Math.PI * 0.44
        : collapseProgress > 0.05
        ? -collapseProgress * (Math.PI / 2)
        : _gaitPose.torsoLeanX;
      const yOffset =
        (isProne ? 0.24 : collapseProgress * 0.18 - effectiveCrouch * 0.14) + _gaitPose.hipBobY;
      dummy.position.set(x, y + yOffset, z);
      dummy.rotation.order = 'YXZ';
      dummy.rotation.set(pitchX, yaw + _gaitPose.torsoTwistY, _gaitPose.torsoRollZ);
      dummy.scale.set(
        baseScale * (1 + (isProne ? 0.04 : effectiveCrouch * 0.08)),
        baseScale * sy,
        baseScale * (1 + (isProne ? 0.02 : effectiveCrouch * 0.08)),
      );
      dummy.updateMatrix();

      // Compute articulated left/right leg matrices (preallocated legDummy, zero allocation)
      legDummy.rotation.order = 'YXZ';
      if (isProne) {
        legDummy.position.set(x + Math.sin(yaw) * 0.05 * baseScale, y + 0.24, z + Math.cos(yaw) * 0.05 * baseScale);
        legDummy.scale.set(baseScale, baseScale, baseScale);
      } else {
        const legGroundLift = collapseProgress > 0.1 ? collapseProgress * 0.18 : 0;
        legDummy.position.set(x, y + (SOLDIER_HIP_Y * sy + legGroundLift) * baseScale + _gaitPose.hipBobY, z);
        legDummy.scale.set(baseScale * (1 + effectiveCrouch * 0.08), baseScale * sy, baseScale * (1 + effectiveCrouch * 0.08));
      }
      const legStride = isProne || collapseProgress > 0.1
        ? 0
        : _gaitPose.leftLegX;
      const legBasePitch = isProne ? -Math.PI * 0.48 : -collapseProgress * (Math.PI / 2);

      let gunMatrix = dummy.matrix;
      if (isNearDetail && isProne) {
        const gDummy = dummy;
        const origPosX = gDummy.position.x;
        const origPosY = gDummy.position.y;
        const origPosZ = gDummy.position.z;
        const origRotX = gDummy.rotation.x;
        const origScaleY = gDummy.scale.y;
        const origRotY = gDummy.rotation.y;
        const origRotZ = gDummy.rotation.z;
        gDummy.position.set(x - Math.sin(yaw) * 0.88, y - 0.78, z - Math.cos(yaw) * 0.88);
        gDummy.rotation.set(0, yaw, 0);
        gDummy.scale.set(baseScale, baseScale, baseScale);
        gDummy.updateMatrix();
        if (faction === 'ally') {
          if (isSniper && allySniperGunCount < maxAllies) {
            allySniperGunInst.setMatrixAt(allySniperGunCount++, gDummy.matrix);
          } else if (isRpg && allyRpgCount < maxAllies) {
            allyRpgInst.setMatrixAt(allyRpgCount++, gDummy.matrix);
          } else if (allyGunCount < maxAllies) {
            allyGunInst.setMatrixAt(allyGunCount++, gDummy.matrix);
          }
        } else if (captureStatus === 'active') {
          if (isRpg && enemyRpgCount < maxEnemies) {
            enemyRpgInst.setMatrixAt(enemyRpgCount++, gDummy.matrix);
          } else if (enemyGunCount < maxEnemies) {
            enemyGunInst.setMatrixAt(enemyGunCount++, gDummy.matrix);
          }
        }
        gDummy.position.set(origPosX, origPosY, origPosZ);
        gDummy.rotation.set(origRotX, origRotY, origRotZ);
        gDummy.scale.set(
          baseScale * (1 + 0.04),
          baseScale * origScaleY / baseScale,
          baseScale * (1 + 0.02),
        );
        gDummy.updateMatrix();
        gunMatrix = gDummy.matrix;
      }

      if (faction === 'ally') {
        const hex =
          branch === 'ctu'
            ? 0x161b22
            : branch === 'pmf'
            ? 0x8c7b56
            : branch === 'presidential_guard'
            ? 0x383e4a
            : branch === 'commander'
            ? 0x3b4d2e
            : branch === 'intl_intel'
            ? 0x0b0f14
            : 0x556046;
        const helmHex = isSniper
          ? 0x263222
          : isRpg
          ? 0x42522d
          : branch === 'ctu'
          ? 0x0d1117
          : branch === 'presidential_guard'
          ? 0x991b1b
          : branch === 'commander'
          ? 0xf59e0b
          : branch === 'intl_intel'
          ? 0x05070a
          : 0x36422e;

        if (!isNearDetail) {
          if (allyFarCount < maxAllies) {
            allyFarBodyInst.setMatrixAt(allyFarCount, dummy.matrix);
            allyFarHelmInst.setMatrixAt(allyFarCount, dummy.matrix);
            allyFarBodyInst.setColorAt(allyFarCount, branchColor.setHex(hex));
            allyFarHelmInst.setColorAt(allyFarCount, branchColor.setHex(helmHex));
            allyFarCount++;
          }
        } else if (allyCount < maxAllies) {
          allyBodyInst.setMatrixAt(allyCount, dummy.matrix);
          allyHelmInst.setMatrixAt(allyCount, dummy.matrix);
          allyEmblemInst.setMatrixAt(allyCount, dummy.matrix);

          legDummy.rotation.set(legBasePitch + legStride, yaw, 0);
          legDummy.updateMatrix();
          _legLeftMtx.copy(legDummy.matrix);
          const legLeftMtx = _legLeftMtx;
          allyLeftLegInst.setMatrixAt(allyCount, legLeftMtx);
          legDummy.rotation.set(legBasePitch - legStride, yaw, 0);
          legDummy.updateMatrix();
          allyRightLegInst.setMatrixAt(allyCount, legDummy.matrix);
          allyLeftLegInst.setColorAt(allyCount, branchColor.setHex(hex));
          allyRightLegInst.setColorAt(allyCount, branchColor.setHex(hex));

          if (!isProne) {
            if (isSniper && allySniperGunCount < maxAllies) {
              allySniperGunInst.setMatrixAt(allySniperGunCount++, gunMatrix);
            } else if (isRpg && allyRpgCount < maxAllies) {
              allyRpgInst.setMatrixAt(allyRpgCount++, gunMatrix);
            } else if (allyGunCount < maxAllies) {
              allyGunInst.setMatrixAt(allyGunCount++, gunMatrix);
            }
          }
          allyBodyInst.setColorAt(allyCount, branchColor.setHex(hex));
          allyHelmInst.setColorAt(allyCount, branchColor.setHex(helmHex));
          allyEmblemInst.setColorAt(
            allyCount,
            branchColor.setHex(
              isSniper
                ? 0x22d3ee
                : isRpg
                ? 0xf97316
                : branch === 'pmf'
                ? 0xfacc15
                : branch === 'ctu'
                ? 0xf59e0b
                : branch === 'presidential_guard'
                ? 0xef4444
                : branch === 'intl_intel'
                ? 0x0ea5e9
                : branch === 'commander'
                ? 0xfbbf24
                : 0x16a34a,
            ),
          );
          for (const layerObj of sfAllyInsts) {
            const mat4 =
              layerObj.part === 'left_leg'
                ? legLeftMtx
                : layerObj.part === 'right_leg'
                ? legDummy.matrix
                : dummy.matrix;
            layerObj.inst.setMatrixAt(allyCount, mat4);
            layerObj.inst.setColorAt(
              allyCount,
              branchColor.setHex(
                branch === 'ctu' ? 0x94a3b8 : branch === 'intl_intel' ? 0x7dd3fc : 0xffffff,
              ),
            );
          }
          allyCount++;
        }
        if (hasFlag) {
          dummy.rotation.set(-collapseProgress * (Math.PI / 2), yaw + flagWave, 0);
          dummy.updateMatrix();
          if (branch === 'pmf' && pmfFlagCount < maxAllies) {
            pmfFlagInst.setMatrixAt(pmfFlagCount++, dummy.matrix);
          } else if (branch === 'ctu' && ctuFlagCount < maxAllies) {
            ctuFlagInst.setMatrixAt(ctuFlagCount++, dummy.matrix);
          } else if (branch === 'intl_intel' && intlIntelFlagCount < maxAllies) {
            intlIntelFlagInst.setMatrixAt(intlIntelFlagCount++, dummy.matrix);
          } else if (iraqFlagCount < maxAllies) {
            iraqFlagInst.setMatrixAt(iraqFlagCount++, dummy.matrix);
          }
        }
      } else {
        const eBodyHex =
          enemyProfile === 'embassy_security'
            ? 0x263547
            : enemyProfile === 'nation_regular'
            ? 0x465242
            : 0x26292e;
        const eHelmHex =
          enemyProfile === 'embassy_security'
            ? 0x16202e
            : enemyProfile === 'nation_regular'
            ? 0x2f382d
            : 0x14171c;

        if (!isNearDetail) {
          if (enemyFarCount < maxEnemies) {
            enemyFarBodyInst.setMatrixAt(enemyFarCount, dummy.matrix);
            enemyFarHelmInst.setMatrixAt(enemyFarCount, dummy.matrix);
            enemyFarBodyInst.setColorAt(enemyFarCount, branchColor.setHex(eBodyHex));
            enemyFarHelmInst.setColorAt(enemyFarCount, branchColor.setHex(eHelmHex));
            enemyFarCount++;
          }
        } else if (enemyCount < maxEnemies) {
          enemyBodyInst.setMatrixAt(enemyCount, dummy.matrix);
          enemyHelmInst.setMatrixAt(enemyCount, dummy.matrix);
          enemyBodyInst.setColorAt(enemyCount, branchColor.setHex(eBodyHex));
          enemyHelmInst.setColorAt(enemyCount, branchColor.setHex(eHelmHex));

          legDummy.rotation.set(legBasePitch + legStride, yaw, 0);
          legDummy.updateMatrix();
          _legLeftMtx.copy(legDummy.matrix);
          const eLegLeftMtx = _legLeftMtx;
          enemyLeftLegInst.setMatrixAt(enemyCount, eLegLeftMtx);
          legDummy.rotation.set(legBasePitch - legStride, yaw, 0);
          legDummy.updateMatrix();
          enemyRightLegInst.setMatrixAt(enemyCount, legDummy.matrix);
          enemyLeftLegInst.setColorAt(enemyCount, branchColor.setHex(eBodyHex));
          enemyRightLegInst.setColorAt(enemyCount, branchColor.setHex(eBodyHex));

          if (!isProne && captureStatus === 'active') {
            if (isRpg && enemyRpgCount < maxEnemies) {
              enemyRpgInst.setMatrixAt(enemyRpgCount++, dummy.matrix);
            } else if (enemyGunCount < maxEnemies) {
              enemyGunInst.setMatrixAt(enemyGunCount++, dummy.matrix);
            }
          } else if (captureStatus !== 'active' && surrenderCount < maxEnemies) {
            surrenderArmsInst.setMatrixAt(surrenderCount, dummy.matrix);
            surrenderArmsInst.setColorAt(
              surrenderCount,
              branchColor.setHex(captureStatus === 'arrested' ? 0x38bdf8 : 0xfef08a),
            );
            surrenderCount++;
          }
          for (const layerObj of sfEnemyInsts) {
            const mat4 =
              layerObj.part === 'left_leg'
                ? eLegLeftMtx
                : layerObj.part === 'right_leg'
                ? legDummy.matrix
                : dummy.matrix;
            layerObj.inst.setMatrixAt(enemyCount, mat4);
          }
          enemyCount++;
        }
        // Strictly restrict ISIS black banner to enemyProfile === 'isis'
        if (hasFlag && enemyProfile === 'isis' && captureStatus === 'active' && enemyFlagCount < maxEnemies) {
          dummy.rotation.set(-collapseProgress * (Math.PI / 2), yaw + flagWave, 0);
          dummy.updateMatrix();
          enemyFlagInst.setMatrixAt(enemyFlagCount++, dummy.matrix);
        }
      }
    },
    commit: () => {
      allyBodyInst.count = allyCount;
      allyLeftLegInst.count = allyCount;
      allyRightLegInst.count = allyCount;
      allyHelmInst.count = allyCount;
      allyEmblemInst.count = allyCount;
      allyGunInst.count = allyGunCount;
      allySniperGunInst.count = allySniperGunCount;
      allyRpgInst.count = allyRpgCount;
      allyFarBodyInst.count = allyFarCount;
      allyFarHelmInst.count = allyFarCount;
      iraqFlagInst.count = iraqFlagCount;
      pmfFlagInst.count = pmfFlagCount;
      ctuFlagInst.count = ctuFlagCount;
      intlIntelFlagInst.count = intlIntelFlagCount;
      enemyBodyInst.count = enemyCount;
      enemyLeftLegInst.count = enemyCount;
      enemyRightLegInst.count = enemyCount;
      enemyHelmInst.count = enemyCount;
      enemyGunInst.count = enemyGunCount;
      enemyRpgInst.count = enemyRpgCount;
      enemyFarBodyInst.count = enemyFarCount;
      enemyFarHelmInst.count = enemyFarCount;
      enemyFlagInst.count = enemyFlagCount;
      surrenderArmsInst.count = surrenderCount;
      const uploadColors =
        colorUploadTick++ % 12 === 0 ||
        allyCount !== prevAllyCount ||
        allyFarCount !== prevAllyFarCount ||
        enemyCount !== prevEnemyCount ||
        enemyFarCount !== prevEnemyFarCount ||
        surrenderCount !== prevSurrenderCount;
      prevAllyCount = allyCount;
      prevAllyFarCount = allyFarCount;
      prevEnemyCount = enemyCount;
      prevEnemyFarCount = enemyFarCount;
      prevSurrenderCount = surrenderCount;

      for (const layerObj of sfAllyInsts) {
        layerObj.inst.count = allyCount;
        layerObj.inst.instanceMatrix.needsUpdate = true;
        if (uploadColors && layerObj.inst.instanceColor) layerObj.inst.instanceColor.needsUpdate = true;
      }
      for (const layerObj of sfEnemyInsts) {
        layerObj.inst.count = enemyCount;
        layerObj.inst.instanceMatrix.needsUpdate = true;
      }
      if (uploadColors) {
        if (allyBodyInst.instanceColor) allyBodyInst.instanceColor.needsUpdate = true;
        if (allyLeftLegInst.instanceColor) allyLeftLegInst.instanceColor.needsUpdate = true;
        if (allyRightLegInst.instanceColor) allyRightLegInst.instanceColor.needsUpdate = true;
        if (allyHelmInst.instanceColor) allyHelmInst.instanceColor.needsUpdate = true;
        if (allyEmblemInst.instanceColor) allyEmblemInst.instanceColor.needsUpdate = true;
        if (allyFarBodyInst.instanceColor) allyFarBodyInst.instanceColor.needsUpdate = true;
        if (allyFarHelmInst.instanceColor) allyFarHelmInst.instanceColor.needsUpdate = true;
        if (enemyBodyInst.instanceColor) enemyBodyInst.instanceColor.needsUpdate = true;
        if (enemyLeftLegInst.instanceColor) enemyLeftLegInst.instanceColor.needsUpdate = true;
        if (enemyRightLegInst.instanceColor) enemyRightLegInst.instanceColor.needsUpdate = true;
        if (enemyHelmInst.instanceColor) enemyHelmInst.instanceColor.needsUpdate = true;
        if (enemyFarBodyInst.instanceColor) enemyFarBodyInst.instanceColor.needsUpdate = true;
        if (enemyFarHelmInst.instanceColor) enemyFarHelmInst.instanceColor.needsUpdate = true;
        if (surrenderArmsInst.instanceColor) surrenderArmsInst.instanceColor.needsUpdate = true;
      }
      for (const inst of [
        allyBodyInst,
        allyLeftLegInst,
        allyRightLegInst,
        allyHelmInst,
        allyEmblemInst,
        allyGunInst,
        allySniperGunInst,
        allyRpgInst,
        allyFarBodyInst,
        allyFarHelmInst,
        iraqFlagInst,
        pmfFlagInst,
        ctuFlagInst,
        intlIntelFlagInst,
        enemyBodyInst,
        enemyLeftLegInst,
        enemyRightLegInst,
        enemyHelmInst,
        enemyGunInst,
        enemyRpgInst,
        enemyFarBodyInst,
        enemyFarHelmInst,
        enemyFlagInst,
        surrenderArmsInst,
      ]) {
        inst.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

export interface PlayerJetRig {
  group: THREE.Group;
  airframe: THREE.Group;
  afterburners: THREE.Mesh[];
  muzzles: THREE.Object3D[];
  bombBayDoorL?: THREE.Group;
  bombBayDoorR?: THREE.Group;
}

/**
 * Unified Flagship Fighter Jet / B-2 Spirit Stealth Bomber
 */
export function buildPlayerJetMesh(
  jetType: PlayerJetType,
  iraqiFlagTex?: THREE.Texture,
  sketchfabRegistry?: SketchfabModelRegistry,
): PlayerJetRig {
  if (jetType === 'stealth_jet') {
    return buildStealthBomberB2Rig(iraqiFlagTex);
  }
  const group = new THREE.Group();
  const airframe = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.3,
    metalness: 0.68,
    envMapIntensity: 1.55,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.24,
    metalness: 0.86,
    envMapIntensity: 1.65,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.08,
    metalness: 0.86,
    envMapIntensity: 1.85,
  });

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 5.1);
  wingShape.lineTo(0.95, 2.05);
  wingShape.lineTo(5.4, -1.25);
  wingShape.lineTo(5.4, -2.35);
  wingShape.lineTo(1.85, -1.95);
  wingShape.lineTo(1.6, -3.75);
  wingShape.lineTo(0, -3.05);
  wingShape.lineTo(-1.6, -3.75);
  wingShape.lineTo(-1.85, -1.95);
  wingShape.lineTo(-5.4, -2.35);
  wingShape.lineTo(-5.4, -1.25);
  wingShape.lineTo(-0.95, 2.05);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.32,
    bevelEnabled: true,
    bevelSize: 0.12,
    bevelThickness: 0.12,
  });
  wingGeo.rotateX(-Math.PI / 2);
  const wings = new THREE.Mesh(wingGeo, hullMat);
  wings.position.y = -0.1;
  airframe.add(wings);

  // Twin side air intakes + LERX strakes
  for (const sx of [-1, 1]) {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 3.6), darkMat);
    intake.position.set(sx * 0.92, -0.05, -0.6);
    airframe.add(intake);

    const railMissile = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 2.3, 8).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.4 }),
    );
    railMissile.position.set(sx * 3.1, -0.26, 0.35);
    airframe.add(railMissile);
  }

  const fuse = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.9, 7.9, 14).rotateX(Math.PI / 2),
    hullMat,
  );
  fuse.scale.set(1.28, 0.68, 1);
  airframe.add(fuse);

  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.46, 2.4, 12).rotateX(-Math.PI / 2),
    darkMat,
  );
  nose.position.set(0, 0.02, -5.05);
  airframe.add(nose);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.48, 14, 12), canopyMat);
  canopy.scale.set(0.84, 0.66, 2.65);
  canopy.position.set(0, 0.46, -2.15);
  airframe.add(canopy);

  const finFlagMat = iraqiFlagTex
    ? new THREE.MeshStandardMaterial({
        map: iraqiFlagTex,
        roughness: 0.4,
        metalness: 0.15,
        side: THREE.DoubleSide,
      })
    : null;

  for (const sx of [-0.98, 0.98]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.72, 1.75), hullMat);
    fin.position.set(sx, 0.88, 2.6);
    fin.rotation.z = sx > 0 ? -0.38 : 0.38;
    airframe.add(fin);

    if (finFlagMat) {
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.52), finFlagMat);
      decal.position.set(sx > 0 ? 0.068 : -0.068, 0.15, 0.05);
      decal.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      fin.add(decal);
    }
  }

  const afterburners: THREE.Mesh[] = [];
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92 });
  for (const bx of [-0.48, 0.48]) {
    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.28, 0.72, 12).rotateX(Math.PI / 2),
      darkMat,
    );
    nozzle.position.set(bx, 0, 3.95);
    airframe.add(nozzle);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 2.9, 10).rotateX(Math.PI / 2),
      flameMat,
    );
    flame.position.set(bx, 0, 5.25);
    airframe.add(flame);
    afterburners.push(flame);
  }

  const muzzles: THREE.Object3D[] = [];
  for (const mx of [-2.4, 2.4]) {
    const muzzle = new THREE.Object3D();
    muzzle.position.set(mx, -0.15, -2.2);
    airframe.add(muzzle);
    muzzles.push(muzzle);
  }

  if (sketchfabRegistry) {
    void sketchfabRegistry.attachToGroup(jetType === 'ru_jet' ? 'fighter_jet_f15' : 'fighter_jet_f22', airframe, {
      preserveChildren: [...afterburners, ...muzzles],
    });
  }
  group.add(airframe);
  return { group, airframe, afterburners, muzzles };
}

export interface FirstPersonRig {
  group: THREE.Group;
  rifleGroup: THREE.Group;
  rifleSubGroups: Record<FirearmId, THREE.Group>;
  manpadsGroup: THREE.Group;
  heavyAaGroup: THREE.Group;
  designatorGroup: THREE.Group;
  laserGroup: THREE.Group;
  muzzlePoint: THREE.Object3D;
}

/**
 * Sleek First-Person Tactical Weapon Viewmodel (12 Distinct Firearms + MANPADS + ZU-23 + Designator + Laser)
 */
export function buildFirstPersonRig(sketchfabRegistry?: SketchfabModelRegistry): FirstPersonRig {
  const group = new THREE.Group();

  const oliveMat = new THREE.MeshStandardMaterial({ color: 0x4b573b, roughness: 0.58, metalness: 0.28 });
  const skinHandMat = new THREE.MeshStandardMaterial({ color: 0xd1a182, roughness: 0.62, metalness: 0.04 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x222629, roughness: 0.82, metalness: 0.1 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x3b4731, roughness: 0.82, metalness: 0.08 });
  const gunmetalMat = new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.24, metalness: 0.88 });
  const brushedSteelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.3, metalness: 0.84 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4423, roughness: 0.6, metalness: 0.08 });
  const tanMat = new THREE.MeshStandardMaterial({ color: 0xa69474, roughness: 0.62, metalness: 0.16 });
  const polymerMat = new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: 0.52, metalness: 0.24 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a438, roughness: 0.24, metalness: 0.9 });
  const copperTipMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.3, metalness: 0.82 });
  const lensMat = new THREE.MeshStandardMaterial({ color: 0x14b8a6, roughness: 0.08, metalness: 0.9 });
  const opticDotMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
  const p90MagMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.35, transparent: true, opacity: 0.72 });
  const laserGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.85,
    roughness: 0.12,
    metalness: 0.8,
  });

  // Realistic Left Support Forearm & Gripping Hand + Right Trigger Hand
  const rightForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.32, 8).rotateX(Math.PI / 2), sleeveMat);
  rightForearm.position.set(0.055, -0.095, 0.15);
  rightForearm.rotation.y = 0.22;
  group.add(rightForearm);
  const rightGlove = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.066, 0.09), gloveMat);
  rightGlove.position.set(0.01, -0.072, -0.01);
  group.add(rightGlove);

  const leftForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.043, 0.38, 8).rotateX(Math.PI / 2), sleeveMat);
  leftForearm.position.set(-0.125, -0.082, -0.07);
  leftForearm.rotation.y = -0.38;
  group.add(leftForearm);
  const leftWrist = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.09, 8).rotateX(Math.PI / 2), skinHandMat);
  leftWrist.position.set(-0.045, -0.052, -0.21);
  leftWrist.rotation.y = -0.24;
  group.add(leftWrist);
  const leftGlove = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.052, 0.095), skinHandMat);
  leftGlove.position.set(-0.016, -0.038, -0.255);
  group.add(leftGlove);

  // 0. 12 Detailed Sculpted Firearms (Metal Receiver + Picatinny Rails + Sights + Visible Mag / Brass Ammo Belt)
  const rifleGroup = new THREE.Group();
  const buildSculptedFirearm = (id: FirearmId): THREE.Group => {
    const g = new THREE.Group();
    const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, rx = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.rotation.x = rx;
      g.add(m);
      return m;
    };
    const addCyl = (rt: number, rb: number, len: number, x: number, y: number, z: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, len, 8).rotateX(Math.PI / 2), mat);
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };
    // Helper: realistic top Picatinny rail + front & rear iron sight posts
    const addRailsAndSights = (zRear: number, zFront: number, yTop = 0.052) => {
      addBox(0.026, 0.014, Math.abs(zRear - zFront) * 0.72, 0, yTop, (zRear + zFront) * 0.5, brushedSteelMat);
      addBox(0.036, 0.024, 0.028, 0, yTop + 0.018, zRear, gunmetalMat);
      addBox(0.008, 0.028, 0.016, -0.014, yTop + 0.022, zFront, gunmetalMat);
      addBox(0.008, 0.028, 0.016, 0.014, yTop + 0.022, zFront, gunmetalMat);
      addBox(0.005, 0.024, 0.01, 0, yTop + 0.02, zFront, brushedSteelMat);
    };
    // Helper: hanging brass cartridge belt feeding left-to-receiver (for heavy LMG / M249 feel on scar_l / g36)
    const addBrassAmmoBelt = (yOff = -0.012, zOff = -0.11) => {
      addBox(0.068, 0.095, 0.088, -0.055, yOff - 0.075, zOff, oliveMat);
      for (let i = 0; i < 6; i++) {
        const cx = -0.042 - i * 0.011;
        const cy = yOff - 0.006 - i * 0.014;
        const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.032, 6).rotateX(Math.PI / 2), brassMat);
        shell.position.set(cx, cy, zOff);
        shell.rotation.z = 0.48;
        g.add(shell);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0042, 0.014, 6).rotateX(-Math.PI / 2), copperTipMat);
        tip.position.set(cx, cy, zOff - 0.022);
        g.add(tip);
      }
    };

    switch (id) {
      case 'ak47': {
        addBox(0.056, 0.088, 0.42, 0, 0, 0, gunmetalMat);
        addBox(0.052, 0.018, 0.36, 0, 0.046, 0, brushedSteelMat); // Dust cover rib
        addBox(0.016, 0.014, 0.036, 0.034, 0.015, -0.04, brushedSteelMat); // Charging handle
        addBox(0.058, 0.068, 0.25, 0, 0.006, -0.29, woodMat);
        addBox(0.048, 0.084, 0.22, 0, -0.02, 0.26, woodMat, -0.14);
        addCyl(0.014, 0.017, 0.40, 0, 0.015, -0.53, gunmetalMat);
        addCyl(0.011, 0.012, 0.22, 0, 0.042, -0.34, gunmetalMat);
        // Curved Kalashnikov steel 30-rd magazine
        addBox(0.036, 0.12, 0.064, 0, -0.08, -0.10, brushedSteelMat, 0.22);
        addBox(0.035, 0.10, 0.062, 0, -0.16, -0.14, gunmetalMat, 0.48);
        addRailsAndSights(-0.08, -0.58, 0.052);
        break;
      }
      case 'm4a1': {
        addBox(0.062, 0.09, 0.38, 0, 0, 0, gunmetalMat);
        addBox(0.062, 0.068, 0.28, 0, 0.012, -0.28, brushedSteelMat);
        addCyl(0.013, 0.015, 0.32, 0, 0.016, -0.51, gunmetalMat);
        addCyl(0.022, 0.022, 0.16, 0, 0.016, -0.68, gunmetalMat);
        addCyl(0.022, 0.024, 0.13, 0, 0.082, -0.04, gunmetalMat);
        addBox(0.038, 0.16, 0.064, 0, -0.1, -0.11, polymerMat, 0.18);
        addRailsAndSights(-0.14, -0.42, 0.054);
        break;
      }
      case 'm16': {
        addBox(0.058, 0.086, 0.44, 0, 0, 0, gunmetalMat);
        addBox(0.056, 0.068, 0.36, 0, 0.01, -0.34, polymerMat);
        addBox(0.044, 0.044, 0.24, 0, 0.064, -0.02, gunmetalMat);
        addCyl(0.013, 0.016, 0.44, 0, 0.016, -0.66, gunmetalMat);
        addBox(0.038, 0.15, 0.062, 0, -0.095, -0.11, brushedSteelMat, 0.16);
        addRailsAndSights(-0.10, -0.56, 0.054);
        break;
      }
      case 'scar_l': {
        addBox(0.072, 0.102, 0.54, 0, 0, -0.04, tanMat);
        addBox(0.054, 0.09, 0.24, 0, -0.012, 0.26, tanMat);
        addCyl(0.014, 0.016, 0.36, 0, 0.018, -0.54, brushedSteelMat);
        addCyl(0.022, 0.024, 0.15, 0, 0.088, -0.05, gunmetalMat);
        addBox(0.04, 0.16, 0.066, 0, -0.1, -0.11, tanMat, 0.2);
        addBrassAmmoBelt();
        addRailsAndSights(-0.14, -0.44, 0.058);
        break;
      }
      case 'famas': {
        addBox(0.06, 0.095, 0.48, 0, -0.006, -0.02, polymerMat);
        addBox(0.048, 0.065, 0.38, 0, 0.072, -0.05, polymerMat);
        addCyl(0.013, 0.015, 0.32, 0, 0.012, -0.44, gunmetalMat);
        addBox(0.036, 0.15, 0.058, 0, -0.095, 0.14, brushedSteelMat, 0.08);
        break;
      }
      case 'aug': {
        addBox(0.064, 0.098, 0.5, 0, -0.008, -0.02, oliveMat);
        addCyl(0.022, 0.024, 0.2, 0, 0.086, -0.04, oliveMat);
        addCyl(0.014, 0.016, 0.38, 0, 0.014, -0.46, gunmetalMat);
        addBox(0.034, 0.11, 0.042, 0, -0.09, -0.26, polymerMat, -0.25);
        addBox(0.038, 0.15, 0.062, 0, -0.095, 0.15, brushedSteelMat, 0.12);
        break;
      }
      case 'g36': {
        addBox(0.068, 0.096, 0.52, 0, 0, -0.04, polymerMat);
        addBox(0.046, 0.056, 0.34, 0, 0.072, -0.06, polymerMat);
        addCyl(0.02, 0.02, 0.14, 0, 0.078, -0.05, brushedSteelMat);
        addCyl(0.013, 0.015, 0.38, 0, 0.014, -0.52, gunmetalMat);
        addBox(0.044, 0.16, 0.07, 0, -0.1, -0.1, polymerMat, 0.16);
        addBrassAmmoBelt();
        addRailsAndSights(-0.14, -0.42, 0.058);
        break;
      }
      case 'mp5': {
        addBox(0.054, 0.082, 0.36, 0, 0, 0.02, gunmetalMat);
        addBox(0.05, 0.062, 0.22, 0, 0.005, -0.22, polymerMat);
        addCyl(0.022, 0.022, 0.2, 0, 0.012, -0.4, brushedSteelMat);
        addBox(0.028, 0.16, 0.042, 0, -0.095, -0.09, gunmetalMat, 0.34);
        addRailsAndSights(-0.08, -0.32, 0.048);
        break;
      }
      case 'ump45': {
        addBox(0.064, 0.096, 0.4, 0, 0, 0, polymerMat);
        addBox(0.056, 0.072, 0.24, 0, 0.01, -0.24, polymerMat);
        addCyl(0.018, 0.02, 0.22, 0, 0.014, -0.44, gunmetalMat);
        addBox(0.036, 0.18, 0.052, 0, -0.11, -0.1, polymerMat, 0.12);
        addRailsAndSights(-0.08, -0.34, 0.054);
        break;
      }
      case 'p90': {
        addBox(0.072, 0.11, 0.44, 0, -0.01, -0.02, polymerMat);
        addBox(0.048, 0.032, 0.32, 0, 0.058, -0.1, p90MagMat);
        addCyl(0.016, 0.018, 0.16, 0, 0.01, -0.34, gunmetalMat);
        addCyl(0.018, 0.02, 0.11, 0, 0.095, -0.14, gunmetalMat);
        break;
      }
      case 'svd': {
        addBox(0.054, 0.082, 0.56, 0, 0, -0.06, gunmetalMat);
        addBox(0.048, 0.078, 0.28, 0, -0.015, 0.26, woodMat);
        addBox(0.05, 0.062, 0.28, 0, 0.008, -0.36, woodMat);
        addCyl(0.012, 0.015, 0.62, 0, 0.015, -0.72, gunmetalMat);
        addCyl(0.024, 0.022, 0.24, -0.02, 0.088, -0.08, brushedSteelMat);
        addBox(0.034, 0.12, 0.068, 0, -0.08, -0.11, gunmetalMat, 0.12);
        break;
      }
      case 'm24': {
        addBox(0.062, 0.088, 0.64, 0, -0.008, -0.08, oliveMat);
        addCyl(0.016, 0.022, 0.68, 0, 0.018, -0.74, brushedSteelMat);
        addCyl(0.028, 0.024, 0.32, 0, 0.095, -0.12, gunmetalMat);
        addBox(0.012, 0.12, 0.024, 0.042, 0.01, 0.04, brushedSteelMat);
        addBox(0.09, 0.08, 0.03, 0, -0.06, -0.48, gunmetalMat);
        break;
      }
    }
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.012, 8), opticDotMat);
    dot.position.set(0, 0.082, 0.02);
    g.add(dot);
    return g;
  };

  const rifleSubGroups: Record<FirearmId, THREE.Group> = {
    ak47: buildSculptedFirearm('ak47'),
    m4a1: buildSculptedFirearm('m4a1'),
    m16: buildSculptedFirearm('m16'),
    scar_l: buildSculptedFirearm('scar_l'),
    famas: buildSculptedFirearm('famas'),
    aug: buildSculptedFirearm('aug'),
    g36: buildSculptedFirearm('g36'),
    mp5: buildSculptedFirearm('mp5'),
    ump45: buildSculptedFirearm('ump45'),
    p90: buildSculptedFirearm('p90'),
    svd: buildSculptedFirearm('svd'),
    m24: buildSculptedFirearm('m24'),
  };
  for (const [fid, sub] of Object.entries(rifleSubGroups)) {
    sub.visible = fid === 'ak47';
    rifleGroup.add(sub);
  }
  group.add(rifleGroup);

  // 1. MANPADS Shoulder Tube
  const manpadsGroup = new THREE.Group();
  const mainTube = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 1.55, 14), oliveMat);
  mainTube.rotation.x = Math.PI / 2;
  manpadsGroup.add(mainTube);
  const frontCuff = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.18), gunmetalMat);
  frontCuff.position.set(0, 0, -0.72);
  manpadsGroup.add(frontCuff);
  const sightOptic = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.16, 10), lensMat);
  sightOptic.rotation.x = Math.PI / 2;
  sightOptic.position.set(-0.08, 0.06, -0.4);
  manpadsGroup.add(sightOptic);
  manpadsGroup.visible = false;
  group.add(manpadsGroup);

  // 2. Heavy Twin-Barrel ZU-23 AA Gun
  const heavyAaGroup = new THREE.Group();
  heavyAaGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.65), gunmetalMat));
  for (const bx of [-0.07, 0.07]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 1.15, 10), gunmetalMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(bx, 0.02, -0.78);
    heavyAaGroup.add(barrel);
  }
  heavyAaGroup.visible = false;
  group.add(heavyAaGroup);

  // 3. Tactical Target Designator (Patriot / THAAD / S-400 / HQ-9 / Hypersonic)
  const designatorGroup = new THREE.Group();
  designatorGroup.position.set(-0.07, -0.02, -0.18);
  designatorGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.075, 0.24), oliveMat));
  for (const lx of [-0.038, 0.038]) {
    const dLens = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.08, 10).rotateX(Math.PI / 2), lensMat);
    dLens.position.set(lx, 0, -0.14);
    designatorGroup.add(dLens);
  }
  designatorGroup.visible = false;
  group.add(designatorGroup);

  // 4. Directed-Energy Tactical Laser Emitter (Weapon 8)
  const laserGroup = new THREE.Group();
  laserGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.62), gunmetalMat));
  const emitterDish = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.055, 0.36, 12).rotateX(Math.PI / 2), laserGlowMat);
  emitterDish.position.set(0, 0.02, -0.45);
  laserGroup.add(emitterDish);
  laserGroup.visible = false;
  group.add(laserGroup);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.02, -1.0);
  group.add(muzzlePoint);

  if (sketchfabRegistry) {
    void sketchfabRegistry.attachToGroup('weapon_rpg', manpadsGroup, { zOffset: -0.15 });
    void sketchfabRegistry.attachToGroup('weapon_designator', designatorGroup);
    void sketchfabRegistry.attachToGroup('weapon_laser', laserGroup, { zOffset: -0.25 });
  }

  return { group, rifleGroup, rifleSubGroups, manpadsGroup, heavyAaGroup, designatorGroup, laserGroup, muzzlePoint };
}

export function buildDetailedMissileMesh(
  isEnemy = false,
  variant: 'standard' | 'hypersonic' | 'nuclear' | 'cruise' | 'sead' | 'orbital' | 'thermobaric' = 'standard',
  sketchfabRegistry?: SketchfabModelRegistry,
): THREE.Group {
  const mGroup = new THREE.Group();
  const isHyper = variant === 'hypersonic' || variant === 'orbital';
  const isNuke = variant === 'nuclear' || variant === 'orbital' || variant === 'thermobaric';
  const isSead = variant === 'sead';

  const bodyMat = new THREE.MeshStandardMaterial({
    color:
      variant === 'orbital'
        ? 0x0f172a
        : variant === 'thermobaric'
        ? 0x7c2d12
        : isSead
        ? 0xf8fafc
        : isEnemy
        ? 0x3f4956
        : isNuke
        ? 0x1e293b
        : isHyper
        ? 0x1e293b
        : 0xe2e8f0,
    roughness: 0.24,
    metalness: 0.72,
  });
  const finMat = new THREE.MeshStandardMaterial({
    color:
      variant === 'orbital'
        ? 0xa855f7
        : isSead
        ? 0xf59e0b
        : isEnemy
        ? 0x991b1b
        : isNuke
        ? 0xd97706
        : isHyper
        ? 0x0ea5e9
        : 0x1e293b,
    roughness: 0.36,
    metalness: 0.65,
  });
  const noseMat = new THREE.MeshStandardMaterial({
    color:
      variant === 'orbital'
        ? 0xc084fc
        : variant === 'thermobaric'
        ? 0xf97316
        : isEnemy
        ? 0xef4444
        : isNuke
        ? 0xef4444
        : isHyper
        ? 0x38bdf8
        : 0xd97706,
    roughness: 0.18,
    metalness: 0.58,
  });

  const radius = isNuke ? 0.32 : 0.155;
  const bodyLen = isNuke ? 6.6 : isHyper ? 4.4 : 3.4;
  const bodyGeo = new THREE.CylinderGeometry(radius * 0.9, radius * 1.1, bodyLen, 12);
  bodyGeo.rotateX(Math.PI / 2);
  mGroup.add(new THREE.Mesh(bodyGeo, bodyMat));

  const noseGeo = new THREE.ConeGeometry(radius * 0.9, isNuke ? 1.85 : isHyper ? 1.25 : 0.8, 12);
  noseGeo.rotateX(Math.PI / 2);
  const nose = new THREE.Mesh(noseGeo, noseMat);
  nose.position.z = bodyLen * 0.5 + (isNuke ? 0.92 : isHyper ? 0.62 : 0.4);
  mGroup.add(nose);

  const bandGeo = new THREE.CylinderGeometry(radius * 1.12, radius * 1.14, isNuke ? 0.55 : 0.34, 12);
  bandGeo.rotateX(Math.PI / 2);
  const band = new THREE.Mesh(bandGeo, noseMat);
  band.position.z = isNuke ? 1.1 : 0.4;
  mGroup.add(band);

  // Iraqi Flag Emblem Wrap on Allied Ballistic / Heavy / Hypersonic Missiles
  if (!isEnemy && (isNuke || isHyper)) {
    if (!_cachedMissileFlagMat) {
      _cachedMissileFlagMat = new THREE.MeshStandardMaterial({
        map: createIraqiFlagCanvasTexture(),
        roughness: 0.45,
        metalness: 0.25,
      });
    }
    const flagSleeveGeo = new THREE.CylinderGeometry(
      radius * 1.13,
      radius * 1.13,
      bodyLen * 0.34,
      14,
      1,
      true,
    );
    flagSleeveGeo.rotateX(Math.PI / 2);
    const flagSleeve = new THREE.Mesh(flagSleeveGeo, _cachedMissileFlagMat);
    flagSleeve.position.z = -bodyLen * 0.04;
    mGroup.add(flagSleeve);
  }

  // Exhaust Nozzle Bell
  const nozzle = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.8, radius * 1.2, isNuke ? 0.56 : 0.34, 10).rotateX(Math.PI / 2),
    finMat,
  );
  nozzle.position.z = -bodyLen * 0.5 - (isNuke ? 0.24 : 0.12);
  mGroup.add(nozzle);

  // 4 Cruciform Tail Fins + 4 Forward Steering Canards
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, isNuke ? 1.05 : 0.58, isNuke ? 1.1 : 0.62),
      finMat,
    );
    fin.rotation.z = (i * Math.PI) / 2;
    fin.position.set(
      Math.sin((i * Math.PI) / 2) * -(radius * 1.35),
      Math.cos((i * Math.PI) / 2) * (radius * 1.35),
      -bodyLen * 0.38,
    );
    mGroup.add(fin);

    const canard = new THREE.Mesh(
      new THREE.BoxGeometry(0.028, isNuke ? 0.55 : 0.32, isNuke ? 0.48 : 0.3),
      finMat,
    );
    canard.rotation.z = (i * Math.PI) / 2;
    canard.position.set(
      Math.sin((i * Math.PI) / 2) * -(radius * 1.15),
      Math.cos((i * Math.PI) / 2) * (radius * 1.15),
      bodyLen * 0.32,
    );
    mGroup.add(canard);
  }

  // Engine Exhaust Flame Plume
  const flameLen = isNuke ? 5.6 : isHyper ? 4.2 : 3.1;
  const flameRad = isNuke ? 0.68 : isHyper ? 0.44 : 0.36;
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(flameRad, flameLen, 10),
    new THREE.MeshBasicMaterial({
      color: variant === 'orbital' ? 0xc084fc : isEnemy ? 0xff5722 : isNuke ? 0xfacc15 : isHyper ? 0x38bdf8 : 0xffa726,
    }),
  );
  flame.rotation.x = -Math.PI / 2;
  flame.position.z = -bodyLen * 0.5 - flameLen * 0.52;
  mGroup.add(flame);

  const coreFlame = new THREE.Mesh(
    new THREE.ConeGeometry(flameRad * 0.55, flameLen * 0.62, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  coreFlame.rotation.x = -Math.PI / 2;
  coreFlame.position.z = -bodyLen * 0.5 - flameLen * 0.34;
  mGroup.add(coreFlame);

  if (sketchfabRegistry) {
    const slot: SketchfabSlotId = isNuke
      ? 'ballistic_missile'
      : isHyper
      ? 'hypersonic_missile'
      : 'tactical_missile';
    void sketchfabRegistry.attachToGroup(slot, mGroup, {
      preserveChildren: [flame, coreFlame],
      extraScale: isNuke ? 0.44 : 1.0,
      tintHex: isEnemy ? 0x991b1b : isHyper ? 0x38bdf8 : undefined,
      onAttached: (inst) => {
        if (isNuke) {
          inst.rotation.x = Math.PI / 2;
        }
      },
    });
  }

  return mGroup;
}

/**
 * Sleek Matte-Black Armored Luxury SUV for the 6-Man Masked Special Intelligence Unit.
 */
export function buildSpecialIntelSuvRig(): THREE.Group {
  const suv = new THREE.Group();
  const blackBody = new THREE.MeshStandardMaterial({ color: 0x0b0f14, roughness: 0.24, metalness: 0.72 });
  const darkTint = new THREE.MeshStandardMaterial({ color: 0x070a0f, roughness: 0.14, metalness: 0.86 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.22, metalness: 0.85 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.88 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.86, 5.25), blackBody);
  hull.position.set(0, 0.82, 0);
  suv.add(hull);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.74, 3.25), blackBody);
  cabin.position.set(0, 1.56, 0.38);
  suv.add(cabin);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.58, 0.12), darkTint);
  windshield.position.set(0, 1.56, -1.24);
  windshield.rotation.x = -0.26;
  suv.add(windshield);

  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.54, 2.95), darkTint);
  sideGlass.position.set(0, 1.56, 0.38);
  suv.add(sideGlass);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.44, 0.12), chromeMat);
  grille.position.set(0, 0.84, -2.62);
  suv.add(grille);

  const roofPod = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.9), darkTint);
  roofPod.position.set(0, 1.98, 0.55);
  suv.add(roofPod);

  // Rear tactical stealth drone control briefcase mounted in carrier bay (opens on dismount)
  const droneBriefcase = new THREE.Group();
  droneBriefcase.name = 'droneBriefcase';
  const caseShell = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.18, 0.48),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.32, metalness: 0.78 }),
  );
  droneBriefcase.add(caseShell);
  const caseScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.03, 0.34),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
  );
  caseScreen.position.set(0, 0.1, 0);
  droneBriefcase.add(caseScreen);
  const caseAntenna = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.02, 0.42, 6),
    chromeMat,
  );
  caseAntenna.position.set(0.26, 0.28, -0.16);
  droneBriefcase.add(caseAntenna);
  droneBriefcase.position.set(0, 2.08, 1.28);
  suv.add(droneBriefcase);

  for (const wx of [-1.02, 1.02]) {
    for (const wz of [-1.62, 1.62]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.32, 12), tireMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.46, wz);
      suv.add(wheel);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.34, 8), chromeMat);
      rim.rotation.z = Math.PI / 2;
      rim.position.set(wx, 0.46, wz);
      suv.add(rim);
    }
  }
  return suv;
}

/**
 * Miniature Camouflaged Stealth Pocket Drone deployed from backpack by Special Intel operatives.
 */
export function buildStealthPocketDroneMesh(): THREE.Group {
  const drone = new THREE.Group();
  const camoMat = new THREE.MeshStandardMaterial({ color: 0x363e34, roughness: 0.72, metalness: 0.22 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.55, metalness: 0.45 });
  const opticMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.42), camoMat);
  drone.add(body);

  const optic = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), opticMat);
  optic.position.set(0, -0.02, -0.2);
  drone.add(optic);

  for (const ax of [-0.22, 0.22]) {
    for (const az of [-0.2, 0.2]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, 0.04), darkMat);
      arm.position.set(ax * 0.65, 0.02, az * 0.65);
      arm.rotation.y = Math.atan2(ax, az);
      drone.add(arm);

      const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.012, 8), darkMat);
      rotor.position.set(ax, 0.045, az);
      drone.add(rotor);
    }
  }
  return drone;
}

/**
 * Contoured Executive Private VIP Jet (Gulfstream / Global Express class):
 * Swept low wings + canted winglets, twin rear-fuselage turbofan nacelles,
 * swept T-tail stabilizer, cockpit windshield, illuminated cabin portholes & tricycle gear.
 */
export function buildPrivateVipJetMesh(
  bodyMat: THREE.Material,
  accentMat: THREE.Material,
  darkSteelMat: THREE.Material,
  glassMat: THREE.Material,
  liveryTex?: THREE.Texture,
): THREE.Group {
  const jet = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.28, metalness: 0.65 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16191d, roughness: 0.9, metalness: 0.08 });

  // Streamlined executive cabin cylinder + tapered nose radome & aft boat-tail
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.42, 18.6, 16), bodyMat);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.set(0, 2.45, 0);
  fuselage.castShadow = true;
  jet.add(fuselage);

  const bellyFairing = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.65, 8.8), bodyMat);
  bellyFairing.position.set(0, 1.42, 0.2);
  jet.add(bellyFairing);

  const noseBase = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 1.38, 2.8, 16), bodyMat);
  noseBase.rotation.x = Math.PI / 2;
  noseBase.position.set(0, 2.38, 10.6);
  jet.add(noseBase);

  const radome = new THREE.Mesh(new THREE.ConeGeometry(0.88, 2.4, 16), bodyMat);
  radome.rotation.x = Math.PI / 2;
  radome.position.set(0, 2.28, 13.15);
  jet.add(radome);

  const tailTaper = new THREE.Mesh(new THREE.ConeGeometry(1.42, 5.4, 14), bodyMat);
  tailTaper.rotation.x = -Math.PI / 2;
  tailTaper.position.set(0, 2.48, -11.9);
  jet.add(tailTaper);

  // Wrap-around dark cockpit windshield & twin VIP gold/teal cheatlines + oval cabin windows
  const cockpitGlass = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.56, 1.65), glassMat);
  cockpitGlass.position.set(0, 2.95, 10.25);
  cockpitGlass.rotation.x = 0.28;
  jet.add(cockpitGlass);

  const liveryMat = liveryTex
    ? new THREE.MeshStandardMaterial({ map: liveryTex, roughness: 0.3 })
    : null;

  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 16.4), accentMat);
    stripe.position.set(side * 1.41, 2.24, 0.2);
    jet.add(stripe);

    const goldLine = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 16.0), goldMat);
    goldLine.position.set(side * 1.41, 2.04, 0.2);
    jet.add(goldLine);

    if (liveryMat) {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 1.55), liveryMat);
      panel.position.set(side * 1.44, 2.52, 0.6);
      panel.rotation.y = side < 0 ? -Math.PI / 2 : Math.PI / 2;
      jet.add(panel);
    }

    for (let w = 0; w < 6; w++) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.58), glassMat);
      win.position.set(side * 1.4, 2.66, 6.2 - w * 2.05);
      jet.add(win);
    }

    // Swept supercritical wings + canted winglets
    const innerWing = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.24, 3.2), bodyMat);
    innerWing.position.set(side * 3.8, 1.68, 0.45);
    innerWing.rotation.y = side * 0.34;
    innerWing.rotation.z = side * 0.04;
    innerWing.castShadow = true;
    jet.add(innerWing);

    const outerWing = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.18, 2.1), bodyMat);
    outerWing.position.set(side * 8.6, 1.88, -1.65);
    outerWing.rotation.y = side * 0.44;
    outerWing.rotation.z = side * 0.05;
    jet.add(outerWing);

    const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.65, 1.35), accentMat);
    winglet.position.set(side * 11.1, 2.68, -2.85);
    winglet.rotation.z = -side * 0.22;
    winglet.rotation.y = side * 0.35;
    jet.add(winglet);

    // Twin Rear Fuselage-Mounted Turbofan Engines
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.28, 1.8), darkSteelMat);
    pylon.position.set(side * 1.55, 2.95, -5.85);
    jet.add(pylon);

    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.56, 3.6, 14), bodyMat);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(side * 2.25, 3.05, -6.05);
    jet.add(nacelle);

    const intakeRing = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.09, 8, 16), darkSteelMat);
    intakeRing.position.set(side * 2.25, 3.05, -4.25);
    jet.add(intakeRing);

    const exhaustCone = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.52, 0.65, 12), darkSteelMat);
    exhaustCone.rotation.x = Math.PI / 2;
    exhaustCone.position.set(side * 2.25, 3.05, -8.1);
    jet.add(exhaustCone);

    // Main Landing Gear Bogies
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.45, 8), darkSteelMat);
    strut.position.set(side * 2.1, 0.85, -0.4);
    jet.add(strut);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.34, 12), tireMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 2.1, 0.42, -0.4);
    jet.add(wheel);
  }

  // Swept T-Tail Vertical Fin & High-Mounted Horizontal Stabilizer
  const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.35, 3.15), accentMat);
  vFin.position.set(0, 4.95, -10.55);
  vFin.rotation.x = -0.38;
  jet.add(vFin);

  const hStab = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.2, 1.55), bodyMat);
  hStab.position.set(0, 6.75, -11.45);
  jet.add(hStab);

  // Nose Landing Gear
  const noseStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.5, 8), darkSteelMat);
  noseStrut.position.set(0, 0.9, 8.6);
  jet.add(noseStrut);
  const noseWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.28, 12), tireMat);
  noseWheel.rotation.z = Math.PI / 2;
  noseWheel.position.set(0, 0.32, 8.6);
  jet.add(noseWheel);

  return jet;
}

export function buildTankUnitRig(
  faction: 'ally' | 'enemy',
  camoTex?: THREE.Texture,
  armorNorm?: THREE.Texture,
  iraqiFlagTex?: THREE.Texture,
  sketchfabRegistry?: SketchfabModelRegistry,
  onMeshesAdded?: (meshes: THREE.Mesh[]) => void,
): TankRig {
  const group = new THREE.Group();
  const bodyMeshes: THREE.Mesh[] = [];
  const wheels: THREE.Mesh[] = [];

  const hullMat = new THREE.MeshStandardMaterial({
    color: faction === 'ally' ? (camoTex ? 0xc8c0a8 : 0x8f8368) : 0x563932,
    map: faction === 'ally' && camoTex ? camoTex : null,
    normalMap: armorNorm ?? null,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.56,
    metalness: 0.36,
  });
  const eraMat = new THREE.MeshStandardMaterial({
    color: faction === 'ally' ? 0x776e56 : 0x452d27,
    roughness: 0.62,
    metalness: 0.28,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.42, metalness: 0.78 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.88, metalness: 0.1 });
  const opticMat = new THREE.MeshStandardMaterial({ color: 0x14b8a6, roughness: 0.08, metalness: 0.92 });

  // 1. Lower & Upper Sloped Composite Hull
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.95, 6.9), hullMat);
  lowerHull.position.y = 0.86;
  lowerHull.castShadow = true;
  group.add(lowerHull);
  bodyMeshes.push(lowerHull);

  const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.45, 7.1), hullMat);
  upperDeck.position.set(0, 1.38, 0.05);
  upperDeck.castShadow = true;
  group.add(upperDeck);
  bodyMeshes.push(upperDeck);

  // Sloped Front Glacis Armor Plate
  const glacis = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.42, 1.75), hullMat);
  glacis.position.set(0, 1.12, -3.55);
  glacis.rotation.x = 0.46;
  group.add(glacis);
  bodyMeshes.push(glacis);

  // Rear Engine Louver Deck + Twin Auxiliary Fuel Drums
  const engineDeck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 2.0), darkMat);
  engineDeck.position.set(0, 1.64, 2.3);
  group.add(engineDeck);
  for (const dx of [-0.95, 0.95]) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.15, 10).rotateZ(Math.PI / 2), eraMat);
    drum.position.set(dx, 1.35, 3.72);
    group.add(drum);
  }

  // 2. Left & Right Armored ERA Side Skirts + 6 Pairs of Roadwheels + Sprockets + Tracks
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.36, 12).rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.4, 8).rotateZ(Math.PI / 2);
  for (const sx of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.84, 7.25), eraMat);
    skirt.position.set(sx * 1.92, 1.02, 0);
    skirt.castShadow = true;
    group.add(skirt);
    bodyMeshes.push(skirt);

    // Segmented ERA reactive armor blocks along the side skirt
    for (let k = 0; k < 7; k++) {
      const eraBlock = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.56, 0.88), hullMat);
      eraBlock.position.set(sx * 2.06, 1.06, -2.85 + k * 0.95);
      group.add(eraBlock);
    }

    const trackBelt = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.82, 7.15), rubberMat);
    trackBelt.position.set(sx * 1.62, 0.52, 0);
    group.add(trackBelt);

    for (let w = 0; w < 6; w++) {
      const wz = -2.65 + w * 1.06;
      const wheel = new THREE.Mesh(wheelGeo, eraMat);
      wheel.position.set(sx * 1.65, 0.44, wz);
      group.add(wheel);
      wheels.push(wheel);
      const hub = new THREE.Mesh(hubGeo, darkMat);
      hub.position.set(sx * 1.68, 0.44, wz);
      group.add(hub);
    }
    // Front idler & rear drive sprockets for realistic armored track profile
    for (const sz of [-3.35, 3.35]) {
      const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.42, 12).rotateZ(Math.PI / 2), darkMat);
      sprocket.position.set(sx * 1.66, 0.66, sz);
      group.add(sprocket);
      wheels.push(sprocket);
    }
  }

  // 3. Composite Turret + Angular Cheek Armor + Rear Bustle + Commander Cupola & .50 Cal MG
  const turret = new THREE.Group();
  turret.position.set(0, 1.85, 0.1);

  const turretCore = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.88, 3.4), hullMat);
  turretCore.castShadow = true;
  turret.add(turretCore);
  bodyMeshes.push(turretCore);

  // Angular Front Cheek Armor Wedges
  for (const cx of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.82, 1.35), hullMat);
    cheek.position.set(cx * 0.72, -0.02, -1.78);
    cheek.rotation.y = cx * -0.34;
    turret.add(cheek);
    bodyMeshes.push(cheek);

    // 4-tube Smoke Grenade Dischargers
    const smokePod = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.44), darkMat);
    smokePod.position.set(cx * 1.4, 0.08, -0.85);
    smokePod.rotation.y = cx * 0.25;
    turret.add(smokePod);
  }

  // Rear Turret Bustle & Stowage Rack
  const bustle = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.62, 1.35), eraMat);
  bustle.position.set(0, 0.14, 2.15);
  turret.add(bustle);

  // Commander Cupola + .50 Cal Pintle Heavy Machine Gun
  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.28, 10), hullMat);
  cupola.position.set(0.65, 0.56, 0.35);
  turret.add(cupola);
  const pintleMg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 1.25, 6).rotateX(Math.PI / 2), darkMat);
  pintleMg.position.set(0.65, 0.82, -0.2);
  turret.add(pintleMg);

  // Gunner CITV Thermal Optic Pod
  const citv = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.44), darkMat);
  citv.position.set(-0.68, 0.6, -0.55);
  turret.add(citv);
  const citvLens = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.2), opticMat);
  citvLens.position.set(-0.68, 0.6, -0.78);
  citvLens.rotation.y = Math.PI;
  turret.add(citvLens);

  // 4. Elevating 120mm Smoothbore Cannon Barrel with Recoil Slide Group, Bore Evacuator + Muzzle Brake
  const barrelPivot = new THREE.Group();
  barrelPivot.position.set(0, 0.06, -1.75);

  const mantlet = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.52, 0.65), eraMat);
  barrelPivot.add(mantlet);

  const barrelRecoilGroup = new THREE.Group();
  barrelPivot.add(barrelRecoilGroup);

  const mainBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.14, 4.9, 12).rotateX(Math.PI / 2),
    hullMat,
  );
  mainBarrel.position.set(0, 0, -2.45);
  barrelRecoilGroup.add(mainBarrel);
  bodyMeshes.push(mainBarrel);

  const boreEvac = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.9, 12).rotateX(Math.PI / 2),
    eraMat,
  );
  boreEvac.position.set(0, 0, -2.15);
  barrelRecoilGroup.add(boreEvac);

  const muzzleBrake = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.14, 0.32, 10).rotateX(Math.PI / 2),
    darkMat,
  );
  muzzleBrake.position.set(0, 0, -4.92);
  barrelRecoilGroup.add(muzzleBrake);

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, -5.2);
  barrelRecoilGroup.add(muzzle);

  let flagPoleObj: THREE.Object3D | undefined;
  let flagMeshObj: THREE.Object3D | undefined;
  if (faction === 'ally' && iraqiFlagTex) {
    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 1.8, 6), darkMat);
    flagPole.position.set(-1.12, 1.15, 2.25);
    turret.add(flagPole);
    flagPoleObj = flagPole;
    const flagGeo = new THREE.PlaneGeometry(1.05, 0.6);
    flagGeo.translate(0.52, 0, 0);
    const flagMesh = new THREE.Mesh(
      flagGeo,
      new THREE.MeshStandardMaterial({ map: iraqiFlagTex, roughness: 0.45, side: THREE.DoubleSide }),
    );
    flagMesh.position.set(-1.12, 1.78, 2.25);
    turret.add(flagMesh);
    flagMeshObj = flagMesh;
  }

  turret.add(barrelPivot);
  group.add(turret);
  if (sketchfabRegistry) {
    const sfMeshes: THREE.Mesh[] = [];
    const preserve: THREE.Object3D[] = [muzzle];
    if (flagPoleObj) preserve.push(flagPoleObj);
    if (flagMeshObj) preserve.push(flagMeshObj);
    void sketchfabRegistry.attachToGroup(faction === 'ally' ? 'tank_abrams' : 'tank_woodland', group, {
      preserveChildren: preserve,
      tintHex: faction === 'ally' ? 0xc8c0a8 : 0x563932,
      registerBodyMeshes: sfMeshes,
      onAttached: () => {
        turret.visible = false;
        bodyMeshes.push(...sfMeshes);
        onMeshesAdded?.(sfMeshes);
      },
    });
  }
  return { group, turret, barrelPivot, barrelRecoilGroup, muzzle, hullMat, wheels, bodyMeshes };
}

/**
 * Armored Military Humvee (M1151 Slantback with .50 Cal Roof Turret & Iraqi Flag Antenna)
 */
export function buildHumveeUnitRig(
  iraqiFlagTex?: THREE.Texture,
  camoTex?: THREE.Texture,
  armorNorm?: THREE.Texture,
  sketchfabRegistry?: SketchfabModelRegistry,
  onMeshesAdded?: (meshes: THREE.Mesh[]) => void,
): HumveeRig {
  const group = new THREE.Group();
  const bodyMeshes: THREE.Mesh[] = [];
  const wheels: THREE.Mesh[] = [];

  const hullMat = new THREE.MeshStandardMaterial({
    color: camoTex ? 0xc2b79e : 0x8f8368,
    map: camoTex ?? null,
    normalMap: armorNorm ?? null,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.56,
    metalness: 0.28,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.4, metalness: 0.78 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0b1724, roughness: 0.08, metalness: 0.92 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.88, metalness: 0.08 });
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
  const taillightMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.66, 4.75), hullMat);
  chassis.position.y = 0.82;
  chassis.castShadow = true;
  group.add(chassis);
  bodyMeshes.push(chassis);

  // Sculpted armored cabin + angled roof cap + B-pillar dividers
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.84, 2.35), hullMat);
  cabin.position.set(0, 1.54, 0.15);
  cabin.castShadow = true;
  group.add(cabin);
  bodyMeshes.push(cabin);

  const slantBack = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.72, 1.55), hullMat);
  slantBack.position.set(0, 1.4, 1.62);
  slantBack.rotation.x = 0.42;
  group.add(slantBack);
  bodyMeshes.push(slantBack);

  // Tapered sloped hood + raised intake louver + armored slatted grille + front bull-bar
  const hood = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.42, 1.5), hullMat);
  hood.position.set(0, 1.28, -1.65);
  hood.rotation.x = -0.08;
  group.add(hood);
  bodyMeshes.push(hood);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.34, 0.12), darkMat);
  grille.position.set(0, 1.06, -2.38);
  group.add(grille);

  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.24, 0.28), darkMat);
  frontBumper.position.set(0, 0.68, -2.44);
  group.add(frontBumper);

  for (const hx of [-0.82, 0.82]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), headlightMat);
    hl.position.set(hx, 1.04, -2.4);
    group.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.08), taillightMat);
    tl.position.set(hx, 1.02, 2.4);
    group.add(tl);
    // Side ballistic mirrors & flared wheel-arch fenders
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.1), darkMat);
    mirror.position.set(hx > 0 ? 1.16 : -1.16, 1.55, -0.82);
    group.add(mirror);
    for (const fz of [-1.45, 1.45]) {
      const fender = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 1.15), darkMat);
      fender.position.set(hx > 0 ? 1.18 : -1.18, 0.98, fz);
      group.add(fender);
    }
  }

  // Split armored windshield + side windows
  for (const wx of [-0.46, 0.46]) {
    const ws = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.52, 0.08), glassMat);
    ws.position.set(wx, 1.66, -1.03);
    ws.rotation.x = -0.18;
    group.add(ws);
  }
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.44, 1.95), glassMat);
  sideWin.position.set(0, 1.64, 0.15);
  group.add(sideWin);

  const tireGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.36, 14).rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.4, 10).rotateZ(Math.PI / 2);
  for (const wz of [-1.45, 1.45]) {
    for (const wx of [-1.2, 1.2]) {
      const wheel = new THREE.Mesh(tireGeo, tireMat);
      wheel.position.set(wx, 0.48, wz);
      group.add(wheel);
      wheels.push(wheel);
      const rim = new THREE.Mesh(rimGeo, hullMat);
      rim.position.set(wx, 0.48, wz);
      group.add(rim);
    }
  }

  // Roof Turret Shield + .50 Cal Heavy Machine Gun + Ammo Box
  const turret = new THREE.Group();
  turret.position.set(0, 1.98, 0.05);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.65, 0.24, 12), darkMat);
  turret.add(ring);
  const gunShield = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.68, 0.14), hullMat);
  gunShield.position.set(0, 0.38, -0.45);
  turret.add(gunShield);
  const mgBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.8), darkMat);
  mgBody.position.set(0, 0.44, -0.4);
  turret.add(mgBody);
  const ammoBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.32), hullMat);
  ammoBox.position.set(-0.22, 0.42, -0.36);
  turret.add(ammoBox);
  const mgBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.042, 1.45, 8).rotateX(Math.PI / 2), darkMat);
  mgBarrel.position.set(0, 0.44, -1.25);
  turret.add(mgBarrel);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.44, -2.05);
  turret.add(muzzle);
  group.add(turret);

  let antObj: THREE.Object3D | undefined;
  let flObj: THREE.Object3D | undefined;
  if (iraqiFlagTex) {
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 1.8, 5), darkMat);
    ant.position.set(-0.92, 1.9, 2.05);
    group.add(ant);
    antObj = ant;
    const fl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.75, 0.42),
      new THREE.MeshStandardMaterial({ map: iraqiFlagTex, roughness: 0.48, side: THREE.DoubleSide }),
    );
    fl.position.set(-0.54, 2.55, 2.05);
    group.add(fl);
    flObj = fl;
  }

  if (sketchfabRegistry) {
    const sfMeshes: THREE.Mesh[] = [];
    const preserve: THREE.Object3D[] = [turret];
    if (antObj) preserve.push(antObj);
    if (flObj) preserve.push(flObj);
    void sketchfabRegistry.attachToGroup('escort_humvee', group, {
      preserveChildren: preserve,
      tintHex: 0xc2b79e,
      registerBodyMeshes: sfMeshes,
      onAttached: () => {
        bodyMeshes.push(...sfMeshes);
        onMeshesAdded?.(sfMeshes);
      },
    });
  }

  return { group, turret, muzzle, hullMat, wheels, bodyMeshes };
}

let _cachedMissileFlagMat: THREE.MeshStandardMaterial | null = null;
let _cachedParachuteCanopyGeo: THREE.SphereGeometry | null = null;
let _cachedParachuteFlagMat: THREE.MeshStandardMaterial | null = null;
let _cachedParachuteChordGeo: THREE.CylinderGeometry | null = null;
let _cachedParachuteChordMat: THREE.MeshBasicMaterial | null = null;

export function buildCargoTransportRig(_sketchfabRegistry?: SketchfabModelRegistry): THREE.Group {
  const g = new THREE.Group();
  const lod = new THREE.LOD();
  const hiRes = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.54, metalness: 0.36 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.68 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72, metalness: 0.25 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.85 });
  const ladderMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45, metalness: 0.4 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });

  // Forward/mid pressurized fuselage + cargo bay ceiling & side walls (open at rear for realistic ramp!)
  const fwdFuse = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.65, 10.5, 14).rotateX(Math.PI / 2), bodyMat);
  fwdFuse.position.set(0, 1.85, -3.2);
  hiRes.add(fwdFuse);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.62, 3.6, 14).rotateX(-Math.PI / 2), bodyMat);
  nose.position.set(0, 1.78, -10.2);
  hiRes.add(nose);

  const cockpitGlass = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.62, 1.4), glassMat);
  cockpitGlass.rotation.x = -0.32;
  cockpitGlass.position.set(0, 2.38, -8.55);
  hiRes.add(cockpitGlass);

  // Open rear cargo hold bay (floor, ceiling, left/right armored sidewalls) so boarding troops walk inside!
  const bayFloor = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 6.2), deckMat);
  bayFloor.position.set(0, 0.48, 4.9);
  hiRes.add(bayFloor);
  const bayRoof = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.38, 6.4), bodyMat);
  bayRoof.position.set(0, 3.25, 4.9);
  hiRes.add(bayRoof);
  for (const sx of [-1.32, 1.32]) {
    const bayWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.7, 6.2), bodyMat);
    bayWall.position.set(sx, 1.85, 4.9);
    hiRes.add(bayWall);
  }
  const interiorDeckLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.06, 5.4),
    new THREE.MeshBasicMaterial({ color: 0xfef08a }),
  );
  interiorDeckLight.position.set(0, 3.04, 4.8);
  hiRes.add(interiorDeckLight);

  // High-mounted broad tactical transport wing + horizontal & vertical T-tail
  const wing = new THREE.Mesh(new THREE.BoxGeometry(23.5, 0.44, 3.6), bodyMat);
  wing.position.set(0, 3.45, -1.6);
  hiRes.add(wing);

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.38, 5.1, 3.4), bodyMat);
  tailFin.rotation.x = 0.22;
  tailFin.position.set(0, 5.35, 7.2);
  hiRes.add(tailFin);

  const tailH = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.26, 1.85), bodyMat);
  tailH.position.set(0, 3.6, 7.6);
  hiRes.add(tailH);

  // 4 Turboprop Engine Nacelles + Rotating 4-Blade Propellers
  const propellers: THREE.Group[] = [];
  for (const px of [-7.4, -3.7, 3.7, 7.4]) {
    const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.44, 2.6, 10).rotateX(Math.PI / 2), darkMat);
    eng.position.set(px, 3.1, -2.6);
    hiRes.add(eng);

    const propPivot = new THREE.Group();
    propPivot.position.set(px, 3.1, -4.02);
    for (let b = 0; b < 2; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.35, 0.06), darkMat);
      blade.rotation.z = (b * Math.PI) / 2;
      propPivot.add(blade);
    }
    hiRes.add(propPivot);
    propellers.push(propPivot);
  }

  // Tricycle Heavy Cargo Landing Gear
  for (const gx of [-1.45, 1.45]) {
    for (const gz of [0.2, 1.4]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.28, 10).rotateZ(Math.PI / 2), tireMat);
      wheel.position.set(gx, 0.05, gz);
      hiRes.add(wheel);
    }
  }
  const noseWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 10).rotateZ(Math.PI / 2), tireMat);
  noseWheel.position.set(0, 0.02, -7.8);
  hiRes.add(noseWheel);

  // Articulated Hydraulic Rear Cargo Ramp (swings down to ground when open!)
  const rearRampPivot = new THREE.Group();
  rearRampPivot.position.set(0, 0.48, 7.95);
  const rampSlab = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.18, 3.25), deckMat);
  rampSlab.position.set(0, 0.06, 1.62);
  rearRampPivot.add(rampSlab);
  const rampBevel = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.12, 0.5), ladderMat);
  rampBevel.position.set(0, 0.08, 3.12);
  rearRampPivot.add(rampBevel);
  hiRes.add(rearRampPivot);

  // Upper Tail Hatch Door (lifts upward cleanly when ramp opens)
  const rearUpperDoorPivot = new THREE.Group();
  rearUpperDoorPivot.position.set(0, 3.15, 7.95);
  const upperDoor = new THREE.Mesh(new THREE.BoxGeometry(2.42, 1.25, 0.2), bodyMat);
  upperDoor.position.set(0, -0.62, 0.2);
  rearUpperDoorPivot.add(upperDoor);
  hiRes.add(rearUpperDoorPivot);

  // Articulated Side Paratroop Crew Door
  const sideDoorPivot = new THREE.Group();
  sideDoorPivot.position.set(1.42, 1.5, 2.2);
  const sideDoor = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.85, 1.15), bodyMat);
  sideDoor.position.set(0, 0, 0.58);
  sideDoorPivot.add(sideDoor);
  hiRes.add(sideDoorPivot);

  // Deployable Extraction Boarding Ladder (سلم الصعود والعودة) beneath rear cargo ramp
  const extractionLadder = new THREE.Group();
  extractionLadder.name = 'extractionLadder';
  extractionLadder.position.set(0, -0.4, 7.4);
  extractionLadder.visible = false;
  for (const lx of [-0.48, 0.48]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 11.8, 6), ladderMat);
    rail.position.set(lx, -5.9, 0);
    extractionLadder.add(rail);
  }
  for (let r = 0; r < 11; r++) {
    const rung = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.038, 1.0, 6).rotateZ(Math.PI / 2),
      ladderMat,
    );
    rung.position.set(0, -0.7 - r * 1.04, 0);
    extractionLadder.add(rung);
  }
  hiRes.add(extractionLadder);

  // Lightweight LOD proxy at >= 320m
  const lowRes = new THREE.Group();
  const proxyBody = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.8, 18.0), bodyMat);
  proxyBody.position.y = 1.9;
  lowRes.add(proxyBody);
  const proxyWing = new THREE.Mesh(new THREE.BoxGeometry(22.0, 0.5, 3.2), bodyMat);
  proxyWing.position.set(0, 3.4, -1.6);
  lowRes.add(proxyWing);

  lod.addLevel(hiRes, 0);
  lod.addLevel(lowRes, 320);
  g.add(lod);

  g.userData.extractionLadder = extractionLadder;
  g.userData.rearRampPivot = rearRampPivot;
  g.userData.rearUpperDoorPivot = rearUpperDoorPivot;
  g.userData.sideDoorPivot = sideDoorPivot;
  g.userData.propellers = propellers;
  return g;
}

export function buildParatrooperRig(
  sketchfabRegistry?: SketchfabModelRegistry,
  role: SoldierRole = 'infantry',
  iraqiFlagTex?: THREE.Texture,
): THREE.Group {
  const g = new THREE.Group();
  if (!_cachedParachuteCanopyGeo) {
    _cachedParachuteCanopyGeo = new THREE.SphereGeometry(2.25, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.52);
  }
  if (!_cachedParachuteFlagMat) {
    const tex = iraqiFlagTex ?? createIraqiFlagCanvasTexture();
    _cachedParachuteFlagMat = new THREE.MeshStandardMaterial({
      map: tex,
      side: THREE.DoubleSide,
      roughness: 0.72,
    });
  }
  if (!_cachedParachuteChordGeo) {
    _cachedParachuteChordGeo = new THREE.CylinderGeometry(0.015, 0.015, 2.45, 4);
    _cachedParachuteChordMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  }

  const canopyGroup = new THREE.Group();
  canopyGroup.name = 'parachuteCanopy';
  const canopy = new THREE.Mesh(_cachedParachuteCanopyGeo, _cachedParachuteFlagMat);
  canopy.position.y = 3.85;
  canopyGroup.add(canopy);

  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3;
    const line = new THREE.Mesh(_cachedParachuteChordGeo, _cachedParachuteChordMat!);
    line.position.set(Math.cos(ang) * 0.95, 2.7, Math.sin(ang) * 0.95);
    line.rotation.z = Math.cos(ang) * 0.36;
    line.rotation.x = -Math.sin(ang) * 0.36;
    canopyGroup.add(line);
  }
  g.add(canopyGroup);
  g.userData.canopyGroup = canopyGroup;

  const soldier = buildSoldierUnitRig(
    'ally',
    role,
    false,
    iraqiFlagTex,
    false,
    undefined,
    'iraq_army',
    sketchfabRegistry,
  ).group;
  g.add(soldier);
  return g;
}

export interface EnemyVisualRig {
  group: THREE.Group;
  airframeGroup: THREE.Group;
  lod: THREE.LOD;
  rotors: THREE.Object3D[];
  bodyMeshes: THREE.Mesh[];
  telegraphRing: THREE.Mesh;
}

export function buildEnemyModel(
  type: EnemyType,
  sketchfabRegistry?: SketchfabModelRegistry,
  onMeshesAdded?: (meshes: THREE.Mesh[]) => void,
): EnemyVisualRig {
  const group = new THREE.Group();
  const airframeGroup = new THREE.Group();
  const lod = new THREE.LOD();
  const highDetail = new THREE.Group();
  const medDetail = new THREE.Group();
  const lowDetail = new THREE.Group();
  const rotors: THREE.Object3D[] = [];
  const bodyMeshes: THREE.Mesh[] = [];

  if (type === 'drone') {
    const droneMat = new THREE.MeshStandardMaterial({ color: 0x6b7068, roughness: 0.52, metalness: 0.34 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.38, metalness: 0.72 });

    const delta = new THREE.Shape();
    delta.moveTo(0, 2.6);
    delta.lineTo(2.4, -1.5);
    delta.lineTo(2.4, -2.1);
    delta.lineTo(0.45, -1.7);
    delta.lineTo(0, -2.2);
    delta.lineTo(-0.45, -1.7);
    delta.lineTo(-2.4, -2.1);
    delta.lineTo(-2.4, -1.5);
    delta.closePath();

    const geo = new THREE.ExtrudeGeometry(delta, { depth: 0.26, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08 });
    geo.rotateX(Math.PI / 2);
    const body = new THREE.Mesh(geo, droneMat);
    highDetail.add(body);
    bodyMeshes.push(body);

    for (const sx of [-2.35, 2.35]) {
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 0.7), droneMat);
      tip.position.set(sx, 0.1, -1.75);
      highDetail.add(tip);
    }
    const prop = new THREE.Group();
    prop.position.set(0, 0, -2.35);
    prop.add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.05), darkMat));
    highDetail.add(prop);
    rotors.push(prop);

    // Medium & Distant LODs keep the authentic flat swept-delta wing silhouette (never blocky pyramids!)
    const simpleDelta = new THREE.ExtrudeGeometry(delta, { depth: 0.22, bevelEnabled: false });
    simpleDelta.rotateX(Math.PI / 2);
    medDetail.add(new THREE.Mesh(simpleDelta, droneMat));
    lowDetail.add(new THREE.Mesh(simpleDelta, droneMat));
  } else if (type === 'helicopter') {
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x3b4248, roughness: 0.48, metalness: 0.48 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x0f2436, roughness: 0.06, metalness: 0.94 });
    const rotorMat = new THREE.MeshStandardMaterial({ color: 0x1c2024, roughness: 0.34, metalness: 0.75 });
    const rotorBlurMat = new THREE.MeshBasicMaterial({
      color: 0x1e293b,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
    });

    const fuselage = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.45, 5.6), hullMat);
    fuselage.castShadow = true;
    highDetail.add(fuselage);
    bodyMeshes.push(fuselage);

    const flir = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), rotorMat);
    flir.position.set(0, -0.35, 2.95);
    highDetail.add(flir);
    const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.5, 6).rotateX(Math.PI / 2), rotorMat);
    gun.position.set(0, -0.78, 2.55);
    highDetail.add(gun);
    for (const ex of [-0.96, 0.96]) {
      const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 2.4, 8).rotateX(Math.PI / 2), hullMat);
      nacelle.position.set(ex, 0.52, -0.25);
      highDetail.add(nacelle);
    }

    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 10), canopyMat);
    cockpit.scale.set(0.88, 0.75, 1.45);
    cockpit.position.set(0, 0.22, 2.2);
    highDetail.add(cockpit);

    const stubWing = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.18, 1.0), hullMat);
    stubWing.position.set(0, -0.08, 0.25);
    highDetail.add(stubWing);
    bodyMeshes.push(stubWing);

    for (const px of [-1.8, 1.8]) {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 1.4, 8), rotorMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(px, -0.35, 0.3);
      highDetail.add(pod);
    }

    for (const sx of [-0.95, 0.95]) {
      const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.2, 6).rotateX(Math.PI / 2), rotorMat);
      skid.position.set(sx, -1.15, 0.35);
      highDetail.add(skid);
    }

    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.4, 4.4, 8), hullMat);
    tail.rotation.x = Math.PI / 2;
    tail.position.set(0, 0.3, -4.3);
    highDetail.add(tail);

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.5, 0.8), hullMat);
    fin.position.set(0, 0.95, -6.2);
    highDetail.add(fin);

    const tailRotor = new THREE.Group();
    tailRotor.position.set(0.22, 1.25, -6.25);
    tailRotor.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.5, 0.16), rotorMat));
    tailRotor.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 1.5), rotorMat));
    highDetail.add(tailRotor);
    rotors.push(tailRotor);

    const mainRotor = new THREE.Group();
    mainRotor.position.set(0, 1.05, 0.15);
    mainRotor.add(new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.45, 8), rotorMat));
    mainRotor.add(new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.05, 0.32), rotorMat));
    mainRotor.add(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 8.8), rotorMat));
    const disc = new THREE.Mesh(new THREE.CircleGeometry(4.4, 24), rotorBlurMat);
    disc.rotation.x = -Math.PI / 2;
    mainRotor.add(disc);
    highDetail.add(mainRotor);
    rotors.push(mainRotor);

    // Medium & Distant Helicopter LODs keep boom + tail fin + main rotor silhouette!
    for (const targetGrp of [medDetail, lowDetail]) {
      const mFuse = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.35, 5.4), hullMat);
      targetGrp.add(mFuse);
      const mTail = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.36, 4.2, 6).rotateX(Math.PI / 2), hullMat);
      mTail.position.set(0, 0.3, -4.1);
      targetGrp.add(mTail);
      const mFin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.3, 0.7), hullMat);
      mFin.position.set(0, 0.9, -5.9);
      targetGrp.add(mFin);
      const mDisc = new THREE.Mesh(new THREE.CircleGeometry(4.3, 14), rotorBlurMat);
      mDisc.rotation.x = -Math.PI / 2;
      mDisc.position.y = 1.05;
      targetGrp.add(mDisc);
    }
  } else if (type === 'bomber') {
    // Strategic Heavy Bomber (Tu-160 / B-2 class, 4 engine nacelles, wide swept wing)
    const bomberMat = new THREE.MeshStandardMaterial({ color: 0x333c48, roughness: 0.48, metalness: 0.56 });
    const darkJetMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.3, metalness: 0.85 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.08, metalness: 0.94 });

    const bWingShape = new THREE.Shape();
    bWingShape.moveTo(0, 6.2);
    bWingShape.lineTo(1.2, 2.5);
    bWingShape.lineTo(8.2, -2.4);
    bWingShape.lineTo(8.2, -3.7);
    bWingShape.lineTo(2.4, -2.5);
    bWingShape.lineTo(1.8, -5.2);
    bWingShape.lineTo(0, -4.4);
    bWingShape.lineTo(-1.8, -5.2);
    bWingShape.lineTo(-2.4, -2.5);
    bWingShape.lineTo(-8.2, -3.7);
    bWingShape.lineTo(-8.2, -2.4);
    bWingShape.lineTo(-1.2, 2.5);
    bWingShape.closePath();

    const bWingGeo = new THREE.ExtrudeGeometry(bWingShape, { depth: 0.45, bevelEnabled: true, bevelSize: 0.16, bevelThickness: 0.16 });
    bWingGeo.rotateX(Math.PI / 2);
    const wingMesh = new THREE.Mesh(bWingGeo, bomberMat);
    wingMesh.position.y = 0.25;
    highDetail.add(wingMesh);
    bodyMeshes.push(wingMesh);

    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.05, 11.4, 12).rotateX(Math.PI / 2), bomberMat);
    highDetail.add(fuse);
    bodyMeshes.push(fuse);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.6, 10).rotateX(Math.PI / 2), darkJetMat);
    nose.position.set(0, 0, 7.0);
    highDetail.add(nose);

    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 8), canopyMat);
    cockpit.scale.set(1.1, 0.65, 2.1);
    cockpit.position.set(0, 0.65, 4.1);
    highDetail.add(cockpit);

    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.5, 2.4), bomberMat);
    tailFin.position.set(0, 1.45, -4.4);
    highDetail.add(tailFin);

    const burnerMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.88 });
    for (const ex of [-2.4, -1.35, 1.35, 2.4]) {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.36, 4.2, 8).rotateX(Math.PI / 2), darkJetMat);
      pod.position.set(ex, -0.35, -1.8);
      highDetail.add(pod);
      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.34, 2.6, 8).rotateX(-Math.PI / 2), burnerMat);
      fl.position.set(ex, -0.35, -5.0);
      highDetail.add(fl);
    }

    const simpleBGeo = new THREE.ExtrudeGeometry(bWingShape, { depth: 0.35, bevelEnabled: false });
    simpleBGeo.rotateX(Math.PI / 2);
    for (const targetGrp of [medDetail, lowDetail]) {
      const bw = new THREE.Mesh(simpleBGeo, bomberMat);
      targetGrp.add(bw);
      const bf = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.0, 11, 6).rotateX(Math.PI / 2), bomberMat);
      targetGrp.add(bf);
      const bFin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.3, 2.2), bomberMat);
      bFin.position.set(0, 1.3, -4.2);
      targetGrp.add(bFin);
    }
  } else {
    // Fighter (F-16/Su-27/J-10) & Stealth Strike Jets (F-35/Su-57/J-20)
    const isStealth = type === 'stealth';
    const airframeMat = new THREE.MeshStandardMaterial({
      color: isStealth ? 0x202632 : 0x5c6775,
      roughness: isStealth ? 0.6 : 0.34,
      metalness: isStealth ? 0.44 : 0.7,
      transparent: isStealth,
      opacity: isStealth ? 0.94 : 1.0,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: isStealth ? 0x38bdf8 : 0xf59e0b,
      roughness: 0.06,
      metalness: 0.95,
    });
    const darkJetMat = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.28, metalness: 0.86 });

    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 4.2);
    wingShape.lineTo(0.88, 1.75);
    wingShape.lineTo(5.05, -1.25);
    wingShape.lineTo(5.05, -2.2);
    wingShape.lineTo(1.55, -1.75);
    wingShape.lineTo(1.35, -3.2);
    wingShape.lineTo(0, -2.65);
    wingShape.lineTo(-1.35, -3.2);
    wingShape.lineTo(-1.55, -1.75);
    wingShape.lineTo(-5.05, -2.2);
    wingShape.lineTo(-5.05, -1.25);
    wingShape.lineTo(-0.88, 1.75);
    wingShape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.14,
      bevelSegments: 2,
    });
    wingGeo.rotateX(Math.PI / 2);
    const body = new THREE.Mesh(wingGeo, airframeMat);
    body.position.y = 0.18;
    highDetail.add(body);
    bodyMeshes.push(body);

    const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.82, 7.2, 12), airframeMat);
    fuselage.rotation.x = Math.PI / 2;
    fuselage.scale.set(1.25, 1, 0.65);
    highDetail.add(fuselage);
    bodyMeshes.push(fuselage);

    const radome = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.65, 10).rotateX(Math.PI / 2), darkJetMat);
    radome.position.set(0, 0.04, 4.35);
    highDetail.add(radome);
    const pitot = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.03, 0.75, 5).rotateX(Math.PI / 2), darkJetMat);
    pitot.position.set(0, 0.04, 5.45);
    highDetail.add(pitot);

    for (const sx of [-0.72, 0.72]) {
      const intake = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 2.2), darkJetMat);
      intake.position.set(sx, -0.05, 0.45);
      highDetail.add(intake);
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 6).rotateX(Math.PI / 2), darkJetMat);
      rail.position.set(sx * 3.1, -0.14, -1.1);
      highDetail.add(rail);
      const navLight = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 6, 6),
        new THREE.MeshBasicMaterial({ color: sx < 0 ? 0xef4444 : 0x22c55e }),
      );
      navLight.position.set(sx > 0 ? 5.02 : -5.02, 0.08, -1.7);
      highDetail.add(navLight);
    }

    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), canopyMat);
    canopy.scale.set(0.82, 0.66, 2.45);
    canopy.position.set(0, 0.44, 1.65);
    highDetail.add(canopy);

    for (const sx of [-0.74, 0.74]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.55, 1.5), airframeMat);
      fin.position.set(sx, 0.78, -2.35);
      fin.rotation.z = sx > 0 ? -0.34 : 0.34;
      highDetail.add(fin);
    }

    const burnerOuterMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9 });
    const burnerCoreMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    for (const bx of [-0.36, 0.36]) {
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.55, 10).rotateX(Math.PI / 2), darkJetMat);
      nozzle.position.set(bx, 0, -3.45);
      highDetail.add(nozzle);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 2.5, 10), burnerOuterMat);
      flame.rotation.x = -Math.PI / 2;
      flame.position.set(bx, 0, -4.35);
      highDetail.add(flame);
      const core = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.25, 8), burnerCoreMat);
      core.rotation.x = -Math.PI / 2;
      core.position.set(bx, 0, -3.78);
      highDetail.add(core);
    }

    // Medium & Distant Jet LODs preserve the real swept-wing fighter silhouette + twin vertical stabilizers + afterburner!
    const simpleWingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.28, bevelEnabled: false });
    simpleWingGeo.rotateX(Math.PI / 2);
    for (const targetGrp of [medDetail, lowDetail]) {
      const sw = new THREE.Mesh(simpleWingGeo, airframeMat);
      sw.position.y = 0.16;
      targetGrp.add(sw);
      const sf = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.75, 7.0, 6).rotateX(Math.PI / 2), airframeMat);
      targetGrp.add(sf);
      for (const sx of [-0.74, 0.74]) {
        const sFin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.45, 1.4), airframeMat);
        sFin.position.set(sx, 0.72, -2.35);
        sFin.rotation.z = sx > 0 ? -0.34 : 0.34;
        targetGrp.add(sFin);
      }
      const sBurner = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.8, 6).rotateX(-Math.PI / 2), burnerOuterMat);
      sBurner.position.z = -4.5;
      targetGrp.add(sBurner);
    }
  }

  lod.addLevel(highDetail, 0);
  lod.addLevel(medDetail, 140);
  lod.addLevel(lowDetail, 270);
  airframeGroup.add(lod);
  group.add(airframeGroup);

  if (sketchfabRegistry) {
    const slotMap: Record<EnemyType, SketchfabSlotId> = {
      drone: 'enemy_drone',
      helicopter: 'enemy_helicopter',
      fighter: 'fighter_jet_f15',
      stealth: 'enemy_stealth',
      bomber: 'enemy_bomber',
    };
    const sfMeshes: THREE.Mesh[] = [];
    void sketchfabRegistry.attachToGroup(slotMap[type], airframeGroup, {
      yawOffsetRad: type === 'fighter' ? Math.PI : 0,
      registerBodyMeshes: sfMeshes,
      onAttached: () => {
        lod.visible = false;
        bodyMeshes.push(...sfMeshes);
        onMeshesAdded?.(sfMeshes);
      },
    });
  }

  const telegraphRing = new THREE.Mesh(
    new THREE.RingGeometry(2.9, 3.5, 24),
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    }),
  );
  telegraphRing.visible = false;
  group.add(telegraphRing);
  group.scale.setScalar(1.06);

  return { group, airframeGroup, lod, rotors, bodyMeshes, telegraphRing };
}

/**
 * Multi-part armored SUV for diplomatic airport motorcades (wheels, fenders, sloped hood, tinted greenhouse, grille).
 */
export function buildAirportVipSuvGroup(
  bodyMat: THREE.Material,
  darkMat: THREE.Material,
  glassMat: THREE.Material,
  tireMat: THREE.Material,
): THREE.Group {
  const suv = new THREE.Group();
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.78, 2.08), bodyMat);
  lowerHull.position.set(0, 0.68, 0);
  suv.add(lowerHull);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.42, 1.94), bodyMat);
  hood.position.set(1.48, 1.12, 0);
  hood.rotation.z = -0.09;
  suv.add(hood);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.78, 1.9), bodyMat);
  cabin.position.set(-0.45, 1.42, 0);
  suv.add(cabin);
  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.48, 1.94), glassMat);
  sideGlass.position.set(-0.45, 1.46, 0);
  suv.add(sideGlass);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 1.78), glassMat);
  windshield.position.set(0.84, 1.42, 0);
  windshield.rotation.z = 0.28;
  suv.add(windshield);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 1.5), darkMat);
  grille.position.set(2.32, 0.84, 0);
  suv.add(grille);
  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 12).rotateX(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.31, 10).rotateX(Math.PI / 2);
  for (const wx of [-1.4, 1.4]) {
    for (const wz of [-0.96, 0.96]) {
      const wheel = new THREE.Mesh(wheelGeo, tireMat);
      wheel.position.set(wx, 0.38, wz);
      suv.add(wheel);
      const rim = new THREE.Mesh(rimGeo, darkMat);
      rim.position.set(wx, 0.38, wz);
      suv.add(rim);
    }
  }
  for (const mz of [-1.04, 1.04]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.2), darkMat);
    mirror.position.set(0.75, 1.32, mz);
    suv.add(mirror);
  }
  return suv;
}

export interface TransportCargoPlaneRig {
  group: THREE.Group;
  props: THREE.Object3D[];
}

/**
 * Multi-part 4-engine High-Wing Tactical Cargo & Paradrop Lifter (C-130 / Il-76 class).
 */
export function buildTransportCargoPlaneRig(accentHex = 0x64748b): TransportCargoPlaneRig {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.56, metalness: 0.22 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.46, metalness: 0.45 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.14, metalness: 0.88 });
  const props: THREE.Object3D[] = [];

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.6, 15.5, 14).rotateX(Math.PI / 2), hullMat);
  fuselage.position.y = 2.6;
  group.add(fuselage);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.54, 12, 10), hullMat);
  nose.scale.set(1, 0.94, 1.8);
  nose.position.set(0, 2.48, 8.1);
  group.add(nose);

  const cockpitGlass = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.65, 1.45), glassMat);
  cockpitGlass.position.set(0, 3.2, 8.2);
  cockpitGlass.rotation.x = 0.32;
  group.add(cockpitGlass);

  const ramp = new THREE.Mesh(new THREE.ConeGeometry(1.55, 4.6, 12).rotateX(-Math.PI / 2), hullMat);
  ramp.position.set(0, 2.75, -9.9);
  group.add(ramp);

  // High main wing + 4 turboprop nacelles + spinning rotors
  const wing = new THREE.Mesh(new THREE.BoxGeometry(24.0, 0.38, 3.4), hullMat);
  wing.position.set(0, 3.95, 0.4);
  group.add(wing);

  for (const ex of [-7.6, -3.9, 3.9, 7.6]) {
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 2.8, 8).rotateX(Math.PI / 2), darkMat);
    nacelle.position.set(ex, 3.65, 1.4);
    group.add(nacelle);
    const propPivot = new THREE.Group();
    propPivot.position.set(ex, 3.65, 2.88);
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 0.06), darkMat);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 0.06), darkMat);
    propPivot.add(blade1);
    propPivot.add(blade2);
    group.add(propPivot);
    props.push(propPivot);
  }

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.6, 3.0), hullMat);
  tailFin.position.set(0, 5.8, -9.2);
  tailFin.rotation.x = -0.28;
  group.add(tailFin);
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.24, 1.8), hullMat);
  hStab.position.set(0, 4.2, -9.6);
  group.add(hStab);

  return { group, props };
}

export interface TransportHelicopterRig {
  group: THREE.Group;
  mainRotor: THREE.Group;
  tailRotor: THREE.Group;
}

/**
 * Multi-part Tactical Troop Assault Helicopter (Black Hawk / Mi-17 hybrid) for airmobile LZs.
 */
export function buildTransportHelicopterRig(accentHex = 0x3b4d2e): TransportHelicopterRig {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.56, metalness: 0.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.44, metalness: 0.5 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.14, metalness: 0.88 });

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.9, 5.4), hullMat);
  cabin.position.set(0, 1.75, 0);
  group.add(cabin);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.12, 10, 8), hullMat);
  nose.scale.set(0.96, 0.85, 1.55);
  nose.position.set(0, 1.55, 2.8);
  group.add(nose);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.86, 1.5), glassMat);
  canopy.position.set(0, 2.08, 2.55);
  canopy.rotation.x = 0.24;
  group.add(canopy);

  for (const sx of [-0.62, 0.62]) {
    const enginePod = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 2.5, 8).rotateX(Math.PI / 2), darkMat);
    enginePod.position.set(sx, 2.85, 0.2);
    group.add(enginePod);
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.6, 6).rotateX(Math.PI / 2), darkMat);
    skid.position.set(sx * 1.55, 0.22, 0.2);
    group.add(skid);
    for (const sz of [-1.2, 1.4]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.72, 6), darkMat);
      strut.position.set(sx * 1.3, 0.55, sz);
      strut.rotation.z = sx > 0 ? 0.38 : -0.38;
      group.add(strut);
    }
  }

  const tailBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.52, 6.2, 8).rotateX(Math.PI / 2), hullMat);
  tailBoom.position.set(0, 2.15, -5.4);
  group.add(tailBoom);
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.85, 1.15), hullMat);
  tailFin.position.set(0, 3.05, -8.2);
  tailFin.rotation.x = -0.25;
  group.add(tailFin);

  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 3.32, 0.25);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.38, 8), darkMat);
  mainRotor.add(hub);
  for (let b = 0; b < 4; b++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.05, 0.32), darkMat);
    blade.rotation.y = (b * Math.PI) / 2;
    mainRotor.add(blade);
  }
  group.add(mainRotor);

  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.25, 3.65, -8.3);
  for (let b = 0; b < 2; b++) {
    const tBlade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.7, 0.16), darkMat);
    tBlade.rotation.x = (b * Math.PI) / 2;
    tailRotor.add(tBlade);
  }
  group.add(tailRotor);

  return { group, mainRotor, tailRotor };
}

export interface LogisticsResupplyTruckRig {
  group: THREE.Group;
  wheels: THREE.Mesh[];
}

/**
 * Multi-part 6x6 Armored Logistics & Munitions Resupply Truck (missile canisters + fuel drums).
 */
export function buildLogisticsResupplyTruckRig(accentHex = 0x556046): LogisticsResupplyTruckRig {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.62, metalness: 0.2 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.4 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.16, metalness: 0.85 });
  const canisterMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45, metalness: 0.32 });
  const wheels: THREE.Mesh[] = [];

  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.48, 6.8), darkMat);
  frame.position.set(0, 0.72, 0);
  group.add(frame);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.25, 1.65, 2.05), hullMat);
  cab.position.set(0, 1.72, 2.25);
  group.add(cab);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.88, 1.15), hullMat);
  hood.position.set(0, 1.32, 3.45);
  group.add(hood);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.62, 0.12), glassMat);
  windshield.position.set(0, 2.05, 3.29);
  windshield.rotation.x = -0.14;
  group.add(windshield);

  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.28, 4.4), hullMat);
  bedFloor.position.set(0, 1.08, -1.05);
  group.add(bedFloor);
  for (const sx of [-1.14, 1.14]) {
    const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.78, 4.4), hullMat);
    sideRail.position.set(sx, 1.55, -1.05);
    group.add(sideRail);
  }
  // Stacked tactical missile canisters + fuel drums
  for (const cz of [-2.4, -1.1, 0.2]) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.75, 0.95), canisterMat);
    crate.position.set(0, 1.58, cz);
    group.add(crate);
  }
  const tireGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.34, 12).rotateZ(Math.PI / 2);
  for (const wz of [-2.55, -0.95, 2.25]) {
    for (const wx of [-1.2, 1.2]) {
      const wheel = new THREE.Mesh(tireGeo, darkMat);
      wheel.position.set(wx, 0.48, wz);
      group.add(wheel);
      wheels.push(wheel);
    }
  }

  return { group, wheels };
}

export interface AttackDroneRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  gimbalBall: THREE.Group;
  muzzles: THREE.Vector3[];
  thrusterFlame: THREE.Mesh;
}

/**
 * Large Stealth Armed Attack UCAV Drone Rig (Bayraktar Akinci / Reaper / X-47B hybrid)
 * with ventral electro-optical tracking gimbal & precision twin missile pylons.
 */
export function buildAttackDroneRig(sketchfabRegistry?: SketchfabModelRegistry): AttackDroneRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const hullMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.36, metalness: 0.72 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.28, metalness: 0.82 });
  const ordnanceMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.38, metalness: 0.65 });
  const opticMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  // Fuselage & nose radome
  const fuselage = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.68, 9.6, 12).rotateX(Math.PI / 2).scale(1.45, 0.72, 1),
    hullMat,
  );
  bodyGroup.add(fuselage);

  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.64, 2.5, 12).rotateX(-Math.PI / 2).scale(1.3, 0.65, 1),
    hullMat,
  );
  nose.position.set(0, -0.05, -5.85);
  bodyGroup.add(nose);

  // Swept wide wingspan (14m span)
  for (const sx of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.18, 2.35), hullMat);
    wing.position.set(sx * 3.7, 0.08, 0.45);
    wing.rotation.y = sx * -0.32;
    wing.rotation.z = sx * 0.04;
    bodyGroup.add(wing);

    const vTail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.45, 1.65), trimMat);
    vTail.position.set(sx * 1.15, 0.78, 3.6);
    vTail.rotation.z = sx * -0.42;
    bodyGroup.add(vTail);

    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 1.4), trimMat);
    pylon.position.set(sx * 2.4, -0.22, 0.35);
    bodyGroup.add(pylon);

    const agm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.2, 8).rotateX(Math.PI / 2), ordnanceMat);
    agm.position.set(sx * 2.4, -0.48, 0.15);
    bodyGroup.add(agm);
  }

  const intake = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.46, 2.2), trimMat);
  intake.position.set(0, 0.56, 1.3);
  bodyGroup.add(intake);

  const thrusterFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 1.6, 8).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 }),
  );
  thrusterFlame.position.set(0, 0.04, 5.5);
  bodyGroup.add(thrusterFlame);

  // Ventral Optical Tracking Gimbal Turret
  const gimbalBall = new THREE.Group();
  gimbalBall.position.set(0, -0.62, -2.5);
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), trimMat);
  gimbalBall.add(sphere);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.16, 10).rotateX(Math.PI / 2), opticMat);
  lens.position.set(0, -0.06, -0.38);
  gimbalBall.add(lens);
  group.add(gimbalBall);

  if (sketchfabRegistry) {
    void sketchfabRegistry.attachLocalGlb(
      ATTACK_DRONE_LOCAL_GLB_URL,
      bodyGroup,
      14.5,
      0,
      {
        preserveChildren: [thrusterFlame],
        forceReplace: true,
        centerOnOriginY: true,
      },
    );
  }

  return {
    group,
    bodyGroup,
    gimbalBall,
    muzzles: [new THREE.Vector3(-2.4, -0.58, -0.9), new THREE.Vector3(2.4, -0.58, -0.9)],
    thrusterFlame,
  };
}


