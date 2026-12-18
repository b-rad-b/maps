/* Vaivén app: screens, session flow, settings and the on-device log.
   Everything stays in this browser's localStorage. Nothing is sent anywhere. */
(function () {
  'use strict';

  const { P, ROTATION, GROUNDING } = window.Practices;
  const E = window.Engine;
  const $app = document.getElementById('app');

  /* ---------- storage ---------- */
  const KEY = { settings: 'vaiven.settings.v1', log: 'vaiven.log.v1', seen: 'vaiven.seenIntro.v1' };
  const DEFAULTS = { look: 'globe', stim: 'light', speed: 'slow', len: 16, beat: 'off', volume: 40, cue: '', freeSeconds: 60 };
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode or full */ } };
  let settings = Object.assign({}, DEFAULTS, load(KEY.settings, {}));
  let log = load(KEY.log, []);
  const setSetting = (k, v) => { settings[k] = v; save(KEY.settings, settings); };

  /* ---------- state ---------- */
  let screen = load(KEY.seen, false) ? 'home' : 'intro';
  let session = null;   // { key, step, before, after, sets, endedBy, started }
  let rating = null;    // value picked on the rate screen
  let showHelp = false;
  let breatheTimer = 0;

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const BEAT_HZ = { theta: 6, alpha: 10 };

  function go(s) {
    screen = s;
    render();
    const h = $app.querySelector('h1, h2');
    if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    window.scrollTo(0, 0);
  }

  /* ---------- session flow ---------- */
  function begin(key) {
    showHelp = false;
    if (key === 'ground') { session = null; go('ground'); return; }
    session = { key, step: 0, before: null, after: null, sets: 0, endedBy: 'complete', started: new Date().toISOString() };
    rating = null;
    go('rateBefore');
  }
  const cur = () => P[session.key].steps[session.step];

  function nextStep() {
    if (session.step + 1 < P[session.key].steps.length) { session.step += 1; go('step'); }
    else finish();
  }
  function finish() { rating = null; go('rateAfter'); }

  function stop() {
    E.stopAll();
    clearTimeout(breatheTimer);
    if (session) session.endedBy = 'grounding';
    showHelp = false;
    go('ground');
  }

  function saveSession() {
    const s = session;
    log.push({ at: s.started, practice: s.key, before: s.before, after: s.after, sets: s.sets, stim: settings.stim, speed: settings.speed, beat: settings.beat, ended: s.endedBy });
    if (log.length > 2000) log = log.slice(-2000);
    save(KEY.log, log);
  }

  function startSet() {
    E.unlockAudio();
    go('set');
    const step = cur();
    const passes = step.free ? Math.max(4, Math.round(settings.freeSeconds / E.SPEEDS[settings.speed])) : settings.len;
    if (settings.beat !== 'off' && !E.beatPlaying()) E.beatOn(BEAT_HZ[settings.beat], settings.volume);
    const bar = $app.querySelector('.bar > i');
    const count = $app.querySelector('[data-count]');
    const gc = $app.querySelector('.dot canvas');
    if (gc) E.startGlobe(gc);
    E.startSet({
      track: $app.querySelector('.track'), dot: $app.querySelector('.dot'),
      stim: settings.stim, speed: settings.speed, passes, volume: settings.volume,
      onPass: (n, total) => { if (bar) bar.style.width = Math.min(100, (n / total) * 100) + '%'; if (count) count.textContent = Math.min(n, total); },
      onDone: () => { E.stopGlobe(); E.beatOff(); session.sets += 1; go('check'); }
    });
  }

  function startBreathing() {
    E.unlockAudio();
    if (settings.beat !== 'off' && !E.beatPlaying()) E.beatOn(BEAT_HZ[settings.beat], settings.volume);
    E.keepAwake();
    go('breathe');
    const n = cur().breathe || 3;
    const label = $app.querySelector('[data-breath]');
    let i = 0;
    const cycle = () => {
      if (screen !== 'breathe') return;
      if (i >= n) { E.letSleep(); nextStep(); return; }
      i += 1;
      const circle = $app.querySelector('.breath');
      circle.classList.remove('out'); void circle.offsetWidth; circle.classList.add('in');
      label.textContent = 'Breathe in';
      breatheTimer = setTimeout(() => {
        if (screen !== 'breathe') return;
        circle.classList.remove('in'); circle.classList.add('out');
        label.textContent = 'Breathe out, slowly';
        breatheTimer = setTimeout(cycle, 6000);
      }, 4000);
    };
    cycle();
  }

  /* ---------- helpers for views ---------- */
  const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning.' : h < 18 ? 'Good afternoon.' : 'Good evening.'; };
  function todayKey() {
    if (!log.some((r) => r.practice === 'calm')) return 'calm';
    const d = new Date(); const day = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
    return ROTATION[day % ROTATION.length];
  }
  function weekStats() {
    const now = new Date(); const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
    const rows = log.filter((r) => new Date(r.at) >= monday);
    const rated = rows.filter((r) => r.before != null && r.after != null);
    const avg = rated.length ? rated.reduce((a, r) => a + (r.after - r.before), 0) / rated.length : null;
    return { n: rows.length, avg };
  }
  const fmtChange = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
  const opt = (k, v, label) => '<button class="opt" data-act="set" data-k="' + k + '" data-v="' + v + '" aria-pressed="' + (String(settings[k]) === String(v)) + '">' + label + '</button>';
  const header = (label) => '<div class="sessbar"><span>' + esc(label) + '</span><button class="stop" data-act="stop" aria-label="Stop and ground">Stop</button></div>';
  const ICON_GEAR = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>';

  /* ---------- views ---------- */
  const V = {
    intro: () => `
      <section class="pad">
        <p class="eyebrow">Before you start</p>
        <h1>Vaivén</h1>
        <p class="lead">A daily calming practice with slow, side-to-side movement and sound, based on the resourcing exercises EMDR therapists teach.</p>
        <ul class="plain">
          <li><b>It's for</b> calming down, building a calm place and inner helpers, and grounding.</li>
          <li><b>It isn't for</b> working through painful memories. That belongs with a trained EMDR therapist.</li>
          <li><b>Stop</b> is on every session screen and always takes you to grounding.</li>
          <li>If you're in crisis, call or text <b>988</b> (US).</li>
        </ul>
        <p class="small">Your ratings stay on this device. Nothing is sent anywhere.</p>
        <button class="primary" data-act="introOk">I understand</button>
      </section>`,

    home: () => {
      const k = todayKey(); const p = P[k]; const w = weekStats();
      const week = w.n ? 'This week: ' + w.n + ' session' + (w.n > 1 ? 's' : '') + (w.avg != null ? ' · calm ' + fmtChange(w.avg) + ' on average' : '') : 'Your week will show here: sessions and calm before vs after.';
      return `
      <section class="pad">
        <div class="row between"><span class="brand">Vaivén</span><button class="iconbtn" data-act="go" data-to="settings" aria-label="Settings">${ICON_GEAR}</button></div>
        <h1>${greeting()}</h1>
        <p class="muted">A few slow minutes to settle in.</p>
        <button class="hero" data-act="begin" data-k="${k}">
          <span class="eyebrow">Today's practice · ${p.minutes} min</span>
          <span class="title">${p.name}</span>
          <span class="muted">${p.desc}</span>
          <span class="pill">Begin</span>
        </button>
        <div class="grid2">
          <button class="card" data-act="begin" data-k="reset"><b>Quick reset</b><span class="muted small">2 min · breath + one set</span></button>
          <button class="card" data-act="go" data-to="practices"><b>All practices</b><span class="muted small">Container, helpers, grounding</span></button>
        </div>
        <button class="weekline" data-act="go" data-to="log"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg><span>${week}</span></button>
      </section>`;
    },

    practices: () => `
      <section class="pad">
        <button class="back" data-act="go" data-to="home">← Home</button>
        <h2>Practices</h2>
        ${['calm', 'container', 'helpers', 'reset'].map((k) => `<button class="card wide" data-act="begin" data-k="${k}"><b>${P[k].name}</b><span class="muted small">${P[k].desc} ${P[k].minutes} min.</span></button>`).join('')}
        <button class="card wide" data-act="begin" data-k="ground"><b>Grounding 5-4-3-2-1</b><span class="muted small">No movement, just your senses. Use any time. 3 min.</span></button>
        <button class="card wide" data-act="begin" data-k="free"><b>Free set</b><span class="muted small">${P.free.desc} About ${settings.freeSeconds} s.</span></button>
        <p class="small muted">For calming and building resources only. Working through painful memories belongs with a trained EMDR therapist. <a href="#" data-act="go" data-to="about">About and safety</a></p>
      </section>`,

    rateBefore: () => rateView('How calm do you feel right now?', 'Continue'),
    rateAfter: () => rateView('And now?', 'Save'),

    step: () => {
      const s = cur(); const total = P[session.key].steps.length;
      const cta = s.breathe ? 'Start breathing' : s.set ? (settings.stim === 'tones' ? 'Start tones' : 'Start a short set') : 'Continue';
      const act = s.breathe ? 'breathe' : s.set ? 'startSet' : 'next';
      const cue = s.cue ? `<label class="field"><span class="small muted">Your cue word</span><input id="cue" maxlength="24" autocomplete="off" autocapitalize="none" value="${esc(settings.cue)}" placeholder="e.g. creek"></label>` : '';
      return header(P[session.key].name) + `
      <section class="pad grow">
        ${total > 1 ? `<p class="eyebrow">Step ${session.step + 1} of ${total}</p>` : ''}
        <h2 class="prompt">${s.t}</h2>
        <p class="muted">${s.h}</p>
        ${cue}
        <button class="primary push" data-act="${act}">${cta}</button>
      </section>`;
    },

    breathe: () => header(P[session.key].name) + `
      <section class="pad grow center">
        <div class="breath" aria-hidden="true"></div>
        <p class="breathlabel" data-breath aria-live="polite">Breathe in</p>
        <p class="small muted">${settings.beat !== 'off' ? 'Calming sound on. ' : ''}In for 4, out for 6.</p>
      </section>`,

    set: () => {
      const s = cur(); const passes = s.free ? Math.max(4, Math.round(settings.freeSeconds / E.SPEEDS[settings.speed])) : settings.len;
      const tip = settings.stim === 'tones' ? 'Close your eyes if you like and listen to the tones, left and right.' : 'Follow the ' + (settings.look === 'globe' ? 'globe' : 'light') + ' with your eyes. Keep your head still and hold the picture loosely.';
      return header(P[session.key].name) + `
      <section class="setview grow">
        <p class="muted center-text">${tip}</p>
        <div class="track${settings.stim === 'tones' ? ' quiet' : ''}"><div class="rail"></div><div class="dot${settings.look === 'globe' ? ' globe' : ''}">${settings.look === 'globe' ? '<canvas aria-hidden="true"></canvas>' : ''}</div></div>
        <div class="progress"><span class="small muted">Pass <span data-count>0</span> of ${passes}</span><div class="bar"><i></i></div></div>
        <p class="small muted center-text landscape-tip">Tip: turn your phone sideways for a wider sweep.</p>
      </section>`;
    },

    check: () => header(P[session.key].name) + `
      <section class="pad grow">
        <h2>Take a breath. What do you notice?</h2>
        <button class="choice strong" data-act="better">Calmer or stronger</button>
        <button class="choice" data-act="same">About the same</button>
        <button class="choice" data-act="worse">Less calm, or something difficult came up</button>
        <p class="small muted push">If something difficult comes up, the movement stops and you'll ground. That's normal and nothing has gone wrong.</p>
      </section>`,

    ground: () => `
      <section class="pad grow">
        <h2>Back to the room.</h2>
        <p class="muted">Feet on the floor. Look around slowly and name, out loud or in your head:</p>
        <ol class="ground">${GROUNDING.map((g) => `<li><span class="n">${g.n}</span><span>${g.t}</span></li>`).join('')}</ol>
        ${settings.cue ? `<p class="small muted">Then say your cue word, <b class="amber">${esc(settings.cue)}</b>, if it helps.</p>` : ''}
        <div class="stack push">
          <button class="primary teal" data-act="settled">I'm settled</button>
          <button class="secondary" data-act="help" aria-expanded="${showHelp}">I need more support</button>
          ${showHelp ? `<div class="help"><p>Call or text <a href="tel:988"><b>988</b></a> any time (US), or <a href="sms:988">text 988</a>. If you're in danger, call 911.</p><p>If you see a therapist, jot down what came up and bring it to your next session. If you don't, an EMDR-trained therapist is the right person for what came up. EMDRIA has a directory: <a href="https://www.emdria.org/find-an-emdr-therapist/" target="_blank" rel="noopener">find an EMDR therapist</a>.</p></div>` : ''}
        </div>
      </section>`,

    done: () => {
      const s = session; const d = s.after - s.before;
      const line = s.endedBy === 'grounding' ? 'You stopped and grounded. That is using the tool well.' : 'Nice work.';
      return `
      <section class="pad grow">
        <h1>Saved.</h1>
        <p class="lead">Calm went from <b>${s.before}</b> to <b>${s.after}</b>${d ? ' (' + (d > 0 ? '+' : '−') + Math.abs(d) + ')' : ''}.</p>
        <p class="muted">${line}</p>
        ${s.key === 'calm' && settings.cue ? `<p class="muted">Your cue word is <b class="amber">${esc(settings.cue)}</b>. Say it to yourself during the day to call this place back, no app needed.</p>` : ''}
        <button class="primary push" data-act="go" data-to="home">Done</button>
      </section>`;
    },

    log: () => {
      const w = weekStats(); const rows = log.slice().reverse().slice(0, 60);
      return `
      <section class="pad">
        <button class="back" data-act="go" data-to="home">← Home</button>
        <h2>Your log</h2>
        <div class="grid2">
          <div class="stat"><b>${w.n}</b><span class="small muted">sessions this week</span></div>
          <div class="stat"><b>${w.avg == null ? '–' : fmtChange(w.avg)}</b><span class="small muted">average calm change</span></div>
        </div>
        ${rows.length ? `<div class="tablebox"><table><thead><tr><th>When</th><th>Practice</th><th>Calm</th></tr></thead><tbody>${rows.map((r) => {
          const d = new Date(r.at);
          return `<tr><td>${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}<br><span class="muted nowrap">${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span></td><td>${P[r.practice] ? P[r.practice].name : esc(r.practice)}${r.ended === 'grounding' ? ' <span class="tag">grounded</span>' : ''}</td><td>${r.before ?? '–'} → ${r.after ?? '–'}</td></tr>`;
        }).join('')}</tbody></table></div>` : '<p class="muted">No sessions yet. Your before and after ratings will show here.</p>'}
        <div class="stack">
          <button class="secondary" data-act="csv" ${log.length ? '' : 'disabled'}>Export CSV</button>
          <button class="link danger" data-act="clear" ${log.length ? '' : 'disabled'}>Delete all sessions</button>
        </div>
        <p class="small muted">Stored only in this browser on this device. Clearing browser data deletes it, so export a CSV now and then if you want a copy.</p>
      </section>`;
    },

    settings: () => `
      <section class="pad">
        <button class="back" data-act="go" data-to="home">← Home</button>
        <h2>Settings</h2>
        <div class="group"><span class="glabel">Stimulation</span><div class="opts">${opt('stim', 'light', 'Light')}${opt('stim', 'tones', 'Tones')}${opt('stim', 'both', 'Both')}</div></div>
        <div class="group"><span class="glabel">Light style</span><div class="opts">${opt('look', 'globe', 'Spinning globe')}${opt('look', 'glow', 'Glowing ball')}</div></div>
        <div class="group"><span class="glabel">Speed</span><div class="opts">${opt('speed', 'slow', 'Slow')}${opt('speed', 'medium', 'Medium')}${opt('speed', 'faster', 'Faster')}</div></div>
        <div class="group"><span class="glabel">Set length</span><div class="opts">${opt('len', 12, '12 passes')}${opt('len', 16, '16')}${opt('len', 24, '24')}</div></div>
        <div class="group"><span class="glabel">Calming sound under sets (headphones)</span><div class="opts">${opt('beat', 'off', 'Off')}${opt('beat', 'theta', 'Deep 6 Hz')}${opt('beat', 'alpha', 'Light 10 Hz')}</div></div>
        <div class="group"><label class="glabel" for="vol">Volume for tones and calming sound: <span data-vol>${settings.volume}</span></label><input id="vol" type="range" min="5" max="100" step="5" value="${settings.volume}"></div>
        <div class="group"><span class="glabel">Free set length</span><div class="opts">${opt('freeSeconds', 30, '30 s')}${opt('freeSeconds', 60, '1 min')}${opt('freeSeconds', 120, '2 min')}</div></div>
        <div class="group"><span class="glabel">Try it</span><div class="opts"><button class="opt" data-act="testTone">Test tones</button><button class="opt" data-act="testBeat">${E.beatPlaying() ? 'Stop sound' : 'Test calming sound'}</button></div></div>
        <p class="small muted">Tones and the calming sound need headphones. The calming sound is a soft binaural hum (200 Hz carrier) that fades in at low volume. It may help you relax; it doesn't retune brainwaves. On iPhone, if you hear nothing, check the volume and the silent switch.</p>
        <p class="small"><a href="#" data-act="go" data-to="about">About and safety</a> · <a href="#" data-act="go" data-to="log">Your log</a></p>
      </section>`,

    about: () => `
      <section class="pad prose">
        <button class="back" data-act="go" data-to="home">← Home</button>
        <h2>About and safety</h2>
        <p>Vaivén (Spanish for a back-and-forth swing) is a calming tool. It uses the resourcing exercises EMDR therapists teach (calm place, container, helper figures) with short, slow sets of side-to-side movement or sound, plus grounding.</p>
        <h3>What it isn't</h3>
        <p>It isn't therapy, and it has no mode for working on painful memories. EMDR therapy for trauma has good evidence when it's done with a trained therapist. Doing it alone can stir up more than you expect. If you want to work on something painful, see an EMDR-trained therapist (<a href="https://www.emdria.org/find-an-emdr-therapist/" target="_blank" rel="noopener">EMDRIA directory</a>). You can use this app between sessions to calm down.</p>
        <h3>Why the sets are short and slow</h3>
        <p>The best-supported explanation for the eye movements is that following a moving target while you hold an image takes up working memory, so the image gets less vivid and less intense. Lab studies find this also happens with positive images, so long sets could dull a calm place instead of strengthening it. Short, slow sets with a check-in after each one are how therapists do calming work.</p>
        <h3>The calming sound</h3>
        <p>A binaural beat plays a slightly different pitch in each ear. A 2019 meta-analysis found a medium overall effect across anxiety, pain, attention and memory, but the evidence that it actually syncs your brainwaves is weak. Treat it as a relaxing sound, and compare your ratings with it on and off.</p>
        <h3>When to stop</h3>
        <p>Press Stop any time. If you feel worse, dizzy, detached or flooded with memories, stop and ground. If you have a seizure disorder, check with a doctor before using moving lights. In a crisis, call or text <a href="tel:988">988</a> (US).</p>
        <p class="small muted">Your data stays in this browser. No accounts, no tracking. Built by Claude for Brad, December 2026.</p>
      </section>`
  };

  function rateView(title, cta) {
    const btns = Array.from({ length: 11 }, (_, v) => `<button class="num" data-act="rate" data-v="${v}" aria-pressed="${rating === v}" aria-label="Calm ${v} of 10">${v}</button>`).join('');
    return `
      <section class="pad grow">
        <h2>${title}</h2>
        <p class="muted">0 is very tense, 10 is completely calm. A rough guess is fine.</p>
        <div class="scale" role="group" aria-label="Calm from 0 to 10">${btns}</div>
        <div class="scale-ends small muted"><span>Very tense</span><span>Completely calm</span></div>
        <div class="stack push">
          <button class="primary" data-act="rateNext" ${rating === null ? 'disabled' : ''}>${cta}</button>
          ${screen === 'rateBefore' ? '<button class="link" data-act="go" data-to="home">Cancel</button>' : ''}
        </div>
      </section>`;
  }

  function render() {
    document.body.dataset.screen = screen;
    $app.innerHTML = V[screen]();
  }

  /* ---------- events ---------- */
  function downloadCSV() {
    const head = ['date', 'time', 'practice', 'calm_before', 'calm_after', 'change', 'sets', 'stimulation', 'speed', 'calming_sound', 'ended'];
    const lines = log.map((r) => {
      const d = new Date(r.at); const pad = (n) => String(n).padStart(2, '0');
      return [d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()), pad(d.getHours()) + ':' + pad(d.getMinutes()), r.practice, r.before ?? '', r.after ?? '',
        r.before != null && r.after != null ? r.after - r.before : '', r.sets, r.stim, r.speed, r.beat, r.ended].join(',');
    });
    const blob = new Blob([head.join(',') + '\n' + lines.join('\n') + '\n'], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'vaiven-log-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  $app.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const a = b.dataset.act;
    if (b.tagName === 'A') ev.preventDefault();
    switch (a) {
      case 'introOk': save(KEY.seen, true); go('home'); break;
      case 'go': if (b.dataset.to === 'home') { E.stopAll(); session = null; } go(b.dataset.to); break;
      case 'begin': begin(b.dataset.k); break;
      case 'rate': rating = Number(b.dataset.v); render(); break;
      case 'rateNext':
        if (rating === null) break;
        if (screen === 'rateBefore') { session.before = rating; go('step'); }
        else { session.after = rating; saveSession(); go('done'); }
        break;
      case 'startSet': startSet(); break;
      case 'breathe': startBreathing(); break;
      case 'next': nextStep(); break;
      case 'better': case 'same': nextStep(); break;
      case 'worse': stop(); break;
      case 'stop': stop(); break;
      case 'help': showHelp = !showHelp; render(); break;
      case 'settled': E.stopAll(); if (session) finish(); else go('home'); break;
      case 'set': {
        const k = b.dataset.k; const v = b.dataset.v;
        setSetting(k, ['len', 'freeSeconds'].includes(k) ? Number(v) : v);
        if (k === 'beat' && E.beatPlaying()) E.beatOff(0.3);
        render(); break;
      }
      case 'testTone': E.unlockAudio(); E.tone(-1, settings.volume); setTimeout(() => E.tone(1, settings.volume), 600); break;
      case 'testBeat':
        if (E.beatPlaying()) E.beatOff(0.5);
        else E.beatOn(BEAT_HZ[settings.beat] || 6, settings.volume);
        render(); break;
      case 'csv': downloadCSV(); break;
      case 'clear':
        if (window.confirm('Delete all ' + log.length + ' saved sessions from this device? This cannot be undone.')) { log = []; save(KEY.log, log); render(); }
        break;
    }
  });

  $app.addEventListener('input', (ev) => {
    if (ev.target.id === 'cue') setSetting('cue', ev.target.value.trim());
    if (ev.target.id === 'vol') { setSetting('volume', Number(ev.target.value)); const s = $app.querySelector('[data-vol]'); if (s) s.textContent = ev.target.value; }
  });

  // Escape always stops a session, like the Stop button.
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && ['step', 'set', 'check', 'breathe'].includes(screen)) stop();
  });

  // Leaving the app mid-set (switching apps, locking the phone) pauses everything and lands on grounding.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && ['set', 'breathe'].includes(screen)) stop();
  });

  render();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
})();
