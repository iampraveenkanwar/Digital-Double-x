import { describe, expect, it } from 'vitest';
import {
  clampNormalized,
  distance,
  easeInCubic,
  easeInOutCubic,
  easeOutCubic,
  interpolatePoint,
  interpolateWaypoints,
  lerp,
  markPointSize,
  normalizedPointFromView,
  renderedImageRect,
  viewPointFromNormalized,
} from '../coordinateMath';

describe('coordinateMath', () => {
  describe('renderedImageRect', () => {
    it('preserves aspect ratio for landscape image in portrait view (fit)', () => {
      const rect = renderedImageRect(4000, 2000, 390, 844, 'fit');
      expect(rect.width).toBeCloseTo(390, 4);
      expect(rect.height).toBeCloseTo(195, 4);
      expect(rect.x).toBeCloseTo(0, 4);
      expect(rect.y).toBeCloseTo((844 - 195) / 2, 4);
    });

    it('preserves aspect ratio for portrait image in landscape view (fit)', () => {
      const rect = renderedImageRect(1500, 3000, 844, 390, 'fit');
      expect(rect.height).toBeCloseTo(390, 4);
      expect(rect.width).toBeCloseTo(195, 4);
      expect(rect.y).toBeCloseTo(0, 4);
      expect(rect.x).toBeCloseTo((844 - 195) / 2, 4);
    });

    it('fills view while preserving aspect ratio (fill)', () => {
      const rect = renderedImageRect(4000, 2000, 400, 800, 'fill');
      expect(rect.height).toBeCloseTo(800, 4);
      expect(rect.width).toBeCloseTo(1600, 4);
      expect(rect.x).toBeCloseTo(-600, 4);
      expect(rect.y).toBeCloseTo(0, 4);
    });

    it('returns zero rect when any dimension is non-positive', () => {
      expect(renderedImageRect(0, 100, 390, 844, 'fit')).toEqual({
        x: 0,
        y: 0,
        width: 0,
        height: 0,
      });
      expect(renderedImageRect(100, 100, 0, 844, 'fit')).toEqual({
        x: 0,
        y: 0,
        width: 0,
        height: 0,
      });
    });
  });

  describe('round-trip normalized <-> view mapping', () => {
    it('round-trips portrait coordinates accurately', () => {
      const samples = [
        { x: 0, y: 0 },
        { x: 0.25, y: 0.63 },
        { x: 0.5, y: 0.5 },
        { x: 0.87, y: 0.14 },
        { x: 1, y: 1 },
      ];

      for (const original of samples) {
        const viewPt = viewPointFromNormalized(original, 3024, 4032, 393, 852, 'fit');
        const roundTrip = normalizedPointFromView(
          viewPt.x,
          viewPt.y,
          3024,
          4032,
          393,
          852,
          'fit'
        );
        expect(roundTrip.x).toBeCloseTo(original.x, 4);
        expect(roundTrip.y).toBeCloseTo(original.y, 4);
      }
    });

    it('clamps out-of-bounds taps when clamp=true and preserves raw when clamp=false', () => {
      const clamped = normalizedPointFromView(200, 10, 4000, 2000, 400, 800, 'fit', true);
      expect(clamped.x).toBeCloseTo(0.5, 4);
      expect(clamped.y).toBeCloseTo(0, 4);

      const unclamped = normalizedPointFromView(200, 10, 4000, 2000, 400, 800, 'fit', false);
      expect(unclamped.y).toBeLessThan(0);
    });

    it('scales markPointSize by shorter rendered image side', () => {
      const size = markPointSize(0.1, 2000, 4000, 400, 800, 'fit');
      expect(size).toBeCloseTo(40, 4);
    });
  });

  describe('interpolation & easing', () => {
    it('clamps normalized points and interpolates linearly', () => {
      expect(clampNormalized({ x: -0.4, y: 1.8 })).toEqual({ x: 0, y: 1 });
      expect(lerp(10, 20, 0.25)).toBeCloseTo(12.5, 4);
      expect(interpolatePoint({ x: 0, y: 0 }, { x: 1, y: 0.5 }, 0.5)).toEqual({
        x: 0.5,
        y: 0.25,
      });
      expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBeCloseTo(5, 4);
    });

    it('interpolates multi-waypoint paths', () => {
      const waypoints = [
        { x: 0, y: 0 },
        { x: 0.5, y: 0 },
        { x: 0.5, y: 1 },
      ];
      expect(interpolateWaypoints(waypoints, 0)).toEqual({ x: 0, y: 0 });
      expect(interpolateWaypoints(waypoints, 0.5)).toEqual({ x: 0.5, y: 0 });
      expect(interpolateWaypoints(waypoints, 1)).toEqual({ x: 0.5, y: 1 });
    });

    it('satisfies cubic easing boundary values', () => {
      expect(easeInOutCubic(0)).toBe(0);
      expect(easeInOutCubic(0.5)).toBeCloseTo(0.5, 4);
      expect(easeInOutCubic(1)).toBe(1);

      expect(easeOutCubic(0)).toBe(0);
      expect(easeOutCubic(1)).toBe(1);
      expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);

      expect(easeInCubic(0)).toBe(0);
      expect(easeInCubic(1)).toBe(1);
      expect(easeInCubic(0.5)).toBeLessThan(0.5);
    });
  });
});
