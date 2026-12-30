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
  eraseProgress: number;
  isAnimating: boolean;
  currentWaypointIndex: number;
  currentStepNumber: 0 | 1 | 2 | 3 | 4;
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
    step1: {
      ...DEFAULT_XMARK_CONFIG.step1,
      ...config.step1,
      delaySeconds: Math.min(Math.max(config.step1?.delaySeconds ?? 0, 0), 10),
      speedSeconds: Math.max(config.step1?.speedSeconds ?? config.appearDuration, 0.05),
    },
    step2: {
      ...config.step2,
      delaySeconds: Math.min(Math.max(config.step2.delaySeconds, 0), 10),
      speedSeconds: Math.max(config.step2.speedSeconds, 0.05),
    },
    step3: {
      ...config.step3,
      delaySeconds: Math.min(Math.max(config.step3.delaySeconds, 0), 10),
      speedSeconds: Math.max(config.step3.speedSeconds, 0.05),
    },
    step4: {
      ...config.step4,
      delaySeconds: Math.min(Math.max(config.step4.delaySeconds, 0), 10),
      fadeDuration: Math.max(config.step4.fadeDuration, 0.05),
    },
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
      eraseProgress: 0,
      isAnimating: false,
      currentWaypointIndex: 0,
      currentStepNumber: 0,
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

  public async handleTouchTrigger(): Promise<void> {
    await this.handleStepTrigger('touch');
  }

  public async handleRemoteTrigger(): Promise<void> {
    await this.handleStepTrigger('remote');
  }

  private async handleStepTrigger(source: 'touch' | 'remote'): Promise<void> {
    const step = this.state.currentStepNumber;
    const stageType = this.state.stage.type;

    if (step === 0 || stageType === 'hidden' || stageType === 'vanished') {
      const runId = this.beginNewRun();
      const step1Delay = this.configuration.step1?.delaySeconds ?? 0;
      if (step1Delay > 0) {
        const delayed1 = await this.sleep(step1Delay * 1000, runId);
        if (!delayed1) return;
      }
      const ok = await this.runAppear(runId);
      if (!ok) return;

      if (this.configuration.step2.trigger === 'autoDelay') {
        const delayed = await this.sleep(this.configuration.step2.delaySeconds * 1000, runId);
        if (!delayed) return;
        await this.executeStep2AndAutoChain(runId);
      }
      return;
    }

    if (step === 1 && this.configuration.step2.trigger === source) {
      const runId = this.beginNewRun();
      await this.executeStep2AndAutoChain(runId);
      return;
    }

    if (step === 2 && this.configuration.step3.trigger === source) {
      const runId = this.beginNewRun();
      await this.executeStep3AndAutoChain(runId);
      return;
    }

    if (step === 3 && this.configuration.step4.trigger === source) {
      const runId = this.beginNewRun();
      await this.runStep4(runId);
    }
  }

  private async executeStep2AndAutoChain(runId: number): Promise<void> {
    const step2 = this.configuration.step2;
    const ok = await this.runMoveWithOptions(0, runId, {
      delaySeconds: 0,
      speedSeconds: step2.speedSeconds,
      transitionStyle: step2.transitionStyle,
      stepNumber: 2,
    });
    if (!ok) return;

    if (this.configuration.step3.trigger === 'autoDelay') {
      const delayed = await this.sleep(this.configuration.step3.delaySeconds * 1000, runId);
      if (!delayed) return;
      await this.executeStep3AndAutoChain(runId);
    }
  }

  private async executeStep3AndAutoChain(runId: number): Promise<void> {
    const step3 = this.configuration.step3;
    const destinations = this.configuration.destinationPositions;
    const targetIndex = destinations.length > 1 ? 1 : 0;

    if (destinations.length > 0) {
      const ok = await this.runMoveWithOptions(targetIndex, runId, {
        delaySeconds: 0,
        speedSeconds: step3.speedSeconds,
        transitionStyle: step3.transitionStyle,
        stepNumber: 3,
      });
      if (!ok) return;
    } else {
      this.setState({ currentStepNumber: 3 });
    }

    if (this.configuration.step4.trigger === 'autoDelay') {
      const delayed = await this.sleep(this.configuration.step4.delaySeconds * 1000, runId);
      if (!delayed) return;
      await this.runStep4(runId);
    }
  }

  private async runStep4(runId: number): Promise<boolean> {
    if (!this.isRunActive(runId)) return false;
    const step4 = this.configuration.step4;

    if (step4.mode === 'shrinkVanish') {
      return this.runVanishWithDuration(runId, step4.fadeDuration, 4);
    }

    const durationMs = Math.max(step4.fadeDuration, 0.05) * 1000;
    this.setState({
      isAnimating: true,
      currentStepNumber: 4,
    });

    if (step4.mode === 'cornerErase') {
      const startOpacity = this.state.currentOpacity;
      this.setState({
        stage: { type: 'vanishing' },
        eraseProgress: 0,
        vanishProgress: 0,
      });
      const completed = await this.animate(durationMs, runId, (progress) => {
        const eased = easeInOutCubic(progress);
        const tailFade = progress > 0.85 ? 1 - (progress - 0.85) / 0.15 : 1;
        this.setState({
          eraseProgress: eased,
          currentOpacity: startOpacity * Math.max(0, tailFade),
        });
      });
      if (!completed || !this.isRunActive(runId)) return false;
      this.setState({
        stage: { type: 'vanished' },
        currentOpacity: 0,
        eraseProgress: 1,
        isAnimating: false,
      });
      return true;
    }

    if (step4.mode === 'fadeOut') {
      const startOpacity = this.state.currentOpacity;
      this.setState({ stage: { type: 'vanishing' } });
      const completed = await this.animate(durationMs, runId, (progress) => {
        const eased = easeInCubic(progress);
        this.setState({
          currentOpacity: startOpacity * (1 - eased),
        });
      });
      if (!completed || !this.isRunActive(runId)) return false;
      this.setState({
        stage: { type: 'vanished' },
        currentOpacity: 0,
        isAnimating: false,
      });
      return true;
    }

    // step4.mode === 'fadeIn'
    const targetOpacity = this.configuration.opacity;
    this.setState({
      stage: { type: 'appearing' },
      currentOpacity: 0,
      currentScale: 1,
      vanishProgress: 0,
    });
    const completed = await this.animate(durationMs, runId, (progress) => {
      const eased = easeOutCubic(progress);
      this.setState({
        currentOpacity: targetOpacity * eased,
      });
    });
    if (!completed || !this.isRunActive(runId)) return false;
    this.setState({
      stage: { type: 'atDestination' },
      currentOpacity: targetOpacity,
      isAnimating: false,
    });
    return true;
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
      currentStepNumber: 0,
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
      currentStepNumber: 0,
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
    const speed = this.configuration.step1?.speedSeconds ?? this.configuration.appearDuration;
    const durationMs = Math.max(speed, 0.05) * 1000;

    this.setState({
      stage: { type: 'appearing' },
      isAnimating: true,
      currentOpacity: 0,
      currentScale: 0.88,
      vanishProgress: 0,
      eraseProgress: 0,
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
      currentStepNumber: 1,
      isAnimating: false,
    });
    return true;
  }

  private async runMove(waypointIndex: number, runId: number): Promise<boolean> {
    return this.runMoveWithOptions(waypointIndex, runId, {
      delaySeconds: this.configuration.moveDelay,
      speedSeconds: this.configuration.moveDuration,
      transitionStyle: this.configuration.transitionStyle,
      stepNumber: waypointIndex === 0 ? 2 : 3,
    });
  }

  private async runMoveWithOptions(
    waypointIndex: number,
    runId: number,
    options: {
      delaySeconds: number;
      speedSeconds: number;
      transitionStyle: 'move' | 'jump';
      stepNumber: 2 | 3;
    }
  ): Promise<boolean> {
    if (!this.isRunActive(runId)) return false;

    const destinations = this.configuration.destinationPositions;
    if (waypointIndex < 0 || waypointIndex >= destinations.length) {
      this.setState({
        stage: { type: 'atDestination' },
        currentStepNumber: options.stepNumber,
        isAnimating: false,
      });
      return true;
    }

    this.setState({
      stage: { type: 'moving', waypointIndex },
      currentWaypointIndex: waypointIndex,
      currentStepNumber: options.stepNumber,
      isAnimating: true,
    });

    if (options.delaySeconds > 0) {
      const delayOk = await this.sleep(options.delaySeconds * 1000, runId);
      if (!delayOk || !this.isRunActive(runId)) return false;
    }

    const startPos = { ...this.state.currentNormalizedPosition };
    const endPos = destinations[waypointIndex];
    const durationMs = Math.max(options.speedSeconds, 0.05) * 1000;

    this.setState({
      currentOpacity: this.configuration.opacity,
      currentScale: 1,
      vanishProgress: 0,
    });

    if (options.transitionStyle === 'jump') {
      const isLast = waypointIndex >= destinations.length - 1;
      this.setState({
        currentNormalizedPosition: { ...endPos },
        stage: isLast ? { type: 'atDestination' } : this.state.stage,
        currentStepNumber: options.stepNumber,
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
      currentStepNumber: options.stepNumber,
      isAnimating: false,
    });
    return true;
  }

  private async runVanish(runId: number): Promise<boolean> {
    return this.runVanishWithDuration(runId, this.configuration.vanishDuration, 4);
  }

  private async runVanishWithDuration(
    runId: number,
    durationSeconds: number,
    stepNumber: 0 | 1 | 2 | 3 | 4
  ): Promise<boolean> {
    if (!this.isRunActive(runId)) return false;

    const startOpacity = this.state.currentOpacity;
    const startScale = this.state.currentScale;
    const durationMs = Math.max(durationSeconds, 0.05) * 1000;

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
      currentStepNumber: stepNumber,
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
