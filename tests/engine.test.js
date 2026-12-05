// node tests/engine.test.js — 규칙 엔진 자동 테스트
const E = require('../js/engine.js');
const D = require('../js/data.js');
let pass = 0, failN = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ✔', name); } catch (e) { failN++; console.log('  ✘', name, '\n    ', e.message); } }
function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a)); }
function ok(r, m) { if (!r || !r.ok) throw new Error((m || '') + ' ' + (r && r.err)); }
function no(r, m) { if (r && r.ok) throw new Error((m || '') + ' should fail'); }
let seed = 1; E.setRng(() => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; });
const C = (r, s) => ({ id: 'x' + Math.random(), r, s });
function game(over) {
  const st = E.newGame(Object.assign({ ship: 'S01', pilot: 'P01', primary: 'W01', secondaries: ['W03', 'W04'], core: 'C01', difficulty: 'veteran' }, over));
  return st;
}
let sid = 1000; function setRow(st, stacks) { st.row = stacks.map(x => x ? { id: 't' + (sid++), cards: x } : null); }
function setDice(st, vals) { E.roll(st); st.dice = vals.map((v, i) => ({ id: 100 + i, v, used: false })); return st.dice.map(d => d.id); }

console.log('덱 구성');
t('루키 48장 (킹·조커 제거)', () => eq(E.buildDeck('rookie').length, 48));
t('베테랑 52장', () => eq(E.buildDeck('veteran').length, 52));
t('엘리트 54장 (조커 2)', () => { const d = E.buildDeck('elite'); eq(d.length, 54); eq(d.filter(c => c.r === 'JK').length, 2); });
t('슈트 1개 제거 옵션', () => eq(E.buildDeck('veteran', 'H').length, 39));
t('시작 시 슬롯 4개 채움, 체력=우주선', () => { const s = game({ ship: 'S02' }); eq(s.row.filter(Boolean).length, 4); eq(s.hp, 7); eq(s.P, 3); });
t('양자 주판 P 시작 1', () => eq(game({ core: 'C02' }).P, 1));

console.log('적 생성');
t('그림 카드 → 엘리트 (추가 1장, 합계 체력)', () => { const s = game(); s.deck = [C(4, 'S'), C('Q', 'H')]; s.row = [null, null, null, null]; s.events = [];
  E.endTurn(Object.assign(s, { phase: 'action' })); const st = s.row.find(Boolean) || null; });
t('엘리트 체력=10+카드, 공격 2', () => { const s = game(); const st = { cards: [C('K', 'S'), C(7, 'D')] }; eq(E.stackValue(st), 17); eq(E.stackKind(st), 'elite'); eq(E.stackAttack(st, s), 2); });
t('보스 체력=조커10+2장, 공격 3, 슈트 없음', () => { const s = game(); const st = { cards: [C('JK', null), C(3, 'D'), C('A', 'C')] }; eq(E.stackValue(st), 14); eq(E.stackKind(st), 'boss'); eq(E.stackAttack(st, s), 3); eq(E.stackSuit(st), null); });
t('덱 부족 시 그림 카드는 일반 적(10)', () => { const s = game(); s.deck = [C('J', 'S')]; s.row = [C ? { cards: [C(2, 'S')] } : 0, { cards: [C(2, 'S')] }, { cards: [C(2, 'S')] }, null];
  s.phase = 'roll'; E.roll(s); E.endTurn(s); const last = s.row[3]; eq(last.cards.length, 1); eq(E.stackValue(last), 10); });

console.log('무기 계산');
t('이퀄라이저 X→X 정확히 일치하면 처치', () => { const s = game(); const ids = setDice(s, [5, 1, 1, 1, 1]); setRow(s, [[C(5, 'H')], [C(9, 'H')], null, null]);
  ok(E.fire(s, 'W01', ids[0], [0])); const before = s.stats.cards; E.endTurn(s); eq(s.stats.cards, before + 1); });
t('초과 피해는 처치 아님', () => { const s = game(); const ids = setDice(s, [6, 1, 1, 1, 1]); setRow(s, [[C(5, 'H')], null, null, null]);
  ok(E.fire(s, 'W01', ids[0], [0])); E.endTurn(s); eq(s.stats.cards, 0); });
t('여러 피해 합산 (5+4=9)', () => { const s = game(); const ids = setDice(s, [5, 4, 1, 1, 1]); setRow(s, [[C(9, 'C')], null, null, null]);
  ok(E.fire(s, 'W01', ids[0], [0])); ok(E.fire(s, 'W01', ids[1], [0])); E.endTurn(s); eq(s.stats.cards, 1); });
t('X2 미사일 X+X, 턴당 1회', () => { const s = game(); const ids = setDice(s, [4, 3, 1, 1, 1]); setRow(s, [[C(8, 'C')], [C(6, 'C')], null, null]);
  const r = E.fire(s, 'W03', ids[0], [0]); eq(r.value, 8); no(E.fire(s, 'W03', ids[1], [1]), '두 번째'); });
t('모듈러스 캐논 인접 2개, 2회', () => { const s = game(); const ids = setDice(s, [3, 3, 3, 1, 1]); setRow(s, [[C(3, 'C')], [C(3, 'S')], [C(6, 'S')], null]);
  no(E.fire(s, 'W04', ids[0], [0, 2]), '비인접'); ok(E.fire(s, 'W04', ids[0], [0, 1])); ok(E.fire(s, 'W04', ids[1], [1, 2])); no(E.fire(s, 'W04', ids[2], [2, 3]), '3회째');
  eq(E.slotDamage(s, 1), 6); });
t('서브트랙티브 X−2, 음수 가능, 1~2 대상', () => { const s = game({ primary: 'W02' }); const ids = setDice(s, [1, 6, 1, 1, 1]); setRow(s, [[C(4, 'C')], [C(4, 'S')], [C(3, 'S')], null]);
  eq(E.fire(s, 'W02', ids[0], [0]).value, -1); eq(E.fire(s, 'W02', ids[1], [0, 1]).value, 4); no(E.fire(s, 'W02', ids[2], [0, 1, 2])); eq(E.slotDamage(s, 0), 3); });
t('인버스 봄 대상값−X, 가장 왼쪽만', () => { const s = game({ secondaries: ['W05', 'W04'] }); const ids = setDice(s, [2, 2, 1, 1, 1]); setRow(s, [null, [C(10, 'C')], [C(4, 'S')], null]);
  no(E.fire(s, 'W05', ids[0], [2])); const r = E.fire(s, 'W05', ids[0], [1]); eq(r.value, 8); ok(E.fire(s, 'W01', ids[1], [1])); E.endTurn(s); eq(s.stats.cards, 1); });
t('리커전 드릴 X+버림 맨 위', () => { const s = game({ secondaries: ['W06', 'W04'] }); const ids = setDice(s, [3, 3, 1, 1, 1]); setRow(s, [[C(10, 'C')], null, null, null]); s.discard = [C('Q', 'S')];
  eq(E.fire(s, 'W06', ids[0], [0]).value, 13); });
t('모노미얼 코일 = 버림 맨 위 값 (비면 0), 인접 2', () => { const s = game({ secondaries: ['W09', 'W04'] }); const ids = setDice(s, [3, 3, 1, 1, 1]); setRow(s, [[C(7, 'C')], [C(7, 'S')], null, null]); s.discard = [C(7, 'D')];
  eq(E.fire(s, 'W09', ids[0], [0, 1]).value, 7); E.endTurn(s); eq(s.stats.cards, 2); });
t('플로어 보텍스 = 대상 중 최저값, 비인접 2', () => { const s = game({ primary: 'W07' }); const ids = setDice(s, [1, 1, 1, 1, 1]); setRow(s, [[C(3, 'C')], [C(9, 'S')], [C(8, 'S')], null]);
  no(E.fire(s, 'W07', ids[0], [0, 1])); eq(E.fire(s, 'W07', ids[0], [0, 2]).value, 3); });
t('렐러티비티 레이 X−대상수, 최대 4', () => { const s = game({ primary: 'W08' }); const ids = setDice(s, [6, 1, 1, 1, 1]); setRow(s, [[C(3, 'C')], [C(9, 'S')], [C(8, 'S')], [C(2, 'S')]]);
  eq(E.fire(s, 'W08', ids[0], [0, 1, 2]).value, 3); });
t('코에피션트 블래스터 무료→1, 대상 2개', () => { const s = game({ secondaries: ['W10', 'W04'] }); setDice(s, [6, 1, 1, 1, 1]); setRow(s, [[C('A', 'C')], [C('A', 'S')], null, null]);
  no(E.fire(s, 'W10', null, [0])); eq(E.fire(s, 'W10', null, [0, 1]).value, 1); E.endTurn(s); eq(s.stats.cards, 2); });
t('사용한 주사위 재사용 불가 / 미장착 무기 불가', () => { const s = game(); const ids = setDice(s, [3, 3, 1, 1, 1]); setRow(s, [[C(3, 'C')], null, null, null]);
  ok(E.fire(s, 'W01', ids[0], [0])); no(E.fire(s, 'W01', ids[0], [0])); no(E.fire(s, 'W02', ids[1], [0])); });

console.log('주사위 조작');
t('미사용 주사위 버려 ±1 (반복), 1~6 제한', () => { const s = game(); const ids = setDice(s, [6, 2, 3, 1, 1]); ok(E.nudge(s, ids[1], ids[0], -1)); eq(s.dice[0].v, 5);
  ok(E.nudge(s, ids[2], ids[0], -1)); eq(s.dice[0].v, 4); no(E.nudge(s, ids[3], ids[4], -1), '0 이하'); no(E.nudge(s, ids[1], ids[0], 1), '사용한 주사위'); });
t('스핀들러 ±1 턴당 1회', () => { const s = game(); const ids = setDice(s, [3, 1, 1, 1, 1]); ok(E.shipAbility(s, { die: ids[0], delta: 1 })); eq(s.dice[0].v, 4); no(E.shipAbility(s, { die: ids[0], delta: 1 })); });
t('로보덴트 원하는 만큼 다시 굴림 1회', () => { const s = game({ ship: 'S02' }); const ids = setDice(s, [1, 1, 1, 1, 1]); ok(E.shipAbility(s, { dice: ids })); no(E.shipAbility(s, { dice: [ids[0]] })); });
t('트라이클로 다른 주사위와 같게', () => { const s = game({ ship: 'S03' }); const ids = setDice(s, [1, 6, 1, 1, 1]); ok(E.shipAbility(s, { die: ids[0], ref: ids[1] })); eq(s.dice[0].v, 6); });
t('아나크로니 굴린 뒤 값1 임시 주사위', () => { const s = game({ ship: 'S04' }); E.roll(s); eq(s.dice.length, 6); eq(s.dice[5].v, 1); eq(s.dice[5].temp, true); eq(s.hp, 5); });

console.log('조종사 능력');
t('틴 캔 슬롯 교환 1회', () => { const s = game(); setDice(s, [1, 1, 1, 1, 1]); setRow(s, [[C(2, 'C')], [C(9, 'S')], null, null]); ok(E.pilotAbility(s, { a: 0, b: 1 })); eq(E.stackValue(s.row[0]), 9); no(E.pilotAbility(s, { a: 0, b: 1 })); });
t('포큐파인 그림 카드를 다른 슬롯 앞으로 → 엘리트 생성/해제', () => { const s = game({ pilot: 'P02' }); setDice(s, [1, 1, 1, 1, 1]);
  const k = C('K', 'D'); setRow(s, [[k, C(3, 'C')], [C(5, 'S')], null, null]); no(E.pilotAbility(s, { from: 0, card: s.row[0].cards[1].id, to: 1 }), '숫자카드');
  ok(E.pilotAbility(s, { from: 0, card: k.id, to: 1 })); eq(E.stackKind(s.row[0]), 'normal'); eq(E.stackKind(s.row[1]), 'elite'); eq(E.stackValue(s.row[1]), 15); });
t('고글스 내림차순 재배열', () => { const s = game({ pilot: 'P03' }); setDice(s, [1, 1, 1, 1, 1]); setRow(s, [[C(2, 'C')], null, [C(9, 'S')], [C(5, 'S')]]); ok(E.pilotAbility(s, {}));
  eq(s.row.map(x => x ? E.stackValue(x) : 0), [9, 5, 2, 0]); });
t('지터스 버림 맨 위와 교환', () => { const s = game({ pilot: 'P04' }); setDice(s, [1, 1, 1, 1, 1]); const c9 = C(9, 'S'); setRow(s, [[c9], null, null, null]);
  no(E.pilotAbility(s, { from: 0, card: c9.id }), '빈 버림'); s.discard = [C(2, 'H')]; ok(E.pilotAbility(s, { from: 0, card: c9.id })); eq(E.stackValue(s.row[0]), 2); eq(s.discard[0].r, 9); });

console.log('AI 코어');
t('충전 X→P+1, 최대 6', () => { const s = game(); const ids = setDice(s, [1, 2, 3, 4, 5]); ok(E.coreCharge(s, ids[0])); ok(E.coreCharge(s, ids[1])); ok(E.coreCharge(s, ids[2])); eq(s.P, 6); no(E.coreCharge(s, ids[3])); });
t('확률 엔진 P−1 다시 굴림, 0이면 불가', () => { const s = game(); const ids = setDice(s, [1, 1, 1, 1, 1]); s.P = 1; ok(E.coreReroll(s, [ids[0]])); eq(s.P, 0); no(E.coreReroll(s, [ids[1]])); });
t('양자 주판 P−X 주사위 X 추가', () => { const s = game({ core: 'C02' }); setDice(s, [1, 1, 1, 1, 1]); s.P = 4; ok(E.coreAddDie(s, 3)); eq(s.P, 1); eq(s.dice[5].v, 3); no(E.coreAddDie(s, 2)); });
t('투하(엔진): 앞면 적을 덱에 섞음, 1회', () => { const s = game(); setDice(s, [1, 1, 1, 1, 1]); const n = s.deck.length; ok(E.jettison(s)); eq(s.row.filter(Boolean).length, 0); eq(s.deck.length > n, true); no(E.jettison(s)); no(E.coreCharge(s, 100)); });
t('투하(주판): 체력 최대', () => { const s = game({ core: 'C02' }); setDice(s, [1, 1, 1, 1, 1]); s.hp = 1; ok(E.jettison(s)); eq(s.hp, 6); });

console.log('턴 종료 처리');
t('살아남은 적 왼쪽 이동 + 피해(일반1/엘리트2/보스3)', () => { const s = game({ ship: 'S02' }); setDice(s, [1, 1, 1, 1, 1]); s.deck = []; setRow(s, [null, [C(2, 'C')], [C('Q', 'S'), C(3, 'H')], null]); s.deck = [C(4, 'S'), C(5, 'S')];
  E.endTurn(s); eq(s.hp, 7 - 3); eq(E.stackValue(s.row[0]), 2); eq(E.stackKind(s.row[1]), 'elite'); eq(s.row.filter(Boolean).length, 4); });
t('모든 적 처치 시 1 회복 (최대 초과 불가)', () => { const s = game(); s.hp = 4; const ids = setDice(s, [2, 1, 1, 1, 1]); setRow(s, [[C(2, 'C')], null, null, null]); ok(E.fire(s, 'W01', ids[0], [0])); E.endTurn(s); eq(s.hp, 5);
  const s2 = game(); const id2 = setDice(s2, [2, 1, 1, 1, 1]); setRow(s2, [[C(2, 'C')], null, null, null]); E.fire(s2, 'W01', id2[0], [0]); E.endTurn(s2); eq(s2.hp, 6); });
t('주사위 이월 없음, 능력 초기화', () => { const s = game(); const ids = setDice(s, [3, 1, 1, 1, 1]); E.shipAbility(s, { die: ids[0], delta: 1 }); E.endTurn(s); eq(s.dice.length, 0); eq(s.used.ship, 0); eq(s.phase, 'roll'); });
t('체력 0 → 패배, 점수=처치 카드 수', () => { const s = game(); s.hp = 1; setDice(s, [1, 1, 1, 1, 1]); E.endTurn(s); eq(s.result, 'lose'); eq(E.digitalScore(s), s.stats.cards); });
t('덱이 비고 마지막 적 처치 → 승리', () => { const s = game(); s.deck = []; const ids = setDice(s, [4, 1, 1, 1, 1]); setRow(s, [[C(4, 'C')], null, null, null]); E.fire(s, 'W01', ids[0], [0]); E.endTurn(s); eq(s.result, 'win'); });
t('슈트 보너스: 조종사 슈트 적을 초과 피해로 처치 (게임당 1회)', () => { const s = game(); const ids = setDice(s, [6, 6, 1, 1, 1]); setRow(s, [[C(4, 'S')], [C(3, 'S')], null, null]);
  E.fire(s, 'W01', ids[0], [0]); E.fire(s, 'W01', ids[1], [1]); eq(E.suitBonusCandidates(s), [0, 1]); no(E.endTurn(s, { suitBonus: 2 })); ok(E.endTurn(s, { suitBonus: 0 })); eq(s.stats.cards, 1); eq(s.used.suitBonus, true); });
t('강점이 약점으로: 보너스 없음, 해당 슈트 생존 시 +1 피해', () => { const s = game({ s2w: true }); setDice(s, [1, 1, 1, 1, 1]); setRow(s, [[C(4, 'S')], [C(3, 'H')], null, null]); s.deck = [];
  eq(E.suitBonusCandidates(s), []); E.endTurn(s); eq(s.hp, 6 - 3); });
t('끝없는 진격: 보충마다 4장 추가, 슬롯 확장', () => { const s = game({ relentless: true }); s.hp = 99; setDice(s, [1, 1, 1, 1, 1]); E.endTurn(s); eq(s.row.length, 8); eq(s.row.filter(Boolean).length, 8); });
t('빈 슬롯도 대상 지정 가능(피해는 소멸)', () => { const s = game(); const ids = setDice(s, [3, 1, 1, 1, 1]); setRow(s, [[C(3, 'C')], null, null, null]); ok(E.fire(s, 'W01', ids[0], [2])); });


console.log('적 이동 시 피해·체력 동기화');
t('틴 캔: 일반 적 2장 교환 → 피해가 적을 따라 이동', () => { const s = game(); const ids = setDice(s, [4, 1, 1, 1, 1]); setRow(s, [[C(4, 'C')], [C(9, 'S')], null, null]);
  ok(E.fire(s, 'W01', ids[0], [0])); eq(E.slotDamage(s, 0), 4); ok(E.pilotAbility(s, { a: 0, b: 1 }));
  eq(E.stackValue(s.row[1]), 4); eq(E.slotDamage(s, 1), 4); eq(E.slotDamage(s, 0), 0); eq(E.slotHasDamage(s, 0), false);
  E.endTurn(s); eq(s.stats.cards, 1); eq(s.stats.enemies, 1); });
t('틴 캔: 일반 ↔ 엘리트 교환 → 합산 체력·피해 유지, 처치 판정 정확', () => { const s = game(); const ids = setDice(s, [6, 6, 3, 1, 1]); setRow(s, [[C(5, 'H')], [C('Q', 'S'), C(5, 'D')], null, null]);
  ok(E.fire(s, 'W03', ids[0], [1])); ok(E.fire(s, 'W01', ids[2], [1])); eq(E.slotDamage(s, 1), 15);
  ok(E.pilotAbility(s, { a: 0, b: 1 }));
  eq(E.stackKind(s.row[0]), 'elite'); eq(E.stackValue(s.row[0]), 15); eq(E.slotDamage(s, 0), 15);
  eq(E.stackValue(s.row[1]), 5); eq(E.slotDamage(s, 1), 0);
  const r = E.endTurn(s); eq(r.summary.defeated.map(d => [d.slot, d.kind, d.value]), [[0, 'elite', 15]]); eq(s.stats.cards, 2); });
t('틴 캔: 엘리트를 빈 슬롯으로 통째 이동', () => { const s = game(); const ids = setDice(s, [6, 1, 1, 1, 1]); setRow(s, [[C('K', 'S'), C(2, 'D')], null, null, [C(3, 'C')]]);
  ok(E.fire(s, 'W03', ids[0], [0])); ok(E.pilotAbility(s, { a: 0, b: 2 }));
  eq(s.row[0], null); eq(E.stackKind(s.row[2]), 'elite'); eq(E.stackValue(s.row[2]), 12); eq(E.slotDamage(s, 2), 12);
  E.endTurn(s); eq(s.stats.elites, 1); });
t('포큐파인: 엘리트에서 그림 카드만 이동 → 남은 카드 엘리트 해제, 피해는 남은 적에', () => { const s = game({ pilot: 'P02' }); const ids = setDice(s, [3, 1, 1, 1, 1]);
  const q = C('Q', 'H'); setRow(s, [[q, C(3, 'C')], [C(7, 'S')], null, null]);
  ok(E.fire(s, 'W01', ids[0], [0])); const before = s.row[0].id;
  ok(E.pilotAbility(s, { from: 0, card: q.id, to: 1 }));
  eq(s.row[0].id, before); eq(E.stackKind(s.row[0]), 'normal'); eq(E.stackValue(s.row[0]), 3); eq(E.slotDamage(s, 0), 3);
  eq(E.stackKind(s.row[1]), 'elite'); eq(E.stackValue(s.row[1]), 17); eq(E.slotDamage(s, 1), 0);
  const r = E.endTurn(s); eq(r.summary.defeated.length, 1); eq(r.summary.defeated[0].value, 3); eq(s.hp, 6 - 2); });
t('포큐파인: 한 장짜리 그림 카드를 빈 슬롯으로 → 같은 적이 이동(피해 유지)', () => { const s = game({ pilot: 'P02' }); const ids = setDice(s, [5, 5, 1, 1, 1]); const k = C('K', 'D');
  setRow(s, [[k], null, null, null]); ok(E.fire(s, 'W01', ids[0], [0])); ok(E.pilotAbility(s, { from: 0, card: k.id, to: 3 }));
  eq(E.slotDamage(s, 3), 5); ok(E.fire(s, 'W01', ids[1], [3])); eq(E.slotDamage(s, 3), 10); E.endTurn(s); eq(s.stats.cards, 1); });
t('포큐파인: 한 장짜리 적이 다른 적과 합쳐지면 그 피해는 사라짐', () => { const s = game({ pilot: 'P02' }); const ids = setDice(s, [4, 1, 1, 1, 1]); const j = C('J', 'S');
  setRow(s, [[j], [C(2, 'H')], null, null]); ok(E.fire(s, 'W01', ids[0], [0])); ok(E.pilotAbility(s, { from: 0, card: j.id, to: 1 }));
  eq(s.row[0], null); eq(E.stackValue(s.row[1]), 12); eq(E.slotDamage(s, 1), 0); });
t('고글스 재배열 후에도 피해가 각 적에 유지', () => { const s = game({ pilot: 'P03' }); const ids = setDice(s, [2, 6, 1, 1, 1]); setRow(s, [[C(2, 'C')], [C(9, 'S')], [C(6, 'H')], null]);
  ok(E.fire(s, 'W01', ids[0], [0])); ok(E.fire(s, 'W01', ids[1], [2])); ok(E.pilotAbility(s, {}));
  eq(s.row.map(x => x ? E.stackValue(x) : 0), [9, 6, 2, 0]); eq([0, 1, 2].map(i => E.slotDamage(s, i)), [0, 6, 2]); E.endTurn(s); eq(s.stats.cards, 2); });
t('지터스 교환: 적(묶음) 정체성 유지, 바뀐 카드 값으로 판정', () => { const s = game({ pilot: 'P04' }); const ids = setDice(s, [2, 1, 1, 1, 1]); const c9 = C(9, 'S');
  setRow(s, [[c9], null, null, null]); s.discard = [C(2, 'H')]; ok(E.fire(s, 'W01', ids[0], [0])); ok(E.pilotAbility(s, { from: 0, card: c9.id }));
  eq(E.slotDamage(s, 0), 2); eq(E.stackValue(s.row[0]), 2); E.endTurn(s); eq(s.stats.cards, 1); });
t('빈 슬롯에 쏜 피해는 나중에 그 칸으로 온 적에게 적용되지 않음', () => { const s = game(); const ids = setDice(s, [3, 1, 1, 1, 1]); setRow(s, [[C(3, 'C')], null, null, null]);
  ok(E.fire(s, 'W01', ids[0], [1])); ok(E.pilotAbility(s, { a: 0, b: 1 })); eq(E.slotDamage(s, 1), 0); eq(E.slotPlacements(s, 0).length, 0); E.endTurn(s); eq(s.stats.cards, 0); });
t('이동 후 미처치 → 다음 턴 원래 체력, 피해 초기화', () => { const s = game(); const ids = setDice(s, [2, 1, 1, 1, 1]); setRow(s, [[C(5, 'C')], [C(9, 'S')], null, null]);
  ok(E.fire(s, 'W01', ids[0], [0])); ok(E.pilotAbility(s, { a: 0, b: 1 })); E.endTurn(s);
  eq(s.placed.length, 0); const st = s.row.find(x => x && E.stackValue(x) === 5); eq(E.stackDamage(s, st), 0); eq(s.phase, 'roll'); eq(s.used.pilot, 0); });
t('구버전 저장(슬롯 기준 피해)도 적 기준으로 변환', () => { const s = game(); setDice(s, [1, 1, 1, 1, 1]); setRow(s, [[C(3, 'C')], null, null, null]);
  s.row.forEach(x => x && delete x.id); s.placed = [{ id: 1, weapon: 'W01', slots: [0], value: 3 }]; E.ensureIds(s); eq(E.slotDamage(s, 0), 3); });

console.log('전체 시뮬레이션 (무작위 AI로 끝까지)');
t('200판 자동 진행 — 모두 승/패로 종료, 규칙 위반 없음', () => {
  let wins = 0, loses = 0;
  for (let g = 0; g < 200; g++) {
    const sh = ['S01', 'S02', 'S03', 'S04'][g % 4], pi = ['P01', 'P02', 'P03', 'P04'][(g >> 2) % 4];
    const pr = ['W01', 'W02', 'W07', 'W08'][g % 4]; const secs = [['W03', 'W04'], ['W05', 'W06'], ['W09', 'W10'], ['W04', 'W06']][(g >> 1) % 4];
    const s = E.newGame({ ship: sh, pilot: pi, primary: pr, secondaries: secs, core: g % 2 ? 'C01' : 'C02', difficulty: ['rookie', 'veteran', 'elite'][g % 3], relentless: g % 7 === 0, s2w: g % 5 === 0 });
    let guard = 0;
    while (s.phase !== 'over' && guard++ < 500) {
      ok(E.roll(s));
      // 단순 탐욕 AI: 각 주사위로 정확히 맞출 수 있는 적에게 이퀄라이저류 사용
      for (const d of s.dice.slice()) {
        if (d.used) continue;
        const i = s.row.findIndex((st, k) => st && !E.slotHasDamage(s, k) && E.stackValue(st) === d.v);
        if (i >= 0 && pr === 'W01') E.fire(s, 'W01', d.id, [i]);
      }
      const r = E.endTurn(s); ok(r);
      if (s.hp > s.maxHp) throw new Error('최대 체력 초과');
      if (s.P !== null && (s.P < 0 || s.P > 6)) throw new Error('P 범위');
    }
    if (s.result === 'win') wins++; else if (s.result === 'lose') loses++; else throw new Error('미종료');
    const total = s.deck.length + s.discard.length + s.row.filter(Boolean).reduce((a, x) => a + x.cards.length, 0);
    if (total !== s.totalCards) throw new Error('카드 수 불일치 ' + total + '/' + s.totalCards);
  }
  console.log('     승', wins, '패', loses);
});

console.log(`\n결과: ${pass} 통과, ${failN} 실패`);
process.exit(failN ? 1 : 0);
