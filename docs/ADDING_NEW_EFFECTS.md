# Adding New Magic Effects to Project Mirage

Project Mirage is architected around a modular effect protocol (`MagicEffectProtocol`) and type-erased wrapper (`AnyMagicEffect`) so new illusions can be added without modifying camera capture, photo import, local storage, or the underlying `ImageCanvas` / `OverlayRenderer` pipeline.

---

## 1. Core Contracts

All effect contracts live in [`ProjectMirage/Models/MagicEffectProtocol.swift`](../ProjectMirage/Models/MagicEffectProtocol.swift):

- **`EffectDescriptor`**: Static metadata (`id`, `name`, `subtitle`, `category`, `systemImage`, `isAvailable`, `version`).
- **`EffectCategory`**: `.mark`, `.prediction`, `.vanish`, `.transformation`, `.custom`.
- **`MagicEffectContext`**: Geometry supplied at render time (`imageSize: CGSize`, `canvasSize: CGSize`, `contentMode: CanvasContentMode`).
- **`MagicEffectProtocol`**:
  ```swift
  public protocol MagicEffectProtocol: Identifiable {
      associatedtype Configuration: Codable, Equatable, Sendable

      static var descriptor: EffectDescriptor { get }
      var id: String { get }
      var configuration: Configuration { get set }

      @MainActor
      func makeOverlayView(context: MagicEffectContext) -> AnyView
  }
  ```
- **`AnyMagicEffect`**: Type-erased wrapper passed into `OverlayRenderer(effect:context:)`.

---

## 2. Step-by-Step: Creating a New Effect

Suppose you want to add a **Card Prediction** or **Ink Vanish** effect under `ProjectMirage/Effects/<YourEffect>/`.

### Step 1: Define a `Codable` Configuration Struct
Create `ProjectMirage/Effects/YourEffect/YourEffectConfiguration.swift`:

```swift
import CoreGraphics
import Foundation

public struct YourEffectConfiguration: Codable, Equatable, Hashable, Sendable {
    public var normalizedPosition: CGPoint
    public var opacity: Double
    public var duration: TimeInterval

    public static let `default` = YourEffectConfiguration(
        normalizedPosition: CGPoint(x: 0.5, y: 0.5),
        opacity: 0.9,
        duration: 0.6
    )
}
```

### Step 2: Use `CoordinateMath` for Aspect-Safe Positioning
Never hardcode screen pixel coordinates. Always store normalized image coordinates (`0.0...1.0`) and convert them at render time using `CoordinateMath` so your effect aligns identically on portrait photos, landscape photos, and all iPhone screen sizes:

- Map normalized `(0...1)` → view `CGPoint` using `MagicEffectContext.imageSize`, `canvasSize`, and `contentMode`.
- Map user tap `CGPoint` → normalized `(0...1)` when letting the performer place the effect in `ConfigurationModeView` or `PerformerControlsView`.

### Step 3: Implement `MagicEffectProtocol`
Create `ProjectMirage/Effects/YourEffect/YourEffect.swift`:

```swift
import SwiftUI

public struct YourEffect: MagicEffectProtocol {
    public static let descriptor = EffectDescriptor(
        id: "com.projectmirage.effect.youreffect",
        name: "Your Effect",
        subtitle: "Short performer-facing description",
        category: .prediction,
        systemImage: "suit.spade.fill",
        isAvailable: true,
        version: "1.0.0"
    )

    public var configuration: YourEffectConfiguration

    public init(configuration: YourEffectConfiguration = .default) {
        self.configuration = configuration
    }

    @MainActor
    public func makeOverlayView(context: MagicEffectContext) -> AnyView {
        AnyView(
            YourEffectOverlayView(configuration: configuration, context: context)
        )
    }
}
```

### Step 4: Register & Expose in `EffectsLibraryView`
1. Add your effect's `EffectDescriptor` to the catalog in `EffectsLibraryView` (or a central registry).
2. Add your configuration property to `RoutineConfiguration` in `ProjectMirage/Models/EffectConfiguration.swift` if it should be persisted by `LocalStorageManager`.
3. Wrap an instance in `AnyMagicEffect(yourEffect)` and pass it to `OverlayRenderer(effect:context:)`.

### Step 5: Add Source Files to Xcode
- Add the new `.swift` files to `project.yml` (under `ProjectMirage/sources`) and regenerate with `xcodegen generate`, **or** add them directly to the `ProjectMirage` target in `ProjectMirage.xcodeproj`.
- Add unit tests under `ProjectMirageTests/` covering configuration `Codable` round-trip, coordinate math, and animation state transitions.
