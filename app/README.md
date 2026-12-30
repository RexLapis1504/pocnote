# pocnote app (React Native)

One codebase for **Android, iOS and the web** (Expo 58, React Native, expo-router). The desktop apps for Windows, macOS and Linux wrap this app's web build with Tauri (see `../desktop`).

- Screens are native: `src/app` (Home, Project, Notebook) and `src/components` (cells, sheets).
- The code editor and Python run in the **engine page** (`../web/engine.html`): a web view on phones, an iframe on the web and desktop. `npm run web:build` copies it into `public/`.
- Shared logic (notebooks, the computer link, Kaggle) lives in `../core` and is used by every platform.

```bash
npm install
npm run web            # web, in the browser
npm run android        # Android device or emulator (needs Android SDK)
npm run ios            # iOS simulator (needs a Mac)
npm run web:build      # web build in dist/ (also used by the desktop app)
npm run typecheck && npm run lint
```

On Windows, build the Android app from a short folder such as `C:\pn`. The C++ build tools stop at 260-character paths, and a deep folder such as `C:\Ebhanan\Personal Project\pocnote` goes over that:

```
robocopy app C:\pn\app /E /XD .cxx & robocopy core C:\pn\core /E
cd C:\pn\app\android
gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

GitHub Actions (`../.github/workflows/build.yml`) builds the web app, an Android APK, an iOS simulator build and the desktop apps on every push.
