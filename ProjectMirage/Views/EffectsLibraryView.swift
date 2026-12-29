import SwiftUI

/// Clean, extensible catalog of modular magic effects conforming to `MagicEffectProtocol`.
struct EffectsLibraryView: View {
    @EnvironmentObject private var storageManager: LocalStorageManager

    private let catalog: [EffectDescriptor] = [
        EffectDescriptor(
            id: "com.projectmirage.effect.xmark",
            name: "X-Mark",
            subtitle: "Organic hand-drawn ink mark that appears, travels across skin, and vanishes cinematically.",
            category: .mark,
            systemImage: "xmark",
            isAvailable: true,
            version: "1.0.0"
        ),
        EffectDescriptor(
            id: "com.projectmirage.effect.prediction",
            name: "Card Revelation",
            subtitle: "Subtle playing-card index materialization on photographed surfaces.",
            category: .prediction,
            systemImage: "suit.spade.fill",
            isAvailable: false,
            version: "Planned"
        ),
        EffectDescriptor(
            id: "com.projectmirage.effect.inkvanish",
            name: "Ink Dissolve",
            subtitle: "Multi-stroke signature fade with skin-grain preservation.",
            category: .vanish,
            systemImage: "scribble.variable",
            isAvailable: false,
            version: "Planned"
        ),
        EffectDescriptor(
            id: "com.projectmirage.effect.morph",
            name: "Symbol Shift",
            subtitle: "Continuous morph between two hand-drawn geometric marks.",
            category: .transformation,
            systemImage: "arrow.triangle.2.circlepath",
            isAvailable: false,
            version: "Planned"
        )
    ]

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: MirageTheme.sectionSpacing) {
                    headerCard

                    MirageSectionHeader(
                        title: "Registered Effects",
                        trailing: "\(catalog.filter(\.isAvailable).count) Active"
                    )

                    VStack(spacing: 12) {
                        ForEach(catalog) { descriptor in
                            effectRow(descriptor)
                        }
                    }

                    architectureNote
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 20)
            }
            .background(MirageTheme.backgroundPrimary.ignoresSafeArea())
            .navigationTitle("Effects")
            .navigationBarTitleDisplayMode(.inline)
            .toolbarColorScheme(.dark, for: .navigationBar)
        }
    }

    private var headerCard: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("PROJECT MIRAGE ENGINE")
                .font(MirageFont.monoSmall)
                .tracking(1.4)
                .foregroundStyle(MirageTheme.metallicChampagne)
            Text("Modular Illusion Library")
                .font(MirageFont.title)
                .foregroundStyle(MirageTheme.textPrimary)
            Text("Select the active overlay module for Performance Mode. New effects plug into MagicEffectProtocol without modifying capture or canvas layers.")
                .font(MirageFont.caption)
                .foregroundStyle(MirageTheme.textSecondary)
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .mirageCard()
    }

    private func effectRow(_ descriptor: EffectDescriptor) -> some View {
        let isSelected = storageManager.routineConfiguration.selectedEffectID == descriptor.id

        return Button {
            guard descriptor.isAvailable else { return }
            var updated = storageManager.routineConfiguration
            updated.selectedEffectID = descriptor.id
            storageManager.saveConfiguration(updated)
        } label: {
            HStack(spacing: 14) {
                ZStack {
                    RoundedRectangle(cornerRadius: MirageTheme.cornerRadiusSmall, style: .continuous)
                        .fill(isSelected ? MirageTheme.metallicChampagne.opacity(0.18) : MirageTheme.surfaceSecondary)
                        .frame(width: 44, height: 44)
                    Image(systemName: descriptor.systemImage)
                        .font(.system(size: 18, weight: .semibold))
                        .foregroundStyle(
                            descriptor.isAvailable
                                ? (isSelected ? MirageTheme.metallicChampagne : MirageTheme.metallicSilver)
                                : MirageTheme.textMuted
                        )
                }

                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 8) {
                        Text(descriptor.name)
                            .font(MirageFont.headline)
                            .foregroundStyle(descriptor.isAvailable ? MirageTheme.textPrimary : MirageTheme.textSecondary)

                        Text(descriptor.category.displayName.uppercased())
                            .font(MirageFont.monoSmall)
                            .foregroundStyle(MirageTheme.textMuted)
                            .padding(.horizontal, 6)
                            .padding(.vertical, 2)
                            .background(MirageTheme.surfaceSecondary)
                            .clipShape(RoundedRectangle(cornerRadius: 4, style: .continuous))
                    }

                    Text(descriptor.subtitle)
                        .font(MirageFont.caption)
                        .foregroundStyle(MirageTheme.textSecondary)
                        .multilineTextAlignment(.leading)
                        .lineLimit(2)
                }

                Spacer(minLength: 8)

                if descriptor.isAvailable {
                    if isSelected {
                        Image(systemName: "checkmark.circle.fill")
                            .font(.system(size: 20))
                            .foregroundStyle(MirageTheme.metallicChampagne)
                    } else {
                        Text("SELECT")
                            .font(MirageFont.monoSmall)
                            .foregroundStyle(MirageTheme.textSecondary)
                    }
                } else {
                    Text("SOON")
                        .font(MirageFont.monoSmall)
                        .foregroundStyle(MirageTheme.textMuted)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .overlay(
                            RoundedRectangle(cornerRadius: 5, style: .continuous)
                                .strokeBorder(MirageTheme.borderSubtle, lineWidth: 1)
                        )
                }
            }
            .mirageCard(
                background: isSelected ? MirageTheme.surfaceElevated : MirageTheme.surfacePrimary
            )
            .overlay(
                RoundedRectangle(cornerRadius: MirageTheme.cornerRadiusMedium, style: .continuous)
                    .strokeBorder(
                        isSelected ? MirageTheme.metallicChampagne.opacity(0.5) : Color.clear,
                        lineWidth: 1
                    )
            )
        }
        .buttonStyle(.plain)
        .disabled(!descriptor.isAvailable)
    }

    private var architectureNote: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("PROTOCOL ARCHITECTURE")
                .font(MirageFont.monoSmall)
                .tracking(1.1)
                .foregroundStyle(MirageTheme.textMuted)
            Text("Each module implements MagicEffectProtocol with its own Codable Configuration and AnyMagicEffect renderer, sharing ImageCanvas coordinate mapping and LocalStorageManager persistence.")
                .font(MirageFont.caption)
                .foregroundStyle(MirageTheme.textMuted)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, 4)
    }
}
