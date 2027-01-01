import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ClothWindUniforms, HullDamageUniforms } from './shipBuilder';

export const WHITE_MESH_GLB_URL =
  'https://raw.githubusercontent.com/karahasanozan294-ctrl/OYUN-DENEMES-/refs/heads/main/public/white_mesh.glb';
export const WHITE_MESH_FALLBACK_URL = './models/white_mesh.glb';

export interface ProcessedGlbShipTemplate {
  geometries: THREE.BufferGeometry[];
  length: number;
  width: number;
  height: number;
  minY: number;
  maxY: number;
}

let cachedTemplate: ProcessedGlbShipTemplate | null = null;
let loadPromise: Promise<ProcessedGlbShipTemplate> | null = null;

function createSharedLoader(): GLTFLoader {
  THREE.Cache.enabled = true;
  return new GLTFLoader();
}

/**
 * Inspects a merged raw BufferGeometry, automatically detects its longest horizontal axis
 * and bow vs stern end (where the narrow scythe ram / prow extends forward), rotates so
 * forward faces -Z, centers X/Z around 0, seats the waterline at Y = 0, and scales uniformly
 * to unit length (1.0) so any target ship length scales cleanly.
 */
function normalizeAndPaintDevilsDueGeometry(rawGeo: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = rawGeo.clone();
  geo.computeBoundingBox();
  const initialBox = geo.boundingBox ?? new THREE.Box3();
  const size = initialBox.getSize(new THREE.Vector3());

  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const count = posAttr.count;

  // Step 1: Detect primary horizontal ship axis (X vs Z) and orient sharp bow prow toward -Z
  const alongX = size.x >= size.z;
  let yaw = 0;
  const loY = initialBox.min.y + size.y * 0.12;
  const hiY = initialBox.min.y + size.y * 0.28;

  if (alongX) {
    // Compare hull cross-section width near -X vs +X: sharp bow prow is far narrower than wide stern transom
    let negSumW = 0;
    let negCount = 0;
    let posSumW = 0;
    let posCount = 0;
    const negLimit = initialBox.min.x + size.x * 0.22;
    const posLimit = initialBox.max.x - size.x * 0.22;
    const midZ = (initialBox.min.z + initialBox.max.z) * 0.5;
    for (let i = 0; i < count; i += 2) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      if (vy >= loY && vy <= hiY) {
        const w = Math.abs(posAttr.getZ(i) - midZ);
        if (vx < negLimit) {
          negSumW += w;
          negCount++;
        } else if (vx > posLimit) {
          posSumW += w;
          posCount++;
        }
      }
    }
    const negAvgW = negCount > 0 ? negSumW / negCount : 999;
    const posAvgW = posCount > 0 ? posSumW / posCount : 999;
    const bowAtNegX = negAvgW <= posAvgW;
    yaw = bowAtNegX ? -Math.PI * 0.5 : Math.PI * 0.5;
  } else {
    let negSumW = 0;
    let negCount = 0;
    let posSumW = 0;
    let posCount = 0;
    const negLimit = initialBox.min.z + size.z * 0.22;
    const posLimit = initialBox.max.z - size.z * 0.22;
    const midX = (initialBox.min.x + initialBox.max.x) * 0.5;
    for (let i = 0; i < count; i += 2) {
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);
      if (vy >= loY && vy <= hiY) {
        const w = Math.abs(posAttr.getX(i) - midX);
        if (vz < negLimit) {
          negSumW += w;
          negCount++;
        } else if (vz > posLimit) {
          posSumW += w;
          posCount++;
        }
      }
    }
    const negAvgW = negCount > 0 ? negSumW / negCount : 999;
    const posAvgW = posCount > 0 ? posSumW / posCount : 999;
    yaw = negAvgW <= posAvgW ? 0 : Math.PI;
  }

  if (yaw !== 0) {
    geo.rotateY(yaw);
  }

  // Step 2: Compute aligned bounding box, center X & Z, align waterline Y=0, normalize length to 1.0
  geo.computeBoundingBox();
  const alignedBox = geo.boundingBox ?? new THREE.Box3();
  const alignedSize = alignedBox.getSize(new THREE.Vector3());
  const alignedCenter = alignedBox.getCenter(new THREE.Vector3());

  // Waterline sits ~11% above keel bottom (22% of lower hull) so scythe ram slices the sea surface cleanly
  const waterlineY = alignedBox.min.y + alignedSize.y * 0.116;
  const invLen = 1.0 / Math.max(0.001, alignedSize.z);

  geo.translate(-alignedCenter.x, -waterlineY, -alignedCenter.z);
  geo.scale(invLen, invLen, invLen);

  // Recompute smooth vertex normals on the properly oriented, uniformly scaled mesh
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const normBox = geo.boundingBox ?? new THREE.Box3();
  const normSize = normBox.getSize(new THREE.Vector3());

  // Step 3: Paint authentic "The Devil's Due" colors & PBR surface zones per vertex
  // Normalized raw coordinates (rawBox span was ~1.858, so multiplying by 1.858 maps back to exact proportions)
  const rawScale = 1.8576;
  const yWaterRaw = -0.77;

  const colors = new Float32Array(count * 3);
  const pbrZones = new Float32Array(count * 3); // x: roughness, y: metalness, z: 1.0=sail / 0.0=hull / 0.35=metal

  const ebonyDark = new THREE.Color(0x0b0a0e);
  const ebonyGloss = new THREE.Color(0x16131a);
  const deckChar = new THREE.Color(0x1b1512);
  const goldDeep = new THREE.Color(0x6c4e19);
  const goldBright = new THREE.Color(0x9b7426);
  const steelDark = new THREE.Color(0x3a414d);
  const steelBlade = new THREE.Color(0x9ea8b6);
  const mastEbony = new THREE.Color(0x18110e);
  const sailBlack = new THREE.Color(0x0e0814);
  const sailPurpleDeep = new THREE.Color(0x2a0f3d);
  const sailPurpleRich = new THREE.Color(0x451863);
  const sailGoldEmblem = new THREE.Color(0x9c7224);
  const lanternGlow = new THREE.Color(0x4e3512);
  const tmpCol = new THREE.Color();

  const nPos = geo.attributes.position as THREE.BufferAttribute;
  const nNorm = geo.attributes.normal as THREE.BufferAttribute;

  for (let i = 0; i < count; i++) {
    const x = nPos.getX(i);
    const y = nPos.getY(i);
    const z = nPos.getZ(i);
    const nx = nNorm ? nNorm.getX(i) : 0;
    const ny = nNorm ? nNorm.getY(i) : 1;

    // Map into measured white_mesh reference frame (forward = -zRaw, stern = +zRaw)
    const xRaw = x * rawScale;
    const zRaw = z * rawScale;
    const yRaw = y * rawScale + yWaterRaw;
    const absX = Math.abs(xRaw);

    // 1. Curved Crescent Scythe Ram at the bow (-Z end, below deck)
    const isBowRam = zRaw < -0.60 && yRaw < -0.64;
    if (isBowRam) {
      const bladeEdge = THREE.MathUtils.clamp((-zRaw - 0.72) / 0.20, 0, 1);
      const collar = THREE.MathUtils.smoothstep(zRaw, -0.68, -0.60);
      if (collar > 0.55) {
        tmpCol.copy(goldDeep).lerp(goldBright, 0.45);
        pbrZones[i * 3] = 0.36;
        pbrZones[i * 3 + 1] = 0.76;
        pbrZones[i * 3 + 2] = 0.35;
      } else {
        tmpCol.copy(steelDark).lerp(steelBlade, Math.pow(bladeEdge, 0.75));
        pbrZones[i * 3] = 0.30 - bladeEdge * 0.06;
        pbrZones[i * 3 + 1] = 0.80 + bladeEdge * 0.08;
        pbrZones[i * 3 + 2] = 0.35;
      }
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
      continue;
    }

    // 2. Hull vs Sails classification (bow jibs, square courses, stern transom castle)
    const isSternCastle = zRaw > 0.60 && yRaw <= -0.35 && absX < 0.27;
    const isBowspritShaft = zRaw < -0.52 && yRaw >= -0.56 && yRaw <= -0.38 && absX < 0.048;
    const isHullZone = (yRaw <= -0.46 && absX < 0.28) || isSternCastle;

    if (isBowspritShaft) {
      const ring = Math.sin(zRaw * 58) > 0.86 ? 1 : 0;
      tmpCol.copy(ring ? goldDeep : mastEbony);
      pbrZones[i * 3] = ring ? 0.22 : 0.34;
      pbrZones[i * 3 + 1] = ring ? 0.90 : 0.14;
      pbrZones[i * 3 + 2] = ring ? 0.35 : 0.0;
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
      continue;
    }

    if (isHullZone) {
      // Satin-matte dark charcoal ebony hull with fine wood-plank grain (no mirror glare)
      const plankGrain = 0.5 + 0.5 * Math.sin(yRaw * 165.0 + Math.sin(zRaw * 14.0) * 0.4);
      tmpCol.copy(ebonyDark).lerp(ebonyGloss, plankGrain * 0.82);

      let roughness = 0.56;
      let metalness = 0.06;
      let zoneFlag = 0.0;

      // Upper deck floor surfaces (facing mostly upward inside gunwales)
      if (ny > 0.72 && yRaw > -0.62 && absX < 0.17) {
        tmpCol.copy(deckChar);
        roughness = 0.68;
        metalness = 0.04;
      }

      // Refined dark metallic antique gold trim bands along hull wales, prow, and stern gallery
      const isFlankOrTrimSide = absX > 0.125 || Math.abs(nx) > 0.46 || zRaw > 0.66 || zRaw < -0.60;
      if (isFlankOrTrimSide) {
        const sternLift = zRaw > 0.55 ? (zRaw - 0.55) * 0.22 : 0;
        const lowerGoldBand = Math.exp(-Math.pow((yRaw - (-0.695 + sternLift * 0.4)) / 0.012, 2));
        const upperGoldBand = Math.exp(-Math.pow((yRaw - (-0.585 + sternLift * 0.7)) / 0.012, 2));
        const railGoldBand = Math.exp(-Math.pow((yRaw - (-0.495 + sternLift)) / 0.013, 2));

        const bowGoldMask =
          zRaw < -0.62 && yRaw > -0.65 && yRaw < -0.46
            ? THREE.MathUtils.clamp((-zRaw - 0.62) * 3.0, 0, 1) * (0.42 + 0.58 * Math.sin(yRaw * 55))
            : 0;

        const sternFiligree =
          zRaw > 0.70 && yRaw > -0.64 && yRaw < -0.37
            ? (Math.sin(xRaw * 46) > 0.48 || Math.sin(yRaw * 52) > 0.56 ? 0.85 : 0.16)
            : 0;

        const goldStrength = Math.max(lowerGoldBand, upperGoldBand, railGoldBand, bowGoldMask, sternFiligree);

        if (goldStrength > 0.64) {
          const shine = THREE.MathUtils.clamp((goldStrength - 0.64) / 0.36, 0, 1);
          tmpCol.lerp(goldDeep, 0.80).lerp(goldBright, shine * 0.48);
          roughness = THREE.MathUtils.lerp(roughness, 0.38, shine);
          metalness = THREE.MathUtils.lerp(metalness, 0.76, shine);
          zoneFlag = 0.35;
        } else {
          const gunportSlot =
            yRaw > -0.68 && yRaw < -0.51 && Math.sin(zRaw * 44.0) > 0.48 ? 1 : 0;
          if (gunportSlot) {
            tmpCol.multiplyScalar(0.55);
            roughness = 0.62;
          }
        }

        // Muted dark bronze transom window frames (no bright orange/yellow bloom)
        if (zRaw > 0.78 && yRaw > -0.58 && yRaw < -0.43 && absX < 0.15 && Math.sin(xRaw * 40) > 0.35) {
          tmpCol.copy(lanternGlow);
          roughness = 0.42;
          metalness = 0.25;
        }
      }

      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
      pbrZones[i * 3] = roughness;
      pbrZones[i * 3 + 1] = metalness;
      pbrZones[i * 3 + 2] = zoneFlag;
      continue;
    }

    // 3. Masts & Yards vs Dark Purple-Black Sails
    const nearForeMast = Math.abs(zRaw + 0.25) < 0.042;
    const nearMainMast = Math.abs(zRaw - 0.26) < 0.045;
    const nearMizzenMast = Math.abs(zRaw - 0.62) < 0.042;
    const isMastTimber = absX < 0.026 && (nearForeMast || nearMainMast || nearMizzenMast);

    if (isMastTimber) {
      const goldRing = Math.sin(yRaw * 36.0) > 0.88;
      tmpCol.copy(goldRing ? goldDeep : mastEbony);
      pbrZones[i * 3] = goldRing ? 0.22 : 0.36;
      pbrZones[i * 3 + 1] = goldRing ? 0.90 : 0.12;
      pbrZones[i * 3 + 2] = goldRing ? 0.35 : 0.0;
    } else {
      // Dark purple-black vertical striped sail cloth (The Devil's Due signature palette)
      const stripeWave = 0.5 + 0.5 * Math.sin(xRaw * 44.0 + zRaw * 4.5);
      const clothTone = stripeWave > 0.48 ? 1.0 : 0.0;
      const subtleBlend = THREE.MathUtils.smoothstep(stripeWave, 0.34, 0.66);

      tmpCol
        .copy(sailBlack)
        .lerp(sailPurpleDeep, 0.42 + clothTone * 0.30)
        .lerp(sailPurpleRich, subtleBlend * 0.68);

      // Subtle gilded wing-crest medallion glow on the center of main & fore courses
      const onForeCenter = Math.abs(zRaw + 0.25) < 0.16 && absX < 0.13 && yRaw > -0.18 && yRaw < 0.24;
      const onMainCenter = Math.abs(zRaw - 0.26) < 0.17 && absX < 0.14 && yRaw > -0.16 && yRaw < 0.28;
      if (onForeCenter || onMainCenter) {
        const cx = absX / 0.135;
        const cy = (yRaw - 0.05) / 0.19;
        const wingDist = Math.hypot(cx * 0.85, cy * 1.15);
        const wingArc = Math.exp(-Math.pow((wingDist - 0.52) / 0.18, 2)) * (cx > 0.14 || cy > -0.2 ? 1 : 0.5);
        if (wingArc > 0.46) {
          tmpCol.lerp(sailGoldEmblem, THREE.MathUtils.clamp((wingArc - 0.46) * 1.65, 0, 0.88));
        }
      }

      // Slight darkening at top/bottom yards for crisp sail separation
      const yardShadow = 0.82 + 0.18 * (0.5 + 0.5 * Math.sin(yRaw * 24.0));
      tmpCol.multiplyScalar(yardShadow);

      pbrZones[i * 3] = 0.86; // Matte woven sail roughness
      pbrZones[i * 3 + 1] = 0.03;
      pbrZones[i * 3 + 2] = 1.0; // Wind-billow flag
    }

    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aPbrZone', new THREE.BufferAttribute(pbrZones, 3));

  // Normalize reference dimensions
  void normSize;
  return geo;
}

export function getCachedWhiteMeshTemplate(): ProcessedGlbShipTemplate | null {
  return cachedTemplate;
}

export function preloadWhiteMeshGlb(): Promise<ProcessedGlbShipTemplate> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (loadPromise) return loadPromise;

  const loader = createSharedLoader();

  loadPromise = (async () => {
    let gltf;
    try {
      gltf = await loader.loadAsync(WHITE_MESH_GLB_URL);
    } catch {
      gltf = await loader.loadAsync(WHITE_MESH_FALLBACK_URL);
    }

    const processedGeometries: THREE.BufferGeometry[] = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        if (mesh.geometry) {
          const baked = mesh.geometry.clone();
          baked.applyMatrix4(mesh.matrixWorld);
          processedGeometries.push(normalizeAndPaintDevilsDueGeometry(baked));
          baked.dispose();
        }
      }
    });

    if (processedGeometries.length === 0) {
      throw new Error('Loaded GLB contains no mesh geometry.');
    }

    const combinedBox = new THREE.Box3();
    for (const g of processedGeometries) {
      if (g.boundingBox) combinedBox.union(g.boundingBox);
    }
    const size = combinedBox.getSize(new THREE.Vector3());

    cachedTemplate = {
      geometries: processedGeometries,
      length: size.z,
      width: size.x,
      height: size.y,
      minY: combinedBox.min.y,
      maxY: combinedBox.max.y,
    };
    return cachedTemplate;
  })().catch((err) => {
    loadPromise = null;
    throw err;
  });

  return loadPromise;
}

export function createDevilsDueGlbMaterial(
  hullUniforms: HullDamageUniforms,
  clothUniforms: ClothWindUniforms,
  isLowSpec: boolean,
  clippingPlanes?: THREE.Plane[]
): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 1.0,
    metalness: 1.0,
    clearcoat: isLowSpec ? 0.0 : 0.22,
    clearcoatRoughness: 0.48,
    envMapIntensity: 0.38,
    emissive: 0x000000,
    emissiveIntensity: 0,
    reflectivity: 0.45,
    side: THREE.DoubleSide,
    clippingPlanes: clippingPlanes || [],
    clipShadows: true,
  });

  mat.customProgramCacheKey = () => (isLowSpec ? 'glb-devils-due-low-v4' : 'glb-devils-due-pbr-v4');
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDamageLevel = hullUniforms.uDamageLevel;
    shader.uniforms.uScorchIntensity = hullUniforms.uScorchIntensity;
    shader.uniforms.uScorchZones = hullUniforms.uScorchZones;
    shader.uniforms.uTime = clothUniforms.uTime;
    shader.uniforms.uWindStrength = clothUniforms.uWindStrength;
    shader.uniforms.uSailDeploy = clothUniforms.uSailDeploy;
    shader.uniforms.uLocalWind = clothUniforms.uLocalWind;

    shader.vertexShader =
      'attribute vec3 aPbrZone;\nvarying vec3 vPbrZone;\nvarying vec3 vLocalPos;\n' +
      'uniform float uTime;\nuniform float uWindStrength;\nuniform float uSailDeploy;\nuniform vec2 uLocalWind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vPbrZone = aPbrZone;
        vLocalPos = position;
        if (aPbrZone.z > 0.75) {
          // Pure Z-axis wind billow & sine cloth wave on upper sail region (never squeezes X/Y masts or yards)
          float sailDeploy = clamp(uSailDeploy, 0.0, 1.0);
          float activeMotion = smoothstep(0.06, 0.22, sailDeploy);
          float windGain = mix(0.0, 1.0, sailDeploy) * activeMotion;
          float sailMask = smoothstep(0.032, 0.16, abs(position.x)) * smoothstep(0.165, 0.26, position.y);
          float bandArc = sin(clamp(fract(max(0.0, position.y - 0.16) * 3.8), 0.0, 1.0) * 3.14159);
          float windPower = 0.45 + uWindStrength * 0.55;
          float billowZ = 0.022 * windGain * windPower * bandArc;
          float clothWave = sin(uTime * (2.5 + uWindStrength * 2.1) + position.y * 15.0 + position.x * 12.0)
            * 0.0075 * activeMotion * (0.45 + 0.55 * sailDeploy) * windPower;
          transformed.z -= (billowZ + clothWave) * sailMask;
        }`
      );

    shader.fragmentShader =
      'varying vec3 vPbrZone;\nvarying vec3 vLocalPos;\n' +
      'uniform float uDamageLevel;\nuniform float uScorchIntensity;\nuniform vec4 uScorchZones[4];\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          // Subtle woven textile micro-texture on dark purple-black sails
          if (vPbrZone.z > 0.75) {
            float weave = sin(vLocalPos.x * 420.0) * sin(vLocalPos.y * 420.0);
            diffuseColor.rgb *= (0.94 + weave * 0.06);
          } else if (vPbrZone.z < 0.15) {
            // Subtle glossy ebony wood grain
            float woodGrain = sin(vLocalPos.z * 260.0 + sin(vLocalPos.y * 90.0) * 2.0);
            diffuseColor.rgb *= (0.93 + woodGrain * 0.07);
          }
          // Combat battle scorch marks
          float scorch = 0.0;
          if (uScorchIntensity > 0.01 || uDamageLevel > 0.15) {
            for (int i = 0; i < 4; i++) {
              vec4 sz = uScorchZones[i];
              if (sz.w > 0.01) {
                float d = length(vLocalPos * 30.0 - sz.xyz);
                scorch = max(scorch, (1.0 - smoothstep(0.5, sz.w * 1.4, d)) * 0.72);
              }
            }
            scorch = max(scorch, uDamageLevel * 0.22);
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.04, 0.03, 0.03), clamp(scorch, 0.0, 0.8));`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor = clamp(vPbrZone.x, 0.08, 0.96);`
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
          metalnessFactor = clamp(vPbrZone.y, 0.0, 0.98);`
        )
        .replace(
          '#include <lights_physical_fragment>',
          `#include <lights_physical_fragment>
          #ifdef USE_CLEARCOAT
          // Keep clearcoat lacquer on glossy ebony hull, disable it on matte purple-black sails
          material.clearcoat *= (1.0 - smoothstep(0.20, 0.75, vPbrZone.z));
          #endif`
        );
  };

  return mat;
}

export function attachGlbShipModel(
  container: THREE.Group,
  targetLength: number,
  hullUniforms: HullDamageUniforms,
  clothUniforms: ClothWindUniforms,
  isLowSpec: boolean,
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  },
  onAttached?: () => void,
  clippingPlanes?: THREE.Plane[]
): { material: THREE.MeshPhysicalMaterial; cancel: () => void } {
  const mat = createDevilsDueGlbMaterial(hullUniforms, clothUniforms, isLowSpec, clippingPlanes);
  disposables.materials.push(mat);

  let cancelled = false;
  mat.addEventListener('dispose', () => {
    cancelled = true;
  });

  const mountTemplate = (tpl: ProcessedGlbShipTemplate): void => {
    if (cancelled) return;
    for (const geo of tpl.geometries) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.scale.setScalar(targetLength);
      mesh.castShadow = !isLowSpec;
      mesh.receiveShadow = !isLowSpec;
      mesh.frustumCulled = false;
      container.add(mesh);
    }
    onAttached?.();
  };

  const cached = getCachedWhiteMeshTemplate();
  if (cached) {
    mountTemplate(cached);
  } else {
    preloadWhiteMeshGlb()
      .then(mountTemplate)
      .catch((err) => {
        console.warn('[GLB Ship] Failed to load white_mesh.glb:', err);
      });
  }

  return {
    material: mat,
    cancel: () => {
      cancelled = true;
    },
  };
}

