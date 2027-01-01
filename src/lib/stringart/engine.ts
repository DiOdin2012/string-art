export type Layer = { name: string; hex: string };
export type Line = { n: number; layer: string; hex: string; from: number; to: number; x1: number; y1: number; x2: number; y2: number };
export type Params = { pins: number; totalLines?: number; linesPerLayer?: number; opacity: number; sides: number; layers: Layer[] };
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
    const s = Math.floor(t * sides), f = t * sides - s;
    const v = (k: number) => { const b = (k / sides) * 2 * Math.PI - Math.PI / 2 + (sides === 4 ? Math.PI / 4 : 0); return [0.5 + 0.5 * Math.cos(b), 0.5 + 0.5 * Math.sin(b)]; };
    const p = v(s) as [number, number], q = v(s + 1) as [number, number];
    return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
  };
  return Array.from({ length: pins }, (_, i) => at(i / pins));
}

/** Separa RGBA em mapas de densidade (0..1), um por camada. */
export function decompose(data: Uint8ClampedArray, layers: Layer[]): Float32Array[] {
  const out = layers.map(() => new Float32Array(data.length / 4));
  const absorption = layers.map(layer => rgb(layer.hex).map(c => 1 - c));
  for (let i = 0; i < data.length / 4; i++) {
    const alpha = (data[i * 4 + 3] ?? 255) / 255;
    const color = [0, 1, 2].map(c => clamp((data[i * 4 + c] ?? 255) / 255 * alpha + 1 - alpha));
    if (layers.length === 1) { out[0]![i] = 1 - (0.299 * color[0]! + 0.587 * color[1]! + 0.114 * color[2]!); continue; }
    if (layers.length === 4 && layers[0]?.hex === '#ffed00') {
      const black = 1 - Math.max(...color), denominator = 1 - black || 1;
      out[0]![i] = clamp((1 - color[2]! - black) / denominator);
      out[1]![i] = clamp((1 - color[1]! - black) / denominator);
      out[2]![i] = clamp((1 - color[0]! - black) / denominator);
      out[3]![i] = black;
      continue;
    }
    const target = color.map(c => 1 - c), values = layers.map(() => 0.3);
    for (let iteration = 0; iteration < 25; iteration++) {
      const reconstruction = [0, 1, 2].map(c => absorption.reduce((sum, vector, j) => sum + vector[c]! * values[j]!, 0));
      values.forEach((value, j) => {
        const vector = absorption[j]!;
        const numerator = vector.reduce((sum, v, c) => sum + v * target[c]!, 0);
        const denominator = vector.reduce((sum, v, c) => sum + v * reconstruction[c]!, 1e-6);
        values[j] = value * numerator / denominator;
      });
    }
    values.forEach((value, j) => { out[j]![i] = clamp(value); });
  }
  return out;
}

export const MAX_LINES = 85000;
export const MAX_PINS = 500;
export const WORK_SIZE = 384; // Mantém a resolução de cálculo previsível; não aumenta o custo quadrático sem benchmark.

/** A mesma espessura/opacidade é usada no cálculo e em todas as exportações. */
export function threadAlpha(opacity: number): number {
  return Math.min(0.12, Math.max(0.009, opacity * 0.18));
}
export function lineLimit(p: Params): number {
  const requested = p.totalLines ?? ((p.linesPerLayer ?? 1) * p.layers.length);
  if (!Number.isFinite(requested) || requested < 1) throw new Error('Número de linhas inválido');
  return Math.min(MAX_LINES, Math.floor(requested));
}

/** Rasterização com cobertura subpixel; evita repetir o mesmo píxel numa diagonal. */
export function chordPixels(a: [number, number], b: [number, number], size: number, visit: (index: number, coverage: number) => void) {
  const x = a[0] * (size - 1), y = a[1] * (size - 1);
  const dx = (b[0] - a[0]) * (size - 1), dy = (b[1] - a[1]) * (size - 1);
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const steps = Math.max(1, Math.round(horizontal ? Math.abs(dx) : Math.abs(dy)));
  const thickness = 0.65 * Math.hypot(dx, dy) / steps;
  for (let k = 0; k <= steps; k++) {
    const px = x + dx * k / steps, py = y + dy * k / steps;
    const major = Math.round(horizontal ? px : py), minor = horizontal ? py : px;
    const base = Math.floor(minor), fraction = minor - base;
    for (let j = 0; j < 2; j++) {
      const xx = horizontal ? major : base + j, yy = horizontal ? base + j : major;
      if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
      const coverage = (j ? fraction : 1 - fraction) * thickness * (k === 0 || k === steps ? 0.5 : 1);
      if (coverage > 0) visit(yy * size + xx, coverage);
    }
  }
}

/** Minimiza erro RGB em densidade ótica, mantendo residual negativo para penalizar manchas. */
export function* generate(data: Uint8ClampedArray, size: number, p: Params): Generator<Line> {
  if (data.length !== size * size * 4) throw new Error('Imagem com dimensão inválida');
  const total = lineLimit(p);
  if (!Number.isFinite(p.pins) || p.pins < 3 || !Number.isFinite(p.opacity) || p.opacity <= 0 || !p.layers.length) throw new Error('Parâmetros inválidos');
  const pins = Math.min(MAX_PINS, Math.floor(p.pins));
  const work = Math.min(WORK_SIZE, size), count = work * work;
  const residual = [new Float32Array(count), new Float32Array(count), new Float32Array(count)];
  const weights = new Float32Array(count);
  for (let y = 0; y < work; y++) for (let x = 0; x < work; x++) {
    const i = y * work + x;
    const src = (Math.min(size - 1, Math.floor((y + 0.5) * size / work)) * size + Math.min(size - 1, Math.floor((x + 0.5) * size / work))) * 4;
    const alpha = (data[src + 3] ?? 255) / 255;
    for (let c = 0; c < 3; c++) residual[c]![i] = -Math.log(Math.max(0.09, ((data[src + c] ?? 255) / 255) * alpha + 1 - alpha));
    weights[i] = 1;
  }
  // Peso estrutural P&B: gradiente Sobel da luminância ótica.
  // O reforço é moderado para preservar contornos sem transformar a imagem num mapa de arestas.
  const luminance = new Float32Array(count);
  for (let i = 0; i < count; i++) luminance[i] = residual.reduce((sum, map, channel) => sum + map[i]! * [0.2126, 0.7152, 0.0722][channel]!, 0);
  for (let y = 1; y < work - 1; y++) for (let x = 1; x < work - 1; x++) {
    const i = y * work + x;
    const tl = luminance[i - work - 1]!, tc = luminance[i - work]!, tr = luminance[i - work + 1]!;
    const ml = luminance[i - 1]!, mr = luminance[i + 1]!;
    const bl = luminance[i + work - 1]!, bc = luminance[i + work]!, br = luminance[i + work + 1]!;
    const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
    const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
    const edge = Math.hypot(gx, gy) * 0.25;
    weights[i] = 1 + Math.min(1.8, edge * 1.35);
  }
  const smallData = new Uint8ClampedArray(count * 4);
  for (let y = 0; y < work; y++) for (let x = 0; x < work; x++) {
    const src = (Math.min(size - 1, Math.floor((y + 0.5) * size / work)) * size + Math.min(size - 1, Math.floor((x + 0.5) * size / work))) * 4;
    smallData.set(data.subarray(src, src + 4), (y * work + x) * 4);
  }
  const layerResidual = decompose(smallData, p.layers).map(map => Float32Array.from(map, value => -Math.log(Math.max(0.09, 1 - value))));
  const vectors = p.layers.map(layer => rgb(layer.hex).map(c => -Math.log(1 - threadAlpha(p.opacity) * (1 - c))));
  const positions = pinPositions(pins, p.sides);
  const current = layerResidual.map(map => {
    let start = 0, best = -1;
    positions.forEach((point, pin) => {
      let score = 0;
      for (const radius of [0.65, 0.8, 0.95]) {
        const x = Math.round((0.5 + (point[0] - 0.5) * radius) * (work - 1));
        const y = Math.round((0.5 + (point[1] - 0.5) * radius) * (work - 1));
        score += map[y * work + x]!;
      }
      if (score > best) { best = score; start = pin; }
    });
    return start;
  });
  const previous = p.layers.map(() => -1);
  const gap = Math.max(2, Math.floor(pins / 40));
  for (let n = 1; n <= total; n++) {
    let bestLayer = -1, bestPin = -1, bestScore = 1e-7;
    for (let l = 0; l < p.layers.length; l++) {
      const from = current[l]!;
      const a = positions[from]!, vector = vectors[l]!, inkStrength = Math.max(...vector), layerMap = layerResidual[l]!;
      const shortlist: { pin: number; score: number }[] = [];
      for (let q = 0; q < pins; q++) {
        const distance = Math.min(Math.abs(q - from), pins - Math.abs(q - from));
        if (distance < gap || q === previous[l]) continue;
        if (p.sides && Math.floor(q * p.sides / pins) === Math.floor(from * p.sides / pins)) continue;
        const b = positions[q]!;
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]) * (work - 1);
        let gain = 0, layerGain = 0;
        const samples = Math.min(160, Math.max(24, Math.ceil(length * 1.25)));
        for (let k = 0; k < samples; k++) {
          const t = (k + 0.5) / samples;
          const i = Math.round((a[1] + (b[1] - a[1]) * t) * (work - 1)) * work + Math.round((a[0] + (b[0] - a[0]) * t) * (work - 1));
          const layerInk = inkStrength * 0.65;
          layerGain += weights[i]! * (2 * layerMap[i]! * layerInk - layerInk * layerInk);
          for (let c = 0; c < 3; c++) {
            const ink = vector[c]! * 0.65;
            gain += weights[i]! * (2 * residual[c]![i]! * ink - ink * ink);
          }
        }
        const score = (p.layers.length === 1 ? gain : layerGain > 0 ? layerGain + gain * 0.12 : -1) / samples * Math.sqrt(length);
        if (score <= 0) continue;
        shortlist.push({ pin: q, score });
      }
      shortlist.sort((a, b) => b.score - a.score);
      for (const candidate of shortlist.slice(0, 8)) {
        const b = positions[candidate.pin]!;
        let gain = 0, layerGain = 0, coverageSum = 0;
        chordPixels(a, b, work, (i, coverage) => {
          coverageSum += coverage;
          const layerInk = inkStrength * coverage;
          layerGain += weights[i]! * (2 * layerMap[i]! * layerInk - layerInk * layerInk);
          for (let c = 0; c < 3; c++) {
            const ink = vector[c]! * coverage;
            gain += weights[i]! * (2 * residual[c]![i]! * ink - ink * ink);
          }
        });
        const score = (p.layers.length === 1 ? gain : layerGain > 0 ? layerGain + gain * 0.12 : -1) / Math.sqrt(Math.max(1, coverageSum));
        if (score > bestScore) { bestScore = score; bestPin = candidate.pin; bestLayer = l; }
      }
    }
    if (bestLayer < 0) return;
    const from = current[bestLayer]!, a = positions[from]!, b = positions[bestPin]!, layer = p.layers[bestLayer]!, vector = vectors[bestLayer]!;
    chordPixels(a, b, work, (i, coverage) => {
      layerResidual[bestLayer]![i] = layerResidual[bestLayer]![i]! - Math.max(...vector) * coverage;
      for (let c = 0; c < 3; c++) residual[c]![i] = residual[c]![i]! - vector[c]! * coverage;
    });
    yield { n, layer: layer.name, hex: layer.hex, from, to: bestPin, x1: a[0], y1: a[1], x2: b[0], y2: b[1] };
    previous[bestLayer] = from;
    current[bestLayer] = bestPin;
  }
}
