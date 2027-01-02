import { colorError, measureQuality } from './quality';
import type { Quality } from './quality';
import { MAX_LINES, MAX_PINS, WORK_SIZE, colorChannels, paintRaster, rasterize, spatialWeights } from './model';
import type { Raster, Region } from './model';
export type Layer = { name: string; hex: string };
export type Line = { n: number; layer: string; hex: string; from: number; to: number; x1: number; y1: number; x2: number; y2: number };
export type Params = { pins: number; totalLines?: number; region?: Region; priority?: number; rasterSize?: number; opticalVersion?: number; linesPerLayer?: number; opacity: number; sides: number; layers: Layer[] };
export const PALETTES: Record<string, Layer[]> = {
  pb: [{ name: 'Preto', hex: '#111111' }],
  cmyk: [{ name: 'Amarelo', hex: '#ffed00' }, { name: 'Magenta', hex: '#ec008c' }, { name: 'Ciano', hex: '#00aeef' }, { name: 'Preto', hex: '#111111' }],
  quente: [{ name: 'Ocre', hex: '#e0a100' }, { name: 'Vermelho', hex: '#c1272d' }, { name: 'Azul', hex: '#1f4e99' }, { name: 'Preto', hex: '#111111' }],
};
const clamp = (v: number) => Math.min(1, Math.max(0, v || 0));
const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

/** Pregos em coordenadas normalizadas [0,1]; sides=0 é círculo. */
export function pinPositions(pins: number, sides: number): [number, number][] {
  const at = (t: number): [number, number] => {
    const a = t * 2 * Math.PI - Math.PI / 2;
    if (!sides) return [0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)];
    if (sides === 4) {
      // Prego 0 no centro superior; perímetro horário de um quadrado não rodado.
      const d = t * 4;
      if (d < .5) return [.5 + d, 0];
      if (d < 1.5) return [1, d - .5];
      if (d < 2.5) return [2.5 - d, 1];
      if (d < 3.5) return [0, 3.5 - d];
      return [d - 3.5, 0];
    }
    const s = Math.floor(t * sides), f = t * sides - s;
    const v = (k: number): [number, number] => { const b = (k / sides) * 2 * Math.PI - Math.PI / 2; return [.5 + .5 * Math.cos(b), .5 + .5 * Math.sin(b)]; };
    const p = v(s), q = v(s + 1);
    return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
  };
  return Array.from({ length: pins }, (_, i) => at(i / pins));
}

/** Separa RGBA em mapas de densidade (0..1), um por camada. */
export function decompose(data: Uint8ClampedArray, layers: Layer[]): Float32Array[] {
  const n = data.length / 4, out = layers.map(() => new Float32Array(n));
  const abs = layers.map(l => rgb(l.hex).map(c => 1 - c));
  const isCmyk = layers.length === 4 && layers[0]?.hex === '#ffed00';
  for (let i = 0; i < n; i++) {
    const a = (data[i * 4 + 3] ?? 255) / 255;
    const c = [0, 1, 2].map(k => clamp(((data[i * 4 + k] ?? 255) / 255) * a + 1 - a));
    if (layers.length === 1) { out[0]![i] = 1 - (0.299 * (c[0] ?? 1) + 0.587 * (c[1] ?? 1) + 0.114 * (c[2] ?? 1)); continue; }
    if (isCmyk) {
      const K = 1 - Math.max(...c), d = 1 - K || 1;
      const [C, M, Y] = c.map(v => clamp((1 - v - K) / d));
      out[0]![i] = Y ?? 0; out[1]![i] = M ?? 0; out[2]![i] = C ?? 0; out[3]![i] = K; continue;
    }
    const t = c.map(v => 1 - v), w = layers.map(() => 0.3);
    for (let it = 0; it < 25; it++) {
      const r = [0, 1, 2].map(k => abs.reduce((s, v, j) => s + (v[k] ?? 0) * (w[j] ?? 0), 0));
      for (let j = 0; j < w.length; j++) {
        let p = 0, q = 1e-6;
        for (let k = 0; k < 3; k++) { p += (abs[j]?.[k] ?? 0) * (t[k] ?? 0); q += (abs[j]?.[k] ?? 0) * (r[k] ?? 0); }
        w[j] = (w[j] ?? 0) * p / q;
      }
    }
    w.forEach((v, j) => (out[j]![i] = clamp(v)));
  }
  return out;
}

/** Seleção incremental: só aceita traços que diminuam o erro da mistura RGB. */
export function* generate(data: Uint8ClampedArray, size: number, p: Params, report?: (quality: Quality) => void): Generator<Line, Quality> {
  if (!Number.isInteger(size) || size < 2 || data.length !== size * size * 4) throw new Error('Imagem com dimensão inválida');
  const request = p.totalLines ?? ((p.linesPerLayer ?? 1) * p.layers.length);
  if (![p.pins, request, p.opacity].every(Number.isFinite) || p.pins < 3 || request < 1 || p.opacity <= 0 || p.opacity > 1 || !p.layers.length || ![0,4,6,8].includes(p.sides) || p.layers.some(l => !/^#[0-9a-f]{6}$/i.test(l.hex))) throw new Error('Parâmetros inválidos');
  const total = Math.min(MAX_LINES, Math.floor(request)), pins = Math.min(MAX_PINS, Math.floor(p.pins));
  const work = Math.min(p.rasterSize ?? WORK_SIZE, size), pixels = new Uint8ClampedArray(work * work * 4);
  // Média de área, sem amostras ponctuais que perdem olhos e pequenos contornos.
  for (let y = 0; y < work; y++) for (let x = 0; x < work; x++) {
    const sums = [0,0,0,0]; let count = 0;
    for (let yy = Math.floor(y * size / work); yy < Math.ceil((y + 1) * size / work); yy++) for (let xx = Math.floor(x * size / work); xx < Math.ceil((x + 1) * size / work); xx++) {
      for (let c = 0; c < 4; c++) sums[c] = (sums[c] ?? 0) + (data[(yy * size + xx) * 4 + c] ?? 255);
      count++;
    }
    for (let c = 0; c < 4; c++) pixels[(y * work + x) * 4 + c] = (sums[c] ?? 0) / count;
  }
  const target = new Float32Array(work * work * 3), accumulated = new Float32Array(target.length).fill(1);
  for (let i = 0; i < work * work; i++) for (let c = 0; c < 3; c++) {
    const alpha = (pixels[i * 4 + 3] ?? 255) / 255;
    target[i * 3 + c] = p.layers.length === 1 ? 1 - (decomposePixel(pixels, i) * alpha) : (pixels[i * 4 + c] ?? 255) / 255 * alpha + 1 - alpha;
  }
  const weights = spatialWeights(pixels, work, p.region, p.priority ?? 1), positions = pinPositions(pins, p.sides);
  const colors = p.layers.map(l => colorChannels(l.hex));
  const decomposition = decompose(pixels,p.layers);
  const current = decomposition.map(map => {
    let best=0,score=-1;
    positions.forEach(([x,y],pin)=>{let value=0;for(let r=0;r<8;r++){const px=Math.round((x+(0.5-x)*r/8)*(work-1)),py=Math.round((y+(0.5-y)*r/8)*(work-1));value+=map[py*work+px] ?? 0;}if(value>score){score=value;best=pin;}});
    return best;
  }), recent = p.layers.map(() => [] as number[]);
  const cache = new Map<number, Raster>(); let cacheBytes = 0;
  const getRaster = (from: number, to: number) => {
    const key = Math.min(from,to) * pins + Math.max(from,to);
    const cached = cache.get(key); if (cached) return cached;
    const path = rasterize(positions[from]!, positions[to]!, work);
    const bytes = path.indices.byteLength + path.coverage.byteLength;
    while (cacheBytes + bytes > 24 * 1024 * 1024 && cache.size) {
      const oldest = cache.keys().next().value!; const old = cache.get(oldest)!;
      cacheBytes -= old.indices.byteLength + old.coverage.byteLength; cache.delete(oldest);
    }
    cache.set(key,path); cacheBytes += bytes; return path;
  };
  // Blocs de 4 et 12 pixels: objectif exact sur les moyennes, sans perdre le détail fin.
  const scales = [4,12].map(block => {
    const width=Math.ceil(work/block), count=new Float32Array(width*width), weight=new Float32Array(width*width);
    const original=new Float32Array(width*width*3), image=new Float32Array(width*width*3).fill(1);
    for(let y=0;y<work;y++)for(let x=0;x<work;x++){
      const i=y*work+x,j=Math.floor(y/block)*width+Math.floor(x/block);count[j]!++;weight[j]!+=weights[i]!;
      for(let c=0;c<3;c++)original[j*3+c]!+=target[i*3+c]!;
    }
    for(let j=0;j<count.length;j++){weight[j]!/=count[j]!;for(let c=0;c<3;c++)original[j*3+c]!/=count[j]!;}
    return {block,width,count,weight,original,image};
  });
  const changes = (path: Raster, layer: number, stride: number) => {
    let improvement=0;
    const grouped=stride===1 ? scales.map(()=>new Map<number,[number,number,number]>()) : [];
    for(let k=0;k<path.indices.length;k+=stride){
      const pixel=path.indices[k]!, a=p.opacity*path.coverage[k]!, offset=pixel*3;
      const r=accumulated[offset]!-target[offset]!,g=accumulated[offset+1]!-target[offset+1]!,b=accumulated[offset+2]!-target[offset+2]!;
      const dr=accumulated[offset]!*a*(1-colors[layer]![0]!),dg=accumulated[offset+1]!*a*(1-colors[layer]![1]!),db=accumulated[offset+2]!*a*(1-colors[layer]![2]!);
      improvement+=weights[pixel]!*(colorError(r,g,b)-colorError(r-dr,g-dg,b-db));
      scales.forEach((scale,index)=>{
        const map=grouped[index];if(!map)return;
        const j=Math.floor(Math.floor(pixel/work)/scale.block)*scale.width+Math.floor((pixel%work)/scale.block);
        const value=map.get(j) ?? [0,0,0];value[0]+=dr;value[1]+=dg;value[2]+=db;map.set(j,value);
      });
    }
    grouped.forEach((map,index)=>{const scale=scales[index]!;for(const [j,delta] of map){
      const r=scale.image[j*3]!-scale.original[j*3]!,g=scale.image[j*3+1]!-scale.original[j*3+1]!,b=scale.image[j*3+2]!-scale.original[j*3+2]!;
      improvement+=.35*scale.count[j]!*scale.weight[j]!*(colorError(r,g,b)-colorError(r-delta[0]/scale.count[j]!,g-delta[1]/scale.count[j]!,b-delta[2]/scale.count[j]!));
    }});
    return {gain:improvement*stride,grouped};
  };
  const objective = () => {
    let error=0;for(let i=0;i<weights.length;i++)error+=weights[i]!*colorError(accumulated[i*3]!-target[i*3]!,accumulated[i*3+1]!-target[i*3+1]!,accumulated[i*3+2]!-target[i*3+2]!);
    for(const scale of scales)for(let i=0;i<scale.count.length;i++)error+=.35*scale.count[i]!*scale.weight[i]!*colorError(scale.image[i*3]!-scale.original[i*3]!,scale.image[i*3+1]!-scale.original[i*3+1]!,scale.image[i*3+2]!-scale.original[i*3+2]!);
    return error;
  };
  report?.(measureQuality(target,accumulated,work,objective()));
  const gap = Math.max(2, Math.floor(pins / 40));
  for (let n = 0; n < total; n++) {
    let bestGain = 1e-8, winner: { layer: number; to: number; path: Raster } | null = null;
    for (let pass=0;pass<2 && !winner;pass++) for (let layer = 0; layer < p.layers.length; layer++) {
      const from = current[layer]!, shortlist: { to: number; score: number; path: Raster }[] = [];
      const stride = pass===1 || n % 24 === 0 ? 1 : Math.max(1, Math.floor(pins / 160));
      for (let q = (n % stride); q < pins; q += stride) {
        const distance = Math.min(Math.abs(q-from), pins-Math.abs(q-from));
        if (distance < gap || recent[layer]!.includes(q)) continue;
        const path = getRaster(from,q), score = changes(path,layer,4).gain;
        if (shortlist.length < 8 || score > shortlist[shortlist.length-1]!.score) {
          shortlist.push({to:q,score,path}); shortlist.sort((a,b)=>b.score-a.score); if(shortlist.length>8) shortlist.pop();
        }
      }
      for (const candidate of shortlist) {
        const score = changes(candidate.path,layer,1).gain;
        if (score > bestGain) { bestGain = score; winner = {layer,to:candidate.to,path:candidate.path}; }
      }
    }
    if (!winner) break;
    const {layer,to,path} = winner, from = current[layer]!, a = positions[from]!, b = positions[to]!, color = p.layers[layer]!;
    const update=changes(path,layer,1);
    update.grouped.forEach((map,index)=>{const scale=scales[index]!;for(const [j,delta] of map)for(let c=0;c<3;c++)scale.image[j*3+c]!-=delta[c]!/scale.count[j]!;});
    paintRaster(accumulated,path,color.hex,p.opacity);
    recent[layer]!.push(from); if(recent[layer]!.length>3) recent[layer]!.shift(); current[layer]=to;
    if(n%256===255)report?.(measureQuality(target,accumulated,work,objective()));
    yield {n:n+1,layer:color.name,hex:color.hex,from,to,x1:a[0],y1:a[1],x2:b[0],y2:b[1]};
  }
  const quality=measureQuality(target,accumulated,work,objective());report?.(quality);return quality;
}
function decomposePixel(data: Uint8ClampedArray, i: number) {
  return 1 - ((data[i*4] ?? 255)*.299 + (data[i*4+1] ?? 255)*.587 + (data[i*4+2] ?? 255)*.114)/255;
}

export function framePositions(sides: number): [number, number][] {
  return sides === 4 ? [[0,0],[1,0],[1,1],[0,1]] : pinPositions(sides || 256, sides);
}
