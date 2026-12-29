import SwiftUI

/// Top-level navigation container cleanly separating Performance Mode,
/// Configuration Mode, and the Effects Library.
struct RootView: View {
    @EnvironmentObject private var cameraManager: CameraManager
    @EnvironmentObject private var photoManager: PhotoManager
    @EnvironmentObject private var storageManager: LocalStorageManager

    @StateObject private var animationEngine = AnimationEngine()
    @State private var activeMode: AppMode = .configure
    @State private var didRestorePersistedImage = false

    private enum AppMode: String, CaseIterable, Identifiable {
        case performance = "Perform"
        case configure = "Configure"
        case effects = "Effects"

        var id: String { rawValue }

        var systemImage: String {
            switch self {
            case .performance: return "sparkles"
            case .configure: return "slider.horizontal.3"
            case .effects: return "square.stack.3d.up"
            }
        }
    }

    var body: some View {
        ZStack(alignment: .bottom) {
            Group {
                switch activeMode {
                case .performance:
                    PerformanceModeView(
                        engine: animationEngine,
                        onExitPerformanceMode: {
                            activeMode = .configure
                        }
                    )
                case .configure:
                    ConfigurationModeView()
                case .effects:
                    EffectsLibraryView()
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .padding(.bottom, activeMode == .performance ? 0 : 64)

            if activeMode != .performance {
                bottomNavigationBar
            }
        }
        .background(MirageTheme.backgroundPrimary.ignoresSafeArea())
        .onAppear {
            restoreStateIfNeeded()
        }
        .onChange(of: storageManager.routineConfiguration.xMark) { _, newXMark in
            animationEngine.updateConfiguration(newXMark)
        }
    }

    private var bottomNavigationBar: some View {
        HStack(spacing: 0) {
            ForEach(AppMode.allCases) { mode in
                let isSelected = activeMode == mode
                Button {
                    if mode == .performance {
                        animationEngine.updateConfiguration(storageManager.routineConfiguration.xMark)
                    }
                    activeMode = mode
                } label: {
                    VStack(spacing: 4) {
                        Image(systemName: mode.systemImage)
                            .font(.system(size: 17, weight: isSelected ? .semibold : .regular))
                        Text(mode.rawValue)
                            .font(MirageFont.monoSmall)
                    }
                    .foregroundStyle(isSelected ? MirageTheme.metallicChampagne : MirageTheme.textSecondary)
                    .frame(maxWidth: .infinity)
                    .frame(height: 56)
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, 8)
        .padding(.bottom, 4)
        .background(
            MirageTheme.surfacePrimary
                .overlay(alignment: .top) {
                    Rectangle()
                        .fill(MirageTheme.borderSubtle)
                        .frame(height: 1)
                }
                .ignoresSafeArea(edges: .bottom)
        )
    }

    private func restoreStateIfNeeded() {
        guard !didRestorePersistedImage else { return }
        didRestorePersistedImage = true
        animationEngine.updateConfiguration(storageManager.routineConfiguration.xMark)

        if photoManager.selectedImage == nil && cameraManager.capturedImage == nil {
            if let saved = storageManager.loadTargetImage() {
                photoManager.setImage(saved)
            }
        }
    }
}
