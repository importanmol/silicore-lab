/**
 * 100% Procedural Web Audio API Lab Sound Engine.
 * Synthesizes realistic hardware foley: metallic toggle switches, breadboard IC insertion,
 * jumper wire plug-in/unplug snaps, pulser microswitches, and short-circuit warning tone.
 */

class LabSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private volume = 0.7;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setEnabled(v: boolean) {
    this.enabled = v;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
  }

  /** Metallic toggle switch click (slightly brighter when flipping ON) */
  public playSwitchClick(isOn: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Short filtered noise burst for mechanical detent snap
    const bufSize = Math.floor(ctx.sampleRate * 0.022);
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.22));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = isOn ? 2400 : 1750;
    filter.Q.value = 2.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.32 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.024);

    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);

    // 2. Metallic resonant body ping
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isOn ? 580 : 410, now);
    osc.frequency.exponentialRampToValueAtTime(isOn ? 210 : 140, now + 0.028);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.22 * this.volume, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

    osc.connect(oscGain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.032);
  }

  /** Jumper wire pin inserted into breadboard spring clip */
  public playWirePlug() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.032);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18 * this.volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.038);

    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.042);
  }

  /** Jumper wire picked up / unplugged from hole for real-time shifting */
  public playWireUnplug() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(860, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.04);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.15 * this.volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.048);
  }

  /** DIP-14 IC seated firmly across the breadboard center trench */
  public playICPlace() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Low plastic thump
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.075);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.3 * this.volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);

    // Subtle multi-pin spring contact crackle
    const bufSize = Math.floor(ctx.sampleRate * 0.045);
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.35));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.14 * this.volume, now + 0.01);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    noise.connect(hp).connect(ng).connect(ctx.destination);
    noise.start(now + 0.008);
  }

  /** Component or wire removed */
  public playErase() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(120, now + 0.06);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.12 * this.volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    osc.connect(lp).connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  /** Tactile red pulser button press/release */
  public playPulser(pressed: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(pressed ? 1100 : 820, now);
    osc.frequency.exponentialRampToValueAtTime(pressed ? 420 : 280, now + 0.018);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.11 * this.volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.02);

    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.022);
  }

  /** Soft harmonic confirmation chime when experiment completes or matches 100% */
  public playSuccessChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      const t = now + idx * 0.07;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.1 * this.volume, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  /** Subtle warning buzz if +5V and GND are shorted */
  public playShortBuzz() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 120;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14 * this.volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(lp).connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }
}

export const labSound = new LabSoundEngine();
