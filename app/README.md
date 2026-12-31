# pocnote app (React Native)

The Android and iOS app. It shows the pocnote web app (`https://pocnote.pages.dev/app`) full screen in a web view, so it has every feature of the web app (Auto placement, machines, the pool, Git, the debugger, the AI) as soon as the site is updated. After the first start it opens offline, because the site's service worker keeps a copy.

- `src/components/Shell.tsx`: the web view. Links to other sites open in the system browser, files the app saves go to the share sheet, and the Android back button moves back inside the app.
- `src/components/Shell.web.tsx`: the web build of this app only forwards to the web app.
- The desktop apps for Windows, macOS and Linux load `../web` directly with Tauri (see `../desktop`).

```bash
npm install
npm run web            # web, in the browser
npm run android        # Android device or emulator (needs Android SDK)
npm run ios            # iOS simulator (needs a Mac)
npm run web:build      # web build in dist/ (forwards to the web app)
npm run typecheck && npm run lint
```

On Windows, build the Android app from a short folder such as `C:\pn`. The C++ build tools stop at 260-character paths, and a deep folder such as `C:\Ebhanan\Personal Project\pocnote` goes over that:

```
robocopy app C:\pn\app /E /XD .cxx
cd C:\pn\app\android
gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

GitHub Actions (`../.github/workflows/build.yml`) builds the web app, an Android APK, an iOS simulator build and the desktop apps on every push.
