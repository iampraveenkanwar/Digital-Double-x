import PhotosUI
import SwiftUI

/// Pre-show setup view for capturing/importing the palm photograph,
/// tuning the X-Mark appearance, and configuring routine timing & stealth triggers.
struct ConfigurationModeView: View {
    @EnvironmentObject private var cameraManager: CameraManager
    @EnvironmentObject private var photoManager: PhotoManager
    @EnvironmentObject private var storageManager: LocalStorageManager

    @State private var selectedPickerItem: PhotosPickerItem?
    @State private var showCameraSheet = false
    @State private var tapTargetMode: TapTargetMode = .origin
    @State private var showResetAlert = false

    private enum TapTargetMode: String, CaseIterable, Identifiable {
        case origin = "Origin"
        case destination = "Add Waypoint"

        var id: String { rawValue }
    }

    private let inkPresets: [(name: String, hex: String)] = [
        ("Ink Black", "#1A1615"),
        ("Charcoal", "#2A2827"),
        ("Sepia Ink", "#3B2B23"),
        ("Crimson", "#6D1F1F"),
        ("Deep Navy", "#1B2638")
    ]

    private var activeImage: UIImage? {
        photoManager.selectedImage ?? cameraManager.capturedImage
    }

    private var configBinding: Binding<RoutineConfiguration> {
        Binding(
            get: { storageManager.routineConfiguration },
            set: { storageManager.saveConfiguration($0) }
        )
    }

    private var xMarkBinding: Binding<XMarkConfiguration> {
        Binding(
            get: { storageManager.routineConfiguration.xMark },
            set: { newValue in
                var updated = storageManager.routineConfiguration
                updated.xMark = newValue.clamped()
                storageManager.saveConfiguration(updated)
            }
        )
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: MirageTheme.sectionSpacing) {
                    photoSection
                    if activeImage != nil {
                        waypointPlacementSection
                    }
                    appearanceSection
                    timingSection
                    performanceSettingsSection
                    resetSection
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 20)
            }
            .background(MirageTheme.backgroundPrimary.ignoresSafeArea())
            .navigationTitle("Configure")
            .navigationBarTitleDisplayMode(.inline)
            .toolbarColorScheme(.dark, for: .navigationBar)
            .onChange(of: selectedPickerItem) { _, newItem in
                guard let newItem else { return }
                Task {
                    await photoManager.loadImage(from: newItem)
                    if let loaded = photoManager.selectedImage {
                        cameraManager.setCapturedImage(nil)
                        storageManager.saveTargetImage(loaded)
                    }
                }
            }
            .onChange(of: cameraManager.capturedImage) { _, newImage in
                guard let newImage else { return }
                photoManager.setImage(newImage)
                storageManager.saveTargetImage(newImage)
            }
            .sheet(isPresented: $showCameraSheet) {
                CameraCaptureSheet(cameraManager: cameraManager)
            }
            .alert("Reset Routine Configuration?", isPresented: $showResetAlert) {
                Button("Cancel", role: .cancel) {}
                Button("Reset", role: .destructive) {
                    storageManager.resetToDefaults()
                    photoManager.clearImage()
                    cameraManager.setCapturedImage(nil)
                }
            } message: {
                Text("This restores default X-Mark parameters, timing, and clears the saved target photograph.")
            }
        }
    }

    // MARK: - Photo Capture & Import

    private var photoSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            MirageSectionHeader(
                title: "Target Photograph",
                trailing: activeImage != nil ? "Ready" : "No Image"
            )

            VStack(spacing: 12) {
                if let image = activeImage {
                    ImageCanvas(
                        image: image,
                        contentMode: storageManager.routineConfiguration.aspectMode,
                        onTapNormalized: handleCanvasTap
                    ) { context in
                        waypointPreviewOverlay(context: context)
                    }
                    .frame(height: 280)
                    .background(Color.black)
                    .clipShape(RoundedRectangle(cornerRadius: MirageTheme.cornerRadiusSmall, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: MirageTheme.cornerRadiusSmall, style: .continuous)
                            .strokeBorder(MirageTheme.borderSubtle, lineWidth: 1)
                    )
                } else {
                    VStack(spacing: 10) {
                        Image(systemName: "hand.raised")
                            .font(.system(size: 30, weight: .light))
                            .foregroundStyle(MirageTheme.textMuted)
                        Text("Capture or import a spectator's palm photograph.")
                            .font(MirageFont.caption)
                            .foregroundStyle(MirageTheme.textSecondary)
                            .multilineTextAlignment(.center)
                    }
                    .frame(maxWidth: .infinity)
                    .frame(height: 180)
                    .background(MirageTheme.surfaceSecondary)
                    .clipShape(RoundedRectangle(cornerRadius: MirageTheme.cornerRadiusSmall, style: .continuous))
                }

                HStack(spacing: 10) {
                    Button {
                        showCameraSheet = true
                    } label: {
                        Label(activeImage == nil ? "Camera" : "Retake", systemImage: "camera")
                    }
                    .buttonStyle(MirageSecondaryButtonStyle(isHighlighted: activeImage == nil))

                    PhotosPicker(selection: $selectedPickerItem, matching: .images) {
                        Label("Library", systemImage: "photo.on.rectangle")
                            .font(MirageFont.subheadline)
                            .foregroundStyle(MirageTheme.textPrimary)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 11)
                            .padding(.horizontal, 14)
                            .background(MirageTheme.surfaceSecondary)
                            .clipShape(RoundedRectangle(cornerRadius: MirageTheme.cornerRadiusSmall, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: MirageTheme.cornerRadiusSmall, style: .continuous)
                                    .strokeBorder(MirageTheme.borderSubtle, lineWidth: 1)
                            )
                    }

                    if activeImage != nil {
                        Button {
                            photoManager.clearImage()
                            cameraManager.setCapturedImage(nil)
                            storageManager.saveTargetImage(nil)
                        } label: {
                            Image(systemName: "trash")
                                .font(.system(size: 14, weight: .medium))
                                .foregroundStyle(MirageTheme.danger)
                                .padding(.vertical, 11)
                                .padding(.horizontal, 14)
                                .background(MirageTheme.surfaceSecondary)
                                .clipShape(RoundedRectangle(cornerRadius: MirageTheme.cornerRadiusSmall, style: .continuous))
                        }
                    }
                }

                if let error = cameraManager.errorMessage ?? photoManager.errorMessage {
                    Text(error)
                        .font(MirageFont.caption)
                        .foregroundStyle(MirageTheme.danger)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            .mirageCard()
        }
    }

    // MARK: - Waypoint Placement

    private var waypointPlacementSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            MirageSectionHeader(
                title: "Tap Placement",
                trailing: "\(storageManager.routineConfiguration.xMark.destinationPositions.count) Waypoints"
            )

            VStack(spacing: 12) {
                Picker("Tap Mode", selection: $tapTargetMode) {
                    ForEach(TapTargetMode.allCases) { mode in
                        Text(mode.rawValue).tag(mode)
                    }
                }
                .pickerStyle(.segmented)

                HStack {
                    Text("Origin: (\(formatted(xMarkBinding.wrappedValue.initialPosition.x)), \(formatted(xMarkBinding.wrappedValue.initialPosition.y)))")
                        .font(MirageFont.monoSmall)
                        .foregroundStyle(MirageTheme.textSecondary)
                    Spacer()
                    if !xMarkBinding.wrappedValue.destinationPositions.isEmpty {
                        Button("Clear Waypoints") {
                            var updated = xMarkBinding.wrappedValue
                            updated.destinationPositions = []
                            xMarkBinding.wrappedValue = updated
                        }
                        .font(MirageFont.monoSmall)
                        .foregroundStyle(MirageTheme.danger)
                    }
                }
            }
            .mirageCard()
        }
    }

    private func handleCanvasTap(_ normalized: CGPoint) {
        var updated = xMarkBinding.wrappedValue
        switch tapTargetMode {
        case .origin:
            updated.initialPosition = normalized
        case .destination:
            updated.destinationPositions.append(normalized)
        }
        xMarkBinding.wrappedValue = updated
    }

    @ViewBuilder
    private func waypointPreviewOverlay(context: MagicEffectContext) -> some View {
        let rect = ImageCanvas<EmptyView>.renderedImageRect(
            imageSize: context.imageSize,
            canvasSize: context.canvasSize,
            contentMode: context.contentMode
        )
        let origin = CGPoint(
            x: rect.minX + xMarkBinding.wrappedValue.initialPosition.x * rect.width,
            y: rect.minY + xMarkBinding.wrappedValue.initialPosition.y * rect.height
        )

        ZStack {
            // Path line
            if !xMarkBinding.wrappedValue.destinationPositions.isEmpty {
                Path { path in
                    path.move(to: origin)
                    for dest in xMarkBinding.wrappedValue.destinationPositions {
                        path.addLine(to: CGPoint(
                            x: rect.minX + dest.x * rect.width,
                            y: rect.minY + dest.y * rect.height
                        ))
                    }
                }
                .stroke(
                    MirageTheme.metallicChampagne.opacity(0.6),
                    style: StrokeStyle(lineWidth: 1.5, dash: [4, 4])
                )
            }

            // Origin marker
            Circle()
                .strokeBorder(MirageTheme.metallicChampagne, lineWidth: 2)
                .background(Circle().fill(MirageTheme.backgroundPrimary.opacity(0.7)))
                .frame(width: 16, height: 16)
                .position(origin)

            // Destination markers
            ForEach(Array(xMarkBinding.wrappedValue.destinationPositions.enumerated()), id: \.offset) { index, dest in
                let pt = CGPoint(
                    x: rect.minX + dest.x * rect.width,
                    y: rect.minY + dest.y * rect.height
                )
                ZStack {
                    Circle()
                        .fill(MirageTheme.metallicSilver)
                        .frame(width: 16, height: 16)
                    Text("\(index + 1)")
                        .font(.system(size: 9, weight: .bold, design: .monospaced))
                        .foregroundStyle(MirageTheme.backgroundPrimary)
                }
                .position(pt)
            }
        }
        .allowsHitTesting(false)
    }

    // MARK: - Appearance Tuning

    private var appearanceSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            MirageSectionHeader(title: "X-Mark Appearance")

            VStack(spacing: 14) {
                sliderRow(
                    label: "Thickness",
                    value: xMarkBinding.strokeWidth,
                    range: 1.0...16.0,
                    format: "%.1f pt"
                )
                sliderRow(
                    label: "Size",
                    value: xMarkBinding.markSize,
                    range: 0.03...0.25,
                    format: "%.2f"
                )
                sliderRow(
                    label: "Opacity",
                    value: xMarkBinding.opacity,
                    range: 0.1...1.0,
                    format: "%.0f%%",
                    multiplier: 100
                )
                sliderRow(
                    label: "Irregularity",
                    value: xMarkBinding.irregularity,
                    range: 0.0...1.0,
                    format: "%.0f%%",
                    multiplier: 100
                )
                sliderRow(
                    label: "Skin Blend",
                    value: xMarkBinding.blendIntensity,
                    range: 0.0...1.0,
                    format: "%.0f%%",
                    multiplier: 100
                )
                sliderRow(
                    label: "Rotation",
                    value: xMarkBinding.rotationDegrees,
                    range: -45.0...45.0,
                    format: "%.0f°"
                )

                Divider().overlay(MirageTheme.borderSubtle)

                VStack(alignment: .leading, spacing: 8) {
                    Text("Ink Tone")
                        .font(MirageFont.caption)
                        .foregroundStyle(MirageTheme.textSecondary)

                    HStack(spacing: 10) {
                        ForEach(inkPresets, id: \.hex) { preset in
                            let isSelected = xMarkBinding.wrappedValue.colorHex.caseInsensitiveCompare(preset.hex) == .orderedSame
                            Button {
                                var updated = xMarkBinding.wrappedValue
                                updated.colorHex = preset.hex
                                xMarkBinding.wrappedValue = updated
                            } label: {
                                Circle()
                                    .fill(Color(hexString: preset.hex))
                                    .frame(width: 28, height: 28)
                                    .overlay(
                                        Circle()
                                            .strokeBorder(
                                                isSelected ? MirageTheme.metallicChampagne : MirageTheme.borderStrong,
                                                lineWidth: isSelected ? 2.5 : 1
                                            )
                                    )
                            }
                            .accessibilityLabel(preset.name)
                        }
                        Spacer()
                        Text(xMarkBinding.wrappedValue.colorHex)
                            .font(MirageFont.monoSmall)
                            .foregroundStyle(MirageTheme.textMuted)
                    }
                }
            }
            .mirageCard()
        }
    }

    // MARK: - Routine Timing

    private var timingSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            MirageSectionHeader(title: "Routine Timing")

            VStack(spacing: 14) {
                sliderRow(
                    label: "Appear Duration",
                    value: xMarkBinding.appearDuration,
                    range: 0.1...2.0,
                    format: "%.2fs"
                )
                sliderRow(
                    label: "Move Delay",
                    value: xMarkBinding.moveDelay,
                    range: 0.0...3.0,
                    format: "%.2fs"
                )
                sliderRow(
                    label: "Move Duration",
                    value: xMarkBinding.moveDuration,
                    range: 0.2...4.0,
                    format: "%.2fs"
                )
                sliderRow(
                    label: "Vanish Duration",
                    value: xMarkBinding.vanishDuration,
                    range: 0.1...2.0,
                    format: "%.2fs"
                )
            }
            .mirageCard()
        }
    }

    // MARK: - Performance Trigger & Display

    private var performanceSettingsSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            MirageSectionHeader(title: "Performance Stealth")

            VStack(spacing: 14) {
                HStack {
                    Text("Reveal Gesture")
                        .font(MirageFont.body)
                        .foregroundStyle(MirageTheme.textPrimary)
                    Spacer()
                    Picker("Reveal Gesture", selection: configBinding.performanceGesture) {
                        ForEach(PerformanceGestureType.allCases, id: \.self) { gesture in
                            Text(gesture.displayName).tag(gesture)
                        }
                    }
                    .tint(MirageTheme.metallicChampagne)
                }

                if storageManager.routineConfiguration.performanceGesture == .cornerLongPress {
                    sliderRow(
                        label: "Hold Duration",
                        value: configBinding.longPressDuration,
                        range: 0.4...2.0,
                        format: "%.1fs"
                    )
                }

                Divider().overlay(MirageTheme.borderSubtle)

                HStack {
                    Text("Photo Aspect")
                        .font(MirageFont.body)
                        .foregroundStyle(MirageTheme.textPrimary)
                    Spacer()
                    Picker("Photo Aspect", selection: configBinding.aspectMode) {
                        Text("Fit").tag(CanvasContentMode.fit)
                        Text("Fill").tag(CanvasContentMode.fill)
                    }
                    .pickerStyle(.segmented)
                    .frame(width: 140)
                }
            }
            .mirageCard()
        }
    }

    // MARK: - Reset

    private var resetSection: some View {
        Button {
            showResetAlert = true
        } label: {
            Text("Reset Configuration & Photo")
        }
        .buttonStyle(MiragePrimaryButtonStyle(isDestructive: true))
    }

    // MARK: - Helpers

    private func sliderRow(
        label: String,
        value: Binding<Double>,
        range: ClosedRange<Double>,
        format: String,
        multiplier: Double = 1.0
    ) -> some View {
        VStack(spacing: 6) {
            HStack {
                Text(label)
                    .font(MirageFont.caption)
                    .foregroundStyle(MirageTheme.textSecondary)
                Spacer()
                Text(String(format: format, value.wrappedValue * multiplier))
                    .font(MirageFont.mono)
                    .foregroundStyle(MirageTheme.textPrimary)
            }
            Slider(value: value, in: range)
                .tint(MirageTheme.metallicChampagne)
        }
    }

    private func formatted(_ value: Double) -> String {
        String(format: "%.2f", value)
    }
}

// MARK: - Camera Capture Sheet

private struct CameraCaptureSheet: View {
    @ObservedObject var cameraManager: CameraManager
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ZStack {
            MirageTheme.backgroundPrimary.ignoresSafeArea()

            CameraPreviewView(session: cameraManager.session)
                .ignoresSafeArea()

            VStack {
                HStack {
                    Button {
                        cameraManager.stopSession()
                        dismiss()
                    } label: {
                        Image(systemName: "xmark")
                            .font(.system(size: 16, weight: .semibold))
                            .foregroundStyle(MirageTheme.textPrimary)
                            .padding(12)
                            .background(Color.black.opacity(0.6))
                            .clipShape(Circle())
                    }

                    Spacer()

                    Button {
                        cameraManager.switchCamera()
                    } label: {
                        Image(systemName: "arrow.triangle.2.circlepath.camera")
                            .font(.system(size: 16, weight: .semibold))
                            .foregroundStyle(MirageTheme.textPrimary)
                            .padding(12)
                            .background(Color.black.opacity(0.6))
                            .clipShape(Circle())
                    }
                }
                .padding(.horizontal, 20)
                .padding(.top, 16)

                Spacer()

                if let error = cameraManager.errorMessage {
                    Text(error)
                        .font(MirageFont.caption)
                        .foregroundStyle(MirageTheme.textPrimary)
                        .padding(10)
                        .background(Color.black.opacity(0.75))
                        .clipShape(RoundedRectangle(cornerRadius: 8))
                        .padding(.horizontal, 20)
                }

                Button {
                    cameraManager.capturePhoto()
                } label: {
                    ZStack {
                        Circle()
                            .strokeBorder(MirageTheme.metallicSilver, lineWidth: 3)
                            .frame(width: 72, height: 72)
                        Circle()
                            .fill(MirageTheme.textPrimary)
                            .frame(width: 58, height: 58)
                    }
                }
                .disabled(cameraManager.isCapturing)
                .padding(.bottom, 32)
            }
        }
        .onAppear {
            cameraManager.checkPermissionsAndStart()
        }
        .onDisappear {
            cameraManager.stopSession()
        }
        .onChange(of: cameraManager.capturedImage) { _, newImage in
            if newImage != nil {
                dismiss()
            }
        }
    }
}

private extension Color {
    init(hexString: String) {
        let stripped = hexString.trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: "#", with: "")
        var value: UInt64 = 0x1A1615
        Scanner(string: stripped).scanHexInt64(&value)
        self.init(hex: UInt32(value & 0xFFFFFF))
    }
}
