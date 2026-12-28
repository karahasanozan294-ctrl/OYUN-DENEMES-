import * as THREE from 'three';

export interface ShipwreckSite {
  id: string;
  name: string;
  group: THREE.Group;
  beamMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  x: number;
  z: number;
  salvaged: boolean;
  progress: number; // 0..1 over 3.0s
  rewardGold: number;
  hasBlueprint: boolean;
  phase: number;
}

export interface WreckHudBlip {
  id: string;
  name: string;
  x: number;
  z: number;
  salvaged: boolean;
}

export interface SalvageHudState {
  id: string;
  name: string;
  progress: number; // 0..1
  needsSlowDown: boolean;
}

export const WRECK_SALVAGE_RADIUS = 38;
export const WRECK_SALVAGE_SECONDS = 3.0;

const INITIAL_WRECKS = [
  { id: 'wreck_1', name: 'Santa Cruz Enkazı', x: -120, z: -230, rewardGold: 850, hasBlueprint: true },
  { id: 'wreck_2', name: 'Altın Kalyon Batığı', x: 185, z: -290, rewardGold: 1100, hasBlueprint: false },
  { id: 'wreck_3', name: 'Mercan Kayası Enkazı', x: -330, z: 45, rewardGold: 950, hasBlueprint: true },
  { id: 'wreck_4', name: 'Korsan Sığınağı Batığı', x: 310, z: -60, rewardGold: 900, hasBlueprint: false },
  { id: 'wreck_5', name: 'Kayıp Hazine Gemisi', x: 110, z: 325, rewardGold: 1200, hasBlueprint: true },
  { id: 'wreck_6', name: 'Kızıl Mercan Batığı', x: -245, z: 310, rewardGold: 800, hasBlueprint: false },
];

/**
 * Floating wooden shipwrecks & sunken treasure zones with vertical golden light beams.
 * Slowing down (Demir / Yarım yelken) inside the ring for 3 seconds salvages gold,
 * instant hull repair timber, or a rare ship blueprint unlock!
 */
export class ShipwreckSalvageSystem {
  public readonly group = new THREE.Group();
  public sites: ShipwreckSite[] = [];

  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];

  constructor(scene: THREE.Scene) {
    this.group.name = 'ShipwreckSalvageSites';

    const woodMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x4c3220, roughness: 0.9, metalness: 0.05 })
    );
    const crateMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xb68134,
        roughness: 0.65,
        metalness: 0.25,
        emissive: 0x5c3605,
        emissiveIntensity: 0.35,
      })
    );
    const beamMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const ringMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );

    const hullGeo = this.trackGeo(new THREE.BoxGeometry(5.8, 2.2, 13.5));
    const plankGeo = this.trackGeo(new THREE.BoxGeometry(1.4, 0.35, 5.2));
    const mastGeo = this.trackGeo(new THREE.CylinderGeometry(0.28, 0.42, 7.5, 6));
    const crateGeo = this.trackGeo(new THREE.BoxGeometry(1.6, 1.4, 1.6));
    const beamGeo = this.trackGeo(new THREE.CylinderGeometry(1.8, 5.8, 68, 12, 1, true));
    beamGeo.translate(0, 34, 0);
    const ringGeo = this.trackGeo(new THREE.RingGeometry(11.5, 13.8, 28));
    ringGeo.rotateX(-Math.PI * 0.5);

    INITIAL_WRECKS.forEach((def, idx) => {
      const grp = new THREE.Group();
      grp.position.set(def.x, 0, def.z);

      // Half-submerged listing wooden wreck hull
      const hull = new THREE.Mesh(hullGeo, woodMat);
      hull.position.set(0, -0.35, 0);
      hull.rotation.set(0.26, idx * 1.1, 0.34);
      grp.add(hull);

      // Snapped protruding mast
      const mast = new THREE.Mesh(mastGeo, woodMat);
      mast.position.set(0.6, 2.4, -1.2);
      mast.rotation.set(-0.22, 0, -0.32);
      grp.add(mast);

      // Scattered planks & gleaming treasure crates
      for (let p = 0; p < 3; p++) {
        const ang = (p / 3) * Math.PI * 2 + idx;
        const plank = new THREE.Mesh(plankGeo, woodMat);
        plank.position.set(Math.cos(ang) * 6.5, 0.12, Math.sin(ang) * 6.5);
        plank.rotation.y = ang + 0.5;
        grp.add(plank);
      }
      for (let c = 0; c < 2; c++) {
        const crate = new THREE.Mesh(crateGeo, crateMat);
        crate.position.set((c === 0 ? -1 : 1) * 4.5, 0.35, (c === 0 ? 3.5 : -3.8));
        crate.rotation.y = c * 0.7;
        grp.add(crate);
      }

      // Tall golden vertical light beam visible across the horizon
      const beamMesh = new THREE.Mesh(beamGeo, beamMat);
      grp.add(beamMesh);

      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.y = 0.4;
      grp.add(ringMesh);

      this.group.add(grp);
      this.sites.push({
        id: def.id,
        name: def.name,
        group: grp,
        beamMesh,
        ringMesh,
        x: def.x,
        z: def.z,
        salvaged: false,
        progress: 0,
        rewardGold: def.rewardGold,
        hasBlueprint: def.hasBlueprint,
        phase: idx * 1.37,
      });
    });

    scene.add(this.group);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }

  public update(
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    sailLevel: number,
    playerSinking: boolean
  ): {
    salvageHud: SalvageHudState | null;
    completedSite: ShipwreckSite | null;
  } {
    let salvageHud: SalvageHudState | null = null;
    let completedSite: ShipwreckSite | null = null;

    for (const s of this.sites) {
      if (s.salvaged) continue;

      // Gentle bobbing and pulsing golden beacon
      s.group.position.y = Math.sin(elapsed * 1.6 + s.phase) * 0.25;
      const pulse = 0.92 + Math.sin(elapsed * 3.8 + s.phase) * 0.1;
      s.ringMesh.scale.setScalar(pulse);
      s.beamMesh.rotation.y += dt * 0.35;

      const dist = Math.hypot(playerX - s.x, playerZ - s.z);
      if (dist <= WRECK_SALVAGE_RADIUS && !playerSinking) {
        if (sailLevel <= 1) {
          s.progress = Math.min(1, s.progress + dt / WRECK_SALVAGE_SECONDS);
          salvageHud = {
            id: s.id,
            name: s.name,
            progress: s.progress,
            needsSlowDown: false,
          };
          if (s.progress >= 1) {
            s.salvaged = true;
            s.beamMesh.visible = false;
            s.ringMesh.visible = false;
            s.group.position.y = -1.6;
            completedSite = s;
          }
        } else {
          s.progress = Math.max(0, s.progress - dt * 0.25);
          salvageHud = {
            id: s.id,
            name: s.name,
            progress: s.progress,
            needsSlowDown: true,
          };
        }
      } else if (s.progress > 0) {
        s.progress = Math.max(0, s.progress - dt * 0.35);
      }
    }

    return { salvageHud, completedSite };
  }

  public getHudBlips(): WreckHudBlip[] {
    return this.sites
      .filter((s) => !s.salvaged)
      .map((s) => ({
        id: s.id,
        name: s.name,
        x: s.x,
        z: s.z,
        salvaged: s.salvaged,
      }));
  }

  public dispose(): void {
    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
    this.group.clear();
  }
}
