/**
 * Procedural Web Audio synthesizer for Cairo Drive:
 *  - Dynamic RPM-linked engine hum
 *  - Soft horn chime (H)
 *  - Door click on entering/exiting vehicle (X)
 *  - Subtle footsteps on foot
 *  - Gentle distant city breeze / Nile ambience
 */
export class CairoAudio {
  private ctx: AudioContext | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSub: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private brakeGain: GainNode | null = null;
  private brakeFilter: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private unlocked = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.28;
      this.masterGain.connect(this.ctx.destination);

      // Engine harmonic pair
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      filter.Q.value = 1.6;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;

      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 54;

      this.engineSub = this.ctx.createOscillator();
      this.engineSub.type = 'triangle';
      this.engineSub.frequency.value = 27;

      this.engineOsc.connect(filter);
      this.engineSub.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);

      this.engineOsc.start();
      this.engineSub.start();

      // Continuous filtered brake scrub / ABS squeal noise source
      const noiseLen = Math.floor(this.ctx.sampleRate * 1.0);
      const noiseBuf = this.ctx.createBuffer(1, noiseLen, this.ctx.sampleRate);
      const nData = noiseBuf.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) {
        nData[i] = Math.random() * 2 - 1;
      }
      const brakeNoise = this.ctx.createBufferSource();
      brakeNoise.buffer = noiseBuf;
      brakeNoise.loop = true;
      this.brakeFilter = this.ctx.createBiquadFilter();
      this.brakeFilter.type = 'bandpass';
      this.brakeFilter.frequency.value = 1150;
      this.brakeFilter.Q.value = 2.8;
      this.brakeGain = this.ctx.createGain();
      this.brakeGain.gain.value = 0;
      brakeNoise.connect(this.brakeFilter);
      this.brakeFilter.connect(this.brakeGain);
      this.brakeGain.connect(this.masterGain);
      brakeNoise.start();

      this.unlocked = true;
    } catch {
      // Ignore environments that block Web Audio
    }
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.28, this.ctx.currentTime, 0.04);
    }
  }

  public updateEngine(inCar: boolean, speedKmh: number, throttle: number, boosting: boolean): void {
    if (!this.ctx || !this.engineGain || !this.engineOsc || !this.engineSub) return;
    const now = this.ctx.currentTime;
    if (!inCar || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.12);
      return;
    }
    const rpmNorm = Math.min(1, (speedKmh % 42) / 42 * 0.65 + (speedKmh / 220) * 0.35 + (boosting ? 0.2 : 0));
    const baseFreq = 46 + rpmNorm * 108 + Math.abs(throttle) * 14;
    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.06);
    this.engineSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.06);
    const vol = 0.055 + Math.abs(throttle) * 0.065 + (boosting ? 0.04 : 0);
    this.engineGain.gain.setTargetAtTime(vol, now, 0.08);
  }

  public updateBraking(intensity: number, absActive: boolean): void {
    if (!this.ctx || !this.brakeGain || !this.brakeFilter) return;
    const now = this.ctx.currentTime;
    if (this.muted || intensity <= 0.04) {
      this.brakeGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }
    const pulse = absActive ? 0.72 + 0.28 * Math.sin(now * 85) : 1.0;
    this.brakeFilter.frequency.setTargetAtTime(absActive ? 1320 : 940, now, 0.04);
    this.brakeGain.gain.setTargetAtTime(Math.min(0.085, intensity * 0.075) * pulse, now, 0.04);
  }

  public playDoorClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.085);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playHorn(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (const freq of [392, 494]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1200;
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.025);
      g.gain.setValueAtTime(0.1, now + 0.24);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.36);
    }
  }

  public playImpact(strength = 0.6): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(96, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.16);
    g.gain.setValueAtTime(0.22 * Math.min(1, strength), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playShotgunBackfire(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Sharp high-pressure noise pop
    const len = Math.floor(this.ctx.sampleRate * 0.32);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(2400, now);
    filt.frequency.exponentialRampToValueAtTime(450, now + 0.28);
    filt.Q.value = 3.5;
    const nG = this.ctx.createGain();
    nG.gain.setValueAtTime(0.75, now);
    nG.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    noise.connect(filt);
    filt.connect(nG);
    nG.connect(this.masterGain);
    noise.start(now);

    // Deep punchy sub-boom
    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(35, now + 0.25);
    subG.gain.setValueAtTime(0.5, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    sub.connect(subG);
    subG.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.3);
  }

  public playExplosion(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Deep sub-bass boom drop
    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(118, now);
    sub.frequency.exponentialRampToValueAtTime(22, now + 0.72);
    subG.gain.setValueAtTime(0.45, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    const subFilt = this.ctx.createBiquadFilter();
    subFilt.type = 'lowpass';
    subFilt.frequency.setValueAtTime(280, now);
    sub.connect(subFilt);
    subFilt.connect(subG);
    subG.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.9);

    // Filtered roaring debris noise burst
    const len = Math.floor(this.ctx.sampleRate * 1.15);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.35);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(1850, now);
    filt.frequency.exponentialRampToValueAtTime(140, now + 1.05);
    const nG = this.ctx.createGain();
    nG.gain.setValueAtTime(0.62, now);
    nG.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
    noise.connect(filt);
    filt.connect(nG);
    nG.connect(this.masterGain);
    noise.start(now);
  }

  public playFootstep(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const pitch = 78 + (Math.random() - 0.5) * 16;
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.045);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public dispose(): void {
    try {
      this.engineOsc?.stop();
      this.engineSub?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.unlocked = false;
  }
}
