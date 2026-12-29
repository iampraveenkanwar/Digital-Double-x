import Foundation
import SwiftUI

/// High-level category for modular magic effects in ProjectMirage.
public enum EffectCategory: String, Codable, CaseIterable, Identifiable, Hashable, Sendable {
    case mark
    case prediction
    case vanish
    case transformation
    case custom

    public var id: String { rawValue }

    public var displayName: String {
        switch self {
        case .mark: return "Mark & Ink"
        case .prediction: return "Prediction"
        case .vanish: return "Vanish"
        case .transformation: return "Transformation"
        case .custom: return "Custom"
        }
    }
}

/// Static metadata describing a registered magic effect.
public struct EffectDescriptor: Identifiable, Codable, Equatable, Hashable, Sendable {
    public let id: String
    public let name: String
    public let subtitle: String
    public let category: EffectCategory
    public let systemImage: String
    public let isAvailable: Bool
    public let version: String

    public init(
        id: String,
        name: String,
        subtitle: String,
        category: EffectCategory,
        systemImage: String,
        isAvailable: Bool = true,
        version: String = "1.0.0"
    ) {
        self.id = id
        self.name = name
        self.subtitle = subtitle
        self.category = category
        self.systemImage = systemImage
        self.isAvailable = isAvailable
        self.version = version
    }
}

/// Standard triggers that a performer can invoke during a routine.
public enum EffectTriggerAction: Equatable, Hashable, Sendable {
    case appear
    case moveNext
    case moveTo(index: Int)
    case vanish
    case reappear
    case replay
    case reset
}

/// Display scaling mode for the underlying photograph and synchronized overlays.
public enum CanvasContentMode: String, Codable, CaseIterable, Hashable, Sendable {
    case fit
    case fill
}

/// Rendering geometry context supplied to every effect overlay.
public struct MagicEffectContext: Equatable, Sendable {
    public let imageSize: CGSize
    public let canvasSize: CGSize
    public let contentMode: CanvasContentMode

    public init(
        imageSize: CGSize,
        canvasSize: CGSize,
        contentMode: CanvasContentMode = .fit
    ) {
        self.imageSize = imageSize
        self.canvasSize = canvasSize
        self.contentMode = contentMode
    }
}

/// Modular contract for all visual magic effects in ProjectMirage.
/// New effects can conform to this protocol and register with `EffectRegistry`
/// without altering core capture, storage, or canvas infrastructure.
public protocol MagicEffectProtocol: Identifiable {
    associatedtype Configuration: Codable, Equatable, Sendable

    static var descriptor: EffectDescriptor { get }
    var id: String { get }
    var configuration: Configuration { get set }

    @MainActor
    func makeOverlayView(context: MagicEffectContext) -> AnyView
}

public extension MagicEffectProtocol {
    var id: String { Self.descriptor.id }
}

/// Type-erased wrapper allowing heterogeneous effects to be stored and rendered uniformly.
public struct AnyMagicEffect: Identifiable {
    public let descriptor: EffectDescriptor
    public var id: String { descriptor.id }
    private let overlayBuilder: @MainActor (MagicEffectContext) -> AnyView

    public init<E: MagicEffectProtocol>(_ effect: E) {
        self.descriptor = E.descriptor
        self.overlayBuilder = { context in
            effect.makeOverlayView(context: context)
        }
    }

    @MainActor
    public func makeOverlayView(context: MagicEffectContext) -> AnyView {
        overlayBuilder(context)
    }
}
