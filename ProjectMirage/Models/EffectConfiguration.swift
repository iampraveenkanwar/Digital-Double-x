import CoreGraphics
import Foundation

/// Configuration for the realistic hand-drawn X-Mark illusion effect.
public struct XMarkConfiguration: Codable, Equatable, Hashable, Sendable {
    /// Initial normalized position on the target image (0.0...1.0 in both axes).
    public var initialPosition: CGPoint
    /// Ordered normalized destination waypoints (0.0...1.0 in both axes).
    public var destinationPositions: [CGPoint]
    /// Base stroke thickness in points at reference scale.
    public var strokeWidth: Double
    /// Overall mark size as a fraction of the rendered image's shorter dimension.
    public var markSize: Double
    /// Maximum visible opacity (0.0...1.0).
    public var opacity: Double
    /// Hex color string (e.g., "#1A1615").
    public var colorHex: String
    /// Hand-drawn organic irregularity factor (0.0...1.0).
    public var irregularity: Double
    /// Deterministic seed for organic stroke jitter.
    public var seed: UInt64
    /// Duration of the appear animation in seconds.
    public var appearDuration: TimeInterval
    /// Duration of movement between waypoints in seconds.
    public var moveDuration: TimeInterval
    /// Delay before movement begins in seconds.
    public var moveDelay: TimeInterval
    /// Duration of the cinematic vanish animation in seconds.
    public var vanishDuration: TimeInterval
    /// Skin-blend integration intensity (0.0...1.0).
    public var blendIntensity: Double
    /// Optional subtle rotation in degrees.
    public var rotationDegrees: Double

    public static let defaultColorHex = "#1A1615"

    public init(
        initialPosition: CGPoint = CGPoint(x: 0.5, y: 0.5),
        destinationPositions: [CGPoint] = [CGPoint(x: 0.35, y: 0.35)],
        strokeWidth: Double = 4.5,
        markSize: Double = 0.085,
        opacity: Double = 0.85,
        colorHex: String = XMarkConfiguration.defaultColorHex,
        irregularity: Double = 0.35,
        seed: UInt64 = 42,
        appearDuration: TimeInterval = 0.45,
        moveDuration: TimeInterval = 1.2,
        moveDelay: TimeInterval = 0.25,
        vanishDuration: TimeInterval = 0.6,
        blendIntensity: Double = 0.85,
        rotationDegrees: Double = 0.0
    ) {
        self.initialPosition = initialPosition
        self.destinationPositions = destinationPositions
        self.strokeWidth = strokeWidth
        self.markSize = markSize
        self.opacity = opacity
        self.colorHex = colorHex
        self.irregularity = irregularity
        self.seed = seed
        self.appearDuration = appearDuration
        self.moveDuration = moveDuration
        self.moveDelay = moveDelay
        self.vanishDuration = vanishDuration
        self.blendIntensity = blendIntensity
        self.rotationDegrees = rotationDegrees
    }

    public static let `default` = XMarkConfiguration()

    /// Returns a copy with all numeric values clamped to safe, valid bounds.
    public func clamped() -> XMarkConfiguration {
        var copy = self
        copy.initialPosition = Self.clampPoint(initialPosition)
        copy.destinationPositions = destinationPositions.map(Self.clampPoint)
        copy.strokeWidth = min(max(strokeWidth, 1.0), 24.0)
        copy.markSize = min(max(markSize, 0.02), 0.35)
        copy.opacity = min(max(opacity, 0.0), 1.0)
        copy.irregularity = min(max(irregularity, 0.0), 1.0)
        copy.appearDuration = max(appearDuration, 0.05)
        copy.moveDuration = max(moveDuration, 0.05)
        copy.moveDelay = max(moveDelay, 0.0)
        copy.vanishDuration = max(vanishDuration, 0.05)
        copy.blendIntensity = min(max(blendIntensity, 0.0), 1.0)
        copy.colorHex = Self.normalizedHex(colorHex)
        return copy
    }

    /// True if all coordinates are normalized and durations/styles are within valid bounds.
    public var isValid: Bool {
        Self.isNormalized(initialPosition)
            && destinationPositions.allSatisfy(Self.isNormalized)
            && strokeWidth >= 1.0 && strokeWidth <= 24.0
            && markSize >= 0.02 && markSize <= 0.35
            && opacity >= 0.0 && opacity <= 1.0
            && irregularity >= 0.0 && irregularity <= 1.0
            && appearDuration >= 0.05
            && moveDuration >= 0.05
            && moveDelay >= 0.0
            && vanishDuration >= 0.05
            && blendIntensity >= 0.0 && blendIntensity <= 1.0
            && Self.isValidHex(colorHex)
    }

    public func hash(into hasher: inout Hasher) {
        hasher.combine(initialPosition.x)
        hasher.combine(initialPosition.y)
        for point in destinationPositions {
            hasher.combine(point.x)
            hasher.combine(point.y)
        }
        hasher.combine(strokeWidth)
        hasher.combine(markSize)
        hasher.combine(opacity)
        hasher.combine(colorHex)
        hasher.combine(irregularity)
        hasher.combine(seed)
        hasher.combine(appearDuration)
        hasher.combine(moveDuration)
        hasher.combine(moveDelay)
        hasher.combine(vanishDuration)
        hasher.combine(blendIntensity)
        hasher.combine(rotationDegrees)
    }

    private static func clampPoint(_ point: CGPoint) -> CGPoint {
        CGPoint(
            x: min(max(point.x, 0.0), 1.0),
            y: min(max(point.y, 0.0), 1.0)
        )
    }

    private static func isNormalized(_ point: CGPoint) -> Bool {
        point.x >= 0.0 && point.x <= 1.0 && point.y >= 0.0 && point.y <= 1.0
    }

    private static func isValidHex(_ hex: String) -> Bool {
        let stripped = hex.trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: "#", with: "")
        guard stripped.count == 6 || stripped.count == 8 else { return false }
        return stripped.unicodeScalars.allSatisfy { scalar in
            ("0"..."9").contains(scalar)
                || ("a"..."f").contains(scalar)
                || ("A"..."F").contains(scalar)
        }
    }

    private static func normalizedHex(_ hex: String) -> String {
        isValidHex(hex) ? hex : defaultColorHex
    }
}

/// Discreet performer trigger gesture used to reveal controls in Performance Mode.
public enum PerformanceGestureType: String, Codable, CaseIterable, Hashable, Sendable {
    case cornerLongPress
    case tripleTap

    public var displayName: String {
        switch self {
        case .cornerLongPress: return "Corner Long-Press"
        case .tripleTap: return "Triple-Tap"
        }
    }
}

/// Top-level persisted configuration for a ProjectMirage routine.
public struct RoutineConfiguration: Codable, Equatable, Hashable, Sendable {
    public var selectedEffectID: String
    public var xMark: XMarkConfiguration
    public var performanceGesture: PerformanceGestureType
    public var longPressDuration: TimeInterval
    public var aspectMode: CanvasContentMode

    public init(
        selectedEffectID: String = "com.projectmirage.effect.xmark",
        xMark: XMarkConfiguration = .default,
        performanceGesture: PerformanceGestureType = .cornerLongPress,
        longPressDuration: TimeInterval = 0.8,
        aspectMode: CanvasContentMode = .fit
    ) {
        self.selectedEffectID = selectedEffectID
        self.xMark = xMark
        self.performanceGesture = performanceGesture
        self.longPressDuration = longPressDuration
        self.aspectMode = aspectMode
    }

    public static let `default` = RoutineConfiguration()
}
