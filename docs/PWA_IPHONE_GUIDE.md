# Project Mirage PWA — iPhone Safari & Home Screen Guide

**Project Mirage** is available as an offline-capable **Progressive Web App (PWA)** in `pwa/` that runs directly in iPhone Safari and installs to your Home Screen as a full-screen standalone app—no Mac, no Xcode, and no 7-day sideloading refresh required.

---

## 1. Deploy to GitHub Pages

The repository includes `.github/workflows/deploy-pwa-pages.yml`, which automatically runs `npm test`, builds `pwa/dist`, and deploys it to GitHub Pages.

1. Push your repository to GitHub (`main` branch).
2. In your GitHub repository, open **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Push a change to `pwa/` (or go to **Actions → Deploy Project Mirage PWA to GitHub Pages → Run workflow**).
5. Once complete, your live HTTPS URL will be:
   ```text
   https://<USERNAME>.github.io/<REPO>/
   ```
   *(Because `pwa/vite.config.ts` uses `base: './'`, all assets, manifest, and service worker paths work cleanly under a repository subpath.)*

---

## 2. Install to iPhone Home Screen (Standalone Mode)

1. Open **Safari** on your iPhone (iOS 17+ recommended; **must be Safari**, not Chrome or in-app browsers, to install PWAs on iOS).
2. Navigate to `https://<USERNAME>.github.io/<REPO>/`.
3. Wait a few seconds for the page to finish loading (this also lets the Service Worker cache the app shell for offline use).
4. Tap the **Share** button (square with upward arrow) in Safari's toolbar.
5. Scroll down and tap **Add to Home Screen** → **Add**.
6. Launch **Mirage** from your Home Screen icon. It opens in full-screen standalone mode (`display: standalone`) with a black-translucent status bar and no Safari address bar.

---

## 3. Granting Camera Permission (HTTPS & Standalone Notes)

- **HTTPS Requirement**: iOS Safari only exposes `navigator.mediaDevices.getUserMedia` over **HTTPS** (GitHub Pages provides HTTPS automatically). Opening via `http://` on a local LAN IP will block live camera access and fall back to the file/camera input picker.
- **Standalone Camera Prompt**: iOS treats the Home Screen standalone app's permission state separately from Safari tabs. The first time you tap **Camera** inside the Home Screen app, iOS will prompt *"Mirage would like to access the camera"*—tap **Allow**.
- **Fallback Picker**: If live camera access is denied or unavailable, use the **Import / File Picker** button (`<input type="file" accept="image/*">`), which also lets you choose **Take Photo** or **Photo Library** directly from iOS.

---

## 4. Testing Offline Mode & Repeating Updates

### Testing Offline Mode
1. Launch **Mirage** from your Home Screen while online so the Service Worker (`sw.js`) caches `index.html`, JS/CSS bundles, and icons.
2. Capture or import a palm photo and configure your X-Mark routine (saved locally in **IndexedDB**—zero network required).
3. Enable **Airplane Mode** on your iPhone.
4. Close and reopen **Mirage** from the Home Screen: the app shell, your saved photo, and your routine configuration load completely offline.

### Repeating Updates
1. Push your updates under `pwa/` to `main`.
2. Wait ~1 minute for GitHub Actions to deploy the updated `pwa/dist` to GitHub Pages.
3. Reopen **Mirage** on your iPhone while online (close and reopen once more if the new Service Worker activates in the background) to pick up the latest build.

---

## 5. Performance Features & iPhone Hardware Notes

### Launch Directly into Camera
In **Configure**, enable **Launch Directly into Camera** to open the app straight into the iOS-style Camera viewfinder (`4:3` frame, optional `3×3` grid, `.5` / `1x` / `2` zoom pills, and gallery/flip controls). Once you capture or import a palm photo, the app switches immediately into full-screen **Performance Mode**.

### Transition Styles & Trigger Modes
- **Transition Style (`Move` vs. `Jump`)**:
  - **Move**: Smoothly animates the X-Mark along your waypoints.
  - **Jump**: Waits `moveDelay` (if automatic) and snaps directly to the next waypoint.
- **Trigger Mode (`Hybrid` / `Auto Delay` / `Manual Step`)**:
  - **Manual Step**: Each trigger advances one step (`Appear` → Waypoint 1 → Waypoint 2 → ... → `Vanish`).
  - **Auto Delay**: `Appear` automatically chains through all waypoints with `moveDelay` and vanishes at the final point.
  - **Hybrid**: `Appear` stops at Origin; the next trigger moves/jumps to Waypoint 1, then automatically advances after `moveDelay` through remaining waypoints and vanishes at the final point.
- **Shrinking-Dot Vanish**: During vanish, the X strokes contract toward the center and blend into a shrinking circular ink dot before fading out completely.

### Honest iOS Safari Hardware Note (Volume & Remote Triggers)
> [!NOTE]
> **iOS Safari blocks web apps (PWAs) from reading physical iPhone Volume Up/Down hardware buttons directly.**
>
> - **Bluetooth HID Shutter / Keyboard Remotes**: When **Volume / Remote Trigger** is enabled, pressing `ArrowUp`, `Enter`, or `Space` on a paired Bluetooth remote or keyboard advances the routine (`stepForward()`).
> - **No Extra Hardware Needed**: For hands-free or single-device iPhone performance without a Bluetooth remote, use **`Auto Delay`** or **`Hybrid`** trigger mode, or use the on-screen stealth triggers (**Corner Long-Press** or **Triple-Tap**) to open **Performer Controls**.
