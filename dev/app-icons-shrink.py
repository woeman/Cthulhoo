# After `npx @capacitor/assets generate`: the splash pictures as 256-colour PNGs, a third of the size, no visible change.
import glob, os
from PIL import Image
files = glob.glob('android/app/src/main/res/drawable*/splash.png') + glob.glob('ios/App/App/Assets.xcassets/Splash.imageset/*.png') + ['assets/splash.png', 'assets/splash-dark.png']
for f in files:
    im = Image.open(f)
    if im.mode == 'P':
        continue
    im.convert('RGB').quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG).save(f, optimize=True)
