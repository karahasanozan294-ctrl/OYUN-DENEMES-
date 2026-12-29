import { ShipSpec, getShipById } from './shipsData';

export type CrewRole = 'gunner' | 'helmsman' | 'quartermaster' | 'carpenter';

export type CrewAssignment = Record<CrewRole, string | null>;

export type ShipAbilityIcon = 'wind' | 'flame' | 'barrage' | 'shield';

export interface ShipAbilitySpec {
  id: string;
  name: string;
  icon: ShipAbilityIcon;
  summary: string;
  duration: number;
  cooldown: number;
  speedBoostPct: number;
  damageBoostPct: number;
  reloadHastePct: number;
  armorReductionPct: number;
  instantHealPct: number;
  revealWeakPoints: boolean;
  resetWeaponCooldowns: boolean;
  mortarStormCount: number;
  ramMultiplier: number;
  fireRingRadius?: number;
  fireRingDamage?: number;
  serialVolleyCount?: number;
  serialVolleyInterval?: number;
  shrapnelRadius?: number;
  shrapnelDamage?: number;
}

export interface CaptainSpec {
  id: string;
  name: string;
  title: string;
  cost: number;
  bio: string;
  preferredShipIds: string[];
  synergyLabel: string;
  bonuses: {
    hpPct?: number;
    speedPct?: number;
    turnPct?: number;
    broadsidePct?: number;
    heavyPct?: number;
    mortarPct?: number;
    chainPct?: number;
    reloadReductionPct?: number;
    skillCdReductionPct?: number;
    critMultiplierBonus?: number;
    goldPct?: number;
    killHealPct?: number;
    braceExtraWindowSec?: number;
    ramPct?: number;
  };
}

export interface CrewMemberSpec {
  id: string;
  name: string;
  role: CrewRole;
  roleLabel: string;
  cost: number;
  specialty: string;
  bonuses: {
    hpPct?: number;
    speedPct?: number;
    turnPct?: number;
    broadsidePct?: number;
    heavyPct?: number;
    mortarPct?: number;
    chainPct?: number;
    reloadReductionPct?: number;
    skillCdReductionPct?: number;
    critMultiplierBonus?: number;
    goldPct?: number;
    passiveRegenPerSec?: number;
    lootHealBonusPct?: number;
    chainSlowExtraSec?: number;
  };
}

export interface ComputedCrewBonuses {
  hpMult: number;
  speedMult: number;
  turnMult: number;
  broadsideMult: number;
  heavyMult: number;
  mortarMult: number;
  chainMult: number;
  reloadMult: number;
  skillCdMult: number;
  critMultiplierBonus: number;
  goldMult: number;
  killHealPct: number;
  passiveRegenPerSec: number;
  lootHealMult: number;
  braceExtraWindowSec: number;
  chainSlowExtraSec: number;
  ramMult: number;
  synergyActive: boolean;
  synergyNote: string | null;
}

export const CREW_ROLE_META: { role: CrewRole; label: string; shortLabel: string; desc: string }[] = [
  {
    role: 'gunner',
    label: 'Topçu Başı',
    shortLabel: 'Topçu',
    desc: 'Borda, ağır top ve havan isabet gücünü artırır.',
  },
  {
    role: 'helmsman',
    label: 'Serdümen',
    shortLabel: 'Serdümen',
    desc: 'Azami seyir hızını ve dümen dönüş çevikliğini yükseltir.',
  },
  {
    role: 'quartermaster',
    label: 'Levazım & Gözcü',
    shortLabel: 'Levazım',
    desc: 'Zincirli gülle etkisini, zayıf nokta takibini ve ganimeti artırır.',
  },
  {
    role: 'carpenter',
    label: 'Baş Marangoz',
    shortLabel: 'Marangoz',
    desc: 'Gövde dayanıklılığını artırır ve savaşta gövdeyi onarır.',
  },
];

const CLASS_ABILITY_WIND: ShipAbilitySpec = {
  id: 'wind_surge',
  name: 'Rüzgâr Hamlesi',
  icon: 'wind',
  summary: '4 sn boyunca +%60 ani hız patlaması ve üstün manevra çevikliği sağlar.',
  duration: 4.0,
  cooldown: 14,
  speedBoostPct: 60,
  damageBoostPct: 15,
  reloadHastePct: 20,
  armorReductionPct: 15,
  instantHealPct: 0,
  revealWeakPoints: false,
  resetWeaponCooldowns: false,
  mortarStormCount: 0,
  ramMultiplier: 1.5,
};

const CLASS_ABILITY_FIRE_RING: ShipAbilitySpec = {
  id: 'jackdaw_fire_ring',
  name: 'Jackdaw Ateş Çemberi',
  icon: 'flame',
  summary: '360° alevli yakın alan patlamasıyla çevredeki tüm gemilere ateş hasarı verir.',
  duration: 4.5,
  cooldown: 17,
  speedBoostPct: 18,
  damageBoostPct: 25,
  reloadHastePct: 25,
  armorReductionPct: 20,
  instantHealPct: 0,
  revealWeakPoints: true,
  resetWeaponCooldowns: false,
  mortarStormCount: 0,
  ramMultiplier: 1.4,
  fireRingRadius: 105,
  fireRingDamage: 280,
};

const CLASS_ABILITY_CHAIN_VOLLEY: ShipAbilitySpec = {
  id: 'chain_barrage',
  name: 'Zincirleme Yaylım',
  icon: 'barrage',
  summary: '3 sn boyunca kesintisiz 3 seri borda yaylım atışı gerçekleştirir.',
  duration: 3.0,
  cooldown: 18,
  speedBoostPct: 12,
  damageBoostPct: 20,
  reloadHastePct: 30,
  armorReductionPct: 20,
  instantHealPct: 0,
  revealWeakPoints: false,
  resetWeaponCooldowns: false,
  mortarStormCount: 0,
  ramMultiplier: 1.25,
  serialVolleyCount: 3,
  serialVolleyInterval: 1.0,
};

const CLASS_ABILITY_IRON_FORTRESS: ShipAbilitySpec = {
  id: 'iron_fortress',
  name: 'Demir Kale',
  icon: 'shield',
  summary: '6 sn boyunca %80 hasar direnci açar ve çevresine ağır şarapnel patlaması fırlatır.',
  duration: 6.0,
  cooldown: 20,
  speedBoostPct: 8,
  damageBoostPct: 20,
  reloadHastePct: 15,
  armorReductionPct: 80,
  instantHealPct: 10,
  revealWeakPoints: false,
  resetWeaponCooldowns: false,
  mortarStormCount: 0,
  ramMultiplier: 1.65,
  shrapnelRadius: 120,
  shrapnelDamage: 300,
};

const SHIP_ABILITIES_BY_ID: Record<string, ShipAbilitySpec> = {
  schooner_black_dragon: { ...CLASS_ABILITY_WIND },
  schooner_labuse: { ...CLASS_ABILITY_WIND },
  brig_whydah: { ...CLASS_ABILITY_FIRE_RING },
  brig_jackdaw: { ...CLASS_ABILITY_FIRE_RING },
  frigate_royal: { ...CLASS_ABILITY_CHAIN_VOLLEY },
  frigate_royal_fortune: { ...CLASS_ABILITY_CHAIN_VOLLEY },
  galleon_spanish: { ...CLASS_ABILITY_IRON_FORTRESS },
  legendary_impoluto: {
    ...CLASS_ABILITY_WIND,
    ramMultiplier: 2.3,
    armorReductionPct: 30,
  },
  legendary_pilgrim: {
    ...CLASS_ABILITY_WIND,
    armorReductionPct: 35,
  },
  legendary_le_requin: {
    ...CLASS_ABILITY_CHAIN_VOLLEY,
    damageBoostPct: 28,
  },
  legendary_queen_anne: {
    ...CLASS_ABILITY_CHAIN_VOLLEY,
    damageBoostPct: 30,
  },
  legendary_tempest: {
    ...CLASS_ABILITY_CHAIN_VOLLEY,
    damageBoostPct: 32,
  },
  legendary_dama_negra: {
    ...CLASS_ABILITY_IRON_FORTRESS,
    shrapnelDamage: 340,
  },
  legendary_hms_prince: {
    ...CLASS_ABILITY_IRON_FORTRESS,
    shrapnelDamage: 340,
  },
  legendary_hms_fearless: {
    ...CLASS_ABILITY_IRON_FORTRESS,
    shrapnelDamage: 330,
  },
  legendary_royal_sovereign: {
    ...CLASS_ABILITY_IRON_FORTRESS,
    shrapnelDamage: 360,
  },
  legendary_storm_fortress: {
    ...CLASS_ABILITY_IRON_FORTRESS,
    shrapnelDamage: 400,
    instantHealPct: 15,
  },
};

export function getShipAbility(shipId: string): ShipAbilitySpec {
  const direct = SHIP_ABILITIES_BY_ID[shipId];
  if (direct) return direct;
  const spec: ShipSpec = getShipById(shipId);
  if (spec.shipClass === 'schooner') return CLASS_ABILITY_WIND;
  if (spec.shipClass === 'brig') return CLASS_ABILITY_FIRE_RING;
  if (spec.shipClass === 'frigate') return CLASS_ABILITY_CHAIN_VOLLEY;
  return CLASS_ABILITY_IRON_FORTRESS;
}

export const CAPTAINS_CATALOG: CaptainSpec[] = [
  {
    id: 'captain_alonzo',
    name: 'Alonzo Batilla',
    title: 'AC Pirates · Hızlı Akıncı Kaptan',
    cost: 0,
    bio: 'Karayiplerin en çevik genç korsan kaptanı. Zincirli gülle isabetlerinde ve manevralı yetenek savaşlarında rakipsizdir.',
    preferredShipIds: ['schooner_black_dragon', 'legendary_pilgrim', 'legendary_le_requin'],
    synergyLabel: 'Black Dragon, The Pilgrim ve Le Requin ile hız & zincir gücü eklenir.',
    bonuses: {
      speedPct: 10,
      turnPct: 12,
      chainPct: 22,
      skillCdReductionPct: 12,
    },
  },
  {
    id: 'captain_kenway',
    name: 'Edward Kenway',
    title: 'AC Black Flag · Jackdaw Kaptanı',
    cost: 0,
    bio: 'Borda salvosu ve kusursuz savunma ustası. Mükemmel Siper zamanlamasını genişletir ve yakın mesafe düellolarını yönetir.',
    preferredShipIds: ['brig_jackdaw', 'legendary_impoluto'],
    synergyLabel: 'Jackdaw ve El Impoluto ile borda & savunma gücü eklenir.',
    bonuses: {
      broadsidePct: 15,
      braceExtraWindowSec: 0.28,
      goldPct: 15,
      skillCdReductionPct: 8,
    },
  },
  {
    id: 'captain_labuse',
    name: 'Olivier Levasseur (La Buse)',
    title: 'Hazine Avcısı · Hayalet Rota',
    cost: 750,
    bio: 'Ganimet haritalarının efendisi. Düşman gemisi batırıldığında mürettebat hızla gövdeyi onarır ve altını çoğaltır.',
    preferredShipIds: ['schooner_labuse', 'brig_whydah'],
    synergyLabel: 'La Buse Goleti ve The Whydah ile ganimet ödülü yükselir.',
    bonuses: {
      speedPct: 12,
      goldPct: 30,
      killHealPct: 10,
    },
  },
  {
    id: 'captain_blackbeard',
    name: 'Karasakal (Edward Teach)',
    title: 'Efsanevi Terör Amiralı',
    cost: 950,
    bio: 'Ağır topları ve havan bataryalarını cehennem ateşine çevirir. Zayıf nokta kritik darbelerini yıkıcı kılar.',
    preferredShipIds: ['legendary_queen_anne', 'legendary_tempest', 'legendary_dama_negra'],
    synergyLabel: 'Queen Anne’s Revenge ve havan gemilerinde ağır top gücü artar.',
    bonuses: {
      heavyPct: 22,
      mortarPct: 24,
      critMultiplierBonus: 0.35,
    },
  },
  {
    id: 'captain_roberts',
    name: 'Bartholomew Roberts (Black Bart)',
    title: 'Büyük Korsan Amiralı',
    cost: 1250,
    bio: 'Disiplinli topçu düzeniyle tüm silah dolum sürelerini kısaltır, düşman formasyonunu zincir ve bordayla dağıtır.',
    preferredShipIds: ['frigate_royal_fortune', 'legendary_hms_prince', 'legendary_royal_sovereign'],
    synergyLabel: 'Royal Fortune, Royal Sovereign ve HMS Prince’te top dolum hızı zirveye çıkar.',
    bonuses: {
      broadsidePct: 16,
      reloadReductionPct: 16,
      chainPct: 15,
      skillCdReductionPct: 15,
    },
  },
  {
    id: 'captain_hornigold',
    name: 'Benjamin Hornigold',
    title: 'Demir Zırh & Koçbaşı Komutanı',
    cost: 1450,
    bio: 'En ağır savaş kalyonlarını ve yüzen kaleleri yöneten demir iradeli kaptan. Gövde zırhını ve koçbaşı şokunu büyütür.',
    preferredShipIds: ['galleon_spanish', 'legendary_storm_fortress', 'legendary_impoluto', 'legendary_hms_fearless'],
    synergyLabel: 'Storm Fortress, HMS Fearless ve El Impoluto’da gövde & koçbaşı +%20.',
    bonuses: {
      hpPct: 24,
      ramPct: 35,
      broadsidePct: 10,
      killHealPct: 8,
    },
  },
];

export const CREW_CATALOG: CrewMemberSpec[] = [
  // GUNNERS
  {
    id: 'crew_gunner_vasco',
    name: 'Vasco "Kıvılcım" Silva',
    role: 'gunner',
    roleLabel: 'Topçu Başı',
    cost: 0,
    specialty: 'Borda ve Ağır top hasarı +%10, top dolum süresi -%6.',
    bonuses: {
      broadsidePct: 10,
      heavyPct: 10,
      reloadReductionPct: 6,
    },
  },
  {
    id: 'crew_gunner_rodrigo',
    name: 'Rodrigo "Demir El" Perez',
    role: 'gunner',
    roleLabel: 'Topçu Başı',
    cost: 650,
    specialty: 'Ağır top ve Havan hasarı +%20, Kritik vuruş çarpanı +0.25.',
    bonuses: {
      heavyPct: 20,
      mortarPct: 20,
      critMultiplierBonus: 0.25,
      reloadReductionPct: 8,
    },
  },

  // HELMSMEN
  {
    id: 'crew_helm_anne',
    name: 'Anne Bonny',
    role: 'helmsman',
    roleLabel: 'Serdümen',
    cost: 0,
    specialty: 'Dümen dönüş çevikliği +%15, azami hız +%8.',
    bonuses: {
      speedPct: 8,
      turnPct: 15,
    },
  },
  {
    id: 'crew_helm_mary',
    name: 'Mary Read',
    role: 'helmsman',
    roleLabel: 'Serdümen',
    cost: 600,
    specialty: 'Azami hız +%16, dönüş hızı +%22 ve yetenek dolumu -%12.',
    bonuses: {
      speedPct: 16,
      turnPct: 22,
      skillCdReductionPct: 12,
    },
  },

  // QUARTERMASTERS
  {
    id: 'crew_qm_adewale',
    name: 'Adéwalé',
    role: 'quartermaster',
    roleLabel: 'Levazım & Gözcü',
    cost: 0,
    specialty: 'Zincirli gülle hasarı +%18 ve yelken yavaşlatması +2 sn.',
    bonuses: {
      chainPct: 18,
      chainSlowExtraSec: 2.0,
      goldPct: 10,
    },
  },
  {
    id: 'crew_qm_calico',
    name: 'Calico Jack Rackham',
    role: 'quartermaster',
    roleLabel: 'Levazım & Gözcü',
    cost: 700,
    specialty: 'Batırılan gemilerden +%35 daha fazla altın, tüm toplara +%8 güç.',
    bonuses: {
      goldPct: 35,
      broadsidePct: 8,
      chainSlowExtraSec: 1.5,
    },
  },

  // CARPENTERS
  {
    id: 'crew_carp_morgan',
    name: 'Usta Marangoz Morgan',
    role: 'carpenter',
    roleLabel: 'Baş Marangoz',
    cost: 0,
    specialty: 'Maksimum Gövde +%12 ve savaş dışı/içi saniyede +2.5 HP onarım.',
    bonuses: {
      hpPct: 12,
      passiveRegenPerSec: 2.5,
      lootHealBonusPct: 15,
    },
  },
  {
    id: 'crew_carp_stede',
    name: 'Demirci Stede',
    role: 'carpenter',
    roleLabel: 'Baş Marangoz',
    cost: 800,
    specialty: 'Maksimum Gövde +%22, saniyede +6 HP onarım, ganimetten +%30 tamir.',
    bonuses: {
      hpPct: 22,
      passiveRegenPerSec: 6.0,
      lootHealBonusPct: 30,
    },
  },
];

export function getCaptainById(id: string | undefined): CaptainSpec {
  return CAPTAINS_CATALOG.find((c) => c.id === id) || CAPTAINS_CATALOG[0];
}

export function getCrewById(id: string | null | undefined): CrewMemberSpec | null {
  if (!id) return null;
  return CREW_CATALOG.find((m) => m.id === id) || null;
}

export function computeCrewBonuses(
  shipId: string,
  captainId: string,
  assignedCrew: CrewAssignment
): ComputedCrewBonuses {
  const captain = getCaptainById(captainId);
  const ship = getShipById(shipId);

  let hpPct = captain.bonuses.hpPct || 0;
  let speedPct = captain.bonuses.speedPct || 0;
  let turnPct = captain.bonuses.turnPct || 0;
  let broadsidePct = captain.bonuses.broadsidePct || 0;
  let heavyPct = captain.bonuses.heavyPct || 0;
  let mortarPct = captain.bonuses.mortarPct || 0;
  let chainPct = captain.bonuses.chainPct || 0;
  let reloadRedPct = captain.bonuses.reloadReductionPct || 0;
  let skillCdRedPct = captain.bonuses.skillCdReductionPct || 0;
  let critBonus = captain.bonuses.critMultiplierBonus || 0;
  let goldPct = captain.bonuses.goldPct || 0;
  const killHealPct = captain.bonuses.killHealPct || 0;
  const braceExtraWindowSec = captain.bonuses.braceExtraWindowSec || 0;
  let ramPct = captain.bonuses.ramPct || 0;
  let passiveRegenPerSec = 0;
  let lootHealBonusPct = 0;
  let chainSlowExtraSec = 0;

  // Ship-specific Captain Synergy bonus
  const directShipMatch = captain.preferredShipIds.includes(ship.id);
  const legendaryMatch = ship.isLegendary && captain.cost >= 750;
  const synergyActive = directShipMatch || legendaryMatch;
  let synergyNote: string | null = null;

  if (directShipMatch) {
    synergyNote = `${captain.name} × ${ship.name} Özel Sinerjisi Aktif (+%12 Hasar & -%10 Dolum)`;
    broadsidePct += 12;
    heavyPct += 12;
    mortarPct += 10;
    reloadRedPct += 10;
    skillCdRedPct += 8;
  } else if (legendaryMatch) {
    synergyNote = `${captain.name} Efsanevi Gemi Komutası (+%8 Hasar & +%8 Gövde)`;
    broadsidePct += 8;
    hpPct += 8;
  }

  (['gunner', 'helmsman', 'quartermaster', 'carpenter'] as CrewRole[]).forEach((role) => {
    const member = getCrewById(assignedCrew[role]);
    if (!member) return;
    hpPct += member.bonuses.hpPct || 0;
    speedPct += member.bonuses.speedPct || 0;
    turnPct += member.bonuses.turnPct || 0;
    broadsidePct += member.bonuses.broadsidePct || 0;
    heavyPct += member.bonuses.heavyPct || 0;
    mortarPct += member.bonuses.mortarPct || 0;
    chainPct += member.bonuses.chainPct || 0;
    reloadRedPct += member.bonuses.reloadReductionPct || 0;
    skillCdRedPct += member.bonuses.skillCdReductionPct || 0;
    critBonus += member.bonuses.critMultiplierBonus || 0;
    goldPct += member.bonuses.goldPct || 0;
    passiveRegenPerSec += member.bonuses.passiveRegenPerSec || 0;
    lootHealBonusPct += member.bonuses.lootHealBonusPct || 0;
    chainSlowExtraSec += member.bonuses.chainSlowExtraSec || 0;
  });

  return {
    hpMult: 1 + hpPct / 100,
    speedMult: 1 + speedPct / 100,
    turnMult: 1 + turnPct / 100,
    broadsideMult: 1 + broadsidePct / 100,
    heavyMult: 1 + heavyPct / 100,
    mortarMult: 1 + mortarPct / 100,
    chainMult: 1 + chainPct / 100,
    reloadMult: Math.max(0.55, 1 - reloadRedPct / 100),
    skillCdMult: Math.max(0.55, 1 - skillCdRedPct / 100),
    critMultiplierBonus: critBonus,
    goldMult: 1 + goldPct / 100,
    killHealPct,
    passiveRegenPerSec,
    lootHealMult: 1 + lootHealBonusPct / 100,
    braceExtraWindowSec,
    chainSlowExtraSec,
    ramMult: 1 + ramPct / 100,
    synergyActive,
    synergyNote,
  };
}
