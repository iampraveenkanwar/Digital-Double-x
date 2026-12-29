import SwiftUI

/// Full-screen spectator-facing Performance Mode.
/// Displays ONLY the target palm photograph and the integrated digital effect.
/// Controls never appear accidentally; they require the configured discreet performer gesture.
struct PerformanceModeView: View {
    @EnvironmentObject private var cameraManager: CameraManager
    @EnvironmentObject private var photoManager: PhotoManager
    @EnvironmentObject private var storageManager: LocalStorageManager

    @ObservedObject var engine: AnimationEngine
    let onExitPerformanceMode: () -> Void

    @State private var showPerformerControls = false

    private var activeImage: UIImage? {
        photoManager.selectedImage ?? cameraManager.capturedImage
    }

    private var config: RoutineConfiguration {
        storageManager.routineConfiguration
    }

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()

            if let image = activeImage {
                ImageCanvas(
                    image: image,
                    contentMode: config.aspectMode
                ) { context in
                    OverlayRenderer(
                        effect: AnyMagicEffect(
                            XMarkEffect(
                                configuration: config.xMark,
                                engine: engine
                            )
                        ),
                        context: context
                    )
                }
                .ignoresSafeArea()
            } else {
                VStack(spacing: 8) {
                    Text("No Target Photograph")
                        .font(MirageFont.headline)
                        .foregroundStyle(MirageTheme.textSecondary)
                    Text(stealthHintText)
                        .font(MirageFont.caption)
                        .foregroundStyle(MirageTheme.textMuted)
                }
                .padding()
            }

            stealthTriggerLayer
        }
        .statusBarHidden(true)
        .onAppear {
            engine.updateConfiguration(config.xMark)
        }
        .sheet(isPresented: $showPerformerControls) {
            PerformerControlsView(
                engine: engine,
                activeImage: activeImage,
                onExitPerformanceMode: onExitPerformanceMode
            )
            .presentationDetents([.medium, .large])
            .presentationDragIndicator(.visible)
        }
    }

    @ViewBuilder
    private var stealthTriggerLayer: some View {
        switch config.performanceGesture {
        case .cornerLongPress:
            VStack {
                Spacer()
                HStack {
                    Spacer()
                    Color.clear
                        .frame(width: 76, height: 76)
                        .contentShape(Rectangle())
                        .onLongPressGesture(minimumDuration: config.longPressDuration) {
                            showPerformerControls = true
                        }
                }
            }
            .ignoresSafeArea()

        case .tripleTap:
            Color.clear
                .contentShape(Rectangle())
                .ignoresSafeArea()
                .onTapGesture(count: 3) {
                    showPerformerControls = true
                }
        }
    }

    private var stealthHintText: String {
        switch config.performanceGesture {
        case .cornerLongPress:
            return "Long-press bottom-right corner to open Performer Controls."
        case .tripleTap:
            return "Triple-tap anywhere to open Performer Controls."
        }
    }
}
