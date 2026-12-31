"""Draws assets/images/skyline.svg: Marina Bay in reds, for Home in light mode (ADR-099).

Everything that matters sits in the middle 560 units, so a phone shows it whole and a laptop gets
more shore on both sides. Our own drawing: change it here, then run  python3 scripts/build-skyline.py
"""
import math, random

W, H, SHORE = 1600, 440, 330
random.seed(8)
out = []
add = out.append
f = lambda n: f"{n:.1f}".rstrip("0").rstrip(".")


def cloud(x, y, s, fill, o):
    """A flat bottom and a few round heaps."""
    p = [(0, 0, 26), (34, -20, 34), (78, -34, 44), (126, -16, 34), (160, 0, 24)]
    c = "".join(f'<circle cx="{f(x + a * s)}" cy="{f(y + b * s)}" r="{f(r * s)}"/>' for a, b, r in p)
    add(f'<g fill="{fill}" opacity="{o}" clip-path="url(#over{int(y)})">{c}<rect x="{f(x)}" y="{f(y - 10 * s)}" width="{f(160 * s)}" height="{f(10 * s)}"/></g>')
    return f'<clipPath id="over{int(y)}"><rect x="0" y="0" width="{W}" height="{f(y)}"/></clipPath>'


def blocks(xs, top, bottom, fill, line):
    """Far buildings: a face, a shaded side, and quiet window lines."""
    for x in xs:
        w = random.randint(20, 34)
        h = random.randint(top, bottom)
        y = SHORE - h
        add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fill}"/>')
        add(f'<rect x="{x + w * 0.68:.0f}" y="{y}" width="{w * 0.32:.0f}" height="{h}" fill="{line}" opacity=".45"/>')
        for k in range(y + 8, SHORE - 4, 7):
            add(f'<path d="M{x + 3} {k}h{w * 0.55:.0f}" stroke="{line}" stroke-width="1" opacity=".55"/>')


def tree(x, y, r, fill):
    for a, b, k in ((0, 0, 1), (-0.8, 0.35, 0.72), (0.85, 0.3, 0.76), (-0.3, -0.55, 0.66), (0.45, -0.5, 0.6)):
        add(f'<circle cx="{f(x + a * r)}" cy="{f(y + b * r)}" r="{f(r * k)}" fill="{fill}"/>')


defs = [cloud(430, 120, 1.15, "#F8C4C8", 0.75), cloud(985, 104, 1.05, "#F8C4C8", 0.7), cloud(700, 190, 0.8, "#FAD3D6", 0.8),
        cloud(60, 150, 1.4, "#FAD3D6", 0.8), cloud(1330, 172, 1.2, "#FAD3D6", 0.8)]

# Far town, right across, paler the further it is.
blocks(range(20, 520, 38), 26, 92, "#F9CDD0", "#F3AEB4")
blocks(range(1090, 1580, 37), 24, 88, "#F9CDD0", "#F3AEB4")
blocks((742, 768, 792, 822, 850, 876), 62, 142, "#F4AEB4", "#E98891")
blocks((728, 806, 862, 900), 38, 84, "#F7C0C4", "#EFA0A7")

# Marina Bay Sands: three towers that widen to the ground, each with a lit face and a shaded one.
def tower(x):
    top, foot = 142, SHORE - 6
    add(f'<path d="M{x} {top}h30C{x + 30} {top + 90} {x + 28} {foot - 60} {x + 36} {foot}h-46C{x - 2} {foot - 60} {x + 1} {top + 90} {x} {top}z" fill="url(#lit)"/>')
    add(f'<path d="M{x + 30} {top}h22C{x + 53} {top + 80} {x + 56} {foot - 60} {x + 66} {foot}h-30C{x + 28} {foot - 60} {x + 30} {top + 90} {x + 30} {top}z" fill="url(#shade)"/>')
    for k in range(top + 8, foot - 4, 6):
        t = (k - top) / (foot - top)
        add(f'<path d="M{f(x + 2 - 9 * t ** 3)} {k}h{f(26 + 10 * t ** 3)}" stroke="#fff" stroke-width="1" opacity=".33"/>')
    for k in (7, 14, 21):
        add(f'<path d="M{x + k} {top + 2}C{x + k} {top + 90} {x + k - 1} {foot - 60} {x + k - 4} {foot}" stroke="#C32338" stroke-width=".7" opacity=".35" fill="none"/>')
add('<g transform="translate(18 0)">')
for x in (552, 622, 692):
    tower(x)
# The park on top: one long boat, its underside in shade, and palms.
add('<path d="M528 141C590 128 700 122 796 126C790 138 764 144 728 146L552 153C538 153 530 149 528 141z" fill="#B3142B"/>')
add('<path d="M528 141C590 128 700 122 796 126C740 130 620 133 528 141z" fill="#E4596A"/>')
for i in range(26):
    x = 546 + i * 9
    add(f'<circle cx="{x}" cy="{f(133.5 - 0.031 * (x - 546) - random.random() * 2)}" r="{f(1.8 + random.random() * 1.6)}" fill="#8E0E22"/>')
add('<rect x="600" y="122" width="26" height="8" rx="2" fill="#CF3A4C"/><rect x="684" y="117" width="30" height="8" rx="2" fill="#CF3A4C"/>')

# The mall at its feet: two long roofs with ribs.
add(f'<path d="M520 {SHORE}C560 292 640 290 700 304C740 290 800 296 836 {SHORE}z" fill="#D6384B"/>')
add(f'<path d="M520 {SHORE}C560 300 640 298 700 311C740 299 800 303 836 {SHORE}z" fill="#E9707D"/>')
for i in range(30):
    x = 540 + i * 10
    add(f'<path d="M{x} {SHORE}V{f(314 - 8 * math.sin((x - 520) / 316 * math.pi))}" stroke="#B91E33" stroke-width="1" opacity=".45"/>')
add('</g>')

# The lotus museum.
for a in (-64, -40, -18, 18, 40, 64, 0):
    l = 38 - abs(a) * 0.13
    add(f'<path d="M0 0C-9 {f(-l * 0.4)} -7 {f(-l * 0.85)} 0 {f(-l)}C7 {f(-l * 0.85)} 9 {f(-l * 0.4)} 0 0z" transform="translate(862 {SHORE - 2}) scale(1.15) rotate({a})" fill="{"#FFF7F7" if abs(a) != 40 else "#FBDDE0"}" stroke="#EFA0A7" stroke-width=".8"/>')

# The Flyer: rim, spokes, cabins, and the legs it stands on.
cx, cy, r = 966, 214, 82
add(f'<path d="M{cx} {cy}L{cx - 34} {SHORE}M{cx} {cy}L{cx + 34} {SHORE}" stroke="#B3142B" stroke-width="5" stroke-linecap="round"/>')
add(f'<path d="M{cx} {cy}L{cx - 14} {SHORE}M{cx} {cy}L{cx + 14} {SHORE}" stroke="#D6384B" stroke-width="3"/>')
for i in range(28):
    a = i / 28 * 2 * math.pi
    add(f'<path d="M{cx} {cy}L{f(cx + r * math.cos(a))} {f(cy + r * math.sin(a))}" stroke="#D6384B" stroke-width="1" opacity=".7"/>')
add(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="#C31B32" stroke-width="4.5"/><circle cx="{cx}" cy="{cy}" r="{r - 8}" fill="none" stroke="#C31B32" stroke-width="1.6"/>')
for i in range(28):
    a = i / 28 * 2 * math.pi
    x, y = cx + (r + 6) * math.cos(a), cy + (r + 6) * math.sin(a)
    add(f'<rect x="{f(x - 4.5)}" y="{f(y - 3.2)}" width="9" height="6.4" rx="2.6" fill="#B3142B"/>')
add(f'<circle cx="{cx}" cy="{cy}" r="7" fill="#9E0A1E"/><circle cx="{cx}" cy="{cy}" r="2.6" fill="#F4AEB4"/>')
add(f'<path d="M{cx - 66} {SHORE}v-15q66 -14 132 0v15z" fill="#D6384B"/><path d="M{cx - 58} {SHORE - 7}h116" stroke="#F7C0C4" stroke-width="2" stroke-dasharray="7 4"/>')
city = "".join(out)

# The bay, with the town upside down in it.
water = [f'<rect x="0" y="{SHORE}" width="{W}" height="{H - SHORE}" fill="url(#bay)"/>',
         f'<g transform="translate(0 {SHORE * 2}) scale(1 -1)" opacity=".2" clip-path="url(#up)">{city}</g>',
         f'<rect x="0" y="{SHORE}" width="{W}" height="{H - SHORE}" fill="url(#fade)"/>']
for _ in range(90):
    y = SHORE + 6 + random.random() ** 1.3 * 84
    water.append(f'<path d="M{random.randint(0, W)} {f(y)}h{random.randint(16, 74)}" stroke="#fff" stroke-width="{f(1 + (y - SHORE) / 90)}" stroke-linecap="round" opacity="{f(0.12 + random.random() * 0.2)}"/>')

# The near shore: trees that frame it, darker the nearer they are.
out = []
add = out.append
for x0, x1 in ((0, 566), (884, 900), (1024, W)):
    x = x0
    while x < x1:
        tree(x, SHORE - 4, random.randint(8, 15), random.choice(("#C22A3E", "#B31C32", "#CC3B4D")))
        x += random.randint(12, 22)
add(f'<rect x="0" y="{SHORE - 1}" width="{W}" height="4" rx="2" fill="#A3132A"/>')
for x, y, r in ((556, 402, 30), (520, 384, 38), (486, 372, 46), (440, 384, 44), (396, 370, 52), (340, 398, 44), (262, 408, 40), (120, 404, 44), (20, 398, 48)):
    for xx in (x, W + 8 - x):
        tree(xx, y, r * 0.62, random.choice(("#9E0F25", "#8B0B1F")))
        tree(xx + 10, y + 22, r * 0.6, "#7A0819")
near = "".join(out)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMax slice"><defs>
<linearGradient id="lit" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#EE8E97"/><stop offset="1" stop-color="#E0505F"/></linearGradient>
<linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#D84859"/><stop offset="1" stop-color="#BE1F35"/></linearGradient>
<linearGradient id="bay" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#E25566"/><stop offset=".55" stop-color="#EE8E97"/><stop offset="1" stop-color="#F7C0C4"/></linearGradient>
<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset=".45" stop-color="#FCE4E5" stop-opacity="0"/><stop offset="1" stop-color="#FCE4E5"/></linearGradient>
<linearGradient id="low" x1="0" y1="0" x2="0" y2="1"><stop offset=".84" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<mask id="end"><rect width="{W}" height="{H}" fill="url(#low)"/></mask>
<clipPath id="up"><rect x="0" y="{SHORE - (H - SHORE)}" width="{W}" height="{H - SHORE}"/></clipPath>{"".join(defs)}</defs>
<g mask="url(#end)">{city}{"".join(water)}{near}</g></svg>'''
open("assets/images/skyline.svg", "w").write(svg)
print(len(svg) // 1024, "KB")

# The same bay after dark, for dark mode (ADR-100): every pink steps down to a deep red, the bay
# melts into the near-black page, and the lights come on.
import colorsys, re

NIGHT = "#000000"


def night(m):
    h = m.group(0)
    if h.upper() == "#FCE4E5":
        return NIGHT
    r, g, b = (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))
    hue, l, sat = colorsys.rgb_to_hls(r, g, b)
    # Pale things were far away or sky: at night those are the darkest.
    l2 = 0.17 + (0.9 - l) * 0.12 if l > 0.72 else l * 0.62
    r, g, b = colorsys.hls_to_rgb(hue, l2, min(sat, 0.62 if l > 0.72 else 0.78))
    return "#%02X%02X%02X" % tuple(round(x * 255) for x in (r, g, b))


dark = re.sub(r"#[0-9A-Fa-f]{6}", night, svg).replace('stroke="#fff"', 'stroke="#FFD9A0"')
random.seed(21)
lights = []
for x0, x1, top in ((560, 780, 150), (742, 900, 200), (20, 520, 262), (1090, 1590, 262)):
    for _ in range(46):
        x, y = random.randint(x0, x1), random.randint(top, SHORE - 10)
        lights.append(f'<rect x="{x}" y="{y}" width="2.4" height="2.4" fill="#FFC878" opacity="{f(0.35 + random.random() * 0.5)}"/>')
stars = [f'<circle cx="{random.randint(0, W)}" cy="{random.randint(4, 120)}" r="{f(0.5 + random.random() * 0.9)}" fill="#fff" opacity="{f(0.2 + random.random() * 0.5)}"/>' for _ in range(90)]
rim = "".join(f'<circle cx="{f(cx + (r + 6) * math.cos(i / 28 * 2 * math.pi))}" cy="{f(cy + (r + 6) * math.sin(i / 28 * 2 * math.pi))}" r="2" fill="#FFD9A0"/>' for i in range(28))
deck = "".join(f'<circle cx="{560 + i * 12}" cy="{f(140 - 0.022 * i * 12)}" r="1.5" fill="#FFD9A0"/>' for i in range(20))
dark = dark.replace('<g mask="url(#end)">', '<g mask="url(#end)">' + "".join(stars), 1)
i = dark.index('<rect x="0" y="330" width="1600"')
dark = dark[:i] + "".join(lights) + rim + deck + dark[i:]
open("assets/images/skyline-night.svg", "w").write(dark)
