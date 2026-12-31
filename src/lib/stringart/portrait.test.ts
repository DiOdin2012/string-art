import { findSkinRegion, portraitMask } from './portrait';

describe('prioridade ao retrato', () => {
  it('localiza uma região de pele fora do centro sem escolher o fundo', () => {
    const width = 100, height = 80, data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4, skin = x >= 65 && x < 80 && y >= 15 && y < 35;
      data.set(skin ? [190, 130, 95, 255] : [40, 90, 45, 255], i);
    }
    expect(findSkinRegion(data, width, height)).toEqual({ x: 0.65, y: 0.1875, width: 0.15, height: 0.25 });
  });
  it('preserva o rosto central e simplifica o fundo exterior', () => {
    expect(portraitMask(0.5, 0.4)).toBe(1);
    expect(portraitMask(0.02, 0.1)).toBe(0);
    expect(portraitMask(0.76, 0.4)).toBeGreaterThan(0);
  });
  it('não inventa um rosto numa imagem branca', () => {
    expect(findSkinRegion(new Uint8ClampedArray(40 * 40 * 4).fill(255), 40, 40)).toBeNull();
  });
});
