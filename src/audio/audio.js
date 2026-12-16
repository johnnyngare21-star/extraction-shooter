// All sound is synthesised with the Web Audio API: no audio files.
// Ambience (wind, drone, distant metal), positional gunfire and explosions,
// robot chirps, UI blips and a heartbeat at low health.

export function createAudio() {
  let ac = null;
  let master, sfxBus, ambBus, uiBus, reverb, reverbSend;
  let noiseBuf, brownBuf;
  let muted = false;
  let listener = { x: 0, z: 0 };
  let ambience = null;
  let clankTimer = 0;
  let heartT = 0;
  let ambienceLevel = 0.6;

  function init() {
    if (ac) return;
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 4;
    master = ac.createGain();
    master.gain.value = 0.8;
    master.connect(comp).connect(ac.destination);
    sfxBus = ac.createGain();
    ambBus = ac.createGain();
    uiBus = ac.createGain();
    sfxBus.connect(master);
    ambBus.connect(master);
    uiBus.connect(master);
    ambBus.gain.value = ambienceLevel;

    noiseBuf = makeNoise(2, 'white');
    brownBuf = makeNoise(4, 'brown');

    // Concrete-canyon reverb from a generated impulse response
    reverb = ac.createConvolver();
    reverb.buffer = makeImpulse(2.8, 2.6);
    reverbSend = ac.createGain();
    reverbSend.gain.value = 0.35;
    reverbSend.connect(reverb).connect(master);

    startAmbience();
  }

  function makeNoise(seconds, kind) {
    const len = Math.floor(ac.sampleRate * seconds);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else d[i] = w;
    }
    return buf;
  }

  function makeImpulse(seconds, decay) {
    const len = Math.floor(ac.sampleRate * seconds);
    const buf = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) {
        // Sparse early reflections then a smooth tail
        const t = i / len;
        const early = i < ac.sampleRate * 0.08 && Math.random() < 0.01 ? 1 : 0;
        d[i] = ((Math.random() * 2 - 1) * Math.pow(1 - t, decay) + early * 0.5) * 0.6;
      }
    }
    return buf;
  }

  // ---------- Ambience ----------
  function startAmbience() {
    // Wind: brown noise through a wandering band-pass
    const wind = ac.createBufferSource();
    wind.buffer = brownBuf;
    wind.loop = true;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 420;
    bp.Q.value = 0.7;
    const wg = ac.createGain();
    wg.gain.value = 0.22;
    const lfo = ac.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoAmt = ac.createGain();
    lfoAmt.gain.value = 220;
    lfo.connect(lfoAmt).connect(bp.frequency);
    const lfo2 = ac.createOscillator();
    lfo2.frequency.value = 0.13;
    const lfo2Amt = ac.createGain();
    lfo2Amt.gain.value = 0.1;
    lfo2.connect(lfo2Amt).connect(wg.gain);
    wind.connect(bp).connect(wg).connect(ambBus);
    wind.start();
    lfo.start();
    lfo2.start();

    // Drone: low detuned tones, the hum of a dead city's substations
    const droneGain = ac.createGain();
    droneGain.gain.value = 0.05;
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 180;
    droneGain.connect(lp).connect(ambBus);
    const oscs = [];
    for (const [f, type] of [[49, 'sawtooth'], [49.4, 'sawtooth'], [73.5, 'sine'], [98.2, 'triangle']]) {
      const o = ac.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.connect(droneGain);
      o.start();
      oscs.push(o);
    }
    ambience = { wind, oscs };
  }

  function clank() {
    // Distant metal: inharmonic partials with long decay, mostly reverb
    const t = ac.currentTime;
    const base = 120 + Math.random() * 260;
    const g = ac.createGain();
    const pan = ac.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05 + Math.random() * 0.04, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.5);
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1400;
    g.connect(lp).connect(pan);
    pan.connect(ambBus);
    pan.connect(reverbSend);
    for (const r of [1, 2.76, 5.4, 8.93]) {
      const o = ac.createOscillator();
      o.frequency.value = base * r * (1 + (Math.random() - 0.5) * 0.02);
      o.connect(g);
      o.start(t);
      o.stop(t + 2.6);
    }
  }

  // ---------- Building blocks ----------
  function spatial(x, z, volume = 1) {
    // Distance attenuation, muffling and stereo position relative to the player
    const dx = x - listener.x, dz = z - listener.z;
    const d = Math.hypot(dx, dz);
    const g = ac.createGain();
    g.gain.value = volume / (1 + d * 0.09);
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = Math.max(700, 14000 / (1 + d * 0.12));
    const pan = ac.createStereoPanner();
    pan.pan.value = Math.max(-0.9, Math.min(0.9, dx / 18));
    g.connect(lp).connect(pan);
    pan.connect(sfxBus);
    const send = ac.createGain();
    send.gain.value = Math.min(1, 0.3 + d * 0.03);
    pan.connect(send).connect(reverbSend);
    return g;
  }

  function noiseBurst(out, { dur = 0.2, freq = 2000, q = 0.8, type = 'bandpass', vol = 1, attack = 0.002, sweepTo = null }) {
    const t = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    f.Q.value = q;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
  }

  function tone(out, { f0 = 200, f1 = null, dur = 0.2, type = 'sine', vol = 0.5, attack = 0.003, delay = 0 }) {
    const t = ac.currentTime + delay;
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  // ---------- Sound library ----------
  const sfx = {
    gun(id, x, z) {
      const out = spatial(x, z, 1);
      if (id === 'pistol') {
        noiseBurst(out, { dur: 0.12, freq: 2600, q: 0.6, vol: 0.7 });
        tone(out, { f0: 160, f1: 50, dur: 0.12, vol: 0.6 });
      } else if (id === 'shotgun') {
        noiseBurst(out, { dur: 0.35, freq: 1200, q: 0.4, type: 'lowpass', vol: 1, sweepTo: 300 });
        tone(out, { f0: 110, f1: 35, dur: 0.3, vol: 0.9 });
        noiseBurst(out, { dur: 0.06, freq: 5000, q: 0.5, vol: 0.4 });
      } else {
        // Rail carbine: a sharp crack plus a coil zip
        noiseBurst(out, { dur: 0.08, freq: 3800, q: 0.7, vol: 0.55 });
        tone(out, { f0: 1900, f1: 380, dur: 0.09, type: 'square', vol: 0.08 });
        tone(out, { f0: 130, f1: 60, dur: 0.08, vol: 0.4 });
      }
    },
    enemyShot(x, z) {
      const out = spatial(x, z, 0.8);
      noiseBurst(out, { dur: 0.1, freq: 1800, q: 1.4, vol: 0.6 });
      tone(out, { f0: 900, f1: 300, dur: 0.07, type: 'sawtooth', vol: 0.06 });
    },
    cannon(x, z) {
      const out = spatial(x, z, 1.2);
      noiseBurst(out, { dur: 0.6, freq: 800, q: 0.3, type: 'lowpass', vol: 1, sweepTo: 120 });
      tone(out, { f0: 80, f1: 28, dur: 0.6, vol: 1 });
    },
    explosion(x, z, scale = 1) {
      const out = spatial(x, z, 1.3 * Math.min(1.5, scale));
      noiseBurst(out, { dur: 1.2 * scale, freq: 1600, q: 0.2, type: 'lowpass', vol: 1, attack: 0.005, sweepTo: 80 });
      tone(out, { f0: 70, f1: 22, dur: 0.9 * scale, vol: 1 });
      noiseBurst(out, { dur: 0.08, freq: 4000, q: 0.4, vol: 0.5 });
    },
    charge(x, z) {
      const out = spatial(x, z, 0.8);
      tone(out, { f0: 120, f1: 900, dur: 0.9, type: 'sawtooth', vol: 0.12, attack: 0.3 });
      tone(out, { f0: 60, f1: 120, dur: 0.9, vol: 0.3, attack: 0.3 });
    },
    arm(x, z) {
      const out = spatial(x, z, 1);
      for (let i = 0; i < 4; i++) tone(out, { f0: 1800, dur: 0.05, type: 'square', vol: 0.12, delay: i * 0.1 });
    },
    alert(x, z, type) {
      const out = spatial(x, z, 0.9);
      const base = type === 'warden' ? 220 : type === 'scuttler' ? 1400 : 700;
      tone(out, { f0: base, f1: base * 1.5, dur: 0.08, type: 'square', vol: 0.12 });
      tone(out, { f0: base * 1.5, f1: base * 0.8, dur: 0.14, type: 'square', vol: 0.1, delay: 0.09 });
    },
    hit(x, z, weak) {
      const out = spatial(x, z, 0.5);
      tone(out, { f0: weak ? 2400 : 1500 + Math.random() * 600, dur: 0.06, type: 'triangle', vol: weak ? 0.35 : 0.2 });
      noiseBurst(out, { dur: 0.04, freq: 6000, q: 1, vol: 0.2 });
    },
    hurt() {
      tone(sfxBus, { f0: 90, f1: 50, dur: 0.18, vol: 0.5 });
      noiseBurst(sfxBus, { dur: 0.1, freq: 500, type: 'lowpass', q: 0.5, vol: 0.3 });
    },
    reload() {
      noiseBurst(uiBus, { dur: 0.04, freq: 3000, q: 2, vol: 0.25 });
      noiseBurst(uiBus, { dur: 0.05, freq: 2200, q: 2, vol: 0.25, attack: 0.002 });
      tone(uiBus, { f0: 600, dur: 0.03, type: 'square', vol: 0.05, delay: 0.25 });
    },
    dry() {
      tone(uiBus, { f0: 1200, dur: 0.02, type: 'square', vol: 0.08 });
    },
    swap() {
      noiseBurst(uiBus, { dur: 0.06, freq: 1500, q: 1, vol: 0.2 });
    },
    rummage() {
      for (let i = 0; i < 4; i++) {
        setTimeout(() => ac && noiseBurst(uiBus, { dur: 0.12, freq: 900 + Math.random() * 1200, q: 1.2, vol: 0.18 }), i * 220);
      }
    },
    opened() {
      tone(uiBus, { f0: 300, f1: 180, dur: 0.15, type: 'triangle', vol: 0.2 });
      noiseBurst(uiBus, { dur: 0.15, freq: 1200, q: 0.8, vol: 0.2 });
    },
    pickup(rare) {
      tone(uiBus, { f0: 660, dur: 0.08, type: 'triangle', vol: 0.15 });
      tone(uiBus, { f0: rare ? 1320 : 990, dur: 0.12, type: 'triangle', vol: 0.12, delay: 0.07 });
    },
    medkit() {
      noiseBurst(uiBus, { dur: 0.4, freq: 3000, q: 0.5, type: 'highpass', vol: 0.12 });
    },
    healed() {
      tone(uiBus, { f0: 440, f1: 660, dur: 0.25, type: 'sine', vol: 0.12 });
    },
    beep(high) {
      tone(uiBus, { f0: high ? 1320 : 880, dur: 0.08, type: 'square', vol: 0.07 });
    },
    flare(x, z) {
      const out = spatial(x, z, 0.8);
      noiseBurst(out, { dur: 1.2, freq: 600, q: 0.6, vol: 0.5, sweepTo: 3000, attack: 0.05 });
    },
    extracted() {
      [440, 554, 659, 880].forEach((f, i) => tone(uiBus, { f0: f, dur: 0.6, type: 'triangle', vol: 0.1, delay: i * 0.12 }));
    },
    died() {
      tone(sfxBus, { f0: 200, f1: 40, dur: 1.6, type: 'sawtooth', vol: 0.15 });
      noiseBurst(sfxBus, { dur: 1.5, freq: 400, type: 'lowpass', q: 0.3, vol: 0.4 });
    },
    click() {
      tone(uiBus, { f0: 900, dur: 0.03, type: 'square', vol: 0.05 });
    },
    heartbeat() {
      tone(sfxBus, { f0: 60, f1: 40, dur: 0.12, vol: 0.4 });
      tone(sfxBus, { f0: 55, f1: 38, dur: 0.14, vol: 0.3, delay: 0.18 });
    },
  };

  const api = {
    unlock() {
      init();
      if (ac.state === 'suspended') ac.resume();
    },
    get ready() {
      return !!ac;
    },
    toggleMute() {
      muted = !muted;
      if (ac) master.gain.setTargetAtTime(muted ? 0 : 0.8, ac.currentTime, 0.05);
      return muted;
    },
    setAmbience(level) {
      ambienceLevel = level;
      if (ac) ambBus.gain.setTargetAtTime(level, ac.currentTime, 0.5);
    },
    setListener(x, z) {
      listener.x = x;
      listener.z = z;
    },
    play(name, ...args) {
      if (!ac || muted) return;
      sfx[name]?.(...args);
    },
    update(dt, player) {
      if (!ac) return;
      clankTimer -= dt;
      if (clankTimer <= 0) {
        clankTimer = 3 + Math.random() * 7;
        if (!muted) clank();
      }
      if (player && player.alive && player.hp < 30) {
        heartT -= dt;
        if (heartT <= 0) {
          heartT = 0.7 + (player.hp / 30) * 0.4;
          api.play('heartbeat');
        }
      }
    },
    // Hook a raid's events up to sounds
    bindRaid(events, ctx) {
      let lastHit = 0;
      const offs = [
        events.on('shot', (def, x, z) => api.play('gun', def.id, x, z)),
        events.on('enemyShot', (e) => api.play('enemyShot', e.pos.x, e.pos.z)),
        events.on('cannon', (e) => api.play('cannon', e.pos.x, e.pos.z)),
        events.on('explosion', (x, z, s) => api.play('explosion', x, z, s)),
        events.on('wardenCharge', (e) => api.play('charge', e.pos.x, e.pos.z)),
        events.on('scuttlerArm', (e) => api.play('arm', e.pos.x, e.pos.z)),
        events.on('enemyAlert', (e) => api.play('alert', e.pos.x, e.pos.z, e.type)),
        events.on('enemyHit', (e) => {
          // Shotgun pellets land together: one ping is plenty
          const now = performance.now();
          if (now - lastHit < 45) return;
          lastHit = now;
          api.play('hit', e.pos.x, e.pos.z, false);
        }),
        events.on('weakSpot', () => api.play('hit', listener.x, listener.z, true)),
        events.on('playerHurt', () => api.play('hurt')),
        events.on('reload', () => api.play('reload')),
        events.on('dryFire', () => api.play('dry')),
        events.on('weaponSwap', () => api.play('swap')),
        events.on('searchStart', () => api.play('rummage')),
        events.on('searched', () => api.play('opened')),
        events.on('pickup', (id) => api.play('pickup', id === 'datacore')),
        events.on('loot', (id) => api.play('pickup', id === 'datacore')),
        events.on('medkit', () => api.play('medkit')),
        events.on('healed', () => api.play('healed')),
        events.on('extractStart', () => {
          const ex = ctx.extraction.active;
          api.play('flare', ex.x, ex.z);
        }),
        events.on('extracted', () => api.play('extracted')),
        events.on('playerDied', () => api.play('died')),
      ];
      // Countdown beeps
      let lastSec = null;
      const tick = setInterval(() => {
        const c = ctx.extraction?.countdown;
        if (c == null) {
          lastSec = null;
          return;
        }
        const s = Math.ceil(c);
        if (s !== lastSec && s > 0) {
          lastSec = s;
          api.play('beep', s <= 3);
        }
      }, 50);
      return () => {
        offs.forEach((off) => off());
        clearInterval(tick);
      };
    },
  };
  return api;
}
