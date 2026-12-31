import { findSkinRegion, portraitMask } from './portrait';
import { pinPositions } from './engine';
import type { ImageSettings, ImageSource, ProcessedImage } from './types';

export const IMAGE_SIZE = 768;

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Não foi possível abrir esta imagem.'));
    image.src = src;
  });
}

function framePath(context: CanvasRenderingContext2D, size: number, sides: number) {
  context.beginPath();
  if (sides === 0) {
    context.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    return;
  }
  const points = pinPositions(sides, sides);
  points.forEach(([x, y], index) => {
    const px = x * size;
    const py = y * size;
    if (index === 0) context.moveTo(px, py);
    else context.lineTo(px, py);
  });
  context.closePath();
}

const channel = (value: number) => Math.min(255, Math.max(0, Math.round(value)));

/** Processa recorte e filtros nos pixels, sem depender de CanvasRenderingContext2D.filter. */
export async function processImage(source: ImageSource, settings: ImageSettings): Promise<ProcessedImage> {
  const image = await loadImage(source.dataUrl);
  const size = IMAGE_SIZE;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('O navegador não conseguiu criar a área de processamento.');

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, size, size);
  const scale = Math.max(size / image.naturalWidth, size / image.naturalHeight) * settings.zoom;
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  const overflowX = Math.max(0, (width - size) / 2);
  const overflowY = Math.max(0, (height - size) / 2);
  const x = (size - width) / 2 + (settings.x / 100) * overflowX;
  const y = (size - height) / 2 + (settings.y / 100) * overflowY;

  context.save();
  framePath(context, size, settings.sides);
  context.clip();
  context.drawImage(image, x, y, width, height);
  context.restore();

  const pixels = context.getImageData(0, 0, size, size);
  const data = pixels.data;
  const brightness = settings.brightness * 2.55;
  const contrast = (100 + settings.contrast) / 100;
  const saturation = 1 + settings.saturation / 100;

  for (let i = 0; i < data.length; i += 4) {
    let red = ((data[i] ?? 0) + brightness - 128) * contrast + 128;
    let green = ((data[i + 1] ?? 0) + brightness - 128) * contrast + 128;
    let blue = ((data[i + 2] ?? 0) + brightness - 128) * contrast + 128;
    const luminance = 0.299 * red + 0.587 * green + 0.114 * blue;
    red = luminance + (red - luminance) * saturation;
    green = luminance + (green - luminance) * saturation;
    blue = luminance + (blue - luminance) * saturation;
    data[i] = channel(red);
    data[i + 1] = channel(green);
    data[i + 2] = channel(blue);
  }
  // Nitidez local suave para recuperar contornos finos do rosto.
  const original = new Uint8ClampedArray(data);
  const luminanceAt = (pixel: number) => 0.299 * (original[pixel * 4] ?? 0) + 0.587 * (original[pixel * 4 + 1] ?? 0) + 0.114 * (original[pixel * 4 + 2] ?? 0);
  for (let y = 1; y < size - 1; y += 1) {
    for (let x = 1; x < size - 1; x += 1) {
      const pixel = y * size + x;
      const center = luminanceAt(pixel);
      const blur = (luminanceAt(pixel - 1) + luminanceAt(pixel + 1) + luminanceAt(pixel - size) + luminanceAt(pixel + size)) / 4;
      const detail = (center - blur) * 0.32;
      const offset = pixel * 4;
      data[offset] = channel((original[offset] ?? 0) + detail);
      data[offset + 1] = channel((original[offset + 1] ?? 0) + detail);
      data[offset + 2] = channel((original[offset + 2] ?? 0) + detail);
    }
  }
  // Simplificar apenas no modo retrato, com transição suave e sem apagar o rosto.
  if (settings.portrait) {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const mask = portraitMask(x / size, y / size), offset = (y * size + x) * 4;
      for (let c = 0; c < 3; c++) data[offset + c] = channel(255 + ((data[offset + c] ?? 255) - 255) * mask);
    }
  }
  context.putImageData(pixels, 0, 0);
  return { data, dataUrl: canvas.toDataURL('image/png'), size };
}

/** Enquadramento automático local com possibilidade de correção manual. */
export async function focusPortrait(source: ImageSource, settings: ImageSettings): Promise<ImageSettings> {
  const image = await loadImage(source.dataUrl);
  const width = 256, height = Math.max(1, Math.round(width * image.naturalHeight / image.naturalWidth));
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Não foi possível analisar o retrato.');
  context.drawImage(image, 0, 0, width, height);
  const face = findSkinRegion(context.getImageData(0, 0, width, height).data, width, height);
  if (!face) throw new Error('Não foi possível localizar o rosto. Enquadre-o manualmente com o zoom e as posições.');
  const crop = Math.min(Math.min(image.naturalWidth, image.naturalHeight), Math.max(face.width * image.naturalWidth * 2.5, face.height * image.naturalHeight * 2.8));
  const zoom = Math.max(1, Math.min(3, Math.min(image.naturalWidth, image.naturalHeight) / crop));
  const actualCrop = Math.min(image.naturalWidth, image.naturalHeight) / zoom;
  const centerX = (face.x + face.width / 2) * image.naturalWidth;
  const centerY = (face.y + face.height / 2) * image.naturalHeight + actualCrop * 0.1;
  const position = (center: number, dimension: number) => dimension > actualCrop ? Math.max(-100, Math.min(100, (dimension / 2 - center) / ((dimension - actualCrop) / 2) * 100)) : 0;
  return { ...settings, zoom, x: position(centerX, image.naturalWidth), y: position(centerY, image.naturalHeight), portrait: true };
}
