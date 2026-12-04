"""Draws Cthulhoo's home-screen icons: the Sleeper rising out of the Stygian Dark.

    python3 art/tools/draw_app_icon.py

Writes, in art/logo/:
  app-icon.svg             full bleed, for iOS, stores and the apple-touch-icon
  app-icon-maskable.svg    the same picture with the head and eyes inside the middle 80 % circle,
                           for Android launchers, which cut circles and squircles
  app-icon-monochrome.svg  one bold white silhouette on transparent, with the eyes cut through,
                           for Android's themed icons (they keep only the shape)
  favicon.svg              a simplified head for browser tabs (reads at 16 px)
Then run `node art/tools/render-pngs.cjs` for the PNGs.

Everything is plain geometry, so it is seeded and repeatable.
"""
import math
import os
import random

HERE = os.path.dirname(os.path.abspath(__file__))
LOGO = os.environ.get('ICON_OUT') or os.path.join(HERE, '..', 'logo')

CYAN = '#58d3ea'
CYAN_HI = '#9fe9f5'
GREEN = '#b6ec66'
GREEN_HI = '#e9ffc2'
MAGENTA = '#ff69d3'
INK = '#04111a'
INK_EDGE = '#0b2a37'


def f(x):
    return f'{x:.1f}'.rstrip('0').rstrip('.')


# ---------------------------------------------------------------- geometry

def tentacle(x0, y0, heading, length, w0, curl, steps=70, twist=0.0, early=0.15, k=2.4, pw=2.2):
    """A tapering tentacle whose tip curls into a spiral.

    heading: start direction in radians (0 = right, -pi/2 = up).
    curl: total turn in radians, most of it near the tip (signed).
    Returns (outline points, centreline with widths).
    """
    pts = []
    x, y, a = x0, y0, heading
    ds = length / steps
    for i in range(steps + 1):
        t = i / steps
        w = w0 * (1 - t) ** 1.15 + 0.9
        pts.append((x, y, a, w))
        # turn slowly at first, then wind up hard at the tip
        da = curl * (early + k * t ** pw) / steps + twist * math.sin(t * math.pi * 2) / steps
        a += da
        step = ds * (1 - 0.55 * t)
        x += math.cos(a) * step
        y += math.sin(a) * step
    left, right = [], []
    for x, y, a, w in pts:
        nx, ny = -math.sin(a), math.cos(a)
        left.append((x + nx * w / 2, y + ny * w / 2))
        right.append((x - nx * w / 2, y - ny * w / 2))
    return left + right[::-1], pts


def poly_path(pts):
    """A smooth closed path through points (Catmull-Rom as cubic Béziers)."""
    n = len(pts)
    d = [f'M{f(pts[0][0])} {f(pts[0][1])}']
    for i in range(n):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d.append(f'C{f(c1[0])} {f(c1[1])} {f(c2[0])} {f(c2[1])} {f(p2[0])} {f(p2[1])}')
    return ' '.join(d) + 'Z'


def open_path(pts):
    d = [f'M{f(pts[0][0])} {f(pts[0][1])}']
    for i in range(len(pts) - 1):
        p0 = pts[max(i - 1, 0)]
        p1, p2 = pts[i], pts[i + 1]
        p3 = pts[min(i + 2, len(pts) - 1)]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d.append(f'C{f(c1[0])} {f(c1[1])} {f(c2[0])} {f(c2[1])} {f(p2[0])} {f(p2[1])}')
    return ' '.join(d)


def suckers(centre, side, every=5, start=8, stop=0.8):
    """Sucker rings along one side (side = +1 or -1) of a tentacle centreline."""
    out = []
    n = len(centre)
    for i in range(start, int(n * stop), every):
        x, y, a, w = centre[i]
        nx, ny = -math.sin(a), math.cos(a)
        r = max(w * 0.17, 0.9)
        cx, cy = x + side * nx * w * 0.30, y + side * ny * w * 0.30
        out.append((cx, cy, r))
    return out


def head_outline(cx, top, w, h):
    """The Sleeper's mantle: a heavy, slightly lopsided dome with a brow ridge."""
    pts = []
    for i in range(48):
        t = i / 48 * 2 * math.pi
        # superellipse-ish dome, flattened below the brow
        sx = math.sin(t)
        sy = -math.cos(t)
        rx = w / 2 * (1 + 0.04 * math.sin(3 * t))
        ry = h / 2 * (1.0 if sy < 0 else 0.62)
        px = cx + rx * (abs(sx) ** 0.82) * (1 if sx >= 0 else -1)
        py = top + h / 2 + ry * sy
        pts.append((px, py))
    return pts


# ---------------------------------------------------------------- the picture

def creature(S, scale=1.0, mono=False, seed=7):
    """The Sleeper: mantle, two eyes, a beard of face tentacles, two great arms.

    Returns (defs, body markup, light markup). Scaled about the icon's centre.
    """
    R = random.Random(seed)
    c = S / 2

    def T(x, y):  # place a point drawn on a 512 grid, scaled about the centre
        return (c + (x - 256) * scale * S / 512, c + (y - 256) * scale * S / 512)

    def L(v):
        return v * scale * S / 512

    shapes = []   # (path d) all filled with the body
    lights = []   # (path d, stroke width, colour, opacity) phosphor engraving on the body
    sucks = []

    # Great arms rising from below, curling over the shoulders.
    arms = [
        (118, 590, -1.47, 720, 88, -5.8, -1.0),   # left: rises beside the head and spirals outward at the top
        (394, 590, -1.67, 720, 88, 5.8, 1.0),  # right: mirror
        (190, 600, -2.30, 330, 56, 4.2, 0),    # low left, coiling back in
        (322, 600, -0.84, 330, 56, -4.2, 0),   # low right
    ]
    arm_centres = []
    for x0, y0, hd, ln, w0, cu, tw in arms:
        ox, oy = T(x0, y0)
        outline, centre = tentacle(ox, oy, hd, L(ln), L(w0), cu, twist=tw, early=0.0, k=6, pw=5)
        shapes.append(poly_path(outline))
        arm_centres.append((centre, 1 if cu > 0 else -1))

    # Face tentacles: a beard hanging under the eyes, swaying and curling.
    beard = [
        (200, 300, 2.05, 190, 36, -3.2),
        (228, 312, 1.80, 230, 38, 2.6),
        (256, 316, 1.57, 250, 40, -2.8),
        (284, 312, 1.34, 230, 38, -2.6),
        (312, 300, 1.09, 190, 36, 3.2),
        (180, 286, 2.45, 150, 28, 2.8),
        (332, 286, 0.69, 150, 28, -2.8),
    ]
    beard_centres = []
    for x0, y0, hd, ln, w0, cu in beard:
        ox, oy = T(x0, y0)
        outline, centre = tentacle(ox, oy, hd, L(ln), L(w0), cu)
        shapes.append(poly_path(outline))
        beard_centres.append((centre, 1 if cu > 0 else -1))

    # The mantle: tall, heavy-browed, widest at the cheeks, drawn on the 512 grid.
    half = [(256, 52), (296, 58), (334, 84), (360, 128), (372, 180), (374, 226),
            (362, 262), (338, 290), (304, 310), (272, 320)]
    grid = half + [(512 - x, y) for x, y in reversed(half)]
    grid = grid[:-1] if grid[-1] == grid[0] else grid
    head = [T(x, y) for x, y in grid]
    shapes.append(poly_path(head))

    eyes = [T(208, 226), T(304, 226)]
    er = L(30)

    if mono:
        return shapes, eyes, er

    # Phosphor engraving: rim light down the arms, ridges across the mantle.
    for centre, side in arm_centres + beard_centres:
        rim = []
        for x, y, a, w in centre[:int(len(centre) * 0.93)]:
            nx, ny = -math.sin(a), math.cos(a)
            rim.append((x - side * nx * w * 0.36, y - side * ny * w * 0.36))
        lights.append((open_path(rim), L(3), CYAN, 0.9))
        sucks += suckers(centre, side, every=4, start=6, stop=0.82)

    # crown grooves: engraved lines running down the mantle from the crown, like folds of a skull
    for gx in (-84, -56, -28, 0, 28, 56, 84):
        bend = gx * 0.35
        groove = [T(256 + gx * 0.25, 70 + abs(gx) * 0.25), T(256 + gx * 0.85 + bend * 0.2, 120),
                  T(256 + gx * 1.05 + bend * 0.1, 160), T(256 + gx * 0.98, 186 - abs(gx) * 0.05)]
        lights.append((open_path(groove), L(2.0 if gx == 0 else 1.6), CYAN, 0.42 - abs(gx) / 600))
    # outer rim of the mantle
    lights.append((poly_path(head), L(5), CYAN_HI, 0.95))
    # brow ridge along each heavy lid
    for (ex, ey), s_ in zip(eyes, (1, -1)):
        e0, e1 = lid_edge(ex, ey, er, s_)
        brow = [(e0[0] - s_ * L(4), e0[1] - L(10)), ((e0[0] + e1[0]) / 2, (e0[1] + e1[1]) / 2 - L(12)), (e1[0] + s_ * L(6), e1[1] - L(6))]
        lights.append((open_path(brow), L(5), CYAN_HI, 0.95))

    return shapes, eyes, er, lights, sucks


def background(S, id_prefix=''):
    lines = ''.join(
        f'<path d="M0 {f(y)} C {f(S/4)} {f(y - 5 + 4 * math.sin(y))} {f(S/2)} {f(y + 5)} {f(S*3/4)} {f(y - 3)} S {f(S)} {f(y + 2)} {f(S)} {f(y + 2)}"/>'
        for y in [i * S / 57 + 4 for i in range(57)])
    snow = random.Random(11)
    motes = ''.join(
        f'<circle cx="{f(snow.uniform(0, S))}" cy="{f(snow.uniform(0, S))}" r="{f(snow.uniform(0.8, 2.4) * S / 512)}" fill="{CYAN_HI}" opacity="{f(snow.uniform(0.15, 0.6))}"/>'
        for _ in range(70))
    defs = (
        f'<radialGradient id="sea" cx="50%" cy="34%" r="80%">'
        f'<stop offset="0" stop-color="#12394a"/><stop offset="0.45" stop-color="#071a27"/><stop offset="1" stop-color="#020509"/></radialGradient>'
        f'<radialGradient id="halo" cx="50%" cy="40%" r="50%">'
        f'<stop offset="0" stop-color="{CYAN}" stop-opacity="0.55"/><stop offset="0.55" stop-color="{CYAN}" stop-opacity="0.12"/><stop offset="1" stop-color="{CYAN}" stop-opacity="0"/></radialGradient>'
        f'<radialGradient id="abyss" cx="50%" cy="100%" r="60%">'
        f'<stop offset="0" stop-color="{MAGENTA}" stop-opacity="0.35"/><stop offset="1" stop-color="{MAGENTA}" stop-opacity="0"/></radialGradient>'
        f'<radialGradient id="eyeglow" cx="50%" cy="50%" r="50%">'
        f'<stop offset="0" stop-color="{GREEN}" stop-opacity="0.9"/><stop offset="0.4" stop-color="{GREEN}" stop-opacity="0.35"/><stop offset="1" stop-color="{GREEN}" stop-opacity="0"/></radialGradient>'
        f'<radialGradient id="iris" cx="45%" cy="40%" r="60%">'
        f'<stop offset="0" stop-color="{GREEN_HI}"/><stop offset="0.5" stop-color="{GREEN}"/><stop offset="1" stop-color="#3f6a12"/></radialGradient>'
        f'<linearGradient id="body" x1="0" y1="0" x2="0" y2="1">'
        f'<stop offset="0" stop-color="#1a5466"/><stop offset="0.45" stop-color="#0b2a38"/><stop offset="0.8" stop-color="{INK}"/><stop offset="1" stop-color="#010407"/></linearGradient>'
    )
    body = (
        f'<rect width="{S}" height="{S}" fill="url(#sea)"/>'
        f'<rect width="{S}" height="{S}" fill="url(#abyss)"/>'
        f'<g fill="none" stroke="{CYAN}" stroke-opacity="0.08" stroke-width="{f(1.6 * S / 512)}">{lines}</g>'
        f'{motes}'
        f'<ellipse cx="{f(S/2)}" cy="{f(S*0.38)}" rx="{f(S*0.5)}" ry="{f(S*0.42)}" fill="url(#halo)"/>'
    )
    return defs, body


def lid_edge(ex, ey, er, inner):
    """The lower edge of the heavy upper lid: high at the outside, low toward the nose.
    inner = +1 when the nose is to the right of this eye."""
    return ((ex - inner * er * 1.5, ey - er * 0.95), (ex + inner * er * 1.5, ey + er * 0.02))


def lid_poly(ex, ey, er, inner):
    (x0, y0), (x1, y1) = lid_edge(ex, ey, er, inner)
    return f'M{f(x0)} {f(y0)} L{f(x1)} {f(y1)} L{f(x1)} {f(ey - er * 2)} L{f(x0)} {f(ey - er * 2)}Z'


def eye_markup(ex, ey, er, k, inner=1):
    """A slit-pupilled glowing eye. k is a size factor for the glow."""
    slit_w, slit_h = er * 0.22, er * 0.82
    cid = f'eye{int(ex)}'
    return (
        f'<clipPath id="{cid}"><circle cx="{f(ex)}" cy="{f(ey)}" r="{f(er * 1.12)}"/></clipPath>'
        f'<circle cx="{f(ex)}" cy="{f(ey)}" r="{f(er * 3.0 * k)}" fill="url(#eyeglow)"/>'
        f'<circle cx="{f(ex)}" cy="{f(ey)}" r="{f(er * 1.12)}" fill="#01060a"/>'
        f'<circle cx="{f(ex)}" cy="{f(ey)}" r="{f(er)}" fill="url(#iris)"/>'
        f'<ellipse cx="{f(ex)}" cy="{f(ey)}" rx="{f(slit_w)}" ry="{f(slit_h)}" fill="#010406"/>'
        f'<circle cx="{f(ex - er * 0.38)}" cy="{f(ey + er * 0.42)}" r="{f(er * 0.13)}" fill="#fbfff0"/>'
        f'<path d="{lid_poly(ex, ey, er * 1.12, inner)}" fill="#0c2836" clip-path="url(#{cid})"/>'
    )


def heptagram(cx, cy, r, w, col, op):
    """A seven-pointed star {7/3} in a ring: the Rule of Seven, drawn behind the Sleeper."""
    pts = [(cx + r * math.sin(i * 2 * math.pi / 7), cy - r * math.cos(i * 2 * math.pi / 7)) for i in range(7)]
    order = [pts[(i * 3) % 7] for i in range(7)]
    d = 'M' + ' L'.join(f'{f(x)} {f(y)}' for x, y in order) + 'Z'
    return (f'<g fill="none" stroke="{col}" stroke-opacity="{f(op)}" stroke-width="{f(w)}">'
            f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r * 1.04)}"/><circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r * 1.10)}" stroke-width="{f(w / 2)}"/>'
            f'<path d="{d}" stroke-linejoin="miter"/></g>')


def colour_icon(S=512, scale=1.0, title='Cthulhoo app icon', desc=''):
    bg_defs, bg = background(S)
    bg += heptagram(S / 2, S / 2 - S * 0.09 * scale, S * 0.40 * scale, 2.2 * S / 512, '#f0b562', 0.45)
    shapes, eyes, er, lights, sucks = creature(S, scale=scale)
    body_d = ' '.join(shapes)
    light_svg = ''.join(
        f'<path d="{d}" fill="none" stroke="{col}" stroke-opacity="{f(op)}" stroke-width="{f(w)}" stroke-linecap="round"/>'
        for d, w, col, op in lights)
    suck_svg = ''.join(
        f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(r)}"/>' for x, y, r in sucks)
    eyes_svg = ''.join(eye_markup(ex, ey, er, 1.0, inner) for (ex, ey), inner in zip(eyes, (1, -1)))
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {S} {S}" width="{S}" height="{S}">'
        f'<title>{title}</title><desc>{desc}</desc>'
        f'<defs>{bg_defs}<path id="sleeper" d="{body_d}"/><clipPath id="bodyclip"><use href="#sleeper"/></clipPath></defs>'
        f'{bg}'
        # a dark shadow halo so the silhouette lifts off the light
        f'<use href="#sleeper" fill="#000" opacity="0.55" transform="translate(0 {f(6 * S / 512)})"/>'
        f'<use href="#sleeper" fill="url(#body)" stroke="{INK_EDGE}" stroke-width="{f(1.2 * S / 512)}"/>'
        f'<g clip-path="url(#bodyclip)">{light_svg}</g>'
        f'<g fill="none" stroke="{CYAN_HI}" stroke-opacity="0.75" stroke-width="{f(1.3 * S / 512)}">{suck_svg}</g>'
        f'{eyes_svg}'
        '</svg>'
    )


def mono_icon(S=512, scale=0.8):
    shapes, eyes, er = creature(S, scale=scale, mono=True)
    holes = ''.join(
        f'<circle cx="{f(ex)}" cy="{f(ey)}" r="{f(er * 1.12)}" fill="#000"/>' for ex, ey in eyes)
    lids = ''.join(
        f'<path d="{lid_poly(ex, ey, er * 1.12, inner)}" fill="#fff"/>' for (ex, ey), inner in zip(eyes, (1, -1)))
    pupils = ''.join(
        f'<ellipse cx="{f(ex)}" cy="{f(ey)}" rx="{f(er * 0.3)}" ry="{f(er * 0.85)}" fill="#fff"/>' for ex, ey in eyes)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {S} {S}" width="{S}" height="{S}">'
        '<title>Cthulhoo themed icon</title>'
        '<desc>The Sleeper as one white silhouette on transparent, eyes cut through, for Android themed icons.</desc>'
        f'<defs><mask id="m"><rect width="{S}" height="{S}" fill="#fff"/>{holes}{lids}{pupils}</mask>'
        '</defs>'
        f'<path d="{" ".join(shapes)}" fill="#fff" mask="url(#m)"/>'
        '</svg>'
    )


def favicon():
    """A 64 px head: dome, two green eyes, three beard strokes."""
    S = 64
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {S} {S}" width="{S}" height="{S}">'
        '<title>Cthulhoo</title>'
        f'<rect width="64" height="64" rx="12" fill="#061420"/>'
        f'<path d="M12 34 C12 14 22 6 32 6 C42 6 52 14 52 34 C52 40 46 42 32 42 C18 42 12 40 12 34Z" fill="#0e2d3b" stroke="{CYAN}" stroke-width="2"/>'
        f'<g fill="none" stroke="{CYAN}" stroke-width="4.2" stroke-linecap="round">'
        '<path d="M21 40 C18 48 16 54 21 58"/><path d="M28 42 C27 50 26 56 30 60"/>'
        '<path d="M36 42 C37 50 38 56 34 60"/><path d="M43 40 C46 48 48 54 43 58"/></g>'
        f'<circle cx="24" cy="29" r="5.5" fill="{GREEN}"/><circle cx="40" cy="29" r="5.5" fill="{GREEN}"/>'
        '<ellipse cx="24" cy="29" rx="1.3" ry="4.2" fill="#010406"/><ellipse cx="40" cy="29" rx="1.3" ry="4.2" fill="#010406"/>'
        '</svg>'
    )


if __name__ == '__main__':
    files = {
        'app-icon.svg': colour_icon(
            512, 0.92, 'Cthulhoo app icon',
            'The Sleeper rising out of the Stygian Dark: a phosphor-lit mantle, two green slit eyes, curling arms. Full bleed.'),
        'app-icon-maskable.svg': colour_icon(
            512, 0.80, 'Cthulhoo app icon (maskable)',
            'The Sleeper, scaled so the head and eyes sit inside the middle 80 % circle for Android launcher masks. Full bleed.'),
        'app-icon-monochrome.svg': mono_icon(512, 0.74),
        'favicon.svg': favicon(),
    }
    for name, svg in files.items():
        with open(os.path.join(LOGO, name), 'w') as fh:
            fh.write(svg + '\n')
        print('wrote art/logo/' + name)
