# Environment Audit & Clean-Room Research

This document records the local Windows development environment audit, a clean-room study of the publicly observable functionality of **OVERLAYED** (App Store ID `1662541756`), and legitimate remote Mac / cloud CI build and TestFlight workflows for Windows-based iOS developers.

---

## 1. Windows Development Environment Audit

All values below were directly observed on the local host (`c:\Users\Gadget Care\Downloads\Antigravity Projects\overlayed`).

### System Specifications

| Property | Observed Value |
| :--- | :--- |
| **Operating System** | Microsoft Windows NT `10.0.26300.0` (ProductName: `Windows 10 Home Single Language`, DisplayVersion: `26H2`, Build `26300`) |
| **Architecture** | 64-bit (`X64`) |
| **CPU** | `Intel64 Family 6 Model 142 Stepping 11, GenuineIntel` (8 logical processors) |
| **Physical RAM** | `23.88 GB` (`25,645,797,376` bytes) |
| **Shell** | Windows PowerShell `5.1.26100.10248` |

### Installed Developer Tools

| Tool | Status | Path / Version |
| :--- | :--- | :--- |
| `git` | Installed | `C:\Program Files\Git\cmd\git.exe` (`git version 2.56.1.windows.2`) |
| `python` | Installed | `C:\Users\Gadget Care\AppData\Local\Programs\Python\Python311\python.exe` (`Python 3.11.9`) |
| `ssh` / `scp` | Installed | `C:\WINDOWS\System32\OpenSSH\ssh.exe` (`OpenSSH_for_Windows_9.5p2, LibreSSL 3.8.2`) |
| `node` / `npm` | Installed | `C:\Program Files\nodejs\node.exe` (`v26.13.1`) / `npm.ps1` |
| `swift` / `swiftc` | **Not Found** | — |
| `xcodebuild` / `xcrun` / `simctl` | **Not Found** | — |
| `gh` | **Not Found** | — |
| `docker` | **Not Found** | — |
| `flutter` | **Not Found** | — |

### Native iOS Toolchain Availability

**Explicit confirmation:** **macOS, Xcode, and the iOS Simulator are NOT natively available on this Windows machine.**

- There is no local Swift compiler (`swift` / `swiftc`), no Xcode CLI (`xcodebuild` / `xcrun`), and no iOS Simulator runtime (`simctl`).
- Because Apple's iOS SDK, UIKit/SwiftUI/AVFoundation frameworks, code signing, `.xcarchive` / `.ipa` packaging, and iOS Simulator require macOS and Xcode on genuine Apple hardware, **source code can be authored and version-controlled on Windows, but compilation, Simulator testing, device provisioning, and TestFlight distribution must occur on a macOS host or macOS CI runner.**

---

## 2. Clean-Room Study: OVERLAYED (App ID `1662541756`)

This section summarizes only **publicly observable** product information from the Apple App Store listing (`https://apps.apple.com/app/id1662541756`), publisher pages (Magie Factory / David Penn), and public user reviews. No proprietary internals or undocumented behaviors are assumed or inferred.

### Product Overview

- **App Name:** OVERLAYED
- **Creators / Publisher:** David Penn & Magie Factory (developed by Benjamin Vianney)
- **Category / Audience:** Specialized utility app built for professional and hobbyist magicians and mentalists, rather than a general-purpose consumer photo editor.
- **Platform Compatibility:** iPhone and iPad requiring **iOS 15.0 or later**.
- **Public Pricing:** Paid utility app (~$41.99 USD / €49.99 EUR on the App Store).

### Publicly Observable Features

1. **Real-Time Digital Overlays on Live Photos:**
   - Allows performers to overlay digital objects, writings, or shapes onto real-time photos or selfies captured on the performer's device (or via compatible NFC integration with a spectator's phone).
2. **Discreet / Invisible Animation Control:**
   - Gives the performer covert control over the timing and movement of overlaid elements so they can appear, move, or vanish seamlessly during a live routine without exposing UI controls to the spectator.
3. **Signature Magic & Mentalism Use Cases:**
   - *Digital Double Cross:* Extends the classic "Double Cross" concept by allowing a drawn mark (such as an X) to visibly travel or relocate digitally in connection with a spectator's hand/photo.
   - *Card Apparition:* Enables a chosen playing card to vanish and reappear as an apparition inside a previously captured selfie.
4. **Photo Roll / Social Sharing:**
   - Resulting photos can be saved to the device camera roll so spectators can keep or share the image.
5. **External Remote Support:**
   - Supports compatible Bluetooth remotes (e.g., Virtuoz remote) for hands-free triggering during live performances.

### Public Reception & Design Takeaways

- **Strengths noted in public reviews:** Clean interface, hidden performer controls that do not tip the method during spectator viewing, and strong spectator reactions when the resulting image feels natural rather than like an obvious sticker.
- **Design implication for Project Mirage:** A clean-room native iOS implementation should prioritize (a) full-screen spectator presentation free of visible chrome, (b) deliberate hidden performer gestures/controls, (c) aspect-ratio-preserving coordinate mapping on captured/imported photos, and (d) organic rendering (e.g., hand-drawn stroke irregularity and subtle blend integration) so the digital mark looks naturally integrated with the photograph.

---

## 3. Legitimate Remote Mac & Cloud CI Build / TestFlight Workflows

Because Windows cannot natively run Xcode or compile iOS binaries, Windows-based developers use one of the following legitimate Apple-compliant workflows to build, test, and distribute via TestFlight.

### Comparison Matrix

| Workflow | Primary Use Case | Interactive GUI / Simulator? | Auth & Signing Model | Billing / Cost Model |
| :--- | :--- | :--- | :--- | :--- |
| **GitHub Actions (`macos-latest`)** | Automated CI builds, unit tests, `.ipa` export, TestFlight upload | **No** (headless CLI `xcodebuild`) | App Store Connect API (`.p8` key) + Base64 `.p12`/profiles or `fastlane match` | Per-minute macOS runner billing (free tier minutes on public/private plans, higher multiplier for macOS) |
| **Xcode Cloud** | Native Apple CI/CD triggered by Git pushes | **No** (build logs & test reports only) | Integrated directly with Apple Developer / App Store Connect | Monthly compute-hour tiers (includes free monthly tier for Apple Developer Program members) |
| **MacinCloud** | Interactive Xcode coding, Storyboard/SwiftUI previews, manual iOS Simulator testing | **Yes** (RDP / VNC full macOS desktop) | Interactive Xcode login / Apple ID + provisioning | Hourly pay-as-you-go or monthly plans |
| **MacStadium** | Dedicated bare-metal Macs & Orka virtualization for teams/CI fleets | **Yes** (on dedicated bare-metal via VNC/RDP) or headless SSH | Managed CI secrets or interactive Xcode | Monthly bare-metal subscriptions |
| **AWS EC2 Mac** | Enterprise cloud-native macOS build nodes integrated with AWS | **Yes** (via VNC) or headless SSH/CLI | IAM + CI/CD secrets / Apple API keys | Per-second billing with **mandatory 24-hour minimum host lease** (Apple licensing rule) |
| **Physical Mac Pairing** | Local/remote personal Mac alongside Windows workstation | **Yes** (native macOS + physical iPhone USB/Wi-Fi debugging) | Direct Xcode Automatic Signing | One-time hardware cost (e.g., Mac mini) |

### Detailed Workflows

#### A. GitHub Actions macOS Runners + `xcodebuild` + App Store Connect API (Recommended for Automated TestFlight)
1. **App Store Connect API Key:** In App Store Connect (**Users and Access > Keys**), generate an API key and record the **Issuer ID**, **Key ID**, and one-time downloadable `.p8` private key (`AuthKey_<KeyID>.p8`). Token-based authentication avoids interactive 2FA prompts in CI.
2. **GitHub Secrets:** Store `APPSTORE_ISSUER_ID`, `APPSTORE_KEY_ID`, `APPSTORE_PRIVATE_KEY`, `APPLE_TEAM_ID`, and signing assets (either `fastlane match` or Base64-encoded `.p12` distribution certificate + provisioning profile).
3. **CI Pipeline (`.github/workflows/ios.yml` on `runs-on: macos-latest`):**
   - Run `xcodegen generate` (if using `project.yml`) or open `ProjectMirage.xcodeproj`.
   - Run unit tests with `xcodebuild test` against an iOS Simulator destination.
   - Archive with `xcodebuild archive ... -archivePath build/ProjectMirage.xcarchive`.
   - Export `.ipa` with `xcodebuild -exportArchive ... -exportOptionsPlist ExportOptions.plist`.
   - Upload to TestFlight headlessly using `xcrun altool --upload-app --type ios --file build/export/ProjectMirage.ipa --apiKey "$KEY_ID" --apiIssuer "$ISSUER_ID"`.

#### B. Xcode Cloud
- Connect the Git repository (GitHub, GitLab, or Bitbucket) to App Store Connect / Xcode Cloud.
- Push commits from Windows via `git push`; Xcode Cloud automatically runs `xcodebuild` test and archive workflows and publishes builds directly to TestFlight.
- **Limitation:** Provides no interactive GUI or Simulator screen for manual visual/gesture testing.

#### C. Interactive Remote Mac (MacinCloud / MacStadium / AWS EC2 Mac) or Physical Mac
- **When needed:** Automated CI cannot test live camera capture, PhotosUI picker flows, or subjective touch gestures like hidden long-press/triple-tap triggers.
- **Workflow from Windows:**
  1. Author and commit Swift code on Windows (`git push`).
  2. Connect to the remote Mac via RDP/VNC (MacinCloud/MacStadium/EC2 Mac) or SSH (`OpenSSH_for_Windows_9.5p2` is already installed on this machine), or sit at a paired physical Mac.
  3. Pull the repo (`git pull`), open `ProjectMirage.xcodeproj` in Xcode, run on the iOS Simulator for layout/animation checks, and deploy to a physical iPhone via USB/Wi-Fi or TestFlight for real-device camera and performance testing.
