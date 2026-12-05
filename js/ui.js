/* D6 스타파이터 한글판 — 화면/조작 */
(function () {
  'use strict';
  const D = window.D6DATA, E = window.D6, SFX = window.SFX;
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const h = (tag, attrs, ...kids) => {
    const el = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      if (k === 'class') el.className = attrs[k]; else if (k === 'html') el.innerHTML = attrs[k];
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), attrs[k]); else if (attrs[k] !== undefined && attrs[k] !== null && attrs[k] !== false) el.setAttribute(k, attrs[k]);
    }
    for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
    return el;
  };
  const LS = { getItem(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }, setItem(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }, removeItem(k) { try { window.localStorage.removeItem(k); } catch (e) {} } };
  const SAVE_KEY = 'd6sf_save_v1', SET_KEY = 'd6sf_settings_v1', BEST_KEY = 'd6sf_best_v1';
  const sleep = ms => new Promise(r => setTimeout(r, ms * SET.speed));

  // ---------- 설정 ----------
  const SET = Object.assign({ sfx: true, vol: 0.8, vib: true, speed: 1, warn: true, amb: true, ambVol: 0.35 }, safeParse(LS.getItem(SET_KEY)) || {});
  function safeParse(s) { try { return JSON.parse(s); } catch (e) { return null; } }
  function saveSettings() { try { LS.setItem(SET_KEY, JSON.stringify(SET)); } catch (e) {} SFX.config({ muted: !SET.sfx, sfx: SET.vol, ambOn: false }); if (window.FX) FX.setSpeed(SET.speed); }
  saveSettings();
  const vib = p => { if (SET.vib && navigator.vibrate) try { navigator.vibrate(p); } catch (e) {} };

  // ---------- 상태 ----------
  let G = null;           // 게임 상태 (엔진)
  let mode = null;        // 진행 중인 조작
  let selDie = null;      // 선택된 주사위
  let busy = false;       // 애니메이션 중 입력 잠금
  let shownCards = new Set();
  let lastPlacedId = 0;

  function save() {
    if (!G) return;
    try { G.events = []; LS.setItem(SAVE_KEY, JSON.stringify({ v: 1, state: G, at: Date.now() })); } catch (e) { console.warn(e); }
  }
  function loadSave() {
    const s = safeParse(LS.getItem(SAVE_KEY));
    if (!s || !s.state || s.state.phase === 'over') return null;
    try { E.ensureIds(s.state); } catch (e) { return null; }
    // JSON은 Infinity를 저장하지 못하지만 발사 횟수는 데이터에서 계산하므로 문제 없음
    return s.state;
  }

  // ---------- 화면 전환 ----------
  let screenStack = ['menu'];
  function show(id, push = true) {
    $$('.screen').forEach(s => s.classList.remove('active'));
    $('#scr-' + id).classList.add('active');
    if (push && screenStack[screenStack.length - 1] !== id) screenStack.push(id);
    if (id === 'menu') { screenStack = ['menu']; $('#btn-continue').disabled = !loadSave(); }
    if (id === 'game') requestAnimationFrame(layout);
  }
  function back() {
    screenStack.pop(); const prev = screenStack[screenStack.length - 1] || 'menu';
    show(prev, false); if (prev === 'game') renderAll();
  }

  // ---------- 별 배경 ----------
  (function stars() {
    const c = $('#stars'), x = c.getContext('2d'); let lastW = 0, lastH = 0;
    function draw() {
      const W = Math.round(innerWidth * devicePixelRatio), H = Math.round(innerHeight * devicePixelRatio);
      if (Math.abs(W - lastW) < 2 && Math.abs(H - lastH) < 60 && lastW) return; // 주소창 숨김 등 미세 변화엔 다시 그리지 않음
      lastW = W; lastH = H; c.width = W; c.height = H;
      const g = x.createRadialGradient(W * .7, H * .15, 0, W * .7, H * .15, Math.max(W, H));
      g.addColorStop(0, '#13203a'); g.addColorStop(.45, '#080c16'); g.addColorStop(1, '#030409');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 260; i++) {
        const z = rnd() * 1.6 + .3; x.globalAlpha = .25 + rnd() * .65; x.fillStyle = rnd() < .15 ? '#9fd8ff' : '#e6eeff';
        x.beginPath(); x.arc(rnd() * W, rnd() * H, z * devicePixelRatio * .7, 0, 7); x.fill();
      }
      x.globalAlpha = 1;
    }
    draw(); addEventListener('resize', draw);
  })();

  // ---------- 공통 UI ----------
  let toastT;
  function toast(msg, info) { const t = $('#toast'); t.textContent = msg; t.className = 'toast on' + (info ? ' info' : ''); clearTimeout(toastT); toastT = setTimeout(() => t.className = 'toast' + (info ? ' info' : ''), 2200); }
  function err(msg) { toast(msg); SFX.error(); vib(30); }
  function modal(content, opts = {}) {
    const m = $('#modal'), b = $('#modal-box'); b.innerHTML = ''; b.append(...[].concat(content));
    m.className = 'modal on' + (opts.center ? ' center' : '');
    m.onclick = e => { if (e.target === m && !opts.locked) closeModal(); };
  }
  function closeModal() { $('#modal').className = 'modal'; }
  function confirmBox(title, text, okText, cb, danger) {
    modal([h('h3', null, title), h('p', { html: text }), h('div', { class: 'mbtns' },
      h('button', { class: 'mbtn ' + (danger ? 'danger' : 'primary'), onclick: () => { closeModal(); cb(); } }, okText),
      h('button', { class: 'mbtn', onclick: closeModal }, '취소'))], { center: true });
  }
  const cardImg = (src, cls) => h('div', { class: 'card ' + (cls || '') }, h('img', { src, alt: '', draggable: 'false' }));

  // ---------- 메뉴 ----------
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return; SFX.unlock(); SFX.menu();
    const a = b.dataset.act;
    if (a === 'new') startSetup();
    else if (a === 'continue') { const st = loadSave(); if (st) { G = st; enterGame(); } }
    else if (a === 'rules') { buildRules(); show('rules'); }
    else if (a === 'guide') { buildGuide(); show('guide'); }
    else if (a === 'tutorial') startTutorialGame();
    else if (a === 'codex') { buildCodex(); show('codex'); }
    else if (a === 'settings') { buildSettings(); show('settings'); }
    else if (a === 'back') back();
    else if (a === 'random') randomSetup();
  });
  document.addEventListener('pointerdown', () => SFX.unlock(), { once: true });

  // ---------- 준비 화면 ----------
  const STEPS = ['우주선', '조종사', '주무기', '보조무기', 'AI 코어', '난이도'];
  let SU = null, suStep = 0;
  function startSetup() {
    const prev = safeParse(LS.getItem('d6sf_lastsetup'));
    SU = prev || { ship: null, pilot: null, primary: null, secondaries: [], core: null, difficulty: 'rookie', relentless: false, s2w: false, removeSuit: null };
    suStep = 0; renderSetup(); show('setup');
  }
  function randomSetup() {
    const pick = a => a[Math.floor(Math.random() * a.length)];
    SU.ship = pick(D.SHIPS).id; SU.pilot = pick(D.PILOTS).id; SU.primary = pick(D.WEAPONS.filter(w => w.type === 'primary')).id;
    const secs = D.WEAPONS.filter(w => w.type === 'secondary').map(w => w.id).sort(() => Math.random() - .5); SU.secondaries = secs.slice(0, 2);
    SU.core = pick(D.CORES).id; suStep = 5; renderSetup(); toast('무작위 구성 완료!', true);
  }
  function stepDone(i) {
    return [!!SU.ship, !!SU.pilot, !!SU.primary, SU.secondaries.length === 2, !!SU.core, true][i];
  }
  function renderSetup() {
    $('#setup-steps').innerHTML = '';
    STEPS.forEach((s, i) => $('#setup-steps').append(h('b', { class: (i === suStep ? 'on' : '') + (stepDone(i) && i !== suStep ? ' done' : ''), onclick: () => { if (i <= suStep || STEPS.slice(0, i).every((_, k) => stepDone(k))) { suStep = i; renderSetup(); } } }, (i + 1) + '. ' + s)));
    const body = $('#setup-body'); body.innerHTML = ''; body.scrollTop = 0;
    const grid = (items, isSel, onPick, extra) => h('div', { class: 'pick-grid' }, items.map(it => {
      const n = extra ? extra(it) : null;
      return h('div', { class: 'pick' + (isSel(it) ? ' sel' : ''), onclick: e => { const was = isSel(it); const img = e.currentTarget.querySelector('img'); onPick(it); const now = isSel(it);
          if (now && !was) { SFX.equip(); flyToLoadout(img); } else if (!now && was) SFX.remove(); else SFX.select(); renderSetup(); } },
        cardImg(it.img), n ? h('span', { class: 'pk-num' }, n) : null,
        h('div', { class: 'pk-ko' }, it.ko), h('div', { class: 'pk-txt' }, it.sub || it.text || ''));
    }));
    if (suStep === 0) {
      body.append(h('h3', null, '우주선을 고르세요'), h('p', { class: 'hint' }, '우주선은 체력과 주사위 조작 능력을 정합니다.'),
        grid(D.SHIPS.map(s => Object.assign({}, s, { sub: `체력 ${s.hp} · ${s.text}` })), s => SU.ship === s.id, s => SU.ship = s.id));
    } else if (suStep === 1) {
      body.append(h('h3', null, '조종사를 고르세요'), h('p', { class: 'hint' }, '조종사는 적 배치를 조작하며, 슈트 보너스(게임당 1회)를 가집니다.'),
        grid(D.PILOTS.map(p => Object.assign({}, p, { sub: `${D.SUITS[p.suit].sym} ${p.text}` })), p => SU.pilot === p.id, p => SU.pilot = p.id));
    } else if (suStep === 2) {
      body.append(h('h3', null, '주무기 1개를 고르세요'), h('p', { class: 'hint' }, '주무기는 발사 횟수 제한이 없습니다(∞).'),
        grid(D.WEAPONS.filter(w => w.type === 'primary').map(w => Object.assign({}, w, { sub: `${w.formula} · ${w.targetText}` })), w => SU.primary === w.id, w => SU.primary = w.id));
    } else if (suStep === 3) {
      body.append(h('h3', null, '보조무기 2개를 고르세요'), h('p', { class: 'hint' }, '보조무기는 턴마다 발사 횟수가 정해져 있습니다. 다시 누르면 선택 해제.'),
        grid(D.WEAPONS.filter(w => w.type === 'secondary').map(w => Object.assign({}, w, { sub: `${w.formula} · ${w.targetText} · ${w.shots}회` })),
          w => SU.secondaries.includes(w.id),
          w => { const i = SU.secondaries.indexOf(w.id); if (i >= 0) SU.secondaries.splice(i, 1); else { if (SU.secondaries.length >= 2) SU.secondaries.shift(); SU.secondaries.push(w.id); } },
          w => { const i = SU.secondaries.indexOf(w.id); return i >= 0 ? i + 1 : null; }));
    } else if (suStep === 4) {
      body.append(h('h3', null, 'AI 코어를 고르세요'), h('p', { class: 'hint' }, 'AI 코어는 확률(P) 카운터(0~6)를 관리합니다.'),
        grid(D.CORES.map(c => Object.assign({}, c, { sub: `시작 P=${c.setup} · ` + c.abilities.map(a => a.text).join(' / ') })), c => SU.core === c.id, c => SU.core = c.id));
    } else {
      body.append(h('h3', null, '난이도'));
      for (const k of ['rookie', 'veteran', 'elite']) {
        const d = D.DIFFICULTIES[k];
        body.append(h('label', { class: 'opt' + (SU.difficulty === k ? ' sel' : ''), onclick: () => { SU.difficulty = k; renderSetup(); } },
          h('b', null, `${d.ko} (${d.en})`), h('p', null, d.desc)));
      }
      body.append(h('h3', null, '선택 규칙'));
      const tog = (key, title, desc) => {
        const inp = h('input', { type: 'checkbox' }); inp.checked = !!SU[key];
        inp.onchange = () => { SU[key] = inp.checked; renderSetup(); };
        return h('label', { class: 'opt' + (SU[key] ? ' sel' : '') }, inp, h('b', null, title), h('p', null, desc));
      };
      body.append(tog('relentless', '끝없는 진격 (Relentless Advance)', '적을 보충할 때마다 항상 새 적 4개를 추가합니다. 슬롯이 4개를 넘어 늘어날 수 있습니다.'));
      body.append(tog('s2w', '강점이 약점으로 (Strength to Weakness)', '조종사의 슈트 보너스가 없어지고, 조종사와 같은 슈트의 적이 살아남으면 추가로 1 피해를 줍니다.'));
      const sel = h('select', { style: 'float:right;background:#141a24;color:#fff;border:1px solid #445;border-radius:6px;padding:4px' },
        h('option', { value: '' }, '사용 안 함'), ...Object.keys(D.SUITS).map(s => h('option', { value: s }, D.SUITS[s].sym + ' ' + D.SUITS[s].ko + ' 제거')));
      sel.value = SU.removeSuit || ''; sel.onchange = () => { SU.removeSuit = sel.value || null; };
      body.append(h('label', { class: 'opt' }, sel, h('b', null, '짧은 게임'), h('p', null, '원본 규칙의 선택 사항: 한 슈트를 통째로 빼서 게임을 짧게 합니다.')));
      // 구성 요약
      const sm = h('div', { class: 'opt', style: 'border-color:#3a5' }, h('b', null, '출격 구성'));
      const ln = (a, b) => h('p', null, a + ': ', h('b', { style: 'font-size:14px' }, b));
      if (SU.ship) sm.append(ln('우주선', D.ship(SU.ship).ko + ` (체력 ${D.ship(SU.ship).hp})`));
      if (SU.pilot) sm.append(ln('조종사', D.pilot(SU.pilot).ko + ' ' + D.SUITS[D.pilot(SU.pilot).suit].sym));
      if (SU.primary) sm.append(ln('주무기', D.weapon(SU.primary).ko));
      if (SU.secondaries.length) sm.append(ln('보조무기', SU.secondaries.map(id => D.weapon(id).ko).join(', ')));
      if (SU.core) sm.append(ln('AI 코어', D.core(SU.core).ko));
      body.append(sm);
    }
    // 하단
    const lo = $('#loadout'); lo.innerHTML = '';
    [SU.ship && D.ship(SU.ship), SU.pilot && D.pilot(SU.pilot), SU.primary && D.weapon(SU.primary), ...SU.secondaries.map(D.weapon), SU.core && D.core(SU.core)].filter(Boolean)
      .forEach(c => lo.append(h('img', { src: c.img, alt: '' })));
    $('#setup-prev').disabled = suStep === 0;
    const nx = $('#setup-next'); nx.textContent = suStep === 5 ? '출격!' : '다음'; nx.disabled = !stepDone(suStep);
    if (suStep === 5) nx.disabled = !STEPS.every((_, i) => stepDone(i));
  }
  function flyToLoadout(img) {
    const lo = $('#loadout'); if (!img || !lo || !img.animate) return;
    const a = img.getBoundingClientRect(), b = lo.getBoundingClientRect();
    const g = img.cloneNode(); g.style.cssText = `position:fixed;left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px;z-index:66;border-radius:8px;pointer-events:none;box-shadow:0 10px 30px rgba(0,0,0,.7)`;
    document.body.append(g);
    g.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${(b.left + b.width / 2 - a.left - a.width / 2) * .5}px,${(b.top - a.top) * .5 - 40}px) scale(.6) rotate(-6deg)`, offset: .5 },
      { transform: `translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px) scale(.12)`, opacity: .2 }], { duration: 480, easing: 'cubic-bezier(.4,0,.2,1)' }).onfinish = () => g.remove();
  }
  $('#setup-prev').onclick = () => { if (suStep > 0) { suStep--; renderSetup(); } };
  $('#setup-next').onclick = () => {
    SFX.click();
    if (suStep < 5) { if (stepDone(suStep)) { suStep++; renderSetup(); } return; }
    try { LS.setItem('d6sf_lastsetup', JSON.stringify(SU)); } catch (e) {}
    G = E.newGame(JSON.parse(JSON.stringify(SU)));
    SFX.start(); shownCards = new Set(); enterGame(true);
  };

  // ---------- 게임 진입 ----------
  function enterGame(fresh) {
    mode = null; selDie = null; busy = false; rolling = false; diceEls.clear(); $('#tray').innerHTML = ''; document.body.classList.remove('defeated'); stackCache.clear(); pcCache.key = ''; $('#slots').innerHTML = '';
    if (!fresh) G.row.forEach(s => s && s.cards.forEach(c => shownCards.add(c.id)));
    else shownCards = new Set();
    show('game'); layout(); renderAll();
    if (fresh) { G.row.forEach((s, i) => s && setTimeout(() => SFX.flip(), i * 140 * SET.speed)); announceRow();
      if (!LS.getItem('d6sf_tut_seen')) { LS.setItem('d6sf_tut_seen', '1'); setTimeout(() => Tutorial.start(), 1300 * SET.speed); } }
    save();
  }
  function announceRow() {
    const ev = G.events || []; G.events = [];
    if (ev.some(e => e.t === 'boss')) setTimeout(bossAlert, 700 * SET.speed);
    else if (ev.some(e => e.t === 'draw' && e.kind === 'elite')) setTimeout(() => { banner('엘리트 출현', true); SFX.elite(); }, 600 * SET.speed);
  }
  function bossAlert() {
    const st = G && G.row.find(s => s && E.stackKind(s) === 'boss');
    const a = h('div', { class: 'alert' }, h('div', { class: 'stripe t' }), h('div', { class: 'stripe b' }),
      h('div', { class: 'boss-card', html: '<svg><use href="#i-alien"/></svg>' }), h('h2', null, '경 고'),
      h('p', null, '보스 출현' + (st ? ` — 체력 ${E.stackValue(st)}, 생존 시 3 피해` : '')));
    document.body.append(a); SFX.boss(); vib([80, 50, 80, 50, 120]); FX.shake($('#table'), true);
    setTimeout(() => a.remove(), 2400);
    const el = st && document.querySelector(`.slot[data-i="${G.row.indexOf(st)}"]`); if (el) setTimeout(() => FX.hitEl(el), 1500);
  }

  // ---------- 레이아웃 계산 ----------
  function layout() {
    if (!G) return;
    const vv = window.visualViewport; const VW = vv ? vv.width : innerWidth, vh = vv ? vv.height : innerHeight;
    const land = VW > vh && vh <= 560;
    const n = G.row.length, rows = Math.ceil(n / 4);
    const maxDepth = Math.max(1, ...G.row.map(s => s ? s.cards.length : 1));
    const r = document.documentElement.style;
    if (land) {
      // 가로 화면: 왼쪽 = 적·주사위, 오른쪽 = 내 카드
      const leftW = (VW - 20) * 1.15 / 2.15, rightW = (VW - 20) - leftW;
      const die = Math.max(34, Math.min(52, (leftW - 90) / 7, vh * .11));
      const fixed = 46 + 44 + (die + 28) + 46 + 6 * 4 + 22;
      let ecw = Math.min(110, (leftW - 70) / 4.84);
      for (let k = 0; k < 30; k++) { const peek = ecw * .2; if (rows * (ecw * 1.4 + peek * (maxDepth - 1) + 34) + fixed <= vh - 6 || ecw < 40) break; ecw *= .93; }
      const pcw = Math.max(54, Math.min((rightW - 48) / 3, (vh - 36) / 2.9, 170));
      r.setProperty('--ecw', ecw.toFixed(1) + 'px'); r.setProperty('--pcw', pcw.toFixed(1) + 'px'); r.setProperty('--die', die.toFixed(1) + 'px');
      return;
    }
    const vw = Math.min(VW, 760);
    const die = Math.max(34, Math.min(50, (vw - 90) / 7));
    const fixed = 46 + 46 + (die + 28) + 52 + 6 * 5 + 12 + 22;
    let ecw = Math.min(118, (vw - 70) / 4.84, vh * 0.15);
    let pcw = 0;
    for (let k = 0; k < 30; k++) {
      const peek = ecw * .2;
      const enemyH = rows * (ecw * 1.4 + peek * (maxDepth - 1) + 36);
      const avail = vh - fixed - enemyH - 14;
      pcw = Math.min((vw - 40) / 3, avail / 2.86, 150);
      if (pcw >= 72 || ecw < 46) break;
      ecw *= .93;
    }
    pcw = Math.max(54, pcw);
    r.setProperty('--ecw', ecw.toFixed(1) + 'px'); r.setProperty('--pcw', pcw.toFixed(1) + 'px'); r.setProperty('--die', die.toFixed(1) + 'px');
  }
  addEventListener('resize', () => { layout(); });
  if (window.visualViewport) visualViewport.addEventListener('resize', layout);

  // ---------- 렌더링 ----------
  function renderAll() { if (!G) return; E.ensureIds(G); layout(); renderHUD(); renderSlots(); renderPCards(); renderTray(); renderMsg(); fitPlayer(); }
  // 적 줄이 길어져 플레이어 카드가 넘치면 카드 크기를 줄여 화면 안에 맞춤
  function fitPlayer() {
    const zone = document.querySelector('.player-zone'); if (!zone || !zone.offsetParent) return;
    const r = document.documentElement.style;
    const cur = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pcw')) || 100;
    const avail = zone.clientHeight - 14;
    const need = cur * 1.4 * 2 + 8;
    if (need > avail) r.setProperty('--pcw', Math.max(48, (avail - 8) / 2.8).toFixed(1) + 'px');
  }

  function renderHUD(hpShown) {
    const hpv = hpShown == null ? G.hp : hpShown;
    $('#hud-turn').textContent = G.turn;
    $('#hud-hp').textContent = `${Math.max(0, hpv)}/${G.maxHp}`;
    $('#hud-hpbar').style.width = Math.max(0, hpv / G.maxHp * 100) + '%';
    const hb = document.querySelector('.pc[data-role=ship] .hpbadge'); if (hb) { hb.innerHTML = '<svg class="hp-ico"><use href="#i-hull"/></svg> ' + Math.max(0, hpv) + '/' + G.maxHp; hb.parentNode._html = null; }
    $('#hud-kills').textContent = G.stats.cards;
    $('#deck-n').textContent = G.deck.length;
    $('#pile-deck .pile-card').className = 'pile-card ' + (G.deck.length ? 'back' : 'empty');
    $('#disc-n').textContent = G.discard.length;
    const dt = $('#discard-top'); dt.innerHTML = ''; dt.className = 'pile-card' + (G.discard.length ? '' : ' empty');
    if (G.discard.length) dt.append(cardFace(G.discard[G.discard.length - 1], true));
    const threat = G.row.reduce((a, s) => a + (s ? E.stackAttack(s, G) : 0), 0);
    $('#enemy-info').textContent = threat ? `생존 시 받을 피해 ${threat}` : '';
  }

  // 적 카드 = 적 기체 카드. 카드 데이터(c.r 숫자/그림/조커, c.s 문양)는 그대로 쓰고 모습만 적 전투기로 그림.
  // 문양은 규칙(조종사 슈트 보너스 등)에 필요하므로 '편대 문장'으로 표시, 숫자는 등급 칩(값)으로 표시.
  const ENEMY_ART = { S: 'img/enemy/e_S.jpg', H: 'img/enemy/e_H.jpg', D: 'img/enemy/e_D.jpg', C: 'img/enemy/e_C.jpg', boss: 'img/enemy/e_boss.jpg' };
  function cardFace(c, mini) {
    const joker = c.r === 'JK', face = E.isFace(c);
    const f = h('div', { class: 'face eship' + (joker ? ' boss' : face ? ' cmd' : '') + (c.s && D.SUITS[c.s].red ? ' red' : '') });
    if (mini) f.style.setProperty('--ecw', (ecwNow() * .5).toFixed(1) + 'px');
    const rank = joker ? '보스' : c.r === 'A' ? 'A' : String(c.r);
    const val = E.cardValue(c);
    const sub = (joker || face || c.r === 'A') ? `<small>${val}</small>` : '';
    const cls = joker ? '적 모함' : c.r === 'K' ? '적 기함' : c.r === 'Q' ? '지휘기' : c.r === 'J' ? '편대장기' : '전투기';
    f.innerHTML =
      `<div class="es-art"><img src="${joker ? ENEMY_ART.boss : ENEMY_ART[c.s] || ENEMY_ART.S}" alt="" draggable="false"></div>` +
      `<div class="es-top"><span class="es-rank">${rank}${sub}</span>${joker ? '<span class="es-emb boss"><svg><use href="#i-alien"/></svg></span>' : `<span class="es-emb">${D.SUITS[c.s].sym}</span>`}</div>` +
      (face ? '<div class="es-chev"></div>' : '') +
      `<div class="es-name">${cls}</div>`;
    return f;
  }


  function stackEl(st, slotIdx) {
    const ecw = ecwNow();
    const n = st.cards.length, peek = ecw * .2;
    const wrap = h('div', { class: 'stack', style: `aspect-ratio:auto;height:${(ecw * 1.4 + peek * (n - 1)).toFixed(1)}px` });
    st.cards.forEach((c, k) => {
      const isNew = !shownCards.has(c.id);
      const pc = h('div', { class: 'pcard' + (isNew ? ' flipin' : ''), style: `top:${((n - 1 - k) * peek).toFixed(1)}px;z-index:${10 - k}` },
        cardFace(c), h('div', { class: 'backf' }));
      if (isNew) { pc.style.animationDelay = (slotIdx * 0.13 * SET.speed + k * 0.08) + 's'; shownCards.add(c.id);
        pc.addEventListener('animationend', () => { pc.classList.remove('flipin'); pc.style.animationDelay = ''; }, { once: true }); }
      wrap.append(pc);
    });
    const kind = E.stackKind(st);
    if (kind === 'elite') wrap.append(h('span', { class: 'badge elite' }, '엘리트'));
    if (kind === 'boss') wrap.append(h('span', { class: 'badge boss' }, '보스'));
    wrap.append(h('span', { class: 'hpv' }, E.stackValue(st)));
    wrap.append(h('span', { class: 'atk', html: '<svg><use href="#i-atk"/></svg>' + E.stackAttack(st, G) }));
    return wrap;
  }

  function chipsFor(p, isNew) {
    const multi = (p.targets || p.slots).length > 1 ? ' multi' : '';
    const v = p.value, cls = 'chip' + multi + (isNew ? ' drop' : '');
    if (v <= 0) return [h('span', { class: cls + (v === 0 ? ' zero' : ' negv'), title: D.weapon(p.weapon).ko }, String(v))];
    if (v <= 6) return [h('span', { class: cls + ' mini-die', title: D.weapon(p.weapon).ko }, String(v))];
    // 6 초과: 여분 주사위를 써서 표현 (예: 8 = 6 + 2)
    const parts = []; let r = v; while (r > 0) { parts.push(Math.min(6, r)); r -= 6; }
    return parts.map(x => h('span', { class: cls + ' mini-die', title: `${D.weapon(p.weapon).ko} (${v})` }, String(x)));
  }

  // 적 줄: 슬롯·적 카드 요소를 재사용하고, 바뀐 부분만 갱신 (매번 새로 만들면 모바일에서 깜빡임)
  const stackCache = new Map(); // 적 ID → { el, sig }
  function ecwNow() { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ecw')) || 80; }
  function getStackEl(st, i) {
    const sig = st.cards.map(c => c.id).join(',') + '|' + ecwNow().toFixed(1) + '|' + E.stackAttack(st, G);
    const c = stackCache.get(st.id); if (c && c.sig === sig) return c.el;
    const el = stackEl(st, i); stackCache.set(st.id, { el, sig }); return el;
  }
  function renderSlots() {
    const box = $('#slots');
    if (box.children.length !== G.row.length) {
      box.innerHTML = '';
      G.row.forEach((_, i) => {
        const slot = h('div', { class: 'slot', 'data-i': i }, h('span', { class: 'sno' }, i + 1), h('div', { class: 'sholder' }), h('div', { class: 'dmg' }));
        slot._empty = h('div', { class: 'stack', style: 'height:calc(var(--ecw)*1.4)' });
        slot.addEventListener('click', () => onSlot(i)); box.append(slot);
      });
    }
    const fresh = [];
    G.row.forEach((st, i) => {
      const slot = box.children[i], holder = slot.children[1], tray = slot.children[2];
      const want = st ? getStackEl(st, i) : slot._empty;
      if (holder.firstChild !== want) { holder.replaceChildren(want); if (st) fresh.push(want); }
      // 피해 표시: 이 슬롯에 '지금' 있는 적에게 붙은 피해만 (적 데이터 기준)
      const pls = E.slotPlacements(G, i);
      const tsig = (st ? st.id + ':' + E.stackValue(st) : 'e') + '|' + pls.map(p => p.id + ':' + p.value).join(',');
      if (tray._sig !== tsig) {
        tray._sig = tsig; tray.innerHTML = '';
        if (pls.length) {
          const pos = h('div', { style: 'display:flex;flex-wrap:wrap;gap:2px;justify-content:center;width:100%' });
          const neg = h('div', { class: 'neg' });
          pls.forEach(p => { const isNew = p.id > lastPlacedId; (p.value > 0 ? pos : neg).append(...chipsFor(p, isNew)); });
          const sum = E.slotDamage(G, i), v = st ? E.stackValue(st) : 0;
          tray.append(pos); if (neg.childNodes.length) tray.append(neg);
          tray.append(h('div', { class: 'sum' + (st && sum === v ? ' exact' : st && sum > v ? ' over' : ''), html: st ? `${sum} / ${v}${sum === v ? ' <svg class="check-ic"><use href="#i-check"/></svg>' : ''}` : `${sum} (빈 슬롯)` }));
        }
      }
      let cls = 'slot';
      if (mode) { const t = slotTargetState(i); cls += t === 'on' ? ' targeted' : t === 'can' ? ' targetable' : t === 'no' ? ' disabled' : ''; }
      if (slot.className.replace(/ ?shake| ?fx-hit(-blue)?/g, '') !== cls) slot.className = cls;
    });
    // 사라진 적 정리
    const alive = new Set(G.row.filter(Boolean).map(s => s.id)); for (const id of stackCache.keys()) if (!alive.has(id)) stackCache.delete(id);
    lastPlacedId = G.placed.reduce((a, p) => Math.max(a, p.id), lastPlacedId);
    const deck = $('#pile-deck .pile-card');
    if (deck) { const dr = deck.getBoundingClientRect();
      fresh.forEach(w => w.querySelectorAll('.pcard.flipin').forEach(pc => { const r = pc.getBoundingClientRect();
        pc.style.setProperty('--dx', (dr.left + dr.width / 2 - r.left - r.width / 2).toFixed(0) + 'px');
        pc.style.setProperty('--dy', (dr.top + dr.height / 2 - r.top - r.height / 2).toFixed(0) + 'px'); })); }
  }

  function weaponIds() { return [G.setup.primary, ...G.setup.secondaries]; }
  // 내 카드 6장: 카드 그림(img)은 한 번만 만들고, 위의 표시(배지·도장)만 갱신 → 이미지 재로딩 깜빡임 없음
  const pcCache = { key: '', els: [] };
  function renderPCards() {
    const box = $('#pcards');
    const ship = D.ship(G.setup.ship), pilot = D.pilot(G.setup.pilot), core = D.core(G.setup.core);
    const list = [['ship', ship], ['pilot', pilot], ['core', core], ...weaponIds().map(w => ['weapon', D.weapon(w)])];
    const key = list.map(x => x[1].id).join(',');
    if (pcCache.key !== key || box.children.length !== list.length) {
      box.innerHTML = ''; pcCache.key = key;
      pcCache.els = list.map(([role, data]) => {
        const el = h('div', { class: 'pc', 'data-role': role, 'data-id': data.id }, cardImg(data.img), h('div', { class: 'ov' }));
        el.addEventListener('click', () => onPCard(role, data.id)); box.append(el); return el;
      });
    }
    const sel = mode && ({ spindler: 'ship', robodent: 'ship', triclaw: 'ship', tincan: 'pilot', porkupine: 'pilot', jitters: 'pilot', charge: 'core', reroll: 'core' })[mode.k];
    pcCache.els.forEach((el, n) => {
      const [role, data] = list[n]; let cls = 'pc', ov = '';
      if (role === 'ship') {
        ov += `<span class="hpbadge"><svg class="hp-ico"><use href="#i-hull"/></svg> ${G.hp}/${G.maxHp}</span>`;
        if (data.freq === 'turn') { const u = G.used.ship >= 1; if (u) cls += ' used'; ov += `<span class="tag${u ? '' : ' ok'}">${u ? '사용함' : '턴 1회'}</span>`; }
        else ov += '<span class="tag ok">자동</span>';
      } else if (role === 'pilot') {
        const su = D.SUITS[data.suit], off = G.setup.s2w || G.used.suitBonus, u = G.used.pilot >= 1;
        ov += `<span class="suit${su.red ? ' red' : ''}${off ? ' off' : ''}" title="슈트 보너스">${su.sym}</span><span class="tag${u ? '' : ' ok'}">${u ? '사용함' : '턴 1회'}</span>`;
        if (u) cls += ' used';
      } else if (role === 'core') {
        if (!G.coreActive) cls += ' gone';
        else ov += `<span class="pdie${G.P === 0 ? ' zero' : ''}">${G.P}</span><span class="tag ok">${G.P === 0 ? 'P 0 (보관)' : 'P ' + G.P}</span>`;
      } else {
        const left = E.shotsLeft(G, data.id);
        ov += `<span class="shots">${left === Infinity ? '∞' : `${left}/${data.shots}`}</span><span class="tag">${data.type === 'primary' ? '주무기' : '보조'}</span>`;
        if (left <= 0) cls += ' used';
        if (mode && mode.k === 'fire' && mode.w === data.id) cls += ' active-sel';
      }
      if (sel === role) cls += ' active-sel';
      const ovEl = el.children[1]; if (ovEl._html !== ov) { ovEl._html = ov; ovEl.innerHTML = ov; }
      const keep = el.className.match(/ ?(fx-hit(-blue)?|droptarget)/g) || [];
      const full = cls + keep.join('');
      if (el.className !== full) el.className = full;
    });
  }

  // ---------- 주사위 (3D) ----------
  const diceEls = new Map();
  const BASE = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] };
  function makeDie(d) {
    const cube = h('div', { class: 'cube' });
    const faces = [[1, 'translateZ(calc(var(--die)/2))'], [6, 'rotateY(180deg) translateZ(calc(var(--die)/2))'], [3, 'rotateY(90deg) translateZ(calc(var(--die)/2))'],
      [4, 'rotateY(-90deg) translateZ(calc(var(--die)/2))'], [2, 'rotateX(90deg) translateZ(calc(var(--die)/2))'], [5, 'rotateX(-90deg) translateZ(calc(var(--die)/2))']];
    for (const [v, tr] of faces) { const f = h('div', { class: 'face6 v' + v, style: 'transform:' + tr }); for (let i = 0; i < 9; i++) f.append(h('i')); cube.append(f); }
    const wrap = h('div', { class: 'die-wrap', 'data-id': d.id }, h('div', { class: 'shadow' }), cube);
    wrap._rx = 0; wrap._ry = 0; wrap._v = null;
    attachDieInput(wrap, d.id);
    return wrap;
  }
  function orient(wrap, v, spins, dur) {
    const [bx, by] = BASE[Math.max(1, Math.min(6, v))];
    const cube = wrap.querySelector('.cube');
    const kx = Math.ceil((wrap._rx - bx) / 360) + (spins ? spins[0] : 0), ky = Math.ceil((wrap._ry - by) / 360) + (spins ? spins[1] : 0);
    wrap._rx = bx + 360 * kx; wrap._ry = by + 360 * ky; wrap._v = v;
    cube.style.transitionDuration = (dur || .6) * SET.speed + 's';
    cube.style.transform = `rotateX(${wrap._rx}deg) rotateY(${wrap._ry}deg)`;
  }
  function renderTray(anim) {
    const tray = $('#tray');
    if (G.phase !== 'action' || !G.dice.length) {
      tray.innerHTML = ''; diceEls.clear();
      tray.append(h('div', { class: 'empty', html: G.phase === 'roll' ? '<svg class="ic"><use href="#i-dice"/></svg> 주사위 5개를 굴릴 차례입니다' : '' }));
      return;
    }
    const em = tray.querySelector('.empty'); if (em) em.remove();
    const ids = new Set(G.dice.map(d => d.id));
    for (const [id, el] of diceEls) if (!ids.has(id)) { el.remove(); diceEls.delete(id); }
    const toss = [];
    G.dice.forEach(d => {
      let el = diceEls.get(d.id), isNew = false;
      if (!el) { el = makeDie(d); diceEls.set(d.id, el); tray.append(el); isNew = true; }
      el.classList.toggle('used', d.used); el.classList.toggle('temp', !!d.temp);
      el.classList.toggle('sel', isDieSelected(d.id));
      if (isNew) {
        if (anim === 'roll' || anim === 'add') toss.push([el, d.v, anim === 'add']);
        else orient(el, d.v, null, 0.01);
      } else if (el._v !== d.v) {
        if (anim === 'reroll') toss.push([el, d.v, true]); else { orient(el, d.v, [1, 0], .5); SFX.diceChange(); }
      }
    });
    toss.forEach(([el, v, sm]) => tossDie(el, v, sm));
  }
  // 실제 주사위처럼: 손에서 던져져 테이블에 떨어지고 → 여러 번 튀며 구르고 → 미끄러지듯 멈춤.
  // 굴러가는 동안 면이 계속 바뀌고, 최종 면은 마지막 순간에만 보임. 트레이 밖으로 나가지 않음.
  function tossDie(el, v, small) {
    const cube = el.querySelector('.cube'); const tray = $('#tray');
    const T = (small ? 1100 : 2000) * SET.speed * (0.92 + Math.random() * 0.14);
    el.classList.add('rolling');
    cube.style.transitionDuration = '0s';
    // 굴러가는 동안 지나갈 무작위 방향들
    const frames = []; const steps = small ? 7 : 12; let rx = el._rx, ry = el._ry, rz = 0;
    for (let k = 0; k < steps; k++) {
      rx += 90 * (1 + Math.floor(Math.random() * 3)) * (Math.random() < .5 ? -1 : 1);
      ry += 90 * (1 + Math.floor(Math.random() * 3)) * (Math.random() < .5 ? -1 : 1);
      rz += (Math.random() - .5) * 60;
      frames.push({ transform: `rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg)`, offset: Math.pow(k / steps, 0.75) * 0.86 });
    }
    const [bx, by] = BASE[v];
    const fx = bx + 360 * Math.round(rx / 360 + 1), fy = by + 360 * Math.round(ry / 360 + 1);
    frames.push({ transform: `rotateX(${fx}deg) rotateY(${fy}deg) rotateZ(0deg)`, offset: 1 });
    el._rx = fx; el._ry = fy; el._v = v;
    if (cube.animate) cube.animate(frames, { duration: T, easing: 'cubic-bezier(.2,.55,.35,1)' });
    cube.style.transform = `rotateX(${fx}deg) rotateY(${fy}deg)`;
    // 이동: 트레이 왼쪽 위에서 던져져 제자리로 (트레이 범위 안)
    const tr = tray.getBoundingClientRect(), er = el.getBoundingClientRect();
    const maxL = er.left - tr.left - 4, maxR = tr.right - er.right - 4, hgt = Math.max(6, (tr.height - er.height) / 2 - 2);
    const sx = small ? (Math.random() - .5) * 30 : -Math.max(0, maxL) * (0.55 + Math.random() * 0.45);
    const k1 = Math.min(maxR, 18 + Math.random() * 26), k2 = -(6 + Math.random() * 10);
    if (el.animate) {
      el.animate(small ? [
        { transform: 'translateY(-14px) scale(1.15)' }, { transform: 'translateY(0) scale(1)', offset: .45 }, { transform: 'translateY(-5px)', offset: .62 },
        { transform: 'translate(2px,0)', offset: .8 }, { transform: 'none' }
      ] : [
        { transform: `translate(${sx}px,${-hgt}px) scale(1.35) rotate(${(Math.random() - .5) * 160}deg)`, opacity: 0 },
        { transform: `translate(${sx * .55}px,${hgt * .5}px) scale(1.12) rotate(${(Math.random() - .5) * 80}deg)`, opacity: 1, offset: .16 },
        { transform: `translate(${sx * .25}px,${-hgt * .7}px) scale(1.06) rotate(${(Math.random() - .5) * 50}deg)`, offset: .32 },
        { transform: `translate(${k1 * .6}px,${hgt * .4}px) scale(1) rotate(${(Math.random() - .5) * 30}deg)`, offset: .5 },
        { transform: `translate(${k1}px,${-hgt * .3}px) rotate(${(Math.random() - .5) * 18}deg)`, offset: .64 },
        { transform: `translate(${k2}px,${hgt * .15}px) rotate(-4deg)`, offset: .78 },
        { transform: 'translate(2px,0) rotate(1deg)', offset: .9 }, { transform: 'none' }
      ], { duration: T, easing: 'cubic-bezier(.3,.6,.4,1)' });
    }
    // 착지 소리: 튈 때마다
    if (small) setTimeout(() => SFX.diceLand(), T * .45);
    else [.16, .5, .78, .97].forEach(o => setTimeout(() => SFX.diceLand(), T * o));
    setTimeout(() => { if (!rolling) el.classList.remove('rolling'); }, T);
  }
  function isDieSelected(id) {
    if (!mode) return selDie === id;
    if (mode.k === 'fire' || mode.k === 'spindler' || mode.k === 'charge') return mode.die === id;
    if (mode.k === 'robodent' || mode.k === 'reroll') return mode.dice.includes(id);
    if (mode.k === 'triclaw') return mode.die === id || mode.ref === id;
    if (mode.k === 'nudge') return mode.src === id || mode.tgt === id;
    return false;
  }

  // ---------- 주사위 입력 (탭 + 드래그) ----------
  function attachDieInput(wrap, id) {
    let sx, sy, dragging = false, ghost = null, pid = null, overEl = null;
    wrap.addEventListener('pointerdown', e => {
      if (busy || !G || G.phase !== 'action') return;
      const d = E.dieById(G, id); if (!d || d.used) return;
      sx = e.clientX; sy = e.clientY; pid = e.pointerId; dragging = false;
      try { wrap.setPointerCapture(pid); } catch (x) {}
    });
    wrap.addEventListener('pointermove', e => {
      if (pid !== e.pointerId) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!dragging && Math.hypot(dx, dy) > 10) {
        if (mode && !['fire', 'nudge', 'charge'].includes(mode.k)) return;
        dragging = true; ghost = wrap.cloneNode(true); ghost.classList.add('dragging');
        const r = wrap.getBoundingClientRect(); ghost.style.position = 'fixed'; ghost.style.left = r.left + 'px'; ghost.style.top = r.top + 'px'; ghost.style.margin = 0;
        ghost.style.transform = 'scale(1.25)'; document.body.append(ghost); wrap.style.opacity = .3; SFX.click();
      }
      if (dragging) {
        const r = wrap.getBoundingClientRect();
        ghost.style.left = (r.left + dx) + 'px'; ghost.style.top = (r.top + dy - 20) + 'px';
        const t = dropTargetAt(e.clientX, e.clientY - 20, id);
        if (overEl !== t) { if (overEl) overEl.classList.remove('droptarget'); overEl = t; if (t) t.classList.add('droptarget'); }
      }
    });
    const end = e => {
      if (pid !== e.pointerId) return; pid = null;
      if (dragging) {
        dragging = false; ghost && ghost.remove(); ghost = null; wrap.style.opacity = '';
        if (overEl) overEl.classList.remove('droptarget');
        const t = overEl; overEl = null; if (t && e.type === 'pointerup') onDrop(id, t);
      } else if (e.type === 'pointerup') onDie(id);
    };
    wrap.addEventListener('pointerup', end); wrap.addEventListener('pointercancel', end);
  }
  function dropTargetAt(x, y, dragId) {
    const els = document.elementsFromPoint(x, y);
    for (const el of els) {
      const pc = el.closest && el.closest('.pc'); if (pc && (pc.dataset.role === 'weapon' || pc.dataset.role === 'core')) return pc;
      const dw = el.closest && el.closest('.die-wrap:not(.dragging)'); if (dw && +dw.dataset.id !== dragId) return dw;
      const sl = el.closest && el.closest('.slot'); if (sl && mode && mode.k === 'fire') return sl;
    }
    return null;
  }
  function onDrop(dieId, t) {
    if (t.classList.contains('pc')) {
      if (t.dataset.role === 'weapon') { startFire(t.dataset.id, dieId); }
      else if (t.dataset.role === 'core') { const r = E.coreCharge(G, dieId); if (!r.ok) return err(r.err); SFX.charge(); after(); toast(`AI 코어 충전 → P ${G.P}`, true); }
      return;
    }
    if (t.classList.contains('die-wrap')) {
      const tgt = +t.dataset.id; const td = E.dieById(G, tgt); if (!td || td.used) return err('사용하지 않은 주사위에만 조정할 수 있습니다.');
      const sd = E.dieById(G, dieId);
      modal([h('h3', null, '주사위 조정 (기본 규칙)'), h('p', { html: `주사위 <b>${sd.v}</b>를 버리고, 주사위 <b>${td.v}</b>를 +1 또는 −1 합니다.` }),
        h('div', { class: 'mbtns' },
          h('button', { class: 'mbtn primary', disabled: td.v >= 6 ? 'disabled' : null, onclick: () => { closeModal(); doNudge(dieId, tgt, 1); } }, `+1 → ${td.v + 1}`),
          h('button', { class: 'mbtn primary', disabled: td.v <= 1 ? 'disabled' : null, onclick: () => { closeModal(); doNudge(dieId, tgt, -1); } }, `−1 → ${td.v - 1}`),
          h('button', { class: 'mbtn', onclick: closeModal }, '취소'))], { center: true });
      return;
    }
    if (t.classList.contains('slot') && mode && mode.k === 'fire') { mode.die = dieId; onSlot(+t.dataset.i); }
  }
  function doNudge(src, tgt, delta) { const r = E.nudge(G, src, tgt, delta); if (!r.ok) return err(r.err); mode = null; selDie = null; after(); }

  // ---------- 조작 모드 ----------
  function slotTargetState(i) {
    const n = G.row.length;
    if (mode.k === 'fire') {
      const w = D.weapon(mode.w); if (mode.slots.includes(i)) return 'on';
      if (w.target === 'leftmost') return i === E.leftmostSlot(G) ? 'can' : 'no';
      const max = { any1: 1, any1or2: 2, any2: 2, adj2: 2, nonadj2: 2, upto4: 4 }[w.target];
      if (mode.slots.length >= max && max > 1) return 'no';
      if (w.target === 'adj2' && mode.slots.length === 1) return Math.abs(mode.slots[0] - i) === 1 ? 'can' : 'no';
      if (w.target === 'nonadj2' && mode.slots.length === 1) return Math.abs(mode.slots[0] - i) >= 2 ? 'can' : 'no';
      return 'can';
    }
    if (mode.k === 'tincan') return mode.slots.includes(i) ? 'on' : (mode.slots.length < 2 ? 'can' : 'no');
    if (mode.k === 'porkupine') {
      if (mode.from === undefined) return G.row[i] && G.row[i].cards.some(E.isFace) ? 'can' : 'no';
      return i === mode.from ? 'on' : 'can';
    }
    if (mode.k === 'jitters') return mode.from === i ? 'on' : (G.row[i] ? 'can' : 'no');
    return null;
  }

  function onDie(id) {
    if (busy) return; SFX.click();
    const d = E.dieById(G, id); if (!d) return;
    if (d.used) return err('이미 사용한 주사위입니다.');
    if (!mode) { selDie = selDie === id ? null : id; renderTray(); renderMsg(); return; }
    switch (mode.k) {
      case 'fire': if (D.weapon(mode.w).input === 'free') return err('이 무기는 주사위가 필요 없습니다.'); mode.die = id; break;
      case 'spindler': case 'charge': mode.die = id; break;
      case 'robodent': case 'reroll': { const i = mode.dice.indexOf(id); if (i >= 0) mode.dice.splice(i, 1); else mode.dice.push(id); break; }
      case 'triclaw': if (mode.die === undefined || mode.die === id) mode.die = mode.die === id ? undefined : id; else mode.ref = id; break;
      case 'nudge':
        if (mode.src === undefined) mode.src = id; else if (mode.src === id) { mode.src = undefined; mode.tgt = undefined; }
        else mode.tgt = id; break;
      default: return;
    }
    renderTray(); renderMsg(); renderSlots();
  }

  function onSlot(i) {
    if (busy) return;
    if (!mode) { showEnemyInfo(i); return; }
    SFX.click();
    if (mode.k === 'fire') {
      const w = D.weapon(mode.w);
      if (w.target === 'leftmost') { if (i !== E.leftmostSlot(G)) return err('가장 왼쪽 적만 대상으로 삼을 수 있습니다.'); mode.slots = [i]; }
      else {
        const k = mode.slots.indexOf(i);
        if (k >= 0) mode.slots.splice(k, 1);
        else {
          const max = { any1: 1, any1or2: 2, any2: 2, adj2: 2, nonadj2: 2, upto4: 4 }[w.target];
          if (max === 1) mode.slots = [i];
          else if (mode.slots.length >= max) return err(`최대 ${max}개까지 고를 수 있습니다.`);
          else if (slotTargetState(i) === 'no') return err(w.target === 'adj2' ? '서로 인접한 슬롯이어야 합니다.' : '서로 인접하지 않은 슬롯이어야 합니다.');
          else mode.slots.push(i);
        }
      }
    } else if (mode.k === 'tincan') {
      const k = mode.slots.indexOf(i); if (k >= 0) mode.slots.splice(k, 1); else if (mode.slots.length < 2) mode.slots.push(i);
    } else if (mode.k === 'porkupine') {
      if (mode.from === undefined) {
        const st = G.row[i]; if (!st) return err('적이 없는 슬롯입니다.');
        const faces = st.cards.filter(E.isFace); if (!faces.length) return err('그림 카드(J·Q·K)가 있는 슬롯을 고르세요.');
        if (faces.length === 1) { mode.from = i; mode.card = faces[0].id; }
        else return chooseCard(st, faces, c => { mode.from = i; mode.card = c.id; renderSlots(); renderMsg(); });
      } else if (i === mode.from) { mode.from = undefined; mode.card = undefined; }
      else { mode.to = i; }
    } else if (mode.k === 'jitters') {
      const st = G.row[i]; if (!st) return err('적이 있는 슬롯을 고르세요.');
      if (st.cards.length === 1) { mode.from = i; mode.card = st.cards[0].id; }
      else return chooseCard(st, st.cards, c => { mode.from = i; mode.card = c.id; renderSlots(); renderMsg(); });
    }
    renderSlots(); renderMsg();
  }

  function chooseCard(st, cards, cb) {
    modal([h('h3', null, '카드를 고르세요'), h('div', { class: 'choose-cards' }, cards.map(c => {
      const el = h('div', { style: '--ecw:90px;position:relative;aspect-ratio:5/7', onclick: () => { closeModal(); cb(c); } }, cardFace(c));
      el.firstChild.style.position = 'absolute'; el.firstChild.style.inset = 0; el.firstChild.style.borderRadius = '8px';
      return el;
    })), h('div', { class: 'mbtns' }, h('button', { class: 'mbtn', onclick: closeModal }, '취소'))], { center: true });
  }

  function onPCard(role, id) {
    if (busy || !G) return; SFX.click();
    if (mode && mode.k === 'fire' && role === 'weapon') {
      if (mode.w === id) { mode = null; renderAll(); return; }
      startFire(id, mode.die); return;
    }
    if (mode) { toast('진행 중인 조작을 먼저 완료하거나 취소하세요.'); return; }
    if (role === 'weapon' && selDie !== null && G.phase === 'action') { startFire(id, selDie); return; }
    openCardSheet(role, id);
  }

  function startMode(m) { mode = m; selDie = null; closeModal(); renderAll(); }
  function startFire(wid, dieId) {
    if (G.phase !== 'action') return err('먼저 주사위를 굴리세요.');
    const w = D.weapon(wid);
    if (E.shotsLeft(G, wid) <= 0) return err('이번 턴 발사 횟수를 모두 사용했습니다.');
    if (w.input === 'X' && !E.unused(G).length) return err('사용할 수 있는 주사위가 없습니다.');
    const d = dieId !== null && dieId !== undefined ? E.dieById(G, dieId) : null;
    mode = { k: 'fire', w: wid, die: w.input === 'X' && d && !d.used ? d.id : undefined, slots: [] };
    if (w.target === 'leftmost') mode.slots = [E.leftmostSlot(G)];
    selDie = null; closeModal(); renderAll();
  }

  // ---------- 안내 메시지 / 버튼 ----------
  function sbtn(text, fn, cls, dis) { return h('button', { class: 'sbtn ' + (cls || ''), disabled: dis ? 'disabled' : null, onclick: () => { SFX.click(); fn(); } }, text); }
  function cancelBtn() { return sbtn('취소', () => { mode = null; renderAll(); }); }
  function renderMsg() {
    const msg = $('#msg'), btns = $('#msg-btns'); btns.innerHTML = '';
    const main = $('#btn-main'), nud = $('#btn-nudge');
    main.disabled = busy || G.phase === 'over' || !!mode;
    main.innerHTML = G.phase === 'roll' ? '<svg class="ic"><use href="#i-dice"/></svg> 주사위 굴리기' : G.phase === 'action' ? '턴 종료 <svg class="ic"><use href="#i-arrow"/></svg>' : '게임 종료';
    main.classList.toggle('end', G.phase === 'action');
    nud.disabled = busy || G.phase !== 'action' || E.unused(G).length < 2 || (mode && mode.k !== 'nudge');
    nud.classList.toggle('on', !!(mode && mode.k === 'nudge'));
    if (G.phase === 'roll') { msg.innerHTML = `<b>${G.turn}턴</b> — 주사위 5개를 굴리세요.`; return; }
    if (G.phase === 'over') { msg.innerHTML = G.result === 'win' ? '<b>승리!</b>' : '<b>패배</b>'; return; }
    if (!mode) {
      const u = E.unused(G).length;
      if (selDie !== null) msg.innerHTML = `주사위 <b>${E.dieById(G, selDie).v}</b> 선택됨 → 무기 카드를 누르세요.`;
      else msg.innerHTML = u ? `남은 주사위 <b>${u}</b>개 · 주사위를 <b>무기</b>로 끌거나, 카드를 눌러 능력을 쓰세요.` : '모든 주사위를 사용했습니다. <b>턴 종료</b>를 누르세요.';
      return;
    }
    const dv = id => { const d = E.dieById(G, id); return d ? d.v : '?'; };
    switch (mode.k) {
      case 'fire': {
        const w = D.weapon(mode.w);
        let t = `<b>${w.ko}</b> ${w.formula} · ${w.targetText}<br>`;
        if (w.input === 'X' && mode.die === undefined) t += '① 사용할 <b>주사위</b>를 고르세요.';
        else if (!mode.slots.length) t += '② 공격할 <b>슬롯</b>을 고르세요.';
        else {
          const p = E.previewFire(G, mode.w, mode.die, mode.slots);
          t += p.ok ? `피해 <b>${p.value}</b> → ${mode.slots.map(i => i + 1 + '번').join(', ')} 슬롯` : `<span style="color:#ff9aa6">${p.err}</span>`;
        }
        msg.innerHTML = t;
        const p = (w.input === 'free' || mode.die !== undefined) && mode.slots.length ? E.previewFire(G, mode.w, mode.die, mode.slots) : { ok: false };
        btns.append(sbtn('발사!', doFire, 'go', !p.ok), cancelBtn());
        break;
      }
      case 'nudge':
        if (mode.src === undefined) msg.innerHTML = '±1 조정: 먼저 <b>버릴 주사위</b>를 고르세요.';
        else if (mode.tgt === undefined) msg.innerHTML = `주사위 ${dv(mode.src)} 버림 → <b>조정할 주사위</b>를 고르세요.`;
        else {
          msg.innerHTML = `주사위 ${dv(mode.src)} 버리고 주사위 <b>${dv(mode.tgt)}</b>를 조정`;
          btns.append(sbtn('+1', () => doNudge(mode.src, mode.tgt, 1), 'go', dv(mode.tgt) >= 6), sbtn('−1', () => doNudge(mode.src, mode.tgt, -1), 'go', dv(mode.tgt) <= 1));
        }
        btns.append(cancelBtn()); break;
      case 'spindler':
        msg.innerHTML = mode.die === undefined ? '스핀들러: <b>주사위</b>를 고르세요.' : `주사위 <b>${dv(mode.die)}</b>를 조정`;
        if (mode.die !== undefined) btns.append(sbtn('+1', () => doShip({ die: mode.die, delta: 1 }), 'go', dv(mode.die) >= 6), sbtn('−1', () => doShip({ die: mode.die, delta: -1 }), 'go', dv(mode.die) <= 1));
        btns.append(cancelBtn()); break;
      case 'robodent':
        msg.innerHTML = `로보덴트: 다시 굴릴 주사위를 고르세요 (<b>${mode.dice.length}</b>개)`;
        btns.append(sbtn('모두', () => { mode.dice = E.unused(G).map(d => d.id); renderTray(); renderMsg(); }), sbtn('굴리기', () => doShip({ dice: mode.dice }), 'go', !mode.dice.length), cancelBtn()); break;
      case 'triclaw':
        msg.innerHTML = mode.die === undefined ? '트라이클로: <b>바꿀 주사위</b>를 고르세요.' : mode.ref === undefined ? `주사위 ${dv(mode.die)} → <b>같게 만들 기준 주사위</b>를 고르세요.` : `주사위 ${dv(mode.die)} → <b>${dv(mode.ref)}</b>`;
        btns.append(sbtn('적용', () => doShip({ die: mode.die, ref: mode.ref }), 'go', mode.die === undefined || mode.ref === undefined), cancelBtn()); break;
      case 'tincan':
        msg.innerHTML = `틴 캔: 맞바꿀 <b>슬롯 2개</b>를 고르세요 (${mode.slots.length}/2)`;
        btns.append(sbtn('교환', () => doPilot({ a: mode.slots[0], b: mode.slots[1] }), 'go', mode.slots.length !== 2), cancelBtn()); break;
      case 'porkupine':
        msg.innerHTML = mode.from === undefined ? '포큐파인: 옮길 <b>그림 카드</b>가 있는 슬롯을 고르세요.' : mode.to === undefined ? `${mode.from + 1}번 슬롯의 그림 카드 → <b>도착 슬롯</b>을 고르세요.` : `${mode.from + 1}번 → ${mode.to + 1}번 슬롯 맨 앞`;
        btns.append(sbtn('이동', () => doPilot({ from: mode.from, card: mode.card, to: mode.to }), 'go', mode.to === undefined), cancelBtn()); break;
      case 'jitters':
        msg.innerHTML = mode.from === undefined ? '지터스: 버림 더미 맨 위 카드와 맞바꿀 <b>적 카드</b>를 고르세요.' : `${mode.from + 1}번 슬롯 카드 ↔ 버림 더미 맨 위`;
        btns.append(sbtn('교환', () => doPilot({ from: mode.from, card: mode.card }), 'go', mode.from === undefined), cancelBtn()); break;
      case 'charge':
        msg.innerHTML = mode.die === undefined ? 'AI 코어 충전: 소비할 <b>주사위</b>를 고르세요 (P +1).' : `주사위 ${dv(mode.die)} 소비 → P ${G.P} → ${G.P + 1}`;
        btns.append(sbtn('충전', () => { const r = E.coreCharge(G, mode.die); if (!r.ok) return err(r.err); SFX.charge(); mode = null; after(); }, 'go', mode.die === undefined), cancelBtn()); break;
      case 'reroll':
        msg.innerHTML = `확률 엔진: P −1 → 다시 굴릴 주사위 (<b>${mode.dice.length}</b>개)`;
        btns.append(sbtn('모두', () => { mode.dice = E.unused(G).map(d => d.id); renderTray(); renderMsg(); }),
          sbtn('굴리기', () => { const ids = mode.dice.slice(); const r = E.coreReroll(G, ids); if (!r.ok) return err(r.err); mode = null; SFX.diceRoll(ids.length); after('reroll'); }, 'go', !mode.dice.length), cancelBtn()); break;
    }
  }

  // ---------- 행동 실행 ----------
  function after(anim) { G.events = []; save(); layout(); renderHUD(); renderSlots(); renderPCards(); renderTray(anim); renderMsg(); fitPlayer(); }
  function doShip(args) {
    const r = E.shipAbility(G, args); if (!r.ok) return err(r.err);
    const isRe = G.setup.ship === 'S02'; mode = null; if (isRe) SFX.diceRoll(args.dice.length); after(isRe ? 'reroll' : null);
  }
  function doPilot(args) {
    const r = E.pilotAbility(G, args); if (!r.ok) return err(r.err);
    mode = null; SFX.flip(); setTimeout(() => SFX.place(), 150); after();
  }

  function centerOf(el) { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r }; }
  async function doFire() {
    const wid = mode.w, w = D.weapon(wid);
    const p = E.previewFire(G, wid, mode.die, mode.slots); if (!p.ok) return err(p.err);
    const src = document.querySelector(`.pc[data-id="${wid}"]`); const slotsEls = mode.slots.map(i => document.querySelector(`.slot[data-i="${i}"]`));
    const dieEl = mode.die !== undefined ? diceEls.get(mode.die) : null;
    const r = E.fire(G, wid, mode.die, mode.slots); if (!r.ok) return err(r.err);
    busy = true; mode = null; renderMsg();
    $$('.slot.targetable,.slot.disabled').forEach(el => el.classList.remove('targetable', 'disabled')); // 발사 순간 다른 칸의 조준 표시는 지우고, 맞을 칸만 남김
    if (dieEl) await consumeDie(dieEl, src);
    renderTray(); renderPCards();
    const src2 = document.querySelector(`.pc[data-id="${wid}"]`) || src;
    await fireFx(w.key, src2, slotsEls, r.value);
    busy = false; after(); Tutorial.event('fire');
  }
  // 주사위가 무기 카드로 빨려 들어가는 연출 (소비)
  function consumeDie(el, target) {
    return new Promise(res => {
      const a = el.getBoundingClientRect(), b = target.getBoundingClientRect();
      const g = el.cloneNode(true); g.classList.remove('sel'); g.style.cssText = `position:fixed;left:${a.left}px;top:${a.top}px;margin:0;z-index:66;pointer-events:none`;
      document.body.append(g); SFX.select();
      const dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height * .3 - a.top - a.height / 2;
      if (!g.animate) { g.remove(); return res(); }
      g.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx * .5}px,${dy * .5 - 30}px) scale(1.2) rotate(120deg)`, opacity: 1, offset: .5 },
        { transform: `translate(${dx}px,${dy}px) scale(.3) rotate(260deg)`, opacity: 0 }], { duration: 380 * SET.speed, easing: 'cubic-bezier(.5,0,.7,1)' })
        .onfinish = () => { g.remove(); res(); };
    });
  }

  // 무기마다 다른 발사 연출 (플레이어 = 푸른 계열)
  async function fireFx(key, srcEl, targets, value) {
    const S = FX.SPR, a0 = FX.center(srcEl); const a = { x: a0.x, y: a0.y - a0.h * .3 };
    const pts = targets.map(t => FX.center(t.querySelector('.stack') || t));
    vib(15);
    const shots = [];
    const each = (fn) => pts.forEach((b, i) => shots.push(fn(b, i)));
    switch (key) {
      case 'equalizer': SFX.laser(); each((b, i) => (async () => { for (let k = 0; k < 3; k++) { if (k) SFX.laser(); await FX.bolt(a, b, { src: S.pBolt, w: 80, dur: 230 }); } })()); break;
      case 'subtractive': SFX.laser(); each((b, i) => (async () => { await FX.wait(i * 90); await FX.bolt(a, b, { src: S.pCyan, w: 84, dur: 240 }); SFX.laser(); await FX.bolt(a, b, { src: S.pCyan, w: 70, dur: 220 }); })()); break;
      case 'relativity': SFX.beam(); each((b, i) => (async () => { await FX.wait(i * 70); FX.beam(a, b, { dur: 460 }); await FX.bolt(a, b, { src: S.pBeam, w: 90, dur: 300 }); })()); break;
      case 'floorvortex': SFX.heavy(); each((b, i) => (async () => { await FX.wait(i * 120); FX.beam(a, b, { dur: 420 }); await FX.bolt(a, b, { src: S.pRail, w: 100, dur: 330 }); })()); break;
      case 'x2missile': SFX.missile(); each(b => Promise.all([FX.missile(a, b, { src: S.pComet, w: 64, side: -1, smoke: S.smokeBlue }), FX.wait(140).then(() => FX.missile(a, b, { src: S.pComet, w: 64, side: 1, smoke: S.smokeBlue }))])); break;
      case 'inverse': SFX.missile(); each(b => FX.missile(a, b, { src: S.pBeam2, w: 92, dur: 760, smoke: S.smokeBlue })); break;
      case 'modulus': SFX.plasma(); each((b, i) => (async () => { await FX.bolt(a, b, { src: S.pOrb2, w: 46, dur: 300 }); await FX.bolt(a, b, { src: S.pOrb2, w: 40, dur: 260 }); })()); break;
      case 'recursion': SFX.heavy(); each(b => (async () => { for (let k = 0; k < 3; k++) await FX.bolt(a, b, { src: S.pWhite, w: 76, dur: 170 }); })()); break;
      case 'monomial': SFX.plasma(); each((b, i) => (async () => { await FX.wait(i * 80); await FX.bolt(a, b, { src: S.pOrb, w: 54, dur: 320 }); })()); break;
      case 'coefficient': SFX.blaster(); each((b, i) => (async () => { await FX.wait(i * 110); await FX.bolt(a, b, { src: S.pBolt, w: 60, dur: 200 }); await FX.bolt(a, b, { src: S.pBolt, w: 50, dur: 180 }); })()); break;
      default: SFX.laser(); each(b => FX.bolt(a, b, { src: S.pBolt, w: 80 }));
    }
    await Promise.all(shots);
    // 명중: 타격감 단계 (피해량·무기 종류)
    const heavyW = ['x2missile', 'inverse', 'floorvortex', 'recursion'].includes(key);
    const level = (value >= 7 || (heavyW && value >= 4)) ? 3 : value >= 4 || heavyW ? 2 : 1;
    const kind = ['relativity', 'floorvortex'].includes(key) ? 'beam' : 'hit';
    await FX.hitStop(40); // 아주 짧은 멈춤 → 묵직한 느낌
    SFX.impact(level, kind); vib(level >= 3 ? [40, 20, 50] : level === 2 ? 30 : 15);
    targets.forEach((t, i) => {
      const stk = t.querySelector('.stack') || t; const b = pts[i];
      FX.cardHit(stk, a, level);
      FX.explosion(b.x, b.y, .35 + level * .2);
      FX.splash(b.x, b.y - 6, value, level);
    });
    if (level >= 3) FX.shake($('#table'), false);
    targets.forEach(t => t.classList.remove('targeted'));
    await sleep(320);
  }
  function sparks(x, y, n) { FX.sparks(x, y, n); }
  function boom(x, y) { FX.explosion(x, y, 1); }
  function floatText(x, y, txt, good) { const t = h('div', { class: 'floattxt' + (good ? ' good' : ''), style: `left:${x}px;top:${y}px` }, txt); $('#fx').append(t); setTimeout(() => t.remove(), 1150); }
  function banner(txt, gold) { const b = h('div', { class: 'banner' + (gold ? ' gold' : '') }, txt); $('#fx').append(b); setTimeout(() => b.remove(), 1650); }

  // ---------- 굴리기 / 턴 종료 ----------
  $('#btn-main').onclick = () => {
    if (busy || !G) return; SFX.unlock();
    if (G.phase === 'roll') {
      const r = E.roll(G); if (!r.ok) return err(r.err);
      busy = true; G.events = []; save(); // 결과는 굴리는 순간 저장 (새로고침으로 다시 굴리기 방지)
      const total = 2000 * SET.speed;
      SFX.diceRoll(G.dice.length, total / 1000); vib(20);
      rolling = true; layout(); renderTray('roll'); renderAll();
      $('#msg').innerHTML = '<b>주사위를 굴리는 중…</b>';
      setTimeout(() => {
        rolling = false; SFX.diceConfirm();
        diceEls.forEach(el => { el.classList.remove('rolling'); el.classList.add('settled'); setTimeout(() => el.classList.remove('settled'), 500); });
        busy = false; renderMsg(); Tutorial.event('roll');
      }, total + 280 * SET.speed);
    } else if (G.phase === 'action') tryEndTurn();
  };
  $('#btn-nudge').onclick = () => {
    if (busy || !G || G.phase !== 'action') return; SFX.click();
    if (mode && mode.k === 'nudge') { mode = null; renderAll(); return; }
    if (mode) return; startMode({ k: 'nudge' });
  };
  $('#btn-help').onclick = () => { SFX.click(); showQuickHelp(); };
  let rolling = false;
  $('#btn-log').onclick = () => {
    SFX.click();
    modal([h('h3', null, '전투 기록'), h('div', { class: 'loglist' }, G.log.slice().reverse().map(l => h('div', null, h('small', null, l.turn + '턴'), l.msg))),
      h('div', { class: 'mbtns' }, h('button', { class: 'mbtn', onclick: closeModal }, '닫기'))]);
  };
  $('#btn-pause').onclick = () => {
    SFX.click();
    modal([h('h3', null, '일시 정지'), h('p', null, '진행 상황은 자동 저장되어 있습니다.'), h('div', { class: 'mbtns' },
      h('button', { class: 'mbtn primary', onclick: closeModal }, '계속하기'),
      h('button', { class: 'mbtn', onclick: () => { closeModal(); buildGuide(); show('guide'); } }, '초보자 가이드'),
      h('button', { class: 'mbtn', onclick: () => { closeModal(); buildRules(); show('rules'); } }, '전체 규칙'),
      h('button', { class: 'mbtn', onclick: () => { closeModal(); buildCodex(); show('codex'); } }, '카드 도감'),
      h('button', { class: 'mbtn', onclick: () => { closeModal(); buildSettings(); show('settings'); } }, '설정'),
      h('button', { class: 'mbtn', onclick: () => { closeModal(); save(); show('menu'); } }, '메인 메뉴로 (저장됨)'),
      h('button', { class: 'mbtn danger', onclick: () => confirmBox('포기하기', '이 게임을 포기하고 결과를 볼까요?', '포기', () => { G.phase = 'over'; G.result = 'lose'; G.cause = '출격 포기'; save(); showResult(); }, true) }, '포기하기'))], { center: true });
  };

  function tryEndTurn() {
    const u = E.unused(G).length;
    const proceed = () => {
      const cands = E.suitBonusCandidates(G);
      if (cands.length) {
        const ps = D.SUITS[D.pilot(G.setup.pilot).suit];
        modal([h('h3', null, `슈트 보너스 ${ps.sym} (게임당 1회)`),
          h('p', { html: `조종사 슈트(${ps.sym})의 적에게 값보다 큰 피해가 놓였습니다. 슈트 보너스를 사용하면 <b>초과 피해로도 처치</b>할 수 있습니다. 게임 중 단 한 번만 쓸 수 있습니다.` }),
          h('div', { class: 'mbtns' }, ...cands.map(i => h('button', { class: 'mbtn primary', onclick: () => { closeModal(); resolveTurn(i); } }, `${i + 1}번 슬롯 ${E.describeStack(G.row[i])} 처치에 사용`)),
            h('button', { class: 'mbtn', onclick: () => { closeModal(); resolveTurn(null); } }, '사용하지 않음'))], { center: true, locked: true });
      } else resolveTurn(null);
    };
    if (u && SET.warn) confirmBox('턴 종료', `사용하지 않은 주사위가 <b>${u}</b>개 있습니다. 주사위는 다음 턴으로 넘어가지 않습니다. 턴을 끝낼까요?`, '턴 종료', proceed);
    else proceed();
  }

  async function resolveTurn(bonusSlot) {
    busy = true; mode = null; selDie = null; renderMsg();
    Tutorial.event('end');
    // 3. 피해 판정 연출 — 판정은 엔진(E.endTurn)이 한 번만 하고, 여기서는 같은 기준으로 미리 보여주기만 함
    const results = G.row.map((s, i) => {
      if (!s || !E.slotHasDamage(G, i)) return null;
      const dmg = E.slotDamage(G, i), v = E.stackValue(s);
      return (dmg === v || bonusSlot === i) ? 'kill' : 'miss';
    });
    const survivors = G.row.filter((s, i) => s && results[i] !== 'kill');
    for (let i = 0; i < results.length; i++) {
      if (!results[i]) continue;
      const el = document.querySelector(`.slot[data-i="${i}"]`); if (!el) continue;
      const stk = el.querySelector('.stack'); const c = FX.center(stk);
      if (results[i] === 'kill') {
        const big = E.stackKind(G.row[i]) !== 'normal';
        FX.explosion(c.x, c.y, big ? 1.5 : 1.1); big ? SFX.bigExplode() : SFX.explode(); vib(big ? [60, 30, 60] : 40);
        FX.shake($('#table'), big);
        await sleep(260); flyToDiscard(stk);
      } else { FX.hitEl(el); SFX.hit(); floatText(c.x, c.y, '처치 실패'); }
      await sleep(360);
    }
    const prevHp = G.hp;
    const r = E.endTurn(G, { suitBonus: bonusSlot });
    if (!r.ok) { busy = false; err(r.err); renderAll(); return; }
    const ev = G.events.slice(); G.events = [];
    diceEls.clear(); $('#tray').innerHTML = '';
    save(); // 판정 결과를 즉시 저장 (연출 중 새로고침해도 피해가 두 번 적용되지 않음)
    if (G.result === 'win') { renderAll(); await sleep(400); busy = false; showResult(); return; }
    // 4. 살아남은 적을 왼쪽으로 붙인 모습을 먼저 보여줌 (보충 전)
    const realRow = G.row;
    const view = survivors.slice(); while (view.length < Math.max(4, survivors.length)) view.push(null);
    G.row = view; renderSlots(); renderPCards(); renderHUD(prevHp); G.row = realRow;
    await sleep(350);
    // 적의 공격: 살아남은 적마다 발사 → 내 우주선 명중
    let hp = prevHp;
    for (let i = 0; i < survivors.length; i++) {
      const st = survivors[i]; const dmg = E.stackAttack(st, G);
      await enemyAttack(i, st);
      hp -= dmg; renderHUD(Math.max(0, hp));
      const shipEl = document.querySelector('.pc[data-role=ship]'); const sc = FX.center(shipEl);
      floatText(sc.x, sc.y - sc.h * .2, '−' + dmg);
      $('.hud-item.hp').classList.add('flash'); setTimeout(() => $('.hud-item.hp').classList.remove('flash'), 600);
      await sleep(E.stackKind(st) === 'boss' ? 420 : 240);
    }
    if (G.result === 'lose') {
      const shipEl = document.querySelector('.pc[data-role=ship]'); const sc = FX.center(shipEl);
      SFX.shipDestroyed(); vib([150, 60, 200]);
      for (let k = 0; k < 4; k++) setTimeout(() => FX.explosion(sc.x + (Math.random() - .5) * sc.w * .6, sc.y + (Math.random() - .5) * sc.h * .5, 1.3), k * 180);
      FX.shake($('#table'), true); document.body.classList.add('defeated');
      await sleep(1100); renderAll(); busy = false; showResult(); return;
    }
    if (ev.some(e => e.t === 'heal')) {
      renderHUD();
      document.body.append(h('div', { class: 'healflash' })); setTimeout(() => $$('.healflash').forEach(x => x.remove()), 900);
      const shipEl = document.querySelector('.pc[data-role=ship]'); const sc = FX.center(shipEl);
      floatText(sc.x, sc.y, '+1 회복', true); FX.hitEl(shipEl, 'blue'); SFX.heal(); await sleep(650);
    }
    // 5. 보충: 덱에서 카드가 날아와 뒤집힘
    const draws = ev.filter(e => e.t === 'draw').length;
    renderAll();
    for (let k = 0; k < draws; k++) setTimeout(() => SFX.flip(), (k * 130 + 150) * SET.speed);
    if (ev.some(e => e.t === 'boss')) { await sleep(800); bossAlert(); await sleep(1600); }
    else if (ev.some(e => e.t === 'draw' && e.kind === 'elite')) { await sleep(700); banner('엘리트 출현', true); SFX.elite(); }
    await sleep(300 + draws * 90);
    busy = false; renderMsg(); Tutorial.event('newturn');
  }

  // 처치한 적 카드가 버림 더미로 날아감
  function flyToDiscard(stk) {
    const pile = $('#pile-discard .pile-card'); if (!stk || !pile) return;
    const a = stk.getBoundingClientRect(), b = pile.getBoundingClientRect();
    const g = stk.cloneNode(true); g.className = 'fly-card'; g.style.cssText = `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px;position:fixed`;
    document.body.append(g); stk.style.visibility = 'hidden'; SFX.flip();
    const sc = b.width / a.width;
    if (!g.animate) { g.remove(); return; }
    g.animate([{ transform: 'none', opacity: 1, filter: 'brightness(2)' }, { transform: `translate(${(b.left - a.left) * .4}px,${(b.top - a.top) * .4 - 30}px) rotate(-12deg) scale(.85)`, opacity: 1, filter: 'brightness(1)', offset: .4 },
      { transform: `translate(${b.left - a.left}px,${b.top - a.top}px) rotate(8deg) scale(${sc})`, opacity: .9 }], { duration: 520 * SET.speed, easing: 'cubic-bezier(.4,0,.2,1)' })
      .onfinish = () => { g.remove(); SFX.place(); };
  }

  // 적 공격 연출 (적 = 붉은 계열): 일반 → 레이저 2발 / 엘리트 → 지그재그 레이저 + 미사일 / 보스 → 충전 후 대형 광선 + 미사일
  async function enemyAttack(i, st) {
    const S = FX.SPR; const slot = document.querySelector(`.slot[data-i="${i}"]`); const ship = document.querySelector('.pc[data-role=ship]');
    if (!slot || !ship) return;
    const a0 = FX.center(slot.querySelector('.stack') || slot), b0 = FX.center(ship);
    const a = { x: a0.x, y: a0.y + a0.h * .25 }, b = { x: b0.x + (Math.random() - .5) * b0.w * .3, y: b0.y - b0.h * .1 };
    const kind = E.stackKind(st);
    FX.hitEl(slot);
    if (kind === 'boss') {
      SFX.bossAttack(); FX.flash(a.x, a.y, 120, 'red'); await sleep(420);
      FX.beam(a, b, { cls: 'red', dur: 560 });
      await Promise.all([FX.bolt(a, b, { src: S.eHeavy, w: 110, dur: 300 }), FX.wait(90).then(() => FX.bolt(a, b, { src: S.eBeam, w: 100, dur: 300 })),
        FX.wait(160).then(() => { SFX.eMissile(); return FX.missile(a, b, { src: S.eComet, w: 70, side: -1, smoke: S.smokeRed }); }),
        FX.wait(260).then(() => FX.missile(a, b, { src: S.eComet, w: 70, side: 1, smoke: S.smokeRed }))]);
      impact(ship, b, 1.6, true);
    } else if (kind === 'elite') {
      SFX.eLaser(); await FX.bolt(a, b, { src: S.eJag, w: 88, dur: 250 }); impact(ship, b, .7, false);
      SFX.eMissile(); await FX.missile(a, b, { src: S.eComet, w: 62, dur: 560, smoke: S.smokeRed }); impact(ship, b, 1.1, true);
    } else {
      SFX.eLaser(); await FX.bolt(a, b, { src: S.eBolt, w: 78, dur: 260 }); impact(ship, b, .6, false);
      SFX.eLaser(); await FX.bolt(a, b, { src: S.eOrb, w: 40, dur: 220 }); impact(ship, b, .8, true);
    }
  }
  function impact(ship, p, size, final) {
    FX.flash(p.x, p.y, 70 * size, 'red'); FX.sparks(p.x, p.y, Math.round(8 * size));
    if (final) { FX.explosion(p.x, p.y, size * .7); SFX.hurt(); FX.hitEl(ship); FX.shake($('#table'), size > 1.2); vib(size > 1.2 ? [90, 40, 90] : 50);
      document.body.append(h('div', { class: 'hurtflash' })); setTimeout(() => $$('.hurtflash').forEach(x => x.remove()), 650); }
    else SFX.hit();
  }

  // ---------- 카드 시트 ----------
  function openCardSheet(role, id) {
    const act = G.phase === 'action';
    const lines = [], btns = [];
    let data;
    const B = (text, fn, dis, cls) => h('button', { class: 'mbtn ' + (cls || 'primary'), disabled: dis ? 'disabled' : null, onclick: fn }, text);
    const uN = E.unused(G).length;
    if (role === 'ship') {
      data = D.ship(id);
      lines.push(`<div class="line"><span class="ico">♥</span>체력 ${G.hp} / 최대 ${data.hp}</div>`, `<div class="line"><span class="ico">⚙</span>${data.text}<div class="en">${data.textEn}</div></div>`);
      if (data.freq === 'turn') {
        const used = G.used.ship >= 1;
        const k = { S01: 'spindler', S02: 'robodent', S03: 'triclaw' }[id];
        const need = id === 'S03' ? 2 : 1;
        btns.push(B(used ? '이번 턴에 사용함' : '능력 사용', () => startMode(k === 'robodent' ? { k, dice: [] } : { k }), !act || used || uN < need));
      } else lines.push('<div class="line">이 능력은 매 턴 주사위를 굴린 뒤 자동으로 적용됩니다.</div>');
    } else if (role === 'pilot') {
      data = D.pilot(id); const s = D.SUITS[data.suit];
      lines.push(`<div class="line"><span class="ico">⚙</span>${data.text}<div class="en">${data.textEn}</div></div>`);
      lines.push(`<div class="line"><span class="ico">${s.sym}</span>슈트 보너스 (게임당 1회): ${s.ko} 적을 <b>값 이상</b>의 피해로 처치할 수 있습니다. ${G.setup.s2w ? '<br><b style="color:#ff9aa6">[강점이 약점으로] 보너스 없음 — 이 슈트 적이 살아남으면 +1 피해</b>' : G.used.suitBonus ? '<b>(사용함)</b>' : '<b>(사용 가능 — 턴 종료 시 조건이 맞으면 자동으로 물어봅니다)</b>'}</div>`);
      const used = G.used.pilot >= 1;
      const k = { P01: 'tincan', P02: 'porkupine', P03: 'goggles', P04: 'jitters' }[id];
      let dis = !act || used;
      if (k === 'porkupine' && !G.row.some(st => st && st.cards.some(E.isFace))) dis = true;
      if (k === 'jitters' && (!G.discard.length || !G.row.some(Boolean))) dis = true;
      if (k === 'tincan' && G.row.filter(Boolean).length < 1) dis = true;
      btns.push(B(used ? '이번 턴에 사용함' : k === 'goggles' ? '지금 재배열' : '능력 사용', () => { if (k === 'goggles') { closeModal(); doPilot({}); } else startMode(k === 'tincan' ? { k, slots: [] } : { k }); }, dis));
    } else if (role === 'core') {
      data = D.core(id);
      lines.push(`<div class="line"><span class="ico">P</span>확률 카운터: <b>${G.coreActive ? G.P : '투하됨'}</b> (0~6, 시작 ${data.setup}${G.P === 0 ? ', 0이라 옆에 보관 중' : ''})</div>`);
      data.abilities.forEach(a => lines.push(`<div class="line">${a.text}</div>`));
      const on = act && G.coreActive;
      btns.push(B('충전: 주사위 1개 → P +1', () => startMode({ k: 'charge' }), !on || G.P >= 6 || !uN));
      if (id === 'C01') btns.push(B('P −1: 주사위 다시 굴리기', () => startMode({ k: 'reroll', dice: [] }), !on || G.P < 1 || !uN));
      else {
        const row = h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' });
        for (let x = 1; x <= 6; x++) row.append(h('button', { class: 'sbtn go', style: 'flex:1;min-width:44px', disabled: (!on || G.P < x) ? 'disabled' : null, onclick: () => {
          const r = E.coreAddDie(G, x); if (!r.ok) return err(r.err); closeModal(); SFX.charge(); after('add'); } }, String(x)));
        btns.push(h('div', null, h('p', { style: 'margin:4px 0;font-size:13px' }, 'P −X: 값 X 주사위를 이번 턴 풀에 추가'), row));
      }
      btns.push(B('투하 (Jettison) — 게임당 1회', () => confirmBox('AI 코어 투하', `${data.ko}를 게임에서 영구히 제거하고 효과를 얻습니다:<br><b>${data.abilities[2].text.replace('[투하] ', '')}</b>`, '투하', () => {
        const r = E.jettison(G); if (!r.ok) return err(r.err); SFX.explode(); if (id === 'C02') SFX.heal(); vib(60);
        if (id === 'C01') toast('적 카드를 덱에 섞었습니다. 턴 종료 시 새로 보충됩니다.', true);
        after();
      }, true), !on, 'danger'));
    } else {
      data = D.weapon(id); const left = E.shotsLeft(G, id);
      lines.push(`<div class="line"><span class="ico">✸</span>피해: <b>${data.formula}</b></div>`, `<div class="line"><span class="ico">◎</span>대상: ${data.targetText}</div>`,
        `<div class="line"><span class="ico">⁂</span>발사: ${data.shots === Infinity ? '무제한 (∞)' : `턴당 ${data.shots}회 — 남은 횟수 ${left}`}</div>`);
      if (data.key === 'recursion' || data.key === 'monomial') lines.push(`<div class="line">현재 적 버림 더미 맨 위 카드 값: <b>${E.topDiscardValue(G)}</b></div>`);
      btns.push(B('발사 준비', () => startFire(id, null), !act || left <= 0 || (data.input === 'X' && !uN)));
    }
    const kind = { ship: '우주선', pilot: '조종사', core: 'AI 코어', weapon: data.type === 'primary' ? '주무기' : '보조무기' }[role];
    modal([h('div', { class: 'mrow' }, cardImg(data.img), h('div', { class: 'mtext', html: `<h3>${data.ko}</h3><div class="en">${data.en} · ${kind}</div>${lines.join('')}` })),
      h('div', { class: 'mbtns' }, ...btns, h('button', { class: 'mbtn', onclick: closeModal }, '닫기'))]);
    if (!act && G.phase === 'roll') toast('주사위를 굴린 뒤 사용할 수 있습니다.', true);
  }

  function showEnemyInfo(i) {
    const st = G.row[i]; SFX.click();
    if (!st) { toast(`${i + 1}번 슬롯은 비어 있습니다.`, true); return; }
    const k = E.stackKind(st), v = E.stackValue(st), dmg = E.slotDamage(G, i);
    const kindTxt = { normal: '일반 적', elite: '엘리트 적 (그림 카드 + 추가 1장)', boss: '보스 적 (조커 + 추가 2장)' }[k];
    const suit = E.stackSuit(st);
    modal([h('h3', null, `${i + 1}번 슬롯 — ${kindTxt}`),
      h('div', { class: 'choose-cards' }, st.cards.map(c => { const el = h('div', { style: '--ecw:90px;position:relative;aspect-ratio:5/7' }, cardFace(c)); el.firstChild.style.position = 'absolute'; el.firstChild.style.inset = 0; el.firstChild.style.borderRadius = '8px'; return el; })),
      h('div', { class: 'stats' },
        h('span', null, '체력 (카드 값 합계)'), h('b', null, v),
        h('span', null, '이번 턴 놓인 피해'), h('b', null, E.slotHasDamage(G, i) ? dmg : '-'),
        h('span', null, '살아남으면 주는 피해'), h('b', null, E.stackAttack(st, G)),
        h('span', null, '슈트'), h('b', null, suit ? D.SUITS[suit].sym + ' ' + D.SUITS[suit].ko : '없음')),
      h('p', null, '피해 주사위의 합이 체력과 정확히 같아야 처치됩니다. 처치하지 못하면 다음 턴에 다시 체력이 가득 찬 상태가 됩니다.'),
      h('div', { class: 'mbtns' }, h('button', { class: 'mbtn', onclick: closeModal }, '닫기'))]);
  }

  const GUIDE = [
    { ico: 'img/icons/shield.png', t: '목표', b: '적 덱의 <b>모든 적을 처치</b>하면 승리! 체력이 <b>0</b>이 되면 패배합니다.<br><br>맨 위 줄이 적 함대(최대 4기), 아래가 내 전투기 카드 6장, 맨 아래 초록 테이블이 주사위입니다.' },
    { ico: 'img/icons/gear.png', t: '한 턴의 흐름', b: '<b>① 주사위 굴리기</b> — 5개를 굴립니다.<br><b>② 행동</b> — 무기 발사, 능력 사용, 주사위 조정을 원하는 순서로.<br><b>③ 턴 종료</b> — 피해 판정 → 살아남은 적이 공격 → 빈 자리에 새 적.<br><br>쓰지 않은 주사위는 <b>다음 턴으로 넘어가지 않습니다.</b>' },
    { ico: 'img/icons/burst.png', t: '처치 규칙 (가장 중요!)', b: '적 카드에 놓인 피해의 <b>합이 적 체력과 정확히 같아야</b> 처치됩니다.<br>예) 체력 9 → 5 + 4 = 9 ✓ / 6 + 4 = 10 ✗<br><br>적 아래 <b>합계 / 체력</b> 숫자가 <b style="color:#5dfc9a">초록색 ✓</b>이면 정확히 맞은 것입니다. 처치 못 한 적은 다음 턴에 체력이 다시 가득 찹니다.' },
    { ico: 'img/icons/target.png', t: '무기 쏘는 법', b: '<b>주사위를 무기 카드로 끌어다 놓기</b> (또는 주사위 누르고 → 무기 카드 누르기)<br>→ 빛나는 <b>적 슬롯</b>을 눌러 대상 선택 → <b>[발사!]</b><br><br>무기 카드 읽기: <b>✸ 피해 식</b>(X = 쓴 주사위 값) · <b>◎ 대상</b> · <b>⁂ 발사 횟수</b>(∞ 무제한, 숫자는 턴당). 여러 적을 맞히는 무기는 같은 피해가 모두에게 들어갑니다.' },
    { ico: 'img/icons/xbox.png', t: '주사위 조정', b: '<b>주사위를 다른 주사위 위에 놓기</b> → 놓은 주사위를 버리고, 아래 주사위를 <b>+1 또는 −1</b> (몇 번이든 가능)<br><b>주사위를 AI 코어 카드 위에 놓기</b> → 확률(P) +1 충전<br><br>하단 <b>[±1 조정]</b> 버튼으로도 할 수 있어요.' },
    { ico: 'svg:i-alien', t: '적의 공격과 회복', b: '턴 종료 때 살아남은 적이 공격합니다.<br>· 일반 적 <b>1</b> 피해<br>· <b style="color:#ffd166">엘리트</b> (그림 카드 + 1장, 체력 합계) <b>2</b> 피해<br>· <b style="color:#ff5468">보스</b> (조커 + 2장, 체력 합계) <b>3</b> 피해<br><br>적을 <b>모두 처치</b>하면 체력 <b>1 회복!</b> 상단에 "생존 시 받을 피해"가 표시됩니다.' },
    { ico: 'img/icons/infgear.png', t: '카드 능력', b: '<b>우주선·조종사·AI 코어 카드를 누르면</b> 능력 버튼이 나옵니다. 대부분 <b>턴당 1회</b>, 쓸 수 없으면 버튼이 꺼져요.<br><br><b>슈트 보너스</b>(게임당 1회): 조종사와 같은 무늬의 적은 초과 피해로도 처치 가능 — 조건이 맞으면 턴 종료 때 물어봅니다.<br><b>투하</b>: AI 코어를 버리고 강력한 효과 1회.<br><br>적 카드를 누르면 체력·공격력 정보를 볼 수 있어요.' }
  ];
  function showQuickHelp(page = 0, first = false) {
    const g = GUIDE[page], last = page === GUIDE.length - 1;
    const dots = h('div', { style: 'display:flex;gap:6px;justify-content:center;margin:10px 0 4px' }, GUIDE.map((_, i) => h('span', { style: `width:${i === page ? 18 : 7}px;height:7px;border-radius:4px;background:${i === page ? 'var(--acc)' : '#3a4352'};transition:width .2s` })));
    modal([h('div', { style: 'text-align:center;line-height:1', html: g.ico.startsWith('svg:') ? `<svg style="width:52px;height:52px;color:#ff5468"><use href="#${g.ico.slice(4)}"/></svg>` : `<img src="${g.ico}" alt="" style="width:52px;height:52px;border-radius:8px">` }),
      h('h3', { style: 'text-align:center;margin-top:8px' }, `${page + 1}. ${g.t}`),
      h('p', { html: g.b, style: 'font-size:15px;line-height:1.65' }), dots,
      h('div', { style: 'display:flex;gap:8px;margin-top:10px' },
        h('button', { class: 'mbtn small', style: 'flex:1', disabled: page === 0 ? 'disabled' : null, onclick: () => { SFX.click(); showQuickHelp(page - 1, first); } }, '‹ 이전'),
        h('button', { class: 'mbtn small primary', style: 'flex:1.4', onclick: () => { SFX.click(); if (last) { closeModal(); if (first) toast('주사위를 굴려 전투를 시작하세요!', true); } else showQuickHelp(page + 1, first); } }, last ? (first ? '전투 시작!' : '닫기') : '다음 ›')),
      h('div', { style: 'display:flex;gap:8px;margin-top:8px' },
        h('button', { class: 'mbtn small', style: 'flex:1;font-size:13px', onclick: () => { closeModal(); buildGuide(); show('guide'); } }, '초보자 가이드'),
        h('button', { class: 'mbtn small', style: 'flex:1;font-size:13px', onclick: () => { closeModal(); } }, first ? '건너뛰기' : '닫기'))], { center: true });
  }

  // ---------- 결과 ----------
  function showResult() {
    const win = G.result === 'win'; const score = E.digitalScore(G);
    const best = safeParse(LS.getItem(BEST_KEY)) || {};
    const bk = win ? 'win' : 'lose'; const isBest = !best[bk] || score > best[bk];
    if (isBest) { best[bk] = score; try { LS.setItem(BEST_KEY, JSON.stringify(best)); } catch (e) {} }
    try { LS.removeItem(SAVE_KEY); } catch (e) {}
    if (win) {
      SFX.win(); banner('승리!', true); const fx = h('div', { class: 'endfx win' }, h('div', { class: 'rays' })); document.body.append(fx); setTimeout(() => fx.remove(), 3300);
      const ship = document.querySelector('.pc[data-role=ship]'); const c = ship ? FX.center(ship) : { x: innerWidth / 2, y: innerHeight * .7 };
      const cols = [FX.SPR.pBolt, FX.SPR.pCyan, FX.SPR.pComet, FX.SPR.flame];
      for (let i = 0; i < 8; i++) setTimeout(() => { const t = { x: innerWidth * (.15 + Math.random() * .7), y: innerHeight * (.12 + Math.random() * .35) };
        FX.bolt(c, t, { src: cols[i % 4], w: 70, dur: 420 }).then(() => { FX.explosion(t.x, t.y, .9, i % 2 ? 'blue' : ''); SFX.explode(); }); }, i * 220);
    } else { SFX.lose(); banner('격추당했습니다'); const fx = h('div', { class: 'endfx lose' }); document.body.append(fx); setTimeout(() => fx.remove(), 3100); }
    const st = G.stats;
    const rows = win ? [
      ['처치한 적', st.enemies + '기 (카드 ' + st.cards + '장)'], ['엘리트 / 보스 격파', st.elites + ' / ' + st.bosses], ['남은 체력', G.hp + ' / ' + G.maxHp], ['플레이한 턴', G.turn],
      ['주무기', D.weapon(G.setup.primary).ko], ['보조무기', G.setup.secondaries.map(id => D.weapon(id).ko).join(', ')], ['난이도', D.DIFFICULTIES[G.setup.difficulty].ko]
    ] : [
      ['패배 원인', G.cause ? '살아남은 적의 공격: ' + G.cause : '체력 소진'], ['처치한 적', st.enemies + '기 (카드 ' + st.cards + '장)'], ['버틴 턴', G.turn], ['남은 적 카드', G.deck.length + '장 + 전장 ' + G.row.filter(Boolean).length + '기']
    ];
    setTimeout(() => {
      modal([h('div', { class: 'result ' + (win ? 'win' : 'lose') }, h('h2', null, win ? '승리!' : '패배'),
        h('p', { style: 'text-align:center' }, win ? '숫자 군단의 마지막 함선까지 격파했습니다!' : '전투기가 격추되었습니다. 다시 도전하세요!'),
        h('div', { class: 'stats' }, ...rows.flatMap(([a, b]) => [h('span', null, a), h('b', null, String(b))]),
          h('span', { class: 'wrap' }, win ? '최종 점수 (디지털판 기준)' : '최종 점수 (원본 규칙: 처치 카드 1장당 1점)'), h('b', { class: 'big', html: score + (isBest && score > 0 ? ' <svg class="ic" style="color:#ffd166"><use href="#i-trophy"/></svg>' : '') })),
        h('div', { class: 'mbtns' },
          h('button', { class: 'mbtn primary', onclick: () => { closeModal(); G = E.newGame(JSON.parse(JSON.stringify(G.setup))); enterGame(true); } }, '다시 도전하기 (같은 구성)'),
          h('button', { class: 'mbtn', onclick: () => { closeModal(); startSetup(); } }, '구성 바꿔서 새 게임'),
          h('button', { class: 'mbtn', onclick: () => { closeModal(); show('menu'); } }, '메인 메뉴')))], { center: true, locked: true });
    }, 1300);
  }

  // ---------- 게임 설명 ----------
  function buildRules() {
    const sym = s => D.SUITS[s].sym;
    $('#rules-doc').innerHTML = `
    <div class="card refcard"><img src="img/cards/R01_reference.jpg" alt="턴 참조 카드"></div>
    <h3>개요</h3>
    <p>“숫자 군단(The Numerals)이 난데없이 나타나 모선을 순식간에 파괴했다.” D6 스타파이터는 1인용 주사위 조작·배치 퍼즐입니다. 매 턴 적 4기가 한 줄로 늘어서고, 당신은 주사위 5개를 굴려 무기로 적을 정확히 격파해야 합니다. <b>적 덱의 모든 적을 처치하면 승리</b>합니다.</p>
    <h3>준비</h3>
    <ol><li>우주선 1장, 조종사 1장, 주무기 1장, 보조무기 2장, AI 코어 1장을 고릅니다.</li>
    <li>체력은 우주선 카드의 방패 숫자로 시작하며, 이 값이 최대 체력입니다.</li>
    <li>AI 코어 위에 확률(P) 주사위를 카드 오른쪽 아래의 시작값으로 올립니다. (확률 엔진 3, 양자 주판 1)</li>
    <li>트럼프 카드를 섞어 적 덱을 만들고, 왼쪽부터 4장을 앞면으로 놓습니다.</li></ol>
    <h3>난이도</h3>
    <table><tr><th>난이도</th><th>적 덱</th></tr><tr><td>루키 (Rookie)</td><td>킹과 조커 제거 — 48장</td></tr><tr><td>베테랑 (Veteran)</td><td>조커 제거 — 52장</td></tr><tr><td>엘리트 (Elite)</td><td>전체 덱 — 54장</td></tr></table>
    <p>선택 사항: 한 슈트를 통째로 빼서 게임을 짧게 할 수 있습니다.</p>
    <h3>턴 진행</h3>
    <ol><li><b>주사위 굴리기</b> — 주사위 5개를 굴립니다.</li>
    <li><b>행동</b> — 아래를 원하는 순서로, 원하는 만큼 합니다.<ul>
      <li>우주선·조종사·AI 코어 능력 사용</li><li>무기 발사</li>
      <li>사용하지 않은 주사위 1개를 버리고, 다른 사용하지 않은 주사위를 +1 또는 −1 (반복 가능)</li></ul></li>
    <li><b>피해 판정</b> — 피해 주사위가 놓인 슬롯의 적에게 피해를 줍니다.</li>
    <li><b>이동과 피해</b> — 살아남은 적을 왼쪽으로 붙이고, 살아남은 적 하나당 1 피해를 받습니다(엘리트 2, 보스 3). 적이 하나도 남지 않았다면 체력 1 회복!</li>
    <li><b>보충</b> — 왼쪽부터 빈 슬롯을 적 카드로 채웁니다.</li>
    <li><b>초기화</b> — 사용한 카드 능력을 초기화합니다.</li></ol>
    <p><b>주사위는 다음 턴으로 넘어가지 않습니다.</b> 쓰지 않은 주사위는 턴이 끝나면 사라집니다.</p>
    <h3>피해와 처치</h3>
    <p>적의 체력은 카드 값입니다 — 에이스 1, 숫자 카드는 그 숫자, 그림 카드(J·Q·K)와 조커는 10.</p>
    <p>적을 처치하려면 그 슬롯에 놓인 <b>피해 주사위의 합이 적의 체력과 정확히 같아야</b> 합니다. 초과 피해로는 처치되지 않습니다(조종사 슈트 보너스 예외). 처치하지 못한 적은 다음 턴에 다시 체력이 가득 찬 상태로 돌아옵니다.</p>
    <p>피해가 6을 넘으면 여분 주사위로 표현합니다(예: 8 = ⚅ + ⚁). 피해는 0이나 음수가 될 수도 있으며, 음수 피해는 적 아래쪽(빨간 칸)에 놓아 합계에서 뺍니다. 빈 슬롯도 대상으로 지정할 수 있지만 그 피해는 사라집니다.</p>
    <h3>무기 읽는 법</h3>
    <p>무기 카드에는 세 가지 속성이 있습니다.</p>
    <ul><li><b>✸ 피해</b>: <code>입력 → 출력</code> 식. 미사용 주사위 1개(X)를 소비해 식에 따라 바꾼 값을 피해로 놓습니다.<br>예) <code>X → X</code>: 굴린 값 그대로 · <code>X → X − 2</code>: 2를 뺌 · <code>X → 대상 값 − X</code>: 대상 10에 주사위 2를 쓰면 피해 8.</li>
    <li><b>◎ 대상</b>: 한 번 발사할 때 맞히는 슬롯. 여러 슬롯을 맞히면 <b>같은 피해가 각 슬롯에 모두</b> 들어갑니다(두 슬롯 사이에 주사위를 놓는 것과 같음).</li>
    <li><b>⁂ 발사 횟수</b>: 그 무기로 피해를 만들 수 있는 횟수. ∞는 무제한, 숫자는 턴마다 그 횟수까지(턴 종료 시 초기화).</li></ul>
    <table><tr><th>무기</th><th>피해</th><th>대상</th><th>횟수</th></tr>
    ${D.WEAPONS.map(w => `<tr><td>${w.ko}<br><small>${w.en}</small></td><td>${w.formula}</td><td>${w.targetText}</td><td>${w.shots === Infinity ? '∞' : w.shots}</td></tr>`).join('')}</table>
    <h3>엘리트와 보스</h3>
    <p><b>엘리트</b>: 그림 카드(J·Q·K)가 나오면 카드 1장을 더 뽑아 그 아래에 둡니다. 두 카드의 합이 체력이며, 살아남으면 2 피해를 줍니다. 처치하면 두 장 모두 버립니다. 추가로 뽑은 카드가 그림 카드여도 더 뽑지 않습니다. 덱에 카드가 없어 추가로 못 뽑으면 체력 10의 일반 적이 됩니다.</p>
    <p><b>보스</b>: 조커가 나오면 카드 2장을 더 뽑아 아래에 둡니다. 세 카드의 합이 체력이며, 살아남으면 3 피해를 줍니다. 보스에게는 슈트가 없습니다.</p>
    <p>능력으로 카드가 다른 슬롯으로 옮겨지면, 남은 한 장은 더 이상 엘리트가 아니며, 두 장이 겹친 슬롯은 엘리트가 됩니다.</p>
    <h3>AI 코어와 확률(P)</h3>
    <p>확률 주사위는 0~6 사이입니다. 0이 되면 옆에 보관했다가 다시 1 이상이 되면 돌아옵니다. 주로 미사용 주사위를 소비해 충전합니다. <b>투하(Jettison)</b>는 AI 코어(와 카운터)를 게임에서 제거하고 효과를 얻는 1회용 능력입니다.</p>
    <ul>${D.CORES.map(c => `<li><b>${c.ko}</b> (시작 P=${c.setup}): ${c.abilities.map(a => a.text).join(' / ')}</li>`).join('')}</ul>
    <h3>우주선과 조종사</h3>
    <ul>${D.SHIPS.map(s => `<li><b>${s.ko}</b> (체력 ${s.hp}): ${s.text}</li>`).join('')}</ul>
    <ul>${D.PILOTS.map(p => `<li><b>${p.ko}</b> ${sym(p.suit)}: ${p.text}</li>`).join('')}</ul>
    <p><b>슈트 보너스</b>(게임당 1회): 조종사 카드의 슈트와 같은 적을, 체력 <b>이상</b>의 피해로 처치할 수 있습니다. 초과 피해가 통하는 유일한 경우입니다. (턴 종료 시 조건이 맞으면 게임이 물어봅니다.)</p>
    <h3>승리와 패배</h3>
    <p>체력이 0이 되면 패배합니다. 적 덱이 빈 상태에서 마지막 적을 처치하면 승리합니다. 패배 시 점수는 처치한 적 카드 1장당 1점입니다. (승리 점수는 원본에 없어서, 이 디지털판은 처치 카드·남은 체력·턴 수·난이도로 계산한 별도 점수를 보여줍니다.)</p>
    <h3>선택 규칙</h3>
    <ul><li><b>끝없는 진격 (Relentless Advance)</b>: 줄을 보충할 때마다 항상 새 적 4개를 추가하고, 필요하면 슬롯을 늘립니다.</li>
    <li><b>강점이 약점으로 (Strength to Weakness)</b>: 조종사 슈트 보너스를 없애고, 조종사와 같은 슈트의 적이 살아남으면 추가로 1 피해를 줍니다.</li></ul>
    <h3>아이콘</h3>
    <table><tr><td>⚙ (톱니)</td><td>능력 — 보통 턴당 1회</td></tr><tr><td>⚙∞</td><td>반복 능력 — 한 턴에 여러 번</td></tr><tr><td>⊘</td><td>투하 — AI 코어를 제거하고 발동</td></tr>
    <tr><td>방패 숫자</td><td>우주선 체력(시작값이자 최대값)</td></tr><tr><td>✸ / ◎ / ⁂</td><td>피해 / 대상 / 발사 횟수</td></tr><tr><td>X / P</td><td>아무 값의 주사위 / 확률 카운터</td></tr><tr><td>♠♥♦♣</td><td>조종사 슈트 (슈트 보너스)</td></tr></table>
    <h3>앱 조작 방법</h3>
    <ul><li>[주사위 굴리기] 버튼으로 5개를 굴립니다. 굴린 결과는 즉시 저장되어 새로고침으로 다시 굴릴 수 없습니다.</li>
    <li>주사위를 <b>무기 카드로 끌어다 놓거나</b>, 주사위를 누른 뒤 무기 카드를 누르면 발사 준비가 됩니다. 빛나는 슬롯을 눌러 대상을 고르고 [발사!].</li>
    <li>주사위를 <b>다른 주사위 위에</b> 놓으면 기본 ±1 조정, <b>AI 코어 위에</b> 놓으면 충전합니다. 하단 [±1 조정] 버튼으로도 할 수 있습니다.</li>
    <li>우주선·조종사·AI 코어 카드를 누르면 능력 버튼이 나옵니다. 쓸 수 없는 상황이면 버튼이 꺼집니다.</li>
    <li>적 카드를 누르면 체력·공격력·슈트·놓인 피해를 볼 수 있습니다. 슬롯 아래 숫자 <code>합계 / 체력</code>이 초록색이면 정확히 처치됩니다.</li>
    <li>모든 행동이 끝나면 [턴 종료].</li></ul>
    <h3>원본 대조 메모 (검증 목록)</h3>
    <div class="warnbox">규칙서에서 명확히 정하지 않은 부분은 아래처럼 처리했습니다. 자세한 내용은 프로젝트의 <code>VERIFICATION.md</code>를 보세요.<ul>
    <li>보조무기 발사 횟수는 '턴당'으로 처리 (매 턴 6단계에서 초기화되므로)</li>
    <li>여러 대상 무기는 같은 피해가 각 대상에 모두 적용</li>
    <li>굴린 주사위(풀)의 값은 조정해도 1~6을 벗어날 수 없음. 무기 출력(피해)은 0·음수·7 이상 가능</li>
    <li>버림 더미가 비었을 때 '버림 더미 맨 위 값'은 0</li>
    <li>엘리트를 처치하면 카드는 앞 카드부터 버림 더미에 올려, 맨 아래 카드가 버림 더미 맨 위가 됨</li>
    <li>추가 카드로 조커가 나오면 값 10의 카드로 취급(더 뽑지 않음)</li>
    <li>포큐파인으로 세 장 이상 겹친 슬롯(조커 없음)은 엘리트(2 피해)로 취급</li></ul></div>`;
  }

  // ---------- 카드 도감 ----------
  function buildCodex() {
    const box = $('#codex'); box.innerHTML = '';
    const sec = (title, items, mk) => { box.append(h('h3', null, title)); const g = h('div', { class: 'grid' }); items.forEach(it => g.append(mk(it))); box.append(g); };
    const item = (it, sub, text) => h('div', { class: 'item', onclick: () => { SFX.click(); modal([h('div', { class: 'mrow' }, cardImg(it.img), h('div', { class: 'mtext', html: `<h3>${it.ko}</h3><div class="en">${it.en}${it.id ? ' · ' + it.id : ''}</div>${text}` })), h('div', { class: 'mbtns' }, h('button', { class: 'mbtn', onclick: closeModal }, '닫기'))]); } },
      cardImg(it.img), h('b', null, it.ko), h('small', null, sub));
    sec('우주선 (SHIP)', D.SHIPS, s => item(s, `${s.en} · 체력 ${s.hp}`, `<div class="line"><span class="ico">♥</span>체력 ${s.hp}</div><div class="line"><span class="ico">⚙</span>${s.text}<div class="en">${s.textEn}</div></div>`));
    sec('조종사 (PILOT)', D.PILOTS, p => item(p, `${p.en} · ${D.SUITS[p.suit].sym}`, `<div class="line"><span class="ico">⚙</span>${p.text}<div class="en">${p.textEn}</div></div><div class="line"><span class="ico">${D.SUITS[p.suit].sym}</span>슈트 보너스(게임당 1회): ${D.SUITS[p.suit].ko} 적을 값 이상의 피해로 처치</div>`));
    sec('주무기 (PRIMARY)', D.WEAPONS.filter(w => w.type === 'primary'), w => item(w, w.en, wtext(w)));
    sec('보조무기 (SECONDARY)', D.WEAPONS.filter(w => w.type === 'secondary'), w => item(w, w.en, wtext(w)));
    sec('AI 코어 (AI CORE)', D.CORES, c => item(c, `${c.en} · P${c.setup}`, `<div class="line"><span class="ico">P</span>시작값 ${c.setup}</div>` + c.abilities.map(a => `<div class="line">${a.text}</div>`).join('')));
    sec('참조 카드', [{ img: 'img/cards/R01_reference.jpg', ko: '턴 참조', en: 'Turn Reference' }], r => item(r, r.en, '<div class="line">1. 주사위 굴리기<br>2. 원하는 순서로: 능력 사용 / 무기 발사 / 주사위 1개 버려 다른 주사위 ±1(반복)<br>3. 피해 주사위가 놓인 슬롯의 적에게 피해<br>4. 살아남은 적 왼쪽 이동, 1장당 1 피해. 모두 처치했다면 체력 1 회복!<br>5. 왼쪽부터 빈 슬롯 채우기<br>6. 사용한 능력 초기화</div>'));
    box.append(h('h3', null, '적 (트럼프 카드)'));
    box.append(h('div', { class: 'doc', style: 'padding:0;background:none', html: '<p>에이스=1, 2~10=숫자, J·Q·K·조커=10.<br><b>일반 적</b>: 생존 시 1 피해 · <b>엘리트</b>(그림 카드+1장): 합계 체력, 생존 시 2 피해 · <b>보스</b>(조커+2장): 합계 체력, 생존 시 3 피해, 슈트 없음</p>' }));
  }
  function wtext(w) {
    return `<div class="line"><span class="ico">✸</span>피해: <b>${w.formula}</b></div><div class="line"><span class="ico">◎</span>대상: ${w.targetText}</div><div class="line"><span class="ico">⁂</span>발사: ${w.shots === Infinity ? '무제한 ∞' : '턴당 ' + w.shots + '회'}</div><div class="line">${w.type === 'primary' ? '주무기 (PRIMARY)' : '보조무기 (SECONDARY)'}</div>`;
  }

  // ---------- 설정 ----------
  function buildSettings() {
    const mute = $('#set-mute'), vol = $('#set-vol'), vibe = $('#set-vib'), sp = $('#set-speed'), wr = $('#set-warn');
    mute.checked = !SET.sfx; vol.value = SET.vol; vibe.checked = SET.vib; sp.value = String(SET.speed); wr.checked = SET.warn;
    mute.onchange = () => { SET.sfx = !mute.checked; saveSettings(); SFX.click(); };
    vol.oninput = () => { SET.vol = +vol.value; saveSettings(); }; vol.onchange = () => SFX.laser();

    vibe.onchange = () => { SET.vib = vibe.checked; saveSettings(); vib(30); };
    sp.onchange = () => { SET.speed = +sp.value; saveSettings(); };
    wr.onchange = () => { SET.warn = wr.checked; saveSettings(); };
    $('#set-tut').onclick = () => startTutorialGame();
    $('#set-del').onclick = () => confirmBox('저장 삭제', '저장된 진행 중 게임을 삭제할까요?', '삭제', () => { LS.removeItem(SAVE_KEY); toast('삭제했습니다.', true); }, true);
  }

  // ---------- 실전 튜토리얼 (실제 화면을 짚어 가며 안내) ----------
  const Tutorial = (() => {
    const STEPS = [
      { sel: '.enemy-zone', t: '① 적 함대', b: '위쪽 줄이 적입니다. 각 카드 오른쪽 아래 <b>동그라미 숫자가 적의 체력</b>, 왼쪽 아래 붉은 표시는 살아남았을 때 주는 피해입니다. 왼쪽은 적 덱, 오른쪽은 버린 카드 더미예요.' },
      { sel: '.player-zone', t: '② 내 전투기', b: '윗줄: <b>우주선</b>(선체 체력·능력), <b>조종사</b>(적 배치 조작), <b>AI 코어</b>(확률 P). 아랫줄: <b>주무기 1 + 보조무기 2</b>. 카드를 누르면 한글 설명과 능력 버튼이 나옵니다.' },
      { sel: '#btn-main', t: '③ 주사위 굴리기', b: '아래 버튼을 눌러 주사위 5개를 굴려 보세요.', short: '아래 <b>[주사위 굴리기]</b>를 눌러 보세요', wait: 'roll' },
      { sel: '#tray', t: '④ 내 주사위', b: '이 주사위들이 이번 턴의 탄약입니다. 무기에 넣어 피해를 만들고, 쓴 주사위는 흐려집니다. <b>남은 주사위는 다음 턴으로 넘어가지 않아요.</b>' },
      { sel: '.pc[data-role=weapon]', t: '⑤ 무기 발사', b: '주사위 하나를 <b>주무기 카드로 끌어다 놓으세요</b> (또는 주사위를 누르고 무기 카드 누르기). 그다음 빛나는 <b>적 슬롯을 누르고 [발사!]</b>. 적 체력과 같은 눈의 주사위가 있으면 그 적을 노리세요!', short: '주사위를 <b>주무기 카드</b>로 끌어다 놓기 → 빛나는 <b>적</b> 누르기 → <b>[발사!]</b>', wait: 'fire' },
      { sel: '#slots', t: '⑥ 피해 확인', b: '적 아래에 피해가 놓였습니다. <b>합계 / 체력</b>이 <b style="color:#5dfc9a">초록색</b>이면 턴이 끝날 때 처치됩니다. 합계가 체력보다 크거나 작으면 처치되지 않아요.' },
      { sel: '#btn-nudge', t: '⑦ ±1 조정', b: '주사위 하나를 버려서 다른 주사위를 +1 또는 −1 할 수 있어요(몇 번이든). 주사위를 <b>다른 주사위 위로 끌어다 놓아도</b> 됩니다.' },
      { sel: '.pc[data-role=ship]', t: '⑧ 카드 능력', b: '우주선·조종사·AI 코어 카드를 누르면 능력 버튼이 나옵니다. 대부분 <b>턴당 1회</b>이고, 쓸 수 없으면 버튼이 꺼져 있어요. 주사위를 <b>AI 코어로 끌면</b> 확률(P)이 충전됩니다.' },
      { sel: '#btn-main', t: '⑨ 턴 종료', b: '행동을 마쳤으면 <b>[턴 종료]</b>를 누르세요. 피해 판정 → 살아남은 적의 공격 → 새 적 보충 순서로 진행됩니다.', short: '다 쐈으면 아래 <b>[턴 종료]</b>를 눌러 보세요', wait: 'end' },
      { sel: '.hud-item.hp', t: '⑩ 적의 반격', b: '살아남은 적이 공격해 <b>선체 체력</b>이 줄었습니다(일반 1, 엘리트 2, 보스 3). 적을 모두 처치한 턴에는 1 회복! 체력이 0이 되면 패배합니다.', short: '살아남은 적의 <b>반격</b>을 지켜보세요…', wait: 'newturn' },
      { sel: '#btn-help', t: '끝! 이제 실전입니다', b: '언제든 아래 <b>[가이드]</b> 버튼이나 왼쪽 위 메뉴의 <b>초보자 가이드</b>로 규칙을 다시 볼 수 있어요. 적 덱을 모두 격파하세요!' }
    ];
    let k = -1, timer = null;
    const el = () => $('#coach'), hole = () => $('#coach-hole'), box = () => $('#coach-box');
    function place() {
      if (k < 0) return; const st = STEPS[k]; const t = document.querySelector(st.sel);
      if (!t || !t.offsetParent) { hole().style.opacity = 0; return; }
      const r = t.getBoundingClientRect(), pad = 6;
      Object.assign(hole().style, { opacity: 1, left: (r.left - pad) + 'px', top: (r.top - pad) + 'px', width: (r.width + pad * 2) + 'px', height: (r.height + pad * 2) + 'px' });
      const b = box(); const bh = b.offsetHeight || 150; const vh = innerHeight;
      let top;
      if (st.wait) top = 6; // 직접 해 보는 단계: 화면 맨 위(체력 표시줄 위)에 작게 붙여서 조작을 가리지 않음
      else { top = r.bottom + 14; if (top + bh > vh - 8) top = r.top - bh - 14; if (top < 8) top = Math.max(8, vh / 2 - bh / 2); }
      b.style.top = top + 'px'; b.classList.toggle('dock', !!st.wait);
      if (innerWidth > 560) { b.style.left = Math.max(12, Math.min(innerWidth - 452, r.left + r.width / 2 - 220)) + 'px'; b.style.right = 'auto'; b.style.width = '440px'; } else { b.style.left = '12px'; b.style.right = '12px'; b.style.width = 'auto'; }
    }
    function show(i) {
      k = i; if (k >= STEPS.length) return finish();
      const st = STEPS[k]; SFX.tutorial();
      box().innerHTML = '';
      if (st.wait) {
        box().append(h('div', { class: 'dockrow' }, h('p', { html: `<b style="color:var(--acc2)">${k + 1}/${STEPS.length}</b> ${st.short}` }),
          h('button', { class: 'sbtn', onclick: () => show(k + 1) }, '건너뛰기')));
        el().classList.add('on'); requestAnimationFrame(place); return;
      }
      box().append(h('h4', null, st.t), h('p', { html: st.b }), h('div', { class: 'cb' }, h('small', null, `${k + 1} / ${STEPS.length}`),
        st.wait ? h('span', { class: 'wait' }, '직접 해 보세요') : null,
        h('button', { class: 'sbtn', onclick: finish }, '그만 보기'),
        h('button', { class: 'sbtn ' + (st.wait ? '' : 'go'), onclick: () => show(k + 1) }, st.wait ? '건너뛰기' : (k === STEPS.length - 1 ? '시작!' : '다음'))));
      el().classList.add('on'); requestAnimationFrame(place);
    }
    function start() { if (!G) return; closeModal(); show(0); clearInterval(timer); timer = setInterval(place, 350); }
    function finish() { k = -1; el().classList.remove('on'); clearInterval(timer); }
    function event(name) { if (k >= 0 && STEPS[k].wait === name) setTimeout(() => show(k + 1), name === 'roll' ? 200 : 450); }
    addEventListener('resize', () => place());
    return { start, finish, event, active: () => k >= 0 };
  })();
  function startTutorialGame() {
    G = E.newGame({ ship: 'S01', pilot: 'P01', primary: 'W01', secondaries: ['W03', 'W04'], core: 'C01', difficulty: 'rookie', relentless: false, s2w: false, removeSuit: null });
    SFX.start(); enterGame(true); LS.setItem('d6sf_tut_seen', '1'); setTimeout(() => Tutorial.start(), 1300 * SET.speed);
  }

  // ---------- 초보자 가이드 ----------
  function buildGuide() {
    const die = (v, cls) => `<span class="gdie v${v} ${cls || ''}">${'<i></i>'.repeat(9)}</span>`;
    const enemy = (r, su, extra) => { const el = h('div', { class: 'genemy' }); el.append(cardFace({ r, s: su }));
      const v = r === 'A' ? 1 : typeof r === 'number' ? r : 10; el.append(h('span', { class: 'hpv' }, String(extra || v))); return el.outerHTML; };
    const chip = (v, multi) => v <= 0 ? `<span class="chip negv">${v}</span>` : v <= 6 ? `<span class="chip mini-die${multi ? ' multi' : ''}">${v}</span>` : [6, v - 6].map(x => `<span class="chip mini-die">${x}</span>`).join('');
    const card = (id, cls) => `<div class="gcard ${cls || ''}"><div class="card"><img src="${(D.ship(id) || D.pilot(id) || D.weapon(id) || D.core(id)).img}" alt=""></div></div>`;
    const icon = n => `<img class="gicon" src="img/icons/${n}.png" alt="">`;
    const arrow = '<svg class="garrow"><use href="#i-arrow"/></svg>';
    const btn = (t, c) => `<span class="gbtn ${c || ''}">${t}</span>`;
    const ok = '<svg class="check-ic" style="color:#5dfc9a"><use href="#i-check"/></svg>';
    const CH = [
      ['목표', '게임의 목표와 승리·패배', `
        <p>“숫자 군단”의 습격으로 모선이 파괴되었습니다. 남은 것은 당신의 전투기 한 대와 <b>주사위 5개</b>. 트럼프 카드로 된 <b>적 덱의 적을 모두 격파</b>하면 승리합니다.</p>
        <div class="gbox"><div class="grow">${card('S01', 'sm')}<div style="flex:1"><p style="margin:0"><b>승리</b> — 적 덱이 비어 있는 상태에서 마지막 적까지 처치<br><b>패배</b> — 우주선의 <b>선체 체력이 0</b>이 되면 즉시 패배<br><span class="gnote">선체 체력은 우주선 카드 왼쪽 아래 방패 숫자(${icon('shield')})로 시작하며, 그보다 많이 회복할 수 없습니다.</span></p></div></div></div>`],
      ['카드', '우주선 · 조종사 · 주무기 · 보조무기 · AI 코어', `
        <p>출격 전에 카드 6장을 고릅니다. 화면 아래쪽 판에 이렇게 놓입니다.</p>
        <div class="gbox"><div class="grow" style="justify-content:center">${card('S01', 'sm')}${card('P01', 'sm')}${card('C01', 'sm')}</div><div class="grow" style="justify-content:center;margin-top:8px">${card('W01', 'sm')}${card('W03', 'sm')}${card('W04', 'sm')}</div></div>
        <table><tr><th>카드</th><th>역할</th></tr>
        <tr><td><b>우주선</b> (SHIP)</td><td>시작·최대 <b>선체 체력</b>(방패 숫자)과 <b>주사위를 조작하는 능력</b>을 정합니다. 예) 스핀들러: 턴당 1회 주사위 하나를 +1/−1.</td></tr>
        <tr><td><b>조종사</b> (PILOT)</td><td><b>적의 배치를 바꾸는 능력</b>(턴당 1회)과 <b>슈트(무늬) 보너스</b>(게임당 1회)를 가집니다.</td></tr>
        <tr><td><b>주무기</b> (PRIMARY) 1장</td><td>주사위를 넣어 피해를 만드는 무기. 발사 횟수 <b>무제한(∞)</b>.</td></tr>
        <tr><td><b>보조무기</b> (SECONDARY) 2장</td><td>더 특별한 계산식을 가진 무기. 발사 횟수가 <b>턴마다 1~2회</b>로 정해져 있습니다.</td></tr>
        <tr><td><b>AI 코어</b> (AI CORE)</td><td><b>확률(P) 카운터</b>(0~6)를 모아 주사위를 다시 굴리거나 추가합니다. 한 번 버려서(투하) 강력한 효과를 낼 수도 있습니다.</td></tr></table>`],
      ['굴리기', '주사위 굴리는 방법', `
        <div class="gbox"><div class="grow">${btn('<svg class="ic"><use href="#i-dice"/></svg> 주사위 굴리기', 'big')}${arrow}<div>${die(5)}${die(2)}${die(6)}${die(3)}${die(1)}</div></div></div>
        <p>턴이 시작되면 화면 맨 아래 <b>[주사위 굴리기]</b>를 누릅니다. 주사위 5개가 초록 테이블 위로 약 2초 동안 굴러간 뒤 멈추고, 멈춘 눈이 이번 턴 결과입니다.</p>
        <ul><li>굴린 결과는 바로 저장됩니다. 새로고침해도 다시 굴릴 수 없어요.</li><li>이번 턴에 쓰지 않은 주사위는 <b>다음 턴으로 넘어가지 않고</b> 사라집니다.</li><li>우주선이 <b>아나크로니</b>라면 굴린 뒤 값 1짜리 임시 주사위가 하나 더 생깁니다.</li></ul>`],
      ['무기 사용', '주사위 값을 무기에 쓰는 방법', `
        <div class="gbox"><div class="gstep"><span class="n">1</span><div><b>주사위를 고릅니다</b><br>${die(4, 'sel')} 쓰고 싶은 주사위를 <b>무기 카드로 끌어다 놓거나</b>, 주사위를 누른 뒤 무기 카드를 누릅니다.</div></div>
        <div class="gstep"><span class="n">2</span><div><b>대상을 고릅니다</b><br>공격할 수 있는 적 슬롯이 <span style="color:var(--acc)">푸르게 빛납니다</span>. 눌러서 선택하면 붉은 테두리가 생깁니다.</div></div>
        <div class="gstep"><span class="n">3</span><div><b>발사</b><br>위쪽 안내줄에 계산된 피해가 미리 나옵니다. 맞으면 ${btn('발사!', 'go')}. 마음이 바뀌면 [취소].</div></div>
        <div class="gstep"><span class="n">4</span><div>쓴 주사위는 ${die(4, 'used')} 흐려지고 <b>“사용”</b> 표시가 붙습니다. 다시 쓸 수 없어요.</div></div></div>
        <p class="gnote">주사위를 <b>다른 주사위 위</b>에 놓으면 ±1 조정, <b>AI 코어 카드 위</b>에 놓으면 확률(P) 충전입니다.</p>`],
      ['공격력 계산', '무기별 공격력 계산과 카드 기호 읽기', `
        <p>무기 카드 아래쪽의 기호 세 줄을 읽으면 됩니다.</p>
        <div class="gbox"><div class="grow">${card('W02', '')}<div style="flex:1;min-width:180px">
          <p style="margin:0 0 6px">${icon('burst')} <b>피해 식</b> — <code>X → X − 2</code><br><span class="gnote">X = 넣은 주사위 눈. 화살표 오른쪽이 실제로 놓이는 피해.</span></p>
          <p style="margin:0 0 6px">${icon('target')} <b>대상</b> — Any 1 or 2 enemies = 아무 적 1~2개</p>
          <p style="margin:0">${icon('shots')} <b>발사 횟수</b> — ${icon('inf')} 무제한 / 숫자 = 턴당 횟수</p></div></div></div>
        <table class="gtable"><tr><th>무기</th><th>계산</th><th>예시</th></tr>
        <tr><td>이퀄라이저 어레이</td><td>X → X</td><td>${die(5)} → 피해 5</td></tr>
        <tr><td>서브트랙티브 레이저</td><td>X → X − 2</td><td>${die(6)} → 4 / ${die(1)} → −1</td></tr>
        <tr><td>플로어 보텍스</td><td>대상 중 가장 낮은 값</td><td>적 3과 9 → 둘 다 피해 3</td></tr>
        <tr><td>렐러티비티 레이</td><td>X − 대상 수</td><td>${die(6)}로 적 3개 → 각각 3</td></tr>
        <tr><td>X2 미사일</td><td>X + X</td><td>${die(4)} → 피해 8</td></tr>
        <tr><td>모듈러스 캐논</td><td>X → X (인접 2개)</td><td>${die(3)} → 이웃한 두 적에 3씩</td></tr>
        <tr><td>인버스 봄</td><td>대상 값 − X</td><td>적 10에 ${die(2)} → 피해 8</td></tr>
        <tr><td>리커전 드릴</td><td>X + 버림 더미 맨 위 값</td><td>${die(3)} + 버림 Q(10) → 13</td></tr>
        <tr><td>모노미얼 코일</td><td>버림 더미 맨 위 값</td><td>버림 7 → 이웃한 두 적에 7씩</td></tr>
        <tr><td>코에피션트 블래스터</td><td>무료 → 1</td><td>주사위 없이 두 적에 1씩</td></tr></table>
        <h4>카드 영문 기호 한글 풀이</h4>
        <table class="gtable">
        <tr><td>${icon('burst')}</td><td><b>피해</b> (입력 → 출력)</td></tr><tr><td>${icon('target')}</td><td><b>대상</b> — 한 번 발사로 맞히는 슬롯</td></tr>
        <tr><td>${icon('shots')}</td><td><b>발사 횟수</b></td></tr><tr><td>${icon('xbox')}</td><td><b>X</b> — 아무 값의 주사위 1개</td></tr><tr><td>${icon('inf')}</td><td><b>무제한</b></td></tr>
        <tr><td>${icon('gear')}</td><td><b>능력</b> — 보통 턴당 1회</td></tr><tr><td>${icon('infgear')}</td><td><b>반복 능력</b> — 한 턴에 여러 번</td></tr>
        <tr><td>${icon('jettison')}</td><td><b>투하</b> — AI 코어를 버리고 1회 발동</td></tr><tr><td>${icon('shield')}</td><td><b>선체 체력</b> (시작·최대값)</td></tr></table>
        <table><tr><th>영문</th><th>뜻</th></tr>
        <tr><td>Any 1 enemy / Any 2 enemies</td><td>아무 적 1개 / 아무 적 2개</td></tr><tr><td>Any 1 or 2 enemies</td><td>아무 적 1개 또는 2개</td></tr>
        <tr><td>2 adjacent enemies</td><td>바로 옆에 붙은 적 2개</td></tr><tr><td>2 non-adjacent enemies</td><td>붙어 있지 않은 적 2개</td></tr>
        <tr><td>Up to 4 enemies</td><td>적 최대 4개</td></tr><tr><td>Leftmost enemy</td><td>가장 왼쪽 적</td></tr>
        <tr><td>Target value / target count</td><td>대상의 체력 / 고른 대상의 수</td></tr><tr><td>value of top enemy discard</td><td>적 버림 더미 맨 위 카드의 값</td></tr>
        <tr><td>value of lowest target</td><td>대상 중 가장 낮은 체력</td></tr><tr><td>Free</td><td>주사위 없이 사용</td></tr>
        <tr><td>P / SETUP = 3</td><td>확률 카운터 / 시작값 3</td></tr><tr><td>unspent dice</td><td>아직 쓰지 않은 주사위</td></tr>
        <tr><td>faceup enemies / draw deck</td><td>펼쳐진 적들 / 적 덱</td></tr><tr><td>PRIMARY / SECONDARY</td><td>주무기 / 보조무기</td></tr></table>`],
      ['피해 배치', '적에게 피해를 배치하는 방법', `
        <div class="gbox"><div class="grow">${enemy(7, 'H')}<div><div>${chip(4)}${chip(3)}</div><div class="gsum ok">7 / 7 ${ok}</div></div></div></div>
        <ul><li>발사한 피해는 적 카드 <b>바로 아래</b>에 작은 붉은 주사위로 놓입니다. 한 적에 여러 번 쏘면 <b>모두 더해집니다</b>.</li>
        <li><b>여러 적을 맞히는 무기</b>는 계산된 같은 피해가 <b>각 대상에 모두</b> 들어갑니다(노란 점선 테두리 표시).</li>
        <li>피해가 <b>6을 넘으면</b> 여분 주사위로 나누어 보여줍니다: 8 = ${chip(8)}</li>
        <li>피해가 <b>0이나 음수</b>가 되면 적 아래 붉은 칸에 놓이고, 합계에서 뺍니다: ${chip(-1)}</li>
        <li>빈 슬롯도 겨눌 수 있지만 그 피해는 사라집니다.</li>
        <li>피해 판정은 <b>턴 종료</b> 때 한 번에 합니다. 그 전까지는 계속 더 쌓을 수 있어요.</li></ul>`],
      ['정확히 처치', '적의 체력을 정확히 맞추는 방법 — 단계별 예시', `
        <p>가장 중요한 규칙: <b>피해의 합이 적 체력과 정확히 같아야</b> 처치됩니다. 많아도, 적어도 안 됩니다.</p>
        <div class="gbox"><h4 style="margin-top:0">예시: 체력 10인 적에게 주사위 2로 8 피해 만들기</h4>
        <div class="gstep"><span class="n">1</span><div>가장 왼쪽 슬롯에 <b>10♣</b> 적이 있고, 주사위는 ${die(2)}${die(2)}${die(5)}${die(6)}${die(3)} 입니다.<div class="grow" style="margin-top:6px">${enemy(10, 'C')}</div></div></div>
        <div class="gstep"><span class="n">2</span><div>보조무기 <b>인버스 봄</b>(대상 값 − X, 가장 왼쪽 적)에 첫 번째 ${die(2, 'sel')}를 끌어다 놓습니다.<div class="grow" style="margin-top:6px">${card('W05', 'sm')}<div class="gsum">10 − 2 = 8</div></div></div></div>
        <div class="gstep"><span class="n">3</span><div>대상(10♣)을 누르고 [발사!]. 피해 8이 6 + 2 두 개의 피해 주사위로 놓입니다.<div class="grow" style="margin-top:6px">${enemy(10, 'C')}<div><div>${chip(8)}</div><div class="gsum bad">8 / 10</div></div></div><span class="gnote">아직 2가 모자라서 주황색입니다. 이대로 턴을 끝내면 처치되지 않아요.</span></div></div>
        <div class="gstep"><span class="n">4</span><div>남은 ${die(2, 'sel')}를 <b>이퀄라이저 어레이</b>(X → X)에 넣어 같은 적에게 피해 2를 더합니다.<div class="grow" style="margin-top:6px">${enemy(10, 'C')}<div><div>${chip(6)}${chip(2)}${chip(2)}</div><div class="gsum ok">10 / 10 ${ok}</div></div></div></div></div>
        <div class="gstep"><span class="n">5</span><div>합계가 <b style="color:#5dfc9a">초록색</b>이 되었습니다. ${btn('턴 종료', 'end')}를 누르면 10♣이 폭발하며 버림 더미로 갑니다.</div></div></div>
        <div class="gbox"><h4 style="margin-top:0">딱 1이 모자랄 때: ±1 조정</h4>
        <p style="margin:0">체력 6인 적에게 쓸 주사위가 ${die(5)}뿐이라면, 쓰지 않을 ${die(2)}를 ${die(5)} 위로 끌어다 놓고 <b>+1</b>을 고르세요. ${die(5)}가 ${die(6)}이 되고 ${die(2)}는 버려집니다. 이제 ${die(6)}을 이퀄라이저에 넣으면 <span class="gsum ok">6 / 6 ${ok}</span>. (주사위 눈은 1~6 사이에서만 바꿀 수 있어요.)</p></div>`],
      ['적의 공격', '적의 공격과 체력 감소', `
        <p>턴 종료 때 처치되지 않고 <b>살아남은 적</b>은 왼쪽으로 붙은 뒤, 하나씩 당신의 우주선을 공격합니다.</p>
        <table><tr><th>적</th><th>살아남으면 주는 피해</th></tr><tr><td>일반 적 (숫자·에이스 카드)</td><td><b>1</b></td></tr><tr><td><b style="color:#ffd166">엘리트</b></td><td><b>2</b></td></tr><tr><td><b style="color:#ff5468">보스</b></td><td><b>3</b></td></tr></table>
        <div class="gbox"><b>적 기체 카드 읽기</b> — 왼쪽 위 붉은 칩 = <b>카드 값</b>(에이스 1, 숫자 그대로, J·Q·K·조커는 10, 작은 숫자는 실제 값), 오른쪽 위 육각 문장 = <b>편대 문양</b>(♠♥♦♣ — 조종사 슈트 보너스에 쓰임), 금색 테두리 = 그림 카드(지휘기·기함), 붉은 테두리 = 조커(적 모함). 오른쪽 아래 동그라미 = 그 적 묶음의 <b>체력 합계</b>.</div>
        <ul><li>적 카드 왼쪽 아래의 <span class="atk" style="position:static;display:inline-flex;transform:none"><svg><use href="#i-atk"/></svg>2</span> 표시가 그 적의 공격력입니다.</li>
        <li>적 함대 판 오른쪽 위의 <b>“생존 시 받을 피해”</b>는 지금 아무도 처치하지 못했을 때 받을 총 피해입니다.</li>
        <li>그 턴에 적을 <b>하나도 남기지 않으면</b> 선체 체력 <b>1 회복</b>(최대치 초과 불가).</li>
        <li>그 뒤 왼쪽부터 빈 슬롯에 새 적이 채워집니다.</li></ul>`],
      ['엘리트·보스', '엘리트 적과 보스 적의 차이', `
        <div class="gbox"><div class="grow"><div class="genemy">${cardFace({ r: 'Q', s: 'D' }).outerHTML}<span class="hpv">15</span></div><div style="flex:1"><b style="color:#ffd166">엘리트</b> — 그림 카드(J·Q·K)가 나오면 카드 1장을 더 뽑아 그 밑에 둡니다. <b>체력 = 두 카드 합</b> (그림 카드는 10). 예: Q + 5 = 15. 살아남으면 <b>2 피해</b>. 처치하면 두 장 모두 버립니다.</div></div></div>
        <div class="gbox"><div class="grow"><div class="genemy">${cardFace({ r: 'JK', s: null }).outerHTML}<span class="hpv">18</span></div><div style="flex:1"><b style="color:#ff5468">보스</b> — 조커가 나오면 카드 2장을 더 뽑아 밑에 둡니다. <b>체력 = 세 카드 합</b> (조커는 10). 예: 조커 + 5 + 3 = 18. 살아남으면 <b>3 피해</b>. 보스에게는 슈트(무늬)가 없습니다. 조커는 엘리트 난이도에만 들어 있어요.</div></div></div>
        <p class="gnote">보스도 계산은 같습니다. 체력 18이면 피해 합이 정확히 18이 되어야 합니다 (예: X2 미사일 6+6 = 12, 이퀄라이저 6 → 18).</p>`],
      ['AI 코어', 'AI 코어와 확률(P) 주사위', `
        <div class="gbox"><div class="grow">${card('C01', 'sm')}${card('C02', 'sm')}<div style="flex:1;min-width:170px"><p style="margin:0">AI 코어 위의 <b>푸른 숫자 = 확률 P</b> (0~6). 확률 엔진은 3, 양자 주판은 1에서 시작합니다. 0이 되면 옆에 보관했다가 1 이상이 되면 돌아옵니다.</p></div></div></div>
        <table class="gtable"><tr><td>${icon('infgear')}</td><td><b>충전</b> (두 코어 공통, 반복): 쓰지 않은 주사위 1개를 버리면(값 상관없음) P +1. 주사위를 AI 코어 카드로 끌어다 놓으면 됩니다.</td></tr>
        <tr><td>${icon('infgear')}</td><td><b>확률 엔진</b>: P −1 → 쓰지 않은 주사위를 원하는 만큼 다시 굴림 (반복)</td></tr>
        <tr><td>${icon('infgear')}</td><td><b>양자 주판</b>: P −X → 값 X 주사위 1개를 이번 턴 풀에 추가 (반복)</td></tr>
        <tr><td>${icon('jettison')}</td><td><b>투하</b> (게임당 1회): AI 코어를 게임에서 영구히 버리고 — 확률 엔진: 펼쳐진 적을 모두 적 덱에 섞어 넣음 / 양자 주판: 선체 체력을 최대치까지 회복</td></tr></table>`],
      ['특수 능력', '조종사와 우주선의 특수 능력', `
        <p>카드 왼쪽 아래 ${icon('gear')} 톱니 표시는 <b>턴당 1회</b> 능력입니다. 카드를 누르면 [능력 사용] 버튼이 나오고, 쓸 수 없는 상황이면 버튼이 꺼집니다. 쓰고 나면 카드가 회색 + “사용함” 도장이 찍히고 다음 턴에 초기화됩니다.</p>
        <table><tr><th>우주선</th><th>능력</th></tr>${D.SHIPS.map(x => `<tr><td>${x.ko} (체력 ${x.hp})</td><td>${x.text}</td></tr>`).join('')}</table>
        <table><tr><th>조종사</th><th>능력</th></tr>${D.PILOTS.map(x => `<tr><td>${x.ko} ${D.SUITS[x.suit].sym}</td><td>${x.text}</td></tr>`).join('')}</table>
        <div class="gbox"><b>슈트 보너스</b> (게임당 1회) — 조종사 카드의 무늬(♠♥♦♣)와 같은 적은, 피해가 체력보다 <b>많아도</b> 처치할 수 있습니다. 초과 피해가 통하는 유일한 경우예요. 턴 종료 때 조건이 맞으면 게임이 사용할지 물어봅니다.</div>`],
      ['턴 순서', '한 턴의 진행 순서', `
        <div class="grow" style="justify-content:center"><div class="gcard" style="width:170px"><div class="card"><img src="img/cards/R01_reference.jpg" alt=""></div></div></div>
        <ol><li><b>주사위 굴리기</b> — ${btn('<svg class="ic"><use href="#i-dice"/></svg> 주사위 굴리기', 'big')}</li>
        <li><b>원하는 순서로 행동</b><br>· 우주선·조종사·AI 코어 능력 사용<br>· 무기 발사<br>· 쓰지 않은 주사위 1개를 버려 다른 주사위 ±1 (반복 가능) ${btn('±1 조정')}</li>
        <li><b>피해 판정</b> — 피해가 놓인 슬롯의 적: 합 = 체력이면 처치 ${btn('턴 종료', 'end')}</li>
        <li><b>이동과 피해</b> — 살아남은 적을 왼쪽으로 붙이고, 1장당 1 피해(엘리트 2, 보스 3). 모두 처치했다면 체력 1 회복</li>
        <li><b>보충</b> — 왼쪽부터 빈 슬롯을 적 덱에서 채움</li>
        <li><b>초기화</b> — 사용한 능력과 무기 발사 횟수 초기화</li></ol>`],
      ['난이도', '난이도와 선택 규칙', `
        <table><tr><th>난이도</th><th>적 덱</th><th>추천</th></tr>
        <tr><td><b>루키</b></td><td>킹·조커 제거 (48장)</td><td>처음 하는 분</td></tr><tr><td><b>베테랑</b></td><td>조커 제거 (52장)</td><td>규칙에 익숙해지면</td></tr><tr><td><b>엘리트</b></td><td>전체 54장 (보스 등장)</td><td>도전</td></tr></table>
        <ul><li><b>짧은 게임</b>: 한 무늬를 통째로 빼서 덱을 줄입니다.</li>
        <li><b>끝없는 진격</b>: 보충할 때마다 항상 새 적 4개가 추가되어 줄이 4칸보다 길어질 수 있습니다.</li>
        <li><b>강점이 약점으로</b>: 슈트 보너스가 없어지고, 조종사와 같은 무늬의 적이 살아남으면 1 피해를 더 줍니다.</li></ul>`],
      ['실전 예시', '실제 전투 한 턴 따라 하기', `
        <p>구성: 이퀄라이저 어레이 / X2 미사일 / 모듈러스 캐논. 적: <b>7♥ · 3♠ · 엘리트 Q♦+5♣(15) · 2♣</b></p>
        <div class="gbox"><div class="grow" style="justify-content:center">${enemy(7, 'H')}${enemy(3, 'S')}<div class="genemy">${cardFace({ r: 'Q', s: 'D' }).outerHTML}<span class="hpv">15</span></div>${enemy(2, 'C')}</div>
        <p class="gsum" style="text-align:center">생존 시 받을 피해: 1 + 1 + 2 + 1 = 5</p>
        <div class="gstep"><span class="n">1</span><div>굴린 결과 ${die(6)}${die(5)}${die(3)}${die(2)}${die(1)}</div></div>
        <div class="gstep"><span class="n">2</span><div><b>모듈러스 캐논</b>(인접 2개)에 ${die(3, 'sel')} → 1번(7♥)·2번(3♠)에 3씩.<br>3♠은 <span class="gsum ok">3 / 3 ${ok}</span>, 7♥은 <span class="gsum bad">3 / 7</span></div></div>
        <div class="gstep"><span class="n">3</span><div>7♥에 4가 더 필요한데 4가 없습니다. ${die(1, 'sel')}을 ${die(5)} 위로 끌어 <b>−1</b> → ${die(4)}. (1은 버려짐)</div></div>
        <div class="gstep"><span class="n">4</span><div><b>이퀄라이저</b>에 ${die(4, 'sel')} → 7♥에 4. <span class="gsum ok">7 / 7 ${ok}</span></div></div>
        <div class="gstep"><span class="n">5</span><div><b>이퀄라이저</b>에 ${die(2, 'sel')} → 2♣에 2. <span class="gsum ok">2 / 2 ${ok}</span></div></div>
        <div class="gstep"><span class="n">6</span><div>남은 ${die(6)}로는 엘리트(15)를 정확히 맞출 수 없습니다 (X2 미사일 6+6 = 12). 헛되이 쏘지 말고 <b>AI 코어로 끌어 P +1 충전</b>해 둡니다.</div></div>
        <div class="gstep"><span class="n">7</span><div>${btn('턴 종료', 'end')} → 7♥·3♠·2♣ 폭발! 엘리트가 1번 칸으로 이동해 <b>2 피해</b>를 주고, 빈 칸 3개에 새 적이 채워집니다.</div></div></div>
        <p class="gnote">요령: 체력과 같은 눈은 이퀄라이저로 바로, 큰 적은 X2 미사일·인버스 봄으로 크게 깎은 뒤 작은 주사위로 마무리, 애매한 주사위는 ±1 조정이나 AI 코어 충전에 쓰세요.</p>`]
    ];
    const nav = $('#guide-nav'), doc = $('#guide-doc');
    nav.innerHTML = CH.map((c, i) => `<a href="javascript:void 0" data-g="${i}">${i + 1}. ${c[0]}</a>`).join('');
    doc.innerHTML = `<div class="gbox" style="display:flex;gap:10px;align-items:center"><div style="flex:1"><b>처음이라면</b> 실제 화면을 짚어 가며 알려 주는 <b>실전 튜토리얼</b>을 해 보세요.</div><button class="sbtn go" id="g-tut">튜토리얼 시작</button></div>` +
      CH.map((c, i) => `<section id="g${i}"><h3><span class="num">${i + 1}</span>${c[1]}</h3>${c[2]}</section>`).join('') +
      `<p class="gnote" style="margin-top:24px">이 설명은 원본 D6 Starfighter 카드와 공식 규칙 문서를 기준으로 했습니다. 원본이 정하지 않은 세부 처리는 <b>전체 규칙</b> 화면 맨 아래 메모를 보세요.</p>`;
    $('#g-tut').onclick = () => startTutorialGame();
    const posOf = t => t.getBoundingClientRect().top - doc.getBoundingClientRect().top + doc.scrollTop;
    nav.querySelectorAll('a').forEach(a => a.onclick = () => { SFX.menu(); const t = $('#g' + a.dataset.g); doc.scrollTo({ top: posOf(t) - 6, behavior: 'smooth' }); });
    let lastCur = -1;
    doc.onscroll = () => { let cur = 0; CH.forEach((_, i) => { if (posOf($('#g' + i)) - 40 <= doc.scrollTop) cur = i; });
      if (cur === lastCur) return; lastCur = cur;
      nav.querySelectorAll('a').forEach((a, i) => { a.classList.toggle('on', i === cur); if (i === cur) nav.scrollTo({ left: a.offsetLeft - 40, behavior: 'smooth' }); }); };
    doc.scrollTop = 0; doc.onscroll();
  }

  // ---------- 시작 ----------
  show('menu');
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => {});
    // 새 버전이 설치되면 한 번 자동 새로고침 (예전 캐시 파일이 남아 있지 않도록)
    // 이미 예전 버전이 깔려 있던 경우에만, 그리고 메뉴 화면일 때만 새로고침 (첫 방문·게임 중에는 절대 새로고침하지 않음)
    const hadOld = !!navigator.serviceWorker.controller; let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadOld || reloaded || G || !$('#scr-menu').classList.contains('active')) return; reloaded = true; location.reload(); });
  }
  // 테스트용 핸들
  window.__d6 = { get G() { return G; }, set G(v) { G = v; }, renderAll, enterGame, E, D };
})();
