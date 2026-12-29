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
});
