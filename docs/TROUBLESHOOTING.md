# Project Mirage — Build & Sideloadly Troubleshooting Guide

---

## 1. Codemagic / GitHub Actions (`xcodebuild`) Errors

### `No scheme named "ProjectMirage"` or `ProjectMirage.xcodeproj not found`
- Confirm `ProjectMirage.xcodeproj/xcshareddata/xcschemes/ProjectMirage.xcscheme` is committed and pushed to GitHub.
- Confirm you are building `-project ProjectMirage.xcodeproj` (not `-workspace`).

### `Signing for "ProjectMirage" requires a development team`
- Unsigned builds must pass all four flags to `xcodebuild`:
  `CODE_SIGN_IDENTITY="" CODE_SIGNING_REQUIRED=NO CODE_SIGNING_ALLOWED=NO CODE_SIGN_ENTITLEMENTS=""`
- Verify these flags are present in `codemagic.yaml` and `.github/workflows/build-unsigned-ipa.yml`.

### `xcodebuild: error: SDK "iphoneos" cannot be located` or iOS 17 SDK missing
- Ensure the workflow uses Xcode 15.2+ (`xcode: 15.4` in `codemagic.yaml`, `macos-15` in GitHub Actions) so the iOS 17.0+ SDK is available.

### Empty or invalid `.ipa`
- Confirm `Payload/ProjectMirage.app/Info.plist` and `Payload/ProjectMirage.app/ProjectMirage` exist inside `ProjectMirage-unsigned.ipa`. Both CI workflows verify this automatically with `unzip -l`.

---

## 2. Sideloadly on Windows Errors

### iPhone not detected in Sideloadly (`No devices found`)
- Install the **classic 64-bit iTunes installer** from Apple (or **Apple Devices**) — the Microsoft Store version of iTunes sometimes lacks the required Apple Mobile Device USB Driver.
- Try a different USB port (prefer motherboard USB-A ports over unpowered hubs) and a data-capable cable.
- Unlock your iPhone and tap **Trust** on the *"Trust This Computer?"* prompt.

### `Guru Meditation` / `Provisioning profile` / `Maximum number of installed apps`
- Free Apple Accounts allow at most **3 sideloaded apps** at once on an iPhone. Delete unused sideloaded apps and retry.
- Free Apple Accounts allow **10 App ID registrations per 7 days**. If you hit this limit, wait until the oldest App ID expires (7 days) before registering a new one.

### `Developer Mode Required` on iPhone launch
- Go to **Settings → Privacy & Security → Developer Mode**, toggle it **ON**, restart the iPhone, and confirm **Turn On** after reboot.
- *(If the Developer Mode toggle is missing, connect the iPhone to Windows with Sideloadly or iTunes once; connecting triggers iOS to reveal the toggle.)*

### `Untrusted Developer` popup on iPhone launch
- Go to **Settings → General → VPN & Device Management**, tap your Apple ID under **Developer App**, and tap **Trust**.

### App crashes immediately after 7 days (`"Project Mirage" is no longer available`)
- Free Apple Account signatures expire every 7 days. Re-sign the same `ProjectMirage-unsigned.ipa` in Sideloadly (or enable Sideloadly's automatic Wi-Fi refresh) without deleting the app first so your saved configuration and photo remain intact.

---

## 3. App Runtime Issues (Camera & Photos)

### Camera preview is black or shows permission error
- Open iPhone **Settings → Privacy & Security → Camera** (or **Settings → Project Mirage**) and ensure **Camera** is enabled.
- Re-open **Configure → Camera** in Project Mirage.

### Photo Library picker cannot load image
- Open iPhone **Settings → Project Mirage → Photos** and set access to **All Photos** or **Selected Photos**.
