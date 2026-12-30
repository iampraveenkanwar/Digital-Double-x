export interface NormalizedPoint {
  x: number;
  y: number;
}

export type CanvasContentMode = 'fit' | 'fill';

export type AnimationStage =
  | { type: 'hidden' }
  | { type: 'appearing' }
  | { type: 'atOrigin' }
  | { type: 'moving'; waypointIndex: number }
  | { type: 'atDestination' }
  | { type: 'vanishing' }
  | { type: 'vanished' };

export type PerformanceGestureType = 'cornerLongPress' | 'tripleTap';

export type TransitionStyle = 'move' | 'jump';

export type TriggerMode = 'manualStep' | 'autoDelay' | 'hybrid';

export type StepTriggerType = 'autoDelay' | 'touch' | 'remote';

export type Step4Mode = 'shrinkVanish' | 'cornerErase' | 'fadeOut' | 'fadeIn';

export interface Step1Config {
  trigger: StepTriggerType;
  delaySeconds: number;
  speedSeconds: number;
}

export interface StepConfig {
  trigger: StepTriggerType;
  delaySeconds: number;
  speedSeconds: number;
  transitionStyle: TransitionStyle;
}

export interface Step4Config {
  trigger: StepTriggerType;
  delaySeconds: number;
  fadeDuration: number;
  mode: Step4Mode;
}

export interface GalleryPhoto {
  id: string;
  createdAt: number;
  dataUrl: string;
  width: number;
  height: number;
}

export interface SavedRoutinePreset {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  xMark: XMarkConfig;
}

export type EffectTriggerAction =
  | { type: 'appear' }
  | { type: 'moveNext' }
  | { type: 'moveTo'; index: number }
  | { type: 'vanish' }
  | { type: 'reappear'; atCurrentPosition?: boolean }
  | { type: 'replay'; autoVanish?: boolean }
  | { type: 'stepForward' }
  | { type: 'reset' };

export interface XMarkConfig {
  initialPosition: NormalizedPoint;
  destinationPositions: NormalizedPoint[];
  strokeWidth: number;
  markSize: number;
  opacity: number;
  colorHex: string;
  irregularity: number;
  seed: number;
  appearDuration: number;
  moveDuration: number;
  moveDelay: number;
  vanishDuration: number;
  blendIntensity: number;
  rotationDegrees: number;
  transitionStyle: TransitionStyle;
  triggerMode: TriggerMode;
  step1: Step1Config;
  step2: StepConfig;
  step3: StepConfig;
  step4: Step4Config;
}

export interface RoutineConfig {
  selectedEffectId: string;
  xMark: XMarkConfig;
  performanceGesture: PerformanceGestureType;
  longPressDuration: number;
  aspectMode: CanvasContentMode;
  launchToCamera: boolean;
  showCameraGrid: boolean;
  volumeTriggerEnabled: boolean;
  homeScreenHotspot: NormalizedPoint;
  remoteKeyCode: string;
}

export const DEFAULT_XMARK_CONFIG: XMarkConfig = {
  initialPosition: { x: 0.5, y: 0.5 },
  destinationPositions: [
    { x: 0.36, y: 0.42 },
    { x: 0.62, y: 0.34 },
  ],
  strokeWidth: 4.5,
  markSize: 0.085,
  opacity: 0.85,
  colorHex: '#1A1615',
  irregularity: 0.35,
  seed: 42,
  appearDuration: 0.45,
  moveDuration: 1.2,
  moveDelay: 0.25,
  vanishDuration: 0.6,
  blendIntensity: 0.85,
  rotationDegrees: 0,
  transitionStyle: 'move',
  triggerMode: 'hybrid',
  step1: {
    trigger: 'touch',
    delaySeconds: 0,
    speedSeconds: 0.45,
  },
  step2: {
    trigger: 'touch',
    delaySeconds: 1.5,
    speedSeconds: 1.2,
    transitionStyle: 'move',
  },
  step3: {
    trigger: 'autoDelay',
    delaySeconds: 1.5,
    speedSeconds: 1.2,
    transitionStyle: 'move',
  },
  step4: {
    trigger: 'autoDelay',
    delaySeconds: 2.0,
    fadeDuration: 0.8,
    mode: 'shrinkVanish',
  },
};

export const DEFAULT_ROUTINE_CONFIG: RoutineConfig = {
  selectedEffectId: 'com.projectmirage.effect.xmark',
  xMark: DEFAULT_XMARK_CONFIG,
  performanceGesture: 'cornerLongPress',
  longPressDuration: 0.8,
  aspectMode: 'fit',
  launchToCamera: false,
  showCameraGrid: true,
  volumeTriggerEnabled: true,
  homeScreenHotspot: { x: 0.17, y: 0.52 },
  remoteKeyCode: 'AudioVolumeUp',
};
