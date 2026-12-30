import { HullStyleId, SailColorId } from './customizationData';

export type LegendaryArchetype = 'impoluto' | 'dama_negra' | 'hms_prince' | 'twins';

export interface LegendaryShipDef {
  id: string;
  name: string;
  archetype: LegendaryArchetype;
  cornerLabel: string;
  cornerX: number;
  cornerZ: number;
  subtitle: string;
  mechanicHint: string;
  theme: 'crimson_gold' | 'obsidian' | 'ghost_green' | 'leviathan';
  shipIds: string[];
  scale: number;
  hpMult: number;
  rewardGold: number;
  rewardInfamy: number;
  rewardHull: HullStyleId;
  rewardSail: SailColorId;
}

export const LEGENDARY_SHIPS: LegendaryShipDef[] = [
  {
    id: 'leg_impoluto',
    name: 'El Impoluto',
    archetype: 'impoluto',
    cornerLabel: 'Kuzeybatı',
    cornerX: -8200,
    cornerZ: -8200,
    subtitle: 'Efsanevi · Demir Koçbaşı Kalyonu',
    mechanicHint: 'Hızlı Koçbaşı Hücumu — Yandan Kaçın!',
    theme: 'crimson_gold',
    shipIds: ['legendary_impoluto'],
    scale: 2.5,
    hpMult: 2.4,
    rewardGold: 5500,
    rewardInfamy: 1200,
    rewardHull: 'el_impoluto_iron',
    rewardSail: 'impoluto_blood',
  },
  {
    id: 'leg_dama_negra',
    name: 'La Dama Negra',
    archetype: 'dama_negra',
    cornerLabel: 'Kuzeydoğu',
    cornerX: 8200,
    cornerZ: -8200,
    subtitle: 'Efsanevi · Ağır Zırhlı Kale Gemisi',
    mechanicHint: 'Zırhlı Gövde — Sadece Kıçtan Vur!',
    theme: 'obsidian',
    shipIds: ['legendary_dama_negra'],
    scale: 2.5,
    hpMult: 2.5,
    rewardGold: 6000,
    rewardInfamy: 1400,
    rewardHull: 'dama_negra_obsidian',
    rewardSail: 'dama_negra_gold',
  },
  {
    id: 'leg_hms_prince',
    name: 'HMS Prince',
    archetype: 'hms_prince',
    cornerLabel: 'Güneybatı',
    cornerX: -8200,
    cornerZ: 8200,
    subtitle: 'Efsanevi · Sis & Havan Kalyonu',
    mechanicHint: 'Sis İçinde Gizlenir — Yoğun Havan Yağmuru!',
    theme: 'ghost_green',
    shipIds: ['legendary_hms_prince'],
    scale: 2.5,
    hpMult: 2.35,
    rewardGold: 6500,
    rewardInfamy: 1500,
    rewardHull: 'hms_prince_royal',
    rewardSail: 'hms_prince_mist',
  },
  {
    id: 'leg_twins',
    name: 'HMS Fearless & Royal Sovereign',
    archetype: 'twins',
    cornerLabel: 'Güneydoğu',
    cornerX: 8200,
    cornerZ: 8200,
    subtitle: 'Efsanevi · HMS Fearless & Royal Sovereign',
    mechanicHint: 'Biri Batınca Diğeri Alevli Güllelerle Hızlanır!',
    theme: 'leviathan',
    shipIds: ['legendary_hms_fearless', 'legendary_royal_sovereign'],
    scale: 2.5,
    hpMult: 1.75,
    rewardGold: 7500,
    rewardInfamy: 1800,
    rewardHull: 'twins_inferno',
    rewardSail: 'twins_flame',
  },
];

export function getLegendaryById(id: string): LegendaryShipDef | undefined {
  return LEGENDARY_SHIPS.find((l) => l.id === id);
}

export interface LegendaryMarkerHud {
  id: string;
  name: string;
  archetype: LegendaryArchetype;
  cornerLabel: string;
  x: number;
  z: number;
  defeated: boolean;
  active: boolean;
  hpRatio: number;
  respawnLeftSec?: number;
}
