import {
  AnimationStage,
  DEFAULT_XMARK_CONFIG,
  EffectTriggerAction,
  NormalizedPoint,
  XMarkConfig,
} from '../types/mirage';
import {
  clampNormalized,
  easeInCubic,
  easeInOutCubic,
  easeOutCubic,
  interpolatePoint,
} from './coordinateMath';

export interface AnimationStateSnapshot {
  stage: AnimationStage;
  currentNormalizedPosition: NormalizedPoint;
  currentOpacity: number;
  currentScale: number;
  vanishProgress: number;
  isAnimating: boolean;
  currentWaypointIndex: number;
}

export type AnimationListener = (state: AnimationStateSnapshot) => void;

function clampConfig(config: XMarkConfig): XMarkConfig {
  return {
    ...config,
    initialPosition: clampNormalized(config.initialPosition),
    destinationPositions: config.destinationPositions.map(clampNormalized),
    strokeWidth: Math.min(Math.max(config.strokeWidth, 1), 24),
    markSize: Math.min(Math.max(config.markSize, 0.02), 0.35),
    opacity: Math.min(Math.max(config.opacity, 0), 1),
    irregularity: Math.min(Math.max(config.irregularity, 0), 1),
    appearDuration: Math.max(config.appearDuration, 0.05),
    moveDuration: Math.max(config.moveDuration, 0.05),
    moveDelay: Math.max(config.moveDelay, 0),
    vanishDuration: Math.max(config.vanishDuration, 0.05),
    blendIntensity: Math.min(Math.max(config.blendIntensity, 0), 1),
  };
}

/**
 * Observable animation state machine driving effect appearance,
 * multi-waypoint travel, cinematic vanishing, reappearance, and replay.
 */
export class AnimationEngine {
  private configuration: XMarkConfig;
  private state: AnimationStateSnapshot;
  private listeners: Set<AnimationListener> = new Set();
  private activeRunId = 0;
  private pendingCancel: (() => void) | null = null;

  constructor(configuration: XMarkConfig = DEFAULT_XMARK_CONFIG) {
    this.configuration = clampConfig(configuration);
    this.state = {
      stage: { type: 'hidden' },
      currentNormalizedPosition: { ...this.configuration.initialPosition },
      currentOpacity: 0,
      currentScale: 1,
      vanishProgress: 0,
      isAnimating: false,
      currentWaypointIndex: 0,
    };
  }

  public getState(): AnimationStateSnapshot {
    return {
      ...this.state,
      currentNormalizedPosition: { ...this.state.currentNormalizedPosition },
    };
  }

  public getConfiguration(): XMarkConfig {
    return {
      ...this.configuration,
      initialPosition: { ...this.configuration.initialPosition },
      destinationPositions: this.configuration.destinationPositions.map((p) => ({ ...p })),
    };
  }

  public subscribe(listener: AnimationListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public updateConfiguration(newConfiguration: XMarkConfig): void {
    this.configuration = clampConfig(newConfiguration);
    const stageType = this.state.stage.type;

    if (stageType === 'hidden') {
      this.setState({
        currentNormalizedPosition: { ...this.configuration.initialPosition },
        currentOpacity: 0,
        currentScale: 1,
        currentWaypointIndex: 0,
      });
    } else if (stageType === 'atOrigin') {
      this.setState({
        currentNormalizedPosition: { ...this.configuration.initialPosition },
        currentOpacity: this.configuration.opacity,
        currentScale: 1,
        currentWaypointIndex: 0,
      });
    } else if (stageType === 'atDestination') {
      const last = this.configuration.destinationPositions[
        this.configuration.destinationPositions.length - 1
      ];
      this.setState({
        currentNormalizedPosition: last ? { ...last } : this.state.currentNormalizedPosition,
        currentOpacity: this.configuration.opacity,
        currentScale: 1,
      });
    } else if (stageType === 'vanished') {
      this.setState({ currentOpacity: 0 });
    }
  }

  public perform(action: EffectTriggerAction): void {
    switch (action.type) {
      case 'appear':
        void this.appear();
        break;
      case 'moveNext':
        void this.moveNext();
        break;
      case 'moveTo':
        void this.moveTo(action.index);
        break;
      case 'vanish':
        void this.vanish();
        break;
      case 'reappear':
        void this.reappear(action.atCurrentPosition ?? false);
        break;
      case 'replay':
        void this.replay(action.autoVanish ?? false);
        break;
      case 'stepForward':
        void this.stepForward();
        break;
      case 'reset':
        this.reset();
        break;
    }
  }

  public async appear(): Promise<void> {
    const runId = this.beginNewRun();
    await this.runAppear(runId);
  }

  public async moveNext(): Promise<void> {
    const destinations = this.configuration.destinationPositions;
    if (destinations.length === 0) {
      this.setState({ stage: { type: 'atDestination' }, isAnimating: false });
      return;
    }

    let targetIndex = 0;
    const s = this.state.stage;
    if (s.type === 'moving') {
      targetIndex = Math.min(s.waypointIndex + 1, destinations.length - 1);
    } else if (s.type === 'atDestination') {
      targetIndex = destinations.length - 1;
    } else if (s.type === 'vanishing') {
      targetIndex = Math.min(this.state.currentWaypointIndex, destinations.length - 1);
    }

    await this.moveTo(targetIndex);
  }

  public async moveTo(index: number): Promise<void> {
    const destinations = this.configuration.destinationPositions;
    if (destinations.length === 0) {
      this.setState({ stage: { type: 'atDestination' }, isAnimating: false });
      return;
    }

    const clampedIndex = Math.min(Math.max(index, 0), destinations.length - 1);
    const wasHiddenOrVanished =
      this.state.stage.type === 'hidden' || this.state.stage.type === 'vanished';

    const runId = this.beginNewRun();
    if (wasHiddenOrVanished) {
      const ok = await this.runAppear(runId);
      if (!ok) return;
    }
    await this.runMove(clampedIndex, runId);
  }

  public async vanish(): Promise<void> {
    const runId = this.beginNewRun();
    await this.runVanish(runId);
  }

  public async reappear(atCurrentPosition: boolean = false): Promise<void> {
    const runId = this.beginNewRun();
    if (!atCurrentPosition) {
      this.setState({
        currentNormalizedPosition: { ...this.configuration.initialPosition },
        currentWaypointIndex: 0,
      });
    }
    await this.runAppear(runId);
  }

  public async stepForward(): Promise<void> {
    const s = this.state.stage;
    const destinations = this.configuration.destinationPositions;
    const triggerMode = this.configuration.triggerMode;

    if (s.type === 'hidden' || s.type === 'vanished') {
      if (triggerMode === 'autoDelay') {
        await this.replay(true);
      } else {
        await this.appear();
      }
      return;
    }

    if (s.type === 'atOrigin') {
      if (destinations.length === 0) {
        await this.vanish();
        return;
      }

      if (triggerMode === 'hybrid') {
        const runId = this.beginNewRun();
        for (let i = 0; i < destinations.length; i++) {
          const moved = await this.runMove(i, runId);
          if (!moved) return;
        }
        await this.runVanish(runId);
      } else {
        await this.moveNext();
      }
      return;
    }

    if (s.type === 'moving') {
      if (s.waypointIndex < destinations.length - 1) {
        await this.moveTo(s.waypointIndex + 1);
      } else {
        await this.vanish();
      }
      return;
    }

    if (s.type === 'atDestination') {
      await this.vanish();
    }
  }

  public async replay(autoVanish: boolean = false): Promise<void> {
    const runId = this.beginNewRun();
    this.setState({
      stage: { type: 'hidden' },
      currentNormalizedPosition: { ...this.configuration.initialPosition },
      currentOpacity: 0,
      currentScale: 1,
      vanishProgress: 0,
      currentWaypointIndex: 0,
      isAnimating: false,
    });

    const appeared = await this.runAppear(runId);
    if (!appeared) return;

    for (let i = 0; i < this.configuration.destinationPositions.length; i++) {
      const moved = await this.runMove(i, runId);
      if (!moved) return;
    }

    if (autoVanish) {
      await this.runVanish(runId);
    }
  }

  public reset(): void {
    this.beginNewRun();
    this.setState({
      stage: { type: 'hidden' },
      currentNormalizedPosition: { ...this.configuration.initialPosition },
      currentOpacity: 0,
      currentScale: 1,
      vanishProgress: 0,
      currentWaypointIndex: 0,
      isAnimating: false,
    });
  }

  public destroy(): void {
    this.beginNewRun();
    this.listeners.clear();
  }

  // MARK: - Internal

  private beginNewRun(): number {
    this.activeRunId += 1;
    if (this.pendingCancel) {
      this.pendingCancel();
      this.pendingCancel = null;
    }
    return this.activeRunId;
  }

  private isRunActive(runId: number): boolean {
    return runId === this.activeRunId;
  }

  private setState(patch: Partial<AnimationStateSnapshot>): void {
    this.state = {
      ...this.state,
      ...patch,
    };
    const snapshot = this.getState();
    this.listeners.forEach((listener) => listener(snapshot));
  }

  private async runAppear(runId: number): Promise<boolean> {
    if (!this.isRunActive(runId)) return false;

    const targetOpacity = this.configuration.opacity;
    const durationMs = Math.max(this.configuration.appearDuration, 0.05) * 1000;

    this.setState({
      stage: { type: 'appearing' },
      isAnimating: true,
      currentOpacity: 0,
      currentScale: 0.88,
      vanishProgress: 0,
    });

    const completed = await this.animate(durationMs, runId, (progress) => {
      const eased = easeOutCubic(progress);
      this.setState({
        currentOpacity: targetOpacity * eased,
        currentScale: 0.88 + 0.12 * eased,
      });
    });

    if (!completed || !this.isRunActive(runId)) return false;

    this.setState({
      stage: { type: 'atOrigin' },
      currentOpacity: targetOpacity,
      currentScale: 1,
      isAnimating: false,
    });
    return true;
  }

  private async runMove(waypointIndex: number, runId: number): Promise<boolean> {
    if (!this.isRunActive(runId)) return false;

    const destinations = this.configuration.destinationPositions;
    if (waypointIndex < 0 || waypointIndex >= destinations.length) {
      this.setState({ stage: { type: 'atDestination' }, isAnimating: false });
      return true;
    }

    this.setState({
      stage: { type: 'moving', waypointIndex },
      currentWaypointIndex: waypointIndex,
      isAnimating: true,
    });

    if (this.configuration.moveDelay > 0) {
      const delayOk = await this.sleep(this.configuration.moveDelay * 1000, runId);
      if (!delayOk || !this.isRunActive(runId)) return false;
    }

    const startPos = { ...this.state.currentNormalizedPosition };
    const endPos = destinations[waypointIndex];
    const durationMs = Math.max(this.configuration.moveDuration, 0.05) * 1000;

    this.setState({
      currentOpacity: this.configuration.opacity,
      currentScale: 1,
      vanishProgress: 0,
    });

    if (this.configuration.transitionStyle === 'jump') {
      const isLast = waypointIndex >= destinations.length - 1;
      this.setState({
        currentNormalizedPosition: { ...endPos },
        stage: isLast ? { type: 'atDestination' } : this.state.stage,
        isAnimating: false,
      });
      return true;
    }

    const completed = await this.animate(durationMs, runId, (progress) => {
      const eased = easeInOutCubic(progress);
      this.setState({
        currentNormalizedPosition: interpolatePoint(startPos, endPos, eased),
      });
    });

    if (!completed || !this.isRunActive(runId)) return false;

    const isLast = waypointIndex >= destinations.length - 1;
    this.setState({
      currentNormalizedPosition: { ...endPos },
      stage: isLast ? { type: 'atDestination' } : this.state.stage,
      isAnimating: false,
    });
    return true;
  }

  private async runVanish(runId: number): Promise<boolean> {
    if (!this.isRunActive(runId)) return false;

    const startOpacity = this.state.currentOpacity;
    const startScale = this.state.currentScale;
    const durationMs = Math.max(this.configuration.vanishDuration, 0.05) * 1000;

    this.setState({
      stage: { type: 'vanishing' },
      isAnimating: true,
      vanishProgress: 0,
    });

    const completed = await this.animate(durationMs, runId, (progress) => {
      const eased = easeInCubic(progress);
      const scale = Math.max(0.04, startScale * (1 - 0.96 * eased));
      const opacityFade = Math.pow(progress, 1.55);
      this.setState({
        currentOpacity: startOpacity * (1 - opacityFade),
        currentScale: scale,
        vanishProgress: eased,
      });
    });

    if (!completed || !this.isRunActive(runId)) return false;

    this.setState({
      stage: { type: 'vanished' },
      currentOpacity: 0,
      currentScale: 0.04,
      vanishProgress: 1,
      isAnimating: false,
    });
    return true;
  }

  private sleep(ms: number, runId: number): Promise<boolean> {
    if (ms <= 0) return Promise.resolve(this.isRunActive(runId));
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pendingCancel = null;
        resolve(this.isRunActive(runId));
      }, ms);
      this.pendingCancel = () => {
        clearTimeout(timer);
        resolve(false);
      };
    });
  }

  private animate(
    durationMs: number,
    runId: number,
    onFrame: (progress: number) => void
  ): Promise<boolean> {
    return new Promise((resolve) => {
      const startTime = Date.now();
      let cancelled = false;
      let rafId: number | null = null;
      let timeoutId: ReturnType<typeof setTimeout> | null = null;

      const cleanup = () => {
        cancelled = true;
        if (rafId !== null && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(rafId);
        }
        if (timeoutId !== null) {
          clearTimeout(timeoutId);
        }
      };

      this.pendingCancel = () => {
        cleanup();
        resolve(false);
      };

      const step = () => {
        if (cancelled || !this.isRunActive(runId)) {
          cleanup();
          resolve(false);
          return;
        }
        const elapsed = Date.now() - startTime;
        const progress = Math.min(Math.max(elapsed / durationMs, 0), 1);
        onFrame(progress);

        if (progress >= 1) {
          this.pendingCancel = null;
          resolve(true);
          return;
        }

        if (typeof requestAnimationFrame === 'function') {
          rafId = requestAnimationFrame(step);
        } else {
          timeoutId = setTimeout(step, 16);
        }
      };

      step();
    });
  }
}
