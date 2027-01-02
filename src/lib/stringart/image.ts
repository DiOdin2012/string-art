import { framePositions } from './engine';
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
  const points = framePositions(sides);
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
  const mode = settings.mode ?? 'balanced';
  const original = new Uint8ClampedArray(data);
  const lum = (i: number) => .299 * (original[i*4] ?? 255) + .587 * (original[i*4+1] ?? 255) + .114 * (original[i*4+2] ?? 255);
  const histogram = new Uint32Array(256);
  for (let i=0;i<size*size;i++) histogram[Math.min(255,Math.round(lum(i)))]!++;
  const percentile = (fraction: number) => { let sum=0; for(let i=0;i<256;i++){sum+=histogram[i] ?? 0;if(sum>=size*size*fraction)return i;}return 255; };
  const low=percentile(.02), high=percentile(.98), range=Math.max(80,high-low);
  let complexity=0;
  for(let y=1;y<size-1;y++) for(let x=1;x<size-1;x++) {
    const i=y*size+x, center=lum(i);
    const neighbors=[i-1,i+1,i-size,i+size];
    let blur=center, mass=1;
    for(const j of neighbors){const value=lum(j), weight=Math.exp(-Math.abs(value-center)/18);blur+=value*weight;mass+=weight;}
    blur/=mass;
    const edge=Math.abs(center-lum(i+1))+Math.abs(center-lum(i+size));complexity+=edge;
    const equalized=Math.max(0,Math.min(255,(center-low)*255/range));
    // Ajuste parcial evita destruir luz e sombras; nitidez limitada evita halos.
    const strength=mode==='natural' ? 0 : mode==='general' ? .08 : mode==='portrait' ? .16 : mode==='contrast' ? .4 : .22;
    const sharpen=mode==='detail' ? .65 : mode==='natural' ? .1 : .25;
    let correction=(equalized-center)*strength + Math.max(-8,Math.min(8,(center-blur)*sharpen));
    if(mode!=='detail' && edge<12) correction+=(blur-center)*.35;
    let background=1;
    const region=settings.region;
    if(mode==='portrait' && region){
      const rx=(x/size-region.x-region.width/2)/Math.max(.02,region.width/2), ry=(y/size-region.y-region.height/2)/Math.max(.02,region.height/2);
      background=1-(settings.priority ?? 1)*.45*(1-Math.exp(-.65*(rx*rx+ry*ry)));
    }
    // Même facteur sur les trois canaux: préserver la teinte plutôt que déplacer les canaux séparément.
    const factor=center>8 ? Math.max(.65,Math.min(1.5,(center+correction)/center)) : 1;
    for(let c=0;c<3;c++){const value=(original[i*4+c] ?? 255)*factor;data[i*4+c]=channel(255-(255-value)*background);}
  }
  // Reaplica a moldura depois dos filtros para manter o exterior branco.
  context.putImageData(pixels,0,0);
  context.globalCompositeOperation='destination-in';
  context.fillStyle='#ffffff'; framePath(context,size,settings.sides); context.fill();
  context.globalCompositeOperation='destination-over';context.fillRect(0,0,size,size);context.globalCompositeOperation='source-over';
  const final=context.getImageData(0,0,size,size).data;
  return {data:final,dataUrl:canvas.toDataURL('image/png'),size,complexity:Math.min(1,complexity/(size*size*45))};
}

/** Deteção nativa local quando disponível; nunca inventa uma região no fallback. */
export async function detectFace(dataUrl: string) {
  const Detector=(window as unknown as {FaceDetector?: new(options: {fastMode:boolean}) => {detect: (image: HTMLImageElement)=>Promise<{boundingBox:{x:number;y:number;width:number;height:number}}[]>}}).FaceDetector;
  if(!Detector) return null;
  const image=await loadImage(dataUrl), faces=await new Detector({fastMode:false}).detect(image);
  const face=faces.sort((a,b)=>b.boundingBox.width*b.boundingBox.height-a.boundingBox.width*a.boundingBox.height)[0]?.boundingBox;
  if(!face) return null;
  return {x:face.x/image.naturalWidth,y:face.y/image.naturalHeight,width:face.width/image.naturalWidth,height:face.height/image.naturalHeight};
}
