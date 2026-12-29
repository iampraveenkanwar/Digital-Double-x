# Project Mirage — Real-Device Testing & TestFlight Distribution Guide

This guide covers building **Project Mirage** (`ProjectMirage.xcodeproj`), running real-device QA on an iPhone, archiving for App Store Connect, and distributing to your device via **TestFlight**.

> [!IMPORTANT]
> Xcode, `xcodebuild`, iOS Simulator, and Apple's code-signing toolchain require **macOS**. Because this repository was authored on Windows, you will perform the build, archive, and upload steps on a Mac (physical Mac, MacinCloud / MacStadium / AWS EC2 Mac, or GitHub Actions macOS runner). Never share or store your Apple ID password or 2FA codes in scripts or repositories.

---

## 1. Prerequisites on macOS

1. **Xcode 15.2+** (with iOS 17+ SDK installed) from the Mac App Store or Apple Developer Downloads.
2. **Apple Developer Program Membership** (required for TestFlight and App Store Connect distribution; a free Apple ID only supports 7-day local USB side-loading).
3. **Optional — XcodeGen** (only needed if you modify `project.yml` and want to regenerate `ProjectMirage.xcodeproj`):
   ```bash
   brew install xcodegen
   xcodegen generate
   ```
   A pre-generated `ProjectMirage.xcodeproj` is already included in the repository.

---

## 2. Manual Apple Developer Account & Signing Setup

Perform these steps interactively in Xcode on your Mac (do not hardcode credentials in files):

1. Open `ProjectMirage.xcodeproj` in Xcode.
2. Open **Xcode → Settings (⌘,) → Accounts**, click **+**, select **Apple ID**, and sign in manually using your Apple Developer account (complete Two-Factor Authentication on your trusted device).
3. Select the **ProjectMirage** project in the Project Navigator → **ProjectMirage** target → **Signing & Capabilities**.
4. Check **Automatically manage signing**.
5. Set **Team** to your Apple Developer Team.
6. Set **Bundle Identifier** to a unique reverse-DNS identifier you own (default placeholder: `com.projectmirage.app`).
7. Ensure **ProjectMirageTests** target also has your **Team** selected if you run unit tests on a physical device.
8. Note your 10-character **Team ID** (visible in [developer.apple.com/account](https://developer.apple.com/account) under **Membership details**).

---

## 3. Running Unit Tests (macOS / Xcode)

Run the unit test suite (`CoordinateMathTests`, `AnimationEngineTests`, `EffectConfigurationTests`) in Xcode (`⌘U`) or via CLI:

```bash
xcodebuild test \
  -project ProjectMirage.xcodeproj \
  -scheme ProjectMirage \
  -destination 'platform=iOS Simulator,name=iPhone 15 Pro,OS=latest'
```

---

## 4. Real-Device Testing Checklist (Phase 5 QA)

Before uploading to TestFlight, connect a physical iPhone via USB (or wireless debugging) and verify every item below:

### A. Permissions & Media Capture
- [ ] **First-launch Camera Permission**: Opening Camera capture prompts with `NSCameraUsageDescription` and transitions cleanly to live preview once granted.
- [ ] **Denied Camera Permission**: Denying camera access shows a clear recovery state / Settings prompt without crashing.
- [ ] **Photo Capture**: Capturing a palm photo preserves natural orientation (no 90°/180° rotation bug) and full aspect ratio.
- [ ] **Retake Flow**: Tapping Retake discards/replaces the previous image cleanly without stale overlay state.
- [ ] **Photo Library Import**: Importing a portrait or landscape photo via `PhotosPicker` preserves original aspect ratio and resolution.

### B. Coordinate Mapping & Visual Realism
- [ ] **Portrait & Landscape Aspect-Fit**: Normalized `(0...1)` coordinates land on the exact intended skin location regardless of photo aspect ratio or device screen size (iPhone SE, standard iPhone, Pro Max).
- [ ] **No Distortion / Clipping**: The palm photo is never stretched or cropped unexpectedly in Performance Mode.
- [ ] **Hand-Drawn 'X' Realism**: The X mark renders with organic tapered strokes, subtle irregularity, and multiply/blend integration so it reads as drawn on skin rather than a flat UI sticker.

### C. Routine & Discreet Performer Controls
- [ ] **Full-Screen Spectator Isolation**: Performance Mode displays *only* the palm photo and the X effect—no visible buttons, toolbars, status indicators, or chrome.
- [ ] **Accidental-Tap Resistance**: Casual single taps or swipes by a spectator on the palm photo do *not* reveal performer controls.
- [ ] **Discreet Performer Trigger**: The configured secret gesture reliably opens `PerformerControlsView` (or steps through triggers).
- [ ] **Multi-Waypoint Movement**: Setting origin + 1 or more destinations moves the X smoothly along the waypoints with configured delay and duration.
- [ ] **Cinematic Vanish & Reappear**: Vanish smoothly scales down and fades opacity with zero sudden pop; reappear restores cleanly.
- [ ] **Full Replay**: Replay resets to origin and executes the complete routine identically on repeat runs.
- [ ] **Offline Persistence**: Force-quitting and relaunching the app restores saved photo, coordinates, and effect configuration completely offline.

---

## 5. Archiving & Uploading to App Store Connect (TestFlight)

### Option A: Xcode GUI (Recommended for First Upload)
1. In Xcode's destination picker, select **Any iOS Device (arm64)**.
2. Choose **Product → Archive** from the menu bar.
3. When the **Organizer** window opens, select the new archive and click **Distribute App**.
4. Choose **TestFlight & App Store** (or **App Store Connect → Upload**), leave symbol upload enabled, and follow the wizard.

### Option B: Command Line (`xcodebuild` + `ExportOptions.plist`)
1. Open `ExportOptions.plist` in the repository root and replace `YOUR_TEAM_ID` with your 10-character Apple Developer Team ID.
   *(If you changed the Bundle ID from `com.projectmirage.app` and use manual signing, update the `provisioningProfiles` key as well.)*
2. Archive the app:
   ```bash
   xcodebuild archive \
     -project ProjectMirage.xcodeproj \
     -scheme ProjectMirage \
     -configuration Release \
     -destination 'generic/platform=iOS' \
     -archivePath build/ProjectMirage.xcarchive
   ```
3. Export and upload to App Store Connect:
   ```bash
   xcodebuild -exportArchive \
     -archivePath build/ProjectMirage.xcarchive \
     -exportPath build/export \
     -exportOptionsPlist ExportOptions.plist \
     -allowProvisioningUpdates
   ```
   *(When using App Store Connect API keys in CI, pass `-authenticationKeyPath`, `-authenticationKeyID`, and `-authenticationKeyIssuerID` instead of interactive Apple ID login.)*

---

## 6. Installing on iPhone via TestFlight

1. Wait 5–15 minutes for App Store Connect to finish processing the build (check **App Store Connect → My Apps → Project Mirage → TestFlight**).
2. Complete any required **Export Compliance** question in App Store Connect (Project Mirage uses no custom encryption beyond standard iOS HTTPS/OS APIs if any).
3. Add yourself under **Internal Testing** (immediate availability, no Beta App Review required for internal team members).
4. Install the **TestFlight** app from the iOS App Store on your iPhone, sign in with your invited Apple ID, and tap **Install** next to **Project Mirage**.
