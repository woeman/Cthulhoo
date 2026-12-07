"""Makes Cthulhoo's home-screen icons from Will's painting art/logo/source/eye-and-bell.png
(a green slit eye with a diving bell hanging in the pupil).

    python3 art/tools/make_app_icons.py

Writes art/logo/{app-icon,app-icon-maskable,app-icon-monochrome,favicon}.svg, art/logo/png/*
and the copies the game serves in public/icons/. Needs Pillow.
The colour icons are the painting itself. The themed (monochrome) icon is a drawn silhouette
of the same eye: lid, iris ring and slit pupil, white on transparent, because Android
keeps only the shape of a themed icon.
"""
import base64, io, os
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
LOGO = os.path.join(ROOT, 'art', 'logo')
PNG = os.path.join(LOGO, 'png')
PUB = os.path.join(ROOT, 'public', 'icons')
SRC = os.path.join(LOGO, 'source', 'eye-and-bell.png')
BG = (2, 6, 12)

src = Image.open(SRC).convert('RGB')
W = src.width
# the eye's centre in the painting (the bell), as a fraction of its size
EX, EY = 0.50, 0.47


def crop(zoom):
    """A square crop centred on the eye; zoom > 1 crops tighter."""
    s = W / zoom
    cx, cy = EX * W, EY * W
    x0 = min(max(cx - s / 2, 0), W - s)
    y0 = min(max(cy - s / 2, 0), W - s)
    return src.crop((round(x0), round(y0), round(x0 + s), round(y0 + s)))


def maskable(n):
    """The whole painting a little smaller on its own dark ground, so a circle mask keeps the eye whole."""
    out = Image.new('RGB', (n, n), BG)
    inner = round(n * 0.92)
    out.paste(src.resize((inner, inner), Image.LANCZOS), ((n - inner) // 2, (n - inner) // 2))
    return out


def save(img, *paths):
    for p in paths:
        img.save(p, optimize=True)
        print('wrote', os.path.relpath(p, ROOT))


def svg_wrap(img, n, title, fmt='JPEG'):
    buf = io.BytesIO()
    img.save(buf, fmt, quality=88)
    mime = 'image/jpeg' if fmt == 'JPEG' else 'image/png'
    data = base64.b64encode(buf.getvalue()).decode()
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {n} {n}" width="{n}" height="{n}">'
            f'<title>{title}</title><image width="{n}" height="{n}" href="data:{mime};base64,{data}"/></svg>\n')


MONO = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
<title>Cthulhoo themed icon</title>
<desc>The slit eye with the diving bell, white on transparent, for Android themed icons.</desc>
<defs>
<clipPath id="almond"><path d="M70 262 C 140 160 372 150 442 250 C 372 360 140 365 70 262 Z"/></clipPath>
<mask id="iris"><rect width="512" height="512" fill="#fff"/>
<path d="M256 152 C 284 210 284 302 256 362 C 228 302 228 210 256 152 Z" fill="#000"/></mask>
</defs>
<path fill="#fff" fill-rule="evenodd" d="M48 262 C 130 130 382 120 464 248 C 382 382 130 392 48 262 Z M70 262 C 140 160 372 150 442 250 C 372 360 140 365 70 262 Z"/>
<path fill="#fff" d="M40 236 C 120 120 330 92 470 200 C 330 130 140 150 40 236 Z"/>
<g clip-path="url(#almond)"><circle cx="256" cy="256" r="104" fill="#fff" mask="url(#iris)"/></g>
<line x1="256" y1="176" x2="256" y2="240" stroke="#fff" stroke-width="3"/>
<path fill="#fff" fill-rule="evenodd" d="M245 274 L245 252 C 245 244 250 240 256 240 C 262 240 267 244 267 252 L267 274 L271 282 L241 282 Z M249 262 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0 Z M257 262 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0 Z"/>
</svg>
'''

if __name__ == '__main__':
    os.makedirs(PNG, exist_ok=True)
    full = crop(1.0)
    for n in (1024, 512, 192, 180, 48):
        save(full.resize((n, n), Image.LANCZOS), os.path.join(PNG, f'app-icon-{n}.png'))
    for n in (512, 192):
        save(maskable(n), os.path.join(PNG, f'app-icon-maskable-{n}.png'), os.path.join(PUB, f'icon-maskable-{n}.png'))
    save(full.resize((512, 512), Image.LANCZOS), os.path.join(PUB, 'icon-512.png'))
    save(full.resize((192, 192), Image.LANCZOS), os.path.join(PUB, 'icon-192.png'))
    save(full.resize((180, 180), Image.LANCZOS), os.path.join(PUB, 'apple-touch-icon.png'))
    tight = crop(1.9)  # small sizes read better close in on the eye
    save(tight.resize((32, 32), Image.LANCZOS), os.path.join(PUB, 'favicon-32.png'))
    for path, text in (
        (os.path.join(LOGO, 'app-icon.svg'), svg_wrap(full.resize((512, 512), Image.LANCZOS), 512, 'Cthulhoo app icon')),
        (os.path.join(PUB, 'app-icon.svg'), svg_wrap(full.resize((512, 512), Image.LANCZOS), 512, 'Cthulhoo app icon')),
        (os.path.join(LOGO, 'app-icon-maskable.svg'), svg_wrap(maskable(512), 512, 'Cthulhoo app icon (maskable)')),
        (os.path.join(LOGO, 'favicon.svg'), svg_wrap(tight.resize((128, 128), Image.LANCZOS), 128, 'Cthulhoo')),
        (os.path.join(PUB, 'icon.svg'), svg_wrap(tight.resize((128, 128), Image.LANCZOS), 128, 'Cthulhoo')),
        (os.path.join(LOGO, 'app-icon-monochrome.svg'), MONO),
    ):
        with open(path, 'w') as fh:
            fh.write(text)
        print('wrote', os.path.relpath(path, ROOT))
