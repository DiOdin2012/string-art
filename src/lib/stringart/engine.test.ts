import { chordPixels, decompose, generate, lineLimit, PALETTES, pinPositions, threadAlpha } from './engine';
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
  return { pins: 120, totalLines: 320, opacity: 0.35, sides: 0, layers };
}

describe('motor de string art', () => {
  it('permite até 85 000 linhas e limita pedidos superiores', () => {
    expect(lineLimit({ ...params(PALETTES['pb'] ?? []), totalLines: 85000 })).toBe(85000);
    expect(lineLimit({ ...params(PALETTES['pb'] ?? []), totalLines: 100000 })).toBe(85000);
  });
  it('limita os percursos a 500 pregos', () => {
    const data = rgba(12, 12, () => [60, 60, 60, 255]);
    const lines = [...generate(data, 12, { ...params(PALETTES['pb'] ?? []), pins: 900, totalLines: 8 })];
    expect(lines.length).toBe(8);
    const positions = pinPositions(500, 0);
    for (const line of lines) {
      expect(line.from).toBeLessThan(500); expect(line.to).toBeLessThan(500);
      expect([line.x2, line.y2]).toEqual(positions[line.to]);
    }
  });
  it('cada linha reduz o erro RGB, incluindo o excesso de tinta', () => {
    const size = 24, data = rgba(size, size, (x, y) => x > 8 && x < 17 && y > 5 && y < 19 ? [65, 65, 65, 255] : [255, 255, 255, 255]);
    const p = { ...params(PALETTES['pb'] ?? []), totalLines: 120 };
    const residual = Array.from({ length: size * size }, (_, i) => -Math.log(Math.max(0.09, data[i * 4]! / 255)));
    const weights = residual.map(() => 1);
    for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
      const i = y * size + x;
      weights[i] = 1 + Math.min(2.5, (Math.abs(residual[i+1]! - residual[i-1]!) + Math.abs(residual[i+size]! - residual[i-size]!)) * 2);
    }
    const error = () => residual.reduce((sum, v, i) => sum + v*v*weights[i]!, 0);
    let before = error(), count = 0;
    const ink = -Math.log(1 - threadAlpha(p.opacity) * (1 - 17/255));
    for (const line of generate(data, size, p)) {
      chordPixels([line.x1, line.y1], [line.x2, line.y2], size, (i, coverage) => { residual[i] = residual[i]! - ink * coverage; });
      const after = error(); expect(after).toBeLessThan(before); before = after; count++;
    }
    expect(count).toBeGreaterThan(20);
    expect(residual.some(value => value < 0)).toBe(true);
  });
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
      if (x < 16 && y < 16) return [255, 0, 0, 255];
      if (x >= 16 && y < 16) return [0, 255, 0, 255];
      if (x < 16) return [0, 0, 255, 255];
      return y < 24 ? [255, 255, 0, 255] : [0, 0, 0, 255];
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
