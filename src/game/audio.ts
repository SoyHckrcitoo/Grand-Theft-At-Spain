import { GameSettings, RadioStation } from '../types/game';
import { RADIO_STATIONS } from './worldData';

export class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private radioGain: GainNode | null = null;
  private scoreGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private masterVol = 0.65;
  private sfxVol = 0.75;
  private radioVol = 0.45;
  private radioStationIdx = 0;
  private radioStepTimer = 0;
  private radioStep = 0;
  private heistStepTimer = 0;
  private heistStep = 0;
  private stepTimer = 0;

  unlock(): void {
    if (this.ctx) {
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
    this.sfxGain = this.ctx.createGain();
    this.radioGain = this.ctx.createGain();
    this.scoreGain = this.ctx.createGain();

    // Gentle master compressor so multi-instrument chords & drums stay punchy without clipping
    const compressor = this.ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 14;
    compressor.ratio.value = 4;

    this.sfxGain.connect(this.masterGain);
    this.radioGain.connect(this.masterGain);
    this.scoreGain.connect(this.masterGain);
    this.masterGain.connect(compressor);
    compressor.connect(this.ctx.destination);
    this.applyVolumes();

    // Shared 1s noise buffer for crisp snare, hi-hat, cajón, and impact transients
    const sampleRate = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, sampleRate, sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;

    // Dual-oscillator car engine (warm sawtooth + deep sub octave)
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 54;
    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'triangle';
    this.engineSubOsc.frequency.value = 27;

    const engineFilter = this.ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 250;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc.connect(engineFilter);
    this.engineSubOsc.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfxGain);
    this.engineOsc.start();
    this.engineSubOsc.start();

    // Police two-tone siren oscillator
    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.value = 720;
    const sirenFilter = this.ctx.createBiquadFilter();
    sirenFilter.type = 'bandpass';
    sirenFilter.frequency.value = 920;
    sirenFilter.Q.value = 1.6;
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.value = 0;
    this.sirenOsc.connect(sirenFilter);
    sirenFilter.connect(this.sirenGain);
    this.sirenGain.connect(this.sfxGain);
    this.sirenOsc.start();
  }

  applySettings(settings: GameSettings): void {
    this.masterVol = settings.masterVolume;
    this.sfxVol = settings.sfxVolume;
    this.radioVol = settings.radioVolume;
    this.applyVolumes();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolumes();
  }

  isMuted(): boolean {
    return this.muted;
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.radioGain || !this.scoreGain) return;
    const t = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVol, t, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol, t, 0.04);
    this.radioGain.gain.setTargetAtTime(this.radioVol, t, 0.04);
    this.scoreGain.gain.setTargetAtTime(Math.max(0.28, this.radioVol * 0.88), t, 0.06);
  }

  cycleRadio(): RadioStation {
    this.radioStationIdx = (this.radioStationIdx + 1) % RADIO_STATIONS.length;
    this.playTone(640, 0.06, 'sine', 0.14);
    return RADIO_STATIONS[this.radioStationIdx];
  }

  getCurrentStation(): RadioStation {
    return RADIO_STATIONS[this.radioStationIdx];
  }

  silenceLoops(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engineGain?.gain.setTargetAtTime(0, t, 0.05);
    this.sirenGain?.gain.setTargetAtTime(0, t, 0.05);
  }

  updateLoops(
    dt: number,
    inVehicle: boolean,
    speedAbs: number,
    sirenActive: boolean,
    walkingSpeed: number,
    elapsed: number,
    heistOrChaseActive = false,
  ): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    // Engine loop
    if (this.engineOsc && this.engineSubOsc && this.engineGain) {
      if (inVehicle) {
        const rpmFreq = 46 + Math.min(138, speedAbs * 3.4);
        this.engineOsc.frequency.setTargetAtTime(rpmFreq, t, 0.06);
        this.engineSubOsc.frequency.setTargetAtTime(rpmFreq * 0.5, t, 0.06);
        this.engineGain.gain.setTargetAtTime(0.055 + Math.min(0.055, speedAbs * 0.0018), t, 0.08);
      } else {
        this.engineGain.gain.setTargetAtTime(0, t, 0.06);
      }
    }

    // Police two-tone European siren
    if (this.sirenOsc && this.sirenGain) {
      if (sirenActive) {
        const hiLo = Math.sin(elapsed * 5.8) > 0 ? 880 : 655;
        this.sirenOsc.frequency.setTargetAtTime(hiLo, t, 0.035);
        this.sirenGain.gain.setTargetAtTime(0.048, t, 0.05);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, t, 0.06);
      }
    }

    // Footstep cadence when walking on foot
    if (!inVehicle && walkingSpeed > 0.8) {
      this.stepTimer -= dt * (walkingSpeed / 4.5);
      if (this.stepTimer <= 0) {
        this.stepTimer = 0.42;
        this.playFootstep();
      }
    }

    if (this.muted) return;

    // Dynamic GTA-style Heist / Pursuit Score (plays even on foot during bank heist or wanted chases!)
    if (heistOrChaseActive && !inVehicle) {
      const stepSec = 60 / 118 / 4; // 16th-note pulse at 118 BPM
      this.heistStepTimer += dt;
      if (this.heistStepTimer >= stepSec) {
        this.heistStepTimer -= stepSec;
        this.playHeistScoreStep();
      }
      return;
    }

    // Multi-track Procedural Car Radio Synthesizer
    const station = RADIO_STATIONS[this.radioStationIdx];
    if (inVehicle && station.bpm > 0) {
      const stepSec = 60 / station.bpm / 4; // 16th-note resolution
      this.radioStepTimer += dt;
      if (this.radioStepTimer >= stepSec) {
        this.radioStepTimer -= stepSec;
        this.playRadioStep(station, heistOrChaseActive);
      }
    }
  }

  private playHeistScoreStep(): void {
    if (!this.ctx || !this.scoreGain) return;
    const step = this.heistStep++ % 16;
    const t = this.ctx.currentTime;
    const dest = this.scoreGain;

    // Driving pulse kick on 0, 6, 8, 12
    if (step === 0 || step === 6 || step === 8 || step === 12) {
      this.triggerKick(t, dest, 0.24, 98, 36);
    }
    // Tense ticking closed hi-hat on every 2nd 16th
    if (step % 2 === 1) {
      this.triggerHat(t, dest, step % 4 === 2 ? 0.075 : 0.042, 0.045);
    }
    // Sharp metallic snare accent
    if (step === 4 || step === 12) {
      this.triggerSnare(t, dest, 0.11);
    }

    // E minor / Phrygian heist bassline (E2=82.41, F2=87.31, G2=98, B2=123.47)
    const bassPattern = [82.41, 82.41, 0, 82.41, 98.0, 0, 87.31, 0, 82.41, 82.41, 0, 110.0, 98.0, 0, 87.31, 73.42];
    const bassHz = bassPattern[step];
    if (bassHz > 0) {
      this.triggerSynthBass(t, dest, bassHz, 0.13, 0.14);
    }

    // Suspense pad chord every bar
    if (step === 0) {
      this.triggerWarmPadChord(t, dest, [164.81, 196.0, 246.94, 329.63], 0.55, 0.042);
    } else if (step === 8) {
      this.triggerWarmPadChord(t, dest, [174.61, 220.0, 261.63, 349.23], 0.52, 0.038);
    }
  }

  private playRadioStep(station: RadioStation, chaseBoost: boolean): void {
    if (!this.ctx || !this.radioGain) return;
    const step = this.radioStep++ % 16;
    const t = this.ctx.currentTime;
    const dest = this.radioGain;

    // Andalusian Phrygian & Minor 7th progressions (semitones from station.rootHz)
    const phrygian = [0, 1, 4, 5, 7, 8, 10, 12];
    const minorScale = [0, 2, 3, 5, 7, 8, 10, 12];
    const semiToHz = (semi: number) => station.rootHz * Math.pow(2, semi / 12);

    if (station.id === 'radio_sol') {
      // Rumba Urbana: 808/Cajón groove + warm E-piano chords + acoustic Spanish guitar pluck
      if (step === 0 || step === 6 || step === 10) this.triggerKick(t, dest, 0.25, 108, 42);
      if (step === 4 || step === 12) this.triggerSnare(t, dest, 0.13);
      if (step % 2 === 1 || step === 14) this.triggerHat(t, dest, 0.045, 0.04);

      const barChordIdx = Math.floor((this.radioStep / 16) % 4);
      const chordProg = [
        [0, 4, 7, 10], // I7
        [-2, 2, 5, 8], // bVII
        [-4, 0, 3, 7], // bVI
        [-5, -1, 2, 5], // V
      ];
      if (step === 0 || step === 6) {
        const freqs = chordProg[barChordIdx].map((s) => semiToHz(s));
        this.triggerWarmPadChord(t, dest, freqs, 0.34, 0.042);
      }

      const bassNotes = [0, 0, -5, 0, 4, 4, 5, 7];
      if (step % 2 === 0) {
        const bSemi = bassNotes[(step / 2) % bassNotes.length] - 12;
        this.triggerSynthBass(t, dest, semiToHz(bSemi), 0.14, 0.13);
      }

      const guitarSeq = [12, -1, 10, 8, -1, 7, 4, 5, 7, -1, 5, 4, 1, -1, 4, 0];
      const gDeg = guitarSeq[step];
      if (gDeg >= 0) {
        this.triggerPluckedGuitar(t, dest, semiToHz(phrygian[gDeg % phrygian.length] + (gDeg >= 8 ? 12 : 0)), 0.085);
      }
    } else if (station.id === 'radio_castellana') {
      // Electrónica Ibérica: 4-on-the-floor club groove + off-beat bass + neon synth lead
      if (step % 4 === 0) this.triggerKick(t, dest, chaseBoost ? 0.3 : 0.27, 125, 40);
      if (step === 4 || step === 12) this.triggerSnare(t, dest, 0.15);
      if (step % 4 === 2) this.triggerHat(t, dest, 0.08, 0.09);
      else if (step % 2 === 1) this.triggerHat(t, dest, 0.035, 0.035);

      const bassProg = [0, 0, 3, 3, 5, 5, 7, 10];
      if (step % 2 === 1) {
        const bSemi = bassProg[Math.floor(step / 2) % bassProg.length] - 12;
        this.triggerSynthBass(t, dest, semiToHz(bSemi), 0.11, 0.14);
      }

      const arp = [0, 3, 7, 10, 12, 10, 7, 3, 0, 5, 8, 12, 10, 7, 5, 3];
      if (step % 2 === 0 || chaseBoost) {
        const leadHz = semiToHz(minorScale[arp[step] % minorScale.length] + (arp[step] >= 12 ? 12 : 0));
        this.triggerLeadSynth(t, dest, leadHz, 0.14, 0.065);
      }
      if (step === 0) {
        this.triggerWarmPadChord(t, dest, [0, 3, 7, 10].map(semiToHz), 0.5, 0.038);
      }
    } else {
      // Retiro Clásica: Spanish Guitar Synth + lush strings pad + soft rim percussion
      if (step === 0 || step === 8) this.triggerKick(t, dest, 0.14, 85, 38);
      if (step === 4 || step === 12) this.triggerHat(t, dest, 0.03, 0.04);

      if (step === 0 || step === 8) {
        const chord = step === 0 ? [0, 4, 7, 12] : [-4, 0, 3, 7];
        this.triggerWarmPadChord(t, dest, chord.map(semiToHz), 0.65, 0.048);
      }
      const fingerpick = [0, 4, 7, 12, 7, 4, 1, 5, 8, 12, 8, 5, 0, 4, 7, 4];
      const deg = fingerpick[step];
      this.triggerPluckedGuitar(t, dest, semiToHz(phrygian[deg % phrygian.length] + (deg >= 12 ? 12 : 0)), 0.09);
    }
  }

  private triggerKick(t: number, dest: AudioNode, vol: number, startHz: number, endHz: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, t);
    osc.frequency.exponentialRampToValueAtTime(endHz, t + 0.085);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  private triggerSnare(t: number, dest: AudioNode, vol: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1100;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(vol, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    src.connect(hp);
    hp.connect(ng);
    ng.connect(dest);
    src.start(t);
    src.stop(t + 0.15);

    // Body transient
    const body = this.ctx.createOscillator();
    const bg = this.ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(190, t);
    body.frequency.exponentialRampToValueAtTime(95, t + 0.06);
    bg.gain.setValueAtTime(vol * 0.7, t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    body.connect(bg);
    bg.connect(dest);
    body.start(t);
    body.stop(t + 0.09);
  }

  private triggerHat(t: number, dest: AudioNode, vol: number, decay: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    src.connect(hp);
    hp.connect(g);
    g.connect(dest);
    src.start(t);
    src.stop(t + decay + 0.01);
  }

  private triggerSynthBass(t: number, dest: AudioNode, freq: number, dur: number, vol: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(680, t);
    lp.frequency.exponentialRampToValueAtTime(190, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(lp);
    lp.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private triggerPluckedGuitar(t: number, dest: AudioNode, freq: number, vol: number): void {
    if (!this.ctx) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, t);
    osc2.frequency.setValueAtTime(freq * 2, t);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2800, t);
    lp.frequency.exponentialRampToValueAtTime(520, t + 0.24);

    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.001, t);
    g1.gain.linearRampToValueAtTime(vol, t + 0.008);
    g1.gain.exponentialRampToValueAtTime(0.001, t + 0.34);

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.22;

    osc1.connect(lp);
    osc2.connect(g2);
    g2.connect(lp);
    lp.connect(g1);
    g1.connect(dest);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 0.36);
    osc2.stop(t + 0.36);
  }

  private triggerLeadSynth(t: number, dest: AudioNode, freq: number, dur: number, vol: number): void {
    if (!this.ctx) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq * 0.996, t);
    osc2.frequency.setValueAtTime(freq * 1.004, t);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, t);
    lp.frequency.exponentialRampToValueAtTime(900, t + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc1.connect(lp);
    osc2.connect(lp);
    lp.connect(g);
    g.connect(dest);
    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + dur + 0.02);
    osc2.stop(t + dur + 0.02);
  }

  private triggerWarmPadChord(t: number, dest: AudioNode, freqs: number[], dur: number, vol: number): void {
    if (!this.ctx) return;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1150;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    lp.connect(g);
    g.connect(dest);

    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      osc.connect(lp);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    }
  }

  playFootstep(): void {
    const pitch = 92 + (Math.random() - 0.5) * 20;
    this.playTone(pitch, 0.055, 'triangle', 0.065);
  }

  playJump(): void {
    this.playTone(210, 0.12, 'sine', 0.12, 340);
  }

  playDoor(): void {
    this.playTone(130, 0.09, 'square', 0.11, 85);
  }

  playImpact(intensity = 1): void {
    const vol = Math.min(0.28, 0.08 + intensity * 0.12);
    this.playTone(88, 0.16, 'sawtooth', vol, 42);
    if (this.ctx && this.sfxGain) {
      this.triggerSnare(this.ctx.currentTime, this.sfxGain, Math.min(0.18, intensity * 0.12));
    }
  }

  playPunch(): void {
    this.playTone(135, 0.11, 'triangle', 0.22, 48);
    if (this.ctx && this.sfxGain) {
      this.triggerSnare(this.ctx.currentTime, this.sfxGain, 0.16);
    }
  }

  playCashGrab(): void {
    if (this.ctx && this.sfxGain) {
      this.triggerHat(this.ctx.currentTime, this.sfxGain, 0.18, 0.09);
    }
    this.playTone(659.25, 0.1, 'triangle', 0.16);
    setTimeout(() => this.playTone(987.77, 0.14, 'triangle', 0.16), 70);
    setTimeout(() => this.playTone(1318.5, 0.22, 'sine', 0.16), 145);
  }

  playBankAlarm(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const base = this.ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      const start = base + i * 0.24;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(i % 2 === 0 ? 1040 : 780, start);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.value = 1100;
      g.gain.setValueAtTime(0.14, start);
      g.gain.exponentialRampToValueAtTime(0.002, start + 0.2);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.22);
    }
  }

  playCutsceneSting(): void {
    if (!this.ctx || !this.scoreGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    this.triggerSynthBass(t, this.scoreGain, 73.42, 0.65, 0.14);
    this.triggerWarmPadChord(t, this.scoreGain, [146.83, 220.0, 261.63, 329.63], 0.85, 0.065);
  }

  playPickup(): void {
    this.playTone(587.33, 0.11, 'sine', 0.16);
    setTimeout(() => this.playTone(880, 0.18, 'sine', 0.16), 75);
  }

  playMissionComplete(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.22, 'triangle', 0.18), idx * 95);
    });
  }

  playUiClick(): void {
    this.playTone(520, 0.04, 'sine', 0.08);
  }

  playHorn(): void {
    this.playTone(392, 0.18, 'sawtooth', 0.09);
    this.playTone(493.88, 0.18, 'sawtooth', 0.08);
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    endFreq?: number,
  ): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
    }
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  dispose(): void {
    this.silenceLoops();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
