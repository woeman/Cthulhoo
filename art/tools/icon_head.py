"""The Sleeper for the app icon: a domed, scowling, tentacle-bearded head with bat wings
spread behind it, whose eyes are the two porthole eyes of the wordmark. Drawn as an engraving:
burin hatching cut into the dome and wings, each tentacle parted from the next by a cut line,
suckers on the curl.

Used by draw_logo.py. Everything is drawn in a 512 x 512 box centred on (256, 256); `k`
scales the whole figure about the centre so one drawing fits the full-bleed, maskable and
monochrome icons.
"""
import math

from svgkit import smooth, tapered, poly, rng

C = 256.0

DOME = [(256, 84), (300, 90), (338, 114), (360, 152), (366, 198), (360, 242), (344, 274),
        (318, 296), (256, 304), (194, 296), (168, 274), (152, 242), (146, 198), (152, 152),
        (174, 114), (212, 90)]

EYES = [(219, 238, -1), (293, 238, 1)]       # (x, y, side)
EYE_R = 32


def S(p, k):
    return (C + (p[0] - C) * k, C + (p[1] - C) * k)


def dome(k=1.0):
    return smooth([S(p, k) for p in DOME], close=True)


def eyes(k=1.0):
    return [(*S((x, y), k), s) for x, y, s in EYES], EYE_R * k


# ------------------------------------------------------------------ wings ---

def _wing(side):
    """One bat wing, the left one for side -1: an arm up to a clawed wrist, four fingers fanning
    down from it, the membrane scalloped between. Returns (membrane outline, bones, finger pairs)."""
    shoulder, wrist, claw = (190, 200), (118, 98), (100, 40)
    ends = [(40, 150), (46, 234), (88, 300), (150, 312)]
    lead = [shoulder, (150, 148), wrist, (104, 66), claw, (112, 78)]
    trail = []
    prev = (112, 92)
    for e in ends:
        mx, my = (prev[0] + e[0]) / 2, (prev[1] + e[1]) / 2
        trail += [(mx + (wrist[0] - mx) * 0.2 + (shoulder[0] - mx) * 0.06, my + (wrist[1] - my) * 0.2 + (shoulder[1] - my) * 0.06), e]
        prev = e
    trail += [(176, 290)]
    outline = lead + trail
    arm = [(shoulder[0] + (wrist[0] - shoulder[0]) * t, shoulder[1] + (wrist[1] - shoulder[1]) * t - 10 * math.sin(math.pi * t)) for t in [i / 10 for i in range(11)]]
    fingers = [[(wrist[0] + (e[0] - wrist[0]) * t, wrist[1] + (e[1] - wrist[1]) * t + 5 * math.sin(math.pi * t)) for t in [i / 10 for i in range(11)]] for e in ends]
    if side > 0:
        m = lambda p: (2 * C - p[0], p[1])
        outline = [m(p) for p in outline]
        arm = [m(p) for p in arm]
        fingers = [[m(p) for p in fg] for fg in fingers]
    return outline, arm, fingers


def wings(k=1.0):
    """Both wings: list of (membrane path, bone paths, membrane hatching paths)."""
    out = []
    for side in (-1, 1):
        outline, arm, fingers = _wing(side)
        mem = poly([S(p, k) for p in outline])
        bones = [tapered([S(p, k) for p in arm], [k * (6.5 - 3 * j / 10) for j in range(11)])]
        for fg in fingers:
            bones.append(tapered([S(p, k) for p in fg], [k * (3.4 * (1 - j / 10) + 0.8) for j in range(11)]))
        hatch = []
        for fa, fb in zip(fingers, fingers[1:]):
            for t in [3, 4, 5, 6, 7, 8]:
                ia, ib = fa[t], fb[t]
                pts = [(ia[0] + (ib[0] - ia[0]) * u, ia[1] + (ib[1] - ia[1]) * u) for u in [i / 8 for i in range(1, 8)]]
                hatch.append(tapered([S(p, k) for p in pts], [k * (0.3 + 1.3 * math.sin(math.pi * i / 6)) for i in range(7)]))
        out.append((mem, bones, hatch))
    return out


# ------------------------------------------------------------- tentacles ---

def tentacles(k=1.0, seed=7):
    """The beard: eight tentacles, writhing, the middle ones longest, curling outward at the tips.
    Returns a list, back to front, of (outline path, spine points, widths, curl side)."""
    r = rng(seed)
    out = []
    n_t = 8
    order = [0, 7, 1, 6, 2, 5, 3, 4]
    for i in order:
        u = (i - (n_t - 1) / 2) / ((n_t - 1) / 2)          # -1 .. 1
        root = (256 + u * 72, 284 + (1 - abs(u)) * 8)
        length = 190 - abs(u) ** 1.5 * 60 + r.uniform(-8, 8)
        ang = math.pi / 2 - u * 0.6
        side = 1 if u > 0 else -1
        phase = r.uniform(0, math.tau)
        n = 48
        step = length / n
        x, y = root
        spine = [(x, y)]
        for j in range(1, n + 1):
            t = j / n
            ang += 0.05 * math.sin(phase + t * math.pi * 2.2) * (1 - t)   # writhe
            ang -= side * (0.004 + 0.11 * t ** 3) * step / 3.2            # curl out at the tip
            x += math.cos(ang) * step
            y += math.sin(ang) * step
            spine.append((x, y))
        w0 = 17 - abs(u) * 4
        widths = [max(1.5, w0 * (1 - j / n) ** 0.8) for j in range(n + 1)]
        spine = [S(p, k) for p in spine]
        widths = [w * k for w in widths]
        out.append((tapered(spine, widths), spine, widths, side))
    return out


def suckers(tents, k=1.0):
    dots = []
    for _, spine, widths, side in tents:
        n = len(spine) - 1
        for j in range(int(n * 0.4), n - 4, 3):
            a, b = spine[j - 1], spine[j + 1]
            dx, dy = b[0] - a[0], b[1] - a[1]
            L = math.hypot(dx, dy) or 1
            nx, ny = -dy / L, dx / L
            off = widths[j] * 0.42 * side
            dots.append((spine[j][0] + nx * off, spine[j][1] + ny * off, max(1.2 * k, widths[j] * 0.28)))
    return dots


# ---------------------------------------------------------------- the dome ---

def hatching(k=1.0):
    """Burin cuts on the dome: meridians that wrap its curve (the fissured crown), and short
    cross-hatching down the shadowed right flank. Clip these to the dome."""
    cuts = []
    for m in (-5, -4, 0, 1, 2, 3, 4, 5):     # shade the right half and the left rim; leave the light alone
        t = m / 5.5
        pts = []
        n = 20
        for j in range(n + 1):
            v = j / n                                   # 0 at the crown, 1 at the brow
            y = 88 + v * 118
            half = 106 * math.sin(math.pi / 2 * min(1, 0.25 + v * 1.1))
            x = 256 + t * half
            pts.append((x, y))
        wmax = 2.6 if m == 0 else 1.9
        widths = [0.35 + wmax * math.sin(math.pi * j / n) ** 0.9 for j in range(n + 1)]
        cuts.append(tapered([S(p, k) for p in pts], [w * k for w in widths]))
    # cross-hatching: arcs across the right and lower flank
    for i in range(9):
        y0 = 132 + i * 17
        pts = [(296 + 76 * u, y0 + 14 * math.sin(math.pi * u) - 22 * u) for u in [j / 10 for j in range(11)]]
        widths = [0.3 + 1.6 * math.sin(math.pi * j / 10) for j in range(11)]
        cuts.append(tapered([S(p, k) for p in pts], [w * k for w in widths]))
    return cuts


def lids(k=1.0):
    """Heavy lids drawn over the top of each eye, slanting down to the nose: the scowl.
    Returns a list of (lid outline, lid edge path)."""
    es, R = eyes(1.0)
    out = []
    for cx, cy, s in es:
        R1 = R * 1.16
        a_in = math.radians(8) if s < 0 else math.radians(172)        # nose side, a little below level
        a_out = math.radians(214) if s < 0 else math.radians(-34)     # temple side, well above
        # arc over the top from the temple to the nose
        if s < 0:
            angs = [a_out + (a_in + math.tau - a_out) * i / 20 for i in range(21)]
        else:
            angs = [a_out - (a_out - (a_in - math.tau)) * i / 20 for i in range(21)]
        arc = [(cx + R1 * math.cos(a), cy + R1 * math.sin(a)) for a in angs]
        p_in, p_out = arc[-1], arc[0]
        # the lid's lower edge, bowed slightly down
        edge = [(p_in[0] + (p_out[0] - p_in[0]) * t, p_in[1] + (p_out[1] - p_in[1]) * t + 5 * math.sin(math.pi * t)) for t in [i / 12 for i in range(13)]]
        outline = arc + edge[1:-1]
        widths = [3.2 + 3.6 * (1 - t) for t in [i / 12 for i in range(13)]]
        out.append((poly([S(p, k) for p in outline]), tapered([S(p, k) for p in edge], [w * k for w in widths])))
    return out


def brows(k=1.0):
    """The ridge over each lid and the furrow between the eyes."""
    es, R = eyes(1.0)
    out = []
    for cx, cy, s in es:
        pts, widths = [], []
        n = 14
        for j in range(n + 1):
            t = j / n
            a = math.radians(-90 + s * (-10 + 105 * t)) if s > 0 else math.radians(-90 - (-10 + 105 * t))
            rr = R * 1.5
            x, y = cx + rr * math.cos(a), cy + rr * math.sin(a)
            y += (1 - t) ** 1.4 * R * 0.62
            pts.append((x, y))
            widths.append(0.6 + 3.2 * math.sin(math.pi * t) ** 0.8)
        out.append(tapered([S(p, k) for p in pts], [w * k for w in widths]))
    sp = [(256, 190 + i * 5) for i in range(9)]
    out.append(tapered([S(p, k) for p in sp], [k * (0.5 + 2.6 * math.sin(math.pi * i / 8)) for i in range(9)]))
    return out
