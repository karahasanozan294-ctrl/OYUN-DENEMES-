/**
 * Boss Battle Music Controller for Legendary Ships.
 * Priority:
 *  1. User-selected custom audio track persisted in IndexedDB (looped, smooth fade-in / 2s fade-out)
 *  2. Bundled/hosted ./audio/legendary_battle.mp3 (auto-probed, looped, smooth fade-in / 2s fade-out)
 *  3. Procedural Web Audio API D-minor boss battle music fallback (cello ostinato, war drums, brass)
 */

const midiToFreq = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

// 4-bar epic D minor progression (MIDI root notes)
const BAR_CHORDS: { bass: number; brass: number[] }[] = [
  { bass: 38, brass: [50, 53, 57] }, // Dm (D2, D3-F3-A3)
  { bass: 34, brass: [46, 50, 53] }, // Bb (Bb1, Bb2-D3-F3)
  { bass: 43, brass: [55, 58, 62] }, // Gm (G2, G3-Bb3-D4)
  { bass: 33, brass: [45, 49, 52] }, // A  (A1, A2-C#3-E3)
];

// Tense 8th-note cello ostinato pattern offsets from bar root
const OSTINATO_SEMITONES = [0, 0, 12, 0, 3, 0, 7, 5];

const DEFAULT_MP3_PATH = './audio/legendary_battle.mp3';
const FADE_IN_SEC = 2.0;
const FADE_OUT_SEC = 2.5;
const EXTERNAL_MAX_VOLUME = 0.58;

export class BossMusicPlayer {
  private active = false;
  private fadingOut = false;
  private fadeLevel = 0;

  // Procedural synth fallback state
  private stepAccum = 0;
  private eighthIdx = 0;
  private bpm = 126;

  // External HTML5 Audio state (IndexedDB custom track or ./audio/legendary_battle.mp3)
  private audioEl: HTMLAudioElement | null = null;
  private customObjectUrl: string | null = null;
  private customTrackName: string | null = null;
  private activeSourceUrl: string | null = null;
  private usingExternal = false;
  private externalFailed = false;
  private defaultTrackUnavailable = false;
  private playPromiseInFlight = false;

  public get isPlaying(): boolean {
    return this.active;
  }

  public get isAudible(): boolean {
    return this.active || this.fadingOut;
  }

  public getCustomTrackName(): string | null {
    return this.customTrackName;
  }

  public setCustomTrack(blob: Blob | null, name?: string): void {
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
      this.customObjectUrl = null;
    }

    if (blob) {
      this.customObjectUrl = URL.createObjectURL(blob);
      this.customTrackName = name || 'ozel_savas_muzigi.mp3';
      this.externalFailed = false;
    } else {
      this.customTrackName = null;
      this.externalFailed = false;
      this.defaultTrackUnavailable = false;
    }

    // Reload active audio source cleanly if battle music is currently active
    this.activeSourceUrl = null;
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
    }
    this.usingExternal = false;

    if (this.active) {
      this.tryStartExternal();
    }
  }

  public start(): void {
    if (this.active) return;
    const wasSilent = !this.fadingOut;
    this.active = true;
    this.fadingOut = false;
    if (wasSilent) {
      this.fadeLevel = 0;
      this.stepAccum = 0.01;
      this.eighthIdx = 0;
    }
    this.tryStartExternal();
  }

  public stop(): void {
    if (!this.active && !this.fadingOut) return;
    this.active = false;
    if (this.fadeLevel > 0.001) {
      this.fadingOut = true;
    } else {
      this.finalizeStop();
    }
  }

  public stopImmediate(): void {
    this.active = false;
    this.finalizeStop();
  }

  public update(
    dt: number,
    routing: { ctx: AudioContext; bus: AudioNode } | null
  ): void {
    if (!this.active && !this.fadingOut) return;

    // Smooth fade-in / 2-second fade-out envelope
    if (this.active) {
      this.fadeLevel = Math.min(1, this.fadeLevel + dt / FADE_IN_SEC);
    } else if (this.fadingOut) {
      this.fadeLevel = Math.max(0, this.fadeLevel - dt / FADE_OUT_SEC);
      if (this.fadeLevel <= 0.001) {
        this.finalizeStop();
        return;
      }
    }

    // Update external MP3 playback if available
    if (this.usingExternal && this.audioEl) {
      if (!routing) {
        this.audioEl.volume = 0;
        return;
      }
      this.audioEl.volume = Math.max(0, Math.min(1, this.fadeLevel * EXTERNAL_MAX_VOLUME));
      if (this.active && this.audioEl.paused && !this.playPromiseInFlight) {
        this.attemptAudioPlay(this.audioEl);
      }
      return;
    }

    // Fallback: synthesized D-minor boss battle music
    if (!routing) return;

    const secPerEighth = 60 / this.bpm / 2;
    this.stepAccum -= dt;
    if (this.stepAccum > 0) return;
    this.stepAccum += secPerEighth;

    const { ctx, bus } = routing;
    const stepInBar = this.eighthIdx % 8;
    const barIdx = Math.floor(this.eighthIdx / 8) % BAR_CHORDS.length;
    const chord = BAR_CHORDS[barIdx];
    const env = Math.max(0.05, this.fadeLevel);

    // 1. Driving fast D-minor cello/bass ostinato
    const semi = OSTINATO_SEMITONES[stepInBar];
    this.playCelloPulse(
      ctx,
      bus,
      midiToFreq(chord.bass + semi),
      secPerEighth * 0.85,
      (stepInBar % 2 === 0 ? 0.068 : 0.048) * env
    );

    // 2. Deep reverberant war drums (double downbeat + syncopated offbeat hits)
    if (stepInBar === 0 || stepInBar === 3 || stepInBar === 4 || stepInBar === 6) {
      this.playWarDrum(ctx, bus, stepInBar === 0 || stepInBar === 4, env);
    }

    // 3. Heavy low brass chord swells at bar start
    if (stepInBar === 0) {
      const barDur = secPerEighth * 7.6;
      this.playBrassChord(ctx, bus, chord.brass, barDur, env);
    }

    this.eighthIdx = (this.eighthIdx + 1) % 32;
  }

  public playVictoryFanfare(
    routing: { ctx: AudioContext; bus: AudioNode } | null
  ): void {
    if (!routing) return;
    const { ctx, bus } = routing;
    const now = ctx.currentTime;
    // Heroic D Major brass fanfare (D4 - F#4 - A4 - D5)
    const seq: { notes: number[]; time: number; dur: number }[] = [
      { notes: [50, 57, 62], time: 0, dur: 0.28 },
      { notes: [50, 57, 62], time: 0.24, dur: 0.28 },
      { notes: [54, 57, 66], time: 0.48, dur: 0.36 },
      { notes: [50, 57, 62, 66, 74], time: 0.86, dur: 1.85 },
    ];
    for (const hit of seq) {
      for (const midi of hit.notes) {
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(midiToFreq(midi), now + hit.time);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1600, now + hit.time);
        lp.frequency.exponentialRampToValueAtTime(620, now + hit.time + hit.dur);
        g.gain.setValueAtTime(0.001, now + hit.time);
        g.gain.linearRampToValueAtTime(0.042, now + hit.time + 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, now + hit.time + hit.dur);
        osc.connect(lp);
        lp.connect(g);
        g.connect(bus);
        osc.start(now + hit.time);
        osc.stop(now + hit.time + hit.dur + 0.05);
      }
    }
    this.playWarDrum(ctx, bus, true, 1);
  }

  public dispose(): void {
    this.active = false;
    this.fadingOut = false;
    this.fadeLevel = 0;
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.removeAttribute('src');
      this.audioEl.load();
      this.audioEl = null;
    }
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
      this.customObjectUrl = null;
    }
    this.activeSourceUrl = null;
    this.usingExternal = false;
  }

  private getTargetSourceUrl(): string | null {
    if (this.customObjectUrl) return this.customObjectUrl;
    if (!this.defaultTrackUnavailable) return DEFAULT_MP3_PATH;
    return null;
  }

  private ensureAudioEl(): HTMLAudioElement {
    if (!this.audioEl) {
      const el = new Audio();
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      el.addEventListener('error', () => {
        if (this.activeSourceUrl === DEFAULT_MP3_PATH) {
          this.defaultTrackUnavailable = true;
        } else if (this.activeSourceUrl && this.activeSourceUrl === this.customObjectUrl) {
          this.externalFailed = true;
        }
        this.usingExternal = false;
        this.activeSourceUrl = null;
      });
      this.audioEl = el;
    }
    return this.audioEl;
  }

  private tryStartExternal(): void {
    if (this.externalFailed) {
      this.usingExternal = false;
      return;
    }
    const targetUrl = this.getTargetSourceUrl();
    if (!targetUrl) {
      this.usingExternal = false;
      return;
    }
    const el = this.ensureAudioEl();
    if (this.activeSourceUrl !== targetUrl) {
      this.activeSourceUrl = targetUrl;
      el.src = targetUrl;
      el.currentTime = 0;
    }
    el.loop = true;
    el.volume = Math.max(0, Math.min(1, this.fadeLevel * EXTERNAL_MAX_VOLUME));
    this.usingExternal = true;
    this.attemptAudioPlay(el);
  }

  private attemptAudioPlay(el: HTMLAudioElement): void {
    if (this.playPromiseInFlight) return;
    this.playPromiseInFlight = true;
    const p = el.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        this.playPromiseInFlight = false;
        // Guard against race where player stopped/defeated boss while play() was resolving
        if (!this.active && !this.fadingOut) {
          el.pause();
          el.currentTime = 0;
          el.volume = 0;
        }
      }).catch((err: unknown) => {
        this.playPromiseInFlight = false;
        const name = (err as { name?: string })?.name || '';
        // If codec/file missing (not just autoplay gate or quick abort), fall back cleanly to synth
        if (name === 'NotSupportedError' || name === 'SecurityError' || el.error) {
          if (this.activeSourceUrl === DEFAULT_MP3_PATH) {
            this.defaultTrackUnavailable = true;
          } else {
            this.externalFailed = true;
          }
          this.usingExternal = false;
        }
      });
    } else {
      this.playPromiseInFlight = false;
    }
  }

  private finalizeStop(): void {
    this.fadingOut = false;
    this.fadeLevel = 0;
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
      this.audioEl.volume = 0;
    }
  }

  private playCelloPulse(
    ctx: AudioContext,
    bus: AudioNode,
    freq: number,
    dur: number,
    peak: number
  ): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(720, now);
    lp.frequency.exponentialRampToValueAtTime(240, now + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(Math.max(0.002, peak), now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(lp);
    lp.connect(g);
    g.connect(bus);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  private playBrassChord(
    ctx: AudioContext,
    bus: AudioNode,
    midis: number[],
    dur: number,
    env: number
  ): void {
    const now = ctx.currentTime;
    for (let i = 0; i < midis.length; i++) {
      const f = midiToFreq(midis[i]);
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc2.type = 'sawtooth';
      osc1.frequency.setValueAtTime(f, now);
      osc2.frequency.setValueAtTime(f * 1.005, now);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(260, now);
      lp.frequency.linearRampToValueAtTime(980, now + Math.min(0.65, dur * 0.35));
      lp.frequency.exponentialRampToValueAtTime(320, now + dur);
      lp.Q.value = 1.4;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(Math.max(0.002, 0.026 * env), now + 0.22);
      g.gain.setValueAtTime(Math.max(0.002, 0.022 * env), now + Math.max(0.3, dur - 0.35));
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc1.connect(lp);
      osc2.connect(lp);
      lp.connect(g);
      g.connect(bus);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + dur + 0.06);
      osc2.stop(now + dur + 0.06);
    }
  }

  private playWarDrum(ctx: AudioContext, bus: AudioNode, accent: boolean, env: number): void {
    const now = ctx.currentTime;
    // Deep kettle drum boom
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 112 : 94, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + (accent ? 0.36 : 0.22));

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(Math.max(0.002, (accent ? 0.14 : 0.075) * env), now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + (accent ? 0.42 : 0.25));

    osc.connect(g);
    g.connect(bus);
    osc.start(now);
    osc.stop(now + 0.46);
  }
}
