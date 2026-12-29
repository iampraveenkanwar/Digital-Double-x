import SwiftUI

@main
struct ProjectMirageApp: App {
    @StateObject private var cameraManager = CameraManager()
    @StateObject private var photoManager = PhotoManager()
    @StateObject private var storageManager = LocalStorageManager()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(cameraManager)
                .environmentObject(photoManager)
                .environmentObject(storageManager)
                .preferredColorScheme(.dark)
        }
    }
}
