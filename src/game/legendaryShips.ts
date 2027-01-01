import { HullStyleId, SailColorId } from './customizationData';

export type LegendaryArchetype =
  | 'impoluto'
  | 'dama_negra'
  | 'hms_prince'
  | 'twins'
  | 'storm_fortress'
  | 'devils_due'
  | 'emperor';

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
  {
    id: 'leg_storm_fortress',
    name: 'Storm Fortress',
    archetype: 'storm_fortress',
    cornerLabel: 'Kuzey (AC Rogue)',
    cornerX: 0,
    cornerZ: -8600,
    subtitle: 'AC Rogue Efsanesi · Zırhlı Savaş Kalesi',
    mechanicHint: 'Yan/Ön Zırhlı — Kıçtan Vur! 3’lü Salvo + Ateş Havanı + Muhafızlar!',
    theme: 'crimson_gold',
    shipIds: ['legendary_storm_fortress'],
    scale: 2.6,
    hpMult: 2.7,
    rewardGold: 9000,
    rewardInfamy: 2200,
    rewardHull: 'el_impoluto_iron',
    rewardSail: 'impoluto_blood',
  },
  {
    id: 'leg_rogue_armada',
    name: 'Couronne & Formidable',
    archetype: 'twins',
    cornerLabel: 'Batı (AC Rogue)',
    cornerX: -8600,
    cornerZ: 0,
    subtitle: 'AC Rogue Efsanesi · İkiz Kraliyet Armadası',
    mechanicHint: 'Kıskaç Çapraz Ateşi — Biri Batınca Öfke Patlar!',
    theme: 'obsidian',
    shipIds: ['legendary_couronne', 'legendary_formidable'],
    scale: 2.45,
    hpMult: 1.8,
    rewardGold: 8200,
    rewardInfamy: 1950,
    rewardHull: 'royal_navy',
    rewardSail: 'twins_flame',
  },
  {
    id: 'leg_devils_due',
    name: "The Devil's Due",
    archetype: 'devils_due',
    cornerLabel: 'Doğu (AC Pirates)',
    cornerX: 8600,
    cornerZ: 0,
    subtitle: 'AC Pirates Zirve · Ship of the Line',
    mechanicHint: 'Çelik Hilal Orak Koçbaşı + Ağır Top Salvosu!',
    theme: 'crimson_gold',
    shipIds: ['legendary_devils_due'],
    scale: 2.55,
    hpMult: 2.65,
    rewardGold: 9500,
    rewardInfamy: 2300,
    rewardHull: 'black_crimson',
    rewardSail: 'crimson',
  },
  {
    id: 'leg_emperor',
    name: 'The Emperor of the Seas',
    archetype: 'emperor',
    cornerLabel: 'Güney (AC Pirates)',
    cornerX: 0,
    cornerZ: 8600,
    subtitle: 'AC Pirates Zirve · Ship of the Line',
    mechanicHint: 'İmparator Yaylımı + Yıldız Yağmuru Havanı!',
    theme: 'leviathan',
    shipIds: ['legendary_emperor'],
    scale: 2.6,
    hpMult: 2.75,
    rewardGold: 10500,
    rewardInfamy: 2500,
    rewardHull: 'royal_navy',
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
