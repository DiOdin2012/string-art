import { decompose, generate, PALETTES, pinPositions } from './engine';
import type { Layer, Params } from './engine';

function rgba(width: number, height: number, color: (x: number, y: number) => [number, number, number, number]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const [red, green, blue, alpha] = color(x, y);
      data[index] = red;
      data[index + 1] = green;
      data[index + 2] = blue;
      data[index + 3] = alpha;
    }
  }
  return data;
}

function params(layers: Layer[]): Params {
  return { pins: 120, totalLines: 1000, linesPerLayer: 80, opacity: 0.35, sides: 0, layers };
}

describe('motor de string art', () => {
  it('não produz NaN nas posições, decomposição ou linhas', () => {
    const data = rgba(24, 24, (x, y) => [x * 10, y * 10, (x + y) * 5, 255]);
    const layers = PALETTES['quente'] ?? [];
    const maps = decompose(data, layers);
    for (const map of maps) expect(Array.from(map).every(Number.isFinite)).toBe(true);
    const lines = [...generate(data, 24, params(layers))];
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect([line.x1, line.y1, line.x2, line.y2].every(Number.isFinite)).toBe(true);
      expect([line.from, line.to].every(Number.isInteger)).toBe(true);
    }
    expect(pinPositions(120, 0).flat().every(Number.isFinite)).toBe(true);
  });

  it('representa todas as cores presentes numa imagem colorida', () => {
    const data = rgba(32, 32, (x, y) => {
      if (x>12 && x<20 && y>12 && y<20) return [0,0,0,255];
      if (x < 16 && y < 16) return [255, 0, 0, 255];
      if (x >= 16 && y < 16) return [0, 255, 0, 255];
      if (x < 16) return [0, 0, 255, 255];
      return [255, 255, 0, 255];
    });
    const layers = PALETTES['cmyk'] ?? [];
    const lines = [...generate(data, 32, params(layers))];
    const present = new Set(lines.map((line) => line.layer));
    for (const layer of layers) expect(present.has(layer.name)).toBe(true);
  });

  it('gera zero linhas para uma imagem branca', () => {
    const data = rgba(32, 32, () => [255, 255, 255, 255]);
    for (const key of ['pb', 'cmyk', 'quente']) {
      const layers = PALETTES[key] ?? [];
      expect([...generate(data, 32, params(layers))]).toHaveLength(0);
    }
  });
});
