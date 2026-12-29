export type GraphicsApiMode = 'auto' | 'd3d11' | 'vulkan' | 'gl';
export type AntiAliasingMode = 'off' | 'fxaa' | 'msaa_fxaa';
export type AnisotropyLevel = 1 | 4 | 8 | 16;
export type OceanDetailLevel = 'standard' | 'high' | 'resynced';
export type FpsCapOption = 0 | 30 | 60 | 120 | 144;
export type DesktopDisplayMode = 'fullscreen' | 'borderless' | 'windowed';

export type GpuVendorFamily = 'nvidia' | 'amd' | 'intel' | 'apple' | 'software' | 'unknown';
export type NvidiaGpuTier =
  | 'none'
  | 'rtx50'
  | 'rtx40'
  | 'rtx30'
  | 'rtx20'
  | 'gtx16'
  | 'gtx10'
  | 'gtx_legacy'
  | 'quadro_mx';

export type AmdGpuTier =
  | 'none'
  | 'rx9000'
  | 'rx7000'
  | 'rx6000'
  | 'rx5000'
  | 'rx_vega_polaris'
  | 'radeon_apu'
  | 'radeon_legacy';

export type IntelGpuTier = 'none' | 'arc' | 'iris_uhd';
export type CpuVendorFamily = 'intel' | 'amd' | 'arm' | 'apple' | 'unknown';

export interface DesktopGpuDeviceInfo {
  vendorId?: number;
  deviceId?: number;
  description?: string;
  driverVendor?: string;
  driverVersion?: string;
  active?: boolean;
}

export interface DesktopCpuInfo {
  model: string;
  cores: number;
  speedMhz: number;
  ramGb: number;
  osRelease?: string;
}

export interface DesktopSystemGpuInfo {
  gpus: DesktopGpuDeviceInfo[];
  cpu?: DesktopCpuInfo;
  featureStatus?: Record<string, string>;
  activeApi?: GraphicsApiMode;
  platform?: string;
  arch?: string;
}

export interface DesktopGraphicsConfig {
  graphicsApi: GraphicsApiMode;
  vsync: boolean;
  fpsCap: FpsCapOption;
  displayMode: DesktopDisplayMode;
}

export interface KarayipDesktopBridge {
  isDesktop: boolean;
  platform: string;
  arch?: string;
  getConfig: () => Promise<DesktopGraphicsConfig>;
  saveConfig: (config: DesktopGraphicsConfig) => Promise<void>;
  applyDisplayMode: (mode: DesktopDisplayMode) => Promise<void>;
  relaunchWithGraphics: (config: DesktopGraphicsConfig) => Promise<void>;
  getSystemGpuInfo: () => Promise<DesktopSystemGpuInfo>;
}

declare global {
  interface Window {
    karayipDesktop?: KarayipDesktopBridge;
  }
}

export interface DetectedGpuProfile {
  vendorFamily: GpuVendorFamily;
  vendorLabel: string;
  gpuModel: string;
  rawRenderer: string;
  activeBackend: 'DirectX 11/12 (ANGLE)' | 'Vulkan API (ANGLE)' | 'OpenGL' | 'WebGL 2';
  nvidiaTier: NvidiaGpuTier;
  amdTier: AmdGpuTier;
  intelTier: IntelGpuTier;
  maxAnisotropy: number;
  maxSamples: number;
  maxTextureSize: number;
  isDesktopWin11: boolean;
  recommendedPreset: 'resynced' | 'ultra' | 'high' | 'medium';
  recommendedAa: AntiAliasingMode;
  recommendedAnisotropy: AnisotropyLevel;
  recommendedOceanDetail: OceanDetailLevel;
}

export interface DetectedCpuProfile {
  vendorFamily: CpuVendorFamily;
  vendorLabel: string;
  modelLabel: string;
  archLabel: string;
  cores: number;
  speedMhz: number;
  ramGb: number;
  isLowCoreCpu: boolean;
  compatibilityNote: string;
}

export function isDesktopApp(): boolean {
  return typeof window !== 'undefined' && Boolean(window.karayipDesktop?.isDesktop);
}

export function parseRendererModel(rawRenderer: string): {
  vendorFamily: GpuVendorFamily;
  vendorLabel: string;
  gpuModel: string;
  activeBackend: DetectedGpuProfile['activeBackend'];
  nvidiaTier: NvidiaGpuTier;
  amdTier: AmdGpuTier;
  intelTier: IntelGpuTier;
} {
  const raw = (rawRenderer || '').trim();
  const lower = raw.toLowerCase();

  let activeBackend: DetectedGpuProfile['activeBackend'] = 'WebGL 2';
  if (lower.includes('vulkan')) {
    activeBackend = 'Vulkan API (ANGLE)';
  } else if (lower.includes('direct3d') || lower.includes('d3d11') || lower.includes('d3d12')) {
    activeBackend = 'DirectX 11/12 (ANGLE)';
  } else if (lower.includes('opengl')) {
    activeBackend = 'OpenGL';
  }

  // Extract clean device model inside "ANGLE (Vendor, Device Model (0x...), Direct3D11...)"
  let cleaned = raw;
  const angleMatch = raw.match(/ANGLE\s*\(([^)]+)\)/i);
  if (angleMatch?.[1]) {
    const parts = angleMatch[1].split(',').map((s) => s.trim());
    if (parts.length >= 2) {
      cleaned = parts[1]
        .replace(/\s*\(0x[0-9a-f]+\).*/i, '')
        .replace(/\s+Direct3D.*$/i, '')
        .replace(/\s+vs_\d+.*$/i, '')
        .trim();
    }
  }
  cleaned = cleaned
    .replace(/\s*\(0x[0-9a-f]+\)/gi, '')
    .replace(/\s+Direct3D\d*\s*vs_\d+_\d+\s*ps_\d+_\d+/gi, '')
    .replace(/\/PCIe\/SSE2/gi, '')
    .trim();

  if (lower.includes('swiftshader') || lower.includes('llvmpipe') || lower.includes('software adapter')) {
    return {
      vendorFamily: 'software',
      vendorLabel: 'Yazılım GPU',
      gpuModel: cleaned || 'Yazılım İşleyici',
      activeBackend,
      nvidiaTier: 'none',
      amdTier: 'none',
      intelTier: 'none',
    };
  }

  if (
    lower.includes('nvidia') ||
    lower.includes('geforce') ||
    lower.includes('quadro') ||
    lower.includes('0x10de') ||
    /\b(rtx|gtx)\s*\d/i.test(lower)
  ) {
    let nvidiaTier: NvidiaGpuTier = 'gtx_legacy';
    if (/\brtx\s*50\d\d/i.test(lower)) nvidiaTier = 'rtx50';
    else if (/\brtx\s*40\d\d/i.test(lower)) nvidiaTier = 'rtx40';
    else if (/\brtx\s*30\d\d/i.test(lower)) nvidiaTier = 'rtx30';
    else if (/\brtx\s*20\d\d/i.test(lower) || /\btitan\s*rtx/i.test(lower)) nvidiaTier = 'rtx20';
    else if (/\bgtx\s*16\d\d/i.test(lower)) nvidiaTier = 'gtx16';
    else if (/\bgtx\s*10\d\d/i.test(lower) || /\btitan\s*(xp|x)\b/i.test(lower)) nvidiaTier = 'gtx10';
    else if (/\b(quadro|rtx\s*a\d+|mx\d+)\b/i.test(lower)) nvidiaTier = 'quadro_mx';

    return {
      vendorFamily: 'nvidia',
      vendorLabel: 'NVIDIA GeForce / RTX',
      gpuModel: cleaned || 'NVIDIA GPU',
      activeBackend,
      nvidiaTier,
      amdTier: 'none',
      intelTier: 'none',
    };
  }

  if (
    lower.includes('amd') ||
    lower.includes('radeon') ||
    lower.includes('ati ') ||
    lower.includes('rdna') ||
    lower.includes('firepro') ||
    lower.includes('0x1002') ||
    /\brx\s*\d{3,4}/i.test(lower)
  ) {
    let amdTier: AmdGpuTier = 'rx_vega_polaris';
    if (/\brx\s*90\d\d/i.test(lower) || /\brdna\s*4\b/i.test(lower)) {
      amdTier = 'rx9000';
    } else if (/\brx\s*7\d{3}/i.test(lower) || /\brdna\s*3\b/i.test(lower)) {
      amdTier = 'rx7000';
    } else if (/\brx\s*6\d{3}/i.test(lower) || /\brdna\s*2\b/i.test(lower)) {
      amdTier = 'rx6000';
    } else if (/\brx\s*5\d{3}/i.test(lower) || /\brdna\b/i.test(lower)) {
      amdTier = 'rx5000';
    } else if (
      /\bradeon\s*\(tm\)\s*graphics\b/i.test(lower) ||
      /\bradeon\s*(890m|880m|860m|840m|780m|760m|740m|680m|660m|610m)\b/i.test(lower) ||
      /\bvega\s*(3|6|7|8|9|10|11)\b/i.test(lower) ||
      /\bradeon\s*vega\s*\d*\s*(mobile\s*)?graphics/i.test(lower)
    ) {
      amdTier = 'radeon_apu';
    } else if (
      /\b(r9|r7|r5)\s*\d/i.test(lower) ||
      /\bradeon\s*(hd|r\d)\b/i.test(lower) ||
      /\bfirepro\b/i.test(lower)
    ) {
      amdTier = 'radeon_legacy';
    } else if (
      /\bradeon\s*vii\b/i.test(lower) ||
      /\bvega\s*(56|64|frontier)\b/i.test(lower) ||
      /\brx\s*(460|470|480|550|560|570|580|590)\b/i.test(lower) ||
      /\bradeon\s*pro\b/i.test(lower)
    ) {
      amdTier = 'rx_vega_polaris';
    }

    return {
      vendorFamily: 'amd',
      vendorLabel: 'AMD Radeon',
      gpuModel: cleaned || 'AMD Radeon GPU',
      activeBackend,
      nvidiaTier: 'none',
      amdTier,
      intelTier: 'none',
    };
  }

  if (
    lower.includes('intel') ||
    lower.includes('uhd') ||
    lower.includes('iris') ||
    lower.includes('arc ') ||
    lower.includes('0x8086')
  ) {
    const intelTier: IntelGpuTier = /\barc\b/i.test(lower) ? 'arc' : 'iris_uhd';
    return {
      vendorFamily: 'intel',
      vendorLabel: intelTier === 'arc' ? 'Intel Arc' : 'Intel Iris / UHD',
      gpuModel: cleaned || 'Intel GPU',
      activeBackend,
      nvidiaTier: 'none',
      amdTier: 'none',
      intelTier,
    };
  }

  if (lower.includes('apple')) {
    return {
      vendorFamily: 'apple',
      vendorLabel: 'Apple GPU',
      gpuModel: cleaned || 'Apple Silicon GPU',
      activeBackend,
      nvidiaTier: 'none',
      amdTier: 'none',
      intelTier: 'none',
    };
  }

  return {
    vendorFamily: 'unknown',
    vendorLabel: 'Standart GPU',
    gpuModel: cleaned || 'WebGL 2 GPU',
    activeBackend,
    nvidiaTier: 'none',
    amdTier: 'none',
    intelTier: 'none',
  };
}

export function buildDetectedGpuProfile(
  rawRenderer: string,
  maxAnisotropy: number,
  maxSamples: number,
  maxTextureSize: number
): DetectedGpuProfile {
  const parsed = parseRendererModel(rawRenderer);
  const desktopWin11 = isDesktopApp();
  const lowerModel = parsed.gpuModel.toLowerCase();

  let recommendedPreset: DetectedGpuProfile['recommendedPreset'] = 'high';
  let recommendedAa: AntiAliasingMode = 'fxaa';
  let recommendedAnisotropy: AnisotropyLevel =
    maxAnisotropy >= 16 ? 16 : maxAnisotropy >= 8 ? 8 : 4;
  let recommendedOceanDetail: OceanDetailLevel = 'high';

  if (parsed.vendorFamily === 'software') {
    recommendedPreset = 'medium';
    recommendedAa = 'off';
    recommendedAnisotropy = 1;
    recommendedOceanDetail = 'standard';
  } else if (parsed.vendorFamily === 'nvidia') {
    if (
      parsed.nvidiaTier === 'rtx50' ||
      parsed.nvidiaTier === 'rtx40' ||
      parsed.nvidiaTier === 'rtx30' ||
      parsed.nvidiaTier === 'rtx20'
    ) {
      recommendedPreset = 'resynced';
      recommendedAa = maxSamples >= 4 ? 'msaa_fxaa' : 'fxaa';
      recommendedAnisotropy = maxAnisotropy >= 16 ? 16 : 8;
      recommendedOceanDetail = 'resynced';
    } else if (parsed.nvidiaTier === 'gtx16' || parsed.nvidiaTier === 'gtx10') {
      recommendedPreset = 'resynced';
      recommendedAa = 'fxaa';
      recommendedAnisotropy = maxAnisotropy >= 16 ? 16 : 8;
      recommendedOceanDetail = 'resynced';
    } else {
      recommendedPreset = 'high';
      recommendedAa = 'fxaa';
      recommendedAnisotropy = maxAnisotropy >= 8 ? 8 : 4;
      recommendedOceanDetail = 'high';
    }
  } else if (parsed.vendorFamily === 'amd') {
    if (
      parsed.amdTier === 'rx9000' ||
      parsed.amdTier === 'rx7000' ||
      parsed.amdTier === 'rx6000'
    ) {
      recommendedPreset = 'resynced';
      recommendedAa = maxSamples >= 4 ? 'msaa_fxaa' : 'fxaa';
      recommendedAnisotropy = maxAnisotropy >= 16 ? 16 : 8;
      recommendedOceanDetail = 'resynced';
    } else if (parsed.amdTier === 'rx5000') {
      recommendedPreset = 'resynced';
      recommendedAa = 'fxaa';
      recommendedAnisotropy = maxAnisotropy >= 16 ? 16 : 8;
      recommendedOceanDetail = 'resynced';
    } else if (parsed.amdTier === 'rx_vega_polaris') {
      const isEntryPolaris = /\b(460|550|560)\b/i.test(lowerModel);
      recommendedPreset = isEntryPolaris ? 'high' : 'ultra';
      recommendedAa = 'fxaa';
      recommendedAnisotropy = isEntryPolaris
        ? maxAnisotropy >= 8
          ? 8
          : 4
        : maxAnisotropy >= 16
          ? 16
          : 8;
      recommendedOceanDetail = isEntryPolaris ? 'high' : 'resynced';
    } else if (parsed.amdTier === 'radeon_apu') {
      const isStrongApu = /\b(890m|880m|780m|760m|680m)\b/i.test(lowerModel);
      recommendedPreset = isStrongApu ? 'high' : 'high';
      recommendedAa = 'fxaa';
      recommendedAnisotropy = isStrongApu ? (maxAnisotropy >= 8 ? 8 : 4) : 4;
      recommendedOceanDetail = 'high';
    } else {
      // Legacy Radeon R9/R7/R5/HD/FirePro — smooth 60 FPS safe preset
      const isR9 = /\br9\b/i.test(lowerModel);
      recommendedPreset = isR9 ? 'high' : 'medium';
      recommendedAa = 'fxaa';
      recommendedAnisotropy = isR9 ? 8 : 4;
      recommendedOceanDetail = isR9 ? 'high' : 'standard';
    }
  } else if (parsed.vendorFamily === 'apple') {
    recommendedPreset = 'resynced';
    recommendedAa = maxSamples >= 4 ? 'msaa_fxaa' : 'fxaa';
    recommendedAnisotropy = maxAnisotropy >= 16 ? 16 : 8;
    recommendedOceanDetail = 'resynced';
  } else if (parsed.vendorFamily === 'intel') {
    const isArc = parsed.intelTier === 'arc';
    recommendedPreset = isArc ? 'resynced' : 'high';
    recommendedAa = isArc && maxSamples >= 4 ? 'msaa_fxaa' : 'fxaa';
    recommendedAnisotropy = maxAnisotropy >= 8 ? 8 : 4;
    recommendedOceanDetail = isArc ? 'resynced' : 'high';
  }

  return {
    vendorFamily: parsed.vendorFamily,
    vendorLabel: parsed.vendorLabel,
    gpuModel: parsed.gpuModel,
    rawRenderer,
    activeBackend: parsed.activeBackend,
    nvidiaTier: parsed.nvidiaTier,
    amdTier: parsed.amdTier,
    intelTier: parsed.intelTier,
    maxAnisotropy: Math.max(1, maxAnisotropy),
    maxSamples: Math.max(0, maxSamples),
    maxTextureSize: Math.max(1024, maxTextureSize),
    isDesktopWin11: desktopWin11,
    recommendedPreset,
    recommendedAa,
    recommendedAnisotropy,
    recommendedOceanDetail,
  };
}

export function buildDetectedCpuProfile(
  desktopCpu?: DesktopCpuInfo | null,
  archOverride?: string
): DetectedCpuProfile {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const hwCores =
    desktopCpu?.cores ||
    (typeof nav?.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0
      ? nav.hardwareConcurrency
      : 4);
  const devMem =
    desktopCpu?.ramGb ||
    ((nav as (Navigator & { deviceMemory?: number }) | undefined)?.deviceMemory ?? 0);

  const rawModel = (desktopCpu?.model || '').replace(/\s+/g, ' ').trim();
  const lower = rawModel.toLowerCase();
  const arch = (archOverride || window?.karayipDesktop?.arch || 'x64').toLowerCase();

  let vendorFamily: CpuVendorFamily = 'unknown';
  let vendorLabel = 'PC İşlemci';

  if (
    lower.includes('amd') ||
    lower.includes('ryzen') ||
    lower.includes('threadripper') ||
    lower.includes('epyc') ||
    lower.includes('athlon') ||
    lower.includes('fx-') ||
    lower.includes('phenom')
  ) {
    vendorFamily = 'amd';
    vendorLabel = 'AMD İşlemci';
  } else if (
    lower.includes('intel') ||
    lower.includes('core(') ||
    lower.includes('core ultra') ||
    lower.includes('pentium') ||
    lower.includes('celeron') ||
    lower.includes('xeon')
  ) {
    vendorFamily = 'intel';
    vendorLabel = 'Intel İşlemci';
  } else if (
    arch.includes('arm') ||
    lower.includes('snapdragon') ||
    lower.includes('qualcomm') ||
    lower.includes('oryon')
  ) {
    vendorFamily = 'arm';
    vendorLabel = 'ARM64 İşlemci';
  } else if (lower.includes('apple')) {
    vendorFamily = 'apple';
    vendorLabel = 'Apple Silicon';
  }

  const cleanModel = rawModel
    ? rawModel
        .replace(/\(R\)|\(TM\)|CPU\s*@.*$/gi, '')
        .replace(/\s+with Radeon.*$/i, '')
        .replace(/\s+/g, ' ')
        .trim()
    : `${hwCores} Çekirdekli ${arch.toUpperCase()} İşlemci`;

  const archLabel =
    arch === 'x64'
      ? '64-bit x86_64'
      : arch === 'arm64'
        ? 'ARM64 (Windows 11 x64 Uyumlu)'
        : arch.toUpperCase();

  const isLowCoreCpu = hwCores <= 2;

  return {
    vendorFamily,
    vendorLabel,
    modelLabel: cleanModel,
    archLabel,
    cores: hwCores,
    speedMhz: desktopCpu?.speedMhz || 0,
    ramGb: devMem,
    isLowCoreCpu,
    compatibilityNote: isLowCoreCpu
      ? '2 çekirdek modu aktif · Tüm Intel/AMD işlemciler desteklenir'
      : 'Intel Core/Pentium/Xeon, AMD Ryzen/FX/Athlon & ARM64 tam uyumlu',
  };
}

export function getGpuTierBadge(profile: DetectedGpuProfile | null): string {
  if (!profile) return 'GPU Algılanıyor...';

  if (profile.vendorFamily === 'nvidia') {
    switch (profile.nvidiaTier) {
      case 'rtx50':
        return 'NVIDIA RTX 50 Serisi (Resynced Hazır)';
      case 'rtx40':
        return 'NVIDIA RTX 40 Serisi (Resynced Hazır)';
      case 'rtx30':
        return 'NVIDIA RTX 30 Serisi (Resynced Hazır)';
      case 'rtx20':
        return 'NVIDIA RTX 20 Serisi (Resynced Hazır)';
      case 'gtx16':
        return 'NVIDIA GTX 16 Serisi (Yüksek Uyumluluk)';
      case 'gtx10':
        return 'NVIDIA GTX 10 Serisi (Tam Destek)';
      case 'quadro_mx':
        return 'NVIDIA Quadro / MX (Tam Destek)';
      default:
        return 'NVIDIA GTX Serisi (Optimize Edilmiş)';
    }
  }

  if (profile.vendorFamily === 'amd') {
    switch (profile.amdTier) {
      case 'rx9000':
        return 'AMD Radeon RX 9000 Serisi (Resynced Hazır)';
      case 'rx7000':
        return 'AMD Radeon RX 7000 Serisi (Resynced Hazır)';
      case 'rx6000':
        return 'AMD Radeon RX 6000 Serisi (Resynced Hazır)';
      case 'rx5000':
        return 'AMD Radeon RX 5000 Serisi (Resynced Hazır)';
      case 'rx_vega_polaris':
        return 'AMD Radeon RX 400/500 & Vega (Tam Destek)';
      case 'radeon_apu':
        return 'AMD Ryzen Radeon Dahili GPU (Optimize Edilmiş)';
      default:
        return 'AMD Radeon R9/R7/HD (Uyumlu Mod)';
    }
  }

  if (profile.vendorFamily === 'intel') {
    return profile.intelTier === 'arc'
      ? 'Intel Arc GPU (Resynced Hazır)'
      : 'Intel Iris / UHD Graphics (Tam Destek)';
  }

  return profile.vendorLabel;
}

export function getNvidiaTierBadge(profile: DetectedGpuProfile | null): string {
  return getGpuTierBadge(profile);
}

export function getRecommendedButtonLabel(profile: DetectedGpuProfile | null): string {
  if (!profile) return 'Donanım Önerilen';
  switch (profile.vendorFamily) {
    case 'nvidia':
      return 'NVIDIA Önerilen';
    case 'amd':
      return 'AMD Önerilen';
    case 'intel':
      return 'Intel Önerilen';
    default:
      return 'Donanım Önerilen';
  }
}
