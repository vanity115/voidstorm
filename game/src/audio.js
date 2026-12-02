// Every sound is synthesised with WebAudio — no audio files. Short oscillator blips and
// filtered noise bursts, each with its own envelope; a master gain keeps the mix tame and M
// mutes it. The context is created lazily and unlocked on the first user gesture, as browsers
// require; every call is a no-op until then.

/** Create the sound kit. All methods are safe to call at any time. */
export function createAudio() {
  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let muted = false;
  let lastShoot = 0;
  let lastExplosion = 0;

  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') void ctx.resume();
      return;
    }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      const length = ctx.sampleRate * 0.5;
      noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    } catch {
      ctx = null;
    }
  }

  /** A single oscillator blip: frequency glides from f0 to f1 over the duration. */
  function blip(type, f0, f1, duration, volume, delay = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + duration);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  /** A burst of filtered noise, for explosions, dashes and impacts. */
  function noise(duration, volume, filterFreq, delay = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, t0);
    filter.frequency.exponentialRampToValueAtTime(80, t0 + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    source.connect(filter).connect(gain).connect(master);
    source.start(t0);
    source.stop(t0 + duration + 0.02);
  }

  return {
    unlock,
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.01);
      return muted;
    },
    /** The laser: rate-limited so a held trigger is a purr, not a buzzsaw. */
    shoot() {
      if (!ctx) return;
      const now = performance.now();
      if (now - lastShoot < 55) return;
      lastShoot = now;
      blip('square', 880, 220, 0.09, 0.10);
    },
    /** Rate-limited like the laser: a crowded second should roar, not clip. */
    explosion(big) {
      if (!ctx) return;
      const now = performance.now();
      if (now - lastExplosion < 45) return;
      lastExplosion = now;
      noise(big ? 0.5 : 0.28, big ? 0.5 : 0.3, big ? 900 : 1400);
      blip('sine', big ? 160 : 220, 40, big ? 0.5 : 0.3, 0.4);
    },
    hurt() {
      blip('sawtooth', 300, 60, 0.35, 0.4);
      noise(0.3, 0.35, 700);
    },
    dash() {
      noise(0.16, 0.16, 2600);
    },
    graze() {
      blip('sine', 1560, 2100, 0.06, 0.08);
    },
    waveStart() {
      blip('triangle', 392, 392, 0.1, 0.2);
      blip('triangle', 523, 523, 0.1, 0.2, 0.09);
      blip('triangle', 784, 784, 0.16, 0.22, 0.18);
    },
    gameOver() {
      blip('triangle', 523, 523, 0.14, 0.22);
      blip('triangle', 415, 415, 0.14, 0.22, 0.14);
      blip('triangle', 311, 311, 0.14, 0.22, 0.28);
      blip('triangle', 233, 220, 0.4, 0.24, 0.42);
    },
    start() {
      blip('triangle', 262, 262, 0.09, 0.2);
      blip('triangle', 392, 392, 0.09, 0.2, 0.08);
      blip('triangle', 659, 659, 0.18, 0.22, 0.16);
    },
  };
}
