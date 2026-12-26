import * as THREE from 'three';

export interface WaterspoutHazard {
  id: number;
  group: THREE.Group;
  rings: THREE.Mesh[];
  foamDisk: THREE.Mesh;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  life: number;
  maxLife: number;
  phase: number;
}

export interface FogBankHazard {
  id: number;
  group: THREE.Group;
  puffs: THREE.Mesh[];
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  life: number;
  maxLife: number;
  phase: number;
}

export interface HazardHudBlip {
  id: number;
  kind: 'waterspout' | 'fog';
  x: number;
  z: number;
  radius: number;
}

const _fogTintColor = new THREE.Color(0.68, 0.8, 0.86);

/**
 * Dynamic Ocean Hazards:
 * - Roaming 3D Waterspouts with spinning funnel rings & surface foam whirlpool
 * - Drifting translucent Ghostly Fog Banks providing player stealth (-50% enemy accuracy)
 * Optimized with shared procedural geometries & materials for smooth mobile 60 FPS.
 */
export class SeaHazardsSystem {
  public readonly group = new THREE.Group();
  public waterspouts: WaterspoutHazard[] = [];
  public fogBanks: FogBankHazard[] = [];

  private nextId = 1;
  private isLowSpec: boolean;

  private spoutCoreGeo: THREE.CylinderGeometry;
  private spoutRingGeo: THREE.TorusGeometry;
  private foamDiskGeo: THREE.RingGeometry;
  private fogPuffGeo: THREE.SphereGeometry;

  private spoutMat: THREE.MeshBasicMaterial;
  private spoutRingMat: THREE.MeshBasicMaterial;
  private foamTex: THREE.CanvasTexture;
  private foamMat: THREE.MeshBasicMaterial;
  private fogMat: THREE.MeshBasicMaterial;

  private spoutTimer = 18;
  private fogTimer = 8;

  constructor(isLowSpec: boolean) {
    this.isLowSpec = isLowSpec;

    this.spoutCoreGeo = new THREE.CylinderGeometry(8.2, 1.8, 38, isLowSpec ? 10 : 14, 1, true);
    this.spoutCoreGeo.translate(0, 19, 0);

    this.spoutRingGeo = new THREE.TorusGeometry(4.2, 0.55, 6, isLowSpec ? 14 : 20);
    this.spoutRingGeo.rotateX(Math.PI / 2);

    this.foamDiskGeo = new THREE.RingGeometry(1.5, 16, isLowSpec ? 16 : 24);
    this.foamDiskGeo.rotateX(-Math.PI / 2);

    this.fogPuffGeo = new THREE.SphereGeometry(1, isLowSpec ? 8 : 10, isLowSpec ? 6 : 8);

    this.foamTex = this.createVortexTexture();

    this.spoutMat = new THREE.MeshBasicMaterial({
      color: 0xdce8ef,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    this.spoutRingMat = new THREE.MeshBasicMaterial({
      color: 0xf1f5f9,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });

    this.foamMat = new THREE.MeshBasicMaterial({
      map: this.foamTex,
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    this.fogMat = new THREE.MeshBasicMaterial({
      color: 0xb6cdd8,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
  }

  private createVortexTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const cx = size / 2;
    const cy = size / 2;
    ctx.clearRect(0, 0, size, size);

    // Spiraling white-cyan foam arms
    for (let arm = 0; arm < 5; arm++) {
      ctx.beginPath();
      const startAng = (arm / 5) * Math.PI * 2;
      for (let t = 0; t <= 1; t += 0.04) {
        const r = 10 + t * 50;
        const a = startAng + t * 3.4;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (t === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(240, 249, 255, 0.75)';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  public clear(): void {
    for (const w of this.waterspouts) {
      this.group.remove(w.group);
    }
    this.waterspouts.length = 0;
    for (const f of this.fogBanks) {
      this.group.remove(f.group);
    }
    this.fogBanks.length = 0;
  }

  public seedInitial(playerX: number, playerZ: number): void {
    this.clear();
    // Always place one scenic eerie fog bank and one waterspout within visible horizon so features are immediately discoverable
    this.spawnFogBank(playerX + 115, playerZ - 95);
    this.spawnWaterspout(playerX - 135, playerZ - 110);
  }

  public spawnWaterspout(x: number, z: number): WaterspoutHazard {
    const g = new THREE.Group();
    const core = new THREE.Mesh(this.spoutCoreGeo, this.spoutMat);
    g.add(core);

    const foamDisk = new THREE.Mesh(this.foamDiskGeo, this.foamMat);
    foamDisk.position.y = 0.45;
    g.add(foamDisk);

    const rings: THREE.Mesh[] = [];
    const ringCount = this.isLowSpec ? 4 : 6;
    for (let i = 0; i < ringCount; i++) {
      const r = new THREE.Mesh(this.spoutRingGeo, this.spoutRingMat);
      const frac = i / Math.max(1, ringCount - 1);
      r.position.y = 1.5 + frac * 30;
      const s = 0.55 + frac * 1.45;
      r.scale.set(s, 1, s);
      g.add(r);
      rings.push(r);
    }

    const ang = Math.random() * Math.PI * 2;
    const speed = 4.2 + Math.random() * 2.8;
    const haz: WaterspoutHazard = {
      id: this.nextId++,
      group: g,
      rings,
      foamDisk,
      x,
      z,
      vx: Math.cos(ang) * speed,
      vz: Math.sin(ang) * speed,
      radius: 26,
      life: 0,
      maxLife: 75 + Math.random() * 35,
      phase: Math.random() * Math.PI * 2,
    };
    g.position.set(x, 0, z);
    this.group.add(g);
    this.waterspouts.push(haz);
    return haz;
  }

  public spawnFogBank(x: number, z: number): FogBankHazard {
    const g = new THREE.Group();
    const puffs: THREE.Mesh[] = [];
    const puffCount = this.isLowSpec ? 4 : 6;
    const baseRadius = 46 + Math.random() * 14;

    for (let i = 0; i < puffCount; i++) {
      const mesh = new THREE.Mesh(this.fogPuffGeo, this.fogMat);
      const a = (i / puffCount) * Math.PI * 2 + Math.random() * 0.4;
      const dist = i === 0 ? 0 : baseRadius * (0.34 + Math.random() * 0.25);
      const sx = baseRadius * (0.48 + Math.random() * 0.22);
      const sy = 10 + Math.random() * 6;
      mesh.position.set(Math.cos(a) * dist, sy * 0.42, Math.sin(a) * dist);
      mesh.scale.set(sx, sy, sx * (0.85 + Math.random() * 0.3));
      g.add(mesh);
      puffs.push(mesh);
    }

    const ang = Math.random() * Math.PI * 2;
    const speed = 1.1 + Math.random() * 0.9;
    const haz: FogBankHazard = {
      id: this.nextId++,
      group: g,
      puffs,
      x,
      z,
      vx: Math.cos(ang) * speed,
      vz: Math.sin(ang) * speed,
      radius: baseRadius,
      life: 0,
      maxLife: 95 + Math.random() * 40,
      phase: Math.random() * Math.PI * 2,
    };
    g.position.set(x, 0, z);
    this.group.add(g);
    this.fogBanks.push(haz);
    return haz;
  }

  public update(
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    stormFactor: number,
    nightFactor: number,
    baseFogColor: THREE.Color
  ): void {
    // Dynamically tint fog banks & waterspouts to match sky/lightning/night atmosphere
    this.fogMat.color.copy(baseFogColor).lerp(_fogTintColor, 0.35);
    this.fogMat.opacity = THREE.MathUtils.lerp(0.24, 0.16, nightFactor);
    this.spoutMat.opacity = THREE.MathUtils.lerp(0.32, 0.50, Math.max(stormFactor, 0.25));
    this.foamMat.opacity = THREE.MathUtils.lerp(0.55, 0.82, Math.max(stormFactor, 0.25));

    // Dynamic spawning capped for mobile 60 FPS
    const maxSpouts = this.isLowSpec ? 1 : stormFactor > 0.35 ? 2 : 1;
    const maxFogs = this.isLowSpec ? 1 : 2;

    this.spoutTimer -= dt;
    if (this.spoutTimer <= 0) {
      this.spoutTimer = stormFactor > 0.35 ? 16 : 28;
      if (this.waterspouts.length < maxSpouts) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 135 + Math.random() * 120;
        this.spawnWaterspout(playerX + Math.cos(ang) * dist, playerZ + Math.sin(ang) * dist);
      }
    }

    this.fogTimer -= dt;
    if (this.fogTimer <= 0) {
      this.fogTimer = 24;
      if (this.fogBanks.length < maxFogs) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 120 + Math.random() * 130;
        this.spawnFogBank(playerX + Math.cos(ang) * dist, playerZ + Math.sin(ang) * dist);
      }
    }

    for (let i = this.waterspouts.length - 1; i >= 0; i--) {
      const w = this.waterspouts[i];
      w.life += dt;
      w.x += (w.vx + Math.sin(elapsed * 0.4 + w.phase) * 2.2) * dt;
      w.z += (w.vz + Math.cos(elapsed * 0.36 + w.phase) * 2.2) * dt;

      const dist = Math.hypot(w.x - playerX, w.z - playerZ);
      if (w.life >= w.maxLife || dist > 460) {
        this.group.remove(w.group);
        this.waterspouts.splice(i, 1);
        continue;
      }

      const fade =
        w.life < 4
          ? w.life / 4
          : w.life > w.maxLife - 5
          ? Math.max(0, (w.maxLife - w.life) / 5)
          : 1;
      w.group.position.set(w.x, 0, w.z);
      w.group.scale.set(fade, fade, fade);
      w.group.rotation.y += dt * 3.1;
      w.foamDisk.rotation.z -= dt * 4.2;

      for (let r = 0; r < w.rings.length; r++) {
        const ring = w.rings[r];
        ring.rotation.z += dt * (2.6 + r * 0.45);
        ring.position.x = Math.sin(elapsed * 2.8 + r * 1.1 + w.phase) * (0.6 + r * 0.25);
        ring.position.z = Math.cos(elapsed * 2.5 + r * 1.2 + w.phase) * (0.6 + r * 0.25);
      }
    }

    for (let i = this.fogBanks.length - 1; i >= 0; i--) {
      const f = this.fogBanks[i];
      f.life += dt;
      f.x += f.vx * dt;
      f.z += f.vz * dt;

      const dist = Math.hypot(f.x - playerX, f.z - playerZ);
      if (f.life >= f.maxLife || dist > 520) {
        this.group.remove(f.group);
        this.fogBanks.splice(i, 1);
        continue;
      }

      const fade =
        f.life < 5
          ? f.life / 5
          : f.life > f.maxLife - 6
          ? Math.max(0, (f.maxLife - f.life) / 6)
          : 1;
      f.group.position.set(f.x, 0, f.z);
      f.group.scale.set(fade, fade, fade);
      f.group.rotation.y += dt * 0.045;
    }
  }

  public isPointInFog(x: number, z: number): boolean {
    for (let i = 0; i < this.fogBanks.length; i++) {
      const f = this.fogBanks[i];
      const dx = x - f.x;
      const dz = z - f.z;
      const r = f.radius * 0.92;
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  }

  /**
   * Computes swirling waterspout push force and whether the ship takes vortex hull damage.
   */
  public evaluateWaterspoutEffect(
    x: number,
    z: number
  ): { pullX: number; pullZ: number; steerJitter: number; damagePerSec: number; active: boolean } {
    for (let i = 0; i < this.waterspouts.length; i++) {
      const w = this.waterspouts[i];
      const dx = x - w.x;
      const dz = z - w.z;
      const dist = Math.hypot(dx, dz);
      const outerR = w.radius * 1.45;
      if (dist < outerR && dist > 0.1) {
        const strength = 1 - dist / outerR;
        const nx = dx / dist;
        const nz = dz / dist;
        // Tangential spin + mild radial tug
        const tangX = -nz;
        const tangZ = nx;
        const inner = dist < w.radius * 0.95;
        return {
          pullX: (tangX * 14 - nx * 4.5) * strength,
          pullZ: (tangZ * 14 - nz * 4.5) * strength,
          steerJitter: Math.sin(w.life * 6 + w.phase) * 0.85 * strength,
          damagePerSec: inner ? 28 * strength : 0,
          active: true,
        };
      }
    }
    return { pullX: 0, pullZ: 0, steerJitter: 0, damagePerSec: 0, active: false };
  }

  public getHudBlips(): HazardHudBlip[] {
    const out: HazardHudBlip[] = [];
    for (let i = 0; i < this.waterspouts.length; i++) {
      const w = this.waterspouts[i];
      out.push({ id: w.id, kind: 'waterspout', x: w.x, z: w.z, radius: w.radius });
    }
    for (let i = 0; i < this.fogBanks.length; i++) {
      const f = this.fogBanks[i];
      out.push({ id: f.id, kind: 'fog', x: f.x, z: f.z, radius: f.radius });
    }
    return out;
  }

  public dispose(): void {
    this.clear();
    this.spoutCoreGeo.dispose();
    this.spoutRingGeo.dispose();
    this.foamDiskGeo.dispose();
    this.fogPuffGeo.dispose();
    this.spoutMat.dispose();
    this.spoutRingMat.dispose();
    this.foamTex.dispose();
    this.foamMat.dispose();
    this.fogMat.dispose();
  }
}
