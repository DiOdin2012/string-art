# String Art

Cria uma PWA de String Art em português de Portugal, TypeScript/React, 100% no navegador: sem Lovable Cloud, base de dados, contas, chamadas de IA ou limites. Visual calmo: fundo claro neutro, muito espaço, tipografia legível, mobile primeiro. Três passos: 1 Imagem, 2 Ajustes, 3 Resultado.

Copia EXATAMENTE este motor (já testado) para src/lib/stringart/engine.ts e não alteres o algoritmo:
```ts
export type Layer = { name: string; hex: string };
export type Line = { n: number; layer: string; hex: string; from: number; to: number; x1: number; y1: number; x2: number; y2: number };
export type Params = { pins: number; linesPerLayer: number; opacity: number; sides: number; layers: Layer[] };
export const PALETTES: Record<string, Layer[]> = {
  pb: [{ name: 'Preto', hex: '#111111' }],
  cmyk: [{ name: 'Amarelo', hex: '#ffed00' }, { name: 'Magenta', hex: '#ec008c' }, { name: 'Ciano', hex: '#00aeef' }, { name: 'Preto', hex: '#111111' }],
  quente: [{ name: 'Ocre', hex: '#e0a100' }, { name: 'Vermelho', hex: '#c1272d' }, { name: 'Azul', hex: '#1f4e99' }, { name: 'Preto', hex: '#111111' }],
};
const clamp = (v: number) => Math.min(1, Math.max(0, v || 0));
const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

/** Pinos em coordenadas normalizadas [0,1]; sides=0 é círculo. */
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

/** Gerador: produz uma linha de cada vez, para o worker poder pausar. */
export function* generate(data: Uint8ClampedArray, size: number, p: Params): Generator<Line> {
  if (data.length !== size * size * 4) throw new Error('Imagem com dimensão inválida');
  if (!(p.pins >= 3 && p.linesPerLayer >= 1 && p.opacity > 0)) throw new Error('Parâmetros inválidos');
  const pos = pinPositions(p.pins, p.sides), maps = decompose(data, p.layers);
  const gap = Math.max(2, Math.floor(p.pins / 20));
  let n = 0;
  for (let l = 0; l < p.layers.length; l++) {
    const m = maps[l], recent: number[] = [];
    let cur = 0;
    for (let s = 0; s < p.linesPerLayer; s++) {
      let best = -1, score = 0.01, bestIdx: number[] = [];
      for (let q = 0; q < p.pins; q++) {
        const dist = Math.min(Math.abs(q - cur), p.pins - Math.abs(q - cur));
        if (dist < gap || recent.includes(q)) continue;
        if (p.sides && Math.floor((q * p.sides) / p.pins) === Math.floor((cur * p.sides) / p.pins)) continue;
        const x = pos[cur][0] * (size - 1), y = pos[cur][1] * (size - 1);
        const dx = pos[q][0] * (size - 1) - x, dy = pos[q][1] * (size - 1) - y;
        const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
        let sum = 0; const idx: number[] = [];
        for (let k = 0; k <= steps; k++) {
          const i = Math.round(y + (dy * k) / steps) * size + Math.round(x + (dx * k) / steps);
          idx.push(i); sum += m[i];
        }
        if (sum / idx.length > score) { score = sum / idx.length; best = q; bestIdx = idx; }
      }
      if (best < 0) break; // camada já coberta
      for (const i of bestIdx) m[i] -= p.opacity;
      yield { n: ++n, layer: p.layers[l].name, hex: p.layers[l].hex, from: cur, to: best, x1: pos[cur][0], y1: pos[cur][1], x2: pos[best][0], y2: pos[best][1] };
      recent.push(cur); if (recent.length > 12) recent.shift();
      cur = best;
    }
  }
}
```

Worker (src/lib/stringart/worker.ts): consome generate em blocos com setTimeout entre eles; mensagens start, pause, resume; envia linhas em lotes e progresso real (linhas feitas / camadas*linhasPorCamada, 100% no fim mesmo que uma camada acabe cedo); erros visíveis na UI. Cancelar = worker.terminate(), mantendo as linhas parciais.

Passo 1: upload; recorte com zoom e posição X/Y; moldura círculo, quadrado, hexágono ou octógono (sides 0,4,6,8); brilho, contraste e saturação. Processar a imagem em 360x360 (os filtros têm de afetar os pixels enviados ao worker; não depender de ctx.filter, que falha no Safari).
Passo 2: P&B, CMYK ou Quente; pinos 120-360; linhas por cor 100-3000; opacidade; diâmetro em mm.
Passo 3:
- Canvas com todas as camadas sobrepostas e opção de ver cada cor sozinha; pinos numerados a partir de 0, no topo, sentido horário (explicar na UI).
- Tabela paginada de TODAS as linhas de TODAS as cores, filtro por cor, pesquisa por nº de linha ou pino: nº, cor+hex, origem -> destino, x1,y1,x2,y2 normalizadas e em mm.
- Exportar CSV (colunas normalizadas, mm e px num PNG de 2000px) e JSON (diâmetro, escala, pinos com coordenadas, parâmetros, linhas), PNG 2000px, guia TXT (sequência de pinos por cor) e folha de impressão/PDF via window.print.
- Montagem: linha atual destacada, anterior/próximo, reproduzir/pausar, voz opcional Web Speech em pt-PT.
/hallmark: campo de comando discreto no topo; escrever /hallmark abre painel com ligar/desligar, criador, data, título; o selo inclui também nº de pinos e linhas e aparece no PNG, na impressão/PDF, no JSON e no CSV (linhas iniciadas por #). Desligado, não aparece em nenhum.
Rascunho (imagem, ajustes, linhas, selo) em IndexedDB.
PWA: manifest, ícones PNG 192 e 512, service worker que funciona offline após a primeira visita (guarda o HTML e os ficheiros com hash, incluindo o worker), sem interferir no preview do editor, e botão de instalar quando disponível.
Acrescenta testes Vitest ao motor (sem NaN, todas as cores presentes numa imagem colorida, imagem branca gera zero linhas). Corrige erros de TypeScript e confirma que o build passa e que não há scroll horizontal a 375px.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/478a162b-2dcf-4cca-9199-887b4b79b915).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
