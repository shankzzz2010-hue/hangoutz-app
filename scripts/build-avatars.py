"""Generates the default profile pictures in assets/images/avatars/ (illustrated, not real people).

Run: python3 scripts/build-avatars.py   (needs Pillow). Deterministic: same files every run.
"""
import os, random
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'images', 'avatars')
N, S, K = 24, 256, 4  # count, output size, supersampling
BGS = ['#F2C14E', '#7FB7BE', '#9BC995', '#F4A6A6', '#B8A1E3', '#F7D59C', '#8EC5FC', '#FFB48F',
       '#A0E7E5', '#C9E4A6', '#E8C5E5', '#FAD4C0']
SKIN = ['#F9D7B9', '#EFC09A', '#D9A47E', '#B9805A', '#8D5A3B', '#6B4128']
HAIR = ['#1F1A17', '#3B2A20', '#6B4423', '#A0522D', '#D9A441', '#2E2E3A', '#7A3E5A', '#C4C4C4']
SHIRT = ['#111214', '#26292E', '#E3141F', '#2B6CB0', '#2BB673', '#F3F1EC', '#6B46C1', '#DD6B20']

def avatar(i):
    r = random.Random(1000 + i)
    W = S * K
    im = Image.new('RGB', (W, W), BGS[i % len(BGS)])
    d = ImageDraw.Draw(im)
    u = W / 256
    skin, hair, shirt = r.choice(SKIN), r.choice(HAIR), r.choice(SHIRT)
    # shoulders
    d.ellipse([40*u, 190*u, 216*u, 330*u], fill=shirt)
    d.rectangle([108*u, 160*u, 148*u, 205*u], fill=skin)  # neck
    style = r.randrange(5)
    cx, cy, rx, ry = 128*u, 120*u, 56*u, 64*u
    if style in (1, 3):  # long hair behind
        d.rounded_rectangle([cx-rx-12*u, cy-ry, cx+rx+12*u, cy+ry+40*u], 40*u, fill=hair)
    d.ellipse([cx-rx, cy-ry, cx+rx, cy+ry], fill=skin)
    d.ellipse([cx-rx-8*u, cy-6*u, cx-rx+10*u, cy+18*u], fill=skin)   # ears
    d.ellipse([cx+rx-10*u, cy-6*u, cx+rx+8*u, cy+18*u], fill=skin)
    # hair on top
    if style == 0:
        d.pieslice([cx-rx-4*u, cy-ry-8*u, cx+rx+4*u, cy+ry-30*u], 180, 360, fill=hair)
    elif style == 1:
        d.pieslice([cx-rx-8*u, cy-ry-12*u, cx+rx+8*u, cy+ry-20*u], 170, 370, fill=hair)
    elif style == 2:  # buzz
        d.chord([cx-rx, cy-ry, cx+rx, cy+ry-50*u], 180, 360, fill=hair)
    elif style == 3:  # fringe
        d.pieslice([cx-rx-6*u, cy-ry-10*u, cx+rx+6*u, cy+ry-10*u], 180, 360, fill=hair)
    else:  # bun
        d.ellipse([cx-24*u, cy-ry-34*u, cx+24*u, cy-ry+10*u], fill=hair)
        d.pieslice([cx-rx-4*u, cy-ry-6*u, cx+rx+4*u, cy+ry-34*u], 180, 360, fill=hair)
    # eyes, cheeks, smile
    ey = cy + 8*u
    for ex in (cx-20*u, cx+20*u):
        d.ellipse([ex-6*u, ey-7*u, ex+6*u, ey+7*u], fill='#1F1A17')
    if r.random() < 0.3:  # glasses
        for ex in (cx-20*u, cx+20*u):
            d.ellipse([ex-15*u, ey-14*u, ex+15*u, ey+14*u], outline='#1F1A17', width=int(4*u))
        d.line([cx-5*u, ey, cx+5*u, ey], fill='#1F1A17', width=int(4*u))
    blush = '#F08A8A'
    d.ellipse([cx-40*u, ey+14*u, cx-24*u, ey+24*u], fill=blush)
    d.ellipse([cx+24*u, ey+14*u, cx+40*u, ey+24*u], fill=blush)
    d.arc([cx-16*u, ey+14*u, cx+16*u, ey+38*u], 20, 160, fill='#1F1A17', width=int(5*u))
    return im.resize((S, S), Image.LANCZOS)

os.makedirs(OUT, exist_ok=True)
for i in range(N):
    avatar(i).save(os.path.join(OUT, f'a{i:02d}.png'), optimize=True)
print('wrote', N, 'avatars')
