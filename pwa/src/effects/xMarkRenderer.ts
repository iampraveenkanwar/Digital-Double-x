import { NormalizedPoint, XMarkConfig } from '../types/mirage';

export interface XMarkRenderOptions {
  centerX: number;
  centerY: number;
  size: number;
  strokeWidth: number;
  opacity: number;
  colorHex: string;
  irregularity: number;
  seed: number;
  blendIntensity: number;
  rotationDegrees?: number;
  scale?: number;
  vanishBlurPx?: number;
  vanishProgress?: number;
  eraseProgress?: number;
}

export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

/**
 * Deterministic Mulberry32 PRNG so hand-drawn jitter stays identical across animation frames.
 */
class SeededRng {
  private state: number;

  constructor(seed: number) {
    this.state = (seed >>> 0) || 0x9e3779b9;
  }

  public next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Deterministic value in [-1, 1]. */
  public nextSigned(): number {
    return this.next() * 2 - 1;
  }
}

export function parseHexColor(hex: string): RgbaColor {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return {
      r: parseInt(cleaned.slice(0, 2), 16),
      g: parseInt(cleaned.slice(2, 4), 16),
      b: parseInt(cleaned.slice(4, 6), 16),
      a: 1,
    };
  }
  if (/^[0-9a-fA-F]{8}$/.test(cleaned)) {
    return {
      r: parseInt(cleaned.slice(0, 2), 16),
      g: parseInt(cleaned.slice(2, 4), 16),
      b: parseInt(cleaned.slice(4, 6), 16),
      a: parseInt(cleaned.slice(6, 8), 16) / 255,
    };
  }
  return { r: 26, g: 22, b: 21, a: 1 };
}

function quadraticBezier(
  p0: NormalizedPoint,
  p1: NormalizedPoint,
  p2: NormalizedPoint,
  t: number
): NormalizedPoint {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  return {
    x: uu * p0.x + 2 * u * t * p1.x + tt * p2.x,
    y: uu * p0.y + 2 * u * t * p1.y + tt * p2.y,
  };
}

function buildTaperedStrokePolygon(
  size: number,
  strokeIndex: number,
  strokeWidth: number,
  irregularity: number,
  seed: number,
  eraseProgress: number = 0
): NormalizedPoint[] {
  const rng = new SeededRng((seed >>> 0) + strokeIndex * 7919 + 131);
  const irr = Math.min(Math.max(irregularity, 0), 1);
  const half = size * 0.5;
  const inset = size * 0.14;
  const minCoord = -half + inset;
  const maxCoord = half - inset;
  const jitterScale = size * 0.075 * irr;

  const rawStart: NormalizedPoint =
    strokeIndex === 0
      ? {
          x: minCoord + rng.nextSigned() * jitterScale,
          y: minCoord + rng.nextSigned() * jitterScale,
        }
      : {
          x: maxCoord + rng.nextSigned() * jitterScale,
          y: minCoord + rng.nextSigned() * jitterScale,
        };

  const rawEnd: NormalizedPoint =
    strokeIndex === 0
      ? {
          x: maxCoord + rng.nextSigned() * jitterScale,
          y: maxCoord + rng.nextSigned() * jitterScale,
        }
      : {
          x: minCoord + rng.nextSigned() * jitterScale,
          y: maxCoord + rng.nextSigned() * jitterScale,
        };

  const mid: NormalizedPoint = {
    x: (rawStart.x + rawEnd.x) * 0.5,
    y: (rawStart.y + rawEnd.y) * 0.5,
  };

  const dx = rawEnd.x - rawStart.x;
  const dy = rawEnd.y - rawStart.y;
  const length = Math.max(Math.hypot(dx, dy), 1);
  const perp: NormalizedPoint = { x: -dy / length, y: dx / length };

  const bowAmount = (0.04 + 0.08 * irr) * length * rng.nextSigned();
  const control: NormalizedPoint = {
    x: mid.x + perp.x * bowAmount,
    y: mid.y + perp.y * bowAmount,
  };

  const sampleCount = 24;
  const centerPoints: NormalizedPoint[] = [];

  for (let i = 0; i <= sampleCount; i++) {
    const t = i / sampleCount;
    const base = quadraticBezier(rawStart, control, rawEnd, t);
    const envelope = Math.sin(t * Math.PI);
    const microJitter = rng.nextSigned() * strokeWidth * 0.22 * irr * envelope;
    centerPoints.push({
      x: base.x + perp.x * microJitter,
      y: base.y + perp.y * microJitter,
    });
  }

  const clampedErase = Math.min(Math.max(eraseProgress, 0), 1);
  if (clampedErase >= 0.995) {
    return [];
  }

  const startIdx = Math.floor(centerPoints.length * 0.5 * clampedErase);
  const endIdx = Math.max(
    startIdx + 2,
    Math.ceil(centerPoints.length * (1 - 0.5 * clampedErase))
  );
  const visibleCenterPoints = centerPoints.slice(startIdx, Math.min(endIdx, centerPoints.length));
  if (visibleCenterPoints.length < 2) {
    return [];
  }

  const leftEdge: NormalizedPoint[] = [];
  const rightEdge: NormalizedPoint[] = [];

  for (let i = 0; i < visibleCenterPoints.length; i++) {
    const origIdx = startIdx + i;
    const t = origIdx / sampleCount;
    const prev = visibleCenterPoints[Math.max(i - 1, 0)];
    const next = visibleCenterPoints[Math.min(i + 1, visibleCenterPoints.length - 1)];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const tLen = Math.max(Math.hypot(tx, ty), 0.001);
    const normalX = -ty / tLen;
    const normalY = tx / tLen;

    const tipTaper = Math.pow(Math.sin(t * Math.PI), 0.42);
    const pressureJitter = 1 + rng.nextSigned() * 0.14 * irr;
    const halfWidth = Math.max(0.35, strokeWidth * 0.5 * (0.28 + 0.72 * tipTaper) * pressureJitter);

    const c = visibleCenterPoints[i];
    leftEdge.push({ x: c.x + normalX * halfWidth, y: c.y + normalY * halfWidth });
    rightEdge.push({ x: c.x - normalX * halfWidth, y: c.y - normalY * halfWidth });
  }

  return [...leftEdge, ...rightEdge.reverse()];
}

function tracePolygon(ctx: CanvasRenderingContext2D, points: NormalizedPoint[]): void {
  if (points.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  ctx.closePath();
}

/**
 * Draws a realistic hand-drawn 'X' mark onto a 2D canvas with organic tapered
 * strokes, deterministic irregularity, and skin-blending composite modes.
 */
export function renderXMark(
  ctx: CanvasRenderingContext2D,
  options: XMarkRenderOptions
): void {
  const clampedOpacity = Math.min(Math.max(options.opacity, 0), 1);
  const scale = options.scale ?? 1;
  if (clampedOpacity <= 0.001 || options.size <= 0 || scale <= 0.001) {
    return;
  }

  const clampedBlend = Math.min(Math.max(options.blendIntensity, 0), 1);
  const referenceSize = 56;
  const strokeScale = Math.max(0.45, options.size / referenceSize);
  const scaledStroke = Math.max(options.strokeWidth, 1) * strokeScale;

  const eraseProgress = options.eraseProgress ?? 0;
  const strokeOne = buildTaperedStrokePolygon(
    options.size,
    0,
    scaledStroke,
    options.irregularity,
    options.seed,
    eraseProgress
  );
  const strokeTwo = buildTaperedStrokePolygon(
    options.size,
    1,
    scaledStroke,
    options.irregularity,
    options.seed,
    eraseProgress
  );

  const rgba = parseHexColor(options.colorHex);
  const rotationRad = ((options.rotationDegrees ?? 0) * Math.PI) / 180;

  ctx.save();
  ctx.translate(options.centerX, options.centerY);
  if (rotationRad !== 0) {
    ctx.rotate(rotationRad);
  }
  if (scale !== 1) {
    ctx.scale(scale, scale);
  }

  if (options.vanishBlurPx && options.vanishBlurPx > 0.05 && 'filter' in ctx) {
    ctx.filter = `blur(${options.vanishBlurPx.toFixed(2)}px)`;
  }

  const vanishT = Math.min(Math.max(options.vanishProgress ?? (scale < 0.85 ? (1 - scale) / 0.96 : 0), 0), 1);
  const strokeAlphaFactor = Math.max(0, 1 - vanishT * 0.85);

  // 1. Subtle skin-bleed under-stroke
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = clampedOpacity * strokeAlphaFactor * 0.22 * clampedBlend * rgba.a;
  ctx.fillStyle = `rgb(${rgba.r}, ${rgba.g}, ${rgba.b})`;
  tracePolygon(ctx, strokeOne);
  ctx.fill();
  tracePolygon(ctx, strokeTwo);
  ctx.fill();

  // 2. Primary hand-drawn ink strokes
  ctx.globalCompositeOperation = clampedBlend > 0.15 ? 'multiply' : 'source-over';
  ctx.globalAlpha = clampedOpacity * strokeAlphaFactor * rgba.a;
  tracePolygon(ctx, strokeOne);
  ctx.fill();
  tracePolygon(ctx, strokeTwo);
  ctx.fill();

  // 3. Subtle inner pigment depth
  if (clampedBlend > 0.25) {
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = clampedOpacity * strokeAlphaFactor * 0.18 * clampedBlend * rgba.a;
    tracePolygon(ctx, strokeOne);
    ctx.fill();
    tracePolygon(ctx, strokeTwo);
    ctx.fill();
  }

  // 4. Shrinking circular ink dot during vanish
  if (vanishT > 0.01) {
    const dotRadius = Math.max(1.2, options.size * 0.22 * (1 - vanishT * 0.65));
    ctx.globalCompositeOperation = clampedBlend > 0.15 ? 'multiply' : 'source-over';
    ctx.globalAlpha = clampedOpacity * Math.min(1, vanishT * 1.4) * rgba.a;
    ctx.beginPath();
    ctx.arc(0, 0, dotRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function renderXMarkFromConfig(
  ctx: CanvasRenderingContext2D,
  config: XMarkConfig,
  centerX: number,
  centerY: number,
  size: number,
  opacity: number,
  scale: number,
  vanishBlurPx: number = 0,
  vanishProgress: number = 0,
  eraseProgress: number = 0
): void {
  renderXMark(ctx, {
    centerX,
    centerY,
    size,
    strokeWidth: config.strokeWidth,
    opacity,
    colorHex: config.colorHex,
    irregularity: config.irregularity,
    seed: config.seed,
    blendIntensity: config.blendIntensity,
    rotationDegrees: config.rotationDegrees,
    scale,
    vanishBlurPx,
    vanishProgress,
    eraseProgress,
  });
}
