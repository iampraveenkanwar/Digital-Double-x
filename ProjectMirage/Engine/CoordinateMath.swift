import CoreGraphics
import Foundation

/// Pure Swift geometry and interpolation utilities for mapping between
/// normalized image coordinates (0.0...1.0) and rendered view coordinates.
public enum CoordinateMath {

    /// Computes the rendered rectangle of an image inside `viewSize` for the given `contentMode`.
    /// Preserves the image's original aspect ratio for arbitrary portrait or landscape dimensions.
    public static func renderedImageRect(
        imageSize: CGSize,
        viewSize: CGSize,
        contentMode: CanvasContentMode = .fit
    ) -> CGRect {
        guard imageSize.width > 0,
              imageSize.height > 0,
              viewSize.width > 0,
              viewSize.height > 0 else {
            return .zero
        }

        let widthRatio = viewSize.width / imageSize.width
        let heightRatio = viewSize.height / imageSize.height
        let scale: CGFloat = (contentMode == .fit)
            ? min(widthRatio, heightRatio)
            : max(widthRatio, heightRatio)

        let renderedWidth = imageSize.width * scale
        let renderedHeight = imageSize.height * scale
        let originX = (viewSize.width - renderedWidth) * 0.5
        let originY = (viewSize.height - renderedHeight) * 0.5

        return CGRect(x: originX, y: originY, width: renderedWidth, height: renderedHeight)
    }

    /// Maps a normalized image coordinate (0.0...1.0 in both axes) to view coordinates.
    public static func viewPoint(
        from normalizedPoint: CGPoint,
        imageSize: CGSize,
        viewSize: CGSize,
        contentMode: CanvasContentMode = .fit
    ) -> CGPoint {
        let rect = renderedImageRect(
            imageSize: imageSize,
            viewSize: viewSize,
            contentMode: contentMode
        )
        guard rect.width > 0, rect.height > 0 else {
            return CGPoint(x: viewSize.width * 0.5, y: viewSize.height * 0.5)
        }

        return CGPoint(
            x: rect.minX + normalizedPoint.x * rect.width,
            y: rect.minY + normalizedPoint.y * rect.height
        )
    }

    /// Convenience overload using `MagicEffectContext`.
    public static func viewPoint(
        from normalizedPoint: CGPoint,
        context: MagicEffectContext
    ) -> CGPoint {
        viewPoint(
            from: normalizedPoint,
            imageSize: context.imageSize,
            viewSize: context.canvasSize,
            contentMode: context.contentMode
        )
    }

    /// Reverse-maps a view coordinate (e.g. from a user tap) to normalized image coordinates (0.0...1.0).
    /// When `clamp` is true, taps outside the rendered image bounds are clamped to `[0, 1]`.
    public static func normalizedPoint(
        from viewPoint: CGPoint,
        imageSize: CGSize,
        viewSize: CGSize,
        contentMode: CanvasContentMode = .fit,
        clamp: Bool = true
    ) -> CGPoint {
        let rect = renderedImageRect(
            imageSize: imageSize,
            viewSize: viewSize,
            contentMode: contentMode
        )
        guard rect.width > 0, rect.height > 0 else {
            return CGPoint(x: 0.5, y: 0.5)
        }

        let rawX = (viewPoint.x - rect.minX) / rect.width
        let rawY = (viewPoint.y - rect.minY) / rect.height
        let raw = CGPoint(x: rawX, y: rawY)
        return clamp ? clampNormalized(raw) : raw
    }

    /// Convenience overload using `MagicEffectContext`.
    public static func normalizedPoint(
        from viewPoint: CGPoint,
        context: MagicEffectContext,
        clamp: Bool = true
    ) -> CGPoint {
        normalizedPoint(
            from: viewPoint,
            imageSize: context.imageSize,
            viewSize: context.canvasSize,
            contentMode: context.contentMode,
            clamp: clamp
        )
    }

    /// Returns `true` if `viewPoint` falls inside the rendered image rectangle.
    public static func isPointInsideImage(
        _ viewPoint: CGPoint,
        imageSize: CGSize,
        viewSize: CGSize,
        contentMode: CanvasContentMode = .fit
    ) -> Bool {
        let rect = renderedImageRect(
            imageSize: imageSize,
            viewSize: viewSize,
            contentMode: contentMode
        )
        return rect.contains(viewPoint)
    }

    /// Computes the rendered mark size in points from a normalized fraction of the rendered image's shorter side.
    public static func markPointSize(
        normalizedFraction: Double,
        imageSize: CGSize,
        viewSize: CGSize,
        contentMode: CanvasContentMode = .fit
    ) -> CGFloat {
        let rect = renderedImageRect(
            imageSize: imageSize,
            viewSize: viewSize,
            contentMode: contentMode
        )
        let shorterSide = min(rect.width, rect.height)
        guard shorterSide > 0 else { return 0 }
        return shorterSide * CGFloat(max(normalizedFraction, 0.0))
    }

    /// Clamps a point to normalized `[0.0, 1.0]` bounds in both axes.
    public static func clampNormalized(_ point: CGPoint) -> CGPoint {
        CGPoint(
            x: min(max(point.x, 0.0), 1.0),
            y: min(max(point.y, 0.0), 1.0)
        )
    }

    /// Linear interpolation between two scalars.
    public static func lerp(_ a: CGFloat, _ b: CGFloat, t: CGFloat) -> CGFloat {
        let clampedT = min(max(t, 0.0), 1.0)
        return a + (b - a) * clampedT
    }

    /// Linear interpolation between two points.
    public static func interpolate(from start: CGPoint, to end: CGPoint, progress: CGFloat) -> CGPoint {
        CGPoint(
            x: lerp(start.x, end.x, t: progress),
            y: lerp(start.y, end.y, t: progress)
        )
    }

    /// Euclidean distance between two points.
    public static func distance(from a: CGPoint, to b: CGPoint) -> CGFloat {
        let dx = b.x - a.x
        let dy = b.y - a.y
        return sqrt(dx * dx + dy * dy)
    }

    /// Total polyline length across an ordered array of waypoints.
    public static func pathLength(waypoints: [CGPoint]) -> CGFloat {
        guard waypoints.count >= 2 else { return 0 }
        var total: CGFloat = 0
        for index in 0..<(waypoints.count - 1) {
            total += distance(from: waypoints[index], to: waypoints[index + 1])
        }
        return total
    }

    /// Interpolates along a multi-waypoint path by uniform segment parameterization (`progress` in `0...1`).
    public static func interpolateWaypoints(_ waypoints: [CGPoint], progress: CGFloat) -> CGPoint {
        guard let first = waypoints.first else {
            return CGPoint(x: 0.5, y: 0.5)
        }
        guard waypoints.count >= 2 else {
            return first
        }

        let clamped = min(max(progress, 0.0), 1.0)
        if clamped <= 0.0 { return first }
        if clamped >= 1.0, let last = waypoints.last { return last }

        let segmentCount = CGFloat(waypoints.count - 1)
        let scaled = clamped * segmentCount
        let segmentIndex = min(Int(floor(scaled)), waypoints.count - 2)
        let localProgress = scaled - CGFloat(segmentIndex)

        return interpolate(
            from: waypoints[segmentIndex],
            to: waypoints[segmentIndex + 1],
            progress: localProgress
        )
    }

    /// Interpolates along a multi-waypoint path at constant speed by arc length (`progress` in `0...1`).
    public static func arcLengthInterpolate(waypoints: [CGPoint], progress: CGFloat) -> CGPoint {
        guard let first = waypoints.first else {
            return CGPoint(x: 0.5, y: 0.5)
        }
        guard waypoints.count >= 2 else {
            return first
        }

        let totalLength = pathLength(waypoints: waypoints)
        guard totalLength > 0 else {
            return first
        }

        let clamped = min(max(progress, 0.0), 1.0)
        let targetDistance = clamped * totalLength
        var accumulated: CGFloat = 0

        for index in 0..<(waypoints.count - 1) {
            let start = waypoints[index]
            let end = waypoints[index + 1]
            let segmentLength = distance(from: start, to: end)
            if accumulated + segmentLength >= targetDistance || index == waypoints.count - 2 {
                let localT = segmentLength > 0 ? (targetDistance - accumulated) / segmentLength : 0
                return interpolate(from: start, to: end, progress: localT)
            }
            accumulated += segmentLength
        }

        return waypoints.last ?? first
    }

    // MARK: - Easing Functions

    /// Smooth cubic ease-in-out curve for organic motion.
    public static func easeInOutCubic(_ t: Double) -> Double {
        let x = min(max(t, 0.0), 1.0)
        if x < 0.5 {
            return 4.0 * x * x * x
        } else {
            let f = -2.0 * x + 2.0
            return 1.0 - (f * f * f) / 2.0
        }
    }

    /// Cubic ease-out curve for natural settling.
    public static func easeOutCubic(_ t: Double) -> Double {
        let x = min(max(t, 0.0), 1.0)
        let inv = 1.0 - x
        return 1.0 - inv * inv * inv
    }

    /// Cubic ease-in curve for gentle acceleration or vanishing.
    public static func easeInCubic(_ t: Double) -> Double {
        let x = min(max(t, 0.0), 1.0)
        return x * x * x
    }
}
