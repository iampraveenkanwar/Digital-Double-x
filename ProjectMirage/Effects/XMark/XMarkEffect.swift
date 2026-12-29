import SwiftUI

/// Modular X-Mark illusion conforming to `MagicEffectProtocol`.
/// Integrates `XMarkVectorRenderer`, `CoordinateMath`, and `AnimationEngine`
/// with cinematic scale-down + opacity-fade vanishing.
public struct XMarkEffect: MagicEffectProtocol {
    public static let descriptor = EffectDescriptor(
        id: "com.projectmirage.effect.xmark",
        name: "X-Mark",
        subtitle: "Hand-drawn ink mark that travels across the palm and vanishes",
        category: .mark,
        systemImage: "xmark",
        isAvailable: true,
        version: "1.0.0"
    )

    public var configuration: XMarkConfiguration
    public let engine: AnimationEngine

    public init(
        configuration: XMarkConfiguration = .default,
        engine: AnimationEngine? = nil
    ) {
        let safeConfig = configuration.clamped()
        self.configuration = safeConfig
        self.engine = engine ?? AnimationEngine(configuration: safeConfig)
    }

    @MainActor
    public func makeOverlayView(context: MagicEffectContext) -> AnyView {
        AnyView(
            XMarkOverlayView(
                configuration: configuration,
                engine: engine,
                context: context
            )
        )
    }
}

/// Live SwiftUI overlay view observing `AnimationEngine` state inside `MagicEffectContext`.
public struct XMarkOverlayView: View {
    public let configuration: XMarkConfiguration
    @ObservedObject public var engine: AnimationEngine
    public let context: MagicEffectContext

    public init(
        configuration: XMarkConfiguration,
        engine: AnimationEngine,
        context: MagicEffectContext
    ) {
        self.configuration = configuration
        self.engine = engine
        self.context = context
    }

    public var body: some View {
        let pointSize = CoordinateMath.markPointSize(
            normalizedFraction: configuration.markSize,
            imageSize: context.imageSize,
            viewSize: context.canvasSize,
            contentMode: context.contentMode
        )
        let position = CoordinateMath.viewPoint(
            from: engine.currentNormalizedPosition,
            context: context
        )
        let vanishSoftness: CGFloat = engine.stage == .vanishing
            ? CGFloat(max(0.0, 1.0 - engine.currentScale)) * 2.2
            : 0.0

        ZStack {
            if engine.currentOpacity > 0.001 && pointSize > 0 {
                XMarkVectorRenderer(
                    size: pointSize,
                    strokeWidth: configuration.strokeWidth,
                    opacity: engine.currentOpacity,
                    colorHex: configuration.colorHex,
                    irregularity: configuration.irregularity,
                    seed: configuration.seed,
                    blendIntensity: configuration.blendIntensity,
                    rotationDegrees: configuration.rotationDegrees
                )
                .scaleEffect(engine.currentScale)
                .blur(radius: vanishSoftness)
                .position(position)
            }
        }
        .frame(width: context.canvasSize.width, height: context.canvasSize.height)
        .allowsHitTesting(false)
    }
}
