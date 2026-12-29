import PhotosUI
import SwiftUI
import UIKit

/// Manages PhotosUI photo library imports while preserving original resolution and aspect ratio.
@MainActor
public final class PhotoManager: ObservableObject {
    @Published public private(set) var selectedImage: UIImage?
    @Published public private(set) var isLoading: Bool = false
    @Published public private(set) var errorMessage: String?

    public init() {}

    /// Loads the full-resolution image data from a `PhotosPickerItem`.
    public func loadImage(from item: PhotosPickerItem?) async {
        guard let item else { return }
        isLoading = true
        errorMessage = nil

        do {
            if let data = try await item.loadTransferable(type: Data.self),
               let image = UIImage(data: data) {
                selectedImage = image
            } else {
                errorMessage = "Unable to decode the selected photograph."
            }
        } catch {
            errorMessage = "Photo import failed: \(error.localizedDescription)"
        }

        isLoading = false
    }

    /// Sets the active image directly (e.g., from CameraManager or LocalStorageManager).
    public func setImage(_ image: UIImage?) {
        selectedImage = image
        errorMessage = nil
    }

    /// Clears the currently selected image.
    public func clearImage() {
        selectedImage = nil
        errorMessage = nil
    }
}
