# Project Mirage — Cloud Build & Windows-to-iPhone Deployment Guide

This guide explains how **Project Mirage** is built from Windows without owning a Mac or paying for an Apple Developer membership ($0 cost), using cloud macOS runners (**Codemagic** or **GitHub Actions**) and **Sideloadly** on Windows.

---

## 1. Audited Project Specifications

| Property | Value | Source |
| :--- | :--- | :--- |
| **Xcode Project** | `ProjectMirage.xcodeproj` (no `.xcworkspace`) | `project.yml` |
| **Scheme** | `ProjectMirage` | `ProjectMirage.xcodeproj/xcshareddata/xcschemes/ProjectMirage.xcscheme` |
| **Bundle Identifier** | `com.projectmirage.app` | `project.yml` |
| **Swift Version** | `5.9` | `project.yml` |
| **Minimum iOS** | `17.0` | `project.yml` |
| **Third-Party Dependencies** | None (0 SPM/CocoaPods/Carthage packages) | `project.yml` |
| **Required Permissions** | `NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription` | `ProjectMirage/Info.plist` |

---

## 2. How the Unsigned Cloud IPA Pipeline Works

Because `xcodebuild` requires macOS, Windows cannot compile Swift/SwiftUI iOS binaries locally. Instead:

1. **Cloud macOS Build (`codemagic.yaml` or `.github/workflows/build-unsigned-ipa.yml`)**:
   - Checks out the repository on a macOS runner (`mac_mini_m2` on Codemagic or `macos-15` on GitHub Actions).
   - Runs `xcodebuild` in `Release` configuration for `iphoneos` with code signing disabled:
     ```bash
     xcodebuild build \
       -project ProjectMirage.xcodeproj \
       -scheme ProjectMirage \
       -configuration Release \
       -sdk iphoneos \
       -derivedDataPath build/DerivedData \
       CODE_SIGN_IDENTITY="" \
       CODE_SIGNING_REQUIRED=NO \
       CODE_SIGNING_ALLOWED=NO \
       CODE_SIGN_ENTITLEMENTS=""
     ```
   - Packages `build/DerivedData/Build/Products/Release-iphoneos/ProjectMirage.app` into `Payload/ProjectMirage.app` and zips it as `build/ipa/ProjectMirage-unsigned.ipa`.
   - Verifies that the archive contains `Payload/ProjectMirage.app/Info.plist` and `Payload/ProjectMirage.app/ProjectMirage`.
   - Uploads `ProjectMirage-unsigned.ipa` as a downloadable artifact.

2. **Local Windows Signing & Installation (`Sideloadly`)**:
   - An **unsigned `.ipa` cannot be installed directly** on a stock iPhone.
   - You download `ProjectMirage-unsigned.ipa` to Windows and use **Sideloadly** with your own **free Apple Account** to sign it for your personal iPhone and install it over USB (or Wi-Fi).

---

## 3. Repeating the Cycle After Code Updates

Whenever you edit code on Windows:

1. **Commit & push** your changes to `main` on GitHub (or push a `v*` tag, or trigger a manual build).
2. **Wait ~3–5 minutes** for Codemagic (or GitHub Actions) to finish building `ProjectMirage-unsigned.ipa`.
3. **Download** the updated `ProjectMirage-unsigned.ipa` to your Windows PC.
4. **Drop it into Sideloadly** and click **Start** to overwrite the app on your iPhone (your saved target photo and `RoutineConfiguration` in the app's Documents directory are preserved when overwriting with the same Apple ID & Bundle ID).

---

## 4. Next Steps

- **Cloud Build Setup**: [Codemagic & GitHub Actions Setup Guide](CODEMAGIC_SETUP.md)
- **Windows iPhone Install**: [Windows Sideloadly Installation Guide](WINDOWS_INSTALLATION.md)
- **Fixes & Edge Cases**: [Troubleshooting Guide](TROUBLESHOOTING.md)
