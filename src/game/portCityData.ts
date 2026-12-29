export type TradeGoodId = 'rum' | 'spices' | 'cloth';

export interface TradeGoodDef {
  id: TradeGoodId;
  name: string;
  desc: string;
  basePrice: number;
}

export const TRADE_GOODS: TradeGoodDef[] = [
  {
    id: 'rum',
    name: 'Karayip Romu',
    desc: 'Şeker kamışı fıçılarında yıllandırılmış sıcak liman içkisi.',
    basePrice: 120,
  },
  {
    id: 'spices',
    name: 'Egzotik Baharat',
    desc: 'Tarçın, karanfil ve kakule dolu mühürlü tüccar sandıkları.',
    basePrice: 210,
  },
  {
    id: 'cloth',
    name: 'İpek & Kumaş',
    desc: 'Kraliyet terzilerinin aradığı ince dokuma kumaş topları.',
    basePrice: 165,
  },
];

export const LOOT_CRATE_SELL_PRICE = 320;
export const SAFE_HARBOR_RADIUS = 60;
export const DOCKING_RING_RADIUS = 44;
export const TAVERN_MORALE_COST = 180;

export interface PortCityDef {
  id: 'port_royal' | 'tortuga' | 'havana';
  name: string;
  subtitle: string;
  islandX: number;
  islandZ: number;
  islandRadius: number;
  islandPeak: number;
  islandSeed: number;
  /** Exact world angle facing seaward cove matching worldBuilder.ts */
  harborAngle: number;
  /** Pier tip / docking ring center in world coordinates */
  dockX: number;
  dockZ: number;
  /** Shore quay point where piers & warehouses begin */
  shoreX: number;
  shoreZ: number;
  themeColor: string;
  bannerBg: string;
  wallColorHex: number;
  roofColorHex: number;
  accentColorHex: number;
  /** Per-port market price multipliers for arbitrage trading */
  priceMult: Record<TradeGoodId, number>;
}

function makePortDef(
  cfg: Omit<PortCityDef, 'harborAngle' | 'dockX' | 'dockZ' | 'shoreX' | 'shoreZ'>
): PortCityDef {
  const harborAngle = cfg.islandSeed * 1.3;
  const hDirX = Math.sin(harborAngle);
  const hDirZ = Math.cos(harborAngle);
  const shoreDist = cfg.islandRadius * 0.86;
  const dockDist = cfg.islandRadius * 1.36;
  return {
    ...cfg,
    harborAngle,
    shoreX: cfg.islandX + hDirX * shoreDist,
    shoreZ: cfg.islandZ + hDirZ * shoreDist,
    dockX: cfg.islandX + hDirX * dockDist,
    dockZ: cfg.islandZ + hDirZ * dockDist,
  };
}

export const PORT_CITIES: PortCityDef[] = [
  makePortDef({
    id: 'port_royal',
    name: 'Port Royal',
    subtitle: 'Kraliyet Ticaret Limanı',
    islandX: -2300,
    islandZ: 2350,
    islandRadius: 60,
    islandPeak: 28,
    islandSeed: 41.2,
    themeColor: '#f59e0b',
    bannerBg: '#1c1917',
    wallColorHex: 0xf4ead8,
    roofColorHex: 0xa63f2a,
    accentColorHex: 0xd9a441,
    priceMult: {
      rum: 0.78, // Buy rum cheap here
      spices: 1.28, // Sell spices high here
      cloth: 1.0,
    },
  }),
  makePortDef({
    id: 'tortuga',
    name: 'Tortuga Koyu',
    subtitle: 'Özgür Korsanlar Sığınağı',
    islandX: 2550,
    islandZ: -2450,
    islandRadius: 62,
    islandPeak: 31,
    islandSeed: 4.27,
    themeColor: '#14b8a6',
    bannerBg: '#0b1b24',
    wallColorHex: 0xe6d6be,
    roofColorHex: 0x8f3728,
    accentColorHex: 0x2dd4bf,
    priceMult: {
      rum: 1.26, // Sell rum high here
      spices: 0.8, // Buy spices cheap here
      cloth: 1.14,
    },
  }),
  makePortDef({
    id: 'havana',
    name: 'Havana Kalesi',
    subtitle: 'İspanyol Altın Kalesi',
    islandX: -3800,
    islandZ: -2600,
    islandRadius: 68,
    islandPeak: 36,
    islandSeed: 7.44,
    themeColor: '#f97316',
    bannerBg: '#1f120d',
    wallColorHex: 0xf2e3cb,
    roofColorHex: 0xb2442c,
    accentColorHex: 0xfbbf24,
    priceMult: {
      rum: 1.06,
      spices: 1.18,
      cloth: 0.76, // Buy cloth cheap here
    },
  }),
];

export function getPortCityById(id: string): PortCityDef | undefined {
  return PORT_CITIES.find((p) => p.id === id);
}

export function getTradePrice(port: PortCityDef, goodId: TradeGoodId, mode: 'buy' | 'sell'): number {
  const def = TRADE_GOODS.find((g) => g.id === goodId);
  if (!def) return 100;
  const base = def.basePrice * port.priceMult[goodId];
  return Math.round(mode === 'buy' ? base : base * 0.94);
}

export interface BountyContractDef {
  id: string;
  targetName: string;
  shipClassId: string;
  desc: string;
  rewardGold: number;
  hpScale: number;
}

export const BOUNTY_CONTRACTS: BountyContractDef[] = [
  {
    id: 'bounty_red_ghost',
    targetName: 'Kızıl Hayalet (Aranan)',
    shipClassId: 'brig_sea_hound',
    desc: 'Ticaret yollarını yağmalayan hızlı korsan brigini batır.',
    rewardGold: 950,
    hpScale: 1.35,
  },
  {
    id: 'bounty_iron_baron',
    targetName: 'Demir Baron Fırkateyni',
    shipClassId: 'frigate_queen_anne',
    desc: 'Liman açıklarında pusu kuran ağır zırhlı firkateyni yok et.',
    rewardGold: 1550,
    hpScale: 1.55,
  },
  {
    id: 'bounty_gold_vulture',
    targetName: 'Altın Akbaba Kalyonu',
    shipClassId: 'galleon_el_impoluto',
    desc: 'Hazine sandıklarıyla yüklü efsanevi kaçakçı kalyonunu avla.',
    rewardGold: 2250,
    hpScale: 1.75,
  },
];

export function getBountyById(id: string): BountyContractDef | undefined {
  return BOUNTY_CONTRACTS.find((b) => b.id === id);
}
