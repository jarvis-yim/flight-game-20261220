// Fully synthesized WebAudio: engine hum, gunfire, rings, rescues, explosions
// and a looping sunset-cruise bassline. No audio files, no network.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
    this.musicTimer = null;
    this.step = 0;
    this.engineOsc = null;
    this.engineGain = null;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp); comp.connect(this.ctx.destination);
  }

  setMuted(m) {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.03);
  }

  tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  noise(dur, vol = 0.25, cutoff = 1200, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, (this.ctx.sampleRate * dur) | 0);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0);
  }

  shoot() { this.tone(880, 0.09, 'square', 0.07, 220); this.noise(0.05, 0.05, 3200); }
  enemyShoot() { this.tone(340, 0.12, 'sawtooth', 0.05, 140); }
  flak() { this.noise(0.22, 0.16, 700); this.tone(90, 0.2, 'sine', 0.14, 45); }
  hit() { this.noise(0.18, 0.22, 900); this.tone(160, 0.18, 'triangle', 0.2, 60); }
  explode(big = false) {
    this.noise(big ? 0.9 : 0.45, big ? 0.5 : 0.32, big ? 500 : 800);
    this.tone(big ? 70 : 110, big ? 0.8 : 0.4, 'sine', 0.35, 32);
  }
  ring(combo = 1) {
    const base = 660 + Math.min(combo, 12) * 45;
    this.tone(base, 0.16, 'sine', 0.18);
    this.tone(base * 1.5, 0.22, 'sine', 0.14, null, 0.06);
  }
  rescue() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.16, null, i * 0.07)); }
  pickup() { this.tone(740, 0.12, 'triangle', 0.16, 1180); }
  alarm() { this.tone(980, 0.14, 'square', 0.08); this.tone(980, 0.14, 'square', 0.08, null, 0.18); }
  sectorClear() { [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.18, null, i * 0.1)); }
  gameOver() { [440, 349, 262, 196].forEach((f, i) => this.tone(f, 0.42, 'triangle', 0.2, null, i * 0.22)); }
  click() { this.tone(600, 0.06, 'triangle', 0.12, 900); }

  startEngine() {
    if (!this.ctx || this.engineOsc) return;
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 62;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 320;
    this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0.035;
    this.engineOsc.connect(f); f.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start();
  }

  setEngine(speed01, flying) {
    if (!this.engineOsc || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(52 + speed01 * 55, t, 0.12);
    this.engineGain.gain.setTargetAtTime(flying ? 0.03 + speed01 * 0.035 : 0.0, t, 0.15);
  }

  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    // Dusk-cruise loop: warm bass + sparse plucked lead in A minor pentatonic.
    const bass = [110, 0, 110, 0, 87.3, 0, 87.3, 0, 98, 0, 98, 0, 130.8, 0, 146.8, 0];
    const lead = [440, 0, 0, 523.3, 0, 587.3, 0, 0, 659.3, 0, 587.3, 0, 523.3, 0, 440, 0,
                  392, 0, 0, 440, 0, 523.3, 0, 0, 587.3, 0, 659.3, 0, 880, 0, 784, 0];
    const tick = () => {
      if (!this.ctx) return;
      const s = this.step % 32;
      const b = bass[s % 16];
      if (b) this.tone(b, 0.24, 'triangle', 0.16);
      const l = lead[s];
      if (l) this.tone(l, 0.3, 'sine', 0.07);
      if (s % 4 === 2) this.noise(0.03, 0.018, 6000);
      this.step++;
    };
    tick();
    this.musicTimer = setInterval(tick, 215);
  }

  stopMusic() {
    if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
  }
}
