import XCTest
@testable import ProjectMirage

@MainActor
final class AnimationEngineTests: XCTestCase {

    private func makeFastConfig(
        destinations: [CGPoint] = [CGPoint(x: 0.3, y: 0.3), CGPoint(x: 0.7, y: 0.2)]
    ) -> XMarkConfiguration {
        XMarkConfiguration(
            initialPosition: CGPoint(x: 0.5, y: 0.6),
            destinationPositions: destinations,
            opacity: 0.85,
            appearDuration: 0.06,
            moveDuration: 0.06,
            moveDelay: 0.0,
            vanishDuration: 0.06
        )
    }

    func testInitialStateIsHiddenAtOrigin() {
        let config = makeFastConfig()
        let engine = AnimationEngine(configuration: config)

        XCTAssertEqual(engine.stage, .hidden)
        XCTAssertEqual(engine.currentOpacity, 0.0, accuracy: 0.001)
        XCTAssertEqual(engine.currentNormalizedPosition, config.initialPosition)
        XCTAssertFalse(engine.isAnimating)
    }

    func testAppearTransitionsToAtOrigin() async throws {
        let config = makeFastConfig()
        let engine = AnimationEngine(configuration: config)

        engine.appear()
        try await Task.sleep(nanoseconds: 180_000_000)

        XCTAssertEqual(engine.stage, .atOrigin)
        XCTAssertEqual(engine.currentOpacity, config.opacity, accuracy: 0.001)
        XCTAssertEqual(engine.currentScale, 1.0, accuracy: 0.001)
        XCTAssertFalse(engine.isAnimating)
    }

    func testMoveNextTraversesMultiWaypointsToDestination() async throws {
        let config = makeFastConfig()
        let engine = AnimationEngine(configuration: config)

        engine.appear()
        try await Task.sleep(nanoseconds: 150_000_000)
        XCTAssertEqual(engine.stage, .atOrigin)

        // Move to waypoint 0
        engine.moveNext()
        try await Task.sleep(nanoseconds: 150_000_000)
        XCTAssertEqual(engine.currentWaypointIndex, 0)
        XCTAssertEqual(engine.currentNormalizedPosition.x, 0.3, accuracy: 0.001)
        XCTAssertEqual(engine.currentNormalizedPosition.y, 0.3, accuracy: 0.001)

        // Move to waypoint 1 (final destination)
        engine.moveNext()
        try await Task.sleep(nanoseconds: 150_000_000)
        XCTAssertEqual(engine.stage, .atDestination)
        XCTAssertEqual(engine.currentWaypointIndex, 1)
        XCTAssertEqual(engine.currentNormalizedPosition.x, 0.7, accuracy: 0.001)
        XCTAssertEqual(engine.currentNormalizedPosition.y, 0.2, accuracy: 0.001)
    }

    func testVanishAndReappearLifecycle() async throws {
        let config = makeFastConfig()
        let engine = AnimationEngine(configuration: config)

        engine.appear()
        try await Task.sleep(nanoseconds: 150_000_000)

        engine.moveTo(index: 1)
        try await Task.sleep(nanoseconds: 150_000_000)
        XCTAssertEqual(engine.stage, .atDestination)

        // Vanish
        engine.vanish()
        try await Task.sleep(nanoseconds: 150_000_000)
        XCTAssertEqual(engine.stage, .vanished)
        XCTAssertEqual(engine.currentOpacity, 0.0, accuracy: 0.001)
        XCTAssertLessThan(engine.currentScale, 0.5)

        // Reappear at current position
        engine.reappear(atCurrentPosition: true)
        try await Task.sleep(nanoseconds: 150_000_000)
        XCTAssertEqual(engine.stage, .atOrigin)
        XCTAssertEqual(engine.currentOpacity, config.opacity, accuracy: 0.001)
        XCTAssertEqual(engine.currentNormalizedPosition.x, 0.7, accuracy: 0.001)

        // Reappear reset to origin
        engine.reappear(atCurrentPosition: false)
        try await Task.sleep(nanoseconds: 150_000_000)
        XCTAssertEqual(engine.stage, .atOrigin)
        XCTAssertEqual(engine.currentNormalizedPosition, config.initialPosition)
    }

    func testReplayCompletesFullRoutine() async throws {
        let config = makeFastConfig(destinations: [CGPoint(x: 0.25, y: 0.25)])
        let engine = AnimationEngine(configuration: config)

        engine.replay(autoVanish: false)
        try await Task.sleep(nanoseconds: 300_000_000)

        XCTAssertEqual(engine.stage, .atDestination)
        XCTAssertEqual(engine.currentNormalizedPosition.x, 0.25, accuracy: 0.001)
        XCTAssertEqual(engine.currentNormalizedPosition.y, 0.25, accuracy: 0.001)
        XCTAssertEqual(engine.currentOpacity, config.opacity, accuracy: 0.001)
    }

    func testReplayWithAutoVanishEndsVanished() async throws {
        let config = makeFastConfig(destinations: [CGPoint(x: 0.25, y: 0.25)])
        let engine = AnimationEngine(configuration: config)

        engine.replay(autoVanish: true)
        try await Task.sleep(nanoseconds: 400_000_000)

        XCTAssertEqual(engine.stage, .vanished)
        XCTAssertEqual(engine.currentOpacity, 0.0, accuracy: 0.001)
    }

    func testResetCancelsAndRestoresHiddenState() async throws {
        let config = makeFastConfig()
        let engine = AnimationEngine(configuration: config)

        engine.appear()
        try await Task.sleep(nanoseconds: 150_000_000)

        engine.reset()
        XCTAssertEqual(engine.stage, .hidden)
        XCTAssertEqual(engine.currentOpacity, 0.0, accuracy: 0.001)
        XCTAssertEqual(engine.currentScale, 1.0, accuracy: 0.001)
        XCTAssertEqual(engine.currentNormalizedPosition, config.initialPosition)
        XCTAssertFalse(engine.isAnimating)
    }

    func testUpdateConfigurationSyncsWhenIdle() {
        let engine = AnimationEngine(configuration: makeFastConfig())
        var updated = makeFastConfig()
        updated.initialPosition = CGPoint(x: 0.15, y: 0.85)

        engine.updateConfiguration(updated)

        XCTAssertEqual(engine.currentNormalizedPosition, updated.initialPosition)
    }
}
