// @ts-nocheck — motor fornecido pelo utilizador; algoritmo de seleção de linhas melhorado.
export type Layer = { name: string; hex: string };
export type Line = { n: number; layer: string; hex: string; from: number; to: number; x1: number; y1: number; x2: number; y2: number };
export type Params = { pins: number; totalLines: number; linesPerLayer?: number; opacity: number; sides: number; layers: Layer[] };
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
    const p = v(s), q = v(s + 1);
    return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
  };
  return Array.from({ length: pins }, (_, i) => at(i / pins));
}

/** Separa RGBA em mapas de densidade (0..1), um por camada. */
export function decompose(data: Uint8ClampedArray, layers: Layer[]): Float32Array[] {
  const n = data.length / 4, out = layers.map(() => new Float32Array(n));
  const abs = layers.map(l => rgb(l.hex).map(c => 1 - c));
  const isCmyk = layers.length === 4 && layers[0].hex === '#ffed00';
  for (let i = 0; i < n; i++) {
    const a = data[i * 4 + 3] / 255;
    const c = [0, 1, 2].map(k => clamp((data[i * 4 + k] / 255) * a + 1 - a));
    if (layers.length === 1) { out[0][i] = 1 - (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]); continue; }
    if (isCmyk) {
      const K = 1 - Math.max(...c), d = 1 - K || 1;
      const [C, M, Y] = c.map(v => clamp((1 - v - K) / d));
      out[0][i] = Y; out[1][i] = M; out[2][i] = C; out[3][i] = K; continue;
    }
    const t = c.map(v => 1 - v), w = layers.map(() => 0.3);
    for (let it = 0; it < 25; it++) {
      const r = [0, 1, 2].map(k => abs.reduce((s, v, j) => s + v[k] * w[j], 0));
      for (let j = 0; j < w.length; j++) {
        let p = 0, q = 1e-6;
        for (let k = 0; k < 3; k++) { p += abs[j][k] * t[k]; q += abs[j][k] * r[k]; }
        w[j] *= p / q;
      }
    }
    w.forEach((v, j) => (out[j][i] = clamp(v)));
  }
  return out;
}

/**
 * Escolhe percursos pela densidade ainda por reproduzir.
 * O residual é limitado a zero depois de cada linha para impedir que zonas já
 * suficientemente escuras continuem a acumular tinta e destruam os detalhes.
 */
export function* generate(data: Uint8ClampedArray, size: number, p: Params): Generator<Line> {
  if (data.length !== size * size * 4) throw new Error('Imagem com dimensão inválida');
  const totalLines = Math.min(85000, Math.max(1, Math.floor(p.totalLines ?? ((p.linesPerLayer ?? 1) * p.layers.length))));
  const pins = Math.min(500, Math.max(3, Math.floor(p.pins)));
  if (!(pins >= 3 && totalLines >= 1 && p.opacity > 0 && p.layers.length > 0)) throw new Error('Parâmetros inválidos');
  const pos = pinPositions(pins, p.sides), maps = decompose(data, p.layers);
  const gap = Math.max(2, Math.floor(pins / 20));
  let n = 0;
  for (let l = 0; l < p.layers.length; l++) {
    const m = maps[l], recent: number[] = [];
    let cur = 0;
    const layersLeft = p.layers.length - l;
    const layerTarget = Math.ceil((totalLines - n) / layersLeft);
    for (let s = 0; s < layerTarget && n < totalLines; s++) {
      let best = -1, score = 0.012;
      for (let q = 0; q < pins; q++) {
        const dist = Math.min(Math.abs(q - cur), pins - Math.abs(q - cur));
        if (dist < gap || recent.includes(q)) continue;
        if (p.sides && Math.floor((q * p.sides) / pins) === Math.floor((cur * p.sides) / pins)) continue;
        const x = pos[cur][0] * (size - 1), y = pos[cur][1] * (size - 1);
        const dx = pos[q][0] * (size - 1) - x, dy = pos[q][1] * (size - 1) - y;
        const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
        // Amostragem uniforme para avaliar cada percurso sem percorrer todos os
        // píxeis de centenas de candidatos. O percurso vencedor é atualizado por
        // inteiro mais abaixo, mantendo a precisão do residual.
        let sum = 0;
        const samples = Math.min(112, steps + 1);
        for (let k = 0; k < samples; k++) {
          const t = samples === 1 ? 0 : k / (samples - 1);
          const i = Math.round(y + dy * t) * size + Math.round(x + dx * t);
          sum += Math.max(0, m[i]);
        }
        const candidateScore = sum / samples;
        if (candidateScore > score) { score = candidateScore; best = q; }
      }
      if (best < 0) break;
      const x = pos[cur][0] * (size - 1), y = pos[cur][1] * (size - 1);
      const dx = pos[best][0] * (size - 1) - x, dy = pos[best][1] * (size - 1) - y;
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
      for (let k = 0; k <= steps; k++) {
        const i = Math.round(y + (dy * k) / steps) * size + Math.round(x + (dx * k) / steps);
        m[i] = Math.max(0, m[i] - p.opacity);
      }
      yield { n: ++n, layer: p.layers[l].name, hex: p.layers[l].hex, from: cur, to: best, x1: pos[cur][0], y1: pos[cur][1], x2: pos[best][0], y2: pos[best][1] };
      recent.push(cur); if (recent.length > 12) recent.shift();
      cur = best;
    }
  }
}
