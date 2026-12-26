export type FleetOrderMode = 'follow' | 'attack';

export interface AlliedShipSpec {
  id: string;
  baseShipId: string;
  name: string;
  roleLabel: string;
  desc: string;
  cost: number;
  hpMult: number;
  dmgMult: number;
  speedMult: number;
  hullColor: number;
  trimColor: number;
  sailColor: number;
  emblemColor: number;
}

export const MAX_ALLIED_FLEET = 3;

export const ALLIED_FLEET_CATALOG: AlliedShipSpec[] = [
  {
    id: 'ally_schooner',
    baseShipId: 'schooner_labuse',
    name: 'Hızlı Gulet "Şahin"',
    roleLabel: 'Çevik Eskort',
    desc: 'Yüksek hızıyla kanatları korur, hızlı borda atışlarıyla düşmanları yıpratır.',
    cost: 1200,
    hpMult: 0.78,
    dmgMult: 0.72,
    speedMult: 1.08,
    hullColor: 0x1e3a4c,
    trimColor: 0x38bdf8,
    sailColor: 0xd6e2ec,
    emblemColor: 0x0ea5e9,
  },
  {
    id: 'ally_brig',
    baseShipId: 'brig_jackdaw',
    name: 'Savaş Brigi "Gümüş Kılıç"',
    roleLabel: 'Dengeli Koruyucu',
    desc: 'Güçlü borda topları ve sağlam meşe gövdesiyle V formasyonunun belkemiği.',
    cost: 2400,
    hpMult: 0.95,
    dmgMult: 0.88,
    speedMult: 1.02,
    hullColor: 0x1f3645,
    trimColor: 0x2dd4bf,
    sailColor: 0xd1dbd9,
    emblemColor: 0x0f766e,
  },
  {
    id: 'ally_frigate',
    baseShipId: 'frigate_queen_anne',
    name: 'Zırhlı Fırkateyn "Demir Yele"',
    roleLabel: 'Ağır Destek',
    desc: 'Çift katlı zırhı ve uzun menzilli bataryalarıyla patron gemilerine karşı koyar.',
    cost: 3900,
    hpMult: 1.12,
    dmgMult: 1.04,
    speedMult: 0.96,
    hullColor: 0x172b3d,
    trimColor: 0x60a5fa,
    sailColor: 0xc9d7e3,
    emblemColor: 0x1d4ed8,
  },
  {
    id: 'ally_galleon',
    baseShipId: 'galleon_el_impoluto',
    name: 'Kraliyet Kalyonu "Altın Ejder"',
    roleLabel: 'Filo Sancaktarı',
    desc: 'Ağır salvo gücü ve yüksek dayanıklılığıyla denizlerin en güçlü müttefik gemisi.',
    cost: 5800,
    hpMult: 1.25,
    dmgMult: 1.18,
    speedMult: 0.92,
    hullColor: 0x1b3048,
    trimColor: 0xfbbf24,
    sailColor: 0xe3dac4,
    emblemColor: 0x0284c7,
  },
];

export function getAlliedShipById(id: string): AlliedShipSpec | undefined {
  return ALLIED_FLEET_CATALOG.find((a) => a.id === id);
}

// ---------------------------------------------------------------------------
// Wave & Boss Progression
// ---------------------------------------------------------------------------

export interface WaveBossProfile {
  id: string;
  name: string;
  subtitle: string;
  baseShipId: string;
  theme: 'crimson_gold' | 'leviathan' | 'ghost_green';
  hullColor: number;
  trimColor: number;
  sailColor: number;
  emblemColor: number;
  emblemSymbol: 'skull' | 'crown' | 'cross' | 'sun' | 'blade';
  scale: number;
}

export const WAVE_BOSS_PROFILES: WaveBossProfile[] = [
  {
    id: 'boss_blackbeard',
    name: "Kızıl Sakal'ın İntikamı",
    subtitle: 'Efsanevi Korsan Kalyonu',
    baseShipId: 'legendary_royal_sovereign',
    theme: 'crimson_gold',
    hullColor: 0x141112,
    trimColor: 0xdc2626,
    sailColor: 0x261415,
    emblemColor: 0xfbbf24,
    emblemSymbol: 'skull',
    scale: 1.5,
  },
  {
    id: 'boss_leviathan',
    name: 'Kraliyet Zırhlısı Leviathan',
    subtitle: 'Denizlerin Demir Kalesi',
    baseShipId: 'legendary_el_impoluto',
    theme: 'leviathan',
    hullColor: 0x0d1522,
    trimColor: 0xf59e0b,
    sailColor: 0x17202c,
    emblemColor: 0xfde68a,
    emblemSymbol: 'crown',
    scale: 1.5,
  },
  {
    id: 'boss_dutchman',
    name: 'Uçan Hollandalı',
    subtitle: 'Lanetli Hayalet Kalyon',
    baseShipId: 'legendary_hms_prince',
    theme: 'ghost_green',
    hullColor: 0x0b2622,
    trimColor: 0x34d399,
    sailColor: 0x15443a,
    emblemColor: 0x6ee7b7,
    emblemSymbol: 'cross',
    scale: 1.5,
  },
];

export interface WaveBlueprint {
  wave: number;
  title: string;
  isBossWave: boolean;
  boss: WaveBossProfile | null;
  escortShipIds: string[];
  hpScale: number;
  forceNight: boolean;
  forceStorm: boolean;
}

export function buildWaveBlueprint(waveNum: number, isLowSpec: boolean): WaveBlueprint {
  const wave = Math.max(1, Math.floor(waveNum));
  const isBossWave = wave % 3 === 0;
  const hpScale = 1 + (wave - 1) * 0.14;
  const maxEscorts = isLowSpec ? 3 : 4;

  if (isBossWave) {
    const bossIndex = (Math.floor(wave / 3) - 1) % WAVE_BOSS_PROFILES.length;
    const boss = WAVE_BOSS_PROFILES[bossIndex];
    const escortCount = Math.min(isLowSpec ? 1 : 2, Math.floor(wave / 3));
    const escorts: string[] = [];
    for (let i = 0; i < escortCount; i++) {
      escorts.push(wave >= 6 ? 'frigate_queen_anne' : 'brig_jackdaw');
    }
    return {
      wave,
      title: `DALGA ${wave}: ${boss.name} Belirdi!`,
      isBossWave: true,
      boss,
      escortShipIds: escorts,
      hpScale: 1 + (wave - 3) * 0.18,
      forceNight: boss.theme === 'ghost_green',
      forceStorm: boss.theme === 'crimson_gold' || boss.theme === 'ghost_green',
    };
  }

  const count = Math.min(maxEscorts, 2 + Math.floor((wave - 1) / 2));
  const pools: Record<'early' | 'mid' | 'late', string[]> = {
    early: ['schooner_black_dragon', 'schooner_labuse', 'brig_jackdaw'],
    mid: ['brig_jackdaw', 'brig_sea_hound', 'frigate_queen_anne'],
    late: ['frigate_queen_anne', 'frigate_interceptor', 'galleon_el_impoluto'],
  };
  const tier = wave <= 2 ? 'early' : wave <= 5 ? 'mid' : 'late';
  const pool = pools[tier];
  const escorts: string[] = [];
  for (let i = 0; i < count; i++) {
    escorts.push(pool[i % pool.length]);
  }

  const waveTitles = [
    'Kaçakçı Filosu Yaklaşıyor',
    'Kraliyet Devriyesi Yaklaşıyor',
    'Korsan Avcıları Ufukta',
    'Altın Konvoy Muhafızları',
    'Demir Donanma Taarruzu',
  ];
  const subtitle = waveTitles[(wave - 1) % waveTitles.length];

  return {
    wave,
    title: `DALGA ${wave}: ${subtitle}`,
    isBossWave: false,
    boss: null,
    escortShipIds: escorts,
    hpScale,
    forceNight: wave % 4 === 0,
    forceStorm: wave >= 5 && wave % 5 === 0,
  };
}

// ---------------------------------------------------------------------------
// Dynamic Side Quests
// ---------------------------------------------------------------------------

export type SideQuestKind = 'sink_enemies' | 'chain_shred' | 'collect_loot' | 'destroy_boss';

export interface SideQuestDef {
  id: SideQuestKind;
  title: string;
  target: number;
  rewardGold: number;
}

export const SIDE_QUEST_CATALOG: SideQuestDef[] = [
  {
    id: 'sink_enemies',
    title: '3 Düşman Gemisi Batır',
    target: 3,
    rewardGold: 650,
  },
  {
    id: 'chain_shred',
    title: 'Zincir Saldırısı ile Rakip Yelkeni Parçala',
    target: 1,
    rewardGold: 450,
  },
  {
    id: 'collect_loot',
    title: '5 Yüzen Ganimet Sandığı Topla',
    target: 5,
    rewardGold: 550,
  },
  {
    id: 'destroy_boss',
    title: 'Patron Gemisini Yok Et',
    target: 1,
    rewardGold: 1200,
  },
];

export function getSideQuestDef(id: SideQuestKind): SideQuestDef {
  return SIDE_QUEST_CATALOG.find((q) => q.id === id) || SIDE_QUEST_CATALOG[0];
}

export function pickNextSideQuest(prevId: SideQuestKind, currentWave: number): SideQuestDef {
  // Prioritize Boss quest when close to a boss wave
  if (currentWave % 3 === 0 && prevId !== 'destroy_boss') {
    return getSideQuestDef('destroy_boss');
  }
  const order: SideQuestKind[] = ['sink_enemies', 'chain_shred', 'collect_loot', 'destroy_boss'];
  const idx = order.indexOf(prevId);
  return getSideQuestDef(order[(idx + 1) % order.length]);
}
