import React, { useRef } from 'react';

interface StealthExitHandlers {
  onTouchStart: (e: React.TouchEvent) => void;
  onTouchMove: (e: React.TouchEvent) => void;
  onTouchEnd: () => void;
  onCornerPointerDown: () => void;
  onCornerPointerEnd: () => void;
}

/**
 * Detects either a 3-finger swipe down anywhere on screen OR a 2-second
 * bottom-right corner long-press to discreetly open Configure Mode.
 */
export function useStealthExit(
  onTrigger: () => void,
  cornerHoldMs: number = 2000
): StealthExitHandlers {
  const threeFingerStartY = useRef<number | null>(null);
  const swipeTriggered = useRef<boolean>(false);
  const cornerTimer = useRef<number | null>(null);

  const clearCornerTimer = () => {
    if (cornerTimer.current !== null) {
      window.clearTimeout(cornerTimer.current);
      cornerTimer.current = null;
    }
  };

  return {
    onTouchStart: (e: React.TouchEvent) => {
      if (e.touches.length >= 3) {
        const avgY =
          (e.touches[0].clientY + e.touches[1].clientY + e.touches[2].clientY) / 3;
        threeFingerStartY.current = avgY;
        swipeTriggered.current = false;
      } else {
        threeFingerStartY.current = null;
      }
    },
    onTouchMove: (e: React.TouchEvent) => {
      if (
        !swipeTriggered.current &&
        threeFingerStartY.current !== null &&
        e.touches.length >= 3
      ) {
        const avgY =
          (e.touches[0].clientY + e.touches[1].clientY + e.touches[2].clientY) / 3;
        if (avgY - threeFingerStartY.current > 60) {
          swipeTriggered.current = true;
          threeFingerStartY.current = null;
          onTrigger();
        }
      }
    },
    onTouchEnd: () => {
      threeFingerStartY.current = null;
      swipeTriggered.current = false;
    },
    onCornerPointerDown: () => {
      clearCornerTimer();
      cornerTimer.current = window.setTimeout(() => {
        cornerTimer.current = null;
        onTrigger();
      }, cornerHoldMs);
    },
    onCornerPointerEnd: () => {
      clearCornerTimer();
    },
  };
}
