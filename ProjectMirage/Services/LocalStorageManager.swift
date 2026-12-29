import Foundation
import UIKit

/// Offline JSON and image persistence manager for routine configurations and target photos.
@MainActor
public final class LocalStorageManager: ObservableObject {
    @Published public var routineConfiguration: RoutineConfiguration

    private let directoryURL: URL
    private let configFileName = "routine_config.json"
    private let imageFileName = "target_photo.jpg"

    private var configURL: URL {
        directoryURL.appendingPathComponent(configFileName)
    }

    private var imageURL: URL {
        directoryURL.appendingPathComponent(imageFileName)
    }

    public init(directory: URL? = nil) {
        let baseDir = directory ?? FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        self.directoryURL = baseDir
        self.routineConfiguration = .default
        self.routineConfiguration = loadConfiguration()
    }

    /// Persists the routine configuration offline as formatted JSON.
    public func saveConfiguration(_ config: RoutineConfiguration) {
        routineConfiguration = config
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        do {
            try FileManager.default.createDirectory(at: directoryURL, withIntermediateDirectories: true)
            let data = try encoder.encode(config)
            try data.write(to: configURL, options: [.atomic])
        } catch {
            // Silently ignore disk write errors in non-critical persistence path
        }
    }

    /// Loads the persisted routine configuration, or returns `.default` if unavailable.
    public func loadConfiguration() -> RoutineConfiguration {
        guard let data = try? Data(contentsOf: configURL),
              let decoded = try? JSONDecoder().decode(RoutineConfiguration.self, from: data) else {
            return .default
        }
        return decoded
    }

    /// Persists the active target photograph offline at high quality.
    public func saveTargetImage(_ image: UIImage?) {
        guard let image else {
            try? FileManager.default.removeItem(at: imageURL)
            return
        }
        guard let data = image.jpegData(compressionQuality: 0.95) else { return }
        do {
            try FileManager.default.createDirectory(at: directoryURL, withIntermediateDirectories: true)
            try data.write(to: imageURL, options: [.atomic])
        } catch {
            // Silently ignore disk write errors
        }
    }

    /// Loads the persisted target photograph if one exists.
    public func loadTargetImage() -> UIImage? {
        guard let data = try? Data(contentsOf: imageURL) else { return nil }
        return UIImage(data: data)
    }

    /// Resets configuration to defaults and removes persisted files.
    public func resetToDefaults() {
        routineConfiguration = .default
        try? FileManager.default.removeItem(at: configURL)
        try? FileManager.default.removeItem(at: imageURL)
    }
}
