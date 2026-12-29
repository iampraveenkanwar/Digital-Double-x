import SwiftUI

/// Visual design system for Project Mirage.
/// Dark, restrained, professional magician aesthetic: deep black, charcoal surfaces,
/// and subtle brushed-metallic accents with zero unnecessary visual noise.
enum MirageTheme {
    // MARK: - Surfaces & Backgrounds
    static let backgroundPrimary = Color(hex: 0x060608)
    static let surfacePrimary = Color(hex: 0x121317)
    static let surfaceSecondary = Color(hex: 0x1B1D23)
    static let surfaceElevated = Color(hex: 0x242730)

    // MARK: - Borders & Hairlines
    static let borderSubtle = Color.white.opacity(0.08)
    static let borderStrong = Color.white.opacity(0.16)

    // MARK: - Metallic Accents
    static let metallicSilver = Color(hex: 0xC8CCD4)
    static let metallicChampagne = Color(hex: 0xB8A37A)
    static let metallicGunmetal = Color(hex: 0x5C616E)

    // MARK: - Typography Colors
    static let textPrimary = Color(hex: 0xF2F3F5)
    static let textSecondary = Color(hex: 0x9498A3)
    static let textMuted = Color(hex: 0x5E626D)

    // MARK: - Semantic Colors
    static let danger = Color(hex: 0xC85252)
    static let success = Color(hex: 0x4E9F76)
    static let warning = Color(hex: 0xC49A45)

    // MARK: - Layout Constants
    static let cornerRadiusMedium: CGFloat = 12
    static let cornerRadiusSmall: CGFloat = 8
    static let cardPadding: CGFloat = 16
    static let sectionSpacing: CGFloat = 20
}

// MARK: - Typography

enum MirageFont {
    static let title = Font.system(size: 20, weight: .semibold, design: .default)
    static let headline = Font.system(size: 16, weight: .semibold, design: .default)
    static let subheadline = Font.system(size: 13, weight: .medium, design: .default)
    static let body = Font.system(size: 15, weight: .regular, design: .default)
    static let caption = Font.system(size: 12, weight: .regular, design: .default)
    static let mono = Font.system(size: 13, weight: .medium, design: .monospaced)
    static let monoSmall = Font.system(size: 11, weight: .regular, design: .monospaced)
}

// MARK: - Color Hex Helper

extension Color {
    /// Creates a Color from a 24-bit RGB hex integer (e.g. `0x121317`).
    init(hex: UInt32, opacity: Double = 1.0) {
        let r = Double((hex >> 16) & 0xFF) / 255.0
        let g = Double((hex >> 8) & 0xFF) / 255.0
        let b = Double(hex & 0xFF) / 255.0
        self.init(.sRGB, red: r, green: g, blue: b, opacity: opacity)
    }
}

// MARK: - View Modifiers & Button Styles

struct MirageCardModifier: ViewModifier {
    var background: Color = MirageTheme.surfacePrimary
    var cornerRadius: CGFloat = MirageTheme.cornerRadiusMedium

    func body(content: Content) -> some View {
        content
            .padding(MirageTheme.cardPadding)
            .background(background)
            .clipShape(RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .strokeBorder(MirageTheme.borderSubtle, lineWidth: 1)
            )
    }
}

extension View {
    /// Applies standard Project Mirage charcoal card styling with a subtle hairline border.
    func mirageCard(
        background: Color = MirageTheme.surfacePrimary,
        cornerRadius: CGFloat = MirageTheme.cornerRadiusMedium
    ) -> some View {
        modifier(MirageCardModifier(background: background, cornerRadius: cornerRadius))
    }
}

struct MiragePrimaryButtonStyle: ButtonStyle {
    var isDestructive: Bool = false

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(MirageFont.subheadline)
            .foregroundStyle(isDestructive ? MirageTheme.textPrimary : MirageTheme.backgroundPrimary)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 12)
            .padding(.horizontal, 16)
            .background(
                isDestructive
                    ? MirageTheme.danger.opacity(configuration.isPressed ? 0.75 : 0.9)
                    : MirageTheme.metallicSilver.opacity(configuration.isPressed ? 0.75 : 1.0)
            )
            .clipShape(RoundedRectangle(cornerRadius: MirageTheme.cornerRadiusSmall, style: .continuous))
    }
}

struct MirageSecondaryButtonStyle: ButtonStyle {
    var isHighlighted: Bool = false

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(MirageFont.subheadline)
            .foregroundStyle(isHighlighted ? MirageTheme.metallicChampagne : MirageTheme.textPrimary)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 11)
            .padding(.horizontal, 14)
            .background(
                (isHighlighted ? MirageTheme.surfaceElevated : MirageTheme.surfaceSecondary)
                    .opacity(configuration.isPressed ? 0.7 : 1.0)
            )
            .clipShape(RoundedRectangle(cornerRadius: MirageTheme.cornerRadiusSmall, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: MirageTheme.cornerRadiusSmall, style: .continuous)
                    .strokeBorder(
                        isHighlighted ? MirageTheme.metallicChampagne.opacity(0.55) : MirageTheme.borderSubtle,
                        lineWidth: 1
                    )
            )
    }
}

struct MirageSectionHeader: View {
    let title: String
    var trailing: String? = nil

    var body: some View {
        HStack {
            Text(title.uppercased())
                .font(MirageFont.monoSmall)
                .tracking(1.2)
                .foregroundStyle(MirageTheme.textSecondary)
            Spacer()
            if let trailing {
                Text(trailing)
                    .font(MirageFont.monoSmall)
                    .foregroundStyle(MirageTheme.textMuted)
            }
        }
    }
}
