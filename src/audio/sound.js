/**
 * Lightweight Web Audio synthesizer (zero external MP3 dependencies).
 */
export function createSoundEngine() {
  let ctx = null;
  let master = null;
  let rainGain = null;
  let windGain = null;
  let enabled = true;

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = enabled ? 0.35 : 0;
    master.connect(ctx.destination);

    // Filtered noise buffer for ambient wind + rain
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const windSrc = ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 320;
    windGain = ctx.createGain();
    windGain.gain.value = 0.08;
    windSrc.connect(windFilter).connect(windGain).connect(master);
    windSrc.start();

    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = buf;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1800;
    rainFilter.Q.value = 0.6;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rainSrc.connect(rainFilter).connect(rainGain).connect(master);
    rainSrc.start();

    return ctx;
  }

  function setAmbience({ isRaining = false, isInterior = false } = {}) {
    if (!ctx || !windGain || !rainGain) return;
    const now = ctx.currentTime;
    windGain.gain.setTargetAtTime(isInterior ? 0.03 : 0.09, now, 0.4);
    rainGain.gain.setTargetAtTime(isRaining ? (isInterior ? 0.04 : 0.16) : 0, now, 0.45);
  }

  function setMuted(muted) {
    enabled = !muted;
    if (master && ctx) master.gain.setTargetAtTime(enabled ? 0.35 : 0, ctx.currentTime, 0.08);
  }

  function playTone(freq, dur, type = 'sine', vol = 0.25, slideTo = null) {
    const c = ensureContext();
    if (!c || !master) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(24, slideTo), now + dur);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g).connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function playNoiseBurst(dur, freq, vol = 0.2) {
    const c = ensureContext();
    if (!c || !master) return;
    const now = c.currentTime;
    const len = Math.max(256, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    const flt = c.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(flt).connect(g).connect(master);
    src.start(now);
  }

  function playFootstep(surface = 'gravel', vol = 0.6) {
    const freq = surface === 'wood' ? 280 : surface === 'asphalt' ? 520 : 880;
    playNoiseBurst(0.06, freq, 0.09 * vol);
  }

  function playSfx(name) {
    switch (name) {
      case 'click': playTone(620, 0.05, 'triangle', 0.14); break;
      case 'ui': playTone(380, 0.07, 'sine', 0.12); break;
      case 'roll': playNoiseBurst(0.18, 420, 0.18); break;
      case 'swing': playNoiseBurst(0.12, 740, 0.22); break;
      case 'swing_heavy': playNoiseBurst(0.22, 460, 0.3); playTone(160, 0.18, 'sawtooth', 0.14, 70); break;
      case 'hit': playTone(150, 0.12, 'triangle', 0.32, 55); playNoiseBurst(0.08, 1200, 0.22); break;
      case 'hit_heavy': playTone(110, 0.22, 'sawtooth', 0.34, 42); playNoiseBurst(0.14, 900, 0.28); break;
      case 'ambush': playTone(880, 0.16, 'triangle', 0.28, 320); playTone(110, 0.24, 'sawtooth', 0.3, 45); break;
      case 'hurt': playTone(190, 0.2, 'sawtooth', 0.3, 75); break;
      case 'telegraph': playTone(220, 0.22, 'sawtooth', 0.16, 120); break;
      case 'ghuul': playTone(72, 1.35, 'sawtooth', 0.22, 42); break;
      case 'chime': playTone(523, 0.18, 'sine', 0.18); setTimeout(() => playTone(659, 0.28, 'sine', 0.16), 90); break;
      case 'chime_big':
        playTone(440, 0.28, 'sine', 0.2);
        setTimeout(() => playTone(554, 0.28, 'sine', 0.2), 140);
        setTimeout(() => playTone(659, 0.55, 'sine', 0.22), 280);
        break;
      default: break;
    }
  }

  return {
    unlock: ensureContext,
    setAmbience,
    setMuted,
    isMuted: () => !enabled,
    playFootstep,
    playSfx,
    dispose() {
      ctx?.close?.();
      ctx = null;
    },
  };
}
