import CoreGraphics
import SwiftUI

/// Renders a realistic, organic hand-drawn 'X' mark with curved strokes,
/// tapered ends, deterministic seeded irregularity, and skin-blending modes.
public struct XMarkVectorRenderer: View {
    public let size: CGFloat
    public let strokeWidth: Double
    public let opacity: Double
    public let colorHex: String
    public let irregularity: Double
    public let seed: UInt64
    public let blendIntensity: Double
    public let rotationDegrees: Double

    public init(
        size: CGFloat,
        strokeWidth: Double = 4.5,
        opacity: Double = 0.85,
        colorHex: String = XMarkConfiguration.defaultColorHex,
        irregularity: Double = 0.35,
        seed: UInt64 = 42,
        blendIntensity: Double = 0.85,
        rotationDegrees: Double = 0.0
    ) {
        self.size = size
        self.strokeWidth = strokeWidth
        self.opacity = opacity
        self.colorHex = colorHex
        self.irregularity = irregularity
        self.seed = seed
        self.blendIntensity = blendIntensity
        self.rotationDegrees = rotationDegrees
    }

    public init(configuration: XMarkConfiguration, size: CGFloat) {
        self.size = size
        self.strokeWidth = configuration.strokeWidth
        self.opacity = configuration.opacity
        self.colorHex = configuration.colorHex
        self.irregularity = configuration.irregularity
        self.seed = configuration.seed
        self.blendIntensity = configuration.blendIntensity
        self.rotationDegrees = configuration.rotationDegrees
    }

    public var body: some View {
        let baseColor = Color(mirageHex: colorHex)
        let scaledStroke = scaledStrokeWidth(for: size)
        let strokeOne = Self.buildTaperedStrokePath(
            in: CGRect(origin: .zero, size: CGSize(width: size, height: size)),
            strokeIndex: 0,
            strokeWidth: scaledStroke,
            irregularity: irregularity,
            seed: seed
        )
        let strokeTwo = Self.buildTaperedStrokePath(
            in: CGRect(origin: .zero, size: CGSize(width: size, height: size)),
            strokeIndex: 1,
            strokeWidth: scaledStroke,
            irregularity: irregularity,
            seed: seed
        )

        let clampedOpacity = min(max(opacity, 0.0), 1.0)
        let clampedBlend = min(max(blendIntensity, 0.0), 1.0)

        ZStack {
            // Subtle skin-bleed under-stroke for organic ink absorption
            Group {
                strokeOne.fill(baseColor.opacity(0.22 * clampedBlend))
                strokeTwo.fill(baseColor.opacity(0.22 * clampedBlend))
            }
            .blur(radius: max(0.5, scaledStroke * 0.22))
            .blendMode(.multiply)

            // Primary hand-drawn ink strokes with multiply blend so skin texture shows through
            Group {
                strokeOne.fill(baseColor)
                strokeTwo.fill(baseColor)
            }
            .blendMode(clampedBlend > 0.15 ? .multiply : .normal)

            // Subtle inner pigment depth for realistic marker/pen contrast
            if clampedBlend > 0.25 {
                Group {
                    strokeOne.fill(baseColor.opacity(0.18 * clampedBlend))
                    strokeTwo.fill(baseColor.opacity(0.18 * clampedBlend))
                }
                .blendMode(.overlay)
            }
        }
        .frame(width: size, height: size)
        .opacity(clampedOpacity)
        .rotationEffect(.degrees(rotationDegrees))
        .drawingGroup(opaque: false)
    }

    private func scaledStrokeWidth(for markSize: CGFloat) -> CGFloat {
        let referenceSize: CGFloat = 56.0
        let factor = max(0.45, markSize / referenceSize)
        return CGFloat(max(strokeWidth, 1.0)) * factor
    }

    // MARK: - Procedural Organic Path Generation

    /// Builds a closed, variable-width polygon `Path` representing one hand-drawn stroke
    /// with slight natural curvature, deterministic jitter, and organic end tapers.
    public static func buildTaperedStrokePath(
        in rect: CGRect,
        strokeIndex: Int,
        strokeWidth: CGFloat,
        irregularity: Double,
        seed: UInt64
    ) -> Path {
        guard rect.width > 0, rect.height > 0 else { return Path() }

        var rng = SeededGenerator(seed: seed &+ UInt64(strokeIndex &* 7919) &+ 131)
        let irr = CGFloat(min(max(irregularity, 0.0), 1.0))
        let inset = min(rect.width, rect.height) * 0.14
        let minX = rect.minX + inset
        let maxX = rect.maxX - inset
        let minY = rect.minY + inset
        let maxY = rect.maxY - inset

        let jitterScale = min(rect.width, rect.height) * 0.075 * irr

        let rawStart: CGPoint
        let rawEnd: CGPoint
        if strokeIndex == 0 {
            rawStart = CGPoint(x: minX + rng.nextSigned() * jitterScale, y: minY + rng.nextSigned() * jitterScale)
            rawEnd = CGPoint(x: maxX + rng.nextSigned() * jitterScale, y: maxY + rng.nextSigned() * jitterScale)
        } else {
            rawStart = CGPoint(x: maxX + rng.nextSigned() * jitterScale, y: minY + rng.nextSigned() * jitterScale)
            rawEnd = CGPoint(x: minX + rng.nextSigned() * jitterScale, y: maxY + rng.nextSigned() * jitterScale)
        }

        // Gentle organic arc control point
        let mid = CGPoint(x: (rawStart.x + rawEnd.x) * 0.5, y: (rawStart.y + rawEnd.y) * 0.5)
        let dx = rawEnd.x - rawStart.x
        let dy = rawEnd.y - rawStart.y
        let length = max(sqrt(dx * dx + dy * dy), 1.0)
        let perp = CGPoint(x: -dy / length, y: dx / length)

        let bowAmount = (0.04 + 0.08 * irr) * length * rng.nextSigned()
        let control = CGPoint(
            x: mid.x + perp.x * bowAmount,
            y: mid.y + perp.y * bowAmount
        )

        let sampleCount = 24
        var centerPoints: [CGPoint] = []
        centerPoints.reserveCapacity(sampleCount + 1)

        for i in 0...sampleCount {
            let t = CGFloat(i) / CGFloat(sampleCount)
            let basePoint = quadraticBezier(p0: rawStart, p1: control, p2: rawEnd, t: t)

            // Micro-tremor jitter along the stroke, fading at the tips
            let envelope = sin(t * .pi)
            let microJitter = (rng.nextSigned() * strokeWidth * 0.22 * irr) * envelope
            let point = CGPoint(
                x: basePoint.x + perp.x * microJitter,
                y: basePoint.y + perp.y * microJitter
            )
            centerPoints.append(point)
        }

        var leftEdge: [CGPoint] = []
        var rightEdge: [CGPoint] = []
        leftEdge.reserveCapacity(centerPoints.count)
        rightEdge.reserveCapacity(centerPoints.count)

        for i in 0..<centerPoints.count {
            let t = CGFloat(i) / CGFloat(sampleCount)
            let prev = centerPoints[max(i - 1, 0)]
            let next = centerPoints[min(i + 1, centerPoints.count - 1)]
            let tangentX = next.x - prev.x
            let tangentY = next.y - prev.y
            let tangentLen = max(sqrt(tangentX * tangentX + tangentY * tangentY), 0.001)
            let normal = CGPoint(x: -tangentY / tangentLen, y: tangentX / tangentLen)

            // Organic end taper: pen lands, maintains pressure, and lifts off
            let tipTaper = pow(sin(t * .pi), 0.42)
            let pressureJitter = 1.0 + rng.nextSigned() * 0.14 * irr
            let halfWidth = max(0.35, (strokeWidth * 0.5) * (0.28 + 0.72 * tipTaper) * pressureJitter)

            let center = centerPoints[i]
            leftEdge.append(CGPoint(x: center.x + normal.x * halfWidth, y: center.y + normal.y * halfWidth))
            rightEdge.append(CGPoint(x: center.x - normal.x * halfWidth, y: center.y - normal.y * halfWidth))
        }

        var path = Path()
        guard let firstLeft = leftEdge.first else { return path }
        path.move(to: firstLeft)
        for point in leftEdge.dropFirst() {
            path.addLine(to: point)
        }
        for point in rightEdge.reversed() {
            path.addLine(to: point)
        }
        path.closeSubpath()
        return path
    }

    private static func quadraticBezier(p0: CGPoint, p1: CGPoint, p2: CGPoint, t: CGFloat) -> CGPoint {
        let u = 1.0 - t
        let tt = t * t
        let uu = u * u
        return CGPoint(
            x: uu * p0.x + 2.0 * u * t * p1.x + tt * p2.x,
            y: uu * p0.y + 2.0 * u * t * p1.y + tt * p2.y
        )
    }
}

// MARK: - Deterministic PRNG & Hex Color Helper

private struct SeededGenerator {
    private var state: UInt64

    init(seed: UInt64) {
        self.state = seed == 0 ? 0x9E3779B97F4A7C15 : seed
    }

    mutating func nextUInt64() -> UInt64 {
        state &+= 0x9E3779B97F4A7C15
        var z = state
        z = (z ^ (z >> 30)) &* 0xBF58476D1CE4E5B9
        z = (z ^ (z >> 27)) &* 0x94D049BB133111EB
        return z ^ (z >> 31)
    }

    /// Returns a deterministic value in `[-1.0, 1.0]`.
    mutating func nextSigned() -> CGFloat {
        let normalized = Double(nextUInt64() >> 11) / Double(1 << 53)
        return CGFloat(normalized * 2.0 - 1.0)
    }
}

public extension Color {
    /// Initializes a SwiftUI `Color` from a 6-digit (`#RRGGBB`) or 8-digit (`#RRGGBBAA`) hex string.
    init(mirageHex hex: String) {
        let cleaned = hex
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: "#", with: "")

        var value: UInt64 = 0
        guard Scanner(string: cleaned).scanHexInt64(&value) else {
            self.init(red: 0.1, green: 0.086, blue: 0.082)
            return
        }

        switch cleaned.count {
        case 6:
            let r = Double((value >> 16) & 0xFF) / 255.0
            let g = Double((value >> 8) & 0xFF) / 255.0
            let b = Double(value & 0xFF) / 255.0
            self.init(red: r, green: g, blue: b)
        case 8:
            let r = Double((value >> 24) & 0xFF) / 255.0
            let g = Double((value >> 16) & 0xFF) / 255.0
            let b = Double((value >> 8) & 0xFF) / 255.0
            let a = Double(value & 0xFF) / 255.0
            self.init(.sRGB, red: r, green: g, blue: b, opacity: a)
        default:
            self.init(red: 0.1, green: 0.086, blue: 0.082)
        }
    }
}
