import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ShipSpec } from './shipsData';
import {
  DEFAULT_SHIP_CUSTOMIZATION,
  FigureheadId,
  HULL_STYLES,
  HullStyleId,
  SAIL_COLORS,
  ShipCustomization,
  normalizeCustomization,
} from './customizationData';
import {
  ProceduralTextureSet,
  createJackdawFlagTexture,
  createJackdawSailTexture,
  createJackdawTrimSailTexture,
  createLegendaryFlagTexture,
  createLegendaryPlainSailTexture,
  createLegendarySailTexture,
  createSailEmblemTexture,
} from './textures';
import { attachGlbShipModel, getCachedWhiteMeshTemplate } from './glbShipLoader';

export interface ClothWindUniforms {
  uTime: { value: number };
  uWindStrength: { value: number };
  uShipSpeedRatio: { value: number };
  uSailDeploy: { value: number };
  uLocalWind: { value: THREE.Vector2 };
  uSunDir: { value: THREE.Vector3 };
  uSunIntensity: { value: number };
  uDamageTear: { value: number };
}

export interface HullDamageUniforms {
  uDamageLevel: { value: number };
  uScorchIntensity: { value: number };
  uScorchZones: { value: THREE.Vector4[] };
}

export interface BuiltShipModel {
  root: THREE.Group;
  sails: { mesh: THREE.Mesh; furledMesh?: THREE.Mesh; baseScaleY: number; baseZ: number }[];
  flagMesh: THREE.Mesh;
  sternFlagMesh?: THREE.Mesh;
  clothUniforms: ClothWindUniforms;
  hullUniforms: HullDamageUniforms;
  brokenMastGroup: THREE.Group | null;
  brokenMastPivotLocal: THREE.Vector3;
  lanternMats: THREE.MeshStandardMaterial[];
  lanternLight: THREE.PointLight | null;
  portMuzzles: THREE.Vector3[];
  starboardMuzzles: THREE.Vector3[];
  bowMuzzles: THREE.Vector3[];
  sternMuzzles: THREE.Vector3[];
  swivelMuzzles: THREE.Vector3[];
  mortarMuzzle: THREE.Vector3;
  mortarMuzzles: THREE.Vector3[];
  portTelegraphMesh: THREE.Mesh | null;
  starboardTelegraphMesh: THREE.Mesh | null;
  portTelegraphMat: THREE.MeshBasicMaterial | null;
  starboardTelegraphMat: THREE.MeshBasicMaterial | null;
  updateClipPlane?: () => void;
  applyCustomization: (custom: ShipCustomization, maxAniso: number) => void;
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
    // Smooth graceful narrowing toward the sternpost & transom (never crossing zero)
    const st = (t - 0.72) / 0.28;
    const ease = st * st * (3 - 2 * st);
    beamFactor = 0.94 - ease * 0.28;
  }

  const baseSheer =
    (t < 0.25 ? Math.pow(Math.max(0, (0.25 - t) / 0.25), 1.32) * (H * 0.28) : 0) +
    (t > 0.58 ? Math.pow(Math.max(0, (t - 0.58) / 0.42), 1.28) * (H * 0.44) : 0);

  const poopRamp =
    poopRise > 0 && t >= poopStartT
      ? THREE.MathUtils.smoothstep(t, poopStartT, poopStartT + 0.085) * poopRise
      : 0;

  const halfW = Math.max(0.08, W * 0.5 * beamFactor);
  const gunwaleY = H * 0.56 + baseSheer + poopRamp;
  const deckY = H * 0.34 + baseSheer * 0.72;
  const keelY =
    -H * 0.52 + (t < 0.16 ? Math.pow(Math.max(0, (0.16 - t) / 0.16), 1.45) * (H * 0.44) : 0);

  return { z, halfW, keelY, gunwaleY, deckY, sheer: baseSheer + poopRamp };
}

/**
 * Shared smooth kink-free aft rake function used by outer hull, transom,
 * decks, rails, sternpost, and cabin windows so every part aligns flush.
 */
function computeSternRakeZ(t: number, y: number, keelY: number, sternRake: number): number {
  const sternWeight = THREE.MathUtils.smoothstep(t, 0.72, 1.0);
  return sternWeight * Math.max(0, y - keelY) * 0.74 * sternRake;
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
  const copperCol = new THREE.Color(0x5f3c29).lerp(new THREE.Color(0x3a5b4c), 0.44);
  const isJackdaw = hullTheme === 'brig_jackdaw';
  const pitchCol = new THREE.Color(isJackdaw ? 0x19130f : 0x1c1511);
  const mahoganyCol = new THREE.Color(0x54301d);
  const ebonyBeltCol = new THREE.Color(0x281b13);
  const ochreStripeCol = new THREE.Color(0xa1772f);
  const caprailCol = new THREE.Color(0x241810);
  const upperOakCol = hullBaseCol.clone().multiplyScalar(1.08);
  const stripeCol = trimCol.clone().lerp(new THREE.Color(0xa37832), 0.30);

  // Legendary AC4 Black Flag / Resynced palette colors (weathered matte antique tones)
  const bloodCrimsonCol = new THREE.Color(0x881919);
  const charredIronCol = new THREE.Color(0x161415);
  const goldLeafCol = new THREE.Color(0xaa7d2e);
  const royalNavyCol = new THREE.Color(0x142034);
  const nelsonOchreCol = new THREE.Color(0xa87c32);
  const nelsonCreamCol = new THREE.Color(0xc7bea8);
  const nelsonBlackCol = new THREE.Color(0x17181d);

  for (let iz = 0; iz <= zSegs; iz++) {
    const t = iz / zSegs;
    const sec = sampleHullSection(t, L, W, H, poopStartT, poopRise);

    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const angle = (u - 0.5) * Math.PI;
      const sinA = Math.sin(angle);
      const cosA = Math.cos(angle);
      const absS = Math.abs(sinA);

      // Authentic inward tumblehome above the waterline beam + graceful lower pinch toward sternpost
      const tumble = absS > 0.68 ? 1.0 - (absS - 0.68) * 0.46 : 1.0;
      const heightRatio = 1.0 - Math.pow(Math.max(0, cosA), 0.84);
      const sternRunPinch =
        t > 0.72
          ? THREE.MathUtils.lerp(
              1.0,
              THREE.MathUtils.lerp(0.16, 1.0, THREE.MathUtils.smoothstep(heightRatio, 0.0, 0.62)),
              THREE.MathUtils.smoothstep(t, 0.72, 1.0)
            )
          : 1.0;
      const x = sinA * sec.halfW * tumble * sternRunPinch;
      const y = THREE.MathUtils.lerp(sec.keelY, sec.gunwaleY, heightRatio);

      // Smooth kink-free aft-raked stern overhang aligned with sternpost & transom
      const rakeZ = computeSternRakeZ(t, y, sec.keelY, sternRake);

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
      } else if (hullTheme === 'legendary_devils_due') {
        // 1:1 Screenshot 1: Deep ebony-charcoal 3-deck hull with 3 thin gilded gold gun-deck stripes & golden sheer rail
        if (heightRatio < 0.30) {
          c = copperCol;
        } else if (heightRatio < 0.46) {
          c = nelsonBlackCol;
        } else if (heightRatio < 0.50 && t > 0.06 && t < 0.97) {
          c = goldLeafCol;
        } else if (heightRatio < 0.62) {
          c = charredIronCol;
        } else if (heightRatio < 0.66 && t > 0.06 && t < 0.97) {
          c = goldLeafCol;
        } else if (heightRatio < 0.77) {
          c = nelsonBlackCol;
        } else if (heightRatio < 0.81 && t > 0.06 && t < 0.97) {
          c = goldLeafCol;
        } else if (heightRatio < 0.88) {
          c = charredIronCol;
        } else if (heightRatio < 0.94 && t > 0.05 && t < 0.98) {
          c = goldLeafCol;
        } else {
          c = bloodCrimsonCol;
        }
      } else if (hullTheme === 'legendary_emperor') {
        // 1:1 Screenshot 2: Dark mahogany-ebony planks with gilded 3-tier gun-deck bands & golden sheer trim
        if (heightRatio < 0.30) {
          c = copperCol;
        } else if (heightRatio < 0.46) {
          c = upperOakCol;
        } else if (heightRatio < 0.51 && t > 0.06 && t < 0.97) {
          c = goldLeafCol;
        } else if (heightRatio < 0.63) {
          c = pitchCol;
        } else if (heightRatio < 0.67 && t > 0.06 && t < 0.97) {
          c = goldLeafCol;
        } else if (heightRatio < 0.82) {
          c = upperOakCol;
        } else if (heightRatio < 0.90 && t > 0.05 && t < 0.98) {
          c = goldLeafCol;
        } else {
          c = royalNavyCol;
        }
      } else if (hullTheme === 'legendary_untamed' || hullTheme === 'legendary_formidable') {
        if (heightRatio < 0.32) {
          c = copperCol;
        } else if (heightRatio < 0.50) {
          c = nelsonBlackCol;
        } else if (heightRatio < 0.56 && t > 0.06 && t < 0.96) {
          c = hullTheme === 'legendary_formidable' ? bloodCrimsonCol : goldLeafCol;
        } else if (heightRatio < 0.80) {
          c = charredIronCol;
        } else if (heightRatio < 0.89 && t > 0.06 && t < 0.97) {
          c = goldLeafCol;
        } else {
          c = hullTheme === 'legendary_formidable' ? bloodCrimsonCol : nelsonBlackCol;
        }
      } else if (hullTheme === 'legendary_couronne') {
        const checkerOdd = Math.floor(t * 28) % 2 === 0;
        if (heightRatio < 0.32) {
          c = copperCol;
        } else if (heightRatio < 0.46) {
          c = royalNavyCol;
        } else if (heightRatio < 0.56 && t > 0.10 && t < 0.92) {
          c = checkerOdd ? nelsonCreamCol : royalNavyCol;
        } else if (heightRatio < 0.78) {
          c = royalNavyCol;
        } else if (heightRatio < 0.88 && t > 0.08 && t < 0.96) {
          c = goldLeafCol;
        } else {
          c = nelsonCreamCol;
        }
      } else if (hullTheme === 'rogue_morrigan') {
        if (heightRatio < 0.32) {
          c = copperCol;
        } else if (heightRatio < 0.50) {
          c = charredIronCol;
        } else if (heightRatio < 0.58 && t > 0.06 && t < 0.95) {
          c = bloodCrimsonCol;
        } else if (heightRatio < 0.82) {
          c = nelsonBlackCol;
        } else if (heightRatio < 0.90 && t > 0.06 && t < 0.97) {
          c = bloodCrimsonCol;
        } else {
          c = goldLeafCol;
        }
      } else if (hullTheme === 'legendary_cauldron' || hullTheme === 'legendary_goliath') {
        if (heightRatio < 0.32) {
          c = copperCol;
        } else if (heightRatio < 0.52) {
          c = upperOakCol;
        } else if (heightRatio < 0.59 && t > 0.08 && t < 0.95) {
          c = hullTheme === 'legendary_cauldron' ? trimCol : goldLeafCol;
        } else if (heightRatio < 0.82) {
          c = hullTheme === 'legendary_cauldron' ? charredIronCol : upperOakCol;
        } else if (heightRatio < 0.90 && t > 0.08 && t < 0.96) {
          c = goldLeafCol;
        } else {
          c = pitchCol;
        }
      } else if (hullTheme === 'legendary_storm_fortress') {
        if (heightRatio < 0.30) {
          c = charredIronCol;
        } else if (heightRatio < 0.50) {
          c = ebonyBeltCol;
        } else if (heightRatio < 0.59 && t > 0.06 && t < 0.96) {
          c = bloodCrimsonCol;
        } else if (heightRatio < 0.80) {
          c = pitchCol;
        } else if (heightRatio < 0.89 && t > 0.06 && t < 0.97) {
          c = bloodCrimsonCol;
        } else {
          c = charredIronCol;
        }
      } else if (hullTheme === 'legendary_queen_anne') {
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

  // Clean watertight stern transom cap using unshared horizontal row strips
  // (eliminates self-intersecting triangle fan, Z-fighting, and dark normal bleeding)
  const sternRowStart = zSegs * rowStride;
  const halfU = uSegs / 2;
  const portCapIdx: number[] = [];
  const starCapIdx: number[] = [];
  for (let i = 0; i <= halfU; i++) {
    const srcP = sternRowStart + i;
    const srcS = sternRowStart + (uSegs - i);
    const py = positions[srcP * 3 + 1];
    const pz = positions[srcP * 3 + 2] + 0.012;
    const px = positions[srcP * 3];
    const sx = positions[srcS * 3];
    const uFrac = i / halfU;
    const hr = hullZones[srcP];
    const r = colors[srcP * 3];
    const g = colors[srcP * 3 + 1];
    const b = colors[srcP * 3 + 2];

    // Port-side transom vertex (unshared for crisp corner shading)
    const pNew = positions.length / 3;
    positions.push(px, py, pz);
    uvs.push(0.0, 1.0 - uFrac);
    hullZones.push(hr);
    colors.push(r, g, b);
    portCapIdx.push(pNew);

    // Starboard-side transom vertex
    const sNew = positions.length / 3;
    positions.push(sx, py, pz);
    uvs.push(1.0, 1.0 - uFrac);
    hullZones.push(hr);
    colors.push(r, g, b);
    starCapIdx.push(sNew);
  }
  // Stitch horizontal transom quads from keel (i = halfU) up to gunwale (i = 0) with outward (+Z) winding
  for (let i = halfU; i > 0; i--) {
    const pLo = portCapIdx[i];
    const sLo = starCapIdx[i];
    const pHi = portCapIdx[i - 1];
    const sHi = starCapIdx[i - 1];
    if (i === halfU) {
      // Bottom keel pinch meets at sternpost cleanly with single non-degenerate quad
      indices.push(pLo, sLo, sHi);
      indices.push(pLo, sHi, pHi);
    } else {
      indices.push(pLo, sLo, sHi);
      indices.push(pLo, sHi, pHi);
    }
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

/**
 * Repaints the hull's vertex color attribute in-place for instant Shipyard hull-style preview
 * while preserving the copper bottom shader, wet waterline, and combat scorch decals.
 */
function paintHullVertexColors(
  hullGeo: THREE.BufferGeometry,
  _spec: ShipSpec,
  hullStyle: HullStyleId,
  baseColorsSnapshot: Float32Array
): void {
  const colorAttr = hullGeo.attributes.color as THREE.BufferAttribute | undefined;
  const zoneAttr = hullGeo.attributes.aHullZone as THREE.BufferAttribute | undefined;
  const uvAttr = hullGeo.attributes.uv as THREE.BufferAttribute | undefined;
  if (!colorAttr || !zoneAttr || !uvAttr) return;

  if (hullStyle === 'classic') {
    (colorAttr.array as Float32Array).set(baseColorsSnapshot);
    colorAttr.needsUpdate = true;
    return;
  }

  const copperCol = new THREE.Color(0x5f3c29).lerp(new THREE.Color(0x3a5b4c), 0.44);
  let lowerCol = new THREE.Color(0x141315);
  let upperCol = new THREE.Color(0x18171b);
  let stripeCol = new THREE.Color(0x991b1b);
  let capCol = new THREE.Color(0x231414);

  if (hullStyle === 'royal_navy') {
    lowerCol = new THREE.Color(0x13223a);
    upperCol = new THREE.Color(0x182b4a);
    stripeCol = new THREE.Color(0xe1d8c3);
    capCol = new THREE.Color(0xaa8132);
  } else if (hullStyle === 'ivory_galleon') {
    lowerCol = new THREE.Color(0x9e8f76);
    upperCol = new THREE.Color(0xd5c9b0);
    stripeCol = new THREE.Color(0x8d6328);
    capCol = new THREE.Color(0xb88b3a);
  } else if (hullStyle === 'el_impoluto_iron') {
    lowerCol = new THREE.Color(0x141112);
    upperCol = new THREE.Color(0x1f191b);
    stripeCol = new THREE.Color(0xa61c1c);
    capCol = new THREE.Color(0xb68b38);
  } else if (hullStyle === 'dama_negra_obsidian') {
    lowerCol = new THREE.Color(0x0f1014);
    upperCol = new THREE.Color(0x191a20);
    stripeCol = new THREE.Color(0xc49635);
    capCol = new THREE.Color(0x3a2a16);
  } else if (hullStyle === 'hms_prince_royal') {
    lowerCol = new THREE.Color(0x12212d);
    upperCol = new THREE.Color(0x1c3442);
    stripeCol = new THREE.Color(0x3d8272);
    capCol = new THREE.Color(0xcda44e);
  } else if (hullStyle === 'twins_inferno') {
    lowerCol = new THREE.Color(0x191210);
    upperCol = new THREE.Color(0x281713);
    stripeCol = new THREE.Color(0xd9480f);
    capCol = new THREE.Color(0xf59f00);
  } else {
    // black_crimson: Karayip Korsanı (Kömür Siyahı & Kızıl Şerit)
    lowerCol = new THREE.Color(0x121113);
    upperCol = new THREE.Color(0x1a1719);
    stripeCol = new THREE.Color(0x9e1b1b);
    capCol = new THREE.Color(0x241615);
  }

  const arr = colorAttr.array as Float32Array;
  const count = colorAttr.count;
  for (let i = 0; i < count; i++) {
    const heightRatio = zoneAttr.getX(i);
    const t = uvAttr.getX(i) / 3.6;
    let c = upperCol;
    if (heightRatio < 0.30) {
      c = copperCol;
    } else if (hullStyle === 'royal_navy' || hullStyle === 'hms_prince_royal') {
      if (heightRatio < 0.48) c = lowerCol;
      else if (heightRatio < 0.60 && t > 0.08 && t < 0.94) c = stripeCol;
      else if (heightRatio < 0.78) c = upperCol;
      else if (heightRatio < 0.87 && t > 0.08 && t < 0.96) c = stripeCol;
      else c = capCol;
    } else if (hullStyle === 'ivory_galleon') {
      if (heightRatio < 0.46) c = lowerCol;
      else if (heightRatio < 0.56 && t > 0.06 && t < 0.95) c = stripeCol;
      else if (heightRatio < 0.80) c = upperCol;
      else if (heightRatio < 0.89 && t > 0.06 && t < 0.97) c = capCol;
      else c = stripeCol;
    } else if (hullStyle === 'dama_negra_obsidian') {
      if (heightRatio < 0.48) c = lowerCol;
      else if (heightRatio < 0.56 && t > 0.06 && t < 0.96) c = stripeCol;
      else if (heightRatio < 0.78) c = upperCol;
      else if (heightRatio < 0.86 && t > 0.06 && t < 0.97) c = stripeCol;
      else c = capCol;
    } else {
      if (heightRatio < 0.48) c = lowerCol;
      else if (heightRatio < 0.58 && t > 0.06 && t < 0.96) c = stripeCol;
      else if (heightRatio < 0.78) c = upperCol;
      else if (heightRatio < 0.87 && t > 0.06 && t < 0.97) c = stripeCol;
      else c = capCol;
    }
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  colorAttr.needsUpdate = true;
}

/**
 * Multi-part sculpted 3D golden figurehead builder for Shipyard live swapping.
 */
function buildCustomFigureheadGroup(
  style: Exclude<FigureheadId, 'default'>,
  figScale: number,
  trimMat: THREE.Material,
  brassMat: THREE.Material,
  darkMat: THREE.Material
): { group: THREE.Group; geometries: THREE.BufferGeometry[] } {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const addPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos?: [number, number, number],
    rot?: [number, number, number],
    scale?: [number, number, number]
  ) => {
    geos.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
    if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
    if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
    group.add(mesh);
  };

  // Sculpted mounting collar resting flush on prow stem
  addPart(
    new THREE.TorusGeometry(0.28 * figScale, 0.06 * figScale, 6, 12),
    brassMat,
    [0, -0.06 * figScale, 0.14 * figScale],
    [Math.PI / 2.2, 0, 0]
  );

  if (style === 'eagle') {
    // Swept forward-leaping Golden Eagle with layered wings & hooked beak
    addPart(new THREE.SphereGeometry(0.26 * figScale, 9, 7), trimMat, [0, 0.12 * figScale, 0], [0.3, 0, 0], [0.85, 1.32, 1.5]);
    addPart(new THREE.SphereGeometry(0.19 * figScale, 9, 7), trimMat, [0, 0.44 * figScale, -0.22 * figScale], [0, 0, 0], [0.85, 0.95, 1.18]);
    // Hooked beak pointing fiercely forward (-Z)
    addPart(new THREE.ConeGeometry(0.095 * figScale, 0.36 * figScale, 6), brassMat, [0, 0.40 * figScale, -0.48 * figScale], [-Math.PI / 2.05, 0, 0]);
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, -0.04);
    wingShape.quadraticCurveTo(0.45, 0.12, 1.02, 0.48);
    wingShape.lineTo(0.80, 0.50);
    wingShape.lineTo(0.92, 0.68);
    wingShape.lineTo(0.62, 0.60);
    wingShape.quadraticCurveTo(0.26, 0.38, -0.05, 0.22);
    wingShape.closePath();
    [-1, 1].forEach((side) => {
      const wg = new THREE.ExtrudeGeometry(wingShape, {
        depth: 0.07,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.018,
        bevelSegments: 2,
      });
      wg.translate(0, 0, -0.035);
      addPart(
        wg,
        trimMat,
        [side * 0.16 * figScale, 0.16 * figScale, 0.06 * figScale],
        [-0.08, side < 0 ? Math.PI * 0.40 : Math.PI * 0.60, side * 0.12],
        [side * 1.16 * figScale, 1.12 * figScale, figScale]
      );
    });
  } else if (style === 'mermaid') {
    // Graceful gilded Mermaid rising from a curling sea-tail crest
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.32 * figScale, 0.46 * figScale),
      new THREE.Vector3(0, -0.14 * figScale, 0.18 * figScale),
      new THREE.Vector3(0, 0.16 * figScale, -0.04 * figScale),
    ]);
    addPart(new THREE.TubeGeometry(tailCurve, 10, 0.14 * figScale, 7, false), brassMat);
    // Split caudal tail fluke curving aft
    [-1, 1].forEach((s) => {
      addPart(
        new THREE.ConeGeometry(0.13 * figScale, 0.42 * figScale, 5),
        trimMat,
        [s * 0.14 * figScale, -0.30 * figScale, 0.60 * figScale],
        [Math.PI * 0.62, s * -0.42, s * 0.32]
      );
    });
    // Arched torso, head & golden halo/crown
    addPart(new THREE.CylinderGeometry(0.14 * figScale, 0.11 * figScale, 0.46 * figScale, 8), trimMat, [0, 0.34 * figScale, -0.18 * figScale], [0.58, 0, 0]);
    addPart(new THREE.SphereGeometry(0.15 * figScale, 9, 7), trimMat, [0, 0.60 * figScale, -0.34 * figScale]);
    addPart(new THREE.TorusGeometry(0.15 * figScale, 0.03 * figScale, 5, 10), brassMat, [0, 0.72 * figScale, -0.36 * figScale], [Math.PI / 2.6, 0, 0]);
    // Swept arms & flowing hair curves
    [-1, 1].forEach((s) => {
      const hair = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.10 * figScale, 0.56 * figScale, -0.26 * figScale),
        new THREE.Vector3(s * 0.28 * figScale, 0.48 * figScale, 0.08 * figScale),
        new THREE.Vector3(s * 0.34 * figScale, 0.26 * figScale, 0.44 * figScale),
      ]);
      addPart(new THREE.TubeGeometry(hair, 8, 0.055 * figScale, 5, false), brassMat);
    });
  } else if (style === 'dragon') {
    // Fierce horned Golden Dragon head with jaws, spines & curved neck wings
    const neckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.26 * figScale, 0.36 * figScale),
      new THREE.Vector3(0, 0.06 * figScale, 0.08 * figScale),
      new THREE.Vector3(0, 0.36 * figScale, -0.18 * figScale),
      new THREE.Vector3(0, 0.44 * figScale, -0.52 * figScale),
    ]);
    addPart(new THREE.TubeGeometry(neckCurve, 12, 0.18 * figScale, 7, false), trimMat);
    // Upper snout & snarling lower jaw
    addPart(new THREE.BoxGeometry(0.24 * figScale, 0.16 * figScale, 0.48 * figScale), trimMat, [0, 0.48 * figScale, -0.62 * figScale], [0.12, 0, 0]);
    addPart(new THREE.BoxGeometry(0.18 * figScale, 0.09 * figScale, 0.38 * figScale), brassMat, [0, 0.33 * figScale, -0.56 * figScale], [0.32, 0, 0]);
    // Swept horns & dorsal spines
    [-1, 1].forEach((s) => {
      const horn = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.11 * figScale, 0.56 * figScale, -0.36 * figScale),
        new THREE.Vector3(s * 0.28 * figScale, 0.78 * figScale, -0.18 * figScale),
        new THREE.Vector3(s * 0.36 * figScale, 0.92 * figScale, 0.08 * figScale),
      ]);
      addPart(new THREE.TubeGeometry(horn, 8, 0.048 * figScale, 5, false), brassMat);
    });
    for (let sp = 0; sp < 4; sp++) {
      addPart(
        new THREE.ConeGeometry(0.06 * figScale, 0.24 * figScale, 4),
        brassMat,
        [0, (0.58 - sp * 0.12) * figScale, (-0.28 + sp * 0.22) * figScale],
        [-0.75, 0, 0]
      );
    }
  } else {
    // 'skull': Sculpted Gilded Pirate Skull bust with dark eye sockets, crown & crossed bone collar
    addPart(new THREE.SphereGeometry(0.32 * figScale, 10, 8), trimMat, [0, 0.36 * figScale, -0.22 * figScale], [0.15, 0, 0], [0.95, 1.06, 1.12]);
    addPart(new THREE.BoxGeometry(0.36 * figScale, 0.22 * figScale, 0.30 * figScale), trimMat, [0, 0.14 * figScale, -0.32 * figScale], [0.1, 0, 0]);
    // Dark recessed eye sockets & nasal cavity
    [-1, 1].forEach((s) => {
      addPart(new THREE.SphereGeometry(0.085 * figScale, 7, 6), darkMat, [s * 0.12 * figScale, 0.38 * figScale, -0.51 * figScale]);
    });
    addPart(new THREE.ConeGeometry(0.055 * figScale, 0.11 * figScale, 4), darkMat, [0, 0.26 * figScale, -0.52 * figScale], [0.25, 0, 0]);
    // Golden spiky crown
    addPart(new THREE.CylinderGeometry(0.24 * figScale, 0.20 * figScale, 0.16 * figScale, 8), brassMat, [0, 0.66 * figScale, -0.20 * figScale], [-0.15, 0, 0]);
    // Crossed cutlass/bone collar beneath jaw
    [-1, 1].forEach((s) => {
      addPart(
        new THREE.CylinderGeometry(0.055 * figScale, 0.055 * figScale, 1.06 * figScale, 6),
        brassMat,
        [0, 0.06 * figScale, -0.08 * figScale],
        [0, 0, s * 0.92]
      );
    });
  }

  return { group, geometries: geos };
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
    const rakeZ = computeSternRakeZ(t, baseY, sec.keelY, sternRake);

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

/**
 * 1:1 Screenshot 1: Sweeping curved crescent scythe naval ram for The Devil's Due (iron spine + bright steel cutting edge)
 */
function createCrescentScytheRamGeometry(
  L: number,
  W: number,
  H: number
): { spine: THREE.BufferGeometry; steelEdge: THREE.BufferGeometry } {
  const spineShape = new THREE.Shape();
  spineShape.moveTo(-L * 0.44, -H * 0.28);
  spineShape.quadraticCurveTo(-L * 0.68, -H * 0.34, -L * 0.84, -H * 0.12);
  spineShape.quadraticCurveTo(-L * 0.88, H * 0.06, -L * 0.82, H * 0.26);
  spineShape.quadraticCurveTo(-L * 0.72, -H * 0.04, -L * 0.52, -H * 0.06);
  spineShape.lineTo(-L * 0.46, H * 0.12);
  spineShape.closePath();

  const spine = new THREE.ExtrudeGeometry(spineShape, {
    depth: W * 0.14,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2,
    curveSegments: 14,
  });
  spine.translate(0, 0, -W * 0.07);
  spine.rotateY(-Math.PI / 2);

  // Gleaming razor-thin brushed steel outer crescent blade edge
  const edgeShape = new THREE.Shape();
  edgeShape.moveTo(-L * 0.46, -H * 0.32);
  edgeShape.quadraticCurveTo(-L * 0.74, -H * 0.40, -L * 0.90, -H * 0.10);
  edgeShape.quadraticCurveTo(-L * 0.93, H * 0.14, -L * 0.83, H * 0.34);
  edgeShape.quadraticCurveTo(-L * 0.86, H * 0.08, -L * 0.80, -H * 0.14);
  edgeShape.quadraticCurveTo(-L * 0.66, -H * 0.31, -L * 0.45, -H * 0.25);
  edgeShape.closePath();

  const steelEdge = new THREE.ExtrudeGeometry(edgeShape, {
    depth: W * 0.06,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 14,
  });
  steelEdge.translate(0, 0, -W * 0.03);
  steelEdge.rotateY(-Math.PI / 2);

  return { spine, steelEdge };
}

/**
 * 1:1 Screenshot 2: Long gleaming golden spear / harpoon naval ram for The Emperor of the Seas
 */
function createGoldenSpearRamGeometry(L: number, W: number, H: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-L * 0.45, -H * 0.20);
  shape.lineTo(-L * 0.72, -H * 0.08);
  shape.lineTo(-L * 0.68, -H * 0.16); // lower harpoon barb
  shape.lineTo(-L * 0.84, H * 0.03);  // piercing spear tip
  shape.lineTo(-L * 0.67, H * 0.20);  // upper harpoon barb
  shape.lineTo(-L * 0.71, H * 0.11);
  shape.lineTo(-L * 0.47, H * 0.18);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: W * 0.14,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -W * 0.07);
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
  material.customProgramCacheKey = () => (isFlag ? 'pirate-cloth-flag-v4' : 'pirate-cloth-sail-v4');
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWindStrength = uniforms.uWindStrength;
    shader.uniforms.uShipSpeedRatio = uniforms.uShipSpeedRatio;
    shader.uniforms.uSailDeploy = uniforms.uSailDeploy;
    shader.uniforms.uLocalWind = uniforms.uLocalWind;
    shader.uniforms.uSunDir = uniforms.uSunDir;
    shader.uniforms.uSunIntensity = uniforms.uSunIntensity;
    shader.uniforms.uDamageTear = uniforms.uDamageTear;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        attribute float aClothPin;
        uniform float uTime;
        uniform float uWindStrength;
        uniform float uShipSpeedRatio;
        uniform float uSailDeploy;
        uniform vec2 uLocalWind;
        uniform vec3 uSunDir;
        uniform float uDamageTear;
        varying float vClothPin;
        varying vec3 vViewSunDir;
        varying vec2 vClothUv;
        varying vec3 vClothLocalPos;
        `
      )
      .replace(
        '#include <begin_vertex>',
        isFlag
          ? /* glsl */ `
            #include <begin_vertex>
            vClothPin = aClothPin;
            vClothUv = uv;
            vClothLocalPos = position;
            vViewSunDir = normalize(mat3(viewMatrix) * uSunDir);
            float fStrength = clamp(uWindStrength, 0.25, 1.65);
            float fRate = uTime * (6.2 + fStrength * 8.8);
            float fWave = sin(transformed.x * 2.4 - fRate) * 0.24
                        + sin(transformed.x * 4.9 - fRate * 1.48 + transformed.y * 2.1) * 0.11
                        + sin(transformed.x * 8.2 - fRate * 2.15 - transformed.y * 1.4) * 0.045;
            float fSnap = cos(transformed.x * 2.0 - fRate * 0.92) * 0.085;
            float fScale = (0.34 + fStrength * 0.96) * aClothPin;
            float calmDroop = (1.0 - clamp(fStrength * 0.72, 0.25, 1.0)) * 0.22 * aClothPin * aClothPin;
            transformed.z += fWave * fScale;
            transformed.y += fSnap * fScale - calmDroop;
          `
          : /* glsl */ `
            #include <begin_vertex>
            vClothPin = aClothPin;
            vClothUv = uv;
            vClothLocalPos = position;
            vViewSunDir = normalize(mat3(viewMatrix) * uSunDir);
            float deploy = clamp(uSailDeploy, 0.0, 1.0);
            float deployPow = pow(deploy, 0.78);
            float windLen = length(uLocalWind);
            vec2 wDir = windLen > 0.001 ? (uLocalWind / windLen) : vec2(0.0, -1.0);
            // uLocalWind.y < 0 means tailwind pushing forward (-Z) into the back of square sails
            float tailAlign = clamp(-wDir.y * 0.5 + 0.5, 0.0, 1.0);
            float headLuff = smoothstep(-0.08, 0.88, wDir.y);
            float tearSlack = clamp(uDamageTear, 0.0, 1.0);
            float windPush = (0.34 * uWindStrength + 0.16 * uShipSpeedRatio + 0.12 * deploy) * (1.0 - tearSlack * 0.34);
            float billowEnv = sin(aClothPin * 2.65) * aClothPin * deployPow;

            // Directional billow vector: full forward swell in tailwind, strong leeward lean in beam wind, slack collapse in headwind
            float zDirForce = (0.14 + 0.86 * tailAlign - headLuff * 0.42) * windPush;
            float zBillow = billowEnv * zDirForce * 1.15;
            float xBillow = wDir.x * billowEnv * (0.48 + uWindStrength * 0.46) * (1.0 - tearSlack * 0.28);

            // Wind-aligned organic linen ripple & luffing flutter propagating along local wind vector
            float windCoord = transformed.x * wDir.x + transformed.z * wDir.y + transformed.y * 0.36;
            float freqBoost = mix(0.75, 1.42, deploy) + headLuff * 0.58 + tearSlack * 0.55;
            float spd = uTime * (2.8 + uWindStrength * 4.2) * freqBoost;
            float w1 = sin(windCoord * 1.45 - spd + transformed.x * 0.55) * 0.17;
            float w2 = cos(transformed.y * 1.85 - spd * 1.25 + windCoord * 0.95) * 0.11;
            float luffRipple = sin(transformed.x * 3.9 + uTime * 11.8 + transformed.y * 2.4) * (0.115 * (headLuff + tearSlack * 0.85));
            float flutterAmp = (0.24 + uWindStrength * 0.88) * mix(0.45, 1.15, deploy) * aClothPin * (1.0 + tearSlack * 0.42 + headLuff * 0.25);
            float wSway = (w1 + w2 + luffRipple) * flutterAmp;

            transformed.z += -zBillow + wSway * (0.65 + 0.35 * abs(wDir.y));
            transformed.x += xBillow + wSway * (0.22 + 0.55 * abs(wDir.x))
                           + sin(transformed.y * 1.6 + uTime * 2.6 * freqBoost) * 0.055 * flutterAmp;
            transformed.y += cos(windCoord * 1.4 - spd * 0.85) * 0.025 * flutterAmp;
          `
      );

    if (isFlag) {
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
          vec3 flagViewDir = normalize(vViewPosition);
          vec3 flagSunV = normalize(vViewSunDir);
          float flagBackDot = clamp(dot(flagViewDir, -flagSunV), 0.0, 1.0);
          float flagTrans = (pow(flagBackDot, 2.0) * 0.58 + 0.18 * abs(dot(normalize(normal), flagSunV)))
                          * (0.35 + 0.65 * vClothPin) * uSunIntensity;
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.86, 0.60) * (flagTrans * 0.38);
          `
        );
    } else {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          uniform float uSunIntensity;
          uniform float uDamageTear;
          varying float vClothPin;
          varying vec3 vViewSunDir;
          varying vec2 vClothUv;
          varying vec3 vClothLocalPos;

          float clothHash21(vec2 p) {
            p = fract(p * vec2(127.1, 311.7));
            p += dot(p, p + 41.3);
            return fract(p.x * p.y);
          }

          float clothNoise2D(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float a = clothHash21(i);
            float b = clothHash21(i + vec2(1.0, 0.0));
            float c = clothHash21(i + vec2(0.0, 1.0));
            float d = clothHash21(i + vec2(1.0, 1.0));
            return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
          }
          `
        )
        .replace(
          '#include <color_fragment>',
          /* glsl */ `
          #include <color_fragment>
          if (uDamageTear > 0.02) {
            // Keep head-rope edge (vClothUv.y > 0.93) and furled cloth (vClothPin < 0.05) structurally attached
            float tearMaskZone = smoothstep(0.04, 0.16, vClothPin) * (1.0 - smoothstep(0.86, 0.96, vClothUv.y));
            vec2 seedOff = vec2(floor(vClothLocalPos.x * 0.35), floor(vClothLocalPos.y * 0.35)) * 1.73;
            float nCoarse = clothNoise2D(vClothUv * vec2(4.2, 3.4) + seedOff);
            float nSlash = clothNoise2D(vClothUv * vec2(12.5, 5.2) + seedOff * 1.9);
            float nFine = clothNoise2D(vClothUv * vec2(26.0, 14.0) - seedOff);
            // Slash & tatter field: chain-shot rips horizontal/diagonal rents plus ragged bottom tatter
            float slashWave = abs(sin((vClothUv.y * 3.8 + vClothUv.x * 1.3 + nCoarse * 1.2) * 3.14159));
            float bottomTatter = (1.0 - smoothstep(0.0, 0.42, vClothUv.y)) * 0.34;
            float tearField = nCoarse * 0.48 + nSlash * 0.32 + nFine * 0.20 - bottomTatter - (1.0 - slashWave) * 0.14;
            float cutThreshold = mix(-0.18, 0.56, clamp(uDamageTear, 0.0, 1.0)) * tearMaskZone;
            if (tearField < cutThreshold) {
              discard;
            }
            // Charred & frayed linen edge rim around every hole
            float rimDist = tearField - cutThreshold;
            float charRim = 1.0 - smoothstep(0.0, 0.085, rimDist);
            diffuseColor.rgb *= mix(1.0, 0.26, charRim * tearMaskZone * min(1.0, uDamageTear * 1.8));
          }
          `
        )
        .replace(
          '#include <emissivemap_fragment>',
          /* glsl */ `
          #include <emissivemap_fragment>
          vec3 clothViewDir = normalize(vViewPosition);
          vec3 clothSunV = normalize(vViewSunDir);
          float backDot = clamp(dot(clothViewDir, -clothSunV), 0.0, 1.0);
          float backLight = pow(backDot, 2.0) * 0.78 + pow(backDot, 5.0) * 0.46;
          float sideScatter = pow(clamp(1.0 - abs(dot(normalize(normal), clothViewDir)), 0.0, 1.0), 1.6) * 0.24;
          float wrapGlow = 0.38 + 0.62 * abs(dot(normalize(normal), clothSunV));
          // Vertical stitched seams & horizontal reefing bands block slightly more sunlight than single-layer linen
          float seamBlock = smoothstep(0.0, 0.09, 1.0 - abs(fract(vClothUv.x * 8.0) - 0.5) * 2.0);
          float reefBlock = smoothstep(0.0, 0.07, 1.0 - abs(fract(vClothUv.y * 4.0) - 0.5) * 2.0);
          float linenFilter = 0.46 + 0.54 * (seamBlock * 0.7 + reefBlock * 0.3);
          float weaveThickness = clamp(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), 0.18, 1.0);
          float translucency = (backLight * wrapGlow + sideScatter * clamp(clothSunV.y * 0.5 + 0.5, 0.15, 1.0))
                             * (0.34 + 0.66 * vClothPin) * uSunIntensity * (0.55 + 0.45 * weaveThickness) * linenFilter;
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.85, 0.58) * (translucency * 0.56);
          `
        );
    }
  };
}

export function buildCompositeShip(
  spec: ShipSpec,
  textures: ProceduralTextureSet,
  maxAnisotropy: number,
  options: { isPlayer: boolean; armorLevel?: number; heavyLevel?: number; isLowSpec?: boolean; customization?: ShipCustomization }
): BuiltShipModel {
  if (spec.id === 'legendary_devils_due') {
    const glbRoot = new THREE.Group();
    const glbGeos: THREE.BufferGeometry[] = [];
    const glbMats: THREE.Material[] = [];
    const glbTexs: THREE.Texture[] = [];

    const regGlbGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      glbGeos.push(g);
      return g;
    };
    const regGlbMat = <T extends THREE.Material>(m: T): T => {
      glbMats.push(m);
      return m;
    };

    const shipLen = Math.max(spec.hullLength, 31.6);
    const halfBeam = shipLen * 0.136;
    const deckY = shipLen * 0.172;

    const hullUniforms: HullDamageUniforms = {
      uDamageLevel: { value: 0 },
      uScorchIntensity: { value: 0 },
      uScorchZones: {
        value: [
          new THREE.Vector4(0, 0, 0, 0),
          new THREE.Vector4(0, 0, 0, 0),
          new THREE.Vector4(0, 0, 0, 0),
          new THREE.Vector4(0, 0, 0, 0),
        ],
      },
    };
    const clothUniforms: ClothWindUniforms = {
      uTime: { value: 0 },
      uWindStrength: { value: 0.45 },
      uShipSpeedRatio: { value: 0.5 },
      uSailDeploy: { value: 1.0 },
      uLocalWind: { value: new THREE.Vector2(0, -1) },
      uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4) },
      uSunIntensity: { value: 1.0 },
      uDamageTear: { value: 0.0 },
    };

    const glbContainer = new THREE.Group();
    glbRoot.add(glbContainer);

    let loadingHolder: THREE.Group | null = null;
    let phGeo: THREE.BufferGeometry | null = null;
    let phMat: THREE.MeshStandardMaterial | null = null;
    if (!getCachedWhiteMeshTemplate()) {
      loadingHolder = new THREE.Group();
      phGeo = new THREE.BoxGeometry(halfBeam * 1.4, deckY * 0.65, shipLen * 0.72);
      phGeo.translate(0, deckY * 0.2, 0);
      phMat = new THREE.MeshStandardMaterial({
        color: 0x100e14,
        roughness: 0.4,
        metalness: 0.2,
      });
      loadingHolder.add(new THREE.Mesh(phGeo, phMat));
      glbRoot.add(loadingHolder);
    }

    const localSailClip = new THREE.Plane(new THREE.Vector3(0, -1, 0.085).normalize(), shipLen * 0.178);
    const sailClipPlane = localSailClip.clone();

    attachGlbShipModel(
      glbContainer,
      shipLen,
      hullUniforms,
      clothUniforms,
      Boolean(options.isLowSpec),
      { geometries: glbGeos, materials: glbMats, textures: glbTexs },
      () => {
        if (loadingHolder) {
          glbRoot.remove(loadingHolder);
          phGeo?.dispose();
          phMat?.dispose();
          loadingHolder = null;
          phGeo = null;
          phMat = null;
        }
      },
      [sailClipPlane]
    );

    // Hybrid 3D Masts, Yards, Rigging & Dynamic Opening/Closing Dark Purple-Black Cloth Sails
    const glbSails: { mesh: THREE.Mesh; furledMesh?: THREE.Mesh; baseScaleY: number; baseZ: number }[] = [];
    const glbMastParts: THREE.BufferGeometry[] = [];
    const glbBronzeParts: THREE.BufferGeometry[] = [];
    const glbRopeParts: THREE.BufferGeometry[] = [];

    const glbMastMat = regGlbMat(
      new THREE.MeshStandardMaterial({
        color: 0x261a14,
        map: textures.mastWoodMap,
        normalMap: textures.mastWoodNormal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 0.74,
        metalness: 0.04,
      })
    );
    const glbBronzeMat = regGlbMat(
      new THREE.MeshStandardMaterial({
        color: 0x6b4c1b,
        normalMap: textures.metalNormalMap,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughnessMap: textures.metalRoughnessMap,
        roughness: 0.44,
        metalness: 0.76,
      })
    );
    const glbRopeMat = regGlbMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b2a1c,
        normalMap: textures.mastWoodNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.94,
        metalness: 0.01,
      })
    );

    const emblemTex = createLegendarySailTexture(
      'legendary_devils_due',
      spec.sailColor,
      spec.emblemColor,
      maxAnisotropy
    );
    if (emblemTex) glbTexs.push(emblemTex);
    const plainStripeTex = createLegendaryPlainSailTexture('legendary_devils_due', maxAnisotropy);
    if (plainStripeTex) glbTexs.push(plainStripeTex);

    const glbEmblemSailMat = regGlbMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: emblemTex ?? plainStripeTex ?? textures.plainSailMap,
        normalMap: textures.sailWeaveNormal,
        normalScale: new THREE.Vector2(1.1, 1.1),
        roughnessMap: textures.sailWeaveRoughness,
        roughness: 0.94,
        metalness: 0.0,
        sheen: 0.25,
        sheenRoughness: 0.84,
        sheenColor: new THREE.Color(0x8c52b8),
        side: THREE.DoubleSide,
      })
    );
    applyClothWindShader(glbEmblemSailMat, clothUniforms, false);

    const glbPlainSailMat = regGlbMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: plainStripeTex ?? textures.plainSailMap,
        normalMap: textures.sailWeaveNormal,
        normalScale: new THREE.Vector2(1.1, 1.1),
        roughnessMap: textures.sailWeaveRoughness,
        roughness: 0.94,
        metalness: 0.0,
        sheen: 0.22,
        sheenRoughness: 0.86,
        sheenColor: new THREE.Color(0x6d3b96),
        side: THREE.DoubleSide,
      })
    );
    applyClothWindShader(glbPlainSailMat, clothUniforms, false);

    const mastRake = 0.04;
    const mastPt = (bz: number, by: number, distUp: number): THREE.Vector3 =>
      new THREE.Vector3(0, by + Math.cos(mastRake) * distUp, bz + Math.sin(mastRake) * distUp);

    const mastCfgs = [
      { z: -shipLen * 0.145, baseY: shipLen * 0.145, h: shipLen * 0.68, w: shipLen * 0.36, isMain: false, isMizzen: false },
      { z: shipLen * 0.135, baseY: shipLen * 0.145, h: shipLen * 0.80, w: shipLen * 0.43, isMain: true, isMizzen: false },
      { z: shipLen * 0.345, baseY: shipLen * 0.168, h: shipLen * 0.62, w: shipLen * 0.30, isMain: false, isMizzen: true },
    ];

    const glbYardProto = createTaperedYardGeometry();
    const glbHoopProto = new THREE.CylinderGeometry(0.24, 0.24, 0.13, 8);
    const glbFinialSphereProto = new THREE.SphereGeometry(0.11, 7, 6);
    const glbFinialConeProto = new THREE.ConeGeometry(0.06, 0.38, 6);
    const mastHeads: { top: THREE.Vector3; mid: THREE.Vector3; lower: THREE.Vector3; z: number; baseY: number }[] = [];
    let mainTopPos = new THREE.Vector3(0, shipLen * 0.94, shipLen * 0.14);

    mastCfgs.forEach((mc, idx) => {
      const lowerLen = mc.h * 0.47;
      const midLen = mc.h * 0.30;
      const topLen = mc.h * 0.23;

      const pBase = mastPt(mc.z, mc.baseY, 0);
      const pLowerTop = mastPt(mc.z, mc.baseY, lowerLen);
      const pMidTop = mastPt(mc.z, mc.baseY, lowerLen + midLen);
      const pMastTop = mastPt(mc.z, mc.baseY, mc.h);
      mastHeads.push({ top: pMastTop, mid: pMidTop, lower: pLowerTop, z: mc.z, baseY: mc.baseY });
      if (mc.isMain) {
        mainTopPos = pMastTop.clone().add(new THREE.Vector3(0, 0.08, -0.14));
      }

      const lowerMid = new THREE.Vector3().lerpVectors(pBase, pLowerTop, 0.5);
      const lowerMastCyl = new THREE.CylinderGeometry(0.18, 0.28, lowerLen, 8);
      pushTransformed(glbMastParts, lowerMastCyl, [lowerMid.x, lowerMid.y, lowerMid.z], [mastRake, 0, 0]);
      lowerMastCyl.dispose();

      for (let b = 0.26; b <= 0.84; b += 0.28) {
        const bp = mastPt(mc.z, mc.baseY, lowerLen * b);
        pushTransformed(glbBronzeParts, glbHoopProto, [bp.x, bp.y, bp.z], [mastRake, 0, 0]);
      }

      const midCenter = new THREE.Vector3().lerpVectors(pLowerTop, pMidTop, 0.5);
      const midMastCyl = new THREE.CylinderGeometry(0.11, 0.17, midLen * 1.1, 8);
      pushTransformed(glbMastParts, midMastCyl, [midCenter.x, midCenter.y, midCenter.z - 0.08], [mastRake, 0, 0]);
      midMastCyl.dispose();

      const topCenter = new THREE.Vector3().lerpVectors(pMidTop, pMastTop, 0.5);
      const topMastCyl = new THREE.CylinderGeometry(0.055, 0.10, topLen * 1.1, 8);
      pushTransformed(glbMastParts, topMastCyl, [topCenter.x, topCenter.y, topCenter.z - 0.12], [mastRake, 0, 0]);
      topMastCyl.dispose();

      pushTransformed(glbBronzeParts, glbFinialSphereProto, [pMastTop.x, pMastTop.y + 0.06, pMastTop.z - 0.12]);
      pushTransformed(glbBronzeParts, glbFinialConeProto, [pMastTop.x, pMastTop.y + 0.25, pMastTop.z - 0.12]);

      // Crow's nest fighting top
      const nestR = mc.isMain ? 0.86 : 0.66;
      const nestDeck = new THREE.CylinderGeometry(nestR, nestR * 0.72, 0.24, 10);
      const nestRim = new THREE.TorusGeometry(nestR * 0.94, 0.055, 5, 12);
      pushTransformed(glbMastParts, nestDeck, [0, pLowerTop.y - 0.08, pLowerTop.z]);
      pushTransformed(glbBronzeParts, nestRim, [0, pLowerTop.y + 0.22, pLowerTop.z], [Math.PI / 2, 0, 0]);
      nestDeck.dispose();
      nestRim.dispose();

      // Standing shrouds down to deck rails
      const chainX = halfBeam * (mc.isMizzen ? 0.68 : 0.82);
      const chainY = deckY * 0.92;
      [-1, 1].forEach((side) => {
        for (let s = -1; s <= 1; s++) {
          const sx = side * chainX;
          const sz = mc.z + s * 0.82 + 0.35;
          add3DRope(glbRopeParts, [side * 0.34, pLowerTop.y - 0.12, pLowerTop.z], [sx, chainY, sz], 0.04);
          add3DRope(glbRopeParts, [side * 0.12, pMidTop.y, pMidTop.z - 0.08], [side * nestR * 0.88, pLowerTop.y, pLowerTop.z + s * 0.26], 0.028);
        }
      });

      const addGlbSquareTier = (distUp: number, width: number, height: number, useEmblem: boolean, furledRadius: number) => {
        const yp = mastPt(mc.z, mc.baseY, distUp);
        const yz = yp.z - 0.24;
        pushTransformed(glbMastParts, glbYardProto, [0, yp.y, yz], [0, 0, 0], [width * 1.09, 1, 1]);
        add3DRope(glbRopeParts, [0, Math.min(pMastTop.y, yp.y + height * 0.82), yp.z], [-width * 0.49, yp.y, yz], 0.03);
        add3DRope(glbRopeParts, [0, Math.min(pMastTop.y, yp.y + height * 0.82), yp.z], [width * 0.49, yp.y, yz], 0.03);

        const sailGeo = regGlbGeo(createBillowingSailGeometry(width, height, 0));
        const sailMat = useEmblem ? glbEmblemSailMat : glbPlainSailMat;
        const sailMesh = new THREE.Mesh(sailGeo, sailMat);
        sailMesh.position.set(0, yp.y, yz - 0.05);
        sailMesh.castShadow = !options.isLowSpec;
        glbRoot.add(sailMesh);

        const furledGeo = regGlbGeo(createFurledSailGeometry(width, furledRadius));
        const furledMesh = new THREE.Mesh(furledGeo, sailMat);
        furledMesh.position.set(0, yp.y, yz - 0.06);
        furledMesh.visible = false;
        glbRoot.add(furledMesh);

        glbSails.push({ mesh: sailMesh, furledMesh, baseScaleY: 1, baseZ: sailMesh.position.z });
      };

      if (!mc.isMizzen) {
        addGlbSquareTier(mc.h * 0.31, mc.w, mc.h * 0.24, true, 0.27);
        addGlbSquareTier(mc.h * 0.54, mc.w * 0.83, mc.h * 0.22, true, 0.23);
        addGlbSquareTier(mc.h * 0.76, mc.w * 0.63, mc.h * 0.18, false, 0.18);
        addGlbSquareTier(mc.h * 0.93, mc.w * 0.44, mc.h * 0.14, false, 0.14);
      } else {
        addGlbSquareTier(mc.h * 0.54, mc.w * 0.86, mc.h * 0.22, false, 0.21);
        addGlbSquareTier(mc.h * 0.78, mc.w * 0.62, mc.h * 0.18, false, 0.16);

        // Aft Gaff Spanker Sail over Mizzen
        const boomLen = shipLen * 0.16;
        const gaffH = lowerLen * 0.82;
        const mBot = new THREE.Vector3(0, mc.baseY + 1.5, mc.z + 0.22);
        const mTop = mastPt(mc.z, mc.baseY, gaffH).add(new THREE.Vector3(0, 0.22, 0.18));
        const boomEnd = new THREE.Vector3(0, mc.baseY + 1.85, mc.z + boomLen);
        const gaffEnd = new THREE.Vector3(0, mTop.y + boomLen * 0.34, mc.z + boomLen * 0.86);
        add3DRope(glbRopeParts, [mBot.x, mBot.y, mBot.z], [boomEnd.x, boomEnd.y, boomEnd.z], 0.08);
        add3DRope(glbRopeParts, [mTop.x, mTop.y, mTop.z], [gaffEnd.x, gaffEnd.y, gaffEnd.z], 0.07);
        const gaffGeo = regGlbGeo(createGaffSailGeometry(mBot, mTop, boomEnd, gaffEnd, 0.72));
        const gaffMesh = new THREE.Mesh(gaffGeo, glbPlainSailMat);
        gaffMesh.castShadow = !options.isLowSpec;
        glbRoot.add(gaffMesh);
        glbSails.push({ mesh: gaffMesh, baseScaleY: 1, baseZ: 0 });
      }

      if (idx > 0) {
        const prev = mastHeads[idx - 1];
        add3DRope(glbRopeParts, [pMastTop.x, pMastTop.y - 0.4, pMastTop.z - 0.1], [prev.lower.x, prev.lower.y, prev.lower.z], 0.042);
        const stayGeo = regGlbGeo(
          createExactTriangularSail(
            new THREE.Vector3(0, prev.lower.y + 0.3, prev.lower.z + 0.32),
            new THREE.Vector3(0, pMidTop.y - 0.2, pMidTop.z - 0.24),
            new THREE.Vector3(0, pLowerTop.y + 0.15, pLowerTop.z - 0.42),
            0.38
          )
        );
        const stayMesh = new THREE.Mesh(stayGeo, glbPlainSailMat);
        glbRoot.add(stayMesh);
        glbSails.push({ mesh: stayMesh, baseScaleY: 1, baseZ: 0 });
      }
    });

    // Bowsprit jibboom extension & triangular forestay jibs anchored to foremast
    const bowSpritBase = new THREE.Vector3(0, shipLen * 0.165, -shipLen * 0.38);
    const bowSpritTip = new THREE.Vector3(0, shipLen * 0.275, -shipLen * 0.68);
    const bowSpritMid = new THREE.Vector3().lerpVectors(bowSpritBase, bowSpritTip, 0.56);
    const spritLen = bowSpritBase.distanceTo(bowSpritTip);
    const spritPitch = Math.atan2(bowSpritTip.y - bowSpritBase.y, bowSpritBase.z - bowSpritTip.z);
    const jibBoomCyl = new THREE.CylinderGeometry(0.065, 0.145, spritLen, 8);
    pushTransformed(
      glbMastParts,
      jibBoomCyl,
      [0, (bowSpritBase.y + bowSpritTip.y) * 0.5, (bowSpritBase.z + bowSpritTip.z) * 0.5],
      [-(Math.PI / 2 - spritPitch), 0, 0]
    );
    jibBoomCyl.dispose();

    const foreHead = mastHeads[0];
    if (foreHead) {
      const outerPeak = foreHead.mid.clone().add(new THREE.Vector3(0, 0.2, -0.14));
      const innerPeak = foreHead.lower.clone().add(new THREE.Vector3(0, 0.15, -0.06));
      add3DRope(glbRopeParts, [outerPeak.x, outerPeak.y, outerPeak.z], [bowSpritTip.x, bowSpritTip.y, bowSpritTip.z], 0.045);
      add3DRope(glbRopeParts, [innerPeak.x, innerPeak.y, innerPeak.z], [bowSpritMid.x, bowSpritMid.y, bowSpritMid.z], 0.042);

      const outerJibGeo = regGlbGeo(
        createExactTriangularSail(bowSpritTip, outerPeak, bowSpritMid.clone().add(new THREE.Vector3(0, 0.2, 0)), 0.68)
      );
      const outerJibMesh = new THREE.Mesh(outerJibGeo, glbPlainSailMat);
      outerJibMesh.castShadow = !options.isLowSpec;
      glbRoot.add(outerJibMesh);
      glbSails.push({ mesh: outerJibMesh, baseScaleY: 1, baseZ: 0 });

      const innerJibGeo = regGlbGeo(
        createExactTriangularSail(bowSpritMid, innerPeak, new THREE.Vector3(0, shipLen * 0.165, -shipLen * 0.34), 0.52)
      );
      const innerJibMesh = new THREE.Mesh(innerJibGeo, glbPlainSailMat);
      innerJibMesh.castShadow = !options.isLowSpec;
      glbRoot.add(innerJibMesh);
      glbSails.push({ mesh: innerJibMesh, baseScaleY: 1, baseZ: 0 });
    }

    glbYardProto.dispose();
    glbHoopProto.dispose();
    glbFinialSphereProto.dispose();
    glbFinialConeProto.dispose();

    if (glbMastParts.length > 0) {
      const m = new THREE.Mesh(regGlbGeo(mergeSafe(glbMastParts)), glbMastMat);
      m.castShadow = !options.isLowSpec;
      glbRoot.add(m);
    }
    if (glbBronzeParts.length > 0) {
      glbRoot.add(new THREE.Mesh(regGlbGeo(mergeSafe(glbBronzeParts)), glbBronzeMat));
    }
    if (glbRopeParts.length > 0) {
      glbRoot.add(new THREE.Mesh(regGlbGeo(mergeSafe(glbRopeParts)), glbRopeMat));
    }

    // Animated Devil's Due Jolly Roger banner at mainmast summit
    const flagGeo = regGlbGeo(new THREE.PlaneGeometry(3.4, 1.75, 10, 4));
    flagGeo.translate(1.7, 0, 0);
    const fPos = flagGeo.attributes.position;
    const fPins = new Float32Array(fPos.count);
    for (let i = 0; i < fPos.count; i++) {
      fPins[i] = THREE.MathUtils.clamp(fPos.getX(i) / 3.4, 0, 1);
    }
    flagGeo.setAttribute('aClothPin', new THREE.Float32BufferAttribute(fPins, 1));
    flagGeo.computeVertexNormals();

    const flagTex = createLegendaryFlagTexture('legendary_devils_due', maxAnisotropy);
    if (flagTex) glbTexs.push(flagTex);
    const flagMat = regGlbMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: flagTex,
        normalMap: textures.sailWeaveNormal,
        normalScale: new THREE.Vector2(0.8, 0.8),
        roughnessMap: textures.sailWeaveRoughness,
        roughness: 0.88,
        side: THREE.DoubleSide,
      })
    );
    applyClothWindShader(flagMat, clothUniforms, true);
    const flagMesh = new THREE.Mesh(flagGeo, flagMat);
    flagMesh.position.copy(mainTopPos);
    flagMesh.rotation.y = Math.PI * 0.5;
    glbRoot.add(flagMesh);

    // Muted warm stern gallery lanterns (eliminates yellow bloom glare)
    const lanternMats: THREE.MeshStandardMaterial[] = [];
    const lanternGlassMat = regGlbMat(
      new THREE.MeshStandardMaterial({
        color: 0xd9a85c,
        emissive: 0xc2701c,
        emissiveIntensity: 0.26,
        roughness: 0.35,
        metalness: 0.2,
      })
    );
    lanternMats.push(lanternGlassMat);
    const lanternGeo = regGlbGeo(new THREE.SphereGeometry(0.22, 8, 6));
    [-1, 1].forEach((s) => {
      const lm = new THREE.Mesh(lanternGeo, lanternGlassMat);
      lm.position.set(s * halfBeam * 0.55, deckY * 0.92, shipLen * 0.435);
      glbRoot.add(lm);
    });
    let lanternLight: THREE.PointLight | null = null;
    if (!options.isLowSpec) {
      lanternLight = new THREE.PointLight(0xffa444, 0.42, 11, 2.0);
      lanternLight.position.set(0, deckY * 1.15, shipLen * 0.45);
      glbRoot.add(lanternLight);
    }

    // Physical broadside cannon barrels + outer-flank muzzles ordered deck-by-deck bow-to-stern
    const portMuzzles: THREE.Vector3[] = [];
    const starboardMuzzles: THREE.Vector3[] = [];
    const portTelParts: THREE.BufferGeometry[] = [];
    const stbdTelParts: THREE.BufferGeometry[] = [];
    const glbCannonParts: THREE.BufferGeometry[] = [];
    const barrelProto = createCannonBarrelGeometry(1.18, 0.14);
    const telSphere = new THREE.SphereGeometry(0.24, 6, 5);
    const gunZs = [-0.21, -0.14, -0.07, 0.0, 0.07, 0.14, 0.21];
    const gunTiers = [
      { y: shipLen * 0.102, baseHalfW: shipLen * 0.129 }, // Upper gun-deck (fires first bow-to-stern)
      { y: shipLen * 0.042, baseHalfW: shipLen * 0.143 }, // Lower gun-deck (follows bow-to-stern)
    ];
    for (const tier of gunTiers) {
      for (const gzNorm of gunZs) {
        const gz = gzNorm * shipLen;
        const taper = 1 - Math.pow(gzNorm / 0.30, 2) * 0.22;
        const xHullWall = tier.baseHalfW * taper;
        const barrelCenterX = xHullWall + 0.16;
        const muzzleX = xHullWall + 0.78;
        pushTransformed(glbCannonParts, barrelProto, [-barrelCenterX, tier.y, gz], [0, 0, Math.PI * 0.5]);
        pushTransformed(glbCannonParts, barrelProto, [barrelCenterX, tier.y, gz], [0, 0, -Math.PI * 0.5]);
        portMuzzles.push(new THREE.Vector3(-muzzleX, tier.y, gz));
        starboardMuzzles.push(new THREE.Vector3(muzzleX, tier.y, gz));
        pushTransformed(portTelParts, telSphere, [-muzzleX, tier.y, gz]);
        pushTransformed(stbdTelParts, telSphere, [muzzleX, tier.y, gz]);
      }
    }
    barrelProto.dispose();
    telSphere.dispose();
    const glbCannonMat = regGlbMat(
      new THREE.MeshStandardMaterial({
        color: 0x26211d,
        roughness: 0.36,
        metalness: 0.88,
      })
    );
    const glbCannonsMesh = new THREE.Mesh(regGlbGeo(mergeSafe(glbCannonParts)), glbCannonMat);
    glbCannonsMesh.castShadow = !options.isLowSpec;
    glbRoot.add(glbCannonsMesh);

    const portTelegraphMat = regGlbMat(
      new THREE.MeshBasicMaterial({
        color: 0xff6b1a,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const portTelegraphMesh = new THREE.Mesh(regGlbGeo(mergeSafe(portTelParts)), portTelegraphMat);
    portTelegraphMesh.visible = false;
    portTelegraphMesh.renderOrder = 3;
    glbRoot.add(portTelegraphMesh);

    const starboardTelegraphMat = regGlbMat(
      new THREE.MeshBasicMaterial({
        color: 0xff6b1a,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const starboardTelegraphMesh = new THREE.Mesh(
      regGlbGeo(mergeSafe(stbdTelParts)),
      starboardTelegraphMat
    );
    starboardTelegraphMesh.visible = false;
    starboardTelegraphMesh.renderOrder = 3;
    glbRoot.add(starboardTelegraphMesh);

    return {
      root: glbRoot,
      sails: glbSails,
      flagMesh,
      clothUniforms,
      hullUniforms,
      brokenMastGroup: null,
      brokenMastPivotLocal: new THREE.Vector3(),
      lanternMats,
      lanternLight,
      portMuzzles,
      starboardMuzzles,
      bowMuzzles: [
        new THREE.Vector3(-halfBeam * 0.38, deckY * 0.72, -shipLen * 0.35),
        new THREE.Vector3(halfBeam * 0.38, deckY * 0.72, -shipLen * 0.35),
      ],
      sternMuzzles: [
        new THREE.Vector3(-halfBeam * 0.38, deckY * 0.78, shipLen * 0.41),
        new THREE.Vector3(halfBeam * 0.38, deckY * 0.78, shipLen * 0.41),
      ],
      swivelMuzzles: [
        new THREE.Vector3(-halfBeam * 0.86, deckY * 1.06, -shipLen * 0.16),
        new THREE.Vector3(halfBeam * 0.86, deckY * 1.06, -shipLen * 0.16),
        new THREE.Vector3(-halfBeam * 0.84, deckY * 1.12, shipLen * 0.18),
        new THREE.Vector3(halfBeam * 0.84, deckY * 1.12, shipLen * 0.18),
      ],
      mortarMuzzle: new THREE.Vector3(0, deckY * 1.16, -shipLen * 0.04),
      mortarMuzzles: [
        new THREE.Vector3(-halfBeam * 0.28, deckY * 1.16, -shipLen * 0.05),
        new THREE.Vector3(halfBeam * 0.28, deckY * 1.16, -shipLen * 0.05),
      ],
      portTelegraphMesh,
      starboardTelegraphMesh,
      portTelegraphMat,
      starboardTelegraphMat,
      updateClipPlane: () => {
        sailClipPlane.copy(localSailClip).applyMatrix4(glbRoot.matrixWorld);
      },
      applyCustomization: () => {},
      disposables: {
        geometries: glbGeos,
        materials: glbMats,
        textures: glbTexs,
      },
    };
  }

  const initialCustom = normalizeCustomization(options.customization ?? DEFAULT_SHIP_CUSTOMIZATION);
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
  const heavyLevel = options.heavyLevel ?? 1;
  const isJackdaw = spec.id === 'brig_jackdaw';
  const isMorrigan = spec.id === 'rogue_morrigan';
  const isImpoluto = spec.id === 'legendary_impoluto';
  const isDamaNegra = spec.id === 'legendary_dama_negra';
  const isHmsPrince = spec.id === 'legendary_hms_prince';
  const isRoyalSovereign = spec.id === 'legendary_royal_sovereign';
  const isHmsFearless = spec.id === 'legendary_hms_fearless';
  const isQueenAnne = spec.id === 'legendary_queen_anne';
  const isStormFortress = spec.id === 'legendary_storm_fortress';
  const isCouronne = spec.id === 'legendary_couronne';
  const isFormidable = spec.id === 'legendary_formidable';
  const isCauldron = spec.id === 'legendary_cauldron';
  const isUntamed = spec.id === 'legendary_untamed';
  const isGoliath = spec.id === 'legendary_goliath';
  const isDevilsDue = spec.id === 'legendary_devils_due';
  const isEmperor = spec.id === 'legendary_emperor';
  const isSchooner = spec.shipClass === 'schooner';
  const isGalleonOrLeg = spec.shipClass === 'galleon' || spec.isLegendary;
  const sternRake = isGalleonOrLeg ? 0.25 : isJackdaw ? 0.23 : 0.20;
  const poopStartT =
    isHmsPrince || isRoyalSovereign || isDevilsDue || isEmperor || isCouronne || isFormidable
      ? 0.63
      : isGalleonOrLeg
      ? 0.65
      : isSchooner
      ? 0.72
      : isJackdaw
      ? 0.67
      : 0.68;
  const poopRise =
    H *
    (isHmsPrince || isRoyalSovereign || isDamaNegra || isDevilsDue || isEmperor || isCouronne || isFormidable
      ? 0.48
      : isGalleonOrLeg
      ? 0.44
      : isSchooner
      ? 0.24
      : isJackdaw
      ? 0.33
      : 0.30);

  // Calibrated Photorealistic Salt-Weathered Oak, Teak, Copper-Sheathed & Tarnished Bronze PBR Materials
  const hullMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.hullPlankMap,
      normalMap: textures.hullPlankNormal,
      normalScale: new THREE.Vector2(1.65, 1.65),
      roughnessMap: textures.hullRoughnessMap,
      aoMap: textures.hullAoMap,
      aoMapIntensity: 0.82,
      roughness: 0.82,
      metalness: 0.05,
      clearcoat: 0.14,
      clearcoatRoughness: 0.56,
      vertexColors: true,
      side: THREE.DoubleSide,
    })
  );
  const hullUniforms: HullDamageUniforms = {
    uDamageLevel: { value: 0 },
    uScorchIntensity: { value: 0 },
    uScorchZones: {
      value: [
        new THREE.Vector4(0, 0, 0, 0),
        new THREE.Vector4(0, 0, 0, 0),
        new THREE.Vector4(0, 0, 0, 0),
        new THREE.Vector4(0, 0, 0, 0),
      ],
    },
  };

  hullMat.customProgramCacheKey = () => 'pirate-oak-copper-hull-v2';
  hullMat.onBeforeCompile = (shader) => {
    shader.uniforms.uDamageLevel = hullUniforms.uDamageLevel;
    shader.uniforms.uScorchIntensity = hullUniforms.uScorchIntensity;
    shader.uniforms.uScorchZones = hullUniforms.uScorchZones;

    shader.vertexShader =
      'attribute float aHullZone;\nvarying float vHullZone;\nvarying vec2 vHullWorldUV;\nvarying vec3 vHullLocalPos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvHullZone = aHullZone;\nvHullWorldUV = position.zx;\nvHullLocalPos = position;'
      );
    shader.fragmentShader =
      'varying float vHullZone;\nvarying vec2 vHullWorldUV;\nvarying vec3 vHullLocalPos;\n' +
      'uniform float uDamageLevel;\nuniform float uScorchIntensity;\nuniform vec4 uScorchZones[4];\n' +
      'float hullNoise(vec2 p) {\n' +
      '  vec2 i = floor(p);\n' +
      '  vec2 f = fract(p);\n' +
      '  f = f * f * (3.0 - 2.0 * f);\n' +
      '  float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);\n' +
      '  float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);\n' +
      '  float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);\n' +
      '  float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);\n' +
      '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);\n' +
      '}\n' +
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
            vec3 copperBase = mix(vec3(0.32, 0.21, 0.15), vec3(0.20, 0.33, 0.27), patVar * 0.62);
            copperBase *= (1.0 - seam * 0.28);
            diffuseColor.rgb = mix(diffuseColor.rgb, copperBase, copperMask * 0.58);
          }
          float splashZone = (1.0 - smoothstep(0.35, 0.49, vHullZone)) * smoothstep(0.28, 0.34, vHullZone);
          diffuseColor.rgb *= (1.0 - splashZone * 0.26);

          float scorchAccum = 0.0;
          if (uScorchIntensity > 0.01 || uDamageLevel > 0.15) {
            float nStreak = hullNoise(vHullWorldUV * vec2(0.8, 2.6)) * 0.65 + hullNoise(vHullWorldUV * 4.5) * 0.35;
            for (int i = 0; i < 4; i++) {
              vec4 sz = uScorchZones[i];
              if (sz.w > 0.01) {
                vec3 diff = (vHullLocalPos - sz.xyz) * vec3(1.15, 0.95, 0.62);
                float dist = length(diff);
                float rad = mix(2.8, 5.2, sz.w);
                float patchMask = (1.0 - smoothstep(rad * 0.25, rad, dist + (nStreak - 0.5) * 1.9)) * sz.w;
                scorchAccum = max(scorchAccum, patchMask);
              }
            }
            float generalChar = smoothstep(0.32, 0.85, nStreak) * uScorchIntensity * 0.52 * smoothstep(0.25, 0.85, vHullZone);
            scorchAccum = clamp(max(scorchAccum * (0.45 + 0.55 * uScorchIntensity), generalChar), 0.0, 0.92);
            vec3 charredCol = mix(vec3(0.055, 0.042, 0.036), vec3(0.14, 0.08, 0.045), smoothstep(0.45, 0.9, nStreak));
            diffuseColor.rgb = mix(diffuseColor.rgb, charredCol, scorchAccum);
            // Waterlogged hull darkening when taking on water below 40% HP
            float floodDark = clamp((uDamageLevel - 0.6) * 1.5, 0.0, 1.0) * (1.0 - smoothstep(0.45, 0.72, vHullZone));
            diffuseColor.rgb *= (1.0 - floodDark * 0.28);
          }`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          float wetBottom = 1.0 - smoothstep(0.32, 0.48, vHullZone);
          roughnessFactor = mix(roughnessFactor, 0.34, wetBottom * 0.72);
          roughnessFactor = mix(roughnessFactor, 0.96, clamp(uScorchIntensity * 0.55, 0.0, 0.65));`
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
          float copperMetal = 1.0 - smoothstep(0.30, 0.35, vHullZone);
          metalnessFactor = mix(metalnessFactor, 0.54, copperMetal);`
        );
  };

  const darkOakMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x624024,
      map: textures.hullPlankMap,
      normalMap: textures.hullPlankNormal,
      normalScale: new THREE.Vector2(1.35, 1.35),
      roughnessMap: textures.hullRoughnessMap,
      aoMap: textures.hullAoMap,
      aoMapIntensity: 0.75,
      roughness: 0.80,
      metalness: 0.03,
    })
  );

  // Signature AC4 weathered oxblood inner gunport wood with oak grain & AO
  const crimsonWoodMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x7c201c,
      map: textures.hullPlankMap,
      normalMap: textures.hullPlankNormal,
      normalScale: new THREE.Vector2(1.10, 1.10),
      roughnessMap: textures.hullRoughnessMap,
      aoMap: textures.hullAoMap,
      aoMapIntensity: 0.70,
      roughness: 0.82,
      metalness: 0.03,
    })
  );

  const deckMat = regMat(
    new THREE.MeshStandardMaterial({
      map: textures.woodDeckMap,
      normalMap: textures.woodDeckNormal,
      normalScale: new THREE.Vector2(1.35, 1.35),
      roughnessMap: textures.woodDeckRoughness,
      aoMap: textures.woodDeckAoMap,
      aoMapIntensity: 0.78,
      roughness: 0.88,
      metalness: 0.03,
      side: THREE.DoubleSide,
    })
  );

  // Aged tarnished antique gold/bronze trim (#b8860b & #5c4018 — eliminates bright flat yellow-orange)
  const antiqueGoldBase = new THREE.Color(0xb8860b);
  const darkBronzeBase = new THREE.Color(0x5c4018);
  const temperedTrimColor = new THREE.Color(spec.trimColor)
    .lerp(antiqueGoldBase, 0.72)
    .lerp(darkBronzeBase, 0.28);

  const trimMat = regMat(
    new THREE.MeshStandardMaterial({
      color: temperedTrimColor,
      normalMap: textures.metalNormalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughnessMap: textures.metalRoughnessMap,
      roughness: 0.35,
      metalness: 0.75,
    })
  );

  // Dark walnut timber for recessed stern cabin window frames & cross mullions
  const darkWalnutMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x2b1b11,
      roughness: 0.78,
      metalness: 0.04,
    })
  );

  // Blackened forged cast iron for authentic cannons, anchors, iron rams, lantern cages & strakes
  const ironMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x202428,
      normalMap: textures.metalNormalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: textures.metalRoughnessMap,
      roughness: 0.52,
      metalness: 0.86,
    })
  );

  // Deep aged naval bronze (#5c4018 / #b8860b) for stern fittings, lantern caps, chase cannons & bell
  const brassMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c4018,
      normalMap: textures.metalNormalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: textures.metalRoughnessMap,
      roughness: 0.35,
      metalness: 0.75,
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
    uSailDeploy: { value: 1.0 },
    uLocalWind: { value: new THREE.Vector2(0, -1) },
    uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4) },
    uSunIntensity: { value: 1.0 },
    uDamageTear: { value: 0.0 },
  };

  // Physical woven linen canvas — weave normal + roughness maps + subtle sheen + directional wind cloth shader + backlit translucency
  const emblemSailMat = regMat(
    new THREE.MeshPhysicalMaterial({
      map: sailTex,
      normalMap: textures.sailWeaveNormal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: textures.sailWeaveRoughness,
      roughness: 0.94,
      metalness: 0.0,
      sheen: 0.30,
      sheenRoughness: 0.82,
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
  const legPlainSailTex = !isJackdaw ? createLegendaryPlainSailTexture(spec.id, maxAnisotropy) : null;
  if (legPlainSailTex) {
    localTextures.push(legPlainSailTex);
  }

  const plainSailMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: isJackdaw || legPlainSailTex ? 0xffffff : spec.sailColor,
      map: isJackdaw && jackdawTrimTex ? jackdawTrimTex : legPlainSailTex ?? textures.plainSailMap,
      normalMap: textures.sailWeaveNormal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: textures.sailWeaveRoughness,
      roughness: 0.94,
      metalness: 0.0,
      sheen: 0.28,
      sheenRoughness: 0.84,
      sheenColor: new THREE.Color(isJackdaw ? 0xe3b242 : isEmperor ? 0x93c5fd : 0xe6dac4),
      side: THREE.DoubleSide,
    })
  );
  applyClothWindShader(plainSailMat, clothUniforms, false);

  // 1:1 Screenshot 2: Contrasting golden-amber bowsprit jibs & spritsails for The Emperor of the Seas
  let emperorGoldJibMat: THREE.MeshPhysicalMaterial | null = null;
  if (isEmperor) {
    emperorGoldJibMat = regMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xe6b228,
        map: textures.plainSailMap,
        normalMap: textures.sailWeaveNormal,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughnessMap: textures.sailWeaveRoughness,
        roughness: 0.92,
        metalness: 0.0,
        sheen: 0.35,
        sheenRoughness: 0.78,
        sheenColor: new THREE.Color(0xfef08a),
        side: THREE.DoubleSide,
      })
    );
    applyClothWindShader(emperorGoldJibMat, clothUniforms, false);
  }

  // Batch arrays to keep Android/mobile draw calls minimal
  const oakParts: THREE.BufferGeometry[] = [];
  const crimsonParts: THREE.BufferGeometry[] = [];
  const trimParts: THREE.BufferGeometry[] = [];
  const ironParts: THREE.BufferGeometry[] = [];
  const steelParts: THREE.BufferGeometry[] = [];
  const brassParts: THREE.BufferGeometry[] = [];
  const mastParts: THREE.BufferGeometry[] = [];
  const ropeParts: THREE.BufferGeometry[] = [];

  const sternRakeZAt = (t: number, y: number, keelY: number): number =>
    computeSternRakeZ(t, y, keelY, sternRake);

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

  const baseHullColorsSnapshot = new Float32Array((hullGeo.attributes.color as THREE.BufferAttribute).array as Float32Array);
  const defaultTrimHex = spec.trimColor;
  const defaultPlainSailHex = isJackdaw || legPlainSailTex ? 0xffffff : spec.sailColor;

  // 2. Sculpted Cutwater Stem, Keel Timber, Raked Sternpost & Tapered Iron-Hinged Rudder
  oakParts.push(createCutwaterGeometry(L, H));
  const keelGeo = new THREE.BoxGeometry(0.26, H * 0.16, L * 0.84);
  keelGeo.translate(0, -H * 0.52, L * 0.08);
  oakParts.push(keelGeo);

  // Raked oak sternpost (dümen bodoslaması) rising seamlessly from keel to waterline & lower transom
  const spSec = sampleHullSection(1, L, W, H, poopStartT, poopRise);
  const spTopY = spSec.deckY * 0.92;
  const spBotY = spSec.keelY - 0.06;
  const spHeight = Math.max(1.2, spTopY - spBotY);
  const spMidY = (spTopY + spBotY) * 0.5;
  const spTopZ = spSec.z + sternRakeZAt(1, spTopY, spSec.keelY);
  const spBotZ = spSec.z + sternRakeZAt(1, spBotY, spSec.keelY);
  const spMidZ = (spTopZ + spBotZ) * 0.5;
  const spRakeAngle = Math.atan2(spTopZ - spBotZ, spHeight);

  pushTransformed(
    oakParts,
    new THREE.BoxGeometry(0.32, spHeight, 0.42),
    [0, spMidY, spMidZ - 0.04],
    [spRakeAngle, 0, 0]
  );

  // Tapered wooden rudder blade (dümen palası) hinged directly onto the aft face of the sternpost
  const rudShape = new THREE.Shape();
  const rudH = spHeight * 0.92;
  const rudTopW = 0.52;
  const rudBotW = Math.max(1.05, H * 0.34);
  rudShape.moveTo(0, -rudH * 0.5);
  rudShape.lineTo(rudBotW, -rudH * 0.48);
  rudShape.lineTo(rudBotW * 0.92, -rudH * 0.05);
  rudShape.lineTo(rudTopW, rudH * 0.5);
  rudShape.lineTo(0, rudH * 0.5);
  rudShape.closePath();

  const rudExtrude = new THREE.ExtrudeGeometry(rudShape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  // Rotate so shape +X points aft (+Z) and extrusion depth sits centered along X
  rudExtrude.translate(0, 0, -0.11);
  rudExtrude.rotateY(-Math.PI / 2);
  rudExtrude.rotateX(spRakeAngle);
  rudExtrude.translate(0, spMidY - spHeight * 0.03, spMidZ + 0.16);
  oakParts.push(rudExtrude);

  // 4 forged iron pintle/gudgeon strap hinges binding rudder cleanly to sternpost + brass collar
  for (let rh = 0; rh < 4; rh++) {
    const f = 0.12 + (rh / 3) * 0.72;
    const hy = THREE.MathUtils.lerp(spBotY + 0.2, spTopY - 0.3, f);
    const hz = THREE.MathUtils.lerp(spBotZ, spTopZ, f);
    const strapLen = THREE.MathUtils.lerp(rudBotW * 0.78, rudTopW * 0.85, f) + 0.28;
    pushTransformed(
      ironParts,
      new THREE.BoxGeometry(0.36, 0.085, strapLen),
      [0, hy, hz + strapLen * 0.32],
      [spRakeAngle, 0, 0]
    );
    pushTransformed(
      brassParts,
      new THREE.CylinderGeometry(0.055, 0.055, 0.22, 6),
      [0, hy, hz + 0.16]
    );
  }

  // 3. Conforming Curved Teak Decks (Main, Forecastle & Raised Poop Deck — inset cleanly inside hull)
  const mainDeckGeo = regGeo(
    createConformingDeckGeometry(L, W, H, 0.06, 0.96, (_t, sec) => sec.deckY, poopStartT, poopRise, 0.835, sternRake)
  );
  const mainDeckMesh = new THREE.Mesh(mainDeckGeo, deckMat);
  mainDeckMesh.receiveShadow = true;
  root.add(mainDeckMesh);

  const foreDeckGeo = regGeo(
    createConformingDeckGeometry(L, W, H, 0.06, 0.27, (_t, sec) => sec.gunwaleY - 0.04, poopStartT, poopRise, 0.84, sternRake)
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
    // Companionway stair stringers & brass handrail
    [-0.29, 0.29].forEach((rx) => {
      pushTransformed(
        oakParts,
        new THREE.BoxGeometry(0.06, 0.08, Math.hypot(0.62, foreWallH)),
        [sx + rx, foreAftSec.deckY + foreWallH * 0.5, foreAftSec.z + 0.34],
        [Math.atan2(foreWallH, 0.62), 0, 0]
      );
    });
  });

  const poopDeckGeo = regGeo(
    createConformingDeckGeometry(L, W, H, poopStartT, 0.992, (_t, sec) => sec.gunwaleY - 0.06, poopStartT, poopRise, 0.835, sternRake)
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
    // Companionway stair stringers & handrail up to quarterdeck
    [-0.30, 0.30].forEach((rx) => {
      pushTransformed(
        oakParts,
        new THREE.BoxGeometry(0.06, 0.08, Math.hypot(0.75, qWallH)),
        [sx + rx, qFrontSec.deckY + qWallH * 0.5, qFrontSec.z - 0.42],
        [-Math.atan2(qWallH, 0.75), 0, 0]
      );
    });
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

  // Side Forecastle & Quarterdeck Oak Railings (turned balusters + curved handrail)
  const sideBalProto = new THREE.CylinderGeometry(0.032, 0.040, 0.42, 5);
  [-1, 1].forEach((side) => {
    [
      [0.09, 0.26, 4],
      [poopStartT + 0.02, 0.96, 6],
    ].forEach(([tA, tB, posts]) => {
      const rPts: THREE.Vector3[] = [];
      for (let p = 0; p <= posts; p++) {
        const pt = THREE.MathUtils.lerp(tA, tB, p / posts);
        const s = sampleHullSection(pt, L, W, H, poopStartT, poopRise);
        const rx = side * (s.halfW * 0.88);
        const ry = s.gunwaleY + 0.44;
        const rz = s.z + sternRakeZAt(pt, ry, s.keelY);
        rPts.push(new THREE.Vector3(rx, ry, rz));
        pushTransformed(oakParts, sideBalProto, [rx, s.gunwaleY + 0.22, rz]);
      }
      oakParts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rPts), posts * 2, 0.048, 5, false));
    });
  });
  sideBalProto.dispose();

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
    isDamaNegra ||
    isHmsPrince ||
    isRoyalSovereign ||
    isHmsFearless ||
    isStormFortress ||
    isQueenAnne ||
    isCouronne ||
    isFormidable ||
    isCauldron ||
    isUntamed ||
    isGoliath ||
    isDevilsDue ||
    isEmperor;

  if (
    (armorLevel >= 2 || spec.isLegendary) &&
    !isJackdaw &&
    !isDamaNegra &&
    !isRoyalSovereign &&
    !isHmsPrince &&
    !isHmsFearless &&
    !isDevilsDue &&
    !isEmperor &&
    !isCouronne &&
    !isUntamed
  ) {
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
  } else if (isStormFortress) {
    // STORM FORTRESS (AC Rogue): Heavy dark iron & crimson-striped 3D armor plates across port, starboard & bow;
    // the aft stern/rudder section (t > 0.72) stays visibly unarmored to signal the rear weak spot!
    for (let i = 0; i < 10; i++) {
      const t = 0.14 + (i / 9) * 0.56;
      const sec = sampleHullSection(t, L, W, H, poopStartT, poopRise);
      const lowY = THREE.MathUtils.lerp(sec.keelY, sec.gunwaleY, 0.50);
      const highY = THREE.MathUtils.lerp(sec.keelY, sec.gunwaleY, 0.79);
      [-1, 1].forEach((side) => {
        // Thick riveted dark steel/iron flank armor plates
        pushTransformed(
          ironParts,
          new THREE.BoxGeometry(0.24, H * 0.34, L * 0.056),
          [side * (sec.halfW * 1.005), lowY, sec.z],
          [0, 0, side * 0.08]
        );
        pushTransformed(
          steelParts,
          new THREE.BoxGeometry(0.20, H * 0.18, L * 0.052),
          [side * (sec.halfW * 0.985), highY, sec.z],
          [0, 0, side * -0.05]
        );
        // Crimson-painted armor stripe bands bolted over each plate
        pushTransformed(
          crimsonParts,
          new THREE.BoxGeometry(0.26, H * 0.085, L * 0.058),
          [side * (sec.halfW * 1.015), THREE.MathUtils.lerp(sec.keelY, sec.gunwaleY, 0.64), sec.z],
          [0, 0, side * 0.04]
        );
      });
    }
    // Reinforced Bow / Front armor shield plates protecting the prow cheeks & cutwater
    for (let b = 0; b < 4; b++) {
      const bt = 0.04 + b * 0.028;
      const bSec = sampleHullSection(bt, L, W, H, poopStartT, poopRise);
      const midY = THREE.MathUtils.lerp(bSec.keelY, bSec.gunwaleY, 0.60);
      [-1, 1].forEach((side) => {
        pushTransformed(
          ironParts,
          new THREE.BoxGeometry(0.24, H * 0.50, L * 0.036),
          [side * (bSec.halfW * 0.98), midY, bSec.z],
          [0.12, side * -0.34, side * 0.10]
        );
        pushTransformed(
          crimsonParts,
          new THREE.BoxGeometry(0.27, H * 0.10, L * 0.038),
          [side * (bSec.halfW * 1.01), THREE.MathUtils.lerp(bSec.keelY, bSec.gunwaleY, 0.72), bSec.z],
          [0.12, side * -0.34, side * 0.08]
        );
      });
    }
    // Center bow iron breastplate
    pushTransformed(ironParts, new THREE.BoxGeometry(W * 0.16, H * 0.56, 0.42), [0, H * 0.24, -L * 0.495], [0.24, 0, 0]);
    pushTransformed(crimsonParts, new THREE.BoxGeometry(W * 0.18, H * 0.12, 0.46), [0, H * 0.36, -L * 0.505], [0.24, 0, 0]);
  } else if (isHmsFearless) {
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

  // Curved gilded stern crown arch / double-arch taffrail & carved oak transom reliefs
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
      [1, 0.36, 1]
    );
    // Carved gilded side stern scrollwork pilasters & central heraldic medallion for brigs/frigates/galleons
    [-1, 1].forEach((side) => {
      pushTransformed(
        trimParts,
        new THREE.BoxGeometry(0.18, poopRise * 0.96, 0.22),
        [side * sternSpanW * 0.48, winYAt(0.46), winZAt(winYAt(0.46))],
        [sternRake * 0.65, 0, side * 0.10]
      );
    });
    pushTransformed(trimParts, new THREE.CylinderGeometry(0.28, 0.24, 0.18, 10), [0, sternTopY + 0.02, sternTopZ + 0.14], [Math.PI / 2, 0, 0]);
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
    new THREE.BoxGeometry(sternSpanW * (isManOWar ? 1.06 : 0.98), 0.18, 0.28),
    [0, sillY, winZAt(sillY)]
  );
  // Full-height hull-aligned wooden transom counter panel closing space from cabin sill cleanly down to waterline/keel
  const transomShape = new THREE.Shape();
  const trTopY = sillY + 0.08;
  const trBotY = sternSec.keelY + 0.08;
  const trSteps = 8;
  for (let i = 0; i <= trSteps; i++) {
    const f = i / trSteps;
    const y = THREE.MathUtils.lerp(trTopY, trBotY, f);
    const hr = THREE.MathUtils.clamp((y - sternSec.keelY) / Math.max(0.1, sternSec.gunwaleY - sternSec.keelY), 0, 1);
    const cosA = Math.pow(Math.max(0.001, 1.0 - hr), 1.0 / 0.84);
    const sinA = Math.sqrt(Math.max(0, 1.0 - cosA * cosA));
    const tumble = sinA > 0.68 ? 1.0 - (sinA - 0.68) * 0.46 : 1.0;
    const pinch = THREE.MathUtils.lerp(0.16, 1.0, THREE.MathUtils.smoothstep(hr, 0.0, 0.62));
    const hw = Math.max(0.18, sternSec.halfW * sinA * tumble * pinch * 0.985);
    if (i === 0) transomShape.moveTo(-hw, y);
    else transomShape.lineTo(-hw, y);
  }
  for (let i = trSteps; i >= 0; i--) {
    const f = i / trSteps;
    const y = THREE.MathUtils.lerp(trTopY, trBotY, f);
    const hr = THREE.MathUtils.clamp((y - sternSec.keelY) / Math.max(0.1, sternSec.gunwaleY - sternSec.keelY), 0, 1);
    const cosA = Math.pow(Math.max(0.001, 1.0 - hr), 1.0 / 0.84);
    const sinA = Math.sqrt(Math.max(0, 1.0 - cosA * cosA));
    const tumble = sinA > 0.68 ? 1.0 - (sinA - 0.68) * 0.46 : 1.0;
    const pinch = THREE.MathUtils.lerp(0.16, 1.0, THREE.MathUtils.smoothstep(hr, 0.0, 0.62));
    const hw = Math.max(0.18, sternSec.halfW * sinA * tumble * pinch * 0.985);
    transomShape.lineTo(hw, y);
  }
  transomShape.closePath();

  const transomGeo = new THREE.ExtrudeGeometry(transomShape, {
    depth: 0.24,
    bevelEnabled: false,
  });
  // Shear every vertex Z to follow the exact hull stern rake so it sits flush with zero gap or Z-fighting
  const tPos = transomGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < tPos.count; i++) {
    const vy = tPos.getY(i);
    const vz = tPos.getZ(i);
    tPos.setZ(i, sternSec.z + sternRakeZAt(1, vy, sternSec.keelY) + vz - 0.14);
  }
  transomGeo.computeVertexNormals();
  oakParts.push(transomGeo);

  // Horizontal gilded transom molding bar halfway between cabin sill and waterline
  const midTransomY = (sillY + Math.max(0.1, sternSec.deckY * 0.2)) * 0.52;
  const midHr = THREE.MathUtils.clamp((midTransomY - sternSec.keelY) / Math.max(0.1, sternSec.gunwaleY - sternSec.keelY), 0, 1);
  const midSpan = sternSec.halfW * 1.62 * THREE.MathUtils.lerp(0.45, 1.0, midHr);
  pushTransformed(
    trimParts,
    new THREE.BoxGeometry(midSpan, 0.12, 0.16),
    [0, midTransomY, sternSec.z + sternRakeZAt(1, midTransomY, sternSec.keelY) + 0.12]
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

  // Recessed Dark Walnut Framed Cabin Windows with Reflective Dark Glass & Subtle Warm Candle Glow
  const lanternMats: THREE.MeshStandardMaterial[] = [];
  let lanternLight: THREE.PointLight | null = null;
  let cabinWinMat: THREE.MeshStandardMaterial | null = null;
  if (spec.hasLanterns) {
    cabinWinMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.sternWindowMap,
        emissiveMap: textures.sternWindowMap,
        color: 0x263b4d,
        emissive: 0xffb347,
        emissiveIntensity: 0.2,
        roughness: 0.12,
        metalness: 0.25,
      })
    );
    cabinWinMat.userData = { isCabinWindow: true };

    const lanternGlassMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xffe4aa,
        emissive: 0xffa638,
        emissiveIntensity: 0.78,
        roughness: 0.22,
        metalness: 0.12,
      })
    );
    lanternMats.push(cabinWinMat, lanternGlassMat);

    const winParts: THREE.BufferGeometry[] = [];
    const walnutFrameParts: THREE.BufferGeometry[] = [];
    const glassParts: THREE.BufferGeometry[] = [];
    const winTiers = isManOWar ? [0.18, 0.45, 0.72] : isGalleonOrLeg ? [0.30, 0.72] : [0.42];

    winTiers.forEach((tierFrac, tIdx) => {
      const tierSpan = isManOWar ? sternSpanW * (0.88 + tIdx * 0.07) : sternSpanW;
      const winCountHalf = isManOWar ? 4 : 2;
      const winW = tierSpan / (winCountHalf * 2 + 2.4);
      const winH = Math.max(0.42, poopRise * (isManOWar ? 0.22 : isGalleonOrLeg ? 0.30 : 0.48));
      const wy = winYAt(tierFrac);
      const wz = winZAt(wy);
      const winGeoProto = new THREE.BoxGeometry(winW * 0.94, winH * 0.94, 0.09);

      for (let w = -winCountHalf; w <= winCountHalf; w++) {
        const wx = w * (tierSpan / (winCountHalf * 2 + 1.2));
        // Slightly recessed reflective dark glass pane
        pushTransformed(winParts, winGeoProto, [wx, wy, wz - 0.05], [sternRake * 0.65, 0, 0]);
        // Projecting dark walnut outer casement frame (top, bottom, left, right + slim cross mullions)
        pushTransformed(walnutFrameParts, new THREE.BoxGeometry(winW + 0.10, 0.075, 0.18), [wx, wy + winH * 0.50, wz + 0.02], [sternRake * 0.65, 0, 0]);
        pushTransformed(walnutFrameParts, new THREE.BoxGeometry(winW + 0.10, 0.075, 0.18), [wx, wy - winH * 0.50, wz + 0.02], [sternRake * 0.65, 0, 0]);
        pushTransformed(walnutFrameParts, new THREE.BoxGeometry(0.065, winH + 0.06, 0.18), [wx - winW * 0.48, wy, wz + 0.02], [sternRake * 0.65, 0, 0]);
        pushTransformed(walnutFrameParts, new THREE.BoxGeometry(0.065, winH + 0.06, 0.18), [wx + winW * 0.48, wy, wz + 0.02], [sternRake * 0.65, 0, 0]);
        pushTransformed(walnutFrameParts, new THREE.BoxGeometry(winW * 0.92, 0.035, 0.10), [wx, wy, wz + 0.005], [sternRake * 0.65, 0, 0]);
        pushTransformed(walnutFrameParts, new THREE.BoxGeometry(0.035, winH * 0.92, 0.10), [wx, wy, wz + 0.005], [sternRake * 0.65, 0, 0]);
        // Aged bronze divider pilaster between window bays
        if (w < winCountHalf) {
          pushTransformed(
            brassMat ? trimParts : trimParts,
            new THREE.CylinderGeometry(0.045, 0.055, winH + 0.18, 6),
            [wx + tierSpan / (winCountHalf * 4 + 2.4), wy, wz + 0.05],
            [sternRake * 0.65, 0, 0]
          );
        }
      }

      if (isManOWar) {
        // Horizontal dark mahogany & aged bronze rosette frieze separating tiers
        pushTransformed(crimsonParts, new THREE.BoxGeometry(tierSpan * 1.01, 0.16, 0.22), [0, wy - winH * 0.68, wz + 0.04], [sternRake * 0.65, 0, 0]);
        for (let r = -3; r <= 3; r++) {
          pushTransformed(trimParts, new THREE.BoxGeometry(0.16, 0.10, 0.26), [r * tierSpan * 0.13, wy - winH * 0.68, wz + 0.06], [sternRake * 0.65, 0, 0]);
        }
        // Wraparound Quarter-Gallery recessed walnut side windows
        [-1, 1].forEach((side) => {
          for (let q = 0; q < 2; q++) {
            const qx = side * (tierSpan * 0.52 - q * 0.16);
            const qz = wz - 0.55 - q * 0.72;
            pushTransformed(winParts, winGeoProto, [qx - side * 0.04, wy, qz], [0, side * Math.PI * 0.44, 0]);
            pushTransformed(walnutFrameParts, new THREE.BoxGeometry(winW + 0.09, 0.075, 0.18), [qx + side * 0.02, wy + winH * 0.50, qz], [0, side * Math.PI * 0.44, 0]);
            pushTransformed(walnutFrameParts, new THREE.BoxGeometry(winW + 0.09, 0.075, 0.18), [qx + side * 0.02, wy - winH * 0.50, qz], [0, side * Math.PI * 0.44, 0]);
          }
        });
      }

      // Carved dark oak transom pilasters flanking outer stern window bays
      [-1, 1].forEach((side) => {
        pushTransformed(
          walnutFrameParts,
          new THREE.BoxGeometry(0.18, winH + 0.28, 0.22),
          [side * (tierSpan * 0.49), wy, wz + 0.03],
          [sternRake * 0.65, 0, 0]
        );
      });
      winGeoProto.dispose();
    });

    if (isManOWar) {
      // Curved semi-elliptical lower stern balcony apron + aged bronze vertical ribs + rudder counter trim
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
      const lowCounterY = balRowY - 0.52;
      pushTransformed(
        trimParts,
        new THREE.TorusGeometry(balSpan * 0.42, 0.075, 5, 16, Math.PI),
        [0, lowCounterY, winZAt(lowCounterY) + 0.06],
        [Math.PI / 2, 0, 0],
        [1.0, 0.20, 1.0]
      );
    }

    // Aft Lanterns with dark wrought-iron/bronze metal bodies, vertical cage bars & warm glowing glass
    const lanGlassProto = new THREE.CylinderGeometry(0.15, 0.105, 0.40, 6);
    const lanCapProto = new THREE.ConeGeometry(0.25, 0.26, 6);
    const lanBaseProto = new THREE.CylinderGeometry(0.16, 0.07, 0.16, 6);
    const lanFinialProto = new THREE.SphereGeometry(0.055, 6, 5);
    const lanRibProto = new THREE.BoxGeometry(0.032, 0.44, 0.032);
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
      // Dark wrought-iron & bronze lantern housing cap, base, finial & 4 vertical cage bars
      pushTransformed(ironParts, lanCapProto, [lx, ly + 0.31 * sc, lz], [0, 0, 0], [sc, sc, sc]);
      pushTransformed(brassParts, lanFinialProto, [lx, ly + 0.46 * sc, lz], [0, 0, 0], [sc, sc, sc]);
      pushTransformed(brassParts, lanBaseProto, [lx, ly - 0.25 * sc, lz], [0, 0, 0], [sc, sc, sc]);
      for (let ri = 0; ri < 4; ri++) {
        const ra = ri * (Math.PI * 0.5) + Math.PI * 0.25;
        pushTransformed(
          ironParts,
          lanRibProto,
          [lx + Math.cos(ra) * 0.145 * sc, ly, lz + Math.sin(ra) * 0.145 * sc],
          [0, ra, 0],
          [sc, sc, sc]
        );
      }
      // Curved wrought-iron S-bracket connecting stern taffrail up to lantern base
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(lx, sternTopY + 0.08, sternTopZ + 0.05),
        new THREE.Vector3(lx, sternTopY + 0.42, sternTopZ + 0.24),
        new THREE.Vector3(lx, ly - 0.24 * sc, lz),
      ]);
      ironParts.push(new THREE.TubeGeometry(armCurve, 8, 0.044, 5, false));
    });
    lanGlassProto.dispose();
    lanCapProto.dispose();
    lanBaseProto.dispose();
    lanFinialProto.dispose();
    lanRibProto.dispose();

    root.add(new THREE.Mesh(regGeo(mergeSafe(winParts)), cabinWinMat));
    if (walnutFrameParts.length > 0) {
      root.add(new THREE.Mesh(regGeo(mergeSafe(walnutFrameParts)), darkWalnutMat));
    }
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
    const bowSailMat = isEmperor && emperorGoldJibMat ? emperorGoldJibMat : plainSailMat;
    const spTopSailGeo = regGeo(createBillowingSailGeometry(W * 0.36, spTopH * 0.48));
    const spTopSailMesh = new THREE.Mesh(spTopSailGeo, bowSailMat);
    spTopSailMesh.position.set(0, spTopYardPos.y, spTopYardPos.z - 0.14);
    root.add(spTopSailMesh);
    const spTopFurledMesh = new THREE.Mesh(regGeo(createFurledSailGeometry(W * 0.36, 0.14)), bowSailMat);
    spTopFurledMesh.position.copy(spTopSailMesh.position);
    spTopFurledMesh.visible = false;
    root.add(spTopFurledMesh);
    sails.push({ mesh: spTopSailMesh, furledMesh: spTopFurledMesh, baseScaleY: 1, baseZ: spTopSailMesh.position.z });

    // Deployed square spritsail canvas hanging beneath bowsprit yard
    const spSailGeo = regGeo(createBillowingSailGeometry(W * 0.58, H * 0.46));
    const spSailMesh = new THREE.Mesh(spSailGeo, bowSailMat);
    spSailMesh.position.set(0, spritYardPos.y - 0.14, spritYardPos.z - 0.04);
    spSailMesh.rotation.x = 0.12;
    root.add(spSailMesh);
    const spFurledGeo = regGeo(createFurledSailGeometry(W * 0.58, 0.18));
    const spFurledMesh = new THREE.Mesh(spFurledGeo, bowSailMat);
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

  // Class-specific 3D sculpted multi-part golden prow figurehead (isolated in figureheadAnchor for live swapping)
  const figStyle: 'jackdaw' | 'lion' | 'blade' | 'skull' | 'dama_negra' | 'serpent' =
    spec.id === 'brig_jackdaw'
      ? 'jackdaw'
      : isImpoluto || isEmperor || isCauldron
      ? 'serpent'
      : isDamaNegra
      ? 'dama_negra'
      : spec.id === 'schooner_black_dragon' || isDevilsDue || isMorrigan
      ? 'blade'
      : spec.emblemSymbol === 'skull' || isUntamed
      ? 'skull'
      : 'lion';
  const figScale = spec.isLegendary ? 1.42 : isJackdaw ? 1.18 : 1.08;
  const figureheadAnchor = new THREE.Group();
  figureheadAnchor.position.set(0, H * 0.68, -L * 0.56);
  root.add(figureheadAnchor);

  const defaultFigGroup = new THREE.Group();
  figureheadAnchor.add(defaultFigGroup);
  const defaultFigTrimParts: THREE.BufferGeometry[] = [];
  const defaultFigBrassParts: THREE.BufferGeometry[] = [];

  if (isEmperor) {
    // 1:1 Screenshot 2: Towering 3D Sapphire-Blue Sea Dragon Head Figurehead with crimson throat & golden crest horns!
    const dragonBlueMat = regMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x1b58bd,
        roughness: 0.34,
        metalness: 0.25,
        clearcoat: 0.45,
        clearcoatRoughness: 0.22,
      })
    );
    const dragonBlueParts: THREE.BufferGeometry[] = [];
    const dragonThroatParts: THREE.BufferGeometry[] = [];

    // Sweeping arched sapphire dragon neck & torso emerging fiercely forward
    const neckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -H * 0.14, L * 0.04),
      new THREE.Vector3(0, H * 0.04, -L * 0.03),
      new THREE.Vector3(0, H * 0.15, -L * 0.095),
    ]);
    dragonBlueParts.push(new THREE.TubeGeometry(neckCurve, 12, 0.46 * figScale, 9, false));
    // Sculpted dragon cranium & fierce elongated upper snout (-Z)
    pushTransformed(dragonBlueParts, new THREE.SphereGeometry(0.42 * figScale, 10, 8), [0, H * 0.18, -L * 0.115], [-0.22, 0, 0], [0.88, 0.92, 1.45]);
    pushTransformed(dragonBlueParts, new THREE.ConeGeometry(0.30 * figScale, 1.18 * figScale, 8), [0, H * 0.19, -L * 0.165], [-Math.PI / 2.08, 0, 0], [0.85, 1.0, 0.72]);
    // Open lower jaw roaring beneath
    pushTransformed(dragonBlueParts, new THREE.ConeGeometry(0.24 * figScale, 0.96 * figScale, 7), [0, H * 0.08, -L * 0.155], [-Math.PI / 1.75, 0, 0], [0.82, 1.0, 0.62]);
    // Crimson dragon throat collar & inner jaw
    pushTransformed(dragonThroatParts, new THREE.TorusGeometry(0.46 * figScale, 0.11 * figScale, 6, 14), [0, -H * 0.06, L * 0.015], [Math.PI / 2.4, 0, 0]);
    pushTransformed(dragonThroatParts, new THREE.SphereGeometry(0.26 * figScale, 8, 6), [0, H * 0.13, -L * 0.125], [0, 0, 0], [0.75, 0.55, 1.1]);

    // Swept golden horns, dorsal spine ridges & glowing eyes
    [-1, 1].forEach((side) => {
      const hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.24 * figScale, H * 0.21, -L * 0.10),
        new THREE.Vector3(side * 0.48 * figScale, H * 0.30, -L * 0.06),
        new THREE.Vector3(side * 0.40 * figScale, H * 0.39, -L * 0.01),
      ]);
      defaultFigTrimParts.push(new THREE.TubeGeometry(hornCurve, 8, 0.095 * figScale, 6, false));
      pushTransformed(defaultFigTrimParts, new THREE.SphereGeometry(0.085 * figScale, 6, 6), [side * 0.28 * figScale, H * 0.20, -L * 0.13]);
    });
    for (let sp = 0; sp < 4; sp++) {
      pushTransformed(
        defaultFigBrassParts,
        new THREE.ConeGeometry(0.11 * figScale, 0.44 * figScale, 5),
        [0, H * (0.24 - sp * 0.065), -L * (0.095 - sp * 0.03)],
        [0.45, 0, 0]
      );
    }

    defaultFigGroup.add(new THREE.Mesh(regGeo(mergeSafe(dragonBlueParts)), dragonBlueMat));
    defaultFigGroup.add(new THREE.Mesh(regGeo(mergeSafe(dragonThroatParts)), crimsonWoodMat));
  } else {
    const figGeo = createFigureheadGeometry(figStyle);
    figGeo.scale(figScale * 1.06, figScale * 1.08, figScale * 1.16);
    defaultFigTrimParts.push(figGeo);

    // Volumetric 3D carved bust torso, crest crown & gilded foliate collar (prevents flat silhouette from front)
    const figY = H * 0.04;
    const figZ = -0.005 * L;
    pushTransformed(defaultFigTrimParts, new THREE.SphereGeometry(0.24 * figScale, 8, 7), [0, figY, figZ], [0.28, 0, 0], [0.92, 1.25, 1.45]);
    pushTransformed(defaultFigTrimParts, new THREE.SphereGeometry(0.16 * figScale, 8, 6), [0, figY + 0.34 * figScale, figZ - 0.14 * figScale], [0, 0, 0], [0.9, 1.0, 1.15]);
    pushTransformed(defaultFigBrassParts, new THREE.TorusGeometry(0.26 * figScale, 0.055 * figScale, 6, 12), [0, -H * 0.07, 0.015 * L], [Math.PI / 2.2, 0, 0]);
    if (!isJackdaw && !isImpoluto && !isDamaNegra) {
      // Swept carved trailboard wings hugging both cheeks of the bow stem
      [-1, 1].forEach((side) => {
        pushTransformed(
          defaultFigTrimParts,
          new THREE.BoxGeometry(0.08 * figScale, 0.24 * figScale, 0.86 * figScale),
          [side * 0.16 * figScale, figY - 0.04, figZ + 0.34 * figScale],
          [0.18, side * -0.22, side * 0.12]
        );
      });
    }
  }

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
        defaultFigTrimParts,
        wingProto,
        [side * 0.16, H * 0.04, 0.005 * L],
        [-0.08, side < 0 ? Math.PI * 0.40 : Math.PI * 0.60, side * 0.10],
        [side < 0 ? -1.18 : 1.18, 1.12, 1.0]
      );
    });
    wingProto.dispose();

    // Sculpted bronze breast collar beneath beakhead
    pushTransformed(defaultFigBrassParts, new THREE.TorusGeometry(0.26, 0.055, 6, 12), [0, -H * 0.05, 0.02 * L], [Math.PI / 2.2, 0, 0]);
  }
  if (defaultFigTrimParts.length > 0) {
    defaultFigGroup.add(new THREE.Mesh(regGeo(mergeSafe(defaultFigTrimParts)), trimMat));
  }
  if (defaultFigBrassParts.length > 0) {
    defaultFigGroup.add(new THREE.Mesh(regGeo(mergeSafe(defaultFigBrassParts)), brassMat));
  }
  if (isDevilsDue) {
    // 1:1 Screenshot 1: Sweeping golden crescent scythe horn figurehead above bow cutwater
    const scytheCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, H * 0.58, -L * 0.55),
      new THREE.Vector3(0, H * 0.68, -L * 0.62),
      new THREE.Vector3(0, H * 0.88, -L * 0.66),
      new THREE.Vector3(0, H * 1.06, -L * 0.62),
    ]);
    trimParts.push(new THREE.TubeGeometry(scytheCurve, 12, 0.14, 6, false));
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
  } else if (isHmsPrince || isRoyalSovereign || isHmsFearless || isCouronne || isFormidable) {
    // Royal Navy / Admiralty Lion gilded mane collar, crown & heraldic shield
    pushTransformed(brassParts, new THREE.TorusGeometry(0.42, 0.095, 6, 12), [0, H * 0.68, -L * 0.565], [Math.PI / 2.2, 0, 0]);
    if (isRoyalSovereign || isHmsPrince || isCouronne) {
      pushTransformed(trimParts, new THREE.CylinderGeometry(0.28, 0.22, 0.24, 8), [0, H * 0.90, -L * 0.57]);
    }
    if (isHmsFearless || isFormidable) {
      [-1, 1].forEach((side) => {
        pushTransformed(crimsonParts, new THREE.BoxGeometry(0.12, 0.72, 1.35), [side * 0.36, H * 0.78, -L * 0.53], [0.26, side * 0.24, side * -0.18]);
      });
    }
  } else if (isQueenAnne || isCauldron) {
    // Blackbeard / The Cauldron flaming iron bowsprit fire pot
    const qPot = spritPoint(0.55);
    pushTransformed(ironParts, new THREE.CylinderGeometry(0.26, 0.16, 0.32, 7), [0, qPot.y + 0.28, qPot.z]);
    pushTransformed(brazierGlowParts, new THREE.DodecahedronGeometry(0.22, 0), [0, qPot.y + 0.52, qPot.z]);
  }

  if (spec.hasRam) {
    if (isDevilsDue) {
      // 1:1 Screenshot 1: Massive sweeping Crescent Scythe Iron & Brushed Steel Naval Ram!
      const { spine, steelEdge } = createCrescentScytheRamGeometry(L, W, H);
      ironParts.push(spine);
      steelParts.push(steelEdge);
    } else if (isEmperor) {
      // 1:1 Screenshot 2: Long gleaming Golden Spear / Harpoon Naval Ram!
      trimParts.push(createGoldenSpearRamGeometry(L, W, H));
    } else {
      const isHeavyWarRam = isImpoluto || isHmsFearless || isStormFortress || isMorrigan || isUntamed || isGoliath;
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
          for (let rv = 0; rv < 3; rv++) {
            pushTransformed(
              brassParts,
              new THREE.CylinderGeometry(0.042, 0.042, 0.06, 6),
              [side * (W * 0.112), H * (0.04 + rv * 0.12), -L * (0.51 + rv * 0.03)],
              [0, 0, Math.PI / 2]
            );
          }
        });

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

  // 7. Authentic AC4 Deck Props (Longboat + Gunwales + 4 Oars, Slatted Hatches, Bell, Cannonball Pyramids, Helm Wheel, Binnacle)
  const boatLen = L * 0.19;
  const boatW = W * 0.24;
  const midSec = sampleHullSection(0.45, L, W, H, poopStartT, poopRise);
  const boatHull = createLoftedHullGeometry(boatLen, boatW, 0.66, 0x5c3c22, 0x8a6035, 0.9, 0, 0.12);
  boatHull.translate(0, midSec.deckY + 0.44, midSec.z);
  oakParts.push(boatHull);
  // Longboat keel skeg, thwarts, side gunwale rails & wooden oars
  pushTransformed(oakParts, new THREE.BoxGeometry(0.10, 0.12, boatLen * 0.88), [0, midSec.deckY + 0.16, midSec.z]);
  [-0.22, 0, 0.22].forEach((tf) => {
    pushTransformed(oakParts, new THREE.BoxGeometry(boatW * 0.78, 0.055, 0.20), [0, midSec.deckY + 0.62, midSec.z + boatLen * tf]);
  });
  [-1, 1].forEach((side) => {
    pushTransformed(oakParts, new THREE.BoxGeometry(0.08, 0.08, boatLen * 0.82), [side * boatW * 0.42, midSec.deckY + 0.68, midSec.z]);
    [0.18, 0.30].forEach((ox) => {
      pushTransformed(mastParts, new THREE.CylinderGeometry(0.022, 0.028, boatLen * 0.86, 5), [side * ox, midSec.deckY + 0.67, midSec.z], [Math.PI / 2, 0, side * 0.04]);
    });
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

  // 8. Authentic Black Flag Naval Ordnance (Stepped Oak Carriages, Forged Iron & Burnished Bronze Cannons + Hinged Gunport Lids!)
  const portMuzzles: THREE.Vector3[] = [];
  const starboardMuzzles: THREE.Vector3[] = [];
  const bowMuzzles: THREE.Vector3[] = [];
  const sternMuzzles: THREE.Vector3[] = [];
  const swivelMuzzles: THREE.Vector3[] = [];
  const mortarMuzzles: THREE.Vector3[] = [];

  const upperCannonProto = createCannonBarrelGeometry(1.62, 0.14);
  const lowerCannonProto = createCannonBarrelGeometry(1.52, 0.135);
  const carriageBedProto = new THREE.BoxGeometry(0.84, 0.18, 0.50);
  const carriageStepProto = new THREE.BoxGeometry(0.54, 0.16, 0.42);
  const carriageCheekTrimProto = new THREE.BoxGeometry(0.76, 0.10, 0.54);
  const wheelProto = new THREE.CylinderGeometry(0.13, 0.13, 0.08, 8);
  const portFrameProto = new THREE.BoxGeometry(0.22, 0.56, 0.58);
  const portLidProto = new THREE.BoxGeometry(0.08, 0.48, 0.52);
  const portTelegraphGlowProto = new THREE.BoxGeometry(0.26, 0.44, 0.50);
  const portTelegraphMuzzleProto = new THREE.SphereGeometry(0.16, 6, 5);
  const portTelegraphParts: THREE.BufferGeometry[] = [];
  const starboardTelegraphParts: THREE.BufferGeometry[] = [];

  // Historic ornate ships & French/British flagships use burnished bronze weather-deck cannons
  const useBronzeUpper = isGalleonOrLeg || spec.shipClass === 'frigate' || spec.id === 'brig_whydah';
  const upperBarrelTarget = useBronzeUpper ? brassParts : ironParts;

  const hullOuterXAtRatio = (sec: HullSection, hRatio: number): number => {
    const cosA = Math.pow(Math.max(0.001, 1.0 - hRatio), 1.0 / 0.84);
    const sinA = Math.sqrt(Math.max(0, 1.0 - cosA * cosA));
    const tumble = sinA > 0.68 ? 1.0 - (sinA - 0.68) * 0.46 : 1.0;
    return sec.halfW * sinA * tumble;
  };

  // 8a. Upper Weather-Deck Broadsides (Stepped Wooden Carriages + 4 Truck Wheels + Hinged Upper Lids on Large Ships)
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

      pushTransformed(upperBarrelTarget, upperCannonProto, [barrelX, yPos, sec.z], [0, 0, rotZ]);
      // Stepped wooden naval gun carriage (oak bed + upper step + crimson cheek trim + 4 iron truck wheels)
      pushTransformed(oakParts, carriageBedProto, [carX, yPos - 0.22, sec.z]);
      pushTransformed(oakParts, carriageStepProto, [carX + side * 0.10, yPos - 0.09, sec.z]);
      pushTransformed(crimsonParts, carriageCheekTrimProto, [carX, yPos - 0.16, sec.z]);
      [-0.24, 0.22].forEach((wxOff) => {
        [-0.25, 0.25].forEach((wzOff) => {
          pushTransformed(ironParts, wheelProto, [carX + side * wxOff, yPos - 0.31, sec.z + wzOff], [Math.PI / 2, 0, 0]);
        });
      });
      pushTransformed(oakParts, portFrameProto, [side * outerX, yPos, sec.z]);
      if (!isSchooner) {
        pushTransformed(
          crimsonParts,
          portLidProto,
          [side * (outerX + 0.20), yPos + 0.32, sec.z],
          [0, 0, side * 0.98]
        );
      }

      const muzzle = new THREE.Vector3(barrelX + side * 0.90, yPos, sec.z);
      if (side < 0) {
        portMuzzles.push(muzzle);
        pushTransformed(portTelegraphParts, portTelegraphGlowProto, [side * (outerX + 0.08), yPos, sec.z]);
        pushTransformed(portTelegraphParts, portTelegraphMuzzleProto, [barrelX + side * 0.84, yPos, sec.z]);
      } else {
        starboardMuzzles.push(muzzle);
        pushTransformed(starboardTelegraphParts, portTelegraphGlowProto, [side * (outerX + 0.08), yPos, sec.z]);
        pushTransformed(starboardTelegraphParts, portTelegraphMuzzleProto, [barrelX + side * 0.84, yPos, sec.z]);
      }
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
        // Hinged upward gunport lid painted oxblood on the interior face + oak outer backing!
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
        if (side < 0) {
          portMuzzles.push(muzzle);
          pushTransformed(portTelegraphParts, portTelegraphGlowProto, [side * (outerX + 0.06), yPos, sec.z]);
          pushTransformed(portTelegraphParts, portTelegraphMuzzleProto, [side * (outerX + 0.82), yPos, sec.z]);
        } else {
          starboardMuzzles.push(muzzle);
          pushTransformed(starboardTelegraphParts, portTelegraphGlowProto, [side * (outerX + 0.06), yPos, sec.z]);
          pushTransformed(starboardTelegraphParts, portTelegraphMuzzleProto, [side * (outerX + 0.82), yPos, sec.z]);
        }
      });
    }
  });

  upperCannonProto.dispose();
  lowerCannonProto.dispose();
  carriageBedProto.dispose();
  carriageStepProto.dispose();
  carriageCheekTrimProto.dispose();
  wheelProto.dispose();
  portFrameProto.dispose();
  portLidProto.dispose();
  portTelegraphGlowProto.dispose();
  portTelegraphMuzzleProto.dispose();

  let portTelegraphMesh: THREE.Mesh | null = null;
  let starboardTelegraphMesh: THREE.Mesh | null = null;
  let portTelegraphMat: THREE.MeshBasicMaterial | null = null;
  let starboardTelegraphMat: THREE.MeshBasicMaterial | null = null;
  if (portTelegraphParts.length > 0) {
    portTelegraphMat = regMat(
      new THREE.MeshBasicMaterial({
        color: 0xff6b1a,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    portTelegraphMesh = new THREE.Mesh(regGeo(mergeSafe(portTelegraphParts)), portTelegraphMat);
    portTelegraphMesh.visible = false;
    portTelegraphMesh.renderOrder = 3;
    root.add(portTelegraphMesh);
  }
  if (starboardTelegraphParts.length > 0) {
    starboardTelegraphMat = regMat(
      new THREE.MeshBasicMaterial({
        color: 0xff6b1a,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    starboardTelegraphMesh = new THREE.Mesh(
      regGeo(mergeSafe(starboardTelegraphParts)),
      starboardTelegraphMat
    );
    starboardTelegraphMesh.visible = false;
    starboardTelegraphMesh.renderOrder = 3;
    root.add(starboardTelegraphMesh);
  }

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

  // 8g. Heated-Shot Deck Braziers / Furnaces (kızgın gülle ocakları) for Heavy Shot Lv 2–5
  if (heavyLevel >= 2) {
    const brazierSec = sampleHullSection(0.49, L, W, H, poopStartT, poopRise);
    const bY = brazierSec.deckY + 0.16;
    const bOffsets = heavyLevel >= 4 ? [-W * 0.24, W * 0.24] : [W * 0.22];
    const emberMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xff5a1f,
        emissive: 0xff3b00,
        emissiveIntensity: heavyLevel >= 4 ? 3.2 : 2.3,
        roughness: 0.45,
      })
    );
    const brazierCupGeo = new THREE.CylinderGeometry(0.56, 0.36, 0.52, 8);
    const coalDomeGeo = regGeo(new THREE.SphereGeometry(0.42, 8, 6));
    const hotBallGeo = regGeo(new THREE.SphereGeometry(0.16, 6, 6));

    bOffsets.forEach((bx) => {
      pushTransformed(ironParts, brazierCupGeo, [bx, bY + 0.28, brazierSec.z]);
      const coals = new THREE.Mesh(coalDomeGeo, emberMat);
      coals.position.set(bx, bY + 0.52, brazierSec.z);
      coals.scale.set(1, 0.45, 1);
      root.add(coals);
      // Glowing heated shot cannonballs stacked atop brazier coals
      for (let hbi = 0; hbi < 3; hbi++) {
        const ang = (hbi / 3) * Math.PI * 2;
        const ball = new THREE.Mesh(hotBallGeo, emberMat);
        ball.position.set(bx + Math.cos(ang) * 0.18, bY + 0.66, brazierSec.z + Math.sin(ang) * 0.18);
        root.add(ball);
      }
      lanternMats.push(emberMat);
    });
    brazierCupGeo.dispose();
  }

  // 9. Authentic AC4 Raked Masts (1/2/3 Masts by Class), 3/4-Tier Square Rig + Furled Rolls + Exact Forestay Jibs!
  const mastRake = isSchooner ? 0.085 : spec.shipClass === 'brig' ? 0.06 : 0.045;
  const mastConfigs =
    spec.mastCount >= 3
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
      : spec.mastCount === 1
      ? [{ t: 0.44, h: L * 0.84, w: W * 1.62, isMain: true, isMizzen: false }]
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
  const deadeyeProto = new THREE.CylinderGeometry(0.095, 0.095, 0.08, 7);

  const mastHeads: { top: THREE.Vector3; mid: THREE.Vector3; z: number; baseY: number }[] = [];
  const brokenMastGroup = new THREE.Group();
  root.add(brokenMastGroup);
  const brokenMastPivotLocal = new THREE.Vector3(0, 10, 0);
  const brokenOakParts: THREE.BufferGeometry[] = [];
  const brokenBrassParts: THREE.BufferGeometry[] = [];
  const brokenMastWoodParts: THREE.BufferGeometry[] = [];
  const brokenRopeParts: THREE.BufferGeometry[] = [];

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

    // Articulate upper section of the foremast (or single mast on schooners/sloops) for <15% HP mast snap
    const isBreakableMast = idx === 0;
    if (isBreakableMast) {
      brokenMastGroup.position.copy(pLowerTop);
      brokenMastPivotLocal.copy(pLowerTop);
    }

    const pushBrokenOrStatic = (
      staticBucket: THREE.BufferGeometry[],
      brokenBucket: THREE.BufferGeometry[],
      geo: THREE.BufferGeometry,
      pos: [number, number, number],
      rot?: [number, number, number],
      scale?: [number, number, number]
    ) => {
      if (isBreakableMast) {
        pushTransformed(
          brokenBucket,
          geo,
          [
            pos[0] - brokenMastPivotLocal.x,
            pos[1] - brokenMastPivotLocal.y,
            pos[2] - brokenMastPivotLocal.z,
          ],
          rot,
          scale
        );
      } else {
        pushTransformed(staticBucket, geo, pos, rot, scale);
      }
    };

    // Lower Mast + Iron Mast Hoops + Collar (stays standing on deck)
    const lowerMid = new THREE.Vector3().lerpVectors(pBase, pLowerTop, 0.5);
    pushTransformed(mastParts, new THREE.CylinderGeometry(0.19, 0.29, lowerLen, 8), [lowerMid.x, lowerMid.y, lowerMid.z], [mastRake, 0, 0]);
    pushTransformed(oakParts, new THREE.TorusGeometry(0.32, 0.07, 5, 10), [0, baseY + 0.08, baseZ], [Math.PI / 2, 0, 0]);
    for (let b = 0.25; b <= 0.85; b += 0.3) {
      const bp = mastPoint(baseZ, baseY, lowerLen * b);
      pushTransformed(ironParts, new THREE.CylinderGeometry(0.25, 0.25, 0.14, 8), [bp.x, bp.y, bp.z], [mastRake, 0, 0]);
    }

    // Topmast + Topgallant Mast + Brass Masthead Truck Finial (snaps at fighting-top when <15% HP!)
    const midCenter = new THREE.Vector3().lerpVectors(pLowerTop, pMidTop, 0.5);
    pushBrokenOrStatic(mastParts, brokenMastWoodParts, new THREE.CylinderGeometry(0.11, 0.17, midLen * 1.12, 8), [midCenter.x, midCenter.y, midCenter.z - 0.09], [mastRake, 0, 0]);
    const topCenter = new THREE.Vector3().lerpVectors(pMidTop, pMastTop, 0.5);
    pushBrokenOrStatic(mastParts, brokenMastWoodParts, new THREE.CylinderGeometry(0.055, 0.10, topLen * 1.12, 8), [topCenter.x, topCenter.y, topCenter.z - 0.14], [mastRake, 0, 0]);
    pushBrokenOrStatic(brassParts, brokenBrassParts, new THREE.SphereGeometry(0.10, 7, 6), [pMastTop.x, pMastTop.y + 0.06, pMastTop.z - 0.14]);
    pushBrokenOrStatic(brassParts, brokenBrassParts, new THREE.ConeGeometry(0.055, 0.36, 6), [pMastTop.x, pMastTop.y + 0.24, pMastTop.z - 0.14]);

    // Planked Wooden Fighting Top (Crow's Nest) with Railing
    const nestR = mc.isMain ? 0.86 : 0.66;
    pushTransformed(oakParts, new THREE.CylinderGeometry(nestR, nestR * 0.72, 0.28, 10), [0, pLowerTop.y - 0.10, pLowerTop.z]);
    pushTransformed(oakParts, new THREE.TorusGeometry(nestR * 0.96, 0.055, 5, 12), [0, pLowerTop.y + 0.34, pLowerTop.z], [Math.PI / 2, 0, 0]);
    for (let r = 0; r < 6; r++) {
      const ang = (r / 6) * Math.PI * 2;
      pushTransformed(oakParts, new THREE.CylinderGeometry(0.03, 0.03, 0.36, 5), [Math.cos(ang) * nestR * 0.94, pLowerTop.y + 0.16, pLowerTop.z + Math.sin(ang) * nestR * 0.94]);
    }
    // Upper crosstrees cap
    pushBrokenOrStatic(oakParts, brokenOakParts, new THREE.BoxGeometry(0.68, 0.14, 0.42), [0, pMidTop.y, pMidTop.z - 0.1]);

    // Chainwales, Paired Deadeyes, Iron Chainplates, Volumetric 3D Shrouds & 3D Rope Ratlines!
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
        // Iron chainplate bolted down the hull side + paired upper & lower deadeyes + lanyards
        pushTransformed(ironParts, new THREE.BoxGeometry(0.06, 0.46, 0.09), [side * (chainX + 0.03), chainY - 0.18, sz], [0, 0, side * 0.12]);
        pushTransformed(oakParts, deadeyeProto, [sx, chainY + 0.12, sz], [0, 0, Math.PI / 2]);
        pushTransformed(oakParts, deadeyeProto, [sx, chainY + 0.38, sz], [0, 0, Math.PI / 2]);
        add3DRope(ropeParts, [sx, chainY + 0.14, sz - 0.03], [sx, chainY + 0.36, sz - 0.03], 0.015);
        add3DRope(ropeParts, [sx, chainY + 0.14, sz + 0.03], [sx, chainY + 0.36, sz + 0.03], 0.015);
        add3DRope(ropeParts, [side * 0.36, pLowerTop.y - 0.14, pLowerTop.z], [sx, chainY + 0.38, sz], 0.042);
        add3DRope(ropeParts, [side * 0.12, pMidTop.y, pMidTop.z - 0.1], [side * nestR * 0.9, pLowerTop.y, pLowerTop.z + s * 0.28], 0.030);
      }
      // Volumetric 3D rope ratlines (zero extra draw calls via ropeParts batch!)
      const rungSteps = options.isLowSpec ? 6 : 9;
      for (let r = 1; r < rungSteps; r++) {
        const frac = r / rungSteps;
        const ry = THREE.MathUtils.lerp(chainY + 0.50, pLowerTop.y - 0.38, frac);
        const rxFront = THREE.MathUtils.lerp(shroudXs[0], side * 0.36, frac);
        const rzFront = THREE.MathUtils.lerp(shroudZs[0], pLowerTop.z - 0.22, frac);
        const rxBack = THREE.MathUtils.lerp(shroudXs[2], side * 0.36, frac);
        const rzBack = THREE.MathUtils.lerp(shroudZs[2], pLowerTop.z + 0.22, frac);
        add3DRope(ropeParts, [rxFront, ry, rzFront], [rxBack, ry, rzBack], 0.017);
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
        const jibMat = isEmperor && emperorGoldJibMat ? emperorGoldJibMat : plainSailMat;
        const outerJibGeo = regGeo(
          createExactTriangularSail(outerTack, foreTopStayPeak, spritPoint(0.32).add(new THREE.Vector3(0, 0.35, 0)), 0.72)
        );
        const outerJibMesh = new THREE.Mesh(outerJibGeo, jibMat);
        outerJibMesh.castShadow = !options.isLowSpec;
        root.add(outerJibMesh);
        sails.push({ mesh: outerJibMesh, baseScaleY: 1, baseZ: 0 });

        const innerJibGeo = regGeo(
          createExactTriangularSail(midTack, foreMidStayPeak, deckClew, 0.56)
        );
        const innerJibMesh = new THREE.Mesh(innerJibGeo, jibMat);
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

    // Aft Gaff Spanker Sail on last mast (plus fore gaff sail on 2-mast Schooners!)
    if (idx === mastConfigs.length - 1 || (isSchooner && idx === 0 && mastConfigs.length > 1)) {
      const boomLen = isSchooner && idx === 0 && mastConfigs.length > 1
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
      const attachToBroken = isBreakableMast && distUp > lowerLen * 0.94;
      const ox = attachToBroken ? -brokenMastPivotLocal.x : 0;
      const oy = attachToBroken ? -brokenMastPivotLocal.y : 0;
      const oz = attachToBroken ? -brokenMastPivotLocal.z : 0;
      const targetYardBucket = attachToBroken ? brokenMastWoodParts : mastParts;
      const targetRopeBucket = attachToBroken ? brokenRopeParts : ropeParts;
      const sailParent: THREE.Object3D = attachToBroken ? brokenMastGroup : root;

      pushTransformed(targetYardBucket, yardProto, [ox, yp.y + oy, yz + oz], [0, 0, 0], [width * 1.09, 1, 1]);
      add3DRope(targetRopeBucket, [ox, Math.min(pMastTop.y, yp.y + height * 0.85) + oy, yp.z + oz], [ox - width * 0.50, yp.y + oy, yz + oz], 0.032);
      add3DRope(targetRopeBucket, [ox, Math.min(pMastTop.y, yp.y + height * 0.85) + oy, yp.z + oz], [ox + width * 0.50, yp.y + oy, yz + oz], 0.032);
      // Yardarm footropes
      add3DRope(targetRopeBucket, [ox - width * 0.46, yp.y + oy, yz + oz], [ox, yp.y - 0.28 + oy, yz + oz], 0.022);
      add3DRope(targetRopeBucket, [ox, yp.y - 0.28 + oy, yz + oz], [ox + width * 0.46, yp.y + oy, yz + oz], 0.022);

      const sailGeo = regGeo(createBillowingSailGeometry(width, height, isJackdaw ? 0.56 : 0));
      const sailMesh = new THREE.Mesh(sailGeo, useEmblem ? emblemSailMat : plainSailMat);
      sailMesh.position.set(ox, yp.y + oy, yz - 0.05 + oz);
      sailMesh.castShadow = !options.isLowSpec;
      sailParent.add(sailMesh);

      const furledGeo = regGeo(createFurledSailGeometry(width, furledRadius));
      const furledMesh = new THREE.Mesh(furledGeo, useEmblem ? emblemSailMat : plainSailMat);
      furledMesh.position.set(ox, yp.y + oy, yz - 0.06 + oz);
      furledMesh.visible = false;
      sailParent.add(furledMesh);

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
      const isDoubleCrestShip = isDevilsDue || isEmperor || isUntamed || isCouronne || isFormidable;
      if (!mc.isMizzen) {
        // 1. Course Sail (fore & main both show crest on Devil's Due & Emperor of the Seas!)
        addSquareTier(
          mc.h * 0.33,
          mc.w,
          mc.h * 0.25,
          isDoubleCrestShip ? idx <= 1 : mc.isMain && !isDamaNegra,
          0.28
        );
      }
      // 2. Topsail
      addSquareTier(
        mc.h * 0.56,
        mc.w * 0.84,
        mc.h * 0.22,
        isDoubleCrestShip ? idx <= 1 : mc.isMain || (isDamaNegra && idx === 0),
        0.24
      );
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
  if (steelParts.length > 0) {
    const steelMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xd1d5db,
        normalMap: textures.metalNormalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughnessMap: textures.metalRoughnessMap,
        roughness: 0.24,
        metalness: 0.92,
      })
    );
    const m = new THREE.Mesh(regGeo(mergeSafe(steelParts)), steelMat);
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
  if (brokenMastGroup) {
    if (brokenOakParts.length > 0) {
      const m = new THREE.Mesh(regGeo(mergeSafe(brokenOakParts)), darkOakMat);
      m.castShadow = !options.isLowSpec;
      brokenMastGroup.add(m);
    }
    if (brokenBrassParts.length > 0) {
      brokenMastGroup.add(new THREE.Mesh(regGeo(mergeSafe(brokenBrassParts)), brassMat));
    }
    if (brokenMastWoodParts.length > 0) {
      const m = new THREE.Mesh(regGeo(mergeSafe(brokenMastWoodParts)), mastWoodMat);
      m.castShadow = !options.isLowSpec;
      brokenMastGroup.add(m);
    }
    if (brokenRopeParts.length > 0) {
      brokenMastGroup.add(new THREE.Mesh(regGeo(mergeSafe(brokenRopeParts)), ropeMat));
    }
  }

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
    isImpoluto ||
    isHmsFearless ||
    isRoyalSovereign ||
    isQueenAnne ||
    isStormFortress ||
    isFormidable ||
    isCauldron ||
    isGoliath;
  const flagGeo = regGeo(
    isJackdaw || isDevilsDue || isEmperor || isUntamed || isMorrigan || isCouronne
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
  const legFlagTex = !isJackdaw ? createLegendaryFlagTexture(spec.id, maxAnisotropy) : null;
  if (legFlagTex) {
    localTextures.push(legFlagTex);
  }
  const customFlagTex = jackdawFlagTex ?? legFlagTex;
  const flagMat = regMat(
    new THREE.MeshStandardMaterial({
      color: customFlagTex ? 0xffffff : spec.isLegendary ? spec.trimColor : spec.emblemColor,
      map: customFlagTex,
      normalMap: textures.sailWeaveNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: textures.sailWeaveRoughness,
      roughness: 0.88,
      emissive: customFlagTex ? 0x111114 : spec.isLegendary ? spec.trimColor : spec.emblemColor,
      emissiveIntensity: 0.04,
      side: THREE.DoubleSide,
    })
  );
  applyClothWindShader(flagMat, clothUniforms, true);
  const flagMesh = new THREE.Mesh(flagGeo, flagMat);
  if (mastConfigs.length === 1 && brokenMastGroup) {
    flagMesh.position.copy(highestMastTop).add(new THREE.Vector3(0, isJackdaw ? -0.75 : -0.45, 0)).sub(brokenMastPivotLocal);
    flagMesh.rotation.y = Math.PI * 0.5;
    brokenMastGroup.add(flagMesh);
  } else {
    flagMesh.position.copy(highestMastTop).add(new THREE.Vector3(0, isJackdaw ? -0.75 : -0.45, 0));
    flagMesh.rotation.y = Math.PI * 0.5;
    root.add(flagMesh);
  }

  // Angled Stern Flagstaff + Ensign Flag (uses true flag cloth shader so it streams with global wind!)
  const ensignStaffGeo = new THREE.CylinderGeometry(0.04, 0.06, isJackdaw ? 4.2 : 3.8, 6);
  ensignStaffGeo.rotateX(0.45);
  ensignStaffGeo.translate(0, sternTopY + (isJackdaw ? 1.80 : 1.65), sternTopZ + (isJackdaw ? 0.94 : 0.88));
  const ensignStaffMesh = new THREE.Mesh(regGeo(ensignStaffGeo), mastWoodMat);
  root.add(ensignStaffMesh);

  const sternFlagMat = regMat(
    new THREE.MeshStandardMaterial({
      map: sailTex,
      normalMap: textures.sailWeaveNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: textures.sailWeaveRoughness,
      roughness: 0.90,
      side: THREE.DoubleSide,
    })
  );
  applyClothWindShader(sternFlagMat, clothUniforms, true);

  const sternFlagLen = isJackdaw ? 3.0 : 2.6;
  const sternFlagGeo = regGeo(createClothFlagGeo(sternFlagLen, isJackdaw ? 1.68 : 1.45, false));
  const sternFlagMesh = new THREE.Mesh(sternFlagGeo, sternFlagMat);
  sternFlagMesh.position.set(0, sternTopY + (isJackdaw ? 2.95 : 2.75), sternTopZ + (isJackdaw ? 1.52 : 1.42));
  sternFlagMesh.rotation.y = Math.PI * 0.5;
  root.add(sternFlagMesh);

  // Live Shipyard Customization handler (zero full-ship rebuild, leak-free disposal)
  let activeCustomSailTex: THREE.CanvasTexture | null = null;
  let activeCustomFigGroup: THREE.Group | null = null;
  let activeCustomFigGeos: THREE.BufferGeometry[] = [];
  let lastCustomFigId: FigureheadId = 'default';
  let lastSailKey = 'default|default';

  const applyCustomization = (rawCustom: ShipCustomization, aniso: number): void => {
    const custom = normalizeCustomization(rawCustom);

    // 1. Hull Style vertex color repaint + trim accent
    paintHullVertexColors(hullGeo, spec, custom.hullStyle, baseHullColorsSnapshot);
    const hullStyleSpec = HULL_STYLES.find((h) => h.id === custom.hullStyle);
    if (custom.hullStyle === 'classic') {
      trimMat.color
        .setHex(defaultTrimHex)
        .lerp(antiqueGoldBase, 0.72)
        .lerp(darkBronzeBase, 0.28);
    } else if (hullStyleSpec) {
      trimMat.color
        .setHex(hullStyleSpec.trimHex)
        .lerp(antiqueGoldBase, 0.65)
        .lerp(darkBronzeBase, 0.24);
    }

    // 2. Sail Color & Procedural Emblem texture swap
    const nextSailKey = `${custom.sailColor}|${custom.sailEmblem}`;
    if (nextSailKey !== lastSailKey) {
      lastSailKey = nextSailKey;
      if (custom.sailColor === 'default' && custom.sailEmblem === 'default') {
        emblemSailMat.map = sailTex;
        emblemSailMat.needsUpdate = true;
        sternFlagMat.map = sailTex;
        sternFlagMat.needsUpdate = true;
        plainSailMat.color.setHex(defaultPlainSailHex);
        plainSailMat.map = isJackdaw && jackdawTrimTex ? jackdawTrimTex : legPlainSailTex ?? textures.plainSailMap;
        plainSailMat.needsUpdate = true;
        if (activeCustomSailTex) {
          activeCustomSailTex.dispose();
          const idx = localTextures.indexOf(activeCustomSailTex);
          if (idx >= 0) localTextures.splice(idx, 1);
          activeCustomSailTex = null;
        }
      } else {
        const sailColorSpec = SAIL_COLORS.find((s) => s.id === custom.sailColor);
        const sailHex =
          custom.sailColor === 'default' || !sailColorSpec ? spec.sailColor : sailColorSpec.hex;
        const emblemHex =
          custom.sailColor === 'default' || !sailColorSpec
            ? spec.emblemColor
            : sailColorSpec.defaultEmblemHex;
        const emblemSymbol =
          custom.sailEmblem === 'default' ? spec.emblemSymbol : custom.sailEmblem;
        const nextTex = createSailEmblemTexture(sailHex, emblemHex, emblemSymbol, aniso);
        emblemSailMat.map = nextTex;
        emblemSailMat.needsUpdate = true;
        sternFlagMat.map = nextTex;
        sternFlagMat.needsUpdate = true;
        plainSailMat.map = textures.plainSailMap;
        plainSailMat.color.setHex(sailHex);
        plainSailMat.needsUpdate = true;
        if (activeCustomSailTex) {
          activeCustomSailTex.dispose();
          const idx = localTextures.indexOf(activeCustomSailTex);
          if (idx >= 0) localTextures.splice(idx, 1);
        }
        activeCustomSailTex = nextTex;
        localTextures.push(nextTex);
      }
    }

    // 3. Sculpted 3D Prow Figurehead swap
    if (custom.figurehead !== lastCustomFigId) {
      lastCustomFigId = custom.figurehead;
      if (activeCustomFigGroup) {
        figureheadAnchor.remove(activeCustomFigGroup);
        activeCustomFigGeos.forEach((g) => g.dispose());
        activeCustomFigGroup = null;
        activeCustomFigGeos = [];
      }
      if (custom.figurehead === 'default') {
        defaultFigGroup.visible = true;
      } else {
        defaultFigGroup.visible = false;
        const built = buildCustomFigureheadGroup(
          custom.figurehead,
          figScale,
          trimMat,
          brassMat,
          ironMat
        );
        activeCustomFigGroup = built.group;
        activeCustomFigGeos = built.geometries;
        figureheadAnchor.add(activeCustomFigGroup);
      }
    }
  };

  // Apply initial persisted customization on spawn
  if (
    initialCustom.hullStyle !== 'classic' ||
    initialCustom.sailColor !== 'default' ||
    initialCustom.sailEmblem !== 'default' ||
    initialCustom.figurehead !== 'default'
  ) {
    applyCustomization(initialCustom, maxAnisotropy);
  }

  return {
    root,
    sails,
    flagMesh,
    sternFlagMesh,
    clothUniforms,
    hullUniforms,
    brokenMastGroup,
    brokenMastPivotLocal,
    lanternMats,
    lanternLight,
    portMuzzles,
    starboardMuzzles,
    bowMuzzles,
    sternMuzzles,
    swivelMuzzles,
    mortarMuzzle,
    mortarMuzzles,
    portTelegraphMesh,
    starboardTelegraphMesh,
    portTelegraphMat,
    starboardTelegraphMat,
    applyCustomization,
    disposables: {
      geometries,
      materials,
      textures: localTextures,
    },
  };
}
