# Project Mirage

**Project Mirage** is a native iOS 17+ Swift + SwiftUI magic performance application engineered for close-up mentalism and visual illusion routines. It lets a performer capture or import a spectator's palm photograph and seamlessly composite a realistic, hand-drawn digital `'X'` mark that appears, travels across customizable waypoints, and vanishes cinematically—all controlled discreetly during performance.

> [!TIP]
> **Developing on Windows without a Mac?** You can build an unsigned `.ipa` for free in the cloud (Codemagic or GitHub Actions) and install it on your iPhone using **Sideloadly** with your own free Apple Account:
> - [Cloud Build & Windows-to-iPhone Overview](docs/BUILD_GUIDE.md)
> - [Codemagic & GitHub Actions Setup](docs/CODEMAGIC_SETUP.md)
> - [Windows Sideloadly Installation Guide](docs/WINDOWS_INSTALLATION.md)
> - [Build & Sideloadly Troubleshooting](docs/TROUBLESHOOTING.md)

> [!NOTE]
> For macOS + Xcode local builds, unit tests, and paid App Store Connect / TestFlight distribution, see [TestFlight & Testing Guide](docs/TESTFLIGHT_AND_TESTING_GUIDE.md) and [Environment & Research](docs/ENVIRONMENT_AND_RESEARCH.md).

---

## Features

- **Spectator-Safe Performance Mode**: Full-screen view (`PerformanceModeView`) displaying *only* the target palm photograph and the digital effect—zero visible buttons, toolbars, or status indicators.
- **Discreet Performer Controls**: Revealed only via a configurable stealth gesture (bottom-right corner long-press or triple-tap) to open `PerformerControlsView` for live triggers (`Appear`, `Move Next`, `Vanish`, `Reappear`, `Replay Routine`, `Reset`), tap-to-place origin/waypoints, and timing adjustments.
- **Organic Hand-Drawn X-Mark**: Procedural tapered Bezier strokes with deterministic seeded irregularity and `.multiply` / `.overlay` skin-blend integration (`XMarkVectorRenderer`, `XMarkEffect`).
- **Aspect-Safe Coordinate Mapping**: Pure Swift `CoordinateMath` maps normalized `(0.0...1.0)` coordinates across arbitrary portrait and landscape photos in `.fit` or `.fill` modes without stretching or distortion.
- **Pre-Show Configuration**: `ConfigurationModeView` supports live AVFoundation camera capture/retake, full-resolution `PhotosPicker` import, appearance tuning (thickness, size, opacity, irregularity, skin blend, rotation, ink tone), and offline JSON + photo persistence (`LocalStorageManager`).
- **Modular Effect Architecture**: New illusions conform to `MagicEffectProtocol` and plug into `OverlayRenderer` and `EffectsLibraryView` without altering capture, storage, or canvas infrastructure.

---

## Project Structure

```text
ProjectMirage/
├── ProjectMirageApp.swift                 # App entry point & environment injection
├── Info.plist                             # Camera & Photo Library usage descriptions
├── Models/
│   ├── MagicEffectProtocol.swift          # Modular effect protocol, AnyMagicEffect, context
│   └── EffectConfiguration.swift          # XMarkConfiguration, RoutineConfiguration, validation
├── Engine/
│   ├── CoordinateMath.swift               # Aspect-fit/fill mapping, waypoint interpolation, easing
│   └── AnimationEngine.swift              # Observable stage state machine & routine controller
├── Effects/
│   └── XMark/
│       ├── XMarkVectorRenderer.swift      # Tapered organic X-mark vector renderer & skin blend
│       └── XMarkEffect.swift              # MagicEffectProtocol conformance & vanish overlay
├── Services/
│   ├── CameraManager.swift                # AVFoundation capture, permissions, retake, preview
│   ├── PhotoManager.swift                 # PhotosUI full-resolution import
│   └── LocalStorageManager.swift          # Offline JSON config & target image persistence
├── Theme/
│   └── MirageTheme.swift                  # Dark magician palette, typography, card/button styles
└── Views/
    ├── RootView.swift                     # Perform / Configure / Effects navigation
    ├── PerformanceModeView.swift          # Full-screen spectator view & stealth trigger
    ├── PerformerControlsView.swift        # Discreet live performance control sheet
    ├── ConfigurationModeView.swift        # Photo capture/import, waypoints, appearance & timing
    ├── EffectsLibraryView.swift           # Extensible effects catalog
    └── Components/
        ├── ImageCanvas.swift              # Aspect-preserving image + tap-to-normalized canvas
        └── OverlayRenderer.swift          # Type-erased AnyMagicEffect renderer

ProjectMirageTests/
├── CoordinateMathTests.swift              # Aspect-fit/fill, round-trip mapping, waypoints, easing
├── AnimationEngineTests.swift             # State transitions, appear, move, vanish, reappear, replay
└── EffectConfigurationTests.swift         # Codable round-trips, defaults, validation & clamping

docs/
├── BUILD_GUIDE.md                         # Audited specs & Windows-to-iPhone cloud build overview
├── CODEMAGIC_SETUP.md                     # Free Codemagic & GitHub Actions unsigned IPA setup
├── WINDOWS_INSTALLATION.md                # Sideloadly Windows signing, Developer Mode & 7-day refresh
├── TROUBLESHOOTING.md                     # Codemagic, xcodebuild, Sideloadly & permission fixes
├── TESTFLIGHT_AND_TESTING_GUIDE.md        # Real-device QA checklist, Xcode archive & TestFlight
├── ADDING_NEW_EFFECTS.md                  # Guide for building new MagicEffectProtocol modules
└── ENVIRONMENT_AND_RESEARCH.md            # Windows audit, clean-room study, remote Mac CI options

codemagic.yaml                             # Codemagic mac_mini_m2 unsigned IPA workflow
.github/workflows/build-unsigned-ipa.yml   # GitHub Actions macOS unsigned IPA workflow
```

---

## Quick Start (macOS + Xcode)

1. Open `ProjectMirage.xcodeproj` in **Xcode 15+**.
2. In **Signing & Capabilities**, select your **Apple Developer Team** and set your **Bundle Identifier** (default placeholder: `com.projectmirage.app`).
3. Run unit tests with **⌘U**, or build and run on a physical iPhone (recommended for camera testing).
4. For TestFlight distribution, update `YOUR_TEAM_ID` in `ExportOptions.plist` and follow [docs/TESTFLIGHT_AND_TESTING_GUIDE.md](docs/TESTFLIGHT_AND_TESTING_GUIDE.md).
