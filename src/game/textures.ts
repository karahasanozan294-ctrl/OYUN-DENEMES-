import * as THREE from 'three';

export interface ProceduralTextureSet {
  woodDeckMap: THREE.CanvasTexture;
  woodDeckBump: THREE.CanvasTexture;
  woodDeckNormal: THREE.CanvasTexture;
  hullPlankMap: THREE.CanvasTexture;
  hullPlankBump: THREE.CanvasTexture;
  hullPlankNormal: THREE.CanvasTexture;
  hullRoughnessMap: THREE.CanvasTexture;
  plainSailMap: THREE.CanvasTexture;
  sailWeaveBump: THREE.CanvasTexture;
  sternWindowMap: THREE.CanvasTexture;
  terrainDetailMap: THREE.CanvasTexture;
  terrainBumpMap: THREE.CanvasTexture;
  foamSprite: THREE.CanvasTexture;
  smokeSprite: THREE.CanvasTexture;
  wakeSprite: THREE.CanvasTexture;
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

  // 1. Weathered Teak Wood Deck Map + Bump + Normal (1024x1024 ultra-crisp planking)
  const deckRes = 1024;
  const [deckC, deckCtx] = makeCanvas(deckRes, deckRes);
  const [deckBumpC, deckBumpCtx] = makeCanvas(deckRes, deckRes);
  deckCtx.fillStyle = '#68472c';
  deckCtx.fillRect(0, 0, deckRes, deckRes);
  deckBumpCtx.fillStyle = '#909090';
  deckBumpCtx.fillRect(0, 0, deckRes, deckRes);

  const plankCount = 20;
  const plankW = deckRes / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const x = i * plankW;
    const toneShift = ((i * 37) % 34) - 17;
    deckCtx.fillStyle = `rgb(${112 + toneShift}, ${79 + Math.floor(toneShift * 0.72)}, ${50 + Math.floor(toneShift * 0.48)})`;
    deckCtx.fillRect(x + 2, 0, plankW - 4, deckRes);

    // Rich directional wood grain fibers + subtle darker streaks
    for (let g = 0; g < 36; g++) {
      const gx = x + 3 + Math.random() * (plankW - 6);
      deckCtx.strokeStyle = `rgba(30, 17, 8, ${0.12 + Math.random() * 0.18})`;
      deckCtx.lineWidth = 0.9 + Math.random() * 1.1;
      deckCtx.beginPath();
      deckCtx.moveTo(gx, 0);
      deckCtx.bezierCurveTo(gx + 4, deckRes * 0.33, gx - 4, deckRes * 0.66, gx, deckRes);
      deckCtx.stroke();

      deckBumpCtx.strokeStyle = 'rgba(218,218,218,0.22)';
      deckBumpCtx.beginPath();
      deckBumpCtx.moveTo(gx, 0);
      deckBumpCtx.lineTo(gx, deckRes);
      deckBumpCtx.stroke();
    }

    // Occasional organic teak wood knots
    if (i % 3 === 0) {
      const kx = x + plankW * (0.3 + Math.random() * 0.4);
      const ky = Math.random() * deckRes;
      deckCtx.fillStyle = 'rgba(42, 24, 10, 0.38)';
      deckCtx.beginPath();
      deckCtx.ellipse(kx, ky, 4.5, 9, 0.1, 0, Math.PI * 2);
      deckCtx.fill();
    }

    // Deep oakum pitch caulking seams
    deckCtx.fillStyle = '#120b05';
    deckCtx.fillRect(x, 0, 3.2, deckRes);
    deckBumpCtx.fillStyle = '#101010';
    deckBumpCtx.fillRect(x, 0, 3.4, deckRes);

    // Staggered plank butt joints + recessed wooden treenail pegs
    for (let jy = ((i * 197) % 260) + 60; jy < deckRes; jy += 340) {
      deckCtx.fillStyle = '#120b05';
      deckCtx.fillRect(x, jy, plankW, 3.0);
      deckBumpCtx.fillRect(x, jy, plankW, 3.2);

      deckCtx.fillStyle = 'rgba(20,12,6,0.72)';
      for (const nx of [x + 8, x + plankW - 12]) {
        deckCtx.fillRect(nx, jy + 8, 3.5, 3.5);
        deckCtx.fillRect(nx, jy - 11, 3.5, 3.5);
      }
    }
  }

  // Subtle wet rainwater/sea-spray darkening pools across deck
  for (let p = 0; p < 12; p++) {
    const px = Math.random() * deckRes;
    const py = Math.random() * deckRes;
    const rad = 60 + Math.random() * 140;
    const rg = deckCtx.createRadialGradient(px, py, 8, px, py, rad);
    rg.addColorStop(0, 'rgba(18, 12, 8, 0.12)');
    rg.addColorStop(1, 'rgba(18, 12, 8, 0)');
    deckCtx.fillStyle = rg;
    deckCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }

  const woodDeckMap = new THREE.CanvasTexture(deckC);
  woodDeckMap.colorSpace = THREE.SRGBColorSpace;
  woodDeckMap.wrapS = woodDeckMap.wrapT = THREE.RepeatWrapping;
  woodDeckMap.repeat.set(2, 4);
  woodDeckMap.anisotropy = aniso;

  const woodDeckBump = new THREE.CanvasTexture(deckBumpC);
  woodDeckBump.wrapS = woodDeckBump.wrapT = THREE.RepeatWrapping;
  woodDeckBump.repeat.set(2, 4);
  woodDeckBump.anisotropy = aniso;

  const woodDeckNormal = heightCanvasToNormalTexture(deckBumpC, 3.1, 2, 4, aniso);

  // 2. Hull Plank Albedo Detail + Bump + Normal + Wet-Waterline Roughness (1024x1024)
  const hullRes = 1024;
  const [hullColC, hullColCtx] = makeCanvas(hullRes, hullRes);
  const [hullC, hullCtx] = makeCanvas(hullRes, hullRes);
  const [hullRoughC, hullRoughCtx] = makeCanvas(hullRes, hullRes);
  hullColCtx.fillStyle = '#d4d0c8';
  hullColCtx.fillRect(0, 0, hullRes, hullRes);
  hullCtx.fillStyle = '#888888';
  hullCtx.fillRect(0, 0, hullRes, hullRes);
  hullRoughCtx.fillStyle = '#b4b4b4';
  hullRoughCtx.fillRect(0, 0, hullRes, hullRes);

  const strakes = 22;
  const strakeH = hullRes / strakes;
  for (let i = 0; i < strakes; i++) {
    const y = i * strakeH;
    const wetFrac = Math.min(1, i / (strakes * 0.48)); // Bottom strakes soaked wet by seawater
    const g = 182 + ((i * 29) % 44);
    hullColCtx.fillStyle = `rgb(${g},${g - 6},${g - 14})`;
    hullColCtx.fillRect(0, y + 3, hullRes, strakeH - 3.5);
    hullColCtx.fillStyle = '#241c16';
    hullColCtx.fillRect(0, y, hullRes, 3.6);

    const bg = 132 + ((i * 29) % 34);
    hullCtx.fillStyle = `rgb(${bg},${bg},${bg})`;
    hullCtx.fillRect(0, y + 3, hullRes, strakeH - 4.5);
    hullCtx.fillStyle = '#121212';
    hullCtx.fillRect(0, y, hullRes, 4.0);

    // Lower hull is wetter (lower roughness => glistening sun reflections)
    const rg = Math.round(92 + wetFrac * 86 + ((i * 23) % 36));
    hullRoughCtx.fillStyle = `rgb(${rg},${rg},${rg})`;
    hullRoughCtx.fillRect(0, y + 3, hullRes, strakeH - 4);
    hullRoughCtx.fillStyle = '#efefef';
    hullRoughCtx.fillRect(0, y, hullRes, 3.8);

    // Fine oak grain lines along each plank strake
    for (let k = 0; k < 22; k++) {
      const ly = y + 5 + Math.random() * (strakeH - 9);
      hullColCtx.fillStyle = k % 3 === 0 ? 'rgba(255,245,225,0.06)' : 'rgba(0,0,0,0.09)';
      hullColCtx.fillRect(0, ly, hullRes, 1.5);
      hullCtx.fillStyle = 'rgba(255,255,255,0.12)';
      hullCtx.fillRect(0, ly, hullRes, 1.5);
    }

    // Staggered vertical plank seams & iron nail studs with subtle rust streaks
    for (let bx = ((i * 157) % 210) + 48; bx < hullRes; bx += 220) {
      hullColCtx.fillStyle = '#241c16';
      hullColCtx.fillRect(bx, y, 3.0, strakeH);
      hullCtx.fillStyle = '#121212';
      hullCtx.fillRect(bx, y, 3.2, strakeH);

      for (const ny of [y + 9, y + strakeH - 13]) {
        hullColCtx.fillStyle = 'rgba(18,14,10,0.68)';
        hullColCtx.fillRect(bx + 8, ny, 4.5, 4.5);
        hullCtx.fillStyle = '#383838';
        hullCtx.fillRect(bx + 8, ny, 4.5, 4.5);
        // Subtle salt/rust drip
        hullColCtx.fillStyle = 'rgba(84, 52, 28, 0.14)';
        hullColCtx.fillRect(bx + 9, ny + 4, 2.5, 11);
      }
    }
  }

  // Subtle sea-salt weathering streaks vertically across the hull
  for (let s = 0; s < 42; s++) {
    const sx = Math.random() * hullRes;
    const sw = 4 + Math.random() * 14;
    const sg = hullColCtx.createLinearGradient(0, 0, 0, hullRes * 0.45);
    sg.addColorStop(0, 'rgba(220, 224, 222, 0.10)');
    sg.addColorStop(1, 'rgba(220, 224, 222, 0)');
    hullColCtx.fillStyle = sg;
    hullColCtx.fillRect(sx, 0, sw, hullRes * 0.45);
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

  const hullPlankNormal = heightCanvasToNormalTexture(hullC, 3.4, 3, 2, aniso);

  const hullRoughnessMap = new THREE.CanvasTexture(hullRoughC);
  hullRoughnessMap.wrapS = hullRoughnessMap.wrapT = THREE.RepeatWrapping;
  hullRoughnessMap.repeat.set(3, 2);
  hullRoughnessMap.anisotropy = aniso;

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

  return {
    woodDeckMap,
    woodDeckBump,
    woodDeckNormal,
    hullPlankMap,
    hullPlankBump,
    hullPlankNormal,
    hullRoughnessMap,
    plainSailMap,
    sailWeaveBump,
    sternWindowMap,
    terrainDetailMap,
    terrainBumpMap,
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
