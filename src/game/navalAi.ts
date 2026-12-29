import * as THREE from 'three';
import { IslandCollider } from './worldBuilder';

export type NavalAiMode =
  | 'patrol'
  | 'approach'
  | 'broadside'
  | 'flee'
  | 'crippled_defense'
  | 'ram_charge';

export interface AiShipQuery {
  id: number;
  x: number;
  z: number;
  heading: number;
  speed: number;
  maxSpeed: number;
  hullLength: number;
  hullWidth: number;
  hp: number;
  maxHp: number;
  slowTimer: number;
  sailDamage: number;
  isHostile: boolean;
  isBoss: boolean;
  hasRam: boolean;
  shipClass: string;
  aiMode: NavalAiMode;
  aiModeTimer: number;
  aiPreferredSide: number; // -1 port, +1 starboard
  aiFlankTimer: number;
  patrolHeading: number;
  chargingKind: 'broadside' | 'mortar' | 'ram' | null;
}

export interface AiPlayerQuery {
  x: number;
  z: number;
  heading: number;
  speed: number;
  vx: number;
  vz: number;
  damagedSideBias: number;
  sinking: boolean;
}

export interface AiObstacleShip {
  id: number;
  x: number;
  z: number;
  radius: number;
  sinking: boolean;
  isPlayer: boolean;
}

export interface NavalAiDecision {
  mode: NavalAiMode;
  modeTimer: number;
  preferredSide: number;
  flankTimer: number;
  patrolHeading: number;
  desiredHeading: number;
  speedFactor: number;
  desiredSailDeploy: number;
  turnScale: number;
  avoidUrgency: number;
}

export interface PredictiveAimResult {
  dirX: number;
  dirZ: number;
  predX: number;
  predZ: number;
  aimAngle: number;
}

export function normalizeAngle(a: number): number {
  let res = a;
  while (res > Math.PI) res -= Math.PI * 2;
  while (res < -Math.PI) res += Math.PI * 2;
  return res;
}

export function lerpAngle(a: number, b: number, t: number): number {
  const diff = normalizeAngle(b - a);
  return a + diff * THREE.MathUtils.clamp(t, 0, 1);
}

/**
 * Analytic ray-circle intersection distance along ray (ox, oz) + t * (dx, dz).
 * Returns distance t >= 0 if hit within maxDist, otherwise Infinity.
 */
function intersectRayCircle(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  cx: number,
  cz: number,
  radius: number,
  maxDist: number
): number {
  const fx = ox - cx;
  const fz = oz - cz;
  const distSq = fx * fx + fz * fz;
  const rSq = radius * radius;
  if (distSq <= rSq) return 0;

  const b = fx * dx + fz * dz;
  // Moving away from circle center
  if (b >= 0) return Infinity;

  const c = distSq - rSq;
  const disc = b * b - c;
  if (disc < 0) return Infinity;

  const t = -b - Math.sqrt(disc);
  return t >= 0 && t <= maxDist ? t : Infinity;
}

interface FeelerScanResult {
  centerHitNorm: number;
  leftHitNorm: number;
  rightHitNorm: number;
  wideLeftHitNorm: number;
  wideRightHitNorm: number;
  nearestPushX: number;
  nearestPushZ: number;
  nearestPenetration: number;
}

const _feelerRes: FeelerScanResult = {
  centerHitNorm: 1,
  leftHitNorm: 1,
  rightHitNorm: 1,
  wideLeftHitNorm: 1,
  wideRightHitNorm: 1,
  nearestPushX: 0,
  nearestPushZ: 0,
  nearestPenetration: 0,
};

function scanObstacleFeelers(
  ship: AiShipQuery,
  islands: readonly IslandCollider[],
  otherShips: readonly AiObstacleShip[],
  ignorePlayerCollision: boolean
): FeelerScanResult {
  const lookAhead = THREE.MathUtils.clamp(
    ship.speed * 2.45 + ship.hullLength * 0.9 + 14,
    30,
    78
  );
  const sideAhead = lookAhead * 0.84;
  const wideAhead = lookAhead * 0.72;

  const h = ship.heading;
  // Forward ray (0), Port-bow (+0.52 rad), Starboard-bow (-0.52 rad), Wide Port (+1.05), Wide Starboard (-1.05)
  const dir0X = -Math.sin(h);
  const dir0Z = -Math.cos(h);
  const hL = h + 0.52;
  const dirLX = -Math.sin(hL);
  const dirLZ = -Math.cos(hL);
  const hR = h - 0.52;
  const dirRX = -Math.sin(hR);
  const dirRZ = -Math.cos(hR);
  const hWL = h + 1.08;
  const dirWLX = -Math.sin(hWL);
  const dirWLZ = -Math.cos(hWL);
  const hWR = h - 1.08;
  const dirWRX = -Math.sin(hWR);
  const dirWRZ = -Math.cos(hWR);

  // Cast from bow stem so hull clearance is accurate
  const bowOffset = ship.hullLength * 0.36;
  const ox = ship.x + dir0X * bowOffset;
  const oz = ship.z + dir0Z * bowOffset;

  let minC = lookAhead;
  let minL = sideAhead;
  let minR = sideAhead;
  let minWL = wideAhead;
  let minWR = wideAhead;
  let pushX = 0;
  let pushZ = 0;
  let maxPen = 0;

  const islPad = ship.hullWidth * 0.68 + 16;
  const maxBroadPhase = lookAhead + 180;

  for (let i = 0; i < islands.length; i++) {
    const isl = islands[i];
    const rx = ship.x - isl.x;
    const rz = ship.z - isl.z;
    const approxR = isl.radius + islPad;
    if (Math.abs(rx) > approxR + maxBroadPhase || Math.abs(rz) > approxR + maxBroadPhase) {
      continue;
    }

    const distSq = rx * rx + rz * rz;
    const warnDist = approxR + 14;
    if (distSq < warnDist * warnDist) {
      const d = Math.sqrt(distSq) || 0.001;
      const pen = THREE.MathUtils.clamp((warnDist - d) / 14, 0, 1);
      if (pen > maxPen) maxPen = pen;
      pushX += (rx / d) * pen * 2.2;
      pushZ += (rz / d) * pen * 2.2;
    }

    const tc = intersectRayCircle(ox, oz, dir0X, dir0Z, isl.x, isl.z, approxR, lookAhead);
    if (tc < minC) minC = tc;
    const tl = intersectRayCircle(ox, oz, dirLX, dirLZ, isl.x, isl.z, approxR, sideAhead);
    if (tl < minL) minL = tl;
    const tr = intersectRayCircle(ox, oz, dirRX, dirRZ, isl.x, isl.z, approxR, sideAhead);
    if (tr < minR) minR = tr;
    const twl = intersectRayCircle(ox, oz, dirWLX, dirWLZ, isl.x, isl.z, approxR, wideAhead);
    if (twl < minWL) minWL = twl;
    const twr = intersectRayCircle(ox, oz, dirWRX, dirWRZ, isl.x, isl.z, approxR, wideAhead);
    if (twr < minWR) minWR = twr;
  }

  for (let i = 0; i < otherShips.length; i++) {
    const other = otherShips[i];
    if (other.sinking || other.id === ship.id) continue;
    if (other.isPlayer && ignorePlayerCollision) continue;

    const safeR = other.radius + ship.hullWidth * 0.68 + 8.5;
    const rx = ship.x - other.x;
    const rz = ship.z - other.z;
    const distSq = rx * rx + rz * rz;
    if (distSq > (lookAhead + safeR + 10) * (lookAhead + safeR + 10)) continue;

    if (distSq < (safeR + 10) * (safeR + 10)) {
      const d = Math.sqrt(distSq) || 0.001;
      const pen = THREE.MathUtils.clamp((safeR + 10 - d) / 10, 0, 1);
      if (pen > maxPen) maxPen = pen;
      pushX += (rx / d) * pen * 1.4;
      pushZ += (rz / d) * pen * 1.4;
    }

    const tc = intersectRayCircle(ox, oz, dir0X, dir0Z, other.x, other.z, safeR, lookAhead);
    if (tc < minC) minC = tc;
    const tl = intersectRayCircle(ox, oz, dirLX, dirLZ, other.x, other.z, safeR, sideAhead);
    if (tl < minL) minL = tl;
    const tr = intersectRayCircle(ox, oz, dirRX, dirRZ, other.x, other.z, safeR, sideAhead);
    if (tr < minR) minR = tr;
  }

  _feelerRes.centerHitNorm = minC / lookAhead;
  _feelerRes.leftHitNorm = minL / sideAhead;
  _feelerRes.rightHitNorm = minR / sideAhead;
  _feelerRes.wideLeftHitNorm = minWL / wideAhead;
  _feelerRes.wideRightHitNorm = minWR / wideAhead;
  _feelerRes.nearestPushX = pushX;
  _feelerRes.nearestPushZ = pushZ;
  _feelerRes.nearestPenetration = maxPen;
  return _feelerRes;
}

function computeWindAlign(heading: number, windDirAngle: number): number {
  const fwdX = -Math.sin(heading);
  const fwdZ = -Math.cos(heading);
  const windX = Math.sin(windDirAngle);
  const windZ = -Math.cos(windDirAngle);
  return fwdX * windX + fwdZ * windZ; // +1 downwind, -1 upwind
}

const _aiDecision: NavalAiDecision = {
  mode: 'patrol',
  modeTimer: 0,
  preferredSide: 1,
  flankTimer: 0,
  patrolHeading: 0,
  desiredHeading: 0,
  speedFactor: 0.5,
  desiredSailDeploy: 0.56,
  turnScale: 0.65,
  avoidUrgency: 0,
};

/**
 * Evaluates tactical naval AI using Blackboard perception, Wind & Damage FSM,
 * optimal 80m-140m broadside positioning, and virtual feeler obstacle avoidance.
 * Reuses a single decision object to avoid per-frame GC allocations.
 */
export function evaluateEnemyNavalAi(
  ship: AiShipQuery,
  player: AiPlayerQuery,
  windDirAngle: number,
  islands: readonly IslandCollider[],
  otherShips: readonly AiObstacleShip[],
  dt: number
): NavalAiDecision {
  const dx = player.x - ship.x;
  const dz = player.z - ship.z;
  const dist = Math.hypot(dx, dz) || 0.001;
  const angleToPlayer = Math.atan2(-dx, -dz);
  const awayFromPlayer = angleToPlayer + Math.PI;

  const hpRatio = ship.hp / Math.max(1, ship.maxHp);
  const isSailsCrippled = ship.slowTimer > 0 || ship.sailDamage >= 0.35;

  let mode: NavalAiMode = ship.aiMode;
  let modeTimer = Math.max(0, ship.aiModeTimer - dt);
  let preferredSide = ship.aiPreferredSide >= 0 ? 1 : -1;
  let flankTimer = Math.max(0, ship.aiFlankTimer - dt);
  let patrolHeading = ship.patrolHeading;

  // 1. State Machine Transitions (with hysteresis + minimum dwell timers)
  if (!ship.isHostile || player.sinking) {
    mode = 'patrol';
    if (modeTimer <= 0) {
      modeTimer = 5 + Math.random() * 6;
      patrolHeading = normalizeAngle(patrolHeading + (Math.random() - 0.5) * 1.1);
      preferredSide = Math.random() < 0.5 ? 1 : -1;
    }
  } else if (ship.chargingKind === 'ram') {
    mode = 'ram_charge';
  } else if (!ship.isBoss && (hpRatio < 0.25 || ((mode === 'flee' || mode === 'crippled_defense') && hpRatio < 0.31))) {
    const targetEscapeMode: NavalAiMode = isSailsCrippled ? 'crippled_defense' : 'flee';
    if (mode !== targetEscapeMode && (modeTimer <= 0 || mode !== 'flee')) {
      mode = targetEscapeMode;
      modeTimer = 1.25;
    }
  } else {
    // Active hunter / broadside duel (HP >= 25%)
    const inOptimalRange = dist >= 76 && dist <= 144;
    const stayInBroadside = dist >= 58 && dist <= 160;
    if (mode === 'broadside') {
      if (!stayInBroadside && modeTimer <= 0) {
        mode = 'approach';
        modeTimer = 0.9;
      }
    } else if (inOptimalRange) {
      mode = 'broadside';
      modeTimer = 1.1;
    } else if (modeTimer <= 0 || mode === 'patrol' || mode === 'ram_charge' || mode === 'flee' || mode === 'crippled_defense') {
      mode = 'approach';
      modeTimer = 0.75;
    }
  }

  // Flip preferred broadside occasionally or if wind heavily favors the opposite tack
  if (flankTimer <= 0) {
    flankTimer = 7 + Math.random() * 6;
    if (mode === 'broadside' && Math.random() < 0.38) {
      preferredSide *= -1;
    }
  }

  // 2. Compute Tactical Heading, Sail Deployment & Speed by FSM State
  let tacticalHeading = patrolHeading;
  let speedFactor = 0.48;
  let desiredSailDeploy = 0.56;
  let turnScale = 0.65;

  if (mode === 'patrol') {
    tacticalHeading = patrolHeading;
    speedFactor = 0.48;
    desiredSailDeploy = 0.56;
    turnScale = 0.5;
    if (dist < 46) {
      tacticalHeading = awayFromPlayer + preferredSide * 0.55;
      turnScale = 0.72;
    }
  } else if (mode === 'ram_charge') {
    // Aim slightly ahead of player along velocity for fierce ramming strike
    const leadT = THREE.MathUtils.clamp(dist / Math.max(12, ship.speed + 8), 0.1, 1.4);
    const predX = player.x + player.vx * leadT * 0.75 - ship.x;
    const predZ = player.z + player.vz * leadT * 0.75 - ship.z;
    tacticalHeading = Math.atan2(-predX, -predZ);
    speedFactor = 1.42;
    desiredSailDeploy = 1.0;
    turnScale = 0.95;
  } else if (mode === 'flee') {
    // Unfurl full sails and catch the downwind vector away from the player
    const windX = Math.sin(windDirAngle);
    const windZ = -Math.cos(windDirAngle);
    const downwindHeading = Math.atan2(-windX, -windZ);
    const awayDotDownwind = Math.cos(normalizeAngle(awayFromPlayer - downwindHeading));
    // Blend toward downwind as long as it doesn't sail straight back into the player
    const windBlend = awayDotDownwind > -0.15 ? 0.58 : 0.25;
    tacticalHeading = lerpAngle(awayFromPlayer, downwindHeading, windBlend);
    speedFactor = isSailsCrippled ? 0.48 : 0.98;
    desiredSailDeploy = 1.0;
    turnScale = 0.84;
  } else if (mode === 'crippled_defense') {
    // Sails shredded below 25% HP: hold near-zero forward momentum & pivot in place to align broadsides!
    const candStarboard = normalizeAngle(angleToPlayer - Math.PI * 0.5); // starboard (+X) faces player
    const candPort = normalizeAngle(angleToPlayer + Math.PI * 0.5); // port (-X) faces player
    const diffStar = Math.abs(normalizeAngle(candStarboard - ship.heading));
    const diffPort = Math.abs(normalizeAngle(candPort - ship.heading));
    tacticalHeading = diffStar <= diffPort ? candStarboard : candPort;
    preferredSide = diffStar <= diffPort ? 1 : -1;
    speedFactor = 0.16;
    desiredSailDeploy = 0.22;
    turnScale = 1.05; // brisk defensive rudder pivot even with torn sails
  } else if (mode === 'approach') {
    if (dist < 62) {
      // Too close! Peel away smoothly to regain 80-140m broadside duel distance instead of ramming
      const peelAngle = angleToPlayer + preferredSide * (Math.PI * 0.68);
      tacticalHeading = peelAngle;
      speedFactor = 0.86;
      desiredSailDeploy = 0.86;
      turnScale = 0.92;
    } else {
      // Flank toward player's weaker/unturned side while respecting wind speed
      const pRightX = Math.cos(player.heading);
      const pRightZ = -Math.sin(player.heading);
      const weakSign =
        Math.abs(player.damagedSideBias) > 0.15
          ? Math.sign(player.damagedSideBias)
          : preferredSide;
      const flankOffset = 94;
      const targetX = player.x + pRightX * weakSign * flankOffset;
      const targetZ = player.z + pRightZ * weakSign * flankOffset;
      const rawFlankHeading = Math.atan2(-(targetX - ship.x), -(targetZ - ship.z));

      // Wind-aware tacking: if direct approach hits steep headwind, tack 28 deg to catch crosswind
      const headWind = computeWindAlign(rawFlankHeading, windDirAngle);
      if (headWind < -0.45 && dist > 135) {
        const tackPlus = normalizeAngle(rawFlankHeading + 0.48);
        const tackMinus = normalizeAngle(rawFlankHeading - 0.48);
        const alignPlus = computeWindAlign(tackPlus, windDirAngle);
        const alignMinus = computeWindAlign(tackMinus, windDirAngle);
        tacticalHeading = alignPlus >= alignMinus ? tackPlus : tackMinus;
      } else {
        tacticalHeading = rawFlankHeading;
      }

      speedFactor = dist > 155 ? 0.96 : 0.84;
      desiredSailDeploy = 1.0;
      turnScale = 0.82;
    }
  } else {
    // mode === 'broadside': Optimal 80m - 140m parallel broadside duel!
    // Evaluate both perpendicular broadsides (port vs starboard facing player)
    const starFacingHeading = normalizeAngle(angleToPlayer - Math.PI * 0.5);
    const portFacingHeading = normalizeAngle(angleToPlayer + Math.PI * 0.5);

    // Score each parallel direction by alignment with player's course + current ship heading + wind
    const playerMoving = player.speed > 3.5;
    const scoreCand = (candH: number, sideSign: number): number => {
      const turnCost = Math.abs(normalizeAngle(candH - ship.heading)) * 0.65;
      const playerCourseBonus = playerMoving
        ? Math.cos(normalizeAngle(candH - player.heading)) * 0.85
        : 0;
      const windBonus = computeWindAlign(candH, windDirAngle) * 0.32;
      const prefBonus = sideSign === preferredSide ? 0.35 : 0;
      return playerCourseBonus + windBonus + prefBonus - turnCost;
    };

    const starScore = scoreCand(starFacingHeading, 1);
    const portScore = scoreCand(portFacingHeading, -1);
    const chosenSide = starScore >= portScore ? 1 : -1;
    preferredSide = chosenSide;
    const baseParallelHeading = chosenSide === 1 ? starFacingHeading : portFacingHeading;

    // Gentle radial orbit trim so ship settles around ~108m (inside 80m-140m sweet spot)
    // For starboard facing player (base = angleToPlayer - PI/2): rotating + toward angleToPlayer closes in!
    // For port facing player (base = angleToPlayer + PI/2): rotating - toward angleToPlayer closes in!
    const radialErr = THREE.MathUtils.clamp((dist - 108) / 34, -1, 1);
    const inwardSign = chosenSide === 1 ? 1 : -1;
    const radialTrim = radialErr * 0.44 * inwardSign;
    tacticalHeading = normalizeAngle(baseParallelHeading + radialTrim);

    // Match pace cleanly with player when running parallel, or cruise at brisk battle sail
    const headingMatch = Math.cos(normalizeAngle(tacticalHeading - player.heading));
    if (playerMoving && headingMatch > 0.35) {
      const ratioToMax = THREE.MathUtils.clamp(player.speed / Math.max(1, ship.maxSpeed), 0.48, 0.94);
      const catchup = THREE.MathUtils.clamp((dist - 108) / 70, -0.14, 0.18);
      speedFactor = THREE.MathUtils.clamp(ratioToMax + catchup, 0.52, 0.96);
    } else {
      speedFactor = dist > 125 ? 0.82 : 0.68;
    }
    desiredSailDeploy = speedFactor > 0.78 ? 0.92 : 0.74;
    turnScale = 0.86;
  }

  // 3. Virtual Feeler Obstacle Avoidance (Islands + Ships)
  const feelers = scanObstacleFeelers(
    ship,
    islands,
    otherShips,
    mode === 'ram_charge'
  );

  let desiredHeading = tacticalHeading;
  let avoidUrgency = 0;

  const minForward = Math.min(
    feelers.centerHitNorm,
    feelers.leftHitNorm * 1.06,
    feelers.rightHitNorm * 1.06
  );

  if (minForward < 0.98 || feelers.nearestPenetration > 0.05) {
    const rayUrgency = THREE.MathUtils.clamp((1 - minForward) / 0.72, 0, 1);
    avoidUrgency = Math.max(rayUrgency, feelers.nearestPenetration);

    // Decide whether port (+turn) or starboard (-turn) has clearer open ocean
    const leftClearance = feelers.leftHitNorm * 0.65 + feelers.wideLeftHitNorm * 0.35;
    const rightClearance = feelers.rightHitNorm * 0.65 + feelers.wideRightHitNorm * 0.35;
    const avoidDirSign =
      Math.abs(leftClearance - rightClearance) > 0.06
        ? leftClearance > rightClearance
          ? 1
          : -1
        : ship.aiPreferredSide >= 0
        ? 1
        : -1;

    // Steer smoothly tangential around obstacle; add repulsive push if very close
    let avoidHeading = normalizeAngle(ship.heading + avoidDirSign * (0.65 + avoidUrgency * 0.95));
    if (feelers.nearestPenetration > 0.25 && (feelers.nearestPushX !== 0 || feelers.nearestPushZ !== 0)) {
      const pushHeading = Math.atan2(-feelers.nearestPushX, -feelers.nearestPushZ);
      avoidHeading = lerpAngle(avoidHeading, pushHeading, feelers.nearestPenetration * 0.75);
    }

    // Priority truncation: strong obstacle threat overrides combat heading smoothly
    const blend = avoidUrgency > 0.74 ? 1.0 : THREE.MathUtils.smoothstep(avoidUrgency, 0.08, 0.78);
    desiredHeading = lerpAngle(tacticalHeading, avoidHeading, blend);
    turnScale = Math.max(turnScale, 0.85 + avoidUrgency * 0.35);

    if (avoidUrgency > 0.55 && mode !== 'ram_charge') {
      speedFactor *= THREE.MathUtils.lerp(1.0, 0.58, (avoidUrgency - 0.55) / 0.45);
    }

    if (mode === 'patrol' && avoidUrgency > 0.45) {
      patrolHeading = desiredHeading;
    }
  }

  // Slow down smoothly if crippled by chain-shot
  if (ship.slowTimer > 0 && mode !== 'crippled_defense') {
    desiredSailDeploy = Math.min(desiredSailDeploy, 0.32);
  }

  _aiDecision.mode = mode;
  _aiDecision.modeTimer = modeTimer;
  _aiDecision.preferredSide = preferredSide;
  _aiDecision.flankTimer = flankTimer;
  _aiDecision.patrolHeading = patrolHeading;
  _aiDecision.desiredHeading = normalizeAngle(desiredHeading);
  _aiDecision.speedFactor = speedFactor;
  _aiDecision.desiredSailDeploy = desiredSailDeploy;
  _aiDecision.turnScale = turnScale;
  _aiDecision.avoidUrgency = avoidUrgency;
  return _aiDecision;
}

const _aimResult: PredictiveAimResult = {
  dirX: 0,
  dirZ: -1,
  predX: 0,
  predZ: 0,
  aimAngle: 0,
};

export function getEnemyDispersionByClass(shipClass: string, isBoss: boolean): number {
  if (isBoss) return 0.052;
  switch (shipClass) {
    case 'manowar':
    case 'galleon':
      return 0.068;
    case 'frigate':
      return 0.075;
    case 'brig':
      return 0.098;
    default:
      return 0.128;
  }
}

/**
 * Computes predictive lead targeting for enemy cannon salvos based on target velocity
 * and projectile time-of-flight, with realistic ship-class dispersion (never aimbot-perfect).
 */
export function computePredictiveLeadAim(
  shooterX: number,
  shooterZ: number,
  targetX: number,
  targetZ: number,
  targetVx: number,
  targetVz: number,
  projSpeed: number,
  dispersionRad: number,
  leadSkillFactor = 0.92
): PredictiveAimResult {
  const dx = targetX - shooterX;
  const dz = targetZ - shooterZ;
  const dist = Math.hypot(dx, dz) || 1;
  const tFlight = THREE.MathUtils.clamp(dist / Math.max(20, projSpeed), 0.12, 2.35);

  const predX = targetX + targetVx * tFlight * leadSkillFactor;
  const predZ = targetZ + targetVz * tFlight * leadSkillFactor;

  const pDx = predX - shooterX;
  const pDz = predZ - shooterZ;
  const pLen = Math.hypot(pDx, pDz) || 1;
  const nx = pDx / pLen;
  const nz = pDz / pLen;

  // Triangular distribution scatter (centered around exact lead, never rigid laser accuracy)
  const scatter = (Math.random() - Math.random()) * dispersionRad;
  const cosS = Math.cos(scatter);
  const sinS = Math.sin(scatter);
  const dirX = nx * cosS - nz * sinS;
  const dirZ = nx * sinS + nz * cosS;

  _aimResult.dirX = dirX;
  _aimResult.dirZ = dirZ;
  _aimResult.predX = predX;
  _aimResult.predZ = predZ;
  _aimResult.aimAngle = Math.atan2(dirX, dirZ);
  return _aimResult;
}
