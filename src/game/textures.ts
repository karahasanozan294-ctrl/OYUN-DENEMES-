import * as THREE from 'three';

export interface ProceduralTextureSet {
  woodDeckMap: THREE.CanvasTexture;
  woodDeckBump: THREE.CanvasTexture;
  woodDeckNormal: THREE.CanvasTexture;
  woodDeckRoughness: THREE.CanvasTexture;
  woodDeckAoMap: THREE.CanvasTexture;
  hullPlankMap: THREE.CanvasTexture;
  hullPlankBump: THREE.CanvasTexture;
  hullPlankNormal: THREE.CanvasTexture;
  hullRoughnessMap: THREE.CanvasTexture;
  hullAoMap: THREE.CanvasTexture;
  plainSailMap: THREE.CanvasTexture;
  sailWeaveBump: THREE.CanvasTexture;
  sternWindowMap: THREE.CanvasTexture;
  terrainDetailMap: THREE.CanvasTexture;
  terrainBumpMap: THREE.CanvasTexture;
  terrainCliffNormal: THREE.CanvasTexture;
  stoneBlockMap: THREE.CanvasTexture;
  stoneBlockNormal: THREE.CanvasTexture;
  stuccoWallMap: THREE.CanvasTexture;
  stuccoWallNormal: THREE.CanvasTexture;
  roofTileMap: THREE.CanvasTexture;
  roofTileNormal: THREE.CanvasTexture;
  metalNormalMap: THREE.CanvasTexture;
  metalRoughnessMap: THREE.CanvasTexture;
  mastWoodMap: THREE.CanvasTexture;
  mastWoodNormal: THREE.CanvasTexture;
  palmFrondMap: THREE.CanvasTexture;
  palmFrondNormal: THREE.CanvasTexture;
  foamSprite: THREE.CanvasTexture;
  smokeSprite: THREE.CanvasTexture;
  wakeSprite: THREE.CanvasTexture;
}

export function disposeProceduralTextureSet(set: ProceduralTextureSet): void {
  Object.values(set).forEach((tex) => {
    if (tex && typeof tex.dispose === 'function') {
      tex.dispose();
    }
  });
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function heightCanvasToNormalTexture(
  srcCanvas: HTMLCanvasElement,
  strength: number,
  repX: number,
  repY: number,
  aniso: number
): THREE.CanvasTexture {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const srcCtx = srcCanvas.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;
  const [normC, normCtx] = makeCanvas(w, h);
  const outImg = normCtx.createImageData(w, h);
  const out = outImg.data;

  const sample = (x: number, y: number): number => {
    const cx = (x + w) % w;
    const cy = (y + h) % h;
    return srcData[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hU = sample(x, y - 1);
      const hD = sample(x, y + 1);
      let nx = (hL - hR) * strength;
      let ny = (hU - hD) * strength;
      let nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      const idx = (y * w + x) * 4;
      out[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  normCtx.putImageData(outImg, 0, 0);
  const tex = new THREE.CanvasTexture(normC);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.anisotropy = aniso;
  return tex;
}

function drawCanvasWeaveAndSeams(ctx: CanvasRenderingContext2D, baseHex: string, w: number, h: number): void {
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  // Subtle woven linen grain
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.04)' : 'rgba(255,248,230,0.04)';
    ctx.fillRect(x, y, 2 + Math.random() * 14, 1.5);
  }

  // Draped fabric vertical tension creases
  for (let c = 0; c < 12; c++) {
    const cx = (c + 0.5) * (w / 12);
    const g = ctx.createLinearGradient(cx - 18, 0, cx + 18, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, c % 2 === 0 ? 'rgba(255,248,232,0.07)' : 'rgba(20,14,8,0.07)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 18, 0, 36, h);
  }

  // Vertical stitched sailcloth panels
  const panels = 8;
  const pw = w / panels;
  for (let p = 0; p < panels; p++) {
    const x = p * pw;
    const shade = ((p * 19) % 14) - 7;
    ctx.fillStyle = shade > 0 ? `rgba(255,245,220,0.045)` : `rgba(40,28,15,0.055)`;
    ctx.fillRect(x, 0, pw, h);

    ctx.fillStyle = 'rgba(34,22,10,0.26)';
    ctx.fillRect(x, 0, 2.2, h);
    ctx.fillStyle = 'rgba(255,250,235,0.16)';
    ctx.fillRect(x + 2.2, 0, 1.5, h);
  }

  // Horizontal reefing bands & rope reef points
  for (let ry = Math.floor(h * 0.25); ry < h * 0.88; ry += Math.floor(h * 0.25)) {
    ctx.fillStyle = 'rgba(28,18,10,0.22)';
    ctx.fillRect(0, ry, w, 6);
    ctx.fillStyle = 'rgba(255,248,232,0.12)';
    ctx.fillRect(0, ry + 6, w, 2);
    for (let rx = pw * 0.5; rx < w; rx += pw * 0.5) {
      ctx.fillStyle = 'rgba(36,24,12,0.55)';
      ctx.fillRect(rx - 1.5, ry - 5, 3, 16);
    }
  }

  // Outer perimeter bolt-rope hem + corner reinforcement patches + salt/gunsmoke weathering
  const edgeGrad = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.14, w * 0.5, h * 0.5, w * 0.72);
  edgeGrad.addColorStop(0, 'rgba(255,246,222,0.03)');
  edgeGrad.addColorStop(0.68, 'rgba(24,18,12,0.12)');
  edgeGrad.addColorStop(1, 'rgba(18,12,8,0.48)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical buntline wear streaks
  for (const bx of [w * 0.25, w * 0.5, w * 0.75]) {
    ctx.fillStyle = 'rgba(28,18,10,0.16)';
    ctx.fillRect(bx - 1.5, 0, 3, h);
  }

  // Diagonal canvas corner patches (clews & head cringles)
  ctx.fillStyle = 'rgba(54,36,20,0.22)';
  const pSz = 62;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(pSz, 0); ctx.lineTo(0, pSz); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(w, 0); ctx.lineTo(w - pSz, 0); ctx.lineTo(w, pSz); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(pSz, h); ctx.lineTo(0, h - pSz); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(w, h); ctx.lineTo(w - pSz, h); ctx.lineTo(w, h - pSz); ctx.closePath(); ctx.fill();

  ctx.strokeStyle = 'rgba(42,28,15,0.68)';
  ctx.lineWidth = 11;
  ctx.strokeRect(5.5, 5.5, w - 11, h - 11);
}

export function createProceduralTextureSet(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // Deterministic organic 2D wood-ring grain synthesizer (cathedral growth rings + porous oak fibers)
  const hash2 = (ix: number, iy: number): number => {
    const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  };
  const vnoise2 = (x: number, y: number): number => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy);
    const b = hash2(ix + 1, iy);
    const c = hash2(ix, iy + 1);
    const d = hash2(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  const paintOakPlankPixelBlock = (
    albedoData: Uint8ClampedArray,
    heightData: Uint8ClampedArray,
    roughData: Uint8ClampedArray,
    aoData: Uint8ClampedArray,
    res: number,
    horizontal: boolean,
    plankCount: number,
    baseR: number,
    baseG: number,
    baseB: number,
    wetBottom: boolean
  ): void => {
    const plankSpan = res / plankCount;
    for (let y = 0; y < res; y++) {
      for (let x = 0; x < res; x++) {
        const u = horizontal ? y : x;
        const v = horizontal ? x : y;
        const pIdx = Math.floor(u / plankSpan);
        const localU = u - pIdx * plankSpan;
        const seamDist = Math.min(localU, plankSpan - localU);

        // Staggered butt joints every ~280px
        const buttPeriod = 276;
        const buttOffset = ((pIdx * 163) % buttPeriod);
        const localV = (v + buttOffset) % buttPeriod;
        const buttDist = Math.min(localV, buttPeriod - localV);
        const boardId = pIdx * 17 + Math.floor((v + buttOffset) / buttPeriod) * 31;

        const isSeam = seamDist < 2.3 || buttDist < 2.1;
        const bevel = Math.min(1, Math.min(seamDist, buttDist) / 6.5);

        // Unique per-board tone + warped wood cathedral rings + porous fiber streaks
        const boardTone = (hash2(boardId, 3.1) - 0.5) * 26;
        const grainShift = hash2(boardId, 9.7) * 40;
        const warp = vnoise2(u * 0.055 + grainShift, v * 0.008 + grainShift) * 3.4;
        const ringPos = (localU * 0.24 + warp + Math.sin(v * 0.015 + boardId) * 1.4);
        const ring = Math.sin(ringPos * Math.PI) * 0.5 + 0.5;
        const fineFiber = vnoise2(u * 0.65 + boardId, v * 0.045) * 0.65 + vnoise2(u * 1.4, v * 0.14) * 0.35;
        const woodPattern = ring * 0.52 + fineFiber * 0.48;

        // Treenail pegs near butt joints
        let pegMask = 0;
        if (buttDist > 6 && buttDist < 13) {
          const dPeg1 = Math.hypot(localU - plankSpan * 0.24, buttDist - 9.5);
          const dPeg2 = Math.hypot(localU - plankSpan * 0.76, buttDist - 9.5);
          if (dPeg1 < 2.6 || dPeg2 < 2.6) pegMask = 1;
        }

        const idx = (y * res + x) * 4;
        if (isSeam) {
          albedoData[idx] = 20;
          albedoData[idx + 1] = 13;
          albedoData[idx + 2] = 8;
          albedoData[idx + 3] = 255;

          heightData[idx] = heightData[idx + 1] = heightData[idx + 2] = 22;
          heightData[idx + 3] = 255;

          roughData[idx] = roughData[idx + 1] = roughData[idx + 2] = 242;
          roughData[idx + 3] = 255;

          aoData[idx] = aoData[idx + 1] = aoData[idx + 2] = 65;
          aoData[idx + 3] = 255;
        } else {
          const shade = (woodPattern - 0.5) * 44 + boardTone + (bevel - 0.5) * 14 - pegMask * 34;
          const wetFactor = wetBottom ? Math.min(1, y / (res * 0.52)) : 1.0;
          const wetMul = wetBottom ? 0.72 + 0.28 * wetFactor : 1.0;

          albedoData[idx] = Math.max(8, Math.min(255, Math.round((baseR + shade) * wetMul)));
          albedoData[idx + 1] = Math.max(6, Math.min(255, Math.round((baseG + shade * 0.76) * wetMul)));
          albedoData[idx + 2] = Math.max(4, Math.min(255, Math.round((baseB + shade * 0.52) * wetMul)));
          albedoData[idx + 3] = 255;

          const hVal = Math.max(40, Math.min(248, Math.round(115 + bevel * 58 + woodPattern * 46 - pegMask * 38)));
          heightData[idx] = heightData[idx + 1] = heightData[idx + 2] = hVal;
          heightData[idx + 3] = 255;

          const rBase = wetBottom ? 88 + wetFactor * 88 : 168;
          const rVal = Math.max(45, Math.min(245, Math.round(rBase + (1 - woodPattern) * 42)));
          roughData[idx] = roughData[idx + 1] = roughData[idx + 2] = rVal;
          roughData[idx + 3] = 255;

          const aoVal = Math.max(105, Math.min(255, Math.round(165 + bevel * 78 + woodPattern * 12 - pegMask * 45)));
          aoData[idx] = aoData[idx + 1] = aoData[idx + 2] = aoVal;
          aoData[idx + 3] = 255;
        }
      }
    }
  };

  // 1. Photorealistic Weathered Teak Deck Map + Bump + Normal + Roughness + AO (1024x1024)
  const deckRes = 1024;
  const [deckC, deckCtx] = makeCanvas(deckRes, deckRes);
  const [deckBumpC, deckBumpCtx] = makeCanvas(deckRes, deckRes);
  const [deckRoughC, deckRoughCtx] = makeCanvas(deckRes, deckRes);
  const [deckAoC, deckAoCtx] = makeCanvas(deckRes, deckRes);

  const deckImg = deckCtx.createImageData(deckRes, deckRes);
  const deckHImg = deckBumpCtx.createImageData(deckRes, deckRes);
  const deckRImg = deckRoughCtx.createImageData(deckRes, deckRes);
  const deckAoImg = deckAoCtx.createImageData(deckRes, deckRes);

  paintOakPlankPixelBlock(
    deckImg.data,
    deckHImg.data,
    deckRImg.data,
    deckAoImg.data,
    deckRes,
    false,
    16,
    126,
    88,
    54,
    false
  );
  deckCtx.putImageData(deckImg, 0, 0);
  deckBumpCtx.putImageData(deckHImg, 0, 0);
  deckRoughCtx.putImageData(deckRImg, 0, 0);
  deckAoCtx.putImageData(deckAoImg, 0, 0);

  // Subtle rainwater/sea-spray wet darkening & gloss pools across deck
  for (let p = 0; p < 10; p++) {
    const px = Math.random() * deckRes;
    const py = Math.random() * deckRes;
    const rad = 70 + Math.random() * 140;
    const rg = deckCtx.createRadialGradient(px, py, 10, px, py, rad);
    rg.addColorStop(0, 'rgba(18, 12, 8, 0.16)');
    rg.addColorStop(1, 'rgba(18, 12, 8, 0)');
    deckCtx.fillStyle = rg;
    deckCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);

    const rRough = deckRoughCtx.createRadialGradient(px, py, 10, px, py, rad);
    rRough.addColorStop(0, 'rgba(52, 52, 52, 0.82)');
    rRough.addColorStop(1, 'rgba(52, 52, 52, 0)');
    deckRoughCtx.fillStyle = rRough;
    deckRoughCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }

  const woodDeckMap = new THREE.CanvasTexture(deckC);
  woodDeckMap.colorSpace = THREE.SRGBColorSpace;
  woodDeckMap.wrapS = woodDeckMap.wrapT = THREE.RepeatWrapping;
  woodDeckMap.repeat.set(1, 2);
  woodDeckMap.anisotropy = aniso;

  const woodDeckBump = new THREE.CanvasTexture(deckBumpC);
  woodDeckBump.wrapS = woodDeckBump.wrapT = THREE.RepeatWrapping;
  woodDeckBump.repeat.set(1, 2);
  woodDeckBump.anisotropy = aniso;

  const woodDeckNormal = heightCanvasToNormalTexture(deckBumpC, 3.8, 1, 2, aniso);

  const woodDeckRoughness = new THREE.CanvasTexture(deckRoughC);
  woodDeckRoughness.wrapS = woodDeckRoughness.wrapT = THREE.RepeatWrapping;
  woodDeckRoughness.repeat.set(1, 2);
  woodDeckRoughness.anisotropy = aniso;

  const woodDeckAoMap = new THREE.CanvasTexture(deckAoC);
  woodDeckAoMap.wrapS = woodDeckAoMap.wrapT = THREE.RepeatWrapping;
  woodDeckAoMap.repeat.set(1, 2);
  woodDeckAoMap.anisotropy = aniso;

  // 2. Photorealistic Carved Oak Hull Plank Map + Bump + Normal + Wet-Waterline Roughness + AO (1024x1024)
  const hullRes = 1024;
  const [hullColC, hullColCtx] = makeCanvas(hullRes, hullRes);
  const [hullC, hullCtx] = makeCanvas(hullRes, hullRes);
  const [hullRoughC, hullRoughCtx] = makeCanvas(hullRes, hullRes);
  const [hullAoC, hullAoCtx] = makeCanvas(hullRes, hullRes);

  const hullImg = hullColCtx.createImageData(hullRes, hullRes);
  const hullHImg = hullCtx.createImageData(hullRes, hullRes);
  const hullRImg = hullRoughCtx.createImageData(hullRes, hullRes);
  const hullAoImg = hullAoCtx.createImageData(hullRes, hullRes);

  // Neutral warm alabaster base so hull vertex colors (mahogany/oak/ebony/ochre) tint crisp wood grain cleanly
  paintOakPlankPixelBlock(
    hullImg.data,
    hullHImg.data,
    hullRImg.data,
    hullAoImg.data,
    hullRes,
    true,
    18,
    214,
    206,
    194,
    true
  );
  hullColCtx.putImageData(hullImg, 0, 0);
  hullCtx.putImageData(hullHImg, 0, 0);
  hullRoughCtx.putImageData(hullRImg, 0, 0);
  hullAoCtx.putImageData(hullAoImg, 0, 0);

  // Subtle sea-salt weathering & iron nail rust drips along plank seams
  for (let s = 0; s < 36; s++) {
    const sx = Math.random() * hullRes;
    const sw = 4 + Math.random() * 14;
    const sg = hullColCtx.createLinearGradient(0, 0, 0, hullRes * 0.42);
    sg.addColorStop(0, 'rgba(225, 224, 218, 0.08)');
    sg.addColorStop(1, 'rgba(225, 224, 218, 0)');
    hullColCtx.fillStyle = sg;
    hullColCtx.fillRect(sx, 0, sw, hullRes * 0.42);
  }

  const hullPlankMap = new THREE.CanvasTexture(hullColC);
  hullPlankMap.colorSpace = THREE.SRGBColorSpace;
  hullPlankMap.wrapS = hullPlankMap.wrapT = THREE.RepeatWrapping;
  hullPlankMap.repeat.set(3, 2);
  hullPlankMap.anisotropy = aniso;

  const hullPlankBump = new THREE.CanvasTexture(hullC);
  hullPlankBump.wrapS = hullPlankBump.wrapT = THREE.RepeatWrapping;
  hullPlankBump.repeat.set(3, 2);
  hullPlankBump.anisotropy = aniso;

  const hullPlankNormal = heightCanvasToNormalTexture(hullC, 4.2, 3, 2, aniso);

  const hullRoughnessMap = new THREE.CanvasTexture(hullRoughC);
  hullRoughnessMap.wrapS = hullRoughnessMap.wrapT = THREE.RepeatWrapping;
  hullRoughnessMap.repeat.set(3, 2);
  hullRoughnessMap.anisotropy = aniso;

  const hullAoMap = new THREE.CanvasTexture(hullAoC);
  hullAoMap.wrapS = hullAoMap.wrapT = THREE.RepeatWrapping;
  hullAoMap.repeat.set(3, 2);
  hullAoMap.anisotropy = aniso;

  // 3. Weathered Canvas Sail Map + Detailed 512px Criss-Cross Woven Bump
  const [plainSailC, plainSailCtx] = makeCanvas(512, 512);
  drawCanvasWeaveAndSeams(plainSailCtx, '#cec2ac', 512, 512);
  const plainSailMap = new THREE.CanvasTexture(plainSailC);
  plainSailMap.colorSpace = THREE.SRGBColorSpace;
  plainSailMap.anisotropy = aniso;

  const [sailBC, sailBCtx] = makeCanvas(512, 512);
  sailBCtx.fillStyle = '#808080';
  sailBCtx.fillRect(0, 0, 512, 512);
  // Fine linen cross-weave micro-fibers
  sailBCtx.strokeStyle = 'rgba(200,200,200,0.22)';
  sailBCtx.lineWidth = 1;
  for (let i = 0; i < 512; i += 6) {
    sailBCtx.beginPath();
    sailBCtx.moveTo(i, 0);
    sailBCtx.lineTo(i, 512);
    sailBCtx.stroke();
    sailBCtx.beginPath();
    sailBCtx.moveTo(0, i);
    sailBCtx.lineTo(512, i);
    sailBCtx.stroke();
  }
  // Vertical stitched panel seams
  sailBCtx.strokeStyle = 'rgba(24,24,24,0.62)';
  sailBCtx.lineWidth = 3.5;
  for (let x = 0; x < 512; x += 64) {
    sailBCtx.beginPath();
    sailBCtx.moveTo(x, 0);
    sailBCtx.lineTo(x, 512);
    sailBCtx.stroke();
  }
  // Horizontal reefing band ridges
  for (let y = 0; y < 512; y += 128) {
    sailBCtx.strokeStyle = 'rgba(22,22,22,0.58)';
    sailBCtx.lineWidth = 5;
    sailBCtx.beginPath();
    sailBCtx.moveTo(0, y);
    sailBCtx.lineTo(512, y);
    sailBCtx.stroke();
  }
  const sailWeaveBump = new THREE.CanvasTexture(sailBC);
  sailWeaveBump.wrapS = sailWeaveBump.wrapT = THREE.RepeatWrapping;
  sailWeaveBump.anisotropy = aniso;

  // 4. Island Terrain Micro-Detail Map & Bump
  const [terC, terCtx] = makeCanvas(512, 512);
  const [terBC, terBCtx] = makeCanvas(512, 512);
  terCtx.fillStyle = '#dcdcdc';
  terCtx.fillRect(0, 0, 512, 512);
  terBCtx.fillStyle = '#808080';
  terBCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 1 + Math.random() * 5;
    const shade = Math.random() > 0.5 ? 'rgba(255,255,255,0.09)' : 'rgba(20,25,20,0.11)';
    terCtx.fillStyle = shade;
    terCtx.beginPath();
    terCtx.arc(x, y, r, 0, Math.PI * 2);
    terCtx.fill();

    const bVal = Math.floor(95 + Math.random() * 75);
    terBCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    terBCtx.fillRect(x, y, r * 1.4, r * 0.9);
  }
  const terrainDetailMap = new THREE.CanvasTexture(terC);
  terrainDetailMap.colorSpace = THREE.SRGBColorSpace;
  terrainDetailMap.wrapS = terrainDetailMap.wrapT = THREE.RepeatWrapping;
  terrainDetailMap.repeat.set(7, 7);
  terrainDetailMap.anisotropy = aniso;

  const terrainBumpMap = new THREE.CanvasTexture(terBC);
  terrainBumpMap.wrapS = terrainBumpMap.wrapT = THREE.RepeatWrapping;
  terrainBumpMap.repeat.set(7, 7);
  terrainBumpMap.anisotropy = aniso;

  // 5. Soft Radial Foam / Splash Sprite
  const [foamC, foamCtx] = makeCanvas(128, 128);
  const fGrad = foamCtx.createRadialGradient(64, 64, 2, 64, 64, 60);
  fGrad.addColorStop(0, 'rgba(245, 252, 255, 0.88)');
  fGrad.addColorStop(0.45, 'rgba(215, 242, 252, 0.4)');
  fGrad.addColorStop(1, 'rgba(195, 230, 248, 0)');
  foamCtx.fillStyle = fGrad;
  foamCtx.fillRect(0, 0, 128, 128);
  const foamSprite = new THREE.CanvasTexture(foamC);
  foamSprite.colorSpace = THREE.SRGBColorSpace;

  // 6. Wake Foam Sprite
  const [wakeC, wakeCtx] = makeCanvas(128, 128);
  wakeCtx.clearRect(0, 0, 128, 128);
  for (let i = 0; i < 65; i++) {
    const ang = Math.random() * Math.PI * 2;
    const rad = Math.random() * 44;
    const px = 64 + Math.cos(ang) * rad;
    const py = 64 + Math.sin(ang) * rad;
    const alpha = (1 - rad / 52) * 0.28;
    wakeCtx.fillStyle = `rgba(225, 246, 255, ${alpha})`;
    wakeCtx.beginPath();
    wakeCtx.arc(px, py, 2 + Math.random() * 5, 0, Math.PI * 2);
    wakeCtx.fill();
  }
  const wakeSprite = new THREE.CanvasTexture(wakeC);
  wakeSprite.colorSpace = THREE.SRGBColorSpace;

  // 7. Gunpowder Smoke / Fireball Sprite
  const [smokeC, smokeCtx] = makeCanvas(128, 128);
  const sGrad = smokeCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  sGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  sGrad.addColorStop(0.5, 'rgba(210, 210, 210, 0.5)');
  sGrad.addColorStop(1, 'rgba(120, 120, 120, 0)');
  smokeCtx.fillStyle = sGrad;
  smokeCtx.fillRect(0, 0, 128, 128);
  const smokeSprite = new THREE.CanvasTexture(smokeC);
  smokeSprite.colorSpace = THREE.SRGBColorSpace;

  // 8. Leaded Mullioned Stern Cabin Window Texture (warm amber candle interior)
  const [winC, winCtx] = makeCanvas(256, 256);
  const wGrad = winCtx.createRadialGradient(128, 138, 12, 128, 128, 148);
  wGrad.addColorStop(0, '#ffd480');
  wGrad.addColorStop(0.55, '#c47b27');
  wGrad.addColorStop(1, '#3b2109');
  winCtx.fillStyle = wGrad;
  winCtx.fillRect(0, 0, 256, 256);
  winCtx.strokeStyle = '#1b130d';
  winCtx.lineWidth = 9;
  for (let i = -256; i <= 512; i += 64) {
    winCtx.beginPath();
    winCtx.moveTo(i, 0);
    winCtx.lineTo(i + 256, 256);
    winCtx.stroke();
    winCtx.beginPath();
    winCtx.moveTo(i, 256);
    winCtx.lineTo(i + 256, 0);
    winCtx.stroke();
  }
  winCtx.lineWidth = 14;
  winCtx.strokeRect(7, 7, 242, 242);
  winCtx.fillRect(0, 122, 256, 12);
  winCtx.fillRect(122, 0, 12, 256);
  const sternWindowMap = new THREE.CanvasTexture(winC);
  sternWindowMap.colorSpace = THREE.SRGBColorSpace;
  sternWindowMap.anisotropy = aniso;

  // 9. Unity-Grade PBR Asset Pack: Spanish Ashlar Stonework, Stucco, Terracotta Tiles, Metal, Mast Wood, Cliffs & Palm Fronds
  const pbrRes = 512;

  // 9a. Spanish Colonial Ashlar Stone Block Map + Normal
  const [stoneC, stoneCtx] = makeCanvas(pbrRes, pbrRes);
  const [stoneHC, stoneHCtx] = makeCanvas(pbrRes, pbrRes);
  stoneCtx.fillStyle = '#928b7e';
  stoneCtx.fillRect(0, 0, pbrRes, pbrRes);
  stoneHCtx.fillStyle = '#707070';
  stoneHCtx.fillRect(0, 0, pbrRes, pbrRes);

  const stoneRows = 8;
  const stoneCols = 4;
  const rowH = pbrRes / stoneRows;
  const colW = pbrRes / stoneCols;
  for (let r = 0; r < stoneRows; r++) {
    const y = r * rowH;
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= stoneCols; c++) {
      const x = c * colW + offset;
      const tone = 136 + ((r * 23 + (c + 2) * 37) % 44);
      const warm = ((r + c) % 3) * 5;
      stoneCtx.fillStyle = `rgb(${tone + warm},${tone - 3},${tone - 12})`;
      stoneCtx.fillRect(x + 3, y + 3, colW - 6, rowH - 6);

      const hTone = 148 + ((r * 19 + (c + 2) * 31) % 46);
      stoneHCtx.fillStyle = `rgb(${hTone},${hTone},${hTone})`;
      stoneHCtx.fillRect(x + 3, y + 3, colW - 6, rowH - 6);

      // Subtle bevel edge highlight & stone pitting
      stoneCtx.strokeStyle = 'rgba(255,250,235,0.14)';
      stoneCtx.lineWidth = 2;
      stoneCtx.strokeRect(x + 4, y + 4, colW - 8, rowH - 8);
      for (let p = 0; p < 18; p++) {
        const px = x + 6 + Math.random() * (colW - 12);
        const py = y + 6 + Math.random() * (rowH - 12);
        stoneCtx.fillStyle = p % 2 === 0 ? 'rgba(30,26,20,0.16)' : 'rgba(240,235,220,0.10)';
        stoneCtx.fillRect(px, py, 2 + Math.random() * 5, 2 + Math.random() * 4);
        stoneHCtx.fillStyle = p % 2 === 0 ? 'rgba(60,60,60,0.3)' : 'rgba(220,220,220,0.22)';
        stoneHCtx.fillRect(px, py, 2 + Math.random() * 5, 2 + Math.random() * 4);
      }

      // Recessed mortar grooves
      stoneCtx.fillStyle = 'rgba(42,38,32,0.72)';
      stoneCtx.fillRect(x, y, colW, 3.5);
      stoneCtx.fillRect(x, y, 3.5, rowH);
      stoneHCtx.fillStyle = '#242424';
      stoneHCtx.fillRect(x, y, colW, 4);
      stoneHCtx.fillRect(x, y, 4, rowH);
    }
  }
  const stoneBlockMap = new THREE.CanvasTexture(stoneC);
  stoneBlockMap.colorSpace = THREE.SRGBColorSpace;
  stoneBlockMap.wrapS = stoneBlockMap.wrapT = THREE.RepeatWrapping;
  stoneBlockMap.repeat.set(2, 2);
  stoneBlockMap.anisotropy = aniso;
  const stoneBlockNormal = heightCanvasToNormalTexture(stoneHC, 3.4, 2, 2, aniso);

  // 9b. Colonial Lime-Stucco Plaster Map + Normal
  const [stuccoC, stuccoCtx] = makeCanvas(pbrRes, pbrRes);
  const [stuccoHC, stuccoHCtx] = makeCanvas(pbrRes, pbrRes);
  stuccoCtx.fillStyle = '#ebe4d6';
  stuccoCtx.fillRect(0, 0, pbrRes, pbrRes);
  stuccoHCtx.fillStyle = '#828282';
  stuccoHCtx.fillRect(0, 0, pbrRes, pbrRes);
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * pbrRes;
    const y = Math.random() * pbrRes;
    const rad = 4 + Math.random() * 18;
    stuccoCtx.fillStyle = i % 2 === 0 ? 'rgba(255,252,244,0.08)' : 'rgba(95,78,56,0.06)';
    stuccoCtx.beginPath();
    stuccoCtx.arc(x, y, rad, 0, Math.PI * 2);
    stuccoCtx.fill();
    const hv = Math.floor(110 + Math.random() * 44);
    stuccoHCtx.fillStyle = `rgba(${hv},${hv},${hv},0.22)`;
    stuccoHCtx.beginPath();
    stuccoHCtx.arc(x, y, rad * 0.7, 0, Math.PI * 2);
    stuccoHCtx.fill();
  }
  // Damp lower foundation weathering band
  const dampGrad = stuccoCtx.createLinearGradient(0, pbrRes * 0.72, 0, pbrRes);
  dampGrad.addColorStop(0, 'rgba(54,48,38,0)');
  dampGrad.addColorStop(1, 'rgba(54,48,38,0.22)');
  stuccoCtx.fillStyle = dampGrad;
  stuccoCtx.fillRect(0, pbrRes * 0.72, pbrRes, pbrRes * 0.28);

  const stuccoWallMap = new THREE.CanvasTexture(stuccoC);
  stuccoWallMap.colorSpace = THREE.SRGBColorSpace;
  stuccoWallMap.wrapS = stuccoWallMap.wrapT = THREE.RepeatWrapping;
  stuccoWallMap.anisotropy = aniso;
  const stuccoWallNormal = heightCanvasToNormalTexture(stuccoHC, 2.2, 1, 1, aniso);

  // 9c. Spanish Terracotta Barrel Roof Tiles Map + Normal
  const [roofC, roofCtx] = makeCanvas(pbrRes, pbrRes);
  const [roofHC, roofHCtx] = makeCanvas(pbrRes, pbrRes);
  roofCtx.fillStyle = '#a6462b';
  roofCtx.fillRect(0, 0, pbrRes, pbrRes);
  roofHCtx.fillStyle = '#606060';
  roofHCtx.fillRect(0, 0, pbrRes, pbrRes);

  const tileCols = 10;
  const tileRows = 8;
  const tw = pbrRes / tileCols;
  const th = pbrRes / tileRows;
  for (let r = 0; r < tileRows; r++) {
    const ty = r * th;
    for (let c = 0; c < tileCols; c++) {
      const tx = c * tw;
      const g = roofCtx.createLinearGradient(tx, 0, tx + tw, 0);
      const toneShift = ((r * 13 + c * 29) % 24) - 12;
      g.addColorStop(0, `rgb(${112 + toneShift},${42 + Math.floor(toneShift * 0.4)},${26})`);
      g.addColorStop(0.45, `rgb(${182 + toneShift},${76 + Math.floor(toneShift * 0.5)},${44})`);
      g.addColorStop(0.85, `rgb(${144 + toneShift},${54},${32})`);
      g.addColorStop(1, `rgb(${84},${32},${20})`);
      roofCtx.fillStyle = g;
      roofCtx.fillRect(tx, ty, tw, th);

      const hg = roofHCtx.createLinearGradient(tx, 0, tx + tw, 0);
      hg.addColorStop(0, '#363636');
      hg.addColorStop(0.5, '#e8e8e8');
      hg.addColorStop(1, '#2c2c2c');
      roofHCtx.fillStyle = hg;
      roofHCtx.fillRect(tx, ty, tw, th);
    }
    roofCtx.fillStyle = 'rgba(28,12,8,0.48)';
    roofCtx.fillRect(0, ty + th - 4, pbrRes, 4);
    roofHCtx.fillStyle = '#181818';
    roofHCtx.fillRect(0, ty + th - 5, pbrRes, 5);
  }
  const roofTileMap = new THREE.CanvasTexture(roofC);
  roofTileMap.colorSpace = THREE.SRGBColorSpace;
  roofTileMap.wrapS = roofTileMap.wrapT = THREE.RepeatWrapping;
  roofTileMap.repeat.set(2, 2);
  roofTileMap.anisotropy = aniso;
  const roofTileNormal = heightCanvasToNormalTexture(roofHC, 3.6, 2, 2, aniso);

  // 9d. Forged Cast-Iron / Tarnished Brass Micro-Surface Normal + Roughness
  const [metalHC, metalHCtx] = makeCanvas(pbrRes, pbrRes);
  const [metalRC, metalRCtx] = makeCanvas(pbrRes, pbrRes);
  metalHCtx.fillStyle = '#808080';
  metalHCtx.fillRect(0, 0, pbrRes, pbrRes);
  metalRCtx.fillStyle = '#8e8e8e';
  metalRCtx.fillRect(0, 0, pbrRes, pbrRes);
  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * pbrRes;
    const y = Math.random() * pbrRes;
    const r = 2 + Math.random() * 7;
    const hv = Math.floor(96 + Math.random() * 68);
    metalHCtx.fillStyle = `rgba(${hv},${hv},${hv},0.35)`;
    metalHCtx.beginPath();
    metalHCtx.arc(x, y, r, 0, Math.PI * 2);
    metalHCtx.fill();

    const rv = Math.floor(80 + Math.random() * 110);
    metalRCtx.fillStyle = `rgba(${rv},${rv},${rv},0.28)`;
    metalRCtx.fillRect(x - r, y - 1, r * 2.5, 2.2);
  }
  const metalNormalMap = heightCanvasToNormalTexture(metalHC, 2.2, 2, 2, aniso);
  const metalRoughnessMap = new THREE.CanvasTexture(metalRC);
  metalRoughnessMap.wrapS = metalRoughnessMap.wrapT = THREE.RepeatWrapping;
  metalRoughnessMap.repeat.set(2, 2);
  metalRoughnessMap.anisotropy = aniso;

  // 9e. Varnished Turned Mast / Spar Timber Map + Normal
  const [mastC, mastCtx] = makeCanvas(pbrRes, pbrRes);
  const [mastHC, mastHCtx] = makeCanvas(pbrRes, pbrRes);
  mastCtx.fillStyle = '#c8bca8';
  mastCtx.fillRect(0, 0, pbrRes, pbrRes);
  mastHCtx.fillStyle = '#808080';
  mastHCtx.fillRect(0, 0, pbrRes, pbrRes);
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * pbrRes;
    const w = 1 + Math.random() * 2.5;
    mastCtx.fillStyle = i % 2 === 0 ? 'rgba(54,32,14,0.16)' : 'rgba(255,244,225,0.10)';
    mastCtx.fillRect(x, 0, w, pbrRes);
    const hv = i % 2 === 0 ? 105 : 152;
    mastHCtx.fillStyle = `rgba(${hv},${hv},${hv},0.35)`;
    mastHCtx.fillRect(x, 0, w, pbrRes);
  }
  // Subtle horizontal rope/bark ring bands
  for (let y = 0; y < pbrRes; y += 64) {
    mastCtx.fillStyle = 'rgba(38,24,12,0.16)';
    mastCtx.fillRect(0, y, pbrRes, 3);
    mastHCtx.fillStyle = 'rgba(50,50,50,0.45)';
    mastHCtx.fillRect(0, y, pbrRes, 3);
  }
  const mastWoodMap = new THREE.CanvasTexture(mastC);
  mastWoodMap.colorSpace = THREE.SRGBColorSpace;
  mastWoodMap.wrapS = mastWoodMap.wrapT = THREE.RepeatWrapping;
  mastWoodMap.repeat.set(1, 4);
  mastWoodMap.anisotropy = aniso;
  const mastWoodNormal = heightCanvasToNormalTexture(mastHC, 2.4, 1, 4, aniso);

  // 9f. Stratified Coastal Cliff & Rock Normal Map
  const [cliffHC, cliffHCtx] = makeCanvas(pbrRes, pbrRes);
  cliffHCtx.fillStyle = '#808080';
  cliffHCtx.fillRect(0, 0, pbrRes, pbrRes);
  for (let y = 0; y < pbrRes; y += 8) {
    const v = 90 + ((y * 17) % 75);
    cliffHCtx.fillStyle = `rgba(${v},${v},${v},0.48)`;
    cliffHCtx.fillRect(0, y, pbrRes, 5 + (y % 4));
  }
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * pbrRes;
    const y = Math.random() * pbrRes;
    const v = Math.floor(65 + Math.random() * 130);
    cliffHCtx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    cliffHCtx.fillRect(x, y, 4 + Math.random() * 16, 2 + Math.random() * 6);
  }
  const terrainCliffNormal = heightCanvasToNormalTexture(cliffHC, 3.8, 6, 6, aniso);

  // 9g. Tropical Feathered Palm Frond Cutout Albedo + Normal (512x512 RGBA)
  const [frondC, frondCtx] = makeCanvas(pbrRes, pbrRes);
  const [frondHC, frondHCtx] = makeCanvas(pbrRes, pbrRes);
  frondCtx.clearRect(0, 0, pbrRes, pbrRes);
  frondHCtx.fillStyle = '#808080';
  frondHCtx.fillRect(0, 0, pbrRes, pbrRes);

  // Central rachis rib
  frondCtx.fillStyle = '#5d8a32';
  frondCtx.fillRect(pbrRes * 0.48, 0, pbrRes * 0.04, pbrRes);
  frondHCtx.fillStyle = '#dcdcdc';
  frondHCtx.fillRect(pbrRes * 0.48, 0, pbrRes * 0.04, pbrRes);

  // Swept individual tropical feather leaflets along both sides
  const leaflets = 26;
  for (let i = 0; i < leaflets; i++) {
    const t = i / (leaflets - 1);
    const y = t * pbrRes * 0.94 + pbrRes * 0.02;
    const span = Math.sin(t * Math.PI * 0.92 + 0.14) * (pbrRes * 0.47);
    [-1, 1].forEach((side) => {
      const tipX = pbrRes * 0.5 + side * span;
      const tipY = Math.min(pbrRes - 2, y + 34 + (1 - t) * 18);
      const greenG = Math.round(108 + Math.sin(i * 1.4) * 18 + t * 24);
      frondCtx.fillStyle = `rgb(${44 + Math.round(t * 22)}, ${greenG}, ${34})`;
      frondCtx.beginPath();
      frondCtx.moveTo(pbrRes * 0.5, y - 5);
      frondCtx.quadraticCurveTo(pbrRes * 0.5 + side * span * 0.55, y + 2, tipX, tipY);
      frondCtx.quadraticCurveTo(pbrRes * 0.5 + side * span * 0.48, y + 16, pbrRes * 0.5, y + 10);
      frondCtx.closePath();
      frondCtx.fill();

      frondHCtx.fillStyle = '#b6b6b6';
      frondHCtx.beginPath();
      frondHCtx.moveTo(pbrRes * 0.5, y - 4);
      frondHCtx.lineTo(tipX, tipY);
      frondHCtx.lineTo(pbrRes * 0.5, y + 9);
      frondHCtx.closePath();
      frondHCtx.fill();
    });
  }
  const palmFrondMap = new THREE.CanvasTexture(frondC);
  palmFrondMap.colorSpace = THREE.SRGBColorSpace;
  palmFrondMap.anisotropy = aniso;
  const palmFrondNormal = heightCanvasToNormalTexture(frondHC, 2.2, 1, 1, aniso);

  return {
    woodDeckMap,
    woodDeckBump,
    woodDeckNormal,
    woodDeckRoughness,
    woodDeckAoMap,
    hullPlankMap,
    hullPlankBump,
    hullPlankNormal,
    hullRoughnessMap,
    hullAoMap,
    plainSailMap,
    sailWeaveBump,
    sternWindowMap,
    terrainDetailMap,
    terrainBumpMap,
    terrainCliffNormal,
    stoneBlockMap,
    stoneBlockNormal,
    stuccoWallMap,
    stuccoWallNormal,
    roofTileMap,
    roofTileNormal,
    metalNormalMap,
    metalRoughnessMap,
    mastWoodMap,
    mastWoodNormal,
    palmFrondMap,
    palmFrondNormal,
    foamSprite,
    smokeSprite,
    wakeSprite,
  };
}

export function createJackdawSailTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  drawCanvasWeaveAndSeams(ctx, '#221c18', 512, 512);

  // Authentic AC4 stitched canvas repair patches
  const patches: [number, number, number, number, string][] = [
    [68, 92, 54, 42, 'rgba(66, 54, 44, 0.36)'],
    [388, 340, 62, 48, 'rgba(58, 48, 39, 0.34)'],
    [142, 410, 48, 34, 'rgba(72, 58, 46, 0.30)'],
  ];
  patches.forEach(([x, y, pw, ph, fill]) => {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, pw, ph);
    ctx.strokeStyle = 'rgba(20, 14, 10, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(x, y, pw, ph);
    ctx.setLineDash([]);
  });

  // Twin weathered antique-gold horizontal battle stripes across top/bottom thirds
  ctx.fillStyle = 'rgba(182, 134, 54, 0.42)';
  ctx.fillRect(0, 26, 512, 16);
  ctx.fillRect(0, 470, 512, 16);

  ctx.save();
  ctx.translate(256, 256);

  // Swept feathered Jackdaw wings flaring outward (aged ochre-gold)
  ctx.fillStyle = '#c89b45';
  [-1, 1].forEach((side) => {
    ctx.save();
    ctx.scale(side, 1);
    for (let f = 0; f < 5; f++) {
      ctx.beginPath();
      ctx.moveTo(48, -10 + f * 14);
      ctx.quadraticCurveTo(132 + f * 8, -48 + f * 18, 198 - f * 14, -18 + f * 24);
      ctx.quadraticCurveTo(126, 4 + f * 16, 44, 16 + f * 10);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  });

  // Crossed curved cutlasses behind skull (weathered ivory-bone & bronze hilts)
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#d9ccb2';
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.moveTo(-124, 118);
  ctx.quadraticCurveTo(-8, 14, 118, -102);
  ctx.moveTo(124, 118);
  ctx.quadraticCurveTo(8, 14, -118, -102);
  ctx.stroke();

  ctx.strokeStyle = '#c89b45';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(-136, 72);
  ctx.lineTo(-82, 126);
  ctx.moveTo(136, 72);
  ctx.lineTo(82, 126);
  ctx.stroke();

  // Iconic AC4 Jackdaw Skull (cream-ivory with dark weathered eye sockets)
  ctx.fillStyle = '#dfd4bc';
  ctx.beginPath();
  ctx.arc(0, -24, 68, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-40, 14);
  ctx.lineTo(40, 14);
  ctx.lineTo(32, 66);
  ctx.lineTo(-32, 66);
  ctx.closePath();
  ctx.fill();

  // Subtle brow shadow & cheek hollows
  ctx.fillStyle = '#221c18';
  ctx.beginPath();
  ctx.ellipse(-25, -18, 18, 21, -0.18, 0, Math.PI * 2);
  ctx.ellipse(25, -18, 18, 21, 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-10, 22);
  ctx.lineTo(10, 22);
  ctx.closePath();
  ctx.fill();
  // Teeth gaps
  ctx.fillRect(-20, 42, 7, 26);
  ctx.fillRect(-3.5, 42, 7, 26);
  ctx.fillRect(13, 42, 7, 26);

  // Subtle salt/gunsmoke weathering speckles over emblem
  ctx.fillStyle = 'rgba(34, 28, 24, 0.22)';
  for (let i = 0; i < 36; i++) {
    ctx.fillRect((Math.random() - 0.5) * 320, (Math.random() - 0.5) * 260, 3 + Math.random() * 18, 2 + Math.random() * 5);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  return tex;
}

export function createSailEmblemTexture(
  baseColorHex: number,
  emblemColorHex: number,
  symbol: 'skull' | 'crown' | 'cross' | 'sun' | 'blade',
  maxAnisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  const baseColor = new THREE.Color(baseColorHex);
  const emblemColor = new THREE.Color(emblemColorHex);

  drawCanvasWeaveAndSeams(ctx, `#${baseColor.getHexString()}`, 512, 512);

  ctx.save();
  ctx.translate(256, 256);
  ctx.fillStyle = `#${emblemColor.getHexString()}`;
  ctx.strokeStyle = `#${emblemColor.getHexString()}`;
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (symbol === 'skull') {
    // Iconic Black Flag crossed cutlasses behind weathered skull
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.moveTo(-125, 112);
    ctx.quadraticCurveTo(0, 10, 120, -108);
    ctx.moveTo(125, 112);
    ctx.quadraticCurveTo(0, 10, -120, -108);
    ctx.stroke();
    // Sword crossguards
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(-132, 68); ctx.lineTo(-82, 118);
    ctx.moveTo(132, 68); ctx.lineTo(82, 118);
    ctx.stroke();

    // Skull cranium & jaw
    ctx.beginPath();
    ctx.arc(0, -18, 66, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-38, 22, 76, 42);
    ctx.fillStyle = `#${baseColor.getHexString()}`;
    ctx.beginPath();
    ctx.arc(-24, -14, 16, 0, Math.PI * 2);
    ctx.arc(24, -14, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -2); ctx.lineTo(-8, 16); ctx.lineTo(8, 16); ctx.closePath();
    ctx.fill();
    ctx.fillRect(-22, 36, 9, 26);
    ctx.fillRect(-4.5, 36, 9, 26);
    ctx.fillRect(13, 36, 9, 26);
  } else if (symbol === 'blade') {
    ctx.beginPath();
    ctx.moveTo(0, -142);
    ctx.lineTo(94, 76);
    ctx.lineTo(30, 38);
    ctx.lineTo(0, 118);
    ctx.lineTo(-30, 38);
    ctx.lineTo(-94, 76);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -18, 22, 0, Math.PI * 2);
    ctx.fillStyle = `#${baseColor.getHexString()}`;
    ctx.fill();
  } else if (symbol === 'crown') {
    ctx.beginPath();
    ctx.moveTo(-102, 58);
    ctx.lineTo(-118, -58);
    ctx.lineTo(-48, 8);
    ctx.lineTo(0, -94);
    ctx.lineTo(48, 8);
    ctx.lineTo(118, -58);
    ctx.lineTo(102, 58);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-102, 72, 204, 24);
  } else if (symbol === 'cross') {
    ctx.beginPath();
    ctx.moveTo(0, -132);
    ctx.lineTo(38, -38);
    ctx.lineTo(132, 0);
    ctx.lineTo(38, 38);
    ctx.lineTo(0, 132);
    ctx.lineTo(-38, 38);
    ctx.lineTo(-132, 0);
    ctx.lineTo(-38, -38);
    ctx.closePath();
    ctx.fill();
  } else {
    for (let i = 0; i < 12; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 6);
      ctx.beginPath();
      ctx.moveTo(-14, -55);
      ctx.lineTo(0, -138);
      ctx.lineTo(14, -55);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 54, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle distressed cloth brush scratches over emblem for authentic aged paint
  ctx.fillStyle = `rgba(${Math.round(baseColor.r * 255)},${Math.round(baseColor.g * 255)},${Math.round(baseColor.b * 255)},0.16)`;
  for (let i = 0; i < 24; i++) {
    ctx.fillRect((Math.random() - 0.5) * 260, (Math.random() - 0.5) * 260, 4 + Math.random() * 28, 3 + Math.random() * 6);
  }

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  return tex;
}
