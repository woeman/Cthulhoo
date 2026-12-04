"""Draws the Cthulhoo wordmark, the porthole-eye mark, the app icon and the favicon.

    python3 art/tools/draw_logo.py

Letters are IM Fell English SC outlines (SIL OFL), converted to paths so the logo
needs no font. The double O is drawn by hand: two riveted bathysphere portholes
whose glass is an eye with a cuttlefish's W-shaped pupil.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from svgkit import f, pt, poly, smooth, circle_path, ring_path, polar, svg, write, rng
import icon_head as head

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
FONT = os.path.join(ROOT, 'fonts', 'im-fell-english-sc-400.woff2')
OUT = os.path.join(ROOT, 'logo')

font = TTFont(FONT)
GS = font.getGlyphSet()
CMAP = font.getBestCmap()
CAP = font['OS/2'].sCapHeight          # 1417 units
ASC = 1500                              # our own top line for the layout


def glyph_path(ch, x, baseline, scale=1.0):
    """Outline of one character, placed at x with its baseline at `baseline` (SVG y-down)."""
    name = CMAP[ord(ch)]
    pen = SVGPathPen(GS, ntos=lambda v: f(v))
    tpen = TransformPen(pen, (scale, 0, 0, -scale, x, baseline))
    GS[name].draw(tpen)
    return pen.getCommands(), GS[name].width * scale


def text_paths(s, x, baseline, scale=1.0, tracking=0.0):
    out = []
    for ch in s:
        if ch == ' ':
            x += 500 * scale + tracking
            continue
        d, adv = glyph_path(ch, x, baseline, scale)
        out.append(d)
        x += adv + tracking
    return ' '.join(out), x


def w_pupil(cx, cy, L, A, T, rot=0.0, n=48):
    """Cuttlefish pupil: a band shaped like a W, pointed at both ends."""
    top, bot = [], []
    for i in range(n + 1):
        u = -1 + 2 * i / n
        yc = -A * math.cos(math.tau * u)          # ends and centre up, two valleys: a W
        t = T * (max(0.0, 1 - u * u) ** 0.55) * (1 + 0.35 * (1 + math.cos(math.tau * u + math.pi)) / 2)
        top.append((u * L, yc - t))
        bot.append((u * L, yc + t))
    pts = top + bot[::-1][1:-1]
    c, s = math.cos(rot), math.sin(rot)
    pts = [(cx + x * c - y * s, cy + x * s + y * c) for x, y in pts]
    return smooth(pts, close=True)


def porthole_eye(cx, cy, R, seed=1, rot=0.0, rivets=8, detail=1.0, weight=1.0):
    """One O: riveted frame, engraved iris, W pupil, a glint on the glass. Returns filled path data.

    detail scales the number of iris strokes; weight thickens the iris strokes and the limbus
    ring, for versions that must hold up small in a single colour."""
    r = rng(seed)
    parts = []
    # Frame with rivets punched through (evenodd).
    frame = ring_path(cx, cy, R, R * 0.79)
    for k in range(rivets):
        a = math.tau * (k + 0.5) / rivets
        x, y = polar(cx, cy, R * 0.895, a)
        frame += ' ' + circle_path(x, y, R * 0.052, ccw=True)
    parts.append(('frame', frame))
    # Iris: tapered burin strokes radiating from the pupil.
    strokes = []
    n = int(34 * detail)
    r1, r2 = R * 0.29, R * 0.585
    for k in range(n):
        a = math.tau * k / n + r.uniform(-0.04, 0.04)
        rr1 = r1 * r.uniform(0.95, 1.12)
        rr2 = r2 * r.uniform(0.9, 1.0)
        w1, w2 = 0.010 * weight, 0.043 * weight * r.uniform(0.8, 1.15)
        strokes.append(poly([polar(cx, cy, rr1, a - w1), polar(cx, cy, rr2, a - w2),
                             polar(cx, cy, rr2 * 1.01, a), polar(cx, cy, rr2, a + w2),
                             polar(cx, cy, rr1, a + w1)]))
    parts.append(('iris', ' '.join(strokes)))
    parts.append(('limbus', ring_path(cx, cy, R * (0.6 + 0.035 * weight), R * 0.6)))
    # Glint: a thin crescent of reflected light on the glass, upper left.
    g = []
    for i in range(13):
        a = math.radians(200 + i * 4.2)
        g.append(polar(cx, cy, R * 0.735, a))
    for i in range(13):
        a = math.radians(250.4 - i * 4.2)
        g.append(polar(cx, cy, R * (0.705 + 0.012 * math.sin(math.pi * i / 12)), a))
    parts.append(('glint', smooth(g, close=True)))
    parts.append(('pupil', w_pupil(cx, cy + R * 0.01, R * 0.41, R * 0.085, R * 0.078, rot)))
    return parts


def wordmark(tracking=95, with_tagline=False):
    baseline = ASC
    letters, x = text_paths('CTHULH', 0, baseline, tracking=tracking)
    R = CAP * 0.545
    cy = baseline - CAP / 2
    cx1 = x + R * 0.98
    cx2 = cx1 + 2 * R + R * 0.14
    eyes = porthole_eye(cx1, cy, R, seed=3) + porthole_eye(cx2, cy, R, seed=5, rot=math.radians(-7))
    width = cx2 + R + 60
    body = [f'<path d="{letters}"/>']
    for name, d in eyes:
        body.append(f'<path data-part="{name}" fill-rule="evenodd" d="{d}"/>')
    top = cy - R - 40
    height = baseline + 60
    if with_tagline:
        s = 0.34
        tag, tx = text_paths('A DAILY DESCENT', 0, 0, scale=s, tracking=210)
        tw = tx - 210
        ox = (width - tw) / 2
        ty = baseline + 860
        body.append(f'<path transform="translate({f(ox)} {f(ty)})" d="{tag}"/>')
        # Engraved rules either side of the tagline.
        ry = ty - CAP * s / 2
        body.append(f'<path d="{poly([(40, ry - 6), (ox - 160, ry - 6), (ox - 160, ry + 6), (40, ry + 6)])}"/>')
        body.append(f'<path d="{poly([(ox + tw + 160, ry - 6), (width - 40, ry - 6), (width - 40, ry + 6), (ox + tw + 160, ry + 6)])}"/>')
        # a small diamond at each inner end
        for xx in (ox - 110, ox + tw + 110):
            body.append(f'<path d="{poly([(xx, ry - 26), (xx + 26, ry), (xx, ry + 26), (xx - 26, ry)])}"/>')
        height = ty + 120
    vb = f"{f(-40)} {f(top)} {f(width + 40)} {f(height - top)}"
    return '<g fill="currentColor">' + ''.join(body) + '</g>', vb, (width + 40) / 10, (height - top) / 10


def draw(parts, colours):
    """Fill each named part of a porthole eye with its own colour."""
    return ''.join(f'<path fill="{colours[n]}" fill-rule="evenodd" d="{d}"/>' for n, d in parts)


def sleeper_icon(S=512, k=1.0):
    """The app icon's picture: the Sleeper rising out of the Stygian Dark, wings spread, its
    eyes the two glowing portholes. Full bleed. Returns SVG body markup."""
    lines = ''.join(
        f'<path d="M0 {f(y)} C 128 {f(y - 5 + 4 * math.sin(y))} 256 {f(y + 5)} 384 {f(y - 3)} S 512 {f(y + 2)} 512 {f(y + 2)}"/>'
        for y in [i * 9 + 4 for i in range(57)])
    snow = rng(11)
    motes = ''.join(f'<circle cx="{f(snow.uniform(0, S))}" cy="{f(snow.uniform(0, S))}" r="{f(snow.uniform(0.8, 2.2))}" fill="#9fe9f5" opacity="{f(snow.uniform(0.15, 0.55))}"/>' for _ in range(60))
    es, R = head.eyes(k)
    tents = head.tentacles(k)
    col = {'frame': '#1b2a31', 'iris': '#a8f2fb', 'limbus': '#58d3ea', 'glint': '#eafcfd', 'pupil': '#010406'}
    parts = []
    for cx, cy, s in es:
        parts += porthole_eye(cx, cy, R, seed=3 if s < 0 else 5, rot=0 if s < 0 else math.radians(-7), rivets=8, detail=0.7, weight=1.3)
    cut = '#02070a'
    dome = head.dome(k)
    out = []
    # wings, behind everything
    for mem, bones, hatch in head.wings(k):
        out.append(f'<path d="{mem}" fill="url(#wing)" stroke="{cut}" stroke-width="{f(3.5 * k)}" stroke-linejoin="round"/>')
        out.append(f'<path fill="{cut}" opacity="0.8" d="{" ".join(hatch)}"/>')
        out.append(f'<path fill="#3e6670" d="{" ".join(bones)}"/>')
    for d, *_ in tents:
        out.append(f'<path d="{d}" fill="url(#tent)" stroke="{cut}" stroke-width="{f(4 * k)}" stroke-linejoin="round"/>')
    sk = ''.join(f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(rr)}"/>' for x, y, rr in head.suckers(tents, k))
    out.append(f'<g fill="#a8e9f2" opacity="0.5">{sk}</g>')
    out.append(f'<path d="{dome}" fill="url(#skin)" stroke="{cut}" stroke-width="{f(4.5 * k)}"/>')
    out.append(f'<path clip-path="url(#domeclip)" fill="{cut}" opacity="0.9" d="{" ".join(head.hatching(k))}"/>')
    out.append(f'<path fill="{cut}" d="{" ".join(head.brows(k))}"/>')
    sockets = ''.join(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(R * 1.1)}"/>' for cx, cy, _ in es)
    glass = ''.join(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(R * 0.8)}" fill="url(#glass)"/>'
                    f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(R * 0.6)}" fill="url(#iris)"/>' for cx, cy, _ in es)
    glows = ''.join(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(R * 2.4)}" fill="url(#eyeglow)"/>' for cx, cy, _ in es)
    rims = ''.join(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(R - 1)}"/>' for cx, cy, _ in es)
    hy = 256 + (210 - 256) * k
    return (
        '<defs>'
        f'<clipPath id="domeclip"><path d="{dome}"/></clipPath>'
        '<radialGradient id="sea" cx="50%" cy="38%" r="78%">'
        '<stop offset="0" stop-color="#11384b"/><stop offset="0.5" stop-color="#061420"/><stop offset="1" stop-color="#010307"/>'
        '</radialGradient>'
        '<radialGradient id="halo" cx="50%" cy="50%" r="50%">'
        '<stop offset="0" stop-color="#58d3ea" stop-opacity="0.42"/><stop offset="0.55" stop-color="#58d3ea" stop-opacity="0.12"/><stop offset="1" stop-color="#58d3ea" stop-opacity="0"/>'
        '</radialGradient>'
        '<radialGradient id="skin" cx="38%" cy="26%" r="78%">'
        '<stop offset="0" stop-color="#6c9ea6"/><stop offset="0.32" stop-color="#335a63"/><stop offset="0.72" stop-color="#142c34"/><stop offset="1" stop-color="#07141a"/>'
        '</radialGradient>'
        '<linearGradient id="tent" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0" stop-color="#3a646d"/><stop offset="0.55" stop-color="#25474f"/><stop offset="1" stop-color="#173038"/>'
        '</linearGradient>'
        '<linearGradient id="wing" x1="0.5" y1="0" x2="0.5" y2="1">'
        '<stop offset="0" stop-color="#2a4e58"/><stop offset="1" stop-color="#0d1e24"/>'
        '</linearGradient>'
        '<linearGradient id="lid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#264851"/><stop offset="1" stop-color="#3b6770"/></linearGradient>'
        '<radialGradient id="eyeglow" cx="50%" cy="50%" r="50%">'
        '<stop offset="0.25" stop-color="#7fe6f5" stop-opacity="0.8"/><stop offset="0.55" stop-color="#58d3ea" stop-opacity="0.25"/><stop offset="1" stop-color="#58d3ea" stop-opacity="0"/>'
        '</radialGradient>'
        '<radialGradient id="iris" cx="50%" cy="50%" r="50%">'
        '<stop offset="0.3" stop-color="#8deef8"/><stop offset="1" stop-color="#0b3a46" stop-opacity="0.4"/>'
        '</radialGradient>'
        '<radialGradient id="glass" cx="50%" cy="50%" r="50%">'
        '<stop offset="0" stop-color="#10505d"/><stop offset="1" stop-color="#041018"/>'
        '</radialGradient>'
        '</defs>'
        f'<rect width="{S}" height="{S}" fill="url(#sea)"/>'
        f'<g fill="none" stroke="#58d3ea" stroke-opacity="0.09" stroke-width="1.6">{lines}</g>'
        f'{motes}'
        f'<ellipse cx="256" cy="{f(hy)}" rx="{f(240 * k)}" ry="{f(220 * k)}" fill="url(#halo)"/>'
        + ''.join(out)
        + f'<g fill="{cut}">{sockets}</g>'
        + glows + glass + draw(parts, col)
        + f'<g fill="none" stroke="#7fe6f5" stroke-opacity="0.6" stroke-width="{f(1.6 * k)}">{rims}</g>'
        + ''.join(f'<path d="{lid}" fill="url(#lid)"/><path d="{edge}" fill="{cut}"/>' for lid, edge in head.lids(k))
    )


def sleeper_monochrome(k=0.7):
    """The Sleeper in white on transparent, for Android's themed icons: the system keeps only
    the shape and paints it in the person's colours, so every line is a cut."""
    es, R = head.eyes(k)
    tents = head.tentacles(k)
    parts = []
    for cx, cy, s in es:
        parts += [(n, d) for n, d in porthole_eye(cx, cy, R, seed=3 if s < 0 else 5, rot=0 if s < 0 else math.radians(-7), rivets=6)
                  if n in ('frame', 'pupil')]
    dome = head.dome(k)
    m = ['<rect width="512" height="512" fill="#000"/>']
    for mem, bones, hatch in head.wings(k):
        m.append(f'<path d="{mem}" fill="#fff"/>')
        m.append(f'<path fill="#000" d="{" ".join(hatch)}"/>')
        m.append(f'<path fill="#fff" stroke="#000" stroke-width="{f(3 * k)}" d="{" ".join(bones)}"/>')
    for d, *_ in tents:
        m.append(f'<path d="{d}" fill="#fff" stroke="#000" stroke-width="{f(6 * k)}" stroke-linejoin="round"/>')
    m.append('<g fill="#000">' + ''.join(f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(rr * 0.85)}"/>' for x, y, rr in head.suckers(tents, k)) + '</g>')
    m.append(f'<path d="{dome}" fill="#fff" stroke="#000" stroke-width="{f(7 * k)}"/>')
    m.append(f'<path fill="#000" clip-path="url(#domeclip)" d="{" ".join(head.hatching(k))}"/>')
    m.append(f'<path fill="#000" d="{" ".join(head.brows(k))}"/>')
    m.append('<g fill="#000">' + ''.join(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(R * 1.12)}"/>' for cx, cy, _ in es) + '</g>')
    # each eye: the riveted frame, a solid glowing iris, the W pupil cut out of it
    m.append(''.join(f'<path fill="#fff" fill-rule="evenodd" d="{d}"/>' for n, d in parts if n == 'frame'))
    m.append(''.join(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(R * 0.66)}" fill="#fff"/>' for cx, cy, _ in es))
    m.append(''.join(f'<path fill="#000" fill-rule="evenodd" d="{d}"/>' for n, d in parts if n == 'pupil'))
    m.append(''.join(f'<path d="{lid}" fill="#fff"/><path d="{edge}" fill="#000"/>' for lid, edge in head.lids(k)))
    return (f'<defs><clipPath id="domeclip"><path d="{dome}"/></clipPath>'
            '<mask id="cut" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">'
            + ''.join(m) + '</mask></defs><rect width="512" height="512" fill="#fff" mask="url(#cut)"/>')

def main():
    os.makedirs(OUT, exist_ok=True)
    g, vb, w, h = wordmark()
    write(os.path.join(OUT, 'wordmark.svg'), svg(w, h, g, viewbox=vb, title='Cthulhoo',
          desc='Wordmark: IM Fell English SC capitals, the double O drawn as riveted portholes with W-pupilled eyes. Uses currentColor.'))
    g, vb, w, h = wordmark(with_tagline=True)
    write(os.path.join(OUT, 'lockup.svg'), svg(w, h, g, viewbox=vb, title='Cthulhoo: a daily descent',
          desc='Wordmark with tagline. Uses currentColor.'))

    # The mark: just the two portholes.
    R = 100
    parts = porthole_eye(R + 6, R + 6, R, seed=3) + porthole_eye(3 * R + 20, R + 6, R, seed=5, rot=math.radians(-7))
    body = '<g fill="currentColor">' + ''.join(f'<path data-part="{n}" fill-rule="evenodd" d="{d}"/>' for n, d in parts) + '</g>'
    write(os.path.join(OUT, 'mark.svg'), svg(4 * R + 26, 2 * R + 12, body, title='Cthulhoo mark',
          desc='The double O: two porthole eyes. Uses currentColor.'))

    # App icon, 512 x 512, full bleed (the platform rounds the corners).
    write(os.path.join(OUT, 'app-icon.svg'), svg(512, 512, sleeper_icon(), title='Cthulhoo app icon',
          desc='The Sleeper rising out of the Stygian Dark, bat wings spread, scowling through two glowing porthole eyes. Full bleed; the platform applies its own corner mask.'))

    # Maskable app icon: the same picture scaled into the safe circle (radius 40 % of the icon)
    # that every Android launcher shape keeps, so a circle or squircle never cuts a wing.
    write(os.path.join(OUT, 'app-icon-maskable.svg'), svg(512, 512, sleeper_icon(k=0.8),
          title='Cthulhoo app icon (maskable)',
          desc='The Sleeper, wings spread, scowling through two glowing porthole eyes, drawn inside the central safe circle for Android and installed web apps. Full bleed.'))

    # Monochrome icon for Android's themed icons. Only its shape counts: the system paints it
    # in the user's colours, so the engraving is all cuts through a white silhouette.
    write(os.path.join(OUT, 'app-icon-monochrome.svg'), svg(512, 512, sleeper_monochrome(),
          title='Cthulhoo app icon (monochrome)',
          desc='The Sleeper in white on transparent, inside the central safe circle, for Android themed icons. Only the shape is used.'))

    # Favicon: one porthole eye, bold.
    R = 30
    parts = porthole_eye(32, 32, R, seed=3, rivets=6, detail=0.6)
    col = {'frame': '#9fb3b8', 'iris': '#7fe6f5', 'limbus': '#58d3ea', 'glint': '#dcf4f5', 'pupil': '#010406'}
    fav = (f'<rect width="64" height="64" rx="12" fill="#061420"/>'
           f'<circle cx="32" cy="32" r="{f(R * 0.8)}" fill="#0b3a46"/>' + draw(parts, col))
    write(os.path.join(OUT, 'favicon.svg'), svg(64, 64, fav, title='Cthulhoo'))
    print('logo assets written to', OUT)


if __name__ == '__main__':
    main()
