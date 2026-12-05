/* D6 Starfighter 한글판 — 카드 데이터 (원본 카드 PDF에서 추출) */
(function (root) {
  const SHIPS = [
    { id: 'S01', key: 'spindler', en: 'Spindler', ko: '스핀들러', hp: 6, img: 'img/cards/S01_spindler.jpg',
      freq: 'turn', text: '턴당 1회: 주사위 1개를 +1 또는 -1 합니다.', textEn: '+1 or -1 to one die once per turn' },
    { id: 'S02', key: 'robodent', en: 'Robodent', ko: '로보덴트', hp: 7, img: 'img/cards/S02_robodent.jpg',
      freq: 'turn', text: '턴당 1회: 원하는 개수의 주사위를 다시 굴립니다.', textEn: 'Re-roll any number of dice once per turn' },
    { id: 'S03', key: 'triclaw', en: 'Triclaw', ko: '트라이클로', hp: 6, img: 'img/cards/S03_triclaw.jpg',
      freq: 'turn', text: '턴당 1회: 주사위 1개를 다른 주사위와 같은 값으로 바꿉니다.', textEn: 'Change 1 die to equal another once per turn' },
    { id: 'S04', key: 'anachrony', en: 'Anachrony', ko: '아나크로니', hp: 5, img: 'img/cards/S04_anachrony.jpg',
      freq: 'passive', text: '매 턴 굴린 뒤, 값이 1인 임시 주사위 1개를 추가로 얻습니다.', textEn: 'Gain a temporary extra die of value 1 each turn after rolling' }
  ];

  const PILOTS = [
    { id: 'P01', key: 'tincan', en: 'Tin Can', ko: '틴 캔', suit: 'S', img: 'img/cards/P01_tincan.jpg',
      text: '턴당 1회: 적 2개의 위치를 서로 맞바꿉니다.', textEn: 'Swap 2 enemies once per turn' },
    { id: 'P02', key: 'porkupine', en: 'Porkupine', ko: '포큐파인', suit: 'D', img: 'img/cards/P02_porkupine.jpg',
      text: '턴당 1회: 그림 카드 1장을 다른 슬롯의 맨 앞으로 옮깁니다.', textEn: 'Move a face card to the front of any other slot once per turn' },
    { id: 'P03', key: 'goggles', en: 'Goggles', ko: '고글스', suit: 'C', img: 'img/cards/P03_goggles.jpg',
      text: '턴당 1회: 적을 왼쪽부터 값이 큰 순서(내림차순)로 재배열합니다.', textEn: 'Reorder enemies in descending value from left to right once per turn' },
    { id: 'P04', key: 'jitters', en: 'Jitters', ko: '지터스', suit: 'H', img: 'img/cards/P04_jitters.jpg',
      text: '턴당 1회: 적 카드 1장을 적 버림 더미 맨 위 카드와 맞바꿉니다.', textEn: 'Swap 1 card with the top enemy discard once per turn' }
  ];

  // target: any1 | any1or2 | adj2 | nonadj2 | upto4 | leftmost | any2
  // input: 'X' (아무 값의 미사용 주사위 1개 소비) | 'free' (주사위 불필요)
  const WEAPONS = [
    { id: 'W01', key: 'equalizer', type: 'primary', en: 'Equalizer Array', ko: '이퀄라이저 어레이', img: 'img/cards/W01_equalizer.jpg',
      input: 'X', formula: 'X → X', target: 'any1', shots: Infinity, targetText: '아무 적 1개' },
    { id: 'W02', key: 'subtractive', type: 'primary', en: 'Subtractive Laser', ko: '서브트랙티브 레이저', img: 'img/cards/W02_subtractive.jpg',
      input: 'X', formula: 'X → X − 2', target: 'any1or2', shots: Infinity, targetText: '아무 적 1개 또는 2개' },
    { id: 'W07', key: 'floorvortex', type: 'primary', en: 'Floor Vortex', ko: '플로어 보텍스', img: 'img/cards/W07_floorvortex.jpg',
      input: 'X', formula: 'X → 대상 중 가장 낮은 값', target: 'nonadj2', shots: Infinity, targetText: '서로 인접하지 않은 적 2개' },
    { id: 'W08', key: 'relativity', type: 'primary', en: 'Relativity Ray', ko: '렐러티비티 레이', img: 'img/cards/W08_relativity.jpg',
      input: 'X', formula: 'X → X − 대상 수', target: 'upto4', shots: Infinity, targetText: '적 최대 4개' },
    { id: 'W03', key: 'x2missile', type: 'secondary', en: 'X2 Missile', ko: 'X2 미사일', img: 'img/cards/W03_x2missile.jpg',
      input: 'X', formula: 'X → X + X', target: 'any1', shots: 1, targetText: '아무 적 1개' },
    { id: 'W04', key: 'modulus', type: 'secondary', en: 'Modulus Cannon', ko: '모듈러스 캐논', img: 'img/cards/W04_modulus.jpg',
      input: 'X', formula: 'X → X', target: 'adj2', shots: 2, targetText: '인접한 적 2개' },
    { id: 'W05', key: 'inverse', type: 'secondary', en: 'Inverse Bomb', ko: '인버스 봄', img: 'img/cards/W05_inverse.jpg',
      input: 'X', formula: 'X → 대상 값 − X', target: 'leftmost', shots: 1, targetText: '가장 왼쪽 적' },
    { id: 'W06', key: 'recursion', type: 'secondary', en: 'Recursion Drill', ko: '리커전 드릴', img: 'img/cards/W06_recursion.jpg',
      input: 'X', formula: 'X → X + 적 버림 더미 맨 위 카드 값', target: 'any1', shots: 2, targetText: '아무 적 1개' },
    { id: 'W09', key: 'monomial', type: 'secondary', en: 'Monomial Coil', ko: '모노미얼 코일', img: 'img/cards/W09_monomial.jpg',
      input: 'X', formula: 'X → 적 버림 더미 맨 위 카드 값', target: 'adj2', shots: 1, targetText: '인접한 적 2개' },
    { id: 'W10', key: 'coefficient', type: 'secondary', en: 'Coefficient Blaster', ko: '코에피션트 블래스터', img: 'img/cards/W10_coefficient.jpg',
      input: 'free', formula: '무료 → 1', target: 'any2', shots: 1, targetText: '아무 적 2개' }
  ];

  const CORES = [
    { id: 'C01', key: 'engine', en: 'Probability Engine', ko: '확률 엔진', setup: 3, img: 'img/cards/C01_engine.jpg',
      abilities: [
        { kind: 'charge', text: '[반복] 주사위 X 1개 소비 → 확률(P) +1' },
        { kind: 'reroll', text: '[반복] P −1 → 미사용 주사위를 원하는 만큼 다시 굴림' },
        { kind: 'jettison', text: '[투하] 앞면으로 놓인 적을 모두 적 덱에 섞어 넣음' }
      ] },
    { id: 'C02', key: 'abacus', en: 'Quantum Abacus', ko: '양자 주판', setup: 1, img: 'img/cards/C02_abacus.jpg',
      abilities: [
        { kind: 'charge', text: '[반복] 주사위 X 1개 소비 → 확률(P) +1' },
        { kind: 'adddie', text: '[반복] P −X → 이번 턴 주사위 풀에 값 X 주사위 추가' },
        { kind: 'jettison', text: '[투하] 체력을 최대치까지 회복' }
      ] }
  ];

  const SUITS = { S: { sym: '♠', ko: '스페이드', red: false }, H: { sym: '♥', ko: '하트', red: true },
    D: { sym: '♦', ko: '다이아몬드', red: true }, C: { sym: '♣', ko: '클로버', red: false } };

  const DIFFICULTIES = {
    rookie: { ko: '루키', en: 'Rookie', desc: '킹과 조커를 제거합니다. (48장)' },
    veteran: { ko: '베테랑', en: 'Veteran', desc: '조커를 제거합니다. (52장)' },
    elite: { ko: '엘리트', en: 'Elite', desc: '전체 덱(조커 2장 포함)을 사용합니다. (54장)' }
  };

  const api = { SHIPS, PILOTS, WEAPONS, CORES, SUITS, DIFFICULTIES,
    ship: id => SHIPS.find(x => x.id === id), pilot: id => PILOTS.find(x => x.id === id),
    weapon: id => WEAPONS.find(x => x.id === id), core: id => CORES.find(x => x.id === id) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.D6DATA = api;
})(typeof window !== 'undefined' ? window : globalThis);
