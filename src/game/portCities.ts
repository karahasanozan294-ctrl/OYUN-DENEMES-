import * as THREE from 'three';
import {
  DOCKING_RING_RADIUS,
  PORT_CITIES,
  PortCityDef,
  SAFE_HARBOR_RADIUS,
} from './portCityData';

export interface PortHudBlip {
  id: string;
  name: string;
  x: number;
  z: number;
  safeRadius: number;
  hostile: boolean;
}

export interface DefenseShot {
  port: PortCityDef;
  x: number;
  y: number;
  z: number;
  dirX: number;
  dirY: number;
  dirZ: number;
  damage: number;
}

interface PortRuntime {
  def: PortCityDef;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  beaconMesh: THREE.Mesh;
  beaconMat: THREE.MeshStandardMaterial;
  nameplate: THREE.Sprite;
  nameplateTex: THREE.CanvasTexture;
  cannons: { x: number; y: number; z: number }[];
  hostileTimer: number;
  fireCooldown: number;
  boatBasePositions: { idx: number; x: number; y: number; z: number; yaw: number; phase: number }[];
}

interface ChimneySmoke {
  x: number;
  y: number;
  z: number;
  baseY: number;
  age: number;
  life: number;
  driftX: number;
  driftZ: number;
  scale: number;
}

const _dummy = new THREE.Object3D();
const _tint = new THREE.Color();

/**
 * Procedural 3D Caribbean Port Cities & Interactive Piers using InstancedMesh
 * for ultra-low draw calls (60 FPS on mobile):
 * - Wooden piers & pilings extending into sheltered bays, moored fishing boats, barrels & cranes
 * - Terraced colonial stone houses with red terracotta roofs, arched warehouses, clock towers & fortress bastions
 * - Chimney smoke puffs by day, glowing amber street lanterns & warm windows by night/storm
 * - Elegant distant-readable nameplates & golden Safe Harbor mooring rings (60m radius)
 * - Functional harbor defense cannons that fire back if the player provokes a city
 */
export class PortCitiesSystem {
  public readonly group = new THREE.Group();
  private ports: PortRuntime[] = [];
  private isLowSpec: boolean;

  private sharedGeos: THREE.BufferGeometry[] = [];
  private sharedMats: THREE.Material[] = [];
  private instancedMeshes: THREE.InstancedMesh[] = [];

  private lanternMat!: THREE.MeshStandardMaterial;
  private windowMat!: THREE.MeshStandardMaterial;
  private clockFaceMat!: THREE.MeshStandardMaterial;
  private smokeMat!: THREE.MeshBasicMaterial;

  private boatsMesh: THREE.InstancedMesh | null = null;
  private smokeMesh: THREE.InstancedMesh | null = null;
  private smokes: ChimneySmoke[] = [];

  constructor(scene: THREE.Scene, isLowSpec = false) {
    this.isLowSpec = isLowSpec;
    this.group.name = 'CaribbeanPortCities';
    this.buildAllPorts();
    scene.add(this.group);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.sharedGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.sharedMats.push(m);
    return m;
  }

  private createNameplateTexture(def: PortCityDef): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Rounded parchment-dark plaque with brass trim
      const rx = 18;
      const ry = 14;
      const rw = canvas.width - 36;
      const rh = canvas.height - 28;
      const rad = 16;

      ctx.beginPath();
      ctx.roundRect(rx, ry, rw, rh, rad);
      ctx.fillStyle = 'rgba(10, 22, 34, 0.86)';
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = def.themeColor;
      ctx.stroke();

      // Anchor dot emblem on left
      ctx.beginPath();
      ctx.arc(rx + 28, canvas.height / 2, 11, 0, Math.PI * 2);
      ctx.fillStyle = def.themeColor;
      ctx.fill();
      ctx.fillStyle = '#0a1622';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⚓', rx + 28, canvas.height / 2 + 1);

      // City Name
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fef3c7';
      ctx.font = 'bold 28px Georgia, serif';
      ctx.fillText(def.name, rx + 50, canvas.height / 2 - 7);

      // Subtitle
      ctx.fillStyle = def.themeColor;
      ctx.font = '600 15px sans-serif';
      ctx.fillText(def.subtitle, rx + 50, canvas.height / 2 + 16);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private buildAllPorts(): void {
    // Shared PBR Materials
    const woodMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.88, metalness: 0.04 })
    );
    const darkWoodMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x3d2817, roughness: 0.92, metalness: 0.05 })
    );
    const stoneWallMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xefe3ce, roughness: 0.82, metalness: 0.03 })
    );
    const fortStoneMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x9d917d, roughness: 0.9, metalness: 0.05 })
    );
    const roofMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xb1452f, roughness: 0.78, metalness: 0.04 })
    );
    const ironMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.45, metalness: 0.78 })
    );
    const boatMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x8a5a36, roughness: 0.8, metalness: 0.05 })
    );
    const barrelMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x7c4e2a, roughness: 0.86, metalness: 0.08 })
    );
    this.lanternMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffd17a,
        emissive: 0xffa834,
        emissiveIntensity: 0.4,
        roughness: 0.3,
        metalness: 0.1,
      })
    );
    this.windowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x302920,
        emissive: 0xffb347,
        emissiveIntensity: 0.15,
        roughness: 0.35,
        metalness: 0.25,
      })
    );
    this.clockFaceMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef9e7,
        emissive: 0xfde68a,
        emissiveIntensity: 0.22,
        roughness: 0.4,
      })
    );
    this.smokeMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xe6e8eb,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      })
    );

    // Instance transform buffers
    const pierDeckTransforms: THREE.Matrix4[] = [];
    const pilingTransforms: THREE.Matrix4[] = [];
    const houseWallTransforms: { m: THREE.Matrix4; c: number }[] = [];
    const houseRoofTransforms: { m: THREE.Matrix4; c: number }[] = [];
    const chimneyTransforms: THREE.Matrix4[] = [];
    const windowTransforms: THREE.Matrix4[] = [];
    const warehouseTransforms: THREE.Matrix4[] = [];
    const warehouseRoofTransforms: THREE.Matrix4[] = [];
    const archPillarTransforms: THREE.Matrix4[] = [];
    const fortWallTransforms: THREE.Matrix4[] = [];
    const merlonTransforms: THREE.Matrix4[] = [];
    const cannonTransforms: THREE.Matrix4[] = [];
    const clockBodyTransforms: THREE.Matrix4[] = [];
    const clockSpireTransforms: THREE.Matrix4[] = [];
    const clockFaceTransforms: THREE.Matrix4[] = [];
    const craneTransforms: THREE.Matrix4[] = [];
    const craneArmTransforms: THREE.Matrix4[] = [];
    const barrelTransforms: THREE.Matrix4[] = [];
    const lanternPoleTransforms: THREE.Matrix4[] = [];
    const lanternGlowTransforms: THREE.Matrix4[] = [];
    const boatTransforms: { m: THREE.Matrix4; portIdx: number; x: number; y: number; z: number; yaw: number; phase: number }[] = [];

    const pushMat4 = (arr: THREE.Matrix4[], x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => {
      _dummy.position.set(x, y, z);
      _dummy.rotation.set(rx, ry, rz);
      _dummy.scale.set(sx, sy, sz);
      _dummy.updateMatrix();
      arr.push(_dummy.matrix.clone());
    };

    PORT_CITIES.forEach((def, portIdx) => {
      const fwdX = Math.sin(def.harborAngle);
      const fwdZ = Math.cos(def.harborAngle);
      const rightX = Math.cos(def.harborAngle);
      const rightZ = -Math.sin(def.harborAngle);
      const yaw = def.harborAngle;

      // Convert harbor-local (lateral r, seaward f, height y) into world coordinates
      const toWorld = (r: number, f: number) => ({
        x: def.shoreX + rightX * r + fwdX * f,
        z: def.shoreZ + rightZ * r + fwdZ * f,
      });

      const cannonList: { x: number; y: number; z: number }[] = [];
      const boatPositions: PortRuntime['boatBasePositions'] = [];

      // 1. Stone Quay Promenade + 2 Wooden Piers extending seaward into the cove
      const quayCenter = toWorld(0, -1.5);
      pushMat4(fortWallTransforms, quayCenter.x, 1.35, quayCenter.z, yaw, 30, 2.8, 7.5);

      const pierOffsets = [-8.5, 8.5];
      for (let pi = 0; pi < pierOffsets.length; pi++) {
        const pr = pierOffsets[pi];
        const pierLen = pi === 0 ? 19 : 16;
        const deckPos = toWorld(pr, pierLen * 0.5 + 1.8);
        pushMat4(pierDeckTransforms, deckPos.x, 1.65, deckPos.z, yaw, 4.2, 0.45, pierLen);

        // Timber pilings supporting pier
        const pileSteps = this.isLowSpec ? 3 : 4;
        for (let s = 0; s < pileSteps; s++) {
          const pf = 3.2 + (s / (pileSteps - 1)) * (pierLen - 2.0);
          for (const side of [-1.85, 1.85]) {
            const pPos = toWorld(pr + side, pf);
            pushMat4(pilingTransforms, pPos.x, 0.55, pPos.z, yaw, 0.55, 3.8, 0.55);
          }
        }

        // Street Lanterns along piers
        const lp1 = toWorld(pr + (pi === 0 ? -1.6 : 1.6), pierLen - 0.5);
        pushMat4(lanternPoleTransforms, lp1.x, 3.1, lp1.z, yaw, 0.2, 2.7, 0.2);
        pushMat4(lanternGlowTransforms, lp1.x, 4.6, lp1.z, yaw, 0.52, 0.65, 0.52);

        // Wooden Cargo Crane near pier edge
        const cranePos = toWorld(pr + (pi === 0 ? 1.4 : -1.4), pierLen * 0.58);
        pushMat4(craneTransforms, cranePos.x, 3.9, cranePos.z, yaw, 0.45, 4.8, 0.45);
        const armPos = toWorld(pr + (pi === 0 ? 2.4 : -2.4), pierLen * 0.58 + 1.4);
        pushMat4(craneArmTransforms, armPos.x, 5.7, armPos.z, yaw, 0.3, 0.32, 4.2, -0.45);

        // Stacked cargo barrels on pier
        for (let bi = 0; bi < 3; bi++) {
          const bPos = toWorld(pr + (bi - 1) * 0.9, 5.0 + (bi % 2) * 1.1);
          pushMat4(barrelTransforms, bPos.x, 2.28, bPos.z, yaw + bi * 0.7, 0.65, 0.92, 0.65);
        }

        // Moored Fishing Boats gently bobbing beside pier
        const boatR = pr + (pi === 0 ? -4.2 : 4.2);
        const boatF = pierLen * 0.62;
        const bPos = toWorld(boatR, boatF);
        const bIdx = boatTransforms.length;
        const bYaw = yaw + (pi === 0 ? 0.14 : -0.18);
        _dummy.position.set(bPos.x, 0.35, bPos.z);
        _dummy.rotation.set(0, bYaw, 0);
        _dummy.scale.set(1.9, 0.9, 5.2);
        _dummy.updateMatrix();
        boatTransforms.push({
          m: _dummy.matrix.clone(),
          portIdx,
          x: bPos.x,
          y: 0.35,
          z: bPos.z,
          yaw: bYaw,
          phase: portIdx * 1.9 + pi * 2.4,
        });
        boatPositions.push({ idx: bIdx, x: bPos.x, y: 0.35, z: bPos.z, yaw: bYaw, phase: portIdx * 1.9 + pi * 2.4 });
      }

      // 2. Arched Colonial Warehouses right behind quay
      for (const wr of [-9.5, 9.5]) {
        const wPos = toWorld(wr, -4.6);
        pushMat4(warehouseTransforms, wPos.x, 4.1, wPos.z, yaw, 8.6, 4.6, 5.8);
        pushMat4(warehouseRoofTransforms, wPos.x, 7.2, wPos.z, yaw, 9.3, 2.2, 6.5);
        // Arch pillars along front facade
        for (const px of [-3.2, -1.0, 1.0, 3.2]) {
          const ap = toWorld(wr + px, -1.65);
          pushMat4(archPillarTransforms, ap.x, 3.2, ap.z, yaw, 0.68, 2.8, 0.68);
        }
        // Warm glowing warehouse windows
        for (const wx of [-2.1, 2.1]) {
          const wp = toWorld(wr + wx, -1.68);
          pushMat4(windowTransforms, wp.x, 4.9, wp.z, yaw, 1.15, 1.35, 0.2);
        }
      }

      // 3. Central Colonial Clock Tower overlooking harbor
      const ctPos = toWorld(0, -6.4);
      pushMat4(clockBodyTransforms, ctPos.x, 7.8, ctPos.z, yaw, 4.6, 12.6, 4.6);
      pushMat4(clockSpireTransforms, ctPos.x, 16.0, ctPos.z, yaw + Math.PI / 4, 3.7, 4.4, 3.7);
      const cfPos = toWorld(0, -4.02);
      pushMat4(clockFaceTransforms, cfPos.x, 11.4, cfPos.z, yaw, 2.2, 2.2, 0.24);

      // 4. Terraced Colonial Houses ascending both flanks of the sheltered cove
      const houseTiers = this.isLowSpec
        ? [
            { r: -16.5, f: -6.5, y: 3.4, s: 1.05 },
            { r: 16.5, f: -6.5, y: 3.4, s: 1.02 },
            { r: -12.0, f: -12.5, y: 5.8, s: 0.96 },
            { r: 12.0, f: -12.5, y: 5.8, s: 1.0 },
            { r: -5.5, f: -15.0, y: 7.4, s: 0.94 },
            { r: 5.5, f: -15.0, y: 7.4, s: 0.98 },
          ]
        : [
            { r: -17.5, f: -5.5, y: 3.4, s: 1.08 },
            { r: 17.5, f: -5.5, y: 3.4, s: 1.04 },
            { r: -13.5, f: -11.5, y: 5.7, s: 0.98 },
            { r: 13.5, f: -11.5, y: 5.7, s: 1.04 },
            { r: -6.8, f: -13.5, y: 6.9, s: 1.02 },
            { r: 6.8, f: -13.5, y: 6.9, s: 0.96 },
            { r: -20.5, f: -12.2, y: 6.2, s: 0.92 },
            { r: 20.5, f: -12.2, y: 6.2, s: 0.95 },
            { r: -9.5, f: -18.5, y: 9.0, s: 0.92 },
            { r: 9.5, f: -18.5, y: 9.0, s: 0.94 },
          ];

      for (let hi = 0; hi < houseTiers.length; hi++) {
        const h = houseTiers[hi];
        const hp = toWorld(h.r, h.f);
        const hYaw = yaw + ((hi % 3) - 1) * 0.14;
        const w = 4.6 * h.s;
        const ht = 3.8 * h.s;
        const d = 4.2 * h.s;

        _dummy.position.set(hp.x, h.y + ht * 0.5, hp.z);
        _dummy.rotation.set(0, hYaw, 0);
        _dummy.scale.set(w, ht, d);
        _dummy.updateMatrix();
        const shade = 0.92 + (hi % 3) * 0.04;
        const baseC = new THREE.Color(def.wallColorHex).multiplyScalar(shade);
        houseWallTransforms.push({ m: _dummy.matrix.clone(), c: baseC.getHex() });

        _dummy.position.set(hp.x, h.y + ht + 1.05 * h.s, hp.z);
        _dummy.rotation.set(0, hYaw + Math.PI / 4, 0);
        _dummy.scale.set(w * 0.85, 2.3 * h.s, d * 0.85);
        _dummy.updateMatrix();
        const roofC = new THREE.Color(def.roofColorHex).multiplyScalar(0.9 + (hi % 2) * 0.12);
        houseRoofTransforms.push({ m: _dummy.matrix.clone(), c: roofC.getHex() });

        // Warm glowing front windows
        const wf = toWorld(h.r, h.f + d * 0.52);
        pushMat4(windowTransforms, wf.x, h.y + ht * 0.62, wf.z, hYaw, 1.3 * h.s, 1.0 * h.s, 0.22);

        // Chimney + daytime smoke source on every other house
        if (hi % 2 === 0) {
          const chPos = toWorld(h.r + 1.1 * h.s, h.f - 0.6 * h.s);
          const chTopY = h.y + ht + 2.4 * h.s;
          pushMat4(chimneyTransforms, chPos.x, chTopY - 0.5, chPos.z, hYaw, 0.62, 1.6, 0.62);
          this.smokes.push({
            x: chPos.x,
            y: chTopY,
            z: chPos.z,
            baseY: chTopY,
            age: Math.random() * 4.5,
            life: 4.0 + Math.random() * 2.0,
            driftX: 1.4 + Math.random() * 0.9,
            driftZ: -0.6 + Math.random() * 1.2,
            scale: 0.7 + Math.random() * 0.45,
          });
        }
      }

      // Street lanterns on the stone quay promenade
      for (const lr of [-13.5, -4.5, 4.5, 13.5]) {
        const lPos = toWorld(lr, 1.2);
        pushMat4(lanternPoleTransforms, lPos.x, 3.8, lPos.z, yaw, 0.22, 2.5, 0.22);
        pushMat4(lanternGlowTransforms, lPos.x, 5.2, lPos.z, yaw, 0.56, 0.68, 0.56);
      }

      // 5. Stone Fortress Bastions flanking harbor entrance + Defense Cannons
      for (const side of [-1, 1]) {
        const bPos = toWorld(side * 22.5, 1.5);
        pushMat4(fortWallTransforms, bPos.x, 3.1, bPos.z, yaw, 7.6, 6.4, 7.6);
        for (let m = -1; m <= 1; m++) {
          const mp = toWorld(side * 22.5 + m * 2.4, 4.8);
          pushMat4(merlonTransforms, mp.x, 6.9, mp.z, yaw, 1.35, 1.25, 1.15);
        }
        // Dark iron cannon pointing seaward out of the bastion
        const cPos = toWorld(side * 22.5, 5.2);
        pushMat4(cannonTransforms, cPos.x, 6.0, cPos.z, yaw, 0.62, 0.62, 2.9, 0.08);
        cannonList.push({ x: cPos.x, y: 6.2, z: cPos.z });
      }

      // 6. Golden Safe-Harbor Mooring Ring right alongside pier tip (pulsing)
      const ringGeo = this.trackGeo(new THREE.RingGeometry(DOCKING_RING_RADIUS * 0.52, DOCKING_RING_RADIUS * 0.62, 48));
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xfbbf24,
          transparent: true,
          opacity: 0.42,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.set(def.dockX, 0.55, def.dockZ);
      this.group.add(ringMesh);

      // Subtle golden harbor beacon orb above clock tower
      const bGeo = this.trackGeo(new THREE.SphereGeometry(0.95, 10, 8));
      const beaconMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xfde68a,
          emissive: def.themeColor,
          emissiveIntensity: 1.15,
          roughness: 0.25,
        })
      );
      const beaconMesh = new THREE.Mesh(bGeo, beaconMat);
      beaconMesh.position.set(ctPos.x, 18.6, ctPos.z);
      this.group.add(beaconMesh);

      // 7. Distant-readable City Nameplate Sprite
      const nameplateTex = this.createNameplateTexture(def);
      const spMat = this.trackMat(
        new THREE.SpriteMaterial({
          map: nameplateTex,
          transparent: true,
          depthTest: false,
          depthWrite: false,
        })
      );
      const nameplate = new THREE.Sprite(spMat);
      nameplate.position.set(ctPos.x, 30.5, ctPos.z);
      nameplate.scale.set(34, 8.5, 1);
      nameplate.renderOrder = 20;
      this.group.add(nameplate);

      this.ports.push({
        def,
        ringMesh,
        ringMat,
        beaconMesh,
        beaconMat,
        nameplate,
        nameplateTex,
        cannons: cannonList,
        hostileTimer: 0,
        fireCooldown: 1.2,
        boatBasePositions: boatPositions,
      });
    });

    // Build all shared InstancedMeshes
    const addInst = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      list: THREE.Matrix4[],
      colors?: number[]
    ): THREE.InstancedMesh | null => {
      if (list.length === 0) return null;
      this.trackGeo(geo);
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      for (let i = 0; i < list.length; i++) {
        mesh.setMatrixAt(i, list[i]);
        if (colors) {
          _tint.setHex(colors[i]);
          mesh.setColorAt(i, _tint);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (colors && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.group.add(mesh);
      this.instancedMeshes.push(mesh);
      return mesh;
    };

    addInst(new THREE.BoxGeometry(1, 1, 1), woodMat, pierDeckTransforms);
    addInst(new THREE.CylinderGeometry(0.45, 0.52, 1, 7), darkWoodMat, pilingTransforms);
    addInst(
      new THREE.BoxGeometry(1, 1, 1),
      stoneWallMat,
      houseWallTransforms.map((h) => h.m),
      houseWallTransforms.map((h) => h.c)
    );
    addInst(
      new THREE.ConeGeometry(0.84, 1, 4),
      roofMat,
      houseRoofTransforms.map((h) => h.m),
      houseRoofTransforms.map((h) => h.c)
    );
    addInst(new THREE.BoxGeometry(1, 1, 1), fortStoneMat, chimneyTransforms);
    addInst(new THREE.BoxGeometry(1, 1, 1), this.windowMat, windowTransforms);
    addInst(new THREE.BoxGeometry(1, 1, 1), stoneWallMat, warehouseTransforms);
    addInst(new THREE.ConeGeometry(0.75, 1, 4), roofMat, warehouseRoofTransforms);
    addInst(new THREE.BoxGeometry(1, 1, 1), fortStoneMat, archPillarTransforms);
    addInst(new THREE.BoxGeometry(1, 1, 1), fortStoneMat, fortWallTransforms);
    addInst(new THREE.BoxGeometry(1, 1, 1), fortStoneMat, merlonTransforms);
    addInst(new THREE.CylinderGeometry(0.45, 0.65, 1, 8).rotateX(Math.PI / 2), ironMat, cannonTransforms);
    addInst(new THREE.BoxGeometry(1, 1, 1), stoneWallMat, clockBodyTransforms);
    addInst(new THREE.ConeGeometry(0.82, 1, 4), roofMat, clockSpireTransforms);
    addInst(new THREE.CircleGeometry(0.55, 14), this.clockFaceMat, clockFaceTransforms);
    addInst(new THREE.BoxGeometry(1, 1, 1), darkWoodMat, craneTransforms);
    addInst(new THREE.BoxGeometry(1, 1, 1), woodMat, craneArmTransforms);
    addInst(new THREE.CylinderGeometry(0.45, 0.45, 1, 8), barrelMat, barrelTransforms);
    addInst(new THREE.CylinderGeometry(0.35, 0.45, 1, 6), ironMat, lanternPoleTransforms);
    addInst(new THREE.SphereGeometry(0.5, 8, 6), this.lanternMat, lanternGlowTransforms);

    if (boatTransforms.length > 0) {
      const bGeo = this.trackGeo(new THREE.BoxGeometry(1, 1, 1));
      this.boatsMesh = new THREE.InstancedMesh(bGeo, boatMat, boatTransforms.length);
      for (let i = 0; i < boatTransforms.length; i++) {
        this.boatsMesh.setMatrixAt(i, boatTransforms[i].m);
      }
      this.boatsMesh.instanceMatrix.needsUpdate = true;
      this.group.add(this.boatsMesh);
      this.instancedMeshes.push(this.boatsMesh);
    }

    if (this.smokes.length > 0) {
      const sGeo = this.trackGeo(new THREE.SphereGeometry(0.95, 7, 6));
      this.smokeMesh = new THREE.InstancedMesh(sGeo, this.smokeMat, this.smokes.length);
      this.group.add(this.smokeMesh);
      this.instancedMeshes.push(this.smokeMesh);
    }
  }

  public update(
    dt: number,
    elapsed: number,
    stormFactor: number,
    nightFactor: number,
    playerX = 0,
    playerZ = 0
  ): void {
    // Street lanterns & colonial house windows glow warmly at night or in heavy storms
    const glowLevel = Math.max(nightFactor, stormFactor * 0.75);
    this.lanternMat.emissiveIntensity = THREE.MathUtils.lerp(0.28, 2.35, glowLevel);
    this.windowMat.emissiveIntensity = THREE.MathUtils.lerp(0.08, 1.85, glowLevel);
    this.clockFaceMat.emissiveIntensity = THREE.MathUtils.lerp(0.18, 1.35, glowLevel);
    this.smokeMat.opacity = THREE.MathUtils.lerp(0.34, 0.14, Math.max(stormFactor, nightFactor * 0.6));

    const cullDistSq = 3500 * 3500;
    // Animate golden Safe-Harbor mooring rings, beacons & hostility cooldowns
    for (let i = 0; i < this.ports.length; i++) {
      const p = this.ports[i];
      const dx = playerX - p.def.dockX;
      const dz = playerZ - p.def.dockZ;
      const isVisible = dx * dx + dz * dz <= cullDistSq;
      p.ringMesh.visible = isVisible;
      p.beaconMesh.visible = isVisible;
      p.nameplate.visible = isVisible;

      if (p.hostileTimer > 0) {
        p.hostileTimer = Math.max(0, p.hostileTimer - dt);
        if (!isVisible) continue;
        p.ringMat.color.setHex(0xf43f5e);
        p.ringMat.opacity = 0.45 + Math.sin(elapsed * 7.0) * 0.18;
        p.beaconMat.emissive.setHex(0xf43f5e);
        p.beaconMat.emissiveIntensity = 1.6 + Math.sin(elapsed * 8.0) * 0.6;
      } else {
        if (!isVisible) continue;
        p.ringMat.color.setHex(0xfbbf24);
        p.ringMat.opacity = 0.34 + Math.sin(elapsed * 2.4 + i) * 0.14;
        p.beaconMat.emissive.set(p.def.themeColor);
        p.beaconMat.emissiveIntensity = THREE.MathUtils.lerp(0.85, 2.2, glowLevel);
      }
      const s = 0.96 + Math.sin(elapsed * 1.8 + i * 1.3) * 0.05;
      p.ringMesh.scale.set(s, s, 1);

      // Gently bob moored fishing boats
      if (this.boatsMesh) {
        for (let bi = 0; bi < p.boatBasePositions.length; bi++) {
          const b = p.boatBasePositions[bi];
          _dummy.position.set(b.x, b.y + Math.sin(elapsed * 2.0 + b.phase) * 0.22, b.z);
          _dummy.rotation.set(
            Math.sin(elapsed * 1.6 + b.phase) * 0.06,
            b.yaw,
            Math.cos(elapsed * 1.9 + b.phase) * 0.08
          );
          _dummy.scale.set(1.9, 0.9, 5.2);
          _dummy.updateMatrix();
          this.boatsMesh.setMatrixAt(b.idx, _dummy.matrix);
        }
      }
    }
    if (this.boatsMesh) this.boatsMesh.instanceMatrix.needsUpdate = true;

    // Animate daytime rising chimney smoke puffs
    if (this.smokeMesh) {
      for (let i = 0; i < this.smokes.length; i++) {
        const sm = this.smokes[i];
        sm.age += dt;
        if (sm.age >= sm.life) sm.age = 0;
        const t = sm.age / sm.life;
        _dummy.position.set(
          sm.x + sm.driftX * t * 4.5,
          sm.baseY + t * 11.5,
          sm.z + sm.driftZ * t * 4.5
        );
        const sc = sm.scale * (0.45 + t * 1.8) * (1 - Math.max(0, (t - 0.72) / 0.28));
        _dummy.scale.setScalar(Math.max(0.05, sc));
        _dummy.rotation.set(0, elapsed * 0.4 + i, 0);
        _dummy.updateMatrix();
        this.smokeMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.smokeMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public checkSafeHarbor(x: number, z: number): PortCityDef | null {
    for (let i = 0; i < this.ports.length; i++) {
      const p = this.ports[i];
      if (p.hostileTimer > 0) continue;
      const d = Math.hypot(x - p.def.dockX, z - p.def.dockZ);
      if (d <= SAFE_HARBOR_RADIUS) return p.def;
    }
    return null;
  }

  public checkDockingCandidate(x: number, z: number): { def: PortCityDef; hostile: boolean } | null {
    for (let i = 0; i < this.ports.length; i++) {
      const p = this.ports[i];
      const d = Math.hypot(x - p.def.dockX, z - p.def.dockZ);
      if (d <= DOCKING_RING_RADIUS) {
        return { def: p.def, hostile: p.hostileTimer > 0 };
      }
    }
    return null;
  }

  public isNearAnyHostilePort(x: number, z: number): boolean {
    for (let i = 0; i < this.ports.length; i++) {
      const p = this.ports[i];
      if (p.hostileTimer > 0 && Math.hypot(x - p.def.shoreX, z - p.def.shoreZ) <= 210) {
        return true;
      }
    }
    return false;
  }

  /** Provokes any port whose harbor/shore is within radius of an aggressive player shot. */
  public provokeNear(x: number, z: number, radius = 92): PortCityDef | null {
    for (let i = 0; i < this.ports.length; i++) {
      const p = this.ports[i];
      const dShore = Math.hypot(x - p.def.shoreX, z - p.def.shoreZ);
      const dDock = Math.hypot(x - p.def.dockX, z - p.def.dockZ);
      if (dShore <= radius || dDock <= SAFE_HARBOR_RADIUS + 18) {
        const wasHostile = p.hostileTimer > 0;
        p.hostileTimer = 60;
        if (!wasHostile) return p.def;
      }
    }
    return null;
  }

  /** Fires real fortress defense cannons at the player when a port is hostile. */
  public evaluateDefenseShots(
    dt: number,
    playerX: number,
    playerZ: number,
    playerSinking: boolean
  ): DefenseShot[] {
    if (playerSinking) return [];
    const shots: DefenseShot[] = [];
    for (let i = 0; i < this.ports.length; i++) {
      const p = this.ports[i];
      if (p.hostileTimer <= 0) continue;
      p.fireCooldown -= dt;
      const distToPlayer = Math.hypot(playerX - p.def.shoreX, playerZ - p.def.shoreZ);
      if (p.fireCooldown <= 0 && distToPlayer <= 205 && distToPlayer >= 18) {
        p.fireCooldown = 3.2;
        for (let ci = 0; ci < p.cannons.length; ci++) {
          const c = p.cannons[ci];
          const dx = playerX - c.x;
          const dz = playerZ - c.z;
          const d = Math.max(1, Math.hypot(dx, dz));
          const spread = (Math.random() - 0.5) * 0.08;
          shots.push({
            port: p.def,
            x: c.x,
            y: c.y,
            z: c.z,
            dirX: dx / d + spread,
            dirY: 0.16 + Math.min(0.28, d / 560),
            dirZ: dz / d - spread,
            damage: 58,
          });
        }
      }
    }
    return shots;
  }

  public getHudBlips(): PortHudBlip[] {
    return this.ports.map((p) => ({
      id: p.def.id,
      name: p.def.name,
      x: p.def.dockX,
      z: p.def.dockZ,
      safeRadius: SAFE_HARBOR_RADIUS,
      hostile: p.hostileTimer > 0,
    }));
  }

  public dispose(): void {
    this.ports.forEach((p) => {
      p.nameplateTex.dispose();
    });
    this.instancedMeshes.forEach((m) => m.dispose());
    this.sharedGeos.forEach((g) => g.dispose());
    this.sharedMats.forEach((m) => m.dispose());
    this.group.parent?.remove(this.group);
  }
}
