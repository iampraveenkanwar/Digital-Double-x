import SwiftUI

/// Discreet performer control panel revealed only via the configured stealth gesture
/// in Performance Mode. Allows live triggering, position editing, timing tuning,
/// and full routine replay.
struct PerformerControlsView: View {
    @EnvironmentObject private var storageManager: LocalStorageManager
    @ObservedObject var engine: AnimationEngine
    let activeImage: UIImage?
    let onExitPerformanceMode: () -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var placementMode: PlacementMode = .origin

    private enum PlacementMode: String, CaseIterable, Identifiable {
        case origin = "Origin"
        case destination = "Add Destination"

        var id: String { rawValue }
    }

    private var xMarkBinding: Binding<XMarkConfiguration> {
        Binding(
            get: { storageManager.routineConfiguration.xMark },
            set: { newValue in
                let clamped = newValue.clamped()
                var updated = storageManager.routineConfiguration
                updated.xMark = clamped
                storageManager.saveConfiguration(updated)
                engine.updateConfiguration(clamped)
            }
        )
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: MirageTheme.sectionSpacing) {
                    stageStatusCard
                    triggerControlsSection
                    positionEditorSection
                    timingControlsSection
                    exitSection
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 16)
            }
            .background(MirageTheme.backgroundPrimary.ignoresSafeArea())
            .navigationTitle("Performer Controls")
            .navigationBarTitleDisplayMode(.inline)
            .toolbarColorScheme(.dark, for: .navigationBar)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") {
                        dismiss()
                    }
                    .foregroundStyle(MirageTheme.metallicChampagne)
                }
            }
        }
        .preferredColorScheme(.dark)
    }

    // MARK: - Stage Status

    private var stageStatusCard: some View {
        HStack {
            VStack(alignment: .leading, spacing: 4) {
                Text("ROUTINE STATE")
                    .font(MirageFont.monoSmall)
                    .tracking(1.1)
                    .foregroundStyle(MirageTheme.textMuted)
                Text(stageLabel(engine.stage))
                    .font(MirageFont.headline)
                    .foregroundStyle(MirageTheme.metallicChampagne)
            }

            Spacer()

            VStack(alignment: .trailing, spacing: 4) {
                Text("WAYPOINTS")
                    .font(MirageFont.monoSmall)
                    .tracking(1.1)
                    .foregroundStyle(MirageTheme.textMuted)
                Text("\(xMarkBinding.wrappedValue.destinationPositions.count)")
                    .font(MirageFont.mono)
                    .foregroundStyle(MirageTheme.textPrimary)
            }
        }
        .mirageCard()
    }

    // MARK: - Triggers

    private var triggerControlsSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            MirageSectionHeader(title: "Live Triggers")

            VStack(spacing: 10) {
                HStack(spacing: 10) {
                    Button("Appear") {
                        engine.appear()
                    }
                    .buttonStyle(MirageSecondaryButtonStyle(isHighlighted: engine.stage == .hidden || engine.stage == .vanished))

                    Button("Move Next") {
                        engine.moveNext()
                    }
                    .buttonStyle(MirageSecondaryButtonStyle(isHighlighted: engine.stage == .atOrigin))
                }

                HStack(spacing: 10) {
                    Button("Vanish") {
                        engine.vanish()
                    }
                    .buttonStyle(MirageSecondaryButtonStyle())

                    Button("Reappear") {
                        engine.reappear()
                    }
                    .buttonStyle(MirageSecondaryButtonStyle())
                }

                HStack(spacing: 10) {
                    Button("Replay Routine") {
                        engine.replay(autoVanish: true)
                    }
                    .buttonStyle(MiragePrimaryButtonStyle())

                    Button("Reset") {
                        engine.reset()
                    }
                    .buttonStyle(MirageSecondaryButtonStyle())
                }
            }
            .mirageCard()
        }
    }

    // MARK: - Position Editor

    private var positionEditorSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            MirageSectionHeader(
                title: "Mark Positions",
                trailing: "Tap Photo"
            )

            VStack(spacing: 12) {
                Picker("Placement Mode", selection: $placementMode) {
                    ForEach(PlacementMode.allCases) { mode in
                        Text(mode.rawValue).tag(mode)
                    }
                }
                .pickerStyle(.segmented)

                if let image = activeImage {
                    ImageCanvas(
                        image: image,
                        contentMode: storageManager.routineConfiguration.aspectMode,
                        onTapNormalized: handlePositionTap
                    ) { context in
                        positionMarkersOverlay(context: context)
                    }
                    .frame(height: 210)
                    .background(Color.black)
                    .clipShape(RoundedRectangle(cornerRadius: MirageTheme.cornerRadiusSmall, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: MirageTheme.cornerRadiusSmall, style: .continuous)
                            .strokeBorder(MirageTheme.borderSubtle, lineWidth: 1)
                    )
                } else {
                    Text("No target photograph loaded. Exit Performance Mode to capture or import one.")
                        .font(MirageFont.caption)
                        .foregroundStyle(MirageTheme.textSecondary)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }

                HStack {
                    let origin = xMarkBinding.wrappedValue.initialPosition
                    Text(String(format: "Origin: (%.2f, %.2f)", origin.x, origin.y))
                        .font(MirageFont.monoSmall)
                        .foregroundStyle(MirageTheme.textSecondary)
                    Spacer()
                    if !xMarkBinding.wrappedValue.destinationPositions.isEmpty {
                        Button("Clear Destinations") {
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

    private func handlePositionTap(_ normalized: CGPoint) {
        var updated = xMarkBinding.wrappedValue
        switch placementMode {
        case .origin:
            updated.initialPosition = normalized
        case .destination:
            updated.destinationPositions.append(normalized)
        }
        xMarkBinding.wrappedValue = updated
    }

    @ViewBuilder
    private func positionMarkersOverlay(context: MagicEffectContext) -> some View {
        let origin = CoordinateMath.viewPoint(
            from: xMarkBinding.wrappedValue.initialPosition,
            context: context
        )

        ZStack {
            if !xMarkBinding.wrappedValue.destinationPositions.isEmpty {
                Path { path in
                    path.move(to: origin)
                    for dest in xMarkBinding.wrappedValue.destinationPositions {
                        path.addLine(to: CoordinateMath.viewPoint(from: dest, context: context))
                    }
                }
                .stroke(
                    MirageTheme.metallicChampagne.opacity(0.65),
                    style: StrokeStyle(lineWidth: 1.5, dash: [4, 4])
                )
            }

            Circle()
                .strokeBorder(MirageTheme.metallicChampagne, lineWidth: 2)
                .background(Circle().fill(MirageTheme.backgroundPrimary.opacity(0.75)))
                .frame(width: 14, height: 14)
                .position(origin)

            ForEach(Array(xMarkBinding.wrappedValue.destinationPositions.enumerated()), id: \.offset) { index, dest in
                let pt = CoordinateMath.viewPoint(from: dest, context: context)
                ZStack {
                    Circle()
                        .fill(MirageTheme.metallicSilver)
                        .frame(width: 15, height: 15)
                    Text("\(index + 1)")
                        .font(.system(size: 9, weight: .bold, design: .monospaced))
                        .foregroundStyle(MirageTheme.backgroundPrimary)
                }
                .position(pt)
            }
        }
        .allowsHitTesting(false)
    }

    // MARK: - Timing

    private var timingControlsSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            MirageSectionHeader(title: "Timing & Speed")

            VStack(spacing: 12) {
                timingSlider("Appear", value: xMarkBinding.appearDuration, range: 0.1...2.0)
                timingSlider("Move Delay", value: xMarkBinding.moveDelay, range: 0.0...3.0)
                timingSlider("Move Duration", value: xMarkBinding.moveDuration, range: 0.2...4.0)
                timingSlider("Vanish", value: xMarkBinding.vanishDuration, range: 0.1...2.0)
            }
            .mirageCard()
        }
    }

    private func timingSlider(
        _ title: String,
        value: Binding<TimeInterval>,
        range: ClosedRange<TimeInterval>
    ) -> some View {
        VStack(spacing: 4) {
            HStack {
                Text(title)
                    .font(MirageFont.caption)
                    .foregroundStyle(MirageTheme.textSecondary)
                Spacer()
                Text(String(format: "%.2fs", value.wrappedValue))
                    .font(MirageFont.mono)
                    .foregroundStyle(MirageTheme.textPrimary)
            }
            Slider(value: value, in: range)
                .tint(MirageTheme.metallicChampagne)
        }
    }

    // MARK: - Exit

    private var exitSection: some View {
        Button {
            dismiss()
            onExitPerformanceMode()
        } label: {
            Text("Exit Performance Mode")
        }
        .buttonStyle(MiragePrimaryButtonStyle(isDestructive: true))
    }

    private func stageLabel(_ stage: AnimationStage) -> String {
        switch stage {
        case .hidden: return "Hidden"
        case .appearing: return "Appearing"
        case .atOrigin: return "At Origin"
        case .moving(let index): return "Moving (Waypoint \(index + 1))"
        case .atDestination: return "At Destination"
        case .vanishing: return "Vanishing"
        case .vanished: return "Vanished"
        }
    }
}
