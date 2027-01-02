import type { Region } from './model';
import type { Line, Params } from './engine';

export type PaletteKey = 'pb' | 'cmyk' | 'quente' | 'custom';
export type ProjectParams = Params & { totalLines: number; diameterMm: number; palette: PaletteKey };
export type Step = 1 | 2 | 3;
export type GenerationStatus = 'idle' | 'running' | 'paused' | 'done' | 'cancelled' | 'error';
export type GenerationProgress = { done: number; total: number; generated: number };

export type ImageSource = {
  dataUrl: string;
  name: string;
};

export type ImageSettings = {
  mode?: 'portrait' | 'general' | 'detail' | 'balanced' | 'natural' | 'contrast';
  priority?: number;
  region?: Region;
  zoom: number;
  x: number;
  y: number;
  brightness: number;
  contrast: number;
  saturation: number;
  sides: number;
};

export type ProcessedImage = {
  data: Uint8ClampedArray;
  dataUrl: string;
  size: number;
  complexity: number;
};

export type Hallmark = {
  enabled: boolean;
  creator: string;
  date: string;
  title: string;
};

export type Draft = {
  version: 1;
  step: Step;
  source: ImageSource | null;
  image: ImageSettings;
  params: ProjectParams;
  lines: Line[];
  hallmark: Hallmark;
};

export type WorkerRequest =
  | { type: 'start'; data: Uint8ClampedArray; size: number; params: Params }
  | { type: 'pause' }
  | { type: 'resume' };

export type WorkerResponse =
  | { type: 'quality'; quality: import('./quality').Quality }
  | { type: 'lines'; lines: Line[] }
  | { type: 'progress'; done: number; total: number; generated: number; complete: boolean }
  | { type: 'error'; message: string };
