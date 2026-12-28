/**
 * Procedural Web Audio Sea Shanty Player
 * Synthesizes 4 classic pirate melodies with concertina/flute lead + rhythmic deck drum.
 * Zero external audio files required.
 */

export interface ShantyTrack {
  id: string;
  title: string;
  bpm: number;
  // [midiNote (0 = rest), durationInBeats]
  melody: [number, number][];
  // Low bass/drone root midi notes cycling each bar
  droneMidi: number[];
}

const midiToFreq = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

export const SHANTY_TRACKS: ShantyTrack[] = [
  {
    id: 'drunken_sailor',
    title: 'Drunken Sailor',
    bpm: 132,
    droneMidi: [50, 50, 48, 48, 50, 50, 45, 50],
    melody: [
      // A A A A A A D F A
      [69, 1], [69, 0.5], [69, 0.5], [69, 1], [69, 0.5], [69, 0.5],
      [69, 1], [62, 1], [65, 1], [69, 1],
      // G G G G G G C E G
      [67, 1], [67, 0.5], [67, 0.5], [67, 1], [67, 0.5], [67, 0.5],
      [67, 1], [60, 1], [64, 1], [67, 1],
      // A A A A A A B C
      [69, 1], [69, 0.5], [69, 0.5], [69, 1], [69, 0.5], [69, 0.5],
      [69, 1], [71, 1], [72, 1], [74, 1],
      // C A G E D
      [72, 1], [69, 1], [67, 1], [64, 1], [62, 2], [62, 2],
    ],
  },
  {
    id: 'wellerman',
    title: 'Wellerman',
    bpm: 112,
    droneMidi: [45, 45, 50, 45, 48, 48, 43, 45],
    melody: [
      // There once was a ship that put to sea
      [64, 0.5], [69, 0.5], [69, 0.5], [69, 0.5], [72, 0.5], [71, 0.5], [69, 0.5], [71, 0.5],
      [72, 1], [72, 0.5], [74, 0.5], [72, 1], [0, 1],
      // The name of the ship was the Billy O' Tea
      [64, 0.5], [69, 0.5], [69, 0.5], [69, 0.5], [72, 0.5], [71, 0.5], [69, 0.5], [67, 0.5],
      [64, 1], [64, 0.5], [62, 0.5], [64, 1], [0, 1],
      // Chorus: Soon may the Wellerman come
      [76, 1.5], [76, 0.5], [74, 1], [72, 1],
      [72, 1], [69, 0.5], [69, 0.5], [69, 1], [0, 1],
      // To bring us sugar and tea and rum
      [74, 1], [74, 0.5], [74, 0.5], [74, 1], [72, 1],
      [71, 1], [69, 0.5], [67, 0.5], [69, 2],
    ],
  },
  {
    id: 'leave_her_johnny',
    title: 'Leave Her, Johnny',
    bpm: 94,
    droneMidi: [43, 48, 43, 50, 43, 48, 50, 43],
    melody: [
      [67, 1], [71, 1], [74, 1.5], [72, 0.5],
      [71, 1], [67, 1], [64, 1.5], [0, 0.5],
      [67, 1], [69, 1], [71, 1.5], [69, 0.5],
      [67, 1], [64, 1], [62, 1.5], [0, 0.5],
      [74, 1.5], [76, 0.5], [74, 1], [71, 1],
      [72, 1.5], [71, 0.5], [69, 1], [67, 1],
      [69, 1], [71, 1], [67, 1], [64, 1],
      [67, 3], [0, 1],
    ],
  },
  {
    id: 'randy_dandy',
    title: 'Randy Dandy O',
    bpm: 120,
    droneMidi: [40, 40, 43, 43, 45, 43, 47, 40],
    melody: [
      [64, 1], [67, 0.5], [67, 0.5], [71, 1], [69, 1],
      [67, 1], [64, 0.5], [62, 0.5], [64, 1], [0, 1],
      [64, 1], [67, 0.5], [69, 0.5], [71, 1], [74, 1],
      [71, 1], [69, 1], [67, 1.5], [0, 0.5],
      [71, 1], [74, 0.5], [74, 0.5], [76, 1], [74, 1],
      [71, 1], [69, 0.5], [67, 0.5], [69, 1], [0, 1],
      [67, 1], [69, 1], [71, 1], [67, 1],
      [64, 2], [64, 1], [0, 1],
    ],
  },
];

export class SeaShantyPlayer {
  private trackIndex = 0;
  private enabled = true;
  private playing = false;
  private noteIdx = 0;
  private nextNoteTimer = 0;
  private beatAccum = 0;
  private droneIdx = 0;

  public get currentTrack(): ShantyTrack {
    return SHANTY_TRACKS[this.trackIndex];
  }

  public get isPlaying(): boolean {
    return this.playing;
  }

  public get isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.playing = false;
  }

  public nextTrack(): ShantyTrack {
    this.trackIndex = (this.trackIndex + 1) % SHANTY_TRACKS.length;
    this.noteIdx = 0;
    this.nextNoteTimer = 0.05;
    this.droneIdx = 0;
    return this.currentTrack;
  }

  public update(
    dt: number,
    shouldPlay: boolean,
    routing: { ctx: AudioContext; bus: AudioNode } | null
  ): void {
    if (!this.enabled || !shouldPlay || !routing) {
      this.playing = false;
      return;
    }

    if (!this.playing) {
      this.playing = true;
      this.nextNoteTimer = 0.15;
    }

    const track = this.currentTrack;
    const secPerBeat = 60 / track.bpm;
    this.nextNoteTimer -= dt;
    this.beatAccum += dt;

    // Rhythmic deck stomp / hand drum every beat
    if (this.beatAccum >= secPerBeat) {
      this.beatAccum -= secPerBeat;
      const isDownbeat = this.droneIdx % 2 === 0;
      this.playDeckDrum(routing.ctx, routing.bus, isDownbeat);
      if (isDownbeat) {
        const dMidi = track.droneMidi[this.droneIdx % track.droneMidi.length];
        this.playDroneChord(routing.ctx, routing.bus, midiToFreq(dMidi), secPerBeat * 1.9);
      }
      this.droneIdx = (this.droneIdx + 1) % track.droneMidi.length;
    }

    // Concertina + wooden whistle lead melody
    if (this.nextNoteTimer <= 0) {
      const [midi, beats] = track.melody[this.noteIdx];
      const durSec = beats * secPerBeat;
      if (midi > 0) {
        this.playConcertinaNote(routing.ctx, routing.bus, midiToFreq(midi), durSec * 0.9);
      }
      this.nextNoteTimer = durSec;
      this.noteIdx = (this.noteIdx + 1) % track.melody.length;
    }
  }

  private playConcertinaNote(ctx: AudioContext, bus: AudioNode, freq: number, dur: number): void {
    const now = ctx.currentTime;
    // Slight detuned dual reed voice for authentic accordion/concertina shimmer
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 1.004, now);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(Math.min(2400, freq * 2.1), now);
    bp.Q.value = 1.6;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.052, now + 0.028);
    g.gain.setValueAtTime(0.044, now + Math.max(0.04, dur - 0.06));
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc1.connect(bp);
    osc2.connect(bp);
    bp.connect(g);
    g.connect(bus);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.02);
    osc2.stop(now + dur + 0.02);
  }

  private playDroneChord(ctx: AudioContext, bus: AudioNode, freq: number, dur: number): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.038, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(lp);
    lp.connect(g);
    g.connect(bus);
    osc.start(now);
    osc.stop(now + dur + 0.04);
  }

  private playDeckDrum(ctx: AudioContext, bus: AudioNode, strong: boolean): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(strong ? 102 : 128, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(strong ? 0.062 : 0.032, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g);
    g.connect(bus);
    osc.start(now);
    osc.stop(now + 0.14);
  }
}
