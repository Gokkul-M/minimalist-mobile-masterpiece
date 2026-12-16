# Launching Ledgerly on Google Play

Ledgerly ships to Android as a **Trusted Web Activity (TWA)**: a small native app in `android/` that opens the published website full-screen in Chrome, with no browser bar. The web app, offline support, notifications, camera scanning and share target all keep working, and every web deploy updates the Android app instantly — no new Play release is needed for normal changes.

## What is already done in the repo

| Area | Where |
|---|---|
| Android project (package `com.gokkulm.ledgerly`, min SDK 24, target SDK 36, shortcuts, share target, notifications) | `android/` (generated with Bubblewrap from `android/twa-manifest.json`) |
| Signed release build in CI → `.aab` + `.apk` | `.github/workflows/android-release.yml` |
| Digital Asset Links (removes the browser bar) | `public/.well-known/assetlinks.json` |
| Privacy policy, terms, account-deletion page | `/privacy`, `/terms`, `/delete-account` |
| In-app account deletion (Play requirement for apps with sign-up) | Settings → Delete account |
| Android back button closes sheets/dialogs, returns to Home, then exits | `ledger-app.tsx` (only when installed) |
| Store-quality web manifest (separate maskable icons, screenshots, categories, orientation) | `public/manifest.webmanifest` |
| Firestore security rules (each user can only touch `users/{uid}`) | `firestore.rules` |
| Store listing text, Data safety answers, graphics | `docs/play-store/` |

## Steps only you can do

1. **Choose the domain and publish the web app.** Publish from Lovable (or your host) on its final address, e.g. `ledgerly.app`. Check `https://<domain>/manifest.webmanifest` and `https://<domain>/privacy` load.
2. **Set the support email.** Add the build variable `VITE_SUPPORT_EMAIL=<your support address>` and republish (it appears on the legal pages).
3. **Deploy Firestore rules.** Firebase console → Firestore → Rules → paste `firestore.rules` → Publish. Also add your domain under Authentication → Settings → Authorized domains.
4. **Package name.** `com.gokkulm.ledgerly` is permanent after the first upload. To change it, edit `packageId` in `android/twa-manifest.json`, `applicationId`/`namespace` in `android/app/build.gradle`, the Java package folder, and `package_name` in `assetlinks.json` before uploading.
5. **Create an upload key** (once; keep it and the passwords safe):
   ```bash
   keytool -genkeypair -v -keystore ledgerly-upload.keystore -alias ledgerly -keyalg RSA -keysize 2048 -validity 10000
   ```
6. **Add GitHub settings** (repo → Settings → Secrets and variables → Actions):
   - Variable `LEDGERLY_HOST` = your domain (no `https://`)
   - Secrets `ANDROID_KEYSTORE_BASE64` (`base64 -w0 ledgerly-upload.keystore`), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`ledgerly`), `ANDROID_KEY_PASSWORD`
7. **Build.** Actions → *Android release (Play Store)* → Run workflow (versionCode `1`, versionName `1.0.0`). Download the `.aab` from the run's artifacts.
   Local alternative (needs Android Studio / SDK + JDK 17): `cd android && ./gradlew bundleRelease -PledgerlyHost=<domain>` with the `LEDGERLY_KEYSTORE*` environment variables set.
8. **Create the app in Play Console** (Finance category, free, no ads). Fill the store listing from `docs/play-store/listing.md` and upload the graphics/screenshots from `docs/play-store/`. Answer Data safety and App content from `docs/play-store/data-safety.md`.
9. **Upload the `.aab`** to *Testing → Internal testing* (new personal developer accounts must run a closed test with at least 12 testers for 14 days before production).
10. **Link the signing key to the website.** Play Console → *Test and release → App integrity → App signing* → copy the **SHA-256 certificate fingerprint** of the *app signing key*. Put it in `public/.well-known/assetlinks.json` (replace `REPLACE_WITH_PLAY_APP_SIGNING_SHA256_FINGERPRINT`; you can add your upload key's fingerprint as a second entry for local test builds) and republish the website. Verify with
    `https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://<domain>&relation=delegate_permission/common.handle_all_urls`.
    If this is wrong, the app still works but shows a browser address bar.
11. **Test on a phone** from the internal-testing link: no address bar, sign-in, add entry offline, back button, share text from another app into Ledgerly, long-press icon shortcuts, notifications permission, Settings → Delete account.
12. **Promote to production.** For later Android-only changes (icon, name, package settings), rerun the workflow with a higher versionCode. Web changes need no new upload.
