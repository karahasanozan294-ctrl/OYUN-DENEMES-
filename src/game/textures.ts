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
  sailWeaveNormal: THREE.CanvasTexture;
  sailWeaveRoughness: THREE.CanvasTexture;
  sternWindowMap: THREE.CanvasTexture;
  terrainDetailMap: THREE.CanvasTexture;
  terrainBumpMap: THREE.CanvasTexture;
  terrainCliffNormal: THREE.CanvasTexture;
  rockMap: THREE.CanvasTexture;
  stoneBlockMap: THREE.CanvasTexture;
  stoneBlockNormal: THREE.CanvasTexture;
  stuccoWallMap: THREE.CanvasTexture;
  stuccoWallNormal: THREE.CanvasTexture;
  colonialFacadeMap: THREE.CanvasTexture;
  colonialFacadeNormal: THREE.CanvasTexture;
  colonialFacadeEmissiveMap: THREE.CanvasTexture;
  roofTileMap: THREE.CanvasTexture;
  roofTileNormal: THREE.CanvasTexture;
  metalNormalMap: THREE.CanvasTexture;
  metalRoughnessMap: THREE.CanvasTexture;
  mastWoodMap: THREE.CanvasTexture;
  mastWoodNormal: THREE.CanvasTexture;
  palmBarkMap: THREE.CanvasTexture;
  palmBarkNormal: THREE.CanvasTexture;
  palmFrondMap: THREE.CanvasTexture;
  palmFrondNormal: THREE.CanvasTexture;
  jungleLeafMap: THREE.CanvasTexture;
  jungleLeafNormal: THREE.CanvasTexture;
  foamSprite: THREE.CanvasTexture;
  smokeSprite: THREE.CanvasTexture;
  wakeSprite: THREE.CanvasTexture;
  oceanRippleMap: THREE.CanvasTexture;
  oceanRippleNormal: THREE.CanvasTexture;
}

export function disposeProceduralTextureSet(set: ProceduralTextureSet): void {
  Object.values(set).forEach((tex) => {
    if (tex && typeof tex.dispose === 'function') {
      tex.dispose();
    }
  });
}

export function updateProceduralTextureAnisotropy(
  set: ProceduralTextureSet,
  targetAniso: number,
  hardwareMaxAniso: number
): void {
  const clamped = Math.min(16, Math.max(1, Math.min(targetAniso, hardwareMaxAniso || 1)));
  Object.values(set).forEach((tex) => {
    if (tex && tex instanceof THREE.Texture && tex.anisotropy !== clamped) {
      tex.anisotropy = clamped;
      tex.needsUpdate = true;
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

  // Authentic hemp/linen warp & weft cross-weave grain
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,244,218,0.055)' : 'rgba(18,12,6,0.068)';
    if (i % 4 === 0) {
      ctx.fillRect(x, y, 1.4, 4 + Math.random() * 14);
    } else {
      ctx.fillRect(x, y, 3 + Math.random() * 16, 1.4);
    }
  }

  // Draped fabric vertical tension creases & sun-bleached center highlights
  for (let c = 0; c < 14; c++) {
    const cx = (c + 0.5) * (w / 14);
    const g = ctx.createLinearGradient(cx - 18, 0, cx + 18, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, c % 2 === 0 ? 'rgba(255,245,222,0.075)' : 'rgba(22,14,8,0.095)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 18, 0, 36, h);
  }

  // Organic sea-salt spray & gunsmoke grime blotches
  for (let m = 0; m < 18; m++) {
    const mx = Math.random() * w;
    const my = Math.random() * h;
    const mr = 36 + Math.random() * 84;
    const mg = ctx.createRadialGradient(mx, my, 4, mx, my, mr);
    mg.addColorStop(0, m % 2 === 0 ? 'rgba(42,30,18,0.12)' : 'rgba(224,214,192,0.08)');
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mg;
    ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
  }

  // Vertical stitched sailcloth panels with subtle per-bolt tone variance & felled seam overlap
  const panels = 8;
  const pw = w / panels;
  for (let p = 0; p < panels; p++) {
    const x = p * pw;
    const shade = ((p * 23) % 16) - 8;
    ctx.fillStyle = shade > 0 ? 'rgba(255,242,210,0.055)' : 'rgba(38,24,12,0.075)';
    ctx.fillRect(x, 0, pw, h);

    ctx.fillStyle = 'rgba(24,15,8,0.42)';
    ctx.fillRect(x, 0, 2.8, h);
    ctx.fillStyle = 'rgba(255,248,230,0.18)';
    ctx.fillRect(x + 2.8, 0, 1.8, h);
    // Double-needle stitch dashes along felled panel seam
    ctx.fillStyle = 'rgba(22,13,6,0.48)';
    for (let sy = 5; sy < h; sy += 10) {
      ctx.fillRect(x + 4.8, sy, 1.4, 4.5);
      ctx.fillRect(x - 2.4, sy + 5, 1.2, 4.5);
    }
  }

  // Horizontal reefing bands & rope reef points
  for (let ry = Math.floor(h * 0.25); ry < h * 0.88; ry += Math.floor(h * 0.25)) {
    ctx.fillStyle = 'rgba(26,17,9,0.28)';
    ctx.fillRect(0, ry, w, 6.5);
    ctx.fillStyle = 'rgba(255,246,226,0.12)';
    ctx.fillRect(0, ry + 6.5, w, 2);
    for (let rx = pw * 0.5; rx < w; rx += pw * 0.5) {
      ctx.fillStyle = 'rgba(32,20,10,0.62)';
      ctx.fillRect(rx - 1.5, ry - 6, 3, 18);
    }
  }

  // Outer perimeter bolt-rope hem + salt/tar edge weathering
  const edgeGrad = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.14, w * 0.5, h * 0.5, w * 0.72);
  edgeGrad.addColorStop(0, 'rgba(255,244,218,0.02)');
  edgeGrad.addColorStop(0.64, 'rgba(24,17,10,0.14)');
  edgeGrad.addColorStop(1, 'rgba(16,11,7,0.54)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical buntline wear streaks
  for (const bx of [w * 0.25, w * 0.5, w * 0.75]) {
    ctx.fillStyle = 'rgba(24,16,9,0.22)';
    ctx.fillRect(bx - 1.5, 0, 3, h);
  }

  // Diagonal canvas corner patches (clews & head cringles)
  ctx.fillStyle = 'rgba(48,32,18,0.26)';
  const pSz = 64;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(pSz, 0); ctx.lineTo(0, pSz); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(w, 0); ctx.lineTo(w - pSz, 0); ctx.lineTo(w, pSz); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(pSz, h); ctx.lineTo(0, h - pSz); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(w, h); ctx.lineTo(w - pSz, h); ctx.lineTo(w, h - pSz); ctx.closePath(); ctx.fill();

  ctx.strokeStyle = 'rgba(38,25,13,0.74)';
  ctx.lineWidth = 11;
  ctx.strokeRect(5.5, 5.5, w - 11, h - 11);
}

export function createProceduralTextureSet(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.min(16, Math.max(1, maxAnisotropy));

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

        const isSeam = seamDist < 2.9 || buttDist < 2.5;
        const bevel = Math.min(1, Math.min(seamDist, buttDist) / 7.8);

        // Unique per-board tone + warped wood cathedral rings + natural oak knots + porous fiber streaks + weathered checks
        const boardTone = (hash2(boardId, 3.1) - 0.5) * 34;
        const grainShift = hash2(boardId, 9.7) * 40;
        const knotV = (hash2(boardId, 14.3) * 0.72 + 0.14) * buttPeriod;
        const knotU = (hash2(boardId, 21.9) * 0.5 + 0.25) * plankSpan;
        const knotDist = Math.hypot((localU - knotU) * 1.4, (localV - knotV) * 0.35);
        const knotWarp = Math.exp(-knotDist * 0.16) * 4.5;
        const knotDark = Math.exp(-knotDist * 0.28) * 30;
        const warp = vnoise2(u * 0.055 + grainShift, v * 0.008 + grainShift) * 3.8 + knotWarp;
        const ringPos = (localU * 0.25 + warp + Math.sin(v * 0.015 + boardId) * 1.4);
        const ring = Math.sin(ringPos * Math.PI) * 0.5 + 0.5;
        const fineFiber = vnoise2(u * 0.72 + boardId, v * 0.045) * 0.62 + vnoise2(u * 1.55, v * 0.14) * 0.38;
        const checkNoise = vnoise2(u * 1.35 + boardId * 2.1, v * 0.025);
        const woodCheck = checkNoise > 0.79 ? (checkNoise - 0.79) * 4.2 : 0;
        const weatherPatch = vnoise2(u * 0.04 + 7.2, v * 0.018 + 3.5);
        const woodPattern = ring * 0.50 + fineFiber * 0.50;

        // Treenail pegs & subtle iron-oxide bleed near butt joints
        let pegMask = 0;
        if (buttDist > 5 && buttDist < 14) {
          const dPeg1 = Math.hypot(localU - plankSpan * 0.24, buttDist - 9.5);
          const dPeg2 = Math.hypot(localU - plankSpan * 0.76, buttDist - 9.5);
          if (dPeg1 < 2.8 || dPeg2 < 2.8) pegMask = 1;
        }

        const idx = (y * res + x) * 4;
        if (isSeam) {
          albedoData[idx] = 14;
          albedoData[idx + 1] = 9;
          albedoData[idx + 2] = 5;
          albedoData[idx + 3] = 255;

          heightData[idx] = heightData[idx + 1] = heightData[idx + 2] = 14;
          heightData[idx + 3] = 255;

          roughData[idx] = roughData[idx + 1] = roughData[idx + 2] = 248;
          roughData[idx + 3] = 255;

          aoData[idx] = aoData[idx + 1] = aoData[idx + 2] = 48;
          aoData[idx + 3] = 255;
        } else {
          const shade =
            (woodPattern - 0.5) * 56 +
            boardTone +
            (bevel - 0.5) * 20 -
            pegMask * 40 -
            knotDark -
            woodCheck * 28 +
            (weatherPatch - 0.5) * 18;
          const wetFactor = wetBottom ? Math.min(1, y / (res * 0.52)) : 1.0;
          const wetMul = wetBottom ? 0.70 + 0.30 * wetFactor : 1.0;

          albedoData[idx] = Math.max(8, Math.min(255, Math.round((baseR + shade) * wetMul)));
          albedoData[idx + 1] = Math.max(6, Math.min(255, Math.round((baseG + shade * 0.76) * wetMul)));
          albedoData[idx + 2] = Math.max(4, Math.min(255, Math.round((baseB + shade * 0.52) * wetMul)));
          albedoData[idx + 3] = 255;

          const hVal = Math.max(30, Math.min(248, Math.round(110 + bevel * 64 + woodPattern * 52 - pegMask * 42 - knotDark * 0.5 - woodCheck * 36)));
          heightData[idx] = heightData[idx + 1] = heightData[idx + 2] = hVal;
          heightData[idx + 3] = 255;

          const rBase = wetBottom ? 90 + wetFactor * 98 : 176;
          const rVal = Math.max(42, Math.min(250, Math.round(rBase + (1 - woodPattern) * 46 + weatherPatch * 22 + woodCheck * 28)));
          roughData[idx] = roughData[idx + 1] = roughData[idx + 2] = rVal;
          roughData[idx + 3] = 255;

          const aoVal = Math.max(92, Math.min(255, Math.round(154 + bevel * 88 + woodPattern * 14 - pegMask * 50 - woodCheck * 24)));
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

  // 3. Weathered Dirty-Linen Canvas Sail Map + Pixel-Synthesized Linen Cross-Weave Normal & Roughness Maps
  const [plainSailC, plainSailCtx] = makeCanvas(512, 512);
  drawCanvasWeaveAndSeams(plainSailCtx, '#c4b396', 512, 512);
  const plainSailMap = new THREE.CanvasTexture(plainSailC);
  plainSailMap.colorSpace = THREE.SRGBColorSpace;
  plainSailMap.anisotropy = aniso;

  const sailRes = 512;
  const [sailBC, sailBCtx] = makeCanvas(sailRes, sailRes);
  const [sailRC, sailRCtx] = makeCanvas(sailRes, sailRes);
  const sailHImg = sailBCtx.createImageData(sailRes, sailRes);
  const sailRImg = sailRCtx.createImageData(sailRes, sailRes);
  const sHData = sailHImg.data;
  const sRData = sailRImg.data;
  const panelSpan = sailRes / 8;

  for (let y = 0; y < sailRes; y++) {
    for (let x = 0; x < sailRes; x++) {
      // Basket-weave linen warp/weft thread intersection pattern (period 4px)
      const cellX = Math.floor(x * 0.5);
      const cellY = Math.floor(y * 0.5);
      const warpOver = ((cellX + cellY) & 1) === 0;
      const fx = (x % 4) / 4;
      const fy = (y % 4) / 4;
      const threadProfile = warpOver
        ? Math.sin(fx * Math.PI) * 0.72 + Math.sin(fy * Math.PI) * 0.28
        : Math.sin(fy * Math.PI) * 0.72 + Math.sin(fx * Math.PI) * 0.28;

      // Subtle organic flax slub & salt-wear roughness variance
      const slub = vnoise2(x * 0.28, y * 0.08) * 0.5 + vnoise2(x * 0.06, y * 0.24) * 0.5;
      const weatherSpot = vnoise2(x * 0.025 + 11.3, y * 0.025 + 5.7);

      // Vertical double-stitched panel seams (every 64px)
      const localPanelX = x % panelSpan;
      const seamDist = Math.min(localPanelX, panelSpan - localPanelX);
      const isFelledSeam = seamDist < 3.5;
      const stitchHole =
        Math.abs(localPanelX - 5.0) < 1.2 && (y % 10 < 4)
          ? 1
          : Math.abs(localPanelX - (panelSpan - 4.0)) < 1.2 && ((y + 5) % 10 < 4)
          ? 1
          : 0;

      // Horizontal reefing bands (every 128px) & outer bolt-rope border
      const reefDist = Math.min(y % 128, 128 - (y % 128));
      const isReefBand = y > 32 && y < sailRes - 32 && reefDist < 3.8;
      const edgeDist = Math.min(x, sailRes - 1 - x, y, sailRes - 1 - y);
      const isBoltRope = edgeDist < 6;

      let hVal = 112 + threadProfile * 54 + (slub - 0.5) * 18;
      let rVal = 204 + (1 - threadProfile) * 26 + (weatherSpot - 0.5) * 22;

      if (isFelledSeam) {
        // Raised overlapping cloth ridge + recessed seam crease
        hVal = seamDist < 1.4 ? 68 : 176 + threadProfile * 22;
        rVal = 236;
      } else if (stitchHole) {
        hVal = 64;
        rVal = 244;
      }

      if (isReefBand) {
        hVal = reefDist < 1.6 ? 78 : 186;
        rVal = 238;
      }

      if (isBoltRope) {
        const ropeTwist = Math.sin((x + y) * 0.65) * 24;
        hVal = 192 + ropeTwist;
        rVal = 245;
      }

      const hClamped = Math.max(24, Math.min(250, Math.round(hVal)));
      const rClamped = Math.max(150, Math.min(252, Math.round(rVal)));
      const idx = (y * sailRes + x) * 4;
      sHData[idx] = sHData[idx + 1] = sHData[idx + 2] = hClamped;
      sHData[idx + 3] = 255;

      sRData[idx] = sRData[idx + 1] = sRData[idx + 2] = rClamped;
      sRData[idx + 3] = 255;
    }
  }

  sailBCtx.putImageData(sailHImg, 0, 0);
  sailRCtx.putImageData(sailRImg, 0, 0);

  const sailWeaveBump = new THREE.CanvasTexture(sailBC);
  sailWeaveBump.wrapS = sailWeaveBump.wrapT = THREE.RepeatWrapping;
  sailWeaveBump.anisotropy = aniso;

  const sailWeaveNormal = heightCanvasToNormalTexture(sailBC, 3.1, 1, 1, aniso);

  const sailWeaveRoughness = new THREE.CanvasTexture(sailRC);
  sailWeaveRoughness.wrapS = sailWeaveRoughness.wrapT = THREE.RepeatWrapping;
  sailWeaveRoughness.anisotropy = aniso;

  // 4. Organic Island Terrain Soil, Sand Grain, Grass Tufts & Crag Detail Map + Bump
  const [terC, terCtx] = makeCanvas(512, 512);
  const [terBC, terBCtx] = makeCanvas(512, 512);
  terCtx.fillStyle = '#e2dfd8';
  terCtx.fillRect(0, 0, 512, 512);
  terBCtx.fillStyle = '#808080';
  terBCtx.fillRect(0, 0, 512, 512);

  // Subtle multi-scale organic terrain patches & strata streaks (neutral grayscale multiplier for crisp vertex colors)
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const rx = 6 + Math.random() * 24;
    const ry = 4 + Math.random() * 14;
    const shade = i % 2 === 0 ? 'rgba(255,252,246,0.10)' : 'rgba(24,28,22,0.11)';
    terCtx.fillStyle = shade;
    terCtx.beginPath();
    terCtx.ellipse(x, y, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2);
    terCtx.fill();

    const bv = Math.floor(105 + Math.random() * 55);
    terBCtx.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
    terBCtx.beginPath();
    terBCtx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    terBCtx.fill();
  }
  for (let i = 0; i < 5500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 0.8 + Math.random() * 2.8;
    terCtx.fillStyle = i % 3 === 0 ? 'rgba(255,255,250,0.12)' : 'rgba(18,22,16,0.13)';
    terCtx.fillRect(x, y, r, r * 1.4);
    const bVal = Math.floor(80 + Math.random() * 105);
    terBCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    terBCtx.fillRect(x, y, r * 1.3, r * 1.1);
  }
  const terrainDetailMap = new THREE.CanvasTexture(terC);
  terrainDetailMap.colorSpace = THREE.SRGBColorSpace;
  terrainDetailMap.wrapS = terrainDetailMap.wrapT = THREE.RepeatWrapping;
  terrainDetailMap.repeat.set(11, 11);
  terrainDetailMap.anisotropy = aniso;

  const terrainBumpMap = new THREE.CanvasTexture(terBC);
  terrainBumpMap.wrapS = terrainBumpMap.wrapT = THREE.RepeatWrapping;
  terrainBumpMap.repeat.set(11, 11);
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

  // 8. Ornate Leaded Diamond-Mullioned Stern Captain Cabin Window Texture
  const [winC, winCtx] = makeCanvas(256, 256);
  // Deep reflective sky-to-sea dark glass base (no flat orange/red grid)
  const wGrad = winCtx.createLinearGradient(0, 0, 0, 256);
  wGrad.addColorStop(0, '#2a4356');
  wGrad.addColorStop(0.38, '#1a2e3d');
  wGrad.addColorStop(0.68, '#111f2b');
  wGrad.addColorStop(1, '#1a1510');
  winCtx.fillStyle = wGrad;
  winCtx.fillRect(0, 0, 256, 256);

  // Very subtle warm candlelight depth tucked behind lower center glass panes
  const candleGrad = winCtx.createRadialGradient(128, 176, 8, 128, 168, 118);
  candleGrad.addColorStop(0, 'rgba(255, 186, 92, 0.34)');
  candleGrad.addColorStop(0.45, 'rgba(180, 108, 38, 0.14)');
  candleGrad.addColorStop(1, 'rgba(16, 24, 32, 0)');
  winCtx.fillStyle = candleGrad;
  winCtx.fillRect(0, 0, 256, 256);

  // Diagonal sky reflection sheen across glass panes
  winCtx.fillStyle = 'rgba(186, 218, 240, 0.12)';
  winCtx.beginPath();
  winCtx.moveTo(28, 18);
  winCtx.lineTo(106, 18);
  winCtx.lineTo(42, 238);
  winCtx.lineTo(18, 238);
  winCtx.closePath();
  winCtx.fill();

  winCtx.fillStyle = 'rgba(186, 218, 240, 0.08)';
  winCtx.beginPath();
  winCtx.moveTo(148, 18);
  winCtx.lineTo(188, 18);
  winCtx.lineTo(124, 238);
  winCtx.lineTo(98, 238);
  winCtx.closePath();
  winCtx.fill();

  // Delicate dark leaded muntins (thin, authentic 18th-century panes)
  winCtx.strokeStyle = '#1b140e';
  winCtx.lineWidth = 4;
  for (let gx = 64; gx < 256; gx += 64) {
    winCtx.beginPath();
    winCtx.moveTo(gx, 0);
    winCtx.lineTo(gx, 256);
    winCtx.stroke();
  }
  for (let gy = 64; gy < 256; gy += 64) {
    winCtx.beginPath();
    winCtx.moveTo(0, gy);
    winCtx.lineTo(256, gy);
    winCtx.stroke();
  }

  // Dark walnut outer casement border & cross mullions
  winCtx.strokeStyle = '#29190e';
  winCtx.lineWidth = 18;
  winCtx.strokeRect(9, 9, 238, 238);
  winCtx.fillStyle = '#29190e';
  winCtx.fillRect(0, 123, 256, 10);
  winCtx.fillRect(123, 0, 10, 256);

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
  const stoneBlockNormal = heightCanvasToNormalTexture(stoneHC, 4.1, 2, 2, aniso);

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

  // 9b-2. Detailed 2-Story Spanish/British Colonial Building Facade (Quoins, Arched Doors, Louvered Shutters, Glass Mullions & Night Window Emissive)
  const [facC, facCtx] = makeCanvas(pbrRes, pbrRes);
  const [facHC, facHCtx] = makeCanvas(pbrRes, pbrRes);
  const [facEC, facECtx] = makeCanvas(pbrRes, pbrRes);

  // Neutral alabaster lime-plaster base so instanceColor tints Havana ochre, Nassau pastel, Kingston cream, Grand Bahama aqua-white
  facCtx.fillStyle = '#ece6da';
  facCtx.fillRect(0, 0, pbrRes, pbrRes);
  facHCtx.fillStyle = '#888888';
  facHCtx.fillRect(0, 0, pbrRes, pbrRes);
  facECtx.fillStyle = '#000000';
  facECtx.fillRect(0, 0, pbrRes, pbrRes);

  // Subtle plaster troweling & weathering streaks
  for (let i = 0; i < 1400; i++) {
    const px = Math.random() * pbrRes;
    const py = Math.random() * pbrRes;
    const rad = 3 + Math.random() * 14;
    facCtx.fillStyle = i % 2 === 0 ? 'rgba(255,253,247,0.09)' : 'rgba(92,76,58,0.065)';
    facCtx.beginPath();
    facCtx.arc(px, py, rad, 0, Math.PI * 2);
    facCtx.fill();
    const hv = Math.floor(118 + Math.random() * 32);
    facHCtx.fillStyle = `rgba(${hv},${hv},${hv},0.22)`;
    facHCtx.beginPath();
    facHCtx.arc(px, py, rad * 0.7, 0, Math.PI * 2);
    facHCtx.fill();
  }
  for (let s = 0; s < 30; s++) {
    const sx = Math.random() * pbrRes;
    const sy = Math.random() * (pbrRes * 0.4);
    const sh = 60 + Math.random() * 180;
    const rg = facCtx.createLinearGradient(0, sy, 0, sy + sh);
    rg.addColorStop(0, 'rgba(62,54,44,0.14)');
    rg.addColorStop(1, 'rgba(62,54,44,0)');
    facCtx.fillStyle = rg;
    facCtx.fillRect(sx, sy, 2 + Math.random() * 5, sh);
  }

  // Carved stone base plinth (bottom 15%)
  const plinthY = Math.floor(pbrRes * 0.84);
  facCtx.fillStyle = '#aba293';
  facCtx.fillRect(0, plinthY, pbrRes, pbrRes - plinthY);
  facHCtx.fillStyle = '#b8b8b8';
  facHCtx.fillRect(0, plinthY, pbrRes, pbrRes - plinthY);
  for (let bx = 0; bx < pbrRes; bx += 64) {
    facCtx.strokeStyle = 'rgba(42,36,28,0.45)';
    facCtx.lineWidth = 3;
    facCtx.strokeRect(bx + 1, plinthY + 2, 62, pbrRes - plinthY - 4);
    facHCtx.strokeStyle = '#383838';
    facHCtx.lineWidth = 4;
    facHCtx.strokeRect(bx + 1, plinthY + 2, 62, pbrRes - plinthY - 4);
  }

  // Molded cornice belt course (top eave & mid-floor stringcourse)
  const drawBelt = (y: number, h: number): void => {
    facCtx.fillStyle = '#f5f0e6';
    facCtx.fillRect(0, y, pbrRes, h);
    facCtx.fillStyle = 'rgba(38,30,22,0.42)';
    facCtx.fillRect(0, y + h, pbrRes, 7);
    facCtx.fillStyle = 'rgba(255,252,244,0.5)';
    facCtx.fillRect(0, y, pbrRes, 4);

    facHCtx.fillStyle = '#e8e8e8';
    facHCtx.fillRect(0, y, pbrRes, h);
    facHCtx.fillStyle = '#323232';
    facHCtx.fillRect(0, y + h, pbrRes, 5);
  };
  drawBelt(0, 22);
  drawBelt(Math.floor(pbrRes * 0.45), 16);

  // Dentil trim blocks beneath top eave
  for (let dx = 6; dx < pbrRes; dx += 20) {
    facCtx.fillStyle = '#ded5c5';
    facCtx.fillRect(dx, 22, 11, 10);
    facCtx.fillStyle = 'rgba(35,28,20,0.4)';
    facCtx.fillRect(dx + 11, 22, 4, 10);
    facHCtx.fillStyle = '#d4d4d4';
    facHCtx.fillRect(dx, 22, 11, 10);
  }

  // Carved limestone corner quoins on left & right edges
  for (let qy = 34; qy < plinthY; qy += 38) {
    const qW = (Math.floor(qy / 38) % 2 === 0) ? 28 : 18;
    facCtx.fillStyle = '#d8cfc0';
    facCtx.fillRect(0, qy, qW, 34);
    facCtx.fillRect(pbrRes - qW, qy, qW, 34);
    facCtx.strokeStyle = 'rgba(42,36,28,0.42)';
    facCtx.lineWidth = 2;
    facCtx.strokeRect(0, qy, qW, 34);
    facCtx.strokeRect(pbrRes - qW, qy, qW, 34);

    facHCtx.fillStyle = '#d0d0d0';
    facHCtx.fillRect(0, qy, qW, 34);
    facHCtx.fillRect(pbrRes - qW, qy, qW, 34);
  }

  // Helper: shuttered tall colonial window with mullioned reflective dark glass & warm dusk glow
  const drawShutteredWindow = (cx: number, topY: number, ww: number, wh: number, shutterColor: string, lit: boolean): void => {
    const wx = cx - ww * 0.5;
    // Recessed ambient shadow frame
    facCtx.fillStyle = 'rgba(28,22,18,0.52)';
    facCtx.fillRect(wx - 7, topY - 8, ww + 14, wh + 14);
    // Stone trim surround & sill
    facCtx.fillStyle = '#f2ece1';
    facCtx.fillRect(wx - 5, topY - 6, ww + 10, 7);
    facCtx.fillRect(wx - 9, topY + wh, ww + 18, 9);
    facCtx.fillStyle = 'rgba(28,22,18,0.38)';
    facCtx.fillRect(wx - 8, topY + wh + 9, ww + 16, 6);

    facHCtx.fillStyle = '#242424';
    facHCtx.fillRect(wx, topY, ww, wh);
    facHCtx.fillStyle = '#eaeaea';
    facHCtx.fillRect(wx - 9, topY + wh, ww + 18, 9);

    // Louvered wooden shutters flanking the opening
    const sw = Math.floor(ww * 0.44);
    [wx - sw - 2, wx + ww + 2].forEach((sx) => {
      facCtx.fillStyle = shutterColor;
      facCtx.fillRect(sx, topY, sw, wh);
      facCtx.strokeStyle = 'rgba(18,14,10,0.45)';
      facCtx.lineWidth = 2;
      facCtx.strokeRect(sx, topY, sw, wh);
      for (let ly = topY + 7; ly < topY + wh - 5; ly += 8) {
        facCtx.fillStyle = 'rgba(0,0,0,0.28)';
        facCtx.fillRect(sx + 3, ly, sw - 6, 3);
      }
      facHCtx.fillStyle = '#c8c8c8';
      facHCtx.fillRect(sx, topY, sw, wh);
    });

    // Dark reflective window glass pane
    const glassGrad = facCtx.createLinearGradient(wx, topY, wx + ww, topY + wh);
    if (lit) {
      glassGrad.addColorStop(0, '#493728');
      glassGrad.addColorStop(0.5, '#8c5e31');
      glassGrad.addColorStop(1, '#312317');
    } else {
      glassGrad.addColorStop(0, '#1e3345');
      glassGrad.addColorStop(0.45, '#13202c');
      glassGrad.addColorStop(1, '#263847');
    }
    facCtx.fillStyle = glassGrad;
    facCtx.fillRect(wx, topY, ww, wh);

    // Diagonal sky reflection highlight streak
    facCtx.fillStyle = 'rgba(195,228,248,0.16)';
    facCtx.beginPath();
    facCtx.moveTo(wx + 2, topY + 2);
    facCtx.lineTo(wx + ww * 0.58, topY + 2);
    facCtx.lineTo(wx + 2, topY + wh * 0.58);
    facCtx.closePath();
    facCtx.fill();

    // Emissive warm candlelight panes + soft warm sill bounce
    if (lit) {
      const eGrad = facECtx.createRadialGradient(cx, topY + wh * 0.56, 5, cx, topY + wh * 0.55, Math.max(ww, wh) * 0.85);
      eGrad.addColorStop(0, '#ffe392');
      eGrad.addColorStop(0.55, '#f29e38');
      eGrad.addColorStop(1, '#5c2c09');
      facECtx.fillStyle = eGrad;
      facECtx.fillRect(wx + 2, topY + 2, ww - 4, wh - 4);
      // Warm yellow bounce sheen onto top of stone sill
      facECtx.fillStyle = 'rgba(255, 200, 95, 0.36)';
      facECtx.fillRect(wx - 4, topY + wh, ww + 8, 6);
    }

    // Crisp wooden mullions
    facCtx.fillStyle = '#e7dfd0';
    facCtx.fillRect(cx - 2.5, topY, 5, wh);
    facCtx.fillRect(wx, topY + wh * 0.36, ww, 4.5);
    facCtx.fillRect(wx, topY + wh * 0.68, ww, 4.5);
    facECtx.fillStyle = '#000000';
    facECtx.fillRect(cx - 2.5, topY, 5, wh);
    facECtx.fillRect(wx, topY + wh * 0.36, ww, 4.5);
    facECtx.fillRect(wx, topY + wh * 0.68, ww, 4.5);
  };

  // Upper floor: 3 tall shuttered colonial casement windows
  [104, 256, 408].forEach((cx, idx) => {
    drawShutteredWindow(cx, 72, 54, 128, '#2d5c57', idx !== 1);
  });

  // Ground floor: central arched timber carriage doorway + flanking shuttered windows
  drawShutteredWindow(104, 276, 52, 118, '#364d59', true);
  drawShutteredWindow(408, 276, 52, 118, '#364d59', false);

  // Central arched Spanish/British doorway
  const doorW = 86;
  const doorTop = 278;
  const doorBottom = pbrRes;
  const dCx = 256;
  facCtx.fillStyle = '#ede5d6';
  facCtx.beginPath();
  facCtx.arc(dCx, doorTop + doorW * 0.5, doorW * 0.5 + 12, Math.PI, 0);
  facCtx.lineTo(dCx + doorW * 0.5 + 12, doorBottom);
  facCtx.lineTo(dCx - doorW * 0.5 - 12, doorBottom);
  facCtx.closePath();
  facCtx.fill();

  facHCtx.fillStyle = '#e0e0e0';
  facHCtx.beginPath();
  facHCtx.arc(dCx, doorTop + doorW * 0.5, doorW * 0.5 + 12, Math.PI, 0);
  facHCtx.lineTo(dCx + doorW * 0.5 + 12, doorBottom);
  facHCtx.lineTo(dCx - doorW * 0.5 - 12, doorBottom);
  facHCtx.closePath();
  facHCtx.fill();

  // Dark carved mahogany double doors
  facCtx.fillStyle = '#472a19';
  facCtx.beginPath();
  facCtx.arc(dCx, doorTop + doorW * 0.5, doorW * 0.5, Math.PI, 0);
  facCtx.lineTo(dCx + doorW * 0.5, doorBottom);
  facCtx.lineTo(dCx - doorW * 0.5, doorBottom);
  facCtx.closePath();
  facCtx.fill();

  facHCtx.fillStyle = '#202020';
  facHCtx.beginPath();
  facHCtx.arc(dCx, doorTop + doorW * 0.5, doorW * 0.5, Math.PI, 0);
  facHCtx.lineTo(dCx + doorW * 0.5, doorBottom);
  facHCtx.lineTo(dCx - doorW * 0.5, doorBottom);
  facHCtx.closePath();
  facHCtx.fill();

  // Fanlight transom warm amber glow above arched doorway
  facECtx.fillStyle = '#ffbe55';
  facECtx.beginPath();
  facECtx.arc(dCx, doorTop + doorW * 0.5, doorW * 0.44, Math.PI, 0);
  facECtx.closePath();
  facECtx.fill();
  facCtx.strokeStyle = '#d9cfb8';
  facCtx.lineWidth = 4;
  facCtx.beginPath();
  facCtx.moveTo(dCx - doorW * 0.5, doorTop + doorW * 0.5);
  facCtx.lineTo(dCx + doorW * 0.5, doorTop + doorW * 0.5);
  facCtx.moveTo(dCx, doorTop);
  facCtx.lineTo(dCx, doorBottom);
  facCtx.stroke();
  facECtx.strokeStyle = '#000000';
  facECtx.lineWidth = 5;
  facECtx.beginPath();
  facECtx.moveTo(dCx, doorTop);
  facECtx.lineTo(dCx, doorTop + doorW * 0.5);
  facECtx.stroke();

  // Subtle decorative door panels
  facCtx.strokeStyle = 'rgba(20,10,5,0.55)';
  facCtx.lineWidth = 3;
  [dCx - 34, dCx + 8].forEach((px) => {
    facCtx.strokeRect(px, 340, 26, 56);
    facCtx.strokeRect(px, 412, 26, 68);
  });

  const colonialFacadeMap = new THREE.CanvasTexture(facC);
  colonialFacadeMap.colorSpace = THREE.SRGBColorSpace;
  colonialFacadeMap.wrapS = colonialFacadeMap.wrapT = THREE.RepeatWrapping;
  colonialFacadeMap.anisotropy = aniso;

  const colonialFacadeNormal = heightCanvasToNormalTexture(facHC, 3.8, 1, 1, aniso);

  const colonialFacadeEmissiveMap = new THREE.CanvasTexture(facEC);
  colonialFacadeEmissiveMap.colorSpace = THREE.SRGBColorSpace;
  colonialFacadeEmissiveMap.wrapS = colonialFacadeEmissiveMap.wrapT = THREE.RepeatWrapping;
  colonialFacadeEmissiveMap.anisotropy = aniso;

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

  // 9f. Stratified Coastal Cliff & Fractured Geological Rock Albedo + Normal Map
  const [rockC, rockCtx] = makeCanvas(pbrRes, pbrRes);
  const [cliffHC, cliffHCtx] = makeCanvas(pbrRes, pbrRes);
  rockCtx.fillStyle = '#9c968a';
  rockCtx.fillRect(0, 0, pbrRes, pbrRes);
  cliffHCtx.fillStyle = '#808080';
  cliffHCtx.fillRect(0, 0, pbrRes, pbrRes);

  // Sedimentary mineral bands & angular rock strata seams
  for (let y = 0; y < pbrRes; y += 10) {
    const warp = Math.sin(y * 0.08) * 14;
    const tone = 112 + ((y * 19) % 64);
    rockCtx.fillStyle = `rgba(${tone + 6}, ${tone}, ${tone - 10}, 0.36)`;
    rockCtx.fillRect(0, y, pbrRes, 7 + (y % 4));
    const v = 90 + ((y * 17) % 85);
    cliffHCtx.fillStyle = `rgba(${v},${v},${v},0.52)`;
    cliffHCtx.fillRect(0, y + warp * 0.1, pbrRes, 6 + (y % 4));
  }
  // Sharp fractured rock crevices & mossy mineral spotting
  for (let i = 0; i < 42; i++) {
    const sx = Math.random() * pbrRes;
    const sy = Math.random() * pbrRes;
    const ex = sx + (Math.random() - 0.5) * 160;
    const ey = sy + (Math.random() - 0.5) * 70;
    rockCtx.strokeStyle = i % 3 === 0 ? 'rgba(34,30,26,0.52)' : 'rgba(220,212,194,0.28)';
    rockCtx.lineWidth = 1.5 + Math.random() * 2.5;
    rockCtx.beginPath();
    rockCtx.moveTo(sx, sy);
    rockCtx.lineTo((sx + ex) * 0.5 + (Math.random() - 0.5) * 24, (sy + ey) * 0.5 + (Math.random() - 0.5) * 18);
    rockCtx.lineTo(ex, ey);
    rockCtx.stroke();

    cliffHCtx.strokeStyle = '#1e1e1e';
    cliffHCtx.lineWidth = 3;
    cliffHCtx.beginPath();
    cliffHCtx.moveTo(sx, sy);
    cliffHCtx.lineTo(ex, ey);
    cliffHCtx.stroke();
  }
  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * pbrRes;
    const y = Math.random() * pbrRes;
    const v = Math.floor(65 + Math.random() * 140);
    rockCtx.fillStyle = i % 4 === 0 ? 'rgba(56,68,42,0.16)' : `rgba(${v},${v - 4},${v - 10},0.22)`;
    rockCtx.fillRect(x, y, 3 + Math.random() * 12, 2 + Math.random() * 6);
    cliffHCtx.fillStyle = `rgba(${v},${v},${v},0.38)`;
    cliffHCtx.fillRect(x, y, 4 + Math.random() * 14, 2 + Math.random() * 6);
  }
  const rockMap = new THREE.CanvasTexture(rockC);
  rockMap.colorSpace = THREE.SRGBColorSpace;
  rockMap.wrapS = rockMap.wrapT = THREE.RepeatWrapping;
  rockMap.repeat.set(2, 2);
  rockMap.anisotropy = aniso;
  const terrainCliffNormal = heightCanvasToNormalTexture(cliffHC, 4.2, 2, 2, aniso);

  // 9f-2. Ringed Coconut Palm Trunk Bark Map + Normal (leaf-scar steps & fibrous ridges)
  const [barkC, barkCtx] = makeCanvas(pbrRes, pbrRes);
  const [barkHC, barkHCtx] = makeCanvas(pbrRes, pbrRes);
  barkCtx.fillStyle = '#7e6854';
  barkCtx.fillRect(0, 0, pbrRes, pbrRes);
  barkHCtx.fillStyle = '#808080';
  barkHCtx.fillRect(0, 0, pbrRes, pbrRes);

  const ringCount = 16;
  const ringStep = pbrRes / ringCount;
  for (let r = 0; r < ringCount; r++) {
    const ry = r * ringStep;
    const g = barkCtx.createLinearGradient(0, ry, 0, ry + ringStep);
    g.addColorStop(0, '#4a3829');
    g.addColorStop(0.22, '#8b735c');
    g.addColorStop(0.75, '#725c48');
    g.addColorStop(1, '#3d2c1e');
    barkCtx.fillStyle = g;
    barkCtx.fillRect(0, ry, pbrRes, ringStep);

    const hg = barkHCtx.createLinearGradient(0, ry, 0, ry + ringStep);
    hg.addColorStop(0, '#303030');
    hg.addColorStop(0.25, '#dcdcdc');
    hg.addColorStop(0.85, '#969696');
    hg.addColorStop(1, '#2a2a2a');
    barkHCtx.fillStyle = hg;
    barkHCtx.fillRect(0, ry, pbrRes, ringStep);
  }
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * pbrRes;
    const y = Math.random() * pbrRes;
    barkCtx.fillStyle = i % 2 === 0 ? 'rgba(34,24,14,0.28)' : 'rgba(210,192,165,0.12)';
    barkCtx.fillRect(x, y, 1.5, 6 + Math.random() * 14);
    barkHCtx.fillStyle = i % 2 === 0 ? 'rgba(40,40,40,0.4)' : 'rgba(210,210,210,0.25)';
    barkHCtx.fillRect(x, y, 1.5, 6 + Math.random() * 14);
  }
  const palmBarkMap = new THREE.CanvasTexture(barkC);
  palmBarkMap.colorSpace = THREE.SRGBColorSpace;
  palmBarkMap.wrapS = palmBarkMap.wrapT = THREE.RepeatWrapping;
  palmBarkMap.repeat.set(1, 3);
  palmBarkMap.anisotropy = aniso;
  const palmBarkNormal = heightCanvasToNormalTexture(barkHC, 3.6, 1, 3, aniso);

  // 9g. Tropical Pinnate Coconut Palm Frond Cutout Albedo + Normal (512x512 RGBA, dense slender feather leaflets)
  const [frondC, frondCtx] = makeCanvas(pbrRes, pbrRes);
  const [frondHC, frondHCtx] = makeCanvas(pbrRes, pbrRes);
  frondCtx.clearRect(0, 0, pbrRes, pbrRes);
  frondHCtx.fillStyle = '#808080';
  frondHCtx.fillRect(0, 0, pbrRes, pbrRes);

  // Central tapered woody rachis rib
  const ribGrad = frondCtx.createLinearGradient(0, 0, 0, pbrRes);
  ribGrad.addColorStop(0, '#6e7f34');
  ribGrad.addColorStop(0.5, '#5b8a2f');
  ribGrad.addColorStop(1, '#79a63c');
  frondCtx.fillStyle = ribGrad;
  frondCtx.beginPath();
  frondCtx.moveTo(pbrRes * 0.482, 0);
  frondCtx.lineTo(pbrRes * 0.518, 0);
  frondCtx.lineTo(pbrRes * 0.506, pbrRes);
  frondCtx.lineTo(pbrRes * 0.494, pbrRes);
  frondCtx.closePath();
  frondCtx.fill();

  frondHCtx.fillStyle = '#e5e5e5';
  frondHCtx.fillRect(pbrRes * 0.485, 0, pbrRes * 0.03, pbrRes);

  // 42 pairs of long slender drooping coconut pinnae leaflets with sunlit tips
  const leaflets = 42;
  for (let i = 0; i < leaflets; i++) {
    const t = i / (leaflets - 1);
    const y = t * pbrRes * 0.93 + pbrRes * 0.02;
    const span = Math.pow(Math.sin(t * Math.PI * 0.88 + 0.18), 0.72) * (pbrRes * 0.48);
    [-1, 1].forEach((side) => {
      const tipX = pbrRes * 0.5 + side * span;
      const droop = 22 + Math.sin(t * Math.PI) * 28;
      const tipY = Math.min(pbrRes - 1, y + droop);

      const leafGrad = frondCtx.createLinearGradient(pbrRes * 0.5, y, tipX, tipY);
      const baseG = Math.round(92 + (i % 3) * 8);
      const tipG = Math.round(138 + t * 28);
      leafGrad.addColorStop(0, `rgb(38, ${baseG}, 26)`);
      leafGrad.addColorStop(0.7, `rgb(68, ${tipG}, 38)`);
      leafGrad.addColorStop(1, `rgb(108, ${Math.min(182, tipG + 20)}, 46)`);

      frondCtx.fillStyle = leafGrad;
      frondCtx.beginPath();
      frondCtx.moveTo(pbrRes * 0.5, y - 3.2);
      frondCtx.quadraticCurveTo(pbrRes * 0.5 + side * span * 0.55, y - 1, tipX, tipY);
      frondCtx.quadraticCurveTo(pbrRes * 0.5 + side * span * 0.48, y + 9, pbrRes * 0.5, y + 5.2);
      frondCtx.closePath();
      frondCtx.fill();

      frondHCtx.fillStyle = '#c4c4c4';
      frondHCtx.beginPath();
      frondHCtx.moveTo(pbrRes * 0.5, y - 2.5);
      frondHCtx.lineTo(tipX, tipY);
      frondHCtx.lineTo(pbrRes * 0.5, y + 4.5);
      frondHCtx.closePath();
      frondHCtx.fill();
    });
  }
  const palmFrondMap = new THREE.CanvasTexture(frondC);
  palmFrondMap.colorSpace = THREE.SRGBColorSpace;
  palmFrondMap.anisotropy = aniso;
  const palmFrondNormal = heightCanvasToNormalTexture(frondHC, 2.6, 1, 1, aniso);

  // 9h. Layered Tropical Broadleaf Foliage Spray Cutout Albedo + Normal (512x512 RGBA)
  const [jLeafC, jLeafCtx] = makeCanvas(pbrRes, pbrRes);
  const [jLeafHC, jLeafHCtx] = makeCanvas(pbrRes, pbrRes);
  jLeafCtx.clearRect(0, 0, pbrRes, pbrRes);
  jLeafHCtx.fillStyle = '#808080';
  jLeafHCtx.fillRect(0, 0, pbrRes, pbrRes);

  // Woody central twig branching from bottom stem
  jLeafCtx.strokeStyle = '#4e3924';
  jLeafCtx.lineWidth = 8;
  jLeafCtx.lineCap = 'round';
  jLeafCtx.beginPath();
  jLeafCtx.moveTo(pbrRes * 0.5, pbrRes * 0.96);
  jLeafCtx.quadraticCurveTo(pbrRes * 0.49, pbrRes * 0.58, pbrRes * 0.51, pbrRes * 0.22);
  jLeafCtx.stroke();
  jLeafHCtx.strokeStyle = '#9e9e9e';
  jLeafHCtx.lineWidth = 8;
  jLeafHCtx.beginPath();
  jLeafHCtx.moveTo(pbrRes * 0.5, pbrRes * 0.96);
  jLeafHCtx.lineTo(pbrRes * 0.51, pbrRes * 0.22);
  jLeafHCtx.stroke();

  const drawBroadLeaf = (
    cx: number,
    cy: number,
    angle: number,
    len: number,
    wid: number,
    baseHex: string,
    tipHex: string,
    hVal: number
  ): void => {
    jLeafCtx.save();
    jLeafCtx.translate(cx, cy);
    jLeafCtx.rotate(angle);

    const g = jLeafCtx.createLinearGradient(0, 0, 0, -len);
    g.addColorStop(0, baseHex);
    g.addColorStop(0.65, tipHex);
    g.addColorStop(1, '#9cd156');
    jLeafCtx.fillStyle = g;
    jLeafCtx.beginPath();
    jLeafCtx.moveTo(0, 0);
    jLeafCtx.bezierCurveTo(-wid, -len * 0.28, -wid * 0.85, -len * 0.78, 0, -len);
    jLeafCtx.bezierCurveTo(wid * 0.85, -len * 0.78, wid, -len * 0.28, 0, 0);
    jLeafCtx.closePath();
    jLeafCtx.fill();

    // Leaf edge shadow + bright central vein
    jLeafCtx.strokeStyle = 'rgba(18, 42, 16, 0.35)';
    jLeafCtx.lineWidth = 2;
    jLeafCtx.stroke();
    jLeafCtx.strokeStyle = 'rgba(182, 224, 118, 0.45)';
    jLeafCtx.lineWidth = 2.2;
    jLeafCtx.beginPath();
    jLeafCtx.moveTo(0, -4);
    jLeafCtx.lineTo(0, -len * 0.86);
    jLeafCtx.stroke();
    jLeafCtx.restore();

    jLeafHCtx.save();
    jLeafHCtx.translate(cx, cy);
    jLeafHCtx.rotate(angle);
    jLeafHCtx.fillStyle = `rgb(${hVal},${hVal},${hVal})`;
    jLeafHCtx.beginPath();
    jLeafHCtx.moveTo(0, 0);
    jLeafHCtx.bezierCurveTo(-wid, -len * 0.28, -wid * 0.85, -len * 0.78, 0, -len);
    jLeafHCtx.bezierCurveTo(wid * 0.85, -len * 0.78, wid, -len * 0.28, 0, 0);
    jLeafHCtx.closePath();
    jLeafHCtx.fill();
    jLeafHCtx.strokeStyle = '#ececec';
    jLeafHCtx.lineWidth = 3;
    jLeafHCtx.beginPath();
    jLeafHCtx.moveTo(0, -3);
    jLeafHCtx.lineTo(0, -len * 0.85);
    jLeafHCtx.stroke();
    jLeafHCtx.restore();
  };

  // Back shaded foliage cluster (deep tropical canopy greens)
  const leafSeeds = 36;
  for (let i = 0; i < leafSeeds; i++) {
    const t = i / (leafSeeds - 1);
    const tier = i < 14 ? 0 : i < 27 ? 1 : 2;
    const spreadAng = ((hash2(i, 4.7) - 0.5) * 2.1) + Math.sin(i * 1.9) * 0.35;
    const radius = 36 + hash2(i, 8.3) * 145;
    const ox = pbrRes * 0.5 + Math.sin(spreadAng) * radius * (0.65 + (1 - t) * 0.45);
    const oy = pbrRes * (0.86 - t * 0.54) + (hash2(i, 2.1) - 0.5) * 44;
    const len = 84 + hash2(i, 12.1) * 62;
    const wid = 32 + hash2(i, 15.9) * 22;
    const baseHex = tier === 0 ? '#274d22' : tier === 1 ? '#366828' : '#4a8532';
    const tipHex = tier === 0 ? '#3f732d' : tier === 1 ? '#5b9438' : '#7cb844';
    const hv = tier === 0 ? 112 : tier === 1 ? 156 : 204;
    drawBroadLeaf(ox, oy, spreadAng * 0.85, len, wid, baseHex, tipHex, hv);
  }

  const jungleLeafMap = new THREE.CanvasTexture(jLeafC);
  jungleLeafMap.colorSpace = THREE.SRGBColorSpace;
  jungleLeafMap.anisotropy = aniso;
  const jungleLeafNormal = heightCanvasToNormalTexture(jLeafHC, 2.8, 1, 1, aniso);

  // 10. Seamless Crystal Clear Ocean Ripples PBR Albedo + Normal Map (512x512)
  const [ripC, ripCtx] = makeCanvas(512, 512);
  const [ripHC, ripHCtx] = makeCanvas(512, 512);
  const ripGrad = ripCtx.createLinearGradient(0, 0, 512, 512);
  ripGrad.addColorStop(0, '#124859');
  ripGrad.addColorStop(0.5, '#1ca6b8');
  ripGrad.addColorStop(1, '#0e3d4a');
  ripCtx.fillStyle = ripGrad;
  ripCtx.fillRect(0, 0, 512, 512);
  ripHCtx.fillStyle = '#808080';
  ripHCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 320; i++) {
    const rx = Math.random() * 512;
    const ry = Math.random() * 512;
    const rw = 20 + Math.random() * 80;
    const rh = 6 + Math.random() * 24;
    const ang = (Math.random() - 0.5) * 0.8;
    ripCtx.save();
    ripCtx.translate(rx, ry);
    ripCtx.rotate(ang);
    ripCtx.fillStyle = i % 2 === 0 ? 'rgba(215, 246, 255, 0.12)' : 'rgba(12, 52, 68, 0.15)';
    ripCtx.fillRect(-rw * 0.5, -rh * 0.5, rw, rh);
    ripCtx.restore();

    ripHCtx.save();
    ripHCtx.translate(rx, ry);
    ripHCtx.rotate(ang);
    const hv = Math.floor(100 + Math.random() * 55);
    ripHCtx.fillStyle = `rgba(${hv},${hv},${hv},0.28)`;
    ripHCtx.fillRect(-rw * 0.5, -rh * 0.5, rw, rh);
    ripHCtx.restore();
  }

  const oceanRippleMap = new THREE.CanvasTexture(ripC);
  oceanRippleMap.colorSpace = THREE.SRGBColorSpace;
  oceanRippleMap.wrapS = oceanRippleMap.wrapT = THREE.RepeatWrapping;
  oceanRippleMap.repeat.set(16, 16);
  oceanRippleMap.anisotropy = aniso;

  const oceanRippleNormal = heightCanvasToNormalTexture(ripHC, 3.2, 16, 16, aniso);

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
    sailWeaveNormal,
    sailWeaveRoughness,
    sternWindowMap,
    terrainDetailMap,
    terrainBumpMap,
    terrainCliffNormal,
    rockMap,
    stoneBlockMap,
    stoneBlockNormal,
    stuccoWallMap,
    stuccoWallNormal,
    colonialFacadeMap,
    colonialFacadeNormal,
    colonialFacadeEmissiveMap,
    roofTileMap,
    roofTileNormal,
    metalNormalMap,
    metalRoughnessMap,
    mastWoodMap,
    mastWoodNormal,
    palmBarkMap,
    palmBarkNormal,
    palmFrondMap,
    palmFrondNormal,
    jungleLeafMap,
    jungleLeafNormal,
    foamSprite,
    smokeSprite,
    wakeSprite,
    oceanRippleMap,
    oceanRippleNormal,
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

  // Ornate gilded filigree scrollwork border framing the black aft gaff spanker sail
  ctx.strokeStyle = '#d9a434';
  ctx.lineWidth = 18;
  ctx.strokeRect(14, 14, 484, 484);

  ctx.strokeStyle = '#8b6318';
  ctx.lineWidth = 4;
  ctx.strokeRect(30, 30, 452, 452);

  // Decorative golden Celtic/Baroque scrollwork loops along all 4 sail borders
  ctx.strokeStyle = '#e5b74a';
  ctx.lineWidth = 4.5;
  for (let i = 44; i <= 468; i += 34) {
    // Top & bottom border filigree
    ctx.beginPath();
    ctx.arc(i, 22, 9, 0, Math.PI * 1.45);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(i, 490, 9, Math.PI, Math.PI * 2.45);
    ctx.stroke();
    // Left (luff) & right (leech) border filigree
    ctx.beginPath();
    ctx.arc(22, i, 9, -Math.PI * 0.5, Math.PI * 0.95);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(490, i, 9, Math.PI * 0.5, Math.PI * 1.95);
    ctx.stroke();
  }

  // Golden Phoenix / Jackdaw Bird Emblem in the center of the black gaff sail
  ctx.save();
  ctx.translate(256, 258);

  // Subtle dark-gold aura ring behind crest
  const birdGlow = ctx.createRadialGradient(0, -14, 12, 0, -14, 145);
  birdGlow.addColorStop(0, 'rgba(229, 181, 64, 0.24)');
  birdGlow.addColorStop(1, 'rgba(229, 181, 64, 0)');
  ctx.fillStyle = birdGlow;
  ctx.beginPath();
  ctx.arc(0, -14, 145, 0, Math.PI * 2);
  ctx.fill();

  const goldGrad = ctx.createLinearGradient(0, -145, 0, 145);
  goldGrad.addColorStop(0, '#f4d06f');
  goldGrad.addColorStop(0.5, '#dfab35');
  goldGrad.addColorStop(1, '#a97719');
  ctx.fillStyle = goldGrad;

  // Sweeping raised Jackdaw wings (paired mirrored multi-feather silhouette)
  [-1, 1].forEach((side) => {
    ctx.save();
    ctx.scale(side, 1);
    for (let f = 0; f < 6; f++) {
      const topY = -132 + f * 22;
      const tipX = 148 - f * 15;
      const tipY = -126 + f * 28;
      ctx.beginPath();
      ctx.moveTo(14, -18 + f * 11);
      ctx.quadraticCurveTo(68, topY + 26, tipX, tipY);
      ctx.quadraticCurveTo(78, -8 + f * 18, 12, 18 + f * 9);
      ctx.closePath();
      ctx.fill();
    }
    // Sharp fanned taloned leg / side plume
    ctx.beginPath();
    ctx.moveTo(10, 48);
    ctx.lineTo(44, 108);
    ctx.lineTo(24, 96);
    ctx.lineTo(14, 68);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  });

  // Central bird torso, proud crest head & sharp fanned tail feathers
  ctx.beginPath();
  ctx.moveTo(0, -96);
  ctx.lineTo(-14, -74);
  ctx.lineTo(-22, -82); // sharp hooked beak facing left
  ctx.lineTo(-10, -56);
  ctx.lineTo(-18, 12);
  ctx.lineTo(0, 146); // long pointed tail tip
  ctx.lineTo(18, 12);
  ctx.lineTo(10, -56);
  ctx.lineTo(14, -74);
  ctx.closePath();
  ctx.fill();

  // Inner dark feather chest etching for crisp detail
  ctx.strokeStyle = '#18171c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -48);
  ctx.lineTo(0, 96);
  ctx.moveTo(-10, -14);
  ctx.lineTo(0, 8);
  ctx.lineTo(10, -14);
  ctx.stroke();

  ctx.restore();

  // Subtle sea-salt weathering over crest
  ctx.fillStyle = 'rgba(20, 18, 16, 0.16)';
  for (let i = 0; i < 24; i++) {
    ctx.fillRect(48 + Math.random() * 416, 48 + Math.random() * 416, 3 + Math.random() * 14, 2 + Math.random() * 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  return tex;
}

export function createJackdawTrimSailTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  drawCanvasWeaveAndSeams(ctx, '#18191e', 512, 512);

  // Subtle black weathered gradient toward top & bottom clews
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, 'rgba(10, 11, 14, 0.28)');
  grad.addColorStop(0.5, 'rgba(34, 36, 42, 0.08)');
  grad.addColorStop(1, 'rgba(10, 11, 14, 0.36)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Bright gold hem trim along edges & sweeping curved golden crescent arcs
  ctx.strokeStyle = '#d9a434';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 496);

  [-1, 1].forEach((side) => {
    ctx.save();
    ctx.translate(256, 256);
    ctx.scale(side, 1);

    // Sweeping outer golden crescent wing arc (matches Jackdaw 4-tier square sails)
    ctx.strokeStyle = '#e3b242';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(234, -220);
    ctx.quadraticCurveTo(135, 36, 232, 234);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(217, 164, 52, 0.55)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(206, -190);
    ctx.quadraticCurveTo(116, 40, 204, 220);
    ctx.stroke();

    ctx.restore();
  });

  // Lower golden double-chevron crest arc
  ctx.strokeStyle = '#d9a434';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(96, 448);
  ctx.quadraticCurveTo(256, 336, 416, 448);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  return tex;
}

export function createJackdawFlagTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#141519';
  ctx.fillRect(0, 0, 256, 128);

  // Subtle tattered cloth sheen
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let x = 0; x < 256; x += 8) {
    ctx.fillRect(x, 0, 2, 128);
  }

  ctx.save();
  ctx.translate(118, 64);

  // White crossed bones
  ctx.strokeStyle = '#e8e2d4';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-46, 34);
  ctx.lineTo(46, -34);
  ctx.moveTo(46, 34);
  ctx.lineTo(-46, -34);
  ctx.stroke();

  // Crisp white skull
  ctx.fillStyle = '#f0ebe0';
  ctx.beginPath();
  ctx.arc(0, -10, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-13, 6, 26, 16);

  ctx.fillStyle = '#141519';
  ctx.beginPath();
  ctx.arc(-9, -9, 6, 0, Math.PI * 2);
  ctx.arc(9, -9, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-7, 13, 3, 9);
  ctx.fillRect(-1.5, 13, 3, 9);
  ctx.fillRect(4, 13, 3, 9);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  return tex;
}

function drawDevilsDueStripesBackdrop(ctx: CanvasRenderingContext2D): void {
  drawCanvasWeaveAndSeams(ctx, '#110d16', 512, 512);
  const stripeCount = 7;
  const stripeW = 512 / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    const isPurple = i % 2 === 1;
    ctx.fillStyle = isPurple ? 'rgba(58, 20, 82, 0.92)' : 'rgba(13, 10, 18, 0.94)';
    ctx.fillRect(i * stripeW, 0, stripeW + 0.5, 512);
    // Vertical stitched seam shadow between alternating cloth panels
    ctx.fillStyle = 'rgba(6, 4, 10, 0.52)';
    ctx.fillRect(i * stripeW - 1, 0, 2.5, 512);
  }
  // Subtle woven linen horizontal seams + dark hem shading
  ctx.fillStyle = 'rgba(210, 185, 240, 0.04)';
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(0, y, 512, 2);
  }
  const hemGrad = ctx.createLinearGradient(0, 0, 0, 512);
  hemGrad.addColorStop(0, 'rgba(8, 6, 12, 0.36)');
  hemGrad.addColorStop(0.5, 'rgba(22, 10, 32, 0.05)');
  hemGrad.addColorStop(1, 'rgba(6, 4, 10, 0.48)');
  ctx.fillStyle = hemGrad;
  ctx.fillRect(0, 0, 512, 512);
  // Subtle antique bronze-gold border stitch
  ctx.strokeStyle = 'rgba(146, 104, 34, 0.48)';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 500);
}

function drawEmperorStarfieldBackdrop(ctx: CanvasRenderingContext2D): void {
  drawCanvasWeaveAndSeams(ctx, '#143f82', 512, 512);
  const skyGrad = ctx.createLinearGradient(0, 0, 0, 512);
  skyGrad.addColorStop(0, 'rgba(12, 42, 96, 0.72)');
  skyGrad.addColorStop(0.5, 'rgba(24, 78, 162, 0.42)');
  skyGrad.addColorStop(1, 'rgba(10, 34, 82, 0.74)');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Crisp white & silver celestial border trim
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.78)';
  ctx.lineWidth = 7;
  ctx.strokeRect(7, 7, 498, 498);

  // Deterministic glowing crisp ivory-white stars & silver-blue patterns across sapphire cloth
  for (let i = 0; i < 46; i++) {
    const h1 = Math.sin(i * 127.1 + 31.7) * 43758.5453;
    const h2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
    const h3 = Math.sin(i * 419.2 + 97.1) * 43758.5453;
    const sx = 28 + (h1 - Math.floor(h1)) * 456;
    const sy = 28 + (h2 - Math.floor(h2)) * 456;
    const frac = h3 - Math.floor(h3);
    const outerR = 7 + frac * 11;
    const innerR = outerR * 0.42;
    const pts = i % 3 === 0 ? 4 : 5;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(frac * Math.PI);
    ctx.fillStyle = i % 5 === 0 ? 'rgba(254, 240, 178, 0.92)' : 'rgba(248, 250, 252, 0.95)';
    ctx.beginPath();
    for (let p = 0; p < pts * 2; p++) {
      const r = p % 2 === 0 ? outerR : innerR;
      const a = (p / (pts * 2)) * Math.PI * 2;
      if (p === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

export function createLegendaryPlainSailTexture(
  shipId: string,
  maxAnisotropy: number
): THREE.CanvasTexture | null {
  if (
    shipId !== 'legendary_devils_due' &&
    shipId !== 'legendary_emperor' &&
    shipId !== 'legendary_untamed' &&
    shipId !== 'rogue_morrigan' &&
    shipId !== 'legendary_storm_fortress'
  ) {
    return null;
  }
  const [canvas, ctx] = makeCanvas(512, 512);
  if (shipId === 'legendary_devils_due') {
    drawDevilsDueStripesBackdrop(ctx);
  } else if (shipId === 'legendary_emperor') {
    drawEmperorStarfieldBackdrop(ctx);
  } else if (shipId === 'legendary_untamed') {
    drawCanvasWeaveAndSeams(ctx, '#16161a', 512, 512);
    ctx.fillStyle = 'rgba(153, 27, 27, 0.65)';
    ctx.fillRect(0, 18, 512, 16);
    ctx.fillRect(0, 478, 512, 16);
  } else if (shipId === 'legendary_storm_fortress') {
    drawCanvasWeaveAndSeams(ctx, '#0d0e12', 512, 512);
    ctx.fillStyle = 'rgba(185, 28, 28, 0.72)';
    ctx.fillRect(0, 18, 512, 18);
    ctx.fillRect(0, 476, 512, 18);
  } else {
    // rogue_morrigan
    drawCanvasWeaveAndSeams(ctx, '#1f1d22', 512, 512);
    ctx.fillStyle = 'rgba(185, 28, 28, 0.72)';
    ctx.fillRect(0, 22, 512, 20);
    ctx.fillRect(0, 470, 512, 20);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  return tex;
}

export function createLegendaryFlagTexture(
  shipId: string,
  maxAnisotropy: number
): THREE.CanvasTexture | null {
  const supported = new Set([
    'legendary_devils_due',
    'legendary_emperor',
    'legendary_untamed',
    'rogue_morrigan',
    'legendary_couronne',
    'legendary_storm_fortress',
  ]);
  if (!supported.has(shipId)) return null;

  const [canvas, ctx] = makeCanvas(256, 128);
  if (shipId === 'legendary_couronne') {
    ctx.fillStyle = '#153470';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#e5b84b';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, 246, 118);
    // 3 golden Fleur-de-Lis medallions
    [68, 128, 188].forEach((fx) => {
      ctx.fillStyle = '#f2c856';
      ctx.beginPath();
      ctx.moveTo(fx, 34);
      ctx.lineTo(fx + 14, 64);
      ctx.lineTo(fx, 94);
      ctx.lineTo(fx - 14, 64);
      ctx.closePath();
      ctx.fill();
    });
  } else if (shipId === 'rogue_morrigan') {
    ctx.fillStyle = '#17171c';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 12, 256, 10);
    ctx.fillRect(0, 106, 256, 10);
    ctx.save();
    ctx.translate(116, 64);
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.lineTo(14, -14);
    ctx.lineTo(34, 0);
    ctx.lineTo(14, 14);
    ctx.lineTo(0, 34);
    ctx.lineTo(-14, 14);
    ctx.lineTo(-34, 0);
    ctx.lineTo(-14, -14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else {
    // Jolly Roger skull & crossbones flag (Devil's Due / Emperor of the Seas / Untamed / Storm Fortress)
    ctx.fillStyle = '#141519';
    ctx.fillRect(0, 0, 256, 128);
    if (shipId === 'legendary_storm_fortress') {
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(0, 0, 256, 14);
      ctx.fillRect(0, 114, 256, 14);
    }
    ctx.save();
    ctx.translate(116, 64);
    ctx.strokeStyle = shipId === 'legendary_untamed' ? '#dc2626' : '#f0ebe0';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-44, 32);
    ctx.lineTo(44, -32);
    ctx.moveTo(44, 32);
    ctx.lineTo(-44, -32);
    ctx.stroke();

    ctx.fillStyle = shipId === 'legendary_untamed' ? '#ef4444' : '#f5f0e4';
    ctx.beginPath();
    ctx.arc(0, -9, 23, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-12, 6, 24, 15);

    ctx.fillStyle = '#141519';
    ctx.beginPath();
    ctx.arc(-8, -9, 5.5, 0, Math.PI * 2);
    ctx.arc(8, -9, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-6, 12, 3, 8);
    ctx.fillRect(-1, 12, 3, 8);
    ctx.fillRect(4, 12, 3, 8);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  return tex;
}

export function createLegendarySailTexture(
  shipId: string,
  baseColorHex: number,
  emblemColorHex: number,
  maxAnisotropy: number
): THREE.CanvasTexture | null {
  const supported = new Set([
    'legendary_impoluto',
    'legendary_dama_negra',
    'legendary_hms_prince',
    'legendary_royal_sovereign',
    'legendary_hms_fearless',
    'legendary_queen_anne',
    'legendary_storm_fortress',
    'rogue_morrigan',
    'legendary_couronne',
    'legendary_formidable',
    'legendary_cauldron',
    'legendary_untamed',
    'legendary_goliath',
    'legendary_devils_due',
    'legendary_emperor',
  ]);
  if (!supported.has(shipId)) return null;

  const [canvas, ctx] = makeCanvas(512, 512);
  const baseCol = new THREE.Color(baseColorHex);
  const embCol = new THREE.Color(emblemColorHex);
  const baseHex = `#${baseCol.getHexString()}`;
  const embHex = `#${embCol.getHexString()}`;

  if (shipId === 'legendary_devils_due') {
    drawDevilsDueStripesBackdrop(ctx);
  } else if (shipId === 'legendary_emperor') {
    drawEmperorStarfieldBackdrop(ctx);
  } else {
    drawCanvasWeaveAndSeams(ctx, baseHex, 512, 512);
  }

  // Authentic stitched sailcloth repair patches for battle-hardened legendary warships
  if (shipId !== 'legendary_devils_due' && shipId !== 'legendary_emperor') {
    const patches: [number, number, number, number, string][] = [
      [54, 84, 52, 38, 'rgba(255, 240, 210, 0.08)'],
      [392, 356, 56, 44, 'rgba(18, 12, 10, 0.24)'],
    ];
    patches.forEach(([x, y, pw, ph, fill]) => {
      ctx.fillStyle = fill;
      ctx.fillRect(x, y, pw, ph);
      ctx.strokeStyle = 'rgba(24, 16, 10, 0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(x, y, pw, ph);
      ctx.setLineDash([]);
    });
  }

  if (shipId === 'legendary_devils_due') {
    // 1:1 Screenshot 1: Glowing Golden Winged Dragon-Eagle Crest centered over the black-and-burgundy striped sails
    ctx.save();
    ctx.translate(256, 256);

    // Sweeping outstretched golden dragon/eagle wings
    ctx.fillStyle = '#eab308';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 4;
    [-1, 1].forEach((side) => {
      ctx.save();
      ctx.scale(side, 1);
      ctx.beginPath();
      ctx.moveTo(16, -24);
      ctx.quadraticCurveTo(106, -96, 198, -56);
      ctx.lineTo(174, -14);
      ctx.lineTo(192, 12);
      ctx.lineTo(154, 34);
      ctx.lineTo(168, 60);
      ctx.quadraticCurveTo(96, 56, 24, 38);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Feather vane details inside golden wing
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(32, -8);
      ctx.lineTo(158, -36);
      ctx.moveTo(34, 12);
      ctx.lineTo(148, 8);
      ctx.stroke();
      ctx.restore();
    });

    // Central fierce dragon torso, horned head, and barbed tail
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -118);
    ctx.lineTo(24, -64);
    ctx.lineTo(44, -92);
    ctx.lineTo(30, -34);
    ctx.lineTo(24, 48);
    ctx.lineTo(46, 102);
    ctx.lineTo(0, 146);
    ctx.lineTo(-46, 102);
    ctx.lineTo(-24, 48);
    ctx.lineTo(-30, -34);
    ctx.lineTo(-44, -92);
    ctx.lineTo(-24, -64);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing dark ruby eyes & chest medallion
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.arc(0, 4, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (shipId === 'legendary_emperor') {
    // 1:1 Screenshot 2: Glowing Golden Circular Laurel Wreath & Crescent Moon Celestial Medallion
    ctx.save();
    ctx.translate(256, 256);

    // Outer radiant golden laurel ring
    ctx.strokeStyle = '#f5c438';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(0, 0, 118, Math.PI * 0.62, Math.PI * 2.38);
    ctx.stroke();

    // Decorative laurel leaf notches along outer arc
    ctx.fillStyle = '#fde047';
    for (let li = 0; li < 14; li++) {
      const a = -Math.PI * 0.4 + (li / 13) * Math.PI * 1.8;
      if (Math.abs(Math.sin(a) - 1) < 0.08 && Math.cos(a) > -0.25 && Math.cos(a) < 0.25) continue;
      ctx.save();
      ctx.rotate(a);
      ctx.translate(0, -120);
      ctx.rotate(0.45);
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Inner bright golden celestial ring & crescent-compass core
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 88, 0, Math.PI * 2);
    ctx.stroke();

    // Radiant golden crescent moon inside ring
    ctx.fillStyle = '#f6c945';
    ctx.beginPath();
    ctx.arc(-10, 0, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#143c7a';
    ctx.beginPath();
    ctx.arc(14, -8, 48, 0, Math.PI * 2);
    ctx.fill();

    // Sparkling 4-pt star tucked inside crescent
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(22, -40);
    ctx.lineTo(30, -16);
    ctx.lineTo(54, -8);
    ctx.lineTo(30, 0);
    ctx.lineTo(22, 24);
    ctx.lineTo(14, 0);
    ctx.lineTo(-10, -8);
    ctx.lineTo(14, -16);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (shipId === 'legendary_untamed') {
    // 1:1 Screenshot 2 bottom-left: Pitch black sail with fierce crimson-red crossed-blade demon crest
    ctx.fillStyle = 'rgba(185, 28, 28, 0.72)';
    ctx.fillRect(0, 20, 512, 18);
    ctx.fillRect(0, 474, 512, 18);
    ctx.save();
    ctx.translate(256, 256);

    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-124, 124);
    ctx.lineTo(124, -124);
    ctx.moveTo(124, 124);
    ctx.lineTo(-124, -124);
    ctx.stroke();

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(0, -14, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-30, 24, 60, 38);

    // Swept crimson devil horns
    ctx.beginPath();
    ctx.moveTo(-42, -38);
    ctx.quadraticCurveTo(-118, -110, -68, -158);
    ctx.quadraticCurveTo(-60, -96, -18, -62);
    ctx.moveTo(42, -38);
    ctx.quadraticCurveTo(118, -110, 68, -158);
    ctx.quadraticCurveTo(60, -96, 18, -62);
    ctx.fill();

    ctx.fillStyle = '#151519';
    ctx.beginPath();
    ctx.arc(-22, -16, 14, 0, Math.PI * 2);
    ctx.arc(22, -16, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (shipId === 'rogue_morrigan') {
    // Shay Patrick Cormac's The Morrigan: Templar-crimson iron compass/cross over charcoal cloth
    ctx.fillStyle = 'rgba(185, 28, 28, 0.72)';
    ctx.fillRect(0, 22, 512, 22);
    ctx.fillRect(0, 468, 512, 22);
    ctx.save();
    ctx.translate(256, 256);

    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, 122, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#e5b84b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, -148);
    ctx.lineTo(36, -44);
    ctx.lineTo(148, 0);
    ctx.lineTo(36, 44);
    ctx.lineTo(0, 148);
    ctx.lineTo(-36, 44);
    ctx.lineTo(-148, 0);
    ctx.lineTo(-36, -44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#18181c';
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (shipId === 'legendary_couronne') {
    // AC Rogue French Royal Flagship The Couronne: Azure & Gold Royal Fleur-de-Lis Crest
    ctx.fillStyle = 'rgba(29, 78, 216, 0.72)';
    ctx.fillRect(0, 22, 512, 24);
    ctx.fillRect(0, 466, 512, 24);
    ctx.fillStyle = 'rgba(212, 160, 48, 0.78)';
    ctx.fillRect(0, 46, 512, 6);
    ctx.fillRect(0, 460, 512, 6);

    ctx.save();
    ctx.translate(256, 256);
    ctx.fillStyle = '#1e3a8a';
    ctx.strokeStyle = '#d4a030';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 8, 96, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f2c856';
    ctx.beginPath();
    ctx.moveTo(0, -68);
    ctx.quadraticCurveTo(36, -10, 16, 56);
    ctx.lineTo(-16, 56);
    ctx.quadraticCurveTo(-36, -10, 0, -68);
    ctx.fill();
    [-1, 1].forEach((s) => {
      ctx.beginPath();
      ctx.moveTo(s * 12, 14);
      ctx.quadraticCurveTo(s * 72, -32, s * 56, 36);
      ctx.quadraticCurveTo(s * 34, 48, s * 10, 32);
      ctx.fill();
    });
    ctx.fillRect(-46, 20, 92, 12);
    ctx.restore();
  } else if (shipId === 'legendary_formidable') {
    // AC Rogue Formidable: Crimson & Gold Sunburst Admiralty Emblem
    ctx.fillStyle = 'rgba(185, 28, 28, 0.68)';
    ctx.fillRect(0, 22, 512, 24);
    ctx.fillRect(0, 466, 512, 24);

    ctx.save();
    ctx.translate(256, 256);
    ctx.fillStyle = '#fbbf24';
    for (let r = 0; r < 16; r++) {
      ctx.save();
      ctx.rotate((r / 16) * Math.PI * 2);
      ctx.beginPath();
      ctx.moveTo(-10, -56);
      ctx.lineTo(0, -148);
      ctx.lineTo(10, -56);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#991b1b';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (shipId === 'legendary_cauldron') {
    // AC Rogue The Cauldron: Ember-Orange Volcanic Flame Trident
    ctx.fillStyle = 'rgba(234, 88, 12, 0.65)';
    ctx.fillRect(0, 24, 512, 20);
    ctx.fillRect(0, 468, 512, 20);
    ctx.save();
    ctx.translate(256, 256);
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(0, 12, 114, Math.PI * 0.12, Math.PI * 0.88);
    ctx.stroke();

    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.moveTo(0, -144);
    ctx.quadraticCurveTo(54, -46, 36, 42);
    ctx.lineTo(86, -42);
    ctx.quadraticCurveTo(92, 68, 0, 118);
    ctx.quadraticCurveTo(-92, 68, -86, -42);
    ctx.lineTo(-36, 42);
    ctx.quadraticCurveTo(-54, -46, 0, -144);
    ctx.fill();
    ctx.restore();
  } else if (shipId === 'legendary_goliath') {
    // AC Pirates The Goliath: Deep Crimson Shield & Golden Crossed Hammers
    ctx.fillStyle = 'rgba(127, 29, 29, 0.62)';
    ctx.fillRect(0, 24, 512, 22);
    ctx.fillRect(0, 466, 512, 22);
    ctx.save();
    ctx.translate(256, 256);
    ctx.fillStyle = '#7f1d1d';
    ctx.strokeStyle = '#d4a030';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(-78, -88);
    ctx.lineTo(78, -88);
    ctx.lineTo(72, 26);
    ctx.quadraticCurveTo(0, 118, 0, 118);
    ctx.quadraticCurveTo(0, 118, -72, 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#eab308';
    ctx.fillRect(-14, -56, 28, 128);
    ctx.fillRect(-48, -28, 96, 26);
    ctx.restore();
  } else if (shipId === 'legendary_impoluto') {
    // Scorched blackened lower hem + jagged Spanish Imperial war stripes
    const scorchGrad = ctx.createLinearGradient(0, 320, 0, 512);
    scorchGrad.addColorStop(0, 'rgba(15, 10, 10, 0)');
    scorchGrad.addColorStop(1, 'rgba(12, 8, 8, 0.72)');
    ctx.fillStyle = scorchGrad;
    ctx.fillRect(0, 320, 512, 192);

    ctx.fillStyle = 'rgba(20, 12, 12, 0.78)';
    ctx.fillRect(0, 24, 512, 22);
    ctx.fillRect(0, 466, 512, 22);
    ctx.fillStyle = 'rgba(218, 165, 52, 0.65)';
    ctx.fillRect(0, 46, 512, 6);
    ctx.fillRect(0, 460, 512, 6);

    ctx.save();
    ctx.translate(256, 256);

    // Swept obsidian-black war wings behind lance
    ctx.fillStyle = '#181111';
    [-1, 1].forEach((side) => {
      ctx.save();
      ctx.scale(side, 1);
      ctx.beginPath();
      ctx.moveTo(16, -24);
      ctx.quadraticCurveTo(132, -88, 196, -18);
      ctx.lineTo(148, 22);
      ctx.lineTo(176, 62);
      ctx.quadraticCurveTo(88, 36, 18, 42);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });

    // Golden Horned Ramming Lance / Trident Crest
    ctx.fillStyle = embHex;
    ctx.beginPath();
    ctx.moveTo(0, -158);
    ctx.lineTo(32, -48);
    ctx.lineTo(96, -86);
    ctx.lineTo(48, 18);
    ctx.lineTo(84, 92);
    ctx.lineTo(18, 56);
    ctx.lineTo(0, 152);
    ctx.lineTo(-18, 56);
    ctx.lineTo(-84, 92);
    ctx.lineTo(-48, 18);
    ctx.lineTo(-96, -86);
    ctx.lineTo(-32, -48);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#240c0c';
    ctx.beginPath();
    ctx.moveTo(0, -82);
    ctx.lineTo(18, 0);
    ctx.lineTo(0, 62);
    ctx.lineTo(-18, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (shipId === 'legendary_dama_negra') {
    // Weathered storm-ash linen sails with subtle sea-grime & crimson Spanish Order cross (matching La Dama Negra)
    const grimeGrad = ctx.createLinearGradient(0, 0, 0, 512);
    grimeGrad.addColorStop(0, 'rgba(30, 34, 32, 0.28)');
    grimeGrad.addColorStop(0.5, 'rgba(30, 34, 32, 0.04)');
    grimeGrad.addColorStop(1, 'rgba(22, 24, 24, 0.36)');
    ctx.fillStyle = grimeGrad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(130, 26, 26, 0.42)';
    ctx.lineWidth = 6;
    ctx.strokeRect(20, 20, 472, 472);

    ctx.save();
    ctx.translate(256, 242);

    // Ornate Spanish Crimson Cross with Gold Filigree center
    ctx.fillStyle = '#8d1b1b';
    ctx.beginPath();
    ctx.moveTo(0, -138);
    ctx.lineTo(38, -38);
    ctx.lineTo(138, 0);
    ctx.lineTo(38, 38);
    ctx.lineTo(0, 138);
    ctx.lineTo(-38, 38);
    ctx.lineTo(-138, 0);
    ctx.lineTo(-38, -38);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#d49a2a';
    ctx.lineWidth = 7;
    ctx.stroke();

    ctx.fillStyle = '#e5b84b';
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (shipId === 'legendary_hms_prince') {
    // Classic Royal Navy Admiral battle bands (deep navy blue + antique gold)
    ctx.fillStyle = 'rgba(22, 42, 74, 0.85)';
    ctx.fillRect(0, 26, 512, 34);
    ctx.fillRect(0, 452, 512, 34);
    ctx.fillStyle = 'rgba(196, 146, 48, 0.82)';
    ctx.fillRect(0, 62, 512, 9);
    ctx.fillRect(0, 441, 512, 9);

    ctx.save();
    ctx.translate(256, 256);

    // Crossed Royal Navy Admiral anchor/scepter shafts
    ctx.strokeStyle = '#1e355c';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-108, 108);
    ctx.lineTo(108, -108);
    ctx.moveTo(108, 108);
    ctx.lineTo(-108, -108);
    ctx.stroke();

    // Heraldic Royal Shield
    ctx.fillStyle = '#8b1e1e';
    ctx.strokeStyle = '#b98324';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(-66, -42);
    ctx.lineTo(66, -42);
    ctx.lineTo(62, 36);
    ctx.quadraticCurveTo(0, 102, 0, 102);
    ctx.quadraticCurveTo(0, 102, -62, 36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gold Lion/Fleur emblem inside shield
    ctx.fillStyle = '#e5b84b';
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(24, 8);
    ctx.lineTo(12, 56);
    ctx.lineTo(-12, 56);
    ctx.lineTo(-24, 8);
    ctx.closePath();
    ctx.fill();

    // 5-Pointed Royal Crown perched over the shield
    ctx.fillStyle = '#c48d24';
    ctx.beginPath();
    ctx.moveTo(-68, -56);
    ctx.lineTo(-82, -124);
    ctx.lineTo(-34, -84);
    ctx.lineTo(0, -142);
    ctx.lineTo(34, -84);
    ctx.lineTo(82, -124);
    ctx.lineTo(68, -56);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-70, -56, 140, 16);
    ctx.restore();
  } else if (shipId === 'legendary_royal_sovereign') {
    // Natural cream-ivory weathered Admiralty sailcloth with subtle royal crimson & gold insignia
    ctx.fillStyle = 'rgba(138, 22, 24, 0.45)';
    ctx.fillRect(0, 22, 512, 16);
    ctx.fillRect(0, 474, 512, 16);
    ctx.fillStyle = 'rgba(212, 165, 48, 0.55)';
    ctx.fillRect(0, 38, 512, 4);
    ctx.fillRect(0, 470, 512, 4);

    ctx.save();
    ctx.translate(256, 256);

    // Laurel wreath arcs in burnished gold
    ctx.strokeStyle = 'rgba(196, 143, 38, 0.85)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(0, 8, 120, Math.PI * 0.68, Math.PI * 1.28);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 8, 120, -Math.PI * 0.28, Math.PI * 0.32);
    ctx.stroke();

    // Deep Crimson Royal Coat-of-Arms Medallion
    ctx.fillStyle = '#8d191c';
    ctx.strokeStyle = '#d4a030';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 14, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sovereign Cross inside medallion
    ctx.fillStyle = '#e7bd4b';
    ctx.fillRect(-9, -24, 18, 76);
    ctx.fillRect(-38, 5, 76, 18);

    // Towering Imperial Crown crest above
    ctx.fillStyle = '#d49d28';
    ctx.beginPath();
    ctx.moveTo(-68, -48);
    ctx.lineTo(-82, -114);
    ctx.lineTo(-34, -76);
    ctx.lineTo(0, -134);
    ctx.lineTo(34, -76);
    ctx.lineTo(82, -114);
    ctx.lineTo(68, -48);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8d191c';
    ctx.fillRect(-66, -56, 132, 13);
    ctx.restore();
  } else if (shipId === 'legendary_hms_fearless') {
    // Weathered pitch-charcoal Admiralty battle sails (matching HMS Fearless silhouette)
    const sootGrad = ctx.createLinearGradient(0, 0, 0, 512);
    sootGrad.addColorStop(0, 'rgba(12, 12, 14, 0.34)');
    sootGrad.addColorStop(0.5, 'rgba(42, 44, 48, 0.12)');
    sootGrad.addColorStop(1, 'rgba(10, 10, 12, 0.42)');
    ctx.fillStyle = sootGrad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.fillStyle = 'rgba(153, 27, 27, 0.42)';
    ctx.fillRect(0, 26, 512, 14);
    ctx.fillRect(0, 472, 512, 14);

    ctx.save();
    ctx.translate(256, 256);

    // Subtle dark-crimson & gold Royal Navy battle cross
    ctx.fillStyle = '#b91c1c';
    ctx.strokeStyle = '#c48d24';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, -116);
    ctx.lineTo(28, -28);
    ctx.lineTo(116, 0);
    ctx.lineTo(28, 28);
    ctx.lineTo(0, 116);
    ctx.lineTo(-28, 28);
    ctx.lineTo(-116, 0);
    ctx.lineTo(-28, -28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1c1d21';
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (shipId === 'legendary_queen_anne') {
    // Blackbeard's iconic horned skeleton piercing a bleeding heart motif
    ctx.fillStyle = 'rgba(153, 27, 27, 0.55)';
    ctx.fillRect(0, 22, 512, 24);
    ctx.fillRect(0, 466, 512, 24);

    ctx.save();
    ctx.translate(256, 256);

    // Flaming red spear & hourglass silhouette
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(-132, 118);
    ctx.lineTo(132, -118);
    ctx.stroke();

    ctx.fillStyle = '#e5d6b8';
    ctx.beginPath();
    ctx.arc(0, -28, 56, 0, Math.PI * 2);
    ctx.fill();
    // Horns
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(-36, -64);
    ctx.quadraticCurveTo(-78, -118, -42, -148);
    ctx.moveTo(36, -64);
    ctx.quadraticCurveTo(78, -118, 42, -148);
    ctx.stroke();

    // Skull features
    ctx.fillStyle = '#241516';
    ctx.beginPath();
    ctx.arc(-20, -24, 14, 0, Math.PI * 2);
    ctx.arc(20, -24, 14, 0, Math.PI * 2);
    ctx.fill();

    // Crimson heart below
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(0, 126);
    ctx.bezierCurveTo(-68, 72, -56, 18, 0, 48);
    ctx.bezierCurveTo(56, 18, 68, 72, 0, 126);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else {
    // Storm Fortress: Deep black sail canvas with crisp white skull & crossbones + crimson war borders
    drawCanvasWeaveAndSeams(ctx, '#0d0e12', 512, 512);
    ctx.fillStyle = 'rgba(185, 28, 28, 0.78)';
    ctx.fillRect(0, 18, 512, 22);
    ctx.fillRect(0, 472, 512, 22);

    ctx.save();
    ctx.translate(256, 256);

    // Crossed weathered white bones behind the skull
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-116, -98);
    ctx.lineTo(116, 98);
    ctx.moveTo(116, -98);
    ctx.lineTo(-116, 98);
    ctx.stroke();

    // Bone joint knobs
    ctx.fillStyle = '#f8fafc';
    [
      [-118, -104],
      [-104, -114],
      [118, -104],
      [104, -114],
      [-118, 104],
      [-104, 114],
      [118, 104],
      [104, 114],
    ].forEach(([kx, ky]) => {
      ctx.beginPath();
      ctx.arc(kx, ky, 13, 0, Math.PI * 2);
      ctx.fill();
    });

    // Iconic white Storm Fortress skull
    ctx.beginPath();
    ctx.arc(0, -18, 72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-40, 24, 80, 48);

    // Dark eye sockets, nasal cavity & teeth gaps
    ctx.fillStyle = '#0d0e12';
    ctx.beginPath();
    ctx.arc(-26, -16, 18, 0, Math.PI * 2);
    ctx.arc(26, -16, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-10, 20);
    ctx.lineTo(10, 20);
    ctx.closePath();
    ctx.fill();

    ctx.fillRect(-24, 42, 9, 30);
    ctx.fillRect(-5, 42, 10, 30);
    ctx.fillRect(15, 42, 9, 30);

    // Subtle crimson eye glints for AC Rogue fortress menace
    ctx.fillStyle = 'rgba(220, 38, 38, 0.72)';
    ctx.beginPath();
    ctx.arc(-26, -16, 5, 0, Math.PI * 2);
    ctx.arc(26, -16, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Subtle distressed cloth brush scratches over painted emblem
  ctx.fillStyle = `rgba(${Math.round(baseCol.r * 255)},${Math.round(baseCol.g * 255)},${Math.round(baseCol.b * 255)},0.18)`;
  for (let i = 0; i < 28; i++) {
    ctx.fillRect((Math.random() - 0.5) * 320 + 256, (Math.random() - 0.5) * 320 + 256, 4 + Math.random() * 24, 2 + Math.random() * 5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  return tex;
}

export function createSailEmblemTexture(
  baseColorHex: number,
  emblemColorHex: number,
  symbol: 'skull' | 'crown' | 'cross' | 'sun' | 'blade' | 'kraken' | 'compass',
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
  } else if (symbol === 'kraken') {
    // Coiled deep-sea Kraken mantle + 6 sweeping tentacles + fierce eyes
    ctx.beginPath();
    ctx.moveTo(0, -138);
    ctx.bezierCurveTo(68, -110, 74, -22, 34, 24);
    ctx.lineTo(-34, 24);
    ctx.bezierCurveTo(-74, -22, -68, -110, 0, -138);
    ctx.closePath();
    ctx.fill();

    // Lateral fin crests
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.moveTo(side * 22, -108);
      ctx.quadraticCurveTo(side * 78, -96, side * 52, -52);
      ctx.quadraticCurveTo(side * 42, -74, side * 26, -72);
      ctx.closePath();
      ctx.fill();
    });

    // Sweeping coiled tentacles
    const drawTentacle = (
      sx: number,
      c1x: number,
      c1y: number,
      c2x: number,
      c2y: number,
      ex: number,
      ey: number,
      width: number
    ) => {
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(sx, 14);
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey);
      ctx.stroke();
    };
    [-1, 1].forEach((s) => {
      drawTentacle(s * 14, s * 22, 78, s * 64, 134, s * 28, 152, 16);
      drawTentacle(s * 26, s * 68, 48, s * 138, 118, s * 96, 148, 14);
      drawTentacle(s * 34, s * 96, 8, s * 168, 42, s * 134, 86, 12);
      drawTentacle(s * 30, s * 86, -26, s * 162, -48, s * 132, -98, 10);
    });

    // Fierce eyes & mantle highlights
    ctx.fillStyle = `#${baseColor.getHexString()}`;
    ctx.beginPath();
    ctx.ellipse(-22, -16, 15, 9, 0.35, 0, Math.PI * 2);
    ctx.ellipse(22, -16, 15, 9, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -82, 10, 0, Math.PI * 2);
    ctx.fill();
  } else if (symbol === 'compass') {
    // Ornate 8-point nautical golden compass rose
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(0, 0, 96, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 116, 0, Math.PI * 2);
    ctx.stroke();

    // Diagonal minor points
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate(Math.PI / 4 + (i * Math.PI) / 2);
      ctx.beginPath();
      ctx.moveTo(0, -108);
      ctx.lineTo(18, -18);
      ctx.lineTo(0, 0);
      ctx.lineTo(-18, -18);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Cardinal major spear points (N/S/E/W)
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      ctx.beginPath();
      ctx.moveTo(0, -148);
      ctx.lineTo(24, -22);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, -148);
      ctx.lineTo(-24, -22);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    // Center astrolabe hub
    ctx.fillStyle = `#${baseColor.getHexString()}`;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `#${emblemColor.getHexString()}`;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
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
    ctx.fillStyle = `#${baseColor.getHexString()}`;
    ctx.beginPath();
    ctx.arc(-52, 42, 9, 0, Math.PI * 2);
    ctx.arc(0, 38, 12, 0, Math.PI * 2);
    ctx.arc(52, 42, 9, 0, Math.PI * 2);
    ctx.fill();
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
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  return tex;
}
