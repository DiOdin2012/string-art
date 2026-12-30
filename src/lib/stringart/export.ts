import { pinPositions } from './engine';
import type { Line } from './engine';
import { hallmarkLines, normalizedToPngPx, PNG_PADDING, PNG_SIZE } from './render';
import type { Hallmark, ProjectParams } from './types';

const fixed = (value: number, digits: number) => value.toFixed(digits);
const mm = (value: number, params: ProjectParams) => value * params.diameterMm;
const csvText = (value: string) => `"${value.replaceAll('"', '""')}"`;

export function layerSequence(lines: Line[], layer: string): string {
  const selected = lines.filter((line) => line.layer === layer);
  const first = selected[0];
  if (!first) return 'Sem linhas.';
  return [String(first.from), ...selected.map((line) => String(line.to))].join(' → ');
}

export function createCsv(lines: Line[], params: ProjectParams, hallmark: Hallmark): string {
  const comments = hallmarkLines(hallmark, params.pins, lines.length).map((line) => `# ${line}`);
  const header = [
    'n', 'cor', 'hex', 'origem', 'destino',
    'x1', 'y1', 'x2', 'y2',
    'x1_mm', 'y1_mm', 'x2_mm', 'y2_mm',
    'x1_px_2400', 'y1_px_2400', 'x2_px_2400', 'y2_px_2400',
  ].join(',');
  const rows = lines.map((line) => [
    line.n,
    csvText(line.layer),
    line.hex,
    line.from,
    line.to,
    fixed(line.x1, 6), fixed(line.y1, 6), fixed(line.x2, 6), fixed(line.y2, 6),
    fixed(mm(line.x1, params), 3), fixed(mm(line.y1, params), 3),
    fixed(mm(line.x2, params), 3), fixed(mm(line.y2, params), 3),
    fixed(normalizedToPngPx(line.x1), 2), fixed(normalizedToPngPx(line.y1), 2),
    fixed(normalizedToPngPx(line.x2), 2), fixed(normalizedToPngPx(line.y2), 2),
  ].join(','));
  return [...comments, header, ...rows].join('\n');
}

export function createJson(lines: Line[], params: ProjectParams, hallmark: Hallmark): string {
  const pins = pinPositions(params.pins, params.sides).map(([x, y], index) => ({
    prego: index,
    x,
    y,
    x_mm: mm(x, params),
    y_mm: mm(y, params),
    x_px_2400: normalizedToPngPx(x),
    y_px_2400: normalizedToPngPx(y),
  }));
  const exportedLines = lines.map((line) => ({
    ...line,
    x1_mm: mm(line.x1, params),
    y1_mm: mm(line.y1, params),
    x2_mm: mm(line.x2, params),
    y2_mm: mm(line.y2, params),
    x1_px_2400: normalizedToPngPx(line.x1),
    y1_px_2400: normalizedToPngPx(line.y1),
    x2_px_2400: normalizedToPngPx(line.x2),
    y2_px_2400: normalizedToPngPx(line.y2),
  }));
  const payload: Record<string, unknown> = {
    diametroMm: params.diameterMm,
    escala: {
      mmPorUnidadeNormalizada: params.diameterMm,
      png: {
        largura: PNG_SIZE,
        altura: PNG_SIZE,
        margem: PNG_PADDING,
        pxPorUnidadeNormalizada: PNG_SIZE - 2 * PNG_PADDING,
      },
    },
    pregos: pins,
    parametros: params,
    linhas: exportedLines,
  };
  if (hallmark.enabled) {
    payload['selo'] = {
      titulo: hallmark.title,
      criador: hallmark.creator,
      data: hallmark.date,
      pregos: params.pins,
      linhas: lines.length,
    };
  }
  return JSON.stringify(payload, null, 2);
}

export function createGuide(lines: Line[], params: ProjectParams): string {
  const sections = params.layers.map((layer) => {
    const count = lines.filter((line) => line.layer === layer.name).length;
    return `${layer.name} (${layer.hex}) — ${count} linhas\n${layerSequence(lines, layer.name)}`;
  });
  return [
    'STRING ART — GUIA DE MONTAGEM',
    `Diâmetro: ${params.diameterMm} mm`,
    `Pregos: ${params.pins} · Linhas totais: ${params.totalLines} · Opacidade: ${params.opacity}`,
    'Os pregos começam em 0 e aumentam no sentido horário. No círculo, o prego 0 está no topo.',
    '',
    ...sections.flatMap((section) => [section, '']),
  ].join('\n');
}
