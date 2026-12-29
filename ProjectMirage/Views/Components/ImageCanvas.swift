import SwiftUI
import UIKit

/// Displays a target photograph while preserving its original aspect ratio and resolution,
/// and provides exact geometry context + normalized tap mapping to overlaid effects.
public struct ImageCanvas<Overlay: View>: View {
    public let image: UIImage
    public let contentMode: CanvasContentMode
    public let onTapNormalized: ((CGPoint) -> Void)?
    @ViewBuilder public let overlay: (MagicEffectContext) -> Overlay

    public init(
        image: UIImage,
        contentMode: CanvasContentMode = .fit,
        onTapNormalized: ((CGPoint) -> Void)? = nil,
        @ViewBuilder overlay: @escaping (MagicEffectContext) -> Overlay
    ) {
        self.image = image
        self.contentMode = contentMode
        self.onTapNormalized = onTapNormalized
        self.overlay = overlay
    }

    public var body: some View {
        GeometryReader { geometry in
            let canvasSize = geometry.size
            let imageSize = image.size
            let context = MagicEffectContext(
                imageSize: imageSize,
                canvasSize: canvasSize,
                contentMode: contentMode
            )

            ZStack {
                Image(uiImage: image)
                    .resizable()
                    .aspectRatio(contentMode: contentMode == .fit ? .fit : .fill)
                    .frame(width: canvasSize.width, height: canvasSize.height)
                    .clipped()

                overlay(context)
                    .frame(width: canvasSize.width, height: canvasSize.height)
            }
            .contentShape(Rectangle())
            .onTapGesture { location in
                guard let onTapNormalized else { return }
                let normalized = Self.normalizedPoint(
                    from: location,
                    imageSize: imageSize,
                    canvasSize: canvasSize,
                    contentMode: contentMode
                )
                onTapNormalized(normalized)
            }
        }
    }

    /// Maps a tap location in canvas coordinates to clamped normalized image coordinates (0...1).
    public static func normalizedPoint(
        from viewPoint: CGPoint,
        imageSize: CGSize,
        canvasSize: CGSize,
        contentMode: CanvasContentMode
    ) -> CGPoint {
        let rect = renderedImageRect(
            imageSize: imageSize,
            canvasSize: canvasSize,
            contentMode: contentMode
        )
        guard rect.width > 0, rect.height > 0 else {
            return CGPoint(x: 0.5, y: 0.5)
        }
        let nx = (viewPoint.x - rect.minX) / rect.width
        let ny = (viewPoint.y - rect.minY) / rect.height
        return CGPoint(
            x: min(max(nx, 0.0), 1.0),
            y: min(max(ny, 0.0), 1.0)
        )
    }

    /// Computes the rendered image rectangle inside `canvasSize` for the given `contentMode`.
    public static func renderedImageRect(
        imageSize: CGSize,
        canvasSize: CGSize,
        contentMode: CanvasContentMode
    ) -> CGRect {
        guard imageSize.width > 0, imageSize.height > 0,
              canvasSize.width > 0, canvasSize.height > 0 else {
            return .zero
        }
        let widthRatio = canvasSize.width / imageSize.width
        let heightRatio = canvasSize.height / imageSize.height
        let scale = (contentMode == .fit) ? min(widthRatio, heightRatio) : max(widthRatio, heightRatio)

        let width = imageSize.width * scale
        let height = imageSize.height * scale
        let originX = (canvasSize.width - width) * 0.5
        let originY = (canvasSize.height - height) * 0.5
        return CGRect(x: originX, y: originY, width: width, height: height)
    }
}
