import * as THREE from 'three';

function createTangentNormalFromCanvas(
  source: HTMLCanvasElement,
  strength: number,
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

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

export interface SharedPbrNormals {
  metalBrushedNormal: THREE.CanvasTexture;
  armorPlateNormal: THREE.CanvasTexture;
  tireTreadNormal: THREE.CanvasTexture;
  rockStrataNormal: THREE.CanvasTexture;
  concreteRoughNormal: THREE.CanvasTexture;
}

let _cachedNormals: SharedPbrNormals | null = null;

export function getSharedPbrNormals(): SharedPbrNormals {
  if (_cachedNormals) return _cachedNormals;

  // 1. Brushed steel / fuselage rivet panels
  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = 128;
  metalCanvas.height = 128;
  const mCtx = metalCanvas.getContext('2d')!;
  mCtx.fillStyle = '#808080';
  mCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    mCtx.fillStyle = y % 4 === 0 ? '#8c8c8c' : '#767676';
    mCtx.fillRect(0, y, 128, 1);
  }
  mCtx.strokeStyle = '#505050';
  mCtx.lineWidth = 2;
  mCtx.strokeRect(2, 2, 124, 60);
  mCtx.strokeRect(2, 66, 124, 60);
  mCtx.fillStyle = '#c4c4c4';
  for (let rx = 10; rx < 122; rx += 16) {
    mCtx.fillRect(rx, 6, 2, 2);
    mCtx.fillRect(rx, 54, 2, 2);
    mCtx.fillRect(rx, 70, 2, 2);
    mCtx.fillRect(rx, 118, 2, 2);
  }
  const metalBrushedNormal = createTangentNormalFromCanvas(metalCanvas, 1.8, 2, 2);

  // 2. Rolled armor plating + weld seams
  const armorCanvas = document.createElement('canvas');
  armorCanvas.width = 128;
  armorCanvas.height = 128;
  const aCtx = armorCanvas.getContext('2d')!;
  aCtx.fillStyle = '#7e7e7e';
  aCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 420; i++) {
    const px = (i * 47) % 128;
    const py = (i * 83) % 128;
    aCtx.fillStyle = i % 2 === 0 ? '#8a8a8a' : '#707070';
    aCtx.fillRect(px, py, 3, 2);
  }
  aCtx.strokeStyle = '#484848';
  aCtx.lineWidth = 2;
  aCtx.strokeRect(1, 1, 62, 126);
  aCtx.strokeRect(65, 1, 62, 126);
  const armorPlateNormal = createTangentNormalFromCanvas(armorCanvas, 2.2, 2, 2);

  // 3. Heavy off-road tire chevron tread
  const tireCanvas = document.createElement('canvas');
  tireCanvas.width = 128;
  tireCanvas.height = 128;
  const tCtx = tireCanvas.getContext('2d')!;
  tCtx.fillStyle = '#505050';
  tCtx.fillRect(0, 0, 128, 128);
  tCtx.strokeStyle = '#dcdcdc';
  tCtx.lineWidth = 7;
  for (let y = -16; y < 144; y += 16) {
    tCtx.beginPath();
    tCtx.moveTo(0, y);
    tCtx.lineTo(64, y + 12);
    tCtx.lineTo(128, y);
    tCtx.stroke();
  }
  const tireTreadNormal = createTangentNormalFromCanvas(tireCanvas, 3.0, 2, 3);

  // 4. Stratified wet basalt / granite cave rock
  const rockCanvas = document.createElement('canvas');
  rockCanvas.width = 128;
  rockCanvas.height = 128;
  const rCtx = rockCanvas.getContext('2d')!;
  rCtx.fillStyle = '#787878';
  rCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) {
    const x = (i * 37) % 128;
    const y = (i * 59) % 128;
    const w = 8 + (i % 18);
    const h = 4 + (i % 9);
    rCtx.fillStyle = i % 3 === 0 ? '#a8a8a8' : i % 3 === 1 ? '#4e4e4e' : '#858585';
    rCtx.fillRect(x, y, w, h);
  }
  const rockStrataNormal = createTangentNormalFromCanvas(rockCanvas, 3.2, 4, 4);

  // 5. Poured concrete slab / blast-wall grain
  const concCanvas = document.createElement('canvas');
  concCanvas.width = 128;
  concCanvas.height = 128;
  const cCtx = concCanvas.getContext('2d')!;
  cCtx.fillStyle = '#808080';
  cCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 600; i++) {
    const x = (i * 53) % 128;
    const y = (i * 97) % 128;
    cCtx.fillStyle = i % 2 === 0 ? '#929292' : '#6c6c6c';
    cCtx.fillRect(x, y, 2, 2);
  }
  cCtx.strokeStyle = '#565656';
  cCtx.lineWidth = 1.5;
  cCtx.strokeRect(0, 0, 128, 64);
  const concreteRoughNormal = createTangentNormalFromCanvas(concCanvas, 2.0, 2, 2);

  _cachedNormals = {
    metalBrushedNormal,
    armorPlateNormal,
    tireTreadNormal,
    rockStrataNormal,
    concreteRoughNormal,
  };
  return _cachedNormals;
}
