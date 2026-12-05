/* 효과음/배경음 — CC0 효과음 팩(SpritePilot Sci-fi, Kenney Sci-Fi Sounds)을 편집해 사용
   + 주사위·카드처럼 팩에 없는 소리는 Web Audio로 합성. 모든 소리는 컴프레서를 거쳐 겹쳐도 깨지지 않음. */
(function (root) {
  let ctx = null, master = null, sfxBus = null, ambBus = null, comp = null;
  const ST = { muted: false, sfx: 0.8, amb: 0, ambOn: false };
  const BUF = {}, LOADING = {};
  const last = {}, voices = {}; let allVoices = [];

  // 지직거림이 심했던 소리(실드 피격·플라즈마·드론·문 소리·클릭 등)는 빼고, 남은 소리는 페이드·고음 정리·음량 하향으로 재가공
  const FILES = ['laser_s0', 'laser_s3', 'laser_s4', 'laser_l0', 'laser_l1', 'laser_l2', 'elaser0', 'elaser1', 'elaser2',
    'expl0', 'expl1', 'expl2', 'expl3', 'boom_big', 'boom_low', 'impact0', 'impact1', 'impact2', 'missile',
    'boss_rumble', 'tutorial', 'menu_move', 'sp_laser', 'sp_heavy', 'sp_raygun', 'sp_heal', 'sp_shielddown',
    'sp_powerdown', 'sp_warp', 'sp_slide', 'sp_charge',
    // 무기 발사·명중 전용 (첨부 효과음을 겹쳐 편집: 발사음 + 반동 저음 / 금속 충격 + 폭발 꼬리 + 저음 쿵)
    'fire_laser', 'fire_laser2', 'fire_beam', 'fire_heavy', 'fire_missile', 'fire_orb', 'hit_light', 'hit_mid', 'hit_heavy', 'hit_beam'];

  function ensure() {
    if (!ctx) {
      const AC = root.AudioContext || root.webkitAudioContext; if (!AC) return null;
      ctx = new AC();
      comp = ctx.createDynamicsCompressor(); comp.threshold.value = -20; comp.knee.value = 18; comp.ratio.value = 4; comp.attack.value = 0.006; comp.release.value = 0.25;
      const clip = ctx.createWaveShaper(); const N = 2048, curve = new Float32Array(N);
      for (let i = 0; i < N; i++) { const x = i / (N - 1) * 2 - 1; curve[i] = Math.tanh(x * 1.2) / Math.tanh(1.2); }
      clip.curve = curve; clip.oversample = '4x';
      master = ctx.createGain(); master.gain.value = ST.muted ? 0 : 0.85;
      sfxBus = ctx.createGain(); sfxBus.gain.value = ST.sfx * 0.75;
      ambBus = ctx.createGain(); ambBus.gain.value = ST.amb;
      sfxBus.connect(comp); ambBus.connect(comp); comp.connect(clip); clip.connect(master); master.connect(ctx.destination);
      loadAll();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function load(name, ext) {
    if (BUF[name] || LOADING[name]) return LOADING[name];
    LOADING[name] = fetch('snd/' + name + '.' + (ext || 'mp3')).then(r => r.arrayBuffer())
      .then(a => new Promise((res, rej) => ctx.decodeAudioData(a, res, rej))).then(b => { BUF[name] = b; return b; }).catch(() => null);
    return LOADING[name];
  }
  function loadAll() { FILES.forEach(f => load(f)); } // 배경 엔진음(웅웅 소리)은 사용하지 않음
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const rnd = (a, b) => a + Math.random() * (b - a);
  function throttle(name, ms) { const now = performance.now(); if (last[name] && now - last[name] < ms) return false; last[name] = now; return true; }

  // 샘플 재생: 음높이·음량을 조금씩 달리해 반복이 지루하지 않게, 동시 재생 수 제한
  function play(name, o = {}) {
    if (!ctx) return false; const b = BUF[name]; if (!b) return false;
    allVoices = allVoices.filter(e => e > ctx.currentTime); if (allVoices.length >= 10) return true; // 한꺼번에 너무 많이 겹치지 않게
    const key = o.voice || name; voices[key] = (voices[key] || []).filter(v => v.end > ctx.currentTime);
    if (voices[key].length >= (o.max || 3)) return true;
    const s = ctx.createBufferSource(); s.buffer = b;
    s.playbackRate.value = o.rate || rnd(o.r0 || 0.96, o.r1 || 1.04);
    const g = ctx.createGain(); g.gain.value = (o.gain == null ? 1 : o.gain) * rnd(0.9, 1);
    const t = ctx.currentTime + (o.delay || 0);
    if (o.dur) { g.gain.setValueAtTime(g.gain.value, t + o.dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + o.dur); }
    s.connect(g); g.connect(sfxBus); s.start(t, o.offset || 0, o.dur || undefined);
    voices[key].push({ end: t + b.duration / s.playbackRate.value }); allVoices.push(t + b.duration / s.playbackRate.value);
    return true;
  }

  // ---------- 합성 소리 (팩에 없는 것: 주사위·카드·오류) ----------
  let noiseBuf = null;
  function noise() {
    if (noiseBuf) return noiseBuf;
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }
  function env(g, t, a, peak, dcy) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + Math.max(a, 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a, 0.004) + dcy); }
  function tone(type, f0, f1, t, dur, peak) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur); env(g, t, 0.005, peak, dur); o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + dur + 0.05);
  }
  function burst(t, dur, peak, ftype, freq, q, f1) {
    const s = ctx.createBufferSource(); s.buffer = noise(); const f = ctx.createBiquadFilter(); f.type = ftype; f.frequency.setValueAtTime(freq, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur); f.Q.value = q || 1; const g = ctx.createGain(); env(g, t, 0.002, peak, dur);
    s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  // 주사위가 테이블(나무/펠트)에 부딪히는 소리: 짧은 플라스틱 '딱' + 낮은 판 울림
  function clack(t, strength) {
    const k = strength == null ? 1 : strength;
    burst(t, 0.018 + Math.random() * 0.012, 0.55 * k, 'bandpass', 2600 + Math.random() * 1800, 4);
    burst(t + 0.002, 0.05, 0.25 * k, 'bandpass', 900 + Math.random() * 300, 6);
    tone('sine', 190 + Math.random() * 60, 120, t, 0.07, 0.18 * k);
  }

  const S = {
    click() { if (!throttle('click', 60)) return; const t = ctx.currentTime; tone('sine', 1100, 700, t, 0.035, 0.035); },
    menu() { if (!throttle('menu', 120)) return; play('menu_move', { gain: 0.6 }) || S.click(); },
    start() { play('sp_warp', { gain: 0.7 }); },
    select() { if (!throttle('select', 70)) return; const t = ctx.currentTime; tone('triangle', 520, 780, t, 0.07, 0.045); },
    equip() { if (!throttle('equip', 80)) return; const t = ctx.currentTime; burst(t, 0.12, 0.12, 'bandpass', 900, 0.7, 2400); tone('sine', 160, 90, t + 0.08, 0.1, 0.12); },
    remove() { if (!throttle('remove', 80)) return; const t = ctx.currentTime; burst(t, 0.1, 0.1, 'bandpass', 2000, 0.7, 700); },
    tutorial() { if (!throttle('tut', 300)) return; play('tutorial', { gain: 0.6 }); },
    diceRoll(n, dur) { // 손에서 흔드는 소리 + 테이블에 굴러가는 딱딱 소리 (dur초 동안)
      if (!throttle('roll', 300)) return; const t = ctx.currentTime, D = dur || 1.6;
      for (let i = 0; i < 4; i++) burst(t + i * 0.05, 0.03, 0.1, 'bandpass', 1600 + Math.random() * 600, 3);
      const hits = 8 + (n || 5) * 2;
      for (let i = 0; i < hits; i++) { const p = Math.pow(Math.random(), 1.6); clack(t + 0.22 + p * D * 0.85, 0.7 - p * 0.45); }
    },
    diceLand() { if (!throttle('land', 60)) return; clack(ctx.currentTime, 0.8); },
    diceConfirm() { const t = ctx.currentTime; tone('triangle', 880, 0, t, 0.12, 0.04); tone('sine', 1320, 0, t + 0.05, 0.12, 0.025); },
    diceChange() { if (!throttle('chg', 60)) return; clack(ctx.currentTime, 0.5); },
    flip() { if (!throttle('flip', 70)) return; const t = ctx.currentTime; burst(t, 0.09, 0.14, 'bandpass', 1100, 0.7, 3000); },
    place() { if (!throttle('place', 70)) return; const t = ctx.currentTime; burst(t, 0.05, 0.14, 'lowpass', 600, 1); tone('sine', 140, 80, t, 0.08, 0.12); },
    // 플레이어 무기
    laser() { if (!throttle('laser', 80)) return; play(pick(['fire_laser', 'fire_laser2']), { gain: 0.8, voice: 'plaser', max: 2 }); },
    beam() { if (!throttle('beam', 120)) return; play('fire_beam', { gain: 0.85, voice: 'pbeam', max: 1 }); },
    heavy() { if (!throttle('heavy', 150)) return; play('fire_heavy', { gain: 0.8, max: 1 }); },
    plasma() { if (!throttle('plasma', 110)) return; play('fire_orb', { gain: 0.8, voice: 'plasma', max: 2 }); },
    blaster() { if (!throttle('blaster', 90)) return; play('fire_laser2', { gain: 0.7, r0: 1.15, r1: 1.25, voice: 'blaster', max: 2 }); },
    missile() { if (!throttle('missile', 120)) return; play('fire_missile', { gain: 0.85, voice: 'missile', max: 2 }); },
    // 명중 타격음: 1 가벼움 · 2 중간 · 3 묵직함 (피해량·무기에 따라)
    impact(level, kind) {
      if (!throttle('impact' + level, 70)) return;
      const name = kind === 'beam' ? 'hit_beam' : level >= 3 ? 'hit_heavy' : level === 2 ? 'hit_mid' : 'hit_light';
      play(name, { gain: level >= 3 ? 0.95 : 0.85, r0: 0.96, r1: 1.04, voice: 'impact', max: 3 });
      if (level >= 3) play('boom_low', { gain: 0.45, delay: 0.02, max: 1, voice: 'impactlow' });
    },
    // 피격·폭발
    hit() { if (!throttle('hit', 90)) return; play(pick(['impact0', 'impact1', 'impact2']), { gain: 0.5, r0: 1.1, r1: 1.3, voice: 'ehit', max: 2 }); },
    explode() { if (!throttle('exp', 90)) return; play(pick(['expl0', 'expl1', 'expl2', 'expl3']), { gain: 0.85, voice: 'expl', max: 2 }); },
    bigExplode() { play('boom_big', { gain: 0.9, max: 1 }); play('expl3', { gain: 0.5, delay: 0.1, max: 1 }); },
    // 적의 공격
    eLaser() { if (!throttle('elaser', 90)) return; play(pick(['elaser0', 'elaser1', 'elaser2']), { gain: 0.6, voice: 'elaser', max: 2 }); },
    eMissile() { if (!throttle('emissile', 120)) return; play('missile', { gain: 0.6, r0: 1.15, r1: 1.25, voice: 'emissile', max: 1 }); },
    bossAttack() { if (!throttle('bossatk', 300)) return; play('sp_charge', { gain: 0.5, dur: 0.55 }); play('laser_l1', { gain: 0.8, rate: 0.72, delay: 0.42, max: 1 }); },
    hurt() { if (!throttle('hurt', 140)) return; play('boom_low', { gain: 0.75, voice: 'hurt', max: 1 }); play(pick(['impact0', 'impact2']), { gain: 0.45, r0: 0.85, r1: 0.95, max: 1, voice: 'hurt2' }); },
    shipDestroyed() { play('boom_big', { gain: 0.95, max: 1 }); play('sp_powerdown', { gain: 0.7, delay: 0.35 }); },
    heal() { if (!throttle('heal', 250)) return; play('sp_heal', { gain: 0.7 }); },
    charge() { if (!throttle('charge', 150)) return; play('sp_charge', { gain: 0.5, dur: 0.7, r0: 1.1, r1: 1.2 }); },
    jettison() { play('sp_slide', { gain: 0.7 }); play('sp_shielddown', { gain: 0.6, delay: 0.25 }); },
    boss() { if (!throttle('boss', 1500)) return; play('boss_rumble', { gain: 0.9 }); play('laser_l1', { gain: 0.4, rate: 0.5, delay: 0.5 }); },
    elite() { if (!throttle('elite', 600)) return; play('sp_shielddown', { gain: 0.55, rate: 1.25 }); },
    error() { if (!throttle('err', 150)) return; const t = ctx.currentTime; tone('triangle', 240, 0, t, 0.08, 0.05); tone('triangle', 180, 0, t + 0.09, 0.1, 0.05); },
    win() { play('sp_warp', { gain: 0.6 }); play('sp_heal', { gain: 0.5, delay: 0.5, rate: 1.1 }); const t = ctx.currentTime + 0.3; [392, 523, 659, 784, 1046].forEach((f, i) => tone('triangle', f, 0, t + i * 0.15, 0.4, 0.05)); },
    lose() { play('sp_powerdown', { gain: 0.8 }); play('sp_shielddown', { gain: 0.45, delay: 0.6 }); }
  };

  const api = {};
  Object.keys(S).forEach(k => { api[k] = (...a) => { if (ST.muted) return; try { if (ensure()) S[k](...a); } catch (e) { /* 무시 */ } }; });
  api.unlock = () => { try { ensure(); } catch (e) {} };
  api.ambience = () => {}; // 배경 엔진음(반복 웅웅 소리)은 완전히 제거됨
  api.config = o => {
    Object.assign(ST, o);
    if (master) master.gain.value = ST.muted ? 0 : 0.85;
    if (sfxBus) sfxBus.gain.value = ST.sfx * 0.75;
    if (ambBus) ambBus.gain.value = ST.amb;
  };
  // 이전 버전 호환
  api.setEnabled = v => api.config({ muted: !v });
  api.setVolume = v => api.config({ sfx: v });
  root.SFX = api;
})(window);
