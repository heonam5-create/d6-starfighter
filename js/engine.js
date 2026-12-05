/* D6 Starfighter 한글판 — 규칙 엔진 (UI와 분리된 순수 로직) */
(function (root) {
  const D = (typeof module !== 'undefined' && module.exports) ? require('./data.js') : root.D6DATA;

  let RNG = Math.random;
  function setRng(f) { RNG = f || Math.random; }
  const d6 = () => 1 + Math.floor(RNG() * 6);

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(RNG() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // ---------- 카드 ----------
  const RANKS = ['A', 2, 3, 4, 5, 6, 7, 8, 9, 10, 'J', 'Q', 'K'];
  const isFace = c => c.r === 'J' || c.r === 'Q' || c.r === 'K';
  const isJoker = c => c.r === 'JK';
  function cardValue(c) { if (c.r === 'A') return 1; if (typeof c.r === 'number') return c.r; return 10; }
  function rankLabel(c) { return c.r === 'JK' ? '조커' : String(c.r); }

  function buildDeck(difficulty, removeSuit) {
    const deck = []; let id = 0;
    for (const s of ['S', 'H', 'D', 'C']) {
      if (removeSuit === s) continue;
      for (const r of RANKS) {
        if (r === 'K' && difficulty === 'rookie') continue;
        deck.push({ id: 'c' + (id++), r, s });
      }
    }
    if (difficulty === 'elite') { deck.push({ id: 'c' + (id++), r: 'JK', s: null, color: 'black' }); deck.push({ id: 'c' + (id++), r: 'JK', s: null, color: 'red' }); }
    return shuffle(deck);
  }

  // ---------- 적 스택 ----------
  function stackValue(st) { return st ? st.cards.reduce((a, c) => a + cardValue(c), 0) : 0; }
  function stackKind(st) {
    if (!st) return null;
    if (st.cards.some(isJoker) && st.cards.length >= 2) return 'boss';
    if (st.cards.length >= 2) return 'elite';
    return 'normal';
  }
  function stackSuit(st) {
    if (!st) return null;
    if (stackKind(st) === 'boss') return null; // 보스는 슈트가 없음
    return st.cards[0].s || null;
  }
  function stackAttack(st, state) {
    const k = stackKind(st); let dmg = k === 'boss' ? 3 : k === 'elite' ? 2 : 1;
    if (state.setup.s2w) { const ps = D.pilot(state.setup.pilot).suit; if (stackSuit(st) === ps) dmg += 1; }
    return dmg;
  }

  // 적 묶음(스택) = 하나의 적 객체. 고유 ID로 피해 주사위를 연결한다.
  function newStack(state, cards) { state.nextStack = (state.nextStack || 1); return { id: 's' + (state.nextStack++), cards }; }
  function ensureIds(state) { // 이전 버전 저장 데이터 호환: ID가 없는 적에게 ID 부여, 슬롯 기준 피해를 적 기준으로 변환
    state.nextStack = state.nextStack || 1;
    state.row.forEach(st => { if (st && !st.id) st.id = 's' + (state.nextStack++); });
    (state.placed || []).forEach(p => { if (!p.targets) p.targets = p.slots.map(i => state.row[i] ? { stack: state.row[i].id } : { empty: i }); });
  }
  function drawEnemy(state) {
    if (!state.deck.length) return null;
    const c = state.deck.pop(); const cards = [c];
    if (isFace(c) && state.deck.length >= 1) cards.push(state.deck.pop());
    else if (isJoker(c) && state.deck.length >= 2) { cards.push(state.deck.pop()); cards.push(state.deck.pop()); }
    const s = newStack(state, cards);
    const k = stackKind(s);
    state.events.push({ t: 'draw', kind: k });
    if (k === 'boss') state.events.push({ t: 'boss' });
    return s;
  }

  function refill(state) {
    if (state.setup.relentless) {
      // 선택 규칙 '끝없는 진격': 보충 때마다 항상 새 적 4개를 추가 (필요하면 슬롯 확장)
      const row = state.row.filter(Boolean);
      for (let i = 0; i < 4 && state.deck.length; i++) row.push(drawEnemy(state));
      while (row.length < 4) row.push(null);
      state.row = row;
    } else {
      while (state.row.length < 4) state.row.push(null);
      for (let i = 0; i < state.row.length; i++) if (!state.row[i] && state.deck.length) state.row[i] = drawEnemy(state);
    }
  }

  // ---------- 새 게임 ----------
  function newGame(setup) {
    const ship = D.ship(setup.ship), core = D.core(setup.core);
    const state = {
      v: 2, nextStack: 1, setup: Object.assign({ difficulty: 'veteran', removeSuit: null, relentless: false, s2w: false }, setup),
      hp: ship.hp, maxHp: ship.hp, turn: 1, phase: 'roll',
      deck: [], discard: [], row: [null, null, null, null],
      dice: [], placed: [], nextDie: 1,
      P: core.setup, coreActive: true,
      used: { ship: 0, pilot: 0, weapons: {}, suitBonus: false },
      stats: { cards: 0, enemies: 0, elites: 0, bosses: 0, dmgTaken: 0, healed: 0 },
      result: null, log: [], events: []
    };
    state.deck = buildDeck(state.setup.difficulty, state.setup.removeSuit);
    state.totalCards = state.deck.length;
    refill(state);
    log(state, `게임 시작 — ${D.DIFFICULTIES[state.setup.difficulty].ko} 난이도, 적 덱 ${state.totalCards}장`);
    return state;
  }

  function log(state, msg) { state.log.push({ turn: state.turn, msg }); if (state.log.length > 200) state.log.shift(); }
  const fail = err => ({ ok: false, err });
  const OK = { ok: true };

  // ---------- 주사위 ----------
  const dieById = (state, id) => state.dice.find(d => d.id === id);
  const unused = state => state.dice.filter(d => !d.used);
  function newDie(state, v, temp) { const d = { id: state.nextDie++, v, used: false, temp: !!temp }; state.dice.push(d); return d; }

  function roll(state) {
    if (state.phase !== 'roll') return fail('지금은 주사위를 굴릴 수 없습니다.');
    state.dice = []; state.placed = [];
    for (let i = 0; i < 5; i++) newDie(state, d6());
    state.events.push({ t: 'roll', ids: state.dice.map(d => d.id) });
    if (state.setup.ship === 'S04') { const d = newDie(state, 1, true); state.events.push({ t: 'tempdie', id: d.id }); log(state, '아나크로니: 값 1 임시 주사위 추가'); }
    state.phase = 'action';
    log(state, `${state.turn}턴 주사위: ${state.dice.map(d => d.v).join(', ')}`);
    return OK;
  }

  function needAction(state) { if (state.phase !== 'action') return 'action 단계가 아닙니다.'; return null; }
  function needUnused(state, id) { const d = dieById(state, id); if (!d) return [null, '주사위를 찾을 수 없습니다.']; if (d.used) return [null, '이미 사용한 주사위입니다.']; return [d, null]; }

  // 기본 규칙: 미사용 주사위 1개를 버려 다른 미사용 주사위를 ±1 (반복 가능)
  function nudge(state, srcId, tgtId, delta) {
    let e = needAction(state); if (e) return fail(e);
    if (srcId === tgtId) return fail('서로 다른 주사위를 골라야 합니다.');
    const [s, e1] = needUnused(state, srcId); if (e1) return fail(e1);
    const [t, e2] = needUnused(state, tgtId); if (e2) return fail(e2);
    if (delta !== 1 && delta !== -1) return fail('+1 또는 -1만 가능합니다.');
    const nv = t.v + delta; if (nv < 1 || nv > 6) return fail('주사위 눈은 1~6 사이여야 합니다.');
    s.used = true; s.spent = 'nudge'; t.v = nv;
    state.events.push({ t: 'nudge', src: s.id, id: t.id });
    log(state, `주사위 ${s.v} 버림 → 다른 주사위 ${delta > 0 ? '+1' : '-1'} (= ${nv})`);
    return OK;
  }

  // ---------- 우주선 능력 ----------
  function shipAbility(state, args) {
    let e = needAction(state); if (e) return fail(e);
    const sid = state.setup.ship;
    if (sid === 'S04') return fail('아나크로니의 능력은 자동으로 적용됩니다.');
    if (state.used.ship >= 1) return fail('우주선 능력은 턴당 1회입니다.');
    if (sid === 'S01') {
      const [d, er] = needUnused(state, args.die); if (er) return fail(er);
      const nv = d.v + (args.delta > 0 ? 1 : -1); if (nv < 1 || nv > 6) return fail('주사위 눈은 1~6 사이여야 합니다.');
      d.v = nv; state.events.push({ t: 'change', ids: [d.id] }); log(state, `스핀들러: 주사위 → ${nv}`);
    } else if (sid === 'S02') {
      const ids = args.dice || []; if (!ids.length) return fail('다시 굴릴 주사위를 1개 이상 고르세요.');
      for (const id of ids) { const [, er] = needUnused(state, id); if (er) return fail(er); }
      for (const id of ids) dieById(state, id).v = d6();
      state.events.push({ t: 'reroll', ids }); log(state, `로보덴트: 주사위 ${ids.length}개 다시 굴림`);
    } else if (sid === 'S03') {
      if (args.die === args.ref) return fail('서로 다른 주사위를 골라야 합니다.');
      const [d, er] = needUnused(state, args.die); if (er) return fail(er);
      const [r, er2] = needUnused(state, args.ref); if (er2) return fail(er2);
      d.v = r.v; state.events.push({ t: 'change', ids: [d.id] }); log(state, `트라이클로: 주사위 → ${r.v}`);
    }
    state.used.ship++;
    return OK;
  }

  // ---------- 조종사 능력 ----------
  function pilotAbility(state, args) {
    let e = needAction(state); if (e) return fail(e);
    ensureIds(state);
    if (state.used.pilot >= 1) return fail('조종사 능력은 턴당 1회입니다.');
    const pid = state.setup.pilot, row = state.row, n = row.length;
    const inRange = i => Number.isInteger(i) && i >= 0 && i < n;
    if (pid === 'P01') {
      const { a, b } = args; if (!inRange(a) || !inRange(b) || a === b) return fail('서로 다른 슬롯 2개를 고르세요.');
      if (!row[a] && !row[b]) return fail('적이 있는 슬롯을 골라야 합니다.');
      [row[a], row[b]] = [row[b], row[a]]; log(state, `틴 캔: ${a + 1}번 ↔ ${b + 1}번 슬롯 교환`);
    } else if (pid === 'P02') {
      const { from, card, to } = args;
      if (!inRange(from) || !inRange(to) || from === to) return fail('다른 슬롯을 고르세요.');
      const st = row[from]; if (!st) return fail('적이 없는 슬롯입니다.');
      const idx = st.cards.findIndex(c => c.id === card); if (idx < 0) return fail('카드를 찾을 수 없습니다.');
      if (!isFace(st.cards[idx])) return fail('그림 카드(J·Q·K)만 옮길 수 있습니다.');
      if (st.cards.length === 1 && !row[to]) {
        // 한 장짜리 적이 빈 슬롯으로 이동: 같은 적이 그대로 이동 (피해도 함께)
        row[to] = st; row[from] = null;
      } else {
        // 묶음에서 그림 카드만 빠져나감: 남은 카드는 원래 적(같은 ID·피해 유지)으로 남고, 2장 미만이면 엘리트 해제
        const [c] = st.cards.splice(idx, 1);
        if (!st.cards.length) { // 한 장짜리 적이 다른 적 앞으로 합쳐짐 → 그 적은 사라지고, 그 위의 피해도 함께 사라짐
          state.placed.forEach(p => { p.targets = p.targets.filter(t => t.stack !== st.id); });
          row[from] = null;
        }
        if (row[to]) row[to].cards.unshift(c); else row[to] = newStack(state, [c]);
      }
      log(state, `포큐파인: 그림 카드를 ${to + 1}번 슬롯 맨 앞으로 이동`);
    } else if (pid === 'P03') {
      const stacks = row.filter(Boolean);
      stacks.sort((x, y) => stackValue(y) - stackValue(x));
      for (let i = 0; i < n; i++) row[i] = stacks[i] || null;
      log(state, '고글스: 적을 내림차순으로 재배열');
    } else if (pid === 'P04') {
      const { from, card } = args;
      if (!state.discard.length) return fail('적 버림 더미가 비어 있습니다.');
      if (!inRange(from) || !row[from]) return fail('적이 있는 슬롯을 고르세요.');
      const st = row[from]; const idx = st.cards.findIndex(c => c.id === card); if (idx < 0) return fail('카드를 찾을 수 없습니다.');
      const top = state.discard.pop(); const out = st.cards[idx]; st.cards[idx] = top; state.discard.push(out);
      log(state, `지터스: ${rankLabel(out)} ↔ 버림 더미의 ${rankLabel(top)}`);
    } else return fail('알 수 없는 조종사');
    state.used.pilot++; state.events.push({ t: 'pilot' });
    return OK;
  }

  // ---------- AI 코어 ----------
  function coreCharge(state, dieId) {
    let e = needAction(state); if (e) return fail(e);
    if (!state.coreActive) return fail('AI 코어가 투하되었습니다.');
    if (state.P >= 6) return fail('확률(P)은 최대 6입니다.');
    const [d, er] = needUnused(state, dieId); if (er) return fail(er);
    d.used = true; d.spent = 'core'; state.P++;
    state.events.push({ t: 'charge' }); log(state, `AI 코어 충전: 주사위 ${d.v} 소비 → P=${state.P}`);
    return OK;
  }
  function coreReroll(state, ids) {
    let e = needAction(state); if (e) return fail(e);
    if (!state.coreActive || state.setup.core !== 'C01') return fail('사용할 수 없는 능력입니다.');
    if (state.P < 1) return fail('확률(P)이 부족합니다.');
    if (!ids || !ids.length) return fail('다시 굴릴 주사위를 고르세요.');
    for (const id of ids) { const [, er] = needUnused(state, id); if (er) return fail(er); }
    state.P--; for (const id of ids) dieById(state, id).v = d6();
    state.events.push({ t: 'reroll', ids }); log(state, `확률 엔진: P−1 → 주사위 ${ids.length}개 다시 굴림 (P=${state.P})`);
    return OK;
  }
  function coreAddDie(state, x) {
    let e = needAction(state); if (e) return fail(e);
    if (!state.coreActive || state.setup.core !== 'C02') return fail('사용할 수 없는 능력입니다.');
    if (!Number.isInteger(x) || x < 1 || x > 6) return fail('X는 1~6이어야 합니다.');
    if (state.P < x) return fail('확률(P)이 부족합니다.');
    state.P -= x; const d = newDie(state, x, true);
    state.events.push({ t: 'adddie', id: d.id }); log(state, `양자 주판: P−${x} → 값 ${x} 주사위 추가 (P=${state.P})`);
    return OK;
  }
  function jettison(state) {
    let e = needAction(state); if (e) return fail(e);
    if (!state.coreActive) return fail('이미 투하했습니다.');
    state.coreActive = false; state.P = null;
    if (state.setup.core === 'C01') {
      const cards = []; state.row.forEach((s, i) => { if (s) { cards.push(...s.cards); state.row[i] = null; } });
      state.deck.push(...cards); shuffle(state.deck);
      log(state, `확률 엔진 투하: 적 카드 ${cards.length}장을 덱에 섞음`);
    } else {
      const h = state.maxHp - state.hp; state.hp = state.maxHp; state.stats.healed += h;
      state.events.push({ t: 'heal' }); log(state, `양자 주판 투하: 체력 최대 회복 (${state.hp})`);
    }
    state.events.push({ t: 'jettison' });
    return OK;
  }

  // ---------- 무기 ----------
  function topDiscardValue(state) { const c = state.discard[state.discard.length - 1]; return c ? cardValue(c) : 0; }
  function leftmostSlot(state) { const i = state.row.findIndex(Boolean); return i < 0 ? 0 : i; }
  function shotsLeft(state, wid) { const w = D.weapon(wid); const u = state.used.weapons[wid] || 0; return w.shots === Infinity ? Infinity : w.shots - u; }

  function validateTargets(state, w, slots) {
    const n = state.row.length;
    if (!Array.isArray(slots) || slots.some(i => !Number.isInteger(i) || i < 0 || i >= n)) return '잘못된 대상입니다.';
    if (new Set(slots).size !== slots.length) return '같은 슬롯을 두 번 고를 수 없습니다.';
    const k = slots.length;
    switch (w.target) {
      case 'any1': return k === 1 ? null : '대상 1개를 고르세요.';
      case 'any1or2': return (k === 1 || k === 2) ? null : '대상 1~2개를 고르세요.';
      case 'any2': return k === 2 ? null : '대상 2개를 고르세요.';
      case 'adj2': return (k === 2 && Math.abs(slots[0] - slots[1]) === 1) ? null : '서로 인접한 대상 2개를 고르세요.';
      case 'nonadj2': return (k === 2 && Math.abs(slots[0] - slots[1]) >= 2) ? null : '서로 인접하지 않은 대상 2개를 고르세요.';
      case 'upto4': return (k >= 1 && k <= 4) ? null : '대상 1~4개를 고르세요.';
      case 'leftmost': return (k === 1 && slots[0] === leftmostSlot(state)) ? null : '가장 왼쪽 적만 대상으로 삼을 수 있습니다.';
    }
    return '알 수 없는 대상 방식';
  }

  function computeOutput(state, w, x, slots) {
    switch (w.key) {
      case 'equalizer': case 'modulus': return x;
      case 'subtractive': return x - 2;
      case 'x2missile': return x + x;
      case 'inverse': return stackValue(state.row[slots[0]]) - x;
      case 'recursion': return x + topDiscardValue(state);
      case 'monomial': return topDiscardValue(state);
      case 'floorvortex': return Math.min(...slots.map(i => stackValue(state.row[i])));
      case 'relativity': return x - slots.length;
      case 'coefficient': return 1;
    }
    return 0;
  }

  function previewFire(state, wid, dieId, slots) {
    ensureIds(state);
    const w = D.weapon(wid); if (!w) return fail('무기 없음');
    const eq = [state.setup.primary, ...state.setup.secondaries]; if (!eq.includes(wid)) return fail('장착하지 않은 무기입니다.');
    if (shotsLeft(state, wid) <= 0) return fail('이번 턴 발사 횟수를 모두 사용했습니다.');
    let x = 0;
    if (w.input === 'X') { const [d, er] = needUnused(state, dieId); if (er) return fail(er); x = d.v; }
    const te = validateTargets(state, w, slots); if (te) return fail(te);
    return { ok: true, value: computeOutput(state, w, x, slots), x };
  }

  function fire(state, wid, dieId, slots) {
    let e = needAction(state); if (e) return fail(e);
    const p = previewFire(state, wid, dieId, slots); if (!p.ok) return p;
    const w = D.weapon(wid);
    if (w.input === 'X') { const d = dieById(state, dieId); d.used = true; d.spent = 'weapon'; }
    state.used.weapons[wid] = (state.used.weapons[wid] || 0) + 1;
    const sorted = slots.slice().sort((a, b) => a - b);
    // 피해는 '그 슬롯에 있던 적'에게 붙는다. 적이 이동하면 피해도 함께 이동. 빈 슬롯에 쏜 피해는 아무 적에게도 가지 않음.
    const targets = sorted.map(i => state.row[i] ? { stack: state.row[i].id } : { empty: i });
    const pl = { id: state.placed.length + 1, weapon: wid, slots: sorted, targets, value: p.value, die: w.input === 'X' ? dieId : null, x: p.x };
    state.placed.push(pl);
    state.events.push({ t: 'fire', weapon: wid, key: w.key, slots: pl.slots, value: p.value });
    log(state, `${w.ko} 발사: ${w.input === 'X' ? '주사위 ' + p.x + ' → ' : ''}피해 ${p.value} → ${pl.slots.map(i => i + 1 + '번').join(', ')} 슬롯`);
    return { ok: true, value: p.value };
  }

  const hitsStack = (p, id) => id != null && (p.targets || []).some(t => t.stack === id);
  function stackPlacements(state, st) { return st ? state.placed.filter(p => hitsStack(p, st.id)) : []; }
  function stackDamage(state, st) { return stackPlacements(state, st).reduce((a, p) => a + p.value, 0); }
  // 슬롯 i에 '지금' 있는 적이 받은 피해 (판정과 화면이 같은 함수를 사용)
  function slotDamage(state, i) { return stackDamage(state, state.row[i]); }
  function slotHasDamage(state, i) { return stackPlacements(state, state.row[i]).length > 0; }
  function slotPlacements(state, i) { const st = state.row[i]; return st ? stackPlacements(state, st) : state.placed.filter(p => p.targets.some(t => t.empty === i)); }

  // 조종사 슈트 보너스(게임당 1회): 해당 슈트 적을 값 이상의 피해로 처치 가능
  function suitBonusCandidates(state) {
    if (state.setup.s2w || state.used.suitBonus || state.phase !== 'action') return [];
    const ps = D.pilot(state.setup.pilot).suit; const out = [];
    state.row.forEach((s, i) => {
      if (!s || !slotHasDamage(state, i)) return;
      const dmg = slotDamage(state, i), v = stackValue(s);
      if (stackSuit(s) === ps && dmg > v) out.push(i);
    });
    return out;
  }

  // ---------- 턴 종료 / 판정 ----------
  function endTurn(state, opts) {
    opts = opts || {};
    let e = needAction(state); if (e) return fail(e);
    ensureIds(state);
    const bonusSlot = Number.isInteger(opts.suitBonus) ? opts.suitBonus : null;
    if (bonusSlot !== null && !suitBonusCandidates(state).includes(bonusSlot)) return fail('슈트 보너스를 사용할 수 없는 대상입니다.');
    const summary = { defeated: [], damage: 0, healed: 0 };
    // 3. 피해 판정 (왼쪽부터)
    state.row.forEach((s, i) => {
      if (!s || !slotHasDamage(state, i)) return;
      const dmg = slotDamage(state, i), v = stackValue(s);
      const bonus = bonusSlot === i;
      if (dmg === v || bonus) {
        const kind = stackKind(s);
        for (const c of s.cards) state.discard.push(c);
        state.stats.cards += s.cards.length; state.stats.enemies++;
        if (kind === 'elite') state.stats.elites++; if (kind === 'boss') state.stats.bosses++;
        summary.defeated.push({ slot: i, kind, value: v, bonus });
        state.events.push({ t: 'destroy', slot: i, kind });
        log(state, `${i + 1}번 슬롯 적 처치 (값 ${v}${bonus ? ', 슈트 보너스' : ''})`);
        state.row[i] = null;
        if (bonus) state.used.suitBonus = true;
      } else {
        state.events.push({ t: 'miss', slot: i }); log(state, `${i + 1}번 슬롯: 피해 ${dmg} ≠ 값 ${v} — 처치 실패`);
      }
    });
    state.placed = []; state.dice = [];
    // 승리: 덱이 비었고 마지막 적까지 처치
    if (!state.row.some(Boolean) && !state.deck.length) {
      state.phase = 'over'; state.result = 'win'; state.events.push({ t: 'win' }); log(state, '마지막 적 처치 — 승리!');
      return { ok: true, summary };
    }
    // 4. 남은 적 왼쪽으로 이동 + 피해
    const survivors = state.row.filter(Boolean);
    let dmg = 0; survivors.forEach(s => { dmg += stackAttack(s, state); });
    state.row = survivors.slice(); while (state.row.length < 4) state.row.push(null);
    if (survivors.length) {
      state.hp -= dmg; state.stats.dmgTaken += dmg; summary.damage = dmg;
      state.events.push({ t: 'hurt', amount: dmg }); log(state, `살아남은 적 ${survivors.length}개 → 피해 ${dmg}`);
    } else if (state.hp < state.maxHp) {
      state.hp++; state.stats.healed++; summary.healed = 1; state.events.push({ t: 'heal' }); log(state, '모든 적 처치 — 체력 1 회복');
    }
    if (state.hp <= 0) {
      state.hp = 0; state.phase = 'over'; state.result = 'lose';
      state.cause = survivors.map(s => describeStack(s)).join(', ');
      state.events.push({ t: 'lose' }); log(state, '체력 0 — 패배'); return { ok: true, summary };
    }
    // 5. 보충  6. 능력 초기화
    refill(state);
    state.used.ship = 0; state.used.pilot = 0; state.used.weapons = {};
    state.turn++; state.phase = 'roll';
    return { ok: true, summary };
  }

  function describeStack(s) {
    const k = stackKind(s); const top = s.cards[0];
    const name = top.r === 'JK' ? '조커' : (D.SUITS[top.s] ? D.SUITS[top.s].sym : '') + top.r;
    return (k === 'boss' ? '보스 ' : k === 'elite' ? '엘리트 ' : '') + name + `(${stackValue(s)})`;
  }

  function digitalScore(state) {
    // 원본 규칙: 패배 시 처치한 적 카드 1장당 1점. 승리 점수는 원본에 없어 디지털판 기준을 따로 표시.
    if (state.result === 'lose') return state.stats.cards;
    const diff = { rookie: 1, veteran: 1.5, elite: 2 }[state.setup.difficulty] || 1;
    return Math.round((state.stats.cards * 10 + state.hp * 25 + Math.max(0, 300 - state.turn * 5)) * diff * (state.setup.relentless ? 1.2 : 1) * (state.setup.s2w ? 1.2 : 1));
  }

  const api = { ensureIds, stackPlacements, stackDamage, slotPlacements, setRng, newGame, roll, nudge, shipAbility, pilotAbility, coreCharge, coreReroll, coreAddDie, jettison,
    fire, previewFire, endTurn, suitBonusCandidates, slotDamage, slotHasDamage, stackValue, stackKind, stackSuit, stackAttack,
    cardValue, isFace, isJoker, topDiscardValue, leftmostSlot, shotsLeft, unused, dieById, describeStack, digitalScore, buildDeck, validateTargets };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.D6 = api;
})(typeof window !== 'undefined' ? window : globalThis);
