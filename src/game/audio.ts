import { GameSettings, RadioStation } from '../types/game';
import { RADIO_STATIONS } from './worldData';

export class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private radioGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;

  private muted = false;
  private masterVol = 0.6;
  private sfxVol = 0.7;
  private radioVol = 0.45;
  private radioStationIdx = 0;
  private radioStepTimer = 0;
  private radioStep = 0;
  private stepTimer = 0;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.radioGain = this.ctx.createGain();

    this.sfxGain.connect(this.masterGain);
    this.radioGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);
    this.applyVolumes();

    // Continuous low engine oscillator (gain 0 when on foot)
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    const engineFilter = this.ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 240;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfxGain);
    this.engineOsc.start();

    // Continuous police siren oscillator (gain 0 unless active pursuit)
    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.value = 720;
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.value = 0;
    this.sirenOsc.connect(this.sirenGain);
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
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.radioGain) return;
    const t = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVol, t, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol, t, 0.04);
    this.radioGain.gain.setTargetAtTime(this.radioVol, t, 0.04);
  }

  cycleRadio(): RadioStation {
    this.radioStationIdx = (this.radioStationIdx + 1) % RADIO_STATIONS.length;
    this.playTone(620, 0.06, 'sine', 0.14);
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
  ): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    // Engine loop
    if (this.engineOsc && this.engineGain) {
      if (inVehicle) {
        const rpmFreq = 46 + Math.min(130, speedAbs * 3.4);
        this.engineOsc.frequency.setTargetAtTime(rpmFreq, t, 0.06);
        this.engineGain.gain.setTargetAtTime(0.06 + Math.min(0.06, speedAbs * 0.002), t, 0.08);
      } else {
        this.engineGain.gain.setTargetAtTime(0, t, 0.06);
      }
    }

    // Police siren loop
    if (this.sirenOsc && this.sirenGain) {
      if (sirenActive) {
        const wail = 760 + Math.sin(elapsed * 5.2) * 190;
        this.sirenOsc.frequency.setTargetAtTime(wail, t, 0.03);
        this.sirenGain.gain.setTargetAtTime(0.055, t, 0.05);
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

    // Procedural Radio synthesizer while inside a vehicle
    const station = RADIO_STATIONS[this.radioStationIdx];
    if (inVehicle && station.bpm > 0 && !this.muted) {
      const beatSec = 60 / station.bpm / 2;
      this.radioStepTimer += dt;
      if (this.radioStepTimer >= beatSec) {
        this.radioStepTimer -= beatSec;
        this.playRadioStep(station);
      }
    }
  }

  private playRadioStep(station: RadioStation): void {
    if (!this.ctx || !this.radioGain) return;
    const step = this.radioStep++ % 8;
    const t = this.ctx.currentTime;

    // Spanish Phrygian / Andalusian cadence intervals (semitones)
    const scale = [0, 1, 4, 5, 7, 8, 10, 12];
    const pattern =
      station.id === 'radio_sol'
        ? [0, 4, 7, 4, 5, 4, 1, 0]
        : station.id === 'radio_castellana'
        ? [0, 0, 7, 5, 3, 7, 10, 7]
        : [0, 4, 7, 12, 8, 7, 4, 1];

    const semi = pattern[step];
    const freq = station.rootHz * Math.pow(2, (scale[semi % scale.length] + (semi >= 12 ? 12 : 0)) / 12);

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = station.id === 'radio_castellana' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, t);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = station.id === 'radio_retiro' ? 1200 : 1800;

    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.08, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.radioGain);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  playFootstep(): void {
    const pitch = 95 + (Math.random() - 0.5) * 20;
    this.playTone(pitch, 0.055, 'triangle', 0.07);
  }

  playJump(): void {
    this.playTone(210, 0.12, 'sine', 0.12, 340);
  }

  playDoor(): void {
    this.playTone(130, 0.09, 'square', 0.12, 85);
  }

  playImpact(intensity = 1): void {
    const vol = Math.min(0.28, 0.08 + intensity * 0.12);
    this.playTone(88, 0.16, 'sawtooth', vol, 42);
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
