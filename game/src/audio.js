// Skylark Run sound: everything is synthesised with WebAudio, no audio files.
// The engine is a detuned saw pair through a low-pass filter whose pitch and
// brightness follow throttle and airspeed; wind is filtered noise that grows
// with speed. Short one-shots mark rings, warnings, touchdown and crashes.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineGain = null;
    this.oscA = null;
    this.oscB = null;
    this.filter = null;
    this.windGain = null;
  }

  // Must be called from a user gesture; safe to call repeatedly.
  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(ctx.destination);

    // Engine voice.
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 420;
    this.filter.Q.value = 2.2;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.oscA = ctx.createOscillator();
    this.oscA.type = 'sawtooth';
    this.oscB = ctx.createOscillator();
    this.oscB.type = 'square';
    this.oscB.detune.value = -1205; // an octave + a hair below oscA
    const sub = ctx.createGain();
    sub.gain.value = 0.55;
    this.oscA.connect(this.filter);
    this.oscB.connect(sub).connect(this.filter);
    this.filter.connect(this.engineGain).connect(this.master);
    this.oscA.start();
    this.oscB.start();

    // Wind: looping white-noise buffer through a band-pass.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28; // soften into a whoosh
      data[i] = last * 2.4;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 700;
    band.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    noise.connect(band).connect(this.windGain).connect(this.master);
    noise.start();
  }

  // Called every frame while flying.
  update(throttle, speed, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 46 + throttle * 74 + speed * 0.35;
    this.oscA.frequency.setTargetAtTime(rpm, t, 0.08);
    this.oscB.frequency.setTargetAtTime(rpm, t, 0.08);
    this.filter.frequency.setTargetAtTime(300 + throttle * 900 + speed * 4, t, 0.1);
    this.engineGain.gain.setTargetAtTime(flying ? 0.05 + throttle * 0.075 : 0, t, 0.15);
    const wind = flying ? Math.max(0, (speed - 30) / 260) : 0;
    this.windGain.gain.setTargetAtTime(Math.min(0.16, wind), t, 0.2);
  }

  tone(freq, dur, { type = 'sine', gain = 0.16, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  ring(index) {
    // A rising two-note chime, a step higher for each successive ring.
    const base = 660 * Math.pow(2, index / 12);
    this.tone(base, 0.34, { type: 'triangle', gain: 0.2 });
    this.tone(base * 1.5, 0.42, { type: 'triangle', gain: 0.16, delay: 0.09 });
  }

  missed() {
    this.tone(220, 0.28, { type: 'triangle', gain: 0.14, slideTo: 164 });
  }

  stall() {
    this.tone(1180, 0.12, { type: 'square', gain: 0.045 });
  }

  touchdown(soft) {
    this.tone(soft ? 140 : 90, 0.35, { type: 'sine', gain: 0.3, slideTo: 48 });
    if (soft) {
      this.tone(523, 0.5, { type: 'triangle', gain: 0.16, delay: 0.18 });
      this.tone(784, 0.7, { type: 'triangle', gain: 0.16, delay: 0.36 });
    }
  }

  crash() {
    this.tone(160, 0.8, { type: 'sawtooth', gain: 0.22, slideTo: 34 });
    this.tone(70, 0.9, { type: 'sine', gain: 0.34, slideTo: 28 });
  }

  click() {
    this.tone(880, 0.07, { type: 'triangle', gain: 0.1 });
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }
}
