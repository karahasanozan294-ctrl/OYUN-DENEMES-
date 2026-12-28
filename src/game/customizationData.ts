export type HullStyleId =
  | 'classic'
  | 'black_crimson'
  | 'royal_navy'
  | 'ivory_galleon'
  | 'el_impoluto_iron'
  | 'dama_negra_obsidian'
  | 'hms_prince_royal'
  | 'twins_inferno';
export type SailColorId =
  | 'default'
  | 'linen'
  | 'crimson'
  | 'midnight'
  | 'impoluto_blood'
  | 'dama_negra_gold'
  | 'hms_prince_mist'
  | 'twins_flame';
export type SailEmblemId = 'default' | 'skull' | 'kraken' | 'compass' | 'crown';
export type FigureheadId = 'default' | 'eagle' | 'mermaid' | 'dragon' | 'skull';

export interface ShipCustomization {
  hullStyle: HullStyleId;
  sailColor: SailColorId;
  sailEmblem: SailEmblemId;
  figurehead: FigureheadId;
}

export interface OwnedCosmetics {
  hullStyles: HullStyleId[];
  sailColors: SailColorId[];
  sailEmblems: SailEmblemId[];
  figureheads: FigureheadId[];
}

export interface HullStyleSpec {
  id: HullStyleId;
  label: string;
  subtitle: string;
  cost: number;
  swatchPrimary: string;
  swatchStripe: string;
  trimHex: number;
  lockedByLegendary?: string;
}

export interface SailColorSpec {
  id: SailColorId;
  label: string;
  cost: number;
  hex: number;
  swatchHex: string;
  defaultEmblemHex: number;
  lockedByLegendary?: string;
}

export interface SailEmblemSpec {
  id: SailEmblemId;
  label: string;
  cost: number;
}

export interface FigureheadSpec {
  id: FigureheadId;
  label: string;
  subtitle: string;
  cost: number;
}

export const HULL_STYLES: HullStyleSpec[] = [
  {
    id: 'classic',
    label: 'Koyu Meşe & Altın',
    subtitle: 'Klasik korsan kaplaması',
    cost: 0,
    swatchPrimary: '#3e2718',
    swatchStripe: '#b48332',
    trimHex: 0xb6852f,
  },
  {
    id: 'black_crimson',
    label: 'Karayip Korsanı',
    subtitle: 'Kömür siyahı & kızıl şerit',
    cost: 450,
    swatchPrimary: '#141315',
    swatchStripe: '#991b1b',
    trimHex: 0xb83028,
  },
  {
    id: 'royal_navy',
    label: 'Kraliyet Donanması',
    subtitle: 'Lacivert & beyaz borda',
    cost: 550,
    swatchPrimary: '#15253f',
    swatchStripe: '#dfd8c8',
    trimHex: 0xc29944,
  },
  {
    id: 'ivory_galleon',
    label: 'Fildişi Kalyon',
    subtitle: 'Eskitme fildişi & bronz',
    cost: 650,
    swatchPrimary: '#cfc4aa',
    swatchStripe: '#7d5724',
    trimHex: 0xcaa047,
  },
  {
    id: 'el_impoluto_iron',
    label: 'El Impoluto Zırhı',
    subtitle: 'Efsanevi kömür demir & kan kırmızısı',
    cost: 0,
    swatchPrimary: '#181416',
    swatchStripe: '#a61c1c',
    trimHex: 0xb92b27,
    lockedByLegendary: 'El Impoluto',
  },
  {
    id: 'dama_negra_obsidian',
    label: 'La Dama Negra',
    subtitle: 'Efsanevi obsidyen & eskitme altın',
    cost: 0,
    swatchPrimary: '#111216',
    swatchStripe: '#c49635',
    trimHex: 0xc49635,
    lockedByLegendary: 'La Dama Negra',
  },
  {
    id: 'hms_prince_royal',
    label: 'HMS Prince Kraliyet',
    subtitle: 'Efsanevi sis mavisi & zümrüt altın',
    cost: 0,
    swatchPrimary: '#132431',
    swatchStripe: '#3a7a6a',
    trimHex: 0xd1a954,
    lockedByLegendary: 'HMS Prince',
  },
  {
    id: 'twins_inferno',
    label: 'İkizler Cehennem Zırhı',
    subtitle: 'Efsanevi yanık çelik & kor turuncu',
    cost: 0,
    swatchPrimary: '#1b1412',
    swatchStripe: '#d9480f',
    trimHex: 0xe8590c,
    lockedByLegendary: 'İkiz Gemiler',
  },
];

export const SAIL_COLORS: SailColorSpec[] = [
  {
    id: 'default',
    label: 'Özgün Renk',
    cost: 0,
    hex: 0xc4b596,
    swatchHex: '#a59272',
    defaultEmblemHex: 0x1a1715,
  },
  {
    id: 'linen',
    label: 'Keten Krem',
    cost: 220,
    hex: 0xd0c4a8,
    swatchHex: '#d0c4a8',
    defaultEmblemHex: 0x261d17,
  },
  {
    id: 'crimson',
    label: 'Kan Kırmızısı',
    cost: 340,
    hex: 0x7c1d1d,
    swatchHex: '#7c1d1d',
    defaultEmblemHex: 0xd4a442,
  },
  {
    id: 'midnight',
    label: 'Gece Siyahı',
    cost: 380,
    hex: 0x1a1b21,
    swatchHex: '#1a1b21',
    defaultEmblemHex: 0xd8b154,
  },
  {
    id: 'impoluto_blood',
    label: 'Impoluto Kızılı',
    cost: 0,
    hex: 0x6b1111,
    swatchHex: '#6b1111',
    defaultEmblemHex: 0xe0b24c,
    lockedByLegendary: 'El Impoluto',
  },
  {
    id: 'dama_negra_gold',
    label: 'Dama Altın Siyahı',
    cost: 0,
    hex: 0x171514,
    swatchHex: '#231c15',
    defaultEmblemHex: 0xd8aa3e,
    lockedByLegendary: 'La Dama Negra',
  },
  {
    id: 'hms_prince_mist',
    label: 'Prens Hayalet Sisi',
    cost: 0,
    hex: 0x5c7f7c,
    swatchHex: '#5c7f7c',
    defaultEmblemHex: 0xeef7f5,
    lockedByLegendary: 'HMS Prince',
  },
  {
    id: 'twins_flame',
    label: 'İkizler Alev Yelkeni',
    cost: 0,
    hex: 0x8f2d14,
    swatchHex: '#b83c17',
    defaultEmblemHex: 0xffd166,
    lockedByLegendary: 'İkiz Gemiler',
  },
];

export const SAIL_EMBLEMS: SailEmblemSpec[] = [
  { id: 'default', label: 'Özgün Arma', cost: 0 },
  { id: 'skull', label: 'Kurukafa & Kılıç', cost: 260 },
  { id: 'kraken', label: 'Kraken', cost: 420 },
  { id: 'compass', label: 'Altın Pusula', cost: 360 },
  { id: 'crown', label: 'Kraliyet Tacı', cost: 320 },
];

export const FIGUREHEAD_STYLES: FigureheadSpec[] = [
  { id: 'default', label: 'Özgün Heykel', subtitle: 'Geminin kendi pruvası', cost: 0 },
  { id: 'eagle', label: 'Kartal', subtitle: 'Kanatlı altın kartal', cost: 420 },
  { id: 'mermaid', label: 'Deniz Kızı', subtitle: 'Yaldızlı deniz efsanesi', cost: 480 },
  { id: 'dragon', label: 'Ejderha Başı', subtitle: 'Boynuzlu alev ejderi', cost: 580 },
  { id: 'skull', label: 'Kuru Kafa', subtitle: 'Taçlı korsan başı', cost: 450 },
];

export const DEFAULT_SHIP_CUSTOMIZATION: ShipCustomization = {
  hullStyle: 'classic',
  sailColor: 'default',
  sailEmblem: 'default',
  figurehead: 'default',
};

export const DEFAULT_OWNED_COSMETICS: OwnedCosmetics = {
  hullStyles: ['classic'],
  sailColors: ['default'],
  sailEmblems: ['default'],
  figureheads: ['default'],
};

export function normalizeCustomization(
  input?: Partial<ShipCustomization> | null
): ShipCustomization {
  return {
    hullStyle: HULL_STYLES.some((h) => h.id === input?.hullStyle)
      ? (input!.hullStyle as HullStyleId)
      : 'classic',
    sailColor: SAIL_COLORS.some((c) => c.id === input?.sailColor)
      ? (input!.sailColor as SailColorId)
      : 'default',
    sailEmblem: SAIL_EMBLEMS.some((e) => e.id === input?.sailEmblem)
      ? (input!.sailEmblem as SailEmblemId)
      : 'default',
    figurehead: FIGUREHEAD_STYLES.some((f) => f.id === input?.figurehead)
      ? (input!.figurehead as FigureheadId)
      : 'default',
  };
}
