import { CanvasContentMode, NormalizedPoint } from '../types/mirage';

export interface ImageRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Computes the rendered rectangle of an image inside `viewWidth x viewHeight`
 * for the given `contentMode`, preserving the original aspect ratio.
 */
export function renderedImageRect(
  imageWidth: number,
  imageHeight: number,
  viewWidth: number,
  viewHeight: number,
  contentMode: CanvasContentMode = 'fit'
): ImageRect {
  if (imageWidth <= 0 || imageHeight <= 0 || viewWidth <= 0 || viewHeight <= 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }

  const widthRatio = viewWidth / imageWidth;
  const heightRatio = viewHeight / imageHeight;
  const scale = contentMode === 'fit'
    ? Math.min(widthRatio, heightRatio)
    : Math.max(widthRatio, heightRatio);

  const width = imageWidth * scale;
  const height = imageHeight * scale;
  const x = (viewWidth - width) * 0.5;
  const y = (viewHeight - height) * 0.5;

  return { x, y, width, height };
}

/**
 * Maps a normalized image coordinate (0.0...1.0) to view coordinates.
 */
export function viewPointFromNormalized(
  normalized: NormalizedPoint,
  imageWidth: number,
  imageHeight: number,
  viewWidth: number,
  viewHeight: number,
  contentMode: CanvasContentMode = 'fit'
): { x: number; y: number } {
  const rect = renderedImageRect(imageWidth, imageHeight, viewWidth, viewHeight, contentMode);
  if (rect.width <= 0 || rect.height <= 0) {
    return { x: viewWidth * 0.5, y: viewHeight * 0.5 };
  }
  return {
    x: rect.x + normalized.x * rect.width,
    y: rect.y + normalized.y * rect.height,
  };
}

/**
 * Reverse-maps a view coordinate (e.g., from a tap/pointer event) to normalized image coordinates (0.0...1.0).
 */
export function normalizedPointFromView(
  viewX: number,
  viewY: number,
  imageWidth: number,
  imageHeight: number,
  viewWidth: number,
  viewHeight: number,
  contentMode: CanvasContentMode = 'fit',
  clamp: boolean = true
): NormalizedPoint {
  const rect = renderedImageRect(imageWidth, imageHeight, viewWidth, viewHeight, contentMode);
  if (rect.width <= 0 || rect.height <= 0) {
    return { x: 0.5, y: 0.5 };
  }

  const raw: NormalizedPoint = {
    x: (viewX - rect.x) / rect.width,
    y: (viewY - rect.y) / rect.height,
  };
  return clamp ? clampNormalized(raw) : raw;
}

/**
 * Computes the rendered mark size in CSS/canvas points from a normalized fraction
 * of the rendered image's shorter side.
 */
export function markPointSize(
  normalizedFraction: number,
  imageWidth: number,
  imageHeight: number,
  viewWidth: number,
  viewHeight: number,
  contentMode: CanvasContentMode = 'fit'
): number {
  const rect = renderedImageRect(imageWidth, imageHeight, viewWidth, viewHeight, contentMode);
  const shorterSide = Math.min(rect.width, rect.height);
  if (shorterSide <= 0) return 0;
  return shorterSide * Math.max(normalizedFraction, 0);
}

/**
 * Clamps a point to normalized `[0.0, 1.0]` bounds in both axes.
 */
export function clampNormalized(point: NormalizedPoint): NormalizedPoint {
  return {
    x: Math.min(Math.max(point.x, 0), 1),
    y: Math.min(Math.max(point.y, 0), 1),
  };
}

/**
 * Linear interpolation between two scalars.
 */
export function lerp(a: number, b: number, t: number): number {
  const clamped = Math.min(Math.max(t, 0), 1);
  return a + (b - a) * clamped;
}

/**
 * Linear interpolation between two normalized points.
 */
export function interpolatePoint(
  start: NormalizedPoint,
  end: NormalizedPoint,
  progress: number
): NormalizedPoint {
  return {
    x: lerp(start.x, end.x, progress),
    y: lerp(start.y, end.y, progress),
  };
}

/**
 * Euclidean distance between two points.
 */
export function distance(a: NormalizedPoint, b: NormalizedPoint): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Interpolates along a multi-waypoint path by uniform segment parameterization (`progress` in `0...1`).
 */
export function interpolateWaypoints(
  waypoints: NormalizedPoint[],
  progress: number
): NormalizedPoint {
  if (waypoints.length === 0) return { x: 0.5, y: 0.5 };
  if (waypoints.length === 1) return waypoints[0];

  const clamped = Math.min(Math.max(progress, 0), 1);
  if (clamped <= 0) return waypoints[0];
  if (clamped >= 1) return waypoints[waypoints.length - 1];

  const segmentCount = waypoints.length - 1;
  const scaled = clamped * segmentCount;
  const segmentIndex = Math.min(Math.floor(scaled), waypoints.length - 2);
  const localProgress = scaled - segmentIndex;

  return interpolatePoint(waypoints[segmentIndex], waypoints[segmentIndex + 1], localProgress);
}

/**
 * Smooth cubic ease-in-out curve for organic motion.
 */
export function easeInOutCubic(t: number): number {
  const x = Math.min(Math.max(t, 0), 1);
  return x < 0.5
    ? 4 * x * x * x
    : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Cubic ease-out curve for natural settling.
 */
export function easeOutCubic(t: number): number {
  const x = Math.min(Math.max(t, 0), 1);
  return 1 - Math.pow(1 - x, 3);
}

/**
 * Cubic ease-in curve for gentle acceleration or vanishing.
 */
export function easeInCubic(t: number): number {
  const x = Math.min(Math.max(t, 0), 1);
  return x * x * x;
}
