import * as THREE from 'three';
import { ShipSpec } from './shipsData';

type CrewStation = 'helm' | 'captain' | 'port_gun' | 'stbd_gun' | 'rigger' | 'lookout';

interface CrewMemberInstance {
  role: CrewStation;
  baseX: number;
  baseY: number;
  baseZ: number;
  baseYaw: number;
  phase: number;
  scale: number;
  coatColor: number;
  hatColor: number;
}

export interface DeckCrewState {
  steer: number;
  sailChangeTimer: number;
  fireRecoilTimer: number;
  fireSide: 'port' | 'starboard' | 'both' | null;
  reloadTimer: number;
  braceActive: boolean;
  onFire: boolean;
  speedRatio: number;
}

const _mat = new THREE.Matrix4();
const _armMat = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

/**
 * Lightweight InstancedMesh Animated Deck Crew (12-14 stylized pirates attached to ship root).
 * Uses only 4 InstancedMesh draw calls (bodies, heads, hats/bandanas, arms) for smooth 60 FPS on mobile!
 */
export class DeckCrewSystem {
  public readonly group = new THREE.Group();
  private members: CrewMemberInstance[] = [];

  private bodyMesh: THREE.InstancedMesh;
  private headMesh: THREE.InstancedMesh;
  private hatMesh: THREE.InstancedMesh;
  private leftArmMesh: THREE.InstancedMesh;
  private rightArmMesh: THREE.InstancedMesh;

  private bodyGeo: THREE.CylinderGeometry;
  private headGeo: THREE.SphereGeometry;
  private hatGeo: THREE.ConeGeometry;
  private armGeo: THREE.CylinderGeometry;

  private bodyMat: THREE.MeshStandardMaterial;
  private headMat: THREE.MeshStandardMaterial;
  private hatMat: THREE.MeshStandardMaterial;
  private armMat: THREE.MeshStandardMaterial;

  constructor(spec: ShipSpec, isLowSpec: boolean) {
    const L = spec.hullLength;
    const W = spec.hullWidth;
    const H = spec.hullHeight;
    const isSchooner = spec.shipClass === 'schooner';
    const isGalleonOrLeg = spec.shipClass === 'galleon' || spec.shipClass === 'legendary';
    const poopStartT = isGalleonOrLeg ? 0.65 : isSchooner ? 0.72 : 0.68;
    const poopRise = isGalleonOrLeg ? H * 0.42 : isSchooner ? H * 0.16 : H * 0.28;

    const deckYAt = (t: number): number => {
      const sheer =
        (t < 0.25 ? Math.pow(Math.max(0, (0.25 - t) / 0.25), 1.32) * (H * 0.28) : 0) +
        (t > 0.58 ? Math.pow(Math.max(0, (t - 0.58) / 0.42), 1.28) * (H * 0.44) : 0);
      const poopRamp =
        poopRise > 0 && t >= poopStartT
          ? THREE.MathUtils.smoothstep(t, poopStartT, poopStartT + 0.085) * poopRise
          : 0;
      const gunwaleY = H * 0.56 + sheer + poopRamp;
      const deckY = H * 0.34 + sheer * 0.72;
      return t >= poopStartT ? gunwaleY - 0.06 : deckY;
    };

    const beamHalfAt = (t: number): number => {
      const bf =
        t < 0.27
          ? Math.pow(Math.max(0, Math.sin((t / 0.27) * (Math.PI / 2))), 0.68)
          : t < 0.72
          ? 1.0 - Math.pow((t - 0.48) * 0.85, 2) * 0.12
          : 0.94 - ((t - 0.72) / 0.28) * 0.22;
      return Math.max(0.9, W * 0.5 * bf * 0.64);
    };

    const coatPalette = [0x7c2d12, 0x1e3a5f, 0x3b2f2f, 0x1f3a30, 0x5c1f24, 0x4b5563];
    const hatPalette = [0x1c1917, 0x991b1b, 0x262626, 0x713f12, 0x1e293b];

    // 1. Helmsman directly behind quarterdeck wheel
    const wheelT = 0.77;
    this.members.push({
      role: 'helm',
      baseX: 0,
      baseY: deckYAt(wheelT),
      baseZ: (wheelT - 0.5) * L + 0.55,
      baseYaw: 0,
      phase: 0.2,
      scale: 1.06,
      coatColor: 0x1f2937,
      hatColor: 0x111827,
    });

    // 2. Captain standing beside the helm in crimson-gold coat
    this.members.push({
      role: 'captain',
      baseX: Math.min(1.35, beamHalfAt(0.75) * 0.65),
      baseY: deckYAt(0.75),
      baseZ: (0.75 - 0.5) * L - 0.25,
      baseYaw: -0.18,
      phase: 1.1,
      scale: 1.12,
      coatColor: 0x7f1d1d,
      hatColor: 0x171717,
    });

    // 3. Broadside Gunners (3 port + 3 starboard)
    const gunSlots = [0.36, 0.48, 0.59];
    gunSlots.forEach((t, idx) => {
      const y = deckYAt(t);
      const z = (t - 0.5) * L;
      const hx = beamHalfAt(t);
      this.members.push({
        role: 'port_gun',
        baseX: -hx,
        baseY: y,
        baseZ: z,
        baseYaw: Math.PI / 2,
        phase: idx * 1.4,
        scale: 0.96,
        coatColor: coatPalette[(idx * 2) % coatPalette.length],
        hatColor: hatPalette[idx % hatPalette.length],
      });
      this.members.push({
        role: 'stbd_gun',
        baseX: hx,
        baseY: y,
        baseZ: z,
        baseYaw: -Math.PI / 2,
        phase: idx * 1.4 + 0.8,
        scale: 0.96,
        coatColor: coatPalette[(idx * 2 + 1) % coatPalette.length],
        hatColor: hatPalette[(idx + 2) % hatPalette.length],
      });
    });

    // 4. Deck & Rigging Sailors (3 on standard, 4 on larger ships)
    const riggerSlots: [number, number][] = isLowSpec
      ? [
          [0.30, -0.55],
          [0.44, 0.52],
          [0.57, -0.45],
        ]
      : [
          [0.29, -0.6],
          [0.35, 0.6],
          [0.52, -0.55],
          [0.62, 0.52],
        ];
    riggerSlots.forEach(([t, xFrac], idx) => {
      this.members.push({
        role: 'rigger',
        baseX: beamHalfAt(t) * xFrac * 0.68,
        baseY: deckYAt(t),
        baseZ: (t - 0.5) * L,
        baseYaw: idx % 2 === 0 ? 0.5 : -0.5,
        phase: idx * 2.1,
        scale: 0.95,
        coatColor: coatPalette[(idx + 3) % coatPalette.length],
        hatColor: hatPalette[(idx + 1) % hatPalette.length],
      });
    });

    // 5. Lookout perched high in the main mast crow's nest
    const mainMastT = isSchooner ? 0.60 : 0.49;
    const mainMastH = L * (isGalleonOrLeg ? 1.12 : 0.96);
    const mastBaseY = deckYAt(mainMastT);
    const crowY = mastBaseY + mainMastH * 0.48 + 0.15;
    this.members.push({
      role: 'lookout',
      baseX: 0,
      baseY: crowY,
      baseZ: (mainMastT - 0.5) * L + Math.sin(0.055) * (mainMastH * 0.48),
      baseYaw: 0,
      phase: 3.1,
      scale: 0.92,
      coatColor: 0x334155,
      hatColor: 0x92400e,
    });

    const count = this.members.length;

    // Shared compact stylized pirate geometries
    this.bodyGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.72, 6);
    this.bodyGeo.translate(0, 0.56, 0);

    this.headGeo = new THREE.SphereGeometry(0.155, 7, 6);
    this.headGeo.translate(0, 1.08, 0);

    this.hatGeo = new THREE.ConeGeometry(0.24, 0.20, 4);
    this.hatGeo.rotateY(Math.PI / 4);
    this.hatGeo.translate(0, 1.24, 0);

    this.armGeo = new THREE.CylinderGeometry(0.065, 0.055, 0.48, 5);
    this.armGeo.translate(0, -0.20, 0);

    this.bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.08 });
    this.headMat = new THREE.MeshStandardMaterial({ color: 0xe6bfa0, roughness: 0.75, metalness: 0.04 });
    this.hatMat = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.12 });
    this.armMat = new THREE.MeshStandardMaterial({ color: 0xd6cab8, roughness: 0.85, metalness: 0.05 });

    this.bodyMesh = new THREE.InstancedMesh(this.bodyGeo, this.bodyMat, count);
    this.headMesh = new THREE.InstancedMesh(this.headGeo, this.headMat, count);
    this.hatMesh = new THREE.InstancedMesh(this.hatGeo, this.hatMat, count);
    this.leftArmMesh = new THREE.InstancedMesh(this.armGeo, this.armMat, count);
    this.rightArmMesh = new THREE.InstancedMesh(this.armGeo, this.armMat, count);

    for (let i = 0; i < count; i++) {
      const m = this.members[i];
      _color.setHex(m.coatColor);
      this.bodyMesh.setColorAt(i, _color);
      _color.setHex(m.hatColor);
      this.hatMesh.setColorAt(i, _color);
    }
    if (this.bodyMesh.instanceColor) this.bodyMesh.instanceColor.needsUpdate = true;
    if (this.hatMesh.instanceColor) this.hatMesh.instanceColor.needsUpdate = true;

    this.bodyMesh.frustumCulled = false;
    this.headMesh.frustumCulled = false;
    this.hatMesh.frustumCulled = false;
    this.leftArmMesh.frustumCulled = false;
    this.rightArmMesh.frustumCulled = false;

    this.group.add(this.bodyMesh, this.headMesh, this.hatMesh, this.leftArmMesh, this.rightArmMesh);
  }

  public update(elapsed: number, state: DeckCrewState): void {
    const count = this.members.length;
    const isBracing = state.braceActive;
    const isRushingSails = state.sailChangeTimer > 0;
    const isFiring = state.fireRecoilTimer > 0;
    const isReloading = state.reloadTimer > 0 && !isFiring;

    for (let i = 0; i < count; i++) {
      const m = this.members[i];
      let px = m.baseX;
      let py = m.baseY;
      let pz = m.baseZ;
      let yaw = m.baseYaw;
      let bodyPitch = 0;
      let bodyRoll = 0;
      let yScale = m.scale;

      let lArmPitch = 0.25;
      let rArmPitch = 0.25;
      let lArmRoll = 0.2;
      let rArmRoll = -0.2;

      const idleBob = Math.sin(elapsed * 2.2 + m.phase) * 0.025;
      py += idleBob;

      if (isBracing && m.role !== 'lookout') {
        // Everyone ducks behind gunwale railings when Brace is active!
        py -= 0.42;
        yScale *= 0.66;
        bodyPitch = 0.48;
        lArmPitch = -1.25;
        rArmPitch = -1.25;
        lArmRoll = -0.45;
        rArmRoll = 0.45;
      } else if (m.role === 'helm') {
        // Helmsman leans and rotates arms with player's steering wheel input
        yaw = state.steer * 0.32;
        bodyRoll = -state.steer * 0.12;
        lArmPitch = -1.05 - state.steer * 0.45;
        rArmPitch = -1.05 + state.steer * 0.45;
        lArmRoll = 0.12;
        rArmRoll = -0.12;
      } else if (m.role === 'captain') {
        // Captain scans left/right, raises sword/arm during broadside fire
        yaw = m.baseYaw + Math.sin(elapsed * 0.9) * 0.35;
        if (isFiring) {
          rArmPitch = -2.1;
          rArmRoll = -0.3;
          bodyPitch = -0.08;
        } else if (state.onFire) {
          pz += Math.sin(elapsed * 5.2) * 0.45;
          rArmPitch = -1.5;
        }
      } else if (m.role === 'port_gun' || m.role === 'stbd_gun') {
        const isPort = m.role === 'port_gun';
        const gunFired =
          isFiring &&
          (state.fireSide === 'both' ||
            (isPort && state.fireSide === 'port') ||
            (!isPort && state.fireSide === 'starboard'));

        if (gunFired) {
          // Recoil step back & hands up covering ears!
          px += isPort ? 0.42 : -0.42;
          py -= 0.12;
          bodyPitch = -0.28;
          lArmPitch = -2.1;
          rArmPitch = -2.1;
          lArmRoll = -0.45;
          rArmRoll = 0.45;
        } else if (isReloading) {
          // Cannon ramming reload motion
          const ram = Math.sin(elapsed * 11.5 + m.phase) * 0.32;
          px += (isPort ? -0.18 : 0.18) + (isPort ? -ram : ram) * 0.4;
          bodyPitch = 0.36;
          lArmPitch = -1.2 + ram;
          rArmPitch = -1.2 + ram;
        } else if (state.onFire) {
          // Panic bucket-brigade sway when deck is burning
          const hustle = Math.sin(elapsed * 6.5 + m.phase);
          pz += hustle * 0.65;
          py += Math.abs(hustle) * 0.08;
          lArmPitch = -0.9 + hustle * 0.5;
          rArmPitch = -0.9 - hustle * 0.5;
        } else {
          lArmPitch = -0.55 + Math.sin(elapsed * 1.8 + m.phase) * 0.08;
          rArmPitch = -0.55 + Math.cos(elapsed * 1.8 + m.phase) * 0.08;
        }
      } else if (m.role === 'rigger') {
        if (isRushingSails) {
          // Bustle & heave halyard ropes vigorously when sail level changes
          const tug = Math.sin(elapsed * 9.5 + m.phase);
          pz += Math.cos(elapsed * 4.8 + m.phase) * 0.85;
          py += Math.abs(tug) * 0.09;
          bodyPitch = 0.22 * tug;
          lArmPitch = -1.75 + tug * 0.65;
          rArmPitch = -1.75 - tug * 0.65;
        } else if (state.onFire) {
          // Carrying water buckets rapidly across burning deck
          const run = Math.sin(elapsed * 7.2 + m.phase);
          px += Math.cos(elapsed * 5.0 + m.phase) * 0.55;
          pz += run * 1.15;
          py += Math.abs(run) * 0.1;
          lArmPitch = -0.8;
          rArmPitch = -0.8;
        } else {
          // Gentle deck walk proportional to ship speed
          const walk = Math.sin(elapsed * (1.2 + state.speedRatio * 1.4) + m.phase);
          pz += walk * 0.42;
          yaw = m.baseYaw + (walk > 0 ? 0 : Math.PI * 0.25);
        }
      } else if (m.role === 'lookout') {
        // Scanning horizon with spyglass high up in crow's nest
        yaw = Math.sin(elapsed * 0.85) * 1.1;
        lArmPitch = -1.45;
        rArmPitch = -1.65;
      }

      _euler.set(bodyPitch, yaw, bodyRoll);
      _quat.setFromEuler(_euler);
      _pos.set(px, py, pz);
      _scale.set(m.scale, yScale, m.scale);
      _mat.compose(_pos, _quat, _scale);

      this.bodyMesh.setMatrixAt(i, _mat);
      this.headMesh.setMatrixAt(i, _mat);
      this.hatMesh.setMatrixAt(i, _mat);

      // Left & right arm transforms relative to torso shoulders
      const lShoulderX = px + (-0.23 * Math.cos(yaw)) * m.scale;
      const lShoulderZ = pz + (0.23 * Math.sin(yaw)) * m.scale;
      const shoulderY = py + 0.84 * yScale;

      _euler.set(lArmPitch, yaw, lArmRoll);
      _quat.setFromEuler(_euler);
      _armMat.compose(_pos.set(lShoulderX, shoulderY, lShoulderZ), _quat, _scale.set(m.scale, m.scale, m.scale));
      this.leftArmMesh.setMatrixAt(i, _armMat);

      const rShoulderX = px + (0.23 * Math.cos(yaw)) * m.scale;
      const rShoulderZ = pz + (-0.23 * Math.sin(yaw)) * m.scale;
      _euler.set(rArmPitch, yaw, rArmRoll);
      _quat.setFromEuler(_euler);
      _armMat.compose(_pos.set(rShoulderX, shoulderY, rShoulderZ), _quat, _scale.set(m.scale, m.scale, m.scale));
      this.rightArmMesh.setMatrixAt(i, _armMat);
    }

    this.bodyMesh.instanceMatrix.needsUpdate = true;
    this.headMesh.instanceMatrix.needsUpdate = true;
    this.hatMesh.instanceMatrix.needsUpdate = true;
    this.leftArmMesh.instanceMatrix.needsUpdate = true;
    this.rightArmMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.bodyGeo.dispose();
    this.headGeo.dispose();
    this.hatGeo.dispose();
    this.armGeo.dispose();
    this.bodyMat.dispose();
    this.headMat.dispose();
    this.hatMat.dispose();
    this.armMat.dispose();
  }
}
