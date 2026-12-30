import { describe, expect, it } from 'vitest';
import { DEFAULT_XMARK_CONFIG, XMarkConfig } from '../../types/mirage';
import { AnimationEngine } from '../animationEngine';

function makeFastConfig(
  destinations = [
    { x: 0.3, y: 0.3 },
    { x: 0.7, y: 0.2 },
  ]
): XMarkConfig {
  return {
    ...DEFAULT_XMARK_CONFIG,
    initialPosition: { x: 0.5, y: 0.6 },
    destinationPositions: destinations,
    opacity: 0.85,
    appearDuration: 0.05,
    moveDuration: 0.05,
    moveDelay: 0,
    vanishDuration: 0.05,
  };
}

describe('AnimationEngine', () => {
  it('starts hidden at initialPosition with zero opacity', () => {
    const config = makeFastConfig();
    const engine = new AnimationEngine(config);
    const state = engine.getState();

    expect(state.stage).toEqual({ type: 'hidden' });
    expect(state.currentOpacity).toBe(0);
    expect(state.currentNormalizedPosition).toEqual(config.initialPosition);
    expect(state.isAnimating).toBe(false);
    engine.destroy();
  });

  it('transitions to atOrigin on appear()', async () => {
    const config = makeFastConfig();
    const engine = new AnimationEngine(config);

    await engine.appear();
    const state = engine.getState();

    expect(state.stage).toEqual({ type: 'atOrigin' });
    expect(state.currentOpacity).toBeCloseTo(config.opacity, 3);
    expect(state.currentScale).toBeCloseTo(1, 3);
    expect(state.isAnimating).toBe(false);
    engine.destroy();
  });

  it('traverses multiple waypoints via moveNext() to atDestination', async () => {
    const config = makeFastConfig();
    const engine = new AnimationEngine(config);

    await engine.appear();
    await engine.moveNext();

    let state = engine.getState();
    expect(state.currentWaypointIndex).toBe(0);
    expect(state.currentNormalizedPosition.x).toBeCloseTo(0.3, 3);
    expect(state.currentNormalizedPosition.y).toBeCloseTo(0.3, 3);

    await engine.moveNext();
    state = engine.getState();
    expect(state.stage).toEqual({ type: 'atDestination' });
    expect(state.currentWaypointIndex).toBe(1);
    expect(state.currentNormalizedPosition.x).toBeCloseTo(0.7, 3);
    expect(state.currentNormalizedPosition.y).toBeCloseTo(0.2, 3);
    engine.destroy();
  });

  it('vanishes and reappears both atCurrentPosition and at origin', async () => {
    const config = makeFastConfig();
    const engine = new AnimationEngine(config);

    await engine.appear();
    await engine.moveTo(1);
    expect(engine.getState().stage).toEqual({ type: 'atDestination' });

    await engine.vanish();
    let state = engine.getState();
    expect(state.stage).toEqual({ type: 'vanished' });
    expect(state.currentOpacity).toBe(0);
    expect(state.currentScale).toBeLessThan(0.5);

    await engine.reappear(true);
    state = engine.getState();
    expect(state.stage).toEqual({ type: 'atOrigin' });
    expect(state.currentOpacity).toBeCloseTo(config.opacity, 3);
    expect(state.currentNormalizedPosition.x).toBeCloseTo(0.7, 3);

    await engine.reappear(false);
    state = engine.getState();
    expect(state.currentNormalizedPosition).toEqual(config.initialPosition);
    engine.destroy();
  });

  it('replays full routine with and without autoVanish', async () => {
    const config = makeFastConfig([{ x: 0.25, y: 0.25 }]);
    const engine = new AnimationEngine(config);

    await engine.replay(false);
    expect(engine.getState().stage).toEqual({ type: 'atDestination' });
    expect(engine.getState().currentNormalizedPosition.x).toBeCloseTo(0.25, 3);

    await engine.replay(true);
    expect(engine.getState().stage).toEqual({ type: 'vanished' });
    expect(engine.getState().currentOpacity).toBe(0);
    engine.destroy();
  });

  it('resets immediately to hidden at initialPosition', async () => {
    const config = makeFastConfig();
    const engine = new AnimationEngine(config);

    await engine.appear();
    engine.reset();

    const state = engine.getState();
    expect(state.stage).toEqual({ type: 'hidden' });
    expect(state.currentOpacity).toBe(0);
    expect(state.currentScale).toBe(1);
    expect(state.vanishProgress).toBe(0);
    expect(state.currentNormalizedPosition).toEqual(config.initialPosition);
    expect(state.isAnimating).toBe(false);
    engine.destroy();
  });

  it('tracks vanishProgress from 0 to 1 and resets on reappear', async () => {
    const config = makeFastConfig([{ x: 0.3, y: 0.3 }]);
    const engine = new AnimationEngine(config);

    await engine.appear();
    expect(engine.getState().vanishProgress).toBe(0);

    await engine.vanish();
    const vanished = engine.getState();
    expect(vanished.stage).toEqual({ type: 'vanished' });
    expect(vanished.vanishProgress).toBe(1);
    expect(vanished.currentScale).toBeCloseTo(0.04, 3);
    expect(vanished.currentOpacity).toBe(0);

    await engine.reappear();
    expect(engine.getState().vanishProgress).toBe(0);
    expect(engine.getState().currentScale).toBeCloseTo(1, 3);
    engine.destroy();
  });

  it('snaps directly to destination in jump transitionStyle', async () => {
    const config: XMarkConfig = {
      ...makeFastConfig([{ x: 0.2, y: 0.8 }]),
      transitionStyle: 'jump',
      moveDuration: 1.5,
    };
    const engine = new AnimationEngine(config);
    const positions: number[] = [];
    const unsubscribe = engine.subscribe((s) => {
      if (s.stage.type === 'atDestination') {
        positions.push(s.currentNormalizedPosition.x);
      }
    });

    await engine.appear();
    const start = Date.now();
    await engine.moveNext();
    const elapsed = Date.now() - start;

    expect(elapsed).toBeLessThan(200);
    expect(engine.getState().stage).toEqual({ type: 'atDestination' });
    expect(engine.getState().currentNormalizedPosition).toEqual({ x: 0.2, y: 0.8 });
    expect(positions).toContain(0.2);

    unsubscribe();
    engine.destroy();
  });

  it('supports stepForward() in manualStep, hybrid, and autoDelay modes', async () => {
    // 1. manualStep
    const manualEngine = new AnimationEngine({
      ...makeFastConfig([
        { x: 0.2, y: 0.2 },
        { x: 0.8, y: 0.8 },
      ]),
      triggerMode: 'manualStep',
    });
    await manualEngine.stepForward();
    expect(manualEngine.getState().stage).toEqual({ type: 'atOrigin' });
    await manualEngine.stepForward();
    expect(manualEngine.getState().currentNormalizedPosition).toEqual({ x: 0.2, y: 0.2 });
    await manualEngine.stepForward();
    expect(manualEngine.getState().stage).toEqual({ type: 'atDestination' });
    await manualEngine.stepForward();
    expect(manualEngine.getState().stage).toEqual({ type: 'vanished' });
    manualEngine.destroy();

    // 2. hybrid
    const hybridEngine = new AnimationEngine({
      ...makeFastConfig([
        { x: 0.2, y: 0.2 },
        { x: 0.8, y: 0.8 },
      ]),
      triggerMode: 'hybrid',
    });
    await hybridEngine.stepForward();
    expect(hybridEngine.getState().stage).toEqual({ type: 'atOrigin' });
    await hybridEngine.stepForward();
    expect(hybridEngine.getState().stage).toEqual({ type: 'vanished' });
    expect(hybridEngine.getState().currentNormalizedPosition).toEqual({ x: 0.8, y: 0.8 });
    hybridEngine.destroy();

    // 3. autoDelay
    const autoEngine = new AnimationEngine({
      ...makeFastConfig([{ x: 0.4, y: 0.4 }]),
      triggerMode: 'autoDelay',
    });
    await autoEngine.stepForward();
    expect(autoEngine.getState().stage).toEqual({ type: 'vanished' });
    expect(autoEngine.getState().currentNormalizedPosition).toEqual({ x: 0.4, y: 0.4 });
    autoEngine.destroy();
  });

  it('executes 4-step routine via handleTouchTrigger and handleRemoteTrigger with autoDelay chaining', async () => {
    const config: XMarkConfig = {
      ...makeFastConfig([
        { x: 0.36, y: 0.42 },
        { x: 0.62, y: 0.34 },
      ]),
      step2: { trigger: 'touch', delaySeconds: 0.02, speedSeconds: 0.05, transitionStyle: 'move' },
      step3: { trigger: 'autoDelay', delaySeconds: 0.02, speedSeconds: 0.05, transitionStyle: 'jump' },
      step4: { trigger: 'remote', delaySeconds: 0.02, fadeDuration: 0.05, mode: 'shrinkVanish' },
    };
    const engine = new AnimationEngine(config);

    expect(engine.getState().currentStepNumber).toBe(0);

    // Step 1: Touch at hidden -> appears at origin (step 1)
    await engine.handleTouchTrigger();
    expect(engine.getState().currentStepNumber).toBe(1);
    expect(engine.getState().stage).toEqual({ type: 'atOrigin' });

    // Non-matching remote trigger at step 1 should NOT advance step 2 (which requires 'touch')
    await engine.handleRemoteTrigger();
    expect(engine.getState().currentStepNumber).toBe(1);

    // Step 2: Touch triggers Step 2 -> autoDelay chains Step 3 (jump) -> stops at step 3 waiting for remote
    await engine.handleTouchTrigger();
    expect(engine.getState().currentStepNumber).toBe(3);
    expect(engine.getState().currentNormalizedPosition).toEqual({ x: 0.62, y: 0.34 });

    // Non-matching touch trigger at step 3 should NOT advance step 4 (which requires 'remote')
    await engine.handleTouchTrigger();
    expect(engine.getState().currentStepNumber).toBe(3);

    // Step 4: Remote triggers shrinkVanish -> step 4 vanished
    await engine.handleRemoteTrigger();
    expect(engine.getState().currentStepNumber).toBe(4);
    expect(engine.getState().stage).toEqual({ type: 'vanished' });
    expect(engine.getState().vanishProgress).toBe(1);
    engine.destroy();
  });

  it('supports step4 fadeOut and fadeIn modes', async () => {
    const fadeOutEngine = new AnimationEngine({
      ...makeFastConfig([
        { x: 0.3, y: 0.3 },
        { x: 0.7, y: 0.7 },
      ]),
      step2: { trigger: 'autoDelay', delaySeconds: 0.01, speedSeconds: 0.05, transitionStyle: 'jump' },
      step3: { trigger: 'autoDelay', delaySeconds: 0.01, speedSeconds: 0.05, transitionStyle: 'jump' },
      step4: { trigger: 'touch', delaySeconds: 0.01, fadeDuration: 0.05, mode: 'fadeOut' },
    });

    await fadeOutEngine.handleTouchTrigger();
    expect(fadeOutEngine.getState().currentStepNumber).toBe(3);
    await fadeOutEngine.handleTouchTrigger();
    expect(fadeOutEngine.getState().currentStepNumber).toBe(4);
    expect(fadeOutEngine.getState().stage).toEqual({ type: 'vanished' });
    expect(fadeOutEngine.getState().currentScale).toBe(1);
    fadeOutEngine.destroy();

    const fadeInEngine = new AnimationEngine({
      ...makeFastConfig([
        { x: 0.3, y: 0.3 },
        { x: 0.7, y: 0.7 },
      ]),
      step2: { trigger: 'autoDelay', delaySeconds: 0.01, speedSeconds: 0.05, transitionStyle: 'jump' },
      step3: { trigger: 'autoDelay', delaySeconds: 0.01, speedSeconds: 0.05, transitionStyle: 'jump' },
      step4: { trigger: 'touch', delaySeconds: 0.01, fadeDuration: 0.05, mode: 'fadeIn' },
    });

    await fadeInEngine.handleTouchTrigger();
    expect(fadeInEngine.getState().currentStepNumber).toBe(3);
    await fadeInEngine.handleTouchTrigger();
    expect(fadeInEngine.getState().currentStepNumber).toBe(4);
    expect(fadeInEngine.getState().stage).toEqual({ type: 'atDestination' });
    expect(fadeInEngine.getState().currentOpacity).toBeCloseTo(0.85, 3);
    fadeInEngine.destroy();
  });

  it('waits for step1.delaySeconds before revealing at origin', async () => {
    const engine = new AnimationEngine({
      ...makeFastConfig([{ x: 0.4, y: 0.4 }]),
      step1: { trigger: 'touch', delaySeconds: 0.06, speedSeconds: 0.05 },
      step2: { trigger: 'touch', delaySeconds: 0, speedSeconds: 0.05, transitionStyle: 'move' },
    });

    const start = Date.now();
    await engine.handleTouchTrigger();
    const elapsed = Date.now() - start;

    expect(elapsed).toBeGreaterThanOrEqual(50);
    expect(engine.getState().currentStepNumber).toBe(1);
    expect(engine.getState().stage).toEqual({ type: 'atOrigin' });
    engine.destroy();
  });

  it('supports step4 cornerErase mode with eraseProgress 0 to 1', async () => {
    const engine = new AnimationEngine({
      ...makeFastConfig([
        { x: 0.3, y: 0.3 },
        { x: 0.7, y: 0.7 },
      ]),
      step2: { trigger: 'autoDelay', delaySeconds: 0.01, speedSeconds: 0.05, transitionStyle: 'jump' },
      step3: { trigger: 'autoDelay', delaySeconds: 0.01, speedSeconds: 0.05, transitionStyle: 'jump' },
      step4: { trigger: 'touch', delaySeconds: 0.01, fadeDuration: 0.05, mode: 'cornerErase' },
    });

    await engine.handleTouchTrigger();
    expect(engine.getState().currentStepNumber).toBe(3);
    expect(engine.getState().eraseProgress).toBe(0);

    await engine.handleTouchTrigger();
    expect(engine.getState().currentStepNumber).toBe(4);
    expect(engine.getState().stage).toEqual({ type: 'vanished' });
    expect(engine.getState().eraseProgress).toBe(1);
    expect(engine.getState().currentOpacity).toBe(0);
    engine.destroy();
  });
});
