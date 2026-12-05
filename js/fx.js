/* 전투 연출 — 레이저/탄환/미사일 스프라이트(Sprites-Lasers-Bullets 팩), 폭발, 피격 효과 */
(function (root) {
  const layer = () => document.getElementById('fx');
  let SPEED = 1;
  const wait = ms => new Promise(r => setTimeout(r, ms * SPEED));
  const SPR = {
    // 플레이어(푸른 계열)
    pOrb: 'img/fx/l01.png', pOrb2: 'img/fx/l06.png', pBolt: 'img/fx/l11.png', pCyan: 'img/fx/l15.png', pComet: 'img/fx/l39.png',
    pRail: 'img/fx/l48.png', pBeam: 'img/fx/l55.png', pBeam2: 'img/fx/l63.png', pWhite: 'img/fx/l20.png',
    // 적(붉은 계열)
    eOrb: 'img/fx/l02.png', eBolt: 'img/fx/l14.png', eJag: 'img/fx/l24.png', eComet: 'img/fx/l42.png', eBeam: 'img/fx/l59.png', eHeavy: 'img/fx/l64.png',
    // 연기/잔해
    smokeBlue: 'img/fx/l30.png', smokeRed: 'img/fx/l33.png', smokeOrange: 'img/fx/l36.png', smokeOrange2: 'img/fx/l37.png', flame: 'img/fx/l19.png', flameJag: 'img/fx/l21.png'
  };
  // 미리 불러오기
  const cache = {}; Object.values(SPR).forEach(s => { const i = new Image(); i.src = s; cache[s] = i; });

  function center(el) { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; }
  function sprite(src, w, cls) {
    const im = document.createElement('img'); im.src = src; im.className = 'fx-spr ' + (cls || ''); im.style.width = w + 'px'; im.draggable = false;
    layer().appendChild(im); return im;
  }
  const ang = (a, b) => Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;

  // 직선 탄: 스프라이트가 발사 지점에서 목표까지 날아감
  function bolt(a, b, o = {}) {
    return new Promise(res => {
      const w = o.w || 70, dur = (o.dur || 260) * SPEED; const im = sprite(o.src, w, o.cls);
      const r = ang(a, b); const tf = (p, s) => `translate(${p.x - w / 2}px,${p.y - w * 0.29}px) rotate(${r}deg) scaleX(${s})`;
      if (!im.animate) { im.remove(); return res(); }
      const an = im.animate([{ transform: tf(a, 0.3), opacity: 0 }, { transform: tf({ x: a.x + (b.x - a.x) * 0.15, y: a.y + (b.y - a.y) * 0.15 }, 1), opacity: 1, offset: 0.15 },
        { transform: tf(b, 1), opacity: 1 }], { duration: dur, easing: 'cubic-bezier(.4,0,.9,.6)' });
      an.onfinish = () => { im.remove(); res(); };
    });
  }
  // 곡선 미사일: 베지어 궤적을 따라 회전하며 비행, 연기 꼬리
  function missile(a, b, o = {}) {
    return new Promise(res => {
      const w = o.w || 60, dur = (o.dur || 620) * SPEED; const im = sprite(o.src, w, o.cls);
      const side = o.side || (Math.random() < 0.5 ? -1 : 1);
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      const c = { x: a.x + dx * 0.35 + (-dy / len) * side * Math.min(140, len * 0.45), y: a.y + dy * 0.35 + (dx / len) * side * Math.min(140, len * 0.45) };
      const P = t => ({ x: (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * c.x + t * t * b.x, y: (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * c.y + t * t * b.y });
      const frames = []; const N = 14;
      for (let i = 0; i <= N; i++) {
        const t = i / N, p = P(t), q = P(Math.min(1, t + 0.02)), r = ang(p, q.x === p.x && q.y === p.y ? b : q);
        frames.push({ transform: `translate(${p.x - w / 2}px,${p.y - w * 0.29}px) rotate(${r}deg)`, opacity: i === 0 ? 0 : 1 });
      }
      if (!im.animate) { im.remove(); return res(); }
      const an = im.animate(frames, { duration: dur, easing: 'cubic-bezier(.5,0,.8,.7)' });
      let t0 = performance.now(); const trail = setInterval(() => {
        const t = Math.min(1, (performance.now() - t0) / dur); const p = P(Math.pow(t, 1.3));
        puff(p.x, p.y, o.smoke || SPR.smokeOrange, 26 + Math.random() * 10);
      }, 45);
      an.onfinish = () => { clearInterval(trail); im.remove(); res(); };
    });
  }
  function puff(x, y, src, w) {
    const im = sprite(src, w, 'puff'); if (!im.animate) return im.remove();
    const r = Math.random() * 360;
    im.animate([{ transform: `translate(${x - w / 2}px,${y - w / 2}px) rotate(${r}deg) scale(.4)`, opacity: .8 }, { transform: `translate(${x - w / 2}px,${y - w / 2 - 10}px) rotate(${r + 40}deg) scale(1.4)`, opacity: 0 }],
      { duration: 520 * SPEED, easing: 'ease-out' }).onfinish = () => im.remove();
  }
  // 굵은 광선: 발사점→목표로 늘어나는 빔 + 끝점 섬광
  function beam(a, b, o = {}) {
    return new Promise(res => {
      const len = Math.hypot(b.x - a.x, b.y - a.y), r = ang(a, b);
      const el = document.createElement('div'); el.className = 'fx-beam ' + (o.cls || '');
      el.style.cssText = `left:${a.x}px;top:${a.y}px;width:${len}px;transform:rotate(${r}deg)`; layer().appendChild(el);
      setTimeout(() => { el.remove(); res(); }, (o.dur || 420) * SPEED);
    });
  }
  function sparks(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      const s = document.createElement('div'); s.className = 'spark' + (color ? ' ' + color : ''); s.style.left = x + 'px'; s.style.top = y + 'px'; layer().appendChild(s);
      const a = Math.random() * Math.PI * 2, d = 18 + Math.random() * 46;
      if (s.animate) s.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) scale(.3)`, opacity: 0 }],
        { duration: (380 + Math.random() * 260) * SPEED, easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = () => s.remove(); else s.remove();
    }
  }
  function flash(x, y, size, color) {
    const f = document.createElement('div'); f.className = 'fx-flash ' + (color || ''); f.style.left = x + 'px'; f.style.top = y + 'px'; f.style.width = f.style.height = size + 'px';
    f.style.margin = (-size / 2) + 'px 0 0 ' + (-size / 2) + 'px'; layer().appendChild(f); setTimeout(() => f.remove(), 600 * SPEED);
  }
  // 폭발: 섬광 + 불꽃 연기 + 파편
  function explosion(x, y, size, kind) {
    const s = size || 1;
    flash(x, y, 110 * s, kind === 'blue' ? 'blue' : '');
    const sm = kind === 'blue' ? [SPR.smokeBlue] : [SPR.smokeOrange, SPR.smokeOrange2, SPR.smokeRed];
    for (let i = 0; i < 5 + s * 3; i++) setTimeout(() => puff(x + (Math.random() - .5) * 40 * s, y + (Math.random() - .5) * 40 * s, sm[i % sm.length], (40 + Math.random() * 40) * s), i * 40);
    sparks(x, y, Math.round(14 * s), kind === 'blue' ? 'blue' : '');
  }
  // 피격: 대상 요소에 빛 번짐 + 흔들림
  function hitEl(el, color) {
    if (!el) return; el.classList.remove('fx-hit', 'fx-hit-blue'); void el.offsetWidth; el.classList.add(color === 'blue' ? 'fx-hit-blue' : 'fx-hit');
    setTimeout(() => el.classList.remove('fx-hit', 'fx-hit-blue'), 650);
  }
  function shake(el, strong) { if (!el) return; el.classList.remove('shake', 'shake-strong'); void el.offsetWidth; el.classList.add(strong ? 'shake-strong' : 'shake'); setTimeout(() => el.classList.remove('shake', 'shake-strong'), 500); }

  // 하스스톤식 피격: 맞은 방향으로 밀려났다가 탄성 있게 복귀 + 살짝 찌그러짐 (한 번만, 반복 깜빡임 없음)
  function cardHit(el, from, level) {
    if (!el || !el.animate) return;
    const c = center(el); const dx0 = c.x - from.x, dy0 = c.y - from.y, L = Math.hypot(dx0, dy0) || 1;
    const k = 5 + level * 4, dx = dx0 / L * k, dy = dy0 / L * k, r = (dx0 >= 0 ? 1 : -1) * (2 + level * 1.6);
    el.animate([
      { transform: 'none' },
      { transform: `translate(${dx}px,${dy}px) rotate(${r}deg) scale(${1 - .025 * level})`, offset: .14 },
      { transform: `translate(${-dx * .35}px,${-dy * .35}px) rotate(${-r * .55}deg) scale(1.02)`, offset: .36 },
      { transform: `translate(${dx * .14}px,${dy * .14}px) rotate(${r * .22}deg)`, offset: .58 },
      { transform: `translate(${-dx * .05}px,${-dy * .05}px) rotate(${-r * .08}deg)`, offset: .78 },
      { transform: 'none' }], { duration: (380 + level * 70) * SPEED, easing: 'cubic-bezier(.2,.7,.3,1)' });
  }
  // 피해 숫자 폭발 마크 (하스스톤의 피해 표시처럼 톱니 별 위에 숫자)
  function splash(x, y, value, level) {
    const d = document.createElement('div'); d.className = 'fx-splash lv' + level + (value <= 0 ? ' neg' : '');
    d.innerHTML = `<span>${value > 0 ? '-' + value : value === 0 ? '0' : '+' + (-value)}</span>`;
    d.style.left = x + 'px'; d.style.top = y + 'px'; layer().appendChild(d);
    setTimeout(() => d.remove(), 1000 * SPEED);
  }
  function hitStop(ms) { return wait(ms); }
  root.FX = { cardHit, splash, hitStop, SPR, center, bolt, missile, beam, puff, sparks, flash, explosion, hitEl, shake, wait, setSpeed: s => { SPEED = s; } };
})(window);
