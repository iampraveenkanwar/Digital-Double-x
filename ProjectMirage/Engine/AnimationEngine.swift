import Combine
import CoreGraphics
import Foundation

/// Lifecycle stages for a magic effect routine.
public enum AnimationStage: Equatable, Hashable, Sendable {
    case hidden
    case appearing
    case atOrigin
    case moving(waypointIndex: Int)
    case atDestination
    case vanishing
    case vanished
}

/// Observable state machine and animation controller driving effect appearance,
/// multi-waypoint travel, cinematic vanishing, reappearance, and full routine replay.
public final class AnimationEngine: ObservableObject {
    @Published public private(set) var stage: AnimationStage = .hidden
    @Published public private(set) var currentNormalizedPosition: CGPoint
    @Published public private(set) var currentOpacity: Double = 0.0
    @Published public private(set) var currentScale: Double = 1.0
    @Published public private(set) var isAnimating: Bool = false
    @Published public private(set) var currentWaypointIndex: Int = 0

    public private(set) var configuration: XMarkConfiguration

    private var activeTask: Task<Void, Never>?
    private let frameIntervalNanoseconds: UInt64 = 8_333_333 // ~120 Hz

    public init(configuration: XMarkConfiguration = .default) {
        let safeConfig = configuration.clamped()
        self.configuration = safeConfig
        self.currentNormalizedPosition = safeConfig.initialPosition
    }

    deinit {
        activeTask?.cancel()
    }

    /// Updates the engine's configuration. If the effect is idle at `.hidden`, `.atOrigin`,
    /// or `.vanished`, its position and appearance values synchronize immediately.
    @MainActor
    public func updateConfiguration(_ newConfiguration: XMarkConfiguration) {
        let safe = newConfiguration.clamped()
        self.configuration = safe

        switch stage {
        case .hidden:
            currentNormalizedPosition = safe.initialPosition
            currentOpacity = 0.0
            currentScale = 1.0
            currentWaypointIndex = 0
        case .atOrigin:
            currentNormalizedPosition = safe.initialPosition
            currentOpacity = safe.opacity
            currentScale = 1.0
            currentWaypointIndex = 0
        case .atDestination:
            if let last = safe.destinationPositions.last {
                currentNormalizedPosition = last
            }
            currentOpacity = safe.opacity
            currentScale = 1.0
        case .vanished:
            currentOpacity = 0.0
        case .appearing, .moving, .vanishing:
            break
        }
    }

    /// Dispatches a standard `EffectTriggerAction`.
    @MainActor
    public func perform(_ action: EffectTriggerAction) {
        switch action {
        case .appear:
            appear()
        case .moveNext:
            moveNext()
        case .moveTo(let index):
            moveTo(index: index)
        case .vanish:
            vanish()
        case .reappear:
            reappear()
        case .replay:
            replay()
        case .reset:
            reset()
        }
    }

    /// Reveals the effect at `initialPosition` with smooth easing.
    @MainActor
    public func appear() {
        cancelActiveTask()
        activeTask = Task { [weak self] in
            guard let self else { return }
            await self.runAppear()
        }
    }

    /// Advances to the next destination waypoint.
    @MainActor
    public func moveNext() {
        let destinations = configuration.destinationPositions
        guard !destinations.isEmpty else {
            stage = .atDestination
            return
        }

        let targetIndex: Int
        switch stage {
        case .hidden, .appearing, .atOrigin, .vanished:
            targetIndex = 0
        case .moving(let currentIndex):
            targetIndex = min(currentIndex + 1, destinations.count - 1)
        case .atDestination:
            targetIndex = destinations.count - 1
        case .vanishing:
            targetIndex = min(currentWaypointIndex, destinations.count - 1)
        }

        moveTo(index: targetIndex)
    }

    /// Moves smoothly from the current normalized position to `destinationPositions[index]`.
    @MainActor
    public func moveTo(index: Int) {
        let destinations = configuration.destinationPositions
        guard !destinations.isEmpty else {
            stage = .atDestination
            return
        }
        let clampedIndex = min(max(index, 0), destinations.count - 1)

        cancelActiveTask()
        activeTask = Task { [weak self] in
            guard let self else { return }
            if self.stage == .hidden || self.stage == .vanished {
                await self.runAppear()
                guard !Task.isCancelled else { return }
            }
            await self.runMove(to: clampedIndex)
        }
    }

    /// Cinematically vanishes the mark (simultaneous scale-down and opacity fade).
    @MainActor
    public func vanish() {
        cancelActiveTask()
        activeTask = Task { [weak self] in
            guard let self else { return }
            await self.runVanish()
        }
    }

    /// Reappears smoothly at `initialPosition` (or at the current position if `atCurrentPosition` is true).
    @MainActor
    public func reappear(atCurrentPosition: Bool = false) {
        cancelActiveTask()
        activeTask = Task { [weak self] in
            guard let self else { return }
            if !atCurrentPosition {
                self.currentNormalizedPosition = self.configuration.initialPosition
                self.currentWaypointIndex = 0
            }
            await self.runAppear()
        }
    }

    /// Resets and plays the complete routine: appear -> traverse all destination waypoints -> settle at destination.
    /// Set `autoVanish` to `true` to automatically vanish after reaching the final destination.
    @MainActor
    public func replay(autoVanish: Bool = false) {
        cancelActiveTask()
        resetStateToHidden()

        activeTask = Task { [weak self] in
            guard let self else { return }
            await self.runAppear()
            guard !Task.isCancelled else { return }

            for index in self.configuration.destinationPositions.indices {
                await self.runMove(to: index)
                guard !Task.isCancelled else { return }
            }

            if autoVanish {
                await self.runVanish()
            }
        }
    }

    /// Immediately cancels all active animations and resets to `.hidden` at `initialPosition`.
    @MainActor
    public func reset() {
        cancelActiveTask()
        resetStateToHidden()
    }

    // MARK: - Internal Animation Runners

    @MainActor
    private func cancelActiveTask() {
        activeTask?.cancel()
        activeTask = nil
        isAnimating = false
    }

    @MainActor
    private func resetStateToHidden() {
        stage = .hidden
        currentNormalizedPosition = configuration.initialPosition
        currentOpacity = 0.0
        currentScale = 1.0
        currentWaypointIndex = 0
        isAnimating = false
    }

    @MainActor
    private func runAppear() async {
        isAnimating = true
        stage = .appearing
        currentOpacity = 0.0
        currentScale = 0.88

        let duration = max(configuration.appearDuration, 0.05)
        let targetOpacity = configuration.opacity

        await animate(duration: duration) { [weak self] progress in
            guard let self else { return }
            let eased = CoordinateMath.easeOutCubic(progress)
            self.currentOpacity = targetOpacity * eased
            self.currentScale = 0.88 + 0.12 * eased
        }

        guard !Task.isCancelled else { return }
        currentOpacity = targetOpacity
        currentScale = 1.0
        stage = .atOrigin
        isAnimating = false
    }

    @MainActor
    private func runMove(to waypointIndex: Int) async {
        let destinations = configuration.destinationPositions
        guard destinations.indices.contains(waypointIndex) else {
            stage = .atDestination
            isAnimating = false
            return
        }

        isAnimating = true
        currentWaypointIndex = waypointIndex
        stage = .moving(waypointIndex: waypointIndex)

        if configuration.moveDelay > 0 {
            let delayNanos = UInt64(configuration.moveDelay * 1_000_000_000)
            try? await Task.sleep(nanoseconds: delayNanos)
            guard !Task.isCancelled else { return }
        }

        let startPosition = currentNormalizedPosition
        let endPosition = destinations[waypointIndex]
        let duration = max(configuration.moveDuration, 0.05)
        currentOpacity = configuration.opacity
        currentScale = 1.0

        await animate(duration: duration) { [weak self] progress in
            guard let self else { return }
            let eased = CoordinateMath.easeInOutCubic(progress)
            self.currentNormalizedPosition = CoordinateMath.interpolate(
                from: startPosition,
                to: endPosition,
                progress: CGFloat(eased)
            )
        }

        guard !Task.isCancelled else { return }
        currentNormalizedPosition = endPosition
        if waypointIndex >= destinations.count - 1 {
            stage = .atDestination
        }
        isAnimating = false
    }

    @MainActor
    private func runVanish() async {
        isAnimating = true
        stage = .vanishing

        let startOpacity = currentOpacity
        let startScale = currentScale
        let duration = max(configuration.vanishDuration, 0.05)

        await animate(duration: duration) { [weak self] progress in
            guard let self else { return }
            let eased = CoordinateMath.easeInCubic(progress)
            self.currentOpacity = startOpacity * (1.0 - eased)
            self.currentScale = startScale * (1.0 - 0.72 * eased)
        }

        guard !Task.isCancelled else { return }
        currentOpacity = 0.0
        currentScale = 0.28
        stage = .vanished
        isAnimating = false
    }

    @MainActor
    private func animate(duration: TimeInterval, step: (Double) -> Void) async {
        let startDate = Date()
        step(0.0)

        while !Task.isCancelled {
            let elapsed = Date().timeIntervalSince(startDate)
            let progress = min(max(elapsed / duration, 0.0), 1.0)
            step(progress)
            if progress >= 1.0 {
                break
            }
            try? await Task.sleep(nanoseconds: frameIntervalNanoseconds)
        }
    }
}
