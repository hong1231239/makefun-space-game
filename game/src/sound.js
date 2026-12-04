// Small WebAudio sound effects, no files: a blip, a chime, a thud and a warning
// beep, all synthesized. The audio context is created lazily on the first user
// gesture (browsers block sound before one) and every call is guarded, so a
// headless run or a muted tab simply stays silent instead of throwing.

export function createSound() {
  let context = null;
  let muted = false;
  let lastTick = 0;

  function ensure() {
    if (context) return context;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx || ctx.state === 'suspended') return;
    try {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
      amp.gain.setValueAtTime(gain || 0.08, ctx.currentTime);
      amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch {
      // Sound is decoration; never let it break the game.
    }
  }

  return {
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    /** Unlock audio on a user gesture (call from a click/key handler). */
    unlock() {
      const ctx = ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    click() {
      tone(660, 0.06, 'triangle', 0.05);
    },
    /** Short tick while a scan is running (throttled to 4 a second). */
    scanTick(now) {
      if (now - lastTick < 0.25) return;
      lastTick = now;
      tone(880, 0.05, 'sine', 0.035);
    },
    surveyed() {
      tone(523, 0.12, 'triangle', 0.09);
      setTimeout(() => tone(784, 0.18, 'triangle', 0.09), 90);
    },
    hit() {
      tone(140, 0.25, 'sawtooth', 0.12, 55);
    },
    rescue() {
      tone(392, 0.2, 'triangle', 0.08, 196);
    },
    warn() {
      tone(440, 0.12, 'square', 0.05);
      setTimeout(() => tone(440, 0.12, 'square', 0.05), 160);
    },
  };
}
