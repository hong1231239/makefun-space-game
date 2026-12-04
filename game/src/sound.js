// Kestrel Reach — sound effects, built on the Web Audio API.
//
// The audio context is created lazily: browsers only allow sound after the
// player has interacted with the page, so the first user gesture (starting the
// game or clicking) unlocks it, and every effect before that is a silent no-op.
// Mute is a plain flag the game loop reads back through the `muted` getter.

/** How soon a scan tick may repeat, in seconds: surveying ticks every step. */
const TICK_GAP = 0.12;

export function createSound() {
  let audio = null;
  let master = null;
  let muted = false;
  let lastTick = -10;

  /** Create (or resume) the context; returns it, or null where audio is impossible. */
  function ensure() {
    if (audio) {
      if (audio.state === 'suspended') audio.resume().catch(() => {});
      return audio;
    }
    const Ctor = typeof window !== 'undefined'
      ? (window.AudioContext || window.webkitAudioContext)
      : undefined;
    if (!Ctor) return null;
    try {
      audio = new Ctor();
      // Every effect runs through one master gain, so muting also silences
      // notes that are already playing instead of only blocking new ones.
      master = audio.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(audio.destination);
    } catch {
      return null;
    }
    return audio;
  }

  /** One oscillator note with a quick fade in and out. */
  function tone(freq, seconds, type, volume, delay, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    const start = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), start + seconds);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain).connect(master || ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  /** A burst of filtered noise, for impacts. */
  function thud(seconds, volume) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(master || ctx.destination);
    source.start();
  }

  return {
    /** Whether effects are currently silenced. */
    get muted() {
      return muted;
    },

    /** Call from a user gesture so the context is allowed to start. */
    unlock() {
      ensure();
    },

    /** Flip mute and report the new state, for the status line. */
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 1;
      return muted;
    },

    /** Short UI blip for starting or confirming. */
    click() {
      tone(660, 0.07, 'sine', 0.12);
    },

    /**
     * The quiet tick while a survey runs. `now` is seconds (the loop passes
     * performance.now() / 1000); ticks closer together than TICK_GAP are dropped.
     */
    scanTick(now) {
      if (now - lastTick < TICK_GAP) return;
      lastTick = now;
      tone(920, 0.05, 'square', 0.045);
    },

    /** Two rising notes when a site is charted. */
    surveyed() {
      tone(523, 0.12, 'sine', 0.14);
      tone(784, 0.2, 'sine', 0.14, 0.09);
    },

    /** A dull impact for an asteroid strike. */
    hit() {
      thud(0.18, 0.28);
      tone(95, 0.2, 'sawtooth', 0.18, 0, 55);
    },

    /** A rising three-note figure for the rescue tug. */
    rescue() {
      tone(392, 0.12, 'sine', 0.14);
      tone(523, 0.12, 'sine', 0.14, 0.1);
      tone(659, 0.22, 'sine', 0.14, 0.2);
    },

    /** A low two-tone alert for low fuel. */
    warn() {
      tone(220, 0.16, 'square', 0.09);
      tone(220, 0.16, 'square', 0.09, 0.22);
    },
  };
}
