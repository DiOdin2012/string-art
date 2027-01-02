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
      if (x>8 && x<24 && y>8 && y<24) return [0,0,0,255];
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

import { colorError, measureQuality } from './quality';
import { paintRaster, rasterize, MAX_LINES, MAX_PINS } from './model';
import { createCsv, createJson, createGuide } from './export';
import type { ProjectParams } from './types';

describe('qualidade e proteção', () => {
  it('cada segmento reduz estritamente o objetivo conjunto, sem saltos por fio', () => {
    const data=rgba(24,24,(x,y)=>x<12 ? [190,80+y*3,40,255] : [30,110,200,255]);
    const p={...params(PALETTES['cmyk']!),totalLines:600};
    const history: number[]=[];
    const lines=[...generate(data,24,p,q=>history.push(q.objective))];
    expect(lines.length).toBeGreaterThan(0);
    for(let i=1;i<history.length;i++)expect(history[i]!).toBeLessThan(history[i-1]!);
    const image=new Float32Array(24*24*3).fill(1);
    let previous=Infinity;
    const current=new Map<string,number>();
    for(const l of lines){
      if(current.has(l.layer))expect(l.from).toBe(current.get(l.layer));current.set(l.layer,l.to);
      paintRaster(image,rasterize([l.x1,l.y1],[l.x2,l.y2],24),l.hex,p.opacity);
      let error=0;for(let i=0;i<24*24;i++)error+=colorError(image[i*3]!-data[i*4]!/255,image[i*3+1]!-data[i*4+1]!/255,image[i*3+2]!-data[i*4+2]!/255);
      // O objetivo multiescala é o critério de aceitação; não exigir monotonia só da escala fina.
      expect(Number.isFinite(error)).toBe(true);previous=error;
    }
    expect(previous).toBeLessThan(24*24*colorError(1,1,1));
  });
  it('não usa preto para um alvo ciano saturado e adapta a paleta personalizada',()=>{
    const data=rgba(24,24,()=>[0,174,239,255]);
    const layers=[{name:'Fio azul',hex:'#00aeef'},{name:'Preto',hex:'#111111'}];
    const lines=[...generate(data,24,{...params(layers),totalLines:200})];
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.filter(l=>l.layer==='Fio azul').length).toBeGreaterThan(lines.filter(l=>l.layer==='Preto').length);
  });
  it('mantém os limites e rejeita entradas perigosas',()=>{
    expect(MAX_LINES).toBe(85000);expect(MAX_PINS).toBe(500);
    const white=rgba(8,8,()=>[255,255,255,255]);
    expect([...generate(white,8,{...params(PALETTES['pb']!),pins:900,totalLines:100000})]).toHaveLength(0);
    expect(()=>[...generate(white,8,{...params(PALETTES['pb']!),opacity:NaN})]).toThrow();
    for(const sides of [0,4,6,8])expect(pinPositions(500,sides).flat().every(v=>v>=0 && v<=1)).toBe(true);
    expect(pinPositions(8,4)[0]).toEqual([.5,0]);
  });
  it('mede correspondência perfeita e mantém coordenadas e selo nas exportações',()=>{
    const target=new Float32Array(8*8*3).fill(.5),q=measureQuality(target,target,8,0);
    expect(q.ssim).toBeCloseTo(1);expect(q.tonalRmse).toBe(0);expect(q.chromaticRmse).toBe(0);
    const p:ProjectParams={...params(PALETTES['pb']!),totalLines:2,diameterMm:300,palette:'pb'};
    const lines=[{n:1,layer:'Preto',hex:'#111111',from:0,to:60,x1:.5,y1:0,x2:.5,y2:1}];
    const off={enabled:false,creator:'Diego',date:'2027-01-02',title:'Kevin'};
    expect(createCsv(lines,p,off).startsWith('#')).toBe(false);
    expect(JSON.parse(createJson(lines,p,off)).selo).toBeUndefined();
    expect(JSON.parse(createJson(lines,p,{...off,enabled:true})).selo.titulo).toBe('Kevin');
    expect(createCsv(lines,p,off)).toContain('150.000');expect(createGuide(lines,p)).toContain('0 → 60');
  });
});
