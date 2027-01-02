import { useRef, useState } from 'react';
import { Circle, Hexagon, Image as ImageIcon, Octagon, Square, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { fileToDataUrl, detectFace } from '@/lib/stringart/image';
import type { ImageSettings, ImageSource, ProcessedImage } from '@/lib/stringart/types';
import { RangeField } from './RangeField';

const frames = [
  { sides: 0, label: 'Círculo', icon: Circle },
  { sides: 4, label: 'Quadrado', icon: Square },
  { sides: 6, label: 'Hexágono', icon: Hexagon },
  { sides: 8, label: 'Octógono', icon: Octagon },
];

type ImageStepProps = {
  source: ImageSource | null;
  onSource: (source: ImageSource) => void;
  settings: ImageSettings;
  onSettings: (settings: ImageSettings) => void;
  processed: ProcessedImage | null;
  processing: boolean;
  onNext: () => void;
};

export function ImageStep({ source, onSource, settings, onSettings, processed, processing, onNext }: ImageStepProps) {
  const [error, setError] = useState('');
  const [selecting, setSelecting] = useState(false);
  const [notice, setNotice] = useState('');
  const regionStart = useRef<{x:number;y:number} | null>(null);
  const dragRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const update = (patch: Partial<ImageSettings>) => onSettings({ ...settings, ...patch });

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Escolha um ficheiro de imagem.');
      return;
    }
    try {
      setError('');
      onSource({ dataUrl: await fileToDataUrl(file), name: file.name });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível ler a imagem.');
    }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(320px,0.85fr)] lg:gap-12">
      <section className="space-y-8">
        <div>
          <p className="mb-2 text-sm font-medium uppercase tracking-[0.16em] text-primary">Passo 1</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Comece com uma imagem</h1>
          <p className="mt-3 max-w-xl leading-relaxed text-muted-foreground">
            Escolha uma fotografia, enquadre-a e ajuste os pixels que serão usados no desenho.
          </p>
        </div>

        <label
          className="flex min-h-40 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card p-6 text-center transition-colors hover:bg-secondary"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            void readFile(event.dataTransfer.files[0]);
          }}
        >
          <Upload className="mb-3 h-6 w-6 text-primary" aria-hidden="true" />
          <span className="font-medium">Carregar ou largar uma imagem</span>
          <span className="mt-1 text-sm text-muted-foreground">A imagem não sai do seu navegador.</span>
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label="Carregar imagem"
            onChange={(event) => void readFile(event.target.files?.[0])}
          />
        </label>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {source && <p className="truncate text-sm text-muted-foreground">Imagem: {source.name}</p>}

        {source && (
          <>
            <div className="space-y-4">
              <h2 className="text-lg font-semibold">Moldura</h2>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {frames.map(({ sides, label, icon: Icon }) => (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={settings.sides === sides}
                    onClick={() => update({ sides })}
                    className={`flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border px-2 text-sm transition-colors ${settings.sides === sides ? 'border-primary bg-secondary text-foreground' : 'border-border bg-card text-muted-foreground hover:bg-secondary'}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-6 rounded-2xl bg-card p-5 sm:p-6">
              <div><h2 className="text-lg font-semibold">Escolher região da fotografia</h2><p className="mt-1 text-xs leading-relaxed text-muted-foreground">Use o zoom e as posições para enquadrar a pessoa. A pré-visualização mostra o recorte que será processado.</p></div>
              <Button type="button" variant="outline" className="rounded-full" onClick={() => {
                if (!processed) return;
                void detectFace(processed.dataUrl).then((region) => {
                  if(region){update({mode:'portrait',region});setNotice('Rosto detetado no recorte. Confirme a região.');}
                  else {setSelecting(true);setNotice('Deteção local indisponível ou sem rosto encontrado. Arraste um retângulo sobre o rosto.');}
                }).catch(()=>{setSelecting(true);setNotice('Não foi possível detetar o rosto. Selecione-o manualmente.');});
              }}>Focar pessoa (retrato)</Button>
              <p className="text-xs text-muted-foreground">Prioriza o rosto no recorte atual. A deteção só é usada quando o navegador a suporta; pode escolher a região manualmente.</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" className="rounded-full" onClick={()=>setSelecting(!selecting)}>{selecting ? 'Cancelar seleção' : 'Selecionar rosto manualmente'}</Button>
                <Button type="button" variant="outline" className="rounded-full" onClick={()=>{const {region: _region,...rest}=settings;onSettings({...rest,zoom:1,x:0,y:0});setSelecting(false);}}>Repor enquadramento</Button>
              </div>
              {notice && <p role="status" className="text-xs text-muted-foreground">{notice}</p>}
              <div className="grid grid-cols-2 gap-2" aria-label="Preparação da fotografia">
                {([{key:'portrait',name:'Retrato'},{key:'general',name:'Fotografia geral'},{key:'detail',name:'Alto detalhe'},{key:'natural',name:'Cores naturais'},{key:'contrast',name:'Contraste elevado'}] as const).map(mode=><Button key={mode.key} type="button" variant="outline" aria-pressed={(settings.mode ?? 'balanced')===mode.key} onClick={()=>update({mode:mode.key})}>{mode.name}</Button>)}
              </div>
              <RangeField id="priority" label="Intensidade da prioridade" value={settings.priority ?? 1} min={0} max={1} step={0.05} onChange={priority=>update({priority})} hint="0 mantém o fundo com igual importância; 1 concentra os detalhes na região selecionada, sem eliminar o fundo." />
              <p className="text-xs text-muted-foreground">O retângulo pode abranger o rosto, a pessoa inteira ou qualquer região importante. Não há deteção de olhos, nariz ou boca.</p>
              <RangeField id="zoom" label="Zoom" value={settings.zoom} min={1} max={3} step={0.05} onChange={(zoom) => update({ zoom })} display={`${settings.zoom.toFixed(2)}×`} />
              <RangeField id="position-x" label="Posição horizontal" value={settings.x} min={-100} max={100} step={1} onChange={(x) => update({ x })} />
              <RangeField id="position-y" label="Posição vertical" value={settings.y} min={-100} max={100} step={1} onChange={(y) => update({ y })} />
            </div>
            <div className="space-y-6 rounded-2xl bg-card p-5 sm:p-6">
              <h2 className="text-lg font-semibold">Luz e cor</h2>
              <RangeField id="brightness" label="Brilho" value={settings.brightness} min={-100} max={100} step={1} onChange={(brightness) => update({ brightness })} />
              <RangeField id="contrast" label="Contraste" value={settings.contrast} min={-100} max={100} step={1} onChange={(contrast) => update({ contrast })} />
              <RangeField id="saturation" label="Saturação" value={settings.saturation} min={-100} max={100} step={1} onChange={(saturation) => update({ saturation })} />
            </div>
          </>
        )}
        <Button type="button" size="lg" className="w-full rounded-full sm:w-auto" disabled={!source} onClick={onNext}>
          Continuar para os ajustes
        </Button>
      </section>

      <aside className="lg:sticky lg:top-8 lg:self-start">
        <div className="rounded-2xl bg-card p-4 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="font-medium">Pré-visualização</h2>
            <span className="text-xs text-muted-foreground">768 × 768 px</span>
          </div>
          <div
            className="relative aspect-square overflow-hidden rounded-xl bg-white"
            onPointerDown={(event) => {
              if (!source) return;
              if(selecting){const rect=event.currentTarget.getBoundingClientRect();regionStart.current={x:(event.clientX-rect.left)/rect.width,y:(event.clientY-rect.top)/rect.height};event.currentTarget.setPointerCapture(event.pointerId);return;}
              dragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              if(selecting && regionStart.current){
                const rect=event.currentTarget.getBoundingClientRect(), start=regionStart.current;
                const x=Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width)), y=Math.max(0,Math.min(1,(event.clientY-rect.top)/rect.height));
                update({mode:'portrait',region:{x:Math.min(start.x,x),y:Math.min(start.y,y),width:Math.max(.01,Math.abs(x-start.x)),height:Math.max(.01,Math.abs(y-start.y))}});return;
              }
              const drag = dragRef.current;
              if (!drag || drag.pointerId !== event.pointerId) return;
              const rect = event.currentTarget.getBoundingClientRect();
              const dx = event.clientX - drag.x;
              const dy = event.clientY - drag.y;
              dragRef.current = { ...drag, x: event.clientX, y: event.clientY };
              update({
                x: Math.max(-100, Math.min(100, settings.x + (dx / Math.max(1, rect.width)) * 200 / settings.zoom)),
                y: Math.max(-100, Math.min(100, settings.y + (dy / Math.max(1, rect.height)) * 200 / settings.zoom)),
              });
            }}
            onPointerUp={(event) => {
              regionStart.current = null;
              if(selecting) setSelecting(false);
              dragRef.current = null;
              if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
            }}
            onPointerCancel={() => { dragRef.current = null; regionStart.current=null; }}
            style={{ touchAction: 'none', cursor: source ? 'grab' : 'default' }}
          >
            {source ? (
              <img
                src={processed?.dataUrl ?? source.dataUrl}
                alt="Pré-visualização do recorte processado. Arraste para escolher a região."
                width={768}
                height={768}
                fetchPriority="high"
                draggable={false}
                className="h-full w-full select-none object-fill"
                style={{
                  clipPath: settings.sides === 0 ? 'circle(50%)' : settings.sides === 4 ? 'inset(0)' : settings.sides === 6 ? 'polygon(50% 0%, 93.3% 25%, 93.3% 75%, 50% 100%, 6.7% 75%, 6.7% 25%)' : 'polygon(50% 0%, 85.4% 14.6%, 100% 50%, 85.4% 85.4%, 50% 100%, 14.6% 85.4%, 0% 50%, 14.6% 14.6%)',
                }}
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center text-muted-foreground">
                <ImageIcon className="mb-3 h-8 w-8" aria-hidden="true" />
                <p className="text-sm">A sua imagem aparece aqui.</p>
              </div>
            )}
            {settings.region && <div aria-label="Região prioritária" className="pointer-events-none absolute border-2 border-primary bg-primary/10" style={{left:`${settings.region.x*100}%`,top:`${settings.region.y*100}%`,width:`${settings.region.width*100}%`,height:`${settings.region.height*100}%`}} />}
            {processing && <p className="absolute inset-x-0 bottom-0 bg-white/90 p-2 text-center text-xs text-muted-foreground">A processar os pixels…</p>}
          </div>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            Arraste a fotografia na pré-visualização para deslocar o recorte. Também pode usar os controlos de posição e zoom.
          </p>
        </div>
      </aside>
    </div>
  );
}
