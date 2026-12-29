import * as THREE from 'three';

export interface FortDef {
  id: string;
  name: string;
  x: number;
  z: number;
  towerCount: number;
  towerMaxHp: number;
  rewardGold: number;
}

export interface FortTowerRuntime {
  mesh: THREE.Group;
  wallMesh: THREE.Mesh;
  topMesh: THREE.Mesh;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  worldX: number;
  worldY: number;
  worldZ: number;
  fireTimer: number;
  smokeTimer: number;
}

export interface FortRuntime {
  def: FortDef;
  group: THREE.Group;
  towers: FortTowerRuntime[];
  flagMesh: THREE.Mesh;
  flagMat: THREE.MeshStandardMaterial;
  flagBaseY: number;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  captured: boolean;
  supportFireTimer: number;
  friendlyRepairPulse: number;
}

export interface FortHudBlip {
  id: string;
  name: string;
  x: number;
  z: number;
  captured: boolean;
  towersAlive: number;
  towersTotal: number;
}

export interface FortSiegeHud {
  id: string;
  name: string;
  captured: boolean;
  towersAlive: number;
  towersTotal: number;
  hp: number;
  maxHp: number;
  dist: number;
}

export interface FortProjectileRequest {
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetZ: number;
  friendly: boolean;
  kind: 'mortar' | 'broadside';
  damage: number;
}

export const FORT_CULL_DIST_SQ = 3500 * 3500;

export const FORT_DEFS: FortDef[] = [
  {
    id: 'fort_san_felipe',
    name: 'San Felipe Kalesi',
    x: -4200,
    z: -4800,
    towerCount: 3,
    towerMaxHp: 290,
    rewardGold: 1500,
  },
  {
    id: 'fort_castillo_negro',
    name: 'Castillo Negro Hisarı',
    x: -6400,
    z: -2200,
    towerCount: 4,
    towerMaxHp: 330,
    rewardGold: 1750,
  },
  {
    id: 'fort_crimson_bastion',
    name: 'Kızıl Bastion',
    x: 4400,
    z: -4600,
    towerCount: 4,
    towerMaxHp: 310,
    rewardGold: 1500,
  },
  {
    id: 'fort_coral_watch',
    name: 'Mercan Gözcü Kalesi',
    x: 6400,
    z: -2100,
    towerCount: 3,
    towerMaxHp: 300,
    rewardGold: 1600,
  },
  {
    id: 'fort_el_morro',
    name: 'El Morro Hisarı',
    x: -4500,
    z: 4600,
    towerCount: 3,
    towerMaxHp: 320,
    rewardGold: 1500,
  },
  {
    id: 'fort_yucatan_citadel',
    name: 'Yucatán Kalesi',
    x: -2400,
    z: 6200,
    towerCount: 4,
    towerMaxHp: 340,
    rewardGold: 1850,
  },
  {
    id: 'fort_santa_barbara',
    name: 'Santa Barbara Tabyası',
    x: 4500,
    z: 4600,
    towerCount: 4,
    towerMaxHp: 330,
    rewardGold: 1700,
  },
  {
    id: 'fort_king_bastion',
    name: 'Kraliyet Deniz Hisarı',
    x: 6500,
    z: 2200,
    towerCount: 4,
    towerMaxHp: 350,
    rewardGold: 1950,
  },
];

export const FORT_ENGAGE_RADIUS = 195;
export const FORT_SAFE_REPAIR_RADIUS = 95;
export const FORT_COLLISION_RADIUS = 24;

/**
 * Capturable coastal stone Enemy Forts with 3-4 destructible defense towers:
 * - Red mortar barrages fire at player when approaching an enemy fort
 * - Destroying all towers captures the fort: raises Black/Gold pirate flag,
 *   awards +1500 gold, repairs player ship nearby, and fires at enemy ships!
 */
export class FortCaptureSystem {
  public readonly group = new THREE.Group();
  public forts: FortRuntime[] = [];

  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];

  private enemyFlagTex: THREE.CanvasTexture;
  private pirateFlagTex: THREE.CanvasTexture;
  private destroyedTowerMat: THREE.MeshStandardMaterial;
  private intactStoneMat: THREE.MeshStandardMaterial;

  constructor(scene: THREE.Scene, capturedIds: string[] = []) {
    this.group.name = 'CapturableCoastalForts';

    this.enemyFlagTex = this.createFlagTexture('enemy');
    this.pirateFlagTex = this.createFlagTexture('pirate');
    this.textures.push(this.enemyFlagTex, this.pirateFlagTex);

    this.intactStoneMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xa69882, roughness: 0.9, metalness: 0.05 })
    );
    this.destroyedTowerMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x2b2622, roughness: 0.95, metalness: 0.04 })
    );

    const capturedSet = new Set(capturedIds);
    for (const def of FORT_DEFS) {
      this.forts.push(this.buildFort(def, capturedSet.has(def.id)));
    }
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

  private createFlagTexture(kind: 'enemy' | 'pirate'): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 80;
    const ctx = c.getContext('2d');
    if (ctx) {
      if (kind === 'enemy') {
        ctx.fillStyle = '#991b1b';
        ctx.fillRect(0, 0, 128, 80);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(0, 28, 128, 24);
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath();
        ctx.arc(64, 40, 12, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#111318';
        ctx.fillRect(0, 0, 128, 80);
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 4;
        ctx.strokeRect(4, 4, 120, 72);
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(64, 34, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(55, 44, 18, 12);
        ctx.fillStyle = '#111318';
        ctx.beginPath();
        ctx.arc(58, 33, 3.2, 0, Math.PI * 2);
        ctx.arc(70, 33, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private buildFort(def: FortDef, captured: boolean): FortRuntime {
    const grp = new THREE.Group();
    grp.position.set(def.x, 0, def.z);

    // Rock foundation islet beneath fortress
    const rockGeo = this.trackGeo(new THREE.CylinderGeometry(23, 31, 9.5, 9));
    const rockMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x5d5649, roughness: 0.94, metalness: 0.04 })
    );
    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.position.y = 0.8;
    grp.add(rock);

    // Main octagonal stone fortress base & ramparts
    const wallGeo = this.trackGeo(new THREE.CylinderGeometry(18.5, 20.5, 11.5, 8));
    const wall = new THREE.Mesh(wallGeo, this.intactStoneMat);
    wall.position.y = 7.2;
    grp.add(wall);

    // Inner keep / citadel roof
    const keepGeo = this.trackGeo(new THREE.BoxGeometry(11, 7.5, 11));
    const keep = new THREE.Mesh(keepGeo, this.intactStoneMat);
    keep.position.y = 16.0;
    grp.add(keep);

    const roofGeo = this.trackGeo(new THREE.ConeGeometry(8.8, 4.4, 4));
    const roofMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x9f3b28, roughness: 0.8, metalness: 0.05 })
    );
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = 21.8;
    roof.rotation.y = Math.PI * 0.25;
    grp.add(roof);

    // Destructible Defense Towers (3 or 4 around perimeter)
    const towerGeo = this.trackGeo(new THREE.CylinderGeometry(3.8, 4.6, 15.5, 8));
    const topGeo = this.trackGeo(new THREE.CylinderGeometry(4.4, 4.1, 2.2, 8));
    const cannonGeo = this.trackGeo(new THREE.CylinderGeometry(0.45, 0.6, 4.2, 6));
    const cannonMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x202226, roughness: 0.45, metalness: 0.85 })
    );

    const towers: FortTowerRuntime[] = [];
    const ringR = 16.5;
    for (let i = 0; i < def.towerCount; i++) {
      const ang = (i / def.towerCount) * Math.PI * 2 + Math.PI * 0.25;
      const lx = Math.cos(ang) * ringR;
      const lz = Math.sin(ang) * ringR;
      const tGrp = new THREE.Group();
      tGrp.position.set(lx, 0, lz);

      const tWall = new THREE.Mesh(towerGeo, captured ? this.intactStoneMat : this.intactStoneMat.clone());
      tWall.position.y = 10.2;
      if (!captured) this.mats.push(tWall.material as THREE.Material);

      const tTop = new THREE.Mesh(topGeo, captured ? this.intactStoneMat : this.intactStoneMat.clone());
      tTop.position.y = 18.2;
      if (!captured) this.mats.push(tTop.material as THREE.Material);

      const gun = new THREE.Mesh(cannonGeo, cannonMat);
      gun.rotation.z = Math.PI * 0.5;
      gun.rotation.y = -ang;
      gun.position.set(Math.cos(ang) * 3.6, 18.4, Math.sin(ang) * 3.6);

      tGrp.add(tWall, tTop, gun);
      if (captured) {
        tWall.scale.y = 1;
      }
      grp.add(tGrp);

      towers.push({
        mesh: tGrp,
        wallMesh: tWall,
        topMesh: tTop,
        hp: captured ? 0 : def.towerMaxHp,
        maxHp: def.towerMaxHp,
        destroyed: captured,
        worldX: def.x + lx,
        worldY: 18.5,
        worldZ: def.z + lz,
        fireTimer: 2.2 + i * 0.85,
        smokeTimer: 0,
      });
    }

    // Tall central flagpole & animated banner
    const poleGeo = this.trackGeo(new THREE.CylinderGeometry(0.28, 0.36, 15, 6));
    const poleMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.75, metalness: 0.1 })
    );
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 29.5;
    grp.add(pole);

    const flagGeo = this.trackGeo(new THREE.PlaneGeometry(11.5, 6.8, 6, 2));
    flagGeo.translate(5.75, 0, 0);
    const flagMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: captured ? this.pirateFlagTex : this.enemyFlagTex,
        side: THREE.DoubleSide,
        roughness: 0.75,
        emissive: captured ? 0x2a1f05 : 0x3b0909,
        emissiveIntensity: 0.35,
      })
    );
    const flagMesh = new THREE.Mesh(flagGeo, flagMat);
    flagMesh.position.set(0.2, 33.8, 0);
    grp.add(flagMesh);

    // Water-level ownership ring (Crimson = Enemy Fort, Emerald/Gold = Friendly Fort)
    const ringGeo = this.trackGeo(new THREE.RingGeometry(36, 40.5, 36));
    ringGeo.rotateX(-Math.PI * 0.5);
    const ringMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: captured ? 0x10b981 : 0xe11d48,
        transparent: true,
        opacity: captured ? 0.36 : 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.y = 0.55;
    grp.add(ringMesh);

    this.group.add(grp);
    return {
      def,
      group: grp,
      towers,
      flagMesh,
      flagMat,
      flagBaseY: 33.8,
      ringMesh,
      ringMat,
      captured,
      supportFireTimer: 2.0,
      friendlyRepairPulse: 0,
    };
  }

  public setCapturedIds(ids: string[]): void {
    const s = new Set(ids);
    for (const f of this.forts) {
      if (s.has(f.def.id) && !f.captured) {
        this.markCaptured(f);
      }
    }
  }

  private markCaptured(f: FortRuntime): void {
    f.captured = true;
    f.flagMat.map = this.pirateFlagTex;
    f.flagMat.emissive.setHex(0x2a1f05);
    f.flagMat.needsUpdate = true;
    f.ringMat.color.setHex(0x10b981);
    f.ringMat.opacity = 0.36;
  }

  /**
   * Check projectile hit against enemy fort defense towers.
   * Returns { hit, capturedNow, fort, hitX, hitY, hitZ }
   */
  public tryDamageAt(
    px: number,
    py: number,
    pz: number,
    dmg: number
  ): {
    hit: boolean;
    towerDestroyed: boolean;
    capturedNow: boolean;
    fort?: FortRuntime;
    towerX?: number;
    towerY?: number;
    towerZ?: number;
  } {
    for (const f of this.forts) {
      if (f.captured) continue;
      if (py < -2 || py > 29) continue;
      const dFort = Math.hypot(px - f.def.x, pz - f.def.z);
      if (dFort > 40) continue;

      for (const t of f.towers) {
        if (t.destroyed) continue;
        const dt = Math.hypot(px - t.worldX, pz - t.worldZ);
        if (dt <= 8.8) {
          t.hp = Math.max(0, t.hp - dmg);
          let towerDestroyed = false;
          let capturedNow = false;
          if (t.hp <= 0) {
            t.destroyed = true;
            towerDestroyed = true;
            t.wallMesh.material = this.destroyedTowerMat;
            t.topMesh.material = this.destroyedTowerMat;
            t.wallMesh.scale.y = 0.62;
            t.topMesh.position.y = 12.6;
            const remaining = f.towers.filter((tw) => !tw.destroyed).length;
            if (remaining === 0) {
              this.markCaptured(f);
              capturedNow = true;
            }
          }
          return {
            hit: true,
            towerDestroyed,
            capturedNow,
            fort: f,
            towerX: t.worldX,
            towerY: t.worldY,
            towerZ: t.worldZ,
          };
        }
      }

      // Splash near central fort walls hits nearest surviving tower
      if (dFort <= 26) {
        const alive = f.towers.find((tw) => !tw.destroyed);
        if (alive) {
          alive.hp = Math.max(0, alive.hp - Math.round(dmg * 0.65));
          let towerDestroyed = false;
          let capturedNow = false;
          if (alive.hp <= 0) {
            alive.destroyed = true;
            towerDestroyed = true;
            alive.wallMesh.material = this.destroyedTowerMat;
            alive.topMesh.material = this.destroyedTowerMat;
            alive.wallMesh.scale.y = 0.62;
            alive.topMesh.position.y = 12.6;
            if (f.towers.every((tw) => tw.destroyed)) {
              this.markCaptured(f);
              capturedNow = true;
            }
          }
          return {
            hit: true,
            towerDestroyed,
            capturedNow,
            fort: f,
            towerX: alive.worldX,
            towerY: alive.worldY,
            towerZ: alive.worldZ,
          };
        }
      }
    }
    return { hit: false, towerDestroyed: false, capturedNow: false };
  }

  public update(
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    playerSinking: boolean,
    enemies: { x: number; z: number; sinking: boolean }[],
    onSpawnShot: (req: FortProjectileRequest) => void,
    onSmoke: (x: number, y: number, z: number) => void
  ): { nearbyRepairFort: FortRuntime | null; siegeHud: FortSiegeHud | null } {
    let nearbyRepairFort: FortRuntime | null = null;
    let closestFort: FortRuntime | null = null;
    let closestDist = Infinity;

    for (const f of this.forts) {
      const dx = playerX - f.def.x;
      const dz = playerZ - f.def.z;
      const dSqPlayer = dx * dx + dz * dz;
      const isVisible = dSqPlayer <= FORT_CULL_DIST_SQ;
      f.group.visible = isVisible;
      if (!isVisible) continue;

      // Gently wave fort flag in wind
      f.flagMesh.rotation.y = Math.sin(elapsed * 2.8 + f.def.x * 0.02) * 0.22;
      f.ringMat.opacity = f.captured
        ? 0.28 + Math.sin(elapsed * 2.4) * 0.08
        : 0.34 + Math.sin(elapsed * 4.5) * 0.12;

      const dPlayer = Math.sqrt(dSqPlayer);
      if (dPlayer < FORT_ENGAGE_RADIUS && dPlayer < closestDist) {
        closestDist = dPlayer;
        closestFort = f;
      }

      if (f.captured) {
        if (dPlayer <= FORT_SAFE_REPAIR_RADIUS && !playerSinking) {
          nearbyRepairFort = f;
        }
        // Friendly fort fires support mortars at nearby hostile enemies!
        f.supportFireTimer -= dt;
        if (f.supportFireTimer <= 0) {
          const target = enemies.find(
            (e) => !e.sinking && Math.hypot(e.x - f.def.x, e.z - f.def.z) < 200
          );
          if (target) {
            onSpawnShot({
              x: f.def.x,
              y: 22,
              z: f.def.z,
              targetX: target.x,
              targetZ: target.z,
              friendly: true,
              kind: 'mortar',
              damage: 165,
            });
            f.supportFireTimer = 4.2;
          } else {
            f.supportFireTimer = 1.0;
          }
        }
        continue;
      }

      // Enemy fort towers fire heavy red mortar volleys at approaching player
      for (const t of f.towers) {
        if (t.destroyed) {
          t.smokeTimer -= dt;
          if (t.smokeTimer <= 0 && dPlayer < 260) {
            t.smokeTimer = 0.45;
            onSmoke(t.worldX, 13.5, t.worldZ);
          }
          continue;
        }
        if (dPlayer < FORT_ENGAGE_RADIUS && !playerSinking) {
          t.fireTimer -= dt;
          if (t.fireTimer <= 0) {
            onSpawnShot({
              x: t.worldX,
              y: t.worldY,
              z: t.worldZ,
              targetX: playerX + (Math.random() - 0.5) * 14,
              targetZ: playerZ + (Math.random() - 0.5) * 14,
              friendly: false,
              kind: 'mortar',
              damage: 95,
            });
            t.fireTimer = 5.2 + Math.random() * 2.2;
          }
        }
      }
    }

    let siegeHud: FortSiegeHud | null = null;
    if (closestFort) {
      const alive = closestFort.towers.filter((t) => !t.destroyed).length;
      const hp = closestFort.towers.reduce((acc, t) => acc + t.hp, 0);
      const maxHp = closestFort.towers.reduce((acc, t) => acc + t.maxHp, 0);
      siegeHud = {
        id: closestFort.def.id,
        name: closestFort.def.name,
        captured: closestFort.captured,
        towersAlive: alive,
        towersTotal: closestFort.towers.length,
        hp: Math.round(hp),
        maxHp: Math.max(1, maxHp),
        dist: Math.round(closestDist),
      };
    }

    return { nearbyRepairFort, siegeHud };
  }

  public resolveShipCollision(ship: { x: number; z: number }): void {
    for (const f of this.forts) {
      const dx = ship.x - f.def.x;
      const dz = ship.z - f.def.z;
      const dist = Math.hypot(dx, dz);
      const minDist = FORT_COLLISION_RADIUS + 8;
      if (dist < minDist && dist > 0.01) {
        const push = minDist - dist;
        ship.x += (dx / dist) * push;
        ship.z += (dz / dist) * push;
      }
    }
  }

  public getHudBlips(): FortHudBlip[] {
    return this.forts.map((f) => ({
      id: f.def.id,
      name: f.def.name,
      x: f.def.x,
      z: f.def.z,
      captured: f.captured,
      towersAlive: f.towers.filter((t) => !t.destroyed).length,
      towersTotal: f.towers.length,
    }));
  }

  public dispose(): void {
    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.group.clear();
  }
}
