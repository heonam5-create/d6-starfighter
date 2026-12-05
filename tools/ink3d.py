"""펜·잉크 3D 렌더러 v2 — 면 단위 원근 투영 + 빛 방향에 따른 해칭/크로스해칭 + 잉크 외곽선."""
import math, random

INK = '#0d0d0d'; PAPER = '#f1eee6'; RED = '#b3142a'
W = H = 800

def defs():
    o = []
    for name, ang, sp, w in [('ha', 40, 7, 1.0), ('hb', 40, 4.2, 1.0), ('hc', -50, 4.2, 1.0), ('hd', 40, 2.8, 1.1), ('he', 0, 3.2, 1.0), ('hf', 90, 4.0, .9)]:
        o.append(f'<pattern id="{name}" patternUnits="userSpaceOnUse" width="{sp}" height="{sp}" patternTransform="rotate({ang})"><line x1="0" y1="0" x2="0" y2="{sp}" stroke="{INK}" stroke-width="{w}"/></pattern>')
    o.append('<pattern id="hw" patternUnits="userSpaceOnUse" width="4" height="4" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="4" stroke="#fff" stroke-width=".7" stroke-opacity=".7"/></pattern>')
    return '<defs>' + ''.join(o) + '</defs>'

def norm(v):
    l = math.sqrt(sum(c * c for c in v)) or 1; return [c / l for c in v]
def sub(a, b): return [a[i] - b[i] for i in range(3)]
def cross(a, b): return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
def dot(a, b): return sum(a[i] * b[i] for i in range(3))

class Scene:
    def __init__(s, yaw=0, pitch=0, roll=0, cx=400, cy=420, scale=1.0, D=1800, light=(-0.45, 0.55, 0.7), seed=1):
        s.cx, s.cy, s.sc, s.D = cx, cy, scale, D
        cy_, sy_ = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
        cp, sp = math.cos(math.radians(pitch)), math.sin(math.radians(pitch))
        cr, sr = math.cos(math.radians(roll)), math.sin(math.radians(roll))
        Rz = [[cy_, -sy_, 0], [sy_, cy_, 0], [0, 0, 1]]
        Rx = [[1, 0, 0], [0, cp, -sp], [0, sp, cp]]
        Ry = [[cr, 0, sr], [0, 1, 0], [-sr, 0, cr]]
        def mm(A, B): return [[sum(A[i][k] * B[k][j] for k in range(3)) for j in range(3)] for i in range(3)]
        s.R = mm(Ry, mm(Rx, Rz))
        s.L = norm(list(light)); s.faces = []; s.rnd = random.Random(seed); s.post = []
    def rot(s, p): return [sum(s.R[i][k] * p[k] for k in range(3)) for i in range(3)]
    def proj(s, p):
        r = s.rot(p); f = s.D / (s.D - r[2])
        return (s.cx + r[0] * s.sc * f, s.cy - r[1] * s.sc * f, r[2])
    # 면 추가 (점은 바깥에서 볼 때 반시계)
    def face(s, pts, kind='hull', detail=None, fill=None, lw=None):
        s.faces.append(dict(p=pts, kind=kind, detail=detail, fill=fill, lw=lw))
    def loft(s, rings, cap0=True, cap1=True, kind='hull', topdetail=None):
        """rings: [ [(x,y,z),...], ... ] 같은 개수의 점으로 된 고리들. 고리 사이 옆면 + 양 끝 뚜껑."""
        n = len(rings[0])
        for a, b in zip(rings, rings[1:]):
            for i in range(n):
                j = (i + 1) % n
                s.face([a[i], a[j], b[j], b[i]], kind)
        if cap0: s.face(list(reversed(rings[0])), kind)
        if cap1: s.face(rings[-1], kind, detail=topdetail)
    def prism(s, outline, z0, z1, kind='hull', detail=None, bevel=0):
        """xy 외곽선을 z0~z1 두께로. bevel>0이면 윗면을 안쪽으로 줄여 모따기한 판."""
        ar = sum(outline[i][0] * outline[(i + 1) % len(outline)][1] - outline[(i + 1) % len(outline)][0] * outline[i][1] for i in range(len(outline)))
        if ar < 0: outline = list(reversed(outline))  # 반시계로 통일 (거울 반전된 날개도 윗면이 위로)
        cxm = sum(x for x, _ in outline) / len(outline); cym = sum(y for _, y in outline) / len(outline)
        if bevel:
            top = [(cxm + (x - cxm) * (1 - bevel), cym + (y - cym) * (1 - bevel * 1.6), z1) for x, y in outline]
            mid = [(x, y, z0 + (z1 - z0) * .45) for x, y in outline]
            bot = [(x, y, z0) for x, y in outline]
            s.loft([bot, mid, top], kind=kind, topdetail=detail)
        else:
            s.loft([[(x, y, z0) for x, y in outline], [(x, y, z1) for x, y in outline]], kind=kind, topdetail=detail)
    def cyl(s, x0, x1, y, z, r0, r1=None, n=12, kind='hull', bands=0):
        r1 = r0 if r1 is None else r1
        ring = lambda x, r: [(x, y + r * math.cos(2 * math.pi * k / n), z + r * math.sin(2 * math.pi * k / n)) for k in range(n)]
        A, B = ring(x0, r0), ring(x1, r1)
        s.loft([list(reversed(A)), list(reversed(B))], kind=kind)
        for k in range(bands):
            t = (k + 1) / (bands + 1); xx = x0 + (x1 - x0) * t; rr = r0 + (r1 - r0) * t
            s.post.append(('ring', ring(xx, rr * 1.02)))
    def nozzle(s, x, y, z, r, n=16):
        ring = lambda rr, xx: [(xx, y + rr * math.cos(2 * math.pi * k / n), z + rr * math.sin(2 * math.pi * k / n)) for k in range(n)]
        s.loft([list(reversed(ring(r * 1.0, x + 30))), list(reversed(ring(r * 1.12, x)))], cap0=False, cap1=False)
        s.face(ring(r * 1.12, x)[::-1] if False else list(reversed(ring(r * 1.12, x))), 'noz', detail=('noz', [ring(r * .8, x - 2), ring(r * .5, x - 6), ring(r * .25, x - 8)]))

    # ---------- 그리기 ----------
    def render(s):
        out = []; items = []
        for f in s.faces:
            P = [s.proj(p) for p in f['p']]
            # 뒷면 제거 (화면 회전 방향)
            area = sum(P[i][0] * P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0] * P[i][1] for i in range(len(P)))
            if area > 0: continue
            # 법선 (세계→회전 좌표)
            wp = [s.rot(p) for p in f['p']]
            nrm = norm(cross(sub(wp[1], wp[0]), sub(wp[2], wp[0])))
            if len(wp) > 3 and abs(sum(nrm)) < 1e-6: nrm = norm(cross(sub(wp[2], wp[1]), sub(wp[3], wp[1])))
            depth = sum(p[2] for p in P) / len(P)
            items.append((depth, P, nrm, f))
        items.sort(key=lambda t: t[0])
        for depth, P, nrm, f in items:
            d = 'M' + ' L'.join(f'{x:.1f},{y:.1f}' for x, y, _ in P) + ' Z'
            lit = dot(nrm, s.L)
            if f['kind'] == 'canopy':
                out.append(f'<path d="{d}" fill="{INK}" stroke="{INK}" stroke-width="2" stroke-linejoin="round"/>')
                if lit > .2: out.append(f'<path d="{d}" fill="url(#hw)"/>')
                continue
            if f['kind'] == 'glow':
                out.append(f'<path d="{d}" fill="{RED}" stroke="{INK}" stroke-width="2" stroke-linejoin="round"/><path d="{d}" fill="url(#he)" opacity=".45"/>'); continue
            out.append(f'<path d="{d}" fill="{f["fill"] or "#fff"}"/>')
            if lit < -.3: out.append(f'<path d="{d}" fill="{INK}"/><path d="{d}" fill="url(#hw)" opacity=".5"/>')
            elif lit < -.15: out.append(f'<path d="{d}" fill="url(#hd)"/><path d="{d}" fill="url(#hc)"/>')
            elif lit < .12: out.append(f'<path d="{d}" fill="url(#hb)"/><path d="{d}" fill="url(#hc)" opacity=".6"/>')
            elif lit < .38: out.append(f'<path d="{d}" fill="url(#hb)"/>')
            elif lit < .58: out.append(f'<path d="{d}" fill="url(#ha)"/>')
            det = f['detail']
            if isinstance(det, tuple) and det[0] == 'noz':
                for k, ring in enumerate(det[1]):
                    Q = [s.proj(p) for p in ring]; dd = 'M' + ' L'.join(f'{x:.1f},{y:.1f}' for x, y, _ in Q) + ' Z'
                    out.append(f'<path d="{dd}" fill="{INK if k == 2 else "url(#hd)" if k == 0 else "#fff"}" stroke="{INK}" stroke-width="1.4"/>')
            elif det: out += det(s, P)
            out.append(f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="{f["lw"] or 2.4}" stroke-linejoin="round"/>')

        return out

# 윗면 잔디테일: 판넬 선·해치·긁힘·리벳 (면의 투영 다각형 안에서)
def greeble(dens=1.0, vents=0, seed=0):
    def f(s, P):
        rnd = random.Random(seed + int(P[0][0]))
        xs = [p[0] for p in P]; ys = [p[1] for p in P]; poly = [(p[0], p[1]) for p in P]
        ax = math.atan2(P[1][1] - P[0][1], P[1][0] - P[0][0])
        o = []; area = (max(xs) - min(xs)) * (max(ys) - min(ys)); n = int(dens * area / 700)
        for _ in range(n):
            x, y = rnd.uniform(min(xs), max(xs)), rnd.uniform(min(ys), max(ys))
            if not inside(x, y, poly): continue
            t = rnd.random()
            if t < .42:
                L = rnd.uniform(7, 24); a = ax + (0 if rnd.random() < .65 else math.pi / 2)
                x2, y2 = x + math.cos(a) * L, y + math.sin(a) * L
                if inside(x2, y2, poly): o.append(f'<line x1="{x:.1f}" y1="{y:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{INK}" stroke-width="1"/>')
            elif t < .66:
                L = rnd.uniform(2.5, 6); o.append(f'<path d="M{x-L:.1f},{y-L*.5:.1f} L{x+L:.1f},{y+L*.5:.1f} M{x-L*.5:.1f},{y+L*.6:.1f} L{x+L*.5:.1f},{y-L*.6:.1f}" stroke="{INK}" stroke-width=".7"/>')
            elif t < .82: o.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r=".9" fill="{INK}"/>')
            elif t < .9:
                w = rnd.uniform(14, 30); h = w * rnd.uniform(.35, .6)
                if inside(x + math.cos(ax) * w, y + math.sin(ax) * w, poly) and inside(x - math.sin(ax) * h, y + math.cos(ax) * h, poly):
                    o.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" fill="url(#hb)" stroke="{INK}" stroke-width="1.1" transform="rotate({math.degrees(ax):.0f} {x:.1f} {y:.1f})"/>')
            else:
                w = rnd.uniform(6, 13); h = w * rnd.uniform(.4, .7)
                if inside(x + math.cos(ax) * w, y + math.sin(ax) * w, poly):
                    o.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" fill="none" stroke="{INK}" stroke-width=".9" transform="rotate({math.degrees(ax):.0f} {x:.1f} {y:.1f})"/>')
        for _ in range(vents):  # 통풍구 줄
            for _ in range(20):
                x, y = rnd.uniform(min(xs), max(xs)), rnd.uniform(min(ys), max(ys))
                w = rnd.uniform(18, 34); h = rnd.uniform(9, 14)
                c = [(x, y), (x + math.cos(ax) * w, y + math.sin(ax) * w)]
                if all(inside(px, py, poly) for px, py in c) and inside(x - math.sin(ax) * h, y + math.cos(ax) * h, poly):
                    g = f'<g transform="translate({x:.1f},{y:.1f}) rotate({math.degrees(ax):.0f})"><rect width="{w:.1f}" height="{h:.1f}" fill="#fff" stroke="{INK}" stroke-width="1.3"/>'
                    for k in range(1, int(w / 3.2)): g += f'<line x1="{k*3.2:.1f}" y1="1" x2="{k*3.2:.1f}" y2="{h-1:.1f}" stroke="{INK}" stroke-width="1.3"/>'
                    o.append(g + '</g>'); break
        return o
    return f

def inside(x, y, p):
    c = False; j = len(p) - 1
    for i in range(len(p)):
        xi, yi = p[i]; xj, yj = p[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi + 1e-9) + xi: c = not c
        j = i
    return c

# ---------- 배경 ----------
def space_panel(rnd, poly, planet=None, nebula=3, stars=420):
    d = 'M' + ' L'.join(f'{x},{y}' for x, y in poly) + ' Z'
    o = [f'<clipPath id="pc"><path d="{d}"/></clipPath>', f'<path d="{d}" fill="#0a0a0a"/>', '<g clip-path="url(#pc)">']
    xs = [x for x, _ in poly]; ys = [y for _, y in poly]
    for _ in range(nebula):
        cx, cy = rnd.uniform(min(xs), max(xs)), rnd.uniform(min(ys), max(ys)); sx, sy = rnd.uniform(70, 170), rnd.uniform(30, 90); a = rnd.uniform(-.6, .6)
        for _ in range(1100):
            u, v = rnd.gauss(0, sx), rnd.gauss(0, sy); x, y = cx + u * math.cos(a) - v * math.sin(a), cy + u * math.sin(a) + v * math.cos(a)
            o.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rnd.uniform(.35,1.0):.2f}" fill="#fff" opacity="{rnd.uniform(.2,.65):.2f}"/>')
    for _ in range(stars):
        x, y = rnd.uniform(min(xs), max(xs)), rnd.uniform(min(ys), max(ys)); r = rnd.choice([.5, .7, .9, 1.1, 1.4, 1.9]) if rnd.random() < .93 else rnd.uniform(2.3, 3)
        o.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="#fff"/>')
    for _ in range(6):
        x, y = rnd.uniform(min(xs) + 30, max(xs) - 30), rnd.uniform(min(ys) + 30, max(ys) - 30); r = rnd.uniform(9, 17)
        o.append(f'<path d="M{x},{y-r} Q{x+1.4},{y-1.4} {x+r},{y} Q{x+1.4},{y+1.4} {x},{y+r} Q{x-1.4},{y+1.4} {x-r},{y} Q{x-1.4},{y-1.4} {x},{y-r}Z" fill="#fff"/>')
    if planet:
        px, py, pr = planet
        o.append(f'<clipPath id="pl"><circle cx="{px}" cy="{py}" r="{pr}"/></clipPath><circle cx="{px}" cy="{py}" r="{pr}" fill="#fff"/><g clip-path="url(#pl)">')
        yy = py - pr
        while yy < py + pr:
            amp = rnd.uniform(-5, 5); w = rnd.choice([.6, .8, 1.1, 1.6])
            o.append(f'<path d="M{px-pr-5},{yy:.1f} C{px-pr*.3:.1f},{yy+amp:.1f} {px+pr*.3:.1f},{yy-amp:.1f} {px+pr+5},{yy+amp*.5:.1f}" fill="none" stroke="{INK}" stroke-width="{w}"/>')
            yy += rnd.uniform(3, 8)
        # 그림자 반달: 행성 원 − 밝은 쪽 원 (evenodd)
        o.append(f'<path d="M{px-pr},{py} a{pr},{pr} 0 1 0 {2*pr},0 a{pr},{pr} 0 1 0 {-2*pr},0 Z M{px-pr*1.25},{py-pr*.25} a{pr*1.05},{pr*1.05} 0 1 0 {2.1*pr},0 a{pr*1.05},{pr*1.05} 0 1 0 {-2.1*pr},0 Z" fill-rule="evenodd" fill="url(#hb)"/>')
        o.append(f'<path d="M{px-pr},{py} a{pr},{pr} 0 1 0 {2*pr},0 a{pr},{pr} 0 1 0 {-2*pr},0 Z M{px-pr*1.4},{py-pr*.4} a{pr*1.1},{pr*1.1} 0 1 0 {2.2*pr},0 a{pr*1.1},{pr*1.1} 0 1 0 {-2.2*pr},0 Z" fill-rule="evenodd" fill="url(#hc)"/>')
        o.append(f'</g><circle cx="{px}" cy="{py}" r="{pr}" fill="none" stroke="{INK}" stroke-width="3"/>')
    o.append('</g>')
    o.append(f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="3"/>')
    return o

def trails(scene, pts, dirv, length, rnd, width=14):
    """엔진 궤적: 3D 노즐 위치에서 기체 뒤쪽으로 뻗는 흰 쐐기."""
    o = []
    for (x, y, z), w in pts:
        a = scene.proj((x, y, z)); b = scene.proj((x + dirv * length * rnd.uniform(.85, 1.1), y, z))
        ang = math.atan2(b[1] - a[1], b[0] - a[0]); nx, ny = -math.sin(ang) * w, math.cos(ang) * w
        o.append(f'<path d="M{a[0]+nx:.1f},{a[1]+ny:.1f} L{b[0]:.1f},{b[1]:.1f} L{a[0]-nx:.1f},{a[1]-ny:.1f}Z" fill="#fff" opacity=".95"/>')
        for k in (-.5, .5):
            o.append(f'<line x1="{a[0]+nx*k*1.6:.1f}" y1="{a[1]+ny*k*1.6:.1f}" x2="{b[0]+(a[0]-b[0])*.25+nx*k*2:.1f}" y2="{b[1]+(a[1]-b[1])*.25+ny*k*2:.1f}" stroke="#fff" stroke-width="1.2" opacity=".8"/>')
    return o

def insignia(scene, x, y, z, r=16):
    c = scene.proj((x, y, z)); R = r * scene.sc
    return [f'<g transform="translate({c[0]:.1f},{c[1]:.1f}) scale(1,.62) rotate(-20)">'
            f'<circle r="{R:.1f}" fill="#fff" stroke="{INK}" stroke-width="1.8"/>'
            f'<path d="M{-R*.55:.1f},{R*.05:.1f} a{R*.55:.1f},{R*.55:.1f} 0 1 1 {R*1.1:.1f},0 v{R*.3:.1f} h{-R*1.1:.1f}z" fill="{RED}"/>'
            f'<circle cx="{-R*.22:.1f}" cy="{-R*.05:.1f}" r="{R*.15:.1f}" fill="#fff"/><circle cx="{R*.22:.1f}" cy="{-R*.05:.1f}" r="{R*.15:.1f}" fill="#fff"/>'
            f'<path d="M{-R*.32:.1f},{R*.5:.1f} h{R*.64:.1f}" stroke="{RED}" stroke-width="{R*.16:.1f}"/></g>']

def svg(parts):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">' + defs()
            + f'<rect width="{W}" height="{H}" fill="{PAPER}"/>' + ''.join(parts) + '</svg>')
