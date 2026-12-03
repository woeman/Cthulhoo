# The phone app

The game is a website first (https://woeman.github.io/Cthulhoo/). The phone app is the same
game wrapped with [Capacitor](https://capacitorjs.com): a small native shell for Android
(`android/`) and iPhone (`ios/`) that carries the built game inside it and opens it full screen.
One codebase, three places to play.

## What is different inside the app

All of it hangs off `src/native/` (`NATIVE` is true only inside the app):

- **The game's files are inside the app**, so it opens with no connection. No service worker.
- **Answer lists and class packs are asked of the website first** (five seconds at most), then
  read from the copy inside the app. A list widened on the site is the one played, without a
  new app release. New questions and new features still need a new build of the app.
- **Shared links point to the website** (`VITE_SITE_URL`, default the live site), because the
  app's own address means nothing to anyone else. Students still join a class in a browser.
- **Share and "download" use the phone's own share sheet** (the card, the class results, a
  teacher's question set).
- **Vibration** uses the phone's haptics, so iPhones buzz too.
- **A daily reminder**, off until switched on in Settings (`src/native/reminder.ts`): one
  notification a day at the chosen hour, laid a week ahead by the phone itself, skipped on a day
  already dived, and silent after a week away.
- **Android's back button** closes the sheet on top; with nothing open the app steps aside
  without ending the dive.
- Phones stay upright; tablets may turn.

## Building it

```
npm ci
npm run app:sync          # builds the game and copies it into android/ and ios/
```

Then open `android/` in Android Studio or `ios/App/App.xcodeproj` in Xcode (a Mac only).
Nobody needs to do this by hand for a test build: the workflow **Build the phone app**
(`.github/workflows/phone-app.yml`) does it on every pull request that touches the app and on
demand from the Actions tab. It:

- builds an Android test app anyone can install (`cthulhoo-android-test-app` under the run's
  Artifacts) and plays it once on an emulator (`dev/app-check.cjs`);
- proves the store bundle (`.aab`) still builds, signed with a throwaway key;
- builds the iPhone app for the simulator, opens it and takes a screenshot.

A pull request's app talks to that pull request's preview, never to the live census.

## Identity

| | |
|---|---|
| Name | Cthulhoo |
| App id (both stores) | `io.github.woeman.cthulhoo` |
| Oldest Android | 7.0 (API 24) |
| Oldest iPhone | iOS 15 |

The app id can never change once the app is on a store. Change it before the first upload or
not at all (`capacitor.config.json`, `android/app/build.gradle`, the Java package folder, and
`PRODUCT_BUNDLE_IDENTIFIER` in the Xcode project).

## Icon and splash

Drawn from the art kit's icon into `assets/`, then cut to every size:

```
node dev/app-icons.cjs && npx @capacitor/assets generate --ios --android && python3 dev/app-icons-shrink.py
```

## Signing for the stores

Store builds are signed with keys only the owner holds; none is in this repository.

- **Android**: `android/app/build.gradle` signs the release when it is given
  `ANDROID_KEYSTORE_FILE`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (and optionally
  `ANDROID_KEY_PASSWORD`). The version comes from `-PappVersionCode` and `-PappVersionName`.
- **iPhone**: signing is set to automatic; it needs the owner's Apple developer team.

## Not done yet

- A link to a séance, cult or class opens the website, not the app (that needs a file at the
  root of the site's domain, which a `github.io/Cthulhoo` address cannot hold).
- The stores ask for a privacy link: `public/privacy.html`, at
  https://woeman.github.io/Cthulhoo/privacy.html once merged.
- Store builds made and uploaded by a workflow: waits for the developer accounts.
