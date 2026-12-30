import { ShipSpec, WeatherType } from './shipsData';
import { ShipAbilityIcon } from './crewData';

export type ShipAudioClass = 'schooner' | 'brig' | 'frigate' | 'heavy';

export function resolveShipAudioClass(spec: Pick<ShipSpec, 'id' | 'shipClass' | 'hullLength'>): ShipAudioClass {
  if (spec.shipClass === 'schooner') return 'schooner';
  if (spec.shipClass === 'brig') return 'brig';
  if (spec.shipClass === 'frigate') return 'frigate';
  if (spec.shipClass === 'galleon') return 'heavy';
  if (spec.id === 'legendary_impoluto' || spec.id === 'legendary_pilgrim') return 'schooner';
  if (
    spec.id === 'legendary_le_requin' ||
    spec.id === 'legendary_queen_anne' ||
    spec.id === 'legendary_tempest'
  ) {
    return 'frigate';
  }
  return spec.hullLength >= 25.5 ? 'heavy' : 'frigate';
}

/**
 * Procedural Web Audio Synthesizer — Cinematic Realistic Naval Artillery
 * - 2.45s Open-Sea Horizon Reverb Convolver with early water-bounce taps
 * - Analog soft-clipping WaveShaper saturation bus for visceral gunpowder punch
 * - Ship-class acoustic synthesis: nimble schooner wind & crisp 950->200Hz cannons vs
 *   heavy galleon/Man-O-War oak creaks, deep war horns, and 350->40Hz sub-bass salvos
 */
export class NavalAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private cannonBus: GainNode | null = null;
  private reverbBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private oceanGain: GainNode | null = null;
  private bowGain: GainNode | null = null;
  private bowFilter: BiquadFilterNode | null = null;
  private stormGain: GainNode | null = null;
  private stormFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private oceanFilter: BiquadFilterNode | null = null;
  private enabled = true;
  private unlocked = false;
  private shipAudioClass: ShipAudioClass = 'brig';

  public isUnlocked(): boolean {
    return this.unlocked && this.ctx !== null && this.ctx.state === 'running';
  }

  public setShipAudioClass(audioClass: ShipAudioClass): void {
    this.shipAudioClass = audioClass;
  }

  public getShipAudioClass(): ShipAudioClass {
    return this.shipAudioClass;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled && this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? 0.9 : 0, this.ctx.currentTime, 0.05);
    }
  }

  private createSaturationCurve(drive = 2.6): Float32Array<ArrayBuffer> {
    const samples = 256;
    const buf = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(buf);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
    }
    return curve;
  }

  private connectPanned(node: AudioNode, pan: number, dest: AudioNode): void {
    if (this.ctx && typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.92, Math.min(0.92, pan));
      node.connect(panner);
      panner.connect(dest);
    } else {
      node.connect(dest);
    }
  }

  public unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.enabled ? 0.9 : 0;

    // Theatrical dynamics compressor so volleys hit hard without digital clipping
    const compressor = this.ctx.createDynamicsCompressor();
    compressor.threshold.value = -11;
    compressor.knee.value = 12;
    compressor.ratio.value = 6.5;
    compressor.attack.value = 0.0018;
    compressor.release.value = 0.28;

    this.masterGain.connect(compressor);
    compressor.connect(this.ctx.destination);

    this.dryBus = this.ctx.createGain();
    this.dryBus.gain.value = 0.95;
    this.dryBus.connect(this.masterGain);

    // Subtle analog tape/gunpowder saturation bus specifically for cannons & mortars
    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.createSaturationCurve(2.5);
    shaper.oversample = '2x';
    this.cannonBus = this.ctx.createGain();
    this.cannonBus.gain.value = 0.96;
    this.cannonBus.connect(shaper);
    shaper.connect(this.masterGain);

    const sr = this.ctx.sampleRate;
    const len = sr * 3;

    // Weighted brown/pink gunpowder roar noise
    this.noiseBuffer = this.ctx.createBuffer(1, len, sr);
    const data = this.noiseBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.032;
      b1 = 0.985 * b1 + white * 0.036;
      b2 = 0.95 * b2 + white * 0.052;
      data[i] = (b0 + b1 + b2 + white * 0.42) * 0.52;
    }

    // Crisp transient white noise for muzzle cracks & high-frequency splash spray
    const wLen = sr * 2;
    this.whiteNoiseBuffer = this.ctx.createBuffer(1, wLen, sr);
    const wData = this.whiteNoiseBuffer.getChannelData(0);
    for (let i = 0; i < wLen; i++) {
      wData[i] = Math.random() * 2 - 1;
    }

    // True Paul Kellet -3dB/oct Pink Noise buffer for continuous ocean surf, bow rush & wind
    const pLen = sr * 4;
    this.pinkNoiseBuffer = this.ctx.createBuffer(1, pLen, sr);
    const pData = this.pinkNoiseBuffer.getChannelData(0);
    let pk0 = 0;
    let pk1 = 0;
    let pk2 = 0;
    let pk3 = 0;
    let pk4 = 0;
    let pk5 = 0;
    let pk6 = 0;
    for (let i = 0; i < pLen; i++) {
      const white = Math.random() * 2 - 1;
      pk0 = 0.99886 * pk0 + white * 0.0555179;
      pk1 = 0.99332 * pk1 + white * 0.0750759;
      pk2 = 0.96900 * pk2 + white * 0.1538520;
      pk3 = 0.86650 * pk3 + white * 0.3104856;
      pk4 = 0.55000 * pk4 + white * 0.5329522;
      pk5 = -0.7616 * pk5 - white * 0.0168980;
      pData[i] = (pk0 + pk1 + pk2 + pk3 + pk4 + pk5 + pk6 + white * 0.5362) * 0.095;
      pk6 = white * 0.115926;
    }

    // 2.45s Open-Sea Horizon Reverb Convolver with early sea-surface slap-back reflections
    const revLen = Math.floor(sr * 2.45);
    const revBuf = this.ctx.createBuffer(2, revLen, sr);
    for (let ch = 0; ch < 2; ch++) {
      const chData = revBuf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < revLen; i++) {
        const frac = i / revLen;
        const env = Math.pow(1 - frac, 2.15);
        const raw = (Math.random() * 2 - 1) * env;
        lp = lp * (0.76 + frac * 0.16) + raw * (0.24 - frac * 0.16);
        chData[i] = lp * 0.78;
      }
      // Subtle stereo horizon reflection spikes around 210ms–440ms
      const tap1 = Math.floor(sr * (0.21 + ch * 0.035));
      const tap2 = Math.floor(sr * (0.39 + (1 - ch) * 0.045));
      if (tap1 < revLen) chData[tap1] += 0.28;
      if (tap2 < revLen) chData[tap2] += 0.18;
    }
    const convolver = this.ctx.createConvolver();
    convolver.buffer = revBuf;

    this.reverbBus = this.ctx.createGain();
    this.reverbBus.gain.value = 0.62;
    this.reverbBus.connect(convolver);
    convolver.connect(this.masterGain);

    this.startAmbience();
    this.unlocked = true;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private startAmbience(): void {
    const bedBuf = this.pinkNoiseBuffer || this.noiseBuffer;
    if (!this.ctx || !this.dryBus || !bedBuf) return;

    // 1. Continuous deep pink-noise ocean wave swell
    const oceanSrc = this.ctx.createBufferSource();
    oceanSrc.buffer = bedBuf;
    oceanSrc.loop = true;

    this.oceanFilter = this.ctx.createBiquadFilter();
    this.oceanFilter.type = 'lowpass';
    this.oceanFilter.frequency.value = 320;
    this.oceanFilter.Q.value = 0.8;

    this.oceanGain = this.ctx.createGain();
    this.oceanGain.gain.value = 0.12 * 0.6;

    oceanSrc.connect(this.oceanFilter);
    this.oceanFilter.connect(this.oceanGain);
    this.oceanGain.connect(this.dryBus);
    oceanSrc.start();

    // 2. Hull water-lap (at anchor/Demir) -> frothy bow water-cut rush (at Yarım/Tam)
    const bowSrc = this.ctx.createBufferSource();
    bowSrc.buffer = bedBuf;
    bowSrc.loop = true;

    this.bowFilter = this.ctx.createBiquadFilter();
    this.bowFilter.type = 'bandpass';
    this.bowFilter.frequency.value = 420;
    this.bowFilter.Q.value = 0.65;

    this.bowGain = this.ctx.createGain();
    this.bowGain.gain.value = 0.035;

    bowSrc.connect(this.bowFilter);
    this.bowFilter.connect(this.bowGain);
    this.bowGain.connect(this.dryBus);
    bowSrc.start();

    // 3. Rigging & horizon wind howl
    const stormSrc = this.ctx.createBufferSource();
    stormSrc.buffer = bedBuf;
    stormSrc.loop = true;

    this.stormFilter = this.ctx.createBiquadFilter();
    this.stormFilter.type = 'bandpass';
    this.stormFilter.frequency.value = 720;
    this.stormFilter.Q.value = 1.25;

    this.stormGain = this.ctx.createGain();
    this.stormGain.gain.value = 0.025 * 0.6;

    stormSrc.connect(this.stormFilter);
    this.stormFilter.connect(this.stormGain);
    this.stormGain.connect(this.dryBus);
    stormSrc.start();

    // 4. Rain patter layer
    if (this.whiteNoiseBuffer) {
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = this.whiteNoiseBuffer;
      rainSrc.loop = true;

      const rainFilter = this.ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 3400;
      rainFilter.Q.value = 0.55;

      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0.0;

      rainSrc.connect(rainFilter);
      rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.dryBus);
      rainSrc.start();
    }
  }

  public updateAmbience(
    shipSpeedRatio: number,
    weather: WeatherType,
    elapsedTime: number,
    stormFactor = 0,
    rainFactor = 0,
    windGust = 1,
    coldFactor = 0,
    windStrength = 0.85,
    waterspoutProximity = 0
  ): void {
    if (!this.ctx || !this.oceanGain || !this.oceanFilter || !this.stormGain) return;
    const now = this.ctx.currentTime;
    const clampedSpd = Math.min(1.4, Math.max(0, shipSpeedRatio));
    const swellWave = 0.5 + 0.5 * Math.sin(elapsedTime * 0.72);
    const lapRipple = 0.5 + 0.5 * Math.sin(elapsedTime * 2.15 + Math.sin(elapsedTime * 0.9));
    const spoutProx = Math.min(1, Math.max(0, waterspoutProximity));
    const activeStorm = Math.max(stormFactor, weather === 'storm' ? 0.82 : weather === 'rain' ? 0.42 : 0);

    // Ocean swell bed (-40% softer for crisp combat & horn clarity)
    const oceanFreqBias =
      this.shipAudioClass === 'schooner' ? 45 : this.shipAudioClass === 'heavy' ? -35 : 0;
    const baseOcean = (0.115 + activeStorm * 0.115 + spoutProx * 0.08) * 0.6;
    this.oceanGain.gain.setTargetAtTime(
      baseOcean + (clampedSpd * 0.075 + swellWave * 0.048) * 0.6,
      now,
      0.28
    );
    this.oceanFilter.frequency.setTargetAtTime(
      Math.max(120, 195 + oceanFreqBias + clampedSpd * 290 + activeStorm * 240 + spoutProx * 260 + swellWave * 85),
      now,
      0.28
    );

    // Demir: gentle hull water lapping | Yarım/Tam: rising bow-cut water rush & higher frequency
    if (this.bowGain && this.bowFilter) {
      const bowFreqBias =
        this.shipAudioClass === 'schooner' ? 240 : this.shipAudioClass === 'heavy' ? -90 : 0;
      const idleLapGain = (1 - Math.min(1, clampedSpd * 4)) * (0.024 + lapRipple * 0.022) * 0.65;
      const speedRushGain = Math.pow(clampedSpd, 0.9) * (0.165 + activeStorm * 0.045) * 0.72;
      this.bowGain.gain.setTargetAtTime(idleLapGain + speedRushGain, now, 0.24);
      this.bowFilter.frequency.setTargetAtTime(
        Math.max(200, 320 + bowFreqBias + lapRipple * 100 + clampedSpd * 880 + activeStorm * 200),
        now,
        0.24
      );
    }

    // Wind roar scales with ship speed, real wind strength, gusts, storm fronts & waterspout vortex proximity
    // Small/fast schooners whistle higher in the rigging; heavy galleons boom deeper
    const windFreqBias =
      this.shipAudioClass === 'schooner'
        ? 310
        : this.shipAudioClass === 'frigate'
        ? 45
        : this.shipAudioClass === 'heavy'
        ? -130
        : 0;
    const windGainMult = this.shipAudioClass === 'schooner' ? 1.16 : 1.0;
    const clampedGust = Math.min(1.5, Math.max(0.6, windGust));
    const windEffort = Math.max(0.25, windStrength * 0.55 + clampedSpd * 0.55);
    const spoutWindBoost = spoutProx * 0.24;
    const targetWind =
      (0.022 + activeStorm * 0.18 + clampedSpd * 0.075 + spoutWindBoost) *
      clampedGust *
      (0.7 + 0.3 * windEffort) *
      0.6 *
      windGainMult;
    this.stormGain.gain.setTargetAtTime(targetWind, now, 0.22);
    if (this.stormFilter) {
      this.stormFilter.frequency.setTargetAtTime(
        Math.max(240, 480 + windFreqBias + clampedSpd * 420 + activeStorm * 460 + spoutProx * 620 + (windGust - 0.8) * 320),
        now,
        0.20
      );
      this.stormFilter.Q.setTargetAtTime(
        (this.shipAudioClass === 'schooner' ? 1.65 : this.shipAudioClass === 'heavy' ? 0.95 : 1.25) + spoutProx * 1.15,
        now,
        0.22
      );
    }

    if (this.rainGain) {
      const liquidRain = rainFactor * (1 - coldFactor * 0.75);
      this.rainGain.gain.setTargetAtTime(liquidRain * 0.145, now, 0.3);
    }
  }

  /**
   * Realistic 18th-Century Broadside Cannon Volley:
   * - Adapts to active player ship class profile (schooner 950->200Hz crisp blast vs
   *   heavy galleon/Man-O-War 350->40Hz sub-bass shockwave + deeper oak deck groan).
   */
  public playCannonFire(
    count = 5,
    distanceAtten = 1,
    staggerStep = 0.044,
    isGrandSalvo = false,
    usePlayerProfile = false
  ): void {
    if (
      !this.enabled ||
      !this.ctx ||
      !this.cannonBus ||
      !this.dryBus ||
      !this.reverbBus ||
      !this.noiseBuffer ||
      !this.whiteNoiseBuffer
    ) {
      return;
    }

    const profile: ShipAudioClass = usePlayerProfile ? this.shipAudioClass : 'brig';
    const isLight = profile === 'schooner';
    const isHeavy = profile === 'heavy';
    const vol =
      Math.min(1, Math.max(0.14, distanceAtten)) *
      (isGrandSalvo ? 1.12 : 1.0) *
      (isHeavy ? 1.08 : isLight ? 0.94 : 1.0);
    const maxShots = isGrandSalvo ? 12 : 8;
    const shots = Math.min(Math.max(3, count), maxShots);
    const step = Math.min(0.055, Math.max(0.022, staggerStep));
    const now = this.ctx.currentTime;

    for (let i = 0; i < shots; i++) {
      const frac = shots > 1 ? i / (shots - 1) : 0.5;
      const pan = (frac - 0.5) * 1.18;
      const delay = i * step + Math.random() * 0.022;
      const t = now + delay;

      // 1. Crisp supersonic muzzle crack (brighter & sharper on light vessels)
      const crack = this.ctx.createBufferSource();
      crack.buffer = this.whiteNoiseBuffer;
      const crackHp = this.ctx.createBiquadFilter();
      crackHp.type = 'bandpass';
      const crackBaseFreq = isLight ? 2550 : isHeavy ? 1480 : 1950;
      crackHp.frequency.setValueAtTime(crackBaseFreq + Math.random() * 650, t);
      crackHp.Q.value = isLight ? 0.95 : 0.72;
      const crackGain = this.ctx.createGain();
      crackGain.gain.setValueAtTime((isLight ? 0.76 : 0.65) * vol, t);
      crackGain.gain.exponentialRampToValueAtTime(0.001, t + (isLight ? 0.045 : 0.065) + Math.random() * 0.02);
      crack.connect(crackHp);
      crackHp.connect(crackGain);
      this.connectPanned(crackGain, pan, this.cannonBus);
      crack.start(t, Math.random() * 0.8, 0.09);

      // 2. Class-tuned Chest-Punch Oscillator:
      // Schooner: sharp 950Hz -> 200Hz punch | Heavy Galleon: massive 350Hz -> 40Hz blast
      const thump = this.ctx.createOscillator();
      const thumpGain = this.ctx.createGain();
      thump.type = isHeavy ? 'triangle' : 'sine';
      const startFreq = isLight ? 950 : isHeavy ? 350 : profile === 'frigate' ? 430 : 520;
      const endFreq = isLight ? 200 : isHeavy ? 40 : profile === 'frigate' ? 58 : 78;
      const sweepDur = isLight ? 0.17 : isHeavy ? 0.44 : 0.30;
      thump.frequency.setValueAtTime(startFreq + Math.random() * (isLight ? 50 : 20), t);
      thump.frequency.exponentialRampToValueAtTime(endFreq, t + sweepDur);
      thumpGain.gain.setValueAtTime((isHeavy ? 0.72 : 0.62) * vol, t);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, t + sweepDur + 0.08);
      thump.connect(thumpGain);
      this.connectPanned(thumpGain, pan * 0.65, this.cannonBus);
      thump.start(t);
      thump.stop(t + sweepDur + 0.1);

      // 2b. Extra Sub-Bass Floor Drop on Heavy / Frigate ships
      if (isHeavy || profile === 'frigate') {
        const sub = this.ctx.createOscillator();
        const subG = this.ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(isHeavy ? 96 : 112, t);
        sub.frequency.exponentialRampToValueAtTime(isHeavy ? 26 : 32, t + 0.48);
        subG.gain.setValueAtTime((isHeavy ? 0.52 : 0.34) * vol, t);
        subG.gain.exponentialRampToValueAtTime(0.001, t + 0.54);
        sub.connect(subG);
        this.connectPanned(subG, pan * 0.45, this.cannonBus);
        sub.start(t);
        sub.stop(t + 0.56);
      }

      // 3. Thick Barrel Boom Body (low-passed rolling black-powder explosion)
      const blast = this.ctx.createBufferSource();
      blast.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      const lpStart = isLight ? 4200 : isHeavy ? 2450 : 3400;
      const lpEnd = isLight ? 260 : isHeavy ? 78 : 115;
      const boomDur = isLight ? 0.64 : isHeavy ? 1.24 : 0.96;
      lp.frequency.setValueAtTime(lpStart + Math.random() * 500, t);
      lp.frequency.exponentialRampToValueAtTime(lpEnd, t + boomDur * 0.92);
      lp.Q.value = isHeavy ? 1.35 : 1.05;

      const bGain = this.ctx.createGain();
      bGain.gain.setValueAtTime((isHeavy ? 0.74 : 0.64) * vol, t);
      bGain.gain.exponentialRampToValueAtTime(0.001, t + boomDur);

      blast.connect(lp);
      lp.connect(bGain);
      this.connectPanned(bGain, pan, this.cannonBus);
      bGain.connect(this.reverbBus);
      blast.start(t, Math.random() * 0.9, boomDur + 0.06);

      // 4. Lead shot iron-ball air rip ("WHIZZ") + oak carriage recoil bump
      if (i % 2 === 0) {
        const rip = this.ctx.createBufferSource();
        rip.buffer = this.whiteNoiseBuffer;
        const ripFilter = this.ctx.createBiquadFilter();
        ripFilter.type = 'bandpass';
        ripFilter.frequency.setValueAtTime(isLight ? 2850 : 2300, t + 0.02);
        ripFilter.frequency.exponentialRampToValueAtTime(isLight ? 620 : 420, t + 0.34);
        ripFilter.Q.value = 2.8;
        const rGain = this.ctx.createGain();
        rGain.gain.setValueAtTime(0.15 * vol, t + 0.02);
        rGain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
        rip.connect(ripFilter);
        ripFilter.connect(rGain);
        this.connectPanned(rGain, pan, this.dryBus);
        rip.start(t + 0.02, Math.random() * 0.6, 0.4);
      }

      // Oak deck carriage recoil creak (deeper & louder on Heavy Galleons)
      if (i === 0 || i === shots - 1) {
        const creak = this.ctx.createOscillator();
        const creakG = this.ctx.createGain();
        creak.type = isHeavy ? 'sawtooth' : 'triangle';
        creak.frequency.setValueAtTime(isHeavy ? 68 : 96, t + 0.14);
        creak.frequency.exponentialRampToValueAtTime(isHeavy ? 34 : 52, t + (isHeavy ? 0.38 : 0.25));
        const creakLp = this.ctx.createBiquadFilter();
        creakLp.type = 'lowpass';
        creakLp.frequency.value = isHeavy ? 220 : 320;
        creakG.gain.setValueAtTime((isHeavy ? 0.22 : 0.14) * vol, t + 0.14);
        creakG.gain.exponentialRampToValueAtTime(0.001, t + (isHeavy ? 0.42 : 0.28));
        creak.connect(creakLp);
        creakLp.connect(creakG);
        this.connectPanned(creakG, pan, this.dryBus);
        creak.start(t + 0.14);
        creak.stop(t + (isHeavy ? 0.44 : 0.30));
      }
    }

    // Distant horizon ocean echo slap-back (300ms after full volley starts)
    const echoT = now + 0.28;
    const echoSrc = this.ctx.createBufferSource();
    echoSrc.buffer = this.noiseBuffer;
    const echoLp = this.ctx.createBiquadFilter();
    echoLp.type = 'lowpass';
    echoLp.frequency.setValueAtTime(620, echoT);
    echoLp.frequency.exponentialRampToValueAtTime(140, echoT + 1.15);
    const echoG = this.ctx.createGain();
    echoG.gain.setValueAtTime(0.28 * vol, echoT);
    echoG.gain.exponentialRampToValueAtTime(0.001, echoT + 1.25);
    echoSrc.connect(echoLp);
    echoLp.connect(echoG);
    echoG.connect(this.reverbBus);
    echoSrc.start(echoT, 0.2, 1.3);
  }

  /**
   * Heavy Red-Hot 32-Pounder Shot Salvo
   */
  public playHeavyCannonFire(distanceAtten = 1): void {
    if (
      !this.enabled ||
      !this.ctx ||
      !this.cannonBus ||
      !this.reverbBus ||
      !this.noiseBuffer ||
      !this.whiteNoiseBuffer
    ) {
      return;
    }

    const vol = Math.min(1, Math.max(0.16, distanceAtten));
    const now = this.ctx.currentTime;

    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.058;
      const pan = (i - 1) * 0.45;

      // Seismic 32-pounder sub punch
      const sub = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(132, t);
      sub.frequency.exponentialRampToValueAtTime(21, t + 0.62);
      subGain.gain.setValueAtTime(0.84 * vol, t);
      subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.68);
      sub.connect(subGain);
      this.connectPanned(subGain, pan * 0.5, this.cannonBus);
      sub.start(t);
      sub.stop(t + 0.72);

      // Sharp crack
      const snap = this.ctx.createBufferSource();
      snap.buffer = this.whiteNoiseBuffer;
      const snapBp = this.ctx.createBiquadFilter();
      snapBp.type = 'bandpass';
      snapBp.frequency.value = 1650;
      snapBp.Q.value = 0.8;
      const snapG = this.ctx.createGain();
      snapG.gain.setValueAtTime(0.65 * vol, t);
      snapG.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      snap.connect(snapBp);
      snapBp.connect(snapG);
      this.connectPanned(snapG, pan, this.cannonBus);
      snap.start(t, Math.random() * 0.5, 0.1);

      // Heavy iron ring + fiery sizzling air blast
      const fire = this.ctx.createBufferSource();
      fire.buffer = this.noiseBuffer;
      const fireFilter = this.ctx.createBiquadFilter();
      fireFilter.type = 'lowpass';
      fireFilter.frequency.setValueAtTime(2900, t);
      fireFilter.frequency.exponentialRampToValueAtTime(130, t + 1.18);
      const fGain = this.ctx.createGain();
      fGain.gain.setValueAtTime(0.76 * vol, t);
      fGain.gain.exponentialRampToValueAtTime(0.001, t + 1.24);
      fire.connect(fireFilter);
      fireFilter.connect(fGain);
      this.connectPanned(fGain, pan, this.cannonBus);
      fGain.connect(this.reverbBus);
      fire.start(t, Math.random() * 0.5, 1.3);
    }
  }

  /**
   * Realistic Naval Siege Mortar Launch:
   * - Hollow thick-walled cast-iron mortar tube "THOOOM-CLANG"
   * - Deep pressurized propellant shockwave
   * - Staggered twin-mortar support
   * - Authentic wind-tearing Doppler descending shell howl (noise + subtle pitch)
   */
  public playMortarFire(flightTimeSec = 1.65, distanceAtten = 1, mortarCount = 1): void {
    if (
      !this.enabled ||
      !this.ctx ||
      !this.cannonBus ||
      !this.dryBus ||
      !this.reverbBus ||
      !this.noiseBuffer ||
      !this.whiteNoiseBuffer
    ) {
      return;
    }

    const vol = Math.min(1, Math.max(0.15, distanceAtten));
    const count = Math.min(2, Math.max(1, mortarCount));
    const now = this.ctx.currentTime;

    for (let m = 0; m < count; m++) {
      const t = now + m * 0.088;
      const pan = count > 1 ? (m === 0 ? -0.35 : 0.35) : 0;

      // 1. Massive Hollow Iron Tube "THOOOM" (deep pressure boom)
      const thump = this.ctx.createOscillator();
      const thumpGain = this.ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(128 - m * 8, t);
      thump.frequency.exponentialRampToValueAtTime(24, t + 0.58);
      thumpGain.gain.setValueAtTime(0.90 * vol, t);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, t + 0.64);
      thump.connect(thumpGain);
      this.connectPanned(thumpGain, pan, this.cannonBus);
      thump.start(t);
      thump.stop(t + 0.66);

      // 2. Dual-Mode Cast-Iron Bore Resonance Ring (gives real hollow steel mortar character)
      [196, 318].forEach((freq, rIdx) => {
        if (!this.ctx || !this.reverbBus) return;
        const ring = this.ctx.createOscillator();
        const ringGain = this.ctx.createGain();
        ring.type = 'triangle';
        ring.frequency.setValueAtTime(freq + m * 12, t);
        ring.frequency.exponentialRampToValueAtTime(freq * 0.62, t + 0.36);
        ringGain.gain.setValueAtTime((rIdx === 0 ? 0.24 : 0.14) * vol, t);
        ringGain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
        ring.connect(ringGain);
        this.connectPanned(ringGain, pan, this.reverbBus);
        ring.start(t);
        ring.stop(t + 0.40);
      });

      // 3. Heavy Vertical Propellant Burst & Smoke Column Whoosh
      const blast = this.ctx.createBufferSource();
      blast.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(540, t);
      bp.frequency.exponentialRampToValueAtTime(95, t + 0.85);
      bp.Q.value = 1.1;
      const bGain = this.ctx.createGain();
      bGain.gain.setValueAtTime(0.76 * vol, t);
      bGain.gain.exponentialRampToValueAtTime(0.001, t + 0.90);
      blast.connect(bp);
      bp.connect(bGain);
      this.connectPanned(bGain, pan, this.cannonBus);
      bGain.connect(this.reverbBus);
      blast.start(t, 0.12 + m * 0.15, 0.95);

      // 4. Crisp short breech ignition snap
      const snap = this.ctx.createBufferSource();
      snap.buffer = this.whiteNoiseBuffer;
      const snapF = this.ctx.createBiquadFilter();
      snapF.type = 'highpass';
      snapF.frequency.value = 950;
      const snapG = this.ctx.createGain();
      snapG.gain.setValueAtTime(0.42 * vol, t);
      snapG.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      snap.connect(snapF);
      snapF.connect(snapG);
      this.connectPanned(snapG, pan, this.cannonBus);
      snap.start(t, Math.random() * 0.4, 0.08);
    }

    // 5. Realistic Descending Mortar Shell Howl (wind-tearing bandpass noise + subtle Doppler whistle)
    const whistleStart = now + Math.max(0.28, flightTimeSec * 0.36);
    const whistleDur = Math.max(0.55, flightTimeSec * 0.62);

    const windHowl = this.ctx.createBufferSource();
    windHowl.buffer = this.whiteNoiseBuffer;
    const howlBp = this.ctx.createBiquadFilter();
    howlBp.type = 'bandpass';
    howlBp.frequency.setValueAtTime(1450, whistleStart);
    howlBp.frequency.exponentialRampToValueAtTime(290, whistleStart + whistleDur);
    howlBp.Q.value = 4.6;
    const howlG = this.ctx.createGain();
    howlG.gain.setValueAtTime(0.001, whistleStart);
    howlG.gain.linearRampToValueAtTime(0.22 * vol, whistleStart + whistleDur * 0.72);
    howlG.gain.exponentialRampToValueAtTime(0.001, whistleStart + whistleDur);
    windHowl.connect(howlBp);
    howlBp.connect(howlG);
    howlG.connect(this.dryBus);
    howlG.connect(this.reverbBus);
    windHowl.start(whistleStart, Math.random() * 0.5, whistleDur + 0.04);

    const whistle = this.ctx.createOscillator();
    const wGain = this.ctx.createGain();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(980, whistleStart);
    whistle.frequency.exponentialRampToValueAtTime(215, whistleStart + whistleDur);
    wGain.gain.setValueAtTime(0.001, whistleStart);
    wGain.gain.linearRampToValueAtTime(0.075 * vol, whistleStart + whistleDur * 0.74);
    wGain.gain.exponentialRampToValueAtTime(0.001, whistleStart + whistleDur);
    whistle.connect(wGain);
    wGain.connect(this.reverbBus);
    whistle.start(whistleStart);
    whistle.stop(whistleStart + whistleDur + 0.04);
  }

  /**
   * Towering Mortar Detonation + Boiling Water-Column Spray Plume
   */
  public playMortarExplosion(distanceAtten = 1): void {
    if (
      !this.enabled ||
      !this.ctx ||
      !this.cannonBus ||
      !this.dryBus ||
      !this.reverbBus ||
      !this.noiseBuffer ||
      !this.whiteNoiseBuffer
    ) {
      return;
    }

    const vol = Math.min(1, Math.max(0.16, distanceAtten));
    const t = this.ctx.currentTime;

    // 1. Seismic concussive boom
    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(102, t);
    sub.frequency.exponentialRampToValueAtTime(18, t + 0.92);
    subG.gain.setValueAtTime(0.95 * vol, t);
    subG.gain.exponentialRampToValueAtTime(0.001, t + 1.0);
    sub.connect(subG);
    subG.connect(this.cannonBus);
    sub.start(t);
    sub.stop(t + 1.05);

    // 2. Concussive surface blast wave
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3200, t);
    lp.frequency.exponentialRampToValueAtTime(80, t + 1.65);
    const nG = this.ctx.createGain();
    nG.gain.setValueAtTime(0.84 * vol, t);
    nG.gain.exponentialRampToValueAtTime(0.001, t + 1.72);
    noise.connect(lp);
    lp.connect(nG);
    nG.connect(this.cannonBus);
    nG.connect(this.reverbBus);
    noise.start(t, 0.08, 1.8);

    // 3. Towering falling seawater geyser & boiling spray tail (180ms -> 1.65s)
    const spray = this.ctx.createBufferSource();
    spray.buffer = this.whiteNoiseBuffer;
    const spBp = this.ctx.createBiquadFilter();
    spBp.type = 'bandpass';
    spBp.frequency.setValueAtTime(1850, t + 0.14);
    spBp.frequency.exponentialRampToValueAtTime(420, t + 1.55);
    spBp.Q.value = 0.6;
    const spG = this.ctx.createGain();
    spG.gain.setValueAtTime(0.001, t + 0.10);
    spG.gain.linearRampToValueAtTime(0.42 * vol, t + 0.24);
    spG.gain.exponentialRampToValueAtTime(0.001, t + 1.62);
    spray.connect(spBp);
    spBp.connect(spG);
    spG.connect(this.dryBus);
    spG.connect(this.reverbBus);
    spray.start(t + 0.10, Math.random() * 0.4, 1.6);
  }

  public playWoodImpact(heavy = false, distanceAtten = 1): void {
    if (!this.enabled || !this.ctx || !this.dryBus || !this.reverbBus || !this.noiseBuffer) return;
    const vol = Math.min(1, Math.max(0.12, distanceAtten));
    const t = this.ctx.currentTime;

    // 1. Heavy oak hull thump
    const thump = this.ctx.createOscillator();
    const tG = this.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(heavy ? 115 : 138, t);
    thump.frequency.exponentialRampToValueAtTime(32, t + (heavy ? 0.28 : 0.19));
    tG.gain.setValueAtTime((heavy ? 0.52 : 0.36) * vol, t);
    tG.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.31 : 0.21));
    thump.connect(tG);
    tG.connect(this.dryBus);
    tG.connect(this.reverbBus);
    thump.start(t);
    thump.stop(t + 0.34);

    // 2. Timber splinter & cracking plank bursts
    const crackCount = heavy ? 3 : 2;
    for (let c = 0; c < crackCount; c++) {
      const ct = t + c * 0.036 + Math.random() * 0.015;
      const src = this.ctx.createBufferSource();
      src.buffer = c === 0 && this.whiteNoiseBuffer ? this.whiteNoiseBuffer : this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((heavy ? 760 : 1180) + c * 420, ct);
      bp.frequency.exponentialRampToValueAtTime(320, ct + 0.18);
      bp.Q.value = 1.8;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime((heavy ? 0.58 : 0.42) * vol * (1 - c * 0.2), ct);
      gain.gain.exponentialRampToValueAtTime(0.001, ct + (heavy ? 0.36 : 0.24));

      src.connect(bp);
      bp.connect(gain);
      this.connectPanned(gain, (c - 0.5) * 0.28, this.dryBus);
      gain.connect(this.reverbBus);
      src.start(ct, Math.random() * 0.8, 0.4);
    }
  }

  public playWaterSplash(intensity = 1, distanceAtten = 1): void {
    if (!this.enabled || !this.ctx || !this.dryBus || !this.whiteNoiseBuffer) return;
    const vol = Math.min(1, Math.max(0.08, distanceAtten)) * Math.min(1.3, intensity);
    const t = this.ctx.currentTime;

    // 1. Low seawater cavity "plump"
    const cavity = this.ctx.createOscillator();
    const cG = this.ctx.createGain();
    cavity.type = 'sine';
    cavity.frequency.setValueAtTime(195 + Math.random() * 45, t);
    cavity.frequency.exponentialRampToValueAtTime(58, t + 0.18);
    cG.gain.setValueAtTime(0.24 * vol, t);
    cG.gain.exponentialRampToValueAtTime(0.001, t + 0.20);
    cavity.connect(cG);
    cG.connect(this.dryBus);
    cavity.start(t);
    cavity.stop(t + 0.22);

    // 2. High-frequency filtered water column spray burst
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.whiteNoiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2450, t);
    bp.frequency.exponentialRampToValueAtTime(320, t + 0.72);
    bp.Q.value = 0.62;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.38 * vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.76);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(this.dryBus);
    if (this.reverbBus) gain.connect(this.reverbBus);
    noise.start(t, Math.random() * 0.7, 0.8);

    // 3. Secondary water-droplet fall shimmer
    const tail = this.ctx.createBufferSource();
    tail.buffer = this.whiteNoiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2800, t + 0.16);
    const tG = this.ctx.createGain();
    tG.gain.setValueAtTime(0.001, t + 0.15);
    tG.gain.linearRampToValueAtTime(0.14 * vol, t + 0.26);
    tG.gain.exponentialRampToValueAtTime(0.001, t + 0.82);
    tail.connect(hp);
    hp.connect(tG);
    tG.connect(this.dryBus);
    tail.start(t + 0.15, Math.random() * 0.5, 0.7);
  }

  public playShipSink(): void {
    if (!this.enabled || !this.ctx || !this.dryBus || !this.reverbBus) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, t);
    osc.frequency.linearRampToValueAtTime(34, t + 1.65);
    g.gain.setValueAtTime(0.36, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.75);
    osc.connect(g);
    g.connect(this.dryBus);
    g.connect(this.reverbBus);
    osc.start(t);
    osc.stop(t + 1.8);

    this.playMortarExplosion(0.95);
  }

  public playThunder(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.dryBus || !this.reverbBus || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;

    // Sharp cloud-crack snap followed by rolling deep thunder rumble
    if (this.whiteNoiseBuffer) {
      const snap = this.ctx.createBufferSource();
      snap.buffer = this.whiteNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1250, t);
      bp.Q.value = 0.7;
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.24, t);
      sg.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      snap.connect(bp);
      bp.connect(sg);
      this.connectPanned(sg, pan, this.reverbBus);
      snap.start(t, Math.random() * 0.5, 0.25);
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(640, t);
    lp.frequency.exponentialRampToValueAtTime(52, t + 3.1);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.01, t);
    g.gain.linearRampToValueAtTime(0.66, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.001, t + 3.15);

    noise.connect(lp);
    lp.connect(g);
    this.connectPanned(g, pan, this.dryBus);
    g.connect(this.reverbBus);
    noise.start(t, Math.random() * 0.35, 3.2);
  }

  public playDistantThunder(pan = 0): void {
    const srcBuf = this.pinkNoiseBuffer || this.noiseBuffer;
    if (!this.enabled || !this.ctx || !this.dryBus || !this.reverbBus || !srcBuf) return;
    const t = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = srcBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(290, t);
    lp.frequency.exponentialRampToValueAtTime(44, t + 3.5);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.005, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.42);
    g.gain.exponentialRampToValueAtTime(0.001, t + 3.6);

    noise.connect(lp);
    lp.connect(g);
    this.connectPanned(g, pan, this.dryBus);
    g.connect(this.reverbBus);
    noise.start(t, Math.random() * 0.8, 3.7);
  }

  public playChainShotFire(distanceAtten = 1): void {
    if (
      !this.enabled ||
      !this.ctx ||
      !this.cannonBus ||
      !this.dryBus ||
      !this.reverbBus ||
      !this.whiteNoiseBuffer
    ) {
      return;
    }
    const vol = Math.min(1, Math.max(0.16, distanceAtten));
    const t = this.ctx.currentTime;

    // Punchy twin-cannon crack
    const snap = this.ctx.createBufferSource();
    snap.buffer = this.whiteNoiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, t);
    bp.Q.value = 1.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.62 * vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    snap.connect(bp);
    bp.connect(g);
    g.connect(this.cannonBus);
    g.connect(this.reverbBus);
    snap.start(t, 0.1, 0.16);

    // Spinning iron chain rattle-whirl through the air
    for (let i = 0; i < 4; i++) {
      const wt = t + i * 0.095;
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(640 + i * 65, wt);
      osc.frequency.exponentialRampToValueAtTime(290, wt + 0.085);
      og.gain.setValueAtTime(0.19 * vol, wt);
      og.gain.exponentialRampToValueAtTime(0.001, wt + 0.09);
      osc.connect(og);
      this.connectPanned(og, (i % 2 === 0 ? -0.3 : 0.3), this.dryBus);
      osc.start(wt);
      osc.stop(wt + 0.1);
    }
  }

  public playBraceDeflect(perfect = false): void {
    if (!this.enabled || !this.ctx || !this.dryBus || !this.reverbBus) return;
    const t = this.ctx.currentTime;
    const freqs = perfect ? [523.25, 783.99, 1046.5] : [293.66, 392.0];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.dryBus || !this.reverbBus) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = perfect ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, t + idx * 0.03);
      g.gain.setValueAtTime((perfect ? 0.22 : 0.16), t + idx * 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.03 + (perfect ? 0.38 : 0.22));
      osc.connect(g);
      g.connect(this.dryBus);
      g.connect(this.reverbBus);
      osc.start(t + idx * 0.03);
      osc.stop(t + idx * 0.03 + 0.42);
    });
  }

  public playCriticalHit(): void {
    if (!this.enabled || !this.ctx || !this.dryBus || !this.reverbBus) return;
    const t = this.ctx.currentTime;
    [659.25, 987.77].forEach((f, idx) => {
      if (!this.ctx || !this.dryBus || !this.reverbBus) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t + idx * 0.045);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, t + idx * 0.045 + 0.28);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2400;
      g.gain.setValueAtTime(0.18, t + idx * 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.045 + 0.3);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.dryBus);
      g.connect(this.reverbBus);
      osc.start(t + idx * 0.045);
      osc.stop(t + idx * 0.045 + 0.32);
    });
  }

  public playAbilityActivate(icon: ShipAbilityIcon = 'flame'): void {
    if (!this.enabled || !this.ctx || !this.dryBus || !this.reverbBus) return;
    const t = this.ctx.currentTime;
    const isHeavy = this.shipAudioClass === 'heavy' || icon === 'shield';

    // 1. Class-tailored Horn Chord (Heavy Man-O-War blasts deep war horn; Schooner plays crisp bright call)
    const freqs =
      icon === 'wind'
        ? [329.63, 493.88, 659.25]
        : isHeavy
        ? [73.42, 110.0, 146.83, 220.0]
        : [196.0, 293.66, 392.0, 587.33];

    freqs.forEach((freq, idx) => {
      if (!this.ctx || !this.dryBus || !this.reverbBus) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = isHeavy && idx < 2 ? 'sawtooth' : idx < 2 ? 'sawtooth' : 'triangle';
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(isHeavy ? 620 : 1650, t);
      const startT = t + idx * (isHeavy ? 0.06 : 0.042);
      const dur = isHeavy ? 1.15 : 0.62;
      osc.frequency.setValueAtTime(freq, startT);
      g.gain.setValueAtTime(0.001, startT);
      g.gain.linearRampToValueAtTime(isHeavy ? 0.18 : 0.13, startT + 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, startT + dur);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.dryBus);
      g.connect(this.reverbBus);
      osc.start(startT);
      osc.stop(startT + dur + 0.05);
    });

    // 2. Signature Ability Texture Layer
    const noiseBuf = this.pinkNoiseBuffer || this.noiseBuffer;
    if (icon === 'wind' && noiseBuf) {
      // Rising crisp sail-wind gust rush
      const gust = this.ctx.createBufferSource();
      gust.buffer = noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(420, t);
      bp.frequency.exponentialRampToValueAtTime(1850, t + 0.45);
      bp.Q.value = 1.6;
      const gg = this.ctx.createGain();
      gg.gain.setValueAtTime(0.001, t);
      gg.gain.linearRampToValueAtTime(0.26, t + 0.08);
      gg.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
      gust.connect(bp);
      bp.connect(gg);
      gg.connect(this.dryBus);
      gg.connect(this.reverbBus);
      gust.start(t, Math.random() * 0.4, 0.75);
    } else if (icon === 'flame' && noiseBuf) {
      // 360-degree fiery ring blast ignition whoosh + punch
      const blaze = this.ctx.createBufferSource();
      blaze.buffer = noiseBuf;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2200, t);
      lp.frequency.exponentialRampToValueAtTime(220, t + 0.85);
      const bg = this.ctx.createGain();
      bg.gain.setValueAtTime(0.001, t);
      bg.gain.linearRampToValueAtTime(0.42, t + 0.02);
      bg.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
      blaze.connect(lp);
      lp.connect(bg);
      bg.connect(this.dryBus);
      bg.connect(this.reverbBus);
      blaze.start(t, Math.random() * 0.3, 0.95);
    } else if (icon === 'barrage') {
      // Triple rapid drum / gunnery cue
      for (let k = 0; k < 3; k++) {
        const dt = t + k * 0.095;
        const dOsc = this.ctx.createOscillator();
        dOsc.type = 'triangle';
        dOsc.frequency.setValueAtTime(160 + k * 25, dt);
        dOsc.frequency.exponentialRampToValueAtTime(65, dt + 0.14);
        const dg = this.ctx.createGain();
        dg.gain.setValueAtTime(0.22, dt);
        dg.gain.exponentialRampToValueAtTime(0.001, dt + 0.16);
        dOsc.connect(dg);
        dg.connect(this.dryBus);
        dOsc.start(dt);
        dOsc.stop(dt + 0.18);
      }
    } else if (icon === 'shield') {
      // Heavy iron-clad hull brace thud + shrapnel detonation burst
      const impact = this.ctx.createOscillator();
      impact.type = 'sine';
      impact.frequency.setValueAtTime(350, t);
      impact.frequency.exponentialRampToValueAtTime(40, t + 0.48);
      const ig = this.ctx.createGain();
      ig.gain.setValueAtTime(0.46, t);
      ig.gain.exponentialRampToValueAtTime(0.001, t + 0.56);
      impact.connect(ig);
      ig.connect(this.dryBus);
      ig.connect(this.reverbBus);
      impact.start(t);
      impact.stop(t + 0.58);
      if (noiseBuf) {
        const shrap = this.ctx.createBufferSource();
        shrap.buffer = noiseBuf;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1950, t);
        lp.frequency.exponentialRampToValueAtTime(160, t + 0.72);
        const sg = this.ctx.createGain();
        sg.gain.setValueAtTime(0.38, t);
        sg.gain.exponentialRampToValueAtTime(0.001, t + 0.76);
        shrap.connect(lp);
        lp.connect(sg);
        sg.connect(this.dryBus);
        sg.connect(this.reverbBus);
        shrap.start(t, Math.random() * 0.3, 0.8);
      }
    }
  }

  /**
   * Deep oak timber hull creak when heavy Galleon / Man-O-War ships roll and turn
   */
  public playHeavyHullCreak(intensity = 0.7): void {
    const srcBuf = this.pinkNoiseBuffer || this.noiseBuffer;
    if (!this.enabled || !this.ctx || !this.dryBus || !srcBuf) return;
    const vol = Math.min(1.0, Math.max(0.18, intensity)) * (this.shipAudioClass === 'heavy' ? 1.0 : 0.65);
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    const baseF = this.shipAudioClass === 'heavy' ? 54 : 74;
    osc.frequency.setValueAtTime(baseF + Math.random() * 12, now);
    osc.frequency.linearRampToValueAtTime(baseF * 0.72, now + 0.65);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(185, now);
    lp.frequency.linearRampToValueAtTime(115, now + 0.65);
    lp.Q.value = 4.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11 * vol, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.78);

    osc.connect(lp);
    lp.connect(g);
    g.connect(this.dryBus);
    osc.start(now);
    osc.stop(now + 0.82);

    const scrape = this.ctx.createBufferSource();
    scrape.buffer = srcBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(this.shipAudioClass === 'heavy' ? 210 : 320, now);
    bp.Q.value = 3.8;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.001, now);
    sg.gain.linearRampToValueAtTime(0.065 * vol, now + 0.16);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    scrape.connect(bp);
    bp.connect(sg);
    sg.connect(this.dryBus);
    scrape.start(now, Math.random() * 0.5, 0.75);
  }

  public playGoldChime(): void {
    if (!this.enabled || !this.ctx || !this.dryBus) return;
    const t = this.ctx.currentTime;
    [880, 1174.66, 1567.98].forEach((freq, idx) => {
      if (!this.ctx || !this.dryBus) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + idx * 0.055);
      g.gain.setValueAtTime(0.14, t + idx * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.055 + 0.35);
      osc.connect(g);
      g.connect(this.dryBus);
      osc.start(t + idx * 0.055);
      osc.stop(t + idx * 0.055 + 0.38);
    });
  }

  public playLootPickup(kind: 'gold' | 'repair' | 'ammo'): void {
    if (!this.enabled || !this.ctx || !this.dryBus || !this.reverbBus) return;
    const t = this.ctx.currentTime;
    const freqs =
      kind === 'repair'
        ? [523.25, 659.25, 783.99, 1046.5]
        : kind === 'ammo'
        ? [392.0, 587.33, 880.0]
        : [987.77, 1318.5, 1760.0, 2093.0];
    freqs.forEach((freq, idx) => {
      if (!this.ctx || !this.dryBus || !this.reverbBus) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = kind === 'ammo' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t + idx * 0.045);
      g.gain.setValueAtTime(kind === 'gold' ? 0.14 : 0.16, t + idx * 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.045 + 0.32);
      osc.connect(g);
      g.connect(this.dryBus);
      g.connect(this.reverbBus);
      osc.start(t + idx * 0.045);
      osc.stop(t + idx * 0.045 + 0.36);
    });
  }

  public playQuestComplete(): void {
    if (!this.enabled || !this.ctx || !this.dryBus || !this.reverbBus) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, idx) => {
      if (!this.ctx || !this.dryBus || !this.reverbBus) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx < 3 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t + idx * 0.07);
      g.gain.setValueAtTime(0.15, t + idx * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.07 + 0.65);
      osc.connect(g);
      g.connect(this.dryBus);
      g.connect(this.reverbBus);
      osc.start(t + idx * 0.07);
      osc.stop(t + idx * 0.07 + 0.7);
    });
  }

  public playWaveHorn(isBoss = false): void {
    if (!this.enabled || !this.ctx || !this.dryBus || !this.reverbBus) return;
    const t = this.ctx.currentTime;
    const freqs = isBoss ? [73.42, 110.0, 146.83] : [130.81, 196.0];
    freqs.forEach((freq, idx) => {
      if (!this.ctx || !this.dryBus || !this.reverbBus) return;
      const osc = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * (isBoss ? 0.92 : 1.01), t + (isBoss ? 1.5 : 0.95));
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(isBoss ? 480 : 620, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.14 : 0.085, t + 0.12);
      g.gain.exponentialRampToValueAtTime(0.001, t + (isBoss ? 1.65 : 1.05));
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.dryBus);
      g.connect(this.reverbBus);
      osc.start(t);
      osc.stop(t + (isBoss ? 1.7 : 1.1));
    });
  }

  /**
   * Assassin's Creed Pirates-inspired Anchor Drop:
   * 1. Heavy oak capstan pawl release clunk
   * 2. Accelerating iron anchor chain links rattling through the hawsepipe
   * 3. Deep submerged anchor ker-plunk + surface seawater plume splash
   */
  public playAnchorDrop(): void {
    if (
      !this.enabled ||
      !this.ctx ||
      !this.dryBus ||
      !this.reverbBus ||
      !this.noiseBuffer ||
      !this.whiteNoiseBuffer
    ) {
      return;
    }

    const now = this.ctx.currentTime;

    // 1. Iron windlass pawl release + heavy timber knock
    const pawl = this.ctx.createOscillator();
    const pawlG = this.ctx.createGain();
    pawl.type = 'triangle';
    pawl.frequency.setValueAtTime(140, now);
    pawl.frequency.exponentialRampToValueAtTime(44, now + 0.14);
    pawlG.gain.setValueAtTime(0.38, now);
    pawlG.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    pawl.connect(pawlG);
    pawlG.connect(this.dryBus);
    pawl.start(now);
    pawl.stop(now + 0.18);

    // 2. Iron chain links paying out through the hawsepipe (~880ms)
    let linkTime = now + 0.045;
    for (let i = 0; i < 13; i++) {
      const progress = i / 12;
      const step = 0.072 - progress * 0.026;
      const t = linkTime;
      const pan = Math.sin(i * 1.35) * 0.18;

      // Crisp metallic link transient
      const clinkNoise = this.ctx.createBufferSource();
      clinkNoise.buffer = this.whiteNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2400 + (i % 3) * 480 + Math.random() * 260, t);
      bp.Q.value = 3.4;
      const nG = this.ctx.createGain();
      nG.gain.setValueAtTime(0.24 * (1 - progress * 0.25), t);
      nG.gain.exponentialRampToValueAtTime(0.001, t + 0.042);
      clinkNoise.connect(bp);
      bp.connect(nG);
      this.connectPanned(nG, pan, this.dryBus);
      nG.connect(this.reverbBus);
      clinkNoise.start(t, Math.random() * 0.6, 0.055);

      // Inharmonic heavy forged-iron ring
      const baseFreq = 580 + (i % 4) * 95 + (Math.random() - 0.5) * 60;
      const ring = this.ctx.createOscillator();
      const rG = this.ctx.createGain();
      ring.type = i % 2 === 0 ? 'triangle' : 'sine';
      ring.frequency.setValueAtTime(baseFreq, t);
      ring.frequency.exponentialRampToValueAtTime(baseFreq * 0.68, t + 0.055);
      rG.gain.setValueAtTime(0.14 * (1 - progress * 0.2), t);
      rG.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      ring.connect(rG);
      this.connectPanned(rG, pan, this.dryBus);
      ring.start(t);
      ring.stop(t + 0.075);

      // Timber hawsepipe knock on every 3rd link
      if (i % 3 === 0) {
        const thud = this.ctx.createOscillator();
        const tG = this.ctx.createGain();
        thud.type = 'sine';
        thud.frequency.setValueAtTime(124, t);
        thud.frequency.exponentialRampToValueAtTime(52, t + 0.09);
        tG.gain.setValueAtTime(0.19, t);
        tG.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
        thud.connect(tG);
        tG.connect(this.dryBus);
        thud.start(t);
        thud.stop(t + 0.11);
      }

      linkTime += step;
    }

    // 3. Heavy iron anchor plunges into the sea (~410ms after release)
    const splashT = now + 0.41;
    const plunge = this.ctx.createOscillator();
    const pG = this.ctx.createGain();
    plunge.type = 'sine';
    plunge.frequency.setValueAtTime(175, splashT);
    plunge.frequency.exponentialRampToValueAtTime(42, splashT + 0.28);
    pG.gain.setValueAtTime(0.46, splashT);
    pG.gain.exponentialRampToValueAtTime(0.001, splashT + 0.34);
    plunge.connect(pG);
    pG.connect(this.dryBus);
    pG.connect(this.reverbBus);
    plunge.start(splashT);
    plunge.stop(splashT + 0.36);

    const splash = this.ctx.createBufferSource();
    splash.buffer = this.whiteNoiseBuffer;
    const spBp = this.ctx.createBiquadFilter();
    spBp.type = 'bandpass';
    spBp.frequency.setValueAtTime(1720, splashT);
    spBp.frequency.exponentialRampToValueAtTime(240, splashT + 0.66);
    spBp.Q.value = 0.62;
    const spG = this.ctx.createGain();
    spG.gain.setValueAtTime(0.001, splashT);
    spG.gain.linearRampToValueAtTime(0.44, splashT + 0.035);
    spG.gain.exponentialRampToValueAtTime(0.001, splashT + 0.72);
    splash.connect(spBp);
    spBp.connect(spG);
    spG.connect(this.dryBus);
    spG.connect(this.reverbBus);
    splash.start(splashT, Math.random() * 0.4, 0.76);
  }

  /**
   * Assassin's Creed Pirates-inspired Anchor Settle & Ship Full-Stop Cue:
   * - Seabed anchor fluke bite + taut iron chain lock
   * - Deep oak hull deceleration groan & timber settle
   * - Bow water-wash hush & warm nautical lock-in resonance
   */
  public playAnchorSettled(): void {
    if (
      !this.enabled ||
      !this.ctx ||
      !this.dryBus ||
      !this.reverbBus ||
      !this.noiseBuffer ||
      !this.whiteNoiseBuffer
    ) {
      return;
    }

    const t = this.ctx.currentTime;

    // 1. Seabed fluke bite deep thump + taut iron chain snap
    const bite = this.ctx.createOscillator();
    const biteG = this.ctx.createGain();
    bite.type = 'sine';
    bite.frequency.setValueAtTime(94, t);
    bite.frequency.exponentialRampToValueAtTime(27, t + 0.42);
    biteG.gain.setValueAtTime(0.54, t);
    biteG.gain.exponentialRampToValueAtTime(0.001, t + 0.46);
    bite.connect(biteG);
    biteG.connect(this.dryBus);
    biteG.connect(this.reverbBus);
    bite.start(t);
    bite.stop(t + 0.48);

    // Taut chain jerk (double metallic lock)
    [0, 0.075].forEach((offset, idx) => {
      if (!this.ctx || !this.dryBus || !this.reverbBus || !this.whiteNoiseBuffer) return;
      const jt = t + offset;
      const link = this.ctx.createBufferSource();
      link.buffer = this.whiteNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = idx === 0 ? 2250 : 1780;
      bp.Q.value = 2.8;
      const lg = this.ctx.createGain();
      lg.gain.setValueAtTime(idx === 0 ? 0.34 : 0.24, jt);
      lg.gain.exponentialRampToValueAtTime(0.001, jt + 0.11);
      link.connect(bp);
      bp.connect(lg);
      lg.connect(this.dryBus);
      lg.connect(this.reverbBus);
      link.start(jt, Math.random() * 0.4, 0.13);

      const steel = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      steel.type = 'triangle';
      steel.frequency.setValueAtTime(idx === 0 ? 690 : 510, jt);
      steel.frequency.exponentialRampToValueAtTime(idx === 0 ? 410 : 310, jt + 0.14);
      sg.gain.setValueAtTime(0.18, jt);
      sg.gain.exponentialRampToValueAtTime(0.001, jt + 0.16);
      steel.connect(sg);
      sg.connect(this.dryBus);
      steel.start(jt);
      steel.stop(jt + 0.18);
    });

    // 2. Oak hull momentum-arrest timber groan (resonant lowpass sawtooth)
    const creak = this.ctx.createOscillator();
    const creakLp = this.ctx.createBiquadFilter();
    const creakG = this.ctx.createGain();
    creak.type = 'sawtooth';
    creak.frequency.setValueAtTime(76, t + 0.06);
    creak.frequency.linearRampToValueAtTime(53, t + 0.38);
    creak.frequency.linearRampToValueAtTime(61, t + 0.62);
    creakLp.type = 'lowpass';
    creakLp.frequency.setValueAtTime(270, t + 0.06);
    creakLp.Q.value = 4.2;
    creakG.gain.setValueAtTime(0.001, t + 0.06);
    creakG.gain.linearRampToValueAtTime(0.20, t + 0.16);
    creakG.gain.exponentialRampToValueAtTime(0.001, t + 0.68);
    creak.connect(creakLp);
    creakLp.connect(creakG);
    creakG.connect(this.dryBus);
    creakG.connect(this.reverbBus);
    creak.start(t + 0.06);
    creak.stop(t + 0.72);

    // 3. Bow water-wash settle & warm nautical lock-in resonance
    const wash = this.ctx.createBufferSource();
    wash.buffer = this.noiseBuffer;
    const washLp = this.ctx.createBiquadFilter();
    washLp.type = 'lowpass';
    washLp.frequency.setValueAtTime(540, t + 0.08);
    washLp.frequency.exponentialRampToValueAtTime(140, t + 0.86);
    const washG = this.ctx.createGain();
    washG.gain.setValueAtTime(0.001, t + 0.08);
    washG.gain.linearRampToValueAtTime(0.26, t + 0.18);
    washG.gain.exponentialRampToValueAtTime(0.001, t + 0.92);
    wash.connect(washLp);
    washLp.connect(washG);
    washG.connect(this.dryBus);
    washG.connect(this.reverbBus);
    wash.start(t + 0.08, 0.25, 0.96);

    // Subtle deep nautical two-note cadence lock (AC Pirates calm stop confirmation)
    [293.66, 220.0].forEach((freq, idx) => {
      if (!this.ctx || !this.reverbBus || !this.dryBus) return;
      const nt = t + 0.14 + idx * 0.11;
      const tone = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      tone.type = 'triangle';
      tone.frequency.setValueAtTime(freq, nt);
      tg.gain.setValueAtTime(0.001, nt);
      tg.gain.linearRampToValueAtTime(0.085, nt + 0.025);
      tg.gain.exponentialRampToValueAtTime(0.001, nt + 0.42);
      tone.connect(tg);
      tg.connect(this.dryBus);
      tg.connect(this.reverbBus);
      tone.start(nt);
      tone.stop(nt + 0.45);
    });
  }

  /**
   * Raising anchor / unfurling sails windlass, hemp rope creak & canvas billow cue
   */
  public playSailSet(level: number, fromAnchored = false): void {
    const srcBuf = this.pinkNoiseBuffer || this.noiseBuffer;
    if (!this.enabled || !this.ctx || !this.dryBus || !this.reverbBus || !srcBuf) return;
    const now = this.ctx.currentTime;

    if (fromAnchored) {
      // Capstan anchor-weigh ratchet cranks
      for (let i = 0; i < 4; i++) {
        const ct = now + i * 0.085;
        const click = this.ctx.createOscillator();
        const cg = this.ctx.createGain();
        click.type = 'triangle';
        click.frequency.setValueAtTime(340 + i * 45, ct);
        click.frequency.exponentialRampToValueAtTime(160, ct + 0.055);
        cg.gain.setValueAtTime(0.16, ct);
        cg.gain.exponentialRampToValueAtTime(0.001, ct + 0.065);
        click.connect(cg);
        cg.connect(this.dryBus);
        click.start(ct);
        click.stop(ct + 0.075);
      }
    }

    // Hemp pulley squeak + wooden yardarm rigging creak
    const creakT = fromAnchored ? now + 0.08 : now;
    const rope = this.ctx.createOscillator();
    const ropeLp = this.ctx.createBiquadFilter();
    const ropeG = this.ctx.createGain();
    rope.type = 'sawtooth';
    rope.frequency.setValueAtTime(118, creakT);
    rope.frequency.linearRampToValueAtTime(84, creakT + 0.28);
    ropeLp.type = 'bandpass';
    ropeLp.frequency.setValueAtTime(340, creakT);
    ropeLp.Q.value = 3.8;
    ropeG.gain.setValueAtTime(0.001, creakT);
    ropeG.gain.linearRampToValueAtTime(0.14, creakT + 0.05);
    ropeG.gain.exponentialRampToValueAtTime(0.001, creakT + 0.34);
    rope.connect(ropeLp);
    ropeLp.connect(ropeG);
    ropeG.connect(this.dryBus);
    ropeG.connect(this.reverbBus);
    rope.start(creakT);
    rope.stop(creakT + 0.36);

    // Canvas sail billow & multi-flap cloth snap
    const sailT = fromAnchored ? now + 0.14 : now + 0.04;
    const whoosh = this.ctx.createBufferSource();
    whoosh.buffer = srcBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(320, sailT);
    bp.frequency.exponentialRampToValueAtTime(level >= 2 ? 1050 : 720, sailT + 0.18);
    bp.frequency.exponentialRampToValueAtTime(240, sailT + 0.54);
    bp.Q.value = 0.85;
    const wg = this.ctx.createGain();
    wg.gain.setValueAtTime(0.001, sailT);
    wg.gain.linearRampToValueAtTime(level >= 2 ? 0.32 : 0.22, sailT + 0.08);
    wg.gain.exponentialRampToValueAtTime(0.001, sailT + 0.58);
    whoosh.connect(bp);
    bp.connect(wg);
    wg.connect(this.dryBus);
    wg.connect(this.reverbBus);
    whoosh.start(sailT, 0.1, 0.62);

    // Crisp cloth flutter ripples as the sail catches the wind
    const flaps = level >= 2 ? 3 : 2;
    for (let f = 0; f < flaps; f++) {
      const ft = sailT + 0.09 + f * 0.11;
      const flap = this.ctx.createBufferSource();
      flap.buffer = srcBuf;
      const fBp = this.ctx.createBiquadFilter();
      fBp.type = 'bandpass';
      fBp.frequency.setValueAtTime(480 + f * 90, ft);
      fBp.Q.value = 1.4;
      const fG = this.ctx.createGain();
      fG.gain.setValueAtTime(0.001, ft);
      fG.gain.linearRampToValueAtTime(0.18 * (1 - f * 0.2), ft + 0.025);
      fG.gain.exponentialRampToValueAtTime(0.001, ft + 0.095);
      flap.connect(fBp);
      fBp.connect(fG);
      this.connectPanned(fG, (f % 2 === 0 ? -0.35 : 0.35), this.dryBus);
      flap.start(ft, Math.random() * 0.8, 0.12);
    }
  }

  /**
   * Strained mast/hemp rope creak + canvas sail flutter during hard turns or heavy crosswinds
   */
  public playTurnRiggingAndFlutter(intensity = 0.7, sailDeploy = 1.0, pan = 0): void {
    const srcBuf = this.pinkNoiseBuffer || this.noiseBuffer;
    if (!this.enabled || !this.ctx || !this.dryBus || !this.reverbBus || !srcBuf) return;
    const vol = Math.min(1, Math.max(0.15, intensity));
    const now = this.ctx.currentTime;

    // 1. Strained oak mast & hemp rope groan
    const creak = this.ctx.createOscillator();
    const creakBp = this.ctx.createBiquadFilter();
    const creakG = this.ctx.createGain();
    creak.type = 'sawtooth';
    const baseF = 82 + Math.random() * 24;
    creak.frequency.setValueAtTime(baseF, now);
    creak.frequency.linearRampToValueAtTime(baseF * 0.72, now + 0.38);
    creakBp.type = 'bandpass';
    creakBp.frequency.setValueAtTime(280 + Math.random() * 120, now);
    creakBp.Q.value = 4.4;
    creakG.gain.setValueAtTime(0.001, now);
    creakG.gain.linearRampToValueAtTime(0.11 * vol, now + 0.07);
    creakG.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    creak.connect(creakBp);
    creakBp.connect(creakG);
    this.connectPanned(creakG, pan * 0.65, this.dryBus);
    creakG.connect(this.reverbBus);
    creak.start(now);
    creak.stop(now + 0.48);

    // 2. Canvas cloth luffing/flutter snaps when sails are deployed
    if (sailDeploy > 0.25) {
      const snaps = sailDeploy > 0.7 ? 3 : 2;
      for (let i = 0; i < snaps; i++) {
        const ft = now + 0.04 + i * 0.088;
        const flt = this.ctx.createBufferSource();
        flt.buffer = srcBuf;
        const fBp = this.ctx.createBiquadFilter();
        fBp.type = 'bandpass';
        fBp.frequency.setValueAtTime(520 + Math.random() * 180, ft);
        fBp.Q.value = 1.5;
        const fG = this.ctx.createGain();
        fG.gain.setValueAtTime(0.001, ft);
        fG.gain.linearRampToValueAtTime(0.14 * vol * sailDeploy, ft + 0.018);
        fG.gain.exponentialRampToValueAtTime(0.001, ft + 0.085);
        flt.connect(fBp);
        fBp.connect(fG);
        this.connectPanned(fG, pan, this.dryBus);
        flt.start(ft, Math.random() * 1.2, 0.11);
      }
    }
  }

  /**
   * Procedural pre-cannon crew war cries / battle shouts ("Fire!" chorus swell)
   */
  public playCrewWarCry(distanceAtten = 1.0): void {
    const srcBuf = this.pinkNoiseBuffer || this.noiseBuffer;
    if (!this.enabled || !this.ctx || !this.dryBus || !this.reverbBus || !srcBuf) return;
    const vol = Math.min(1, Math.max(0.12, distanceAtten));
    const now = this.ctx.currentTime;

    // 3 staggered formant-filtered rough male vocal shouts ("Yaaar / Ateş!")
    const voices = [
      { delay: 0.0, pitch: 118 + Math.random() * 14, f1: 540, f2: 1120, pan: -0.35, dur: 0.34 },
      { delay: 0.045, pitch: 146 + Math.random() * 18, f1: 680, f2: 1380, pan: 0.05, dur: 0.38 },
      { delay: 0.085, pitch: 102 + Math.random() * 12, f1: 470, f2: 960, pan: 0.38, dur: 0.32 },
    ];

    for (const v of voices) {
      const t0 = now + v.delay;

      // Glottal pitch-scoop oscillator
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(v.pitch * 0.88, t0);
      osc.frequency.exponentialRampToValueAtTime(v.pitch * 1.18, t0 + 0.09);
      osc.frequency.exponentialRampToValueAtTime(v.pitch * 0.82, t0 + v.dur);

      // Dual vowel formant filters
      const f1 = this.ctx.createBiquadFilter();
      f1.type = 'bandpass';
      f1.frequency.setValueAtTime(v.f1 * 0.85, t0);
      f1.frequency.linearRampToValueAtTime(v.f1 * 1.15, t0 + 0.14);
      f1.Q.value = 3.2;

      const f2 = this.ctx.createBiquadFilter();
      f2.type = 'bandpass';
      f2.frequency.setValueAtTime(v.f2, t0);
      f2.Q.value = 4.0;

      const vg = this.ctx.createGain();
      vg.gain.setValueAtTime(0.001, t0);
      vg.gain.linearRampToValueAtTime(0.11 * vol, t0 + 0.055);
      vg.gain.setValueAtTime(0.095 * vol, t0 + v.dur * 0.55);
      vg.gain.exponentialRampToValueAtTime(0.001, t0 + v.dur);

      // Breathy grit noise layered into the shout
      const grit = this.ctx.createBufferSource();
      grit.buffer = srcBuf;
      const gBp = this.ctx.createBiquadFilter();
      gBp.type = 'bandpass';
      gBp.frequency.setValueAtTime(v.f2 * 0.9, t0);
      gBp.Q.value = 1.6;
      const gg = this.ctx.createGain();
      gg.gain.setValueAtTime(0.001, t0);
      gg.gain.linearRampToValueAtTime(0.08 * vol, t0 + 0.05);
      gg.gain.exponentialRampToValueAtTime(0.001, t0 + v.dur);

      osc.connect(f1);
      osc.connect(f2);
      f1.connect(vg);
      f2.connect(vg);
      grit.connect(gBp);
      gBp.connect(gg);
      gg.connect(vg);

      this.connectPanned(vg, v.pan, this.dryBus);
      vg.connect(this.reverbBus);

      osc.start(t0);
      osc.stop(t0 + v.dur + 0.03);
      grit.start(t0, Math.random() * 0.6, v.dur + 0.03);
    }
  }

  /**
   * Procedural oak timber cracking & splintering burst (heavy hits, weak points, rams)
   */
  public playWoodCrack(heavy = false, distanceAtten = 1.0): void {
    const srcBuf = this.whiteNoiseBuffer || this.noiseBuffer;
    if (!this.enabled || !this.ctx || !this.dryBus || !this.reverbBus || !srcBuf) return;
    const vol = Math.min(1, Math.max(0.15, distanceAtten));
    const now = this.ctx.currentTime;

    // 1. Sharp clustered timber snap cracks
    const cracks = heavy ? 5 : 3;
    for (let i = 0; i < cracks; i++) {
      const ct = now + i * (0.022 + Math.random() * 0.032);
      const snap = this.ctx.createBufferSource();
      snap.buffer = srcBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(920 + Math.random() * 1450, ct);
      bp.Q.value = 3.6 + Math.random() * 2.2;

      const sg = this.ctx.createGain();
      const peak = (heavy ? 0.34 : 0.22) * vol * (1 - i * 0.14);
      sg.gain.setValueAtTime(0.001, ct);
      sg.gain.linearRampToValueAtTime(peak, ct + 0.005);
      sg.gain.exponentialRampToValueAtTime(0.001, ct + 0.075 + Math.random() * 0.06);

      snap.connect(bp);
      bp.connect(sg);
      this.connectPanned(sg, (Math.random() - 0.5) * 0.6, this.dryBus);
      sg.connect(this.reverbBus);
      snap.start(ct, Math.random() * 0.5, 0.15);
    }

    // 2. Deep splintering hull groan
    const groan = this.ctx.createOscillator();
    groan.type = 'sawtooth';
    groan.frequency.setValueAtTime(heavy ? 96 : 118, now);
    groan.frequency.exponentialRampToValueAtTime(heavy ? 38 : 54, now + (heavy ? 0.42 : 0.24));

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(heavy ? 480 : 380, now);
    lp.Q.value = 3.8;

    const gg = this.ctx.createGain();
    gg.gain.setValueAtTime(0.001, now);
    gg.gain.linearRampToValueAtTime((heavy ? 0.24 : 0.14) * vol, now + 0.02);
    gg.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.45 : 0.26));

    groan.connect(lp);
    lp.connect(gg);
    gg.connect(this.dryBus);
    gg.connect(this.reverbBus);
    groan.start(now);
    groan.stop(now + (heavy ? 0.48 : 0.28));
  }

  /**
   * Deep menacing brass war horn / ocean foghorn when approaching a Legendary Ship or Fort
   */
  public playLegendaryFoghorn(distanceAtten = 1.0): void {
    const srcBuf = this.pinkNoiseBuffer || this.noiseBuffer;
    if (!this.enabled || !this.ctx || !this.dryBus || !this.reverbBus || !srcBuf) return;
    const vol = Math.min(1, Math.max(0.2, distanceAtten));
    const now = this.ctx.currentTime;

    const freqs = [58.27, 87.31, 116.54]; // Deep Bb1 - F2 - Bb2 naval horn chord
    for (let i = 0; i < freqs.length; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = i === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freqs[i] * 0.96, now);
      osc.frequency.linearRampToValueAtTime(freqs[i], now + 0.35);
      osc.frequency.linearRampToValueAtTime(freqs[i] * 0.94, now + 2.45);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(220, now);
      lp.frequency.linearRampToValueAtTime(i === 0 ? 480 : 620, now + 0.45);
      lp.frequency.exponentialRampToValueAtTime(180, now + 2.5);
      lp.Q.value = 1.8;

      const g = this.ctx.createGain();
      const peak = (i === 0 ? 0.28 : 0.14) * vol;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.32);
      g.gain.setValueAtTime(peak * 0.88, now + 1.45);
      g.gain.exponentialRampToValueAtTime(0.001, now + 2.65);

      osc.connect(lp);
      lp.connect(g);
      g.connect(this.dryBus);
      g.connect(this.reverbBus);
      osc.start(now);
      osc.stop(now + 2.7);
    }

    // Breathy foghorn air hiss
    const breath = this.ctx.createBufferSource();
    breath.buffer = srcBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(290, now);
    bp.Q.value = 2.0;
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.001, now);
    bg.gain.linearRampToValueAtTime(0.085 * vol, now + 0.35);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 2.35);
    breath.connect(bp);
    bp.connect(bg);
    bg.connect(this.reverbBus);
    breath.start(now, Math.random() * 0.5, 2.4);
  }

  /**
   * Rhythmic deep naval war drum double-beat (ta-dum) during boss encounters & fort sieges
   */
  public playWarDrumBeat(accent = false, distanceAtten = 1.0): void {
    const srcBuf = this.noiseBuffer;
    if (!this.enabled || !this.ctx || !this.dryBus || !this.reverbBus || !srcBuf) return;
    const vol = Math.min(1, Math.max(0.18, distanceAtten));
    const now = this.ctx.currentTime;

    const hits = accent ? [0, 0.24] : [0];
    hits.forEach((off, idx) => {
      if (!this.ctx || !this.dryBus || !this.reverbBus || !this.noiseBuffer) return;
      const t = now + off;
      const drum = this.ctx.createOscillator();
      drum.type = 'sine';
      const baseF = idx === 0 && accent ? 92 : 76;
      drum.frequency.setValueAtTime(baseF * 1.45, t);
      drum.frequency.exponentialRampToValueAtTime(baseF * 0.52, t + 0.22);

      const dg = this.ctx.createGain();
      const peak = (idx === 0 && accent ? 0.34 : 0.24) * vol;
      dg.gain.setValueAtTime(0.001, t);
      dg.gain.linearRampToValueAtTime(peak, t + 0.008);
      dg.gain.exponentialRampToValueAtTime(0.001, t + 0.34);

      drum.connect(dg);
      dg.connect(this.dryBus);
      dg.connect(this.reverbBus);
      drum.start(t);
      drum.stop(t + 0.36);

      // Hide skin slap transient
      const slap = this.ctx.createBufferSource();
      slap.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, t);
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.001, t);
      sg.gain.linearRampToValueAtTime(0.12 * vol, t + 0.004);
      sg.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      slap.connect(lp);
      lp.connect(sg);
      sg.connect(this.dryBus);
      slap.start(t, Math.random() * 0.4, 0.08);
    });
  }

  /**
   * Exposes unlocked AudioContext & output bus for procedural Sea Shanties
   */
  public getAudioRouting(): { ctx: AudioContext; bus: AudioNode } | null {
    if (!this.enabled || !this.ctx || !this.dryBus) return null;
    return { ctx: this.ctx, bus: this.dryBus };
  }

  /**
   * Dual-layered deep bass cannon roar for AC Black Flag Heavy Shot (Heated Shot)
   * Scales punch sweep smoothly to active ship audio class (schooner 950->200Hz vs heavy 350->40Hz).
   */
  public playHeavyShotRoar(distanceAtten = 1.0): void {
    const srcBuf = this.noiseBuffer;
    const pinkBuf = this.pinkNoiseBuffer || srcBuf;
    if (!this.enabled || !this.ctx || !this.dryBus || !this.reverbBus || !srcBuf || !pinkBuf) return;
    const isLight = this.shipAudioClass === 'schooner';
    const isHeavy = this.shipAudioClass === 'heavy';
    const vol = Math.min(1.15, Math.max(0.25, distanceAtten)) * (isHeavy ? 1.12 : 1.0);
    const now = this.ctx.currentTime;

    // Layer 1: Sub-bass drop
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(isLight ? 165 : isHeavy ? 88 : 98, now);
    sub.frequency.exponentialRampToValueAtTime(isLight ? 52 : isHeavy ? 24 : 26, now + (isLight ? 0.35 : 0.64));
    const subG = this.ctx.createGain();
    subG.gain.setValueAtTime(0.001, now);
    subG.gain.linearRampToValueAtTime((isHeavy ? 0.64 : isLight ? 0.42 : 0.56) * vol, now + 0.012);
    subG.gain.exponentialRampToValueAtTime(0.001, now + (isLight ? 0.45 : 0.76));
    sub.connect(subG);
    subG.connect(this.dryBus);
    subG.connect(this.reverbBus);
    sub.start(now);
    sub.stop(now + 0.8);

    // Layer 2: Class-tuned cannon punch sweep (950->200Hz light vs 350->40Hz heavy)
    const punch = this.ctx.createOscillator();
    punch.type = 'sawtooth';
    punch.frequency.setValueAtTime(isLight ? 950 : isHeavy ? 350 : 420, now + 0.008);
    punch.frequency.exponentialRampToValueAtTime(isLight ? 200 : isHeavy ? 40 : 54, now + (isLight ? 0.22 : 0.44));
    const pLp = this.ctx.createBiquadFilter();
    pLp.type = 'lowpass';
    pLp.frequency.setValueAtTime(isLight ? 1250 : isHeavy ? 440 : 560, now);
    pLp.frequency.exponentialRampToValueAtTime(isLight ? 240 : 95, now + 0.42);
    const pG = this.ctx.createGain();
    pG.gain.setValueAtTime(0.001, now);
    pG.gain.linearRampToValueAtTime(0.36 * vol, now + 0.012);
    pG.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    punch.connect(pLp);
    pLp.connect(pG);
    pG.connect(this.dryBus);
    punch.start(now + 0.008);
    punch.stop(now + 0.5);

    // Layer 3: Searing fire whoosh + rolling broadside thunder noise
    const roar = this.ctx.createBufferSource();
    roar.buffer = pinkBuf;
    const rLp = this.ctx.createBiquadFilter();
    rLp.type = 'lowpass';
    rLp.frequency.setValueAtTime(isLight ? 2400 : 1750, now);
    rLp.frequency.exponentialRampToValueAtTime(isLight ? 320 : 165, now + (isHeavy ? 1.15 : 0.95));
    const rG = this.ctx.createGain();
    rG.gain.setValueAtTime(0.001, now);
    rG.gain.linearRampToValueAtTime(0.46 * vol, now + 0.016);
    rG.gain.exponentialRampToValueAtTime(0.001, now + (isHeavy ? 1.22 : 1.05));
    roar.connect(rLp);
    rLp.connect(rG);
    rG.connect(this.dryBus);
    rG.connect(this.reverbBus);
    roar.start(now, Math.random() * 0.2, 1.25);
  }

  /**
   * Sharp metallic swivel-gun / rifle crack + brass ping
   */
  public playSwivelFire(distanceAtten = 1.0): void {
    const srcBuf = this.noiseBuffer;
    if (!this.enabled || !this.ctx || !this.dryBus || !this.reverbBus || !srcBuf) return;
    const vol = Math.min(1.0, Math.max(0.25, distanceAtten));
    const now = this.ctx.currentTime;

    // Sharp snap crack
    const crack = this.ctx.createBufferSource();
    crack.buffer = srcBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2200, now);
    hp.Q.value = 1.4;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.001, now);
    cg.gain.linearRampToValueAtTime(0.38 * vol, now + 0.003);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    crack.connect(hp);
    hp.connect(cg);
    cg.connect(this.dryBus);
    cg.connect(this.reverbBus);
    crack.start(now, Math.random() * 0.3, 0.16);

    // Metallic brass ring overtone
    const ring = this.ctx.createOscillator();
    ring.type = 'triangle';
    ring.frequency.setValueAtTime(1680, now);
    ring.frequency.exponentialRampToValueAtTime(620, now + 0.18);
    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(0.001, now);
    rg.gain.linearRampToValueAtTime(0.18 * vol, now + 0.002);
    rg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    ring.connect(rg);
    rg.connect(this.dryBus);
    ring.start(now);
    ring.stop(now + 0.24);
  }

  /**
   * Secondary powder-barrel detonation after a Swivel Gun weak-point hit
   */
  public playBarrelExplosion(distanceAtten = 1.0): void {
    const srcBuf = this.noiseBuffer;
    if (!this.enabled || !this.ctx || !this.dryBus || !this.reverbBus || !srcBuf) return;
    const vol = Math.min(1.1, Math.max(0.25, distanceAtten));
    const now = this.ctx.currentTime + 0.07;

    const boom = this.ctx.createOscillator();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(165, now);
    boom.frequency.exponentialRampToValueAtTime(34, now + 0.48);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.001, now);
    bg.gain.linearRampToValueAtTime(0.45 * vol, now + 0.01);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
    boom.connect(bg);
    bg.connect(this.dryBus);
    bg.connect(this.reverbBus);
    boom.start(now);
    boom.stop(now + 0.58);

    const blast = this.ctx.createBufferSource();
    blast.buffer = srcBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3200, now);
    lp.frequency.exponentialRampToValueAtTime(240, now + 0.52);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.36 * vol, now + 0.008);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    blast.connect(lp);
    lp.connect(ng);
    ng.connect(this.dryBus);
    ng.connect(this.reverbBus);
    blast.start(now, Math.random() * 0.25, 0.62);
  }

  /**
   * Metallic grappling hook clank + taut rope whiz for boarding
   */
  public playGrappleCast(): void {
    const srcBuf = this.noiseBuffer;
    if (!this.enabled || !this.ctx || !this.dryBus || !srcBuf) return;
    const now = this.ctx.currentTime;
    [0, 0.14].forEach((off, idx) => {
      if (!this.ctx || !this.dryBus) return;
      const t = now + off;
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(idx === 0 ? 1120 : 880, t);
      osc.frequency.exponentialRampToValueAtTime(420, t + 0.09);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1400, t);
      bp.Q.value = 3.0;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(bp);
      bp.connect(g);
      g.connect(this.dryBus);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.unlocked = false;
  }
}
