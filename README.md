# TimplaPH

**Timpla** = the mix, the seasoning. TimplaPH is a Filipino home-cooking guide app: 109 recipes written in a friendly food-blogger voice, with search, category and meal filters, servings you can scale, ingredient checklists, built-in step timers, a hands-free cook mode, saved recipes, a grocery list, your own dish photos and a tip jar.

One codebase runs as a web app and is wrapped with [Capacitor](https://capacitorjs.com) into an **Android APK** and an **iOS app**.

## What's inside

| Path | What it is |
| --- | --- |
| `data/*.json` | Recipe sources, one file per chapter. Edit these to add or change recipes. |
| `scripts/build_data.py` | Checks every recipe in `data/` and builds `www/menu.json` (recipes plus the photo list). The app bundles this file and also reads the newest copy from GitHub, see [MENU.md](MENU.md). |
| `www/` | The app itself (HTML, CSS, JS, recipe data, images). |
| `www/img/donate-qr.png` | InstaPay QR shown on the Tip screen. Replace it to change where tips go. The Tip screen is hidden on iOS, where Apple requires in-app purchase for tips. |
| `www/img/dishes/` | Dish photos from Wikimedia Commons plus `credits.json` (photographer, license, source page). |
| `scripts/fetch_photos.py` | Finds freely licensed photos (CC0, public domain, CC BY, CC BY-SA) for each recipe. Run it from **Actions → Fetch dish photos**. |
| `resources/` | App icon and splash used for the Android and iOS builds. |
| `.github/workflows/` | Automatic Android APK build on every push to `main`; manual iOS simulator build. |

## Recipe format

```json
{"id":"chicken-adobo","name":"Chicken Adobo","local":"Adobong Manok","cat":"poultry",
 "meals":["lunch","dinner"],"serves":4,"servesText":"4","prep":5,"cook":60,"wait":"overnight marinating",
 "intro":"...","ing":["1.25 kg bone-in chicken","## Marinade","1 cup cane vinegar"],
 "steps":["... simmer for 45 minutes ..."],"tip":"...","pairs":["steamed-rice"],"src":[]}
```

* Ingredient lines start with a quantity so the servings scaler can multiply it. Lines starting with `## ` are group headings.
* Any "N minutes" or "N hours" in a step becomes a timer button automatically.
* `src` lists web sources; an empty list means the recipe is adapted from the cookbook.

After editing data, run `npm run data`.

## Run it

```bash
npm install
npm run data
npx http-server www -p 8080      # open http://localhost:8080
```

## Android APK

Every push to `main` builds a debug APK on GitHub Actions. It installs as **TimplaPH Dev** (app ID `ph.timpla.app.dev`), so it sits next to the Google Play app instead of clashing with it. The same run builds the signed `.aab` for Google Play (artifact **TimplaPH-google-play-aab**). Open **Actions → Build Android APK → latest run → Artifacts → TimplaPH-android-apk**, unzip, and install `TimplaPH-debug.apk` on a phone (allow "Install unknown apps").

To build locally: install Android Studio, then `npx cap add android && npm run android` and press Run.

For the Google Play Store you need a signed release bundle (`./gradlew bundleRelease` with your keystore) and a Play Console account.

## iOS

Apple only builds iOS apps on a Mac with Xcode:

```bash
npm install && npx cap add ios && npm run ios   # opens Xcode
```

Pick your team under Signing & Capabilities and press Run. Publishing to the App Store needs an Apple Developer account. The **Build iOS (simulator check)** workflow can be started by hand from the Actions tab to confirm the project compiles.

## Credits

* 91 recipes adapt the ingredient lists of *The Filipino Cookbook: 85 Homestyle Recipes to Delight Your Family and Friends* by Miki Garcia (Tuttle Publishing). Intros, methods and tips are rewritten in our own words; buy the book for the original.
* 18 "Web pick" recipes were researched from Panlasang Pinoy, Kawaling Pinoy, Foxy Folksy, Wikipedia and others; each recipe lists its sources.
* 86 dish photos come from Wikimedia Commons under free licenses; each recipe page credits the photographer and license. Photos were checked by hand; wrong matches are listed in `REJECT`/`SKIP` in `scripts/fetch_photos.py`.
* Dishes without a photo use original SVG illustrations from `www/art.js`. To use your own photo, save it as `www/img/dishes/<recipe-id>.jpg`; it is picked up automatically.

## Versioning

The app version lives in one place: `"version"` in `package.json`. `scripts/build_data.py` writes it to `www/version.js` (shown at the bottom of the About page), and the Android and iOS workflows use it as the store version name. The build number (Android `versionCode`, iOS build) is the GitHub Actions run number, so it always goes up. To release a new version, bump `package.json` and push to `main`.

## Google Play release

Package name: `ph.timpla.app`. Each Android build also makes a signed `.aab` for Google Play when two repository secrets are set (Settings → Secrets and variables → Actions):

- `ANDROID_UPLOAD_KEYSTORE`: the upload keystore, base64-encoded (alias `upload`).
- `ANDROID_UPLOAD_PASSWORD`: its password (same for the store and the key).

Download the `TimplaPH-google-play-aab` artifact from the build and upload it in Play Console. The app uses Play App Signing, so this is only the upload key: if it is ever lost, Google can reset it. Bump `version` in `package.json` before each new Play upload; the build number goes up on its own.

## Online menu and optional sign-in

* **Online menu:** dishes and photos changed on `main` reach installed apps without a new release. How to add or edit dishes: [MENU.md](MENU.md).
* **Sign-in and sync (optional):** Google or email sign-in with Firebase backs up saved recipes, the grocery list and cooking progress. It is left out of builds until the `GOOGLE_SERVICES_JSON` secret is set. Setup, Play Data safety answers and deletion requests: [FIREBASE-SETUP.md](FIREBASE-SETUP.md). Account deletion page: [ACCOUNT-DELETION.md](ACCOUNT-DELETION.md).

