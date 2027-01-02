import { WORK_SIZE, paintRaster, rasterize, THREAD_WIDTH } from './model';
import { pinPositions, framePositions } from './engine';
import type { Line } from './engine';
import type { Hallmark, ProjectParams } from './types';

export const PNG_SIZE = 2400;
export const PNG_PADDING = 216;

export function normalizedToPngPx(value: number) {
  return PNG_PADDING + value * (PNG_SIZE - 2 * PNG_PADDING);
}

export function hallmarkLines(hallmark: Hallmark, pins: number, lineCount: number): string[] {
  if (!hallmark.enabled) return [];
  const title = hallmark.title.trim() || 'String Art';
  const creator = hallmark.creator.trim() || 'Criador não indicado';
  const date = hallmark.date || 'Sem data';
  return [title, `${creator} · ${date} · ${pins} pregos · ${lineCount} linhas`];
}

type DrawOptions = {
  size?: number | undefined;
  padding?: number | undefined;
  layer?: string | undefined;
  currentN?: number | undefined;
  showNumbers?: boolean | undefined;
  hallmark?: Hallmark | undefined;
};

type RasterState = { key: string; lines: Line[]; count: number; image: Float32Array; canvas: HTMLCanvasElement };
const states = new WeakMap<HTMLCanvasElement, RasterState>();
function canonicalArtwork(canvas: HTMLCanvasElement, lines: Line[], params: ProjectParams, layer?: string) {
  const size=params.rasterSize ?? WORK_SIZE, key=`${size}:${params.opacity}:${layer ?? ''}`;
  let state=states.get(canvas);
  if(!state || state.key!==key || state.count>lines.length || (state.count>0 && state.lines[state.count-1]!==lines[state.count-1])){
    const buffer=document.createElement('canvas');buffer.width=size;buffer.height=size;
    state={key,lines,count:0,image:new Float32Array(size*size*3).fill(1),canvas:buffer};states.set(canvas,state);
  }
  for(let i=state.count;i<lines.length;i++){
    const line=lines[i]!;if(layer && line.layer!==layer)continue;
    paintRaster(state.image,rasterize([line.x1,line.y1],[line.x2,line.y2],size),line.hex,params.opacity);
  }
  state.count=lines.length;state.lines=lines;
  const context=state.canvas.getContext('2d')!;
  const pixels=context.createImageData(size,size);
  for(let i=0;i<size*size;i++){for(let c=0;c<3;c++)pixels.data[i*4+c]=Math.round(state.image[i*3+c]!*255);pixels.data[i*4+3]=255;}
  context.putImageData(pixels,0,0);return state.canvas;
}

export function drawArtwork(
  canvas: HTMLCanvasElement,
  lines: Line[],
  params: ProjectParams,
  options: DrawOptions = {},
) {
  const size = options.size ?? 900;
  const padding = options.padding ?? size * 0.09;
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('O navegador não conseguiu desenhar o resultado.');
  const extent = size - 2 * padding;
  const point = (x: number, y: number) => [padding + x * extent, padding + y * extent] as const;

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, size, size);
  context.lineCap = 'round';
  context.lineJoin = 'round';

  const frame = framePositions(params.sides);
  context.beginPath();
  frame.forEach(([x, y], index) => {
    const [px, py] = point(x, y);
    if (index === 0) context.moveTo(px, py);
    else context.lineTo(px, py);
  });
  context.closePath();
  context.strokeStyle = '#deddd7';
  context.lineWidth = Math.max(1, size / 1400);
  context.stroke();

  const canonical=params.opticalVersion===2 && options.currentN===undefined;
  if(canonical){
    context.imageSmoothingEnabled=true;context.imageSmoothingQuality='high';
    context.drawImage(canonicalArtwork(canvas,lines,params,options.layer),padding,padding,extent,extent);
  }
  context.globalCompositeOperation = 'multiply';
  const visible = options.layer ? lines.filter((line) => line.layer === options.layer) : lines;
  for (const line of canonical ? [] : visible) {
    const isCurrent = options.currentN === line.n;
    const isFuture = options.currentN !== undefined && line.n > options.currentN;
    const [x1, y1] = point(line.x1, line.y1);
    const [x2, y2] = point(line.x2, line.y2);
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.globalAlpha = isCurrent ? 1 : isFuture ? 0.035 : params.opacity;
    context.strokeStyle = isCurrent ? '#b24c3b' : line.hex;
    context.lineWidth = isCurrent ? Math.max(2, size / 360) : extent * THREAD_WIDTH;
    context.stroke();
  }
  context.globalAlpha = 1;
  context.globalCompositeOperation = 'source-over';

  const pins = pinPositions(params.pins, params.sides);
  const fontSize = Math.max(9, Math.round(size * 0.012));
  context.font = `${fontSize}px ui-sans-serif, system-ui, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  pins.forEach(([x, y], index) => {
    const [px, py] = point(x, y);
    context.beginPath();
    context.arc(px, py, Math.max(1.4, size * 0.0017), 0, Math.PI * 2);
    context.fillStyle = '#5f655f';
    context.fill();
    if (options.showNumbers === true) {
      const labelX = size / 2 + (px - size / 2) * 1.055;
      const labelY = size / 2 + (py - size / 2) * 1.055;
      context.fillStyle = '#555b56';
      context.fillText(String(index), labelX, labelY);
    }
  });

  if (options.hallmark?.enabled) {
    const text = hallmarkLines(options.hallmark, params.pins, lines.length);
    context.fillStyle = '#3f4540';
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    context.font = `600 ${Math.round(size * 0.014)}px ui-sans-serif, system-ui, sans-serif`;
    context.fillText(text[0] ?? '', size / 2, size - size*.0275, size - 80);
    context.font = `${Math.round(size * 0.011)}px ui-sans-serif, system-ui, sans-serif`;
    context.fillText(text[1] ?? '', size / 2, size - size*.0125, size - 80);
  }
}

function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const metadata = parts[0] ?? '';
  const encoded = parts[1] ?? '';
  const mime = metadata.match(/:(.*?);/)?.[1] ?? 'image/png';
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

/** Geração síncrona para manter a ação de descarregar ligada ao clique, incluindo no iOS. */
export function createPngBlob(lines: Line[], params: ProjectParams, hallmark: Hallmark): Blob {
  const canvas = document.createElement('canvas');
  drawArtwork(canvas, lines, params, { size: PNG_SIZE, padding: PNG_PADDING, hallmark });
  return dataUrlToBlob(canvas.toDataURL('image/png'));
}
