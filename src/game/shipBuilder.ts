import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ShipSpec } from './shipsData';
import {
  ProceduralTextureSet,
  createJackdawFlagTexture,
  createJackdawSailTexture,
  createJackdawTrimSailTexture,
  createLegendarySailTexture,
  createSailEmblemTexture,
} from './textures';

export interface ClothWindUniforms {
  uTime: { value: number };
  uWindStrength: { value: number };
  uShipSpeedRatio: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uSunIntensity: { value: number };
}

export interface BuiltShipModel {
  root: THREE.Group;
  sails: { mesh: THREE.Mesh; furledMesh?: THREE.Mesh; baseScaleY: number; baseZ: number }[];
  flagMesh: THREE.Mesh;
  sternFlagMesh?: THREE.Mesh;
  clothUniforms: ClothWindUniforms;
  lanternMats: THREE.MeshStandardMaterial[];
  lanternLight: THREE.PointLight | null;
  portMuzzles: THREE.Vector3[];
  starboardMuzzles: THREE.Vector3[];
  bowMuzzles: THREE.Vector3[];
  sternMuzzles: THREE.Vector3[];
  swivelMuzzles: THREE.Vector3[];
  mortarMuzzle: THREE.Vector3;
  mortarMuzzles: THREE.Vector3[];
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  };
}

interface HullSection {
  z: number;
  halfW: number;
  keelY: number;
  gunwaleY: number;
  deckY: number;
  sheer: number;
}

/**
 * Parametric hull cross-section at normalized length t in [0..1]
 * (0 = bow tip, 1 = stern transom; forward = -Z, stern = +Z).
 * Captures the broad-shouldered, deep-bellied, tumblehome silhouette of AC4 Black Flag warships.
 */
function sampleHullSection(
  t: number,
  L: number,
  W: number,
  H: number,
  poopStartT = 0.68,
  poopRise = 0
): HullSection {
  const z = (t - 0.5) * L;

  let beamFactor: number;
  if (t < 0.27) {
    // Full apple-cheeked 18th-century warship bow shoulder
    beamFactor = Math.pow(Math.max(0, Math.sin((t / 0.27) * (Math.PI / 2))), 0.68);
  } else if (t < 0.72) {
    beamFactor = 1.0 - Math.pow((t - 0.48) * 0.85, 2) * 0.12;
  } else {
    const st = (t - 0.72) / 0.28;
    beamFactor = 0.94 - st * 0.22;
  }

  const baseSheer =
    (t < 0.25 ? Math.pow(Math.max(0, (0.25 - t) / 0.25), 1.32) * (H * 0.28) : 0) +
    (t > 0.58 ? Math.pow(Math.max(0, (t - 0.58) / 0.42), 1.28) * (H * 0.44) : 0);

  const poopRamp =
    poopRise > 0 && t >= poopStartT
      ? THREE.MathUtils.smoothstep(t, poopStartT, poopStartT + 0.085) * poopRise
      : 0;

  const halfW = Math.max(0.05, W * 0.5 * beamFactor);
  const gunwaleY = H * 0.56 + baseSheer + poopRamp;
  const deckY = H * 0.34 + baseSheer * 0.72;
  const keelY =
    -H * 0.52 + (t < 0.16 ? Math.pow(Math.max(0, (0.16 - t) / 0.16), 1.45) * (H * 0.44) : 0);

  return { z, halfW, keelY, gunwaleY, deckY, sheer: baseSheer + poopRamp };
}

function mergeSafe(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (geos.length === 0) return new THREE.BufferGeometry();
  const normalized = geos.map((g) => {
    const nonIdx = g.index ? g.toNonIndexed() : g.clone();
    if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
    if (!nonIdx.attributes.uv) {
      const count = nonIdx.attributes.position.count;
      nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    for (const key of Object.keys(nonIdx.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        nonIdx.deleteAttribute(key);
      }
    }
    g.dispose();
    return nonIdx;
  });
  const merged = BufferGeometryUtils.mergeGeometries(normalized, false);
  normalized.forEach((n) => n.dispose());
  return merged || new THREE.BufferGeometry();
}

function pushTransformed(
  target: THREE.BufferGeometry[],
  proto: THREE.BufferGeometry,
  pos: [number, number, number],
  rot: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1]
): void {
  const g = proto.clone();
  if (scale[0] !== 1 || scale[1] !== 1 || scale[2] !== 1) g.scale(scale[0], scale[1], scale[2]);
  if (rot[0] !== 0) g.rotateX(rot[0]);
  if (rot[1] !== 0) g.rotateY(rot[1]);
  if (rot[2] !== 0) g.rotateZ(rot[2]);
  g.translate(pos[0], pos[1], pos[2]);
  target.push(g);
}

const _ropeUp = new THREE.Vector3(0, 1, 0);
const _ropeDir = new THREE.Vector3();
const _ropeMid = new THREE.Vector3();
const _ropeQuat = new THREE.Quaternion();

function add3DRope(
  target: THREE.BufferGeometry[],
  p1: [number, number, number],
  p2: [number, number, number],
  radius = 0.042
): void {
  _ropeDir.set(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]);
  const len = _ropeDir.length();
  if (len < 0.02) return;
  _ropeDir.divideScalar(len);
  _ropeQuat.setFromUnitVectors(_ropeUp, _ropeDir);
  _ropeMid.set((p1[0] + p2[0]) * 0.5, (p1[1] + p2[1]) * 0.5, (p1[2] + p2[2]) * 0.5);

  const g = new THREE.CylinderGeometry(radius, radius, len, 4, 1);
  g.applyQuaternion(_ropeQuat);
  g.translate(_ropeMid.x, _ropeMid.y, _ropeMid.z);
  target.push(g);
}

/**
 * Watertight lofted hull with authentic AC4 tumblehome, oxidized copper bottom,
 * dark tarred wales, and raked stern overhang.
 */
function createLoftedHullGeometry(
  L: number,
  W: number,
  H: number,
  hullColorHex: number,
  trimColorHex: number,
  poopStartT: number,
  poopRise: number,
  sternRake = 0.22,
  hullTheme = 'default'
): THREE.BufferGeometry {
  const zSegs = 44;
  const uSegs = 20;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const hullZones: number[] = [];
  const indices: number[] = [];

  const hullBaseCol = new THREE.Color(hullColorHex);
  const trimCol = new THREE.Color(trimColorHex);
  const copperCol = new THREE.Color(0x6b4531).lerp(new THREE.Color(0x3f6152), 0.42);
  const isJackdaw = hullTheme === 'brig_jackdaw';
  const pitchCol = new THREE.Color(isJackdaw ? 0x1b1410 : 0x1d1612);
  const mahoganyCol = new THREE.Color(0x5c3622);
  const ebonyBeltCol = new THREE.Color(0x2b1e16);
  const ochreStripeCol = new THREE.Color(0xc8983f);
  const caprailCol = new THREE.Color(0x261a12);
  const upperOakCol = hullBaseCol.clone().multiplyScalar(1.22);
  const stripeCol = trimCol.clone().lerp(new THREE.Color(0xcfa14c), 0.28);

  // Legendary AC4 Black Flag / Resynced palette colors
  const bloodCrimsonCol = new THREE.Color(0x981b1b);
  const charredIronCol = new THREE.Color(0x161416);
  const goldLeafCol = new THREE.Color(0xdba534);
  const royalNavyCol = new THREE.Color(0x142138);
  const nelsonOchreCol = new THREE.Color(0xd9a848);
  const nelsonCreamCol = new THREE.Color(0xdcd4c0);
  const nelsonBlackCol = new THREE.Color(0x16181e);

  for (let iz = 0; iz <= zSegs; iz++) {
    const t = iz / zSegs;
    const sec = sampleHullSection(t, L, W, H, poopStartT, poopRise);

    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const angle = (u - 0.5) * Math.PI;
      const sinA = Math.sin(angle);
      const cosA = Math.cos(angle);
      const absS = Math.abs(sinA);

      // Authentic inward tumblehome above the waterline beam
      const tumble = absS > 0.68 ? 1.0 - (absS - 0.68) * 0.46 : 1.0;
      const x = sinA * sec.halfW * tumble;
      const heightRatio = 1.0 - Math.pow(Math.max(0, cosA), 0.84);
      const y = THREE.MathUtils.lerp(sec.keelY, sec.gunwaleY, heightRatio);

      // Graceful aft-raked stern transom overhang
      const sternWeight = THREE.MathUtils.smoothstep(t, 0.72, 1.0);
      const rakeZ = sternWeight * Math.max(0, y - sec.keelY * 0.2) * sternRake;

      positions.push(x, y, sec.z + rakeZ);
      uvs.push(t * 3.6, u * 1.6);
      hullZones.push(heightRatio);

      let c = upperOakCol;
      if (hullTheme === 'brig_jackdaw') {
        if (heightRatio < 0.28) {
          c = copperCol;
        } else if (heightRatio < 0.34 && t > 0.05 && t < 0.96) {
          c = goldLeafCol;
        } else if (heightRatio < 0.54) {
          c = charredIronCol;
        } else if (heightRatio < 0.60 && t > 0.06 && t < 0.97) {
          c = goldLeafCol;
        } else if (heightRatio < 0.80) {
          c = nelsonBlackCol;
        } else if (heightRatio < 0.87 && t > 0.06 && t < 0.98) {
          c = goldLeafCol;
        } else {
          c = caprailCol;
        }
      } else if (hullTheme === 'legendary_impoluto') {
        if (heightRatio < 0.32) {
          c = copperCol;
        } else if (heightRatio < 0.48) {
          c = charredIronCol;
        } else if (heightRatio < 0.56 && t > 0.06 && t < 0.95) {
          c = bloodCrimsonCol;
        } else if (heightRatio < 0.78) {
          c = charredIronCol;
        } else if (heightRatio < 0.88 && t > 0.06 && t < 0.97) {
          c = bloodCrimsonCol;
        } else {
          c = goldLeafCol;
        }
      } else if (hullTheme === 'legendary_dama_negra') {
        if (heightRatio < 0.32) {
          c = copperCol;
        } else if (heightRatio < 0.54) {
          c = nelsonBlackCol;
        } else if (heightRatio < 0.59 && t > 0.07 && t < 0.97) {
          c = goldLeafCol;
        } else if (heightRatio < 0.81) {
          c = ebonyBeltCol;
        } else if (heightRatio < 0.87 && t > 0.07 && t < 0.98) {
          c = goldLeafCol;
        } else {
          c = nelsonBlackCol;
        }
      } else if (
        hullTheme === 'legendary_hms_prince' ||
        hullTheme === 'legendary_royal_sovereign' ||
        hullTheme === 'legendary_hms_fearless'
      ) {
        // Authentic 3-deck 1st-Rate Royal Man-o'-War checkerboard gun-deck bands
        const checkerOdd = Math.floor(t * 28) % 2 === 0;
        const bandCol = hullTheme === 'legendary_hms_prince' ? nelsonOchreCol : nelsonCreamCol;
        const trimBandCol = hullTheme === 'legendary_hms_fearless' ? ochreStripeCol : goldLeafCol;
        const hullDark = hullTheme === 'legendary_royal_sovereign' ? royalNavyCol : nelsonBlackCol;
        if (heightRatio < 0.32) {
          c = copperCol;
        } else if (heightRatio < 0.45) {
          c = hullDark;
        } else if (heightRatio < 0.55 && t > 0.12 && t < 0.90) {
          c = checkerOdd ? bandCol : hullDark;
        } else if (heightRatio < 0.61) {
          c = hullDark;
        } else if (heightRatio < 0.71 && t > 0.12 && t < 0.90) {
          c = checkerOdd ? bandCol : hullDark;
        } else if (heightRatio < 0.77) {
          c = hullDark;
        } else if (heightRatio < 0.87 && t > 0.12 && t < 0.90) {
          c = checkerOdd ? bandCol : hullDark;
        } else if (heightRatio < 0.93 && t > 0.06 && t < 0.98) {
          c = trimBandCol;
        } else {
          c = hullTheme === 'legendary_royal_sovereign' ? bloodCrimsonCol : hullDark;
        }
      } else if (hullTheme === 'legendary_queen_anne' || hullTheme === 'legendary_storm_fortress') {
        if (heightRatio < 0.32) {
          c = copperCol;
        } else if (heightRatio < 0.50) {
          c = charredIronCol;
        } else if (heightRatio < 0.58 && t > 0.08 && t < 0.96) {
          c = bloodCrimsonCol;
        } else if (heightRatio < 0.82) {
          c = ebonyBeltCol;
        } else if (heightRatio < 0.89 && t > 0.08 && t < 0.97) {
          c = trimCol;
        } else {
          c = charredIronCol;
        }
      } else {
        if (heightRatio < 0.34) {
          c = copperCol;
        } else if (heightRatio < 0.45) {
          c = pitchCol;
        } else if (heightRatio > 0.66 && heightRatio < 0.80 && t > 0.10 && t < 0.92) {
          c = stripeCol;
        }
      }
      colors.push(c.r, c.g, c.b);
    }
  }

  const rowStride = uSegs + 1;
  for (let iz = 0; iz < zSegs; iz++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iz * rowStride + iu;
      const b = a + 1;
      const c = (iz + 1) * rowStride + iu;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  // Seal raked stern transom wall cleanly
  const sternRowStart = zSegs * rowStride;
  const sternSec = sampleHullSection(1, L, W, H, poopStartT, poopRise);
  const sternCenterY = (sternSec.gunwaleY + sternSec.keelY) * 0.54;
  const sternCenterZ = sternSec.z + Math.max(0, sternCenterY - sternSec.keelY * 0.2) * sternRake;
  const sternCenterIdx = positions.length / 3;
  positions.push(0, sternCenterY, sternCenterZ);
  uvs.push(1.0, 0.5);
  hullZones.push(0.55);
  colors.push(upperOakCol.r, upperOakCol.g, upperOakCol.b);

  for (let iu = 0; iu < uSegs; iu++) {
    indices.push(sternRowStart + iu, sternCenterIdx, sternRowStart + iu + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('aHullZone', new THREE.Float32BufferAttribute(hullZones, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createConformingDeckGeometry(
  L: number,
  W: number,
  H: number,
  tStart: number,
  tEnd: number,
  yOffsetFn: (t: number, sec: HullSection) => number,
  poopStartT: number,
  poopRise: number,
  widthInset = 0.89,
  sternRake = 0.22
): THREE.BufferGeometry {
  const zSegs = 18;
  const xSegs = 8;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= zSegs; iz++) {
    const t = THREE.MathUtils.lerp(tStart, tEnd, iz / zSegs);
    const sec = sampleHullSection(t, L, W, H, poopStartT, poopRise);
    const baseY = yOffsetFn(t, sec);
    const halfBeam = sec.halfW * widthInset;
    const sternWeight = THREE.MathUtils.smoothstep(t, 0.72, 1.0);
    const rakeZ = sternWeight * Math.max(0, baseY - sec.keelY * 0.2) * sternRake;

    for (let ix = 0; ix <= xSegs; ix++) {
      const u = ix / xSegs;
      const nx = u * 2 - 1;
      const x = nx * halfBeam;
      const camber = (1 - nx * nx) * 0.14;
      positions.push(x, baseY + camber, sec.z + rakeZ);
      uvs.push(u * 1.4, t * 3.8);
    }
  }

  const stride = xSegs + 1;
  for (let iz = 0; iz < zSegs; iz++) {
    for (let ix = 0; ix < xSegs; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = (iz + 1) * stride + ix;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Swept AC4 beakhead cutwater knee curving forward under the bowsprit.
 */
function createCutwaterGeometry(L: number, H: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-L * 0.42, -H * 0.48);
  shape.lineTo(-L * 0.50, -H * 0.14);
  shape.quadraticCurveTo(-L * 0.59, H * 0.34, -L * 0.61, H * 0.96);
  shape.lineTo(-L * 0.53, H * 0.98);
  shape.quadraticCurveTo(-L * 0.50, H * 0.48, -L * 0.45, H * 0.06);
  shape.lineTo(-L * 0.38, -H * 0.48);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.30,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.translate(0, 0, -0.15);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

/**
 * Sculpted prow figurehead (swept Jackdaw bird/wing bust, lion, or horned crest)
 */
function createFigureheadGeometry(
  style: 'jackdaw' | 'lion' | 'blade' | 'skull' | 'dama_negra' | 'serpent'
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  if (style === 'jackdaw') {
    // Sleek forward-swooping bird/wing prow iconic to Edward Kenway's Jackdaw
    shape.moveTo(-0.22, -0.35);
    shape.quadraticCurveTo(0.18, -0.12, 0.42, 0.32);
    shape.lineTo(0.76, 0.56); // Swept beak pointing forward
    shape.quadraticCurveTo(0.42, 0.72, 0.16, 0.86);
    shape.quadraticCurveTo(-0.08, 0.74, -0.28, 0.92); // Swept feathered wings back
    shape.quadraticCurveTo(-0.34, 0.44, -0.18, 0.12);
    shape.quadraticCurveTo(-0.32, -0.12, -0.22, -0.35);
  } else if (style === 'serpent') {
    // Aggressive horned war-serpent / trident bust for El Impoluto
    shape.moveTo(-0.24, -0.42);
    shape.quadraticCurveTo(0.24, -0.16, 0.56, 0.30);
    shape.lineTo(0.92, 0.48); // Sharp dragon snout
    shape.lineTo(0.58, 0.64);
    shape.lineTo(0.78, 0.98); // Swept demonic crest horn
    shape.quadraticCurveTo(0.26, 0.82, -0.06, 0.96);
    shape.quadraticCurveTo(-0.34, 0.52, -0.24, -0.42);
  } else if (style === 'dama_negra') {
    // Veiled Mourning Queen / Angelic prow figurehead for La Dama Negra
    shape.moveTo(-0.18, -0.40);
    shape.quadraticCurveTo(0.14, -0.12, 0.34, 0.34);
    shape.quadraticCurveTo(0.44, 0.66, 0.24, 0.98); // Hooded head leaning forward
    shape.quadraticCurveTo(0.02, 1.06, -0.14, 0.84);
    shape.quadraticCurveTo(-0.34, 0.54, -0.42, 0.14); // Flowing robe sweep
    shape.quadraticCurveTo(-0.32, -0.18, -0.18, -0.40);
  } else if (style === 'blade') {
    shape.moveTo(-0.18, -0.35);
    shape.lineTo(0.58, 0.25);
    shape.lineTo(0.72, 0.65);
    shape.lineTo(0.18, 0.58);
    shape.lineTo(-0.24, 0.88);
    shape.lineTo(-0.18, -0.35);
  } else {
    shape.moveTo(0, -0.36);
    shape.quadraticCurveTo(0.32, -0.06, 0.46, 0.34);
    shape.quadraticCurveTo(0.58, 0.62, 0.30, 0.84);
    shape.quadraticCurveTo(0.06, 0.96, -0.12, 0.76);
    shape.quadraticCurveTo(-0.26, 0.48, -0.18, 0.14);
    shape.quadraticCurveTo(-0.26, -0.10, -0.22, -0.30);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.05,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, 0, -0.14);
  geo.rotateY(Math.PI / 2); // Forward profile points toward -Z
  return geo;
}

/**
 * Heavy bolted iron blade ram integrated flush into the cutwater stem (Jackdaw / El Impoluto / HMS Fearless / QAR)
 */
function createIronRamGeometry(L: number, W: number, H: number, isHeavyRam = false): THREE.BufferGeometry {
  const reach = isHeavyRam ? 0.79 : 0.70;
  const shape = new THREE.Shape();
  shape.moveTo(-L * 0.46, -H * (isHeavyRam ? 0.24 : 0.16));
  shape.lineTo(-L * (reach - 0.05), H * 0.04);
  shape.lineTo(-L * reach, H * (isHeavyRam ? 0.30 : 0.26)); // Razor-sharp ram blade tip
  if (isHeavyRam) {
    shape.lineTo(-L * (reach - 0.08), H * 0.34);
    shape.lineTo(-L * (reach - 0.04), H * 0.44);
  }
  shape.lineTo(-L * 0.58, H * 0.38);
  shape.lineTo(-L * 0.48, H * 0.26);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: W * (isHeavyRam ? 0.15 : 0.12),
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -W * (isHeavyRam ? 0.075 : 0.06));
  geo.rotateY(-Math.PI / 2);
  return geo;
}

function createCannonBarrelGeometry(length: number, muzzleRadius: number): THREE.BufferGeometry {
  const r = muzzleRadius;
  const pts = [
    new THREE.Vector2(0.001, -length * 0.54),
    new THREE.Vector2(r * 0.52, -length * 0.52),
    new THREE.Vector2(r * 0.35, -length * 0.47),
    new THREE.Vector2(r * 1.48, -length * 0.44),
    new THREE.Vector2(r * 1.56, -length * 0.38),
    new THREE.Vector2(r * 1.38, -length * 0.15),
    new THREE.Vector2(r * 1.28, 0.05),
    new THREE.Vector2(r * 1.12, length * 0.25),
    new THREE.Vector2(r * 0.98, length * 0.41),
    new THREE.Vector2(r * 1.34, length * 0.48),
    new THREE.Vector2(r * 1.28, length * 0.51),
    new THREE.Vector2(r * 0.65, length * 0.51),
    new THREE.Vector2(0.001, length * 0.46),
  ];
  return new THREE.LatheGeometry(pts, 12);
}

function createMortarBarrelGeometry(scale: number): THREE.BufferGeometry {
  const s = scale;
  const pts = [
    new THREE.Vector2(0.001, -0.45 * s),
    new THREE.Vector2(0.46 * s, -0.44 * s),
    new THREE.Vector2(0.48 * s, -0.1 * s),
    new THREE.Vector2(0.42 * s, 0.28 * s),
    new THREE.Vector2(0.47 * s, 0.44 * s),
    new THREE.Vector2(0.45 * s, 0.50 * s),
    new THREE.Vector2(0.28 * s, 0.50 * s),
    new THREE.Vector2(0.001, 0.32 * s),
  ];
  return new THREE.LatheGeometry(pts, 14);
}

function createTaperedYardGeometry(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.001, -0.5),
    new THREE.Vector2(0.06, -0.49),
    new THREE.Vector2(0.115, -0.18),
    new THREE.Vector2(0.125, 0.0),
    new THREE.Vector2(0.115, 0.18),
    new THREE.Vector2(0.06, 0.49),
    new THREE.Vector2(0.001, 0.5),
  ];
  const geo = new THREE.LatheGeometry(pts, 8);
  geo.rotateZ(Math.PI / 2);
  return geo;
}

/**
 * Tightly lashed furled sail bundle wrapped neatly around a yardarm when anchored.
 */
function createFurledSailGeometry(width: number, radius = 0.24): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(radius * 0.65, radius * 0.65, width * 0.94, 8, 8);
  geo.rotateZ(Math.PI / 2);
  const pos = geo.attributes.position;
  const clothPins = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const nx = x / (width * 0.47);
    // Slight thicker bundle toward center, pinched at yardarm ends and rope gaskets
    const pinch = 1.0 - Math.pow(Math.abs(nx), 2.2) * 0.52 - Math.abs(Math.sin(nx * Math.PI * 3.0)) * 0.14;
    pos.setY(i, pos.getY(i) * pinch - 0.12);
    pos.setZ(i, pos.getZ(i) * pinch);
    clothPins[i] = 0.0;
  }
  geo.setAttribute('aClothPin', new THREE.Float32BufferAttribute(clothPins, 1));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Billowing square sail pivoted at TOP Y=0 (yardarm), hanging down to -height.
 * Supports authentic crescent-cut brailed pirate sails (crescentArch > 0 for Jackdaw)
 * as well as curved trapezoidal warship sails with lifted foot roach.
 */
function createBillowingSailGeometry(
  width: number,
  height: number,
  crescentArch = 0
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 22, 16);
  geo.translate(0, -height * 0.5, 0);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const clothPins = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / (width * 0.5);
    const ny = THREE.MathUtils.clamp(-y / height, 0, 1);

    // Concave leech side-cut for taut sailing silhouette
    const leechPinch = crescentArch > 0
      ? THREE.MathUtils.lerp(0.98, 0.80, Math.pow(ny, 0.9)) - Math.sin(ny * Math.PI) * 0.08
      : THREE.MathUtils.lerp(0.92, 1.07, ny) - Math.sin(ny * Math.PI) * 0.04;
    pos.setX(i, x * leechPinch);

    if (crescentArch > 0) {
      // Sweeping crescent brail curve lifting center upward like winged Jackdaw sails!
      const centerArch = (1 - Math.pow(Math.abs(nx), 1.45)) * crescentArch;
      const liftedNy = ny * (1.0 - centerArch);
      pos.setY(i, -liftedNy * height);
      // Warp UV v-coordinate smoothly so the golden crescent border hugs the curved bottom edge!
      uv.setY(i, 1.0 - ny);
    } else {
      const roachLift = (1 - nx * nx) * Math.pow(ny, 2.0) * (height * 0.17);
      pos.setY(i, y + roachLift);
    }

    const belly = (1 - nx * nx * 0.62) * Math.sin(ny * Math.PI * 0.92);
    const clothFold = Math.sin(nx * Math.PI * 4.0) * Math.sin(ny * Math.PI) * 0.055;
    pos.setZ(i, -(belly * (width * (crescentArch > 0 ? 0.28 : 0.23)) + clothFold));
    // Pinned strictly at top yardarm (ny=0 -> 0.0), billowing freely in belly & bottom clews
    clothPins[i] = THREE.MathUtils.clamp(ny * (0.76 + 0.24 * (1 - nx * nx * 0.5)), 0, 1);
  }
  geo.setAttribute('aClothPin', new THREE.Float32BufferAttribute(clothPins, 1));
  geo.computeVertexNormals();
  return geo;
}

/**
 * EXACT 3D triangular jib/staysail interpolated directly between three real rig anchor points:
 * pTack (front bowsprit/spar tip), pPeak (top masthead attachment), pClew (lower aft corner).
 * Eliminates floating jibs forever!
 */
function createExactTriangularSail(
  pTack: THREE.Vector3,
  pPeak: THREE.Vector3,
  pClew: THREE.Vector3,
  bellyAmount: number
): THREE.BufferGeometry {
  const segsU = 10;
  const segsV = 10;
  const positions: number[] = [];
  const uvs: number[] = [];
  const clothPins: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segsV; iv++) {
    const v = iv / segsV; // 0 = foot edge (tack -> clew), 1 = peak
    const lead = new THREE.Vector3().lerpVectors(pTack, pPeak, v);
    const trail = new THREE.Vector3().lerpVectors(pClew, pPeak, v);
    for (let iu = 0; iu <= segsU; iu++) {
      const u = iu / segsU; // 0 = forestay luff, 1 = aft leech
      const pt = new THREE.Vector3().lerpVectors(lead, trail, u);
      const env = Math.sin(u * Math.PI) * Math.sin(v * Math.PI * 0.92);
      // Natural leeward lateral belly + subtle ripple
      pt.x += env * bellyAmount + Math.sin(u * Math.PI * 3.0) * env * 0.04;
      // Subtle curved foot roach upward
      if (v < 0.5) {
        pt.y += Math.sin(u * Math.PI) * (1 - v * 2) * 0.14;
      }
      positions.push(pt.x, pt.y, pt.z);
      uvs.push(u, v);
      // Pinned along forestay luff (u=0) and peak (v=1), free across belly & leech
      const pin = THREE.MathUtils.clamp(Math.sin(u * Math.PI * 0.58) * (1 - Math.pow(v, 2.2)), 0, 1);
      clothPins.push(pin);
    }
  }

  const stride = segsU + 1;
  for (let iv = 0; iv < segsV; iv++) {
    for (let iu = 0; iu < segsU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aClothPin', new THREE.Float32BufferAttribute(clothPins, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Exact 4-corner quadrilateral Gaff/Spanker sail anchored between boom & gaff spars.
 */
function createGaffSailGeometry(
  mastBot: THREE.Vector3,
  mastTop: THREE.Vector3,
  boomEnd: THREE.Vector3,
  gaffEnd: THREE.Vector3,
  bellyAmount: number
): THREE.BufferGeometry {
  const segsU = 10;
  const segsV = 10;
  const positions: number[] = [];
  const uvs: number[] = [];
  const clothPins: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segsV; iv++) {
    const v = iv / segsV;
    const left = new THREE.Vector3().lerpVectors(mastBot, mastTop, v);
    const right = new THREE.Vector3().lerpVectors(boomEnd, gaffEnd, v);
    for (let iu = 0; iu <= segsU; iu++) {
      const u = iu / segsU;
      const pt = new THREE.Vector3().lerpVectors(left, right, u);
      const env = Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
      pt.x += env * bellyAmount + Math.sin(v * Math.PI * 3.0) * env * 0.04;
      positions.push(pt.x, pt.y, pt.z);
      uvs.push(u, v);
      // Pinned to mast (u=0), boom (v=0), and gaff (v=1); free along belly & aft leech
      const pin = THREE.MathUtils.clamp((0.7 * Math.sin(u * Math.PI * 0.6) + 0.3 * u) * Math.sin(v * Math.PI), 0, 1);
      clothPins.push(pin);
    }
  }

  const stride = segsU + 1;
  for (let iv = 0; iv < segsV; iv++) {
    for (let iu = 0; iu < segsU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aClothPin', new THREE.Float32BufferAttribute(clothPins, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Attaches GPU cloth wave & wind-billow vertex animation + backlit canvas translucency
 * onto PBR sail and flag materials without adding extra draw calls.
 */
function applyClothWindShader(
  material: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial,
  uniforms: ClothWindUniforms,
  isFlag: boolean
): void {
  material.customProgramCacheKey = () => (isFlag ? 'pirate-cloth-flag-v1' : 'pirate-cloth-sail-v1');
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWindStrength = uniforms.uWindStrength;
    shader.uniforms.uShipSpeedRatio = uniforms.uShipSpeedRatio;
    shader.uniforms.uSunDir = uniforms.uSunDir;
    shader.uniforms.uSunIntensity = uniforms.uSunIntensity;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        attribute float aClothPin;
        uniform float uTime;
        uniform float uWindStrength;
        uniform float uShipSpeedRatio;
        uniform vec3 uSunDir;
        varying float vClothPin;
        varying vec3 vViewSunDir;
        `
      )
      .replace(
        '#include <begin_vertex>',
        isFlag
          ? /* glsl */ `
            #include <begin_vertex>
            vClothPin = aClothPin;
            vViewSunDir = normalize(mat3(viewMatrix) * uSunDir);
            float fRate = uTime * (6.2 + uWindStrength * 7.8);
            float fWave = sin(transformed.x * 2.4 - fRate) * 0.24
                        + sin(transformed.x * 4.5 - fRate * 1.42 + transformed.y * 1.8) * 0.095;
            float fSnap = cos(transformed.x * 1.8 - fRate * 0.85) * 0.075;
            float fScale = (0.38 + uWindStrength * 0.92) * aClothPin;
            transformed.z += fWave * fScale;
            transformed.y += fSnap * fScale;
          `
          : /* glsl */ `
            #include <begin_vertex>
            vClothPin = aClothPin;
            vViewSunDir = normalize(mat3(viewMatrix) * uSunDir);
            float sWind = 0.28 + uWindStrength * 0.92;
            float billow = sin(aClothPin * 2.65) * (0.24 * uWindStrength + 0.26 * uShipSpeedRatio) * aClothPin;
            float w1 = sin(transformed.x * 1.35 - uTime * (2.5 + uWindStrength * 3.6) + transformed.y * 0.65) * 0.17;
            float w2 = cos(transformed.y * 1.85 + uTime * (3.2 + uWindStrength * 4.2) + transformed.x * 0.85) * 0.11;
            float wSway = (w1 + w2) * sWind * aClothPin;
            transformed.z += -billow + wSway;
            transformed.x += sin(transformed.y * 1.55 + uTime * 2.35) * 0.055 * sWind * aClothPin;
          `
      );

    if (!isFlag) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          uniform float uSunIntensity;
          varying float vClothPin;
          varying vec3 vViewSunDir;
          `
        )
        .replace(
          '#include <emissivemap_fragment>',
          /* glsl */ `
          #include <emissivemap_fragment>
          vec3 clothViewDir = normalize(vViewPosition);
          vec3 clothSunV = normalize(vViewSunDir);
          float backLight = pow(clamp(dot(clothViewDir, -clothSunV), 0.0, 1.0), 2.4);
          float wrapGlow = 0.35 + 0.65 * abs(dot(normalize(normal), clothSunV));
          float translucency = backLight * wrapGlow * (0.3 + 0.7 * vClothPin) * uSunIntensity;
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.86, 0.62) * (translucency * 0.44);
          `
        );
    }
  };
}

export function buildCompositeShip(
  spec: ShipSpec,
  textures: ProceduralTextureSet,
  maxAnisotropy: number,
  options: { isPlayer: boolean; armorLevel?: number; isLowSpec?: boolean }
): BuiltShipModel {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const localTextures: THREE.Texture[] = [];

  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const L = spec.hullLength;
  const W = spec.hullWidth;
  const H = spec.hullHeight;
  const armorLevel = options.armorLevel ?? 1;
  const isJackdaw = spec.id === 'brig_jackdaw';
  const isImpoluto = spec.id === 'legendary_impoluto';
  const isDamaNegra = spec.id === 'legendary_dama_negra';
  const isHmsPrince = spec.id === 'legendary_hms_prince';
  const isRoyalSovereign = spec.id === 'legendary_royal_sovereign';
  const isHmsFearless = spec.id === 'legendary_hms_fearless';
  const isQueenAnne = spec.id === 'legendary_queen_anne';
  const isStormFortress = spec.id === 'legendary_storm_fortress';
  const isSchooner = spec.shipClass === 'schooner';
  const isGalleonOrLeg = spec.shipClass === 'galleon' || spec.isLegendary;
  const sternRake = isGalleonOrLeg ? 0.25 : isJackdaw ? 0.23 : 0.20;
  const poopStartT = isHmsPrince || isRoyalSovereign ? 0.63 : isGalleonOrLeg ? 0.65 : isSchooner ? 0.72 : isJackdaw ? 0.67 : 0.68;
  const poopRise = H * (isHmsPrince || isRoyalSovereign || isDamaNegra ? 0.48 : isGalleonOrLeg ? 0.44 : isSchooner ? 0.24 : isJackdaw ? 0.33 : 0.30);

  // Calibrated Photorealistic Oak, Teak, Copper-Sheathed & Sea-Varnished PBR Materials
  const hullMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.hullPlankMap,
      normalMap: textures.hullPlankNormal,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughnessMap: textures.hullRoughnessMap,
      aoMap: textures.hullAoMap,
      aoMapIntensity: 0.72,
      roughness: 0.72,
      metalness: 0.08,
      clearcoat: 0.36,
      clearcoatRoughness: 0.38,
      vertexColors: true,
      side: THREE.DoubleSide,
    })
  );
  hullMat.customProgramCacheKey = () => 'pirate-oak-copper-hull-v1';
  hullMat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float aHullZone;\nvarying float vHullZone;\nvarying vec2 vHullWorldUV;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvHullZone = aHullZone;\nvHullWorldUV = position.zx;'
      );
    shader.fragmentShader =
      'varying float vHullZone;\nvarying vec2 vHullWorldUV;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float copperMask = 1.0 - smoothstep(0.30, 0.35, vHullZone);
          if (copperMask > 0.001) {
            vec2 plateUV = vHullWorldUV * vec2(1.35, 3.2);
            float rowIdx = floor(plateUV.y);
            plateUV.x += mod(rowIdx, 2.0) * 0.5;
            vec2 cell = fract(plateUV);
            float seam = step(cell.x, 0.045) + step(0.955, cell.x) + step(cell.y, 0.06) + step(0.94, cell.y);
            seam = clamp(seam, 0.0, 1.0);
            float patVar = fract(sin(dot(floor(plateUV), vec2(127.1, 311.7))) * 43758.5453);
            vec3 copperBase = mix(vec3(0.34, 0.23, 0.17), vec3(0.22, 0.35, 0.29), patVar * 0.62);
            copperBase *= (1.0 - seam * 0.28);
            diffuseColor.rgb = mix(diffuseColor.rgb, copperBase, copperMask * 0.58);
          }
          float splashZone = (1.0 - smoothstep(0.35, 0.49, vHullZone)) * smoothstep(0.28, 0.34, vHullZone);
          diffuseColor.rgb *= (1.0 - splashZone * 0.24);`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          float wetBottom = 1.0 - smoothstep(0.32, 0.48, vHullZone);
          roughnessFactor = mix(roughnessFactor, 0.34, wetBottom * 0.72);`
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
          float copperMetal = 1.0 - smoothstep(0.30, 0.35, vHullZone);
          metalnessFactor = mix(metalnessFactor, 0.56, copperMetal);`
        );
  };

  const darkOakMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x6f4a2b,
      map: textures.hullPlankMap,
      normalMap: textures.hullPlankNormal,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: textures.hullRoughnessMap,
      aoMap: textures.hullAoMap,
      aoMapIntensity: 0.65,
      roughness: 0.70,
      metalness: 0.04,
    })
  );

  // Signature AC4 blood-red inner gunport wood with oak grain & AO
  const crimsonWoodMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x8b2420,
      map: textures.hullPlankMap,
      normalMap: textures.hullPlankNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      aoMap: textures.hullAoMap,
      aoMapIntensity: 0.60,
      roughness: 0.74,
      metalness: 0.04,
    })
  );

  const deckMat = regMat(
    new THREE.MeshStandardMaterial({
      map: textures.woodDeckMap,
      normalMap: textures.woodDeckNormal,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: textures.woodDeckRoughness,
      aoMap: textures.woodDeckAoMap,
      aoMapIntensity: 0.75,
      roughness: 0.85,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })
  );

  const trimMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: spec.trimColor,
      normalMap: textures.metalNormalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: textures.metalRoughnessMap,
      roughness: 0.34,
      metalness: 0.85,
      clearcoat: 0.45,
      clearcoatRoughness: 0.25,
    })
  );

  // Blackened forged cast iron for authentic cannons, anchors, iron rams & strakes
  const ironMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x212529,
      normalMap: textures.metalNormalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: textures.metalRoughnessMap,
      roughness: 0.46,
      metalness: 0.88,
    })
  );

  const brassMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xb88b35,
      normalMap: textures.metalNormalMap,
      normalScale: new THREE.Vector2(0.38, 0.38),
      roughnessMap: textures.metalRoughnessMap,
      roughness: 0.30,
      metalness: 0.90,
      clearcoat: 0.40,
      clearcoatRoughness: 0.22,
    })
  );

  const mastWoodMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c3b20,
      map: textures.mastWoodMap,
      normalMap: textures.mastWoodNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.74,
      metalness: 0.04,
    })
  );

  const ropeMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x453220,
      normalMap: textures.mastWoodNormal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.94,
      metalness: 0.01,
    })
  );

  const sailTex = isJackdaw
    ? createJackdawSailTexture(maxAnisotropy)
    : createLegendarySailTexture(spec.id, spec.sailColor, spec.emblemColor, maxAnisotropy) ??
      createSailEmblemTexture(
        spec.sailColor,
        spec.emblemColor,
        spec.emblemSymbol,
        maxAnisotropy
      );
  localTextures.push(sailTex);

  const clothUniforms: ClothWindUniforms = {
    uTime: { value: 0 },
    uWindStrength: { value: 0.45 },
    uShipSpeedRatio: { value: 0.5 },
    uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4) },
    uSunIntensity: { value: 1.0 },
  };

  // Physical woven canvas — subtle cloth sheen + GPU wind cloth shader + sunlit subsurface translucency
  const emblemSailMat = regMat(
    new THREE.MeshPhysicalMaterial({
      map: sailTex,
      bumpMap: textures.sailWeaveBump,
      bumpScale: 0.095,
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.24,
      sheenRoughness: 0.85,
      sheenColor: new THREE.Color(0xe6dac4),
      side: THREE.DoubleSide,
    })
  );
  applyClothWindShader(emblemSailMat, clothUniforms, false);

  let jackdawTrimTex: THREE.CanvasTexture | null = null;
  if (isJackdaw) {
    jackdawTrimTex = createJackdawTrimSailTexture(maxAnisotropy);
    localTextures.push(jackdawTrimTex);
  }

  const plainSailMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: isJackdaw ? 0xffffff : spec.sailColor,
      map: isJackdaw && jackdawTrimTex ? jackdawTrimTex : textures.plainSailMap,
      bumpMap: textures.sailWeaveBump,
      bumpScale: 0.095,
      roughness: 0.93,
      metalness: 0.0,
      sheen: 0.22,
      sheenRoughness: 0.86,
      sheenColor: new THREE.Color(isJackdaw ? 0xe3b242 : 0xe6dac4),
      side: THREE.DoubleSide,
    })
  );
  applyClothWindShader(plainSailMat, clothUniforms, false);

  // Batch arrays to keep Android/mobile draw calls minimal
  const oakParts: THREE.BufferGeometry[] = [];
  const crimsonParts: THREE.BufferGeometry[] = [];
  const trimParts: THREE.BufferGeometry[] = [];
  const ironParts: THREE.BufferGeometry[] = [];
  const brassParts: THREE.BufferGeometry[] = [];
  const mastParts: THREE.BufferGeometry[] = [];
  const ropeParts: THREE.BufferGeometry[] = [];

  const sternRakeZAt = (t: number, y: number, keelY: number): number => {
    const sw = THREE.MathUtils.smoothstep(t, 0.72, 1.0);
    return sw * Math.max(0, y - keelY * 0.2) * sternRake;
  };

  // 1. Watertight Lofted Outer Hull (with raked stern overhang & tumblehome)
  const hullGeo = regGeo(
    createLoftedHullGeometry(
      L,
      W,
      H,
      spec.hullColor,
      spec.trimColor,
      poopStartT,
      poopRise,
      sternRake,
      spec.id
    )
  );
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.castShadow = !options.isLowSpec;
  hullMesh.receiveShadow = true;
  root.add(hullMesh);

  // 2. Sculpted Cutwater Stem, Keel Timber & Pintle-Hinged Rudder
  oakParts.push(createCutwaterGeometry(L, H));
  const keelGeo = new THREE.BoxGeometry(0.24, H * 0.16, L * 0.78);
  keelGeo.translate(0, -H * 0.52, L * 0.04);
  oakParts.push(keelGeo);

  const rudderGeo = new THREE.BoxGeometry(0.18, H * 0.76, 1.38);
  rudderGeo.translate(0, -H * 0.14, L * 0.51);
  oakParts.push(rudderGeo);
  for (let rh = 0; rh < 3; rh++) {
    pushTransformed(ironParts, new THREE.BoxGeometry(0.22, 0.08, 0.78), [0, -H * 0.34 + rh * H * 0.22, L * 0.50]);
  }

  // 3. Conforming Curved Teak Decks (Main, Forecastle & Raised Poop Deck)
  const mainDeckGeo = regGeo(
    createConformingDeckGeometry(L, W, H, 0.06, 0.94, (_t, sec) => sec.deckY, poopStartT, poopRise, 0.89, sternRake)
  );
  const mainDeckMesh = new THREE.Mesh(mainDeckGeo, deckMat);
  mainDeckMesh.receiveShadow = true;
  root.add(mainDeckMesh);

  const foreDeckGeo = regGeo(
    createConformingDeckGeometry(L, W, H, 0.06, 0.27, (_t, sec) => sec.gunwaleY - 0.04, poopStartT, poopRise, 0.90, sternRake)
  );
  const foreDeckMesh = new THREE.Mesh(foreDeckGeo, deckMat);
  foreDeckMesh.receiveShadow = true;
  root.add(foreDeckMesh);

  const foreAftSec = sampleHullSection(0.27, L, W, H, poopStartT, poopRise);
  const foreWallH = foreAftSec.gunwaleY - foreAftSec.deckY;
  pushTransformed(
    oakParts,
    new THREE.BoxGeometry(foreAftSec.halfW * 1.72, foreWallH, 0.22),
    [0, (foreAftSec.gunwaleY + foreAftSec.deckY) * 0.5, foreAftSec.z]
  );
  [-1, 1].forEach((side) => {
    const sx = side * foreAftSec.halfW * 0.42;
    for (let st = 0; st < 4; st++) {
      const f = st / 3;
      pushTransformed(
        oakParts,
        new THREE.BoxGeometry(0.56, 0.08, 0.28),
        [sx, foreAftSec.deckY + 0.14 + f * (foreWallH - 0.22), foreAftSec.z + 0.65 - f * 0.52]
      );
    }
  });

  const poopDeckGeo = regGeo(
    createConformingDeckGeometry(L, W, H, poopStartT, 0.995, (_t, sec) => sec.gunwaleY - 0.06, poopStartT, poopRise, 0.89, sternRake)
  );
  const poopDeckMesh = new THREE.Mesh(poopDeckGeo, deckMat);
  poopDeckMesh.receiveShadow = true;
  root.add(poopDeckMesh);

  const qFrontSec = sampleHullSection(poopStartT + 0.04, L, W, H, poopStartT, poopRise);
  const qWallH = qFrontSec.gunwaleY - qFrontSec.deckY;
  pushTransformed(
    oakParts,
    new THREE.BoxGeometry(qFrontSec.halfW * 1.72, qWallH, 0.22),
    [0, (qFrontSec.gunwaleY + qFrontSec.deckY) * 0.5, qFrontSec.z]
  );
  pushTransformed(
    crimsonParts,
    new THREE.BoxGeometry(qFrontSec.halfW * 1.66, qWallH * 0.18, 0.24),
    [0, qFrontSec.gunwaleY - 0.12, qFrontSec.z]
  );
  pushTransformed(
    trimParts,
    new THREE.BoxGeometry(W * 0.17, qWallH * 0.68, 0.28),
    [0, qFrontSec.deckY + qWallH * 0.36, qFrontSec.z]
  );
  pushTransformed(
    ironParts,
    new THREE.BoxGeometry(W * 0.12, qWallH * 0.58, 0.30),
    [0, qFrontSec.deckY + qWallH * 0.32, qFrontSec.z]
  );
  [-1, 1].forEach((side) => {
    const sx = side * qFrontSec.halfW * 0.50;
    for (let st = 0; st < 5; st++) {
      const f = st / 4;
      pushTransformed(
        oakParts,
        new THREE.BoxGeometry(0.58, 0.08, 0.28),
        [sx, qFrontSec.deckY + 0.14 + f * (qWallH - 0.22), qFrontSec.z - 0.78 + f * 0.62]
      );
    }
  });

  // Handcrafted poop-deck break turned oak balustrade & planked sea-chest lockers
  const qBreakSpan = qFrontSec.halfW * 0.58;
  const qRailY = qFrontSec.gunwaleY + 0.54;
  pushTransformed(oakParts, new THREE.BoxGeometry(qBreakSpan, 0.09, 0.13), [0, qRailY, qFrontSec.z]);
  const qBalProto = new THREE.CylinderGeometry(0.036, 0.046, 0.54, 6);
  for (let b = -2; b <= 2; b++) {
    pushTransformed(oakParts, qBalProto, [(b / 2.2) * (qBreakSpan * 0.44), qFrontSec.gunwaleY + 0.27, qFrontSec.z]);
  }
  qBalProto.dispose();
  [-1, 1].forEach((side) => {
    pushTransformed(oakParts, new THREE.BoxGeometry(0.14, 0.62, 0.14), [side * (qBreakSpan * 0.52), qFrontSec.gunwaleY + 0.31, qFrontSec.z]);
    const wingW = qFrontSec.halfW * 0.22;
    const wingX = side * (qFrontSec.halfW * 0.76);
    pushTransformed(oakParts, new THREE.BoxGeometry(wingW, 0.09, 0.12), [wingX, qRailY, qFrontSec.z]);
    pushTransformed(oakParts, new THREE.BoxGeometry(0.10, 0.56, 0.10), [wingX, qFrontSec.gunwaleY + 0.28, qFrontSec.z]);
    // Iron-strapped oak sea chest tucked neatly along quarterdeck wings
    const chestSec = sampleHullSection(poopStartT + 0.11, L, W, H, poopStartT, poopRise);
    const chestX = side * (chestSec.halfW * 0.64);
    const chestY = chestSec.gunwaleY + 0.18;
    pushTransformed(oakParts, new THREE.BoxGeometry(0.46, 0.38, 0.84), [chestX, chestY, chestSec.z]);
    pushTransformed(ironParts, new THREE.BoxGeometry(0.48, 0.05, 0.86), [chestX, chestY + 0.08, chestSec.z]);
  });

  // 4. Curved Gunwale Caprails, Blood-Red Inner Bulwark Strakes, Hammock Nettings & Wales
  const portRailCurvePts: THREE.Vector3[] = [];
  const starRailCurvePts: THREE.Vector3[] = [];
  const portWaleCurvePts: THREE.Vector3[] = [];
  const starWaleCurvePts: THREE.Vector3[] = [];

  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const sec = sampleHullSection(t, L, W, H, poopStartT, poopRise);
    const rx = sec.halfW * 0.89;
    const ry = sec.gunwaleY + 0.07;
    const rrz = sec.z + sternRakeZAt(t, ry, sec.keelY);
    portRailCurvePts.push(new THREE.Vector3(-rx, ry, rrz));
    starRailCurvePts.push(new THREE.Vector3(rx, ry, rrz));

    const wx = sec.halfW * 0.99;
    const wy = THREE.MathUtils.lerp(sec.keelY, sec.gunwaleY, 0.54);
    const wrz = sec.z + sternRakeZAt(t, wy, sec.keelY);
    portWaleCurvePts.push(new THREE.Vector3(-wx, wy, wrz));
    starWaleCurvePts.push(new THREE.Vector3(wx, wy, wrz));
  }

  oakParts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(portRailCurvePts), 26, 0.12, 6, false));
  oakParts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(starRailCurvePts), 26, 0.12, 6, false));
  oakParts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(portWaleCurvePts), 24, 0.15, 6, false));
  oakParts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(starWaleCurvePts), 24, 0.15, 6, false));

  // Signature AC4 Hammock Nettings & Crimson Interior Bulwark Ribs along the waist
  const ribProto = new THREE.BoxGeometry(0.14, 0.72, 0.14);
  for (let rt = 0.29; rt <= 0.67; rt += 0.062) {
    const sec = sampleHullSection(rt, L, W, H, poopStartT, poopRise);
    [-1, 1].forEach((side) => {
      pushTransformed(crimsonParts, ribProto, [side * (sec.halfW * 0.86), sec.deckY + 0.36, sec.z]);
      // Rolled canvas hammock netting bundle perched on top of waist rail
      pushTransformed(
        oakParts,
        new THREE.BoxGeometry(0.24, 0.22, L * 0.056),
        [side * (sec.halfW * 0.88), sec.gunwaleY + 0.20, sec.z]
      );
    });
  }
  ribProto.dispose();

  // Signature AC4 Jackdaw exterior hull fender skids & waist boarding ladders
  if (isJackdaw) {
    [-1, 1].forEach((side) => {
      [0.39, 0.43, 0.56, 0.60].forEach((ft) => {
        const fSec = sampleHullSection(ft, L, W, H, poopStartT, poopRise);
        const fX = side * (fSec.halfW * 0.95);
        const fMidY = THREE.MathUtils.lerp(fSec.keelY, fSec.gunwaleY, 0.68);
        pushTransformed(oakParts, new THREE.BoxGeometry(0.14, H * 0.48, 0.14), [fX, fMidY, fSec.z], [0, 0, side * 0.14]);
      });
      // Recessed boarding steps between the midship fenders up to the waist entry port
      [0.41, 0.58].forEach((lt) => {
        const lSec = sampleHullSection(lt, L, W, H, poopStartT, poopRise);
        const lX = side * (lSec.halfW * 0.96);
        for (let st = 0; st < 5; st++) {
          const sy = THREE.MathUtils.lerp(lSec.keelY + H * 0.48, lSec.gunwaleY - 0.12, st / 4);
          pushTransformed(oakParts, new THREE.BoxGeometry(0.16, 0.06, 0.58), [lX + side * (0.04 - st * 0.03), sy, lSec.z]);
        }
      });
    });
  }

  const isManOWar =
    isDamaNegra || isHmsPrince || isRoyalSovereign || isHmsFearless || isStormFortress || isQueenAnne;

  if ((armorLevel >= 2 || spec.isLegendary) && !isJackdaw && !isDamaNegra && !isRoyalSovereign && !isHmsPrince && !isHmsFearless) {
    for (let i = 0; i < 6; i++) {
      const t = 0.24 + (i / 5) * 0.46;
      const sec = sampleHullSection(t, L, W, H, poopStartT, poopRise);
      [-1, 1].forEach((side) => {
        pushTransformed(
          ironParts,
          new THREE.BoxGeometry(0.14, H * 0.24, L * 0.085),
          [side * (sec.halfW * 0.98), THREE.MathUtils.lerp(sec.keelY, sec.gunwaleY, 0.50), sec.z]
        );
      });
    }
  }

  // Sleek swept golden scrollwork strakes along Jackdaw's ebony flanks + golden stern rail (matches Elite Black & Gold Jackdaw!)
  if (isJackdaw) {
    [-1, 1].forEach((side) => {
      [0.36, 0.62, 0.88].forEach((hr, bandIdx) => {
        const gPts: THREE.Vector3[] = [];
        for (let b = 0; b <= 18; b++) {
          const bt = 0.04 + (b / 18) * 0.93;
          const bSec = sampleHullSection(bt, L, W, H, poopStartT, poopRise);
          const gy = THREE.MathUtils.lerp(bSec.keelY, bSec.gunwaleY, hr);
          const gz = bSec.z + sternRakeZAt(bt, gy, bSec.keelY);
          const cosA = Math.pow(Math.max(0.001, 1.0 - hr), 1.0 / 0.84);
          const sinA = Math.sqrt(Math.max(0, 1.0 - cosA * cosA));
          const tumble = sinA > 0.68 ? 1.0 - (sinA - 0.68) * 0.46 : 1.0;
          gPts.push(new THREE.Vector3(side * (bSec.halfW * sinA * tumble + 0.05), gy, gz));
        }
        trimParts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(gPts), 22, bandIdx === 1 ? 0.11 : 0.085, 5, false));
      });
    });
  }

  // Bespoke AC Black Flag Resynced Legendary Hull Armor & Wales
  if (isDamaNegra) {
    // La Dama Negra: continuous tightly-packed vertical wooden/iron armor battens sheathing midship waist
    const slatCount = 24;
    for (let i = 0; i < slatCount; i++) {
      const t = 0.21 + (i / (slatCount - 1)) * 0.50;
      const sec = sampleHullSection(t, L, W, H, poopStartT, poopRise);
      const midY = THREE.MathUtils.lerp(sec.keelY, sec.gunwaleY, 0.58);
      const slatH = H * 0.58;
      [-1, 1].forEach((side) => {
        const ax = side * (sec.halfW * 0.995);
        pushTransformed(
          i % 3 === 0 ? oakParts : ironParts,
          new THREE.BoxGeometry(0.18, slatH, (L * 0.50) / slatCount * 0.88),
          [ax, midY, sec.z],
          [0, 0, side * 0.14]
        );
      });
    }
    // Horizontal bolted iron & brass armor strapping belts across the vertical armor battens
    [-1, 1].forEach((side) => {
      [0.42, 0.62, 0.80].forEach((hr) => {
        const beltPts: THREE.Vector3[] = [];
        for (let b = 0; b <= 10; b++) {
          const bt = 0.20 + (b / 10) * 0.52;
          const bSec = sampleHullSection(bt, L, W, H, poopStartT, poopRise);
          beltPts.push(new THREE.Vector3(side * bSec.halfW * 1.02, THREE.MathUtils.lerp(bSec.keelY, bSec.gunwaleY, hr), bSec.z));
        }
        ironParts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(beltPts), 14, 0.085, 5, false));
      });
    });
  } else if (isImpoluto) {
    // El Impoluto: swept crimson-iron forward ramming strakes & bow shoulder reinforcement ribs
    for (let i = 0; i < 5; i++) {
      const t = 0.12 + i * 0.055;
      const sec = sampleHullSection(t, L, W, H, poopStartT, poopRise);
      [-1, 1].forEach((side) => {
        const midY = THREE.MathUtils.lerp(sec.keelY, sec.gunwaleY, 0.58);
        pushTransformed(ironParts, new THREE.BoxGeometry(0.18, H * 0.36, 0.22), [side * (sec.halfW * 0.97), midY, sec.z], [0.24, 0, side * 0.12]);
        pushTransformed(crimsonParts, new THREE.BoxGeometry(0.16, H * 0.14, L * 0.06), [side * (sec.halfW * 0.96), sec.gunwaleY - 0.18, sec.z]);
      });
    }
  } else if (isHmsFearless || isStormFortress) {
    // Twin crimson-iron armored quarter-bulwark shields & heavy bronze wales
    for (let i = 0; i < 8; i++) {
      const t = 0.22 + (i / 7) * 0.48;
      const sec = sampleHullSection(t, L, W, H, poopStartT, poopRise);
      [-1, 1].forEach((side) => {
        pushTransformed(crimsonParts, new THREE.BoxGeometry(0.15, H * 0.16, L * 0.058), [side * (sec.halfW * 0.96), THREE.MathUtils.lerp(sec.keelY, sec.gunwaleY, 0.89), sec.z]);
        pushTransformed(brassParts, new THREE.BoxGeometry(0.17, 0.10, L * 0.062), [side * (sec.halfW * 0.98), THREE.MathUtils.lerp(sec.keelY, sec.gunwaleY, 0.75), sec.z]);
      });
    }
  } else if (isHmsPrince || isRoyalSovereign) {
    // Twin gleaming burnished-gold Admiralty hull wales
    const goldPortPts: THREE.Vector3[] = [];
    const goldStarPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      const sec = sampleHullSection(t, L, W, H, poopStartT, poopRise);
      const wy = THREE.MathUtils.lerp(sec.keelY, sec.gunwaleY, 0.90);
      const wz = sec.z + sternRakeZAt(t, wy, sec.keelY);
      goldPortPts.push(new THREE.Vector3(-sec.halfW * 0.95, wy, wz));
      goldStarPts.push(new THREE.Vector3(sec.halfW * 0.95, wy, wz));
    }
    trimParts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(goldPortPts), 22, 0.11, 5, false));
    trimParts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(goldStarPts), 22, 0.11, 5, false));
  }

  // 5. Ornate Raked Stern Gallery, 3-Tier Trapezoidal Windows (Man-o'-War), Wraparound Quarter Galleries & Lanterns
  const sternSec = sampleHullSection(1, L, W, H, poopStartT, poopRise);
  const sternTopY = sternSec.gunwaleY;
  const sternTopZ = sternSec.z + sternRakeZAt(1, sternTopY, sternSec.keelY);
  const sternSpanW = sternSec.halfW * (isManOWar ? 1.88 : 1.72);

  const winYAt = (fracDown: number) => sternTopY - poopRise * fracDown;
  const winZAt = (y: number) => sternSec.z + sternRakeZAt(1, y, sternSec.keelY) + 0.08;

  // Curved gilded stern crown arch / double-arch taffrail & transom moldings
  if (isManOWar) {
    // Signature AC4 twin-arched gilded stern taffrail sloping cleanly down both outer edges
    [-1, 1].forEach((side) => {
      pushTransformed(
        trimParts,
        new THREE.TorusGeometry(sternSpanW * 0.25, 0.14, 6, 16, Math.PI),
        [side * sternSpanW * 0.23, sternTopY + 0.04, sternTopZ + 0.10],
        [sternRake * 0.65, 0, side * -0.14],
        [1.04, 0.48, 1]
      );
      // Sloped gilded outer stern frame pilasters tapering inward toward top
      pushTransformed(
        trimParts,
        new THREE.BoxGeometry(0.24, poopRise * 1.12, 0.30),
        [side * sternSpanW * 0.495, winYAt(0.50), winZAt(winYAt(0.50))],
        [sternRake * 0.65, 0, side * 0.14]
      );
    });
    // Central carved gilded stern crest medallion
    pushTransformed(trimParts, new THREE.CylinderGeometry(0.42, 0.36, 0.22, 10), [0, sternTopY + 0.02, sternTopZ + 0.18], [Math.PI / 2, 0, 0]);
  } else {
    pushTransformed(
      trimParts,
      new THREE.TorusGeometry(sternSpanW * 0.49, 0.14, 6, 18, Math.PI),
      [0, sternTopY - 0.04, sternTopZ + 0.05],
      [sternRake * 0.65, 0, 0],
      [1, 0.34, 1]
    );
  }
  pushTransformed(
    trimParts,
    new THREE.BoxGeometry(sternSpanW, 0.19, 0.28),
    [0, sternTopY + 0.04, sternTopZ + 0.04],
    [sternRake * 0.6, 0, 0]
  );
  const sillY = winYAt(isManOWar ? 0.94 : 0.86);
  pushTransformed(
    trimParts,
    new THREE.BoxGeometry(sternSpanW * (isManOWar ? 1.06 : 0.96), 0.18, 0.26),
    [0, sillY, winZAt(sillY)]
  );

  // Turned Poop-Deck Balustrade Railing along the raked stern taffrail
  pushTransformed(
    oakParts,
    new THREE.BoxGeometry(sternSpanW * 0.94, 0.10, 0.14),
    [0, sternTopY + 0.46, sternTopZ + 0.02]
  );
  const balPostProto = new THREE.CylinderGeometry(0.045, 0.055, 0.42, 6);
  for (let b = -4; b <= 4; b++) {
    pushTransformed(
      trimParts,
      balPostProto,
      [(b / 4) * sternSpanW * 0.44, sternTopY + 0.25, sternTopZ + 0.02]
    );
  }
  balPostProto.dispose();

  // Port & Starboard Projecting 6-Sided Quarter-Gallery Turrets with Domed Roofs + Spires
  const turretBodyProto = new THREE.CylinderGeometry(W * 0.085, W * 0.068, poopRise * 0.96, 6);
  const turretDomeProto = new THREE.ConeGeometry(W * 0.098, poopRise * 0.48, 6);
  const turretSpireProto = new THREE.CylinderGeometry(0.015, 0.035, 0.34, 5);
  [-1, 1].forEach((side) => {
    const qy = sternTopY - poopRise * 0.42;
    const qx = side * (sternSec.halfW * 0.92);
    const qz = sternSec.z + sternRakeZAt(0.95, qy, sternSec.keelY) - L * 0.035;
    pushTransformed(oakParts, turretBodyProto, [qx, qy, qz], [sternRake * 0.5, 0, 0]);
    pushTransformed(trimParts, turretDomeProto, [qx, qy + poopRise * 0.68, qz + 0.08], [sternRake * 0.3, 0, 0]);
    pushTransformed(brassParts, turretSpireProto, [qx, qy + poopRise * 0.98, qz + 0.11]);
  });
  turretBodyProto.dispose();
  turretDomeProto.dispose();
  turretSpireProto.dispose();

  // Leaded Mullioned Stern Cabin Windows (using procedural sternWindowMap!)
  const lanternMats: THREE.MeshStandardMaterial[] = [];
  let lanternLight: THREE.PointLight | null = null;
  let cabinWinMat: THREE.MeshStandardMaterial | null = null;
  if (spec.hasLanterns) {
    cabinWinMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.sternWindowMap,
        emissiveMap: textures.sternWindowMap,
        color: 0xffffff,
        emissive: 0xffa638,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.15,
      })
    );
    const lanternGlassMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xffe4aa,
        emissive: 0xff9426,
        emissiveIntensity: 0.95,
        roughness: 0.20,
        metalness: 0.1,
      })
    );
    lanternMats.push(cabinWinMat, lanternGlassMat);

    const winParts: THREE.BufferGeometry[] = [];
    const glassParts: THREE.BufferGeometry[] = [];
    const winTiers = isManOWar ? [0.18, 0.45, 0.72] : isGalleonOrLeg ? [0.30, 0.72] : [0.42];

    winTiers.forEach((tierFrac, tIdx) => {
      const tierSpan = isManOWar ? sternSpanW * (0.88 + tIdx * 0.07) : sternSpanW;
      const winCountHalf = isManOWar ? 4 : 2; // 9 windows across on 1st-Rate Man-o'-War!
      const winW = tierSpan / (winCountHalf * 2 + 2.4);
      const winH = Math.max(0.42, poopRise * (isManOWar ? 0.22 : isGalleonOrLeg ? 0.30 : 0.48));
      const wy = winYAt(tierFrac);
      const wz = winZAt(wy);
      const winGeoProto = new THREE.BoxGeometry(winW, winH, 0.18);

      for (let w = -winCountHalf; w <= winCountHalf; w++) {
        const wx = w * (tierSpan / (winCountHalf * 2 + 1.2));
        pushTransformed(winParts, winGeoProto, [wx, wy, wz], [sternRake * 0.65, 0, 0]);
        pushTransformed(trimParts, new THREE.BoxGeometry(winW + 0.08, 0.065, 0.22), [wx, wy + winH * 0.52, wz], [sternRake * 0.65, 0, 0]);
        pushTransformed(trimParts, new THREE.BoxGeometry(winW + 0.08, 0.065, 0.22), [wx, wy - winH * 0.52, wz], [sternRake * 0.65, 0, 0]);
        if (w < winCountHalf) {
          pushTransformed(
            trimParts,
            new THREE.CylinderGeometry(0.045, 0.055, winH + 0.18, 6),
            [wx + tierSpan / (winCountHalf * 4 + 2.4), wy, wz + 0.05],
            [sternRake * 0.65, 0, 0]
          );
        }
      }

      if (isManOWar) {
        // Horizontal crimson-ebony & golden rosette frieze separating tiers
        pushTransformed(crimsonParts, new THREE.BoxGeometry(tierSpan * 1.01, 0.16, 0.22), [0, wy - winH * 0.68, wz + 0.04], [sternRake * 0.65, 0, 0]);
        for (let r = -3; r <= 3; r++) {
          pushTransformed(trimParts, new THREE.BoxGeometry(0.16, 0.10, 0.26), [r * tierSpan * 0.13, wy - winH * 0.68, wz + 0.06], [sternRake * 0.65, 0, 0]);
        }
        // Wraparound Quarter-Gallery side windows curving onto port & starboard aft hulls!
        [-1, 1].forEach((side) => {
          for (let q = 0; q < 2; q++) {
            const qx = side * (tierSpan * 0.52 - q * 0.16);
            const qz = wz - 0.55 - q * 0.72;
            pushTransformed(winParts, winGeoProto, [qx, wy, qz], [0, side * Math.PI * 0.44, 0]);
            pushTransformed(trimParts, new THREE.BoxGeometry(winW + 0.08, 0.07, 0.22), [qx, wy + winH * 0.52, qz], [0, side * Math.PI * 0.44, 0]);
            pushTransformed(trimParts, new THREE.BoxGeometry(winW + 0.08, 0.07, 0.22), [qx, wy - winH * 0.52, qz], [0, side * Math.PI * 0.44, 0]);
          }
        });
      }

      // Carved oak transom pilasters flanking outer stern window bays
      [-1, 1].forEach((side) => {
        pushTransformed(
          oakParts,
          new THREE.BoxGeometry(0.16, winH + 0.28, 0.22),
          [side * (tierSpan * 0.49), wy, wz + 0.03],
          [sternRake * 0.65, 0, 0]
        );
      });
      winGeoProto.dispose();
    });

    if (isManOWar) {
      // Curved semi-elliptical lower stern balcony apron + golden vertical ribs + rudder counter trim!
      const balRowY = winYAt(0.92);
      const balRowZ = winZAt(balRowY) + 0.16;
      const balSpan = sternSpanW * 1.02;
      pushTransformed(
        oakParts,
        new THREE.CylinderGeometry(balSpan * 0.49, balSpan * 0.43, 0.34, 18, 1, false, -Math.PI * 0.5, Math.PI),
        [0, balRowY - 0.04, balRowZ],
        [0, 0, 0],
        [1.0, 1.0, 0.24]
      );
      pushTransformed(
        trimParts,
        new THREE.TorusGeometry(balSpan * 0.50, 0.085, 6, 20, Math.PI),
        [0, balRowY + 0.20, balRowZ],
        [Math.PI / 2, 0, 0],
        [1.0, 0.24, 1.0]
      );
      pushTransformed(
        crimsonParts,
        new THREE.TorusGeometry(balSpan * 0.48, 0.075, 5, 18, Math.PI),
        [0, balRowY + 0.11, balRowZ],
        [Math.PI / 2, 0, 0],
        [1.0, 0.24, 1.0]
      );
      for (let b = -6; b <= 6; b++) {
        const ang = (b / 6) * (Math.PI * 0.45);
        const bx = Math.sin(ang) * balSpan * 0.49;
        const bz = balRowZ + Math.cos(ang) * balSpan * 0.115;
        pushTransformed(trimParts, new THREE.CylinderGeometry(0.055, 0.075, 0.42, 6), [bx, balRowY + 0.02, bz]);
      }
      // Lower gilded stern counter framing the rudder post
      const lowCounterY = balRowY - 0.52;
      pushTransformed(
        trimParts,
        new THREE.TorusGeometry(balSpan * 0.42, 0.075, 5, 16, Math.PI),
        [0, lowCounterY, winZAt(lowCounterY) + 0.06],
        [Math.PI / 2, 0, 0],
        [1.0, 0.20, 1.0]
      );
    }

    const lanGlassProto = new THREE.CylinderGeometry(0.16, 0.11, 0.42, 6);
    const lanCapProto = new THREE.ConeGeometry(0.24, 0.24, 6);
    const lanBaseProto = new THREE.CylinderGeometry(0.14, 0.06, 0.14, 6);
    const lanternPositions = isSchooner
      ? [0]
      : isManOWar
      ? [-sternSpanW * 0.40, -sternSpanW * 0.16, sternSpanW * 0.16, sternSpanW * 0.40]
      : [-sternSpanW * 0.34, 0, sternSpanW * 0.34];
    lanternPositions.forEach((lx) => {
      const isCenter = Math.abs(lx) < sternSpanW * 0.20;
      const ly = sternTopY + (isCenter ? 0.96 : 0.74);
      const lz = sternTopZ + (isManOWar ? 0.48 : 0.32);
      const sc = isCenter ? 1.22 : 0.98;
      pushTransformed(glassParts, lanGlassProto, [lx, ly, lz], [0, 0, 0], [sc, sc, sc]);
      pushTransformed(brassParts, lanCapProto, [lx, ly + 0.30 * sc, lz], [0, 0, 0], [sc, sc, sc]);
      pushTransformed(brassParts, lanBaseProto, [lx, ly - 0.25 * sc, lz], [0, 0, 0], [sc, sc, sc]);
      // Curved wrought-iron S-bracket connecting stern taffrail up to lantern base
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(lx, sternTopY + 0.08, sternTopZ + 0.05),
        new THREE.Vector3(lx, sternTopY + 0.42, sternTopZ + 0.24),
        new THREE.Vector3(lx, ly - 0.24 * sc, lz),
      ]);
      ironParts.push(new THREE.TubeGeometry(armCurve, 8, 0.042, 4, false));
    });
    lanGlassProto.dispose();
    lanCapProto.dispose();
    lanBaseProto.dispose();

    root.add(new THREE.Mesh(regGeo(mergeSafe(winParts)), cabinWinMat));
    root.add(new THREE.Mesh(regGeo(mergeSafe(glassParts)), lanternGlassMat));

    if (options.isPlayer) {
      lanternLight = new THREE.PointLight(0xff9c3b, 0, 34, 1.4);
      lanternLight.position.set(0, sternTopY + 1.2, sternTopZ + 0.5);
      root.add(lanternLight);
    }
  }

  // Bespoke AC Black Flag Resynced Stern Galleries, Royal Crowns, Balconies & War Braziers
  const brazierGlowParts: THREE.BufferGeometry[] = [];
  if (isRoyalSovereign) {
    // Towering 3D Sculpted Golden Sovereign Crown atop the taffrail arch
    const crownY = sternTopY + 0.72;
    const crownZ = sternTopZ + 0.14;
    pushTransformed(brassParts, new THREE.CylinderGeometry(0.76, 0.66, 0.34, 12), [0, crownY, crownZ]);
    pushTransformed(crimsonParts, new THREE.SphereGeometry(0.56, 10, 8), [0, crownY + 0.12, crownZ], [0, 0, 0], [1, 0.78, 1]);
    for (let ca = 0; ca < 5; ca++) {
      const ang = (ca / 5) * Math.PI * 2;
      pushTransformed(
        trimParts,
        new THREE.TorusGeometry(0.66, 0.07, 5, 10, Math.PI),
        [0, crownY + 0.16, crownZ],
        [0, ang, 0]
      );
    }
    pushTransformed(trimParts, new THREE.SphereGeometry(0.18, 8, 6), [0, crownY + 0.86, crownZ]);
    pushTransformed(trimParts, new THREE.BoxGeometry(0.08, 0.44, 0.08), [0, crownY + 1.12, crownZ]);
    pushTransformed(trimParts, new THREE.BoxGeometry(0.32, 0.08, 0.08), [0, crownY + 1.18, crownZ]);
    [-1, 1].forEach((side) => {
      pushTransformed(trimParts, new THREE.TorusGeometry(0.75, 0.10, 5, 10, Math.PI * 0.75), [side * sternSpanW * 0.24, sternTopY + 0.42, sternTopZ + 0.12], [0, 0, side * 0.35]);
    });
  } else if (isHmsPrince) {
    // Double-tier protruding 1st-Rate Royal Navy Stern Walk Balconies
    [0.48, 0.86].forEach((tierFrac, bIdx) => {
      const balY = winYAt(tierFrac);
      const balZ = winZAt(balY) + 0.46;
      const balW = sternSpanW * (bIdx === 0 ? 0.96 : 0.90);
      pushTransformed(oakParts, new THREE.BoxGeometry(balW, 0.12, 0.88), [0, balY, balZ]);
      pushTransformed(trimParts, new THREE.BoxGeometry(balW + 0.12, 0.10, 0.14), [0, balY + 0.46, balZ + 0.40]);
      for (let bp = -5; bp <= 5; bp++) {
        pushTransformed(brassParts, new THREE.CylinderGeometry(0.036, 0.044, 0.46, 5), [(bp / 5) * balW * 0.46, balY + 0.23, balZ + 0.40]);
      }
    });
  } else if (isImpoluto) {
    // Jagged crimson-iron stern crown spikes + glowing twin stern war braziers
    for (let sp = -3; sp <= 3; sp++) {
      pushTransformed(
        ironParts,
        new THREE.ConeGeometry(0.14, 0.78 - Math.abs(sp) * 0.08, 5),
        [(sp / 3) * sternSpanW * 0.40, sternTopY + 0.66, sternTopZ + 0.12],
        [0.18, 0, 0]
      );
    }
    [-1, 1].forEach((side) => {
      const bx = side * sternSpanW * 0.42;
      const by = sternTopY + 0.84;
      const bz = sternTopZ + 0.38;
      pushTransformed(ironParts, new THREE.CylinderGeometry(0.28, 0.16, 0.34, 7), [bx, by, bz]);
      pushTransformed(brazierGlowParts, new THREE.DodecahedronGeometry(0.24, 0), [bx, by + 0.24, bz]);
    });
  } else if (isHmsFearless) {
    // Armored crimson-bronze battle finials
    [-1, 1].forEach((side) => {
      pushTransformed(crimsonParts, new THREE.ConeGeometry(0.22, 0.92, 6), [side * sternSpanW * 0.38, sternTopY + 0.68, sternTopZ + 0.14], [0.16, 0, side * -0.18]);
    });
  } else if (isQueenAnne) {
    // Blackbeard's smoking/flaming stern fire braziers
    [-1, 1].forEach((side) => {
      const bx = side * sternSpanW * 0.40;
      const by = sternTopY + 0.80;
      const bz = sternTopZ + 0.36;
      pushTransformed(ironParts, new THREE.CylinderGeometry(0.26, 0.15, 0.32, 7), [bx, by, bz]);
      pushTransformed(brazierGlowParts, new THREE.DodecahedronGeometry(0.22, 0), [bx, by + 0.22, bz]);
    });
  }

  // 6. Exact Parametric Bowsprit + Jibboom + Headrails + Beakhead Grating + Iconic Figurehead / Iron Ram
  const spritBaseY = H * 0.70;
  const spritBaseZ = -L * 0.44;
  const spritPitch = isJackdaw ? 0.30 : 0.34;
  const bowspritTotalLen = L * (isJackdaw ? 0.52 : 0.46);

  const spritPoint = (frac: number): THREE.Vector3 =>
    new THREE.Vector3(
      0,
      spritBaseY + Math.sin(spritPitch) * bowspritTotalLen * frac,
      spritBaseZ - Math.cos(spritPitch) * bowspritTotalLen * frac
    );

  // Main thick bowsprit spar (0..0.68) + thinner jibboom spar (0.58..1.0)
  // Negative rotateX tilts +Y axis UP and FORWARD (-Z) to match spritPoint exactly!
  const spStart = spritPoint(0);
  const spMid = spritPoint(0.68);
  const spTip = spritPoint(1.0);
  const mainSpritLen = spStart.distanceTo(spMid);
  const mainSpritGeo = new THREE.CylinderGeometry(0.14, 0.26, mainSpritLen, 8);
  mainSpritGeo.rotateX(-(Math.PI / 2 - spritPitch));
  mainSpritGeo.translate(0, (spStart.y + spMid.y) * 0.5, (spStart.z + spMid.z) * 0.5);
  mastParts.push(mainSpritGeo);

  const jibStart = spritPoint(0.58);
  const jibBoomLen = jibStart.distanceTo(spTip);
  const jibBoomGeo = new THREE.CylinderGeometry(0.065, 0.125, jibBoomLen, 8);
  jibBoomGeo.rotateX(-(Math.PI / 2 - spritPitch));
  jibBoomGeo.translate(0, (jibStart.y + spTip.y) * 0.5 + 0.05, (jibStart.z + spTip.z) * 0.5);
  mastParts.push(jibBoomGeo);

  // Gammoning iron straps + Dolphin striker martingale spar
  for (let gb = 0; gb < 2; gb++) {
    const gp = spritPoint(0.18 + gb * 0.14);
    pushTransformed(ironParts, new THREE.TorusGeometry(0.24 - gb * 0.03, 0.04, 5, 10), [gp.x, gp.y, gp.z], [-spritPitch, 0, 0]);
  }
  const strikerTop = spritPoint(0.62);
  pushTransformed(mastParts, new THREE.CylinderGeometry(0.04, 0.06, 1.35, 6), [0, strikerTop.y - 0.68, strikerTop.z]);
  add3DRope(ropeParts, [0, strikerTop.y - 1.32, strikerTop.z], [0, H * 0.36, -L * 0.53], 0.035);
  add3DRope(ropeParts, [0, strikerTop.y - 1.32, strikerTop.z], [spTip.x, spTip.y, spTip.z], 0.035);

  const spritYardPos = spritPoint(0.52);
  const spritYard = createTaperedYardGeometry();
  spritYard.scale(W * 0.68, 1, 1);
  spritYard.translate(0, spritYardPos.y - 0.14, spritYardPos.z);
  mastParts.push(spritYard);

  // Iconic AC4 Jackdaw & Man-o'-War forward flying jibboom spritsail yard & beakhead grating planks
  const sails: { mesh: THREE.Mesh; furledMesh?: THREE.Mesh; baseScaleY: number; baseZ: number }[] = [];
  if (isJackdaw || isManOWar) {
    const flyYardPos = spritPoint(0.84);
    const flyYard = createTaperedYardGeometry();
    flyYard.scale(W * (isManOWar ? 0.52 : 0.42), 0.84, 0.84);
    flyYard.translate(0, flyYardPos.y - 0.10, flyYardPos.z);
    mastParts.push(flyYard);

    for (let g = 0; g < 5; g++) {
      const gf = g / 4;
      const gxSpan = THREE.MathUtils.lerp(0.55, W * 0.46, gf);
      const gy = THREE.MathUtils.lerp(H * 0.69, H * 0.72, gf);
      const gz = THREE.MathUtils.lerp(-L * 0.54, -L * 0.43, gf);
      pushTransformed(oakParts, new THREE.BoxGeometry(gxSpan, 0.06, 0.14), [0, gy, gz]);
    }
  }

  // Gilded cutwater knee & royal bow shield (for Man-o'-War & Golden Elite Jackdaw prow!)
  if (isManOWar || isJackdaw) {
    const goldCutShape = new THREE.Shape();
    goldCutShape.moveTo(-L * 0.45, -H * 0.36);
    goldCutShape.lineTo(-L * 0.52, -H * 0.08);
    goldCutShape.quadraticCurveTo(-L * 0.60, H * 0.34, -L * 0.62, H * 0.94);
    goldCutShape.lineTo(-L * 0.56, H * 0.96);
    goldCutShape.quadraticCurveTo(-L * 0.54, H * 0.42, -L * 0.48, 0);
    goldCutShape.closePath();
    const goldCutGeo = new THREE.ExtrudeGeometry(goldCutShape, { depth: isJackdaw ? 0.28 : 0.36, bevelEnabled: true, bevelThickness: 0.045, bevelSize: 0.038, bevelSegments: 2 });
    goldCutGeo.translate(0, 0, isJackdaw ? -0.14 : -0.18);
    goldCutGeo.rotateY(-Math.PI / 2);
    trimParts.push(goldCutGeo);
  }

  // Signature 1st-Rate Man-o'-War Spritsail Topmast + Round Fighting Top + Double Spritsails
  if (isManOWar) {
    const spTopBase = spritPoint(0.84);
    const spTopH = H * 0.76;
    pushTransformed(mastParts, new THREE.CylinderGeometry(0.065, 0.11, spTopH, 7), [0, spTopBase.y + spTopH * 0.5, spTopBase.z]);
    // Round golden-rimmed crow's nest platform perched on the bowsprit tip
    pushTransformed(oakParts, new THREE.CylinderGeometry(0.64, 0.46, 0.18, 10), [0, spTopBase.y + 0.12, spTopBase.z]);
    pushTransformed(trimParts, new THREE.TorusGeometry(0.62, 0.055, 5, 12), [0, spTopBase.y + 0.24, spTopBase.z], [Math.PI / 2, 0, 0]);
    pushTransformed(trimParts, new THREE.CylinderGeometry(0.42, 0.32, 0.22, 8), [0, H * 0.86, -L * 0.46], [Math.PI / 2, 0, 0]);

    // Upper spritsail topsail yard + deployed spritsail topsail (matches Image 2!)
    const spTopYardPos = new THREE.Vector3(0, spTopBase.y + spTopH * 0.76, spTopBase.z);
    const spTopYard = createTaperedYardGeometry();
    spTopYard.scale(W * 0.40, 0.75, 0.75);
    spTopYard.translate(0, spTopYardPos.y, spTopYardPos.z - 0.12);
    mastParts.push(spTopYard);
    const spTopSailGeo = regGeo(createBillowingSailGeometry(W * 0.36, spTopH * 0.48));
    const spTopSailMesh = new THREE.Mesh(spTopSailGeo, plainSailMat);
    spTopSailMesh.position.set(0, spTopYardPos.y, spTopYardPos.z - 0.14);
    root.add(spTopSailMesh);
    const spTopFurledMesh = new THREE.Mesh(regGeo(createFurledSailGeometry(W * 0.36, 0.14)), plainSailMat);
    spTopFurledMesh.position.copy(spTopSailMesh.position);
    spTopFurledMesh.visible = false;
    root.add(spTopFurledMesh);
    sails.push({ mesh: spTopSailMesh, furledMesh: spTopFurledMesh, baseScaleY: 1, baseZ: spTopSailMesh.position.z });

    // Deployed square spritsail canvas hanging beneath bowsprit yard
    const spSailGeo = regGeo(createBillowingSailGeometry(W * 0.58, H * 0.46));
    const spSailMesh = new THREE.Mesh(spSailGeo, plainSailMat);
    spSailMesh.position.set(0, spritYardPos.y - 0.14, spritYardPos.z - 0.04);
    spSailMesh.rotation.x = 0.12;
    root.add(spSailMesh);
    const spFurledGeo = regGeo(createFurledSailGeometry(W * 0.58, 0.18));
    const spFurledMesh = new THREE.Mesh(spFurledGeo, plainSailMat);
    spFurledMesh.position.copy(spSailMesh.position);
    spFurledMesh.visible = false;
    root.add(spFurledMesh);
    sails.push({ mesh: spSailMesh, furledMesh: spFurledMesh, baseScaleY: 1, baseZ: spSailMesh.position.z });
  }

  // Swept Curved Bow Headrails + Cheek Knees + Admiralty Iron Anchors
  [-1, 1].forEach((side) => {
    const headRailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.18, H * 0.78, -L * 0.56),
      new THREE.Vector3(side * W * 0.19, H * 0.85, -L * 0.47),
      new THREE.Vector3(side * W * 0.35, H * 0.79, -L * 0.36),
    ]);
    trimParts.push(new THREE.TubeGeometry(headRailCurve, 12, isManOWar || isJackdaw ? 0.12 : 0.078, 5, false));

    if (isManOWar || isJackdaw) {
      const midHeadRail = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.16, H * 0.65, -L * 0.55),
        new THREE.Vector3(side * W * 0.21, H * 0.71, -L * 0.46),
        new THREE.Vector3(side * W * 0.36, H * 0.67, -L * 0.36),
      ]);
      trimParts.push(new THREE.TubeGeometry(midHeadRail, 10, 0.095, 5, false));
    }

    const lowerCheek = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.16, H * 0.54, -L * 0.55),
      new THREE.Vector3(side * W * 0.22, H * 0.58, -L * 0.46),
      new THREE.Vector3(side * W * 0.37, H * 0.56, -L * 0.37),
    ]);
    (isManOWar || isJackdaw ? trimParts : oakParts).push(new THREE.TubeGeometry(lowerCheek, 10, isManOWar || isJackdaw ? 0.11 : 0.09, 5, false));

    const catX = side * W * 0.25;
    const catZ = -L * 0.37;
    const catY = H * 0.68;
    pushTransformed(oakParts, new THREE.BoxGeometry(0.18, 0.18, 1.15), [catX, catY, catZ - 0.25], [0, side * 0.45, 0]);
    const ax = side * (W * 0.36);
    const ay = H * 0.36;
    const az = -L * 0.38;
    pushTransformed(ironParts, new THREE.CylinderGeometry(0.04, 0.05, 1.08, 6), [ax, ay, az]);
    pushTransformed(ironParts, new THREE.BoxGeometry(0.08, 0.08, 0.74), [ax, ay + 0.42, az]);
    pushTransformed(ironParts, new THREE.TorusGeometry(0.32, 0.045, 5, 10, Math.PI), [ax, ay - 0.22, az], [Math.PI, Math.PI / 2, 0]);
    // Cast-iron bow anchor hawse pipe ring
    pushTransformed(ironParts, new THREE.TorusGeometry(0.14, 0.04, 5, 10), [side * (W * 0.24), H * 0.48, -L * 0.44], [0, side * 0.65, 0]);
  });

  // Class-specific sculpted figurehead
  const figStyle: 'jackdaw' | 'lion' | 'blade' | 'skull' | 'dama_negra' | 'serpent' =
    spec.id === 'brig_jackdaw'
      ? 'jackdaw'
      : isImpoluto
      ? 'serpent'
      : isDamaNegra
      ? 'dama_negra'
      : spec.id === 'schooner_black_dragon'
      ? 'blade'
      : spec.emblemSymbol === 'skull'
      ? 'skull'
      : 'lion';
  const figGeo = createFigureheadGeometry(figStyle);
  const figScale = spec.isLegendary ? 1.38 : isJackdaw ? 1.15 : 1.02;
  figGeo.scale(figScale * 0.94, figScale * 1.05, figScale * 1.12);
  figGeo.translate(0, H * 0.68, -L * 0.56);
  trimParts.push(figGeo);

  // Layered 3D swept feathered Jackdaw wings flanking the bird bust prow
  if (isJackdaw) {
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, -0.06);
    wingShape.quadraticCurveTo(0.45, 0.04, 0.96, 0.44);
    wingShape.lineTo(0.76, 0.48);
    wingShape.lineTo(0.88, 0.62);
    wingShape.lineTo(0.62, 0.58);
    wingShape.quadraticCurveTo(0.26, 0.36, -0.06, 0.22);
    wingShape.closePath();

    const wingProto = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.075,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 8,
    });
    wingProto.translate(0, 0, -0.0375);

    [-1, 1].forEach((side) => {
      // Pivot wings sweeping aft (+Z) and slightly outward from the Jackdaw breast
      pushTransformed(
        trimParts,
        wingProto,
        [side * 0.16, H * 0.72, -L * 0.555],
        [-0.08, side < 0 ? Math.PI * 0.40 : Math.PI * 0.60, side * 0.10],
        [side < 0 ? -1.18 : 1.18, 1.12, 1.0]
      );
    });
    wingProto.dispose();

    // Sculpted bronze breast collar beneath beakhead
    pushTransformed(brassParts, new THREE.TorusGeometry(0.26, 0.055, 6, 12), [0, H * 0.63, -L * 0.54], [Math.PI / 2.2, 0, 0]);
  } else if (isImpoluto) {
    // El Impoluto: Twin massive curved crimson-bronze war horns + glowing bow fire braziers
    [-1, 1].forEach((side) => {
      const hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.22, H * 0.74, -L * 0.56),
        new THREE.Vector3(side * 0.85, H * 0.88, -L * 0.60),
        new THREE.Vector3(side * 0.98, H * 1.08, -L * 0.65),
      ]);
      trimParts.push(new THREE.TubeGeometry(hornCurve, 10, 0.13, 6, false));

      // Blazing forged-iron bow braziers flanking the beakhead
      const bx = side * W * 0.26;
      const by = H * 0.88;
      const bz = -L * 0.48;
      pushTransformed(ironParts, new THREE.CylinderGeometry(0.26, 0.15, 0.34, 7), [bx, by, bz]);
      pushTransformed(brazierGlowParts, new THREE.DodecahedronGeometry(0.23, 0), [bx, by + 0.24, bz]);
    });
  } else if (isDamaNegra) {
    // La Dama Negra: Sweeping golden mourning-angel wings & gilded halo behind veiled prow
    pushTransformed(trimParts, new THREE.TorusGeometry(0.46, 0.075, 6, 16), [0, H * 0.84, -L * 0.56], [0.22, 0, 0]);
    [-1, 1].forEach((side) => {
      const angelWing = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.22, H * 0.74, -L * 0.56),
        new THREE.Vector3(side * W * 0.24, H * 0.94, -L * 0.48),
        new THREE.Vector3(side * W * 0.36, H * 0.88, -L * 0.38),
      ]);
      trimParts.push(new THREE.TubeGeometry(angelWing, 12, 0.14, 6, false));
    });
  } else if (isHmsPrince || isRoyalSovereign || isHmsFearless) {
    // Royal Navy Lion / Gryphon gilded mane collar, crown & heraldic shield
    pushTransformed(brassParts, new THREE.TorusGeometry(0.42, 0.095, 6, 12), [0, H * 0.68, -L * 0.565], [Math.PI / 2.2, 0, 0]);
    if (isRoyalSovereign || isHmsPrince) {
      pushTransformed(trimParts, new THREE.CylinderGeometry(0.28, 0.22, 0.24, 8), [0, H * 0.90, -L * 0.57]);
    }
    if (isHmsFearless) {
      // Swept crimson-bronze battle wings flanking the prow lion
      [-1, 1].forEach((side) => {
        pushTransformed(crimsonParts, new THREE.BoxGeometry(0.12, 0.72, 1.35), [side * 0.36, H * 0.78, -L * 0.53], [0.26, side * 0.24, side * -0.18]);
      });
    }
  } else if (isQueenAnne) {
    // Blackbeard's flaming iron bowsprit fire pot
    const qPot = spritPoint(0.55);
    pushTransformed(ironParts, new THREE.CylinderGeometry(0.26, 0.16, 0.32, 7), [0, qPot.y + 0.28, qPot.z]);
    pushTransformed(brazierGlowParts, new THREE.DodecahedronGeometry(0.22, 0), [0, qPot.y + 0.52, qPot.z]);
  }

  if (spec.hasRam) {
    const isHeavyWarRam = isImpoluto || isHmsFearless || isStormFortress;
    ironParts.push(createIronRamGeometry(L, W, H, isHeavyWarRam));

    if (isJackdaw || isHeavyWarRam) {
      // Riveted steel/bronze cheek braces straddling both sides of the prow cutwater
      [-1, 1].forEach((side) => {
        pushTransformed(
          ironParts,
          new THREE.BoxGeometry(isHeavyWarRam ? 0.17 : 0.11, H * (isHeavyWarRam ? 0.54 : 0.46), L * (isHeavyWarRam ? 0.17 : 0.13)),
          [side * (W * 0.095), H * 0.14, -L * (isHeavyWarRam ? 0.54 : 0.52)],
          [0.34, side * -0.14, 0]
        );
        // Brass/bronze rivet heads along the cheek plate
        for (let rv = 0; rv < 3; rv++) {
          pushTransformed(
            brassParts,
            new THREE.CylinderGeometry(0.042, 0.042, 0.06, 6),
            [side * (W * 0.112), H * (0.04 + rv * 0.12), -L * (0.51 + rv * 0.03)],
            [0, 0, Math.PI / 2]
          );
        }
      });

      // Secondary lower underwater ram spur bracing the main blade
      const spurReach = isImpoluto ? 0.69 : 0.62;
      const spurShape = new THREE.Shape();
      spurShape.moveTo(-L * 0.44, -H * 0.42);
      spurShape.lineTo(-L * spurReach, -H * 0.30);
      spurShape.lineTo(-L * (spurReach - 0.03), -H * 0.16);
      spurShape.lineTo(-L * 0.46, -H * 0.24);
      spurShape.closePath();
      const spurGeo = new THREE.ExtrudeGeometry(spurShape, {
        depth: W * (isHeavyWarRam ? 0.13 : 0.10),
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 2,
      });
      spurGeo.translate(0, 0, -W * (isHeavyWarRam ? 0.065 : 0.05));
      spurGeo.rotateY(-Math.PI / 2);
      ironParts.push(spurGeo);
    }
  }

  if (brazierGlowParts.length > 0) {
    const brazierMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xffb347,
        emissive: 0xff5a1f,
        emissiveIntensity: 0.95,
        roughness: 0.35,
      })
    );
    lanternMats.push(brazierMat);
    root.add(new THREE.Mesh(regGeo(mergeSafe(brazierGlowParts)), brazierMat));
  }

  // 7. Authentic AC4 Deck Props (Longboat + Oars, Slatted Hatches, Bell, Cannonball Pyramids, Helm Wheel, Binnacle)
  const boatLen = L * 0.19;
  const boatW = W * 0.24;
  const midSec = sampleHullSection(0.45, L, W, H, poopStartT, poopRise);
  const boatHull = createLoftedHullGeometry(boatLen, boatW, 0.66, 0x6f4a2a, 0x996d40, 0.9, 0, 0.12);
  boatHull.translate(0, midSec.deckY + 0.44, midSec.z);
  oakParts.push(boatHull);
  pushTransformed(oakParts, new THREE.BoxGeometry(boatW * 0.78, 0.06, 0.22), [0, midSec.deckY + 0.62, midSec.z - boatLen * 0.16]);
  pushTransformed(oakParts, new THREE.BoxGeometry(boatW * 0.78, 0.06, 0.22), [0, midSec.deckY + 0.62, midSec.z + boatLen * 0.16]);
  [-0.22, 0.22].forEach((ox) => {
    pushTransformed(mastParts, new THREE.CylinderGeometry(0.025, 0.03, boatLen * 0.85, 5), [ox, midSec.deckY + 0.67, midSec.z], [Math.PI / 2, 0, 0]);
  });

  const hatchSec = sampleHullSection(0.57, L, W, H, poopStartT, poopRise);
  const hatchW = W * 0.26;
  const hatchL = L * 0.095;
  pushTransformed(oakParts, new THREE.BoxGeometry(hatchW, 0.22, 0.14), [0, hatchSec.deckY + 0.11, hatchSec.z - hatchL * 0.5]);
  pushTransformed(oakParts, new THREE.BoxGeometry(hatchW, 0.22, 0.14), [0, hatchSec.deckY + 0.11, hatchSec.z + hatchL * 0.5]);
  pushTransformed(oakParts, new THREE.BoxGeometry(0.14, 0.22, hatchL), [-hatchW * 0.5, hatchSec.deckY + 0.11, hatchSec.z]);
  pushTransformed(oakParts, new THREE.BoxGeometry(0.14, 0.22, hatchL), [hatchW * 0.5, hatchSec.deckY + 0.11, hatchSec.z]);
  pushTransformed(ironParts, new THREE.BoxGeometry(hatchW * 0.9, 0.05, hatchL * 0.9), [0, hatchSec.deckY + 0.04, hatchSec.z]);
  for (let b = -2; b <= 2; b++) {
    pushTransformed(oakParts, new THREE.BoxGeometry(0.08, 0.06, hatchL * 0.9), [(b / 2.5) * hatchW * 0.45, hatchSec.deckY + 0.18, hatchSec.z]);
    pushTransformed(oakParts, new THREE.BoxGeometry(hatchW * 0.9, 0.05, 0.08), [0, hatchSec.deckY + 0.15, hatchSec.z + (b / 2.5) * hatchL * 0.45]);
  }

  const capstanGeo = new THREE.CylinderGeometry(0.22, 0.30, 0.75, 8);
  capstanGeo.translate(0, hatchSec.deckY + 0.42, hatchSec.z + L * 0.075);
  oakParts.push(capstanGeo);

  const ballProto = new THREE.SphereGeometry(0.085, 6, 5);
  [-1, 1].forEach((side) => {
    const pySec = sampleHullSection(0.41, L, W, H, poopStartT, poopRise);
    const px = side * (pySec.halfW * 0.52);
    const py = pySec.deckY + 0.09;
    const pz = pySec.z;
    pushTransformed(ironParts, ballProto, [px - 0.09, py, pz - 0.09]);
    pushTransformed(ironParts, ballProto, [px + 0.09, py, pz - 0.09]);
    pushTransformed(ironParts, ballProto, [px - 0.09, py, pz + 0.09]);
    pushTransformed(ironParts, ballProto, [px + 0.09, py, pz + 0.09]);
    pushTransformed(ironParts, ballProto, [px, py + 0.13, pz]);
    pushTransformed(ropeParts, new THREE.TorusGeometry(0.22, 0.055, 5, 10), [side * (hatchSec.halfW * 0.48), hatchSec.deckY + 0.06, hatchSec.z + 0.45], [Math.PI / 2, 0, 0]);

    // Stacked iron-hooped oak powder & provision barrels tucked cleanly on waist deck
    const caskSec = sampleHullSection(0.51, L, W, H, poopStartT, poopRise);
    const cx = side * (caskSec.halfW * 0.64);
    const cy = caskSec.deckY;
    [0, 0.46].forEach((dz) => {
      pushTransformed(oakParts, new THREE.CylinderGeometry(0.20, 0.21, 0.56, 8), [cx, cy + 0.28, caskSec.z + dz]);
      pushTransformed(ironParts, new THREE.TorusGeometry(0.205, 0.018, 4, 10), [cx, cy + 0.16, caskSec.z + dz], [Math.PI / 2, 0, 0]);
      pushTransformed(ironParts, new THREE.TorusGeometry(0.205, 0.018, 4, 10), [cx, cy + 0.40, caskSec.z + dz], [Math.PI / 2, 0, 0]);
    });
    // Belaying pin fife rail stanchion near waist
    pushTransformed(oakParts, new THREE.BoxGeometry(0.14, 0.42, 0.85), [side * (caskSec.halfW * 0.56), cy + 0.21, caskSec.z - 0.85]);
    for (let bp = -1; bp <= 1; bp++) {
      pushTransformed(brassParts, new THREE.CylinderGeometry(0.025, 0.02, 0.22, 5), [side * (caskSec.halfW * 0.56), cy + 0.46, caskSec.z - 0.85 + bp * 0.26]);
    }
  });
  ballProto.dispose();

  const bellSec = sampleHullSection(0.24, L, W, H, poopStartT, poopRise);
  const bellY = bellSec.gunwaleY + 0.02;
  pushTransformed(oakParts, new THREE.BoxGeometry(0.08, 0.58, 0.08), [-0.24, bellY + 0.28, bellSec.z]);
  pushTransformed(oakParts, new THREE.BoxGeometry(0.08, 0.58, 0.08), [0.24, bellY + 0.28, bellSec.z]);
  pushTransformed(oakParts, new THREE.BoxGeometry(0.62, 0.10, 0.18), [0, bellY + 0.58, bellSec.z]);
  pushTransformed(brassParts, new THREE.ConeGeometry(0.14, 0.22, 8), [0, bellY + 0.36, bellSec.z]);

  const wheelSec = sampleHullSection(0.75, L, W, H, poopStartT, poopRise);
  const wheelY = wheelSec.gunwaleY + 0.68;
  const wheelZ = wheelSec.z + sternRakeZAt(0.75, wheelY, wheelSec.keelY);
  pushTransformed(oakParts, new THREE.TorusGeometry(0.46, 0.055, 6, 14), [0, wheelY, wheelZ]);
  if (isJackdaw) {
    // Iconic AC4 double-rim oak & brass helm wheel with 8 brass-tipped spokes
    pushTransformed(brassParts, new THREE.TorusGeometry(0.32, 0.036, 6, 14), [0, wheelY, wheelZ]);
    pushTransformed(brassParts, new THREE.TorusGeometry(0.46, 0.025, 5, 14), [0, wheelY, wheelZ + 0.055]);
    // Twin brass compass binnacles flanking the helm pedestal
    [-0.58, 0.58].forEach((bx) => {
      pushTransformed(oakParts, new THREE.BoxGeometry(0.24, 0.54, 0.22), [bx, wheelY - 0.38, wheelZ - 0.36]);
      pushTransformed(brassParts, new THREE.CylinderGeometry(0.10, 0.11, 0.16, 8), [bx, wheelY - 0.05, wheelZ - 0.36]);
      pushTransformed(brassParts, new THREE.SphereGeometry(0.08, 7, 5), [bx, wheelY + 0.04, wheelZ - 0.36]);
    });
    for (let sp = 0; sp < 4; sp++) {
      const ang = (sp * Math.PI) / 4;
      pushTransformed(oakParts, new THREE.CylinderGeometry(0.026, 0.026, 1.16, 5), [0, wheelY, wheelZ], [0, 0, ang]);
      [-0.58, 0.58].forEach((sr) => {
        pushTransformed(brassParts, new THREE.SphereGeometry(0.04, 5, 5), [-Math.sin(ang) * sr, wheelY + Math.cos(ang) * sr, wheelZ]);
      });
    }

    // Centerpiece Captain's Cabin Skylight directly behind the helm (chase-camera focal point!)
    const skySec = sampleHullSection(0.86, L, W, H, poopStartT, poopRise);
    const skyY = skySec.gunwaleY + 0.08;
    const skyZ = skySec.z + sternRakeZAt(0.86, skyY, skySec.keelY);
    const skyW = W * 0.34;
    const skyL = L * 0.095;
    pushTransformed(oakParts, new THREE.BoxGeometry(skyW, 0.28, skyL), [0, skyY + 0.10, skyZ]);
    pushTransformed(brassParts, new THREE.BoxGeometry(skyW + 0.08, 0.06, 0.10), [0, skyY + 0.36, skyZ]);
    // Sloped leaded glass panes
    if (cabinWinMat) {
      const skyGlassParts: THREE.BufferGeometry[] = [];
      [-1, 1].forEach((side) => {
        pushTransformed(
          skyGlassParts,
          new THREE.BoxGeometry(skyW * 0.48, 0.05, skyL * 0.90),
          [side * skyW * 0.22, skyY + 0.29, skyZ],
          [0, 0, side * -0.32]
        );
        for (let m = -1; m <= 1; m++) {
          pushTransformed(
            brassParts,
            new THREE.BoxGeometry(skyW * 0.50, 0.07, 0.045),
            [side * skyW * 0.22, skyY + 0.30, skyZ + m * skyL * 0.28],
            [0, 0, side * -0.32]
          );
        }
      });
      root.add(new THREE.Mesh(regGeo(mergeSafe(skyGlassParts)), cabinWinMat));
    }
  } else {
    pushTransformed(oakParts, new THREE.BoxGeometry(0.32, 0.56, 0.26), [0, wheelY - 0.36, wheelZ - 0.42]);
    pushTransformed(brassParts, new THREE.CylinderGeometry(0.11, 0.12, 0.16, 8), [0, wheelY - 0.04, wheelZ - 0.42]);
    for (let sp = 0; sp < 4; sp++) {
      const ang = (sp * Math.PI) / 4;
      pushTransformed(oakParts, new THREE.CylinderGeometry(0.025, 0.025, 1.08, 5), [0, wheelY, wheelZ], [0, 0, ang]);
      [-0.54, 0.54].forEach((sr) => {
        pushTransformed(brassParts, new THREE.SphereGeometry(0.036, 5, 5), [-Math.sin(ang) * sr, wheelY + Math.cos(ang) * sr, wheelZ]);
      });
    }
  }
  pushTransformed(brassParts, new THREE.CylinderGeometry(0.09, 0.09, 0.32, 8), [0, wheelY, wheelZ], [Math.PI / 2, 0, 0]);
  pushTransformed(oakParts, new THREE.BoxGeometry(0.16, 0.72, 0.16), [0, wheelY - 0.36, wheelZ + 0.16]);

  // 8. Complete Authentic Black Flag Naval Ordnance (Blackened Cast-Iron Cannons + Crimson Gunport Lids!)
  const portMuzzles: THREE.Vector3[] = [];
  const starboardMuzzles: THREE.Vector3[] = [];
  const bowMuzzles: THREE.Vector3[] = [];
  const sternMuzzles: THREE.Vector3[] = [];
  const swivelMuzzles: THREE.Vector3[] = [];
  const mortarMuzzles: THREE.Vector3[] = [];

  const upperCannonProto = createCannonBarrelGeometry(1.62, 0.14);
  const lowerCannonProto = createCannonBarrelGeometry(1.52, 0.135);
  const carriageProto = new THREE.BoxGeometry(0.80, 0.32, 0.46);
  const wheelProto = new THREE.CylinderGeometry(0.14, 0.14, 0.08, 8);
  const portFrameProto = new THREE.BoxGeometry(0.22, 0.56, 0.58);
  const portLidProto = new THREE.BoxGeometry(0.08, 0.48, 0.52);

  const hullOuterXAtRatio = (sec: HullSection, hRatio: number): number => {
    const cosA = Math.pow(Math.max(0.001, 1.0 - hRatio), 1.0 / 0.84);
    const sinA = Math.sqrt(Math.max(0, 1.0 - cosA * cosA));
    const tumble = sinA > 0.68 ? 1.0 - (sinA - 0.68) * 0.46 : 1.0;
    return sec.halfW * sinA * tumble;
  };

  // 8a. Upper Weather-Deck Broadsides
  const pairs = spec.cannonPairsPerSide;
  const tStartGun = 0.24;
  const tEndGun = 0.66;
  for (let i = 0; i < pairs; i++) {
    const gt = pairs > 1 ? THREE.MathUtils.lerp(tStartGun, tEndGun, i / (pairs - 1)) : 0.45;
    const sec = sampleHullSection(gt, L, W, H, poopStartT, poopRise);
    const yPos = Math.max(sec.deckY + 0.46, sec.gunwaleY - 0.10);
    const outerX = hullOuterXAtRatio(sec, 0.94);

    [-1, 1].forEach((side) => {
      const barrelX = side * (outerX - 0.06);
      const carX = side * (outerX - 0.54);
      const rotZ = side < 0 ? Math.PI / 2 : -Math.PI / 2;

      pushTransformed(ironParts, upperCannonProto, [barrelX, yPos, sec.z], [0, 0, rotZ]);
      pushTransformed(crimsonParts, carriageProto, [carX, yPos - 0.16, sec.z]);
      pushTransformed(ironParts, wheelProto, [carX - side * 0.24, yPos - 0.30, sec.z - 0.24], [Math.PI / 2, 0, 0]);
      pushTransformed(ironParts, wheelProto, [carX - side * 0.24, yPos - 0.30, sec.z + 0.24], [Math.PI / 2, 0, 0]);
      pushTransformed(oakParts, portFrameProto, [side * outerX, yPos, sec.z]);

      const muzzle = new THREE.Vector3(barrelX + side * 0.90, yPos, sec.z);
      if (side < 0) portMuzzles.push(muzzle);
      else starboardMuzzles.push(muzzle);
    });
  }

  // 8b. Lower Gun-Deck Tiers with iconic blood-red open hinged lids!
  const extraTiers: number[] = isManOWar
    ? [0.80, 0.64, 0.48]
    : isGalleonOrLeg
    ? [0.76, 0.58]
    : spec.shipClass === 'frigate' || spec.shipClass === 'brig'
    ? [0.74]
    : [];

  extraTiers.forEach((hRatio, tierIdx) => {
    const tierCount = isManOWar ? Math.max(8, pairs - (tierIdx >= 2 ? 1 : 0)) : Math.max(3, pairs - 1 - tierIdx);
    for (let i = 0; i < tierCount; i++) {
      const gt = THREE.MathUtils.lerp(0.22, 0.69, (i + 0.35) / Math.max(1, tierCount - 0.3));
      const sec = sampleHullSection(gt, L, W, H, poopStartT, poopRise);
      const yPos = THREE.MathUtils.lerp(sec.keelY, sec.gunwaleY, hRatio);
      const outerX = hullOuterXAtRatio(sec, hRatio);

      [-1, 1].forEach((side) => {
        pushTransformed(isManOWar || isJackdaw ? trimParts : ironParts, portFrameProto, [side * (outerX - 0.02), yPos, sec.z]);
        // Hinged upward gunport lid painted blood-red on the interior face!
        pushTransformed(
          crimsonParts,
          portLidProto,
          [side * (outerX + 0.24), yPos + 0.34, sec.z],
          [0, 0, side * 0.95]
        );
        pushTransformed(
          ironParts,
          lowerCannonProto,
          [side * (outerX + 0.08), yPos, sec.z],
          [0, 0, side < 0 ? Math.PI / 2 : -Math.PI / 2]
        );

        const muzzle = new THREE.Vector3(side * (outerX + 0.90), yPos, sec.z);
        if (side < 0) portMuzzles.push(muzzle);
        else starboardMuzzles.push(muzzle);
      });
    }
  });

  upperCannonProto.dispose();
  lowerCannonProto.dispose();
  carriageProto.dispose();
  wheelProto.dispose();
  portFrameProto.dispose();
  portLidProto.dispose();

  // 8c. Swivel Guns on rail forks
  const swivelProto = createCannonBarrelGeometry(0.90, 0.082);
  const swivelForkProto = new THREE.CylinderGeometry(0.05, 0.07, 0.42, 6);
  const swivelTs = isSchooner ? [0.20, 0.78] : [0.17, 0.24, 0.75, 0.84];
  swivelTs.forEach((st) => {
    const sec = sampleHullSection(st, L, W, H, poopStartT, poopRise);
    const railY = sec.gunwaleY + 0.16;
    const rx = sec.halfW * 0.88;
    const rz = sec.z + sternRakeZAt(st, railY, sec.keelY);

    [-1, 1].forEach((side) => {
      pushTransformed(ironParts, swivelForkProto, [side * rx, railY + 0.16, rz]);
      pushTransformed(
        brassParts,
        swivelProto,
        [side * (rx + 0.06), railY + 0.36, rz],
        [0, 0, side < 0 ? Math.PI / 2.2 : -Math.PI / 2.2]
      );
      swivelMuzzles.push(new THREE.Vector3(side * (rx + 0.52), railY + 0.42, rz));
    });
  });
  swivelProto.dispose();
  swivelForkProto.dispose();

  // 8d. Bow Chaser Heavy Cannons
  const heavySec = sampleHullSection(0.13, L, W, H, poopStartT, poopRise);
  const heavyProto = createCannonBarrelGeometry(1.78, 0.155);
  const bowOffsets =
    spec.shipClass === 'frigate' || isGalleonOrLeg
      ? [-heavySec.halfW * 0.52, -heavySec.halfW * 0.22, heavySec.halfW * 0.22, heavySec.halfW * 0.52]
      : [-heavySec.halfW * 0.36, heavySec.halfW * 0.36];

  bowOffsets.forEach((bx) => {
    const by = heavySec.gunwaleY + 0.18;
    pushTransformed(ironParts, heavyProto, [bx, by, heavySec.z - 0.15], [-Math.PI / 2, 0, 0]);
    pushTransformed(crimsonParts, new THREE.BoxGeometry(0.42, 0.26, 0.72), [bx, by - 0.16, heavySec.z + 0.18]);
    bowMuzzles.push(new THREE.Vector3(bx, by, heavySec.z - 1.05));
  });
  heavyProto.dispose();

  // 8e. Stern Chase Cannons below the raked cabin windows
  const sternChaseProto = createCannonBarrelGeometry(1.45, 0.13);
  [-sternSpanW * 0.26, sternSpanW * 0.26].forEach((sx) => {
    const sy = sillY - 0.32;
    const sz = winZAt(sy);
    pushTransformed(ironParts, sternChaseProto, [sx, sy, sz], [Math.PI / 2, 0, 0]);
    pushTransformed(ironParts, new THREE.BoxGeometry(0.44, 0.44, 0.22), [sx, sy, sz - 0.06]);
    sternMuzzles.push(new THREE.Vector3(sx, sy, sz + 0.78));
  });
  sternChaseProto.dispose();

  // 8f. Heavy Cast-Iron Deck Mortar(s)
  const mortarSec = sampleHullSection(0.37, L, W, H, poopStartT, poopRise);
  const mortarY = mortarSec.deckY + 0.24;
  const mortarGeo = createMortarBarrelGeometry(1.25);
  const mortarOffsets = isGalleonOrLeg || isJackdaw ? [-0.95, 0.95] : [0];

  mortarOffsets.forEach((mx) => {
    pushTransformed(oakParts, new THREE.CylinderGeometry(0.68, 0.80, 0.36, 10), [mx, mortarY, mortarSec.z]);
    if (isJackdaw) {
      // Iconic crimson-lined recessed waist mortar pit coaming
      pushTransformed(crimsonParts, new THREE.TorusGeometry(0.64, 0.075, 6, 14), [mx, mortarY + 0.14, mortarSec.z], [Math.PI / 2, 0, 0]);
    }
    pushTransformed(brassParts, new THREE.TorusGeometry(0.66, 0.06, 6, 14), [mx, mortarY + 0.16, mortarSec.z], [Math.PI / 2, 0, 0]);
    pushTransformed(ironParts, mortarGeo, [mx, mortarY + 0.42, mortarSec.z], [-Math.PI / 4, 0, 0]);
    mortarMuzzles.push(new THREE.Vector3(mx, mortarY + 0.98, mortarSec.z - 0.3));
  });
  mortarGeo.dispose();
  const mortarMuzzle = mortarMuzzles[0];

  // 9. Authentic AC4 Raked Masts, 3/4-Tier Square Rig + Furled Rolls + Exact Forestay Jibs!
  const mastRake = isSchooner ? 0.085 : spec.shipClass === 'brig' ? 0.06 : 0.045;
  const mastConfigs =
    spec.mastCount === 3
      ? isManOWar
        ? [
            { t: 0.23, h: L * 0.86, w: W * 1.54, isMain: false, isMizzen: false },
            { t: 0.50, h: L * 1.08, w: W * 1.92, isMain: true, isMizzen: false },
            { t: 0.78, h: L * 0.82, w: W * 1.36, isMain: false, isMizzen: true },
          ]
        : [
            { t: 0.24, h: L * 0.70, w: W * 1.46, isMain: false, isMizzen: false },
            { t: 0.50, h: L * 0.90, w: W * 1.82, isMain: true, isMizzen: false },
            { t: 0.77, h: L * 0.68, w: W * 1.28, isMain: false, isMizzen: true },
          ]
      : isJackdaw
      ? [
          { t: 0.27, h: L * 0.96, w: W * 1.66, isMain: false, isMizzen: false },
          { t: 0.61, h: L * 1.06, w: W * 1.88, isMain: true, isMizzen: false },
        ]
      : [
          { t: 0.29, h: L * 0.76, w: W * 1.58, isMain: false, isMizzen: false },
          { t: 0.60, h: L * 0.90, w: W * 1.86, isMain: true, isMizzen: false },
        ];

  const mastPoint = (baseZ: number, baseY: number, distUp: number): THREE.Vector3 =>
    new THREE.Vector3(0, baseY + Math.cos(mastRake) * distUp, baseZ + Math.sin(mastRake) * distUp);

  let highestMastTop = new THREE.Vector3(0, 16, 0);
  const yardProto = createTaperedYardGeometry();
  const deadeyeProto = new THREE.CylinderGeometry(0.085, 0.085, 0.07, 6);
  const riggingPts: number[] = [];
  const pushRatline = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number) => {
    riggingPts.push(x1, y1, z1, x2, y2, z2);
  };

  const mastHeads: { top: THREE.Vector3; mid: THREE.Vector3; z: number; baseY: number }[] = [];

  mastConfigs.forEach((mc, idx) => {
    const mSec = sampleHullSection(mc.t, L, W, H, poopStartT, poopRise);
    const baseZ = mSec.z;
    const baseY = mc.t >= poopStartT ? mSec.gunwaleY - 0.05 : mSec.deckY;

    const lowerLen = mc.h * 0.48;
    const midLen = mc.h * 0.30;
    const topLen = mc.h * 0.24;

    const pBase = mastPoint(baseZ, baseY, 0);
    const pLowerTop = mastPoint(baseZ, baseY, lowerLen);
    const pMidTop = mastPoint(baseZ, baseY, lowerLen + midLen);
    const pMastTop = mastPoint(baseZ, baseY, mc.h);

    mastHeads.push({ top: pMastTop, mid: pLowerTop, z: baseZ, baseY });

    // Lower Mast + Iron Mast Hoops + Collar
    const lowerMid = new THREE.Vector3().lerpVectors(pBase, pLowerTop, 0.5);
    pushTransformed(mastParts, new THREE.CylinderGeometry(0.19, 0.29, lowerLen, 8), [lowerMid.x, lowerMid.y, lowerMid.z], [mastRake, 0, 0]);
    pushTransformed(oakParts, new THREE.TorusGeometry(0.32, 0.07, 5, 10), [0, baseY + 0.08, baseZ], [Math.PI / 2, 0, 0]);
    for (let b = 0.25; b <= 0.85; b += 0.3) {
      const bp = mastPoint(baseZ, baseY, lowerLen * b);
      pushTransformed(ironParts, new THREE.CylinderGeometry(0.25, 0.25, 0.14, 8), [bp.x, bp.y, bp.z], [mastRake, 0, 0]);
    }

    // Topmast + Topgallant Mast
    const midCenter = new THREE.Vector3().lerpVectors(pLowerTop, pMidTop, 0.5);
    pushTransformed(mastParts, new THREE.CylinderGeometry(0.11, 0.17, midLen * 1.12, 8), [midCenter.x, midCenter.y, midCenter.z - 0.09], [mastRake, 0, 0]);
    const topCenter = new THREE.Vector3().lerpVectors(pMidTop, pMastTop, 0.5);
    pushTransformed(mastParts, new THREE.CylinderGeometry(0.055, 0.10, topLen * 1.12, 8), [topCenter.x, topCenter.y, topCenter.z - 0.14], [mastRake, 0, 0]);

    // Planked Wooden Fighting Top (Crow's Nest) with Railing
    const nestR = mc.isMain ? 0.86 : 0.66;
    pushTransformed(oakParts, new THREE.CylinderGeometry(nestR, nestR * 0.72, 0.28, 10), [0, pLowerTop.y - 0.10, pLowerTop.z]);
    pushTransformed(oakParts, new THREE.TorusGeometry(nestR * 0.96, 0.055, 5, 12), [0, pLowerTop.y + 0.34, pLowerTop.z], [Math.PI / 2, 0, 0]);
    for (let r = 0; r < 6; r++) {
      const ang = (r / 6) * Math.PI * 2;
      pushTransformed(oakParts, new THREE.CylinderGeometry(0.03, 0.03, 0.36, 5), [Math.cos(ang) * nestR * 0.94, pLowerTop.y + 0.16, pLowerTop.z + Math.sin(ang) * nestR * 0.94]);
    }
    // Upper crosstrees cap
    pushTransformed(oakParts, new THREE.BoxGeometry(0.68, 0.14, 0.42), [0, pMidTop.y, pMidTop.z - 0.1]);

    // Chainwales, Deadeyes, Volumetric 3D Shrouds & Ratlines
    const chainX = mSec.halfW * 0.96;
    const chainY = mSec.gunwaleY - 0.12;
    [-1, 1].forEach((side) => {
      pushTransformed(oakParts, new THREE.BoxGeometry(0.32, 0.12, 2.3), [side * chainX, chainY, baseZ + 0.45]);
      const shroudXs: number[] = [];
      const shroudZs: number[] = [];
      for (let s = -1; s <= 1; s++) {
        const sx = side * (chainX + 0.12);
        const sz = baseZ + s * 0.88 + 0.38;
        shroudXs.push(sx);
        shroudZs.push(sz);
        pushTransformed(oakParts, deadeyeProto, [sx, chainY + 0.12, sz], [0, 0, Math.PI / 2]);
        add3DRope(ropeParts, [side * 0.36, pLowerTop.y - 0.14, pLowerTop.z], [sx, chainY + 0.14, sz], 0.042);
        add3DRope(ropeParts, [side * 0.12, pMidTop.y, pMidTop.z - 0.1], [side * nestR * 0.9, pLowerTop.y, pLowerTop.z + s * 0.28], 0.030);
      }
      const rungSteps = 9;
      for (let r = 1; r < rungSteps; r++) {
        const frac = r / rungSteps;
        const ry = THREE.MathUtils.lerp(chainY + 0.3, pLowerTop.y - 0.4, frac);
        const rxFront = THREE.MathUtils.lerp(shroudXs[0], side * 0.36, frac);
        const rzFront = THREE.MathUtils.lerp(shroudZs[0], pLowerTop.z - 0.22, frac);
        const rxBack = THREE.MathUtils.lerp(shroudXs[2], side * 0.36, frac);
        const rzBack = THREE.MathUtils.lerp(shroudZs[2], pLowerTop.z + 0.22, frac);
        pushRatline(rxFront, ry, rzFront, rxBack, ry, rzBack);
      }
    });

    // Exact Forestay Jib Sails & Inter-Mast Staysails
    if (idx === 0) {
      const outerTack = spritPoint(0.96);
      const midTack = spritPoint(0.74);
      const innerTack = spritPoint(0.48);
      const deckClew = new THREE.Vector3(0, H * 0.88, -L * 0.42);
      const foreRoyalStayPeak = pMastTop.clone().add(new THREE.Vector3(0, -0.35, -0.14));
      const foreTopStayPeak = pMidTop.clone().add(new THREE.Vector3(0, 0.2, -0.14));
      const foreMidStayPeak = pLowerTop.clone().add(new THREE.Vector3(0, 0.15, -0.05));

      add3DRope(ropeParts, [foreTopStayPeak.x, foreTopStayPeak.y, foreTopStayPeak.z], [outerTack.x, outerTack.y, outerTack.z], 0.048);
      add3DRope(ropeParts, [foreMidStayPeak.x, foreMidStayPeak.y, foreMidStayPeak.z], [innerTack.x, innerTack.y, innerTack.z], 0.045);

      if (isJackdaw) {
        add3DRope(ropeParts, [foreRoyalStayPeak.x, foreRoyalStayPeak.y, foreRoyalStayPeak.z], [outerTack.x, outerTack.y, outerTack.z], 0.042);
        const flyingJibGeo = regGeo(
          createExactTriangularSail(outerTack, foreRoyalStayPeak, spritPoint(0.56).add(new THREE.Vector3(0, 0.45, 0)), 0.72)
        );
        const flyingJibMesh = new THREE.Mesh(flyingJibGeo, plainSailMat);
        flyingJibMesh.castShadow = !options.isLowSpec;
        root.add(flyingJibMesh);
        sails.push({ mesh: flyingJibMesh, baseScaleY: 1, baseZ: 0 });

        const midJibGeo = regGeo(
          createExactTriangularSail(midTack, foreTopStayPeak, spritPoint(0.28).add(new THREE.Vector3(0, 0.35, 0)), 0.64)
        );
        const midJibMesh = new THREE.Mesh(midJibGeo, plainSailMat);
        midJibMesh.castShadow = !options.isLowSpec;
        root.add(midJibMesh);
        sails.push({ mesh: midJibMesh, baseScaleY: 1, baseZ: 0 });

        const innerJibGeo = regGeo(
          createExactTriangularSail(innerTack, foreMidStayPeak, deckClew, 0.52)
        );
        const innerJibMesh = new THREE.Mesh(innerJibGeo, plainSailMat);
        innerJibMesh.castShadow = !options.isLowSpec;
        root.add(innerJibMesh);
        sails.push({ mesh: innerJibMesh, baseScaleY: 1, baseZ: 0 });
      } else {
        const outerJibGeo = regGeo(
          createExactTriangularSail(outerTack, foreTopStayPeak, spritPoint(0.32).add(new THREE.Vector3(0, 0.35, 0)), 0.72)
        );
        const outerJibMesh = new THREE.Mesh(outerJibGeo, plainSailMat);
        outerJibMesh.castShadow = !options.isLowSpec;
        root.add(outerJibMesh);
        sails.push({ mesh: outerJibMesh, baseScaleY: 1, baseZ: 0 });

        const innerJibGeo = regGeo(
          createExactTriangularSail(midTack, foreMidStayPeak, deckClew, 0.56)
        );
        const innerJibMesh = new THREE.Mesh(innerJibGeo, plainSailMat);
        innerJibMesh.castShadow = !options.isLowSpec;
        root.add(innerJibMesh);
        sails.push({ mesh: innerJibMesh, baseScaleY: 1, baseZ: 0 });
      }
    } else {
      const prev = mastHeads[idx - 1];
      add3DRope(ropeParts, [pMastTop.x, pMastTop.y - 0.5, pMastTop.z - 0.12], [prev.mid.x, prev.mid.y, prev.mid.z], 0.044);
      add3DRope(ropeParts, [pLowerTop.x, pLowerTop.y + 0.1, pLowerTop.z], [0, prev.baseY + H * 0.5, prev.z + 0.3], 0.040);

      // Sleek inter-mast staysail (plus upper royal staysail on 1st-Rate Man-o'-War!)
      const stayGeo = regGeo(
        createExactTriangularSail(
          new THREE.Vector3(0, prev.mid.y + 0.2, prev.mid.z + 0.35),
          new THREE.Vector3(0, pMidTop.y - 0.2, pMidTop.z - 0.25),
          new THREE.Vector3(0, pLowerTop.y + 0.15, pLowerTop.z - 0.45),
          0.42
        )
      );
      const stayMesh = new THREE.Mesh(stayGeo, plainSailMat);
      root.add(stayMesh);
      sails.push({ mesh: stayMesh, baseScaleY: 1, baseZ: 0 });

      if (isManOWar) {
        const upperStayGeo = regGeo(
          createExactTriangularSail(
            new THREE.Vector3(0, prev.mid.y + (prev.top.y - prev.mid.y) * 0.38, prev.mid.z + 0.22),
            new THREE.Vector3(0, pMastTop.y - 0.5, pMastTop.z - 0.25),
            new THREE.Vector3(0, pMidTop.y + 0.15, pMidTop.z - 0.45),
            0.34
          )
        );
        const upperStayMesh = new THREE.Mesh(upperStayGeo, plainSailMat);
        root.add(upperStayMesh);
        sails.push({ mesh: upperStayMesh, baseScaleY: 1, baseZ: 0 });
      }
    }

    // Aft Gaff Spanker Sail on last mast (plus fore gaff sail on Schooners!)
    if (idx === mastConfigs.length - 1 || (isSchooner && idx === 0)) {
      const boomLen = isSchooner && idx === 0
        ? (mastConfigs[1].t - mc.t) * L * 0.82
        : isJackdaw
        ? Math.max(5.8, sternSec.z - baseZ + 3.6)
        : Math.max(3.6, sternSec.z - baseZ + 2.4);
      const gaffH = lowerLen * (isSchooner ? 0.92 : isJackdaw ? 0.94 : 0.78);
      const mastBot = new THREE.Vector3(0, baseY + (isJackdaw ? 0.95 : 1.15), baseZ + 0.22);
      const mastTop = mastPoint(baseZ, baseY, gaffH).add(new THREE.Vector3(0, 0.25, 0.18));
      const boomEnd = new THREE.Vector3(0, baseY + (isJackdaw ? 1.55 : 1.55), baseZ + boomLen);
      const gaffEnd = new THREE.Vector3(0, mastTop.y + boomLen * (isJackdaw ? 0.42 : 0.34), baseZ + boomLen * 0.86);

      add3DRope(ropeParts, [mastBot.x, mastBot.y, mastBot.z], [boomEnd.x, boomEnd.y, boomEnd.z], 0.085);
      add3DRope(ropeParts, [mastTop.x, mastTop.y, mastTop.z], [gaffEnd.x, gaffEnd.y, gaffEnd.z], 0.075);
      add3DRope(ropeParts, [pLowerTop.x, pLowerTop.y, pLowerTop.z], [gaffEnd.x, gaffEnd.y, gaffEnd.z], 0.028);

      const gaffGeo = regGeo(createGaffSailGeometry(mastBot, mastTop, boomEnd, gaffEnd, 0.78));
      const useEmblemGaff = (isSchooner && idx === mastConfigs.length - 1) || (isJackdaw && idx === mastConfigs.length - 1);
      const gaffMesh = new THREE.Mesh(gaffGeo, useEmblemGaff ? emblemSailMat : plainSailMat);
      root.add(gaffMesh);
      sails.push({ mesh: gaffMesh, baseScaleY: 1, baseZ: 0 });
    }

    if (idx === mastConfigs.length - 1) {
      add3DRope(ropeParts, [pMastTop.x, pMastTop.y - 0.3, pMastTop.z - 0.12], [-sternSec.halfW * 0.56, sternTopY + 0.2, sternTopZ], 0.042);
      add3DRope(ropeParts, [pMastTop.x, pMastTop.y - 0.3, pMastTop.z - 0.12], [sternSec.halfW * 0.56, sternTopY + 0.2, sternTopZ], 0.042);
    }

    if (mc.isMain) {
      highestMastTop = pMastTop.clone().add(new THREE.Vector3(0, 0, -0.14));
    }

    // 3/4-Tier Square Sail Rig helper (Course, Topsail, Topgallant, Royal) + Furled Cloth Roll!
    const addSquareTier = (distUp: number, width: number, height: number, useEmblem: boolean, furledRadius: number) => {
      const yp = mastPoint(baseZ, baseY, distUp);
      const yz = yp.z - 0.24;
      pushTransformed(mastParts, yardProto, [0, yp.y, yz], [0, 0, 0], [width * 1.09, 1, 1]);
      add3DRope(ropeParts, [0, Math.min(pMastTop.y, yp.y + height * 0.85), yp.z], [-width * 0.50, yp.y, yz], 0.032);
      add3DRope(ropeParts, [0, Math.min(pMastTop.y, yp.y + height * 0.85), yp.z], [width * 0.50, yp.y, yz], 0.032);
      // Yardarm footropes
      add3DRope(ropeParts, [-width * 0.46, yp.y, yz], [0, yp.y - 0.28, yz], 0.022);
      add3DRope(ropeParts, [0, yp.y - 0.28, yz], [width * 0.46, yp.y, yz], 0.022);

      const sailGeo = regGeo(createBillowingSailGeometry(width, height, isJackdaw ? 0.56 : 0));
      const sailMesh = new THREE.Mesh(sailGeo, useEmblem ? emblemSailMat : plainSailMat);
      sailMesh.position.set(0, yp.y, yz - 0.05);
      sailMesh.castShadow = !options.isLowSpec;
      root.add(sailMesh);

      const furledGeo = regGeo(createFurledSailGeometry(width, furledRadius));
      const furledMesh = new THREE.Mesh(furledGeo, useEmblem ? emblemSailMat : plainSailMat);
      furledMesh.position.set(0, yp.y, yz - 0.06);
      furledMesh.visible = false;
      root.add(furledMesh);

      sails.push({ mesh: sailMesh, furledMesh, baseScaleY: 1, baseZ: sailMesh.position.z });
    };

    if (isSchooner) {
      // Sleek AC4 Schooner rig: square fore-topsail & topgallant on foremast only
      if (idx === 0) {
        addSquareTier(mc.h * 0.64, mc.w * 0.84, mc.h * 0.24, true, 0.22);
        addSquareTier(mc.h * 0.86, mc.w * 0.58, mc.h * 0.17, false, 0.16);
      }
    } else if (isJackdaw) {
      // Iconic 4-Tier Black & Gold Jackdaw Brig Rig (curved crescent sails on both tall masts!)
      addSquareTier(mc.h * 0.34, mc.w, mc.h * 0.27, false, 0.26);
      addSquareTier(mc.h * 0.56, mc.w * 0.84, mc.h * 0.24, false, 0.22);
      addSquareTier(mc.h * 0.77, mc.w * 0.64, mc.h * 0.20, false, 0.18);
      addSquareTier(mc.h * 0.94, mc.w * 0.44, mc.h * 0.15, false, 0.14);
    } else if (isManOWar) {
      // Towering 1st-Rate 4-Tier Square Rig (Course, Topsail, Topgallant, Royal) matching Image 1 & Image 2!
      if (!mc.isMizzen) {
        // 1. Course Sail
        addSquareTier(mc.h * 0.33, mc.w, mc.h * 0.25, mc.isMain && !isDamaNegra, 0.28);
      }
      // 2. Topsail
      addSquareTier(mc.h * 0.56, mc.w * 0.84, mc.h * 0.22, mc.isMain || (isDamaNegra && idx === 0), 0.24);
      // 3. Topgallant Sail
      addSquareTier(mc.h * 0.77, mc.w * 0.64, mc.h * 0.18, isDamaNegra && mc.isMain, 0.19);
      // 4. Crowning Royal Sail
      addSquareTier(mc.h * 0.94, mc.w * 0.44, mc.h * 0.14, false, 0.14);
    } else {
      // Full iconic AC4 3-tier square rig on Standard Brig, Frigate & Standard Galleon
      if (!mc.isMizzen) {
        addSquareTier(mc.h * 0.40, mc.w, mc.h * 0.30, true, 0.28);
      }
      addSquareTier(mc.h * 0.67, mc.w * 0.82, mc.h * 0.26, mc.isMain && isGalleonOrLeg, 0.24);
      addSquareTier(mc.h * 0.90, mc.w * 0.58, mc.h * 0.19, false, 0.18);
    }
  });
  yardProto.dispose();
  deadeyeProto.dispose();

  // Merge static sub-assemblies by material (high craftsmanship, minimal Android draw calls!)
  if (oakParts.length > 0) {
    const m = new THREE.Mesh(regGeo(mergeSafe(oakParts)), darkOakMat);
    m.castShadow = !options.isLowSpec;
    m.receiveShadow = true;
    root.add(m);
  }
  if (crimsonParts.length > 0) {
    const m = new THREE.Mesh(regGeo(mergeSafe(crimsonParts)), crimsonWoodMat);
    m.receiveShadow = true;
    root.add(m);
  }
  if (trimParts.length > 0) {
    const m = new THREE.Mesh(regGeo(mergeSafe(trimParts)), trimMat);
    m.castShadow = !options.isLowSpec;
    root.add(m);
  }
  if (ironParts.length > 0) {
    const m = new THREE.Mesh(regGeo(mergeSafe(ironParts)), ironMat);
    m.castShadow = !options.isLowSpec;
    root.add(m);
  }
  if (brassParts.length > 0) {
    root.add(new THREE.Mesh(regGeo(mergeSafe(brassParts)), brassMat));
  }
  if (mastParts.length > 0) {
    const m = new THREE.Mesh(regGeo(mergeSafe(mastParts)), mastWoodMat);
    m.castShadow = !options.isLowSpec;
    root.add(m);
  }
  if (ropeParts.length > 0) {
    root.add(new THREE.Mesh(regGeo(mergeSafe(ropeParts)), ropeMat));
  }

  const rigGeo = regGeo(new THREE.BufferGeometry());
  rigGeo.setAttribute('position', new THREE.Float32BufferAttribute(riggingPts, 3));
  const rigMat = regMat(new THREE.LineBasicMaterial({ color: 0x3b2a1c, transparent: true, opacity: 0.85 }));
  root.add(new THREE.LineSegments(rigGeo, rigMat));

  // 10. Masthead Battle Pennant + Angled Stern Ensign Flag (subdivided for smooth GPU wind waves!)
  const createClothFlagGeo = (len: number, height: number, swallowtail: boolean): THREE.BufferGeometry => {
    const segsX = 14;
    const segsY = 4;
    const geo = new THREE.PlaneGeometry(len, height, segsX, segsY);
    geo.translate(len * 0.5, 0, 0);
    const pos = geo.attributes.position;
    const pins = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const t = THREE.MathUtils.clamp(x / len, 0, 1);
      if (swallowtail) {
        const taper = THREE.MathUtils.lerp(1.0, 0.58, t);
        pos.setY(i, y * taper);
        // Carve crisp swallowtail V-notch toward the fly end
        const ny = Math.abs(y) / (height * 0.5);
        if (t > 0.78) {
          const notch = (1 - ny) * (t - 0.78) / 0.22;
          pos.setX(i, x - notch * len * 0.19);
        }
      }
      pins[i] = t;
    }
    geo.setAttribute('aClothPin', new THREE.Float32BufferAttribute(pins, 1));
    geo.computeVertexNormals();
    return geo;
  };

  const hasWarPennant =
    isImpoluto || isHmsFearless || isRoyalSovereign || isQueenAnne || isStormFortress;
  const flagGeo = regGeo(
    isJackdaw
      ? createClothFlagGeo(3.6, 1.85, false)
      : hasWarPennant
      ? createClothFlagGeo(4.1, 1.24, true)
      : createClothFlagGeo(3.2, 1.25, false)
  );
  let jackdawFlagTex: THREE.CanvasTexture | null = null;
  if (isJackdaw) {
    jackdawFlagTex = createJackdawFlagTexture(maxAnisotropy);
    localTextures.push(jackdawFlagTex);
  }
  const flagMat = regMat(
    new THREE.MeshStandardMaterial({
      color: isJackdaw ? 0xffffff : spec.isLegendary ? spec.trimColor : spec.emblemColor,
      map: isJackdaw && jackdawFlagTex ? jackdawFlagTex : null,
      roughness: 0.84,
      emissive: isJackdaw ? 0x111114 : spec.isLegendary ? spec.trimColor : spec.emblemColor,
      emissiveIntensity: 0.04,
      side: THREE.DoubleSide,
    })
  );
  applyClothWindShader(flagMat, clothUniforms, true);
  const flagMesh = new THREE.Mesh(flagGeo, flagMat);
  flagMesh.position.copy(highestMastTop).add(new THREE.Vector3(0, isJackdaw ? -0.75 : -0.45, 0));
  flagMesh.rotation.y = Math.PI * 0.5;
  root.add(flagMesh);

  // Angled Stern Flagstaff + Ensign Flag (iconic Jackdaw silhouette!)
  const ensignStaffGeo = new THREE.CylinderGeometry(0.04, 0.06, isJackdaw ? 4.2 : 3.8, 6);
  ensignStaffGeo.rotateX(0.45);
  ensignStaffGeo.translate(0, sternTopY + (isJackdaw ? 1.80 : 1.65), sternTopZ + (isJackdaw ? 0.94 : 0.88));
  const ensignStaffMesh = new THREE.Mesh(regGeo(ensignStaffGeo), mastWoodMat);
  root.add(ensignStaffMesh);

  const sternFlagLen = isJackdaw ? 3.0 : 2.6;
  const sternFlagGeo = regGeo(createClothFlagGeo(sternFlagLen, isJackdaw ? 1.68 : 1.45, false));
  const sternFlagMesh = new THREE.Mesh(sternFlagGeo, emblemSailMat);
  sternFlagMesh.position.set(0, sternTopY + (isJackdaw ? 2.95 : 2.75), sternTopZ + (isJackdaw ? 1.52 : 1.42));
  sternFlagMesh.rotation.y = Math.PI * 0.5;
  root.add(sternFlagMesh);

  return {
    root,
    sails,
    flagMesh,
    sternFlagMesh,
    clothUniforms,
    lanternMats,
    lanternLight,
    portMuzzles,
    starboardMuzzles,
    bowMuzzles,
    sternMuzzles,
    swivelMuzzles,
    mortarMuzzle,
    mortarMuzzles,
    disposables: {
      geometries,
      materials,
      textures: localTextures,
    },
  };
}
