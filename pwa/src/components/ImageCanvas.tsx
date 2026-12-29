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
  className?: string;
}

export const ImageCanvas: React.FC<ImageCanvasProps> = ({
  imageSrc,
  contentMode,
  xMarkConfig,
  animationState,
  showWaypoints = false,
  onTapNormalized,
  className,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const [viewSize, setViewSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  // Load HTMLImageElement when imageSrc changes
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

  // Observe container dimensions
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

  // Render image + overlay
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

      // Live X-Mark overlay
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
          animationState.vanishProgress
        );
      }

      // Waypoint pins in configuration / performer placement mode
      if (showWaypoints) {
        const originPt = viewPointFromNormalized(
          xMarkConfig.initialPosition,
          loadedImage.naturalWidth,
          loadedImage.naturalHeight,
          viewSize.width,
          viewSize.height,
          contentMode
        );

        if (xMarkConfig.destinationPositions.length > 0) {
          ctx.save();
          ctx.strokeStyle = 'rgba(184, 163, 122, 0.75)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(originPt.x, originPt.y);
          for (const dest of xMarkConfig.destinationPositions) {
            const pt = viewPointFromNormalized(
              dest,
              loadedImage.naturalWidth,
              loadedImage.naturalHeight,
              viewSize.width,
              viewSize.height,
              contentMode
            );
            ctx.lineTo(pt.x, pt.y);
          }
          ctx.stroke();
          ctx.restore();
        }

        // Origin ring
        ctx.save();
        ctx.fillStyle = 'rgba(7, 7, 9, 0.8)';
        ctx.strokeStyle = '#b8a37a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(originPt.x, originPt.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // Destination badges
        xMarkConfig.destinationPositions.forEach((dest, idx) => {
          const pt = viewPointFromNormalized(
            dest,
            loadedImage.naturalWidth,
            loadedImage.naturalHeight,
            viewSize.width,
            viewSize.height,
            contentMode
          );
          ctx.save();
          ctx.fillStyle = '#c8ccd4';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#070709';
          ctx.font = 'bold 9px ui-monospace, Menlo, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(idx + 1), pt.x, pt.y + 0.5);
          ctx.restore();
        });
      }
    }

    ctx.restore();
  }, [loadedImage, viewSize, contentMode, xMarkConfig, animationState, showWaypoints]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onTapNormalized || !loadedImage || !canvasRef.current) return;
    const bounds = canvasRef.current.getBoundingClientRect();
    const viewX = e.clientX - bounds.left;
    const viewY = e.clientY - bounds.top;

    const normalized = normalizedPointFromView(
      viewX,
      viewY,
      loadedImage.naturalWidth,
      loadedImage.naturalHeight,
      bounds.width,
      bounds.height,
      contentMode,
      true
    );
    onTapNormalized(normalized);
  };

  return (
    <div ref={containerRef} className={className} style={{ width: '100%', height: '100%' }}>
      <canvas
        ref={canvasRef}
        onClick={handleClick}
        style={{ width: '100%', height: '100%', display: 'block' }}
      />
    </div>
  );
};
