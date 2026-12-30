import React, { useEffect, useRef, useState } from 'react';
import { renderXMarkFromConfig } from '../effects/xMarkRenderer';
import { AnimationStateSnapshot } from '../engine/animationEngine';
import {
  markPointSize,
  normalizedPointFromView,
  renderedImageRect,
  viewPointFromNormalized,
} from '../engine/coordinateMath';
import { CanvasContentMode, NormalizedPoint, XMarkConfig } from '../types/mirage';

interface ImageCanvasProps {
  imageSrc: string | null;
  contentMode: CanvasContentMode;
  xMarkConfig: XMarkConfig;
  animationState?: AnimationStateSnapshot;
  showWaypoints?: boolean;
  onTapNormalized?: (point: NormalizedPoint) => void;
  onDragWaypoint?: (waypointNumber: 1 | 2 | 3, point: NormalizedPoint) => void;
  className?: string;
}

export const ImageCanvas: React.FC<ImageCanvasProps> = ({
  imageSrc,
  contentMode,
  xMarkConfig,
  animationState,
  showWaypoints = false,
  onTapNormalized,
  onDragWaypoint,
  className,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingWaypointRef = useRef<1 | 2 | 3 | null>(null);
  const didDragRef = useRef<boolean>(false);

  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const [viewSize, setViewSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  useEffect(() => {
    if (!imageSrc) {
      setLoadedImage(null);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) {
        setLoadedImage(img);
      }
    };
    img.src = imageSrc;

    return () => {
      cancelled = true;
    };
  }, [imageSrc]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      setViewSize({ width: rect.width, height: rect.height });
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || viewSize.width <= 0 || viewSize.height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(viewSize.width * dpr);
    canvas.height = Math.round(viewSize.height * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, viewSize.width, viewSize.height);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, viewSize.width, viewSize.height);

    if (loadedImage && loadedImage.naturalWidth > 0 && loadedImage.naturalHeight > 0) {
      const rect = renderedImageRect(
        loadedImage.naturalWidth,
        loadedImage.naturalHeight,
        viewSize.width,
        viewSize.height,
        contentMode
      );

      ctx.drawImage(loadedImage, rect.x, rect.y, rect.width, rect.height);

      if (animationState && animationState.currentOpacity > 0.001) {
        const size = markPointSize(
          xMarkConfig.markSize,
          loadedImage.naturalWidth,
          loadedImage.naturalHeight,
          viewSize.width,
          viewSize.height,
          contentMode
        );
        const pos = viewPointFromNormalized(
          animationState.currentNormalizedPosition,
          loadedImage.naturalWidth,
          loadedImage.naturalHeight,
          viewSize.width,
          viewSize.height,
          contentMode
        );
        const blurPx =
          animationState.stage.type === 'vanishing'
            ? Math.max(0, 1 - animationState.currentScale) * 2.2
            : 0;

        renderXMarkFromConfig(
          ctx,
          xMarkConfig,
          pos.x,
          pos.y,
          size,
          animationState.currentOpacity,
          animationState.currentScale,
          blurPx,
          animationState.vanishProgress,
          animationState.eraseProgress
        );
      }

      if (showWaypoints) {
        const allPoints: Array<{ num: number; pt: { x: number; y: number }; isOrigin: boolean }> = [
          {
            num: 1,
            pt: viewPointFromNormalized(
              xMarkConfig.initialPosition,
              loadedImage.naturalWidth,
              loadedImage.naturalHeight,
              viewSize.width,
              viewSize.height,
              contentMode
            ),
            isOrigin: true,
          },
        ];

        xMarkConfig.destinationPositions.forEach((dest, idx) => {
          allPoints.push({
            num: idx + 2,
            pt: viewPointFromNormalized(
              dest,
              loadedImage.naturalWidth,
              loadedImage.naturalHeight,
              viewSize.width,
              viewSize.height,
              contentMode
            ),
            isOrigin: false,
          });
        });

        if (allPoints.length > 1) {
          ctx.save();
          ctx.strokeStyle = 'rgba(45, 212, 191, 0.78)';
          ctx.lineWidth = 1.75;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(allPoints[0].pt.x, allPoints[0].pt.y);
          for (let i = 1; i < allPoints.length; i++) {
            ctx.lineTo(allPoints[i].pt.x, allPoints[i].pt.y);
          }
          ctx.stroke();
          ctx.restore();
        }

        allPoints.forEach(({ num, pt, isOrigin }) => {
          ctx.save();
          ctx.fillStyle = isOrigin ? '#10b981' : '#e2e8f0';
          ctx.strokeStyle = '#050816';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#050816';
          ctx.font = 'bold 11px ui-monospace, Menlo, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(num), pt.x, pt.y + 0.5);
          ctx.restore();
        });
      }
    }

    ctx.restore();
  }, [loadedImage, viewSize, contentMode, xMarkConfig, animationState, showWaypoints]);

  const toNormalized = (clientX: number, clientY: number): NormalizedPoint | null => {
    if (!loadedImage || !canvasRef.current) return null;
    const bounds = canvasRef.current.getBoundingClientRect();
    return normalizedPointFromView(
      clientX - bounds.left,
      clientY - bounds.top,
      loadedImage.naturalWidth,
      loadedImage.naturalHeight,
      bounds.width,
      bounds.height,
      contentMode,
      true
    );
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!showWaypoints || !onDragWaypoint || !loadedImage || !canvasRef.current) return;
    const bounds = canvasRef.current.getBoundingClientRect();
    const vx = e.clientX - bounds.left;
    const vy = e.clientY - bounds.top;

    const candidates: Array<{ num: 1 | 2 | 3; norm: NormalizedPoint }> = [
      { num: 1, norm: xMarkConfig.initialPosition },
    ];
    if (xMarkConfig.destinationPositions[0]) {
      candidates.push({ num: 2, norm: xMarkConfig.destinationPositions[0] });
    }
    if (xMarkConfig.destinationPositions[1]) {
      candidates.push({ num: 3, norm: xMarkConfig.destinationPositions[1] });
    }

    for (const c of candidates) {
      const pt = viewPointFromNormalized(
        c.norm,
        loadedImage.naturalWidth,
        loadedImage.naturalHeight,
        bounds.width,
        bounds.height,
        contentMode
      );
      if (Math.hypot(vx - pt.x, vy - pt.y) <= 24) {
        draggingWaypointRef.current = c.num;
        didDragRef.current = false;
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wp = draggingWaypointRef.current;
    if (!wp || !onDragWaypoint) return;
    const norm = toNormalized(e.clientX, e.clientY);
    if (!norm) return;
    didDragRef.current = true;
    onDragWaypoint(wp, norm);
  };

  const handlePointerUp = () => {
    draggingWaypointRef.current = null;
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    if (!onTapNormalized) return;
    const normalized = toNormalized(e.clientX, e.clientY);
    if (normalized) {
      onTapNormalized(normalized);
    }
  };

  return (
    <div ref={containerRef} className={className} style={{ width: '100%', height: '100%' }}>
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onClick={handleClick}
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          touchAction: showWaypoints && onDragWaypoint ? 'none' : 'manipulation',
        }}
      />
    </div>
  );
};
