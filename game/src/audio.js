// audio.js — every sound in Kestrel Skies is synthesised with WebAudio:
// no audio files, nothing to load, and the engine note follows the prop.
// The context is created lazily on the first pilot gesture (a key press or
// a click on the menu), which is when browsers allow sound at all.

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
  }

  // Safe to call on every gesture; only the first one builds the graph.
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;

    // Engine: a sawtooth through a low-pass, pitch tied to RPM.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    this.engineFilter = engineFilter;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(engineFilter).connect(this.engineGain).connect(ctx.destination);
    this.engineOsc.start();

    // Wind: looped noise buffer through a band-pass, gain tied to airspeed.
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer(ctx);
    noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    noise.connect(windFilter).connect(this.windGain).connect(ctx.destination);
    noise.start();
  }

  noiseBuffer(ctx) {
    const len = ctx.sampleRate * 1.5;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  // Called every frame with the flight state; keeps the mix honest.
  update({ throttle, speed, flying }) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const rpm = 55 + throttle * 95 + speed * 0.22;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(300 + throttle * 700, t, 0.1);
    this.engineGain.gain.setTargetAtTime(flying ? 0.05 + throttle * 0.075 : 0, t, 0.12);
    const wind = Math.max(0, (speed - 24) / 90);
    this.windGain.gain.setTargetAtTime(flying ? wind * wind * 0.16 : 0, t, 0.15);
  }

  setMuted(m) {
    this.muted = m;
    if (this.ctx && m) {
      this.engineGain.gain.value = 0;
      this.windGain.gain.value = 0;
    }
  }

  blip(freq, dur = 0.12, type = 'sine', gain = 0.12, when = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  ringChime(centreQuality) {
    // A clean two-note chime; a dead-centre pass adds the high third.
    this.blip(880, 0.14, 'sine', 0.14);
    this.blip(1318, 0.2, 'sine', 0.12, 0.07);
    if (centreQuality > 0.75) this.blip(1760, 0.26, 'sine', 0.1, 0.14);
  }

  fuelChime() {
    this.blip(660, 0.1, 'triangle', 0.13);
    this.blip(990, 0.16, 'triangle', 0.12, 0.06);
  }

  thunk() {
    this.blip(120, 0.18, 'square', 0.16);
    this.blip(70, 0.24, 'sine', 0.18, 0.02);
  }

  warning() {
    this.blip(440, 0.09, 'square', 0.07);
  }

  touchdown() {
    this.blip(520, 0.12, 'sine', 0.12);
    this.blip(780, 0.22, 'sine', 0.12, 0.09);
  }

  crash() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(60, ctx.currentTime + 0.7);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.4, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
    src.connect(filter).connect(g).connect(ctx.destination);
    src.start();
    src.stop(ctx.currentTime + 0.85);
    this.blip(55, 0.6, 'sine', 0.3);
  }
}
