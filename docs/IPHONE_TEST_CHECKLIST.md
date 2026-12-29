# Project Mirage PWA — Real-Device iPhone Test Checklist

Use this checklist after deploying `pwa/dist` to GitHub Pages and installing **Project Mirage** to your iPhone Home Screen via **Safari → Share → Add to Home Screen**.

---

## 1. Home Screen Launch & Camera Icon Zoom
- [ ] **Standalone Launch**: Tapping the Home Screen icon opens Project Mirage edge-to-edge (`100dvh`, black-translucent status bar, zero Safari URL bar).
- [ ] **Custom Home Screen Screenshot**: After uploading your iPhone Home Screen screenshot in **Configure (Section A)**, launching the app displays it full-screen.
- [ ] **Camera Icon Hotspot Zoom**: Tapping the configured Camera icon hotspot (`homeScreenHotspot`) plays a smooth scale/zoom-in transition into the native iOS-style **Camera** screen.
- [ ] **Configure Access from Home**: A **3-finger swipe down** anywhere OR a **2-second corner long-press** opens **Configure**.

---

## 2. Camera, Shutter-to-Thumbnail & IndexedDB Gallery
- [ ] **Camera Permission**: Granting Camera access shows the live viewfinder (`3:4` frame, optional `3×3` grid, `.5` / `1×` / `2` zoom pills, flip button).
- [ ] **Shutter Capture & Fly Animation**: Tapping the white shutter button captures a still photo (compositing the Digital X if currently visible), saves it to **IndexedDB** (`gallery` store), animates the flying preview into the bottom-left thumbnail, and stays on Camera.
- [ ] **Thumbnail to Gallery**: Tapping the bottom-left thumbnail opens `GalleryViewer` with a zoom-out transition.
- [ ] **Gallery Persistence**: Closing and reopening the app preserves all captured gallery photos offline.

---

## 3. GalleryViewer Gestures & Palm-Locked Digital X
- [ ] **Pinch-to-Zoom & Pan**: Pinching to zoom in/out and dragging to pan in `GalleryViewer` moves smoothly, and the **Digital X** scales and pans **locked to the exact spot on the palm** (never drifts off the skin).
- [ ] **Double-Tap Zoom**: Double-tapping toggles zoom smoothly while keeping the X anchored to the palm.
- [ ] **Swipe Between Photos & Scrubber**: Swiping left/right or tapping thumbnails in the bottom scrubber switches between gallery photos; Share & Delete buttons work as expected.
- [ ] **Swipe Down to Close**: Swiping down (when not zoomed in) returns smoothly to Camera; tapping `<` also returns to Camera.

---

## 4. 4-Step Routine & Per-Step Triggers (Steps 1–4)
Verify each trigger mode configured in **Configure (Section C)**:
- [ ] **Step 1 (Appear at Waypoint 1)**: Invisible tap (`Touch`) or remote key (`Remote`) reveals the X at Waypoint 1.
- [ ] **Step 2 (`Auto Delay` / `Touch` / `Remote`)**: Advances to Waypoint 2 (`Move` smooth glide or `Jump` snap) at the configured delay (`1–10s`) and speed.
- [ ] **Step 3 (`Auto Delay` / `Touch` / `Remote`)**: Advances to Waypoint 3 (`Move` or `Jump`) at the configured delay and speed.
- [ ] **Step 4 (`Shrink & Vanish` / `Fade Out` / `Fade In`)**: Executes the final reveal/vanish over the configured fade duration (`1–10s`), with `Shrink & Vanish` contracting the X into a shrinking ink dot before disappearing.
- [ ] **Learn Key**: In **Configure (Section C)**, tapping **Learn Key** and pressing your Bluetooth remote/keyboard button captures `remoteKeyCode` and triggers steps reliably in `GalleryViewer`.

---

## 5. Stealth Exit & Performance Rehearsal
- [ ] **3-Finger Swipe Down**: Opens **Configure** from Home, Camera, and `GalleryViewer`.
- [ ] **2s Corner Long-Press**: Opens **Configure** reliably without triggering on casual spectator taps.
- [ ] **Performance Test (Section E)**: Shows the on-screen step indicator *only* in test mode, **Reset** restores Step 0, and all **Health Checks** (Camera permission, Target photo loaded, Waypoints set, Remote detected, Offline SW readiness) report green.

---

## 6. Offline Mode
- [ ] Enable **Airplane Mode** on your iPhone, force-close **Project Mirage**, and relaunch from the Home Screen.
- [ ] Confirm the app shell, Home Screen screenshot, target palm photo, gallery photos, and routine configuration all load and run with **zero network connection**.
