import { WeatherType } from './shipsData';

/**
 * Procedural Web Audio Synthesizer — Cinematic Realistic Naval Artillery
 * - 2.45s Open-Sea Horizon Reverb Convolver with early water-bounce taps
 * - Analog soft-clipping WaveShaper saturation bus for visceral gunpowder punch
 * - Broadside Cannons: Stereo deck-ripple pan, flintlock muzzle snap, sub-bass shockwave,
 *   multi-band black-powder roar, wooden carriage recoil creak & distant sea slap-back echo
 * - Mortar Battery: Hollow cast-iron tube resonance + seismic propellant THOOM + realistic
 *   wind-tearing shell whistle + twin-mortar stagger + colossal water-column geyser detonation
 */
export class NavalAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private cannonBus: GainNode | null = null;
  private reverbBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private oceanGain: GainNode | null = null;
  private stormGain: GainNode | null = null;
  private stormFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private oceanFilter: BiquadFilterNode | null = null;
  private enabled = true;
  private unlocked = false;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? 0.9 : 0, this.ctx.currentTime, 0.08);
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
    if (!this.ctx || !this.dryBus || !this.noiseBuffer) return;

    const oceanSrc = this.ctx.createBufferSource();
    oceanSrc.buffer = this.noiseBuffer;
    oceanSrc.loop = true;

    this.oceanFilter = this.ctx.createBiquadFilter();
    this.oceanFilter.type = 'lowpass';
    this.oceanFilter.frequency.value = 340;
    this.oceanFilter.Q.value = 0.85;

    this.oceanGain = this.ctx.createGain();
    this.oceanGain.gain.value = 0.12;

    oceanSrc.connect(this.oceanFilter);
    this.oceanFilter.connect(this.oceanGain);
    this.oceanGain.connect(this.dryBus);
    oceanSrc.start();

    const stormSrc = this.ctx.createBufferSource();
    stormSrc.buffer = this.noiseBuffer;
    stormSrc.loop = true;

    this.stormFilter = this.ctx.createBiquadFilter();
    this.stormFilter.type = 'bandpass';
    this.stormFilter.frequency.value = 920;
    this.stormFilter.Q.value = 1.15;

    this.stormGain = this.ctx.createGain();
    this.stormGain.gain.value = 0.0;

    stormSrc.connect(this.stormFilter);
    this.stormFilter.connect(this.stormGain);
    this.stormGain.connect(this.dryBus);
    stormSrc.start();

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
    coldFactor = 0
  ): void {
    if (!this.ctx || !this.oceanGain || !this.oceanFilter || !this.stormGain) return;
    const now = this.ctx.currentTime;
    const swellWave = 0.5 + 0.5 * Math.sin(elapsedTime * 0.72);
    const activeStorm = Math.max(stormFactor, weather === 'storm' ? 0.8 : weather === 'rain' ? 0.4 : 0);
    const baseOcean = 0.11 + activeStorm * 0.12;
    this.oceanGain.gain.setTargetAtTime(baseOcean + shipSpeedRatio * 0.095 + swellWave * 0.045, now, 0.25);
    this.oceanFilter.frequency.setTargetAtTime(
      260 + shipSpeedRatio * 380 + activeStorm * 320 + swellWave * 95,
      now,
      0.25
    );
    const clampedGust = Math.min(1.45, Math.max(0.65, windGust));
    const targetWind = (0.025 + activeStorm * 0.20 + shipSpeedRatio * 0.045) * clampedGust;
    this.stormGain.gain.setTargetAtTime(targetWind, now, 0.35);
    if (this.stormFilter) {
      this.stormFilter.frequency.setTargetAtTime(
        640 + activeStorm * 480 + (windGust - 0.8) * 360,
        now,
        0.3
      );
    }
    if (this.rainGain) {
      const liquidRain = rainFactor * (1 - coldFactor * 0.75);
      this.rainGain.gain.setTargetAtTime(liquidRain * 0.14, now, 0.35);
    }
  }

  /**
   * Realistic 18th-Century Broadside Cannon Volley:
   * - Stereo bow-to-stern gun-deck ripple
   * - Sharp flintlock ignition crack + supersonic muzzle transient
   * - Deep black-powder chest-punch shockwave
   * - Thick rolling smoke roar + timber gun-carriage recoil + distant sea echo
   */
  public playCannonFire(count = 5, distanceAtten = 1): void {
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

    const vol = Math.min(1, Math.max(0.14, distanceAtten));
    const shots = Math.min(Math.max(3, count), 7);
    const now = this.ctx.currentTime;

    for (let i = 0; i < shots; i++) {
      const frac = shots > 1 ? i / (shots - 1) : 0.5;
      const pan = (frac - 0.5) * 1.15;
      const delay = i * 0.044 + Math.random() * 0.028;
      const t = now + delay;

      // 1. Crisp supersonic muzzle crack (short high-passed transient snap)
      const crack = this.ctx.createBufferSource();
      crack.buffer = this.whiteNoiseBuffer;
      const crackHp = this.ctx.createBiquadFilter();
      crackHp.type = 'bandpass';
      crackHp.frequency.setValueAtTime(1950 + Math.random() * 650, t);
      crackHp.Q.value = 0.75;
      const crackGain = this.ctx.createGain();
      crackGain.gain.setValueAtTime(0.68 * vol, t);
      crackGain.gain.exponentialRampToValueAtTime(0.001, t + 0.055 + Math.random() * 0.02);
      crack.connect(crackHp);
      crackHp.connect(crackGain);
      this.connectPanned(crackGain, pan, this.cannonBus);
      crack.start(t, Math.random() * 0.8, 0.09);

      // 2. Deep Black-Powder Chest Shockwave (145Hz -> 27Hz)
      const thump = this.ctx.createOscillator();
      const thumpGain = this.ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(145 + Math.random() * 24, t);
      thump.frequency.exponentialRampToValueAtTime(26, t + 0.34);
      thumpGain.gain.setValueAtTime(0.66 * vol, t);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      thump.connect(thumpGain);
      this.connectPanned(thumpGain, pan * 0.65, this.cannonBus);
      thump.start(t);
      thump.stop(t + 0.44);

      // 3. Thick Barrel Boom Body (low-passed rolling black-powder explosion)
      const blast = this.ctx.createBufferSource();
      blast.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3400 + Math.random() * 600, t);
      lp.frequency.exponentialRampToValueAtTime(115, t + 0.92);
      lp.Q.value = 1.1;

      const bGain = this.ctx.createGain();
      bGain.gain.setValueAtTime(0.68 * vol, t);
      bGain.gain.exponentialRampToValueAtTime(0.001, t + 0.98);

      blast.connect(lp);
      lp.connect(bGain);
      this.connectPanned(bGain, pan, this.cannonBus);
      bGain.connect(this.reverbBus);
      blast.start(t, Math.random() * 0.9, 1.05);

      // 4. Lead shot iron-ball air rip ("WHIZZ") + oak carriage recoil bump
      if (i % 2 === 0) {
        const rip = this.ctx.createBufferSource();
        rip.buffer = this.whiteNoiseBuffer;
        const ripFilter = this.ctx.createBiquadFilter();
        ripFilter.type = 'bandpass';
        ripFilter.frequency.setValueAtTime(2400, t + 0.02);
        ripFilter.frequency.exponentialRampToValueAtTime(460, t + 0.34);
        ripFilter.Q.value = 2.8;
        const rGain = this.ctx.createGain();
        rGain.gain.setValueAtTime(0.16 * vol, t + 0.02);
        rGain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
        rip.connect(ripFilter);
        ripFilter.connect(rGain);
        this.connectPanned(rGain, pan, this.dryBus);
        rip.start(t + 0.02, Math.random() * 0.6, 0.42);
      }

      // Subtle heavy oak deck carriage thud on recoil (120ms later)
      if (i === 0 || i === shots - 1) {
        const creak = this.ctx.createOscillator();
        const creakG = this.ctx.createGain();
        creak.type = 'triangle';
        creak.frequency.setValueAtTime(92, t + 0.14);
        creak.frequency.exponentialRampToValueAtTime(48, t + 0.25);
        creakG.gain.setValueAtTime(0.15 * vol, t + 0.14);
        creakG.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        creak.connect(creakG);
        this.connectPanned(creakG, pan, this.dryBus);
        creak.start(t + 0.14);
        creak.stop(t + 0.30);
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

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(heavy ? 680 : 1140, t);
    bp.Q.value = 1.5;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime((heavy ? 0.72 : 0.48) * vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.52 : 0.30));

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(this.dryBus);
    gain.connect(this.reverbBus);
    noise.start(t, Math.random(), 0.55);
  }

  public playWaterSplash(intensity = 1, distanceAtten = 1): void {
    if (!this.enabled || !this.ctx || !this.dryBus || !this.whiteNoiseBuffer) return;
    const vol = Math.min(1, Math.max(0.08, distanceAtten)) * Math.min(1.25, intensity);
    const t = this.ctx.currentTime;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.whiteNoiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1850, t);
    bp.frequency.exponentialRampToValueAtTime(260, t + 0.68);
    bp.Q.value = 0.65;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.36 * vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.74);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(this.dryBus);
    noise.start(t, Math.random() * 0.7, 0.78);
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
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(640, t);
    lp.frequency.exponentialRampToValueAtTime(58, t + 2.9);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.01, t);
    g.gain.linearRampToValueAtTime(0.68, t + 0.10);
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.95);

    noise.connect(lp);
    lp.connect(g);
    this.connectPanned(g, pan, this.dryBus);
    g.connect(this.reverbBus);
    noise.start(t, Math.random() * 0.35, 3.0);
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

  public playAbilityActivate(): void {
    if (!this.enabled || !this.ctx || !this.dryBus || !this.reverbBus) return;
    const t = this.ctx.currentTime;
    // Commanding brass horn + harmonic fifth chord
    [220, 329.63, 440, 659.25].forEach((freq, idx) => {
      if (!this.ctx || !this.dryBus || !this.reverbBus) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx < 2 ? 'sawtooth' : 'triangle';
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1600, t);
      osc.frequency.setValueAtTime(freq, t + idx * 0.045);
      g.gain.setValueAtTime(0.001, t + idx * 0.045);
      g.gain.linearRampToValueAtTime(idx < 2 ? 0.14 : 0.12, t + idx * 0.045 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.045 + 0.65);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.dryBus);
      g.connect(this.reverbBus);
      osc.start(t + idx * 0.045);
      osc.stop(t + idx * 0.045 + 0.7);
    });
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
   * Raising anchor / unfurling sails windlass & canvas billow cue
   */
  public playSailSet(level: number, fromAnchored = false): void {
    if (!this.enabled || !this.ctx || !this.dryBus || !this.reverbBus || !this.noiseBuffer) return;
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

    // Canvas sail billow & rigging snap
    const sailT = fromAnchored ? now + 0.14 : now;
    const whoosh = this.ctx.createBufferSource();
    whoosh.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(320, sailT);
    bp.frequency.exponentialRampToValueAtTime(level >= 2 ? 980 : 680, sailT + 0.16);
    bp.frequency.exponentialRampToValueAtTime(240, sailT + 0.45);
    bp.Q.value = 0.85;
    const wg = this.ctx.createGain();
    wg.gain.setValueAtTime(0.001, sailT);
    wg.gain.linearRampToValueAtTime(level >= 2 ? 0.28 : 0.19, sailT + 0.08);
    wg.gain.exponentialRampToValueAtTime(0.001, sailT + 0.48);
    whoosh.connect(bp);
    bp.connect(wg);
    wg.connect(this.dryBus);
    wg.connect(this.reverbBus);
    whoosh.start(sailT, 0.1, 0.52);
  }
}
