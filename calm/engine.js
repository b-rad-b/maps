/* Vaivén engine: the moving light, the alternating tones and the optional binaural calming sound.
   No network, no storage. app.js owns the screens and calls Engine.* from user gestures (needed for audio on iPhone). */
(function () {
  'use strict';

  // Seconds per pass (one sweep from one side to the other).
  const SPEEDS = { slow: 1.1, medium: 0.85, faster: 0.6 };
  const CARRIER_HZ = 200;      // binaural carrier, low and soft
  const TONE_HZ = 330;         // alternating tone pitch
  const MAX_BEAT_GAIN = 0.12;  // binaural gain at volume 100
  const MAX_TONE_GAIN = 0.35;  // tone gain at volume 100

  let ctx = null;
  let master = null;
  let beat = null;
  let wakeLock = null;

  function audio() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      // iPhone: ask for "playback" so sound isn't tied to the ring/silent switch where Safari allows it.
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* older Safari */ }
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 1;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  /** One short, soft tone in the left (-1) or right (+1) ear. */
  function tone(side, volume) {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    const p = c.createStereoPanner ? c.createStereoPanner() : null;
    o.type = 'sine';
    o.frequency.value = TONE_HZ;
    const peak = MAX_TONE_GAIN * (volume / 100);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    o.connect(g);
    if (p) { p.pan.value = side; g.connect(p); p.connect(master); } else { g.connect(master); }
    o.start(t);
    o.stop(t + 0.3);
  }

  /** Binaural calming sound: CARRIER_HZ in the left ear, CARRIER_HZ + beatHz in the right. Fades in over 3 s. */
  function beatOn(beatHz, volume) {
    const c = audio();
    if (!c || !beatHz) return;
    beatOff(0.2);
    const t = c.currentTime;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(MAX_BEAT_GAIN * (volume / 100), t + 3);
    g.connect(master);
    // ChannelMerger gives a hard left/right split on every browser (StereoPanner is missing on some older Safari).
    const merger = c.createChannelMerger(2);
    merger.connect(g);
    const nodes = [[CARRIER_HZ, 0], [CARRIER_HZ + beatHz, 1]].map(([f, ch]) => {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      o.connect(merger, 0, ch);
      o.start(t);
      return o;
    });
    beat = { g, nodes };
  }

  /** Fade the binaural sound out (default 1.5 s). Stop uses a short fade so it is silent at once. */
  function beatOff(fade) {
    if (!beat || !ctx) return;
    const f = fade == null ? 1.5 : fade;
    const b = beat;
    beat = null;
    const t = ctx.currentTime;
    try {
      b.g.gain.cancelScheduledValues(t);
      b.g.gain.setValueAtTime(b.g.gain.value, t);
      b.g.gain.linearRampToValueAtTime(0, t + f);
      b.nodes.forEach((o) => o.stop(t + f + 0.05));
    } catch (e) { /* already stopped */ }
  }

  function beatPlaying() { return !!beat; }

  async function keepAwake() {
    try { if ('wakeLock' in navigator && !wakeLock) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* not allowed now */ }
  }
  function letSleep() {
    try { if (wakeLock) wakeLock.release(); } catch (e) { /* ignore */ }
    wakeLock = null;
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && running) keepAwake(); });

  /* ---------- The set: dot + tones ---------- */
  let running = null;

  /**
   * Run one set.
   * opts: { track: element, dot: element, stim: 'light'|'tones'|'both', speed, passes (number or Infinity),
   *         volume (0-100), onPass(n, total), onDone() }
   * The dot eases like a pendulum: slow at the edges, fastest in the middle.
   */
  function startSet(opts) {
    stopSet();
    const T = SPEEDS[opts.speed] || SPEEDS.slow;
    const showDot = opts.stim !== 'tones';
    const playTones = opts.stim !== 'light';
    opts.dot.style.visibility = showDot ? 'visible' : 'hidden';
    let start = null;
    let lastPass = 0;
    const run = { raf: 0, opts };
    running = run;
    keepAwake();
    if (playTones) tone(-1, opts.volume);

    const frame = (now) => {
      if (running !== run) return;
      if (start === null) start = now;
      const phase = (now - start) / 1000 / T;
      const n = Math.floor(phase);
      if (n > lastPass) {
        lastPass = n;
        if (playTones && n < opts.passes) tone(n % 2 ? 1 : -1, opts.volume);
        if (opts.onPass) opts.onPass(n, opts.passes);
        if (n >= opts.passes) { place(opts, n % 2 ? 1 : 0); running = null; letSleep(); if (opts.onDone) opts.onDone(); return; }
      }
      place(opts, (1 - Math.cos(Math.PI * phase)) / 2);
      run.raf = requestAnimationFrame(frame);
    };
    place(opts, 0);
    run.raf = requestAnimationFrame(frame);
  }

  function place(opts, p) {
    const travel = opts.track.clientWidth - opts.dot.offsetWidth;
    opts.dot.style.transform = 'translate3d(' + Math.round(p * travel) + 'px,0,0)';
  }

  function stopSet() {
    if (running) cancelAnimationFrame(running.raf);
    running = null;
    letSleep();
  }

  /** Stop everything at once: movement, tones and the calming sound. */
  function stopAll() {
    stopSet();
    beatOff(0.15);
  }

  window.Engine = { SPEEDS, startSet, stopSet, stopAll, tone, beatOn, beatOff, beatPlaying, keepAwake, letSleep, unlockAudio: audio };
})();
