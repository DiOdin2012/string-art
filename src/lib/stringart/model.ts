/** Modelo ótico partilhado: fio fino, absorção multiplicativa sobre fundo branco. */
export const THREAD_WIDTH = 1 / 900;
export const WORK_SIZE = 384;
export const MAX_LINES = 85000;
export const MAX_PINS = 500;
export type Region = { x: number; y: number; width: number; height: number };
export type Raster = { indices: Uint32Array; coverage: Float32Array };
export const colorChannels = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];

/** Integra o traço em duas células adjacentes, sem repetir o mesmo pixel. */
export function rasterize(a: [number, number], b: [number, number], size: number): Raster {
  const x1 = a[0] * (size - 1), y1 = a[1] * (size - 1);
  const dx = (b[0] - a[0]) * (size - 1), dy = (b[1] - a[1]) * (size - 1);
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const length = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
  const pixels = new Map<number, number>();
  const width = THREAD_WIDTH * (size - 1) * length / steps;
  for (let k = 0; k <= steps; k++) {
    const x = x1 + dx * k / steps, y = y1 + dy * k / steps;
    const fixed = Math.round(horizontal ? x : y), varying = horizontal ? y : x;
    const base = Math.floor(varying), fraction = varying - base;
    for (let j = 0; j < 2; j++) {
      const px = horizontal ? fixed : base + j, py = horizontal ? base + j : fixed;
      if (px < 0 || py < 0 || px >= size || py >= size) continue;
      const index = py * size + px;
      pixels.set(index, Math.min(1, (pixels.get(index) ?? 0) + width * (j ? fraction : 1 - fraction)));
    }
  }
  return { indices: Uint32Array.from(pixels.keys()), coverage: Float32Array.from(pixels.values()) };
}

export function paintRaster(image: Float32Array, raster: Raster, hex: string, opacity: number) {
  const colors = colorChannels(hex);
  for (let k = 0; k < raster.indices.length; k++) {
    const offset = (raster.indices[k] ?? 0) * 3, alpha = opacity * (raster.coverage[k] ?? 0);
    for (let c = 0; c < 3; c++) image[offset + c] = (image[offset + c] ?? 1) * (1 - alpha * (1 - (colors[c] ?? 0)));
  }
}

export function spatialWeights(data: Uint8ClampedArray, size: number, region?: Region, strength = 1): Float32Array {
  const luminance = new Float32Array(size * size);
  for (let i = 0; i < luminance.length; i++) luminance[i] = ((data[i * 4] ?? 255) * .299 + (data[i * 4 + 1] ?? 255) * .587 + (data[i * 4 + 2] ?? 255) * .114) / 255;
  const weights = new Float32Array(luminance.length);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let edges = 0;
    for (const radius of [1, 3, 8]) {
      const left = luminance[y * size + Math.max(0, x - radius)] ?? 1, right = luminance[y * size + Math.min(size - 1, x + radius)] ?? 1;
      const top = luminance[Math.max(0, y - radius) * size + x] ?? 1, bottom = luminance[Math.min(size - 1, y + radius) * size + x] ?? 1;
      edges += Math.hypot(right - left, bottom - top) / Math.sqrt(radius);
    }
    let priority = 1;
    if (region) {
      const rx = (x / size - region.x - region.width / 2) / Math.max(.02, region.width / 2);
      const ry = (y / size - region.y - region.height / 2) / Math.max(.02, region.height / 2);
      priority = 1 + strength * (-.7 + 3.7 * Math.exp(-1.2 * (rx * rx + ry * ry)));
    }
    weights[y * size + x] = priority * (1 + Math.min(3, edges * 3));
  }
  return weights;
}
