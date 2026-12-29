import SwiftUI

/// Renders a type-erased `AnyMagicEffect` within a `MagicEffectContext`.
public struct OverlayRenderer: View {
    public let effect: AnyMagicEffect
    public let context: MagicEffectContext

    public init(effect: AnyMagicEffect, context: MagicEffectContext) {
        self.effect = effect
        self.context = context
    }

    public var body: some View {
        effect.makeOverlayView(context: context)
            .allowsHitTesting(false)
    }
}
