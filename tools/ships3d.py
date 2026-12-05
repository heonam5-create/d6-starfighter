import sys, random, math, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ink3d import *

def mir(o): return [(x, -y) for x, y in o]
def vprism(s, outline_xz, y0, y1, kind='hull', detail=None):
    ar = sum(outline_xz[i][0] * outline_xz[(i + 1) % len(outline_xz)][1] - outline_xz[(i + 1) % len(outline_xz)][0] * outline_xz[i][1] for i in range(len(outline_xz)))
    if ar > 0: outline_xz = list(reversed(outline_xz))
    s.loft([[(x, y0, z) for x, z in outline_xz], [(x, y1, z) for x, z in outline_xz]], kind=kind, topdetail=detail)

def common(s, rnd, panel, planet, trail_pts, back=-1, nebula=3):
    bg = space_panel(rnd, panel, planet=planet, nebula=nebula)
    return bg + trails(s, trail_pts, back, 520, rnd)

def ship_S(view=None):  # ♠ 흑창 요격기
    rnd = random.Random(11)
    s = Scene(yaw=204, pitch=-36, roll=16, cx=415, cy=400, scale=.92, seed=2, **(view or {}))
    hull = [(-300, -54), (30, -50), (230, -24), (410, 0), (230, 24), (30, 50), (-300, 54)]
    s.prism(hull, -16, 24, bevel=.12, detail=greeble(1.4, vents=2, seed=1))
    s.prism([(-280, -15), (130, -11), (175, 0), (130, 11), (-280, 15)], 24, 36, bevel=.2, detail=greeble(.6, seed=2))
    s.loft([[(x, y, 24) for x, y in [(100, -26), (205, -16), (250, 0), (205, 16), (100, 26), (82, 0)]],
            [(x, y, 52) for x, y in [(130, -12), (195, -8), (215, 0), (195, 8), (130, 12), (118, 0)]]], kind='canopy')
    for sg in (1, -1):
        wing = [(-230, 48), (80, 44), (-40, 300), (-130, 336), (-180, 330), (-205, 230)]
        s.prism(wing if sg > 0 else mir(wing), -4, 6, detail=greeble(1.3, vents=1, seed=3 + sg))
        s.prism([(150, 22 * sg), (235, 18 * sg), (185, 95 * sg), (150, 98 * sg)][::sg], -2, 5)
        s.cyl(-330, -130, 76 * sg, 4, 30, 27, n=14, bands=3)
        s.prism([(-140, (50) * sg), (-100, 56 * sg), (-100, 100 * sg), (-140, 104 * sg)][::sg], -18, 26, bevel=.15)
        s.nozzle(-360, 76 * sg, 4, 26)
        s.cyl(-80, 255, 262 * sg, 0, 8, 6, n=10, bands=3)
        s.prism([(-50, 245 * sg), (40, 245 * sg), (40, 282 * sg), (-50, 282 * sg)][::sg], -8, 10, bevel=.2)
        vprism(s, [(-320, 26), (-200, 26), (-170, 100), (-250, 108)], 60 * sg - 5, 60 * sg + 5)
    out = s.render()
    out += insignia(s, -95, -165, 6, 19)
    tp = [((-385, 76, 4), 18), ((-385, -76, 4), 18)]
    return svg(common(s, rnd, [(95, 70), (705, 70), (705, 520), (110, 735)], (255, 185, 82), tp) + out)

def ship_H(view=None):  # ♥ 적심 돌격기 — 전진익 + 쌍동체
    rnd = random.Random(22)
    s = Scene(yaw=210, pitch=-38, roll=-14, cx=405, cy=410, scale=.9, seed=4, **(view or {}))
    hull = [(-260, -46), (60, -44), (220, -30), (360, -8), (385, 0), (360, 8), (220, 30), (60, 44), (-260, 46), (-300, 0)]
    s.prism(hull, -18, 26, bevel=.14, detail=greeble(1.5, vents=2, seed=5))
    s.prism([(-230, -18), (190, -12), (230, 0), (190, 12), (-230, 18)], 26, 38, bevel=.25)
    s.loft([[(x, y, 26) for x, y in [(160, -22), (270, -13), (305, 0), (270, 13), (160, 22), (140, 0)]],
            [(x, y, 50) for x, y in [(185, -10), (260, -6), (280, 0), (260, 6), (185, 10), (172, 0)]]], kind='canopy')
    for sg in (1, -1):
        wing = [(-170, 40), (-60, 40), (165, 300), (125, 332), (40, 332), (-150, 150)]
        s.prism(wing if sg > 0 else mir(wing), -4, 6, detail=greeble(1.3, vents=1, seed=6 + sg))
        s.prism([(-340, 96 * sg), (110, 100 * sg), (150, 120 * sg), (110, 142 * sg), (-340, 146 * sg)][::sg], -14, 20, bevel=.18, detail=greeble(1.0, seed=8))
        s.nozzle(-372, 121 * sg, 2, 24)
        s.cyl(140, 330, 121 * sg, 2, 9, 6, n=10, bands=2)
        vprism(s, [(-330, 20), (-230, 20), (-205, 92), (-275, 98)], 121 * sg - 5, 121 * sg + 5)
    out = s.render() + insignia(s, -40, -150, 6, 18)
    tp = [((-400, 121, 2), 16), ((-400, -121, 2), 16)]
    return svg(common(s, rnd, [(90, 85), (710, 60), (700, 600), (105, 720)], (590, 175, 70), tp) + out)

def ship_D(view=None):  # ♦ 홍옥 창기병 — 바늘 동체 + X자 날개
    rnd = random.Random(33)
    s = Scene(yaw=202, pitch=-36, roll=18, cx=405, cy=410, scale=1.0, seed=6, **(view or {}))
    s.prism([(-360, -80), (-180, -80), (-140, -48), (-140, 48), (-180, 80), (-360, 80)], -40, 40, bevel=.12, detail=greeble(1.6, vents=3, seed=9))
    s.prism([(-150, -46), (150, -32), (420, -8), (480, 0), (420, 8), (150, 32), (-150, 46)], -22, 24, bevel=.16, detail=greeble(1.6, vents=2, seed=10))
    s.cyl(-140, 200, 0, -26, 14, 10, n=10)
    s.loft([[(x, y, 18) for x, y in [(50, -20), (160, -13), (200, 0), (160, 13), (50, 20), (30, 0)]],
            [(x, y, 40) for x, y in [(80, -9), (150, -6), (170, 0), (150, 6), (80, 9), (66, 0)]]], kind='canopy')
    for z in (40, -40):
        for y in (45, -45): s.nozzle(-385, y, z * .5, 24)
    for sg in (1, -1):
        wing = [(-270, 50), (-130, 50), (-165, 285), (-240, 295)]
        s.prism(wing if sg > 0 else mir(wing), -4, 5, detail=greeble(1.2, seed=11 + sg))
        s.cyl(-250, 60, 285 * sg, 0, 7, 5, n=10, bands=3)
        vprism(s, [(-340, 40), (-200, 40), (-170, 175), (-230, 182)], 22 * sg - 5, 22 * sg + 5, detail=greeble(.8, seed=13))
    out = s.render() + insignia(s, -200, -190, 5, 16)
    tp = [((-410, 45, 20), 14), ((-410, -45, 20), 14), ((-410, 45, -20), 14), ((-410, -45, -20), 14)]
    return svg(common(s, rnd, [(110, 60), (700, 90), (690, 700), (90, 560)], (230, 610, 75), tp) + out)

def ship_C(view=None):  # ♣ 흑엽 중폭격기 — 넓은 동체, 엔진 포드 4개, 상부 포탑
    rnd = random.Random(44)
    s = Scene(yaw=212, pitch=-38, roll=-10, cx=400, cy=420, scale=.8, seed=8, **(view or {}))
    hull = [(-320, -92), (-100, -112), (160, -96), (300, -52), (345, 0), (300, 52), (160, 96), (-100, 112), (-320, 92), (-352, 0)]
    s.prism(hull, -30, 34, bevel=.1, detail=greeble(1.8, vents=4, seed=15))
    s.prism([(-260, -42), (160, -36), (225, 0), (160, 36), (-260, 42)], 34, 48, bevel=.22, detail=greeble(.6, seed=16))
    s.loft([[(x, y, 34) for x, y in [(195, -28), (290, -17), (325, 0), (290, 17), (195, 28), (175, 0)]],
            [(x, y, 56) for x, y in [(220, -13), (280, -8), (300, 0), (280, 8), (220, 13), (208, 0)]]], kind='canopy')
    s.cyl(-60, -60.1, 0, 48, 34, n=16)
    s.prism([(-90, -24), (-30, -24), (-30, 24), (-90, 24)], 48, 66, bevel=.25)
    s.cyl(-30, 90, -8, 58, 5, 4, n=8, bands=2); s.cyl(-30, 90, 8, 58, 5, 4, n=8, bands=2)
    for sg in (1, -1):
        wing = [(-250, 60), (120, 60), (40, 362), (-160, 382), (-262, 300)]
        s.prism(wing if sg > 0 else mir(wing), -6, 6, detail=greeble(1.4, vents=1, seed=17 + sg))
        for y in (92, 212):
            s.cyl(-370, -140, y * sg, 0, 28, 25, n=14, bands=2); s.nozzle(-395, y * sg, 0, 24)
        vprism(s, [(-340, 30), (-230, 30), (-205, 105), (-280, 110)], 52 * sg - 5, 52 * sg + 5)
    out = s.render() + insignia(s, -60, -262, 6, 21)
    tp = [((-420, y, 0), 12) for y in (92, 212, -92, -212)]
    return svg(common(s, rnd, [(80, 80), (720, 80), (720, 560), (100, 730)], (600, 190, 90), tp) + out)

def ship_boss(view=None):  # 보스: 숫자 군단 모함 — 쐐기형 거대 선체, 측면 선체, 함교 탑, 포탑 3기, 붉은 격납고
    rnd = random.Random(55)
    s = Scene(yaw=202, pitch=-62, roll=8, cx=405, cy=470, scale=.8, seed=10, **(view or {}))
    hull = [(-430, -140), (200, -130), (440, -55), (500, 0), (440, 55), (200, 130), (-430, 140), (-470, 0)]
    s.prism(hull, -55, 40, bevel=.08, detail=greeble(2.2, vents=6, seed=20))
    s.prism([(-390, -66), (260, -56), (350, 0), (260, 56), (-390, 66)], 40, 64, bevel=.14, detail=greeble(1.2, vents=3, seed=21))
    for sg in (1, -1):
        s.prism([(-440, 120 * sg), (300, 112 * sg), (380, 152 * sg), (300, 212 * sg), (-440, 220 * sg)], -42, 26, bevel=.1, detail=greeble(1.8, vents=3, seed=22 + sg))
        for y in (40, 165): s.nozzle(-505, y * sg, -5, 34)
        s.cyl(150, 420, 166 * sg, 20, 10, 8, n=10)
    s.face([(80, 60, 41), (210, 60, 41), (210, 122, 41), (80, 122, 41)], 'glow')
    s.face([(80, -122, 41), (210, -122, 41), (210, -60, 41), (80, -60, 41)][::-1], 'glow')
    for x, y in [(-120, -32), (80, -26), (250, -12)]:
        s.prism([(x - 28, y - 22), (x + 28, y - 22), (x + 34, y), (x + 28, y + 22), (x - 28, y + 22), (x - 34, y)], 64, 88, bevel=.2, detail=greeble(.6, seed=x))
        s.cyl(x + 20, x + 120, y - 8, 78, 6, 5, n=8); s.cyl(x + 20, x + 120, y + 8, 78, 6, 5, n=8)
    s.prism([(-360, -40), (-180, -40), (-150, 0), (-180, 40), (-360, 40)], 64, 170, bevel=.1, detail=greeble(1.3, vents=3, seed=25))
    vprism(s, [(-360, 64), (-180, 64), (-150, 170), (-360, 170)], -41, 41, detail=greeble(1.4, vents=2, seed=26))
    s.prism([(-330, -24), (-210, -24), (-195, 0), (-210, 24), (-330, 24)], 170, 220, bevel=.18, detail=greeble(.8, seed=27))
    s.face([(-205, -20, 205), (-205, 20, 205), (-196, 20, 214), (-196, -20, 214)], 'canopy')
    out = s.render() + insignia(s, -60, -178, 27, 28)
    a = s.proj((-270, 0, 220)); out.append(f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{a[0]+6:.1f}" y2="{a[1]-80:.1f}" stroke="#fff" stroke-width="6"/><line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{a[0]+6:.1f}" y2="{a[1]-80:.1f}" stroke="{INK}" stroke-width="3"/><line x1="{a[0]-14:.1f}" y1="{a[1]-40:.1f}" x2="{a[0]+22:.1f}" y2="{a[1]-46:.1f}" stroke="{INK}" stroke-width="2.4"/><circle cx="{a[0]+6:.1f}" cy="{a[1]-84:.1f}" r="6" fill="{RED}" stroke="{INK}" stroke-width="1.6"/>')
    tp = [((-560, y, -5), 20) for y in (40, 165, -40, -165)]
    return svg(common(s, rnd, [(50, 60), (750, 60), (750, 610), (50, 750)], (165, 175, 100), tp, nebula=4) + out)

if __name__ == '__main__':
    os.makedirs('out', exist_ok=True)
    which = sys.argv[1:] or ['S', 'H', 'D', 'C', 'boss']
    for n in which:
        open(f'out/e_{n}.svg', 'w').write(globals()['ship_' + n]())
    print('ok')
