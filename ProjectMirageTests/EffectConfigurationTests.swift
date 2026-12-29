import XCTest
@testable import ProjectMirage

final class EffectConfigurationTests: XCTestCase {

    // MARK: - Defaults

    func testXMarkConfigurationDefaultIsValid() {
        let config = XMarkConfiguration.default
        XCTAssertTrue(config.isValid)
        XCTAssertEqual(config.initialPosition, CGPoint(x: 0.5, y: 0.5))
        XCTAssertEqual(config.destinationPositions, [CGPoint(x: 0.35, y: 0.35)])
        XCTAssertEqual(config.colorHex, XMarkConfiguration.defaultColorHex)
        XCTAssertGreaterThan(config.strokeWidth, 0)
        XCTAssertGreaterThan(config.appearDuration, 0)
        XCTAssertGreaterThan(config.moveDuration, 0)
        XCTAssertGreaterThan(config.vanishDuration, 0)
    }

    func testRoutineConfigurationDefaultValues() {
        let routine = RoutineConfiguration.default
        XCTAssertEqual(routine.selectedEffectID, "com.projectmirage.effect.xmark")
        XCTAssertEqual(routine.xMark, XMarkConfiguration.default)
        XCTAssertEqual(routine.performanceGesture, .cornerLongPress)
        XCTAssertEqual(routine.aspectMode, .fit)
        XCTAssertGreaterThan(routine.longPressDuration, 0)
    }

    // MARK: - Codable Round-Trip

    func testXMarkConfigurationCodableRoundTrip() throws {
        let original = XMarkConfiguration(
            initialPosition: CGPoint(x: 0.22, y: 0.78),
            destinationPositions: [
                CGPoint(x: 0.45, y: 0.60),
                CGPoint(x: 0.80, y: 0.25)
            ],
            strokeWidth: 6.25,
            markSize: 0.12,
            opacity: 0.92,
            colorHex: "#2B1D19",
            irregularity: 0.55,
            seed: 987654,
            appearDuration: 0.75,
            moveDuration: 1.8,
            moveDelay: 0.4,
            vanishDuration: 0.9,
            blendIntensity: 0.7,
            rotationDegrees: -8.5
        )

        let data = try JSONEncoder().encode(original)
        let decoded = try JSONDecoder().decode(XMarkConfiguration.self, from: data)

        XCTAssertEqual(decoded, original)
        XCTAssertTrue(decoded.isValid)
    }

    func testRoutineConfigurationCodableRoundTrip() throws {
        let customXMark = XMarkConfiguration(
            initialPosition: CGPoint(x: 0.1, y: 0.9),
            destinationPositions: [CGPoint(x: 0.5, y: 0.5)],
            colorHex: "#11223344"
        )
        let original = RoutineConfiguration(
            selectedEffectID: "com.projectmirage.effect.custom",
            xMark: customXMark,
            performanceGesture: .tripleTap,
            longPressDuration: 1.25,
            aspectMode: .fill
        )

        let data = try JSONEncoder().encode(original)
        let decoded = try JSONDecoder().decode(RoutineConfiguration.self, from: data)

        XCTAssertEqual(decoded, original)
    }

    func testEffectDescriptorCodableRoundTrip() throws {
        let descriptor = EffectDescriptor(
            id: "com.projectmirage.effect.test",
            name: "Test Effect",
            subtitle: "Unit test descriptor",
            category: .prediction,
            systemImage: "sparkles",
            isAvailable: true,
            version: "1.2.0"
        )

        let data = try JSONEncoder().encode(descriptor)
        let decoded = try JSONDecoder().decode(EffectDescriptor.self, from: data)

        XCTAssertEqual(decoded, descriptor)
    }

    // MARK: - Validation & Clamping

    func testValidationRejectsOutOfBoundsValues() {
        var invalidInitial = XMarkConfiguration.default
        invalidInitial.initialPosition = CGPoint(x: -0.1, y: 0.5)
        XCTAssertFalse(invalidInitial.isValid)

        var invalidDestination = XMarkConfiguration.default
        invalidDestination.destinationPositions = [CGPoint(x: 0.5, y: 1.2)]
        XCTAssertFalse(invalidDestination.isValid)

        var invalidStroke = XMarkConfiguration.default
        invalidStroke.strokeWidth = 0.5
        XCTAssertFalse(invalidStroke.isValid)

        var invalidSize = XMarkConfiguration.default
        invalidSize.markSize = 0.9
        XCTAssertFalse(invalidSize.isValid)

        var invalidOpacity = XMarkConfiguration.default
        invalidOpacity.opacity = 1.5
        XCTAssertFalse(invalidOpacity.isValid)

        var invalidIrregularity = XMarkConfiguration.default
        invalidIrregularity.irregularity = -0.2
        XCTAssertFalse(invalidIrregularity.isValid)

        var invalidDuration = XMarkConfiguration.default
        invalidDuration.appearDuration = 0.0
        XCTAssertFalse(invalidDuration.isValid)

        var invalidDelay = XMarkConfiguration.default
        invalidDelay.moveDelay = -0.5
        XCTAssertFalse(invalidDelay.isValid)

        var invalidHex = XMarkConfiguration.default
        invalidHex.colorHex = "not-a-hex"
        XCTAssertFalse(invalidHex.isValid)
    }

    func testClampedProducesValidConfiguration() {
        let extreme = XMarkConfiguration(
            initialPosition: CGPoint(x: -2.0, y: 3.5),
            destinationPositions: [CGPoint(x: 1.4, y: -0.3)],
            strokeWidth: 99.0,
            markSize: 0.001,
            opacity: 2.5,
            colorHex: "INVALID",
            irregularity: -1.0,
            seed: 1,
            appearDuration: -1.0,
            moveDuration: 0.0,
            moveDelay: -3.0,
            vanishDuration: 0.01,
            blendIntensity: 5.0,
            rotationDegrees: 15.0
        )

        XCTAssertFalse(extreme.isValid)

        let clamped = extreme.clamped()
        XCTAssertTrue(clamped.isValid)
        XCTAssertEqual(clamped.initialPosition, CGPoint(x: 0.0, y: 1.0))
        XCTAssertEqual(clamped.destinationPositions, [CGPoint(x: 1.0, y: 0.0)])
        XCTAssertEqual(clamped.strokeWidth, 24.0)
        XCTAssertEqual(clamped.markSize, 0.02)
        XCTAssertEqual(clamped.opacity, 1.0)
        XCTAssertEqual(clamped.colorHex, XMarkConfiguration.defaultColorHex)
        XCTAssertEqual(clamped.irregularity, 0.0)
        XCTAssertEqual(clamped.appearDuration, 0.05)
        XCTAssertEqual(clamped.moveDuration, 0.05)
        XCTAssertEqual(clamped.moveDelay, 0.0)
        XCTAssertEqual(clamped.vanishDuration, 0.05)
        XCTAssertEqual(clamped.blendIntensity, 1.0)
    }

    func testValidHexFormats() {
        var sixDigit = XMarkConfiguration.default
        sixDigit.colorHex = "#AABBCC"
        XCTAssertTrue(sixDigit.isValid)

        var eightDigit = XMarkConfiguration.default
        eightDigit.colorHex = "112233FF"
        XCTAssertTrue(eightDigit.isValid)

        var wrongLength = XMarkConfiguration.default
        wrongLength.colorHex = "#ABC"
        XCTAssertFalse(wrongLength.isValid)
    }
}
